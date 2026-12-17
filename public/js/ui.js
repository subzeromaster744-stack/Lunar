// Menus, panels, dialogs, commands and keyboard shortcuts.
import * as D from './doc.js';
import * as M from './core/mask.js';
import * as P from './core/pixels.js';
import * as A from './app.js';
import * as MOV from './motion.js';

const { doc, mk, ctx } = D;
const { S } = A;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

// ---------- tools column ----------

export const TOOLS = [
  ['move', 'Mover', 'V', 'M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3'],
  ['marquee', 'Letreiro (retângulo / elipse)', 'M', 'M4 7V4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4'],
  ['lasso', 'Laço (livre / poligonal)', 'L', 'M7 17c-3-1-4-4-3-7 1.5-4 7-6 11-5s6 4 4 7-7 4-10 3M7 17c-1 2 0 4 2 4'],
  ['wand', 'Varinha mágica', 'W', 'M4 20 15 9M15 4v2M20 9h-2M18.5 5.5l-1.4 1.4M12 7l1 1M16 11l1 1'],
  ['crop', 'Cortar', 'C', 'M6 2v16h16M2 6h16v16'],
  ['pick', 'Conta-gotas', 'I', 'M3 21l2-.5L15 10.5 13.5 9 3.5 19zM13 6.5l4.5 4.5M15 4.5a2.5 2.5 0 0 1 3.5 0l1 1a2.5 2.5 0 0 1 0 3.5L18 10.5 13.5 6z'],
  null,
  ['brush', 'Pincel', 'B', 'M3 21c3.5 0 6-1.5 6-4.5 0-1.5-1-2.5-2.5-2.5S4 15 4 17c0 1.5-.5 3-1 4zM9.5 14.5 20 4'],
  ['pencil', 'Lápis', 'N', 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'],
  ['eraser', 'Borracha', 'E', 'M7 21h13M4.5 15.5l9-9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 19H8.5z'],
  ['clone', 'Carimbo (Alt+clique define a origem)', 'S', 'M9 4h6v5l3 2v3H6v-3l3-2zM5 17h14v3H5z'],
  ['dodge', 'Subexposição / Superexposição', 'O', 'M12 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM12 15v6'],
  ['retouch', 'Dedo / Desfocar / Nitidez', 'R', 'M9 21v-8.5a1.5 1.5 0 0 1 3 0V11a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v4c0 3-2 5-5 5H9zM12 4v3M8 5l1.5 2.5M16 5l-1.5 2.5'],
  ['grad', 'Degradê', 'G', 'M4 4h16v16H4zM8 4v16M12 4v16M16 4v16'],
  ['fill', 'Balde de tinta', 'K', 'M5 12l6.5-6.5L18 12l-6.5 6.5zM5 12h13M20 16s1.5 2 1.5 3a1.5 1.5 0 0 1-3 0c0-1 1.5-3 1.5-3z'],
  null,
  ['text', 'Texto', 'T', 'M5 6V4h14v2M12 4v16M9 20h6'],
  ['shape', 'Formas', 'U', 'M4 4h9v9H4zM15.5 11a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z'],
  null,
  ['hand', 'Mão', 'H', 'M8 13V6a1.5 1.5 0 0 1 3 0v5m0-6.5a1.5 1.5 0 0 1 3 0V11m0-5a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7-2.5 0-4-1.2-5.5-3.5L4 15.5a1.6 1.6 0 0 1 2.6-1.8L8 15'],
  ['zoom', 'Zoom (Alt reduz)', 'Z', 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM20 20l-4.8-4.8M8 10.5h5M10.5 8v5'],
];
const toolName = id => TOOLS.find(t => t && t[0] === id)[1];

function buildTools() {
  $('#tools').innerHTML = TOOLS.map(t => t ? `<button data-t="${t[0]}" title="${t[1]} (${t[2]})" aria-label="${t[1]}">${svg(t[3])}</button>` : '<hr>').join('') +
    `<div id="chips"><button id="chip-fg" title="Cor principal (clique para editar)" aria-label="Cor principal"></button><button id="chip-bg" title="Cor secundária (clique para editar)" aria-label="Cor secundária"></button></div>
     <button data-c="swap" title="Trocar cores (X)" aria-label="Trocar cores" style="height:28px;font-size:15px">⇄</button>
     <button data-c="resetColors" title="Preto e branco (D)" aria-label="Cores padrão" style="height:28px;font-size:12px">P/B</button>`;
  $('#tools').addEventListener('click', e => {
    const b = e.target.closest('[data-t]');
    if (b) A.setTool(b.dataset.t);
    if (e.target.id === 'chip-fg') { colorTarget = 'fg'; panels(); }
    if (e.target.id === 'chip-bg') { colorTarget = 'bg'; panels(); }
  });
}

// ---------- options bar ----------

const rng = (t, k, label, min, max, unit = '', step = 1) =>
  `<label>${label}<input type="range" data-o="${t}.${k}" min="${min}" max="${max}" step="${step}" value="${S.o[t][k]}"><output>${S.o[t][k]}${unit}</output></label>`;
const num = (t, k, label, min, max, step = 1) => `<label>${label}<input type="number" data-o="${t}.${k}" min="${min}" max="${max}" step="${step}" value="${S.o[t][k]}"></label>`;
const chk = (t, k, label) => `<label><input type="checkbox" data-o="${t}.${k}" ${S.o[t][k] ? 'checked' : ''}>${label}</label>`;
const seg = (t, k, opts) => `<span class="seg">${opts.map(([v, l, tip]) => `<button data-seg="${t}.${k}" data-v="${v}" title="${tip || l}" aria-pressed="${S.o[t][k] === v}">${l}</button>`).join('')}</span>`;
const sel = (t, k, opts) => `<select data-o="${t}.${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(S.o[t][k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const MODES = [['new', '□', 'Nova seleção'], ['add', '＋', 'Adicionar (Shift)'], ['sub', '－', 'Subtrair (Alt)'], ['int', '∩', 'Interseção (Shift+Alt)']];
const RATIOS = [['free', 'Livre'], ['1', '1:1'], ['1.3333', '4:3'], ['1.5', '3:2'], ['1.7778', '16:9'], ['0.8', '4:5'], ['0.5625', '9:16']];
export const FONTS = ['Inter', 'Montserrat', 'Playfair Display', 'Bebas Neue', 'Roboto Mono', 'Caveat', 'Georgia', 'Arial', 'Times New Roman', 'Courier New', 'Impact'];

function options() {
  const t = S.tool, o = $('#opts');
  const tdef = TOOLS.find(x => x && x[0] === t);
  let h = `<span class="ticon" title="${toolName(t)}">${svg(tdef[3])}</span><span class="tn">${toolName(t)}</span><span class="sep"></span>`;
  if (S.xf) {
    const b = S.xf.box;
    h = `<span class="tn">Transformação livre</span>
      <label>X<input type="number" data-xf="cx" value="${Math.round(b.cx)}"></label><label>Y<input type="number" data-xf="cy" value="${Math.round(b.cy)}"></label>
      <label>L %<input type="number" data-xf="sw" value="${Math.round((b.w / S.xf.ow) * 1000) / 10}" step="0.1"></label><label>A %<input type="number" data-xf="sh" value="${Math.round((b.h / S.xf.oh) * 1000) / 10}" step="0.1"></label>
      <label>Ângulo<input type="number" data-xf="a" value="${Math.round((b.a * 1800) / Math.PI) / 10}" step="0.1"></label>
      <button class="btn" data-c="xfFlipH">Espelhar ↔</button><button class="btn" data-c="xfFlipV">Espelhar ↕</button>
      <button class="btn pri" data-c="xfOk">Confirmar (Enter)</button><button class="btn" data-c="xfNo">Cancelar (Esc)</button>
      <span style="color:var(--mute)">Shift mantém proporção · Alt a partir do centro · arraste fora da caixa para girar</span>`;
    o.innerHTML = h; return;
  }
  switch (t) {
    case 'brush': h += rng(t, 'size', 'Tamanho', 1, 1000, 'px') + rng(t, 'hard', 'Dureza', 0, 100, '%') + rng(t, 'op', 'Opacidade', 1, 100, '%') + rng(t, 'flow', 'Fluxo', 1, 100, '%') + rng(t, 'spacing', 'Espaçamento', 1, 100, '%'); break;
    case 'pencil': h += rng(t, 'size', 'Tamanho', 1, 200, 'px') + rng(t, 'op', 'Opacidade', 1, 100, '%'); break;
    case 'eraser': h += rng(t, 'size', 'Tamanho', 1, 1000, 'px') + rng(t, 'hard', 'Dureza', 0, 100, '%') + rng(t, 'op', 'Opacidade', 1, 100, '%') + rng(t, 'flow', 'Fluxo', 1, 100, '%'); break;
    case 'clone': h += rng(t, 'size', 'Tamanho', 1, 1000, 'px') + rng(t, 'hard', 'Dureza', 0, 100, '%') + rng(t, 'op', 'Opacidade', 1, 100, '%') + chk(t, 'all', 'Todas as camadas') + '<button class="btn" data-c="cloneReset">Realinhar origem</button>'; break;
    case 'dodge': h += seg(t, 'kind', [['dodge', 'Clarear'], ['burn', 'Escurecer']]) + rng(t, 'size', 'Tamanho', 1, 1000, 'px') + rng(t, 'hard', 'Dureza', 0, 100, '%') + rng(t, 'exposure', 'Exposição', 1, 100, '%'); break;
    case 'retouch': h += seg(t, 'kind', [['smudge', 'Dedo'], ['blur', 'Desfocar'], ['sharpen', 'Nitidez']]) + rng(t, 'size', 'Tamanho', 2, 500, 'px') + rng(t, 'hard', 'Dureza', 0, 100, '%') + rng(t, 'strength', 'Intensidade', 1, 100, '%'); break;
    case 'fill': h += rng(t, 'tol', 'Tolerância', 0, 255) + rng(t, 'op', 'Opacidade', 1, 100, '%') + chk(t, 'contig', 'Contíguo') + chk(t, 'all', 'Todas as camadas'); break;
    case 'grad': h += seg(t, 'type', [['linear', 'Linear'], ['radial', 'Radial']]) + sel(t, 'kind', [['fgbg', 'Principal → secundária'], ['fgtr', 'Principal → transparente']]) + chk(t, 'rev', 'Inverter') + rng(t, 'op', 'Opacidade', 1, 100, '%'); break;
    case 'marquee': h += seg(t, 'shape', [['rect', 'Retângulo'], ['ellipse', 'Elipse']]) + seg(t, 'mode', MODES) + num(t, 'feather', 'Suavizar px', 0, 250) + `<label>Proporção${sel(t, 'ratio', RATIOS)}</label>`; break;
    case 'lasso': h += seg(t, 'poly', [[false, 'Livre'], [true, 'Poligonal']]) + seg(t, 'mode', MODES) + num(t, 'feather', 'Suavizar px', 0, 250) + (S.o.lasso.poly ? '<span style="color:var(--mute)">Clique para pontos · duplo clique ou Enter fecha</span>' : ''); break;
    case 'wand': h += seg(t, 'mode', MODES) + rng(t, 'tol', 'Tolerância', 0, 255) + chk(t, 'contig', 'Contíguo') + chk(t, 'all', 'Todas as camadas'); break;
    case 'shape': h += seg(t, 'shape', [['rect', 'Retângulo'], ['round', 'Arredondado'], ['ellipse', 'Elipse'], ['star', 'Estrela'], ['line', 'Linha']]) + chk(t, 'fill', 'Preencher (principal)') + chk(t, 'stroke', 'Contorno (secundária)') + num(t, 'sw', 'Espessura', 1, 500) + (S.o.shape.shape === 'round' ? num(t, 'radius', 'Raio', 0, 2000) : '') + chk(t, 'newLayer', 'Nova camada'); break;
    case 'text': h += sel(t, 'family', FONTS.map(f => [f, f])) + num(t, 'size', 'Tamanho', 4, 2000) + seg(t, 'bold', [[true, '<b>N</b>', 'Negrito']]) + seg(t, 'italic', [[true, '<i>I</i>', 'Itálico']]) + seg(t, 'align', [['left', '⟸', 'Esquerda'], ['center', '⟺', 'Centro'], ['right', '⟹', 'Direita']]) + num(t, 'leading', 'Entrelinha', 0.5, 4, 0.05) + num(t, 'tracking', 'Espaçamento', -50, 200) + (S.edit ? '<button class="btn pri" data-c="textOk">Confirmar (Ctrl+Enter)</button>' : '<span style="color:var(--mute)">Clique na imagem para escrever · clique num texto para editar</span>'); break;
    case 'pick': h += sel(t, 'sample', [[1, 'Ponto'], [3, 'Média 3×3'], [5, 'Média 5×5'], [11, 'Média 11×11']]) + chk(t, 'all', 'Todas as camadas') + '<span style="color:var(--mute)">Alt+clique define a cor secundária</span>'; break;
    case 'crop': h += `<label>Proporção${sel(t, 'ratio', RATIOS)}</label>` + (S.crop ? '<button class="btn pri" data-c="cropOk">Aplicar (Enter)</button><button class="btn" data-c="cropNo">Cancelar (Esc)</button>' : '<span style="color:var(--mute)">Arraste a área que vai ficar · pode passar da borda para aumentar a tela</span>'); break;
    case 'move': h += chk(t, 'auto', 'Selecionar camada pelo clique') + '<span style="color:var(--mute)">Setas movem 1 px (Shift: 10 px) · Ctrl+T transforma</span><button class="btn" data-c="transform">Transformação livre</button>'; break;
    case 'hand': h += '<span style="color:var(--mute)">Arraste para navegar · espaço vira a mão em qualquer ferramenta</span><button class="btn" data-c="fit">Ajustar à tela</button><button class="btn" data-c="actual">100%</button>'; break;
    case 'zoom': h += '<button class="btn" data-c="zoomIn">Aumentar</button><button class="btn" data-c="zoomOut">Reduzir</button><button class="btn" data-c="fit">Ajustar à tela</button><button class="btn" data-c="actual">100%</button>'; break;
  }
  o.innerHTML = h;
}
function setOpt(path, v) {
  const [t, k] = path.split('.');
  S.o[t][k] = v;
  if (t === 'text' && S.edit) { S.edit.L.text[k] = v; A.styleText(); }
  if (t === 'crop' && k === 'ratio' && S.crop && v !== 'free') { S.crop.h = S.crop.w / +v; A.drawOverlay(); }
}
function bindOptions() {
  const o = $('#opts');
  o.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.xf) return xfInput(el);
    if (!el.dataset.o) return;
    const v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : +el.value;
    setOpt(el.dataset.o, v);
    if (el.type === 'range') el.nextElementSibling.textContent = el.value + (el.nextElementSibling.textContent.match(/\D+$/) || [''])[0];
    A.drawOverlay();
  });
  o.addEventListener('click', e => {
    const b = e.target.closest('[data-seg]');
    if (!b) return;
    const [t, k] = b.dataset.seg.split('.'), raw = b.dataset.v, cur = S.o[t][k];
    let v = raw === 'true' ? true : raw === 'false' ? false : raw;
    if (typeof cur === 'boolean' && b.parentElement.children.length === 1) v = !cur; // single toggle
    setOpt(b.dataset.seg, v);
    options();
  });
}
function xfInput(el) {
  const b = S.xf.box, v = +el.value;
  if (!isFinite(v)) return;
  if (el.dataset.xf === 'cx') b.cx = v;
  if (el.dataset.xf === 'cy') b.cy = v;
  if (el.dataset.xf === 'sw') b.w = (Math.sign(b.w) || 1) * Math.abs((S.xf.ow * v) / 100);
  if (el.dataset.xf === 'sh') b.h = (Math.sign(b.h) || 1) * Math.abs((S.xf.oh * v) / 100);
  if (el.dataset.xf === 'a') b.a = (v * Math.PI) / 180;
  A.previewTransform();
}

// ---------- colour panel ----------

let colorTarget = 'fg', hsv = [0, 0, 0], recent = [];
const SWATCHES = ['#000000', '#404040', '#808080', '#bfbfbf', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#1e88e5', '#8e24aa', '#6d4c41', '#f8bbd0', '#ffe0b2', '#fff9c4', '#c8e6c9', '#b2ebf2', '#bbdefb', '#e1bee7', '#3e2723', '#1b5e20', '#0d47a1', '#4a148c'];

function buildColor() {
  $('#p-color').innerHTML = `<canvas id="sv" width="256" height="140"></canvas><canvas id="hue" width="256" height="14"></canvas>
    <div class="crow"><span class="sw" id="cur-sw"></span><input id="hex" aria-label="Hex" maxlength="7"><input id="cr" type="number" min="0" max="255" aria-label="Vermelho"><input id="cg" type="number" min="0" max="255" aria-label="Verde"><input id="cb" type="number" min="0" max="255" aria-label="Azul"></div>
`;
  $('#p-swatch').innerHTML = '<div id="swatches"></div><p style="color:var(--mute);margin:8px 0 0;font-size:12px">Clique: cor principal · botão direito: cor secundária</p>';
  const sv = $('#sv'), hue = $('#hue');
  const hx = hue.getContext('2d'), g = hx.createLinearGradient(0, 0, 256, 0);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
  hx.fillStyle = g; hx.fillRect(0, 0, 256, 14);
  const drag = (el, fn) => el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId); fn(e);
    const mv = ev => fn(ev), up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); pushRecent(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
  drag(sv, e => { const r = sv.getBoundingClientRect(); hsv[1] = P.clamp((e.clientX - r.left) / r.width, 0, 1); hsv[2] = 1 - P.clamp((e.clientY - r.top) / r.height, 0, 1); setColor(P.hsvToRgb(...hsv), true); });
  drag(hue, e => { const r = hue.getBoundingClientRect(); hsv[0] = P.clamp((e.clientX - r.left) / r.width, 0, 0.9999) * 360; setColor(P.hsvToRgb(...hsv), true); });
  $('#hex').addEventListener('change', e => { const c = P.hexToRgb(e.target.value); if (c) { setColor(c); pushRecent(); } });
  for (const id of ['cr', 'cg', 'cb']) $('#' + id).addEventListener('change', () => { setColor(['cr', 'cg', 'cb'].map(i => P.clamp(+$('#' + i).value | 0))); pushRecent(); });
  $('#swatches').addEventListener('click', e => { const c = e.target.dataset.sw; if (c) setColor(P.hexToRgb(c)); });
  $('#swatches').addEventListener('contextmenu', e => { const c = e.target.dataset.sw; if (c) { e.preventDefault(); S.bg = P.hexToRgb(c); panels(); } });
}
function pushRecent() { const h = P.rgbToHex(...S[colorTarget]); recent = [h, ...recent.filter(x => x !== h)].slice(0, 12); drawSwatches(); }
function drawSwatches() { $('#swatches').innerHTML = [...recent, ...SWATCHES].slice(0, 36).map(c => `<button data-sw="${c}" style="background:${c}" title="${c} (botão direito: cor secundária)" aria-label="Cor ${c}"></button>`).join(''); }
function setColor(rgb, keepHsv) {
  S[colorTarget] = rgb;
  if (!keepHsv) { const h = P.rgbToHsv(...rgb); hsv = [h[1] ? h[0] : hsv[0], h[1], h[2]]; }
  if (S.edit && colorTarget === 'fg') { S.edit.L.text.color = A.fgHex(); A.styleText(); }
  drawColor();
}
function drawColor() {
  const c = S[colorTarget], hex = P.rgbToHex(...c);
  const sv = $('#sv'), x = sv.getContext('2d');
  x.fillStyle = `hsl(${hsv[0]},100%,50%)`; x.fillRect(0, 0, 256, 140);
  let g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 140);
  g = x.createLinearGradient(0, 0, 0, 140); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 256, 140);
  const px = hsv[1] * 256, py = (1 - hsv[2]) * 140;
  x.lineWidth = 2; x.strokeStyle = hsv[2] > 0.5 ? '#000' : '#fff'; x.beginPath(); x.arc(px, py, 6, 0, 7); x.stroke();
  const hx = $('#hue').getContext('2d'), hp = (hsv[0] / 360) * 256;
  const gg = hx.createLinearGradient(0, 0, 256, 0); for (let i = 0; i <= 6; i++) gg.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
  hx.fillStyle = gg; hx.fillRect(0, 0, 256, 14); hx.fillStyle = '#fff'; hx.fillRect(hp - 2, 0, 4, 14); hx.strokeRect(hp - 2, 0, 4, 14);
  if (document.activeElement !== $('#hex')) $('#hex').value = hex;
  ['cr', 'cg', 'cb'].forEach((id, i) => { if (document.activeElement !== $('#' + id)) $('#' + id).value = c[i]; });
  $('#cur-sw').style.background = hex;
  $('#chip-fg').style.background = A.fgHex();
  $('#chip-bg').style.background = A.bgHex();
  $('#chip-fg').style.outline = colorTarget === 'fg' ? '2px solid var(--acc)' : '';
  $('#chip-bg').style.outline = colorTarget === 'bg' ? '2px solid var(--acc)' : '';
}

// ---------- histogram ----------

let histT = 0;
function buildHisto() {
  $('#p-histo').innerHTML = `<canvas id="histo" width="256" height="110"></canvas><div style="display:flex;gap:8px;align-items:center;margin-top:6px;color:var(--mute)">Canal <select id="hch" style="padding:4px;border:1px solid var(--line);border-radius:6px;background:var(--pan2)"><option value="rgb">RGB</option><option value="l">Luminosidade</option><option value="r">Vermelho</option><option value="g">Verde</option><option value="b">Azul</option></select></div>`;
  $('#hch').addEventListener('change', drawHisto);
}
function scheduleHisto() { if ($('#p-histo').hidden) return; clearTimeout(histT); histT = setTimeout(drawHisto, 300); }

// ---------- navigator ----------

function buildNav() {
  $('#p-nav').innerHTML = '<canvas id="navc" aria-label="Navegador: clique para centralizar a vista"></canvas><div class="navz"><button class="btn" data-c="zoomOut" aria-label="Reduzir">−</button><input type="range" id="navz" min="-4.6" max="4.1" step="0.01" aria-label="Zoom"><button class="btn" data-c="zoomIn" aria-label="Aumentar">+</button></div>';
  const c = $('#navc');
  const go = e => {
    const r = c.getBoundingClientRect(), k = navK(c), ox = (c.clientWidth - doc.w * k) / 2, oy = (c.clientHeight - doc.h * k) / 2;
    const px = (e.clientX - r.left - ox) / k, py = (e.clientY - r.top - oy) / k;
    S.ox = A.vp.clientWidth / 2 - px * S.zoom; S.oy = A.vp.clientHeight / 2 - py * S.zoom; A.placeBoard();
  };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); go(e); c.onpointermove = go; c.onpointerup = () => (c.onpointermove = null); });
  $('#navz').addEventListener('input', e => A.setZoom(Math.exp(+e.target.value)));
}
const navK = c => Math.min(c.clientWidth / doc.w, c.clientHeight / doc.h);
let navRaf = 0;
function drawNav() {
  if ($('#p-nav').hidden || navRaf) return;
  navRaf = requestAnimationFrame(() => {
    navRaf = 0;
    const c = $('#navc'), dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (!W || !doc.w) return;
    c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext('2d'), k = navK(c), ox = (W - doc.w * k) / 2, oy = (H - doc.h * k) / 2;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.drawImage(A.view, ox, oy, doc.w * k, doc.h * k);
    const vx = (-S.ox / S.zoom) * k + ox, vy = (-S.oy / S.zoom) * k + oy, vw = (A.vp.clientWidth / S.zoom) * k, vh = (A.vp.clientHeight / S.zoom) * k;
    x.strokeStyle = '#ff4d4d'; x.lineWidth = 1.5; x.strokeRect(vx, vy, vw, vh);
    if (document.activeElement !== $('#navz')) $('#navz').value = Math.log(S.zoom);
  });
}

// ---------- adjustments pane ----------

const ADJ_ICONS = [
  ['adj_brightness', 'Brilho e contraste', 'M12 7a5 5 0 1 0 0 10zM12 7a5 5 0 0 1 0 10M12 2v2M12 20v2M2 12h2M20 12h2'],
  ['adj_levels', 'Níveis', 'M3 20h18M4 20l4-9 3 5 3-8 3 6 3-3v9'],
  ['adj_curves', 'Curvas', 'M4 20h16V4H4zM4 20C10 20 9 6 20 4'],
  ['adj_exposure', 'Exposição', 'M4 4h16v16H4zM4 20 20 4M7 8h4M9 6v4M13 16h4'],
  ['adj_vibrance', 'Vibração', 'M12 3 21 20H3z'],
  ['adj_hueSat', 'Matiz e saturação', 'M3 5h18M3 12h18M3 19h18M8 3v4M15 10v4M11 17v4'],
  ['adj_balance', 'Equilíbrio de cores', 'M12 4v16M5 8h14M5 8l-2 6h4zM19 8l-2 6h4zM8 20h8'],
  ['adj_bw', 'Preto e branco', 'M4 4h16v16H4zM4 4l16 16'],
  ['adj_sepia', 'Sépia', 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3'],
  ['adj_invert', 'Inverter', 'M4 4h16v16H4zM12 4v16M14 8h4M14 12h4'],
  ['adj_posterize', 'Posterizar', 'M4 4h16v16H4zM4 9h16M4 14h16M9 4v16M14 4v16'],
  ['adj_threshold', 'Limiar', 'M4 4h16v16H4zM12 4c-4 4 4 12 0 16'],
  ['adj_gmap', 'Mapa de degradê', 'M4 8h16v8H4zM8 8v8M12 8v8M16 8v8'],
];
function buildAdj() {
  $('#p-adj').innerHTML = `<p>Aplicar um ajuste na camada ativa</p><div class="adjgrid">${ADJ_ICONS.map(([c, n, d]) => `<button data-c="${c}" title="${n}" aria-label="${n}">${svg(d)}</button>`).join('')}</div>`;
}
function textSize(k) {
  const L = S.edit?.L || D.active();
  if (!L?.text) return;
  L.text.size = Math.max(4, Math.round(L.text.size * k));
  S.o.text.size = L.text.size;
  if (S.edit) A.styleText(); else { D.renderText(L); D.commit('Tamanho da fonte', [L]); A.refresh(); }
  options();
}
function showPane(id) {
  document.body.classList.remove('noside');
  const dk = $('#' + id).closest('.dock');
  dk.classList.remove('min');
  dk.show(id);
}

// ---------- tabbed docks ----------

function bindDocks() {
  document.querySelectorAll('.dock').forEach(dk => {
    const show = id => {
      dk.querySelectorAll('.pane').forEach(p => (p.hidden = p.id !== id));
      dk.querySelectorAll('[data-pane]').forEach(b => b.setAttribute('aria-selected', b.dataset.pane === id));
      try { localStorage.setItem('lunar-dock-' + dk.dataset.dock, id); } catch { /* storage off */ }
      if (id === 'p-histo') drawHisto();
      if (id === 'p-nav') drawNav();
    };
    dk.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-pane]'); if (b) show(b.dataset.pane); });
    let saved = null;
    try { saved = localStorage.getItem('lunar-dock-' + dk.dataset.dock); } catch { /* storage off */ }
    show(saved && dk.querySelector('#' + saved) ? saved : dk.querySelector('[data-pane]').dataset.pane);
    dk.show = show;
  });
}

// ---------- document tabs ----------

const tabs = [];
let cur = 0;
const stateOf = () => ({ doc: { ...doc }, hist: { states: D.history.states, idx: D.history.idx }, view: { zoom: S.zoom, ox: S.ox, oy: S.oy } });
function applyState(st) {
  Object.assign(doc, st.doc);
  D.history.states = st.hist.states; D.history.idx = st.hist.idx;
  Object.assign(S, st.view);
  A.placeBoard(); A.refresh();
}
// Before building a new document: keep the current one in its tab, unless it is untouched.
function openTab() {
  A.cancelInteractions(); A.commitText();
  if (!tabs.length) { tabs.push(null); cur = 0; return; }
  if (!doc.dirty && D.history.states.length <= 1) return;
  tabs[cur] = stateOf();
  tabs.push(null);
  cur = tabs.length - 1;
}
function switchTab(i) {
  if (i === cur || !tabs[i]) return;
  A.cancelInteractions(); A.commitText();
  tabs[cur] = stateOf();
  cur = i;
  applyState(tabs[i]);
}
async function closeTab(i) {
  if (i !== cur) switchTab(i);
  if (doc.dirty && !(await confirmBox('Fechar documento', `“${doc.name}” tem alterações não salvas.`))) return;
  if (tabs.length === 1) { tabs.length = 0; newDocument(1600, 1000, '#ffffff'); welcome(true); return; }
  tabs.splice(cur, 1);
  cur = Math.min(cur, tabs.length - 1);
  applyState(tabs[cur]);
}
function drawTabs() {
  const box = $('#doctabs');
  box.innerHTML = tabs.map((t, i) => {
    const d = i === cur ? doc : t.doc;
    return `<div class="tab${i === cur ? ' on' : ''}" role="tab" aria-selected="${i === cur}" data-tab="${i}" title="${esc(d.name)} — ${d.w} × ${d.h}"><span>${esc(d.name)} @ ${Math.round((i === cur ? S.zoom : t.view.zoom) * 100)}% (RGB/8)${d.dirty ? '*' : ''}</span><button data-close="${i}" aria-label="Fechar ${esc(d.name)}">×</button></div>`;
  }).join('') + '<button class="add" data-c="new" aria-label="Novo documento" title="Novo documento (Alt+N)">＋</button>';
}
function bindTabs() {
  $('#doctabs').addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c) { closeTab(+c.dataset.close); return; }
    const t = e.target.closest('[data-tab]');
    if (t) switchTab(+t.dataset.tab);
  });
  $('#doctabs').addEventListener('auxclick', e => { const t = e.target.closest('[data-tab]'); if (t && e.button === 1) closeTab(+t.dataset.tab); });
}
const anyDirty = () => doc.dirty || tabs.some((t, i) => i !== cur && t?.doc.dirty);
function drawHisto() {
  const v = A.view, k = Math.min(1, 400 / Math.max(v.width, v.height)), c = mk(Math.max(1, v.width * k), Math.max(1, v.height * k));
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  const h = P.histogram(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), ch = $('#hch').value;
  const x = $('#histo').getContext('2d');
  x.clearRect(0, 0, 256, 110);
  const series = ch === 'rgb' ? [['r', '#ff4d4d'], ['g', '#4dd36a'], ['b', '#4d8bff']] : [[ch, ch === 'l' ? '#8d95a5' : { r: '#ff4d4d', g: '#4dd36a', b: '#4d8bff' }[ch]]];
  const max = Math.max(1, ...series.flatMap(([s]) => [...h[s]].sort((a, b) => b - a).slice(2, 3)));
  x.globalCompositeOperation = ch === 'rgb' ? 'screen' : 'source-over';
  for (const [s, col] of series) {
    x.fillStyle = col; x.globalAlpha = ch === 'rgb' ? 0.8 : 1;
    for (let i = 0; i < 256; i++) { const hh = Math.min(110, (h[s][i] / max) * 110); x.fillRect(i, 110 - hh, 1, hh); }
  }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
}

// ---------- layers panel ----------

const EYE = svg('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z');
const EYEX = svg('M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7c1.9 0 3.6-.7 5-1.6');
let dragFrom = -1;

let lyFilter = 'all';
function buildLayers() {
  $('#p-layers').innerHTML = `
    <div class="lyrow"><select id="lkind" class="grow" aria-label="Filtrar camadas"><option value="all">Tipo: todas</option><option value="pixel">Pixels</option><option value="text">Texto</option><option value="mask">Com máscara</option><option value="fx">Com estilos</option><option value="vis">Visíveis</option></select></div>
    <div class="lyrow"><select id="lblend" class="grow" aria-label="Modo de mesclagem">${D.BLENDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      Opacidade:<input id="lop" type="number" min="0" max="100" aria-label="Opacidade da camada"></div>
    <div class="lyrow">Travar:
      <button class="lkb" id="lk-alpha" title="Travar pixels transparentes (/)" aria-label="Travar pixels transparentes">${svg('M4 4h7v7H4zM13 13h7v7h-7z')}</button>
      <button class="lkb" id="lk-all" title="Travar tudo" aria-label="Travar tudo">${svg('M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z')}</button>
      <span class="grow"></span>Preench.:<input id="lfill" type="number" min="0" max="100" aria-label="Preenchimento da camada"></div>
    <div id="lylist" role="listbox" aria-label="Camadas"></div>
    <div class="lyfoot">
      <button data-c="styles" title="Estilos de camada" aria-label="Estilos de camada" style="font-style:italic;font-weight:600">fx</button>
      <button data-c="addMask" title="Adicionar máscara" aria-label="Adicionar máscara">${svg('M4 5h16v14H4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z')}</button>
      <button data-c="adjPane" title="Ajustes" aria-label="Ajustes">${svg('M12 4a8 8 0 1 0 0 16zM12 4a8 8 0 0 1 0 16')}</button>
      <button data-c="mergeDown" title="Mesclar abaixo (Ctrl+E)" aria-label="Mesclar abaixo">${svg('M12 4v12M7 11l5 5 5-5M5 20h14')}</button>
      <button data-c="dupLayer" title="Duplicar camada (Ctrl+J)" aria-label="Duplicar camada">${svg('M8 8h11v11H8zM5 16V5h11')}</button>
      <button data-c="newLayer" title="Nova camada (Ctrl+Shift+N)" aria-label="Nova camada">${svg('M5 5h14v14H5zM12 9v6M9 12h6')}</button>
      <button data-c="delLayer" title="Excluir camada" aria-label="Excluir camada">${svg('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13')}</button>
    </div>`;
  $('#lkind').addEventListener('change', e => { lyFilter = e.target.value; drawLayers(); });
  $('#lfill').addEventListener('change', e => { const L = D.active(); if (L) { L.fill = P.clamp(+e.target.value, 0, 100) / 100; D.commit('Preenchimento', []); A.refresh(); } });
  $('#lk-alpha').addEventListener('click', () => cmd('lockAlpha'));
  $('#lk-all').addEventListener('click', () => { const L = D.active(); if (!L) return; L.locked = !L.locked; D.commit(L.locked ? 'Travar camada' : 'Destravar camada', []); panels(); });
  $('#lblend').addEventListener('change', e => { const L = D.active(); if (L) { L.blend = e.target.value; D.commit('Modo de mesclagem', []); A.refresh(); } });
  $('#lop').addEventListener('change', e => { const L = D.active(); if (L) { L.opacity = P.clamp(+e.target.value, 0, 100) / 100; D.commit('Opacidade', []); A.refresh(); } });
}
function drawLayers() {
  const box = $('#lylist'), L0 = D.active();
  box.textContent = '';
  const show = L => ({ all: true, pixel: !L.text, text: !!L.text, mask: !!L.mask, fx: Object.values(L.fx).some(f => f?.on), vis: L.visible }[lyFilter]);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    if (!show(doc.layers[i])) continue;
    const L = doc.layers[i], row = document.createElement('div');
    row.className = 'ly' + (i === doc.active ? ' on' : '') + (L.visible ? '' : ' hid') + (L.mask ? ' hasmask' : '');
    row.draggable = true; row.setAttribute('role', 'option'); row.setAttribute('aria-selected', i === doc.active);
    const eye = document.createElement('button');
    eye.className = 'eye'; eye.innerHTML = L.visible ? EYE : EYEX; eye.setAttribute('aria-label', (L.visible ? 'Ocultar ' : 'Mostrar ') + L.name);
    eye.onclick = e => { e.stopPropagation(); if (e.altKey) { const solo = doc.layers.every(l => l === L || !l.visible); doc.layers.forEach(l => (l.visible = solo || l === L)); } else L.visible = !L.visible; D.commit('Visibilidade', []); A.refresh(); };
    const th = thumb(L.c, L.text ? null : undefined);
    if (i === doc.active && !doc.editMask) th.classList.add('sel');
    th.title = 'Ctrl+clique: selecionar o conteúdo da camada';
    th.onclick = e => { if (e.ctrlKey || e.metaKey) { A.applySelection(M.alphaMask(L.x.getImageData(0, 0, doc.w, doc.h).data), e.shiftKey ? 'add' : 'new', 0, 'Carregar seleção'); return; } doc.editMask = false; };
    const mk_ = L.mask ? thumb(L.mask, '#000') : document.createElement('canvas');
    mk_.classList.add('mk');
    if (L.mask && i === doc.active && doc.editMask) mk_.classList.add('sel');
    if (L.mask) { mk_.title = 'Máscara: clique para pintar nela · Shift+clique liga/desliga'; mk_.onclick = e => { if (e.shiftKey) { e.stopPropagation(); L.maskOn = !L.maskOn; D.commit(L.maskOn ? 'Ativar máscara' : 'Desativar máscara', []); A.refresh(); return; } doc.editMask = true; }; if (!L.maskOn) mk_.style.opacity = '.35'; }
    const nm = document.createElement('span');
    nm.className = 'nm'; nm.textContent = (L.text ? 'T  ' : '') + L.name;
    nm.ondblclick = () => rename(L, nm);
    const fx = document.createElement('span');
    fx.className = 'fx'; fx.textContent = Object.values(L.fx).some(f => f?.on) ? 'fx' : '';
    fx.ondblclick = () => cmd('styles');
    const lk = document.createElement('span');
    lk.className = 'lkd'; lk.innerHTML = L.locked ? svg('M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z') : L.lockAlpha ? svg('M4 4h7v7H4zM13 13h7v7h-7z') : '';
    lk.style.cssText = 'width:16px;height:16px;display:grid';
    lk.querySelector('svg')?.setAttribute('style', 'width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8');
    row.append(eye, th, mk_, nm, fx, lk);
    row.onclick = () => { if (doc.active !== i) { A.commitText(); doc.active = i; if (!doc.layers[i].mask) doc.editMask = false; } panels(); };
    row.ondragstart = e => { dragFrom = i; row.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; };
    row.ondragend = () => row.classList.remove('drag');
    row.ondragover = e => { e.preventDefault(); row.classList.add('dropb'); };
    row.ondragleave = () => row.classList.remove('dropb');
    row.ondrop = e => { e.preventDefault(); row.classList.remove('dropb'); moveLayer(dragFrom, i); };
    box.append(row);
  }
  if (L0) {
    $('#lblend').value = L0.blend; $('#lop').value = Math.round(L0.opacity * 100); $('#lfill').value = Math.round((L0.fill ?? 1) * 100);
    $('#lk-alpha').setAttribute('aria-pressed', !!L0.lockAlpha); $('#lk-all').setAttribute('aria-pressed', !!L0.locked);
  }
}
function thumb(src, bg) {
  const c = mk(88, 66), x = c.getContext('2d'), k = Math.min(88 / src.width, 66 / src.height);
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, 88, 66); }
  x.drawImage(src, (88 - src.width * k) / 2, (66 - src.height * k) / 2, src.width * k, src.height * k);
  return c;
}
function rename(L, nm) {
  const inp = document.createElement('input');
  inp.value = L.name;
  nm.textContent = ''; nm.append(inp); inp.focus(); inp.select();
  const done = () => { const v = inp.value.trim(); if (v && v !== L.name) { L.name = v; D.commit('Renomear camada', []); } panels(); };
  inp.onblur = done;
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = L.name; inp.blur(); } };
}
function moveLayer(from, to) {
  if (from < 0 || to < 0 || from === to || from >= doc.layers.length || to >= doc.layers.length) return;
  const [L] = doc.layers.splice(from, 1);
  doc.layers.splice(to, 0, L);
  doc.active = to;
  D.commit('Ordem das camadas', []);
  A.refresh();
}

// ---------- history panel ----------

function drawHistory() {
  const h = D.history;
  $('#p-history').innerHTML = `<div id="hist">${h.states.map((s, i) => `<button data-h="${i}" class="${i === h.idx ? 'on' : i > h.idx ? 'future' : ''}">${esc(s.name)}</button>`).join('')}</div>`;
  const on = $('#hist .on'); on?.scrollIntoView({ block: 'nearest' });
}

// ---------- status ----------

function status(p) {
  if (tabs.length) drawTabs();
  if (document.activeElement !== $('#st-zoomin')) $('#st-zoomin').value = Math.round(S.zoom * 1000) / 10 + '%';
  const mb = n => (n / 1048576).toFixed(1).replace('.', ',') + 'M';
  $('#st-size').textContent = `${doc.w} × ${doc.h} px   Doc: ${mb(doc.w * doc.h * 4)}/${mb(doc.w * doc.h * 4 * doc.layers.length)}`;
  if (p === undefined) return;
  if (!p) { $('#st-pos').textContent = ''; $('#st-rgb').textContent = ''; return; }
  const x = Math.floor(p.x), y = Math.floor(p.y);
  $('#st-pos').textContent = `X ${x}  Y ${y}`;
  if (x >= 0 && y >= 0 && x < doc.w && y < doc.h) {
    const d = A.view.getContext('2d', { willReadFrequently: true }).getImageData(x, y, 1, 1).data;
    $('#st-rgb').textContent = d[3] ? `R ${d[0]}  G ${d[1]}  B ${d[2]}${d[3] < 255 ? '  A ' + Math.round(d[3] / 2.55) + '%' : ''}` : 'transparente';
  } else $('#st-rgb').textContent = '';
}

export function panels() {
  drawLayers();
  drawHistory();
  drawColor();
  document.querySelectorAll('#tools [data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === S.tool));
  $('#st-hint').textContent = doc.editMask ? 'Pintando na máscara — preto oculta, branco revela' : doc.sel ? 'Seleção ativa' : '';
  status();
  drawTabs();
}

// ---------- dialogs ----------

const dlg = $('#dlg');
// fields: {k,label,type:'range'|'number'|'select'|'check'|'color'|'text',min,max,step,val,options}
export function dialog({ title, fields = [], html = '', ok = 'OK', onChange, onOk, onCancel, preview = false, after }) {
  const fieldHtml = f => {
    const id = 'f_' + f.k;
    if (f.type === 'check') return `<label class="chk"><input type="checkbox" id="${id}" ${f.val ? 'checked' : ''}> ${f.label}</label>`;
    if (f.type === 'select') return `<label class="f wide">${f.label}<select id="${id}">${f.options.map(([v, l]) => `<option value="${v}" ${String(v) === String(f.val) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if (f.type === 'color') return `<label class="f wide">${f.label}<input type="color" id="${id}" value="${f.val}"></label>`;
    if (f.type === 'text') return `<label class="f wide">${f.label}<input type="text" id="${id}" value="${esc(f.val)}"></label>`;
    if (f.type === 'number') return `<label class="f wide">${f.label}<input type="number" id="${id}" min="${f.min ?? ''}" max="${f.max ?? ''}" step="${f.step ?? 1}" value="${f.val}"></label>`;
    return `<label class="f">${f.label}<input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step ?? 1}" value="${f.val}"><input type="number" data-mirror="${id}" min="${f.min}" max="${f.max}" step="${f.step ?? 1}" value="${f.val}"></label>`;
  };
  dlg.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>${html}${fields.map(fieldHtml).join('')}
    ${preview ? '<label class="chk"><input type="checkbox" id="f__prev" checked> Visualizar</label>' : ''}
    <div class="acts"><button class="btn" value="cancel" type="button" id="d-no">Cancelar</button><button class="btn pri" value="ok" id="d-ok">${ok}</button></div></form>`;
  const vals = () => Object.fromEntries(fields.map(f => { const el = $('#f_' + f.k); return [f.k, f.type === 'check' ? el.checked : ['select', 'color', 'text'].includes(f.type) ? el.value : +el.value]; }));
  let raf = 0;
  const changed = () => { raf ||= requestAnimationFrame(() => { raf = 0; onChange?.(vals(), preview ? $('#f__prev').checked : true); }); };
  dlg.querySelector('form').addEventListener('input', e => {
    const m = e.target.dataset.mirror;
    if (m) $('#' + m).value = e.target.value;
    else if (e.target.type === 'range') dlg.querySelector(`[data-mirror="${e.target.id}"]`).value = e.target.value;
    changed();
  });
  let closed = false;
  const close = okd => { if (closed) return; closed = true; cancelAnimationFrame(raf); dlg.close(); okd ? onOk?.(vals()) : onCancel?.(); };
  $('#d-no').onclick = () => close(false);
  dlg.querySelector('form').onsubmit = e => { e.preventDefault(); close(true); };
  dlg.oncancel = e => { e.preventDefault(); close(false); };
  dlg.showModal();
  after?.(dlg, changed);
  if (onChange) changed();
}
const message = (title, text) => dialog({ title, html: `<p style="margin:0;color:var(--mute)">${esc(text)}</p>` });
export function confirmBox(title, text) { return new Promise(res => dialog({ title, html: `<p style="margin:0;color:var(--mute)">${esc(text)}</p>`, ok: 'Continuar', onOk: () => res(true), onCancel: () => res(false) })); }

// Live-previewed pixel operation on the active layer (selection-aware).
export function pixelDialog(title, fields, fn, name = title) {
  const L = D.active();
  if (!L) return;
  if (L.locked) return A.toast('A camada está travada');
  if (L.text) { L.text = null; A.toast('Camada de texto convertida em pixels'); }
  const r = D.region(), base = L.x.getImageData(r.x, r.y, r.w, r.h), mask = D.maskIn(r);
  const run = (v, on) => {
    const out = new ImageData(new Uint8ClampedArray(base.data), r.w, r.h);
    if (on) { fn(out.data, r.w, r.h, v); P.blendByMask(base.data, out.data, mask); }
    L.x.putImageData(out, r.x, r.y);
    A.requestRender();
  };
  if (!fields.length) { run({}, true); D.commit(name, [L]); A.refresh(); return; }
  dialog({
    title, fields, preview: true, onChange: run,
    onOk: v => { run(v, true); D.commit(name, [L]); A.refresh(); },
    onCancel: () => { L.x.putImageData(base, r.x, r.y); A.refresh(); },
  });
}

function curvesDialog() {
  const L = D.active();
  if (!L) return;
  if (L.text) L.text = null;
  const r = D.region(), base = L.x.getImageData(r.x, r.y, r.w, r.h), mask = D.maskIn(r);
  const pts = { rgb: [[0, 0], [255, 255]], r: [[0, 0], [255, 255]], g: [[0, 0], [255, 255]], b: [[0, 0], [255, 255]] };
  let ch = 'rgb', on = true, dragI = -1;
  const run = () => {
    const out = new ImageData(new Uint8ClampedArray(base.data), r.w, r.h);
    if (on) {
      const m = P.curveLUT(pts.rgb), lr = P.curveLUT(pts.r), lg = P.curveLUT(pts.g), lb = P.curveLUT(pts.b);
      P.applyLUT(out.data, m.map(v => lr[v]), m.map(v => lg[v]), m.map(v => lb[v]));
      P.blendByMask(base.data, out.data, mask);
    }
    L.x.putImageData(out, r.x, r.y); A.requestRender(); draw();
  };
  const hist = P.histogram(base.data);
  const draw = () => {
    const c = $('#cv'), x = c.getContext('2d'), W = c.width, k = W / 255;
    x.clearRect(0, 0, W, W);
    const hh = hist[ch === 'rgb' ? 'l' : ch], mx = Math.max(1, ...[...hh].sort((a, b) => b - a).slice(2, 3));
    x.fillStyle = 'rgba(128,128,128,.35)';
    for (let i = 0; i < 256; i++) { const h = Math.min(W, (hh[i] / mx) * W * 0.9); x.fillRect(i * k, W - h, k + 0.5, h); }
    x.strokeStyle = 'rgba(128,128,128,.4)'; x.beginPath();
    for (let i = 1; i < 4; i++) { x.moveTo((W * i) / 4, 0); x.lineTo((W * i) / 4, W); x.moveTo(0, (W * i) / 4); x.lineTo(W, (W * i) / 4); }
    x.moveTo(0, W); x.lineTo(W, 0); x.stroke();
    const lut = P.curveLUT(pts[ch]);
    x.strokeStyle = { rgb: '#47d6b6', r: '#ff4d4d', g: '#4dd36a', b: '#4d8bff' }[ch]; x.lineWidth = 2; x.beginPath();
    for (let v = 0; v < 256; v++) { const px = v * k, py = W - lut[v] * k; v ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke();
    for (const [a, b] of pts[ch]) { x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1; x.fillRect(a * k - 4, W - b * k - 4, 8, 8); x.strokeRect(a * k - 4, W - b * k - 4, 8, 8); }
    $('#cin').textContent = dragI >= 0 ? `Entrada ${pts[ch][dragI][0]} · Saída ${pts[ch][dragI][1]}` : 'Clique para criar pontos · arraste para fora para remover';
  };
  dialog({
    title: 'Curvas',
    html: `<div style="display:flex;gap:8px;align-items:center;color:var(--mute)">Canal <select id="cch" style="padding:6px;border:1px solid var(--line);border-radius:6px;background:var(--pan2)"><option value="rgb">RGB</option><option value="r">Vermelho</option><option value="g">Verde</option><option value="b">Azul</option></select>
      <button type="button" class="btn" id="creset">Redefinir canal</button></div>
      <canvas class="ed" id="cv" width="300" height="300"></canvas><div id="cin" style="color:var(--mute);font-size:13px"></div>`,
    preview: true,
    onChange: (_, p) => { on = p; run(); },
    onOk: () => { on = true; run(); D.commit('Curvas', [L]); A.refresh(); },
    onCancel: () => { L.x.putImageData(base, r.x, r.y); A.refresh(); },
    after: () => {
      const c = $('#cv');
      const at = e => { const b = c.getBoundingClientRect(); return [P.clamp(Math.round(((e.clientX - b.left) / b.width) * 255), 0, 255), P.clamp(Math.round((1 - (e.clientY - b.top) / b.height) * 255), 0, 255)]; };
      c.addEventListener('pointerdown', e => {
        c.setPointerCapture(e.pointerId);
        const [px, py] = at(e), p = pts[ch];
        dragI = p.findIndex(([a, b]) => Math.abs(a - px) < 8 && Math.abs(b - py) < 12);
        if (dragI < 0) { p.push([px, py]); p.sort((a, b) => a[0] - b[0]); dragI = p.findIndex(q => q[0] === px && q[1] === py); }
        run();
      });
      c.addEventListener('pointermove', e => {
        if (dragI < 0) return;
        const p = pts[ch], [px, py] = at(e), b = c.getBoundingClientRect(), out = e.clientY > b.bottom + 20 || e.clientY < b.top - 20;
        if (out && p.length > 2 && dragI > 0 && dragI < p.length - 1) { p.splice(dragI, 1); dragI = -1; run(); return; }
        const lo = dragI > 0 ? p[dragI - 1][0] + 1 : 0, hi = dragI < p.length - 1 ? p[dragI + 1][0] - 1 : 255;
        p[dragI] = [P.clamp(px, lo, hi), py];
        run();
      });
      c.addEventListener('pointerup', () => { dragI = -1; draw(); });
      $('#cch').onchange = e => { ch = e.target.value; draw(); };
      $('#creset').onclick = () => { pts[ch] = [[0, 0], [255, 255]]; run(); };
      draw();
    },
  });
}

function levelsDialog() {
  const chs = { rgb: 'RGB', r: 'Vermelho', g: 'Verde', b: 'Azul' };
  pixelDialog('Níveis', [
    { k: 'ch', label: 'Canal', type: 'select', val: 'rgb', options: Object.entries(chs) },
    { k: 'black', label: 'Preto de entrada', min: 0, max: 253, val: 0 },
    { k: 'gamma', label: 'Tons médios (gama)', min: 0.1, max: 4, step: 0.01, val: 1 },
    { k: 'white', label: 'Branco de entrada', min: 2, max: 255, val: 255 },
    { k: 'ob', label: 'Preto de saída', min: 0, max: 255, val: 0 },
    { k: 'ow', label: 'Branco de saída', min: 0, max: 255, val: 255 },
  ], (d, w, h, v) => {
    const l = P.levelsLUT(v.black, v.gamma, Math.max(v.black + 2, v.white), v.ob, v.ow), id = Uint8Array.from({ length: 256 }, (_, i) => i);
    P.applyLUT(d, v.ch === 'rgb' || v.ch === 'r' ? l : id, v.ch === 'rgb' || v.ch === 'g' ? l : id, v.ch === 'rgb' || v.ch === 'b' ? l : id);
  });
}

const ADJ = {
  brightness: () => pixelDialog('Brilho e contraste', [{ k: 'b', label: 'Brilho', min: -150, max: 150, val: 0 }, { k: 'c', label: 'Contraste', min: -100, max: 100, val: 0 }], (d, w, h, v) => P.brightnessContrast(d, v.b, v.c)),
  levels: levelsDialog,
  curves: curvesDialog,
  exposure: () => pixelDialog('Exposição', [{ k: 'e', label: 'Exposição (EV)', min: -5, max: 5, step: 0.01, val: 0 }, { k: 'o', label: 'Deslocamento', min: -0.5, max: 0.5, step: 0.001, val: 0 }, { k: 'g', label: 'Gama', min: 0.1, max: 4, step: 0.01, val: 1 }], (d, w, h, v) => P.exposure(d, v.e, v.o, v.g)),
  vibrance: () => pixelDialog('Vibração', [{ k: 'v', label: 'Vibração', min: -100, max: 100, val: 0 }, { k: 's', label: 'Saturação', min: -100, max: 100, val: 0 }], (d, w, h, v) => P.vibrance(d, v.v, v.s)),
  hueSat: () => pixelDialog('Matiz e saturação', [{ k: 'h', label: 'Matiz', min: -180, max: 180, val: 0 }, { k: 's', label: 'Saturação', min: -100, max: 100, val: 0 }, { k: 'l', label: 'Luminosidade', min: -100, max: 100, val: 0 }, { k: 'col', label: 'Colorir', type: 'check', val: false }],
    (d, w, h, v) => { if (v.col) { P.desaturate(d); for (let i = 0; i < d.length; i += 4) { const [r, g, b] = P.hslToRgb((v.h + 360) % 360, Math.max(0.25, (v.s + 100) / 200), P.clamp(d[i] / 255 + v.l / 200, 0, 1)); d[i] = r; d[i + 1] = g; d[i + 2] = b; } } else P.hueSaturation(d, v.h, v.s, v.l); }),
  balance: () => pixelDialog('Equilíbrio de cores', [{ k: 'range', label: 'Tons', type: 'select', val: 'mid', options: [['shadow', 'Sombras'], ['mid', 'Tons médios'], ['high', 'Realces']] }, { k: 'cr', label: 'Ciano ↔ Vermelho', min: -100, max: 100, val: 0 }, { k: 'mg', label: 'Magenta ↔ Verde', min: -100, max: 100, val: 0 }, { k: 'yb', label: 'Amarelo ↔ Azul', min: -100, max: 100, val: 0 }], (d, w, h, v) => P.colorBalance(d, v.cr, v.mg, v.yb, v.range)),
  bw: () => pixelDialog('Preto e branco', [], d => P.desaturate(d)),
  invert: () => pixelDialog('Inverter', [], d => P.invert(d)),
  sepia: () => pixelDialog('Sépia', [{ k: 'a', label: 'Intensidade', min: 0, max: 100, val: 100 }], (d, w, h, v) => P.sepia(d, v.a)),
  posterize: () => pixelDialog('Posterizar', [{ k: 'n', label: 'Níveis', min: 2, max: 32, val: 4 }], (d, w, h, v) => P.posterize(d, v.n)),
  gmap: () => pixelDialog('Mapa de degradê', [], d => P.gradientMap(d, S.fg, S.bg)),
  threshold: () => pixelDialog('Limiar', [{ k: 't', label: 'Limiar', min: 1, max: 255, val: 128 }], (d, w, h, v) => P.threshold(d, v.t)),
};
const FILTERS = {
  gauss: () => pixelDialog('Desfoque gaussiano', [{ k: 'r', label: 'Raio (px)', min: 0.1, max: 100, step: 0.1, val: 4 }], (d, w, h, v) => P.gaussianBlur(d, w, h, v.r)),
  unsharp: () => pixelDialog('Máscara de nitidez', [{ k: 'a', label: 'Intensidade %', min: 1, max: 500, val: 100 }, { k: 'r', label: 'Raio (px)', min: 0.1, max: 50, step: 0.1, val: 1.5 }, { k: 't', label: 'Limiar', min: 0, max: 255, val: 2 }], (d, w, h, v) => P.unsharpMask(d, w, h, v.a, v.r, v.t)),
  sharpen: () => pixelDialog('Tornar nítido', [], (d, w, h) => P.unsharpMask(d, w, h, 60, 1, 0)),
  noise: () => pixelDialog('Adicionar ruído', [{ k: 'a', label: 'Quantidade %', min: 0, max: 100, step: 0.5, val: 8 }, { k: 'm', label: 'Monocromático', type: 'check', val: true }], (d, w, h, v) => { let s = 7; P.addNoise(d, v.a, v.m, () => ((s = (s * 16807) % 2147483647) / 2147483647)); }),
  pixelate: () => pixelDialog('Mosaico', [{ k: 's', label: 'Tamanho da célula', min: 2, max: 200, val: 12 }], (d, w, h, v) => P.pixelate(d, w, h, v.s)),
  emboss: () => pixelDialog('Relevo', [], (d, w, h) => P.emboss(d, w, h)),
  edges: () => pixelDialog('Detectar bordas', [], (d, w, h) => P.findEdges(d, w, h)),
  motion: () => pixelDialog('Desfoque de movimento', [{ k: 'a', label: 'Ângulo', min: -180, max: 180, val: 0 }, { k: 'd', label: 'Distância (px)', min: 1, max: 100, val: 15 }], (d, w, h, v) => P.motionBlur(d, w, h, v.a, v.d)),
  median: () => pixelDialog('Reduzir ruído', [{ k: 'r', label: 'Raio', type: 'select', val: 1, options: [[1, '1 px (suave)'], [2, '2 px (forte)']] }], (d, w, h, v) => P.median(d, w, h, +v.r)),
  chroma: () => pixelDialog('Aberração cromática', [{ k: 's', label: 'Deslocamento (px)', min: 1, max: 40, val: 4 }], (d, w, h, v) => P.chromatic(d, w, h, v.s)),
  clouds: () => pixelDialog('Renderizar nuvens', [{ k: 's', label: 'Escala', min: 10, max: 800, val: 200 }, { k: 'seed', label: 'Variação', min: 1, max: 99, val: 7 }], (d, w, h, v) => P.clouds(d, w, h, S.fg, S.bg, v.s, v.seed)),
  vignette: () => pixelDialog('Vinheta', [{ k: 'a', label: 'Intensidade', min: 0, max: 100, val: 50 }, { k: 's', label: 'Início', min: 0, max: 95, val: 40 }], (d, w, h, v) => P.vignette(d, w, h, v.a, v.s)),
};

function stylesDialog() {
  const L = D.active();
  if (!L) return;
  const before = structuredClone(L.fx), f = L.fx;
  const sh = f.shadow || { on: false, color: '#000000', opacity: 0.6, angle: 120, distance: 12, size: 16 };
  const gl = f.glow || { on: false, color: '#fff3b0', opacity: 0.8, size: 24 };
  const st = f.stroke || { on: false, color: '#ffffff', opacity: 1, size: 4 };
  dialog({
    title: 'Estilos de camada — ' + L.name,
    fields: [
      { k: 'sh', label: '<b>Sombra projetada</b>', type: 'check', val: sh.on }, { k: 'shc', label: 'Cor', type: 'color', val: sh.color },
      { k: 'sho', label: 'Opacidade %', min: 0, max: 100, val: Math.round(sh.opacity * 100) }, { k: 'sha', label: 'Ângulo', min: 0, max: 360, val: sh.angle },
      { k: 'shd', label: 'Distância', min: 0, max: 300, val: sh.distance }, { k: 'shs', label: 'Tamanho', min: 0, max: 250, val: sh.size },
      { k: 'gl', label: '<b>Brilho externo</b>', type: 'check', val: gl.on }, { k: 'glc', label: 'Cor', type: 'color', val: gl.color },
      { k: 'glo', label: 'Opacidade %', min: 0, max: 100, val: Math.round(gl.opacity * 100) }, { k: 'gls', label: 'Tamanho', min: 0, max: 250, val: gl.size },
      { k: 'st', label: '<b>Traçado</b>', type: 'check', val: st.on }, { k: 'stc', label: 'Cor', type: 'color', val: st.color },
      { k: 'sts', label: 'Espessura', min: 1, max: 100, val: st.size }, { k: 'sto', label: 'Opacidade %', min: 0, max: 100, val: Math.round(st.opacity * 100) },
    ],
    onChange: v => {
      L.fx = {
        shadow: { on: v.sh, color: v.shc, opacity: v.sho / 100, angle: v.sha, distance: v.shd, size: v.shs },
        glow: { on: v.gl, color: v.glc, opacity: v.glo / 100, size: v.gls },
        stroke: { on: v.st, color: v.stc, opacity: v.sto / 100, size: v.sts },
      };
      A.requestRender();
    },
    onOk: () => { D.commit('Estilos de camada', []); A.refresh(); },
    onCancel: () => { L.fx = before; A.refresh(); },
  });
}

// ---------- files ----------

export function welcome(show) { $('#welcome').hidden = !show; }
export function newDocument(w, h, bg, name = 'Sem título') {
  openTab(); welcome(false);
  doc.w = w; doc.h = h; doc.name = name; doc.editMask = false; doc.dirty = false; doc.guides = { x: [], y: [] };
  const L = new D.Layer(w, h, 'Fundo');
  if (bg) { L.x.fillStyle = bg; L.x.fillRect(0, 0, w, h); }
  doc.layers = [L]; doc.active = 0;
  D.setSelection(null); doc.lastSel = null;
  D.resetHistory('Novo documento');
  A.fit(); A.refresh();
}
function newDialog() {
  const presets = [['1920x1080', 'Full HD 1920 × 1080'], ['3840x2160', '4K 3840 × 2160'], ['1080x1080', 'Post quadrado 1080 × 1080'], ['1080x1350', 'Post retrato 1080 × 1350'], ['1080x1920', 'Story 1080 × 1920'], ['2480x3508', 'A4 300 dpi'], ['1280x720', 'HD 1280 × 720'], ['custom', 'Personalizado']];
  dialog({
    title: 'Novo documento', ok: 'Criar',
    fields: [
      { k: 'preset', label: 'Predefinição', type: 'select', val: '1920x1080', options: presets },
      { k: 'w', label: 'Largura (px)', type: 'number', min: 1, max: 12000, val: 1920 }, { k: 'h', label: 'Altura (px)', type: 'number', min: 1, max: 12000, val: 1080 },
      { k: 'bg', label: 'Fundo', type: 'select', val: 'white', options: [['white', 'Branco'], ['black', 'Preto'], ['bg', 'Cor secundária'], ['none', 'Transparente']] },
      { k: 'name', label: 'Nome', type: 'text', val: 'Sem título' },
    ],
    after: () => { $('#f_preset').onchange = e => { const [w, h] = e.target.value.split('x'); if (h) { $('#f_w').value = w; $('#f_h').value = h; } }; },
    onOk: v => newDocument(P.clamp(v.w | 0, 1, 12000), P.clamp(v.h | 0, 1, 12000), { white: '#ffffff', black: '#000000', bg: A.bgHex(), none: null }[v.bg], v.name.trim() || 'Sem título'),
  });
}

function loadImage(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(u); res(img); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Não foi possível ler a imagem')); };
    img.src = u;
  });
}
const MAX_SIDE = 8192;
export async function openFile(file, asLayer) {
  if (!file) return;
  try {
    if (/\.lunar$/i.test(file.name) || file.type === 'application/json') return loadProject(await file.text(), file.name);
    if (/^(video|audio)\//.test(file.type)) { welcome(false); MOV.setWorkspace('mo'); await MOV.importFiles([file], true); return; }
    if (!file.type.startsWith('image/')) { A.toast('Formato não suportado: use imagem, vídeo, áudio ou projeto .lunar'); return; }
    const img = await loadImage(file), name = file.name.replace(/\.[^.]+$/, '');
    // shortcut: images over 8192 px are scaled down so the browser keeps up; raise MAX_SIDE for big machines
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
    if (asLayer && doc.layers.length && $('#welcome').hidden) { addImageLayer(img, name); return; }
    newDocument(w, h, null, name);
    doc.layers[0].name = name;
    doc.layers[0].x.drawImage(img, 0, 0, w, h);
    D.resetHistory('Abrir');
    A.refresh();
    if (k < 1) A.toast(`Imagem reduzida para ${w} × ${h} px`);
  } catch (e) { A.toast(e.message); }
}
function addImageLayer(img, name) {
  const L = new D.Layer(doc.w, doc.h, name), k = Math.min(1, doc.w / img.width, doc.h / img.height);
  const w = img.width * k, h = img.height * k;
  L.x.imageSmoothingQuality = 'high';
  L.x.drawImage(img, Math.round((doc.w - w) / 2), Math.round((doc.h - h) / 2), w, h);
  doc.layers.splice(doc.active + 1, 0, L); doc.active++;
  D.commit('Inserir imagem', [L]); A.refresh();
}

async function saveProject() {
  A.commitText();
  const data = {
    app: 'lunar', version: 1, name: doc.name, w: doc.w, h: doc.h, active: doc.active,
    layers: doc.layers.map(L => ({ name: L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, fx: L.fx, text: L.text, maskOn: L.maskOn, lockAlpha: L.lockAlpha, png: L.c.toDataURL('image/png'), mask: L.mask ? L.mask.toDataURL('image/png') : null })),
  };
  download(new Blob([JSON.stringify(data)], { type: 'application/json' }), doc.name + '.lunar');
  doc.dirty = false; panels();
}
async function loadProject(text, fname) {
  let p;
  try { p = JSON.parse(text); } catch { A.toast('Projeto inválido'); return; }
  if (p.app !== 'lunar' || !Array.isArray(p.layers)) { A.toast('Esse arquivo não é um projeto do Lunar'); return; }
  openTab(); welcome(false);
  doc.guides = { x: [], y: [] }; doc.editMask = false;
  const img = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const ok = s => typeof s === 'string' && s.startsWith('data:image/png;base64,');
  doc.w = P.clamp(p.w | 0, 1, 12000); doc.h = P.clamp(p.h | 0, 1, 12000); doc.name = String(p.name || fname.replace(/\.lunar$/i, '')).slice(0, 100);
  doc.layers = [];
  for (const o of p.layers) {
    const L = new D.Layer(doc.w, doc.h, String(o.name || 'Camada').slice(0, 100));
    L.visible = o.visible !== false; L.opacity = P.clamp(+o.opacity || 0, 0, 1); L.blend = D.BLENDS.some(b => b[0] === o.blend) ? o.blend : 'source-over';
    L.fx = o.fx && typeof o.fx === 'object' ? o.fx : {}; L.maskOn = o.maskOn !== false; L.lockAlpha = !!o.lockAlpha;
    if (ok(o.png)) L.x.drawImage(await img(o.png), 0, 0);
    if (ok(o.mask)) { L.mask = mk(doc.w, doc.h); ctx(L.mask).drawImage(await img(o.mask), 0, 0); }
    if (o.text && typeof o.text.content === 'string') { L.text = { ...o.text }; await document.fonts.load(D.textFont(L.text)).catch(() => {}); D.renderText(L); }
    doc.layers.push(L);
  }
  if (!doc.layers.length) doc.layers.push(new D.Layer(doc.w, doc.h, 'Fundo'));
  doc.active = P.clamp(p.active | 0, 0, doc.layers.length - 1);
  D.setSelection(null);
  D.resetHistory('Abrir projeto');
  A.fit(); A.refresh();
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function exportDialog() {
  A.commitText();
  dialog({
    title: 'Exportar imagem', ok: 'Exportar',
    fields: [
      { k: 'fmt', label: 'Formato', type: 'select', val: 'png', options: [['png', 'PNG (sem perdas, com transparência)'], ['jpeg', 'JPEG'], ['webp', 'WebP']] },
      { k: 'q', label: 'Qualidade', min: 1, max: 100, val: 90 },
      { k: 'scale', label: 'Escala %', min: 5, max: 400, val: 100 },
      { k: 'name', label: 'Nome do arquivo', type: 'text', val: doc.name },
    ],
    html: '<p id="exinfo" style="margin:0;color:var(--mute)"></p>',
    onChange: v => { $('#exinfo').textContent = `Tamanho final: ${Math.round((doc.w * v.scale) / 100)} × ${Math.round((doc.h * v.scale) / 100)} px` + (v.fmt === 'jpeg' ? ' · áreas transparentes ficam brancas' : ''); },
    onOk: v => {
      const f = D.flattened(), w = Math.max(1, Math.round((doc.w * v.scale) / 100)), h = Math.max(1, Math.round((doc.h * v.scale) / 100)), c = mk(w, h), x = c.getContext('2d');
      if (v.fmt === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
      x.imageSmoothingQuality = 'high'; x.drawImage(f, 0, 0, w, h);
      c.toBlob(b => b ? download(b, (v.name.trim() || 'imagem').replace(/[^\p{L}\p{N}\-_ ]+/gu, '') + '.' + (v.fmt === 'jpeg' ? 'jpg' : v.fmt)) : A.toast('Falha ao exportar'), 'image/' + v.fmt, v.q / 100);
    },
  });
}

// ---------- image / layer operations ----------

function forLayers(fn) { for (const L of doc.layers) fn(L); }
function transformAll(nw, nh, apply, name, rasterizeText = true) {
  A.commitText();
  forLayers(L => {
    if (L.text && rasterizeText) L.text = null;
    const tr = c => { const n = mk(nw, nh), x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; apply(x); x.drawImage(c, 0, 0); return n; };
    L.c = tr(L.c); L.x = ctx(L.c);
    if (L.mask) L.mask = tr(L.mask);
  });
  doc.w = nw; doc.h = nh;
  D.setSelection(null);
  D.commit(name);
  A.fit(); A.refresh();
}
function imageSizeDialog() {
  const ratio = doc.w / doc.h;
  dialog({
    title: 'Tamanho da imagem', ok: 'Aplicar',
    fields: [
      { k: 'w', label: 'Largura (px)', type: 'number', min: 1, max: 12000, val: doc.w }, { k: 'h', label: 'Altura (px)', type: 'number', min: 1, max: 12000, val: doc.h },
      { k: 'keep', label: 'Manter proporção', type: 'check', val: true },
      { k: 'method', label: 'Reamostragem', type: 'select', val: 'smooth', options: [['smooth', 'Suave (fotos)'], ['nearest', 'Vizinho mais próximo (pixel art)']] },
    ],
    after: () => {
      $('#f_w').oninput = () => { if ($('#f_keep').checked) $('#f_h').value = Math.max(1, Math.round($('#f_w').value / ratio)); };
      $('#f_h').oninput = () => { if ($('#f_keep').checked) $('#f_w').value = Math.max(1, Math.round($('#f_h').value * ratio)); };
    },
    onOk: v => {
      const nw = P.clamp(v.w | 0, 1, 12000), nh = P.clamp(v.h | 0, 1, 12000), ow = doc.w, oh = doc.h;
      if (nw === ow && nh === oh) return;
      A.commitText();
      forLayers(L => {
        const sc = c => { const n = mk(nw, nh), x = n.getContext('2d'); x.imageSmoothingEnabled = v.method === 'smooth'; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, nw, nh); return n; };
        L.c = sc(L.c); L.x = ctx(L.c);
        if (L.mask) L.mask = sc(L.mask);
        if (L.text) { const k = nw / ow; Object.assign(L.text, { x: L.text.x * k, y: L.text.y * (nh / oh), size: L.text.size * k, tracking: L.text.tracking * k }); }
      });
      doc.w = nw; doc.h = nh;
      forLayers(L => L.text && D.renderText(L));
      D.setSelection(null);
      D.commit('Tamanho da imagem');
      A.fit(); A.refresh();
    },
  });
}
function canvasSizeDialog() {
  let anchor = [1, 1];
  dialog({
    title: 'Tamanho da tela', ok: 'Aplicar',
    fields: [{ k: 'w', label: 'Largura (px)', type: 'number', min: 1, max: 12000, val: doc.w }, { k: 'h', label: 'Altura (px)', type: 'number', min: 1, max: 12000, val: doc.h }, { k: 'fill', label: 'Área nova', type: 'select', val: 'none', options: [['none', 'Transparente'], ['bg', 'Cor secundária'], ['white', 'Branco']] }],
    html: `<div class="f wide">Âncora<div class="anchor">${[0, 1, 2].flatMap(y => [0, 1, 2].map(x => `<button type="button" data-ax="${x}" data-ay="${y}" aria-label="Âncora ${x},${y}" aria-pressed="${x === 1 && y === 1}"></button>`)).join('')}</div></div>`,
    after: d => d.querySelector('.anchor').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; anchor = [+b.dataset.ax, +b.dataset.ay]; d.querySelectorAll('.anchor button').forEach(x => x.setAttribute('aria-pressed', x === b)); }),
    onOk: v => {
      const nw = P.clamp(v.w | 0, 1, 12000), nh = P.clamp(v.h | 0, 1, 12000);
      A.resizeCanvas(nw, nh, Math.round(((nw - doc.w) * anchor[0]) / 2), Math.round(((nh - doc.h) * anchor[1]) / 2), 'Tamanho da tela', { none: null, bg: A.bgHex(), white: '#ffffff' }[v.fill]);
    },
  });
}

function needLayer() { const L = D.active(); if (!L) A.toast('Não há camada ativa'); return L; }
function layerFromSelection(cut) {
  const L = needLayer();
  if (!L) return;
  A.commitText();
  const n = new D.Layer(doc.w, doc.h, L.name + (cut ? ' recortada' : ' cópia'));
  n.x.drawImage(L.c, 0, 0);
  if (doc.sel) {
    n.x.globalCompositeOperation = 'destination-in'; n.x.drawImage(doc.selCanvas, 0, 0); n.x.globalCompositeOperation = 'source-over';
    if (cut) { if (L.text) L.text = null; L.x.globalCompositeOperation = 'destination-out'; L.x.drawImage(doc.selCanvas, 0, 0); L.x.globalCompositeOperation = 'source-over'; }
  } else if (L.text) n.text = { ...L.text };
  Object.assign(n, { opacity: L.opacity, blend: L.blend, fx: structuredClone(L.fx) });
  doc.layers.splice(doc.active + 1, 0, n); doc.active++;
  D.commit(cut ? 'Camada via recorte' : 'Camada via cópia', cut ? [L, n] : [n]);
  A.refresh();
}
function mergeDown() {
  if (doc.active < 1) { A.toast('Não há camada abaixo'); return; }
  A.commitText();
  const top = D.active(), bot = doc.layers[doc.active - 1], tmp = mk(doc.w, doc.h);
  // composite the two layers alone, keeping the lower layer's own settings
  const keep = doc.layers;
  doc.layers = [Object.assign(Object.create(Object.getPrototypeOf(bot)), bot, { opacity: 1, blend: 'source-over', fx: {} }), top];
  D.composite(tmp);
  doc.layers = keep;
  bot.c = tmp; bot.x = ctx(tmp); bot.text = null; bot.mask = null;
  doc.layers.splice(doc.active, 1); doc.active--;
  D.commit('Mesclar abaixo', [bot]); A.refresh();
}
function mergeVisible() {
  A.commitText();
  const vis = doc.layers.filter(l => l.visible);
  if (vis.length < 2) { A.toast('Precisa de pelo menos duas camadas visíveis'); return; }
  const c = D.flattened(), L = new D.Layer(doc.w, doc.h, 'Mescladas');
  L.x.drawImage(c, 0, 0);
  const at = doc.layers.indexOf(vis[0]);
  doc.layers = doc.layers.filter(l => !l.visible);
  doc.layers.splice(Math.min(at, doc.layers.length), 0, L);
  doc.active = doc.layers.indexOf(L);
  D.commit('Mesclar visíveis', [L]); A.refresh();
}
function flatten() {
  A.commitText();
  const c = D.flattened(), L = new D.Layer(doc.w, doc.h, 'Fundo');
  L.x.fillStyle = '#fff'; L.x.fillRect(0, 0, doc.w, doc.h); L.x.drawImage(c, 0, 0);
  doc.layers = [L]; doc.active = 0; doc.editMask = false;
  D.commit('Achatar imagem', [L]); A.refresh();
}
function addMask(fromSel, hideSel) {
  const L = needLayer();
  if (!L) return;
  if (L.mask) { A.toast('A camada já tem máscara'); return; }
  L.mask = mk(doc.w, doc.h);
  const x = ctx(L.mask);
  if (fromSel && doc.sel) { x.drawImage(doc.selCanvas, 0, 0); if (hideSel) { const t = mk(doc.w, doc.h), tx = t.getContext('2d'); tx.fillRect(0, 0, doc.w, doc.h); tx.globalCompositeOperation = 'destination-out'; tx.drawImage(doc.selCanvas, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(t, 0, 0); } D.setSelection(null); }
  else { x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h); }
  doc.editMask = true;
  D.commit('Adicionar máscara', [L]); A.refresh();
}
function strokeSelection() {
  if (!doc.sel) { A.toast('Faça uma seleção primeiro'); return; }
  const L = needLayer();
  if (!L) return;
  dialog({
    title: 'Contornar seleção', ok: 'Contornar',
    fields: [{ k: 'w', label: 'Largura (px)', type: 'number', min: 1, max: 250, val: 4 }, { k: 'pos', label: 'Posição', type: 'select', val: 'center', options: [['inside', 'Dentro'], ['center', 'Centro'], ['outside', 'Fora']] }, { k: 'c', label: 'Cor', type: 'color', val: A.fgHex() }],
    onOk: v => {
      const w = v.w, m0 = M.threshold(doc.sel);
      const outer = v.pos === 'inside' ? m0 : M.grow(m0, doc.w, doc.h, v.pos === 'center' ? w / 2 : w);
      const inner = v.pos === 'outside' ? m0 : M.grow(m0, doc.w, doc.h, -(v.pos === 'center' ? w / 2 : w));
      const ring = outer.map((a, i) => Math.max(0, a - inner[i])), [r, g, b] = P.hexToRgb(v.c);
      const c = mk(doc.w, doc.h), cx = c.getContext('2d'), id = cx.createImageData(doc.w, doc.h);
      for (let i = 0; i < ring.length; i++) if (ring[i]) id.data.set([r, g, b, ring[i]], i * 4);
      cx.putImageData(id, 0, 0);
      if (L.text) L.text = null;
      L.x.drawImage(c, 0, 0);
      D.commit('Contornar', [L]); A.refresh();
    },
  });
}
function fillDialog() {
  const L = needLayer();
  if (!L) return;
  dialog({
    title: 'Preencher', ok: 'Preencher',
    fields: [{ k: 'c', label: 'Conteúdo', type: 'select', val: 'fg', options: [['fg', 'Cor principal'], ['bg', 'Cor secundária'], ['black', 'Preto'], ['white', 'Branco'], ['gray', 'Cinza 50%']] }, { k: 'op', label: 'Opacidade %', min: 1, max: 100, val: 100 }, { k: 'mode', label: 'Modo', type: 'select', val: 'source-over', options: D.BLENDS }],
    onOk: v => fillWith({ fg: A.fgHex(), bg: A.bgHex(), black: '#000', white: '#fff', gray: '#808080' }[v.c], v.op / 100, v.mode),
  });
}
function fillWith(color, op = 1, mode = 'source-over') {
  const L = needLayer();
  if (!L) return;
  if (L.locked) return A.toast('A camada está travada');
  if (L.text) L.text = null;
  const target = doc.editMask && L.mask ? L.mask : L.c, c = mk(doc.w, doc.h), x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, doc.w, doc.h);
  if (doc.sel) { x.globalCompositeOperation = 'destination-in'; x.drawImage(doc.selCanvas, 0, 0); }
  const t = target.getContext('2d');
  t.save(); t.globalAlpha = op; t.globalCompositeOperation = mode; t.drawImage(c, 0, 0); t.restore();
  D.commit('Preencher', [L]); A.refresh();
}
function clearSelection() {
  const L = needLayer();
  if (!L) return;
  if (L.locked) return A.toast('A camada está travada');
  if (doc.editMask && L.mask) return fillWith('#000', 1, 'destination-out');
  if (L.text) L.text = null;
  if (!doc.sel) { L.x.clearRect(0, 0, doc.w, doc.h); }
  else { L.x.save(); L.x.globalCompositeOperation = 'destination-out'; L.x.drawImage(doc.selCanvas, 0, 0); L.x.restore(); }
  D.commit('Apagar', [L]); A.refresh();
}

let clip = null;
function copy(merged, cut) {
  const src = merged ? D.flattened() : D.active()?.c;
  if (!src) return;
  const b = doc.sel ? M.bbox(doc.sel, doc.w, doc.h) : { x: 0, y: 0, w: doc.w, h: doc.h };
  if (!b) return;
  const c = mk(b.w, b.h), x = c.getContext('2d');
  x.drawImage(src, -b.x, -b.y);
  if (doc.sel) { x.globalCompositeOperation = 'destination-in'; x.drawImage(doc.selCanvas, -b.x, -b.y); }
  clip = { c, x: b.x, y: b.y, at: Date.now() };
  c.toBlob(blob => { try { navigator.clipboard?.write?.([new ClipboardItem({ 'image/png': blob })]).catch(() => {}); } catch { /* clipboard not allowed */ } });
  if (cut) clearSelection(); else A.toast('Copiado');
}
function pasteCanvas(c, x, y, name) {
  A.commitText();
  const L = new D.Layer(doc.w, doc.h, name);
  if (x == null || x + c.width > doc.w + c.width / 2 || y + c.height > doc.h + c.height / 2) { x = Math.round((doc.w - c.width) / 2); y = Math.round((doc.h - c.height) / 2); }
  L.x.drawImage(c, x, y);
  doc.layers.splice(doc.active + 1, 0, L); doc.active++;
  D.setSelection(null);
  D.commit('Colar', [L]); A.refresh();
}
window.addEventListener('paste', async e => {
  if (e.target.closest?.('input,textarea') || document.body.classList.contains('mo')) return;
  const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (item) {
    e.preventDefault();
    const img = await loadImage(item.getAsFile());
    if (clip && Date.now() - clip.at < 600000 && img.width === clip.c.width && img.height === clip.c.height) return pasteCanvas(clip.c, clip.x, clip.y, 'Colado');
    if (!doc.layers.length) return openFile(item.getAsFile());
    const c = mk(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0);
    return pasteCanvas(c, null, null, 'Imagem colada');
  }
  if (clip) { e.preventDefault(); pasteCanvas(clip.c, clip.x, clip.y, 'Colado'); }
});

function shortcutsDialog() {
  const rows = [['Ferramentas', TOOLS.filter(Boolean).map(t => `${t[2]} ${t[1]}`).join(' · ')], ['Espaço', 'Mão temporária'], ['Alt (pincel, balde, formas)', 'Conta-gotas temporário'], ['[ e ]', 'Tamanho do pincel (Shift: dureza)'], ['/', 'Travar pixels transparentes'], ['Ctrl+R', 'Mostrar / ocultar réguas (arraste delas para criar guias)'], ['1 … 0', 'Opacidade do pincel 10% … 100%'], ['D / X', 'Cores padrão / trocar cores'], ['Ctrl+Z / Ctrl+Shift+Z', 'Desfazer / refazer'], ['Ctrl+T', 'Transformação livre'], ['Ctrl+J / Ctrl+Shift+J', 'Camada via cópia / recorte'], ['Ctrl+E / Ctrl+Shift+E', 'Mesclar abaixo / visíveis'], ['Ctrl+A / Ctrl+D / Ctrl+Shift+D / Ctrl+Shift+I', 'Tudo / desmarcar / reselecionar / inverter'], ['Ctrl+L / Ctrl+M / Ctrl+U / Ctrl+B', 'Níveis / curvas / matiz e saturação / equilíbrio de cores'], ['Ctrl+I / Ctrl+Shift+U', 'Inverter / preto e branco'], ['Delete / Alt+Delete / Ctrl+Delete', 'Apagar / preencher com principal / com secundária'], ['Ctrl+S / Ctrl+Shift+S / Ctrl+O / Alt+N', 'Salvar projeto / exportar / abrir / novo'], ['Ctrl+0 / Ctrl+1 / Ctrl+= / Ctrl+-', 'Ajustar / 100% / aumentar / reduzir'], ['Ctrl+[ e Ctrl+]', 'Descer / subir camada'], ['Enter / Esc', 'Confirmar / cancelar corte, transformação ou laço']];
  dialog({ title: 'Atalhos de teclado', html: `<table style="border-collapse:collapse;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:5px 12px 5px 0;white-space:nowrap;vertical-align:top"><b>${esc(k)}</b></td><td style="padding:5px 0;color:var(--mute)">${esc(v)}</td></tr>`).join('')}</table>` });
}

