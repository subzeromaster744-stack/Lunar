// Assistente de IA: conversa com Claude ou ChatGPT pelo Worker (as chaves ficam no servidor)
// e aplica as operações sugeridas na camada ativa.
import * as D from './doc.js';
import * as P from './core/pixels.js';
import * as A from './app.js';

const $ = s => document.querySelector(s);
const { doc, mk } = D;
const convo = [];
let busy = false;

const QUICK = [
  ['Melhorar automaticamente', 'Analise a foto e aplique uma correção equilibrada de exposição, contraste e cor.'],
  ['Analisar composição', 'Comente a composição e o enquadramento e sugira um corte, sem aplicar ajustes.'],
  ['Mais quente', 'Deixe a foto com tons mais quentes e aconchegantes, sem exagero.'],
  ['P&B dramático', 'Transforme em preto e branco com contraste dramático.'],
  ['Recuperar sombras', 'As sombras estão escuras demais. Recupere detalhes nas áreas escuras.'],
];

// op -> function(data, w, h, params); values are clamped to the documented ranges
const c = (v, a, b, d = 0) => (Number.isFinite(+v) ? P.clamp(+v, a, b) : d);
const OPS = {
  brightnessContrast: (d, w, h, o) => P.brightnessContrast(d, c(o.brightness, -150, 150), c(o.contrast, -100, 100)),
  levels: (d, w, h, o) => { const b = c(o.black, 0, 253), wh = c(o.white, b + 2, 255, 255); P.applyLUT(d, P.levelsLUT(b, c(o.gamma, 0.1, 9.99, 1), wh)); },
  curves: (d, w, h, o) => { if (Array.isArray(o.points) && o.points.length >= 2) P.applyLUT(d, P.curveLUT(o.points.slice(0, 16).map(p => [c(p[0], 0, 255), c(p[1], 0, 255)]))); },
  exposure: (d, w, h, o) => P.exposure(d, c(o.exposure, -5, 5), c(o.offset, -0.5, 0.5), c(o.gamma, 0.1, 9.99, 1)),
  hueSaturation: (d, w, h, o) => P.hueSaturation(d, c(o.hue, -180, 180), c(o.saturation, -100, 100), c(o.lightness, -100, 100)),
  vibrance: (d, w, h, o) => P.vibrance(d, c(o.vibrance, -100, 100), c(o.saturation, -100, 100)),
  colorBalance: (d, w, h, o) => P.colorBalance(d, c(o.cyanRed, -100, 100), c(o.magentaGreen, -100, 100), c(o.yellowBlue, -100, 100), ['shadow', 'mid', 'high'].includes(o.range) ? o.range : 'mid'),
  unsharpMask: (d, w, h, o) => P.unsharpMask(d, w, h, c(o.amount, 1, 500, 80), c(o.radius, 0.1, 250, 1), c(o.threshold, 0, 255)),
  gaussianBlur: (d, w, h, o) => P.gaussianBlur(d, w, h, c(o.radius, 0.1, 250, 1)),
  addNoise: (d, w, h, o) => P.addNoise(d, c(o.amount, 0, 100), o.mono !== false),
  vignette: (d, w, h, o) => P.vignette(d, w, h, c(o.amount, 0, 100, 40), c(o.size, 0, 100, 40)),
  desaturate: d => P.desaturate(d),
  sepia: (d, w, h, o) => P.sepia(d, c(o.amount, 0, 100, 100)),
  invert: d => P.invert(d),
  posterize: (d, w, h, o) => P.posterize(d, c(o.levels, 2, 255, 4)),
  threshold: (d, w, h, o) => P.threshold(d, c(o.level, 0, 255, 128)),
};
const OP_NAMES = { brightnessContrast: 'Brilho e contraste', levels: 'Níveis', curves: 'Curvas', exposure: 'Exposição', hueSaturation: 'Matiz e saturação', vibrance: 'Vibração', colorBalance: 'Equilíbrio de cores', unsharpMask: 'Máscara de nitidez', gaussianBlur: 'Desfoque', addNoise: 'Ruído', vignette: 'Vinheta', desaturate: 'Preto e branco', sepia: 'Sépia', invert: 'Inverter', posterize: 'Posterizar', threshold: 'Limiar' };

export function parseReply(text) {
  const m = /```lunar-ops\s*([\s\S]*?)```/.exec(text);
  let ops = [];
  if (m) { try { const j = JSON.parse(m[1]); if (Array.isArray(j)) ops = j.filter(o => o && OPS[o.op]).slice(0, 12); } catch { /* model sent bad JSON: show text only */ } }
  return { text: text.replace(/```lunar-ops[\s\S]*?```/, '').trim(), ops };
}

