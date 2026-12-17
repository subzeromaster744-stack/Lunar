// Pure pixel math. No DOM here, so tests run in Node.
// RGBA buffers are Uint8ClampedArray, masks are Uint8Array (0..255), both row-major.

export const clamp = (v, a = 0, b = 255) => (v < a ? a : v > b ? b : v);

// ---------- blur ----------

// One horizontal + one vertical box pass on `ch` interleaved channels.
function boxPass(src, dst, w, h, r, ch) {
  const div = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let c = 0; c < ch; c++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[(row + clamp(k, 0, w - 1)) * ch + c];
      for (let x = 0; x < w; x++) {
        dst[(row + x) * ch + c] = acc / div;
        acc += src[(row + Math.min(w - 1, x + r + 1)) * ch + c] - src[(row + Math.max(0, x - r)) * ch + c];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < ch; c++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += dst[(clamp(k, 0, h - 1) * w + x) * ch + c];
      for (let y = 0; y < h; y++) {
        src[(y * w + x) * ch + c] = acc / div;
        acc += dst[(Math.min(h - 1, y + r + 1) * w + x) * ch + c] - dst[(Math.max(0, y - r) * w + x) * ch + c];
      }
    }
  }
}

// Box radii whose three passes approximate a Gaussian of sigma (Kovesi).
export function boxesForGauss(sigma, n = 3) {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  return Array.from({ length: n }, (_, i) => ((i < m ? wl : wu) - 1) / 2);
}

// Gaussian blur in place on RGBA, premultiplied so transparent edges don't go dark.
export function gaussianBlur(d, w, h, sigma) {
  if (sigma < 0.3) return d;
  const n = w * h, f = new Float32Array(n * 4), t = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i += 4) {
    const a = d[i + 3] / 255;
    f[i] = d[i] * a; f[i + 1] = d[i + 1] * a; f[i + 2] = d[i + 2] * a; f[i + 3] = d[i + 3];
  }
  for (const r of boxesForGauss(sigma)) if (r > 0) boxPass(f, t, w, h, r, 4);
  for (let i = 0; i < n * 4; i += 4) {
    const a = f[i + 3];
    d[i + 3] = a;
    if (a > 0) { const k = 255 / a; d[i] = f[i] * k; d[i + 1] = f[i + 1] * k; d[i + 2] = f[i + 2] * k; }
  }
  return d;
}

export function blurMask(m, w, h, sigma) {
  if (sigma < 0.3) return m;
  const f = Float32Array.from(m), t = new Float32Array(m.length);
  for (const r of boxesForGauss(sigma)) if (r > 0) boxPass(f, t, w, h, r, 1);
  for (let i = 0; i < m.length; i++) m[i] = clamp(Math.round(f[i]));
  return m;
}

// ---------- lookup tables ----------

export function applyLUT(d, lr, lg = lr, lb = lr) {
  for (let i = 0; i < d.length; i += 4) { d[i] = lr[d[i]]; d[i + 1] = lg[d[i + 1]]; d[i + 2] = lb[d[i + 2]]; }
  return d;
}

export function levelsLUT(inB = 0, gamma = 1, inW = 255, outB = 0, outW = 255) {
  const lut = new Uint8Array(256), span = Math.max(1, inW - inB);
  for (let v = 0; v < 256; v++) {
    const x = clamp((v - inB) / span, 0, 1);
    lut[v] = clamp(Math.round(outB + Math.pow(x, 1 / gamma) * (outW - outB)));
  }
  return lut;
}

// Monotone cubic (Fritsch–Carlson) through control points [[x,y],...] in 0..255.
export function curveLUT(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const lut = new Uint8Array(256);
  if (p.length < 2) { for (let v = 0; v < 256; v++) lut[v] = v; return lut; }
  const n = p.length, dx = [], m = [], s = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0] || 1e-6; s[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  m[0] = s[0]; m[n - 1] = s[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : (s[i - 1] + s[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (s[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / s[i], b = m[i + 1] / s[i], q = a * a + b * b;
    if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * s[i]; m[i + 1] = t * b * s[i]; }
  }
  for (let v = 0; v < 256; v++) {
    if (v <= p[0][0]) { lut[v] = clamp(Math.round(p[0][1])); continue; }
    if (v >= p[n - 1][0]) { lut[v] = clamp(Math.round(p[n - 1][1])); continue; }
    let i = 0;
    while (v > p[i + 1][0]) i++;
    const h = dx[i], t = (v - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
    lut[v] = clamp(Math.round(y));
  }
  return lut;
}

// ---------- colour ----------

export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hue2(p, q, t) {
  if (t < 0) t += 1; if (t > 1) t -= 1;
  return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
}
export function hslToRgb(h, s, l) {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  h = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [hue2(p, q, h + 1 / 3), hue2(p, q, h), hue2(p, q, h - 1 / 3)].map(v => Math.round(v * 255));
}
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v)).toString(16).padStart(2, '0')).join('');
export const hexToRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h * 60) + 360) % 360, mx ? d / mx : 0, mx];
}
export function hsvToRgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)].map(x => Math.round(x * 255));
}

