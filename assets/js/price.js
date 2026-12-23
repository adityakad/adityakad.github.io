/* The price page: a skyline you can redraw, three models that build on the end of it, and a beam that settles the argument. */
import { AHEAD, suggest } from "./price-core.js";

const $ = (q, el = document) => el.querySelector(q), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const box = $("[data-price]"), sky = $(".street__sky", box), beam = $(".scale__beam canvas", box), big = $(".scale__big", box), why = $(".scale__why", box), small = $("[data-small]", box), check = $("[data-check]", box), visit = $("[data-visit]", box);
const plots = Object.fromEntries(["week", "path", "vote"].map((k) => [k, $(`[data-plot="${k}"]`)])), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rupees = (v) => `₹${Math.round(v / 10) * 10 >= 1000 ? (Math.round(v / 10) * 10).toLocaleString("en-IN") : Math.round(v / 10) * 10}`, TOP = 2000, LOW = 200, FONT = '"Anek Latin", sans-serif';
const INK = "#1c1433", WHO = [["Calendar", "#e8488a", "#a82a60"], ["Forest", "#fffdf8", "#cfc4b0"], ["Shopkeeper", "#2f8fd0", "#1d6396"]], NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/* ---------- the prices ---------- */
let N = 35, prices = [], rise = [], speed = [], hide = false, r = null, picked = -1, focused = false;
const today = 2, day = (i) => (((i - (N - 1) + today) % 7) + 7) % 7; // the last tower is a Wednesday
const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, bell = (g) => Math.sqrt(-2 * Math.log(g())) * Math.cos(6.283 * g());
const SETS = {
  weekend: (g) => (_, i) => 1520 * (day(i) >= 5 ? 0.72 : 1) * Math.exp(0.018 * bell(g)),
  slide: (g) => (_, i) => 1880 * Math.exp(-0.02 * i * 35 / N + 0.02 * bell(g)),
  wild: (g) => { let p = 1150; return () => (p = clamp(p * Math.exp(0.2 * bell(g)), 480, 1900)); },
  fresh: (g) => (_, i) => (i >= N - 6 ? 1250 * Math.exp(0.09 * bell(g)) : null),
  none: () => () => null,
};
const load = (name) => { hide = false; prices = Array.from({ length: N }, SETS[name](dice(name === "wild" ? 5 : 11))); if (rise.length !== N) { rise = Array(N).fill(0); speed = Array(N).fill(0); } think(); };

