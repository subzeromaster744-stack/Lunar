// Lunar Worker: login, admin de usuários, chaves de IA guardadas no servidor e proxy para Claude/OpenAI.
// Precisa do secret LUNAR_SECRET (Cloudflare > Workers > lunar > Settings > Variables and Secrets).

const COOKIE = 'lunar_s';
const SESSION_SECS = 7 * 24 * 3600;
const PBKDF2_ITER = 100000; // máximo aceito pelo WebCrypto do Workers
const MAX_ATTEMPTS = 10, ATTEMPT_WINDOW = 15 * 60;
const MAX_BODY = 12 * 1024 * 1024;
const PUBLIC = new Set(['/login', '/setup', '/auth.css', '/auth.js', '/favicon.svg']);
const DEFAULTS = { anthropic_model: 'claude-sonnet-5-5', openai_model: 'gpt-4o' };

const enc = new TextEncoder();
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const err = (msg, status = 400) => json({ error: msg }, status);
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sha256 = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const now = () => Math.floor(Date.now() / 1000);

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hashPassword(pw, saltB64) {
  const salt = saltB64 ? unb64u(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, key, 256);
  return { hash: b64u(bits), salt: b64u(salt) };
}

// Chaves de API ficam cifradas com AES-GCM, chave derivada do LUNAR_SECRET.
async function aesKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('lunar-keys:' + env.LUNAR_SECRET));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(text));
  return b64u(iv) + '.' + b64u(ct);
}
async function unseal(env, sealed) {
  const [iv, ct] = sealed.split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await aesKey(env), unb64u(ct));
  return new TextDecoder().decode(pt);
}

const validUser = u => typeof u === 'string' && /^[a-zA-Z0-9._-]{3,32}$/.test(u);
const validPass = p => typeof p === 'string' && p.length >= 8 && p.length <= 200;

async function readJson(req) {
  const len = +req.headers.get('content-length') || 0;
  if (len > MAX_BODY) throw new HttpError('Envio grande demais', 413);
  try { return await req.json(); } catch { throw new HttpError('JSON inválido', 400); }
}
class HttpError extends Error { constructor(m, s) { super(m); this.status = s; } }

function cookieHeader(token, maxAge) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function getCookie(req) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}

async function currentUser(req, env) {
  const tok = getCookie(req);
  if (!tok) return null;
  return env.DB.prepare(
    `SELECT u.id, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`
  ).bind(await sha256(tok), now()).first();
}

async function newSession(env, userId) {
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, now() + SESSION_SECS),
    env.DB.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").bind(userId),
  ]);
  return token;
}

async function tooManyAttempts(env, ip) {
  const row = await env.DB.prepare('SELECT count, first_at FROM login_attempts WHERE ip = ?').bind(ip).first();
  return row && now() - row.first_at < ATTEMPT_WINDOW && row.count >= MAX_ATTEMPTS;
}
async function noteFailure(env, ip) {
  await env.DB.prepare(
    `INSERT INTO login_attempts (ip, count, first_at) VALUES (?1, 1, ?2)
     ON CONFLICT(ip) DO UPDATE SET count = CASE WHEN ?2 - first_at > ?3 THEN 1 ELSE count + 1 END,
       first_at = CASE WHEN ?2 - first_at > ?3 THEN ?2 ELSE first_at END`
  ).bind(ip, now(), ATTEMPT_WINDOW).run();
}

async function getSetting(env, key) {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return r ? r.value : null;
}
async function setSetting(env, key, value) {
  if (value === null) return env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
  return env.DB.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).bind(key, value).run();
}

// ---------- rotas ----------

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (e) {
      if (e instanceof HttpError) return err(e.message, e.status);
      console.error(e);
      return err('Erro interno no servidor', 500);
    }
  },
};