// ---------- adjustments (in place on RGBA) ----------

export const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

export function brightnessContrast(d, bright, contrast) {
  const c = contrast * 2.55, f = (259 * (c + 255)) / (255 * (259 - c)), lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) lut[v] = clamp(Math.round(f * (v + bright * 1.5 - 128) + 128));
  return applyLUT(d, lut);
}

export function hueSaturation(d, hue, sat, light) {
  const ss = sat / 100, ll = light / 100;
  for (let i = 0; i < d.length; i += 4) {
    let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
    h += hue;
    s = clamp(ss > 0 ? s + (1 - s) * ss : s * (1 + ss), 0, 1);
    l = clamp(ll > 0 ? l + (1 - l) * ll : l * (1 + ll), 0, 1);
    const [r, g, b] = hslToRgb(h, s, l);
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  return d;
}

// cr: cyan..red, mg: magenta..green, yb: yellow..blue, each -100..100, weighted to tonal range.
export function colorBalance(d, cr, mg, yb, range = 'mid') {
  const wt = v => { const x = v / 255; return range === 'shadow' ? Math.max(0, 1 - x * 2) : range === 'high' ? Math.max(0, x * 2 - 1) : 1 - Math.abs(x - 0.5) * 2; };
  const k = 0.8;
  for (let i = 0; i < d.length; i += 4) {
    const w = wt(lum(d[i], d[i + 1], d[i + 2])) * k;
    d[i] += cr * w; d[i + 1] += mg * w; d[i + 2] += yb * w;
  }
  return d;
}

export function exposure(d, ev, offset = 0, gamma = 1) {
  const lut = new Uint8Array(256), m = Math.pow(2, ev);
  for (let v = 0; v < 256; v++) lut[v] = clamp(Math.round(Math.pow(clamp((v / 255) * m + offset, 0, 1), 1 / gamma) * 255));
  return applyLUT(d, lut);
}

export function vibrance(d, amt, sat = 0) {
  const a = amt / 100, s0 = 1 + sat / 100;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    // vibrance boosts dull pixels more than already saturated ones
    const k = s0 * (1 + a * (1 - (Math.max(r, g, b) - Math.min(r, g, b)) / 255)), l = lum(r, g, b);
    d[i] = l + (r - l) * k; d[i + 1] = l + (g - l) * k; d[i + 2] = l + (b - l) * k;
  }
  return d;
}

export function desaturate(d) { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = lum(d[i], d[i + 1], d[i + 2]); return d; }
export function invert(d) { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } return d; }
export function posterize(d, levels) {
  const n = Math.max(2, levels | 0), lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round(Math.round((v / 255) * (n - 1)) * 255 / (n - 1));
  return applyLUT(d, lut);
}
export function threshold(d, t) { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = lum(d[i], d[i + 1], d[i + 2]) >= t ? 255 : 0; return d; }
export function sepia(d, amt = 100) {
  const a = amt / 100;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = r + (0.393 * r + 0.769 * g + 0.189 * b - r) * a;
    d[i + 1] = g + (0.349 * r + 0.686 * g + 0.168 * b - g) * a;
    d[i + 2] = b + (0.272 * r + 0.534 * g + 0.131 * b - b) * a;
  }
  return d;
}

// ---------- filters ----------

export function unsharpMask(d, w, h, amount, radius, thr = 0) {
  const b = gaussianBlur(d.slice(), w, h, radius), a = amount / 100;
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) {
    const diff = d[i + c] - b[i + c];
    if (Math.abs(diff) >= thr) d[i + c] = d[i + c] + diff * a;
  }
  return d;
}

function convolve(d, w, h, k, bias = 0) {
  const s = d.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) {
      let acc = 0, n = 0;
      for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
        const yy = clamp(y + ky, 0, h - 1), xx = clamp(x + kx, 0, w - 1);
        acc += s[(yy * w + xx) * 4 + c] * k[n++];
      }
      d[i + c] = acc + bias;
    }
  }
  return d;
}
export const emboss = (d, w, h) => (desaturate(convolve(d, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 0)), d);
export function findEdges(d, w, h) {
  const g = desaturate(d.slice()), out = d;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (xx, yy) => g[(clamp(yy, 0, h - 1) * w + clamp(xx, 0, w - 1)) * 4];
    const gx = -p(x - 1, y - 1) - 2 * p(x - 1, y) - p(x - 1, y + 1) + p(x + 1, y - 1) + 2 * p(x + 1, y) + p(x + 1, y + 1);
    const gy = -p(x - 1, y - 1) - 2 * p(x, y - 1) - p(x + 1, y - 1) + p(x - 1, y + 1) + 2 * p(x, y + 1) + p(x + 1, y + 1);
    const v = 255 - clamp(Math.hypot(gx, gy)), i = (y * w + x) * 4;
    out[i] = out[i + 1] = out[i + 2] = v;
  }
  return out;
}

