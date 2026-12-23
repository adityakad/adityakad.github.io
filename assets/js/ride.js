/* The drive: turns page scroll into a position on the ring road, and keeps the signs, meter and route in step.
   Scrolling stays native, so the back button, anchors, keyboard and screen readers all work as usual. */
import { led } from "./led.js";

const root = document.documentElement;
const ride = document.getElementById("ride");
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

async function start() {
  const stage = $(".ride__stage"), canvas = $(".ride__city"), tag = $(".ride__tag");
  const stops = $$(".stop", ride), links = $$("[data-go]"), last = stops.length - 1;
  const routeLinks = $$(".route a"), routeAuto = $(".route__auto");
  const leds = { time: $('[data-led="time"]'), km: $('[data-led="km"]'), fare: $('[data-led="fare"]') };
  led(leds.time, "07:00"); led(leds.km, "0.0"); led(leds.fare, "36");

  const boards = stops.map((s) => $(".board", s)), hud = $(".hud");
  let anchors = [], docks = [], vw = 0, vh = 0, top = 0, phone = false, head = 0;
  function measure() {
    vw = stage.clientWidth; vh = stage.clientHeight;
    top = ride.getBoundingClientRect().top + scrollY;
    phone = matchMedia("(max-width: 760px), (max-aspect-ratio: 4/5)").matches;
    docks = boards.map((b) => (b ? b.offsetHeight + 12 : 0)); head = (parseFloat(getComputedStyle(hud).top) || 0) + hud.offsetHeight;
    anchors = stops.map((s, i) => (i === 0 ? top : s.getBoundingClientRect().top + scrollY + s.offsetHeight / 2 - vh / 2));
    anchors[last] = Math.min(anchors[last], top + ride.offsetHeight - vh);
  }
  measure();

  // page scroll -> place on the road, with a pause at every stop
  function progress() {
    const y = scrollY;
    if (y <= anchors[0]) return 0;
    for (let i = 0; i < last; i++) if (y < anchors[i + 1]) {
      const f = clamp(((y - anchors[i]) / (anchors[i + 1] - anchors[i]) - 0.15) / 0.7, 0, 1);
      return i + f * 0.45 + f * f * (3 - 2 * f) * 0.55;
    }
    return last;
  }
  const go = (i, how = "smooth") => window.scrollTo({ top: Math.round(anchors[clamp(i, 0, last)]), behavior: how });

  // links to a stop work straight away, before the city has loaded
  let trip = 0;
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-go]");
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); drive(false); go(+a.dataset.go); history.replaceState(null, "", a.getAttribute("href"));
  });
  addEventListener("ride:go", (e) => { drive(false); const s = $(e.detail); if (s) go(+s.dataset.stop); });

  const small = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
  const now = new Date(), newYear = (now.getMonth() === 11 && now.getDate() === 31) || (now.getMonth() === 0 && now.getDate() <= 2);
  const fonts = document.fonts && Promise.race([Promise.all(['800 50px "Anek Kannada"', '800 50px "Anek Latin"'].map((f) => document.fonts.load(f, "ಬೆ A₹"))), new Promise((r) => setTimeout(r, 2500))]);
  const [{ createCity }] = await Promise.all([import("./city.js"), fonts]);
  const kept = (k) => { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; /* private mode */ } };
  let street; try { street = JSON.parse(kept("street") || "null"); if (!Array.isArray(street) || street.length !== 13 || !street.every((v) => v >= 0 && v <= 10)) street = undefined; } catch (e) { /* not ours */ }
  const city = createCity(canvas, { small, festive: root.classList.contains("festive"), newYear, street });

  const best = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75);
  let ratio = best;
  function fit() {
    measure();
    city.state.card = vw < 760 || vw / vh < 0.8 ? 0 : clamp((vh < 500 ? 340 : 470) / vw, 0.26, 0.46);
    city.size(vw, vh, ratio);
  }
  fit();
  if (location.hash) { const s = $(location.hash); if (s && s.dataset.stop) go(+s.dataset.stop, "instant"); else if (s) s.scrollIntoView(); }
  city.jump(progress());
  await city.compile();

  /* ---- signs, meter, route ---- */
  let here = -1, skyNight = null;
  function dress() {
    const p = city.state.p, near = Math.round(p);
    // on phones the sign sits under the city: tell the camera how much of the picture is left
    city.state.dock = phone && docks[near] ? (vh - innerHeight + docks[near]) / vh : 0; city.state.head = phone ? head / vh : 0;
    const at = Math.abs(p - near) < 0.16 ? near : -1;
    if (at !== here) {
      here = at;
      stops.forEach((s, i) => s.classList.toggle("is-here", i === at));
      document.body.classList.toggle("is-sky", (at === 0 || at === last) && scrollY < top + ride.offsetHeight - 70);
      routeLinks.forEach((a, i) => { if (i === near) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
    }
    const night = city.night() > 0.5;
    if (night !== skyNight) { skyNight = night; ride.dataset.sky = night ? "night" : "day"; document.body.classList.toggle("is-night", night); }
    const h = city.clock(), hh = Math.floor(h), mm = Math.floor((h % 1) * 12) * 5, km = p;
    led(leds.time, String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0"));
    led(leds.km, km.toFixed(1)); led(leds.fare, String(Math.round(36 + Math.max(0, km - 2) * 18)));
    routeAuto.style.setProperty("--p", (p / last).toFixed(4));
    routeAuto.classList.toggle("is-back", city.state.face < 0);
    ride.style.setProperty("--speed", Math.min(1, Math.abs(city.state.v) / 2.6).toFixed(2));
  }

  /* ---- hands-free ---- */
  const driveBtn = $(".hud__auto");
  function drive(on) {
    clearInterval(trip); trip = 0;
    driveBtn.setAttribute("aria-pressed", String(on)); driveBtn.textContent = on ? "Stop here" : "Drive for me";
    if (!on) return;
    const next = () => { const i = Math.round(progress()); if (i >= last) drive(false); else go(i + 1); };
    next(); trip = setInterval(next, 5600);
  }
  driveBtn.addEventListener("click", () => { if (!trip && Math.round(progress()) >= last) go(0, "instant"); drive(!trip); });
  ["wheel", "touchstart"].forEach((t) => addEventListener(t, () => trip && drive(false), { passive: true }));

  /* ---- keyboard: left and right move a stop at a time ---- */
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, dialog, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (scrollY > top + ride.offsetHeight - vh * 0.6) return;
    const i = Math.round(progress());
    if (e.key === "ArrowRight") { e.preventDefault(); drive(false); go(i + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); drive(false); go(i - 1); }
    if (e.key === "h" || e.key === "H") honk();
  });

  /* ---- horn: only ever after a click or key press ---- */
  let audio;
  function honk() {
    city.honk();
    try {
      audio = audio || new AudioContext(); audio.resume();
      const t = audio.currentTime, out = audio.createGain(), soft = audio.createBiquadFilter();
      soft.type = "lowpass"; soft.frequency.value = 1700; out.gain.value = 0; soft.connect(out).connect(audio.destination);
      [[0, 0.11], [0.17, 0.26]].forEach(([a, d]) => { out.gain.setValueAtTime(0, t + a); out.gain.linearRampToValueAtTime(0.09, t + a + 0.012); out.gain.setValueAtTime(0.09, t + a + d - 0.03); out.gain.linearRampToValueAtTime(0, t + a + d); });
      [392, 494].forEach((f) => { const o = audio.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(soft); o.start(t); o.stop(t + 0.5); });
    } catch (e) { /* no sound, still a hop */ }
  }

  /* ---- look around, point at things, click to drive there ---- */
  const names = stops.map((s, i) => (i === 0 || i === last ? "Start" : s.dataset.place));
  let drag = null, checked = 0;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, look: city.state.lookTo, moved: false }; });
  addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) { drag.moved = true; stage.classList.add("is-dragging"); }
      if (drag.moved) city.state.lookTo = clamp(drag.look - (dx / vw) * 1.6, -0.9, 0.9);
      return;
    }
    if (e.pointerType !== "mouse" || e.target !== canvas) { tag.classList.remove("is-on"); return; }
    const [x, y, px, py] = at(e); city.state.lookTo = (0.5 - x) * 0.16; city.state.tiltTo = (y - 0.5) * 0.05;
    if (performance.now() - checked < 70) return; checked = performance.now();
    const h = city.hit(x, y), text = !h ? "" : h.auto ? "Honk" : h.letter !== undefined ? "" : h.stop === Math.round(city.state.p) % last ? "" : names[h.stop];
    canvas.style.cursor = h && (text || h.letter !== undefined) ? "pointer" : "grab"; tag.textContent = text; tag.classList.toggle("is-on", !!text); tag.style.transform = `translate(${px + 16}px, ${py + 14}px)`;
    if (h && h.letter !== undefined && city.state.hoverLetter !== h.letter) city.hopLetter(h.letter, 4); city.state.hoverLetter = h ? h.letter : undefined;
  });
  addEventListener("pointerup", (e) => {
    if (!drag) return;
    const moved = drag.moved; drag = null; stage.classList.remove("is-dragging"); if (e.pointerType !== "mouse" || moved) city.state.lookTo = 0;
    if (moved || e.target !== canvas) return;
    const [x, y] = at(e), h = city.hit(x, y); if (!h) return;
    if (h.auto) honk(); else if (h.letter !== undefined) { for (let i = 0; i < 6; i++) setTimeout(() => city.hopLetter(i, 11), Math.abs(i - h.letter) * 80); }
    else if (h.stop !== Math.round(city.state.p) % last) go(h.stop === 0 && city.state.p > last / 2 ? last : h.stop);
  });
  addEventListener("pointercancel", () => { drag = null; city.state.lookTo = 0; stage.classList.remove("is-dragging"); });

  ride.addEventListener("focusin", (e) => { const s = e.target.closest(".stop"); if (s && e.target.matches(":focus-visible") && Math.round(progress()) !== +s.dataset.stop) go(+s.dataset.stop); });
  addEventListener("scroll", () => { const past = scrollY > top + ride.offsetHeight - 70; ride.classList.toggle("is-away", scrollY > top + ride.offsetHeight - vh * 0.8); if (past) document.body.classList.remove("is-sky"); else if (here === last || here === 0) document.body.classList.add("is-sky"); }, { passive: true });

  addEventListener("festive", (e) => { city.festive.on = e.detail; });

  /* ---- the loop: only runs while the city is on screen ---- */
  let on = false, frame = 0, before = 0, slow = 0, counted = 0, quality = 0;
  function tick(t) {
    frame = requestAnimationFrame(tick);
    const raw = (t - before) / 1000; before = t; const dt = clamp(raw, 0.001, 0.05);
    city.state.target = progress(); city.update(dt); dress(); city.render();
    // if this device struggles, draw fewer pixels, then freeze the shadows
    if (raw < 0.25) { counted++; if (raw > 0.027) slow++; }
    if (counted >= 90) { if (slow > 50 && quality < 3) { quality++; if (quality < 3) { ratio = Math.max(0.8, ratio * 0.76); city.size(vw, vh, ratio); } else city.shadows(false); } slow = counted = 0; }
  }
  const run = (yes) => { if (yes === on) return; on = yes; if (yes) { before = performance.now(); frame = requestAnimationFrame(tick); } else cancelAnimationFrame(frame); };
  let visible = true;
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; run(visible && !document.hidden); }).observe(stage);
  document.addEventListener("visibilitychange", () => run(visible && !document.hidden));
  let timer; new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (stage.clientWidth !== vw || stage.clientHeight !== vh) fit(); else measure(); }, 60); }).observe(stage);
  addEventListener("load", measure);

  /* ---- the city remembers what you did on the project pages: your pulse, your word in Braille, your prices ---- */
  const sign = (id, sub, why) => { const el = $(`#stop-${id}`); if (el) { $(".board__top p", el).textContent = sub; $(".board__why", el).textContent = why; } };
  function remember() {
    const bpm = +kept("pulse"), word = kept("word");
    if (bpm >= 40 && bpm <= 200) { city.state.bpm = bpm; sign("rppg", `Beating at ${bpm}, same as you`, `The heart on the roof and the line on the wall are both beating at your ${bpm}.`); }
    if (/^[a-z]{1,5}$/.test(word)) { city.state.word = word; sign("dots-to-dialogue", `Your word, in lights`, `The windows spell ${word} in Braille, then the horn says it.`); }
    if (street) sign("price-prediction", "Your prices, in towers", "The green towers are the prices you drew. The last three are the models, voting on what comes next.");
  }
  remember(); addEventListener("pageshow", (e) => e.persisted && remember());

  city.state.target = progress(); city.update(0.016); dress(); city.render();
  run(true);
  requestAnimationFrame(() => { ride.classList.add("is-ready"); for (let i = 0; i < 6; i++) if (city.state.p < 0.5) setTimeout(() => city.hopLetter(i, 10), 500 + i * 90); });
  window.city = city;
}

if (ride && root.classList.contains("live")) start().catch((e) => {
  // No 3D after all: show the same stops as pictures instead
  console.warn("City unavailable, showing pictures.", e);
  root.classList.remove("live");
  if (location.hash) $(location.hash)?.scrollIntoView();
});