// ---------- commands ----------

const sel_ = (m, name) => { D.setSelection(m); D.commit(name, []); A.refresh(); };
export const CMD = {
  new: newDialog, open: () => openPicker(false), openLayer: () => openPicker(true), save: saveProject, export: exportDialog,
  undo: () => { A.cancelInteractions(); A.commitText(); D.undo(); A.refresh(); },
  redo: () => { A.cancelInteractions(); D.redo(); A.refresh(); },
  cut: () => copy(false, true), copy: () => copy(false), copyMerged: () => copy(true),
  paste: () => { if (clip) pasteCanvas(clip.c, clip.x, clip.y, 'Colado'); else A.toast('Use Ctrl+V para colar uma imagem da área de transferência'); },
  fill: fillDialog, strokeSel: strokeSelection, clear: clearSelection,
  fillFg: () => fillWith(A.fgHex()), fillBg: () => fillWith(A.bgHex()),
  transform: A.beginTransform, xfOk: () => A.endTransform(true), xfNo: () => A.endTransform(false),
  xfFlipH: () => { S.xf.box.w *= -1; A.previewTransform(); }, xfFlipV: () => { S.xf.box.h *= -1; A.previewTransform(); },
  cropOk: A.applyCrop, cropNo: () => { S.crop = null; options(); A.drawOverlay(); }, textOk: A.commitText,
  cloneReset: () => { S.cloneOff = null; A.toast('A próxima pincelada recomeça da origem'); },
  ...Object.fromEntries(Object.entries(ADJ).map(([k, f]) => ['adj_' + k, f])),
  ...Object.fromEntries(Object.entries(FILTERS).map(([k, f]) => ['flt_' + k, f])),
  imageSize: imageSizeDialog, canvasSize: canvasSizeDialog,
  rotCW: () => { const h = doc.h; transformAll(doc.h, doc.w, x => { x.translate(h, 0); x.rotate(Math.PI / 2); }, 'Girar 90° horário'); },
  rotCCW: () => { const w = doc.w; transformAll(doc.h, doc.w, x => { x.translate(0, w); x.rotate(-Math.PI / 2); }, 'Girar 90° anti-horário'); },
  rot180: () => { const w = doc.w, h = doc.h; transformAll(w, h, x => { x.translate(w, h); x.rotate(Math.PI); }, 'Girar 180°'); },
  flipCH: () => { const w = doc.w; transformAll(doc.w, doc.h, x => { x.translate(w, 0); x.scale(-1, 1); }, 'Espelhar tela'); },
  flipCV: () => { const h = doc.h; transformAll(doc.w, doc.h, x => { x.translate(0, h); x.scale(1, -1); }, 'Espelhar tela na vertical'); },
  cropSel: () => { const b = doc.sel && M.bbox(doc.sel, doc.w, doc.h); if (!b) return A.toast('Faça uma seleção primeiro'); A.resizeCanvas(b.w, b.h, -b.x, -b.y, 'Cortar na seleção'); },
  trim: () => { const b = M.bbox(M.alphaMask(D.flattened().getContext('2d').getImageData(0, 0, doc.w, doc.h).data), doc.w, doc.h); if (!b) return A.toast('A imagem está vazia'); A.resizeCanvas(b.w, b.h, -b.x, -b.y, 'Aparar transparência'); },
  newLayer: () => { A.commitText(); const L = new D.Layer(doc.w, doc.h, 'Camada ' + (doc.layers.length + 1)); doc.layers.splice(doc.active + 1, 0, L); doc.active++; doc.editMask = false; D.commit('Nova camada', [L]); A.refresh(); },
  dupLayer: () => layerFromSelection(false), cutLayer: () => layerFromSelection(true),
  delLayer: () => { if (doc.layers.length < 2) return A.toast('O documento precisa de pelo menos uma camada'); A.commitText(); doc.layers.splice(doc.active, 1); doc.active = Math.max(0, doc.active - 1); doc.editMask = false; D.commit('Excluir camada', []); A.refresh(); },
  layerUp: () => moveLayer(doc.active, doc.active + 1), layerDown: () => moveLayer(doc.active, doc.active - 1),
  addMask: () => addMask(!!doc.sel, false), addMaskHide: () => addMask(!!doc.sel, true),
  invertMask: () => { const L = D.active(); if (!L?.mask) return A.toast('A camada não tem máscara'); const x = ctx(L.mask), id = x.getImageData(0, 0, doc.w, doc.h); for (let i = 3; i < id.data.length; i += 4) id.data[i] = 255 - id.data[i]; x.putImageData(id, 0, 0); D.commit('Inverter máscara', [L]); A.refresh(); },
  applyMask: () => { const L = D.active(); if (!L?.mask) return A.toast('A camada não tem máscara'); if (L.text) L.text = null; L.x.globalCompositeOperation = 'destination-in'; L.x.drawImage(L.mask, 0, 0); L.x.globalCompositeOperation = 'source-over'; L.mask = null; doc.editMask = false; D.commit('Aplicar máscara', [L]); A.refresh(); },
  delMask: () => { const L = D.active(); if (!L?.mask) return; L.mask = null; doc.editMask = false; D.commit('Excluir máscara', [L]); A.refresh(); },
  styles: stylesDialog,
  rasterize: () => { const L = D.active(); if (!L?.text) return A.toast('A camada ativa não é de texto'); L.text = null; D.commit('Rasterizar texto', []); A.refresh(); },
  flipLH: () => { const L = needLayer(); if (!L) return; if (L.text) L.text = null; const c = D.copyCanvas(L.c); L.x.clearRect(0, 0, doc.w, doc.h); L.x.save(); L.x.translate(doc.w, 0); L.x.scale(-1, 1); L.x.drawImage(c, 0, 0); L.x.restore(); D.commit('Espelhar camada', [L]); A.refresh(); },
  flipLV: () => { const L = needLayer(); if (!L) return; if (L.text) L.text = null; const c = D.copyCanvas(L.c); L.x.clearRect(0, 0, doc.w, doc.h); L.x.save(); L.x.translate(0, doc.h); L.x.scale(1, -1); L.x.drawImage(c, 0, 0); L.x.restore(); D.commit('Espelhar camada', [L]); A.refresh(); },
  mergeDown, mergeVisible, flatten,
  selAll: () => sel_(M.fullMask(doc.w, doc.h), 'Selecionar tudo'),
  deselect: () => { if (doc.sel) sel_(null, 'Desmarcar'); },
  reselect: () => { if (doc.lastSel && doc.lastSel.length === doc.w * doc.h) sel_(doc.lastSel, 'Reselecionar'); },
  inverse: () => sel_(doc.sel ? M.invertMask(doc.sel) : null, 'Inverter seleção'),
  feather: () => doc.sel ? dialog({ title: 'Suavizar seleção', fields: [{ k: 'r', label: 'Raio (px)', type: 'number', min: 0.5, max: 250, step: 0.5, val: 8 }], onOk: v => sel_(M.feather(doc.sel, doc.w, doc.h, v.r), 'Suavizar') }) : A.toast('Faça uma seleção primeiro'),
  expand: () => doc.sel ? dialog({ title: 'Expandir seleção', fields: [{ k: 'r', label: 'Pixels', type: 'number', min: 1, max: 250, val: 8 }], onOk: v => sel_(M.grow(doc.sel, doc.w, doc.h, v.r), 'Expandir') }) : A.toast('Faça uma seleção primeiro'),
  contract: () => doc.sel ? dialog({ title: 'Contrair seleção', fields: [{ k: 'r', label: 'Pixels', type: 'number', min: 1, max: 250, val: 8 }], onOk: v => sel_(M.grow(doc.sel, doc.w, doc.h, -v.r), 'Contrair') }) : A.toast('Faça uma seleção primeiro'),
  selAlpha: () => { const L = needLayer(); if (L) A.applySelection(M.alphaMask(L.x.getImageData(0, 0, doc.w, doc.h).data), 'new', 0, 'Carregar seleção'); },
  zoomIn: () => A.zoomIn(), zoomOut: () => A.zoomOut(), fit: A.fit, actual: () => A.setZoom(1),
  grid: () => { S.grid = !S.grid; A.drawOverlay(); A.toast(S.grid ? 'Grade de pixels ligada (zoom acima de 1200%)' : 'Grade de pixels desligada'); },
  swap: () => { [S.fg, S.bg] = [S.bg, S.fg]; panels(); }, resetColors: () => { S.fg = [0, 0, 0]; S.bg = [255, 255, 255]; panels(); },
  shortcuts: shortcutsDialog,
  sendToMotion: () => MOV.sendDialog({ dialog }),
  openVideo: () => { MOV.setWorkspace('mo'); document.querySelector('#mo-file').click(); },
  ai: () => { $('#p-ai').closest('.dock').show('p-ai'); $('#ai-q')?.focus(); },
  ...Object.fromEntries(['p-color', 'p-swatch', 'p-adj', 'p-nav', 'p-histo', 'p-history', 'p-layers', 'p-ai'].map(id => ['win_' + id, () => showPane(id)])),
  toggleSide: () => document.body.classList.toggle('noside'),
  resetWs: () => { document.body.classList.remove('noside'); document.querySelectorAll('.dock').forEach(d => { d.classList.remove('min'); d.show(d.querySelector('[data-pane]').dataset.pane); }); },
  adjPane: () => showPane('p-adj'),
  toolText: () => A.setTool('text'),
  textBig: () => textSize(1.1), textSmall: () => textSize(1 / 1.1),
  rulers: () => { S.rulers = !S.rulers; document.body.classList.toggle('norulers', !S.rulers); A.drawRulers(); },
  snap: () => { S.snap = !S.snap; A.toast(S.snap ? 'Encaixar ligado' : 'Encaixar desligado'); },
  newGuide: () => dialog({ title: 'Nova guia', fields: [{ k: 'axis', label: 'Orientação', type: 'select', val: 'x', options: [['x', 'Vertical'], ['y', 'Horizontal']] }, { k: 'v', label: 'Posição (px)', type: 'number', min: 0, max: 12000, val: Math.round(doc.w / 2) }], onOk: v => A.addGuide(v.axis, v.v) }),
  clearGuides: () => A.clearGuides(),
  theme: () => { const r = document.documentElement, next = r.dataset.theme === 'light' ? 'dark' : 'light'; r.dataset.theme = next; try { localStorage.setItem('lunar-theme', next); } catch { /* storage off */ } A.refresh(); },
  lockAlpha: () => { const L = D.active(); if (!L) return; L.lockAlpha = !L.lockAlpha; D.commit(L.lockAlpha ? 'Travar transparência' : 'Destravar transparência', []); panels(); },
  admin: () => { location.href = '/admin'; },
  logout: async () => { if (doc.dirty && !(await confirmBox('Sair', 'As alterações não salvas serão perdidas.'))) return; doc.dirty = false; await fetch('/api/logout', { method: 'POST' }).catch(() => {}); location.replace('/login'); },
};
export function cmd(id) { const f = CMD[id]; if (f) f(); }
function openPicker(asLayer) { const f = $('#file'); f.dataset.layer = asLayer ? '1' : ''; f.click(); }

