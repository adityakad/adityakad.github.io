(function () {
  "use strict";
  var root = document.documentElement, body = document.body;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (q, el) { return (el || document).querySelector(q); };
  var $$ = function (q, el) { return Array.prototype.slice.call((el || document).querySelectorAll(q)); };

  /* ---------- arriving at a link like #try: land on it at once ----------
     A gliding scroll gets cut short when a demo resizes itself while loading, and leaves you stuck halfway. */
  var spot = !body.classList.contains("home") && location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (spot) {
    var moved = false, stay = function () { moved = true; }, land = function () { if (!moved) spot.scrollIntoView(); };
    ["wheel", "touchstart", "pointerdown", "keydown"].forEach(function (n) { window.addEventListener(n, stay, { once: true, passive: true }); });
    root.style.scrollBehavior = "auto"; land();
    window.addEventListener("load", function () { land(); setTimeout(function () { land(); root.style.scrollBehavior = ""; }, 350); });
  }

  /* ---------- clips play while you can see them, unless you stop them or asked for less motion ---------- */
  var saving = navigator.connection && navigator.connection.saveData;
  if (!calm && !saving && window.IntersectionObserver) $$("video.clip").forEach(function (v) {
    var seen = false, stopped = false, ours = false;
    v.addEventListener("pause", function () { if (!ours && !document.hidden) stopped = true; ours = false; });
    v.addEventListener("play", function () { stopped = false; });
    new IntersectionObserver(function (en) {
      seen = en[en.length - 1].isIntersecting;
      if (!seen && !v.paused) { ours = true; v.pause(); }
      else if (seen && !stopped) { var p = v.play(); if (p) p.catch(function () {}); }
    }, { threshold: 0.4 }).observe(v);
  });

  /* ---------- menu ---------- */
  var toggle = $(".nav__toggle"), links = $("#nav-links");
  function menu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    links.classList.toggle("is-open", open);
  }
  toggle.addEventListener("click", function () { menu(toggle.getAttribute("aria-expanded") !== "true"); });
  links.addEventListener("click", function (e) { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") menu(false); });

  /* ---------- where to? type a destination, get driven there ---------- */
  var box = $("#where"), q = $("#where-q"), list = $("#where-list"), none = $(".where__none");
  var places = [], shown = [], cur = 0;
  try { places = JSON.parse($("#where-data").textContent); } catch (e) { /* the links still work without it */ }
  var clean = function (s) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9#+. ]+/g, " "); };
  places.forEach(function (p) { p.head = clean(p.t + " " + p.s); p.all = (p.head + " " + clean(p.w)).split(/\s+/); });
  var SKIP = { a: 1, an: 1, the: 1, i: 1, to: 1, me: 1, my: 1, you: 1, your: 1, of: 1, and: 1, "in": 1, is: 1, do: 1, can: 1, have: 1, take: 1, go: 1, show: 1, something: 1, with: 1, "for": 1, what: 1, where: 1, any: 1, find: 1, see: 1, projects: 0 };

  function match(text) {
    var words = clean(text).split(/\s+/).filter(function (w) { return w && !SKIP[w]; });
    if (!words.length) return clean(text).trim() ? [] : places.slice();
    return places.map(function (p) {
      var hits = 0, score = 0;
      words.forEach(function (w) {
        var stem = w.length > 4 ? w.replace(/(ing|s)$/, "") : w, best = 0;
        p.all.forEach(function (x) { if (x === w) best = Math.max(best, 3); else if (x.indexOf(stem) === 0) best = Math.max(best, 2); });
        if (best && p.head.indexOf(stem) > -1) best += 2;
        if (best) hits++;
        score += best;
      });
      return { p: p, score: hits * 10 + score, hits: hits };
    }).filter(function (r) { return r.hits; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 6).map(function (r) { return r.p; });
  }
  function choose(i) {
    cur = i;
    $$("li", list).forEach(function (li, n) { li.setAttribute("aria-selected", String(n === i)); if (n === i) li.scrollIntoView({ block: "nearest" }); });
    if (shown.length) q.setAttribute("aria-activedescendant", "w" + i); else q.removeAttribute("aria-activedescendant");
  }
  function show() {
    shown = match(q.value);
    list.textContent = "";
    shown.forEach(function (p, i) {
      var li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("small");
      li.id = "w" + i; li.setAttribute("role", "option"); li.style.setProperty("--c", p.c);
      b.textContent = p.t; s.textContent = p.s; li.append(b, s);
      li.addEventListener("click", function () { ride(p); });
      li.addEventListener("pointermove", function () { if (cur !== i) choose(i); });
      list.append(li);
    });
    none.hidden = !!shown.length;
    choose(0);
  }
  function ride(p) {
    if (!p) return;
    box.close();
    var hash = p.u.indexOf("#") > -1 ? p.u.slice(p.u.indexOf("#")) : "";
    var here = hash && body.classList.contains("home") && $(hash);
    if (here) {
      history.replaceState(null, "", hash);
      if (root.classList.contains("live") && here.classList.contains("stop")) window.dispatchEvent(new CustomEvent("ride:go", { detail: hash }));
      else here.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
    } else if (p.b) window.open(p.u, "_blank", "noopener");
    else location.href = p.u;
  }
  function open() { q.value = ""; show(); box.showModal(); q.focus(); }
  if (box && box.showModal) {
    $$("[data-where]").forEach(function (b) { b.addEventListener("click", open); });
    document.addEventListener("keydown", function (e) {
      if (box.open || e.target.closest("input, textarea")) return;
      if (e.key === "/" || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); open(); }
    });
    q.addEventListener("input", show);
    q.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); choose((cur + 1) % Math.max(1, shown.length)); }
      if (e.key === "ArrowUp") { e.preventDefault(); choose((cur - 1 + shown.length) % Math.max(1, shown.length)); }
      if (e.key === "Enter") { e.preventDefault(); ride(shown[cur]); }
    });
    $(".where__close").addEventListener("click", function () { box.close(); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
  } else $$("[data-where]").forEach(function (b) { b.hidden = true; });

  /* ---------- metro line: a train keeps pace with you ---------- */
  var train = $(".stations__train"), track = $(".stations");
  if (train && !calm) {
    var stops = $$(".station", track), pos = 0, goal = 0, moving = 0;
    var aim = function () {
      var r = track.getBoundingClientRect(), y = window.innerHeight * 0.42 - r.top, end = stops[stops.length - 1].offsetTop - 22;
      goal = Math.max(0, Math.min(end, y - 37));
      if (!moving && r.bottom > 0 && r.top < window.innerHeight) moving = requestAnimationFrame(roll);
    };
    var roll = function () {
      pos += (goal - pos) * 0.12;
      train.style.setProperty("--t", pos.toFixed(1));
      moving = Math.abs(goal - pos) > 0.3 ? requestAnimationFrame(roll) : 0;
    };
    window.addEventListener("scroll", aim, { passive: true });
    window.addEventListener("resize", aim);
    aim();
  }

  /* ---------- tools: light up the buildings that used one ---------- */
  var tools = $(".tools"), say = $(".tools__say");
  if (tools) {
    var hint = say.textContent;
    tools.addEventListener("click", function (e) {
      var b = e.target.closest("[data-tool]");
      if (!b) return;
      var on = b.getAttribute("aria-pressed") !== "true", names = [];
      $$("[data-tool]", tools).forEach(function (x) { x.setAttribute("aria-pressed", String(on && x === b)); });
      $$(".tools__town li", tools).forEach(function (li) {
        var lit = on && li.getAttribute("data-uses").split("|").indexOf(b.dataset.tool) > -1;
        li.classList.toggle("is-lit", lit);
        if (lit) names.push($("span", li).textContent);
      });
      tools.classList.toggle("is-picking", on);
      var end = names.pop();
      say.textContent = on ? b.dataset.tool + " went into " + (names.length ? names.join(", ") + " and " + end : end) + "." : hint;
    });
  }

  /* ---------- diagrams: play while on screen, and light the caption for the current step ---------- */
  $$(".flow--art").forEach(function (fig) {
    var svg = $(".art", fig), captions = $$(".flow__legend > li", fig);
    if (!svg || !svg.pauseAnimations) return;
    if (calm) { svg.setCurrentTime(Number(svg.dataset.still)); svg.pauseAnimations(); return; }
    var marks = svg.dataset.marks.split(",").map(Number), loop = Number(svg.dataset.loop), timer = 0, seen = false;
    function sync() {
      var t = svg.getCurrentTime() % loop, now = 0;
      marks.forEach(function (m, n) { if (t >= m) now = n; });
      captions.forEach(function (li, n) { li.classList.toggle("is-on", n === now); });
    }
    function play(on) {
      clearInterval(timer);
      if (!on) { svg.pauseAnimations(); return; }
      if (!seen) { seen = true; svg.setCurrentTime(0); }
      svg.unpauseAnimations(); timer = setInterval(sync, 120); sync();
    }
    new IntersectionObserver(function (es) { play(es[es.length - 1].isIntersecting); }, { threshold: 0.35 }).observe(svg);
  });

  /* ---------- project list filters ---------- */
  var filters = $$(".filter");
  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter");
      var apply = function () {
        filters.forEach(function (b) { var on = b === btn; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", String(on)); });
        $$(".lot").forEach(function (l) { l.classList.toggle("is-hidden", f !== "all" && l.getAttribute("data-kind") !== f); });
      };
      if (document.startViewTransition && !calm) document.startViewTransition(apply); else apply();
    });
  });

  /* ---------- copy the email address ---------- */
  var copy = $(".copy");
  if (copy) copy.addEventListener("click", function () {
    var text = copy.getAttribute("data-copy"), hintEl = $(".copy__hint", copy), mail = function () { location.href = "mailto:" + text; };
    if (!navigator.clipboard) return mail();
    navigator.clipboard.writeText(text).then(function () { hintEl.textContent = "copied"; setTimeout(function () { hintEl.textContent = "copy"; }, 2000); }, mail);
  });

  /* ---------- postcard ---------- */
  var card = $("form.card");
  if (card) {
    var status = $(".card__status", card), send = $("[type=submit]", card), clock = $("[data-clock]"), day = $("[data-today]", card);
    var tell = function () { try { clock.textContent = new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase(); } catch (e) { clock.parentNode.textContent = "To Aditya, Bengaluru"; } };
    tell(); setInterval(tell, 20000);
    day.textContent = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }).toUpperCase();
    card.addEventListener("input", function () { card.classList.remove("is-sent"); });
    card.addEventListener("submit", function (e) {
      e.preventDefault();
      status.className = "card__status"; status.textContent = "Posting it..."; send.disabled = true;
      fetch(card.action, { method: "POST", body: new FormData(card), headers: { Accept: "application/json" } })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          card.reset(); card.classList.add("is-sent"); status.classList.add("is-ok");
          status.textContent = "Posted. Thank you, I'll write back within a couple of days.";
        })
        .catch(function () { status.classList.add("is-error"); status.textContent = "That didn't go through. Please email " + card.getAttribute("data-email") + " instead."; })
        .finally(function () { send.disabled = false; });
    });
  }
})();
