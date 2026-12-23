/* The travel page: a departures board, three sleepy planes, and a router that wakes as few of them as it can. */
import { AGENTS, DAYS, LONG, PARTS, START, WORK, clock, route, total } from "./travel-core.js";

const $ = (q, el = document) => el.querySelector(q), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const box = $("[data-travel]"), apron = $(".gate__apron", box), board = $(".gate__board", box), you = $(".desk__you", box), reply = $(".desk__reply", box), form = $(".desk__ask", box), ask = $("input", form), facts = $(".desk__facts", box), reset = $("[data-reset]", box);
const fig = Object.fromEntries(["route", "score", "time"].map((k) => [k, $(`.fig--${k}`)])), tasteSay = $("[data-taste]"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FONT = '"Anek Latin", sans-serif', INK = "#1c1433", WHO = { flights: { name: "Flights", c: "#39c0c8", deep: "#0b7f86", secs: 2.6 }, hotels: { name: "Hotels", c: "#ffc61a", deep: "#8a5a00", secs: 2 }, planner: { name: "Planner", c: "#ff8fb8", deep: "#b02a66", secs: 1.6 } };
const rupees = (v) => `₹${v.toLocaleString("en-IN")}`, list = (a) => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/* ---------- the trip so far ---------- */
let trip = { ...START }, asked = null, got = Object.fromEntries(AGENTS.map((a) => [a, WORK[a](trip)])), busy = false, phone = false;

/* ---------- the board: every letter is a flap that has to turn to change ---------- */
let W = 0, H = 0, cw = 20, ch = 34, cols = 38, rows = [], left = 0, turning = false;
function lines() {
  const f = got.flights.pick, h = got.hotels.pick, nights = trip.days - 1, stop = f.stops ? `${f.stops} stop${f.stops > 1 ? "s" : ""}` : "nonstop", out = [];
  const pair = (a, b) => { const n = cols - b.length; return a.slice(0, n - 1).padEnd(n) + b; };
  const add = (who, label, wide, tall) => out.push({ who, label, text: (phone ? tall : [wide]).map((s) => s.toUpperCase().padEnd(cols).slice(0, cols)) });
  add("flights", "Flight", pair(`${f.code} ${DAYS[trip.leave]} ${clock(f.at)} ${stop}`, rupees(f.price * 2)), [pair(f.code, rupees(f.price * 2)), `${DAYS[trip.leave]} ${clock(f.at)} ${stop}`]);
  add("hotels", "Hotel", pair(`${h.name}, ${h.area}`, rupees(h.rate * nights)), [pair(h.name, rupees(h.rate * nights)), `${h.area}, ${nights} night${nights > 1 ? "s" : ""}`]);
  for (const d of got.planner) add("planner", `Day ${d.day}`, d.items.join(", "), [d.items[0], d.items[1] || "take it easy"]);
  add("all", "Total", pair(`${trip.days} days in ${trip.to}`, rupees(total(trip, got))), [pair(`${trip.days} days, ${trip.to}`, rupees(total(trip, got)))]); return out;
}
const REEL = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789₹,:.-&'";
/* turn the rows of one agent (or all of them) to what they should say now; returns how many changed */
function turn(who, now = performance.now()) {
  const next = lines(); let changed = 0;
  const old = rows; rows = next.map((n, i) => { const was = old.find((o) => o.label === n.label) || null, mine = !who || who.includes(n.who), keep = was && !mine; const flaps = n.text.map((s, l) => [...(keep ? was.text[l] || s : s)].map((c, k) => { const w = was?.flaps[l]?.[k], from = w ? w.to : " "; if (from === c && !(w && w.end > now)) return { to: c, end: 0 }; const steps = 3 + ((k * 7 + l * 3 + i) % 6); return { from, to: c, start: now + k * 9 + l * 60, steps, end: calm ? 0 : now + k * 9 + l * 60 + steps * 52 }; })); const text = keep ? was.text : n.text, diff = !was || was.text.join() !== text.join(); if (diff && old.length) changed++; return { ...n, text, flaps, fresh: old.length ? diff || (was?.fresh && !mine) : false, y: was?.y || 0 }; });
  if (old.length && old.length !== rows.length) size(); board.setAttribute("aria-label", `Departures board. ${rows.map((r) => `${r.label}: ${r.text.join(" ").replace(/\s+/g, " ").trim()}`).join(". ")}.`); turning = true; wake(); return changed;
}
function prep(c) { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); return [x, w, h]; }
function size() {
  const was = phone; phone = innerWidth < 760; cols = phone ? 26 : 38; if (was !== phone || !rows.length) { rows = []; turn(null); }
  W = board.clientWidth; left = phone ? 12 : 104; cw = (W - left - (phone ? 12 : 20)) / cols; ch = phone ? cw * 1.62 : Math.min(cw * 1.5, 34); let y = phone ? 12 : 18;
  rows.forEach((r) => { if (phone) y += 19; r.y = y; y += r.text.length * (ch + 3) + (phone ? 6 : r.who === "planner" ? 5 : 8); }); H = y + (phone ? 6 : 10); board.style.height = `${H}px`; paint(performance.now());
}
function flap(c, x, y, glyph, half, squash = 1) {
  const w = cw - 2, m = y + ch / 2; c.save(); c.beginPath(); if (half === "top") c.rect(x, m - ch / 2, w, ch / 2); else if (half === "low") c.rect(x, m, w, ch / 2); else c.rect(x, y, w, ch); c.clip();
  if (squash !== 1) { c.translate(0, m); c.scale(1, squash); c.translate(0, -m); }
  c.fillStyle = "#2b2342"; c.beginPath(); c.roundRect(x, y, w, ch, 3); c.fill(); c.fillStyle = "rgba(255,255,255,0.05)"; c.fillRect(x, y, w, ch / 2); if (glyph !== " ") { c.fillStyle = "#fff6dc"; c.fillText(glyph, x + w / 2, m + ch * 0.05); } c.restore();
}
function paint(t) {
  const [c, w, h] = prep(board); c.fillStyle = "#171029"; c.beginPath(); c.roundRect(0, 0, w, h, 16); c.fill(); c.textAlign = "center"; c.textBaseline = "middle"; let on = false;
  for (const r of rows) {
    const col = WHO[r.who]?.c || "#fffdf8", dozing = flying && !flying.who.includes(r.who) && r.who !== "all"; c.globalAlpha = dozing ? 0.45 : 1; c.fillStyle = col; c.textAlign = "left"; c.font = `700 ${phone ? 14 : 18}px ${FONT}`;
    if (phone) c.fillText(r.label, left, r.y - 9); else c.fillText(r.label, 34, r.y + ch / 2 + 2); if (r.fresh) { c.beginPath(); c.arc(phone ? left + c.measureText(r.label).width + 10 : 21, phone ? r.y - 10 : r.y + ch / 2, 4.5, 0, 7); c.fill(); } c.textAlign = "center"; c.font = `700 ${Math.min(ch * 0.68, cw * 1.18)}px ${FONT}`;
    r.flaps.forEach((line, l) => line.forEach((f, k) => { const x = left + k * cw, y = r.y + l * (ch + 3); if (f.end <= t) { flap(c, x, y, f.to); return; } on = true; if (t < f.start) { flap(c, x, y, f.from); return; }
      const q = (t - f.start) / 52, n = Math.floor(q), u = q - n, at = (j) => (j <= 0 ? f.from : j >= f.steps ? f.to : REEL[(REEL.indexOf(f.to) + (f.steps - j) * 7 + 1) % REEL.length]), a = at(n), b = at(n + 1); flap(c, x, y, b, "top"); flap(c, x, y, a, "low"); if (u < 0.5) flap(c, x, y, a, "top", 1 - u * 2); else flap(c, x, y, b, "low", u * 2 - 1); }));
    c.strokeStyle = "rgba(10,6,24,0.75)"; c.lineWidth = 1.2; r.flaps.forEach((_, l) => { const y = r.y + l * (ch + 3) + ch / 2; c.beginPath(); c.moveTo(left, y); c.lineTo(left + cols * cw - 2, y); c.stroke(); }); c.globalAlpha = 1;
  }
  return on;
}

