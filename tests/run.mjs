// Run with: node tests/run.mjs
import assert from 'node:assert/strict';
import * as P from '../public/js/core/pixels.js';
import * as M from '../public/js/core/mask.js';
import * as K from '../public/js/core/anim.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y), (y * w + x) * 4); return d; };

t('curve with identity points is identity', () => {
  const l = P.curveLUT([[0, 0], [255, 255]]);
  for (let v = 0; v < 256; v++) assert.equal(l[v], v);
});
t('curve stays monotone and hits its points', () => {
  const l = P.curveLUT([[0, 0], [64, 40], [192, 230], [255, 255]]);
  assert.equal(l[64], 40); assert.equal(l[192], 230);
  for (let v = 1; v < 256; v++) assert.ok(l[v] >= l[v - 1]);
});
t('levels maps black and white points', () => {
  const l = P.levelsLUT(20, 1, 200, 0, 255);
  assert.equal(l[20], 0); assert.equal(l[10], 0); assert.equal(l[200], 255); assert.equal(l[110], 128);
});
t('hsl round trip', () => {
  for (const c of [[255, 0, 0], [12, 200, 99], [128, 128, 128], [3, 7, 250]]) assert.deepEqual(P.hslToRgb(...P.rgbToHsl(...c)), c);
});
t('hsv round trip', () => {
  for (const c of [[255, 0, 0], [12, 200, 99], [0, 0, 0], [3, 7, 250]]) assert.deepEqual(P.hsvToRgb(...P.rgbToHsv(...c)), c);
});
t('gaussian blur keeps flat colour and does not darken transparent edges', () => {
  const d = img(20, 20, (x) => (x < 10 ? [200, 100, 50, 255] : [0, 0, 0, 0]));
  P.gaussianBlur(d, 20, 20, 3);
  const i = (10 * 20 + 10) * 4; // just across the edge: semi transparent
  assert.ok(d[i + 3] > 0 && d[i + 3] < 255);
  assert.ok(Math.abs(d[i] - 200) <= 2, 'colour kept under partial alpha: ' + d[i]);
  const c = (10 * 20 + 1) * 4;
  assert.ok(Math.abs(d[c] - 200) <= 1);
});
t('box radii approximate sigma', () => {
  const r = P.boxesForGauss(5);
  assert.equal(r.length, 3); assert.ok(r.every(v => v >= 3 && v <= 6));
});
t('wand selects contiguous region only', () => {
  // two red squares separated by a white column
  const d = img(9, 3, (x) => (x === 4 ? [255, 255, 255, 255] : [255, 0, 0, 255]));
  const m = M.wandMask(d, 9, 3, 0, 0, 10, true);
  assert.equal(m[0], 255); assert.equal(m[3], 255); assert.equal(m[4], 0); assert.equal(m[5], 0);
  const g = M.wandMask(d, 9, 3, 0, 0, 10, false);
  assert.equal(g[5], 255); assert.equal(g[4], 0);
});
t('mask combine modes', () => {
  const a = Uint8Array.from([255, 255, 0, 0]), b = Uint8Array.from([0, 255, 255, 0]);
  assert.deepEqual([...M.combine(a, b, 'add')], [255, 255, 255, 0]);
  assert.deepEqual([...M.combine(a, b, 'sub')], [255, 0, 0, 0]);
  assert.deepEqual([...M.combine(a, b, 'int')], [0, 255, 0, 0]);
  assert.equal(M.combine(a, a, 'sub'), null);
});
t('bbox and outline of a 2x2 block', () => {
  const m = new Uint8Array(16); m[5] = m[6] = m[9] = m[10] = 255;
  assert.deepEqual(M.bbox(m, 4, 4), { x: 1, y: 1, w: 2, h: 2 });
  const s = M.outline(m, 4, 4);
  assert.equal(s.length / 4, 4); // merged into four sides
});
t('remap crops mask', () => {
  const m = Uint8Array.from([1, 2, 3, 4]);
  assert.deepEqual([...M.remap(m, 2, 2, 1, 1, -1, -1)], [4]);
});
t('blendByMask honours partial selection', () => {
  const o = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]), r = new Uint8ClampedArray([200, 200, 200, 255, 200, 200, 200, 255]);
  P.blendByMask(o, r, Uint8Array.from([0, 128]));
  assert.equal(r[0], 0); assert.ok(Math.abs(r[4] - 100) <= 1);
});
t('posterize and threshold', () => {
  const d = new Uint8ClampedArray([10, 120, 250, 255]);
  P.posterize(d, 2); assert.deepEqual([...d.slice(0, 3)], [0, 0, 255]);
  const e = new Uint8ClampedArray([200, 200, 200, 255]); P.threshold(e, 128); assert.equal(e[0], 255);
});
t('pixelate averages blocks', () => {
  const d = img(2, 1, (x) => (x ? [100, 0, 0, 255] : [0, 0, 0, 255]));
  P.pixelate(d, 2, 1, 2); assert.equal(d[0], 50); assert.equal(d[4], 50);
});
t('histogram counts opaque pixels only', () => {
  const d = new Uint8ClampedArray([10, 0, 0, 255, 10, 0, 0, 0]);
  assert.equal(P.histogram(d).r[10], 1);
});
t('keyframes interpolate, ease and hold', () => {
  const ks = [{ t: 0, v: 0, ease: 'linear' }, { t: 1, v: 10, ease: 'linear' }, { t: 2, v: [0, 0], ease: 'hold' }];
  assert.equal(K.valueAt(ks.slice(0, 2), 0.5), 5);
  assert.equal(K.valueAt(ks.slice(0, 2), -1), 0);
  assert.equal(K.valueAt(ks.slice(0, 2), 9), 10);
  assert.equal(K.valueAt([], 1, 7), 7);
  const e = [{ t: 0, v: 0, ease: 'ease' }, { t: 1, v: 10, ease: 'ease' }];
  assert.ok(K.valueAt(e, 0.25) < 2.5 && Math.abs(K.valueAt(e, 0.5) - 5) < 1e-9);
  assert.equal(K.valueAt([{ t: 0, v: 3, ease: 'hold' }, { t: 1, v: 9 }], 0.9), 3);
  assert.deepEqual(K.valueAt([{ t: 0, v: [0, 10] }, { t: 2, v: [4, 20] }], 1), [2, 15]);
});
t('timecode round trip', () => {
  assert.equal(K.timecode(61.5, 30), '01:01:15');
  assert.equal(K.parseTime('01:01:15', 30), 61.5);
  assert.equal(K.parseTime('45f', 30), 1.5);
  assert.equal(K.parseTime('2.5', 30), 2.5);
  assert.equal(K.parseTime('x', 30), null);
});
t('median removes a single hot pixel', () => {
  const d = img(3, 3, (x, y) => (x === 1 && y === 1 ? [255, 255, 255, 255] : [10, 10, 10, 255]));
  P.median(d, 3, 3, 1); assert.equal(d[(4) * 4], 10);
});
t('motion blur keeps a flat image flat', () => {
  const d = img(5, 5, () => [80, 90, 100, 255]); P.motionBlur(d, 5, 5, 30, 3);
  assert.deepEqual([...d.slice(48, 52)], [80, 90, 100, 255]);
});
t('gradient map and clouds stay within the two colours', () => {
  const d = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
  P.gradientMap(d, [10, 20, 30], [200, 100, 0]);
  assert.deepEqual([...d], [10, 20, 30, 255, 200, 100, 0, 255]);
  const c = new Uint8ClampedArray(16 * 16 * 4); P.clouds(c, 16, 16, [0, 0, 0], [100, 100, 100], 8, 3);
  for (let i = 0; i < c.length; i += 4) assert.ok(c[i] <= 100 && c[i + 3] === 255);
});
t('chromatic shifts red and blue opposite ways', () => {
  const d = img(3, 1, (x) => (x === 1 ? [255, 0, 255, 255] : [0, 0, 0, 255]));
  P.chromatic(d, 3, 1, 1);
  assert.equal(d[8], 255); assert.equal(d[2], 255); assert.equal(d[4], 0);
});
console.log(`\n${n} testes passaram`);
