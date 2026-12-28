/* Blink's month of waiting. The days pass, and people leave the queue on the day their price drops.
   The numbers are real (see _data/waiters.yml). */
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.querySelectorAll("[data-waiters]").forEach((box) => {
  const $ = (s) => box.querySelector(s), days = [...box.querySelectorAll("[data-day]")], picks = [...box.querySelectorAll("[data-set]")], sets = JSON.parse($("[data-sets]").textContent), say = $("[data-say]"), ends = ["same", "more", "bit"];
  let timers = [];
  const tags = (el, n) => el.replaceChildren(...Array.from({ length: n }, (_, i) => { const t = document.createElement("i"); t.style.setProperty("--n", i); return t; }));

  function play(k) {
    timers.forEach(clearTimeout); timers = []; const s = sets[k]; picks.forEach((b, i) => b.setAttribute("aria-pressed", i === k)); days.forEach((d) => d.classList.remove("is-today"));
    const end = () => { ends.forEach((e) => { const d = $(".is-" + e); tags(d.querySelector("span"), s[e]); d.querySelector("b").textContent = s[e]; }); days[27].classList.remove("is-today"); say.textContent = s.say; };
    if (calm) { days.forEach((d, i) => tags(d.querySelector("span"), s.days[i])); end(); return; }
    days.forEach((d) => tags(d.querySelector("span"), 0)); ends.forEach((e) => { tags($(".is-" + e + " span"), 0); $(".is-" + e + " b").textContent = "0"; }); say.textContent = "\u00a0"; let at = 250;
    days.forEach((d, i) => { timers.push(setTimeout(() => { days[i - 1]?.classList.remove("is-today"); d.classList.add("is-today"); tags(d.querySelector("span"), s.days[i]); }, at)); at += s.days[i] > 1 ? 520 : 75; });
    timers.push(setTimeout(end, at + 200));
  }

  box.classList.add("is-live"); $(".waiters__pick").hidden = false; say.setAttribute("aria-live", "polite");
  picks.forEach((b, i) => b.addEventListener("click", () => play(i)));
  if (!calm) { const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); play(0); } }, { threshold: 0.4 }); seen.observe(box); }
});