/* ---------- the apron: three planes, asleep until they're needed ---------- */
let flying = null; // { who, start }
const u = (a, t) => clamp((t - flying.start) / (WHO[a].secs * 1000), 0, 1);
function plane(c, x, y, s, col, deep, tilt) {
  c.save(); c.translate(x, y); c.rotate(tilt); c.scale(s, s); c.fillStyle = col; c.beginPath(); c.moveTo(-44, -6); c.lineTo(-58, -34); c.lineTo(-44, -34); c.lineTo(-24, -8); c.fill();
  c.fillStyle = "#fffdf8"; c.beginPath(); c.moveTo(-52, -9); c.quadraticCurveTo(-20, -15, 26, -13); c.quadraticCurveTo(50, -11, 56, 0); c.quadraticCurveTo(46, 11, 20, 12); c.quadraticCurveTo(-26, 12, -52, -3); c.fill(); c.fillStyle = "#e4d9cd"; c.beginPath(); c.moveTo(55, 2); c.quadraticCurveTo(46, 11, 20, 12); c.quadraticCurveTo(-26, 12, -52, -3); c.quadraticCurveTo(0, 6, 55, 2); c.fill();
  c.fillStyle = "#2b5f86"; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(-24 + i * 9, -4, 2.3, 0, 7); c.fill(); } c.beginPath(); c.moveTo(40, -9); c.lineTo(49, -5); c.lineTo(39, -3); c.fill(); c.fillStyle = deep; c.beginPath(); c.moveTo(12, 3); c.lineTo(-22, 25); c.lineTo(-33, 25); c.lineTo(-12, 3); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(12, 2); c.lineTo(-20, 20); c.lineTo(-31, 20); c.lineTo(-12, 2); c.fill(); c.restore();
}
function yard(t) {
  const [c, w, h] = prep(apron), g = c.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, "#7cc9e6"); g.addColorStop(1, "#dff3e4"); c.fillStyle = g; c.fillRect(0, 0, w, h); const foot = phone ? 112 : 146, s = phone ? 0.62 : 0.95;
  const drift = calm ? 0 : t / 90; c.fillStyle = "rgba(255,255,255,0.85)"; for (const [x, y, r] of [[0.1, 30, 15], [0.45, 52, 11], [0.72, 24, 17]]) { const X = ((x * w + drift * (r / 14)) % (w + 160)) - 80; for (const [a, b, q] of [[0, 0, 1], [1.1, 0.25, 0.8], [-1.1, 0.3, 0.7]]) { c.beginPath(); c.arc(X + a * r, y + b * r, r * q, 0, 7); c.fill(); } }
  c.fillStyle = "#b9d3a0"; c.beginPath(); c.ellipse(w * 0.2, foot, w * 0.4, 42, 0, Math.PI, 0); c.fill(); c.fillStyle = "#a3c58d"; c.beginPath(); c.ellipse(w * 0.75, foot, w * 0.42, 30, 0, Math.PI, 0); c.fill();
  /* the control tower is the router */
  const tx = phone ? w - 34 : w - Math.max(90, w * 0.09), th = phone ? 74 : 104; c.fillStyle = "#efe6da"; c.beginPath(); c.moveTo(tx - 9, foot); c.lineTo(tx - 6, foot - th); c.lineTo(tx + 6, foot - th); c.lineTo(tx + 9, foot); c.fill(); c.fillStyle = "#0b7f86"; c.beginPath(); c.moveTo(tx - 20, foot - th - 14); c.lineTo(tx + 20, foot - th - 14); c.lineTo(tx + 13, foot - th + 3); c.lineTo(tx - 13, foot - th + 3); c.fill(); c.fillStyle = "#39c0c8"; c.fillRect(tx - 18, foot - th - 22, 36, 9); c.fillStyle = INK; c.fillRect(tx - 1, foot - th - 38, 2, 16); c.fillStyle = flying && Math.floor(t / 180) % 2 ? "#ffc61a" : "#d3213c"; c.beginPath(); c.arc(tx, foot - th - 39, 4, 0, 7); c.fill();
  c.fillStyle = "#3a3350"; c.fillRect(0, foot, w, h); c.fillStyle = "rgba(255,255,255,0.8)"; for (let x = 0; x < w; x += 54) c.fillRect(x, foot + (phone ? 25 : 34), 28, 3);
  AGENTS.forEach((a, i) => {
    const me = WHO[a], gx = phone ? w * (0.15 + i * 0.27) : w * (0.17 + i * 0.235), gy = foot - 12 * s, up = flying?.who.includes(a), k = up ? u(a, t) : 0; let x = gx, y = gy, tilt = 0;
    if (up && k > 0 && k < 1 && !calm) { if (k < 0.45) { const q = ease(k / 0.45); x = lerp(gx, w + 90, q * q * 0.4 + q * 0.6); y = gy - Math.max(0, q - 0.12) ** 1.3 * (foot + 10); tilt = -0.32 * Math.sin(Math.min(1, q * 1.5) * Math.PI * 0.5); } else { const q = ease((k - 0.45) / 0.55); x = lerp(-110, gx, q); y = lerp(-14, gy, Math.min(1, q * 1.08) ** 1.4); tilt = 0.16 * (1 - q); }
      if (k < 0.3) { c.strokeStyle = me.c; c.lineWidth = 3; c.setLineDash([3, 7]); c.lineDashOffset = -t / 14; c.beginPath(); c.moveTo(tx, foot - th - 30); c.quadraticCurveTo((tx + gx) / 2, foot - th - 70, gx, gy - 18); c.stroke(); c.setLineDash([]); } }
    c.fillStyle = "rgba(20,12,40,0.25)"; const lift = clamp((gy - y) / 90, 0, 1); if (lift < 1) { c.globalAlpha = 1 - lift; c.beginPath(); c.ellipse(x, foot + 9, 50 * s, 5 * s, 0, 0, 7); c.fill(); c.globalAlpha = 1; } plane(c, x, y, s, me.c, me.deep, tilt);
    const awake = up && k < 1; c.textBaseline = "middle"; c.font = `700 ${phone ? 14 : 17}px ${FONT}`; const label = me.name, tw = c.measureText(label).width + 18, ly = foot + (phone ? 27 : 36); c.fillStyle = awake ? me.c : "#5a5272"; c.beginPath(); c.roundRect(gx - tw / 2, ly - 12, tw, 24, 7); c.fill(); c.fillStyle = awake ? INK : "#fffdf8"; c.textAlign = "center"; c.fillText(label, gx, ly + 2);
    if (!awake) for (let z = 0; z < 3; z++) { const q = calm ? 0.3 + z * 0.25 : (t / 2600 + z / 3 + i * 0.21) % 1; c.globalAlpha = Math.sin(q * Math.PI) * 0.8; c.fillStyle = INK; c.font = `800 ${(phone ? 9 : 12) + q * 8}px ${FONT}`; c.fillText("z", gx + 34 * s + q * 16, gy - 20 * s - q * 26); c.globalAlpha = 1; }
  });
}