/* ---------- asking the models ---------- */
const models = [0, 1, 2].map(() => ({ h: 0, v: 0, sure: 0, share: 1 / 3, x: 0.5 })), coin = { h: 0, on: 0, spin: 0 }; let pivot = null, range = [900, 1500], queued = false;
function think() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; answer(); }); } }
function answer() {
  const seenDays = hide ? prices.slice(0, N - AHEAD) : prices; r = suggest(seenDays); check.setAttribute("aria-pressed", hide); check.textContent = hide ? "Show them last week" : "Test them on last week";
  const drawn = prices.filter(Boolean).length; check.hidden = r.kind !== "full" && !hide || prices.slice(-AHEAD).some((p) => !p) || prices.slice(0, N - AHEAD).filter(Boolean).length < 12; visit.hidden = r.kind !== "full" || hide;
  small.textContent = hide ? "With last week hidden, they said" : r.kind === "thin" ? "Too new for models, so plain statistics say" : "The three of them say";
  if (r.kind === "empty") { big.textContent = "Draw a few days first"; why.textContent = drawn ? "One or two prices isn't a history yet." : "Drag across the empty street to build some prices."; small.textContent = "Nothing to go on"; }
  else {
    const save = 1 - r.price / r.now, wait = save > 0.03;
    if (hide) { const real = Math.min(...prices.slice(-AHEAD)), off = r.fair / real - 1; big.textContent = `${rupees(r.fair)}. It hit ${rupees(real)}.`; const best = [...r.models].map((m, i) => [Math.abs(m.guess / real - 1), i]).sort((a, b) => a[0] - b[0])[0]; why.textContent = `Together they were ${Math.abs(off * 100) < 1 ? "less than 1%" : `${Math.round(Math.abs(off * 100))}%`} ${off > 0 ? "too high" : "too low"}. The closest was the ${WHO[best[1]][0].toLowerCase()}, ${best[0] < 0.005 ? "spot on" : `${Math.max(1, Math.round(best[0] * 100))}% off`}.`; }
    else { big.textContent = wait ? `Wait for ${rupees(r.price)}` : "Buy it now"; why.textContent = reason(wait, save); }
  }
  if (r.kind === "full") { const g = r.models.map((m) => m.guess), mid = (Math.min(...g) + Math.max(...g)) / 2, half = Math.max((Math.max(...g) - Math.min(...g)) * 0.68, mid * 0.07); range = [mid - half, mid + half]; }
  store(); figures(); wake();
}
function reason(wait, save) {
  if (r.kind === "thin") return `${r.days} days of prices. ${wait ? `It's been as low as ${rupees(r.low)}, so there's room to wait.` : "Today is already near its lowest."}`;
  const top = [...r.models].map((m, i) => [m.share, i]).sort((a, b) => b[0] - a[0])[0], mood = { falling: "It's falling steadily.", jumpy: "Prices are jumpy, so low guesses count for more.", rising: "It's climbing, so waiting won't help.", flat: "It barely moves.", sale: "It drops at the same time every week." }[r.models[2].mood];
  const lead = top[0] > 0.42 ? `The ${WHO[top[1]][0].toLowerCase()} is surest.` : "No one is much surer than the others.";
  return `${wait ? `That's ${Math.round(save * 100)}% under today's ${rupees(r.now)}.` : `Today's ${rupees(r.now)} is about as low as they expect this week.`} ${lead} ${r.models[2].mood === "rising" && wait ? "" : mood}`.trim();
}
function store() { if (r.kind !== "full" || hide) return; const k = prices.map((p, i) => p || prices.slice(i).find(Boolean) || r.now), past = Array.from({ length: 10 }, (_, j) => { const a = Math.round(j * N / 10), b = Math.max(a + 1, Math.round((j + 1) * N / 10)), part = k.slice(a, b); return part.reduce((s, v) => s + v, 0) / part.length; }); visit.dataset.street = JSON.stringify([...past, ...r.models.map((m) => m.guess)].map((v) => Math.round(clamp(v, 0, TOP) / TOP * 100) / 10)); }
visit.addEventListener("click", () => { try { sessionStorage.setItem("street", visit.dataset.street); } catch (e) { /* private mode */ } });

