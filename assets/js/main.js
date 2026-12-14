(function () {
  "use strict";

  var root = document.documentElement;
  root.classList.add("js");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Nav: border on scroll, mobile toggle
  var nav = document.querySelector(".nav");
  var toggle = document.querySelector(".nav__toggle");
  var links = document.getElementById("nav-links");

  function onScroll() {
    if (nav) nav.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (toggle && links) {
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      toggle.setAttribute("aria-label", open ? "Open menu" : "Close menu");
      links.classList.toggle("is-open", !open);
    });
    links.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        toggle.setAttribute("aria-expanded", "false");
        links.classList.remove("is-open");
      }
    });
  }

  // Typing effect in the hero
  var typed = document.querySelector(".typed");
  if (typed && !reduceMotion) {
    var words;
    try { words = JSON.parse(typed.getAttribute("data-words")); } catch (e) { words = null; }
    if (words && words.length) {
      var w = 0, i = words[0].length, deleting = true;
      var tick = function () {
        var word = words[w];
        typed.textContent = word.slice(0, i);
        var delay = deleting ? 35 : 70;
        if (!deleting && i === word.length) { deleting = true; delay = 1800; }
        else if (deleting && i === 0) { deleting = false; w = (w + 1) % words.length; delay = 300; }
        i += deleting ? -1 : 1;
        if (i < 0) i = 0;
        setTimeout(tick, delay);
      };
      setTimeout(tick, 2200);
    }
  }

  // Reveal on scroll
  var revealables = document.querySelectorAll(".card, .timeline__item, .skills__group, .section__head, .highlight");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    revealables.forEach(function (el, idx) {
      el.classList.add("reveal");
      el.style.transitionDelay = (idx % 3) * 60 + "ms";
      io.observe(el);
    });
  }

  // Card spotlight follows the cursor
  document.querySelectorAll(".card").forEach(function (card) {
    card.addEventListener("pointermove", function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", e.clientX - r.left + "px");
      card.style.setProperty("--my", e.clientY - r.top + "px");
    });
  });

  // Project filters
  var filters = document.querySelectorAll(".filter");
  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter");
      filters.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      document.querySelectorAll(".grid .card").forEach(function (card) {
        var show = f === "all" || card.getAttribute("data-kind") === f;
        card.classList.toggle("is-hidden", !show);
      });
    });
  });

  // Copy email
  var copyBtn = document.querySelector(".copy");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var text = copyBtn.getAttribute("data-copy");
      var hint = copyBtn.querySelector(".copy__hint");
      var done = function () {
        copyBtn.classList.add("is-copied");
        if (hint) hint.textContent = "copied!";
        setTimeout(function () {
          copyBtn.classList.remove("is-copied");
          if (hint) hint.textContent = "click to copy";
        }, 2000);
      };
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(done, function () { window.location.href = "mailto:" + text; });
      } else {
        window.location.href = "mailto:" + text;
      }
    });
  }

  // Contact form: submit to Formspree without leaving the page
  var form = document.querySelector(".form");
  if (form) {
    var status = form.querySelector(".form__status");
    var submit = form.querySelector('button[type="submit"]');
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      status.className = "form__status mono";
      status.textContent = "sending...";
      submit.disabled = true;

      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" }
      })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          form.reset();
          status.classList.add("is-ok");
          status.textContent = "✓ message sent. I'll get back to you soon.";
        })
        .catch(function () {
          status.classList.add("is-error");
          status.textContent = "✗ couldn't send. Please email " + form.getAttribute("data-email") + " instead.";
        })
        .finally(function () { submit.disabled = false; });
    });
  }
})();
