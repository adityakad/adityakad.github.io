/* A small trip planner with the same shape as the real one: a router reads the message, wakes only the agents it needs,
   and asks when a detail is missing. The flights, hotels and prices are made up. No page code here. */
export const AGENTS = ["flights", "hotels", "planner"];
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dice = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/* ---------- three places ---------- */
export const PLACES = {
  Singapore: { fare: 15500, mins: 270, co2: 310, hotels: [["The Lantern House", "central", 9800], ["Shophouse 18", "central", 6900], ["Little India Rooms", "central", 4300], ["Harbour Quay", "by the water", 13400], ["Garden Loft", "quiet", 7600], ["East Coast Stay", "by the water", 5600]],
    out: ["Gardens by the Bay", "Botanic Gardens", "Southern Ridges", "Pulau Ubin by bike", "Night Safari"], in: ["National Gallery", "ArtScience Museum", "Peranakan Museum", "Jewel waterfall", "Cloud Forest dome"], eat: ["Maxwell hawkers", "Lau Pa Sat satay", "Tekka Centre"], veg: ["Komala Vilas", "Tekka veg stalls", "Veg hawker plate"] },
  Goa: { fare: 4200, mins: 80, co2: 95, hotels: [["Casa Azulejo", "central", 5200], ["Fontainhas Inn", "central", 3400], ["Palm Row Huts", "by the water", 4100], ["Aguada View", "by the water", 9900], ["Divar Farmhouse", "quiet", 4600], ["Backpack Panjim", "central", 1500]],
    out: ["Palolem beach", "Fort Aguada", "Divar island ferry", "Spice farm walk", "Chapora sunset"], in: ["Fontainhas lanes", "Goa State Museum", "Bom Jesus Basilica", "Houses of Goa", "Azulejo workshop"], eat: ["Fish thali lunch", "Panjim bakery", "Beach shack"], veg: ["Veg thali lunch", "Panjim bakery", "Bhaji pao stall"] },
  Tokyo: { fare: 38500, mins: 560, co2: 720, hotels: [["Asakusa Nook", "central", 7900], ["Shibuya Stack", "central", 11800], ["Ueno Pocket Inn", "central", 5400], ["Sumida Riverside", "by the water", 9300], ["Yanaka Quiet House", "quiet", 8700], ["Capsule Kanda", "central", 3100]],
    out: ["Senso-ji temple", "Ueno Park", "Mount Takao hike", "Yanaka walk", "Meiji shrine"], in: ["teamLab", "Edo museum", "Ghibli Museum", "Depachika food hall", "Akihabara arcades"], eat: ["Tsukiji breakfast", "Ramen alley", "Izakaya night"], veg: ["Shojin ryori", "Veg ramen counter", "Tofu kaiseki"] },
};
export const START = { to: "Singapore", leave: 5, days: 3, when: "any", nonstop: false, taste: "balanced", cap: 0, area: "any", room: "any", wet: [], slow: false, veg: false };

