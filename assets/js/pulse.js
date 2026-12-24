/* The heart-rate page: camera (or the driver's drawn face) in, pulse out.
   Every frame stays in this page. Nothing is saved, and nothing is sent. */
import { led } from "./led.js";
import { Reader } from "./pulse-core.js";

const $ = (q, el = document) => el.querySelector(q);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cab = $("[data-pulse]"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const video = $(".mirror__video", cab), face = $(".mirror__face", cab), blush = $(".mirror__blush", cab), oval = $(".mirror__oval", cab), board = $(".cab__board", cab), heart = $(".cab__heart", cab);
const say = $(".dash__say", cab), num = $("[data-bpm]", cab), flag = $(".meter__flag", cab), bars = [...cab.querySelectorAll(".bars i")], dial = $(".dash__dial", cab), knob = $("input", dial);
const btn = Object.fromEntries(["camera", "practice", "stop", "blush", "visit"].map((k) => [k, $(`[data-${k}]`, cab)]));
const plots = Object.fromEntries(["skin", "wave", "rhythm"].map((k) => [k, $(`[data-plot="${k}"]`)])), peak = $("[data-peak]");
led(num, "---");

/* ---------- the driver: a drawn face that really does change colour with a pulse ---------- */
const FW = 320, FH = 240, fctx = face.getContext("2d", { willReadFrequently: true });
const sheet = () => { const c = document.createElement("canvas"); c.width = FW; c.height = FH; return c; };
function draw(c, skinOnly) {
  const skin = "#a9714c", e = (x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
  if (!skinOnly) {
    c.fillStyle = "#7d2433"; c.fillRect(-20, -20, FW + 40, FH + 40); c.fillStyle = "#8f2d3e"; for (let i = 0; i < 8; i++) c.fillRect(-6 + i * 44, 120, 38, 160);
    c.fillStyle = "#f0a27a"; c.beginPath(); c.roundRect(38, 14, 244, 88, 22); c.fill(); c.fillStyle = "#c9657c"; c.fillRect(48, 62, 40, 40); c.fillRect(236, 50, 34, 52); c.fillStyle = "#e58a70"; c.fillRect(92, 74, 22, 28); c.fillRect(206, 68, 26, 34);
    c.fillStyle = "#b99a5b"; c.beginPath(); c.moveTo(52, 260); c.quadraticCurveTo(62, 196, 122, 188); c.lineTo(198, 188); c.quadraticCurveTo(258, 196, 268, 260); c.fill();
  }
  e(104, 122, 9, 15, skin); e(216, 122, 9, 15, skin); c.fillStyle = skin; c.fillRect(136, 170, 48, 34);
  c.beginPath(); c.moveTo(104, 96); c.bezierCurveTo(100, 20, 220, 20, 216, 96); c.bezierCurveTo(218, 160, 196, 198, 160, 200); c.bezierCurveTo(124, 198, 102, 160, 104, 96); c.fill();
  if (skinOnly) return;
  c.fillStyle = "#96785e"; c.beginPath(); c.moveTo(128, 188); c.lineTo(160, 214); c.lineTo(192, 188); c.lineTo(204, 200); c.lineTo(172, 240); c.lineTo(160, 222); c.lineTo(148, 240); c.lineTo(116, 200); c.fill();
}
function features(c, blink) {
  c.fillStyle = "#1c1433"; c.beginPath(); c.moveTo(98, 104); c.bezierCurveTo(88, 8, 232, 8, 222, 104); c.bezierCurveTo(214, 76, 206, 66, 190, 62); c.bezierCurveTo(166, 72, 132, 70, 116, 66); c.bezierCurveTo(106, 76, 104, 88, 98, 104); c.fill();
  c.lineCap = "round"; c.strokeStyle = "#1c1433"; c.lineWidth = 6; c.beginPath(); c.moveTo(124, 94); c.quadraticCurveTo(136, 87, 147, 93); c.moveTo(173, 93); c.quadraticCurveTo(184, 87, 196, 94); c.stroke();
  if (blink) { c.lineWidth = 3.5; c.beginPath(); c.moveTo(128, 110); c.quadraticCurveTo(136, 114, 144, 110); c.moveTo(176, 110); c.quadraticCurveTo(184, 114, 192, 110); c.stroke(); }
  else for (const x of [136, 184]) { c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x, 109, 9, 7.5, 0, 0, 7); c.fill(); c.fillStyle = "#1c1433"; c.beginPath(); c.arc(x, 109, 5, 0, 7); c.fill(); c.fillStyle = "#fff"; c.fillRect(x + 1, 105.500, 2.5, 2.5); }
  c.strokeStyle = "#7c4c31"; c.lineWidth = 3.5; c.beginPath(); c.moveTo(160, 112); c.lineTo(154, 135); c.quadraticCurveTo(160, 140, 167, 136); c.stroke();
  c.fillStyle = "#1c1433"; c.beginPath(); c.moveTo(160, 147); c.bezierCurveTo(146, 140, 134, 150, 124, 146); c.bezierCurveTo(132, 164, 152, 160, 160, 154); c.bezierCurveTo(168, 160, 188, 164, 196, 146); c.bezierCurveTo(186, 150, 174, 140, 160, 147); c.fill();
  c.strokeStyle = "#7a3a30"; c.lineWidth = 4; c.beginPath(); c.moveTo(146, 170); c.quadraticCurveTo(160, 180, 175, 169); c.stroke();
}
const grain = new Float32Array(65536).map(() => (Math.random() + Math.random() + Math.random() - 1.5) * 5.2);
const base = sheet(), only = sheet(), stencil = sheet(); draw(base.getContext("2d")); draw(only.getContext("2d"), true);
const sctx = stencil.getContext("2d", { willReadFrequently: true });
let driverPhase = 0, driverAt = 0;
const throb = (x) => { x -= Math.floor(x); return Math.exp(-((x - 0.25) ** 2) / 0.012) + 0.45 * Math.exp(-((x - 0.55) ** 2) / 0.02) - 0.35; };
function driver(t, still) {
  const dt = clamp(t - driverAt, 0, 2); driverAt = t; driverPhase += (dt * +knob.value) / 60;
  const ox = still ? 0 : Math.sin(t * 0.9) * 2.4 + Math.sin(t * 2.3), oy = still ? 0 : Math.sin(t * 1.3) * 1.6, light = still ? 1 : 1 + 0.02 * Math.sin(t * 0.7) + 0.008 * Math.sin(t * 2.9);
  fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.drawImage(base, 0, 0); fctx.setTransform(1, 0, 0, 1, ox, oy); fctx.drawImage(only, 0, 0); features(fctx, !still && t % 4.3 < 0.14); fctx.setTransform(1, 0, 0, 1, 0, 0);
  if (still) return;
  sctx.clearRect(0, 0, FW, FH); sctx.setTransform(1, 0, 0, 1, ox, oy); sctx.drawImage(only, 0, 0); sctx.setTransform(1, 0, 0, 1, 0, 0);
  const im = fctx.getImageData(0, 0, FW, FH), d = im.data, m = sctx.getImageData(0, 0, FW, FH).data, p = 0.008 * throb(driverPhase), g = (Math.random() * 65536) | 0;
  // about 1% with each beat: strongest in green, weakest in red, as in real skin
  const kr = light * (1 + 0.42 * p), kg = light * (1 + p), kb = light * (1 + 0.62 * p);
  for (let i = 0, j = g; i < d.length; i += 4, j++) { const s = m[i + 3] > 128; d[i] = d[i] * (s ? kr : light) + grain[j & 65535]; d[i + 1] = d[i + 1] * (s ? kg : light) + grain[(j + 21001) & 65535]; d[i + 2] = d[i + 2] * (s ? kb : light) + grain[(j + 43003) & 65535]; }
  fctx.putImageData(im, 0, 0);
}
driver(0, true);

/* ---------- finding skin: learn its colour from the middle of the oval, then average every pixel like it.
   Five patches, each with its own average: two of forehead, two of cheek, one of chin. A hand, a shadow or a
   smile then only spoils one of them ---------- */
const W = 240, H = 180, eye = document.createElement("canvas"); eye.width = W; eye.height = H;
const ectx = eye.getContext("2d", { willReadFrequently: true }), bctx = blush.getContext("2d"), tint = bctx.createImageData(W, H);
for (let i = 0; i < tint.data.length; i += 4) { tint.data[i] = 255; tint.data[i + 1] = 24; tint.data[i + 2] = 48; }
let spot, seen;
const mid = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
function look(source, sw, sh) {
  // same crop the mirror shows
  const k = Math.max(W / sw, H / sh), cw = W / k, ch = H / k; ectx.imageSmoothingQuality = "medium"; ectx.drawImage(source, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  const d = ectx.getImageData(0, 0, W, H).data, rx = W * 0.181, ry = H * 0.333;
  if (!spot) spot = { x: W / 2, y: H * 0.49, n: 0 };
  if (spot.n % 10 === 0) {
    const y = [], u = [], v = [];
    for (let j = -0.35; j <= 0.36; j += 0.07) for (let i = -0.45; i <= 0.46; i += 0.09) { const o = (Math.round(spot.y + j * ry) * W + Math.round(spot.x + i * rx)) * 4, l = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2] + 1; y.push(l); u.push((d[o] - l) / l); v.push((d[o + 2] - l) / l); }
    const n = [mid(y), mid(u), mid(v)]; spot.c = spot.c ? spot.c.map((a, i) => a + (n[i] - a) * 0.25) : n;
  }
  const [ly, lu, lv] = spot.c, t = tint.data, paint = spot.n++ % 3 === 0, five = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]); let sum = 0, sx = 0, sy = 0, sw2 = 0, area = 0;
  if (paint) for (let i = 3; i < t.length; i += 4) t[i] = 0;
  const y0 = Math.max(0, Math.floor(spot.y - ry * 1.3)), y1 = Math.min(H - 1, Math.ceil(spot.y + ry * 1.3)), x0 = Math.max(0, Math.floor(spot.x - rx * 1.3)), x1 = Math.min(W - 1, Math.ceil(spot.x + rx * 1.3));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const e = ((x - spot.x) / rx) ** 2 + ((y - spot.y) / ry) ** 2; if (e > 1.69) continue;
    const o = (y * W + x) * 4, r = d[o], g = d[o + 1], b = d[o + 2], l = 0.299 * r + 0.587 * g + 0.114 * b + 1; if (e < 1) area++;
    const up = (y - spot.y) / ry, right = x > spot.x ? 1 : 0, patch = five[up > 0.45 ? 4 : (up < -0.2 ? 0 : 2) + right]; if (e < 1) patch[4]++;
    if (r > 251 || g > 251 || l < ly * 0.45 || l > ly * 1.8) continue;
    const q = (((r - l) / l - lu) / 0.12) ** 2 + (((b - l) / l - lv) / 0.15) ** 2; if (q > 2.2) continue;
    const w = q < 1 ? 1 : (2.2 - q) / 1.2; sx += x * w; sy += y * w; sw2 += w; if (paint) t[o + 3] = 255 * w * clamp((1.69 - e) / 0.7, 0, 1);
    if (e < 1) { const c = w * Math.min(1, (1 - e) * 5); patch[0] += r * c; patch[1] += g * c; patch[2] += b * c; patch[3] += c; sum += c; }
  }
  if (paint) bctx.putImageData(tint, 0, 0);
  if (sw2 > 200) { spot.x = clamp(spot.x + (sx / sw2 - spot.x) * 0.05, W * 0.34, W * 0.66); spot.y = clamp(spot.y + (sy / sw2 - spot.y) * 0.05, H * 0.36, H * 0.62); }
  oval.style.transform = `translate(${((spot.x / W - 0.5) * 100).toFixed(2)}%, ${((spot.y / H - 0.49) * 100).toFixed(2)}%)`;
  return { ok: sum / area > 0.42 && ly > 28, dark: ly <= 45, patches: five.map(([r, g, b, s, all]) => (s > 0.35 * all && s > 40 ? [r / s, g / s, b / s] : null)), place: sw2 ? [sx / sw2 / (2 * rx), sy / sw2 / (2 * rx)] : [0, 0] };
}

