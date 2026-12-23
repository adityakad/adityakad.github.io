/* Draws a sheet of embossed paper under one lamp. The dots have no ink: all you ever see is light and shadow. */
import { CELL, LINE, layout } from "./braille-core.js";

const tile = (seed) => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), d = x.createImageData(256, 256); let s = seed; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s / 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) * 510; } x.putImageData(d, 0, 0); return c; };
let grain, fibre;

/* size of the sheet in pixels for so many cells and lines, given the gap between dots */
export const size = (cols, rows, gap) => ({ w: Math.round((cols * CELL + 3.4) * gap), h: Math.round((rows * LINE + 1.7) * gap) });

/* o: { text, cols, rows, gap, lamp: {x, y}, spoil: 0..1, seed } */
export function emboss(ctx, W, H, o) {
  grain ??= tile(7); fibre ??= tile(99);
  const { gap, spoil: bad = 0 } = o, r = gap * 0.31, { w, h } = size(o.cols, o.rows, gap), lines = layout(o.text, o.cols).slice(0, o.rows), tilt = bad * 0.1;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(tilt); ctx.translate(-w / 2, -h / 2);
  const paper = new Path2D(); paper.roundRect(0, 0, w, h, gap * 0.35); ctx.fillStyle = "#f3e3c0"; ctx.fill(paper); ctx.clip(paper);
  ctx.globalAlpha = 0.05; ctx.fillStyle = ctx.createPattern(fibre, "repeat"); ctx.save(); ctx.scale(3, 1); ctx.fillRect(0, 0, w, h); ctx.restore(); ctx.globalAlpha = 1;
  /* a mug was here */
  if (bad > 0.5) { ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.strokeStyle = "#b98a58"; for (let i = 0; i < 7; i++) { ctx.globalAlpha = (bad - 0.5) * 0.36; ctx.lineWidth = gap * (0.12 + i * 0.13); ctx.beginPath(); ctx.ellipse(w * 0.74, h * 0.62, gap * 2.4, gap * 2.3, 0.4, 0.3, 6.1); ctx.stroke(); } ctx.restore(); }
  /* the lamp, in the paper's own coordinates */
  const lx0 = o.lamp.x - W / 2, ly0 = o.lamp.y - H / 2, c = Math.cos(tilt), s = Math.sin(tilt), lx = lx0 * c + ly0 * s + w / 2, ly = ly0 * c - lx0 * s + h / 2, high = gap * 2.1, reach = gap * 17;
  const x0 = (w - (o.cols * CELL - 1.5) * gap) / 2, y0 = (h - (o.rows * LINE - 2) * gap) / 2 + ((o.rows - lines.length) * LINE * gap) / 2;
  const each = (fn) => lines.forEach((line, j) => line.forEach((cell, i) => { for (const d of cell.dots) { const x = x0 + (i * CELL + (d > 3 ? 1 : 0)) * gap, y = y0 + (j * LINE + ((d - 1) % 3)) * gap, dx = lx - x, dy = ly - y, far = Math.hypot(dx, dy) || 1; fn(x, y, dx / far, dy / far, (far / Math.hypot(far, high)) ** 2 * (1 - 0.45 * bad), bright(far)); } }));
  const blob = (x, y, r2, rgb, stops) => { const q = ctx.createRadialGradient(x, y, 0, x, y, r2); stops.forEach(([at, al]) => q.addColorStop(at, `rgba(${rgb},${al})`)); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(x, y, r2, 0, 7); ctx.fill(); };
  const bright = (d) => 0.34 + 0.6 / (1 + (d / (reach * 0.67)) ** 2), dim = 1 - 0.35 * bad;
  /* how much light reaches each part of the sheet, then each dot's dark side and bright side */
  const light = ctx.createRadialGradient(lx, ly, 0, lx, ly, reach * 1.6); for (let i = 0; i <= 8; i++) { const v = bright((i / 8) * reach * 1.6) * dim; light.addColorStop(i / 8, `rgb(${Math.round(255 * v)},${Math.round(247 * v)},${Math.round((216 + 34 * (1 - v)) * v)})`); }
  ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
  each((x, y, ux, uy, k) => blob(x - ux * r * 0.62, y - uy * r * 0.62, r * 1.3, "46,20,62", [[0, 0.6 * k], [0.5, 0.42 * k], [1, 0]]));
  ctx.globalCompositeOperation = "source-over";
  each((x, y, ux, uy, k, v) => { blob(x + ux * r * 0.12, y + uy * r * 0.12, r * 0.95, "255,240,206", [[0, 0.2 * v * k], [0.8, 0.16 * v * k], [1, 0]]); blob(x + ux * r * 0.45, y + uy * r * 0.45, r * 0.8, "255,252,240", [[0, 0.95 * v * k], [0.4, 0.7 * v * k], [1, 0]]); });
  /* camera grain, worse in a bad photo */
  ctx.globalAlpha = 0.03 + bad * 0.26; const jump = ((o.seed || 1) * 97) % 256; ctx.translate(-jump, -((jump * 3) % 256)); ctx.fillStyle = ctx.createPattern(grain, "repeat"); ctx.fillRect(0, 0, w + 256, h + 256);
  ctx.restore();
}

/* what a camera would hand over: small, grey, and with the paper's outline */
const small = document.createElement("canvas"), sx = small.getContext("2d", { willReadFrequently: true });
export function photo(canvas, gap, want = 10) {
  const f = want / gap, w = small.width = Math.round(canvas.width * f), h = small.height = Math.round(canvas.height * f); sx.imageSmoothingQuality = "high"; sx.drawImage(canvas, 0, 0, w, h);
  const d = sx.getImageData(0, 0, w, h).data, grey = new Float32Array(w * h), mask = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { grey[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; mask[i] = d[i * 4 + 3] > 250 ? 1 : 0; }
  return { grey, mask, w, h, scale: 1 / f };
}