/* ---------- the router ---------- */
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }, num = (s) => NUM[s] || +s;
const N = "(a|an|one|two|three|four|five|six|\\d+)";
/* each rule: what to look for, what it changes, and which agents need to think again */
const RULES = [
  [/\b(singapore|goa|tokyo)\b/i, (m) => ({ to: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), wet: [], area: "any", room: "any" }), AGENTS],
  [new RegExp(`\\b${N} days? (later|earlier)\\b`, "i"), (m, t) => ({ leave: (((t.leave + num(m[1].toLowerCase()) * (/later/i.test(m[2]) ? 1 : -1)) % 7) + 7) % 7 }), ["flights", "hotels"]],
  [/\b(?:on |leave |fly |to )*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i, (m) => ({ leave: LONG.findIndex((d) => d.toLowerCase() === m[1].toLowerCase()) }), ["flights", "hotels"]],
  [/\b(?:rain\w*|wet|storm\w*|pour\w*)\b(?:.*?\bday (\d))?/i, (m, t) => (m[1] ? (+m[1] <= t.days && +m[1] > 0 ? { wet: [...new Set([...t.wet, +m[1]])] } : { ask: ["wet", `Which day is the rain? You have ${t.days} days.`] }) : { ask: ["wet", "Which day will it rain?"] }), ["planner"]],
  [new RegExp(`\\b(?:make it |for |stay )?${N}[- ]days?\\b(?! (?:later|earlier))`, "i"), (m, t) => { const d = clamp(num(m[1].toLowerCase()), 2, 5); return { days: d, wet: t.wet.filter((w) => w <= d) }; }, AGENTS],
  [/\b(?:under|below|less than|max|budget(?: of)?|within)\s*(?:rs\.?|₹|inr)?\s*([\d,]{4,})/i, (m) => ({ cap: +m[1].replace(/,/g, "") }), ["flights", "hotels"]],
  [/\bbudget\b/i, () => ({ ask: ["cap", "How much, in rupees, for the whole trip?"] }), ["flights", "hotels"]],
  [/\b(non-?stop|direct|no (?:layovers?|stops?|changes?))\b/i, () => ({ nonstop: true }), ["flights"]],
  [/\b(morning|early)\b/i, () => ({ when: "morning" }), ["flights"]], [/\b(evening|night|late) (?:flight|departure)|\bfly (?:in the evening|at night|late)\b/i, () => ({ when: "evening" }), ["flights"]],
  [/\b(?:cheap\w*|less expensive|save money)\b(?=.*\b(hotel|room|stay|place)\b)|\b(hotel|room|stay|place)\b.*\bcheap\w*/i, () => ({ room: "cheap" }), ["hotels"]],
  [/\b(?:nice\w*|better|fancy|fancier|luxury|posh)\b.*\b(hotel|room|stay|place)\b/i, () => ({ room: "nice" }), ["hotels"]],
  [/\b(beach|sea|water|river)\w*\b(?=.*\b(hotel|room|stay)\b)|\b(hotel|room|stay)\b.*\b(beach|sea|water|river)\w*/i, () => ({ area: "by the water" }), ["hotels"]], [/\bquiet\w*\b/i, () => ({ area: "quiet" }), ["hotels"]], [/\b(central|city cent(?:re|er)|downtown)\b/i, () => ({ area: "central" }), ["hotels"]],
  [/\bcheap\w*/i, () => ({ taste: "cheapest" }), ["flights"]], [/\b(fast\w*|quick\w*|short\w*)\b/i, () => ({ taste: "fastest" }), ["flights"]], [/\b(green\w*|carbon|emissions?|climate)\b/i, () => ({ taste: "greenest" }), ["flights"]],
  [/\b(slow\w*|relax\w*|easy|easier|less packed|tired)\b/i, () => ({ slow: true }), ["planner"]], [/\b(vegetarian|veggie|vegan|veg)\b/i, () => ({ veg: true }), ["planner"]],
  [/\b(?:(?:change|move|different|another|new|other)\b.*\b(?:date|dates|day)|dates?)\b/i, () => ({ ask: ["leave", "Sure. Which day do you want to leave?"] }), ["flights", "hotels"]],
  [/\b(somewhere|anywhere|another (?:place|city|country)|different (?:place|city|country))\b/i, () => ({ ask: ["to", "Where to? I know Singapore, Goa and Tokyo."] }), AGENTS],
];
/* a short answer to a question it asked: the thread remembers what was missing */
const ANSWER = { wet: (s) => (/\b[1-5]\b/.test(s) ? `rain on day ${s.match(/[1-5]/)[0]}` : s), cap: (s) => (/[\d,]{4,}/.test(s) ? `under ${s.match(/[\d,]{4,}/)[0]}` : s), leave: (s) => s, to: (s) => s };

export function route(message, trip, asked = null) {
  let text = message.trim(); const full = asked ? ANSWER[asked](text) : text, hits = [], wake = new Set(), next = { ...trip }, taken = []; let ask = null;
  for (const [re, fn, who] of RULES) {
    const m = full.match(re); if (!m) continue; const a = m.index, b = a + m[0].length; if (taken.some(([x, y]) => a < y && b > x)) continue;
    const change = fn(m, next); if (change.ask) { if (!hits.length && !ask) { ask = { slot: change.ask[0], question: change.ask[1], words: m[0], who }; taken.push([a, b]); } continue; }
    taken.push([a, b]); hits.push({ words: m[0].trim(), who, change }); who.forEach((w) => wake.add(w)); Object.assign(next, change);
  }
  if (hits.length) ask = null;
  return { trip: next, hits, wake: AGENTS.filter((a) => wake.has(a)), ask, known: hits.length > 0 || !!ask };
}