function applyOps(ops, onNew) {
  const L = onNew ? null : D.active();
  let target = L;
  if (onNew) {
    // new layer holding an adjusted copy of everything, so the original stays untouched
    target = new D.Layer(doc.w, doc.h, 'Ajuste da IA');
    target.x.drawImage(D.flattened(), 0, 0);
    doc.layers.push(target); doc.active = doc.layers.length - 1;
  }
  if (!target) return;
  if (target.text) target.text = null;
  const r = D.region(), id = target.x.getImageData(r.x, r.y, r.w, r.h), orig = new Uint8ClampedArray(id.data);
  for (const o of ops) OPS[o.op](id.data, r.w, r.h, o);
  P.blendByMask(orig, id.data, D.maskIn(r));
  target.x.putImageData(id, r.x, r.y);
  D.commit('Assistente de IA', [target]);
  A.refresh();
  A.toast('Ajustes aplicados. Ctrl+Z desfaz.');
}

function snapshot() {
  const f = D.flattened(), k = Math.min(1, 1024 / Math.max(doc.w, doc.h)), w = Math.round(doc.w * k), h = Math.round(doc.h * k), cv = mk(w, h), x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(f, 0, 0, w, h);
  return cv.toDataURL('image/jpeg', 0.85);
}

function add(role, text, ops) {
  const el = document.createElement('div');
  el.className = 'msg ' + (role === 'user' ? 'me' : role === 'error' ? 'err' : '');
  el.textContent = text || (ops?.length ? 'Sugestão pronta.' : '');
  if (ops?.length) {
    const row = document.createElement('div');
    row.className = 'ops';
    const desc = document.createElement('div');
    desc.style.cssText = 'width:100%;color:var(--mute);font-size:13px';
    desc.textContent = 'Ajustes sugeridos: ' + ops.map(o => OP_NAMES[o.op]).join(', ');
    const b1 = document.createElement('button'); b1.className = 'btn pri'; b1.textContent = 'Aplicar na camada'; b1.onclick = () => applyOps(ops, false);
    const b2 = document.createElement('button'); b2.className = 'btn'; b2.textContent = 'Aplicar em nova camada'; b2.onclick = () => applyOps(ops, true);
    row.append(desc, b1, b2);
    el.append(row);
  }
  const log = $('#ai-log');
  log.append(el);
  log.scrollTop = log.scrollHeight;
}

async function send(q) {
  if (busy || !q.trim()) return;
  const provider = $('#ai-prov').value;
  if (!provider) { add('error', 'Nenhuma IA configurada. O administrador cadastra as chaves em Administração.'); return; }
  busy = true; $('#ai-send').disabled = true; $('#ai-send').textContent = 'Pensando…';
  add('user', q);
  convo.push({ role: 'user', text: q });
  try {
    const r = await fetch('/api/ai', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider, messages: convo.slice(-12), image: $('#ai-img').checked && doc.layers.length ? snapshot() : null }),
    });
    if (r.status === 401) { location.replace('/login'); return; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Erro ' + r.status);
    convo.push({ role: 'assistant', text: j.text });
    const { text, ops } = parseReply(j.text);
    add('assistant', text, ops);
  } catch (e) {
    convo.pop();
    add('error', e.message);
  } finally {
    busy = false; $('#ai-send').disabled = false; $('#ai-send').textContent = 'Enviar';
  }
}

export function initAI(me) {
  const opts = [me.ai?.claude && ['claude', 'Claude'], me.ai?.openai && ['openai', 'ChatGPT']].filter(Boolean);
  $('#p-ai').innerHTML = `
    <div id="ai-log"></div>
    <form id="ai-form">
      <div class="r">${QUICK.map(([l], i) => `<button type="button" class="btn" data-q="${i}">${l}</button>`).join('')}</div>
      <textarea id="ai-q" placeholder="Peça ajuda: “a pele ficou alaranjada, corrija” ou “o que melhorar nesta foto?”" aria-label="Mensagem para o assistente"></textarea>
      <div class="r">
        <select id="ai-prov" aria-label="Assistente">${opts.length ? opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('') : '<option value="">Sem IA configurada</option>'}</select>
        <label><input type="checkbox" id="ai-img" checked> Enviar a imagem</label>
        <button class="btn pri" id="ai-send" style="margin-left:auto">Enviar</button>
      </div>
    </form>`;
  if (!opts.length) add('assistant', me.role === 'admin' ? 'Cadastre a chave da Claude ou da OpenAI em Arquivo › Administração para usar o assistente.' : 'O administrador ainda não cadastrou as chaves de IA.');
  else add('assistant', 'Olá! Envio uma cópia reduzida da imagem junto com a sua pergunta. Quando eu sugerir ajustes, você pode aplicar com um clique e desfazer com Ctrl+Z.');
  $('#ai-form').addEventListener('submit', e => { e.preventDefault(); const q = $('#ai-q').value; $('#ai-q').value = ''; send(q); });
  $('#ai-q').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ai-form').requestSubmit(); } });
  $('#ai-form').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) send(QUICK[+b.dataset.q][1]); });
}
