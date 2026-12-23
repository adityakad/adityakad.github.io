/* The Braille page: a sheet, a lamp and a reader. The reader gets the picture of the sheet and nothing else. */
import { clean, decoder, layout } from "./braille-core.js";
import { emboss, photo, size } from "./braille-page.js";

const $ = (q, el = document) => el.querySelector(q), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const box = $("[data-braille]"), wall = $(".wall", box), sheet = $(".sheet", box), pic = $(".sheet__photo", box), marks = $(".sheet__marks", box), finger = $(".sheet__finger", box), lampEl = $(".lamp", box), cord = $(".cord path", box);
const out = $(".deck__text", box), say = $(".deck__say", box), input = $(".deck__write input", box), spoil = $(".deck__spoil input", box), aloud = $("[data-aloud]", box), visit = $("[data-visit]", box), hint = $("[data-hint]", box), lampSay = $("[data-lamp]");
const plots = Object.fromEntries(["flat", "dots", "grid"].map((k) => [k, $(`[data-plot="${k}"]`)]));
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, narrow = matchMedia("(max-width: 760px)");
const pc = pic.getContext("2d"), mc = marks.getContext("2d"), GAP = 28;

/* ---------- the sheet and the lamp ---------- */
let cols, rows, scale = 1, text = "read me by lamplight", held = false, touched = calm, dirty = true, seen = false, r = null, reading = false, lamp = { x: 0.16, y: 0.02 }; // lamp: 0..1 of the wall
function fit() {
  cols = narrow.matches ? 9 : 13; rows = narrow.matches ? 4 : 3;
  const s = size(cols, rows, GAP); pic.width = marks.width = Math.round(s.w * 1.05); pic.height = marks.height = Math.round(s.h + s.w * 0.1);
  sheet.style.aspectRatio = `${pic.width} / ${pic.height}`; scale = pic.width / sheet.clientWidth; dirty = true;
}
const where = () => { const w = wall.getBoundingClientRect(), s = sheet.getBoundingClientRect(); return { x: (w.left + lamp.x * w.width - s.left) * scale, y: (w.top + lamp.y * w.height - s.top) * scale, px: lamp.x * w.width, py: lamp.y * w.height, w: w.width }; };
let seed = 1;
function paint() {
  const l = where(); emboss(pc, pic.width, pic.height, { text, cols, rows, gap: GAP, lamp: l, spoil: spoil.value / 100, seed });
  lampEl.style.transform = `translate(${l.px}px, ${l.py}px) translate(-50%, -80%)`; wall.style.setProperty("--lx", `${l.px}px`); wall.style.setProperty("--ly", `${l.py}px`);
  const top = l.py - lampEl.offsetHeight * 0.78; cord.setAttribute("d", `M${l.w / 2} -10 Q${(l.w / 2 + l.px * 2) / 3} ${Math.max(0, top) * 0.35} ${l.px} ${top}`);
}

