// Document model: layers, selection, history and compositing.
import * as M from './core/mask.js';

let uid = 0;
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
export const ctx = c => c.getContext('2d', { willReadFrequently: true });
export const copyCanvas = c => { const n = mk(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; };

export class Layer {
  constructor(w, h, name) {
    this.id = ++uid;
    this.name = name;
    this.c = mk(w, h);
    this.x = ctx(this.c);
    this.visible = true;
    this.opacity = 1;
    this.blend = 'source-over';
    this.mask = null;      // canvas: alpha = how visible the layer is
    this.maskOn = true;
    this.fx = {};          // {shadow, glow, stroke}
    this.text = null;      // text layer settings, null for pixel layers
    this.lockAlpha = false; // paint only where the layer already has pixels
    this.locked = false;    // no edits at all
    this.fill = 1;          // opacity of the pixels only, styles keep layer opacity
    this.ver = 0;
  }
  get mx() { return this.mask && ctx(this.mask); }
}

export const BLENDS = [
  ['source-over', 'Normal'], ['multiply', 'Multiplicação'], ['screen', 'Divisão de tela'], ['overlay', 'Sobrepor'],
  ['darken', 'Escurecer'], ['lighten', 'Clarear'], ['color-dodge', 'Subexposição de cor'], ['color-burn', 'Superexposição de cor'],
  ['soft-light', 'Luz suave'], ['hard-light', 'Luz direta'], ['difference', 'Diferença'], ['exclusion', 'Exclusão'],
  ['hue', 'Matiz'], ['saturation', 'Saturação'], ['color', 'Cor'], ['luminosity', 'Luminosidade'],
];

export const doc = {
  w: 0, h: 0, name: 'Sem título',
  layers: [], active: 0,
  sel: null,            // Uint8Array mask or null
  selCanvas: null,      // same mask as canvas alpha, for clipping
  selSegs: null,        // outline segments for marching ants
  lastSel: null,
  editMask: false,      // painting goes to the active layer's mask
  guides: { x: [], y: [] },
  dirty: false,
};
export const active = () => doc.layers[doc.active];

// ---------- selection ----------

export function setSelection(m) {
  if (doc.sel) doc.lastSel = doc.sel;
  doc.sel = m && !M.isEmpty(m) ? m : null;
  doc.selCanvas = null;
  doc.selSegs = null;
  if (!doc.sel) return;
  const c = mk(doc.w, doc.h), x = c.getContext('2d'), id = x.createImageData(doc.w, doc.h);
  for (let i = 0; i < doc.sel.length; i++) id.data[i * 4 + 3] = doc.sel[i];
  x.putImageData(id, 0, 0);
  doc.selCanvas = c;
  doc.selSegs = M.outline(doc.sel, doc.w, doc.h);
}

// Shape drawn on a canvas -> mask (anti-aliased).
export function maskFromDraw(draw) {
  const c = mk(doc.w, doc.h), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000';
  draw(x);
  const d = x.getImageData(0, 0, doc.w, doc.h).data, m = new Uint8Array(doc.w * doc.h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
  return m;
}

// Region the next pixel op should touch: selection bounds or the whole canvas.
export function region() {
  const b = doc.sel ? M.bbox(doc.sel, doc.w, doc.h) : null;
  return b || { x: 0, y: 0, w: doc.w, h: doc.h };
}
export function maskIn(r) {
  if (!doc.sel) return null;
  const out = new Uint8Array(r.w * r.h);
  for (let y = 0; y < r.h; y++) out.set(doc.sel.subarray((r.y + y) * doc.w + r.x, (r.y + y) * doc.w + r.x + r.w), y * r.w);
  return out;
}

// ---------- text layers ----------

export function renderText(L) {
  const t = L.text, x = L.x;
  x.clearRect(0, 0, L.c.width, L.c.height);
  x.save();
  x.font = textFont(t);
  x.fillStyle = t.color;
  x.textBaseline = 'top';
  x.textAlign = t.align;
  const lines = t.content.split('\n'), lh = t.size * t.leading;
  lines.forEach((s, i) => {
    if (t.tracking) { drawTracked(x, s, t, i * lh); return; }
    x.fillText(s, t.x, t.y + i * lh);
  });
  x.restore();
  L.ver++;
}
function drawTracked(x, s, t, dy) {
  const w = [...s].reduce((a, ch) => a + x.measureText(ch).width + t.tracking, -t.tracking);
  let px = t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x;
  x.textAlign = 'left';
  for (const ch of s) { x.fillText(ch, px, t.y + dy); px += x.measureText(ch).width + t.tracking; }
  x.textAlign = t.align;
}
export const textFont = t => `${t.italic ? 'italic ' : ''}${t.bold ? '700 ' : '400 '}${t.size}px ${t.family}`;
export function textBounds(L) {
  const t = L.text, x = L.x;
  x.save(); x.font = textFont(t);
  const lines = t.content.split('\n');
  const w = Math.max(10, ...lines.map(s => x.measureText(s).width + Math.max(0, s.length - 1) * (t.tracking || 0)));
  x.restore();
  const h = lines.length * t.size * t.leading;
  const left = t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x;
  return { x: left, y: t.y, w, h };
}

// ---------- history ----------
// Each state keeps every layer's pixels. A layer whose `ver` did not change shares its
// ImageData with the previous state, so memory grows only with what was edited.

const MAX_STATES = 40;
export const history = { states: [], idx: -1, onChange: null };

function snapLayer(L, prev) {
  const p = prev && prev.find(s => s.id === L.id && s.ver === L.ver && s.w === L.c.width && s.h === L.c.height);
  return {
    id: L.id, ver: L.ver, w: L.c.width, h: L.c.height,
    name: L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, maskOn: L.maskOn, lockAlpha: L.lockAlpha, locked: L.locked, fill: L.fill,
    fx: structuredClone(L.fx), text: L.text && { ...L.text },
    data: p ? p.data : L.x.getImageData(0, 0, L.c.width, L.c.height),
    mask: L.mask ? (p && p.mask ? p.mask : ctx(L.mask).getImageData(0, 0, L.mask.width, L.mask.height)) : null,
  };
}

// changed: layers whose pixels or mask changed ('all' when unsure)
export function commit(name, changed = 'all') {
  for (const L of changed === 'all' ? doc.layers : changed) L && L.ver++;
  const prev = history.states[history.idx]?.layers;
  const state = {
    name, w: doc.w, h: doc.h, active: doc.active, sel: doc.sel,
    layers: doc.layers.map(L => snapLayer(L, prev)),
  };
  history.states.length = history.idx + 1;
  history.states.push(state);
  if (history.states.length > MAX_STATES) history.states.shift();
  history.idx = history.states.length - 1;
  doc.dirty = history.idx > 0;
  history.onChange?.();
}

export function resetHistory(name) {
  history.states = [];
  history.idx = -1;
  commit(name);
  doc.dirty = false;
}

export function goto(i) {
  const s = history.states[i];
  if (!s) return false;
  doc.w = s.w; doc.h = s.h;
  doc.layers = s.layers.map(o => {
    const L = new Layer(o.w, o.h, o.name);
    L.id = o.id; L.ver = o.ver;
    Object.assign(L, { visible: o.visible, opacity: o.opacity, blend: o.blend, maskOn: o.maskOn, lockAlpha: o.lockAlpha, locked: o.locked, fill: o.fill ?? 1, fx: structuredClone(o.fx), text: o.text && { ...o.text } });
    L.x.putImageData(o.data, 0, 0);
    if (o.mask) { L.mask = mk(o.w, o.h); ctx(L.mask).putImageData(o.mask, 0, 0); }
    return L;
  });
  doc.active = Math.min(s.active, doc.layers.length - 1);
  doc.sel = null;
  setSelection(s.sel);
  history.idx = i;
  doc.dirty = i > 0;
  history.onChange?.();
  return true;
}
export const undo = () => history.idx > 0 && goto(history.idx - 1);
export const redo = () => history.idx < history.states.length - 1 && goto(history.idx + 1);

// ---------- compositing ----------

let s1, s2, s3;
function scratch(w, h) {
  if (!s1 || s1.width !== w || s1.height !== h) { s1 = mk(w, h); s2 = mk(w, h); s3 = mk(w, h); }
  return [s1, s2, s3];
}

// Layer pixels with its mask applied. `over` substitutes live preview pixels or mask.
function layerImage(L, over) {
  const px = over?.layer === L && over.pixels ? over.pixels : L.c;
  const mask = over?.layer === L && over.mask ? over.mask : L.mask;
  if (!mask || !L.maskOn) return px;
  const [a] = scratch(doc.w, doc.h), x = a.getContext('2d');
  x.globalCompositeOperation = 'copy'; x.drawImage(px, 0, 0);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0);
  x.globalCompositeOperation = 'source-over';
  return a;
}

function silhouette(img, color) {
  const [, b] = scratch(doc.w, doc.h), x = b.getContext('2d');
  x.globalCompositeOperation = 'copy'; x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, doc.w, doc.h);
  x.globalCompositeOperation = 'source-over';
  return b;
}

