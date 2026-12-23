/* Three ways of guessing next week's lowest price, and one way of settling it.
   prices: one number per day, oldest first, null for days with no price. No page code here. */
export const AHEAD = 7;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, f = Math.floor(i); return s[f] + (s[Math.min(s.length - 1, f + 1)] - s[f]) * (i - f); };
/* the same drawing always gets the same answer */
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* least squares with a penalty per column */
function solve(X, y, pen) {
  const n = X[0].length, A = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n + 1); for (let k = 0; k < X.length; k++) { for (let j = 0; j < n; j++) r[j] += X[k][i] * X[k][j]; r[n] += X[k][i] * y[k]; } r[i] += pen[i]; return r; });
  for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; const d = A[i][i] || 1e-9; for (let j = i; j <= n; j++) A[i][j] /= d; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i]; if (f) for (let j = i; j <= n; j++) A[r][j] -= f * A[i][j]; } }
  return A.map((r) => r[n]);
}

/* 1. The calendar model: a bending trend times a weekly wave, in the style of Prophet. Sure when its range is narrow. */
function season(days, end) {
  const pts = days.filter((d) => d.p), first = pts[0].t, len = end - first, weekly = pts.length >= 14, bends = [0.25, 0.45, 0.62, 0.78].map((q) => first + q * len);
  const row = (t) => { const w = 2 * Math.PI * t / 7; return [1, (t - end) / 30, ...bends.map((b) => Math.max(0, t - b) / 30), ...(weekly ? [Math.sin(w), Math.cos(w), Math.sin(2 * w), Math.cos(2 * w), Math.sin(3 * w), Math.cos(3 * w)] : [])]; };
  const X = pts.map((d) => row(d.t)), y = pts.map((d) => Math.log(d.p)), noise = Math.max(0.004, sd(y) ** 2), pen = X[0].map((_, i) => i === 0 ? 1e-6 : i === 1 ? 0.02 : i < 6 ? 0.25 : 0.4 * Math.min(1, noise * 20));
  const b = solve(X, y, pen), at = (t) => row(t).reduce((s, v, i) => s + v * b[i], 0), left = pts.map((d, i) => y[i] - at(d.t)), spread = Math.sqrt(left.reduce((s, v) => s + v * v, 0) / Math.max(2, pts.length - (weekly ? 7 : 3)));
  const path = []; let wide = 0; for (let h = 1; h <= AHEAD; h++) { const m = at(end + h), s = 1.28 * spread * Math.sqrt(1 + h / 10); wide += 2 * s / AHEAD; path.push(Math.exp(m)); }
  /* what it learned about the week: how far each day sits from the average, counting on from the last day */
  const wave = Array.from({ length: 7 }, (_, h) => (weekly ? row(end + h).slice(6).reduce((s, v, i) => s + v * b[i + 6], 0) : 0));
  return { path, guess: Math.min(...path), sure: clamp(1.02 - wide * 2.1, 0.08, 0.95), wide, weekly, week: wave };
}

/* 2. The forest: small decision trees that each learned what tends to happen the day after a day like today. Scored on days each tree never saw. */
function grow(rows, ids, depth, rnd) {
  const m = mean(ids.map((i) => rows[i].y)); if (depth === 0 || ids.length < 6) return { v: m };
  let best = null; const F = rows[0].x.length; for (let k = 0; k < 3; k++) { const f = Math.floor(rnd() * F); for (let q = 0; q < 6; q++) { const cut = rows[ids[Math.floor(rnd() * ids.length)]].x[f], L = [], R = []; for (const i of ids) (rows[i].x[f] <= cut ? L : R).push(i); if (L.length < 2 || R.length < 2) continue; const ml = mean(L.map((i) => rows[i].y)), mr = mean(R.map((i) => rows[i].y)), gain = L.length * (ml - m) ** 2 + R.length * (mr - m) ** 2; if (!best || gain > best.gain) best = { gain, f, cut, L, R }; } }
  return best ? { f: best.f, cut: best.cut, l: grow(rows, best.L, depth - 1, rnd), r: grow(rows, best.R, depth - 1, rnd) } : { v: m };
}
const drop = (n, x) => { while (n.f !== undefined) n = x[n.f] <= n.cut ? n.l : n.r; return n.v; };
function forest(full, end) {
  const feel = (p, t) => { const i = p.length - 1, wk = p.slice(-7), top = Math.max(...p); return [p[i] / top, p[i] / mean(wk) - 1, p[i] / p[Math.max(0, i - 1)] - 1, p[i] / p[Math.max(0, i - 6)] - 1, sd(wk) / mean(wk), ((t % 7) + 7) % 7]; };
  const rows = []; for (let i = 6; i < full.length - 1; i++) rows.push({ x: feel(full.slice(0, i + 1), end - (full.length - 1) + i), y: Math.log(full[i + 1] / full[i]) });
  const rnd = dice(41), trees = [], seen = rows.map(() => [0, 0]); for (let k = 0; k < 40; k++) { const ids = rows.map(() => Math.floor(rnd() * rows.length)), tree = grow(rows, ids, 4, rnd), used = new Set(ids); trees.push(tree); rows.forEach((r, i) => { if (!used.has(i)) { seen[i][0] += drop(tree, r.x); seen[i][1]++; } }); }
  const p = [...full], path = []; for (let h = 1; h <= AHEAD; h++) { const x = feel(p, end + h - 1), step = mean(trees.map((t) => drop(t, x))); p.push(p[p.length - 1] * Math.exp(step)); path.push(p[p.length - 1]); }
  const ok = rows.map((r, i) => [r.y, seen[i]]).filter(([, s]) => s[1]), my = mean(ok.map(([y]) => y)), tot = ok.reduce((s, [y]) => s + (y - my) ** 2, 0), err = ok.reduce((s, [y, q]) => s + (y - q[0] / q[1]) ** 2, 0), calm = Math.sqrt(err / ok.length), r2 = tot < 1e-7 ? 0.9 : 1 - err / tot;
  return { path, guess: Math.min(...path), sure: clamp(calm < 0.004 ? 0.85 : 0.18 + 0.75 * Math.max(0, r2), 0.08, 0.95), r2 };
}