/* ---------- the reader, on its own thread ---------- */
let worker, busy = false, id = 0, plain; try { worker = new Worker(new URL("./braille-worker.js", import.meta.url), { type: "module" }); worker.onerror = () => { worker = null; busy = false; }; worker.onmessage = (e) => { busy = false; got(e.data.r); }; } catch (e) { worker = null; }
let shot = 1, spent = 0; // spent: how long the last read held up the page, so slow phones read less often
async function look() {
  if (busy) return false; busy = true; id++; const t0 = performance.now();
  const p = photo(pic, GAP), d = { id, grey: p.grey, mask: p.mask, w: p.w, h: p.h, gap: 10 }; shot = p.scale;
  spent = performance.now() - t0; if (worker) worker.postMessage(d, [d.grey.buffer, d.mask.buffer]); else { plain ??= (await import("./braille-core.js")).read; busy = false; got(plain(d.grey, d.mask, d.w, d.h, d.gap)); }
  return true;
}
const letters = () => layout(text, cols).slice(0, rows).map((l) => l.map((c) => c.ch).join("")).join(" ").trim();
function got(res) {
  r = res; const want = letters(), read = r.text; out.textContent = "";
  /* line the two up, so one extra letter doesn't make everything after it look wrong */
  const A = [...read], B = [...want], T = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1)); for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  let i = 0, j = 0, right = 0, run = "", bad = false; const flush = () => { if (run) { const s = document.createElement(bad ? "mark" : "span"); s.textContent = run; out.append(s); run = ""; } };
  while (i < A.length) { const ok = j < B.length && A[i] === B[j]; if (ok) { right += A[i] !== " "; j++; } else if (j < B.length && T[i][j + 1] >= T[i + 1][j]) { j++; continue; } if (bad === ok) { flush(); bad = !ok; } run += A[i++]; } flush();
  if (!read) out.textContent = want ? "nothing yet" : "a blank page";
  const total = want.replace(/ /g, "").length, clear = read === want;
  if (!reading) say.textContent = !want ? "Write something and it will be pressed into the paper." : clear ? (+spoil.value > 45 ? "Still right, even with a photo like this." : touched ? `All ${total} right, from the shadows alone.` : "Drag the lamp. When it hangs right over a word, its shadows vanish.") : `${right} of ${total} right. ${+spoil.value > 50 ? "Coffee looks a lot like shadow." : +spoil.value > 0 ? "Try moving the lamp." : "Right under the lamp there are no shadows to read."}`;
  store(want); const t0 = performance.now(); steps(); spent += performance.now() - t0;
}

/* ---------- a finger that reads, and buzzes on phones that can ---------- */
const spot = (c) => ({ x: c.x * shot, y: c.y * shot });
function point(c) {
  if (!c) { finger.hidden = true; return; } const p = spot(c), g = r.gap * shot;
  finger.hidden = false; Object.assign(finger.style, { left: `${p.x / pic.width * 100}%`, top: `${p.y / pic.height * 100}%`, width: `${g * 2.05 / pic.width * 100}%`, height: `${g * 3.05 / pic.height * 100}%`, rotate: `${r.angle}rad` }); $("b", finger).textContent = c.ch.trim() || (c.dots ? "#" : "");
}
let on = null;
sheet.addEventListener("pointermove", (e) => {
  if (!r || !r.cells.length || held || reading) return; const b = pic.getBoundingClientRect(), x = (e.clientX - b.left) * scale / shot, y = (e.clientY - b.top) * scale / shot;
  let best = null, d = 1e9; for (const c of r.cells) { const q = Math.hypot(c.x - x, (c.y - y) * 0.8); if (q < d) { d = q; best = c; } } point(d < r.gap * 1.9 && best.dots ? best : null);
  const under = r.spots.find((s) => Math.hypot(s.x - x, s.y - y) < r.gap * 0.5) || null; if (under && under !== on && e.pointerType === "touch" && navigator.vibrate) navigator.vibrate(14); on = under;
});
for (const k of ["pointerleave", "pointercancel"]) sheet.addEventListener(k, () => { if (!reading) point(null); });

