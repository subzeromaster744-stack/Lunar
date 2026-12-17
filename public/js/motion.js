// Movimento: composição com linha do tempo, quadros-chave e exportação de vídeo.
// Recebe camadas da aba Imagem e devolve quadros para ela.
import * as D from './doc.js';
import * as M from './core/mask.js';
import * as K from './core/anim.js';
import { clamp } from './core/pixels.js';
import * as A from './app.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PROPS = [['pos', 'Posição'], ['scale', 'Escala %'], ['rot', 'Rotação °'], ['op', 'Opacidade %'], ['blur', 'Desfoque px']];
const ROW = 26;
let uid = 0;
const id = () => 'm' + Date.now().toString(36) + (++uid);

export const MO = {
  comp: { name: 'Composição 1', w: 1920, h: 1080, fps: 30, dur: 10, bg: '#000000' },
  layers: [],          // index 0 = front (top of the timeline)
  media: [],           // {id, kind, name, w, h, dur, srcKey, canvas | url, blob}
  t: 0, playing: false, loop: true, sel: null, selKeys: new Set(), open: new Set(),
  view: { pps: 0, sx: 0 }, dirty: false,
};
const rt = new Map();  // layer id -> {el, src, gain}
const undoS = [], redoS = [];
const view = $('#mo-view'), vx = view.getContext('2d'), mov = $('#mo-ov'), mox = mov.getContext('2d');

// ---------- model helpers ----------

const media = idm => MO.media.find(m => m.id === idm);
const layer = idl => MO.layers.find(l => l.id === idl);
const selLayer = () => layer(MO.sel);
const fr = () => 1 / MO.comp.fps;

function newLayer(type, name, extra = {}) {
  const c = MO.comp;
  return {
    id: id(), type, name, start: MO.t, in: MO.t, out: c.dur, blend: 'source-over', visible: true, mute: false, vol: 100,
    p: { pos: [c.w / 2, c.h / 2], scale: [100, 100], rot: 0, op: 100, blur: 0, anchor: null },
    keys: { pos: [], scale: [], rot: [], op: [], blur: [] }, ...extra,
  };
}
function srcSize(L) {
  if (L.type === 'solid') return [L.solid.w, L.solid.h];
  if (L.type === 'text') return textSize(L);
  const m = media(L.media);
  return m ? [m.w || 1, m.h || 1] : [1, 1];
}
function textSize(L) {
  const t = L.text, lines = t.content.split('\n');
  vx.save(); vx.font = font(t);
  const w = Math.max(1, ...lines.map(s => vx.measureText(s).width));
  vx.restore();
  return [Math.ceil(w), Math.ceil(lines.length * t.size * 1.2)];
}
const font = t => `${t.bold ? 700 : 400} ${t.size}px ${t.family}`;
export function propsAt(L, t) {
  const o = {};
  for (const [k] of PROPS) o[k] = K.valueAt(L.keys[k], t, L.p[k]);
  const [w, h] = srcSize(L);
  o.anchor = L.p.anchor || [w / 2, h / 2];
  o.w = w; o.h = h;
  return o;
}
const active = (L, t) => L.visible && t >= L.in && t < L.out;

// Sets a property: updates the key at the playhead when the property is animated.
function setProp(L, k, v) {
  const ks = L.keys[k];
  if (!ks.length) { L.p[k] = v; return; }
  const t = K.snap(MO.t, MO.comp.fps), hit = ks.find(q => Math.abs(q.t - t) < fr() / 2);
  if (hit) hit.v = v; else { ks.push({ id: id(), t, v, ease: 'linear' }); ks.sort((a, b) => a.t - b.t); }
}
function toggleAnimate(L, k) {
  pushUndo();
  const cur = K.valueAt(L.keys[k], MO.t, L.p[k]);
  if (L.keys[k].length) { L.p[k] = cur; L.keys[k] = []; }
  else L.keys[k] = [{ id: id(), t: K.snap(MO.t, MO.comp.fps), v: cur, ease: 'linear' }];
  changed();
}

// ---------- undo ----------

const snapState = () => JSON.stringify({ comp: MO.comp, layers: MO.layers, sel: MO.sel });
export function pushUndo() { undoS.push(snapState()); if (undoS.length > 80) undoS.shift(); redoS.length = 0; MO.dirty = true; }
function restore(s) { const o = JSON.parse(s); MO.comp = o.comp; MO.layers = o.layers; MO.sel = o.sel; MO.selKeys.clear(); cleanRuntimes(); fitView(); changed(); }
function undo() { if (!undoS.length) return; redoS.push(snapState()); restore(undoS.pop()); }
function redo() { if (!redoS.length) return; undoS.push(snapState()); restore(redoS.pop()); }

// ---------- media runtime (video / audio elements) ----------

let ac = null, master = null, recDest = null;
function ensureAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new AudioContext();
    master = ac.createGain(); recDest = ac.createMediaStreamDestination();
    master.connect(ac.destination); master.connect(recDest);
    for (const r of rt.values()) wire(r);
  } catch { ac = null; }
}
function wire(r) {
  if (!ac || r.gain || !(r.el instanceof HTMLMediaElement)) return;
  try { const s = ac.createMediaElementSource(r.el); r.gain = ac.createGain(); s.connect(r.gain); r.gain.connect(master); } catch { /* already wired */ }
}
function runtime(L) {
  let r = rt.get(L.id);
  const m = media(L.media);
  if (r && r.media === L.media) return r;
  if (r?.el instanceof HTMLMediaElement) r.el.pause();
  if (!m) return null;
  if (m.kind === 'image') r = { media: L.media, el: m.canvas };
  else {
    const el = document.createElement(m.kind === 'audio' ? 'audio' : 'video');
    el.src = m.url; el.preload = 'auto'; el.playsInline = true;
    el.addEventListener('seeked', render);
    el.addEventListener('loadeddata', render);
    r = { media: L.media, el };
    wire(r);
  }
  rt.set(L.id, r);
  return r;
}
function cleanRuntimes() {
  for (const [k, r] of rt) if (!layer(k)) { if (r.el instanceof HTMLMediaElement) { r.el.pause(); r.el.removeAttribute('src'); } rt.delete(k); }
}
function syncMedia() {
  for (const L of MO.layers) {
    if (L.type !== 'media') continue;
    const m = media(L.media);
    if (!m || m.kind === 'image') continue;
    const r = runtime(L), el = r.el, mt = MO.t - L.start;
    if (r.gain) r.gain.gain.value = L.mute ? 0 : L.vol / 100; else el.muted = L.mute;
    if (!active(L, MO.t) || mt < 0 || mt > (m.dur || 0)) { if (!el.paused) el.pause(); continue; }
    if (MO.playing) {
      if (el.paused) el.play().catch(() => {});
      if (Math.abs(el.currentTime - mt) > 0.25) el.currentTime = mt;
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - mt) > fr() / 2) el.currentTime = mt;
    }
  }
}

// ---------- rendering ----------