/* ---------- moving ---------- */
let seen = false, going = false; const wake = () => { if (seen && !going) { going = true; requestAnimationFrame(frame); } };
function frame(t) { if (!seen) { going = false; return; } yard(t); if (turning) turning = paint(t); if (calm && !turning && !flying) { going = false; return; } requestAnimationFrame(frame); }
new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; wake(); }, { rootMargin: "60px" }).observe(box);
new ResizeObserver(() => { size(); yard(performance.now()); wake(); }).observe(box);

/* ---------- a message comes in ---------- */
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function send(message) {
  if (busy || !message.trim()) return; const said = message.trim(), r = route(said, trip, asked); you.hidden = false; you.textContent = said; ask.value = ""; routeFig(said, r);
  if (r.ask) { asked = r.ask.slot; reply.textContent = `${r.ask.question} Nobody gets up until I know.`; ask.placeholder = "Answer here"; reset.hidden = false; timeFig([]); return; }
  if (!r.hits.length) { reply.textContent = asked ? "I didn't catch that. " + { leave: "Try a day, like Thursday.", to: "Try Singapore, Goa or Tokyo.", wet: "Try a day number, like 2.", cap: "Try an amount, like 45,000." }[asked] : "None of the three can help with that. Try a date, a hotel or the weather."; timeFig([]); return; }
  asked = null; ask.placeholder = "Say it your own way"; busy = true; box.classList.add("is-busy"); trip = r.trip; reset.hidden = false; know();
  const kept = AGENTS.filter((a) => !r.wake.includes(a)), nm = (a) => WHO[a].name.toLowerCase(); reply.textContent = `Waking ${r.wake.length === 3 ? "all three" : `the ${list(r.wake.map(nm))} agent${r.wake.length > 1 ? "s" : ""}`}…`; flying = { who: r.wake, start: performance.now() }; turning = true; wake(); timeFig(r.wake); let changed = 0;
  await Promise.all(r.wake.map(async (a) => { await nap(calm ? 60 : WHO[a].secs * 1000); got[a] = WORK[a](trip); changed += turn([a]); }));
  changed += turn(["all"]); flying = null; turning = true; wake(); scoreFig(); await nap(calm ? 0 : 500); busy = false; box.classList.remove("is-busy");
  const first = r.wake.length === 3 ? "That touched everything, so all three got up." : `Only ${r.wake.length === 1 ? `the ${nm(r.wake[0])} agent` : `${list(r.wake.map(nm))}`} got up. ${kept.length === 1 ? `The ${nm(kept[0])} agent` : list(kept.map(nm)).replace(/^./, (q) => q.toUpperCase())} slept through it.`;
  const miss = r.wake.includes("flights") && got.flights.missed ? " Nothing flies like that on that day, so this is the closest." : "", over = trip.cap && total(trip, got) > trip.cap ? ` This is the least I could find, and it's still over ${rupees(trip.cap)}.` : "";
  reply.textContent = `${first} ${changed ? `${changed} line${changed > 1 ? "s" : ""} changed.` : "The answer stayed the same."}${miss}${over}`;
}
form.addEventListener("submit", (e) => { e.preventDefault(); send(ask.value); });
box.querySelectorAll(".desk__tries button").forEach((b) => b.addEventListener("click", () => send(b.textContent)));
reset.addEventListener("click", () => { if (busy) return; trip = { ...START }; asked = null; AGENTS.forEach((a) => { got[a] = WORK[a](trip); }); turn(null); rows.forEach((r) => { r.fresh = false; }); you.hidden = true; reply.textContent = "Back to the first plan. What should change?"; ask.placeholder = "Say it your own way"; reset.hidden = true; know(); scoreFig(); });
function know() { const f = [`${trip.to}`, `leaving ${LONG[trip.leave]}`, `${trip.days} days`]; if (trip.nonstop) f.push("nonstop only"); if (trip.when !== "any") f.push(`${trip.when} flights`); if (trip.taste !== "balanced") f.push(`${trip.taste} flight`); if (trip.room !== "any") f.push(trip.room === "cheap" ? "cheap hotel" : "nice hotel"); if (trip.area !== "any") f.push(`hotel ${trip.area}`); if (trip.cap) f.push(`under ${rupees(trip.cap)}`); if (trip.wet.length) f.push(`rain on day ${list([...trip.wet].sort())}`); if (trip.slow) f.push("slow days"); if (trip.veg) f.push("vegetarian"); facts.replaceChildren(...f.map((s) => el("span", "", s))); }