/* ---------- reading aloud: the finger crosses the page, then the voice says what it read ---------- */
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); let turn = 0;
function voice(words) {
  if (!("speechSynthesis" in window) || !words) return Promise.resolve(false);
  return new Promise((ok) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(words); u.rate = 0.92; u.lang = "en-IN"; const v = speechSynthesis.getVoices(), pick = v.find((q) => q.lang === "en-IN") || v.find((q) => q.lang.startsWith("en")); if (pick) u.voice = pick; u.onend = () => ok(true); u.onerror = () => ok(false); speechSynthesis.speak(u); setTimeout(() => ok(true), 1500 + words.length * 160); });
}
async function readOut() {
  if (reading) { turn++; reading = false; window.speechSynthesis?.cancel(); aloud.textContent = "Read it aloud"; point(null); return; }
  touched = true; const me = ++turn; reading = true; aloud.textContent = "Stop"; while (busy) await nap(20); await look(); while (busy) await nap(20);
  const mine = r, words = r.text.replace(/\?+(?=\w|$)/g, " ").trim(); if ("speechSynthesis" in window) speechSynthesis.getVoices();
  say.textContent = words ? "Reading with one finger…" : "There's nothing here I can read.";
  mc.clearRect(0, 0, marks.width, marks.height); mc.font = `800 ${GAP * 0.95}px "Anek Latin", sans-serif`; mc.textAlign = "center"; mc.textBaseline = "middle";
  for (const c of mine.cells) { if (me !== turn) return; if (!c.dots) { await nap(50); continue; } point(c); if (c.ch) { const p = spot(c), g = mine.gap * shot * 1.98; mc.save(); mc.translate(p.x - Math.sin(mine.angle) * g, p.y + Math.cos(mine.angle) * g); mc.rotate(mine.angle); mc.lineWidth = 7; mc.lineJoin = "round"; mc.strokeStyle = "#1b1440"; mc.strokeText(c.ch, 0, 0); mc.fillStyle = c.ch === "?" ? "#ff8fb8" : "#ffc61a"; mc.fillText(c.ch, 0, 0); mc.restore(); } await nap(calm ? 40 : clamp(1900 / mine.cells.length, 55, 150)); }
  if (me !== turn) return; point(null); say.textContent = words ? `“${words}”` : "There's nothing here I can read.";
  const spoke = await voice(words); if (me !== turn) return; reading = false; aloud.textContent = "Read it aloud"; if (!spoke && words) say.textContent = `“${words}” (this browser has no voice to say it with.)`;
}
aloud.addEventListener("click", readOut);
const wipe = () => { if (reading) readOut(); mc.clearRect(0, 0, marks.width, marks.height); };

/* ---------- writing ---------- */
function write(s) { let t = clean(s).replace(/^ /, ""); while (t && layout(t, cols).length > rows) t = t.slice(0, -1); text = t; if (clean(input.value).replace(/^ /, "") !== t || input.value !== t) input.value = t; touched = true; wipe(); dirty = true; }
input.addEventListener("input", () => write(input.value)); input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
spoil.addEventListener("input", () => { wipe(); touched = true; dirty = true; });
/* six keys, pressed together like on a real Braille writer. One finger works too: tap the dots, then wait a moment. */
const keys = [...box.querySelectorAll("[data-dot]")], KEY = { f: 1, d: 2, s: 3, j: 4, k: 5, l: 6 }, down = new Set(); let chord = new Set(), late, together = false, say6 = decoder();
const show = () => keys.forEach((k) => k.classList.toggle("is-down", chord.has(k.dataset.dot)));
function commit() {
  clearTimeout(late); const d = [...chord].filter((q) => q !== "0").sort().join(""), space = chord.has("0") && !d; chord = new Set(); together = false; show(); if (!d && !space) return;
  const ch = space ? (say6(""), " ") : say6(d); hint.textContent = space ? "Space." : ch === "?" ? `${[...d].join(", ")} isn't a letter. Try again.` : ch === "" ? "Number sign: a to j are now 1 to 0." : `${[...d].join(" and ").replace(/ and (?=.* and )/g, ", ")} make${d.length > 1 ? "" : "s"} ${ch}.`; if (ch && ch !== "?") write(`${input.value}${ch}`.replace(/^ /, ""));
}
const press = (d) => { clearTimeout(late); if (down.size) together = true; down.add(d); if (chord.has(d) && !together) chord.delete(d); else chord.add(d); show(); };
const lift = (d, wait) => { if (!down.delete(d) || down.size) return; if (together || !wait || chord.has("0")) commit(); else late = setTimeout(commit, 750); };
keys.forEach((k) => { k.addEventListener("pointerdown", (e) => { e.preventDefault(); k.focus({ preventScroll: true }); if (k.hasPointerCapture?.(e.pointerId)) k.releasePointerCapture(e.pointerId); press(k.dataset.dot); }); k.addEventListener("click", (e) => { if (!e.detail) { press(k.dataset.dot); lift(k.dataset.dot, true); } }); });
for (const t of ["pointerup", "pointercancel"]) addEventListener(t, (e) => { const k = e.target.closest?.("[data-dot]"); if (k) lift(k.dataset.dot, true); else [...down].forEach((d) => lift(d, true)); });
const pad = $(".keys", box); pad.addEventListener("keydown", (e) => { const d = KEY[e.key.toLowerCase()]; if (e.ctrlKey || e.metaKey || e.altKey) return; if (d) { e.preventDefault(); if (!e.repeat) press(String(d)); } else if (e.key === "Backspace") { e.preventDefault(); write(input.value.slice(0, -1)); } else if (e.key === " " && !down.size && e.target.matches("[data-dot]")) { e.preventDefault(); if (!e.repeat) { chord = new Set("0"); commit(); } } });
pad.addEventListener("keyup", (e) => { const d = KEY[e.key.toLowerCase()]; if (d) lift(String(d), false); if (e.key === " ") e.preventDefault(); });
$("[data-back]", box).addEventListener("click", () => { say6 = decoder(); write(input.value.slice(0, -1)); });