async function route(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  const method = req.method;

  // Bloqueia POST de outros sites (o cookie já é SameSite=Strict; isto é a segunda trava).
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) return err('Origem não permitida', 403);
  }

  if (!env.LUNAR_SECRET && path !== '/setup') {
    return new Response('Configure o secret LUNAR_SECRET no Cloudflare (Workers > lunar > Settings > Variables and Secrets) e publique de novo.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }

  if (path === '/api/setup-status' && method === 'GET') {
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
    return json({ needsSetup: c.n === 0, secretSet: !!env.LUNAR_SECRET });
  }
  if (path === '/api/setup' && method === 'POST') return setup(req, env);
  if (path === '/api/login' && method === 'POST') return login(req, env);

  // O Workers Assets já serve /login a partir de login.html, /admin de admin.html etc.
  if (PUBLIC.has(path)) return env.ASSETS.fetch(req);

  const user = await currentUser(req, env);

  if (path.startsWith('/api/')) {
    if (!user) return err('Faça login de novo', 401);
    return api(req, env, user, path, method);
  }

  if (!user) return Response.redirect(url.origin + '/login', 302);
  if (path === '/admin' && user.role !== 'admin') return Response.redirect(url.origin + '/', 302);
  return env.ASSETS.fetch(req);
}

async function setup(req, env) {
  if (!env.LUNAR_SECRET) return err('O secret LUNAR_SECRET ainda não foi configurado', 503);
  const { key, username, password } = await readJson(req);
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  if (c.n > 0) return err('O administrador já foi criado', 409);
  if (typeof key !== 'string' || !safeEqual(key, env.LUNAR_SECRET)) return err('Chave de instalação incorreta', 403);
  if (!validUser(username)) return err('Usuário: 3 a 32 caracteres, letras, números, ponto, hífen ou _');
  if (!validPass(password)) return err('A senha precisa ter pelo menos 8 caracteres');
  const { hash, salt } = await hashPassword(password);
  const r = await env.DB.prepare("INSERT INTO users (username, pass_hash, salt, role) VALUES (?, ?, ?, 'admin')").bind(username, hash, salt).run();
  const token = await newSession(env, r.meta.last_row_id);
  return json({ ok: true }, 200, { 'set-cookie': cookieHeader(token, SESSION_SECS) });
}

async function login(req, env) {
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  if (await tooManyAttempts(env, ip)) return err('Muitas tentativas. Espere 15 minutos.', 429);
  const { username, password } = await readJson(req);
  if (typeof username !== 'string' || typeof password !== 'string') return err('Preencha usuário e senha');
  const u = await env.DB.prepare('SELECT id, pass_hash, salt, active FROM users WHERE username = ?').bind(username).first();
  // calcula o hash mesmo sem usuário, para o tempo de resposta não revelar quem existe
  const { hash } = await hashPassword(password, u ? u.salt : b64u(new Uint8Array(16)));
  if (!u || !u.active || !safeEqual(hash, u.pass_hash)) {
    await noteFailure(env, ip);
    return err('Usuário ou senha incorretos', 401);
  }
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  const token = await newSession(env, u.id);
  return json({ ok: true }, 200, { 'set-cookie': cookieHeader(token, SESSION_SECS) });
}

async function api(req, env, user, path, method) {
  if (path === '/api/me' && method === 'GET') {
    const [a, o] = await Promise.all([getSetting(env, 'anthropic_key'), getSetting(env, 'openai_key')]);
    return json({ id: user.id, username: user.username, role: user.role, ai: { claude: !!a, openai: !!o } });
  }
  if (path === '/api/logout' && method === 'POST') {
    const tok = getCookie(req);
    if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(tok)).run();
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader('', 0) });
  }
  if (path === '/api/password' && method === 'POST') {
    const { current, password } = await readJson(req);
    const u = await env.DB.prepare('SELECT pass_hash, salt FROM users WHERE id = ?').bind(user.id).first();
    const { hash } = await hashPassword(String(current || ''), u.salt);
    if (!safeEqual(hash, u.pass_hash)) return err('Senha atual incorreta', 403);
    if (!validPass(password)) return err('A nova senha precisa ter pelo menos 8 caracteres');
    const h = await hashPassword(password);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(h.hash, h.salt, user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(user.id, await sha256(getCookie(req))),
    ]);
    return json({ ok: true });
  }
  if (path === '/api/ai' && method === 'POST') return ai(req, env);

  if (path.startsWith('/api/admin/')) {
    if (user.role !== 'admin') return err('Só o administrador pode fazer isso', 403);
    return admin(req, env, user, path, method);
  }
  return err('Rota não encontrada', 404);
}