/* ---------- how it decided ---------- */
function routeFig(said, r) {
  const p = el("p", "fig__said"), marks = [...r.hits, ...(r.ask ? [{ words: r.ask.words, who: r.ask.who, open: true }] : [])].map((h) => ({ ...h, at: said.toLowerCase().indexOf(h.words.toLowerCase()) })).filter((h) => h.at >= 0).sort((a, b) => a.at - b.at); let i = 0;
  for (const h of marks) { p.append(said.slice(i, h.at)); const m = el("mark", h.open ? "is-open" : "", said.slice(h.at, h.at + h.words.length)); p.append(m); i = h.at + h.words.length; } p.append(said.slice(i));
  const pills = el("p", "fig__pills"); AGENTS.forEach((a) => { const on = r.wake.includes(a), q = el("span", on ? "is-up" : "", `${WHO[a].name}${on ? "" : " zz"}`); q.style.setProperty("--k", WHO[a].c); pills.append(q); }); fig.route.replaceChildren(p, pills);
}
const SHADE = ["#0b7f86", "#39c0c8", "#ffc61a", "#0b7a4b"];
function scoreFig() {
  const top = got.flights.top, best = Math.max(...top.map((f) => f.score)); fig.score.replaceChildren(...top.map((f) => { const row = el("div", "fig__row"), bar = el("span", "fig__bar"); f.parts.forEach((v, i) => { const s = el("i"); s.style.width = `${v / best * 100}%`; s.style.background = SHADE[i]; bar.append(s); }); row.append(el("b", "", f.code), bar); return row; }));
  const key = el("p", "fig__key"); PARTS.forEach((n, i) => { const s = el("span", "", n); s.style.setProperty("--k", SHADE[i]); key.append(s); }); fig.score.append(key);
  tasteSay.textContent = { balanced: "Longer bars win.", cheapest: "You asked for cheap, so price earns most of them.", fastest: "You asked for fast, so time earns most of them.", greenest: "You asked for green, so carbon earns most of them." }[trip.taste];
}
function timeFig(who) {
  const max = Math.max(...AGENTS.map((a) => WHO[a].secs)); const out = AGENTS.map((a) => { const row = el("div", "fig__row"), bar = el("span", "fig__bar"), i = el("i", who.includes(a) ? "is-run" : ""); i.style.width = who.includes(a) ? `${WHO[a].secs / max * 100}%` : "0"; i.style.background = WHO[a].c; i.style.animationDuration = `${WHO[a].secs}s`; bar.append(i); row.append(el("b", "", WHO[a].name), bar); return row; });
  const slow = Math.max(0, ...who.map((a) => WHO[a].secs)), sum = who.reduce((s, a) => s + WHO[a].secs, 0); out.push(el("p", "fig__key", who.length > 1 ? `${slow} s together. One by one it would be ${sum.toFixed(1)} s.` : who.length ? `${slow} s. The other two cost nothing.` : "Nobody is running.")); fig.time.replaceChildren(...out);
}
know(); scoreFig(); timeFig(["flights", "hotels", "planner"]); routeFig("3 days in Singapore, leaving Friday", { hits: [{ words: "3 days" }, { words: "Singapore" }, { words: "leaving Friday" }], wake: AGENTS });
size();