/* ---------- moving the lamp ---------- */
function move(x, y) { lamp = { x: clamp(x, 0.03, 0.97), y: clamp(y, 0.04, 0.94) }; touched = true; dirty = true; if (!reading) mc.clearRect(0, 0, marks.width, marks.height); }
lampEl.addEventListener("pointerdown", (e) => { const w = wall.getBoundingClientRect(), dx = e.clientX - w.left - lamp.x * w.width, dy = e.clientY - w.top - lamp.y * w.height; lampEl.setPointerCapture(e.pointerId); held = true; if (reading) readOut(); point(null); const go = (q) => move((q.clientX - w.left - dx) / w.width, (q.clientY - w.top - dy) / w.height), end = () => { held = false; lampEl.removeEventListener("pointermove", go); }; lampEl.addEventListener("pointermove", go); lampEl.addEventListener("pointerup", end, { once: true }); lampEl.addEventListener("pointercancel", end, { once: true }); });
lampEl.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); move(lamp.x + d[0] * 0.04, lamp.y + d[1] * 0.06); } });

/* ---------- what the reader saw ---------- */
function prep(c) { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return [x, w, h]; }
const buf = document.createElement("canvas"), bx = buf.getContext("2d");
let shown = false; new IntersectionObserver((es) => { shown = es[es.length - 1].isIntersecting; if (!shown) return; if (r) steps(); else { paint(); look(); } }, { rootMargin: "200px" }).observe($(".steps--read") || plots.flat);
function steps() {
  if (!r?.flat || !shown) return; const { w, h, flat, map } = r, img = bx.createImageData(buf.width = w, buf.height = h);
  /* the part of the page with writing on it */
  const xs = r.spots.map((s) => s.x), ys = r.spots.map((s) => s.y), pad = 16, x0 = xs.length ? Math.max(0, Math.min(...xs) - pad) : 0, y0 = ys.length ? Math.max(0, Math.min(...ys) - pad) : 0, x1 = xs.length ? Math.min(w, Math.max(...xs) + pad) : w, y1 = ys.length ? Math.min(h, Math.max(...ys) + pad) : h;
  const view = (c, max) => { const [x, W, H] = prep(c), k = Math.min(W / (x1 - x0), H / (y1 - y0), max); x.imageSmoothingQuality = "high"; return [x, W, H, k, W / 2 - (x0 + x1) / 2 * k, H / 2 - (y0 + y1) / 2 * k]; };
  for (let i = 0; i < w * h; i++) { const v = clamp(150 + flat[i] * 230, 0, 255); img.data.set([v, v * 0.97, v * 0.93, 255], i * 4); } bx.putImageData(img, 0, 0);
  { const [x, , , k, ox, oy] = view(plots.flat, 5); x.drawImage(buf, ox, oy, w * k, h * k); }
  const top = r.spots.length ? Math.max(...r.spots.map((s) => s.v)) : 0.1; for (let i = 0; i < w * h; i++) { const v = clamp(map[i] / top, 0, 1); img.data.set([27 + v * 228, 20 + v * 178, 64 - v * 30, 255], i * 4); } bx.putImageData(img, 0, 0);
  { const [x, W, H, k, ox, oy] = view(plots.dots, 5); x.fillStyle = "#1b1440"; x.fillRect(0, 0, W, H); x.drawImage(buf, ox, oy, w * k, h * k); x.lineWidth = 2; x.strokeStyle = "#fffdf8"; for (const s of r.spots) { x.beginPath(); x.moveTo(ox + s.x * k, oy + s.y * k); x.lineTo(ox + (s.x + s.ux * 5.4) * k, oy + (s.y + s.uy * 5.4) * k); x.stroke(); } x.strokeStyle = "#ff8fb8"; for (const s of r.ignored || []) { if (r.spots.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 8)) continue; const X = ox + s.x * k, Y = oy + s.y * k, q = 4; x.beginPath(); x.moveTo(X - q, Y - q); x.lineTo(X + q, Y + q); x.moveTo(X + q, Y - q); x.lineTo(X - q, Y + q); x.stroke(); } }
  { const [x, W, H, k, ox, oy] = view(plots.grid, 5), g = r.gap * k; x.textAlign = "center"; x.textBaseline = "middle";
    for (const c of r.cells) { if (!c.dots) continue; x.save(); x.translate(ox + c.x * k, oy + c.y * k); x.rotate(r.angle); x.fillStyle = c.ch === "?" ? "#ffd9e6" : "#fff"; x.strokeStyle = c.ch === "?" ? "#e8488a" : "#cdc3de"; x.lineWidth = 1.5; x.beginPath(); x.roundRect(-g * 1.05, -g * 1.6, g * 2.1, g * 3.2, g * 0.35); x.fill(); x.stroke(); for (let d = 0; d < 6; d++) { x.beginPath(); x.arc((d > 2 ? 0.5 : -0.5) * g, (d % 3 - 1) * g, c.dots.includes(d + 1) ? g * 0.33 : g * 0.12, 0, 7); x.fillStyle = c.dots.includes(d + 1) ? "#3a2a8c" : "#c9c1d8"; x.fill(); } x.restore(); } }
  if (r.lamp && r.spots.length > 4) { const real = where(), d = Math.hypot(r.lamp.x * shot - real.x, r.lamp.y * shot - real.y) / GAP; lampSay.textContent = d < 7 ? "Trace those sides back and they meet at the lamp." : "That also gives away which way the light comes from."; }
}

