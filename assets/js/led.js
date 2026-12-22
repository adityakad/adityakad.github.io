/* Seven-segment digits, shared by the fare meter and the heart-rate screen */
const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g", " ": "" };
const BARS = { a: "M3 1h10l-2 2H5z", b: "M14 2v9l-1 1-1-1V4z", c: "M14 14v9l-2-2v-7l1-1z", d: "M5 22h6l2 2H3z", e: "M2 14l1-1 1 1v7l-2 2z", f: "M2 2l2 2v7l-1 1-1-1z", g: "M4 12l1-1h6l1 1-1 1H5z" };
export function led(el, text) {
  if (el.dataset.now === text) return;
  el.dataset.now = text;
  el.innerHTML = [...text].map((ch) => {
    if (ch === ":") return '<svg viewBox="0 0 6 25" class="led__dot"><circle cx="3" cy="8" r="1.7"/><circle cx="3" cy="17" r="1.7"/></svg>';
    if (ch === ".") return '<svg viewBox="0 0 6 25" class="led__dot"><circle cx="3" cy="22.500" r="1.7"/></svg>';
    return '<svg viewBox="0 0 16 25">' + Object.keys(BARS).map((k) => `<path d="${BARS[k]}"${SEG[ch].includes(k) ? "" : ' opacity=".12"'}/>`).join("") + "</svg>";
  }).join("");
}
