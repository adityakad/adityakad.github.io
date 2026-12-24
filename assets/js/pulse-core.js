/* Reads a pulse from the colour of skin over time. The same method as the Python package, step for step:
   1. Each patch of skin goes through POS (Wang et al., 2017), which cancels most light and movement.
   2. A second mix of all patches and colours keeps only what changes the way blood does.
   3. A tracker keeps a probability for every heart rate, and one for "no pulse". It only speaks when it's sure.
   No page code in here, so it can be tested on signals with a known pulse. */

const FS = 30, N = 1024, STRETCH = 48, BLOOD = [0.43, 1, 0.69], LOW = 40, RATES = 161, TREMOR = 0.001;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const middle = (a) => { const s = Float64Array.from(a).sort(), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

const saved = {};
const turns = (half) => (saved[half] ??= [Math.cos, Math.sin].map((f) => Float64Array.from({ length: half }, (_, k) => f((Math.PI * k) / half))));
function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, [C, D] = turns(half);
    for (let i = 0; i < n; i += len) {
      for (let k = i, j = 0; k < i + half; k++, j++) {
        const cr = C[j], ci = back ? D[j] : -D[j], xr = re[k + half] * cr - im[k + half] * ci, xi = re[k + half] * ci + im[k + half] * cr;
        re[k + half] = re[k] - xr; im[k + half] = im[k] - xi; re[k] += xr; im[k] += xi;
      }
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/* uneven camera frames -> an even 30 a second. One array per column */
function even(times, rows, from, to) {
  const n = Math.floor((to - from) * FS + 1e-6) + 1, out = rows[0].map(() => new Float64Array(n));
  let j = 1;
  for (let i = 0; i < n; i++) {
    const t = from + i / FS;
    while (j < times.length - 1 && times[j] < t) j++;
    const f = clamp((t - times[j - 1]) / (times[j] - times[j - 1]), 0, 1), a = rows[j - 1], b = rows[j];
    for (let c = 0; c < out.length; c++) out[c][i] = a[c] * (1 - f) + b[c] * f;
  }
  return out;
}

const hann = Float64Array.from({ length: STRETCH }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / STRETCH));
const relative = (rgb) => rgb.map((s) => { const m = Math.max(1e-6, mean(s)); return s.map((v) => v / m); });

/* plane-orthogonal-to-skin in overlapping 1.6 second stretches, worked out from running totals.
   A stretch counts for less when it is much rougher than usual, so a turn of the head only spoils its own second. */
export function pos(rgb) {
  const n = rgb[0].length, w = STRETCH, out = new Float64Array(n);
  if (n < w) return out;
  const c = relative(rgb), stretches = n - w + 1, take = [0, 1, 2, 3].map(() => new Float64Array(stretches)), rough = new Float64Array(stretches);
  const run = new Float64Array(9), pair = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];
  const add = (i, sign) => { for (let k = 0; k < 3; k++) run[k] += sign * c[k][i]; pair.forEach(([a, b], k) => { run[3 + k] += sign * c[a][i] * c[b][i]; }); };
  for (let i = 0; i < w; i++) add(i, 1);
  for (let s = 0; s < stretches; s++) {
    if (s) { add(s + w - 1, 1); add(s - 1, -1); }
    const m = [run[0] / w, run[1] / w, run[2] / w], q = pair.map(([a, b], k) => run[3 + k] / w - m[a] * m[b]);
    const spread = (v) => Math.sqrt(Math.max(0, v[0] * v[0] * q[0] + v[1] * v[1] * q[1] + v[2] * v[2] * q[2] + 2 * (v[0] * v[1] * q[3] + v[0] * v[2] * q[4] + v[1] * v[2] * q[5])));
    const x = [0, 1 / m[1], -1 / m[2]], y = [-2 / m[0], 1 / m[1], 1 / m[2]], a = spread(x) / Math.max(spread(y), 1e-9), v = x.map((e, k) => e + a * y[k]);
    rough[s] = spread(v); for (let k = 0; k < 3; k++) take[k][s] = v[k]; take[3][s] = v[0] * m[0] + v[1] * m[1] + v[2] * m[2];
  }
  const usual = middle(rough), total = new Float64Array(n), [R, G, B] = c;
  for (let s = 0; s < stretches; s++) {
    const trust = Math.min(1, ((1.5 * usual) / Math.max(rough[s], 1e-12)) ** 2), r = take[0][s], g = take[1][s], b = take[2][s], less = take[3][s];
    for (let i = 0, k = s; i < w; i++, k++) { const share = trust * hann[i]; total[k] += share; out[k] += share * (r * R[k] + g * G[k] + b * B[k] - less); }
  }
  for (let i = 0; i < n; i++) out[i] = total[i] > 0.02 ? out[i] / total[i] : 0;
  return out;
}

