/* Christmas snow, switched by the snowflake button. On the home page it falls inside the 3D city (see city.js). */
(function () {
  "use strict";

  var root = document.documentElement;
  var btn = document.querySelector(".nav__snow");
  if (!btn || !root.classList.contains("season")) return;

  var canvas, ctx, flakes = [], frame = 0, last = 0, width = 0, height = 0;

  function makeFlake(anywhere) {
    var depth = Math.random(); // 0 = far away, 1 = close
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -6,
      r: 0.8 + depth * 2.2,
      speed: 18 + depth * 42, // pixels per second
      sway: 6 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + depth * 0.5
    };
  }

  function resize() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    // Phone browsers change the height as their toolbar hides. Only refill when the width changes.
    var refill = w !== width || !flakes.length;
    width = w;
    height = h;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (refill) {
      var count = Math.min(130, Math.round((w * h) / 9000));
      flakes = [];
      for (var i = 0; i < count; i++) flakes.push(makeFlake(true));
    }
  }

  function draw(now) {
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#a9cbe8";
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.speed * dt;
      f.phase += dt * 0.8;
      if (f.y > height + 6) f = flakes[i] = makeFlake(false);
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(f.phase) * f.sway, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    frame = requestAnimationFrame(draw);
  }

  function start() {
    if (frame) return;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "snow";
      canvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(canvas);
      ctx = canvas.getContext("2d");
      window.addEventListener("resize", resize);
      resize();
    }
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (ctx) ctx.clearRect(0, 0, width, height);
  }

  function apply(on) {
    root.classList.toggle("festive", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Turn off Christmas snow" : "Turn on Christmas snow";
    window.dispatchEvent(new CustomEvent("festive", { detail: on }));
    if (on && !root.classList.contains("live")) start(); else stop();
  }

  btn.addEventListener("click", function () {
    var on = !root.classList.contains("festive");
    try { localStorage.setItem("festive", on ? "on" : "off"); } catch (e) { /* private mode */ }
    apply(on);
  });

  // Don't use battery while the tab is in the background
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else if (root.classList.contains("festive") && !root.classList.contains("live")) start();
  });

  apply(root.classList.contains("festive"));
})();