/* ---------- running it ---------- */
const reader = new Reader();
let pace = 0.25, told = 0, mode = "", stream = null, frame = 0, offset = 0, out = null, readAt = 0, phase = 0, before = 0, lost = 0, stage = "", steadyFor = 0, showBlush = !calm, session = 0;
const tell = (t) => { if (say.textContent !== t) say.textContent = t; };
function sample(source, w, h, t) {
  seen = look(source, w, h); if (seen.ok) { reader.push(t, seen.patches, seen.place); lost = 0; } else if (++lost === 20) reader.reset();
}
function onVideo(now, meta) {
  if (mode !== "camera") return;
  const t = meta ? (meta.captureTime || now) / 1000 : performance.now() / 1000;
  if (video.videoWidth) { offset = performance.now() / 1000 - t; sample(video, video.videoWidth, video.videoHeight, t); }
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onVideo);
}
let last = -1;
function tick(ms) {
  frame = requestAnimationFrame(tick);
  const t = ms / 1000, dt = clamp(t - before, 0, 0.1); before = t;
  if (mode === "practice" && t - driverAt > 0.03) { driver(t); offset = 0; sample(face, FW, FH, t); }
  if (mode === "camera" && !video.requestVideoFrameCallback && video.currentTime !== last) { last = video.currentTime; onVideo(ms); }
  // four readings a second, or fewer on a slow phone, so the page stays smooth
  if (mode && t - readAt > pace) { readAt = t; const from = performance.now(); out = reader.read(); pace = clamp((performance.now() - from) * 0.012, 0.25, 0.5); sync(t); talk(); plot(); }
  // the beat runs on smoothly between readings
  const bpm = mode && reader.locked ? reader.bpm : 0; phase += (dt * (bpm || (mode ? 0 : 72))) / 60;
  const b = bpm || !mode ? Math.max(0, throb(phase + 0.25)) : 0;
  if (!calm) heart.style.transform = `scale(${(1 + b * 0.13).toFixed(3)})`;
  blush.style.opacity = mode && showBlush && bpm ? (b * 0.62).toFixed(3) : 0;
  wall(t);
}
/* line the beat up with the measured wave */
function sync(t) {
  if (!reader.locked || !out.wave) return;
  const f = reader.bpm / 60, n = out.wave.length, from = Math.max(0, n - 150); let c = 0, s = 0;
  for (let i = from; i < n - 8; i++) { const a = (2 * Math.PI * f * (i - n + 1)) / out.fs; c += out.wave[i] * Math.cos(a); s += out.wave[i] * Math.sin(a); }
  const now = Math.atan2(-s, c) / (2 * Math.PI) + f * (t - offset - out.end); let gap = now - phase; gap -= Math.round(gap); phase += gap * (steadyFor < 2 ? 1 : 0.3);
}
function talk() {
  const s = !seen || !seen.ok ? "lost" : out.stage; steadyFor = s === "locked" ? steadyFor + 1 : 0;
  oval.classList.toggle("is-on", !!seen && seen.ok); const lit = s === "locked" || s === "searching" ? Math.max(1, Math.round((out.level || 0) * 5)) : 0; bars.forEach((el, i) => el.classList.toggle("is-on", i < lit));
  const n = reader.locked && s === "locked" ? String(Math.round(reader.bpm)).padStart(3, " ") : "---"; led(num, n);
  cab.dataset.stage = s; if (s !== stage) { stage = s; flag.textContent = { lost: "Waiting", gathering: "Reading", searching: "Reading", locked: "Got it" }[s]; }
  if (s === "lost") tell(seen && seen.dark ? "It's too dark to see your skin. Face a window or a lamp." : "Put your face in the oval, about an arm's length away.");
  else if (s === "gathering") { const left = Math.ceil((reader.first - out.have) / 2) * 2; tell(left > 0 ? `Hold still. About ${left} more seconds.` : "Hold still."); }
  else if (s === "searching") tell(out.have > 13 ? "No clear beat yet. Keep still and put more light on the face. I won't guess." : "Checking that the beat is steady.");
  else if (steadyFor === 1 || (steadyFor % 8 === 1 && Math.abs(reader.bpm - told) > 1.4)) { const v = told = Math.round(reader.bpm); tell(mode === "practice" ? `The code says ${v}. The driver's real pulse is ${knob.value}.` : `Your heart is beating about ${v} times a minute.`); }
  if (s === "locked") { btn.visit.hidden = false; try { sessionStorage.setItem("pulse", Math.round(reader.bpm)); } catch (e) { /* private mode */ } }
}
function reset() { reader.reset(); spot = null; seen = null; out = null; steadyFor = 0; stage = ""; lost = 0; readAt = 0; btn.visit.hidden = true; led(num, "---"); bars.forEach((el) => el.classList.remove("is-on")); }
function show(m) {
  mode = m; reset(); cab.dataset.mode = m; cab.dataset.stage = ""; video.hidden = m !== "camera"; face.hidden = m === "camera"; oval.style.transform = ""; oval.classList.remove("is-on");
  btn.camera.hidden = m === "camera"; btn.practice.hidden = !!m; btn.stop.hidden = !m; btn.blush.hidden = !m || calm; dial.hidden = m !== "practice"; btn.camera.classList.toggle("btn--sun", !m); btn.camera.classList.toggle("btn--glass", !!m);
  flag.textContent = m ? "Reading" : "For hire"; if (!m) driver(0, true);
}
function halt(words) { session++; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; show(""); tell(words || "Stopped. The camera is off."); }
const into = () => { const r = cab.getBoundingClientRect(), nav = 76; if (r.top < nav || r.bottom > innerHeight) scrollBy({ top: Math.min(r.top - nav, Math.max(0, r.bottom - innerHeight)) || r.top - nav, behavior: calm ? "auto" : "smooth" }); };
btn.camera.addEventListener("click", async () => {
  const mine = ++session;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return tell("This browser can't open a camera here. Try reading the driver instead.");
  tell("Your browser will ask to use the camera."); btn.camera.disabled = true;
  try {
    const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    if (mine !== session) return got.getTracks().forEach((t) => t.stop());
    stream = got; video.srcObject = stream; await video.play(); show("camera");
    stream.getVideoTracks()[0].addEventListener("ended", () => mode === "camera" && halt("The camera was switched off."));
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onVideo);
    into();
  } catch (e) {
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    tell({ NotAllowedError: "The camera is blocked. Allow it from your browser's address bar, or read the driver instead.", NotFoundError: "I can't find a camera on this device. Try reading the driver instead.", NotReadableError: "Another app is using the camera. Close it and try again." }[e.name] || "The camera didn't start. Try again, or read the driver instead.");
  } finally { btn.camera.disabled = false; }
});
btn.practice.addEventListener("click", () => { session++; if (stream) halt(); show("practice"); into(); tell("The driver blushes about 1% with every beat. Can the code find the pulse?"); });
btn.stop.addEventListener("click", () => halt(mode === "practice" ? "Stopped." : ""));
btn.blush.addEventListener("click", () => { showBlush = !showBlush; btn.blush.setAttribute("aria-pressed", String(showBlush)); btn.blush.textContent = showBlush ? "Hide the blush" : "Show the blush"; });
knob.addEventListener("input", () => { $("b", dial).textContent = knob.value; });
knob.addEventListener("change", () => { reader.reset(); steadyFor = 0; btn.visit.hidden = true; });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "camera") halt("The camera is off because you left the page."); });
addEventListener("pagehide", () => mode && halt());

