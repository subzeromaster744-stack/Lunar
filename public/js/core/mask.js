// Selection masks: Uint8Array of w*h, 255 = selected, 0 = not, in between = soft edge.
import { blurMask, clamp } from './pixels.js';

// Pixels similar to the seed colour. `contiguous` false selects every matching pixel in the image.
export function wandMask(d, w, h, x, y, tol = 32, contiguous = true) {
  x |= 0; y |= 0;
  const m = new Uint8Array(w * h);
  if (x < 0 || y < 0 || x >= w || y >= h) return m;
  const i0 = (y * w + x) * 4, t0 = d[i0], t1 = d[i0 + 1], t2 = d[i0 + 2], t3 = d[i0 + 3];
  const near = i => Math.max(Math.abs(d[i] - t0), Math.abs(d[i + 1] - t1), Math.abs(d[i + 2] - t2), Math.abs(d[i + 3] - t3)) <= tol;
  if (!contiguous) {
    for (let p = 0; p < w * h; p++) if (near(p * 4)) m[p] = 255;
    return m;
  }
  const seen = new Uint8Array(w * h), st = new Int32Array(w * h);
  let sp = 0;
  const p0 = y * w + x;
  st[sp++] = p0; seen[p0] = 1;
  while (sp) {
    const p = st[--sp];
    if (!near(p * 4)) continue;
    m[p] = 255;
    const px = p % w;
    if (px > 0 && !seen[p - 1]) { seen[p - 1] = 1; st[sp++] = p - 1; }
    if (px < w - 1 && !seen[p + 1]) { seen[p + 1] = 1; st[sp++] = p + 1; }
    if (p >= w && !seen[p - w]) { seen[p - w] = 1; st[sp++] = p - w; }
    if (p < w * h - w && !seen[p + w]) { seen[p + w] = 1; st[sp++] = p + w; }
  }
  return m;
}

// mode: 'new' | 'add' | 'sub' | 'int'. Returns a new mask, or null when nothing is left.
export function combine(base, next, mode) {
  if (mode === 'new' || !base) return isEmpty(next) ? null : next;
  const out = new Uint8Array(next.length);
  for (let i = 0; i < out.length; i++) {
    const a = base[i], b = next[i];
    out[i] = mode === 'add' ? Math.max(a, b) : mode === 'sub' ? Math.max(0, a - b) : Math.min(a, b);
  }
  return isEmpty(out) ? null : out;
}

export const isEmpty = m => { for (let i = 0; i < m.length; i++) if (m[i]) return false; return true; };
export const invertMask = m => m.map(v => 255 - v);
export const fullMask = (w, h) => new Uint8Array(w * h).fill(255);

export function bbox(m, w, h, thr = 1) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] >= thr) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Alpha channel of RGBA data as a mask (Selecionar > Carregar transparência).
export function alphaMask(d) { const m = new Uint8Array(d.length / 4); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3]; return m; }

export const feather = (m, w, h, r) => blurMask(Uint8Array.from(m), w, h, r / 2);

// Grow (r>0) or shrink (r<0) by r pixels: blur then re-threshold.
export function grow(m, w, h, r) {
  const b = blurMask(Uint8Array.from(m), w, h, Math.abs(r) / 1.6);
  const t = r > 0 ? 20 : 235;
  for (let i = 0; i < b.length; i++) b[i] = b[i] >= t ? 255 : 0;
  return b;
}

export const threshold = (m, t = 128) => m.map(v => (v >= t ? 255 : 0));

// Boundary of the mask (threshold 128) as merged horizontal and vertical segments [x0,y0,x1,y1].
export function outline(m, w, h) {
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] >= 128;
  const segs = [];
  for (let y = 0; y <= h; y++) {
    let run = -1;
    for (let x = 0; x <= w; x++) {
      const edge = x < w && on(x, y) !== on(x, y - 1);
      if (edge && run < 0) run = x;
      if (!edge && run >= 0) { segs.push(run, y, x, y); run = -1; }
    }
  }
  for (let x = 0; x <= w; x++) {
    let run = -1;
    for (let y = 0; y <= h; y++) {
      const edge = y < h && on(x, y) !== on(x - 1, y);
      if (edge && run < 0) run = y;
      if (!edge && run >= 0) { segs.push(x, run, x, y); run = -1; }
    }
  }
  return segs;
}

// Crop / pad a mask onto a new canvas size; ox, oy = where the old origin lands.
export function remap(m, w, h, nw, nh, ox, oy) {
  const out = new Uint8Array(nw * nh);
  for (let y = 0; y < h; y++) {
    const ny = y + oy;
    if (ny < 0 || ny >= nh) continue;
    for (let x = 0; x < w; x++) {
      const nx = x + ox;
      if (nx >= 0 && nx < nw) out[ny * nw + nx] = m[y * w + x];
    }
  }
  return out;
}

export { clamp };