export function addNoise(d, amount, mono = true, rnd = Math.random) {
  const a = amount * 2.55;
  for (let i = 0; i < d.length; i += 4) {
    if (mono) { const n = (rnd() - 0.5) * 2 * a; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    else { d[i] += (rnd() - 0.5) * 2 * a; d[i + 1] += (rnd() - 0.5) * 2 * a; d[i + 2] += (rnd() - 0.5) * 2 * a; }
  }
  return d;
}

export function pixelate(d, w, h, size) {
  const n = Math.max(1, size | 0);
  for (let y = 0; y < h; y += n) for (let x = 0; x < w; x += n) {
    const x1 = Math.min(w, x + n), y1 = Math.min(h, y + n);
    let r = 0, g = 0, b = 0, a = 0, c = 0;
    for (let yy = y; yy < y1; yy++) for (let xx = x; xx < x1; xx++) { const i = (yy * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; c++; }
    r /= c; g /= c; b /= c; a /= c;
    for (let yy = y; yy < y1; yy++) for (let xx = x; xx < x1; xx++) { const i = (yy * w + xx) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; }
  }
  return d;
}

export function vignette(d, w, h, amount, size = 50) {
  const cx = w / 2, cy = h / 2, m = Math.hypot(cx, cy), a = amount / 100, start = size / 100;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.hypot(x - cx, y - cy) / m, t = clamp((r - start) / (1 - start || 1), 0, 1);
    const f = 1 - a * t * t * (3 - 2 * t), i = (y * w + x) * 4;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  }
  return d;
}

// Mix `res` back toward `orig` where the selection mask is partial (soft edges) or empty.
export function blendByMask(orig, res, mask) {
  if (!mask) return res;
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
    const m = mask[p];
    if (m === 255) continue;
    if (m === 0) { res[i] = orig[i]; res[i + 1] = orig[i + 1]; res[i + 2] = orig[i + 2]; res[i + 3] = orig[i + 3]; continue; }
    const k = m / 255;
    for (let c = 0; c < 4; c++) res[i + c] = orig[i + c] + (res[i + c] - orig[i + c]) * k;
  }
  return res;
}

export function histogram(d) {
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), l = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++; l[Math.round(lum(d[i], d[i + 1], d[i + 2]))]++;
  }
  return { r, g, b, l };
}

// ---------- more filters ----------

// Directional blur: averages `dist` px along `angle` degrees.
export function motionBlur(d, w, h, angle, dist) {
  const n = Math.max(1, Math.round(dist)), s = d.slice(), a = (angle * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, al = 0, c = 0;
    for (let k = -n; k <= n; k++) {
      const xx = clamp(Math.round(x + dx * k), 0, w - 1), yy = clamp(Math.round(y + dy * k), 0, h - 1), j = (yy * w + xx) * 4, wa = s[j + 3];
      r += s[j] * wa; g += s[j + 1] * wa; b += s[j + 2] * wa; al += wa; c++;
    }
    const i = (y * w + x) * 4;
    d[i + 3] = al / c;
    if (al) { d[i] = r / al; d[i + 1] = g / al; d[i + 2] = b / al; }
  }
  return d;
}

// Median of the 3x3 (r=1) or 5x5 (r=2) neighbourhood per channel: removes speckle noise.
export function median(d, w, h, r = 1) {
  const s = d.slice(), buf = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) {
      buf.length = 0;
      for (let ky = -r; ky <= r; ky++) for (let kx = -r; kx <= r; kx++) buf.push(s[(clamp(y + ky, 0, h - 1) * w + clamp(x + kx, 0, w - 1)) * 4 + c]);
      buf.sort((a, b) => a - b);
      d[i + c] = buf[buf.length >> 1];
    }
  }
  return d;
}

// Fractal value noise between two colours (Renderizar nuvens).
export function clouds(d, w, h, c0, c1, scale = 200, seed = 1) {
  const hash = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const sm = t => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), e = hash(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + e) * xf * yf;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0, amp = 0.5, f = 1 / Math.max(1, scale);
    for (let o = 0; o < 5; o++) { v += noise(x * f, y * f) * amp; amp /= 2; f *= 2; }
    const t = clamp(v / 0.97, 0, 1), i = (y * w + x) * 4;
    d[i] = c0[0] + (c1[0] - c0[0]) * t; d[i + 1] = c0[1] + (c1[1] - c0[1]) * t; d[i + 2] = c0[2] + (c1[2] - c0[2]) * t; d[i + 3] = 255;
  }
  return d;
}

// Shifts red and blue channels apart horizontally.
export function chromatic(d, w, h, shift) {
  const s = d.slice(), n = Math.round(shift);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    d[i] = s[(y * w + clamp(x - n, 0, w - 1)) * 4];
    d[i + 2] = s[(y * w + clamp(x + n, 0, w - 1)) * 4 + 2];
  }
  return d;
}

// Maps luminosity onto a two-colour ramp (Mapa de degradê).
export function gradientMap(d, c0, c1) {
  for (let i = 0; i < d.length; i += 4) {
    const t = lum(d[i], d[i + 1], d[i + 2]) / 255;
    d[i] = c0[0] + (c1[0] - c0[0]) * t; d[i + 1] = c0[1] + (c1[1] - c0[1]) * t; d[i + 2] = c0[2] + (c1[2] - c0[2]) * t;
  }
  return d;
}