/* ---------- drawing the street ---------- */
let W = 0, H = 0, U = 10, X0 = 0, foot = 0, high = 0, wideT = 3;
function prep(c) { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); return [x, w, h]; }
function size() {
  W = sky.clientWidth; H = sky.clientHeight; const phone = W < 700, n = phone ? 28 : 35, first = n !== N || !prices.length; wideT = phone ? 4.5 : 3; N = n;
  const margin = phone ? 10 : Math.max(24, W * 0.05), units = N + 1.6 + 3 * (wideT + 0.5) + (phone ? 0.4 : 3); U = (W - margin * 2) / units; X0 = margin; foot = H - (phone ? 34 : 50); high = foot - (phone ? 74 : 92); if (first) load("weekend"); draw();
}
const y = (p) => foot - (p / TOP) * high, xOf = (i) => X0 + i * U, xM = (i) => X0 + (N + 1.6 + i * (wideT + 0.5)) * U;
function tower(c, x, w, h, face, side, o = {}) {
  if (h < 1) return; const d = Math.min(7, w * 0.2), top = foot - h;
  c.fillStyle = side; c.beginPath(); c.moveTo(x + w - d, top); c.lineTo(x + w, top + d * 0.6); c.lineTo(x + w, foot); c.lineTo(x + w - d, foot); c.fill(); c.fillStyle = face; c.fillRect(x, top, w - d, h);
  const cols = o.cols || (w > 16 ? 2 : 1), ww = (w - d) / (cols * 1.9), gap = (w - d - ww * cols) / (cols + 1), step = Math.max(9, ww * 1.75), n = Math.floor((h - 8) / step); let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < cols; i++) { const lit = o.lit === undefined ? ((j * 7 + i * 3 + Math.round(x)) % 5 !== 0) : k / (n * cols) < o.lit; k++; c.fillStyle = lit ? o.glow || "rgba(255,246,214,0.72)" : o.dark || "rgba(28,20,51,0.2)"; c.fillRect(x + gap + i * (ww + gap), foot - 7 - (j + 0.62) * step, ww, step * 0.56); }
  c.fillStyle = o.cap || "#fffdf8"; c.beginPath(); c.roundRect(x - 1.5, top - 4, w + 3, 5, 1.5); c.fill();
}
let clock = 0;
function draw() {
  const [c] = prep(sky), g = c.createLinearGradient(0, 0, 0, foot); g.addColorStop(0, "#8fd0e8"); g.addColorStop(0.62, "#ffe7b5"); g.addColorStop(1, "#ffd07a"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = "#fff3cf"; c.beginPath(); c.arc(W * 0.83, high * 0.42, Math.min(46, W * 0.07), 0, 7); c.fill();
  for (const [a, b, q, col] of [[0.3, 0.9, 0.5, "#cfd9a6"], [0.75, 1.1, 0.36, "#b9cf95"], [0.08, 0.7, 0.3, "#a9c589"]]) { c.fillStyle = col; c.beginPath(); c.ellipse(W * a, foot, W * b * 0.5, high * q, 0, Math.PI, 0); c.fill(); }
  /* price lines in the sky */
  c.font = `600 ${W < 700 ? 13 : 15}px ${FONT}`; c.textBaseline = "alphabetic"; c.lineWidth = 1.5; for (const p of [500, 1000, 1500, 2000]) { c.strokeStyle = "rgba(28,20,51,0.16)"; c.setLineDash([2, 6]); c.beginPath(); c.moveTo(0, y(p)); c.lineTo(W, y(p)); c.stroke(); c.setLineDash([]); }
  /* the road */
  c.fillStyle = "#e6cf9c"; c.fillRect(0, foot, W, 8); c.fillStyle = INK; c.fillRect(0, foot + 8, W, H); c.fillStyle = "#fffdf8"; for (let x = -10; x < W; x += 46) c.fillRect(x, foot + (H - foot + 8) / 2, 24, 3);
  /* past days */
  for (let i = 0; i < N; i++) {
    const x = xOf(i), w = U * 0.88, rest = day(i) >= 5, ghost = hide && i >= N - AHEAD;
    if (!prices[i] && rise[i] < 2) { c.strokeStyle = "rgba(28,20,51,0.35)"; c.lineWidth = 1.5; c.setLineDash([3, 3]); c.strokeRect(x + 1, foot - 14, w - 2, 13); c.setLineDash([]); continue; }
    if (ghost) { c.strokeStyle = "rgba(28,20,51,0.55)"; c.lineWidth = 1.5; c.setLineDash([4, 4]); c.fillStyle = "rgba(255,255,255,0.3)"; c.fillRect(x, foot - rise[i], w, rise[i]); c.strokeRect(x, foot - rise[i], w, rise[i]); c.setLineDash([]); continue; }
    tower(c, x, w, rise[i], rest ? "#1f8f7a" : i % 2 ? "#46b5a4" : "#2fa39a", rest ? "#12604f" : "#1f7f77", { cap: rest ? "#ffc61a" : "#fffdf8" });
    if ((focused || held) && i === picked) { c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(x - 2, foot - rise[i] - 6, w + 4, rise[i] + 6); c.fillStyle = INK; const t = `${NAMES[day(i)]} ${rupees(prices[i])}`; c.font = `700 15px ${FONT}`; const tw = c.measureText(t).width + 16, tx = clamp(x + w / 2 - tw / 2, 4, W - tw - 4), ty = Math.max(6, foot - rise[i] - 38); c.beginPath(); c.roundRect(tx, ty, tw, 25, 7); c.fill(); c.fillStyle = "#fff"; c.textAlign = "left"; c.fillText(t, tx + 8, ty + 18); }
  }
  /* what the models think */
  /* the scale goes on last, so tall towers can't hide it */
  c.font = `600 ${W < 700 ? 13 : 15}px ${FONT}`; c.textAlign = "left"; c.lineWidth = 4; c.lineJoin = "round"; c.strokeStyle = "rgba(255,250,232,0.85)"; c.fillStyle = "#4b4362"; for (const p of [500, 1000, 1500, 2000]) { c.strokeText(rupees(p), 8, y(p) - 5); c.fillText(rupees(p), 8, y(p) - 5); }
  const zone = xM(0) - U * 0.7; c.fillStyle = "rgba(28,20,51,0.07)"; c.fillRect(zone, 0, W - zone, foot); c.font = `700 ${W < 700 ? 13 : 16}px ${FONT}`; c.textAlign = "center"; c.fillStyle = INK; c.fillText("Next 7 days", (zone + W) / 2, W < 700 ? 20 : 27);
  models.forEach((m, i) => { const w = wideT * U, x = xM(i); if (m.h < 2) { c.strokeStyle = "rgba(28,20,51,0.4)"; c.lineWidth = 1.5; c.setLineDash([4, 4]); c.strokeRect(x, foot - 26, w, 25); c.setLineDash([]); return; } tower(c, x, w, m.h, WHO[i][1], WHO[i][2], { cols: W < 700 ? 3 : 4, lit: m.sure, glow: i === 1 ? "#ffc61a" : "#fff3bf", dark: "rgba(28,20,51,0.24)" }); });
  /* the guesses; the middle one steps up when there isn't room for three in a row */
  if (r?.kind === "full") { const size = W < 700 ? 13 : 19, at = models.map((m) => foot - m.h - 12); c.font = `800 ${size}px ${FONT}`; if (c.measureText("₹1,888").width + 5 > xM(1) - xM(0)) { const by = [at[0], at[2]].filter((v) => Math.abs(v - at[1]) < size); if (by.length) at[1] = Math.min(at[1], ...by) - size * 1.05; }
    models.forEach((m, i) => { if (m.h < 2) return; const w = wideT * U, x = xM(i); c.lineWidth = 4; c.lineJoin = "round"; c.strokeStyle = "rgba(255,250,232,0.9)"; const t = rupees(r.models[i].guess), ty = at[i]; c.textAlign = "center"; c.strokeText(t, x + w / 2, ty); c.fillStyle = INK; c.fillText(t, x + w / 2, ty); }); }
  /* the coin rests at the final price */
  if (coin.on > 0.02) { const cy = foot - coin.h, x1 = W < 700 ? xM(0) - U * 0.4 : xM(2) + (wideT + 1.7) * U, R = W < 700 ? 8 : Math.min(19, U * 0.95); c.globalAlpha = coin.on; c.strokeStyle = INK; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(xM(0) - U * 0.6, cy); c.lineTo(W, cy); c.stroke(); c.setLineDash([]); const s = Math.max(0.18, Math.abs(Math.cos(coin.spin))); c.fillStyle = "#c98a0a"; c.beginPath(); c.ellipse(x1 + 2, cy, R * s, R, 0, 0, 7); c.fill(); c.fillStyle = "#ffcf33"; c.beginPath(); c.ellipse(x1, cy, R * s, R, 0, 0, 7); c.fill(); if (s > 0.5) { c.fillStyle = "#8a5a00"; c.font = `800 ${R * 1.3}px ${FONT}`; c.textBaseline = "middle"; c.textAlign = "center"; c.fillText("₹", x1, cy + R * 0.12); c.textBaseline = "alphabetic"; } c.globalAlpha = 1; }
}

/* ---------- the beam: a weighted average is just where the weights balance ---------- */
let lean = 0;
function balance(dt) {
  const [c, w, h] = prep(beam); c.clearRect(0, 0, w, h); const on = r?.kind === "full", pad = 34, at = (p) => pad + clamp((p - range[0]) / (range[1] - range[0]), 0, 1) * (w - pad * 2), by = h - 62;
  if (on) { models.forEach((m, i) => { m.x = damp(m.x, at(r.models[i].guess), 7, dt); m.share = damp(m.share, r.models[i].share, 7, dt); }); const goal = models.reduce((s, m) => s + m.x * m.share, 0) / models.reduce((s, m) => s + m.share, 0); pivot = pivot === null ? goal : damp(pivot, goal, 2.6, dt); const pull = clamp((goal - pivot) / w * 2.4, -0.16, 0.16); lean = damp(lean, pull, 9, dt); } else { pivot ??= w / 2; lean = damp(lean, 0.09, 3, dt); }
  c.fillStyle = "rgba(28,20,51,0.16)"; c.beginPath(); c.ellipse(pivot, h - 24, 46, 6, 0, 0, 7); c.fill();
  c.fillStyle = INK; c.beginPath(); c.moveTo(pivot, by + 4); c.lineTo(pivot + 21, h - 24); c.lineTo(pivot - 21, h - 24); c.fill();
  c.save(); c.translate(pivot, by); c.rotate(lean); c.translate(-pivot, 0); c.fillStyle = "#8a4b1f"; c.beginPath(); c.roundRect(pad - 22, -6, w - pad * 2 + 44, 12, 6); c.fill(); c.fillStyle = "#b5692f"; c.fillRect(pad - 16, -6, w - pad * 2 + 32, 4);
  if (on) { const put = []; [...models.keys()].sort((a, b) => models[b].share - models[a].share).forEach((i) => { const m = models[i], s = 24 + Math.sqrt(m.share) * 66; let base = -6; for (const q of put) if (Math.abs(q.x - m.x) < (q.s + s) * 0.5) base = Math.min(base, q.base - q.s * 0.8); put.push({ x: m.x, s, base }); c.fillStyle = WHO[i][2]; c.beginPath(); c.moveTo(m.x - s * 0.36, base - s * 0.8); c.lineTo(m.x + s * 0.36, base - s * 0.8); c.lineTo(m.x + s * 0.5, base); c.lineTo(m.x - s * 0.5, base); c.fill(); c.fillStyle = WHO[i][1]; c.beginPath(); c.moveTo(m.x - s * 0.36, base - s * 0.8); c.lineTo(m.x + s * 0.26, base - s * 0.8); c.lineTo(m.x + s * 0.38, base); c.lineTo(m.x - s * 0.5, base); c.fill(); c.fillStyle = i === 1 ? INK : "#fff"; c.font = `800 ${clamp(s * 0.27, 13, 21)}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(`${Math.round(m.share * 100)}%`, m.x - s * 0.04, base - s * 0.38); }); }
  c.restore(); c.textBaseline = "alphabetic"; c.textAlign = "center"; c.fillStyle = INK; c.font = `800 19px ${FONT}`; if (on) c.fillText(rupees(range[0] + (pivot - pad) / (w - pad * 2) * (range[1] - range[0])), clamp(pivot, 30, w - 30), h - 3); else { c.font = `600 17px ${FONT}`; c.fillText("The beam needs ten days of prices.", w / 2, h * 0.4); }
}

/* ---------- moving ---------- */
let seen = false, going = false, last = 0, held = false, awake = 0;
const wake = () => { awake = performance.now() + 2600; if (seen && !going) { going = true; last = performance.now(); requestAnimationFrame(frame); } };
function frame(t) {
  const dt = Math.min(0.04, (t - last) / 1000); last = t; clock += dt; let still = true;
  for (let i = 0; i < N; i++) { const goal = prices[i] ? prices[i] / TOP * high : 0; if (calm) { rise[i] = goal; continue; } const stiff = clock * 26 > i ? 1 : 0; speed[i] += (goal - rise[i]) * 190 * dt * stiff; speed[i] *= Math.exp(-15 * dt); rise[i] = Math.max(0, rise[i] + speed[i] * dt); if (Math.abs(goal - rise[i]) > 0.3 || Math.abs(speed[i]) > 2) still = false; }
  models.forEach((m, i) => { const on = r?.kind === "full" && (calm || clock > 1.3 + i * 0.16), goal = on ? r.models[i].guess / TOP * high : 0; if (calm) { m.h = goal; m.sure = on ? r.models[i].sure : 0; return; } m.v += (goal - m.h) * 150 * dt; m.v *= Math.exp(-12 * dt); m.h = Math.max(0, m.h + m.v * dt); m.sure = damp(m.sure, on ? r.models[i].sure : 0, 6, dt); if (Math.abs(goal - m.h) > 0.3) still = false; });
  const has = r && r.kind !== "empty", cg = has ? clamp((r.fair ?? r.price) / TOP * high, 0, high) : 0; coin.on = damp(coin.on, has && clock > 1.6 ? 1 : 0, 6, dt); coin.h = calm ? cg : damp(coin.h, cg, 6, dt); coin.spin = calm ? 0 : clock * 2.2; if (calm) coin.on = has ? 1 : 0;
  draw(); balance(calm ? 1 : dt); if (!still) awake = Math.max(awake, t + 900);
  if (seen && (t < awake || held || !calm)) requestAnimationFrame(frame); else going = false;
}
new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); }, { rootMargin: "60px" }).observe(box);
new ResizeObserver(() => { size(); wake(); }).observe(sky); new ResizeObserver(wake).observe(beam);

/* ---------- redrawing the past ---------- */
let from = null;
function put(e) {
  const b = sky.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - X0) / U), p = clamp((foot - (e.clientY - b.top)) / high * TOP, LOW, TOP); if (i >= N + 1 && from === null) return false;
  const k = clamp(i, 0, N - 1), a = from ?? [k, p]; for (let q = Math.min(a[0], k); q <= Math.max(a[0], k); q++) prices[q] = a[0] === k ? p : lerp(a[1], p, (q - a[0]) / (k - a[0])); from = [k, p]; picked = k; if (hide && k >= N - AHEAD) hide = false; think(); return true;
}
sky.addEventListener("pointerdown", (e) => { if (e.button) return; from = null; if (!put(e)) return; held = true; sky.setPointerCapture(e.pointerId); e.preventDefault(); });
sky.addEventListener("pointermove", (e) => { if (held) put(e); });
for (const t of ["pointerup", "pointercancel"]) sky.addEventListener(t, () => { held = false; from = null; wake(); });
sky.addEventListener("focus", () => { focused = sky.matches(":focus-visible"); if (picked < 0) picked = N - 1; wake(); }); sky.addEventListener("blur", () => { focused = false; wake(); });
sky.addEventListener("keydown", (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key], u = { ArrowUp: 50, ArrowDown: -50 }[e.key]; if (!s && !u) return; e.preventDefault(); focused = true; if (s) picked = clamp(picked + s, 0, N - 1); else { prices[picked] = clamp((prices[picked] || 1000) + u, LOW, TOP); if (picked >= N - AHEAD) hide = false; think(); } wake(); });
box.querySelectorAll("[data-set]").forEach((b) => b.addEventListener("click", () => load(b.dataset.set)));
check.addEventListener("click", () => { hide = !hide; think(); });

/* ---------- how each one thinks ---------- */
const weekSay = $("[data-week]"), forestSay = $("[data-forest]"), moodSay = $("[data-mood]"), tiltSay = $("[data-tilt]");
function figures() {
  const blank = (cv, s) => { const [c, w, h] = prep(cv); c.clearRect(0, 0, w, h); c.fillStyle = "#51486b"; c.font = `600 17px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, w / 2, h / 2); };
  if (r.kind !== "full") { Object.values(plots).forEach((p) => blank(p, "Needs ten days of prices")); [weekSay, forestSay, moodSay, tiltSay].forEach((s) => { s.textContent = ""; }); return; }
  const [cal, forest, shop] = r.models;
  { const [c, w, h] = prep(plots.week), m = 26, bw = (w - m * 2) / 7, mid = h * 0.46, k = Math.max(0.06, ...cal.week.map((v) => Math.abs(v))); c.clearRect(0, 0, w, h); c.fillStyle = "#cdc3de"; c.fillRect(m, mid - 1, w - m * 2, 2); const at = (i) => cal.week[(((i - today) % 7) + 7) % 7]; NAMES.forEach((n, i) => { const v = at(i), t = v / k * h * 0.3, x = m + (i + 0.14) * bw; c.fillStyle = v < 0 ? "#0b7a4b" : "#e8488a"; c.beginPath(); c.roundRect(x, Math.min(mid, mid - t), bw * 0.72, Math.max(3, Math.abs(t)), 4); c.fill(); c.fillStyle = "#51486b"; c.font = `600 ${w < 330 ? 13 : 15}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(n, x + bw * 0.36, h - 10); }); const lowI = NAMES.map((_, i) => i).sort((a, b) => at(a) - at(b))[0]; weekSay.textContent = !cal.weekly ? "There aren't two full weeks yet, so it only has a trend." : at(lowI) < -0.05 ? `It learned that ${["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][lowI]} are cheapest, ${Math.round(-at(lowI) * 100)}% under the average day.` : "It found no real weekly pattern here."; }
  { const [c, w, h] = prep(plots.path), past = (hide ? prices.slice(0, N - AHEAD) : prices).slice(-14).filter(Boolean), all = [...past, ...forest.path], lo = Math.min(...all) * 0.94, hi = Math.max(...all) * 1.04, x = (i) => 18 + i / (all.length - 1) * (w - 36), yy = (v) => h - 22 - (v - lo) / (hi - lo) * (h - 44); c.clearRect(0, 0, w, h); c.fillStyle = "#e4dfec"; c.fillRect(x(past.length - 1), 0, w, h); c.lineJoin = c.lineCap = "round"; c.lineWidth = 4; c.strokeStyle = "#2fa39a"; c.beginPath(); past.forEach((v, i) => c[i ? "lineTo" : "moveTo"](x(i), yy(v))); c.stroke(); c.strokeStyle = "#c07c00"; c.beginPath(); c.moveTo(x(past.length - 1), yy(past[past.length - 1])); forest.path.forEach((v, i) => c.lineTo(x(past.length + i), yy(v))); c.stroke(); forest.path.forEach((v, i) => { c.fillStyle = v === forest.guess ? "#c07c00" : "#fff"; c.lineWidth = 2.5; c.beginPath(); c.arc(x(past.length + i), yy(v), v === forest.guess ? 7 : 4.5, 0, 7); c.fill(); c.stroke(); }); c.fillStyle = "#51486b"; c.font = `600 15px ${FONT}`; c.textAlign = "right"; c.textBaseline = "alphabetic"; c.fillText("its next 7 days", w - 14, 20); forestSay.textContent = forest.r2 > 0.05 ? `On days they hadn't seen, they explain ${Math.round(forest.r2 * 100)}% of the ups and downs.` : "On days they hadn't seen, they did no better than chance, so they get little say."; }
  { const [c, w, h] = prep(plots.vote), m = 20, bw = w - m * 2, rh = (h - 20) / 3; c.clearRect(0, 0, w, h); r.models.forEach((q, i) => { const yy = 12 + i * rh, base = q.sure / r.models.reduce((s, z) => s + z.weight, 0); c.fillStyle = "#fff"; c.beginPath(); c.roundRect(m, yy + 20, bw, 16, 8); c.fill(); c.fillStyle = i === 1 ? "#ffc61a" : WHO[i][1]; c.beginPath(); c.roundRect(m, yy + 20, Math.max(8, bw * q.share), 16, 8); c.fill(); if (q.share - base > 0.012) { c.fillStyle = "rgba(28,20,51,0.35)"; c.beginPath(); c.roundRect(m + bw * base, yy + 20, bw * (q.share - base), 16, 8); c.fill(); } c.fillStyle = INK; c.font = `700 15px ${FONT}`; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillText(WHO[i][0], m, yy + 13); c.textAlign = "right"; c.fillText(`${Math.round(q.share * 100)}%`, w - m, yy + 13); }); moodSay.textContent = { falling: "Right now they say it's falling, so wait.", jumpy: "Right now they say it's jumpy, so aim for its usual low.", rising: "Right now they say it's rising, so don't wait.", flat: "Right now they say it's flat." }[shop.mood]; tiltSay.textContent = r.tilt > 0.05 ? "The darker ends are extra weight for the cautious guesses." : "Each vote counts for as much as it is sure."; }
}
size();