function drawLayer(x, L, t) {
  const P = propsAt(L, t);
  if (P.op <= 0) return;
  x.save();
  x.globalAlpha = clamp(P.op, 0, 100) / 100;
  x.globalCompositeOperation = L.blend;
  if (P.blur > 0) x.filter = `blur(${P.blur}px)`;
  x.translate(P.pos[0], P.pos[1]);
  x.rotate((P.rot * Math.PI) / 180);
  x.scale(P.scale[0] / 100, P.scale[1] / 100);
  x.translate(-P.anchor[0], -P.anchor[1]);
  if (L.type === 'solid') { x.fillStyle = L.solid.color; x.fillRect(0, 0, P.w, P.h); }
  else if (L.type === 'text') {
    const tx = L.text;
    x.font = font(tx); x.fillStyle = tx.color; x.textBaseline = 'top'; x.textAlign = tx.align;
    const ax = tx.align === 'center' ? P.w / 2 : tx.align === 'right' ? P.w : 0;
    tx.content.split('\n').forEach((s, i) => x.fillText(s, ax, i * tx.size * 1.2));
  } else {
    const r = runtime(L);
    if (r && (!(r.el instanceof HTMLMediaElement) || (r.el.readyState >= 2 && r.el.tagName === 'VIDEO'))) x.drawImage(r.el, 0, 0, P.w, P.h);
  }
  x.restore();
}
export function frameAt(t, out = view) {
  const x = out.getContext('2d'), c = MO.comp;
  x.save();
  x.setTransform(out.width / c.w, 0, 0, out.height / c.h, 0, 0);
  x.fillStyle = c.bg; x.fillRect(0, 0, c.w, c.h);
  x.imageSmoothingQuality = 'high';
  for (let i = MO.layers.length - 1; i >= 0; i--) { const L = MO.layers[i]; if (active(L, t)) drawLayer(x, L, t); }
  x.restore();
}
let raf = 0;
export function render() { raf ||= requestAnimationFrame(() => { raf = 0; draw(); }); }
function draw() {
  if (view.width !== MO.comp.w || view.height !== MO.comp.h) { view.width = MO.comp.w; view.height = MO.comp.h; fitView(); }
  syncMedia();
  frameAt(MO.t);
  drawOverlay();
  drawTimeline();
  $('#mo-time').value = K.timecode(MO.t, MO.comp.fps);
}

// ---------- playback ----------

let last = 0, exporting = null;
function tick(now) {
  if (!MO.playing) return;
  MO.t += (now - last) / 1000;
  last = now;
  if (MO.t >= MO.comp.dur) {
    if (exporting) { MO.t = MO.comp.dur; stop(); exporting.stop(); return; }
    MO.t = MO.loop ? 0 : MO.comp.dur;
    if (!MO.loop) { stop(); return; }
  }
  draw();
  if (exporting) exporting.progress(MO.t / MO.comp.dur);
  requestAnimationFrame(tick);
}
function play() { if (MO.playing) return; ensureAudio(); if (MO.t >= MO.comp.dur - fr()) MO.t = 0; MO.playing = true; last = performance.now(); $('#mo-play').textContent = '❚❚'; requestAnimationFrame(tick); }
function stop() { MO.playing = false; $('#mo-play').textContent = '▶'; MO.t = K.snap(MO.t, MO.comp.fps); render(); timelineDom(); }
const toggle = () => (MO.playing ? stop() : play());
function seek(t) { MO.t = clamp(K.snap(t, MO.comp.fps), 0, MO.comp.dur); render(); propsDom(); }

// ---------- viewer ----------

let vk = 1;
function fitView() {
  const box = $('#mo-stage'), c = MO.comp, pad = 24;
  vk = Math.min((box.clientWidth - pad * 2) / c.w, (box.clientHeight - pad * 2) / c.h);
  if (!(vk > 0)) vk = 0.1;
  for (const el of [view, mov]) { el.style.width = c.w * vk + 'px'; el.style.height = c.h * vk + 'px'; }
  const dpr = devicePixelRatio || 1;
  mov.width = Math.round(c.w * vk * dpr); mov.height = Math.round(c.h * vk * dpr);
  $('#mo-zoom').textContent = Math.round(vk * 100) + '%';
  render();
}
const corners = (L, P) => {
  const a = (P.rot * Math.PI) / 180, sx = P.scale[0] / 100, sy = P.scale[1] / 100;
  return [[0, 0], [P.w, 0], [P.w, P.h], [0, P.h]].map(([x, y]) => {
    const lx = (x - P.anchor[0]) * sx, ly = (y - P.anchor[1]) * sy;
    return { x: P.pos[0] + lx * Math.cos(a) - ly * Math.sin(a), y: P.pos[1] + lx * Math.sin(a) + ly * Math.cos(a) };
  });
};
function inside(L, p) {
  const P = propsAt(L, MO.t), a = (-P.rot * Math.PI) / 180, dx = p.x - P.pos[0], dy = p.y - P.pos[1];
  const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / (P.scale[0] / 100 || 1e-6) + P.anchor[0];
  const ly = (dx * Math.sin(a) + dy * Math.cos(a)) / (P.scale[1] / 100 || 1e-6) + P.anchor[1];
  return lx >= 0 && ly >= 0 && lx <= P.w && ly <= P.h;
}
function drawOverlay() {
  const dpr = devicePixelRatio || 1, x = mox;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, mov.width, mov.height);
  const L = selLayer();
  if (!L || !active(L, MO.t) || exporting) return;
  x.setTransform(vk * dpr, 0, 0, vk * dpr, 0, 0);
  const P = propsAt(L, MO.t), cs = corners(L, P), lw = 1 / vk;
  x.beginPath(); cs.forEach((c, i) => (i ? x.lineTo(c.x, c.y) : x.moveTo(c.x, c.y))); x.closePath();
  x.lineWidth = lw * 1.5; x.strokeStyle = '#47d6b6'; x.stroke();
  for (const c of cs) { x.fillStyle = '#fff'; x.fillRect(c.x - 4 * lw, c.y - 4 * lw, 8 * lw, 8 * lw); x.strokeRect(c.x - 4 * lw, c.y - 4 * lw, 8 * lw, 8 * lw); }
  x.beginPath(); x.arc(P.pos[0], P.pos[1], 5 * lw, 0, 7); x.moveTo(P.pos[0] - 8 * lw, P.pos[1]); x.lineTo(P.pos[0] + 8 * lw, P.pos[1]); x.moveTo(P.pos[0], P.pos[1] - 8 * lw); x.lineTo(P.pos[0], P.pos[1] + 8 * lw); x.stroke();
}
let vdrag = null;
const vpt = e => { const r = mov.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * MO.comp.w, y: ((e.clientY - r.top) / r.height) * MO.comp.h }; };
mov.addEventListener('pointerdown', e => {
  const p = vpt(e);
  let L = selLayer();
  if (L && active(L, MO.t)) {
    const P = propsAt(L, MO.t), cs = corners(L, P), tol = 10 / vk;
    if (cs.some(c => Math.hypot(c.x - p.x, c.y - p.y) < tol)) { pushUndo(); vdrag = { mode: 'scale', L, p0: p, P }; mov.setPointerCapture(e.pointerId); return; }
    if (!inside(L, p)) {
      const near = cs.some(c => Math.hypot(c.x - p.x, c.y - p.y) < tol * 3);
      if (near) { pushUndo(); vdrag = { mode: 'rot', L, p0: p, P }; mov.setPointerCapture(e.pointerId); return; }
    }
  }
  L = MO.layers.find(l => active(l, MO.t) && inside(l, p));
  MO.sel = L ? L.id : null;
  if (L) { pushUndo(); vdrag = { mode: 'move', L, p0: p, P: propsAt(L, MO.t) }; mov.setPointerCapture(e.pointerId); }
  changed(false);
});
mov.addEventListener('pointermove', e => {
  const p = vpt(e);
  if (!vdrag) {
    const L = selLayer();
    let c = 'default';
    if (L && active(L, MO.t)) { const P = propsAt(L, MO.t), cs = corners(L, P), tol = 10 / vk; c = cs.some(q => Math.hypot(q.x - p.x, q.y - p.y) < tol) ? 'nwse-resize' : inside(L, p) ? 'move' : cs.some(q => Math.hypot(q.x - p.x, q.y - p.y) < tol * 3) ? 'alias' : 'default'; }
    mov.style.cursor = c;
    return;
  }
  const { L, p0, P } = vdrag;
  if (vdrag.mode === 'move') {
    let dx = p.x - p0.x, dy = p.y - p0.y;
    if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
    setProp(L, 'pos', [Math.round(P.pos[0] + dx), Math.round(P.pos[1] + dy)]);
  } else if (vdrag.mode === 'scale') {
    const k = Math.hypot(p.x - P.pos[0], p.y - P.pos[1]) / (Math.hypot(p0.x - P.pos[0], p0.y - P.pos[1]) || 1);
    setProp(L, 'scale', [Math.round(P.scale[0] * k * 10) / 10, Math.round(P.scale[1] * k * 10) / 10]);
  } else {
    let a = P.rot + ((Math.atan2(p.y - P.pos[1], p.x - P.pos[0]) - Math.atan2(p0.y - P.pos[1], p0.x - P.pos[0])) * 180) / Math.PI;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    setProp(L, 'rot', Math.round(a * 10) / 10);
  }
  render(); propsValues();
});
mov.addEventListener('pointerup', () => { if (vdrag) { vdrag = null; changed(); } });

