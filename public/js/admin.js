const $ = s => document.querySelector(s);
let me = null;

async function call(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { location.replace('/login'); throw new Error('Sessão expirada'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Erro ' + r.status);
  return j;
}
const fmt = s => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('pt-BR') : 'nunca');
const say = (el, t) => { $(el).textContent = t; if (t) setTimeout(() => { if ($(el).textContent === t) $(el).textContent = ''; }, 5000); };

async function loadUsers() {
  const { users } = await call('/api/admin/users');
  const tb = $('#users');
  tb.textContent = '';
  for (const u of users) {
    const tr = document.createElement('tr');
    const cell = (l, node) => { const td = document.createElement('td'); td.dataset.l = l; node instanceof Node ? td.append(node) : (td.textContent = node); tr.append(td); return td; };
    const name = document.createElement('strong'); name.textContent = u.username + (u.id === me.id ? ' (você)' : '');
    cell('Usuário', name);
    cell('Papel', u.role === 'admin' ? 'Administrador' : 'Usuário');
    const tag = document.createElement('span'); tag.className = 'tag' + (u.active ? ' on' : ''); tag.textContent = u.active ? 'Ativo' : 'Desativado';
    cell('Situação', tag);
    cell('Último acesso', fmt(u.last_login));
    const row = document.createElement('div'); row.className = 'row';
    const btn = (t, fn, cls = '') => { const b = document.createElement('button'); b.className = 'sm ' + cls; b.textContent = t; b.onclick = async () => { try { await fn(); await loadUsers(); } catch (e) { say('#um', e.message); } }; row.append(b); };
    btn('Nova senha', async () => {
      const p = await ask('Nova senha para ' + u.username + ' (mínimo 8 caracteres)');
      if (p) { await call('/api/admin/users/' + u.id, 'PATCH', { password: p }); say('#um', ''); }
    });
    if (u.id !== me.id) {
      btn(u.role === 'admin' ? 'Tornar usuário' : 'Tornar admin', () => call('/api/admin/users/' + u.id, 'PATCH', { role: u.role === 'admin' ? 'user' : 'admin' }));
      btn(u.active ? 'Desativar' : 'Ativar', () => call('/api/admin/users/' + u.id, 'PATCH', { active: !u.active }));
      btn('Excluir', async () => { if (await confirmBox('Excluir ' + u.username + '? Isso não pode ser desfeito.')) await call('/api/admin/users/' + u.id, 'DELETE'); }, 'bad');
    }
    cell('Ações', row);
    tb.append(tr);
  }
}

// Caixas próprias: alert/prompt/confirm podem estar bloqueados.
function box(html, withInput) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.style.cssText = 'border:1px solid var(--line);border-radius:12px;background:var(--pan);color:var(--ink);padding:20px;width:min(92vw,420px)';
    d.innerHTML = `<form method="dialog"><p style="margin:0 0 12px"></p>${withInput ? '<input type="password" style="width:100%;margin-bottom:12px" autocomplete="new-password">' : ''}<div style="display:flex;gap:8px"><button class="sm pri" value="ok">Confirmar</button><button class="sm" value="no">Cancelar</button></div></form>`;
    d.querySelector('p').textContent = html;
    document.body.append(d);
    d.addEventListener('close', () => { res(d.returnValue === 'ok' ? (withInput ? d.querySelector('input').value : true) : null); d.remove(); });
    d.showModal();
  });
}
const ask = t => box(t, true);
const confirmBox = t => box(t, false);

async function loadAI() {
  const s = await call('/api/admin/settings');
  $('#a-st').textContent = s.anthropic.set ? 'cadastrada ' + s.anthropic.hint : 'sem chave';
  $('#o-st').textContent = s.openai.set ? 'cadastrada ' + s.openai.hint : 'sem chave';
  $('#a-model').value = s.anthropic.model;
  $('#o-model').value = s.openai.model;
}

$('#newu').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await call('/api/admin/users', 'POST', { username: $('#nu').value.trim(), password: $('#np').value, role: $('#nr').value });
    $('#nu').value = $('#np').value = '';
    say('#um', '');
    await loadUsers();
  } catch (x) { say('#um', x.message); }
});

$('#aif').addEventListener('submit', async e => {
  e.preventDefault();
  const body = { anthropic: { model: $('#a-model').value }, openai: { model: $('#o-model').value } };
  if ($('#a-key').value.trim()) body.anthropic.key = $('#a-key').value.trim();
  if ($('#o-key').value.trim()) body.openai.key = $('#o-key').value.trim();
  try {
    await call('/api/admin/settings', 'PUT', body);
    $('#a-key').value = $('#o-key').value = '';
    await loadAI();
    say('#aok', 'Configurações salvas.');
  } catch (x) { say('#aerr', x.message); }
});
document.querySelectorAll('[data-clear]').forEach(b => b.addEventListener('click', async () => {
  if (!(await confirmBox('Remover a chave salva?'))) return;
  try { await call('/api/admin/settings', 'PUT', { [b.dataset.clear]: { key: '' } }); await loadAI(); say('#aok', 'Chave removida.'); }
  catch (x) { say('#aerr', x.message); }
}));

$('#pw').addEventListener('submit', async e => {
  e.preventDefault();
  try { await call('/api/password', 'POST', { current: $('#pc').value, password: $('#pn').value }); $('#pc').value = $('#pn').value = ''; say('#pok', 'Senha trocada.'); }
  catch (x) { say('#perr', x.message); }
});
$('#logout').addEventListener('click', async () => { await call('/api/logout', 'POST').catch(() => {}); location.replace('/login'); });

me = await call('/api/me');
$('#who').textContent = 'Conectado como ' + me.username;
await Promise.all([loadUsers(), loadAI()]);