// ---------- admin ----------

async function admin(req, env, me, path, method) {
  if (path === '/api/admin/users' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, username, role, active, created_at, last_login FROM users ORDER BY username').all();
    return json({ users: results });
  }
  if (path === '/api/admin/users' && method === 'POST') {
    const { username, password, role = 'user' } = await readJson(req);
    if (!validUser(username)) return err('Usuário: 3 a 32 caracteres, letras, números, ponto, hífen ou _');
    if (!validPass(password)) return err('A senha precisa ter pelo menos 8 caracteres');
    if (!['admin', 'user'].includes(role)) return err('Papel inválido');
    const { hash, salt } = await hashPassword(password);
    try {
      await env.DB.prepare('INSERT INTO users (username, pass_hash, salt, role) VALUES (?, ?, ?, ?)').bind(username, hash, salt, role).run();
    } catch (e) {
      if (/UNIQUE/i.test(String(e))) return err('Esse usuário já existe', 409);
      throw e;
    }
    return json({ ok: true });
  }
  const m = path.match(/^\/api\/admin\/users\/(\d+)$/);
  if (m) {
    const id = +m[1];
    const target = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first();
    if (!target) return err('Usuário não encontrado', 404);
    const admins = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").first()).n;
    if (method === 'DELETE') {
      if (id === me.id) return err('Você não pode excluir a própria conta');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
        env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
      ]);
      return json({ ok: true });
    }
    if (method === 'PATCH') {
      const b = await readJson(req);
      const stmts = [];
      if (b.password !== undefined) {
        if (!validPass(b.password)) return err('A senha precisa ter pelo menos 8 caracteres');
        const h = await hashPassword(b.password);
        stmts.push(env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(h.hash, h.salt, id));
        stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id));
      }
      if (b.role !== undefined) {
        if (!['admin', 'user'].includes(b.role)) return err('Papel inválido');
        if (target.role === 'admin' && b.role === 'user' && (await admins()) <= 1) return err('Precisa existir pelo menos um administrador');
        stmts.push(env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(b.role, id));
      }
      if (b.active !== undefined) {
        if (id === me.id) return err('Você não pode desativar a própria conta');
        stmts.push(env.DB.prepare('UPDATE users SET active = ? WHERE id = ?').bind(b.active ? 1 : 0, id));
        if (!b.active) stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id));
      }
      if (stmts.length) await env.DB.batch(stmts);
      return json({ ok: true });
    }
  }
  if (path === '/api/admin/settings' && method === 'GET') {
    const out = {};
    for (const p of ['anthropic', 'openai']) {
      const sealed = await getSetting(env, p + '_key');
      let hint = null;
      if (sealed) { try { const k = await unseal(env, sealed); hint = '••••' + k.slice(-4); } catch { hint = 'ilegível (LUNAR_SECRET mudou?)'; } }
      out[p] = { set: !!sealed, hint, model: (await getSetting(env, p + '_model')) || DEFAULTS[p + '_model'] };
    }
    return json(out);
  }
  if (path === '/api/admin/settings' && method === 'PUT') {
    const b = await readJson(req);
    for (const p of ['anthropic', 'openai']) {
      const s = b[p];
      if (!s) continue;
      if (s.key === '') await setSetting(env, p + '_key', null);
      else if (typeof s.key === 'string') await setSetting(env, p + '_key', await seal(env, s.key.trim()));
      if (typeof s.model === 'string' && s.model.trim()) await setSetting(env, p + '_model', s.model.trim().slice(0, 100));
    }
    return json({ ok: true });
  }
  return err('Rota não encontrada', 404);
}

// ---------- assistente de IA ----------