// ---------- timeline ----------

const tlc = $('#mo-tl-c'), tlx = tlc.getContext('2d'), rul = $('#mo-ruler'), rux = rul.getContext('2d');
function rows() {
  const r = [];
  for (const L of MO.layers) { r.push({ L }); if (MO.open.has(L.id)) for (const [k, n] of PROPS) r.push({ L, k, n }); }
  return r;
}
const tx = t => (t - MO.view.sx) * MO.view.pps;
const xt = x => x / MO.view.pps + MO.view.sx;
function fitTimeline() { MO.view.sx = 0; MO.view.pps = Math.max(10, (tlc.parentElement.clientWidth - 20) / MO.comp.dur); }
function drawTimeline() {
  const dpr = devicePixelRatio || 1, W = tlc.parentElement.clientWidth, R = rows(), H = Math.max(R.length * ROW, tlc.parentElement.parentElement.clientHeight - 2);
  if (!MO.view.pps) fitTimeline();
  for (const [c, h] of [[tlc, H], [rul, 28]]) { c.width = W * dpr; c.height = h * dpr; c.style.width = W + 'px'; c.style.height = h + 'px'; }
  const css = getComputedStyle(document.body), ink = css.getPropertyValue('--ink'), mute = css.getPropertyValue('--mute'), line = css.getPropertyValue('--line'), acc = '#47d6b6';
  // ruler
  rux.setTransform(dpr, 0, 0, dpr, 0, 0); rux.clearRect(0, 0, W, 28);
  const fps = MO.comp.fps, steps = [1 / fps, 5 / fps, 0.5, 1, 2, 5, 10, 30, 60], step = steps.find(s => s * MO.view.pps >= 60) || 60;
  rux.fillStyle = mute; rux.strokeStyle = line; rux.font = '12px Inter,sans-serif';
  for (let t = Math.ceil(MO.view.sx / step) * step; t <= MO.comp.dur + 1e-9 && tx(t) < W; t += step) {
    const x = Math.round(tx(t)) + 0.5;
    rux.beginPath(); rux.moveTo(x, 18); rux.lineTo(x, 28); rux.stroke();
    rux.fillText(step < 1 ? K.timecode(t, fps).slice(3) : K.timecode(t, fps).slice(0, 5), x + 3, 13);
  }
  const ex = tx(MO.comp.dur);
  rux.fillStyle = 'rgba(0,0,0,.25)'; if (ex < W) rux.fillRect(ex, 0, W - ex, 28);
  // rows
  tlx.setTransform(dpr, 0, 0, dpr, 0, 0); tlx.clearRect(0, 0, W, H);
  if (ex < W) { tlx.fillStyle = 'rgba(0,0,0,.18)'; tlx.fillRect(ex, 0, W - ex, H); }
  R.forEach((r, i) => {
    const y = i * ROW, L = r.L, sel = L.id === MO.sel;
    tlx.fillStyle = line; tlx.fillRect(0, y + ROW - 1, W, 1);
    if (!r.k) {
      const x0 = tx(L.in), x1 = tx(L.out);
      tlx.fillStyle = colorOf(L) + (L.visible ? 'cc' : '44');
      tlx.beginPath(); tlx.roundRect(x0, y + 4, Math.max(2, x1 - x0), ROW - 8, 4); tlx.fill();
      if (sel) { tlx.strokeStyle = ink; tlx.lineWidth = 1.5; tlx.stroke(); }
      tlx.fillStyle = '#0b0c10'; tlx.font = '600 12px Inter,sans-serif';
      tlx.save(); tlx.beginPath(); tlx.rect(x0, y, Math.max(0, x1 - x0), ROW); tlx.clip(); tlx.fillText(L.name, Math.max(x0, 0) + 8, y + 17); tlx.restore();
      if (!MO.open.has(L.id)) for (const [k] of PROPS) for (const q of L.keys[k]) diamond(tx(q.t), y + ROW / 2, 4, mute, false);
    } else {
      if (L.keys[r.k].length > 1) {
        tlx.strokeStyle = mute; tlx.lineWidth = 1; tlx.beginPath(); tlx.moveTo(tx(L.keys[r.k][0].t), y + ROW / 2); tlx.lineTo(tx(L.keys[r.k].at(-1).t), y + ROW / 2); tlx.stroke();
      }
      for (const q of L.keys[r.k]) diamond(tx(q.t), y + ROW / 2, 6, MO.selKeys.has(q.id) ? acc : ink, q.ease);
    }
  });
  // playhead
  const px = Math.round(tx(MO.t)) + 0.5;
  for (const [x, h] of [[tlx, H], [rux, 28]]) { x.strokeStyle = acc; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, h); x.stroke(); }
  rux.fillStyle = acc; rux.beginPath(); rux.moveTo(px - 6, 0); rux.lineTo(px + 6, 0); rux.lineTo(px, 9); rux.fill();
}
function diamond(x, y, r, color, ease) {
  tlx.fillStyle = color; tlx.beginPath();
  if (ease === 'hold') tlx.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  else if (ease === 'ease') tlx.arc(x, y, r * 0.85, 0, 7);
  else { tlx.moveTo(x, y - r); tlx.lineTo(x + r, y); tlx.lineTo(x, y + r); tlx.lineTo(x - r, y); }
  tlx.fill();
}
const COLORS = { image: '#7fb3ff', video: '#c59bff', audio: '#6fdc8c', text: '#ffcf5c', solid: '#ff9b85' };
const colorOf = L => COLORS[L.type === 'media' ? media(L.media)?.kind || 'image' : L.type];