/* ---------- the board on the hospital wall ---------- */
const QUAD = [[147.3, 322.3], [817.6, 456.4], [818, 565.9], [120.1, 500.8]], BW = board.width, BH = board.height, wctx = board.getContext("2d");
function pin() {
  // a flat picture fitted to the four corners of the board
  const k = board.parentNode.clientWidth / 1600, [a, b, c, d] = QUAD.map(([x, y]) => [x * k, y * k]);
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1], den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  const m = [(b[0] - a[0] + g * b[0]) / BW, (b[1] - a[1] + g * b[1]) / BW, 0, g / BW, (d[0] - a[0] + h * d[0]) / BH, (d[1] - a[1] + h * d[1]) / BH, 0, h / BH, 0, 0, 1, 0, a[0], a[1], 0, 1];
  board.style.transform = `matrix3d(${m.map((v) => +v.toFixed(8)).join(",")})`;
}
new ResizeObserver(pin).observe(board.parentNode); pin();
const ecg = (x) => { x -= Math.floor(x); const b = (c, w, a) => a * Math.exp(-(((x - c) / w) ** 2)); return b(0.2, 0.035, 0.16) - b(0.34, 0.014, 0.2) + b(0.38, 0.016, 1) - b(0.42, 0.016, 0.34) + b(0.62, 0.05, 0.24); };
function wall(t) {
  const c = wctx; c.fillStyle = "#120b26"; c.fillRect(0, 0, BW, BH); c.fillStyle = "#2a1f48"; for (let x = 20; x < BW; x += 28) for (let y = 19; y < BH; y += 28) c.fillRect(x, y, 3, 3);
  const live = mode && out && out.wave, on = reader.locked, w = on || !mode ? BW - 190 : BW - 40; c.lineWidth = 8; c.lineJoin = c.lineCap = "round"; c.strokeStyle = on || !mode ? "#ff5a78" : "#a63f5e"; c.beginPath();
  if (!mode) { for (let i = 0; i <= 240; i++) c[i ? "lineTo" : "moveTo"](20 + (i / 240) * w, BH * 0.62 - ecg(phase - (1 - i / 240) * 3.6) * 70); }
  else if (live) {
    const v = out.wave, n = v.length, len = Math.min(n - 10, 8 * out.fs); let top = 1e-9; for (let i = n - len; i < n - 6; i++) top = Math.max(top, Math.abs(v[i]));
    const slide = (t - offset - out.end) * out.fs; let first = true; for (let i = n - len; i < n - 5; i++) { const x = 20 + w * (1 - (n - i + slide) / (8 * out.fs)); if (x < 20) continue; c[first ? "moveTo" : "lineTo"](x, BH / 2 + (v[i] / top) * -52); first = false; }
  } else { c.moveTo(20, BH / 2); c.lineTo(20 + w, BH / 2); }
  c.stroke();
  if (on || !mode) { c.fillStyle = "#ffe27a"; c.font = '800 104px "Anek Latin", sans-serif'; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(on ? Math.round(reader.bpm) : 72, BW - 18, BH / 2 + 10); }
}