// ---------- menus ----------

const MENUS = [
  ['Arquivo', [['new', 'Novo…', 'Alt+N'], ['open', 'Abrir…', 'Ctrl+O'], ['openLayer', 'Inserir imagem como camada…'], '-', ['save', 'Salvar projeto (.lunar)', 'Ctrl+S'], ['export', 'Exportar imagem…', 'Ctrl+Shift+S'], '-', ['sendToMotion', 'Enviar para Movimento…', 'Ctrl+Shift+M'], ['openVideo', 'Abrir vídeo no Movimento…'], '-', ['admin', 'Administração', '', 'admin'], ['logout', 'Sair da conta']]],
  ['Editar', [['undo', 'Desfazer', 'Ctrl+Z'], ['redo', 'Refazer', 'Ctrl+Shift+Z'], '-', ['cut', 'Recortar', 'Ctrl+X'], ['copy', 'Copiar', 'Ctrl+C'], ['copyMerged', 'Copiar mesclado', 'Ctrl+Shift+C'], ['paste', 'Colar', 'Ctrl+V'], '-', ['fill', 'Preencher…', 'Shift+F5'], ['strokeSel', 'Contornar seleção…'], ['clear', 'Apagar', 'Delete'], '-', ['transform', 'Transformação livre', 'Ctrl+T'], '-', ['shortcuts', 'Atalhos de teclado']]],
  ['Imagem', [['>', 'Ajustes', [['adj_brightness', 'Brilho e contraste…'], ['adj_levels', 'Níveis…', 'Ctrl+L'], ['adj_curves', 'Curvas…', 'Ctrl+M'], ['adj_exposure', 'Exposição…'], '-', ['adj_vibrance', 'Vibração…'], ['adj_hueSat', 'Matiz e saturação…', 'Ctrl+U'], ['adj_balance', 'Equilíbrio de cores…', 'Ctrl+B'], ['adj_bw', 'Preto e branco', 'Ctrl+Shift+U'], ['adj_sepia', 'Sépia…'], '-', ['adj_invert', 'Inverter', 'Ctrl+I'], ['adj_posterize', 'Posterizar…'], ['adj_threshold', 'Limiar…'], ['adj_gmap', 'Mapa de degradê (principal → secundária)']]],
    '-', ['imageSize', 'Tamanho da imagem…', 'Ctrl+Alt+I'], ['canvasSize', 'Tamanho da tela…', 'Ctrl+Alt+C'], '-', ['rotCW', 'Girar 90° horário'], ['rotCCW', 'Girar 90° anti-horário'], ['rot180', 'Girar 180°'], ['flipCH', 'Espelhar tela na horizontal'], ['flipCV', 'Espelhar tela na vertical'], '-', ['cropSel', 'Cortar na seleção'], ['trim', 'Aparar transparência']]],
  ['Camada', [['newLayer', 'Nova camada', 'Ctrl+Shift+N'], ['dupLayer', 'Camada via cópia', 'Ctrl+J'], ['cutLayer', 'Camada via recorte', 'Ctrl+Shift+J'], ['delLayer', 'Excluir camada'], '-', ['addMask', 'Adicionar máscara (revela seleção)'], ['addMaskHide', 'Adicionar máscara (oculta seleção)'], ['invertMask', 'Inverter máscara'], ['applyMask', 'Aplicar máscara'], ['delMask', 'Excluir máscara'], '-', ['styles', 'Estilos de camada…'], ['lockAlpha', 'Travar pixels transparentes', '/'], ['rasterize', 'Rasterizar texto'], ['flipLH', 'Espelhar camada na horizontal'], ['flipLV', 'Espelhar camada na vertical'], '-', ['layerUp', 'Subir', 'Ctrl+]'], ['layerDown', 'Descer', 'Ctrl+['], ['mergeDown', 'Mesclar abaixo', 'Ctrl+E'], ['mergeVisible', 'Mesclar visíveis', 'Ctrl+Shift+E'], ['flatten', 'Achatar imagem']]],
  ['Selecionar', [['selAll', 'Tudo', 'Ctrl+A'], ['deselect', 'Desmarcar', 'Ctrl+D'], ['reselect', 'Reselecionar', 'Ctrl+Shift+D'], ['inverse', 'Inverter', 'Ctrl+Shift+I'], '-', ['feather', 'Suavizar…', 'Shift+F6'], ['expand', 'Expandir…'], ['contract', 'Contrair…'], '-', ['selAlpha', 'Carregar transparência da camada']]],
  ['Filtro', [['flt_gauss', 'Desfoque gaussiano…'], ['flt_unsharp', 'Máscara de nitidez…'], ['flt_sharpen', 'Tornar nítido'], '-', ['flt_noise', 'Adicionar ruído…'], ['flt_pixelate', 'Mosaico…'], ['flt_emboss', 'Relevo'], ['flt_edges', 'Detectar bordas'], ['flt_vignette', 'Vinheta…'], '-', ['flt_motion', 'Desfoque de movimento…'], ['flt_median', 'Reduzir ruído (mediana)…'], ['flt_chroma', 'Aberração cromática…'], ['flt_clouds', 'Renderizar nuvens…']]],
  ['Exibir', [['zoomIn', 'Aumentar zoom', 'Ctrl+='], ['zoomOut', 'Reduzir zoom', 'Ctrl+-'], ['fit', 'Ajustar à tela', 'Ctrl+0'], ['actual', 'Pixels reais (100%)', 'Ctrl+1'], '-', ['rulers', 'Réguas', 'Ctrl+R'], ['snap', 'Encaixar em guias e bordas'], ['newGuide', 'Nova guia…'], ['clearGuides', 'Limpar guias'], ['grid', 'Grade de pixels'], '-', ['theme', 'Alternar tema claro / escuro']]],
  ['Tipo', [['toolText', 'Ferramenta Texto', 'T'], ['rasterize', 'Rasterizar camada de texto'], '-', ['textBig', 'Aumentar fonte', 'Ctrl+Shift+.'], ['textSmall', 'Diminuir fonte', 'Ctrl+Shift+,']]],
  ['Janela', [['win_p-color', 'Cor'], ['win_p-swatch', 'Amostras'], ['win_p-adj', 'Ajustes'], ['win_p-nav', 'Navegador'], ['win_p-histo', 'Histograma'], ['win_p-history', 'Histórico'], ['win_p-layers', 'Camadas', 'F7'], ['win_p-ai', 'Assistente de IA'], '-', ['toggleSide', 'Mostrar / ocultar painéis'], ['resetWs', 'Redefinir área de trabalho']]],
  ['IA', [['ai', 'Abrir assistente', 'Ctrl+Shift+A']]],
];
let me = { role: 'user' };
function menuHtml(items) {
  return items.map(it => {
    if (it === '-') return '<hr>';
    if (it[0] === '>') return `<div class="sub"><button type="button" aria-haspopup="true">${it[1]}<kbd>▸</kbd></button><div class="menu">${menuHtml(it[2])}</div></div>`;
    if (it[3] === 'admin' && me.role !== 'admin') return '';
    return `<button type="button" data-c="${it[0]}">${it[1]}<kbd>${it[2] || ''}</kbd></button>`;
  }).join('');
}
function buildMenus() {
  $('#menus').innerHTML = MENUS.map(([n, items], i) => `<div class="mi"><button type="button" aria-expanded="false" data-m="${i}">${n}</button><div class="menu">${menuHtml(items)}</div></div>`).join('');
  let openI = -1;
  const close = () => { document.querySelectorAll('.mi>.menu').forEach(m => m.classList.remove('open')); document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-expanded', 'false')); openI = -1; };
  const open = i => { close(); const b = $(`[data-m="${i}"]`); b.setAttribute('aria-expanded', 'true'); b.nextElementSibling.classList.add('open'); openI = i; };
  $('#menus').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { +b.dataset.m === openI ? close() : open(+b.dataset.m); } });
  $('#menus').addEventListener('mouseover', e => { const b = e.target.closest('[data-m]'); if (b && openI >= 0 && +b.dataset.m !== openI) open(+b.dataset.m); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#menus')) close(); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; if (b.closest('.menu')) close(); cmd(b.dataset.c); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openI >= 0) { close(); e.stopImmediatePropagation(); } }, true);
}

// ---------- keyboard ----------

const KEYS = {
  'ctrl+z': 'undo', 'ctrl+shift+z': 'redo', 'ctrl+y': 'redo', 'ctrl+alt+z': 'undo',
  'ctrl+o': 'open', 'ctrl+s': 'save', 'ctrl+shift+s': 'export', 'alt+n': 'new',
  'ctrl+x': 'cut', 'ctrl+c': 'copy', 'ctrl+shift+c': 'copyMerged',
  'ctrl+t': 'transform', 'ctrl+j': 'dupLayer', 'ctrl+shift+j': 'cutLayer', 'ctrl+shift+n': 'newLayer', 'ctrl+e': 'mergeDown', 'ctrl+shift+e': 'mergeVisible',
  'ctrl+]': 'layerUp', 'ctrl+[': 'layerDown',
  'ctrl+a': 'selAll', 'ctrl+d': 'deselect', 'ctrl+shift+d': 'reselect', 'ctrl+shift+i': 'inverse', 'shift+f6': 'feather', 'shift+f5': 'fill',
  'ctrl+l': 'adj_levels', 'ctrl+m': 'adj_curves', 'ctrl+u': 'adj_hueSat', 'ctrl+b': 'adj_balance', 'ctrl+i': 'adj_invert', 'ctrl+shift+u': 'adj_bw',
  'ctrl+alt+i': 'imageSize', 'ctrl+alt+c': 'canvasSize',
  'ctrl+0': 'fit', 'ctrl+1': 'actual', 'ctrl+=': 'zoomIn', 'ctrl++': 'zoomIn', 'ctrl+-': 'zoomOut', 'ctrl+shift+a': 'ai', 'ctrl+shift+m': 'sendToMotion', 'ctrl+r': 'rulers', f7: 'win_p-layers', 'ctrl+shift+.': 'textBig', 'ctrl+shift+,': 'textSmall', 'ctrl+shift+>': 'textBig', 'ctrl+shift+<': 'textSmall', '/': 'lockAlpha', 'shift+/': 'lockAlpha',
  'delete': 'clear', 'backspace': 'clear', 'alt+delete': 'fillFg', 'alt+backspace': 'fillFg', 'ctrl+delete': 'fillBg', 'ctrl+backspace': 'fillBg',
  d: 'resetColors', x: 'swap',
};
function bindKeys() {
  addEventListener('keydown', e => {
    if (document.body.classList.contains('mo')) return;
    if (e.key === 'Alt') { A.setAlt(true); e.preventDefault(); }
    const t = e.target;
    if (dlg.open || (t.closest && t.closest('input:not([type=range]):not([type=checkbox]),textarea,select'))) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    const combo = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey && !(k === '+' || k === '?') ? 'shift+' : '') + (k === 'dead' ? '' : k);
    if (k === ' ') { if (!S.space) A.setSpace(true); e.preventDefault(); return; }
    if (k === 'enter') { if (S.xf) return A.endTransform(true); if (S.crop) return A.applyCrop(); if (S.lasso) return A.closeLasso(); }
    if (k === 'escape') { if (S.xf) return A.endTransform(false); A.cancelInteractions(); options(); return; }
    if (k.startsWith('arrow') && !e.ctrlKey && !e.metaKey) {
      const n = e.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, dy = k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0;
      if (A.nudge(dx, dy)) { e.preventDefault(); return; }
    }
    if (KEYS[combo]) { e.preventDefault(); cmd(KEYS[combo]); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const o = S.o[S.tool];
    if ((k === '[' || k === ']') && o && 'size' in o) {
      if (e.shiftKey && 'hard' in o) o.hard = P.clamp(o.hard + (k === ']' ? 10 : -10), 0, 100);
      else o.size = P.clamp(Math.round(k === ']' ? o.size * 1.15 + 1 : o.size / 1.15), 1, 1000);
      options(); A.drawOverlay(); return;
    }
    if (/^[0-9]$/.test(k) && o && 'op' in o) { o.op = k === '0' ? 100 : +k * 10; options(); A.toast('Opacidade ' + o.op + '%'); return; }
    const tool = TOOLS.find(x => x && x[2].toLowerCase() === k);
    if (tool) {
      if (k === 'm' && e.shiftKey && S.tool === 'marquee') S.o.marquee.shape = S.o.marquee.shape === 'rect' ? 'ellipse' : 'rect';
      if (k === 'o' && e.shiftKey && S.tool === 'dodge') S.o.dodge.kind = S.o.dodge.kind === 'dodge' ? 'burn' : 'dodge';
      if (k === 'l' && e.shiftKey && S.tool === 'lasso') S.o.lasso.poly = !S.o.lasso.poly;
      A.setTool(tool[0]);
    }
  });
  addEventListener('keyup', e => { if (e.key === ' ') A.setSpace(false); if (e.key === 'Alt') A.setAlt(false); });
  addEventListener('blur', () => { A.setSpace(false); A.setAlt(false); });
}

// ---------- boot ----------

export function initUI(user) {
  me = user || me;
  try { const th = localStorage.getItem('lunar-theme'); if (th) document.documentElement.dataset.theme = th; } catch { /* storage off */ }
  buildMenus(); buildTools(); buildColor(); drawSwatches(); buildHisto(); buildNav(); buildAdj(); buildLayers(); bindOptions(); bindKeys(); bindDocks(); bindTabs();
  $('#strip').addEventListener('click', e => {
    const b = e.target.closest('[data-strip]');
    if (!b || b.dataset.c) return;
    if (b.dataset.strip === 'side') { cmd('toggleSide'); b.textContent = document.body.classList.contains('noside') ? '«' : '»'; return; }
    showPane(b.dataset.strip);
  });
  document.querySelectorAll('.dmenu').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    document.querySelector('.dmenu-pop')?.remove();
    const dk = btn.closest('.dock'), r = btn.getBoundingClientRect(), pop = document.createElement('div');
    const extra = dk.dataset.dock === 'b' ? [['newLayer', 'Nova camada…'], ['dupLayer', 'Duplicar camada'], ['delLayer', 'Excluir camada'], ['mergeDown', 'Mesclar abaixo'], ['mergeVisible', 'Mesclar visíveis'], ['flatten', 'Achatar imagem'], ['styles', 'Estilos de camada…']] : [];
    pop.className = 'dmenu-pop';
    pop.innerHTML = [...extra, ['_min', dk.classList.contains('min') ? 'Expandir grupo' : 'Recolher grupo'], ['toggleSide', 'Ocultar painéis']].map(([c, l]) => `<button data-${c === '_min' ? 'min' : 'c'}="${c}">${l}</button>`).join('');
    pop.style.top = r.bottom + 2 + 'px'; pop.style.left = Math.max(8, r.right - 220) + 'px';
    document.body.append(pop);
    pop.addEventListener('click', ev => { if (ev.target.dataset.min) dk.classList.toggle('min'); pop.remove(); });
    setTimeout(() => document.addEventListener('pointerdown', ev => { if (!pop.contains(ev.target)) pop.remove(); }, { once: true }));
  }));
  $('#st-zoomin').addEventListener('change', e => { const z = parseFloat(e.target.value.replace(',', '.')); if (z > 0) A.setZoom(z / 100); });
  $('#st-zoomin').addEventListener('keydown', e => e.stopPropagation());
  $('#docname').innerHTML = me.username ? `<span>${esc(me.username)}</span>` : '';
  $('#p-history').addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b) { A.cancelInteractions(); A.commitText(); D.goto(+b.dataset.h); A.refresh(); } });
  $('#file').addEventListener('change', e => { const f = e.target.files[0]; openFile(f, !!e.target.dataset.layer); e.target.value = ''; });
  const vp = A.vp;
  vp.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); vp.classList.add('over'); } });
  vp.addEventListener('dragleave', () => vp.classList.remove('over'));
  vp.addEventListener('drop', e => {
    e.preventDefault(); vp.classList.remove('over');
    const files = [...e.dataTransfer.files], av = files.filter(f => /^(video|audio)\//.test(f.type));
    if (av.length) { welcome(false); MOV.setWorkspace('mo'); MOV.importFiles(av, true); }
    const imgs = files.filter(f => !av.includes(f));
    const fresh = !$('#welcome').hidden;
    imgs.forEach((f, i) => openFile(f, (!fresh || i > 0) && doc.layers.length > 0 && !/\.lunar$/i.test(f.name)));
  });
  $('#welcome').addEventListener('click', e => {
    const a = e.target.closest('[data-wc]')?.dataset.wc;
    if (a === 'open') openPicker(false);
    if (a === 'new') newDialog();
    if (a === 'video') { welcome(false); cmd('openVideo'); }
    if (a === 'close') welcome(false);
  });
  addEventListener('beforeunload', e => { if (anyDirty()) { e.preventDefault(); e.returnValue = ''; } });
  Object.assign(A.hooks, { panels, options, status, histogram: scheduleHisto, nav: drawNav });
  D.history.onChange = () => {};
}
