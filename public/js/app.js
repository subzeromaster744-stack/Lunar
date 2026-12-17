// View, input and tools.
import * as D from './doc.js';
import * as M from './core/mask.js';
import { clamp, rgbToHex, lum, unsharpMask } from './core/pixels.js';

const { doc, mk, ctx } = D;
const $ = s => document.querySelector(s);
export const vp = $('#vp'), board = $('#board'), view = $('#view'), ov = $('#ov'), txt = $('#txt');
const vctx = view.getContext('2d', { willReadFrequently: true });
const octx = ov.getContext('2d');
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;

export const S = {
  tool: 'brush', fg: [20, 22, 28], bg: [255, 255, 255],
  zoom: 1, ox: 0, oy: 0,
  over: null,          // live preview handed to the compositor
  stroke: null, drag: null, xf: null, crop: null, lasso: null, marq: null, grad: null, edit: null,
  cloneSrc: null, cloneOff: null, hover: null, space: false, alt: false, ants: 0, grid: true, rulers: true, snap: true,
  o: {
    brush: { size: 30, hard: 80, op: 100, flow: 100, spacing: 12 },
    pencil: { size: 1, op: 100 },
    eraser: { size: 40, hard: 70, op: 100, flow: 100, spacing: 12 },
    clone: { size: 60, hard: 60, op: 100, flow: 100, spacing: 10, all: false },
    dodge: { size: 70, hard: 30, exposure: 30, kind: 'dodge', spacing: 12 },
    retouch: { size: 50, hard: 40, strength: 50, kind: 'smudge' },
    fill: { tol: 32, contig: true, all: false, op: 100 },
    grad: { type: 'linear', kind: 'fgbg', op: 100, rev: false },
    marquee: { shape: 'rect', mode: 'new', feather: 0, ratio: 'free' },
    lasso: { poly: false, mode: 'new', feather: 0 },
    wand: { tol: 32, contig: true, all: false, mode: 'new' },
    shape: { shape: 'rect', fill: true, stroke: false, sw: 6, radius: 24, newLayer: true },
    text: { family: 'Inter', size: 72, bold: false, italic: false, align: 'left', leading: 1.2, tracking: 0 },
    pick: { sample: 1, all: true },
    crop: { ratio: 'free' },
    move: { auto: false },
  },
};
export const hooks = { panels() {}, options() {}, status() {}, histogram() {}, nav() {} };
export const fgHex = () => rgbToHex(...S.fg);
export const bgHex = () => rgbToHex(...S.bg);

export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('on'), 2200);
}

// ---------- view ----------

let raf = 0;
export function requestRender() { raf ||= requestAnimationFrame(renderNow); }
function renderNow() {
  raf = 0;
  if (view.width !== doc.w || view.height !== doc.h) { view.width = doc.w; view.height = doc.h; placeBoard(); }
  D.composite(view, S.over);
  drawOverlay();
  hooks.histogram();
  hooks.nav();
}
export function refresh() { requestRender(); hooks.panels(); }

export function placeBoard() {
  board.style.width = doc.w + 'px';
  board.style.height = doc.h + 'px';
  board.style.transform = `translate(${S.ox}px,${S.oy}px) scale(${S.zoom})`;
  board.style.backgroundSize = `${16 / S.zoom}px ${16 / S.zoom}px`;
  board.classList.toggle('pix', S.zoom >= 2);
  const dpr = devicePixelRatio || 1;
  const w = Math.round(vp.clientWidth * dpr), h = Math.round(vp.clientHeight * dpr);
  if (ov.width !== w || ov.height !== h) { ov.width = w; ov.height = h; }
  if (S.edit) placeText();
  drawRulers();
  hooks.status();
  drawOverlay();
  hooks.nav();
}
export function fit() {
  const pad = 40, w = vp.clientWidth - pad * 2, h = vp.clientHeight - pad * 2 - 24;
  S.zoom = Math.max(0.02, Math.min(1, w / doc.w, h / doc.h));
  S.ox = (vp.clientWidth - doc.w * S.zoom) / 2;
  S.oy = (vp.clientHeight - 24 - doc.h * S.zoom) / 2;
  placeBoard();
}
export function setZoom(z, cx = vp.clientWidth / 2, cy = vp.clientHeight / 2) {
  z = clamp(z, 0.02, 64);
  const px = (cx - S.ox) / S.zoom, py = (cy - S.oy) / S.zoom;
  S.zoom = z;
  S.ox = cx - px * z;
  S.oy = cy - py * z;
  placeBoard();
}
const STEPS = [0.02, 0.03, 0.05, 0.0625, 0.083, 0.125, 0.167, 0.25, 0.333, 0.5, 0.667, 1, 1.5, 2, 3, 4, 5, 6, 8, 12, 16, 24, 32, 48, 64];
export const zoomIn = (cx, cy) => setZoom(STEPS.find(s => s > S.zoom + 1e-6) || 64, cx, cy);
export const zoomOut = (cx, cy) => setZoom([...STEPS].reverse().find(s => s < S.zoom - 1e-6) || 0.02, cx, cy);

const toDoc = e => { const r = vp.getBoundingClientRect(); return { x: (e.clientX - r.left - S.ox) / S.zoom, y: (e.clientY - r.top - S.oy) / S.zoom }; };
const toScr = p => ({ x: S.ox + p.x * S.zoom, y: S.oy + p.y * S.zoom });

// ---------- overlay ----------

setInterval(() => { if (doc.selSegs && !reduce) { S.ants = (S.ants + 1) % 8; drawOverlay(); } }, 140);