// left column: names and property values
function timelineDom() {
  const box = $('#mo-tl-l');
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  box.innerHTML = rows().map(r => {
    const L = r.L, sel = L.id === MO.sel ? ' on' : '';
    if (!r.k) {
      const m = L.type === 'media' && media(L.media), audio = m && m.kind !== 'image';
      return `<div class="tr lay${sel}" data-l="${L.id}">
        <button data-a="open" aria-label="Mostrar propriedades" aria-expanded="${MO.open.has(L.id)}">${MO.open.has(L.id) ? '▾' : '▸'}</button>
        <button data-a="vis" aria-label="${L.visible ? 'Ocultar' : 'Mostrar'}" class="${L.visible ? '' : 'off'}">◉</button>
        ${audio ? `<button data-a="mute" aria-label="${L.mute ? 'Ligar som' : 'Silenciar'}" class="${L.mute ? 'off' : ''}">♪</button>` : '<span></span>'}
        <span class="nm" title="Clique duas vezes para renomear">${esc(L.name)}</span></div>`;
    }
    const v = K.valueAt(L.keys[r.k], MO.t, L.p[r.k]), anim = L.keys[r.k].length > 0;
    const inputs = Array.isArray(v) ? v.map((n, i) => `<input type="number" step="${r.k === 'scale' ? 0.1 : 1}" data-k="${r.k}" data-i="${i}" value="${Math.round(n * 10) / 10}">`).join('') : `<input type="number" step="${r.k === 'rot' ? 0.1 : 1}" data-k="${r.k}" value="${Math.round(v * 10) / 10}">`;
    return `<div class="tr prop${sel}" data-l="${L.id}"><button data-a="anim" data-k="${r.k}" class="${anim ? 'anim' : ''}" title="${anim ? 'Desligar animação' : 'Animar (cria quadro-chave)'}" aria-label="Animar ${r.n}">◷</button><span>${r.n}</span>${inputs}${anim ? `<button data-a="key" data-k="${r.k}" title="Quadro-chave aqui" aria-label="Quadro-chave">◆</button>` : ''}</div>`;
  }).join('') || '<p class="empty">Importe mídia ou traga camadas da aba Imagem.</p>';
}
function propsValues() {
  const L = selLayer();
  if (!L) return;
  document.querySelectorAll(`#mo-tl-l .prop[data-l="${L.id}"] input`).forEach(inp => {
    if (inp === document.activeElement) return;
    const v = K.valueAt(L.keys[inp.dataset.k], MO.t, L.p[inp.dataset.k]);
    inp.value = Math.round((inp.dataset.i ? v[+inp.dataset.i] : v) * 10) / 10;
  });
}
$('#mo-tl-l').addEventListener('click', e => {
  const row = e.target.closest('[data-l]');
  if (!row) return;
  const L = layer(row.dataset.l), a = e.target.dataset.a;
  MO.sel = L.id;
  if (a === 'open') MO.open.has(L.id) ? MO.open.delete(L.id) : MO.open.add(L.id);
  if (a === 'vis') { pushUndo(); L.visible = !L.visible; }
  if (a === 'mute') { pushUndo(); L.mute = !L.mute; }
  if (a === 'anim') return toggleAnimate(L, e.target.dataset.k);
  if (a === 'key') { pushUndo(); const k = e.target.dataset.k; setProp(L, k, K.valueAt(L.keys[k], MO.t, L.p[k])); }
  changed(!!a && a !== 'open');
});
$('#mo-tl-l').addEventListener('dblclick', e => {
  const nm = e.target.closest('.nm');
  if (!nm) return;
  const L = layer(nm.closest('[data-l]').dataset.l), inp = document.createElement('input');
  inp.value = L.name; inp.className = 'ren'; nm.replaceWith(inp); inp.focus(); inp.select();
  const done = () => { if (inp.value.trim() && inp.value.trim() !== L.name) { pushUndo(); L.name = inp.value.trim(); } inp.blur(); changed(); };
  inp.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') done(); if (ev.key === 'Escape') { inp.value = L.name; done(); } });
  inp.addEventListener('blur', () => { inp.remove(); timelineDom(); }, { once: true });
});
$('#mo-tl-l').addEventListener('change', e => {
  const inp = e.target;
  if (!inp.dataset.k) return;
  const L = layer(inp.closest('[data-l]').dataset.l), k = inp.dataset.k, v = +inp.value;
  if (!Number.isFinite(v)) return;
  pushUndo();
  const cur = K.valueAt(L.keys[k], MO.t, L.p[k]);
  setProp(L, k, inp.dataset.i ? cur.map((n, i) => (i === +inp.dataset.i ? v : n)) : v);
  changed();
});
$('#mo-tl-l').addEventListener('keydown', e => e.stopPropagation());

