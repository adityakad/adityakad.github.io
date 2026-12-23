/* Braille both ways: words into dots, and a picture of dots back into words.
   read() is given grey pixels and nothing else. It never sees the words. No page code here. */
export const DOTS = { a: "1", b: "12", c: "14", d: "145", e: "15", f: "124", g: "1245", h: "125", i: "24", j: "245", k: "13", l: "123", m: "134", n: "1345", o: "135", p: "1234", q: "12345", r: "1235", s: "234", t: "2345", u: "136", v: "1236", w: "2456", x: "1346", y: "13456", z: "1356", ",": "2", ";": "23", ":": "25", ".": "256", "!": "235", "?": "236", "'": "3", "-": "36" };
export const NUMBER = "3456";
const FROM = Object.fromEntries(Object.entries(DOTS).map(([c, d]) => [d, c]));
/* the standard page: cells 2.5 dot gaps apart, lines 4 */
export const CELL = 2.5, LINE = 4;

/* ---------- words to cells ---------- */
export const clean = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9,;:.!?' -]/g, "").replace(/\s+/g, " ");
function cells(word) {
  const out = []; let num = false;
  for (const ch of word) {
    const digit = ch >= "0" && ch <= "9"; if (digit && !num) out.push({ dots: NUMBER, ch: "" }); num = digit;
    out.push({ dots: digit ? DOTS["jabcdefghi"[+ch]] : DOTS[ch], ch });
  }
  return out;
}
export function layout(text, cols) {
  const lines = [[]];
  for (const w of clean(text).trim().split(" ").filter(Boolean)) {
    let c = cells(w), last = lines[lines.length - 1];
    if (last.length && last.length + 1 + c.length > cols) lines.push(last = []); else if (last.length) last.push({ dots: "", ch: " " });
    while (c.length > cols) { last.push(...c.splice(0, cols)); lines.push(last = []); }
    last.push(...c);
  }
  return lines;
}
/* one cell at a time, remembering whether a number sign came before */
export function decoder() {
  let num = false;
  return (d) => {
    if (!d) { num = false; return " "; }
    if (d === NUMBER) { num = true; return ""; }
    const c = FROM[d]; if (!c) { num = false; return "?"; }
    if (num && c >= "a" && c <= "j") return String("abcdefghij".indexOf(c) + 1).slice(-1);
    num = false; return c;
  };
}

