// Keyframe math for the Movimento workspace. No DOM, tested in Node.

// key: {t, v, ease: 'linear' | 'ease' | 'hold'}; v is a number or [x, y]
export function ease(u, outEase, inEase) {
  if (outEase && inEase) return u * u * (3 - 2 * u);
  if (outEase) return 1 - (1 - u) * (1 - u);
  if (inEase) return u * u;
  return u;
}

const lerp = (a, b, u) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * u) : a + (b - a) * u);

// keys must be sorted by t
export function valueAt(keys, t, fallback) {
  if (!keys || !keys.length) return fallback;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const a = keys[i], b = keys[i + 1];
  if (a.ease === 'hold') return a.v;
  return lerp(a.v, b.v, ease((t - a.t) / (b.t - a.t), a.ease === 'ease', b.ease === 'ease'));
}

export const snap = (t, fps) => Math.round(t * fps) / fps;

export function timecode(t, fps) {
  const f = Math.round(t * fps), fr = f % fps, s = Math.floor(f / fps);
  const p = n => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 60))}:${p(s % 60)}:${p(fr)}`;
}

// "mm:ss:ff", "ss", "ss.s" or frames like "45f"
export function parseTime(s, fps) {
  s = String(s).trim();
  if (/^\d+f$/i.test(s)) return parseInt(s, 10) / fps;
  if (/^\d+(\.\d+)?$/.test(s)) return +s;
  const p = s.split(':').map(Number);
  if (p.some(n => !Number.isFinite(n))) return null;
  if (p.length === 3) return p[0] * 60 + p[1] + p[2] / fps;
  if (p.length === 2) return p[0] * 60 + p[1];
  return null;
}