/* keeps only the speeds from low to high */
function bandpass(wave, low, high) {
  const n = wave.length, size = 2 ** Math.ceil(Math.log2(2 * n)), re = new Float64Array(size), im = new Float64Array(size), m = mean(wave);
  for (let i = 0; i < n; i++) re[i] = wave[i] - m;
  fft(re, im);
  for (let k = 0; k < size; k++) { const hz = (Math.min(k, size - k) * FS) / size, keep = clamp((hz - low + 0.2) / 0.2, 0, 1) * clamp((high + 1.5 - hz) / 2, 0, 1); re[k] *= keep; im[k] *= keep; }
  fft(re, im, true);
  return re.slice(0, n);
}

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = i + 1; r < n; r++) { const f = M[r][i] / M[i][i]; if (f) for (let k = i; k <= n; k++) M[r][k] -= f * M[i][k]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k]; x[i] = s / M[i][i]; }
  return x;
}

/* One mix of every patch and colour that keeps blood and cancels as much as possible of the rest, the way a radio
   picks out one station. `care` holds it back, because no camera matches the pattern of blood exactly. */
export function beam(patches, care = 0.3) {
  const w = STRETCH, before = w >> 1, cols = [];
  for (const patch of patches) for (const c of relative(patch)) {
    const n = c.length, at = (i) => c[clamp(i, 0, n - 1)], z = new Float64Array(n); let run = 0;
    for (let i = -before; i < w - before; i++) run += at(i);
    for (let i = 0; i < n; i++) { z[i] = (c[i] * w) / Math.max(run, 1e-6) - 1; run += at(i + w - before) - at(i - before); }
    cols.push(bandpass(z, 0.7, 6.5));
  }
  const n = cols[0].length, k = cols.length, size = new Float64Array(n);
  for (let i = 0; i < n; i++) for (const c of cols) size[i] = Math.max(size[i], Math.abs(c[i]));
  const usual = middle(size), calm = cols.map((c) => c.map((v, i) => v * Math.min(1, (2 * usual) / Math.max(size[i], 1e-9))));
  const Q = calm.map((a) => calm.map((b) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s / n; }));
  const load = (care * Q.reduce((s, r, i) => s + r[i], 0)) / k + 1e-18; Q.forEach((r, i) => { r[i] += load; });
  const blood = cols.map((_, i) => BLOOD[i % 3]), mix = solve(Q, blood), whole = mix.reduce((s, m, i) => s + m * blood[i], 0), out = new Float64Array(n);
  cols.forEach((c, j) => { const m = mix[j] / whole; for (let i = 0; i < n; i++) out[i] += c[i] * m; });
  return out;
}

