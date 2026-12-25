/* Rummage's three judges. Products stand on their marks, the tallest pile wins, and you can send a judge out.
   The marks are real (see _data/judges.yml). */
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const NAMES = ["Words", "Meaning", "Look"];

document.querySelectorAll("[data-judges]").forEach((box) => {
  const $ = (s) => box.querySelector(s), $$ = (s) => [...box.querySelectorAll(s)];
  const shows = JSON.parse($("[data-shows]").textContent), table = $(".judges__table"), cols = $$(".judges__table > li"), bench = $$("[data-judge]"), picks = $$("[data-show]");
  const q = $("[data-q]"), read = $("[data-read]"), say = $("[data-say]");
  let show = 0, on = [true, true, true], timers = [];
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; };

  function judge(quiet) {
    const s = shows[show], sums = s.things.map((t) => t.marks.reduce((n, m, j) => n + (on[j] ? m : 0), 0)), most = Math.max(...sums), best = most ? sums.indexOf(most) : -1;
    const close = best >= 0 && sums.filter((x) => Math.round(x) === Math.round(most)).length > 1; // 68.2 against 68.1 needs its decimals
    cols.forEach((li, i) => {
      [...li.querySelectorAll(".judges__pile i")].forEach((slab, k) => slab.style.setProperty("--m", on[2 - k] ? s.things[i].marks[2 - k] : 0));
      li.classList.toggle("is-best", i === best); li.querySelector(".judges__name").textContent = s.things[i].name; li.querySelector(".judges__sum").textContent = close ? sums[i].toFixed(1) : Math.round(sums[i]);
    });
    bench.forEach((b, j) => b.setAttribute("aria-pressed", on[j]));
    if (!calm) { box.classList.remove("is-scan"); void box.offsetWidth; box.classList.add("is-scan"); }
    if (quiet) return;
    const who = NAMES.filter((_, j) => on[j]), name = best < 0 ? "" : s.things[best].name, bold = Object.assign(document.createElement("strong"), { textContent: name });
    if (best < 0) say.textContent = "With nobody judging, nothing wins.";
    else {
      const note = who.length === 1 && s.note && s.note[who[0].toLowerCase()];
      say.replaceChildren(who.length === 3 ? "All three together pick the " : who.length === 2 ? `${who[0]} and ${who[1].toLowerCase()} pick the ` : `${who[0]} alone picks the `, bold, note ? `. ${note}` : ".");
    }
  }

  /* types the search, then lets the judges in one at a time */
  function play(n) {
    stop(); show = n; const s = shows[n];
    table.style.setProperty("--pic", `url("${box.dataset.judges}${n + 1}.webp")`);
    picks.forEach((b, i) => b.setAttribute("aria-pressed", i === n)); read.textContent = "";
    const settle = () => { q.textContent = s.typed; read.textContent = s.read ? `Looked for “${s.read}”` : ""; };
    if (calm) { settle(); on = [true, true, true]; judge(); return; }
    on = [false, false, false]; judge(true); q.textContent = ""; say.textContent = "\u00a0";
    [...s.typed].forEach((_, i) => later(i * 45, () => { q.textContent = s.typed.slice(0, i + 1); }));
    const from = s.typed.length * 45 + 350; later(from, settle);
    [0, 1, 2].forEach((j) => later(from + 500 + j * 1900, () => { on[j] = true; judge(); }));
  }

  box.classList.add("is-live"); $(".judges__pick").hidden = false; bench.forEach((b) => { b.disabled = false; }); say.setAttribute("aria-live", "polite");
  picks.forEach((b, i) => b.addEventListener("click", () => play(i)));
  bench.forEach((b, j) => b.addEventListener("click", () => {
    if (timers.length) { stop(); q.textContent = shows[show].typed; read.textContent = shows[show].read ? `Looked for “${shows[show].read}”` : ""; }
    on[j] = !on[j]; judge();
  }));
  if (!calm) { const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); play(0); } }, { threshold: 0.45 }); seen.observe(box); }
});