/* How restless the steps are once the same rise or dip every week is taken out, so a regular weekend sale doesn't count as jumpy. */
function restless(steps) {
  if (steps.length < 21) return sd(steps); const usual = Array.from({ length: 7 }, (_, d) => mean(steps.filter((_, i) => i % 7 === d)));
  return sd(steps.map((v, i) => v - usual[i % 7])) * Math.sqrt(steps.length / (steps.length - 7));
}

/* 3. The shopkeeper: no learning, just rules about how the market is behaving. */
function rules(full) {
  const n = full.length, now = full[n - 1], steps = full.slice(1).map((v, i) => Math.log(v / full[i])), swing = sd(steps), jumpy = Math.min(swing, restless(steps)), wk = mean(full.slice(-7)), was = mean(full.slice(-21, -7)), drift = Math.log(wk / was), tail = full.slice(-14), line = solve(tail.map((_, i) => [1, i]), tail.map(Math.log), [0, 0])[1], firm = Math.abs(line) / (swing + 0.004);
  const go = (mood, guess, sure) => ({ mood, guess: Math.min(now, guess), sure, path: Array(AHEAD).fill(Math.min(now, guess)), jumpy, drift });
  if (line < -0.004 && firm > 0.28) return go("falling", now * Math.exp(line * 5), 0.85);
  if (swing > 0.055 && jumpy < swing * 0.6) return go("sale", quantile(full.slice(-14), 0.12), 0.75);
  if (jumpy > 0.055) return go("jumpy", quantile(full.slice(-28), 0.18), 0.4);
  if (line > 0.004 && firm > 0.28) return go("rising", now, 0.7);
  return go("flat", quantile(full.slice(-14), 0.15), 0.65);
}

/* days with no price are filled in from their neighbours for the two models that need a full run */
function fill(prices) { const known = prices.map((p, i) => [i, p]).filter(([, p]) => p); return prices.slice(known[0][0], known[known.length - 1][0] + 1).map((p, k) => { if (p) return p; const i = k + known[0][0], b = known.findIndex(([j]) => j > i), [x0, y0] = known[b - 1], [x1, y1] = known[b]; return y0 + (y1 - y0) * (i - x0) / (x1 - x0); }); }

export function suggest(prices) {
  const known = prices.filter(Boolean); if (known.length < 3) return { kind: "empty", days: known.length };
  let last = prices.length - 1; while (!prices[last]) last--; const now = prices[last], days = prices.map((p, t) => ({ t, p })).filter((d) => d.p), full = fill(prices);
  if (full.length < 10) { /* too little history for models: lean on simple statistics */
    const low = Math.min(...known), mid = quantile(known, 0.5), jumpy = sd(known) / mean(known), price = low * 0.5 + mid * 0.2 + mean(known) * 0.1 + quantile(known, 0.25) * 0.2; return { kind: "thin", days: full.length, now, price: Math.min(now, price), low, mid, jumpy, models: [] };
  }
  const models = [{ name: "calendar", ...season(days, last) }, { name: "forest", ...forest(full, last) }, { name: "shopkeeper", ...rules(full) }], jumpy = models[2].jumpy, floor = Math.min(...known) * 0.7; models.forEach((m) => { m.guess = clamp(m.guess, floor, Math.max(...known) * 1.15); });
  /* sure models weigh more. In a jumpy market, cautious (lower) guesses weigh more too. */
  const lo = Math.min(...models.map((m) => m.guess)), hi = Math.max(...models.map((m) => m.guess)), tilt = clamp((jumpy - 0.03) * 9, 0, 0.8); models.forEach((m) => { m.weight = m.sure * (1 + (hi > lo ? tilt * (hi - m.guess) / (hi - lo) : 0)); });
  const all = models.reduce((s, m) => s + m.weight, 0); models.forEach((m) => { m.share = m.weight / all; }); const price = models.reduce((s, m) => s + m.share * m.guess, 0);
  return { kind: "full", days: full.length, now, price: Math.min(price, now * 1.02), fair: price, models, jumpy, tilt, low: Math.min(...known), mid: quantile(known, 0.5) };
}