/* ---------- a picture to words ---------- */
function blur(src, w, h, r) {
  const sum = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += src[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), W = w + 1;
    out[y * w + x] = (sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}
const median = (a) => { const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };
const CUT = 0.38, clampTo = (v, n) => Math.max(0, Math.min(n - 1, v));
const mod = (a, n) => ((a % n) + n) % n;

/* grey: brightness of each pixel, mask: 1 where there is paper, gap: roughly how far apart two dots are, in pixels */
export function read(grey, mask, w, h, gap) {
  const n = w * h, none = { text: "", cells: [], spots: [], angle: 0, gap };
  /* 1. even out the light: compare every pixel with the paper around it */
  const R = Math.round(gap * 1.5), g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = mask[i] ? grey[i] : 0;
  const near = blur(g, w, h, R), cover = blur(mask, w, h, R), whole = blur(mask, w, h, Math.round(gap * 0.7)), flat = new Float32Array(n);
  for (let i = 0; i < n; i++) flat[i] = whole[i] > 0.999 ? g[i] / Math.max(4, near[i] / cover[i]) - 1 : 0;
  /* 2. a bump has a bright side and a dark side, whichever way the light falls. Measure exactly that. */
  const k = Math.round(gap * 0.45), kern = []; for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) { const d = Math.hypot(x, y); if (d && d <= gap * 0.45) kern.push([y * w + x, x / d, y / d]); }
  const map = new Float32Array(n), mx = new Float32Array(n), my = new Float32Array(n), inside = [];
  for (let y = k; y < h - k; y++) for (let x = k; x < w - k; x++) {
    const i = y * w + x; if (whole[i] < 0.999) continue; let a = 0, b = 0;
    for (const [o, kx, ky] of kern) { const v = flat[i + o]; a += v * kx; b += v * ky; }
    map[i] = Math.hypot(a, b) / kern.length; mx[i] = a; my[i] = b; if (i % 5 === 0) inside.push(map[i] * near[i] / cover[i]);
  }
  /* grain is the same size everywhere, so it matters more where the page is dark */
  const noise = median(inside), least = (i) => Math.max(noise * 4.4 / Math.max(4, near[i] / cover[i]), 0.012), m = Math.round(gap * 0.4), spots = [];
  for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) {
    const i = y * w + x, v = map[i]; if (v < 0.012 || v < least(i)) continue; let top = true;
    for (let dy = -m; dy <= m && top; dy++) for (let dx = -m; dx <= m; dx++) { const u = map[i + dy * w + dx]; if (u > v || (u === v && dy * w + dx < 0)) { top = false; break; } }
    if (!top) continue;
    const fx = (map[i + 1] - map[i - 1]) / (2 * (2 * v - map[i + 1] - map[i - 1]) || 1), fy = (map[i + w] - map[i - w]) / (2 * (2 * v - map[i + w] - map[i - w]) || 1);
    const len = Math.hypot(mx[i], my[i]), ux = mx[i] / len, uy = my[i] / len;
    /* the edge of a stain runs on sideways. A bump stops. */
    let runs = 0; for (const t of [-1, 1]) { let on = 1; for (const q of [0.35, 0.6, 0.85]) { const j = Math.round(y + t * ux * gap * q) * w + Math.round(x - t * uy * gap * q); on = Math.min(on, ((mx[j] * ux + my[j] * uy) / kern.length || 0) / v); } runs += on > 0.35; }
    spots.push({ x: x + fx, y: y + fy, v, ux, uy, edge: runs > 0 });
  }
  Object.assign(none, { flat, map, w, h }); if (!spots.length) return none;
  /* 3. every bump's bright side points at the lamp, so find the lamp. Stains and grain point anywhere. */
  let lamp = { s: -1 };
  for (let y = -h; y <= h * 2; y += h / 9) for (let x = -w * 0.5; x <= w * 1.5; x += w / 18) { let s = 0; for (const p of spots) { const dx = x - p.x, dy = y - p.y; s += p.v * Math.max(0, (p.ux * dx + p.uy * dy) / (Math.hypot(dx, dy) || 1)); } if (s > lamp.s) lamp = { s, x, y }; }
  const honest = spots.filter((p) => { if (p.edge) return false; const dx = lamp.x - p.x, dy = lamp.y - p.y, d = Math.hypot(dx, dy); return d < gap * 3 || (p.ux * dx + p.uy * dy) / d > 0.55; });
  /* drop specks far weaker than the dots around them */
  const strength = (x, y) => { let a = 0, b = 0; for (const s of honest) { const q = s.v / (gap * gap * 4 + (s.x - x) ** 2 + (s.y - y) ** 2) ** 2; a += q * s.v; b += q; } return a / b; };
  const real = honest.filter((s) => s.v > 0.3 * strength(s.x, s.y)); if (!real.length) return none;
  /* 4. straighten the page: dots stack up into rows when the angle is right */
  const cx = w / 2, cy = h / 2, turn = (a) => { const c = Math.cos(a), s = Math.sin(a); return real.map((p) => ({ x: (p.x - cx) * c + (p.y - cy) * s, y: (p.y - cy) * c - (p.x - cx) * s })); };
  const rows = (a) => { const mid = Math.ceil((w + h) / (gap * 0.16)), bin = new Float32Array(mid * 2 + 2); for (const p of turn(a)) { const q = p.y / (gap * 0.16) + mid, f = Math.floor(q); bin[f] += 1 - (q - f); bin[f + 1] += q - f; } let s = 0; for (const v of bin) s += v * v; return s; };
  const tries = []; for (let d = -11; d <= 11; d += 0.25) tries.push([rows(d * Math.PI / 180) * (1 - Math.abs(d) * 0.012), d * Math.PI / 180]);
  tries.sort((a, b) => b[0] - a[0]); const picks = []; for (const t of tries) if (picks.length < 4 && picks.every((p) => Math.abs(p - t[1]) > 0.012)) picks.push(t[1]);
  /* 5. lay the Braille grid over the dots */
  const fit = (v, p, period, slots) => { const N = 36; let best = [-1, 0]; for (let j = 0; j < N; j++) { const o = (j / N) * period * p; let s = 0; for (const a of v) { const q = mod(a - o, period * p); let r = 1e9; for (let c = 0; c < slots; c++) { const d = Math.abs(q - c * p); r = Math.min(r, d, period * p - d); } r /= p * 0.32; if (r < 1) s += 1 - r * r; } if (s > best[0]) best = [s, o]; } return best; };
  let grid = null;
  for (const a of picks) { const t = turn(a), xs = t.map((q) => q.x), ys = t.map((q) => q.y); for (let f = 0.94; f <= 1.0601; f += 0.005) { const p = gap * f, X = fit(xs, p, CELL, 2), Y = fit(ys, p, LINE, 3), s = X[0] + Y[0] - Math.abs(f - 1) * real.length * 0.4 - Math.abs(a) * 1.5; if (!grid || s > grid.s) grid = { s, a, p, x: X[1], y: Y[1], sx: X[0], sy: Y[0], t, xs, ys }; } }
  /* 6. six yes-or-no questions for each cell. If the grid could sit two ways, take the one that spells letters. */
  const { a, p } = grid, c = Math.cos(a), s = Math.sin(a), back = (x, y) => ({ x: x * c - y * s + cx, y: x * s + y * c + cy });
  const peak = (x, y) => { let v = 0; const r = Math.round(p * 0.2), X = Math.round(x), Y = Math.round(y); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const q = (Y + dy) * w + X + dx; if (X + dx >= 0 && X + dx < w && q >= 0 && q < n) v = Math.max(v, map[q]); } return v; };
  const off = (v, o, period, slots) => { let t = 0; for (const q of v) { const m2 = mod(q - o, period * p); let r = 1e9; for (let j = 0; j < slots; j++) { const d = Math.abs(m2 - j * p); r = Math.min(r, d, period * p - d); } r /= p * 0.32; if (r < 1) t += 1 - r * r; } return t; };
  const decode = (ox, oy) => {
    const at = grid.t.map((q) => [Math.floor((q.x - ox + 0.75 * p) / (CELL * p)), Math.floor((q.y - oy + p) / (LINE * p))]);
    let L = Infinity, Rr = -Infinity; const used = new Map(); at.forEach(([i, j]) => { L = Math.min(L, i); if (!used.has(j)) used.set(j, -Infinity); used.set(j, Math.max(used.get(j), i)); Rr = Math.max(Rr, i); });
    if (Rr - L > 60) return null;
    const out = []; let good = 0;
    [...used.keys()].sort((q, r) => q - r).forEach((j, line) => {
      const say = decoder();
      for (let i = L; i <= used.get(j); i++) {
        let dots = "", sure = 1; const mid = back(ox + (i * CELL + 0.5) * p, oy + (j * LINE + 1) * p), ref = strength(mid.x, mid.y);
        for (let d = 0; d < 6; d++) { const q = back(ox + (i * CELL + (d > 2 ? 1 : 0)) * p, oy + (j * LINE + (d % 3)) * p), v = peak(q.x, q.y) / ref, on = v > CUT && v * ref > 0.85 * least(clampTo(Math.round(q.y), h) * w + clampTo(Math.round(q.x), w)); if (on) dots += d + 1; sure = Math.min(sure, Math.abs(Math.min(1, v) - CUT) / (on ? 1 - CUT : CUT)); }
        const ch = say(dots); good += /[a-z]/.test(ch) ? 1 : ch === "?" ? -1.2 : ch === " " ? 0 : /[0-9]/.test(ch) ? 0.8 : 0.1; out.push({ dots, ch, sure, line, ...mid });
      }
    });
    return { good, out };
  };
  let best = null;
  for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1, -2, 2]) {
    if (dx && off(grid.xs, grid.x + dx * p, CELL, 2) < grid.sx * 0.94) continue; if (dy && off(grid.ys, grid.y + dy * p, LINE, 3) < grid.sy * 0.94) continue;
    const r = decode(grid.x + dx * p, grid.y + dy * p); if (r && (!best || r.good > best.good + 0.01)) best = r;
  }
  if (!best) return none;
  let text = "", line = 0; for (const q of best.out) { if (q.line !== line) { line = q.line; text += " "; } text += q.ch; }
  return { ...none, text: text.replace(/\s+/g, " ").trim(), cells: best.out, spots: real, ignored: spots.filter((q) => !real.includes(q)), lamp, angle: a, gap: p };
}