// canvas interactions: scrub, move/trim bars, drag keys
let tdrag = null;
function hitRow(e) { const r = tlc.getBoundingClientRect(); return { x: e.clientX - r.left, i: Math.floor((e.clientY - r.top) / ROW) }; }
rul.addEventListener('pointerdown', e => { rul.setPointerCapture(e.pointerId); if (MO.playing) stop(); const go = ev => seek(xt(ev.clientX - rul.getBoundingClientRect().left)); go(e); rul.onpointermove = go; rul.onpointerup = () => { rul.onpointermove = null; timelineDom(); }; });
tlc.addEventListener('pointerdown', e => {
  const { x, i } = hitRow(e), r = rows()[i];
  if (!r) { MO.sel = null; MO.selKeys.clear(); return changed(false); }
  const L = r.L;
  MO.sel = L.id;
  tlc.setPointerCapture(e.pointerId);
  if (r.k) {
    const q = L.keys[r.k].find(k => Math.abs(tx(k.t) - x) < 7);
    if (!q) { if (!e.shiftKey) MO.selKeys.clear(); return changed(false); }
    if (e.shiftKey) MO.selKeys.has(q.id) ? MO.selKeys.delete(q.id) : MO.selKeys.add(q.id);
    else if (!MO.selKeys.has(q.id)) { MO.selKeys.clear(); MO.selKeys.add(q.id); }
    pushUndo();
    const keys = allKeys().filter(k => MO.selKeys.has(k.id));
    tdrag = { kind: 'keys', x0: x, keys: keys.map(k => [k, k.t]) };
  } else {
    const x0 = tx(L.in), x1 = tx(L.out);
    pushUndo();
    if (Math.abs(x - x0) < 6) tdrag = { kind: 'in', L, x0: x, v: L.in };
    else if (Math.abs(x - x1) < 6) tdrag = { kind: 'out', L, x0: x, v: L.out };
    else if (x > x0 && x < x1) tdrag = { kind: 'bar', L, x0: x, s: L.start, a: L.in, b: L.out, keys: PROPS.flatMap(([k]) => L.keys[k].map(q => [q, q.t])) };
    else undoS.pop();
  }
  changed(false);
});
tlc.addEventListener('pointermove', e => {
  const { x } = hitRow(e);
  if (!tdrag) {
    const r = rows()[hitRow(e).i];
    tlc.style.cursor = r && !r.k && (Math.abs(x - tx(r.L.in)) < 6 || Math.abs(x - tx(r.L.out)) < 6) ? 'ew-resize' : 'default';
    return;
  }
  const fps = MO.comp.fps, d = K.snap((x - tdrag.x0) / MO.view.pps, fps);
  if (tdrag.kind === 'keys') for (const [k, t0] of tdrag.keys) k.t = clamp(K.snap(t0 + d, fps), 0, MO.comp.dur);
  if (tdrag.kind === 'in') tdrag.L.in = clamp(K.snap(tdrag.v + d, fps), 0, tdrag.L.out - fr());
  if (tdrag.kind === 'out') tdrag.L.out = clamp(K.snap(tdrag.v + d, fps), tdrag.L.in + fr(), MO.comp.dur * 4);
  if (tdrag.kind === 'bar') { const L = tdrag.L; L.start = tdrag.s + d; L.in = tdrag.a + d; L.out = tdrag.b + d; for (const [k, t0] of tdrag.keys) k.t = t0 + d; }
  render();
});
tlc.addEventListener('pointerup', () => {
  if (!tdrag) return;
  if (tdrag.kind === 'keys') for (const L of MO.layers) for (const [k] of PROPS) L.keys[k].sort((a, b) => a.t - b.t);
  tdrag = null; changed();
});
$('#mo-tl-body').addEventListener('wheel', e => {
  if (!(e.ctrlKey || e.metaKey || e.altKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) { const r = tlc.getBoundingClientRect(), at = xt(e.clientX - r.left); MO.view.pps = clamp(MO.view.pps * Math.exp(-e.deltaY * 0.003), 2, 2000); MO.view.sx = Math.max(0, at - (e.clientX - r.left) / MO.view.pps); }
  else MO.view.sx = Math.max(0, MO.view.sx + e.deltaX / MO.view.pps);
  drawTimeline();
}, { passive: false });
const allKeys = () => MO.layers.flatMap(L => PROPS.flatMap(([k]) => L.keys[k]));

// ---------- properties panel ----------

const BL = D.BLENDS;
function propsDom() {
  const L = selLayer(), box = $('#mo-props');
  if (box.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const selK = allKeys().filter(k => MO.selKeys.has(k.id));
  let h = '';
  if (selK.length) h += `<h4>${selK.length} quadro${selK.length > 1 ? 's' : ''}-chave</h4><div class="row"><button class="btn" data-p="ease:linear">Linear</button><button class="btn" data-p="ease:ease">Suave (F9)</button><button class="btn" data-p="ease:hold">Manter</button><button class="btn" data-p="delkeys">Excluir</button></div>`;
  if (!L) { box.innerHTML = h + '<p class="empty">Selecione uma camada na linha do tempo ou no visor.</p>'; return; }
  const m = L.type === 'media' && media(L.media);
  h += `<h4>${esc(L.name)}</h4><p class="sub">${{ media: m ? { image: 'Imagem', video: 'Vídeo', audio: 'Áudio' }[m.kind] : 'Mídia ausente', text: 'Texto', solid: 'Sólido' }[L.type]} · ${K.timecode(L.in, MO.comp.fps)} a ${K.timecode(L.out, MO.comp.fps)}</p>
    <label>Mesclagem<select data-p="blend">${BL.map(([v, n]) => `<option value="${v}" ${v === L.blend ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  if (L.type === 'text') h += `<label>Texto<textarea data-p="text.content" rows="3">${esc(L.text.content)}</textarea></label>
    <label>Fonte<select data-p="text.family">${['Inter', 'Montserrat', 'Playfair Display', 'Bebas Neue', 'Roboto Mono', 'Caveat', 'Georgia', 'Impact'].map(f => `<option ${f === L.text.family ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
    <div class="two"><label>Tamanho<input type="number" data-p="text.size" value="${L.text.size}" min="4" max="1000"></label><label>Cor<input type="color" data-p="text.color" value="${L.text.color}"></label></div>
    <div class="two"><label>Alinhar<select data-p="text.align">${[['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']].map(([v, n]) => `<option value="${v}" ${v === L.text.align ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="chk"><input type="checkbox" data-p="text.bold" ${L.text.bold ? 'checked' : ''}> Negrito</label></div>`;
  if (L.type === 'solid') h += `<div class="two"><label>Cor<input type="color" data-p="solid.color" value="${L.solid.color}"></label><label>Largura<input type="number" data-p="solid.w" value="${L.solid.w}"></label></div><label>Altura<input type="number" data-p="solid.h" value="${L.solid.h}"></label>`;
  if (m && m.kind !== 'image') h += `<label>Volume %<input type="range" data-p="vol" min="0" max="200" value="${L.vol}"></label>`;
  h += `<h4>Animações prontas</h4><div class="row"><button class="btn" data-p="pre:fadein">Surgir</button><button class="btn" data-p="pre:fadeout">Sumir</button><button class="btn" data-p="pre:zoom">Zoom lento</button><button class="btn" data-p="pre:slide">Entrar pela esquerda</button><button class="btn" data-p="pre:pop">Saltar</button></div>
    <h4>Camada</h4><div class="row"><button class="btn" data-p="fit">Preencher tela</button><button class="btn" data-p="center">Centralizar</button><button class="btn" data-p="dup">Duplicar</button><button class="btn" data-p="split">Dividir no cursor</button><button class="btn" data-p="up">Subir</button><button class="btn" data-p="down">Descer</button><button class="btn bad" data-p="del">Excluir</button></div>`;
  box.innerHTML = h;
}
$('#mo-props').addEventListener('change', e => {
  const el = e.target, path = el.dataset.p, L = selLayer();
  if (!path || !L) return;
  pushUndo();
  const v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? +el.value : el.value;
  const [a, b] = path.split('.');
  if (b) L[a][b] = v; else L[a] = v;
  changed();
});
$('#mo-props').addEventListener('input', e => { const L = selLayer(); if (L && e.target.dataset.p === 'text.content') { L.text.content = e.target.value; render(); } });
$('#mo-props').addEventListener('keydown', e => e.stopPropagation());
$('#mo-props').addEventListener('click', e => {
  const p = e.target.dataset.p, L = selLayer();
  if (!p || e.target.tagName !== 'BUTTON') return;
  if (p.startsWith('ease:')) { pushUndo(); for (const k of allKeys()) if (MO.selKeys.has(k.id)) k.ease = p.slice(5); return changed(); }
  if (p === 'delkeys') return deleteKeys();
  if (!L) return;
  if (p.startsWith('pre:')) return preset(L, p.slice(4));
  pushUndo();
  const c = MO.comp, i = MO.layers.indexOf(L), [w, h] = srcSize(L);
  if (p === 'fit') { const k = Math.max(c.w / w, c.h / h) * 100; setProp(L, 'scale', [Math.round(k * 10) / 10, Math.round(k * 10) / 10]); setProp(L, 'pos', [c.w / 2, c.h / 2]); }
  if (p === 'center') setProp(L, 'pos', [c.w / 2, c.h / 2]);
  if (p === 'dup') { const n = structuredClone(L); n.id = id(); n.name += ' cópia'; for (const [k] of PROPS) n.keys[k].forEach(q => (q.id = id())); MO.layers.splice(i, 0, n); MO.sel = n.id; }
  if (p === 'split') {
    if (MO.t <= L.in || MO.t >= L.out) { undoS.pop(); return A.toast('Posicione o cursor de tempo dentro da camada'); }
    const n = structuredClone(L); n.id = id(); n.name += ' (2)'; for (const [k] of PROPS) n.keys[k].forEach(q => (q.id = id()));
    L.out = MO.t; n.in = MO.t; MO.layers.splice(i, 0, n); MO.sel = n.id;
  }
  if (p === 'up' && i > 0) [MO.layers[i - 1], MO.layers[i]] = [MO.layers[i], MO.layers[i - 1]];
  if (p === 'down' && i < MO.layers.length - 1) [MO.layers[i + 1], MO.layers[i]] = [MO.layers[i], MO.layers[i + 1]];
  if (p === 'del') { MO.layers.splice(i, 1); MO.sel = null; cleanRuntimes(); }
  changed();
});
function preset(L, kind) {
  pushUndo();
  const fps = MO.comp.fps, a = K.snap(L.in, fps), b = K.snap(Math.min(L.out, MO.comp.dur), fps), d = Math.min(0.6, (b - a) / 2), P = propsAt(L, MO.t);
  const put = (k, t, v, ease = 'ease') => { L.keys[k] = L.keys[k].filter(q => Math.abs(q.t - t) > 1e-6); L.keys[k].push({ id: id(), t: K.snap(t, fps), v, ease }); L.keys[k].sort((x, y) => x.t - y.t); };
  if (kind === 'fadein') { put('op', a, 0); put('op', a + d, P.op || 100); }
  if (kind === 'fadeout') { put('op', b - d, P.op || 100); put('op', b - fr(), 0); }
  if (kind === 'zoom') { put('scale', a, P.scale, 'linear'); put('scale', b - fr(), P.scale.map(s => Math.round(s * 1.15 * 10) / 10), 'linear'); }
  if (kind === 'slide') { put('pos', a, [-P.w * (P.scale[0] / 100) / 2, P.pos[1]]); put('pos', a + d * 1.5, P.pos); }
  if (kind === 'pop') { put('scale', a, [0, 0]); put('scale', a + d * 0.6, P.scale.map(s => s * 1.12)); put('scale', a + d, P.scale); }
  MO.open.add(L.id);
  changed();
}
function deleteKeys() {
  if (!MO.selKeys.size) return false;
  pushUndo();
  for (const L of MO.layers) for (const [k] of PROPS) {
    const before = L.keys[k];
    L.keys[k] = before.filter(q => !MO.selKeys.has(q.id));
    if (!L.keys[k].length && before.length) L.p[k] = before[0].v;
  }
  MO.selKeys.clear();
  changed();
  return true;
}

// ---------- project (media pool) ----------

function projectDom() {
  $('#mo-media').innerHTML = MO.media.map(m => `<div class="mm" data-m="${m.id}" draggable="true" title="Clique duas vezes para adicionar no cursor de tempo">
    <span class="mk ${m.kind}">${{ image: 'IMG', video: 'VÍD', audio: 'SOM' }[m.kind]}</span><span class="nm">${esc(m.name)}</span>
    <span class="d">${m.kind === 'image' ? `${m.w}×${m.h}` : K.timecode(m.dur || 0, MO.comp.fps)}</span>
    <button data-a="add" aria-label="Adicionar à composição" title="Adicionar à composição">＋</button></div>`).join('') || '<p class="empty">Nada importado ainda.</p>';
}
$('#mo-media').addEventListener('click', e => { const it = e.target.closest('[data-m]'); if (it && e.target.dataset.a === 'add') addMediaLayer(media(it.dataset.m)); });
$('#mo-media').addEventListener('dblclick', e => { const it = e.target.closest('[data-m]'); if (it) addMediaLayer(media(it.dataset.m)); });
$('#mo-media').addEventListener('dragstart', e => { const it = e.target.closest('[data-m]'); if (it) e.dataTransfer.setData('text/lunar-media', it.dataset.m); });
$('#mo-stage').addEventListener('dragover', e => e.preventDefault());
$('#mo-stage').addEventListener('drop', e => {
  e.preventDefault();
  const mid = e.dataTransfer.getData('text/lunar-media');
  if (mid) return addMediaLayer(media(mid));
  importFiles([...e.dataTransfer.files], true);
});

function addMediaLayer(m) {
  if (!m) return;
  pushUndo();
  const c = MO.comp, L = newLayer('media', m.name, { media: m.id });
  if (m.kind !== 'image') L.out = Math.min(c.dur, MO.t + (m.dur || c.dur));
  const k = Math.min(1, c.w / m.w, c.h / m.h) * 100;
  if (m.kind !== 'audio') L.p.scale = [Math.round(k * 10) / 10, Math.round(k * 10) / 10];
  if (m.kind === 'audio') L.p.op = 0;
  MO.layers.unshift(L);
  MO.sel = L.id;
  changed();
}

function probe(m) {
  return new Promise(res => {
    const el = document.createElement(m.kind === 'audio' ? 'audio' : 'video');
    el.preload = 'metadata';
    el.onloadedmetadata = () => { m.dur = el.duration || 0; m.w = el.videoWidth || 0; m.h = el.videoHeight || 0; res(m); };
    el.onerror = () => res(null);
    el.src = m.url;
  });
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Imagem inválida')); i.src = src; });
export async function importFiles(files, addToComp) {
  for (const f of files) {
    const kind = f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'audio' : f.type.startsWith('image/') ? 'image' : null;
    if (/\.lunarmov$/i.test(f.name)) { await loadProject(await f.text()); continue; }
    if (!kind) { A.toast(f.name + ': formato não suportado'); continue; }
    let m = { id: id(), kind, name: f.name.replace(/\.[^.]+$/, ''), blob: f };
    if (kind === 'image') {
      const u = URL.createObjectURL(f);
      try { const img = await loadImg(u); m.canvas = D.mk(img.width, img.height); m.canvas.getContext('2d').drawImage(img, 0, 0); m.w = img.width; m.h = img.height; }
      catch (e) { A.toast(f.name + ': ' + e.message); continue; } finally { URL.revokeObjectURL(u); }
    } else {
      m.url = URL.createObjectURL(f);
      if (!(await probe(m))) { A.toast(f.name + ': o navegador não abre esse arquivo'); continue; }
      if (kind === 'video' && !m.w) m.kind = 'audio';
    }
    MO.media.push(m);
    if (addToComp) addMediaLayer(m);
  }
  MO.dirty = true;
  projectDom();
}

// ---------- Imagem -> Movimento ----------

function layerCanvas(L) {
  // the layer alone, with its mask and styles, at full opacity
  const keep = D.doc.layers, c = D.mk(D.doc.w, D.doc.h);
  D.doc.layers = [Object.assign(Object.create(Object.getPrototypeOf(L)), L, { opacity: 1, blend: 'source-over', visible: true })];
  D.composite(c);
  D.doc.layers = keep;
  return c;
}
function cropToContent(c) {
  const b = M.bbox(M.alphaMask(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), c.width, c.height);
  if (!b) return null;
  const o = D.mk(b.w, b.h);
  o.getContext('2d').drawImage(c, -b.x, -b.y);
  return { c: o, b };
}
// mode: 'flat' | 'layers'. Sending again updates media that came from the same image layer.
export function importFromImage(mode, matchSize) {
  const doc = D.doc;
  if (!doc.layers.length) return A.toast('A aba Imagem está vazia');
  A.commitText();
  pushUndo();
  if (matchSize) { MO.comp.w = doc.w; MO.comp.h = doc.h; MO.view.pps = 0; }
  const c = MO.comp, k = Math.min(c.w / doc.w, c.h / doc.h);
  const items = mode === 'flat'
    ? [{ key: 'img:flat', name: doc.name + ' (mesclada)', canvas: D.flattened(), opacity: 1, blend: 'source-over', visible: true }]
    : doc.layers.map(L => ({ key: 'img:' + L.id, name: L.name, canvas: layerCanvas(L), opacity: L.opacity, blend: L.blend, visible: L.visible }));
  let added = 0, updated = 0;
  for (const it of items) {
    const cut = cropToContent(it.canvas);
    if (!cut) continue;
    const old = MO.media.find(m => m.srcKey === it.key);
    if (old) {
      old.canvas = cut.c; old.w = cut.b.w; old.h = cut.b.h; old.name = it.name;
      for (const [lid, r] of rt) if (r.media === old.id) rt.delete(lid);
      updated++;
      continue;
    }
    const m = { id: id(), kind: 'image', name: it.name, canvas: cut.c, w: cut.b.w, h: cut.b.h, srcKey: it.key };
    MO.media.push(m);
    const L = newLayer('media', it.name, { media: m.id, blend: it.blend, visible: it.visible, start: 0, in: 0 });
    L.p.op = Math.round(it.opacity * 100);
    L.p.scale = [Math.round(k * 1000) / 10, Math.round(k * 1000) / 10];
    L.p.pos = [c.w / 2 + (cut.b.x + cut.b.w / 2 - doc.w / 2) * k, c.h / 2 + (cut.b.y + cut.b.h / 2 - doc.h / 2) * k];
    MO.layers.unshift(L);
    added++;
  }
  if (!added && !updated) { undoS.pop(); return A.toast('Nada visível para enviar'); }
  setWorkspace('mo');
  changed();
  projectDom();
  A.toast([added && `${added} camada${added > 1 ? 's' : ''} adicionada${added > 1 ? 's' : ''}`, updated && `${updated} atualizada${updated > 1 ? 's' : ''}`].filter(Boolean).join(' · '));
}

// ---------- Movimento -> Imagem ----------

function frameToImage() {
  if (MO.playing) stop();
  const c = MO.comp, f = D.mk(c.w, c.h);
  frameAt(MO.t, f);
  const doc = D.doc, L = new D.Layer(doc.w, doc.h, 'Quadro ' + K.timecode(MO.t, c.fps)), k = Math.min(doc.w / c.w, doc.h / c.h);
  L.x.imageSmoothingQuality = 'high';
  L.x.drawImage(f, (doc.w - c.w * k) / 2, (doc.h - c.h * k) / 2, c.w * k, c.h * k);
  doc.layers.splice(doc.active + 1, 0, L); doc.active++;
  D.commit('Quadro do Movimento', [L]);
  setWorkspace('img');
  A.refresh();
  A.toast('Quadro enviado como nova camada');
}

// ---------- export ----------

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const MIMES = [['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'MP4 (H.264)', 'mp4'], ['video/webm;codecs=vp9,opus', 'WebM (VP9)', 'webm'], ['video/webm;codecs=vp8,opus', 'WebM (VP8)', 'webm'], ['video/webm', 'WebM', 'webm']];
function exportVideo(ui) {
  const fmts = window.MediaRecorder ? MIMES.filter(m => MediaRecorder.isTypeSupported(m[0])) : [];
  if (!fmts.length) return A.toast('Este navegador não grava vídeo. Use Chrome, Edge ou Firefox.');
  ui.dialog({
    title: 'Exportar vídeo', ok: 'Gravar',
    fields: [
      { k: 'fmt', label: 'Formato', type: 'select', val: 0, options: fmts.map((m, i) => [i, m[1]]) },
      { k: 'mbps', label: 'Qualidade (Mbps)', min: 1, max: 50, val: 12 },
      { k: 'name', label: 'Nome do arquivo', type: 'text', val: MO.comp.name },
    ],
    html: `<p style="margin:0;color:var(--mute)">A gravação acontece em tempo real: ${MO.comp.dur.toFixed(1)} s de composição levam ${MO.comp.dur.toFixed(1)} s. Deixe esta aba aberta e visível.</p>`,
    onOk: v => record(fmts[v.fmt], v.mbps, v.name.trim() || 'video'),
  });
}
function record([mime, , ext], mbps, name) {
  if (MO.playing) stop();
  ensureAudio();
  const stream = view.captureStream(MO.comp.fps);
  if (recDest) for (const tr of recDest.stream.getAudioTracks()) stream.addTrack(tr);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: mbps * 1e6, audioBitsPerSecond: 192000 });
  const chunks = [], bar = $('#mo-rec');
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    bar.hidden = true; exporting = null; MO.loop = $('#mo-loop').checked;
    for (const tr of stream.getVideoTracks()) tr.stop();
    if (chunks.cancelled) return A.toast('Exportação cancelada');
    download(new Blob(chunks, { type: mime.split(';')[0] }), name.replace(/[^\p{L}\p{N}\-_ ]+/gu, '') + '.' + ext);
    A.toast('Vídeo exportado');
  };
  exporting = {
    stop: () => rec.state !== 'inactive' && rec.stop(),
    progress: f => { bar.querySelector('i').style.width = Math.round(f * 100) + '%'; bar.querySelector('span').textContent = `Gravando… ${Math.round(f * 100)}%`; },
  };
  bar.hidden = false;
  bar.querySelector('button').onclick = () => { chunks.cancelled = true; stop(); exporting?.stop(); };
  MO.t = 0; MO.loop = false;
  syncMedia();
  // give video elements a moment to seek to the first frame before recording starts
  setTimeout(() => { rec.start(250); play(); }, 300);
}
function exportFrame() {
  const f = D.mk(MO.comp.w, MO.comp.h);
  frameAt(MO.t, f);
  f.toBlob(b => download(b, `${MO.comp.name} ${K.timecode(MO.t, MO.comp.fps).replace(/:/g, '-')}.png`), 'image/png');
}

// ---------- save / load ----------

const toDataURL = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
async function saveProject() {
  if (MO.playing) stop();
  const media = [];
  let bytes = 0;
  for (const m of MO.media) {
    const data = m.kind === 'image' ? m.canvas.toDataURL('image/png') : await toDataURL(m.blob);
    bytes += data.length;
    media.push({ id: m.id, kind: m.kind, name: m.name, w: m.w, h: m.h, dur: m.dur, srcKey: m.srcKey || null, data });
  }
  if (bytes > 300e6) A.toast('Projeto grande: o arquivo pode demorar para salvar');
  download(new Blob([JSON.stringify({ app: 'lunar-motion', version: 1, comp: MO.comp, layers: MO.layers, media })], { type: 'application/json' }), MO.comp.name + '.lunarmov');
  MO.dirty = false;
}
async function loadProject(text) {
  let p;
  try { p = JSON.parse(text); } catch { return A.toast('Projeto inválido'); }
  if (p.app !== 'lunar-motion' || !Array.isArray(p.layers) || !Array.isArray(p.media)) return A.toast('Esse arquivo não é um projeto de Movimento do Lunar');
  if (MO.playing) stop();
  const ms = [];
  for (const o of p.media) {
    if (typeof o.data !== 'string' || !/^data:(image|video|audio)\//.test(o.data)) continue;
    const m = { id: String(o.id), kind: ['image', 'video', 'audio'].includes(o.kind) ? o.kind : 'image', name: String(o.name || 'Mídia').slice(0, 120), w: +o.w || 1, h: +o.h || 1, dur: +o.dur || 0, srcKey: o.srcKey || null };
    if (m.kind === 'image') { const img = await loadImg(o.data); m.canvas = D.mk(img.width, img.height); m.canvas.getContext('2d').drawImage(img, 0, 0); }
    else { m.blob = await (await fetch(o.data)).blob(); m.url = URL.createObjectURL(m.blob); }
    ms.push(m);
  }
  const c = p.comp || {};
  MO.comp = { name: String(c.name || 'Composição').slice(0, 100), w: clamp(c.w | 0, 16, 7680), h: clamp(c.h | 0, 16, 4320), fps: clamp(c.fps | 0, 1, 120), dur: clamp(+c.dur || 10, 0.1, 3600), bg: /^#[0-9a-f]{6}$/i.test(c.bg) ? c.bg : '#000000' };
  for (const [, r] of rt) if (r.el instanceof HTMLMediaElement) r.el.pause();
  rt.clear();
  MO.media = ms; MO.layers = p.layers; MO.sel = null; MO.selKeys.clear(); MO.t = 0; MO.view.pps = 0;
  undoS.length = redoS.length = 0; MO.dirty = false;
  fitView(); changed(false); projectDom();
}

// ---------- composition settings ----------

function compDialog(ui) {
  const c = MO.comp;
  ui.dialog({
    title: 'Configurações da composição', ok: 'Aplicar',
    fields: [
      { k: 'name', label: 'Nome', type: 'text', val: c.name },
      { k: 'preset', label: 'Predefinição', type: 'select', val: 'x', options: [['x', 'Manter'], ['1920x1080', 'Full HD 1920 × 1080'], ['3840x2160', '4K 3840 × 2160'], ['1280x720', 'HD 1280 × 720'], ['1080x1920', 'Vertical 1080 × 1920'], ['1080x1080', 'Quadrado 1080 × 1080'], ['1080x1350', 'Retrato 1080 × 1350']] },
      { k: 'w', label: 'Largura', type: 'number', min: 16, max: 7680, val: c.w }, { k: 'h', label: 'Altura', type: 'number', min: 16, max: 4320, val: c.h },
      { k: 'fps', label: 'Quadros por segundo', type: 'select', val: c.fps, options: [[24, '24'], [25, '25'], [30, '30'], [50, '50'], [60, '60']] },
      { k: 'dur', label: 'Duração (s)', type: 'number', min: 0.1, max: 3600, step: 0.1, val: c.dur },
      { k: 'bg', label: 'Cor de fundo', type: 'color', val: c.bg },
    ],
    after: () => { $('#f_preset').onchange = e => { const [w, h] = e.target.value.split('x'); if (h) { $('#f_w').value = w; $('#f_h').value = h; } }; },
    onOk: v => {
      pushUndo();
      Object.assign(MO.comp, { name: v.name.trim() || c.name, w: clamp(v.w | 0, 16, 7680), h: clamp(v.h | 0, 16, 4320), fps: +v.fps, dur: clamp(+v.dur, 0.1, 3600), bg: v.bg });
      MO.t = Math.min(MO.t, MO.comp.dur); MO.view.pps = 0;
      fitView(); changed();
    },
  });
}

// ---------- new layers ----------

function addText() {
  pushUndo();
  const c = MO.comp, L = newLayer('text', 'Texto', { text: { content: 'Seu texto', family: 'Inter', size: Math.round(c.h / 10), color: '#ffffff', bold: true, align: 'center' } });
  MO.layers.unshift(L); MO.sel = L.id;
  changed();
  setTimeout(() => { const ta = $('#mo-props textarea'); ta?.focus(); ta?.select(); }, 0);
}
function addSolid(color) {
  pushUndo();
  const c = MO.comp, L = newLayer('solid', 'Sólido', { solid: { color, w: c.w, h: c.h } });
  MO.layers.unshift(L); MO.sel = L.id;
  changed();
}

// ---------- workspace + wiring ----------

export function setWorkspace(ws) {
  const mo = ws === 'mo';
  document.body.classList.toggle('mo', mo);
  document.querySelectorAll('[data-ws]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ws === ws));
  if (mo) { A.commitText(); A.cancelInteractions(); requestAnimationFrame(() => { fitView(); changed(false); projectDom(); }); }
  else { if (MO.playing) stop(); requestAnimationFrame(() => { A.placeBoard(); A.refresh(); }); }
}
function changed(dirty = true) {
  if (dirty) MO.dirty = true;
  render(); timelineDom(); propsDom();
  $('#mo-undo').disabled = !undoS.length; $('#mo-redo').disabled = !redoS.length;
  $('#mo-comp').textContent = `${MO.comp.name} · ${MO.comp.w}×${MO.comp.h} · ${MO.comp.fps} qps · ${MO.comp.dur.toFixed(1)} s`;
}
function step(n) { if (MO.playing) stop(); seek(MO.t + n * fr()); timelineDom(); }
function jumpKey(dir) {
  const L = selLayer(), ts = (L ? PROPS.flatMap(([k]) => L.keys[k]) : allKeys()).map(k => k.t).concat(L ? [L.in, L.out] : []).sort((a, b) => a - b);
  const t = dir > 0 ? ts.find(x => x > MO.t + 1e-6) : ts.reverse().find(x => x < MO.t - 1e-6);
  if (t != null) { seek(t); timelineDom(); }
}

export function initMotion(ui, me) {
  const bar = $('#mo-bar');
  bar.addEventListener('click', e => {
    const a = e.target.closest('[data-mo]')?.dataset.mo;
    const acts = {
      play: toggle, start: () => { if (MO.playing) stop(); seek(0); timelineDom(); }, end: () => { if (MO.playing) stop(); seek(MO.comp.dur - fr()); timelineDom(); },
      prev: () => step(-1), next: () => step(1), undo, redo,
      import: () => $('#mo-file').click(), fromImage: () => sendDialog(ui), text: addText, solid: () => addSolid('#1e88e5'),
      comp: () => compDialog(ui), video: () => exportVideo(ui), frame: exportFrame, toImage: frameToImage,
      save: saveProject, open: () => $('#mo-file').click(),
      fitTl: () => { fitTimeline(); drawTimeline(); },
    };
    acts[a]?.();
  });
  $('#mo-loop').addEventListener('change', e => (MO.loop = e.target.checked));
  $('#mo-time').addEventListener('change', e => { const t = K.parseTime(e.target.value, MO.comp.fps); if (t != null) { seek(t); timelineDom(); } else e.target.value = K.timecode(MO.t, MO.comp.fps); });
  $('#mo-time').addEventListener('keydown', e => e.stopPropagation());
  $('#mo-file').addEventListener('change', e => { importFiles([...e.target.files], false); e.target.value = ''; });
  document.querySelectorAll('[data-ws]').forEach(b => b.addEventListener('click', () => setWorkspace(b.dataset.ws)));
  new ResizeObserver(() => { if (document.body.classList.contains('mo')) { fitView(); drawTimeline(); } }).observe($('#mo'));

  addEventListener('keydown', e => {
    if (e.altKey && (e.key === '1' || e.key === '2')) { e.preventDefault(); setWorkspace(e.key === '1' ? 'img' : 'mo'); return; }
    if (!document.body.classList.contains('mo') || $('#dlg').open) return;
    if (e.target.closest?.('input:not([type=range]):not([type=checkbox]),textarea,select')) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    const map = {
      ' ': toggle, home: () => { if (MO.playing) stop(); seek(0); timelineDom(); }, end: () => { if (MO.playing) stop(); seek(MO.comp.dur - fr()); timelineDom(); },
      arrowleft: () => step(e.shiftKey ? -10 : -1), arrowright: () => step(e.shiftKey ? 10 : 1), j: () => jumpKey(-1), k: () => jumpKey(1),
      delete: () => deleteKeys() || (selLayer() && $('#mo-props [data-p="del"]')?.click()), backspace: () => deleteKeys() || (selLayer() && $('#mo-props [data-p="del"]')?.click()),
      f9: () => { if (!MO.selKeys.size) return; pushUndo(); for (const q of allKeys()) if (MO.selKeys.has(q.id)) q.ease = 'ease'; changed(); },
      '[': () => { const L = selLayer(); if (!L) return; pushUndo(); if (e.altKey) L.in = Math.min(MO.t, L.out - fr()); else { const d = MO.t - L.in; L.start += d; L.out += d; L.in = MO.t; for (const [p] of PROPS) L.keys[p].forEach(q => (q.t += d)); } changed(); },
      ']': () => { const L = selLayer(); if (!L) return; pushUndo(); if (e.altKey) L.out = Math.max(MO.t + fr(), L.in + fr()); else { const d = MO.t - L.out; L.start += d; L.in += d; L.out = MO.t; for (const [p] of PROPS) L.keys[p].forEach(q => (q.t += d)); } changed(); },
    };
    if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (ctrl && k === 'y') { e.preventDefault(); redo(); return; }
    if (ctrl && k === 's') { e.preventDefault(); saveProject(); return; }
    if (ctrl && k === 'd') { e.preventDefault(); $('#mo-props [data-p="dup"]')?.click(); return; }
    if (ctrl && e.shiftKey && k === 'd') { e.preventDefault(); $('#mo-props [data-p="split"]')?.click(); return; }
    if (ctrl && k === 'm') { e.preventDefault(); exportVideo(ui); return; }
    if (ctrl || (e.altKey && k !== '[' && k !== ']')) return;
    if (map[k]) { e.preventDefault(); map[k](); }
  }, true);
  addEventListener('beforeunload', e => { if (MO.dirty && MO.layers.length) { e.preventDefault(); e.returnValue = ''; } });
  changed(false);
  projectDom();
}

export function sendDialog(ui) {
  const sent = MO.media.some(m => m.srcKey?.startsWith('img:'));
  ui.dialog({
    title: 'Enviar para Movimento', ok: 'Enviar',
    fields: [
      { k: 'mode', label: 'O que enviar', type: 'select', val: 'layers', options: [['layers', 'Cada camada separada (dá para animar uma a uma)'], ['flat', 'A imagem mesclada numa camada só']] },
      { k: 'size', label: 'Usar o tamanho da imagem na composição', type: 'check', val: !MO.layers.length },
    ],
    html: `<p style="margin:0;color:var(--mute)">${sent ? 'Camadas que já foram enviadas antes são atualizadas no lugar, mantendo as animações.' : 'Depois de editar na aba Imagem, envie de novo para atualizar o Movimento sem perder as animações.'}</p>`,
    onOk: v => importFromImage(v.mode, v.size),
  });
}