function drawEffects(out, img, L) {
  const fx = L.fx, far = doc.w + doc.h + 1000;
  if (fx.stroke?.on) {
    const s = fx.stroke, sil = silhouette(img, s.color), [, , c] = scratch(doc.w, doc.h), cx = c.getContext('2d');
    cx.clearRect(0, 0, doc.w, doc.h);
    const steps = Math.max(12, Math.ceil(s.size * 4));
    for (let i = 0; i < steps; i++) { const a = (i / steps) * Math.PI * 2; cx.drawImage(sil, Math.cos(a) * s.size, Math.sin(a) * s.size); }
    out.globalAlpha = L.opacity * s.opacity; out.drawImage(c, 0, 0);
  }
  for (const k of ['shadow', 'glow']) {
    const s = fx[k];
    if (!s?.on) continue;
    out.save();
    out.globalAlpha = L.opacity * s.opacity;
    out.shadowColor = s.color;
    out.shadowBlur = s.size;
    const rad = ((s.angle ?? 135) * Math.PI) / 180, dist = k === 'shadow' ? s.distance : 0;
    // draw the image far away so only its shadow lands on the canvas
    out.shadowOffsetX = far - Math.cos(rad) * dist;
    out.shadowOffsetY = Math.sin(rad) * dist;
    out.drawImage(img, -far, 0);
    out.restore();
  }
}

export function composite(out, over) {
  const x = out.getContext('2d');
  x.clearRect(0, 0, out.width, out.height);
  for (const L of doc.layers) {
    if (!L.visible) continue;
    const img = layerImage(L, over);
    if (L.fx.shadow?.on || L.fx.glow?.on || L.fx.stroke?.on) drawEffects(x, img, L);
    x.globalAlpha = L.opacity * (L.fill ?? 1);
    x.globalCompositeOperation = L.blend;
    x.drawImage(img, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
  }
}

export function flattened() { const c = mk(doc.w, doc.h); composite(c); return c; }