const SYSTEM = `Você é o assistente de edição de fotos do Lunar, um editor de imagens em camadas.
Responda sempre em português do Brasil, de forma curta e prática.
Quando receber uma imagem, analise exposição, contraste, cor, nitidez, composição e o que o usuário pediu.
Se fizer sentido aplicar ajustes, termine a resposta com UM bloco de código marcado \`\`\`lunar-ops contendo um array JSON de operações, por exemplo:
\`\`\`lunar-ops
[{"op":"levels","black":12,"gamma":1.1,"white":245},{"op":"vibrance","vibrance":20,"saturation":0}]
\`\`\`
Operações aceitas (valores fora da faixa são cortados):
- brightnessContrast {brightness:-150..150, contrast:-100..100}
- levels {black:0..253, gamma:0.1..9.99, white:2..255}
- curves {points:[[entrada,saida],...] valores 0..255, inclua [0,y] e [255,y]}
- exposure {exposure:-5..5, offset:-0.5..0.5, gamma:0.1..9.99}
- hueSaturation {hue:-180..180, saturation:-100..100, lightness:-100..100}
- vibrance {vibrance:-100..100, saturation:-100..100}
- colorBalance {cyanRed:-100..100, magentaGreen:-100..100, yellowBlue:-100..100, range:"shadow"|"mid"|"high"}
- unsharpMask {amount:1..500, radius:0.1..250, threshold:0..255}
- gaussianBlur {radius:0.1..250}
- addNoise {amount:0..100, mono:true|false}
- vignette {amount:0..100, size:0..100}
- desaturate {}, sepia {amount:0..100}, invert {}, posterize {levels:2..255}, threshold {level:0..255}
Use valores moderados. Não invente operações fora da lista. Se não houver nada a aplicar, não inclua o bloco.`;

async function ai(req, env) {
  const { provider, messages, image } = await readJson(req);
  if (!['claude', 'openai'].includes(provider)) return err('Escolha Claude ou ChatGPT');
  if (!Array.isArray(messages) || !messages.length || messages.length > 30) return err('Conversa inválida');
  const msgs = messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: String(m.text || '').slice(0, 8000) }));
  if (msgs[msgs.length - 1].role !== 'user') return err('A última mensagem precisa ser do usuário');
  let img = null;
  if (image) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
    if (!m) return err('Imagem inválida');
    img = { type: m[1], data: m[2], url: image };
  }

  const prefix = provider === 'claude' ? 'anthropic' : 'openai';
  const sealed = await getSetting(env, prefix + '_key');
  if (!sealed) return err(`A chave da ${provider === 'claude' ? 'Claude' : 'OpenAI'} não foi cadastrada. Peça ao administrador.`, 412);
  const key = await unseal(env, sealed);
  const model = (await getSetting(env, prefix + '_model')) || DEFAULTS[prefix + '_model'];

  let res, data;
  if (provider === 'claude') {
    const content = (m, last) => (last && img
      ? [{ type: 'image', source: { type: 'base64', media_type: img.type, data: img.data } }, { type: 'text', text: m.text }]
      : m.text);
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 2000, system: SYSTEM, messages: msgs.map((m, i) => ({ role: m.role, content: content(m, i === msgs.length - 1) })) }),
    });
    data = await res.json().catch(() => ({}));
    if (!res.ok) return err('Claude respondeu com erro: ' + (data.error?.message || res.status), 502);
    return json({ text: (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n'), model });
  }

  const omsgs = [{ role: 'system', content: SYSTEM }, ...msgs.map((m, i) => ({
    role: m.role,
    content: i === msgs.length - 1 && img ? [{ type: 'text', text: m.text }, { type: 'image_url', image_url: { url: img.url } }] : m.text,
  }))];
  res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages: omsgs }),
  });
  data = await res.json().catch(() => ({}));
  if (!res.ok) return err('ChatGPT respondeu com erro: ' + (data.error?.message || res.status), 502);
  return json({ text: data.choices?.[0]?.message?.content || '', model });
}