/* ---------- the three steps ---------- */
function prep(cv) { const r = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = w * r; cv.height = h * r; } const c = cv.getContext("2d"); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = c.lineCap = "round"; return [c, w, h]; }
function plot(o = out) {
  if (!o || !o.rgb) return;
  const n = o.wave.length, len = Math.min(n, 8 * o.fs), at = (i, w) => 14 + ((i - (n - len)) / (8 * o.fs)) * (w - 28);
  { const [c, w, h] = prep(plots.skin), mean = o.rgb.map((s) => s.subarray(n - len).reduce((a, b) => a + b, 0) / len); let top = 0.004; o.rgb.forEach((s, k) => { for (let i = n - len; i < n; i++) top = Math.max(top, Math.abs(s[i] / mean[k] - 1)); });
    ["#e0344f", "#0f9a5c", "#2f6fe0"].forEach((col, k) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); for (let i = n - len; i < n; i++) c[i === n - len ? "moveTo" : "lineTo"](at(i, w), h * (0.27 + k * 0.23) - ((o.rgb[k][i] / mean[k] - 1) / top) * h * 0.2); c.stroke(); }); }
  { const [c, w, h] = prep(plots.wave); let top = 1e-9; for (let i = n - len; i < n - 6; i++) top = Math.max(top, Math.abs(o.wave[i])); c.strokeStyle = "#cf2b6d"; c.lineWidth = 4; c.beginPath(); for (let i = n - len; i < n - 5; i++) c[i === n - len ? "moveTo" : "lineTo"](at(i, w), h / 2 - (o.wave[i] / top) * h * 0.36); c.stroke(); }
  { const [c, w, h] = prep(plots.rhythm), N = 34, bin = new Array(N).fill(0), span = o.step * o.power.length; o.power.forEach((p, i) => { const k = Math.min(N - 1, Math.floor((i / o.power.length) * N)); bin[k] = Math.max(bin[k], Math.sqrt(p)); });
    const top = Math.max(...bin), best = clamp(Math.floor(((o.bpm - o.from) / span) * N), 0, N - 1), bw = (w - 28) / N, foot = h - 30;
    bin.forEach((v, k) => { const y = Math.max(3, (v / top) * (foot - 34)); c.fillStyle = k === best ? "#cf2b6d" : "#cdc3de"; c.beginPath(); c.roundRect(14 + k * bw + 1.5, foot - y, bw - 3, y, 3); c.fill(); });
    c.fillStyle = "#51486b"; c.font = '600 15px "Anek Latin", sans-serif'; c.textBaseline = "alphabetic"; for (const v of [60, 90, 120, 150, 180]) { c.textAlign = "center"; c.fillText(v, 14 + ((v - o.from) / span) * (w - 28), h - 9); }
    c.fillStyle = "#cf2b6d"; c.font = '800 20px "Anek Latin", sans-serif'; const x = 14 + (best + 0.5) * bw; c.textAlign = x > w - 40 ? "right" : x < 40 ? "left" : "center"; c.fillText(Math.round(o.bpm), x, foot - (bin[best] / top) * (foot - 34) - 9); }
}
/* before anyone presses anything, show what a reading looks like */
function example() {
  const r = new Reader(); let a = 0; for (let i = 0; i < 430; i++) { const t = i / 30, p = 0.006 * throb(t * 1.2), m = 0.012 * Math.sin(t * 0.8) + 0.006 * Math.sin(t * 2.1 + 1); a = a * 0.9 + (Math.random() - 0.5) * 0.0016; r.push(t + 0.001, [[170 * (1 + 0.42 * p + m + a), 120 * (1 + p + m * 0.94 + a), 95 * (1 + 0.62 * p + m * 0.9 + a)]]); }
  plot(r.read());
}
(document.fonts ? document.fonts.ready : Promise.resolve()).then(example); let again; addEventListener("resize", () => { clearTimeout(again); again = setTimeout(() => (out ? plot() : example()), 150); });

/* only draw while it can be seen, and never leave a camera running out of sight */
let away = 0;
new IntersectionObserver((es) => {
  const yes = es[es.length - 1].isIntersecting; cancelAnimationFrame(frame); clearTimeout(away);
  if (yes) { before = performance.now() / 1000; frame = requestAnimationFrame(tick); } else if (mode) away = setTimeout(() => halt(mode === "camera" ? "The camera switched off when you scrolled away." : "Stopped."), 20000);
}, { rootMargin: "80px" }).observe($("#try"));
if (calm) wall(0);