export function drawOverlay() {
  const dpr = devicePixelRatio || 1, x = octx;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, ov.width, ov.height);
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!doc.w) return;
  const z = S.zoom;
  // pixel grid when zoomed far in
  if (S.grid && z >= 12) {
    const r = vp.getBoundingClientRect(), x0 = Math.max(0, Math.floor(-S.ox / z)), y0 = Math.max(0, Math.floor(-S.oy / z));
    const x1 = Math.min(doc.w, Math.ceil((r.width - S.ox) / z)), y1 = Math.min(doc.h, Math.ceil((r.height - S.oy) / z));
    x.strokeStyle = 'rgba(128,128,128,.35)'; x.lineWidth = 1; x.beginPath();
    for (let i = x0; i <= x1; i++) { const sx = Math.round(S.ox + i * z) + 0.5; x.moveTo(sx, S.oy + y0 * z); x.lineTo(sx, S.oy + y1 * z); }
    for (let j = y0; j <= y1; j++) { const sy = Math.round(S.oy + j * z) + 0.5; x.moveTo(S.ox + x0 * z, sy); x.lineTo(S.ox + x1 * z, sy); }
    x.stroke();
  }
  if (doc.selSegs && !S.xf) {
    const s = doc.selSegs;
    x.beginPath();
    for (let i = 0; i < s.length; i += 4) { x.moveTo(Math.round(S.ox + s[i] * z) + 0.5, Math.round(S.oy + s[i + 1] * z) + 0.5); x.lineTo(Math.round(S.ox + s[i + 2] * z) + 0.5, Math.round(S.oy + s[i + 3] * z) + 0.5); }
    x.lineWidth = 1; x.setLineDash([4, 4]);
    x.strokeStyle = '#000'; x.lineDashOffset = -S.ants; x.stroke();
    x.strokeStyle = '#fff'; x.lineDashOffset = -S.ants + 4; x.stroke();
    x.setLineDash([]);
  }
  if (S.marq) {
    const a = toScr(S.marq.a), b = toScr(S.marq.b);
    x.beginPath();
    if (S.marq.shape === 'ellipse') x.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, 7);
    else x.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    dashed(x);
  }
  if (S.lasso && S.lasso.pts.length) {
    x.beginPath();
    S.lasso.pts.forEach((p, i) => { const q = toScr(p); i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y); });
    if (S.lasso.poly && S.hover) { const q = toScr(S.hover); x.lineTo(q.x, q.y); }
    dashed(x);
  }
  if (S.grad) {
    const a = toScr(S.grad.a), b = toScr(S.grad.b);
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.lineWidth = 3; x.strokeStyle = '#000'; x.stroke(); x.lineWidth = 1; x.strokeStyle = '#fff'; x.stroke();
    for (const q of [a, b]) { x.beginPath(); x.arc(q.x, q.y, 4, 0, 7); x.fillStyle = '#fff'; x.fill(); x.stroke(); }
  }
  if (S.crop) {
    const b = S.crop, r = boxRect(b), p = toScr(r), w = r.w * z, h = r.h * z;
    x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.rect(0, 0, ov.width, ov.height); x.rect(p.x, p.y, w, h); x.fill('evenodd');
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1; x.beginPath();
    for (const f of [1 / 3, 2 / 3]) { x.moveTo(p.x + w * f, p.y); x.lineTo(p.x + w * f, p.y + h); x.moveTo(p.x, p.y + h * f); x.lineTo(p.x + w, p.y + h * f); }
    x.stroke();
    drawBox(x, b, false);
  }
  if (S.xf) drawBox(x, S.xf.box, true);
  if (S.edit) {
    const b = D.textBounds(S.edit.L), p = toScr(b);
    x.strokeStyle = 'rgba(143,208,255,.8)'; x.setLineDash([3, 3]); x.strokeRect(p.x - 4, p.y - 4, b.w * z + 8, b.h * z + 8); x.setLineDash([]);
  }
  const t = effectiveTool();
  drawGuides(x);
  if (S.hover && ['brush', 'eraser', 'clone', 'dodge', 'pencil', 'retouch'].includes(t) && !S.xf) {
    const q = toScr(S.hover), r = Math.max(1.5, (S.o[t].size * z) / 2);
    x.lineWidth = 1;
    x.beginPath(); x.arc(q.x, q.y, r + 1, 0, 7); x.strokeStyle = 'rgba(0,0,0,.7)'; x.stroke();
    x.beginPath(); x.arc(q.x, q.y, r, 0, 7); x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
  }
  if (t === 'clone' && S.cloneSrc) {
    const src = S.cloneOff && S.hover ? { x: S.hover.x - S.cloneOff.x, y: S.hover.y - S.cloneOff.y } : S.cloneSrc, q = toScr(src);
    x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(q.x - 8, q.y); x.lineTo(q.x + 8, q.y); x.moveTo(q.x, q.y - 8); x.lineTo(q.x, q.y + 8); x.stroke();
  }
}
function dashed(x) { x.lineWidth = 1; x.setLineDash([4, 4]); x.strokeStyle = '#000'; x.stroke(); x.lineDashOffset = 4; x.strokeStyle = '#fff'; x.stroke(); x.setLineDash([]); x.lineDashOffset = 0; }

// ---------- boxes (crop + free transform) ----------

const HD = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
const rot = (lx, ly, a) => [lx * Math.cos(a) - ly * Math.sin(a), lx * Math.sin(a) + ly * Math.cos(a)];
const handlePt = (b, h) => { const [sx, sy] = HD[h], [dx, dy] = rot((sx * b.w) / 2, (sy * b.h) / 2, b.a); return { x: b.cx + dx, y: b.cy + dy }; };
const toLocal = (b, p) => rot(p.x - b.cx, p.y - b.cy, -b.a);
export const boxRect = b => ({ x: b.cx - Math.abs(b.w) / 2, y: b.cy - Math.abs(b.h) / 2, w: Math.abs(b.w), h: Math.abs(b.h) });

function drawBox(x, b, rotatable) {
  x.beginPath();
  ['nw', 'ne', 'se', 'sw'].forEach((h, i) => { const q = toScr(handlePt(b, h)); i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y); });
  x.closePath(); x.lineWidth = 1; x.strokeStyle = '#8fd0ff'; x.stroke();
  for (const h in HD) { const q = toScr(handlePt(b, h)); x.fillStyle = '#fff'; x.fillRect(q.x - 4, q.y - 4, 8, 8); x.strokeRect(q.x - 4, q.y - 4, 8, 8); }
  if (rotatable) { const q = toScr({ x: b.cx, y: b.cy }); x.beginPath(); x.arc(q.x, q.y, 3, 0, 7); x.stroke(); }
}
function hitBox(b, p, rotatable) {
  const tol = 9 / S.zoom;
  for (const h in HD) { const q = handlePt(b, h); if (Math.hypot(q.x - p.x, q.y - p.y) < tol) return h; }
  const [lx, ly] = toLocal(b, p);
  if (Math.abs(lx) <= Math.abs(b.w) / 2 && Math.abs(ly) <= Math.abs(b.h) / 2) return 'move';
  return rotatable ? 'rot' : null;
}
function dragBox(st, p, e, fixedRatio) {
  const b0 = st.b0, b = { ...b0 };
  if (st.h === 'move') { b.cx = b0.cx + p.x - st.p0.x; b.cy = b0.cy + p.y - st.p0.y; return b; }
  if (st.h === 'rot') {
    let a = b0.a + Math.atan2(p.y - b0.cy, p.x - b0.cx) - Math.atan2(st.p0.y - b0.cy, st.p0.x - b0.cx);
    if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
    b.a = a; return b;
  }
  const [sx, sy] = HD[st.h], [lx, ly] = toLocal(b0, p), center = e.altKey;
  const ax = center ? 0 : (-sx * b0.w) / 2, ay = center ? 0 : (-sy * b0.h) / 2;
  let w = sx ? (center ? 2 * lx * sx : (lx - ax) * sx) : b0.w, h = sy ? (center ? 2 * ly * sy : (ly - ay) * sy) : b0.h;
  const ratio = fixedRatio || (e.shiftKey && sx && sy ? b0.w / b0.h : 0);
  if (ratio) {
    if (sx && sy) { if (Math.abs(w / ratio) > Math.abs(h)) h = Math.sign(h || 1) * Math.abs(w / ratio); else w = Math.sign(w || 1) * Math.abs(h * ratio); }
    else if (sx) h = Math.sign(b0.h) * Math.abs(w / ratio);
    else w = Math.sign(b0.w) * Math.abs(h * ratio);
  }
  const clx = center ? 0 : sx ? ax + (sx * w) / 2 : 0, cly = center ? 0 : sy ? ay + (sy * h) / 2 : 0;
  const [dx, dy] = rot(clx, cly, b0.a);
  return { ...b, w, h, cx: b0.cx + dx, cy: b0.cy + dy };
}