/* the library on the home page spells the first word */
function store(s) { const w = s.split(" ").find((q) => /^[a-z]+$/.test(q)) || ""; visit.hidden = !w; visit.textContent = w ? `See the library say “${w.slice(0, 5)}”` : ""; }
visit.addEventListener("click", () => { try { sessionStorage.setItem("word", (letters().split(" ").find((q) => /^[a-z]+$/.test(q)) || "").slice(0, 5)); } catch (e) { /* private mode */ } });

/* ---------- run ---------- */
let stale = false, looked = 0;
function frame(t) {
  if (!seen) return; requestAnimationFrame(frame);
  if (!touched) { lamp = { x: 0.5 - Math.cos(t / 2600) * 0.38, y: 0.27 + Math.sin(t / 1700) * 0.05 }; dirty = true; }
  if (dirty) { paint(); dirty = false; stale = true; }
  if (stale && !reading && !busy && t - looked > Math.max(touched ? 110 : 300, spent * 5)) { looked = t; stale = false; look(); }
}
if (calm) lamp = { x: 0.13, y: 0.27 };
new IntersectionObserver((es) => { const was = seen; seen = es[es.length - 1].isIntersecting; if (seen && !was) requestAnimationFrame(frame); if (!seen && reading) readOut(); }, { rootMargin: "80px" }).observe(box);
const refit = () => { const was = touched; fit(); write(text); touched = was; }; new ResizeObserver(refit).observe(sheet); refit();
new ResizeObserver(() => { touched && (dirty = true); }).observe(wall);
addEventListener("pagehide", () => window.speechSynthesis?.cancel());