const HZ = FS / N, HALF = N / 2 + 1;
function power(wave) {
  const n = wave.length, re = new Float64Array(N), im = new Float64Array(N), m = mean(wave), out = new Float64Array(HALF);
  for (let i = 0; i < n; i++) re[i] = (wave[i] - m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  fft(re, im);
  for (let k = 0; k < HALF; k++) out[k] = re[k] * re[k] + im[k] * im[k];
  return out;
}

/* the level of noise around each speed: the median of its neighbours, which hardly notices a narrow peak */
const FLOOR = (() => {
  const reach = Math.floor(0.7 / HZ), skip = Math.max(1, Math.round(0.05 / HZ)), first = Math.ceil(0.5 / HZ), last = Math.floor(7 / HZ), marks = [];
  for (let m = 0; m < 66; m++) { const at = Math.round((0.5 + m * 0.1) / HZ), near = []; for (let o = -reach; o <= reach; o += skip) { let i = at + o; if (i < first) i = 2 * first - i; if (i > last) i = 2 * last - i; near.push(i); } marks.push(near); }
  return marks;
})();
function floor(p) {
  const log = p.map((v) => Math.log(v + 1e-30)), level = FLOOR.map((near) => middle(near.map((i) => log[i]))), out = new Float64Array(HALF);
  for (let k = 0; k < HALF; k++) { const x = clamp((k * HZ - 0.5) / 0.1, 0, level.length - 1.001), i = Math.floor(x), f = x - i; out[k] = Math.exp(level[i] * (1 - f) + level[i + 1] * f) / Math.LN2; }
  return out;
}
const above = (p) => { const f = floor(p); return p.map((v, i) => v / f[i]); };
const at = (a, hz) => { const x = clamp(hz / HZ, 0, HALF - 1), i = Math.min(HALF - 2, Math.floor(x)); return a[i] + (a[i + 1] - a[i]) * (x - i); };

/* How much better a pulse explains the spectrum than noise does (log likelihood ratio), for each heart rate.
   One reading may only count for so much. A peak above that is shrunk, not cut off: a flat top would make every rate
   under it look equally likely, and a very clear pulse would never be confirmed. */
const either = (a, b) => { const m = Math.max(a, b); return m + Math.log(Math.exp(a - m) + Math.exp(b - m)) - Math.LN2; };
function evidence(x, double, half) {
  const main = x.map((v) => either(v * 0.9 - Math.log(10), v * 0.8 - Math.log(5)));
  return main.map((v, i) => {
    let peak = v; for (let j = Math.max(0, i - 15); j <= Math.min(RATES - 1, i + 15); j++) peak = Math.max(peak, main[j]);
    return v * Math.min(1, 25 / Math.max(peak, 1e-9)) + Math.min(4, either(0, double[i] * 0.75 - Math.log(4))) - clamp(0.5 * half[i] - 2, 0, 25);
  });
}

/* A probability for every heart rate from 40 to 200, plus one for "no pulse here". */
class Tracker {
  constructor() { this.reset(); }
  reset() { this.nothing = 0.7; this.p = new Float64Array(RATES).fill(0.3 / RATES); }
  move(seconds) {
    // time passes: the rate may drift, and we become slightly less sure
    const spread = Math.max(0.3, 1.6 * Math.sqrt(seconds)), reach = Math.ceil(3 * spread), k = [], q = new Float64Array(RATES), there = this.p.reduce((a, b) => a + b, 0);
    for (let i = -reach; i <= reach; i++) k.push(Math.exp(-0.5 * (i / spread) ** 2));
    for (let i = 0; i < RATES; i++) for (let j = -reach; j <= reach; j++) { let s = i + j; if (s < 0) s = -s; if (s >= RATES) s = 2 * (RATES - 1) - s; q[i] += this.p[s] * k[j + reach]; }
    const all = Math.max(1e-30, q.reduce((a, b) => a + b, 0)), chance = (c) => 1 - (1 - c) ** seconds, leap = chance(0.004), lose = chance(0.01), find = chance(0.03);
    this.p = q.map((v) => ((1 - leap) * v * (there / all) + (leap * there) / RATES) * (1 - lose) + (this.nothing * find) / RATES);
    this.nothing = this.nothing * (1 - find) + there * lose;
  }
  see(gains) {
    const g = gains.map((v) => 0.15 * v), top = Math.max(0, ...g); let all = this.nothing *= Math.exp(-top);
    this.p = this.p.map((v, i) => { const x = v * Math.exp(g[i] - top); all += x; return x; });
    this.p = this.p.map((v) => v / all); this.nothing /= all;
  }
  best(reach = 4) {
    let most = -1, bpm = 0;
    for (let i = 0; i < RATES; i++) { let m = 0, s = 0; for (let j = Math.max(0, i - reach); j <= Math.min(RATES - 1, i + reach); j++) { m += this.p[j]; s += this.p[j] * (LOW + j); } if (m > most) { most = m; bpm = s / Math.max(m, 1e-30); } }
    return [bpm, most];
  }
}

export class Reader {
  constructor({ window = 14, first = 6, show = 0.95, hide = 0.5, every = 0.5 } = {}) { Object.assign(this, { window, first, show, hide, every }); this.tracker = new Tracker(); this.reset(); }
  reset() { this.t = []; this.rows = []; this.tracker.reset(); this.last = null; this.locked = false; this.bpm = 0; this.sure = 0; }
  /* patches: a list of [red, green, blue], or null for one that can't be seen. place: the face's x and y, in face widths */
  push(t, patches, place = [0, 0]) {
    const T = this.t; if (T.length && t <= T[T.length - 1]) return;
    if (T.length && t - T[T.length - 1] > 1.5) { T.length = 0; this.rows.length = 0; }
    T.push(t); this.rows.push([patches, place]);
    while (t - T[0] > this.window + 0.5) { T.shift(); this.rows.shift(); }
  }
  get seconds() { const T = this.t; return T.length ? T[T.length - 1] - T[0] : 0; }

  /* As often as you like for drawing: it only weighs new evidence every half second. With draw = false it rests in between. */
  read(draw = true) {
    const have = this.seconds, T = this.t, end = T[T.length - 1], due = this.last === null || end - this.last >= this.every - 1e-6;
    if (!draw && !due) return null;
    if (have < 2.5 || T.length < 5 * have) { if (this.locked && have < 1) { this.locked = false; this.bpm = 0; } return { stage: "gathering", have }; }
    const s = this.strengths(), out = { ...s, have: Math.min(have, this.window), end, fs: FS, from: LOW, step: 1 };
    out.bpm = LOW + s.power.indexOf(Math.max(...s.power));
    if (have < this.first) { out.stage = "gathering"; return out; }
    if (due) {
      this.tracker.move(this.last === null ? this.every : Math.min(5, end - this.last)); this.last = end;
      this.tracker.see(s.gains); const [guess, sure] = this.tracker.best();
      this.sure = sure; this.locked = sure > (this.locked ? this.hide : this.show); this.bpm = this.locked ? guess : 0;
    }
    out.stage = this.locked ? "locked" : "searching"; out.level = this.sure; out.bpm = this.bpm || LOW + s.power.indexOf(Math.max(...s.power));
    return out;
  }

  strengths() {
    const T = this.t, end = T[T.length - 1], from = Math.max(T[0], end - this.window), skin = even(T, fill(this.rows.map((r) => r[0])), from, end), patches = [];
    for (let i = 0; i < skin.length; i += 3) patches.push(skin.slice(i, i + 3));
    const n = skin[0].length, first = new Float64Array(n); let all = 0;
    // first way: POS on each patch, then the quieter patches count for more
    for (const patch of patches) {
      const w = pos(patch), f = floor(power(w)); let log = 0, k = 0;
      for (let i = 0; i < HALF; i++) if (i * HZ > 0.7 && i * HZ < 4) { log += Math.log(f[i] + 1e-30); k++; }
      const weight = 1 / Math.max(1e-30, Math.exp(log / k)); all += weight; for (let i = 0; i < n; i++) first[i] += w[i] * weight;
    }
    for (let i = 0; i < n; i++) first[i] /= all;
    // second way: one mix of all patches and colours. It hears weaker pulses, but a flickering lamp can fool it,
    // so its word only counts for so much where POS, which cancels lamps, hears nothing
    const second = beam(patches), a = above(power(first)), b = above(power(second)), x = a.map((v, i) => (v + Math.min(b[i], 4 + 4 * v)) / 2);
    // a steady movement makes a rhythm of its own, at its own speed or double: expect more noise there
    const doubt = new Float64Array(HALF);
    if (this.rows.some((r) => r[1][0] || r[1][1])) {
      const p = even(T, this.rows.map((r) => r[1]), from, end).map((v) => above(power(v).map((e) => e + (TREMOR ** 2 * n * 3) / 8))), moving = p[0].map((v, i) => Math.max(v, p[1][i]));
      for (let i = 0; i < HALF; i++) doubt[i] = 0.15 * Math.max(0, Math.max(moving[i], at(moving, (i * HZ) / 2)) - 6);
    }
    const y = x.map((v, i) => v / (1 + doubt[i])), strength = [], double = [], half = [];
    for (let i = 0; i < RATES; i++) { const hz = (LOW + i) / 60; strength.push(at(y, hz)); double.push(at(y, hz * 2)); half.push(hz / 2 > 0.6 ? at(x, hz / 2) : 0); }
    const size = (v) => { const m = mean(v); return Math.max(1e-12, Math.sqrt(mean(v.map((e) => (e - m) ** 2)))); }, sa = size(first), sb = size(second);
    return { gains: evidence(strength, double, half), power: strength, wave: bandpass(first.map((v, i) => (v / sa + second[i] / sb) / 2), 0.7, 4), rgb: [0, 1, 2].map((c) => patches[0][c].map((_, i) => mean(patches.map((p) => p[c][i])))) };
  }
}

/* patches that vanish for a moment are joined up; ones hardly ever seen are left out */
function fill(rows) {
  const n = rows.length, count = rows[0].length, out = rows.map(() => []);
  const lost = Array.from({ length: count }, (_, k) => rows.reduce((s, r) => s + (r[k] ? 0 : 1), 0) / n); let keep = lost.map((v) => v < 0.3); if (!keep.some(Boolean)) keep = lost.map(() => true);
  for (let k = 0; k < count; k++) {
    if (!keep[k]) continue;
    for (let i = 0, before = -1, after = -1; i < n; i++) {
      if (rows[i][k]) { before = i; out[i].push(...rows[i][k]); continue; }
      if (after < i) { after = i; while (after < n && !rows[after][k]) after++; }
      const a = before >= 0 ? rows[before][k] : null, b = after < n ? rows[after][k] : null, f = a && b ? (i - before) / (after - before) : 0;
      for (let c = 0; c < 3; c++) out[i].push(a && b ? a[c] * (1 - f) + b[c] * f : (a || b || [1, 1, 1])[c]);
    }
  }
  return out;
}