// ---------- brush engine ----------

const dabCache = new Map();
function dab(size, hard, rgb) {
  const key = size.toFixed(1) + '|' + hard + '|' + rgb;
  if (dabCache.has(key)) return dabCache.get(key);
  if (dabCache.size > 60) dabCache.clear();
  const d = Math.max(1, Math.ceil(size) + 2), c = mk(d, d), x = c.getContext('2d'), r = size / 2;
  const g = x.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, Math.max(0.5, r));
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(Math.min(0.999, hard / 100), `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.beginPath(); x.arc(d / 2, d / 2, Math.max(0.5, r), 0, 7); x.fill();
  dabCache.set(key, c);
  return c;
}
// Hard-edged, aliased stamp for the pencil.
function pixelDab(size, rgb) {
  const key = 'px' + size + rgb;
  if (dabCache.has(key)) return dabCache.get(key);
  const n = Math.max(1, Math.round(size)), c = mk(n, n), x = c.getContext('2d'), id = x.createImageData(n, n), [r, g, b] = rgb.split(',').map(Number);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = i + 0.5 - n / 2, dy = j + 0.5 - n / 2;
    if (n <= 2 || dx * dx + dy * dy <= (n / 2) * (n / 2)) id.data.set([r, g, b, 255], (j * n + i) * 4);
  }
  x.putImageData(id, 0, 0);
  dabCache.set(key, c);
  return c;
}

const clipC = mk(1, 1), prevC = mk(1, 1);
function strokeSource(st) {
  if (!doc.selCanvas && !st.alphaLock) return st.buf;
  if (clipC.width !== doc.w || clipC.height !== doc.h) { clipC.width = doc.w; clipC.height = doc.h; }
  const x = clipC.getContext('2d');
  x.globalCompositeOperation = 'copy'; x.drawImage(st.buf, 0, 0);
  if (doc.selCanvas) { x.globalCompositeOperation = 'destination-in'; x.drawImage(doc.selCanvas, 0, 0); }
  if (st.alphaLock) { x.globalCompositeOperation = 'destination-in'; x.drawImage(st.L.c, 0, 0); }
  x.globalCompositeOperation = 'source-over';
  return clipC;
}
function applyStroke(target, st) {
  const x = target.getContext('2d');
  x.save(); x.globalAlpha = st.op; x.globalCompositeOperation = st.mode; x.drawImage(strokeSource(st), 0, 0); x.restore();
}
function previewStroke() {
  const st = S.stroke, base = st.toMask ? st.L.mask : st.L.c;
  if (prevC.width !== doc.w || prevC.height !== doc.h) { prevC.width = doc.w; prevC.height = doc.h; }
  const x = prevC.getContext('2d');
  x.globalCompositeOperation = 'copy'; x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-over';
  applyStroke(prevC, st);
  S.over = st.toMask ? { layer: st.L, mask: prevC } : { layer: st.L, pixels: prevC };
  requestRender();
}

// Layer the paint goes to: pixels or mask. Text layers are turned into pixels first.
function paintTarget(name) {
  const L = D.active();
  if (!L) return null;
  if (!L.visible) { toast('A camada está oculta'); return null; }
  if (L.locked) { toast('A camada está travada'); return null; }
  if (L.text && !(doc.editMask && L.mask)) { L.text = null; toast('Camada de texto convertida em pixels'); }
  return { L, toMask: doc.editMask && !!L.mask, name };
}

function beginStroke(p, e, t) {
  const tg = paintTarget({ brush: 'Pincel', pencil: 'Lápis', eraser: 'Borracha', clone: 'Carimbo', dodge: S.o.dodge.kind === 'dodge' ? 'Subexposição' : 'Superexposição' }[t]);
  if (!tg) return;
  const o = S.o[t];
  let rgb = S.fg.join(','), mode = 'source-over', op = (o.op ?? 100) / 100;
  if (tg.toMask) {
    const hide = t === 'eraser' ? false : lum(...S.fg) < 128;
    rgb = '255,255,255'; mode = hide ? 'destination-out' : 'source-over';
  } else if (t === 'eraser') { if (tg.L.lockAlpha) rgb = S.bg.join(','); else mode = 'destination-out'; }
  if (t === 'dodge') { rgb = '128,128,128'; mode = o.kind === 'dodge' ? 'screen' : 'multiply'; op = o.exposure / 100; }
  if (t === 'clone') {
    if (!S.cloneSrc) { toast('Segure Alt e clique para escolher a origem do carimbo'); return; }
    if (!S.cloneOff) S.cloneOff = { x: p.x - S.cloneSrc.x, y: p.y - S.cloneSrc.y };
  }
  const buf = mk(doc.w, doc.h);
  S.stroke = {
    ...tg, t, buf, bx: buf.getContext('2d'), mode, op, rgb, alphaLock: (t === 'dodge' || tg.L.lockAlpha) && !tg.toMask,
    size: o.size, hard: o.hard ?? 100, flow: (o.flow ?? 100) / 100, spacing: (o.spacing ?? 10) / 100,
    last: p, carry: 0, pen: e.pointerType === 'pen',
    src: t === 'clone' ? (o.all ? D.flattened() : D.copyCanvas(tg.L.c)) : null,
  };
  stampAt(p, e.pressure);
  previewStroke();
}
function stampAt(p, pressure) {
  const st = S.stroke, pr = st.pen ? clamp(pressure || 0.5, 0.05, 1) : 1, size = Math.max(0.5, st.size * pr), x = st.bx;
  if (st.t === 'pencil') {
    const d = pixelDab(size, st.rgb), n = d.width;
    x.drawImage(d, Math.round(p.x - n / 2), Math.round(p.y - n / 2));
    return;
  }
  const d = dab(size, st.hard, st.rgb), r = d.width / 2;
  x.globalAlpha = st.flow;
  if (st.t === 'clone') {
    const tmp = st.tmp && st.tmp.width === d.width ? st.tmp : (st.tmp = mk(d.width, d.width)), tx = tmp.getContext('2d');
    tx.globalCompositeOperation = 'copy';
    tx.drawImage(st.src, -(p.x - S.cloneOff.x - r), -(p.y - S.cloneOff.y - r));
    tx.globalCompositeOperation = 'destination-in'; tx.drawImage(d, 0, 0);
    x.drawImage(tmp, p.x - r, p.y - r);
  } else x.drawImage(d, p.x - r, p.y - r);
  x.globalAlpha = 1;
}
function strokeTo(p, pressure) {
  const st = S.stroke, dx = p.x - st.last.x, dy = p.y - st.last.y, dist = Math.hypot(dx, dy);
  const step = st.t === 'pencil' ? 0.5 : Math.max(0.5, st.size * st.spacing);
  let t = step - st.carry;
  while (t <= dist) { stampAt({ x: st.last.x + (dx * t) / dist, y: st.last.y + (dy * t) / dist }, pressure); t += step; }
  st.carry = dist - (t - step);
  st.last = p;
  previewStroke();
}
function endStroke() {
  const st = S.stroke;
  S.stroke = null;
  applyStroke(st.toMask ? st.L.mask : st.L.c, st);
  S.over = null;
  D.commit(st.name, [st.L]);
  refresh();
}

// ---------- tools: selection ----------

function selMode(e, base) {
  if (e.shiftKey && e.altKey) return 'int';
  if (e.shiftKey && doc.sel) return 'add';
  if (e.altKey && doc.sel) return 'sub';
  return base;
}
export function applySelection(m, mode, feather, name = 'Seleção') {
  if (feather > 0) m = M.feather(m, doc.w, doc.h, feather);
  D.setSelection(M.combine(doc.sel, m, mode));
  D.commit(name, []);
  refresh();
}
function sampleData(all) {
  return all ? D.flattened().getContext('2d').getImageData(0, 0, doc.w, doc.h).data : D.active().x.getImageData(0, 0, doc.w, doc.h).data;
}

// ---------- tools: move ----------

function beginMove(p, e) {
  if (S.o.move.auto || e.ctrlKey || e.metaKey) pickLayerAt(p);
  const L = D.active();
  if (!L) return;
  if (L.locked) { toast('A camada está travada'); return; }
  if (L.text) { S.drag = { kind: 'movetext', L, p0: p, t0: { x: L.text.x, y: L.text.y } }; return; }
  const float = doc.sel ? D.copyCanvas(L.c) : null, hole = doc.sel ? D.copyCanvas(L.c) : null;
  if (doc.sel) {
    float.getContext('2d').globalCompositeOperation = 'destination-in'; float.getContext('2d').drawImage(doc.selCanvas, 0, 0);
    hole.getContext('2d').globalCompositeOperation = 'destination-out'; hole.getContext('2d').drawImage(doc.selCanvas, 0, 0);
  }
  S.drag = { kind: 'move', L, p0: p, float, hole, dx: 0, dy: 0 };
}
function moveTo(p, e) {
  const d = S.drag;
  let dx = Math.round(p.x - d.p0.x), dy = Math.round(p.y - d.p0.y);
  if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
  if (d.kind === 'movetext') { d.L.text.x = d.t0.x + dx; d.L.text.y = d.t0.y + dy; D.renderText(d.L); requestRender(); return; }
  d.dx = dx; d.dy = dy;
  const out = mk(doc.w, doc.h), x = out.getContext('2d');
  if (d.float) { x.drawImage(d.hole, 0, 0); x.drawImage(d.float, dx, dy); }
  else x.drawImage(d.L.c, dx, dy);
  let mask = null;
  if (!d.float && d.L.mask) { mask = mk(doc.w, doc.h); const m = mask.getContext('2d'); m.fillStyle = '#fff'; m.fillRect(0, 0, doc.w, doc.h); m.clearRect(dx, dy, doc.w, doc.h); m.drawImage(d.L.mask, dx, dy); }
  S.over = { layer: d.L, pixels: out, mask };
  d.out = out; d.mask = mask;
  requestRender();
}
function endMove() {
  const d = S.drag;
  S.drag = null;
  if (d.kind === 'movetext') { D.commit('Mover', [d.L]); refresh(); return; }
  if (!d.dx && !d.dy) { S.over = null; requestRender(); return; }
  d.L.x.globalCompositeOperation = 'copy'; d.L.x.drawImage(d.out, 0, 0); d.L.x.globalCompositeOperation = 'source-over';
  if (d.mask) { const m = ctx(d.L.mask); m.globalCompositeOperation = 'copy'; m.drawImage(d.mask, 0, 0); m.globalCompositeOperation = 'source-over'; }
  if (doc.sel && d.float) D.setSelection(M.remap(doc.sel, doc.w, doc.h, doc.w, doc.h, d.dx, d.dy));
  S.over = null;
  D.commit('Mover', [d.L]);
  refresh();
}
export function nudge(dx, dy) {
  if (S.tool !== 'move' || S.drag) return false;
  beginMove({ x: 0, y: 0 }, {});
  if (!S.drag) return true;
  moveTo({ x: dx, y: dy }, {});
  endMove();
  return true;
}
function pickLayerAt(p) {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i];
    if (L.visible && L.x.getImageData(x, y, 1, 1).data[3] > 10) { doc.active = i; doc.editMask = false; hooks.panels(); return; }
  }
}

// ---------- tools: free transform ----------

export function beginTransform() {
  if (S.xf) return;
  commitText();
  const L = D.active();
  if (!L) return;
  if (L.locked) { toast('A camada está travada'); return; }
  if (L.text) { L.text = null; }
  const float = D.copyCanvas(L.c), hole = D.copyCanvas(L.c);
  if (doc.sel) {
    float.getContext('2d').globalCompositeOperation = 'destination-in'; float.getContext('2d').drawImage(doc.selCanvas, 0, 0);
    hole.getContext('2d').globalCompositeOperation = 'destination-out'; hole.getContext('2d').drawImage(doc.selCanvas, 0, 0);
  } else hole.getContext('2d').clearRect(0, 0, doc.w, doc.h);
  const bb = M.bbox(M.alphaMask(float.getContext('2d').getImageData(0, 0, doc.w, doc.h).data), doc.w, doc.h);
  if (!bb) { toast('Nada para transformar nesta camada'); return; }
  const piece = mk(bb.w, bb.h);
  piece.getContext('2d').drawImage(float, -bb.x, -bb.y);
  S.xf = { L, piece, hole, ow: bb.w, oh: bb.h, box: { cx: bb.x + bb.w / 2, cy: bb.y + bb.h / 2, w: bb.w, h: bb.h, a: 0 } };
  previewTransform();
  hooks.options();
}
export function previewTransform() {
  const t = S.xf, b = t.box, out = mk(doc.w, doc.h), x = out.getContext('2d');
  x.drawImage(t.hole, 0, 0);
  x.save();
  x.imageSmoothingQuality = 'high';
  x.translate(b.cx, b.cy); x.rotate(b.a); x.scale(b.w / t.ow, b.h / t.oh);
  x.drawImage(t.piece, -t.ow / 2, -t.oh / 2);
  x.restore();
  t.out = out;
  S.over = { layer: t.L, pixels: out };
  requestRender();
}
export function endTransform(apply) {
  const t = S.xf;
  if (!t) return;
  S.xf = null; S.over = null;
  if (apply) {
    t.L.x.globalCompositeOperation = 'copy'; t.L.x.drawImage(t.out, 0, 0); t.L.x.globalCompositeOperation = 'source-over';
    D.setSelection(null);
    D.commit('Transformação livre', [t.L]);
  }
  hooks.options();
  refresh();
}

// ---------- tools: crop ----------

export function applyCrop() {
  if (!S.crop) return;
  const r = boxRect(S.crop), x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
  S.crop = null;
  if (w < 1 || h < 1) { refresh(); return; }
  resizeCanvas(w, h, -x, -y, 'Cortar');
  hooks.options();
}
export function resizeCanvas(nw, nh, ox, oy, name, fill = null) {
  for (const L of doc.layers) {
    const c = mk(nw, nh), x = c.getContext('2d');
    if (fill && L === doc.layers[0] && !L.text) { x.fillStyle = fill; x.fillRect(0, 0, nw, nh); x.clearRect(ox, oy, doc.w, doc.h); }
    x.drawImage(L.c, ox, oy);
    L.c = c; L.x = ctx(c);
    if (L.mask) { const m = mk(nw, nh), mx = m.getContext('2d'); mx.fillStyle = '#fff'; mx.fillRect(0, 0, nw, nh); mx.clearRect(ox, oy, doc.w, doc.h); mx.drawImage(L.mask, ox, oy); L.mask = m; }
    if (L.text) { L.text.x += ox; L.text.y += oy; D.renderText(L); }
  }
  const sel = doc.sel && M.remap(doc.sel, doc.w, doc.h, nw, nh, ox, oy);
  doc.w = nw; doc.h = nh;
  D.setSelection(sel);
  D.commit(name);
  fit();
  refresh();
}

// ---------- tools: text ----------

function beginText(p) {
  let L = D.active();
  const hit = l => { const b = D.textBounds(l); return p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && p.y >= b.y - 6 && p.y <= b.y + b.h + 6; };
  if (!(L && L.text && hit(L))) {
    const i = [...doc.layers].reverse().findIndex(l => l.text && l.visible && hit(l));
    if (i >= 0) { doc.active = doc.layers.length - 1 - i; L = D.active(); }
    else {
      const o = S.o.text;
      L = new D.Layer(doc.w, doc.h, 'Texto');
      L.text = { content: '', x: Math.round(p.x), y: Math.round(p.y), family: o.family, size: o.size, color: fgHex(), bold: o.bold, italic: o.italic, align: o.align, leading: o.leading, tracking: o.tracking };
      doc.layers.splice(doc.active + 1, 0, L);
      doc.active++;
      S.edit = { L, isNew: true, before: '' };
      openText();
      return;
    }
  }
  S.edit = { L, isNew: false, before: L.text.content };
  Object.assign(S.o.text, { family: L.text.family, size: L.text.size, bold: L.text.bold, italic: L.text.italic, align: L.text.align, leading: L.text.leading, tracking: L.text.tracking });
  openText();
}
function openText() {
  const t = S.edit.L.text;
  txt.value = t.content;
  txt.style.display = 'block';
  styleText();
  S.over = { layer: S.edit.L, pixels: mk(1, 1) }; // hide the rendered text while the box shows it
  requestRender();
  hooks.options();
  hooks.panels();
  txt.focus();
  setTimeout(() => txt.focus(), 0);
}
export function styleText() {
  if (!S.edit) return;
  const t = S.edit.L.text;
  Object.assign(txt.style, {
    font: `${t.italic ? 'italic ' : ''}${t.bold ? 700 : 400} ${t.size * S.zoom}px ${t.family}`,
    lineHeight: t.leading, letterSpacing: t.tracking * S.zoom + 'px', color: t.color, textAlign: t.align,
  });
  placeText();
}
function placeText() {
  const L = S.edit.L, t = L.text;
  t.content = txt.value;
  const b = D.textBounds(L), w = (b.w + t.size) * S.zoom;
  txt.style.width = w + 'px';
  txt.style.height = (b.h + t.size * 0.3) * S.zoom + 'px';
  const left = t.align === 'center' ? S.ox + t.x * S.zoom - w / 2 : t.align === 'right' ? S.ox + t.x * S.zoom - w : S.ox + t.x * S.zoom;
  txt.style.left = left + 'px';
  txt.style.top = S.oy + t.y * S.zoom + 'px';
  drawOverlay();
}
txt.addEventListener('input', placeText);
txt.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitText(); }
  if (e.key === 'Escape') { e.preventDefault(); txt.value = S.edit.before; commitText(); }
});
export function commitText() {
  if (!S.edit) return;
  const { L, isNew, before } = S.edit;
  L.text.content = txt.value;
  S.edit = null; S.over = null;
  txt.style.display = 'none';
  if (!L.text.content.trim()) {
    if (isNew) { doc.layers.splice(doc.layers.indexOf(L), 1); doc.active = Math.max(0, Math.min(doc.active, doc.layers.length - 1)); }
    else { L.text.content = before; D.renderText(L); }
  } else {
    L.name = L.text.content.split('\n')[0].slice(0, 30);
    D.renderText(L);
    D.commit(isNew ? 'Texto' : 'Editar texto', [L]);
  }
  hooks.options();
  refresh();
}

// ---------- tools: shapes and gradient ----------

function beginShape(p) {
  const o = S.o.shape;
  if (!o.fill && !o.stroke && o.shape !== 'line') { toast('Ligue preenchimento ou contorno'); return; }
  let L = D.active(), created = false;
  if (o.newLayer || !L) {
    L = new D.Layer(doc.w, doc.h, { rect: 'Retângulo', round: 'Retângulo arredondado', ellipse: 'Elipse', line: 'Linha', star: 'Estrela' }[o.shape]);
    doc.layers.splice(doc.active + 1, 0, L);
    doc.active++;
    created = true;
  } else if (L.text) L.text = null;
  const buf = mk(doc.w, doc.h);
  S.stroke = { L, t: 'shape', buf, bx: buf.getContext('2d'), mode: 'source-over', op: 1, name: L.name || 'Forma', toMask: false, created };
  S.drag = { kind: 'shape', a: p };
}
function shapeTo(p, e) {
  const o = S.o.shape, x = S.stroke.bx, a = S.drag.a;
  let w = p.x - a.x, h = p.y - a.y;
  if (e.shiftKey && o.shape !== 'line') { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
  let x0 = a.x, y0 = a.y;
  if (e.altKey && o.shape !== 'line') { x0 -= w; y0 -= h; w *= 2; h *= 2; }
  x.clearRect(0, 0, doc.w, doc.h);
  x.beginPath();
  if (o.shape === 'line') {
    let ex = a.x + w, ey = a.y + h;
    if (e.shiftKey) { const ang = Math.round(Math.atan2(h, w) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(w, h); ex = a.x + Math.cos(ang) * len; ey = a.y + Math.sin(ang) * len; }
    x.moveTo(a.x, a.y); x.lineTo(ex, ey); x.lineCap = 'round'; x.lineWidth = o.sw; x.strokeStyle = fgHex(); x.stroke();
  } else {
    const rx = Math.min(x0, x0 + w), ry = Math.min(y0, y0 + h), rw = Math.abs(w), rh = Math.abs(h);
    if (o.shape === 'rect') x.rect(rx, ry, rw, rh);
    else if (o.shape === 'round') x.roundRect(rx, ry, rw, rh, Math.min(o.radius, rw / 2, rh / 2));
    else if (o.shape === 'ellipse') x.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, 7);
    else if (o.shape === 'star') {
      for (let i = 0; i < 10; i++) { const ang = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? 0.45 : 1; x.lineTo(rx + rw / 2 + (Math.cos(ang) * rw * k) / 2, ry + rh / 2 + (Math.sin(ang) * rh * k) / 2); }
      x.closePath();
    }
    if (o.fill) { x.fillStyle = fgHex(); x.fill(); }
    if (o.stroke) { x.lineWidth = o.sw; x.lineJoin = 'round'; x.strokeStyle = bgHex(); x.stroke(); }
  }
  S.drag.moved = Math.hypot(w, h) > 1;
  previewStroke();
}
function endShape() {
  const { created, L } = S.stroke;
  if (!S.drag.moved) {
    S.stroke = null; S.over = null;
    if (created) { doc.layers.splice(doc.layers.indexOf(L), 1); doc.active--; }
    S.drag = null; refresh(); return;
  }
  S.drag = null;
  endStroke();
}

function beginGradient(p) {
  const tg = paintTarget('Degradê');
  if (!tg) return;
  const buf = mk(doc.w, doc.h), o = S.o.grad;
  // on a mask the gradient replaces what was there (only when nothing is selected)
  S.stroke = { ...tg, t: 'grad', buf, bx: buf.getContext('2d'), mode: tg.toMask && !doc.sel ? 'copy' : 'source-over', op: o.op / 100, alphaLock: tg.L.lockAlpha && !tg.toMask };
  S.grad = { a: p, b: p };
}
function gradientTo(p, e) {
  const o = S.o.grad, g0 = S.grad;
  if (e.shiftKey) { const ang = Math.round(Math.atan2(p.y - g0.a.y, p.x - g0.a.x) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(p.x - g0.a.x, p.y - g0.a.y); p = { x: g0.a.x + Math.cos(ang) * len, y: g0.a.y + Math.sin(ang) * len }; }
  g0.b = p;
  const x = S.stroke.bx, { a, b } = g0, len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const g = o.type === 'radial' ? x.createRadialGradient(a.x, a.y, 0, a.x, a.y, len) : x.createLinearGradient(a.x, a.y, b.x, b.y);
  let c0, c1;
  if (S.stroke.toMask) { c0 = lum(...S.fg) < 128 ? 'rgba(255,255,255,0)' : '#fff'; c1 = lum(...S.bg) < 128 ? 'rgba(255,255,255,0)' : '#fff'; }
  else { c0 = fgHex(); c1 = o.kind === 'fgbg' ? bgHex() : `rgba(${S.fg.join(',')},0)`; }
  if (o.rev) [c0, c1] = [c1, c0];
  g.addColorStop(0, c0); g.addColorStop(1, c1);
  x.globalCompositeOperation = 'copy'; x.fillStyle = g; x.fillRect(0, 0, doc.w, doc.h); x.globalCompositeOperation = 'source-over';
  previewStroke();
}

// ---------- pointer routing ----------

export function effectiveTool() {
  if (S.space) return 'hand';
  if (S.alt && ['brush', 'pencil', 'fill', 'grad', 'shape'].includes(S.tool) && !S.stroke && !S.drag) return 'pick';
  return S.tool;
}

function sampleColor(p, toBg) {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
  const n = S.o.pick.sample, h = (n - 1) >> 1, src = S.o.pick.all ? vctx : D.active().x;
  const sx = clamp(x - h, 0, doc.w - 1), sy = clamp(y - h, 0, doc.h - 1), sw = Math.min(n, doc.w - sx), sh = Math.min(n, doc.h - sy);
  const d = src.getImageData(sx, sy, sw, sh).data;
  let r = 0, g = 0, b = 0, a = 0;
  for (let i = 0; i < d.length; i += 4) { const k = d[i + 3]; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; a += k; }
  if (!a) return;
  const c = [r / a, g / a, b / a].map(Math.round);
  if (toBg) S.bg = c; else S.fg = c;
  hooks.panels();
}

ov.addEventListener('pointerdown', e => {
  if (e.button === 2) return;
  if (S.edit && S.tool !== 'text') commitText();
  ov.setPointerCapture(e.pointerId);
  const p = toDoc(e), t = e.button === 1 ? 'hand' : effectiveTool();
  if (t === 'hand') { S.drag = { kind: 'pan', cx: e.clientX, cy: e.clientY, ox: S.ox, oy: S.oy }; ov.style.cursor = 'grabbing'; return; }
  if (t === 'zoom') { const r = vp.getBoundingClientRect(); (e.altKey ? zoomOut : zoomIn)(e.clientX - r.left, e.clientY - r.top); return; }
  if (!doc.layers.length) return;
  if (t === 'move' && !S.xf) { const g = guideAt(p); if (g) { S.drag = { kind: 'guide', ...g }; return; } }
  if (S.xf) {
    const h = hitBox(S.xf.box, p, true);
    if (h) S.drag = { kind: 'xf', h, b0: { ...S.xf.box }, p0: p };
    return;
  }
  switch (t) {
    case 'brush': case 'pencil': case 'eraser': case 'dodge':
      return beginStroke(p, e, t);
    case 'clone':
      if (e.altKey) { S.cloneSrc = p; S.cloneOff = null; toast('Origem do carimbo definida'); drawOverlay(); return; }
      return beginStroke(p, e, t);
    case 'pick': return sampleColor(p, e.altKey && S.tool === 'pick');
    case 'move': return beginMove(p, e);
    case 'marquee': { const q = snapP(p); S.marq = { a: q, b: q, shape: S.o.marquee.shape, mode: selMode(e, S.o.marquee.mode) }; return; }
    case 'retouch': return beginRetouch(p);
    case 'lasso': {
      const o = S.o.lasso;
      if (o.poly) {
        if (!S.lasso) S.lasso = { pts: [p], poly: true, mode: selMode(e, o.mode) };
        else {
          const f = S.lasso.pts[0];
          if (Math.hypot(f.x - p.x, f.y - p.y) * S.zoom < 8 || e.detail >= 2) return closeLasso();
          S.lasso.pts.push(p);
        }
        drawOverlay();
        return;
      }
      S.lasso = { pts: [p], poly: false, mode: selMode(e, o.mode) };
      return;
    }
    case 'wand': {
      const o = S.o.wand, m = M.wandMask(sampleData(o.all), doc.w, doc.h, p.x, p.y, o.tol, o.contig);
      return applySelection(m, selMode(e, o.mode), 0, 'Varinha mágica');
    }
    case 'fill': {
      const tg = paintTarget('Balde de tinta');
      if (!tg) return;
      const o = S.o.fill;
      let m = M.wandMask(sampleData(o.all), doc.w, doc.h, p.x, p.y, o.tol, o.contig);
      if (doc.sel) m = M.combine(doc.sel, m, 'int');
      if (!m) return;
      const c = mk(doc.w, doc.h), x = c.getContext('2d'), id = x.createImageData(doc.w, doc.h);
      const [r, g, b] = tg.toMask ? [255, 255, 255] : S.fg;
      for (let i = 0; i < m.length; i++) if (m[i]) id.data.set([r, g, b, m[i]], i * 4);
      x.putImageData(id, 0, 0);
      const target = tg.toMask ? tg.L.mask : tg.L.c, tx = target.getContext('2d');
      tx.save(); tx.globalAlpha = o.op / 100; tx.globalCompositeOperation = tg.toMask && lum(...S.fg) < 128 ? 'destination-out' : 'source-over'; tx.drawImage(c, 0, 0); tx.restore();
      D.commit('Balde de tinta', [tg.L]);
      return refresh();
    }
    case 'grad': return beginGradient(p);
    case 'shape': return beginShape(snapP(p));
    case 'text': e.preventDefault(); return beginText(p); // keep focus in the text box
    case 'crop': {
      const h = S.crop && hitBox(S.crop, p, false);
      if (h) { S.drag = { kind: 'crop', h, b0: { ...S.crop }, p0: p }; return; }
      const q = snapP(p);
      S.crop = { cx: q.x, cy: q.y, w: 0, h: 0, a: 0 };
      S.drag = { kind: 'crop', h: 'se', b0: { cx: q.x, cy: q.y, w: 0, h: 0, a: 0 }, p0: q };
      hooks.options();
      return;
    }
  }
});

ov.addEventListener('pointermove', e => {
  const p = toDoc(e);
  S.hover = p;
  hooks.status(p);
  const d = S.drag;
  if (S.stroke && !d && S.stroke.t !== 'grad') {
    for (const ev of e.getCoalescedEvents?.() || [e]) strokeTo(toDoc(ev), ev.pressure);
    return;
  }
  if (S.grad) { gradientTo(p, e); return; }
  if (S.marq) {
    let b = snapP(p);
    const a = S.marq.a, o = S.o.marquee;
    const ratio = o.ratio !== 'free' ? +o.ratio : e.shiftKey && S.marq.mode === 'new' ? 1 : 0;
    if (ratio) { const w = b.x - a.x, h = Math.sign(b.y - a.y || 1) * Math.abs(w) / ratio; b = { x: b.x, y: a.y + h }; }
    S.marq.b = b; S.marq.center = e.altKey && S.marq.mode === 'new';
    drawOverlay();
    return;
  }
  if (S.lasso && !S.lasso.poly && e.buttons) { S.lasso.pts.push(p); drawOverlay(); return; }
  if (!d) { if (S.lasso?.poly || ['brush', 'eraser', 'clone', 'dodge', 'pencil', 'retouch'].includes(effectiveTool())) drawOverlay(); cursorFor(p); drawRulers(); return; }
  if (d.kind === 'pan') { S.ox = d.ox + e.clientX - d.cx; S.oy = d.oy + e.clientY - d.cy; placeBoard(); return; }
  if (d.kind === 'guide') { doc.guides[d.axis][d.i] = Math.round(d.axis === 'x' ? p.x : p.y); drawOverlay(); drawRulers(); return; }
  if (d.kind === 'retouch') return retouchTo(p);
  if (d.kind === 'move' || d.kind === 'movetext') return moveTo(p, e);
  if (d.kind === 'shape') return shapeTo(snapP(p), e);
  if (d.kind === 'xf') { S.xf.box = dragBox(d, p, e, 0); previewTransform(); hooks.options(); return; }
  if (d.kind === 'crop') {
    const rr = S.o.crop.ratio === 'free' ? 0 : +S.o.crop.ratio;
    S.crop = dragBox(d, snapP(p), e, rr);
    drawOverlay();
  }
});

function finish(e) {
  const d = S.drag;
  if (S.stroke && !d && S.stroke.t !== 'grad') return endStroke();
  if (S.grad) { S.grad = null; if (S.stroke) endStroke(); return; }
  if (S.marq) {
    const { a, b, shape, mode, center } = S.marq;
    S.marq = null;
    let x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    if (center) { x0 = a.x - w; y0 = a.y - h; w *= 2; h *= 2; }
    if (w < 1 || h < 1) { if (mode === 'new') { D.setSelection(null); D.commit('Desmarcar', []); } refresh(); return; }
    const m = D.maskFromDraw(x => { x.beginPath(); shape === 'ellipse' ? x.ellipse(x0 + w / 2, y0 + h / 2, w / 2, h / 2, 0, 0, 7) : x.rect(Math.round(x0), Math.round(y0), Math.round(w), Math.round(h)); x.fill(); });
    return applySelection(m, mode, S.o.marquee.feather, shape === 'ellipse' ? 'Seleção elíptica' : 'Seleção retangular');
  }
  if (S.lasso && !S.lasso.poly) return closeLasso();
  if (!d) return;
  if (d.kind === 'pan') { S.drag = null; cursorFor(); return; }
  if (d.kind === 'guide') { dropGuide(d, e); return; }
  if (d.kind === 'retouch') { S.drag = null; D.commit({ smudge: 'Borrar', blur: 'Desfocar', sharpen: 'Nitidez' }[S.o.retouch.kind], [d.L]); refresh(); return; }
  if (d.kind === 'move' || d.kind === 'movetext') return endMove();
  if (d.kind === 'shape') return endShape();
  if (d.kind === 'crop') {
    S.drag = null;
    if (S.crop && (Math.abs(S.crop.w) < 2 || Math.abs(S.crop.h) < 2)) S.crop = null;
    else if (S.crop) S.crop = { ...S.crop, w: Math.abs(S.crop.w), h: Math.abs(S.crop.h) };
    hooks.options(); drawOverlay();
    return;
  }
  S.drag = null;
}
ov.addEventListener('pointerup', finish);
ov.addEventListener('pointercancel', finish);
ov.addEventListener('pointerleave', () => { S.hover = null; drawOverlay(); hooks.status(null); });
ov.addEventListener('dblclick', () => { if (S.lasso?.poly) closeLasso(); });
ov.addEventListener('contextmenu', e => e.preventDefault());

export function closeLasso() {
  const l = S.lasso;
  S.lasso = null;
  if (!l || l.pts.length < 3) { drawOverlay(); return; }
  const m = D.maskFromDraw(x => { x.beginPath(); l.pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.fill(); });
  applySelection(m, l.mode, S.o.lasso.feather, 'Laço');
}
export function cancelInteractions() {
  S.lasso = null; S.marq = null;
  if (S.crop) { S.crop = null; hooks.options(); }
  if (S.xf) endTransform(false);
  drawOverlay();
}

const CURSORS = { retouch: 'none', move: 'move', hand: 'grab', zoom: 'zoom-in', text: 'text', pick: 'crosshair', marquee: 'crosshair', lasso: 'crosshair', wand: 'crosshair', fill: 'crosshair', grad: 'crosshair', shape: 'crosshair', crop: 'crosshair' };
function cursorFor(p) {
  let c = CURSORS[effectiveTool()] || 'none';
  if (p && S.tool === 'move' && !S.xf && guideAt(p)) c = guideAt(p).axis === 'x' ? 'ew-resize' : 'ns-resize';
  if (S.xf && p) { const h = hitBox(S.xf.box, p, true); c = !h ? 'default' : h === 'move' ? 'move' : h === 'rot' ? 'alias' : 'nwse-resize'; }
  if (S.crop && p && S.tool === 'crop') { const h = hitBox(S.crop, p, false); c = h === 'move' ? 'move' : h ? 'nwse-resize' : 'crosshair'; }
  ov.style.cursor = c;
}
export function setTool(t) {
  if (S.edit && t !== 'text') commitText();
  if (S.lasso && t !== 'lasso') S.lasso = null;
  if (S.crop && t !== 'crop') S.crop = null;
  S.tool = t;
  cursorFor(S.hover);
  hooks.options();
  hooks.panels();
  drawOverlay();
}
export function setSpace(on) { S.space = on; cursorFor(S.hover); }
export function setAlt(on) { if (S.alt !== on) { S.alt = on; cursorFor(S.hover); } }

vp.addEventListener('wheel', e => {
  e.preventDefault();
  const r = vp.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey || e.altKey) setZoom(S.zoom * Math.exp(-e.deltaY * (e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 50 ? 0.01 : 0.0025)), e.clientX - r.left, e.clientY - r.top);
  else { S.ox -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; S.oy -= e.shiftKey && !e.deltaX ? 0 : e.deltaY; placeBoard(); }
}, { passive: false });
new ResizeObserver(() => placeBoard()).observe(vp);


// ---------- rulers, guides and snapping ----------

const rx = $('#rul-x'), ry = $('#rul-y');
export function drawRulers() {
  if (!S.rulers || !doc.w) return;
  const dpr = devicePixelRatio || 1, css = getComputedStyle(document.body), mute = css.getPropertyValue('--mute'), acc = '#8fd0ff';
  const z = S.zoom, unit = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000].find(u => u * z >= 60) || 5000;
  for (const [c, horiz] of [[rx, true], [ry, false]]) {
    const W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) continue;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const ink = css.getPropertyValue('--ink');
    x.strokeStyle = mute; x.fillStyle = ink; x.font = '500 10px Inter,sans-serif'; x.lineWidth = 1;
    const o = horiz ? S.ox - 18 : S.oy - 18, len = horiz ? W : H;
    const first = Math.floor(-o / z / unit) * unit;
    x.beginPath();
    for (let v = first; (v * z + o) < len; v += unit / 5) {
      const pos = Math.round(v * z + o) + 0.5, major = Math.abs(v / unit - Math.round(v / unit)) < 1e-6, tick = major ? 18 : 6;
      if (horiz) { x.moveTo(pos, 18 - tick); x.lineTo(pos, 18); } else { x.moveTo(18 - tick, pos); x.lineTo(18, pos); }
      if (major) {
        if (horiz) x.fillText(Math.round(v), pos + 3, 9);
        else { x.save(); x.translate(9, pos + 3); x.rotate(-Math.PI / 2); x.fillText(Math.round(v), 0, 0); x.restore(); }
      }
    }
    x.stroke();
    if (S.hover) {
      const pos = Math.round((horiz ? S.hover.x : S.hover.y) * z + o) + 0.5;
      x.strokeStyle = acc; x.beginPath(); horiz ? (x.moveTo(pos, 0), x.lineTo(pos, 18)) : (x.moveTo(0, pos), x.lineTo(18, pos)); x.stroke();
    }
  }
}
function drawGuides(x) {
  const g = doc.guides;
  if (!g || (!g.x.length && !g.y.length)) return;
  const r = vp.getBoundingClientRect();
  x.strokeStyle = '#2fd3ff'; x.lineWidth = 1;
  x.beginPath();
  for (const gx of g.x) { const sx = Math.round(S.ox + gx * S.zoom) + 0.5; x.moveTo(sx, 0); x.lineTo(sx, r.height); }
  for (const gy of g.y) { const sy = Math.round(S.oy + gy * S.zoom) + 0.5; x.moveTo(0, sy); x.lineTo(r.width, sy); }
  x.stroke();
}
function guideAt(p) {
  const tol = 4 / S.zoom, g = doc.guides;
  let i = g.x.findIndex(v => Math.abs(v - p.x) < tol);
  if (i >= 0) return { axis: 'x', i };
  i = g.y.findIndex(v => Math.abs(v - p.y) < tol);
  return i >= 0 ? { axis: 'y', i } : null;
}
function dropGuide(d, e) {
  S.drag = null;
  const r = vp.getBoundingClientRect();
  // dropped back on a ruler or outside the viewport: remove it
  if (e.clientX - r.left < 18 || e.clientY - r.top < 18 || e.clientX > r.right || e.clientY > r.bottom) doc.guides[d.axis].splice(d.i, 1);
  drawOverlay();
}
for (const [c, axis] of [[rx, 'y'], [ry, 'x']]) {
  c.addEventListener('pointerdown', e => {
    if (!doc.w) return;
    const p = toDoc(e);
    doc.guides[axis].push(Math.round(axis === 'x' ? p.x : p.y));
    S.drag = { kind: 'guide', axis, i: doc.guides[axis].length - 1 };
    ov.setPointerCapture(e.pointerId);
  });
}
// Pull a point onto guides, canvas edges and centre when close enough.
export function snapP(p) {
  if (!S.snap) return p;
  const tol = 7 / S.zoom, xs = [0, doc.w / 2, doc.w, ...doc.guides.x], ys = [0, doc.h / 2, doc.h, ...doc.guides.y];
  const near = (v, list) => { let best = v, d = tol; for (const t of list) if (Math.abs(t - v) < d) { d = Math.abs(t - v); best = t; } return best; };
  return { x: near(p.x, xs), y: near(p.y, ys) };
}
export function addGuide(axis, v) { doc.guides[axis].push(v); drawOverlay(); }
export function clearGuides() { doc.guides = { x: [], y: [] }; drawOverlay(); }

// ---------- retouch tool: smudge, blur, sharpen ----------

function beginRetouch(p) {
  const L = D.active();
  if (!L || !L.visible) return toast('Escolha uma camada visível');
  if (L.locked) return toast('A camada está travada');
  if (doc.editMask && L.mask) return toast('Dedo e desfocar funcionam só nos pixels, não na máscara');
  if (L.text) { L.text = null; toast('Camada de texto convertida em pixels'); }
  S.drag = { kind: 'retouch', L, last: p, carry: 0 };
}
function retouchTo(p) {
  const d = S.drag, o = S.o.retouch, step = Math.max(1, o.size * 0.15), dx = p.x - d.last.x, dy = p.y - d.last.y, dist = Math.hypot(dx, dy);
  let t = step - d.carry, prev = d.last;
  while (t <= dist) { const q = { x: d.last.x + (dx * t) / dist, y: d.last.y + (dy * t) / dist }; retouchDab(d.L, prev, q); prev = q; t += step; }
  d.carry = dist - (t - step);
  d.last = prev;
  requestRender();
}
function retouchDab(L, from, to) {
  const o = S.o.retouch, n = Math.max(2, Math.ceil(o.size)), piece = mk(n, n), px = piece.getContext('2d', { willReadFrequently: true });
  const sx = Math.round(to.x - n / 2), sy = Math.round(to.y - n / 2);
  if (o.kind === 'smudge') px.drawImage(L.c, -Math.round(from.x - n / 2), -Math.round(from.y - n / 2));
  else if (o.kind === 'blur') { px.filter = `blur(${Math.max(1, n / 10)}px)`; px.drawImage(L.c, -sx, -sy); px.filter = 'none'; }
  else { px.drawImage(L.c, -sx, -sy); const id = px.getImageData(0, 0, n, n); unsharpMask(id.data, n, n, 80, 1.2, 0); px.putImageData(id, 0, 0); }
  px.globalCompositeOperation = 'destination-in';
  px.drawImage(dab(o.size, o.hard, '255,255,255'), (n - Math.ceil(o.size) - 2) / 2, (n - Math.ceil(o.size) - 2) / 2);
  if (doc.selCanvas) px.drawImage(doc.selCanvas, -sx, -sy);
  L.x.save();
  L.x.globalAlpha = o.strength / 100;
  if (L.lockAlpha) L.x.globalCompositeOperation = 'source-atop';
  L.x.drawImage(piece, sx, sy);
  L.x.restore();
}
