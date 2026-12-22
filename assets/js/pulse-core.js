/* Reads a pulse from the average colour of skin over time.
   1. POS (Wang et al., 2017) turns red, green and blue into one signal that ignores most lighting and movement.
   2. An FFT finds the strongest rhythm between 42 and 192 beats a minute.
   3. A number is only given when that rhythm stands clear of the noise and holds steady.
   No page code in here, so it can be tested on signals with a known pulse. */

const FS = 30, N = 2048, LOW = 0.7, HIGH = 3.2;

function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((back ? 2 : -2) * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = i; k < i + half; k++) {
        const xr = re[k + half] * cr - im[k + half] * ci, xi = re[k + half] * ci + im[k + half] * cr;
        re[k + half] = re[k] - xr; im[k + half] = im[k] - xi; re[k] += xr; im[k] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/* uneven camera frames -> an even 30 a second */
export function even(samples, from, to) {
  const n = Math.floor((to - from) * FS) + 1, out = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = from + i / FS;
    while (j < samples.length - 2 && samples[j + 1][0] < t) j++;
    const a = samples[j], b = samples[j + 1] || a, f = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
    for (let c = 0; c < 3; c++) out[c][i] = a[c + 1] + (b[c + 1] - a[c + 1]) * f;
  }
  return out;
}

/* plane-orthogonal-to-skin, in overlapping 1.6 second windows */
export function pos([R, G, B]) {
  const n = R.length, w = Math.round(1.6 * FS), out = new Float64Array(n), sum = new Float64Array(n), X = new Float64Array(w), Y = new Float64Array(w);
  for (let s = 0; s + w <= n; s++) {
    let mr = 0, mg = 0, mb = 0;
    for (let i = s; i < s + w; i++) { mr += R[i]; mg += G[i]; mb += B[i]; }
    mr /= w; mg /= w; mb /= w;
    if (!mr || !mg || !mb) continue;
    let mx = 0, my = 0;
    for (let i = 0; i < w; i++) { const r = R[s + i] / mr, g = G[s + i] / mg, b = B[s + i] / mb; X[i] = g - b; Y[i] = g + b - 2 * r; mx += X[i]; my += Y[i]; }
    mx /= w; my /= w;
    let vx = 0, vy = 0;
    for (let i = 0; i < w; i++) { vx += (X[i] - mx) ** 2; vy += (Y[i] - my) ** 2; }
    const a = vy > 1e-18 ? Math.sqrt(vx / vy) : 0;
    for (let i = 0; i < w; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / w); out[s + i] += (X[i] - mx + a * (Y[i] - my)) * h; sum[s + i] += h; }
  }
  for (let i = 0; i < n; i++) out[i] = sum[i] > 0.02 ? out[i] / sum[i] : 0;
  return out;
}

/* the strongest rhythm, how far it stands out (dB), and the signal with everything else removed */
export function rhythm(sig, near) {
  const n = sig.length, re = new Float64Array(N), im = new Float64Array(N), hz = FS / N;
  let mean = 0; for (const v of sig) mean += v; mean /= n;
  for (let i = 0; i < n; i++) re[i] = (sig[i] - mean) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  fft(re, im);
  const lo = Math.ceil(LOW / hz), hi = Math.floor(HIGH / hz), P = (k) => re[k] * re[k] + im[k] * im[k], power = [];
  let top = lo, best = 0;
  for (let k = lo; k <= hi; k++) {
    const p = P(k); power.push(p);
    // a true pulse also has an overtone at twice its rate; staying near the last answer is a small advantage
    let score = p + 0.35 * Math.min(p, P(2 * k)); if (near && Math.abs(k * hz * 60 - near) < 7) score *= 1.35;
    if (score > best && p >= P(k - 1) && p >= P(k + 1)) { best = score; top = k; }
  }
  const a = Math.log(P(top - 1) + 1e-30), b = Math.log(P(top) + 1e-30), c = Math.log(P(top + 1) + 1e-30), bend = a - 2 * b + c, f = (top + (bend ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0)) * hz;
  let good = 0, rest = 0;
  const half = Math.max(0.12, (1.3 * FS) / n);
  for (let k = lo; k <= hi; k++) { const g = k * hz; if (Math.abs(g - f) < half || Math.abs(g - 2 * f) < half) good += P(k); else rest += P(k); }
  // band-passed copy for drawing
  const r2 = new Float64Array(N), i2 = new Float64Array(N);
  for (let i = 0; i < n; i++) { const e = Math.min(1, i / 12, (n - 1 - i) / 6); r2[i] = (sig[i] - mean) * e; }
  fft(r2, i2);
  for (let k = 0; k < N; k++) { const g = Math.min(k, N - k) * hz, w = Math.min(1, Math.max(0, (g - 0.5) / 0.25)) * Math.min(1, Math.max(0, (4.6 - g) / 0.8)); r2[k] *= w; i2[k] *= w; }
  fft(r2, i2, true);
  return { bpm: f * 60, clear: 10 * Math.log10((good + 1e-30) / (rest + 1e-30)), power, from: lo * hz * 60, step: hz * 60, wave: r2.slice(0, n) };
}

const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

export class Reader {
  constructor({ span = 14, first = 8, need = 0.5, keep = 9 } = {}) { this.span = span; this.first = first; this.need = need; this.keep = keep; this.reset(); }
  reset() { this.s = []; this.tries = []; this.bpm = 0; this.locked = false; this.miss = 0; }
  push(t, r, g, b) { const s = this.s; if (s.length && t <= s[s.length - 1][0]) return; s.push([t, r, g, b]); while (s.length && t - s[0][0] > this.span + 1) s.shift(); }
  get seconds() { const s = this.s; return s.length ? s[s.length - 1][0] - s[0][0] : 0; }
  get rate() { return this.s.length / Math.max(0.1, this.seconds); }

  /* call as often as you like for drawing; count = true about twice a second */
  read(count = true) {
    const s = this.s, end = s.length ? s[s.length - 1][0] : 0, have = Math.min(this.seconds, this.span);
    if (have < 3) return { stage: "gathering", have };
    const from = end - have, rgb = even(s, from, end), out = rhythm(pos(rgb), this.locked ? this.bpm : 0);
    out.have = have; out.rgb = rgb; out.end = end; out.fs = FS;
    if (have < this.first) { out.stage = "gathering"; return out; }
    const tries = this.tries; if (count || !tries.length) tries.push([out.bpm, out.clear]); if (tries.length > this.keep) tries.shift();
    const b = tries.map((x) => x[0]), m = middle(b), agree = b.filter((v) => Math.abs(v - m) < 4).length, clear = middle(tries.map((x) => x[1]));
    out.agree = agree; out.level = Math.max(0, Math.min(1, (clear + 3) / 9));
    // give a number only when it is clear and has held for a few readings; let go when it stays unclear
    const sure = agree >= 5 && agree / b.length >= 0.7 && clear > this.need;
    if (!count) { /* only drawing */ }
    else if (sure) { const near = b.filter((v) => Math.abs(v - m) < 4).slice(-4); const now = near.reduce((x, y) => x + y, 0) / near.length; this.bpm = this.locked ? this.bpm + (now - this.bpm) * 0.35 : now; this.locked = true; this.miss = 0; }
    else if (this.locked && (clear < 0 || agree / b.length < 0.5) && ++this.miss > 6) { this.locked = false; this.bpm = 0; }
    out.stage = this.locked ? "locked" : "searching"; out.said = this.bpm;
    return out;
  }
}