/* ---------- the agents ---------- */
const AIR = ["Kite", "Lotus", "Peepal", "Monsoon", "Nandi", "Marigold", "Myna"];
const WEIGHTS = { balanced: [0.4, 0.25, 0.2, 0.15], cheapest: [0.75, 0.1, 0.1, 0.05], fastest: [0.15, 0.6, 0.2, 0.05], greenest: [0.15, 0.15, 0.15, 0.55] };
export const PARTS = ["price", "time", "stops", "carbon"];
export function flights(t) {
  const p = PLACES[t.to], rnd = dice(`${t.to}${t.leave}`), busy = { 5: 1.18, 6: 1.1, 0: 1.14 }[t.leave] || 0.95;
  let all = Array.from({ length: 9 }, (_, i) => { const stops = i < 4 ? 0 : i < 8 ? 1 : 2, at = Math.round((300 + rnd() * 1080) / 5) * 5, mins = Math.round((p.mins * (0.96 + rnd() * 0.12) + stops * (95 + rnd() * 130)) / 5) * 5, price = Math.round(p.fare * busy * (1.12 - stops * 0.2 + rnd() * 0.42) / 100) * 100; return { code: `${AIR[Math.floor(rnd() * AIR.length)]} ${100 + Math.floor(rnd() * 800)}`, at, mins, stops, price, co2: Math.round(p.co2 * (0.82 + stops * 0.2 + rnd() * 0.3)) }; });
  const fits = all.filter((f) => (!t.nonstop || !f.stops) && (t.when === "any" || (t.when === "morning" ? f.at < 720 : f.at >= 1020))), missed = !fits.length; if (!missed) all = fits;
  const w = [...WEIGHTS[t.taste]]; if (t.cap) { w[0] += 0.5; } const sum = w.reduce((a, b) => a + b, 0), keys = ["price", "mins", "stops", "co2"], lo = keys.map((k) => Math.min(...all.map((f) => f[k]))), hi = keys.map((k) => Math.max(...all.map((f) => f[k])));
  all.forEach((f) => { f.parts = keys.map((k, i) => (w[i] / sum) * (hi[i] > lo[i] ? (hi[i] - f[k]) / (hi[i] - lo[i]) : 1)); f.score = f.parts.reduce((a, b) => a + b, 0); });
  all.sort((a, b) => b.score - a.score); return { pick: all[0], top: all.slice(0, 5), missed };
}
export function hotels(t) {
  const rnd = dice(`${t.to}${t.leave}h`), busy = [5, 6].includes(t.leave) ? 1.12 : 1; let all = PLACES[t.to].hotels.map(([name, area, rate]) => ({ name, area, rate: Math.round(rate * busy * (0.94 + rnd() * 0.12) / 100) * 100 }));
  const near = all.filter((h) => t.area === "any" || h.area === t.area); all = near.sort((a, b) => a.rate - b.rate);
  const share = t.cap ? t.cap * 0.45 / (t.days - 1 || 1) : 0, ok = share ? all.filter((h) => h.rate <= share) : all, list = ok.length ? ok : all.slice(0, 1);
  return { pick: t.room === "cheap" ? list[0] : t.room === "nice" ? list[list.length - 1] : list[Math.floor((list.length - 1) * 0.62)], of: list.length };
}
export function planner(t) {
  const p = PLACES[t.to], out = [...p.out], ins = [...p.in], eat = t.veg ? p.veg : p.eat;
  return Array.from({ length: t.days }, (_, i) => { const wet = t.wet.includes(i + 1), first = wet ? ins.shift() : out.shift(), second = t.slow ? null : i % 2 || wet ? eat[i % eat.length] : i === 0 ? eat[0] : ins.pop(); return { day: i + 1, wet, items: [first, second].filter(Boolean) }; });
}
export const WORK = { flights: (t) => flights(t), hotels: (t) => hotels(t), planner: (t) => planner(t) };
export const total = (t, a) => a.flights.pick.price * 2 + a.hotels.pick.rate * (t.days - 1);
export const clock = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
