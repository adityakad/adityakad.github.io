/* Duneline's cut-open dune. Choose a trim and the wind takes the layers above it, so the car sits on what you get.
   The features are the ones Duneline lists (see _data/layers.yml). */
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];

document.querySelectorAll("[data-sand]").forEach((box) => {
  const $ = (s) => box.querySelector(s), lines = JSON.parse($("[data-lines]").textContent), list = $("[data-layers]"), row = $("[data-trims]"), say = $("[data-say]"), car = $("[data-car]"), scene = $(".sand__scene"), picks = [...box.querySelectorAll("[data-line]")];
  let line = 0, trim = 0, timer = 0;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const count = (n, one, many) => `${WORDS[n]} ${n === 1 ? one : many}`;

  function pick(n) {
    trim = n; const { trims, note } = lines[line], me = trims[n], total = trims.slice(0, n + 1).reduce((s, t) => s + t.new.length, 0);
    [...list.children].forEach((li, i) => { const at = trims.length - 1 - i, gone = at > n; if (gone && !li.classList.contains("is-gone") && !calm) blow(li); li.classList.toggle("is-gone", gone); li.classList.toggle("is-top", at === n); li.inert = gone; });
    [...row.children].forEach((b, i) => b.setAttribute("aria-pressed", i === n)); car.style.setProperty("--tilt", ["-3deg", "2deg", "-2deg", "3deg", "-2deg"][n]);
    const adds = count(me.new.length, "feature", "features"), more = me.better ? `, adds ${adds} and improves ${count(me.better.length, "older one", "older ones")}` : ` and adds ${adds}`;
    const first = n ? `${me.name} keeps everything below it${more}. That makes ${total} listed.` : `${me.name} is the base, with ${total} features listed.`;
    say.replaceChildren(el("strong", "", first), ` ${note}`);
  }
  function blow(li) { // a little sand goes with the wind
    const w = li.getBoundingClientRect(), s = scene.getBoundingClientRect(), dust = el("span", "sand__dust");
    for (let i = 0; i < 26; i++) { const g = el("i"); g.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;--dx:${90 + Math.random() * 190}px;--dy:${-20 - Math.random() * 90}px;animation-delay:${Math.random() * 0.25}s`; dust.append(g); }
    dust.style.cssText = `top:${w.top - s.top}px;height:${w.height}px;color:${getComputedStyle(li).getPropertyValue("--sand")}`; scene.append(dust); setTimeout(() => dust.remove(), 1300);
  }
  function show(k, n) {
    line = k; const { trims } = lines[k]; picks.forEach((b, i) => b.setAttribute("aria-pressed", i === k));
    list.replaceChildren(...trims.map((t, i) => { const li = el("li"), d = el("div"), p = el("p"); li.style.setProperty("--i", i); t.new.forEach((f) => p.append(el("span", "", f))); (t.better || []).forEach((f) => p.append(el("span", "is-better", f))); d.append(el("strong", "", t.name), p); li.append(d); return li; }).reverse());
    row.replaceChildren(...trims.map((t, i) => { const b = el("button", "", t.name.replace("Hybrid ", "")); b.type = "button"; b.addEventListener("click", () => { clearTimeout(timer); pick(i); }); return b; }));
    pick(n);
  }

  box.classList.add("is-live"); $(".sand__pick").hidden = row.hidden = false; show(0, 4); say.setAttribute("aria-live", "polite");
  picks.forEach((b, i) => b.addEventListener("click", () => { clearTimeout(timer); show(i, lines[i].trims.length - 1); }));
  if (!calm) { const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); timer = setTimeout(() => pick(2), 1500); } }, { threshold: 0.8 }); seen.observe(car); }
});
