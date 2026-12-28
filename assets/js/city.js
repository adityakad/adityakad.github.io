/* A toy Bengaluru. One ring road, thirteen places: the ADITYA sign, then one building per project.
   Everything is built from code at load time: no models, no textures except painted signs. */
import * as THREE from "three";
import { DOTS } from "./braille-core.js";

const TAU = Math.PI * 2;
const PLACES = 13;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const mod = (a, n) => ((a % n) + n) % n;

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- colours ---------- */
const C = {
  ink: "#1c1433", white: "#fffaf0", cream: "#f7e6c4", yellow: "#ffc61a", green: "#0b7a4b", pink: "#e8488a",
  red: "#e0314b", blue: "#1e7fc2", purple: "#6b2c91", teal: "#1fa8a0", orange: "#f58a3c", glass: "#8fc4de",
  road: "#4b4a61", kerb: "#d9d3cf", path: "#e8d9c6", grass: "#7fc06a", grass2: "#6bb05f", water: "#58b8cf", wood: "#8a5a3c"
};
const HOUSES = ["#f8e2bd", "#f4b69c", "#e98876", "#9ad1c5", "#f7cf63", "#c9b4e6", "#fff6e6", "#8bb9e2", "#f0a3c2", "#f3efe6"];
const rgb = {};
const lin = (hex) => rgb[hex] || (rgb[hex] = new THREE.Color(hex).toArray());

/* ---------- Kit: collects shapes into one flat-shaded mesh, so a whole district is one draw call ---------- */
const units = {};
const unit = (key, make) => {
  if (!units[key]) { const g = make(); units[key] = g.index ? g.toNonIndexed() : g; }
  return units[key];
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.base = new THREE.Matrix4(); }
  at(matrix) { this.base = matrix || new THREE.Matrix4(); return this; }
  tri(a, b, c, col) {
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) { this.nor.push(nx, ny, nz); this.col.push(col[0], col[1], col[2]); }
  }
  flat(a, b, c, d, hex) { // a level quad, always facing up
    const col = lin(hex);
    for (const v of [a, b, c, d]) v.applyMatrix4(this.base);
    const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0;
    if (up) { this.tri(a, b, c, col); this.tri(a, c, d, col); } else { this.tri(a, c, b, col); this.tri(a, d, c, col); }
  }
  add(geo, hex, x, y, z, sx, sy, sz, o = {}) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz)).premultiply(this.base);
    const g = geo.attributes.position, col = lin(hex);
    for (let i = 0; i < g.count; i += 3) {
      _a.fromBufferAttribute(g, i).applyMatrix4(_m);
      _b.fromBufferAttribute(g, i + 1).applyMatrix4(_m);
      _c.fromBufferAttribute(g, i + 2).applyMatrix4(_m);
      this.tri(_a, _b, _c, col);
    }
    return this;
  }
  /* y is always the bottom of the shape */
  box(w, h, d, x, y, z, c, o) { return this.add(unit("box", () => new THREE.BoxGeometry(1, 1, 1)), c, x, y + h / 2, z, w, h, d, o); }
  cyl(rTop, rBot, h, x, y, z, c, o = {}) {
    const seg = o.seg || 12, k = rTop / rBot;
    return this.add(unit(`cyl${k.toFixed(3)}-${seg}`, () => new THREE.CylinderGeometry(k, 1, 1, seg)), c, x, y + h / 2, z, rBot, h, rBot, o);
  }
  ball(r, x, y, z, c, o = {}) {
    const d = o.d === undefined ? 1 : o.d;
    return this.add(unit(`ico${d}`, () => new THREE.IcosahedronGeometry(1, d)), c, x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), o);
  }
  dome(r, x, y, z, c, o = {}) { return this.add(unit("dome", () => new THREE.SphereGeometry(1, 14, 6, 0, TAU, 0, Math.PI / 2)), c, x, y, z, r, r * (o.sy || 1), r); }
  /* extrude a side profile: points are [x, y], depth is along z and centred */
  slab(points, depth, x, y, z, c, o = {}) {
    const s = new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], p[1])));
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    if (g.index) g = g.toNonIndexed();
    return this.add(g, c, x, y, z, 1, 1, 1, o);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/* ---------- the ring road, measured by distance so the auto keeps an even speed ---------- */
const ROAD = (() => {
  const N = 1440, xs = [], zs = [], len = [0];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU, r = 76 + 3 * Math.sin(3 * a + 0.6) + 2 * Math.sin(2 * a + 2);
    xs.push(Math.cos(a) * r); zs.push(Math.sin(a) * r);
    if (i) len.push(len[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  }
  const total = len[N];
  function at(u, off = 0) {
    const want = mod(u, 1) * total;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (len[mid] <= want) lo = mid; else hi = mid; }
    const t = (want - len[lo]) / (len[hi] - len[lo]);
    const ang = (i) => { const p = mod(i - 1, N), n = mod(i + 1, N); return [xs[n] - xs[p], zs[n] - zs[p]]; };
    const d0 = ang(lo), d1 = ang(hi);
    let dx = lerp(d0[0], d1[0], t), dz = lerp(d0[1], d1[1], t);
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    // outward is on the left of travel: in India you drive on the left, so the buildings are on the auto's side
    return { x: lerp(xs[lo], xs[hi], t) + dz * off, z: lerp(zs[lo], zs[hi], t) - dx * off, dx, dz, ox: dz, oz: -dx };
  }
  return { at, total };
})();

/* a frame standing beside the road: x along the road, y up, z towards the middle of the ring */
function frameAt(u, off, turn = 0) {
  const a = ROAD.at(u, off);
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(a.dx, 0, a.dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-a.ox, 0, -a.oz))
    .setPosition(a.x, 0, a.z).multiply(new THREE.Matrix4().makeRotationY(turn));
}

function band(kit, o1, o2, y, hex, { from = 0, to = 1, steps = 320, pick } = {}) {
  for (let i = 0; i < steps; i++) {
    const c = pick ? pick(i) : hex;
    if (!c) continue;
    const a = ROAD.at(lerp(from, to, i / steps), 0), b = ROAD.at(lerp(from, to, (i + 1) / steps), 0);
    const v = (p, o) => new THREE.Vector3(p.x + p.ox * o, y, p.z + p.oz * o);
    kit.flat(v(a, o1), v(a, o2), v(b, o2), v(b, o1), c);
  }
}

/* a wall that follows the road; it faces the middle of the ring, or away from it */
function wall(kit, off, y0, y1, hex, outward, steps = 320) {
  const col = lin(hex);
  for (let i = 0; i < steps; i++) {
    const a = ROAD.at(i / steps, 0), b = ROAD.at((i + 1) / steps, 0), v = (p, y) => new THREE.Vector3(p.x + p.ox * off, y, p.z + p.oz * off);
    const q = [v(a, y0), v(b, y0), v(b, y1), v(a, y1)]; if (outward) q.reverse();
    kit.tri(q[0], q[1], q[2], col); kit.tri(q[0], q[2], q[3], col);
  }
}

/* ---------- time of day: the ride starts at breakfast and ends at night ---------- */
const DAY = [
  // at, sky top, horizon, sun, sunPower, fill top, fill ground, fillPower, night, fogNear, fogFar, sun height, clock (hours)
  [0.0, "#6fc3e8", "#ffdcc4", "#ffe2b8", 2.7, "#dff0ff", "#e6b89a", 1.75, 0, 62, 250, 0.62, 7.0],
  [1.0, "#5bbdea", "#ffe6cf", "#fff0d2", 2.9, "#e2f3ff", "#cfc09a", 1.75, 0, 70, 280, 0.75, 8.5],
  [2.5, "#3aa9e6", "#cfeef5", "#fff8e6", 3.0, "#e6f6ff", "#b9cf9a", 1.8, 0, 80, 300, 0.95, 11.5],
  [8.0, "#48b0e4", "#e2f2e6", "#fff4d6", 3.0, "#e8f5ff", "#c9cf9a", 1.7, 0, 80, 300, 0.85, 14.0],
  [9.2, "#6cb7dc", "#ffe2a0", "#ffd98a", 3.0, "#ffeccb", "#d8a878", 1.6, 0.04, 70, 270, 0.55, 16.5],
  [10.2, "#5d7fc4", "#ffb072", "#ffae62", 2.8, "#ffd3b8", "#b0708a", 1.45, 0.3, 62, 250, 0.42, 18.0],
  [11.0, "#5a4fa0", "#f77f7a", "#ff8f6a", 2.2, "#e8a8c4", "#74508a", 1.35, 0.7, 60, 240, 0.4, 18.75],
  [12.0, "#2a2064", "#9a5298", "#b9a4ff", 1.6, "#9a8ce0", "#553c7c", 1.6, 1, 60, 240, 0.7, 19.75],
  [13.0, "#150f3c", "#4c378c", "#aab0ff", 1.5, "#8482da", "#443470", 1.55, 1, 60, 240, 0.7, 21.5]
].map((k) => ({ at: k[0], c: [k[1], k[2], k[3], k[5], k[6]].map((h) => new THREE.Color(h)), n: [k[4], k[7], k[8], k[9], k[10], k[11], k[12]] }));

function dayAt(p) {
  let i = 0;
  while (i < DAY.length - 2 && DAY[i + 1].at <= p) i++;
  const a = DAY[i], b = DAY[i + 1], t = clamp((p - a.at) / (b.at - a.at), 0, 1);
  return { c: a.c.map((c, j) => c.clone().lerp(b.c[j], t)), n: a.n.map((v, j) => lerp(v, b.n[j], t)) };
}

/* how the camera frames each place: height of the point it looks at, how much must fit, elevation, turn */
const SHOTS = [
  { h: 4.4, w: 38, tall: 15, el: 0.15, yaw: 0.16, out: 14.4 },
  { h: 5.6, w: 33, tall: 19, el: 0.3, yaw: -0.2, out: 12 },
  { h: 2.0, w: 31, tall: 17, el: 0.52, yaw: 0.16, out: 14 },
  { h: 2.2, w: 31, tall: 17, el: 0.47, yaw: -0.2, out: 14 },
  { h: 7.6, w: 31, tall: 23, el: 0.2, yaw: 0.14, out: 13 },
  { h: 6.9, w: 33, tall: 21, el: 0.17, yaw: -0.12, out: 13 },
  { h: 8.2, w: 34, tall: 23, el: 0.15, yaw: 0.14, out: 13 },
  { h: 5.4, w: 33, tall: 19, el: 0.2, yaw: -0.16, out: 13 },
  { h: 7.7, w: 27, tall: 24, el: 0.22, yaw: 0.2, out: 13 },
  { h: 5.4, w: 31, tall: 18, el: 0.25, yaw: -0.24, out: 13 },
  { h: 9.8, w: 29, tall: 28, el: 0.22, yaw: 0.26, out: 13 },
  { h: 5.4, w: 28, tall: 18, el: 0.24, yaw: -0.2, out: 13 },
  { h: 6.0, w: 29, tall: 19, el: 0.2, yaw: 0.16, out: 13 }
];

/* ---------- painted signs ---------- */
function paint(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const FONT = '"Anek Kannada","Anek Latin","Nirmala UI",sans-serif';

export function createCity(canvas, options = {}) {
  const R = rng(560001); // Bengaluru's first PIN code
  const pick = (list) => list[Math.floor(R() * list.length)];
  const small = !!options.small;
  const festive = { on: !!options.festive, newYear: !!options.newYear };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: !!options.keep });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#ffffff", 60, 260);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 700);

  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const windowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#ffbe5c", emissiveIntensity: 0 });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const solid = new Kit(), ground = new Kit(), lit = new Kit(), dark = new Kit(), glow = new Kit();
  const kits = [solid, ground, lit, dark, glow];
  const stand = (m) => kits.forEach((k) => k.at(m));
  const win = (w, h, d, x, y, z, o) => (R() < 0.68 ? lit : dark).box(w, h, d, x, y, z, C.glass, o);

  const mesh = (build, mat = solidMat, shadow = true) => {
    const k = new Kit(); build(k);
    const m = new THREE.Mesh(k.geometry(), mat);
    m.castShadow = shadow; m.receiveShadow = shadow;
    return m;
  };
  const ticks = []; // (time, dt, howClose 0..1, night)

  /* ----- plants, people, small buildings ----- */
  const BLOOM = [["#f29ac0", "#ffc4dc", "#e873a8"], ["#f29ac0", "#ffb3d1", "#ea82b0"], ["#5fae62", "#7cc470", "#4a9a5b"], ["#4f9f63", "#6db96c", "#3f8d58"], ["#a892de", "#c4b2ee", "#8d78cc"], ["#f2734a", "#ff9a5e", "#e25a3c"]];
  function tree(x, z, s = 1, kind = pick([0, 0, 1, 1, 2, 2, 3, 4, 5]), d = 1) {
    const c = BLOOM[kind], a = R() * TAU;
    solid.cyl(0.14 * s, 0.24 * s, 1.9 * s, x, 0, z, C.wood, { seg: 6, ry: a });
    solid.ball(1.15 * s, x, 2.5 * s, z, c[0], { d, ry: a, sy: 0.82 });
    solid.ball(0.85 * s, x + Math.cos(a) * 0.85 * s, 2.15 * s, z + Math.sin(a) * 0.85 * s, c[2], { d, ry: a * 2, sy: 0.8 });
    solid.ball(0.8 * s, x - Math.cos(a) * 0.7 * s, 2.85 * s, z - Math.sin(a) * 0.6 * s, c[1], { d, ry: a * 3, sy: 0.8 });
    if (kind < 2) for (let i = 0; i < 4; i++) { // fallen petals
      const t = R() * TAU, r = (0.6 + R() * 1.1) * s;
      ground.cyl(0.2 * s, 0.2 * s, 0.02, x + Math.cos(t) * r, 0.34, z + Math.sin(t) * r, c[1], { seg: 5 });
    }
  }
  function palm(x, z, s = 1) {
    const lean = (R() - 0.5) * 0.24;
    for (let i = 0; i < 5; i++) solid.cyl(0.13 * s, 0.17 * s, 1.15 * s, x + Math.sin(lean) * i * 1.1 * s, i * 1.1 * s, z, i % 2 ? "#a9805c" : "#9a7150", { seg: 6, rz: -lean });
    const tx = x + Math.sin(lean) * 5.4 * s, ty = 5.6 * s;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + R() * 0.3;
      solid.box(1.7 * s, 0.07 * s, 0.42 * s, tx + Math.cos(a) * 0.8 * s, ty, z - Math.sin(a) * 0.8 * s, i % 2 ? "#4c9c55" : "#62b35f", { ry: a, rz: 0 });
      solid.box(1.3 * s, 0.07 * s, 0.32 * s, tx + Math.cos(a) * 2.05 * s, ty - 0.55 * s, z - Math.sin(a) * 2.05 * s, i % 2 ? "#57a65b" : "#3f8d4e", { ry: a, rz: -0.85 });
    }
    for (let i = 0; i < 3; i++) solid.ball(0.2 * s, tx + Math.cos(i * 2.1) * 0.25 * s, ty - 0.25 * s, z + Math.sin(i * 2.1) * 0.25 * s, "#7a5a34", { d: 0 });
  }
  const SHIRTS = [C.red, C.yellow, C.blue, C.pink, C.teal, C.white, C.orange, C.purple];
  const SKIN = ["#8d5a3b", "#a86f49", "#c48a5e", "#74482f"];
  function person(k, x, z, y = 0.3, shirt = pick(SHIRTS), s = 1) {
    k.cyl(0.15 * s, 0.2 * s, 0.5 * s, x, y, z, "#3a3556", { seg: 7 });
    k.cyl(0.17 * s, 0.24 * s, 0.55 * s, x, y + 0.45 * s, z, shirt, { seg: 7 });
    k.ball(0.18 * s, x, y + 1.2 * s, z, pick(SKIN), { d: 1 });
    k.ball(0.185 * s, x, y + 1.27 * s, z - 0.03 * s, "#241a26", { d: 1, sy: 0.75 });
  }
  function house(x, z, w, h, d, { ry = 0, color = pick(HOUSES), near = true } = {}) {
    const keep = solid.base;
    stand(keep.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z)));
    solid.box(w, h, d, 0, 0, 0, color);
    solid.box(w + 0.35, 0.3, d + 0.35, 0, h, 0, "#fff3e0");
    const floors = Math.max(1, Math.floor(h / 1.9)), cols = Math.max(2, Math.floor(w / 1.5));
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      if (R() < 0.1) continue;
      const wx = (c + 0.5 - cols / 2) * (w / cols), wy = 0.65 + f * (h / floors);
      win(0.72, 0.95, 0.12, wx, wy, d / 2);
      if (near && R() < 0.35) solid.box(1.05, 0.12, 0.5, wx, wy - 0.18, d / 2 + 0.2, "#fff3e0");
    }
    if (near) {
      const side = Math.max(1, Math.floor(d / 1.8));
      for (let f = 0; f < floors; f++) for (let c = 0; c < side; c++) for (const sx of [-1, 1]) win(0.12, 0.95, 0.72, sx * w / 2, 0.65 + f * (h / floors), (c + 0.5 - side / 2) * (d / side));
    }
    // the black water tank on every roof in town
    if (R() < 0.75) {
      const tx = (R() - 0.5) * w * 0.5, tz = (R() - 0.5) * d * 0.4;
      solid.box(0.9, 0.5, 0.9, tx, h + 0.3, tz, "#c9b8a6");
      solid.cyl(0.42, 0.5, 0.85, tx, h + 0.8, tz, "#2b2838", { seg: 10 });
    }
    if (R() < 0.3) solid.box(w * 0.4, 1, d * 0.4, w * 0.2, h + 0.3, -d * 0.15, color);
    stand(keep);
  }
  function crowd(x0, x1, y, z, n) { for (let i = 0; i < n; i++) { const x = lerp(x0, x1, (i + 0.5) / n) + (R() - 0.5) * 0.2; if (R() < 0.15) continue; solid.box(0.42, 0.5, 0.36, x, y, z, pick(SHIRTS)); solid.ball(0.19, x, y + 0.68, z, pick(SKIN), { d: 0 }); } }
  function awning(x, y, z, w, d, a, b) {
    const n = Math.round(w / 0.7);
    for (let i = 0; i < n; i++) solid.box(w / n, 0.1, d, x + (i + 0.5 - n / 2) * (w / n), y, z, i % 2 ? a : b, { rx: 0.42 });
  }

  /* ----- the land ----- */
  stand();
  ground.add(unit("plain", () => new THREE.CircleGeometry(1, 60)), "#a9cf86", 0, -0.12, 0, 420, 420, 1, { rx: -Math.PI / 2 });
  { // park inside the ring, with a lake
    const rim = [], N = 120;
    for (let i = 0; i < N; i++) { const a = ROAD.at(i / N, -5.6); rim.push(new THREE.Vector3(a.x, 0.06, a.z)); }
    const mid = () => new THREE.Vector3(0, 0.06, 0);
    for (let i = 0; i < N; i++) { ground.flat(mid(), rim[i].clone(), rim[(i + 1) % N].clone(), mid(), C.grass); }
    const lake = (r, y, c) => { for (let i = 0; i < 64; i++) { const v = (j) => { const a = (j / 64) * TAU, q = r + 1.6 * Math.sin(3 * a) + 1.1 * Math.sin(5 * a + 1); return new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q); }; ground.flat(new THREE.Vector3(0, y, 0), v(i), v(i + 1), new THREE.Vector3(0, y, 0), c); } };
    lake(22.5, 0.1, "#ead9b0"); lake(21.2, 0.14, C.water); lake(15, 0.16, "#6cc6da");
    for (let i = 0; i < 26; i++) { const a = R() * TAU, r = 8 + R() * 11; ground.cyl(0.5, 0.5, 0.03, Math.cos(a) * r, 0.18, Math.sin(a) * r, "#4fa46a", { seg: 7 }); if (R() < 0.5) solid.ball(0.2, Math.cos(a) * r, 0.34, Math.sin(a) * r, C.pink, { d: 0 }); }
  }
  band(ground, 6.2, 34, 0.02, C.grass2);
  band(ground, 34, 125, 0.0, "#d8c7a6");
  band(ground, -5.7, 5.7, 0.2, C.kerb);
  band(ground, -4.1, 4.1, 0.24, C.road);
  band(ground, -6.3, -4.3, 0.3, C.path);
  band(ground, 4.3, 6.6, 0.3, C.path);
  { const n = Math.round(ROAD.total / 1.9) * 2; band(ground, -0.09, 0.09, 0.26, null, { steps: n, pick: (i) => (i % 2 ? null : C.white) }); }
  band(ground, 3.78, 3.92, 0.26, C.yellow);
  for (let i = 0; i < PLACES; i++) for (let j = 0; j < 7; j++) { // zebra crossing before each stop
    const u = i / PLACES - 7.5 / ROAD.total, o = -3.4 + j * 1.13;
    band(ground, o, o + 0.62, 0.262, C.white, { from: u, to: u + 2.1 / ROAD.total, steps: 1 });
  }

  /* ----- metro line behind the plots ----- */
  const RAIL = 33, RAILY = 6.8;
  {
    const n = 40;
    for (let i = 0; i < n; i++) {
      stand(frameAt((i + 0.5) / n, RAIL));
      solid.cyl(0.62, 0.78, RAILY - 0.9, 0, 0, 0, "#cfc8d4", { seg: 10 });
      solid.box(1.2, 0.9, 3.6, 0, RAILY - 1, 0, "#dbd5df");
    }
    stand();
    band(solid, RAIL - 1.7, RAIL + 1.7, RAILY + 0.2, "#d6d0dc");
    for (const side of [-1, 1]) {
      const o = RAIL + side * 1.75, out = side > 0;
      wall(solid, o, RAILY - 0.35, RAILY + 0.25, "#efeaf2", out); wall(solid, o, RAILY + 0.25, RAILY + 0.85, C.purple, out);
      wall(solid, o - side * 0.2, RAILY + 0.2, RAILY + 0.85, "#8a4ab4", !out); band(solid, o - 0.1 - side * 0.1, o + 0.1 - side * 0.1, RAILY + 0.85, "#8a4ab4");
    }
    const cars = [0, 1, 2, 3].map((i) => {
      const g = new THREE.Group();
      g.add(mesh((k) => {
        k.box(8.2, 2, 2.3, 0, 0.5, 0, "#f4f1f7"); k.box(8.24, 0.34, 2.34, 0, 0.75, 0, C.purple); k.box(8, 0.25, 2, 0, 2.45, 0, "#cfc8d4");
        if (i === 0) k.box(0.5, 1.5, 2.1, 4.2, 0.6, 0, C.purple);
      }));
      g.add(mesh((k) => { for (let j = 0; j < 6; j++) for (const s of [-1, 1]) k.box(0.85, 0.8, 0.06, -3.2 + j * 1.28, 1.35, s * 1.17, C.glass); }, windowMat, false));
      scene.add(g); return g;
    });
    ticks.push((t) => cars.forEach((g, i) => {
      const a = ROAD.at(0.88 + t * 0.021 - (i * 8.6) / (ROAD.total * 1.62), RAIL);
      g.position.set(a.x, RAILY + 0.25, a.z); g.rotation.y = -Math.atan2(a.dz, a.dx);
    }));
  }

  /* ----- the rest of the city ----- */
  for (let i = 0; i < PLACES; i++) { // houses and trees between the plots
    const u = (i + 0.5) / PLACES;
    stand(frameAt(u, 13));
    house(-3.6, -1, 5, 3.6 + R() * 2.4, 5); house(2.4, -2, 5.4, 5 + R() * 2.6, 5.6);
    awning(-3.6, 2.2, 1.9, 4.6, 1.1, C.white, pick([C.red, C.green, C.blue, C.pink]));
    stand(frameAt(u, 23)); house(-3.5, 0, 6, 6 + R() * 3, 5); house(4, -1, 5.5, 5 + R() * 3, 5);
    stand();
  }
  for (let ring = 0; ring < 4; ring++) {
    const off = [42, 53, 67, 84][ring], n = [54, 58, 60, 56][ring];
    for (let i = 0; i < n; i++) {
      const u = (i + R() * 0.5) / n, behindSign = Math.min(u, 1 - u) < 0.052 && ring < 3;
      if (behindSign) continue;
      stand(frameAt(u, off + R() * 5));
      const tall = R() < 0.13 + ring * 0.05, w = 5 + R() * 4;
      house(0, 0, w, tall ? 13 + R() * 11 : 4.5 + R() * 5.5, 5 + R() * 3, { near: false, color: tall ? pick(["#bcd9ea", "#e8eef4", "#d6c4ea", "#f3dcc0"]) : undefined });
      if (R() < 0.6) tree(w * 0.8, 3, 1.3 + R() * 0.8, undefined, 0);
    }
  }
  stand();
  for (let i = 0; i < 26; i++) { // hills in the haze
    const a = (i / 26) * TAU + R() * 0.2, r = 205 + R() * 70, s = 34 + R() * 34;
    solid.add(unit("hill", () => new THREE.SphereGeometry(1, 9, 5, 0, TAU, 0, Math.PI / 2)), pick(["#7fb59a", "#8fbf9b", "#74a898"]), Math.cos(a) * r, -1, Math.sin(a) * r, s, 14 + R() * 20, s, { ry: R() * 3 });
  }

  { // Vidhana Soudha, roughly, behind the ADITYA sign
    stand(frameAt(0.004, 60));
    const stone = "#f1e4cd", shade = "#ddcbae";
    solid.box(46, 1.2, 14, 0, 0, 0, shade); solid.box(43, 9, 10, 0, 1.2, 0, stone); solid.box(45, 0.8, 11.4, 0, 10.2, 0, shade);
    solid.box(14, 12.5, 13, 0, 1.2, 0, stone); solid.box(15.4, 0.9, 14, 0, 13.7, 0, shade);
    for (let i = 0; i < 8; i++) solid.cyl(0.42, 0.5, 10.6, -6 + i * 1.72, 2.4, 7.2, "#fff6e6", { seg: 8 });
    solid.box(14, 1.2, 2.6, 0, 1.2, 7.6, shade); solid.box(14, 0.9, 2.4, 0, 12.9, 7.4, shade);
    for (let f = 0; f < 3; f++) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) win(0.95, 1.7, 0.2, s * (8.6 + i * 1.45), 2.2 + f * 2.75, 5.05);
    for (const [x, r, y] of [[-20.5, 1.9, 11], [20.5, 1.9, 11], [-6, 1.5, 14.6], [6, 1.5, 14.6]]) { solid.cyl(r, r, 1.6, x, y, 0, stone, { seg: 12 }); solid.dome(r * 1.12, x, y + 1.6, 0, shade); solid.cyl(0.05, 0.2, 1, x, y + 1.6 + r, 0, C.yellow, { seg: 6 }); }
    solid.cyl(3.9, 3.9, 3, 0, 14.6, 0, stone, { seg: 16 }); for (let i = 0; i < 12; i++) solid.cyl(0.25, 0.25, 3, Math.cos(i / 12 * TAU) * 4.1, 14.6, Math.sin(i / 12 * TAU) * 4.1, "#fff6e6", { seg: 6 });
    solid.cyl(4.7, 4.7, 0.5, 0, 17.6, 0, shade, { seg: 16 }); solid.dome(4.3, 0, 18.1, 0, "#e9d9bb", { sy: 0.95 });
    solid.cyl(0.5, 0.8, 1, 0, 22, 0, C.yellow, { seg: 8 }); solid.cyl(0.07, 0.07, 4, 0, 23, 0, "#e8e2d6", { seg: 5 });
    solid.box(1.8, 0.4, 0.06, 0.95, 26.4, 0, "#ff9933"); solid.box(1.8, 0.4, 0.06, 0.95, 26, 0, "#ffffff"); solid.box(1.8, 0.4, 0.06, 0.95, 25.6, 0, "#138808");
    for (let i = 0; i < 10; i++) if (Math.abs(i - 4.5) > 1) tree(-24 + i * 5.3, 11, 1.5 + R() * 0.4, pick([0, 1, 2]), 0);
    stand();
  }

  for (let i = 0; i < 60; i++) { // trees along both pavements; the inner ones stay low so they never block the view
    const u = (i + 0.5) / 60, near = Math.abs(mod(u * PLACES + 0.5, 1) - 0.5);
    if (near > 0.2 && Math.abs(u * PLACES - 1.45) > 0.13) { const a = ROAD.at(u, 7.6); tree(a.x, a.z, 1.05 + R() * 0.35); }
    if (near > 0.13 && R() < 0.8) { const b = ROAD.at(u + 0.004, -8 - R() * 3); tree(b.x, b.z, 0.7 + R() * 0.25); }
  }
  for (let i = 0; i < 34; i++) { const u = R(), a = ROAD.at(u, -12 - R() * 12); tree(a.x, a.z, 0.75 + R() * 0.35); }
  for (let i = 0; i < 22; i++) { const a = ROAD.at(R(), -7.2); solid.box(1.5, 0.12, 0.5, a.x, 0.6, a.z, C.wood, { ry: -Math.atan2(a.dz, a.dx) }); solid.box(1.5, 0.5, 0.1, a.x + a.ox * 0.24, 0.72, a.z + a.oz * 0.24, C.wood, { ry: -Math.atan2(a.dz, a.dx) }); }

  const pools = []; // pools of light under the street lamps
  for (let i = 0; i < 54; i++) {
    const u = (i + 0.25) / 54; if (Math.abs(mod(u * PLACES + 0.5, 1) - 0.5) < 0.2 || Math.abs(u * PLACES - 1.5) < 0.16) continue; stand(frameAt(u, 6.1));
    solid.cyl(0.06, 0.1, 4.6, 0, 0.3, 0, "#3b3553", { seg: 6 }); solid.box(0.12, 0.12, 1.7, 0, 4.8, 0.75, "#3b3553"); glow.box(0.34, 0.12, 0.8, 0, 4.7, 1.4, "#fff0c2");
    const a = ROAD.at(u, 3.6); pools.push(a);
  }
  stand();
  const soft = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,.95)"); r.addColorStop(0.35, "rgba(255,255,255,.42)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const poolMat = new THREE.MeshBasicMaterial({ map: soft, color: "#ffb65a", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), poolMat, pools.length);
  pools.forEach((a, i) => poolMesh.setMatrixAt(i, new THREE.Matrix4().setPosition(a.x, 0.36, a.z)));
  poolMesh.frustumCulled = false; scene.add(poolMesh);

  /* ----- the thirteen places ----- */
  const OFF = 18; // how far a plot's centre sits from the road
  const places = [];
  const group = (i) => { const g = new THREE.Group(); g.applyMatrix4(frameAt(i / PLACES, OFF)); scene.add(g); return g; };
  const plot = (i, color, w = 29, d = 21) => { stand(frameAt(i / PLACES, OFF)); ground.box(w, 0.3, d, 0, 0, 0, color); return group(i); };
  const close = (i) => () => places[i];
  for (let i = 0; i < PLACES; i++) places.push(0);

  // 0. the sign: ADITYA in painted letters
  const letters = [];
  const letterFace = new THREE.MeshLambertMaterial({ color: C.yellow, emissive: "#ff9d1c", emissiveIntensity: 0 });
  const letterSide = new THREE.MeshLambertMaterial({ color: C.red, emissive: "#8c0f2c", emissiveIntensity: 0 });
  {
    const g = plot(0, C.path, 38, 21);
    const P = (pts, hole) => { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p)))); return s; };
    const A = () => [P([[0, 0], [1.55, 6], [3.25, 6], [4.8, 0], [3.25, 0], [2.98, 1.15], [1.82, 1.15], [1.55, 0]], [[2.12, 2.45], [2.68, 2.45], [2.4, 3.75]]), 4.8];
    const D = () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 6); s.lineTo(1.7, 6); s.bezierCurveTo(5.4, 6, 5.4, 0, 1.7, 0); const h = new THREE.Path(); h.moveTo(1.55, 1.5); h.lineTo(1.75, 1.5); h.bezierCurveTo(3.35, 1.5, 3.35, 4.5, 1.75, 4.5); h.lineTo(1.55, 4.5); s.holes.push(h); return [s, 4.5]; };
    const I = () => [P([[0, 0], [0, 6], [1.6, 6], [1.6, 0]]), 1.6];
    const T = () => [P([[1.4, 0], [1.4, 4.5], [0, 4.5], [0, 6], [4.4, 6], [4.4, 4.5], [3, 4.5], [3, 0]]), 4.4];
    const Y = () => [P([[1.6, 0], [1.6, 2.3], [0, 6], [1.72, 6], [2.4, 4.1], [3.08, 6], [4.8, 6], [3.2, 2.3], [3.2, 0]]), 4.8];
    const word = [A(), D(), I(), T(), Y(), A()], gap = 0.55;
    let x = -(word.reduce((s, w) => s + w[1], 0) + gap * 5) / 2;
    word.forEach(([shape, w], i) => {
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.7, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 1, curveSegments: 10 });
      geo.translate(-w / 2, 0, -0.85);
      const m = new THREE.Mesh(geo, [letterFace, letterSide]);
      m.castShadow = m.receiveShadow = true;
      m.position.set(x + w / 2, 1.3, 3.2); m.userData = { letter: i, hop: 0, v: 0 };
      x += w + gap; g.add(m); letters.push(m);
    });
    solid.box(31, 0.55, 5.4, 0, 0.3, 3.2, C.white); solid.box(29.4, 0.5, 4.2, 0, 0.8, 3.2, C.pink);
    for (let i = 0; i < 46; i++) { const fx = -15 + i * 0.67; solid.ball(0.36, fx, 0.55, 6.5 + (i % 2) * 0.35, i % 3 ? "#ffa51f" : "#fff1d6", { d: 0 }); solid.ball(0.3, fx + 0.3, 0.46, 7.3, "#5aa85e", { d: 0 }); }
    for (const [tx, tz, s, k] of [[-17, -1, 1.9, 0], [-13, -6, 2.1, 1], [-7, -7, 1.8, 0], [6, -7, 1.8, 1], [12.5, -5.5, 2.2, 0], [17.5, 0, 1.8, 1]]) tree(tx, tz, s, k);
    palm(-18.5, 5, 1.25); palm(18.8, 5.5, 1.35); palm(20.4, 1, 1.1);
    // station-style name board
    const board = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.2), new THREE.MeshBasicMaterial({ map: paint(520, 220, (c, w, h) => {
      c.fillStyle = C.yellow; c.fillRect(0, 0, w, h); c.strokeStyle = C.ink; c.lineWidth = 10; c.strokeRect(12, 12, w - 24, h - 24);
      c.fillStyle = C.ink; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 82px ${FONT}`; c.fillText("ಬೆಂಗಳೂರು", w / 2, 84); c.font = `800 50px ${FONT}`; c.fillText("BENGALURU", w / 2, 165);
    }) }));
    board.position.set(13.8, 3.3, 8.3); board.rotation.y = -0.1; g.add(board);
    solid.box(0.2, 4.2, 0.2, 11.6, 0.3, 8.1, "#3b3553"); solid.box(0.2, 4.2, 0.2, 16, 0.3, 8.1, "#3b3553");
    // darshini: standing-room coffee
    solid.box(4.6, 3, 3, -14.6, 0.3, 6.4, C.cream); solid.box(5, 0.3, 3.4, -14.6, 3.3, 6.4, C.green); lit.box(3.4, 1.2, 0.1, -14.6, 1.5, 7.92, C.glass); awning(-14.6, 3, 8.4, 4.8, 1.2, C.white, C.green);
    solid.cyl(0.55, 0.55, 0.1, -11.3, 1.35, 8, C.white, { seg: 10 }); solid.cyl(0.06, 0.06, 1.05, -11.3, 0.3, 8, "#3b3553", { seg: 6 }); person(solid, -10.7, 7.6); person(solid, -12, 8.4);
    ticks.push((t, dt) => letters.forEach((m, i) => {
      const u = m.userData; u.v += (-u.hop * 90 - u.v * 7) * dt; u.hop += u.v * dt;
      m.position.y = 1.3 + Math.max(-0.12, u.hop); m.rotation.z = u.hop * 0.05 * (i % 2 ? 1 : -1); m.scale.y = 1 + clamp(u.hop, -0.12, 0.5) * 0.12;
    }));
  }

  // 1. travel assistant: an airport where three planes fly together
  {
    const g = plot(1, "#cdd2dc", 31), near = close(1);
    solid.box(21, 4.2, 6.5, -1.5, 0.3, -5, C.white); solid.box(21.4, 0.5, 7, -1.5, 4.5, -5, C.teal);
    for (let i = 0; i < 14; i++) { lit.box(1.22, 2.9, 0.16, -11.2 + i * 1.5, 0.95, -1.72, C.glass); }
    for (let i = 0; i < 5; i++) solid.add(unit("vault", () => new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, -Math.PI / 2, Math.PI)), i % 2 ? "#fff" : "#ffd9e6", -9.9 + i * 4.2, 5, -5, 2.05, 7.4, 1.7, { rx: -Math.PI / 2 });
    solid.cyl(0.95, 1.35, 10, 12, 0.3, -5, C.white, { seg: 12 }); solid.cyl(1, 1, 0.8, 12, 6.5, -5, C.pink, { seg: 12 }); lit.cyl(2.5, 1.7, 2, 12, 10.3, -5, C.glass, { seg: 12 }); solid.cyl(2.7, 2.7, 0.4, 12, 12.3, -5, C.teal, { seg: 12 }); solid.cyl(0.05, 0.05, 2.4, 12, 12.7, -5, "#3b3553", { seg: 5 }); glow.ball(0.2, 12, 15.2, -5, C.red, { d: 1 });
    ground.box(31, 0.05, 5.4, 0, 0.3, 5.6, "#565469"); for (let i = 0; i < 9; i++) ground.box(1.7, 0.02, 0.24, -13.4 + i * 3.35, 0.36, 5.6, C.white); for (const s of [-1, 1]) for (let j = 0; j < 4; j++) ground.box(2.2, 0.02, 0.3, s * 13.6, 0.36, 4.1 + j, C.white);
    for (let i = 0; i < 11; i++) glow.ball(0.13, -15 + i * 3, 0.5, 8.6, i % 2 ? "#ffe08a" : "#9be8ff", { d: 0 });
    for (let i = 0; i < 4; i++) solid.box(1, 0.6, 0.7, -8 + i * 1.2, 0.5, 1.2, pick(SHIRTS));
    palm(-14, 0, 1); palm(-15, -7, 1.2); palm(14.8, 1, 1);
    const planes = [C.blue, C.yellow, C.pink].map((col, i) => {
      const p = mesh((k) => {
        k.ball(1, 0, 0, 0, "#ffffff", { sx: 2.2, sy: 0.62, sz: 0.62 }); k.slab([[-0.4, 0], [0.7, 0], [-0.5, 2.7], [-1.1, 2.7]], 0.12, 0, 0, 0, col, { rx: Math.PI / 2 }); k.slab([[-0.4, 0], [0.7, 0], [-0.5, 2.7], [-1.1, 2.7]], 0.12, 0, 0, 0, col, { rx: -Math.PI / 2 });
        k.slab([[-2.3, 0.1], [-1.4, 0.3], [-2, 1.5], [-2.5, 1.5]], 0.14, 0, 0.1, 0, col); k.box(0.5, 0.1, 1.9, -2, 0.25, 0, col); for (const s of [-1, 1]) k.cyl(0.2, 0.2, 0.8, 0.1, -0.6, s * 1.15, "#4b4a61", { seg: 8, rz: Math.PI / 2 }); k.box(0.3, 0.22, 0.7, 1.55, 0.18, 0, "#3b3553");
      });
      p.scale.setScalar(0.9); g.add(p); return p;
    });
    const way = (a, i) => { const f = Math.max(0, Math.sin(a)); return new THREE.Vector3(Math.cos(a) * -(14.5 - i * 0.6), 1.25 + (1 - Math.pow(f, 0.7)) * (6.4 + i * 1.9) + Math.max(0, -Math.sin(a)) * 3, 0.5 + Math.sin(a) * (5.1 + (Math.sin(a) < 0 ? 4 + i * 1.4 : 0)) + (i - 1) * -0.2); };
    let a = 0;
    ticks.push((t, dt) => { a += dt * lerp(0.45, 0.72, near()); planes.forEach((p, i) => { const s = a - i * 0.52, q = way(s, i), n = way(s + 0.05, i); p.position.copy(q); const d = n.sub(q); p.rotation.set(0, Math.atan2(-d.z, d.x), 0); p.rotateZ(Math.atan2(d.y, Math.hypot(d.x, d.z))); p.rotateX(Math.sin(s) < 0.2 ? 0.35 : 0.08); }); });
  }

  // 2. PitWall: a race track
  {
    const g = plot(2, "#8ccb6d", 31, 21), near = close(2);
    const curve = new THREE.CatmullRomCurve3([[-12, 6.6], [0, 7], [11.5, 6.6], [13.4, 3], [9.5, 0.4], [4, 1.6], [0.4, -0.6], [3.5, -4.2], [10.5, -4.4], [12, -7.4], [6, -8.4], [-8, -8], [-13, -5.4], [-9.4, -1.6], [-13.4, 2.4]].map((p) => new THREE.Vector3(p[0], 0, p[1])), true, "centripetal");
    const N = 200, pts = curve.getSpacedPoints(N), tan = (i) => pts[(i + 1) % N].clone().sub(pts[mod(i - 1, N)]).normalize();
    const strip = (o1, o2, y, col) => { for (let i = 0; i < N; i++) { const t0 = tan(i), t1 = tan((i + 1) % N), v = (p, t, o) => new THREE.Vector3(p.x - t.z * o, y, p.z + t.x * o); const p0 = pts[i], p1 = pts[(i + 1) % N]; ground.flat(v(p0, t0, o1), v(p0, t0, o2), v(p1, t1, o2), v(p1, t1, o1), typeof col === "function" ? col(i) : col); } };
    const kerb = (i) => (Math.floor(i / 2) % 2 ? C.red : C.white);
    strip(-1.45, 1.45, 0.32, kerb); strip(-1.12, 1.12, 0.35, "#4b4a61");
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) ground.box(0.28, 0.02, 0.28, -0.3 + j * 0.28, 0.36, 5.98 + i * 0.28, (i + j) % 2 ? C.ink : C.white);
    solid.box(0.25, 3.6, 0.25, 0.1, 0.3, 5.1, "#3b3553"); solid.box(0.25, 3.6, 0.25, 0.1, 0.3, 8.9, "#3b3553"); solid.box(0.5, 1, 4.2, 0.1, 3.4, 7, C.ink);
    for (let r = 0; r < 4; r++) { solid.box(13, 0.6 * (r + 1), 1, -3, 0.3, -9.6 - r + 3.6 - 3.4, r % 2 ? "#e9e4ec" : "#d9d3e0"); crowd(-9.2, 3.2, 0.3 + 0.6 * (r + 1), -9.5 - r + 0.1, 15); }
    solid.box(14, 0.3, 4.6, -3, 5.6, -11.2, C.red, { rx: 0.12 }); for (const x of [-9.4, -3, 3.4]) solid.box(0.24, 5.4, 0.24, x, 0.3, -12.8, "#3b3553");
    solid.box(11, 2, 2.5, -2.6, 0.3, 3.2, C.white); solid.box(11.4, 0.35, 3, -2.6, 2.3, 3.2, C.ink); for (let i = 0; i < 6; i++) { solid.box(1.4, 1.5, 0.12, -7.2 + i * 1.84, 0.35, 4.5, [C.pink, C.blue, C.yellow, C.teal, C.orange, C.purple][i]); } lit.box(9, 0.8, 2.2, -2.6, 2.65, 3.2, C.glass); solid.box(9.6, 0.25, 2.6, -2.6, 3.45, 3.2, C.white);
    for (const [x, z] of [[8, -1.8], [-4, -4.6], [-7, -4], [13.8, 8.6], [-14.3, -8.6]]) tree(x, z, 0.9);
    for (let i = 0; i < 12; i++) solid.cyl(0.3, 0.3, 0.5, 14.7, 0.3 + (i % 2) * 0.45, 0 + Math.floor(i / 2) * 0.65, i % 2 ? C.white : C.red, { seg: 8 });
    const lamps = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: C.red })); m.position.set(-0.22, 3.92, 5.5 + i * 0.75); g.add(m); return m; });
    const cars = [C.pink, "#19b5d8", C.yellow].map((col, i) => {
      const m = mesh((k) => { k.slab([[-1.2, 0.12], [1.55, 0.12], [1.55, 0.22], [0.3, 0.52], [-0.2, 0.62], [-1.2, 0.5]], 0.5, 0, 0, 0, col); k.box(1.3, 0.3, 1.1, -0.35, 0.12, 0, col); k.box(0.3, 0.07, 1.4, 1.5, 0.14, 0, C.ink); k.box(0.35, 0.08, 1.2, -1.25, 0.72, 0, C.ink); k.box(0.1, 0.6, 0.08, -1.25, 0.2, 0.4, C.ink); k.box(0.1, 0.6, 0.08, -1.25, 0.2, -0.4, C.ink); k.ball(0.2, -0.05, 0.68, 0, C.white, { d: 1 }); for (const wx of [0.95, -0.95]) for (const wz of [0.65, -0.65]) k.cyl(0.29, 0.29, 0.32, wx, 0.13, wz, "#221d33", { seg: 10, rx: Math.PI / 2 }); });
      m.scale.setScalar(1.12); g.add(m); m.userData.u = 0.95 - i * 0.055; return m;
    });
    ticks.push((t, dt) => {
      const on = near(); cars.forEach((m, i) => { const u = (m.userData.u = mod(m.userData.u + dt * lerp(0.05, 0.135 - i * 0.003 + Math.sin(t * 0.5 + i * 2) * 0.012, on), 1)); const p = curve.getPointAt(u), q = curve.getPointAt(mod(u + 0.012, 1)); m.position.set(p.x, 0.36, p.z); m.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x); });
      const c = (t * 1.1) % 8; lamps.forEach((m, i) => m.material.color.set(c > i && c < 6 ? "#ff3b4e" : c >= 6 ? "#3ee07f" : "#5a2136"));
    });
  }

  // 3. Tennis Pro: a rally that never ends
  {
    const g = plot(3, "#3f9f6b", 31, 21), near = close(3), W = 15.5, D = 7.6, Z = 1.6;
    ground.box(21.5, 0.06, 12.4, 0, 0.3, Z, "#2f8f63"); ground.box(W, 0.05, D, 0, 0.34, Z, "#2f74c9");
    const line = (w, d, x, z) => ground.box(w, 0.03, d, x, 0.38, z, "#ffffff");
    for (const s of [-1, 1]) { line(W, 0.12, 0, Z + s * D / 2); line(W, 0.1, 0, Z + s * D * 0.375); line(0.12, D, s * W / 2, Z); line(0.1, D * 0.75, s * W * 0.27, Z); } line(W * 0.54, 0.1, 0, Z);
    solid.box(0.1, 1.05, D + 1.4, 0, 0.35, Z, "#ffffff"); solid.box(0.14, 0.14, D + 1.4, 0, 1.36, Z, "#fff"); for (const s of [-1, 1]) solid.cyl(0.1, 0.1, 1.4, 0, 0.3, Z + s * (D / 2 + 0.75), C.ink, { seg: 6 });
    for (let r = 0; r < 5; r++) { solid.box(23, 0.75 * (r + 1), 1.05, 0, 0.3, -5.5 - r * 1.05, r % 2 ? "#3a5fb0" : "#4870c4"); crowd(-11, 11, 0.3 + 0.75 * (r + 1), -5.5 - r * 1.05, 26); }
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) { solid.box(1.05, 0.75 * (r + 1), 9, s * (12 + r * 1.05), 0.3, Z - 0.6, r % 2 ? "#3a5fb0" : "#4870c4"); for (let i = 0; i < 10; i++) if (R() > 0.15) { const z = Z - 4.6 + i * 0.9, y = 0.3 + 0.75 * (r + 1); solid.box(0.36, 0.5, 0.42, s * (12 + r * 1.05), y, z, pick(SHIRTS)); solid.ball(0.19, s * (12 + r * 1.05), y + 0.68, z, pick(SKIN), { d: 0 }); } }
    for (const x of [-12.6, 12.6]) for (const z of [-9.8, 8.6]) { solid.cyl(0.12, 0.2, 9, x, 0.3, z, "#3b3553", { seg: 7 }); solid.box(2.4, 1.4, 0.25, x, 8.8, z, "#3b3553", { ry: 0 }); for (let i = 0; i < 6; i++) glow.box(0.58, 0.48, 0.12, x - 0.74 + (i % 3) * 0.74, 9 + Math.floor(i / 3) * 0.6, z + (z < 0 ? 0.16 : -0.16), "#fffbe0"); }
    solid.box(0.9, 1.7, 0.9, 0, 0.3, Z - D / 2 - 1.5, C.white); person(solid, 0, Z - D / 2 - 1.5, 2, C.green);
    const player = (shirt, side) => { const p = new THREE.Group(); p.add(mesh((k) => { person(k, 0, 0, 0, shirt, 1.35); k.cyl(0.05, 0.05, 0.6, 0.35 * -side, 0.95, 0.55, C.ink, { seg: 5, rx: 1 }); k.cyl(0.34, 0.34, 0.06, 0.35 * -side, 1.25, 0.98, C.red, { seg: 10, rz: Math.PI / 2 }); })); g.add(p); return p; };
    const p1 = player(C.white, -1), p2 = player(C.pink, 1);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), new THREE.MeshLambertMaterial({ color: "#dcf23c", emissive: "#a8c41a", emissiveIntensity: 0.5 })); ball.castShadow = true; g.add(ball);
    const aim = (n) => Z + Math.sin(n * 2.4) * 2.7, HIT = 1.05;
    ticks.push((t) => {
      const n = Math.floor(t / HIT), f = t / HIT - n, dir = n % 2 ? 1 : -1, x0 = -dir * 7.1;
      ball.position.set(x0 + dir * 14.2 * f, 1.35 + Math.sin(Math.min(f / 0.78, 1) * Math.PI) * 2.1 - (f > 0.55 ? Math.sin(((f - 0.55) / 0.45) * Math.PI) * 0.75 : 0), lerp(aim(n), aim(n + 1), f));
      const go = (p, side, hitsNow) => { const from = hitsNow ? aim(n) : aim(n - 1), to = hitsNow ? aim(n + 2) : aim(n + 1), k = hitsNow ? f * 0.35 : 0.35 + f * 0.65, a0 = hitsNow ? from : lerp(aim(n - 1), aim(n + 1), 0.35), z = hitsNow ? lerp(from, to, smooth(0, 1, k)) : lerp(a0, to, smooth(0, 1, f)); p.position.set(side * 7.6, 0.36 + Math.abs(Math.sin(t * 11)) * 0.12, z - 0.7); p.rotation.y = hitsNow ? Math.sin(Math.min(f * 4, 1) * Math.PI) * 0.9 * side : 0; };
      go(p1, -1, dir > 0); go(p2, 1, dir < 0);
    });
  }

  // 4. Rung: a snakes and ladders board you can climb. Up the ladder, along the roof, in at the snake's mouth and out at its tail
  {
    const g = plot(4, "#f7c9d9", 31, 21), near = close(4), H = 2.6, TOP = 0.3 + H * 5;
    const leagues = [["#f26430", "#ff8a52"], ["#ffc324", "#ffd968"], ["#a877ea", "#c6a3f7"], ["#1fb36b", "#58cd93"], ["#35b6f0", "#7fd4fa"]];
    leagues.forEach(([a, b], f) => {
      solid.box(15, H, 6, 0, 0.3 + f * H, -5, a);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) if ((r + i) % 2) solid.box(1.5, H / 2, 0.12, -6.75 + i * 1.5, 0.3 + f * H + r * H / 2, -1.98, b);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) if ((r + i) % 2) for (const s of [-1, 1]) solid.box(0.12, H / 2, 1.5, s * 7.52, 0.3 + f * H + r * H / 2, -7.25 + i * 1.5, b);
    });
    solid.box(15.6, 0.35, 6.6, 0, TOP, -5, C.ink); for (const z of [-8, -2]) for (let i = 0; i < 9; i++) if (z < -5 || i > 2) solid.box(0.14, 0.8, 0.14, -7.4 + i * 1.85, TOP + 0.35, z, C.white);
    solid.box(14.9, 0.12, 0.12, 0, TOP + 1.1, -8, C.white); solid.box(9.4, 0.12, 0.12, 2.8, TOP + 1.1, -2, C.white);
    // the ladder leans on the front wall
    const up = new THREE.Vector3(0, 1, 0), foot = new THREE.Vector3(-9.6, 0.3, 1.2), head = new THREE.Vector3(-5.4, TOP + 1.5, -1.75), rise = head.clone().sub(foot), L = rise.length();
    const ladder = mesh((k) => { for (const s of [-1, 1]) k.box(0.24, L, 0.24, s * 0.75, 0, 0, C.white); for (let y = 0.7; y < L - 0.3; y += 0.85) k.box(1.5, 0.17, 0.17, 0, y, 0, C.yellow); });
    ladder.position.copy(foot); ladder.quaternion.setFromUnitVectors(up, rise.clone().normalize()); g.add(ladder);
    // the snake: short pieces along a curve, so a bulge can travel down it
    const curve = new THREE.CatmullRomCurve3([[3.4, TOP + 1.25, -4.4], [6.2, TOP + 1.2, -4.5], [8.9, TOP + 0.3, -3.2], [8.7, TOP - 1.9, -1.2], [5, 9.9, -1.1], [0.4, 9.5, -1.1], [-2.3, 7.9, -1.1], [-0.6, 6, -1.1], [3.6, 5.7, -1.1], [7.2, 4.6, -1], [7.6, 2.5, 0.1], [4.6, 1.2, 2.2], [1, 0.85, 3.6], [-1.6, 0.6, 4.6]].map((p) => new THREE.Vector3(...p)), false, "centripetal");
    const N = small ? 110 : 190, bits = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.MeshLambertMaterial(), N), at = curve.getSpacedPoints(N), skin = new THREE.Color("#ec1163"), stripe = new THREE.Color("#fffaf0"), bit = curve.getLength() / N * 1.7;
    bits.castShadow = bits.receiveShadow = true; bits.frustumCulled = false; g.add(bits);
    const turn = at.slice(0, N).map((p, i) => new THREE.Quaternion().setFromUnitVectors(up, at[i + 1].clone().sub(p).normalize())); for (let i = 0; i < N; i++) bits.setColorAt(i, i > N * 0.04 && (i / N * 14) % 1 < 0.2 ? stripe : skin);
    const face = new THREE.Group(), jaw = (way) => mesh((k) => { k.ball(1, -0.75, way * 0.1, 0, "#ec1163", { sx: 1.75, sy: 0.62, sz: 1.25 }); k.ball(1, -0.95, way * -0.12, 0, "#7a0030", { sx: 1.45, sy: 0.42, sz: 1.02 }); if (way > 0) for (const s of [-1, 1]) { k.ball(0.46, -0.35, 0.72, s * 0.62, C.white); k.ball(0.24, -0.66, 0.84, s * 0.68, C.ink); } });
    const lid = jaw(1), chin = jaw(-1), tongue = mesh((k) => { k.box(1.6, 0.08, 0.2, -2.6, 0, 0, C.red); for (const s of [-1, 1]) k.box(0.6, 0.08, 0.14, -3.55, 0, s * 0.16, C.red, { ry: s * 0.5 }); }); face.add(lid, chin, tongue); face.position.copy(at[0]); g.add(face);
    // everyone goes round and round
    const W = 9, folk = Array.from({ length: W }, (_, i) => { const m = mesh((k) => person(k, 0, 0, 0, SHIRTS[i % SHIRTS.length], 1.15)); g.add(m); return m; });
    const mouth = new THREE.Vector3(1.6, TOP + 0.35, -4.4), roof = new THREE.Vector3(-5.2, TOP + 0.35, -3), out = new THREE.Vector3(-2.6, 0.3, 5), go = (m, a, b, k, hop) => { m.position.lerpVectors(a, b, k); m.position.y += Math.abs(Math.sin(k * hop)) * 0.14; };
    // two dice, a kite and some trees
    const dice = [[6.4, 7.2, 1.9, C.white, C.red], [9.2, 5, 1.5, C.yellow, C.ink]].map(([x, z, s, c, dot], i) => {
      const m = mesh((k) => { k.box(s, s, s, 0, -s / 2, 0, c); const q = s * 0.27, pip = (a, b, side) => { const r = s * 0.2, o = s / 2; if (side === 0) k.box(r, r, 0.06, a * q, b * q - r / 2, o, dot); else if (side === 1) k.box(r, 0.06, r, a * q, o - 0.03, b * q, dot); else k.box(0.06, r, r, -o, b * q - r / 2, a * q, dot); }; for (const [a, b] of [[-1, -1], [1, 1], [0, 0], [-1, 1], [1, -1]]) pip(a, b, 0); for (const a of [-1, 1]) for (const b of [-1, 0, 1]) pip(a, b, 1); for (const [a, b] of [[-1, 1], [0, 0], [1, -1]]) pip(a, b, 2); });
      m.position.set(x, 0.3 + s / 2, z); g.add(m); return { m, s, i };
    });
    const kite = mesh((k) => { k.slab([[0, 1.5], [1.05, 0.3], [0, -1.5], [-1.05, 0.3]], 0.08, 0, 0, 0, "#ec1163"); k.slab([[0, 1.5], [0, -1.5], [-1.05, 0.3]], 0.1, 0, 0, 0, C.yellow); for (let i = 0; i < 4; i++) k.box(0.42, 0.24, 0.06, Math.sin(i) * 0.2, -2.1 - i * 0.55, 0, i % 2 ? C.white : C.blue, { rz: i % 2 ? 0.5 : -0.5 }); }); g.add(kite);
    for (const [x, z, k] of [[-13.4, -5, 0], [13.2, -5.4, 1], [-13.2, 6.6, 2], [-9.4, -9.4, 3]]) tree(x, z, 1.15, k); person(solid, -5.6, 7.6); person(solid, -4.8, 8); solid.box(2.6, 0.14, 0.7, -9.6, 0.85, 7, C.wood); for (const s of [-1, 1]) solid.box(0.16, 0.55, 0.6, -9.6 + s, 0.3, 7, C.ink);
    let clock = 0; const food = new Float32Array(N + 1);
    ticks.push((t, dt) => {
      clock += dt * lerp(0.6, 1, near()); food.fill(0); let gape = 0;
      folk.forEach((m, i) => {
        const f = mod(clock / 15 + i / W, 1); m.visible = true;
        if (f < 0.4) { m.position.copy(foot).addScaledVector(rise, f / 0.4 * 0.97); m.position.z += 0.34; m.rotation.set(0, 0, Math.sin(f * 130) * 0.09); }
        else if (f < 0.52) { go(m, roof, mouth, (f - 0.4) / 0.12, 20); m.rotation.z = 0; if (f > 0.455) gape = Math.max(gape, smooth(0.455, 0.48, f)); }
        else if (f < 0.82) { m.visible = false; const n = (f - 0.52) / 0.3 * N; const D = Math.round(N * 0.055); for (let d = -D; d <= D; d++) { const j = Math.round(n) + d; if (j >= 0 && j <= N) food[j] += Math.pow(Math.cos(d / D * Math.PI / 2), 2); } if (f < 0.53) gape = Math.max(gape, 1 - (f - 0.52) / 0.01); }
        else go(m, out, foot, (f - 0.82) / 0.18, 24);
      });
      for (let i = 0; i < N; i++) { const thin = 0.72 * (i < N * 0.8 ? 1 : lerp(1, 0.28, (i / N - 0.8) / 0.2)), r = thin + Math.min(1, food[i]) * 0.36; bits.setMatrixAt(i, _m.compose(at[i], turn[i], _s.set(r, bit, r))); }
      bits.instanceMatrix.needsUpdate = true;
      lid.rotation.z = -gape * 0.5; chin.rotation.z = gape * 0.42; const lick = gape < 0.1 ? Math.max(0, Math.sin(t * 2.3)) : 0; tongue.scale.x = 0.35 + lick * 0.65; tongue.visible = lick > 0.05; tongue.rotation.y = Math.sin(t * 19) * 0.12;
      dice.forEach(({ m, s, i }) => { const T = 5.2, f = mod(t + i * 0.35, T), k = clamp(f / 1.1, 0, 1), n = Math.floor((t + i * 0.35) / T); m.position.y = 0.3 + s / 2 + Math.sin(k * Math.PI) * 3; m.rotation.x = smooth(0, 1, k) * TAU; m.rotation.y = 0.35 - i * 0.6 + (n % 4 + smooth(0, 1, k)) * 0; m.rotation.z = smooth(0, 1, k) * TAU * (i ? -1 : 1); });
      kite.position.set(-9 + Math.sin(t * 0.7) * 1.4, TOP + 3.6 + Math.sin(t * 1.1) * 0.7, -6); kite.rotation.z = 0.35 + Math.sin(t * 0.9) * 0.25;
    });
  }

  // 5. Rummage: a giant airport scanner. Closed parcels ride in, the screen shows what's inside, and the one you asked for jumps out
  {
    const g = plot(5, "#cfdcf0", 31, 21), near = close(5), BELT = 2.15, Z = -3.6, navy = "#14306e", frame = "#2f6fe0";
    solid.box(28.6, 1.4, 4.2, 0, 0.3, Z, "#eef2fa"); solid.box(28.8, 0.42, 3.4, 0, 1.7, Z, C.ink); for (let i = 0; i < 14; i++) solid.box(0.5, 0.9, 0.1, -13 + i * 2, 0.5, Z + 2.12, i % 2 ? "#f58a1f" : navy);
    for (const [s, c, top] of [[-1, "#f58a1f", "#ffb35c"], [1, "#2fa84f", "#63c97d"]]) { // where parcels arrive and leave
      solid.box(3.2, 6.4, 5.6, s * 13.9, 0.3, Z - 0.2, c); solid.box(3.6, 0.5, 6, s * 13.9, 6.7, Z - 0.2, top); solid.box(0.12, 4.35, 3.3, s * 12.26, BELT, Z, C.ink); lit.box(1.9, 1.5, 0.12, s * 13.9, 3.9, Z + 2.62, C.glass); awning(s * 13.9, 3.5, Z + 3.1, 2.6, 0.9, C.white, c);
    }
    for (const s of [-1, 1]) { // two towers, thick enough to hide a parcel while it changes into its X-ray
      solid.box(3.3, 8.7, 6, s * 6.5, 0.3, Z - 0.2, frame); solid.box(0.12, 4.5, 3.4, s * 8.16, BELT, Z, C.ink); for (let i = 0; i < 5; i++) solid.box(0.08, 3.8 - (i % 2) * 0.3, 0.56, s * 8.24, BELT + 0.55 + (i % 2) * 0.3, Z - 1.3 + i * 0.65, "#8fb4f2");
      solid.box(1.7, 0.34, 0.1, s * 6.5, 6.9, Z + 2.84, C.white); for (let i = 0; i < 3; i++) solid.box(1.7, 0.16, 0.1, s * 6.5, 5.9 - i * 0.42, Z + 2.84, navy); glow.ball(0.32, s * 6.5, 4.1, Z + 2.8, s < 0 ? "#ff9d3c" : "#5fe08a", { d: 1 });
    }
    solid.box(16.3, 1.5, 6.2, 0, 8.2, Z - 0.2, navy); solid.box(16.7, 0.35, 6.6, 0, 9.7, Z - 0.2, C.white); solid.box(9.7, 6.2, 0.3, 0, 2, Z - 3, navy); glow.box(9.6, 5.75, 0.1, 0, 2.35, Z - 2.8, "#f6faff");
    for (let i = 0; i < 4; i++) glow.box(9.6, 0.03, 0.04, 0, 3.3 + i * 1.2, Z - 2.73, "#d5e2f6"); for (let i = 0; i < 7; i++) glow.box(0.03, 5.75, 0.04, -4.2 + i * 1.4, 2.35, Z - 2.73, "#d5e2f6");
    // the board on the roof types what someone asked for, slip and all, then puts it right
    const asks = [["lapm", "lamp"], ["gutiar", "guitar"], ["dukc", "duck"]], face = paint(720, 176, () => {}), pen = face.image.getContext("2d");
    const write = (text, state) => { pen.fillStyle = "#f6faff"; pen.fillRect(0, 0, 720, 176); pen.font = `800 128px ${FONT}`; pen.textBaseline = "middle"; pen.fillStyle = state === 1 ? "#d96a00" : navy; pen.fillText(text, 186, 100); const w = pen.measureText(text).width; if (state === 1) { pen.fillRect(180, 92, w + 12, 11); } else if (!state) pen.fillRect(194 + w, 36, 9, 104); pen.strokeStyle = navy; pen.lineWidth = 17; pen.beginPath(); pen.arc(88, 78, 38, 0, TAU); pen.stroke(); pen.lineCap = "round"; pen.beginPath(); pen.moveTo(117, 107); pen.lineTo(144, 136); pen.stroke(); face.needsUpdate = true; };
    solid.box(12.2, 3.4, 0.6, 0, 10.7, Z + 1, navy); for (const s of [-1, 1]) solid.box(0.5, 1, 0.5, s * 4, 10, Z + 1, C.ink); const board = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.84), new THREE.MeshBasicMaterial({ map: face })); board.position.set(0, 12.4, Z + 1.32); g.add(board);
    // everything is drawn twice: in its own colours, and in the scanner's orange, green and blue
    const RAY = { soft: "#f58a1f", hard: "#2358cc", mid: "#2fa84f" }, ringOf = (k, c, x, y, z, s, o) => k.add(unit("ring", () => new THREE.TorusGeometry(1, 0.17, 8, 26)), c, x, y, z, s, s, s, o);
    const lamp = (k, c) => { k.cyl(0.62, 0.72, 0.18, 0, 0, 0, c("hard", C.ink), { seg: 14 }); k.cyl(0.09, 0.09, 1.5, 0, 0.15, 0, c("hard", C.ink), { seg: 8 }); k.ball(0.28, 0, 1.72, 0, c("mid", "#fff3b0")); k.cyl(0.5, 1.02, 1, 0, 1.4, 0, c("soft", C.red), { seg: 16 }); };
    const guitar = (k, c) => { k.ball(0.78, 0, 0.72, 0, c("soft", "#c4622d"), { sz: 0.32 }); k.ball(0.58, 0, 1.42, 0, c("soft", "#c4622d"), { sz: 0.36 }); k.ball(0.22, 0, 1.2, 0.2, c("hard", C.ink), { sz: 0.3 }); k.box(0.2, 1.5, 0.14, 0, 1.6, 0.12, c("soft", "#5d3420")); k.box(0.36, 0.4, 0.16, 0, 3, 0.12, c("soft", "#5d3420")); for (const x of [-0.05, 0.05]) k.box(0.03, 2.7, 0.03, x, 0.45, 0.27, c("hard", C.white)); for (const s of [-1, 1]) for (const y of [3.06, 3.24]) k.box(0.14, 0.08, 0.08, s * 0.24, y, 0.12, c("hard", C.white)); };
    const duck = (k, c) => { k.ball(0.95, 0.12, 0.72, 0, c("mid", C.yellow), { sy: 0.74, sz: 0.8 }); k.ball(0.56, -0.5, 1.68, 0, c("mid", C.yellow)); k.box(0.5, 0.2, 0.46, -1.1, 1.52, 0, c("soft", "#f0701c")); k.slab([[0, 0], [0.7, 0.62], [0.1, 0.5]], 0.5, 0.75, 0.85, 0, c("mid", C.yellow)); for (const s of [-1, 1]) k.ball(0.09, -0.8, 1.84, s * 0.36, c("hard", C.ink), { d: 0 }); };
    const mug = (k, c) => { k.cyl(0.72, 0.66, 1.5, -0.15, 0.2, 0, c("mid", C.white), { seg: 14 }); ringOf(k, c("mid", C.white), 0.66, 0.95, 0, 0.42); k.box(0.1, 1.7, 0.1, -0.3, 0.8, 0, c("hard", C.ink), { rz: 0.3 }); };
    const chair = (k, c) => { k.box(1.4, 0.16, 1.2, 0, 1, 0, c("soft", C.wood)); for (const x of [-0.6, 0.6]) { k.box(0.16, 1, 0.16, x, 0, 0.5, c("soft", C.wood)); k.box(0.16, 2.5, 0.16, x, 0, -0.5, c("soft", C.wood)); } for (let i = 0; i < 3; i++) k.box(1.3, 0.2, 0.1, 0, 1.4 + i * 0.4, -0.5, c("soft", C.wood)); for (const x of [-0.6, 0.6]) k.ball(0.09, x, 1.08, 0.5, c("hard", C.ink), { d: 0 }); };
    const kettle = (k, c) => { k.cyl(0.52, 0.86, 1.4, 0, 0.1, 0, c("hard", C.teal), { seg: 14 }); k.ball(0.16, 0, 1.64, 0, c("mid", C.ink)); k.box(0.24, 1, 0.24, 0.92, 0.7, 0, c("hard", C.teal), { rz: -0.6 }); ringOf(k, c("hard", C.ink), 0, 1.62, 0, 0.44); };
    const things = [lamp, mug, chair, guitar, kettle, mug, duck, chair, kettle], GAP = 4.7, LOOP = GAP * things.length, W = 3.1, H = 4.05, D = 2.7;
    const ray = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide }), faint = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.17, depthWrite: false });
    const box = (k) => { k.box(W, H, D, 0, 0, 0, "#c99458"); k.box(0.5, H + 0.03, D + 0.03, 0, 0, 0, "#e8c590"); k.box(1.1, 0.7, 0.04, -0.75, 2.5, D / 2, C.white); };
    const wire = (k) => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.09, H, 0.09, x * W / 2, 0, z * D / 2, RAY.soft); for (const y of [0, H - 0.09]) for (const s of [-1, 1]) { k.box(W, 0.09, 0.09, 0, y, s * D / 2, RAY.soft); k.box(0.09, 0.09, D, s * W / 2, y, 0, RAY.soft); } };
    const found = (k) => { const w = W / 2 + 0.3, h = H + 0.5; for (const x of [-1, 1]) for (const y of [0, 1]) { k.box(0.8, 0.17, 0.17, x * (w - 0.4), -0.25 + y * h, D / 2 + 0.2, navy); k.box(0.17, 0.8, 0.17, x * w, -0.25 + y * (h - 0.63), D / 2 + 0.2, navy); } };
    const p0 = (what) => what === guitar ? 1.08 : what === kettle ? 1.4 : what === duck ? 1.42 : 1.5;
    const parcels = things.map((what, i) => {
      const shut = mesh(box), seen = new THREE.Group(), inside = mesh((k) => what(k, (m) => RAY[m]), ray, false); inside.scale.setScalar(p0(what)); inside.position.y = 0.12; inside.rotation.y = -0.35; if (what === guitar) { inside.rotation.z = 0.22; inside.position.x = 0.35; }
      seen.add(mesh((k) => k.box(W, H, D, 0, 0, 0, RAY.soft), faint, false), mesh(wire, ray, false), inside); g.add(shut, seen);
      const p = { shut, seen, inside, i }; if (i % 3 === 0) { p.ring = mesh(found, glowMat, false); seen.add(p.ring); p.real = mesh((k) => what(k, (_, own) => own)); g.add(p.real); } return p;
    });
    const beam = mesh((k) => { k.box(0.16, 5.7, 0.1, 0, 0, 0, "#19a5ff"); k.box(0.05, 5.7, 0.14, 0, 0, 0, C.white); }, glowMat, false), wash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 5.7), new THREE.MeshBasicMaterial({ color: "#19a5ff", transparent: true, opacity: 0.16, depthWrite: false })); beam.add(wash); wash.position.set(0, 2.85, -0.05); g.add(beam);
    const rays = new THREE.Mesh((() => { const s = new THREE.Shape(); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 2 ? 2.7 : 3.5; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s); })(), new THREE.MeshBasicMaterial({ color: "#ffd84a" })); g.add(rays);
    for (const [x, z] of [[-7.6, 4.4], [-6.4, 5.4], [-4.6, 3.9], [5, 4.6], [6.2, 3.8], [7.6, 5.4], [3.4, 6.4]]) person(solid, x, z, 0.3, pick(SHIRTS), 1.1);
    for (const [x, z, w, h, d, c] of [[-11.2, 5.2, 2.2, 1.7, 1.9, "#c99458"], [-9.3, 6.3, 1.5, 1.2, 1.5, "#dcae74"], [-11.4, 5.1, 1.4, 1.2, 1.3, "#e3bb86"], [11, 6, 2, 1.6, 1.8, "#c99458"], [12.8, 5, 1.4, 2.1, 1.4, "#dcae74"]]) { const y = x === -11.4 ? 2 : 0.3; solid.box(w, h, d, x, y, z, c, { ry: x }); solid.box(w * 0.2, h + 0.02, d + 0.03, x, y, z, "#f0d3a6", { ry: x }); }
    tree(-14, 7.6, 1.1, 2); tree(14.2, 8, 1.15, 0); tree(-10.2, -9.2, 1.4, 4); tree(9.6, -9.4, 1.5, 3);
    let clock = 0, shown = "";
    ticks.push((t, dt) => {
      clock += dt * lerp(0.7, 1, near()) * 1.75; let ask = "", state = 0, pop = 0;
      parcels.forEach((p) => {
        const x = -14.2 + mod(clock + p.i * GAP + 13, LOOP), in3d = x < 14.2, scan = Math.abs(x) < 6.5; p.shut.visible = in3d && !scan; p.seen.visible = in3d && scan; p.shut.position.set(x, BELT, Z); p.seen.position.set(x, BELT, Z);
        if (!p.real) return;
        const [typo, word] = asks[p.i / 3], turn = x >= -10.4 && x < 2.2, f = clamp((x + 2.4) / 4.6, 0, 1), up = smooth(0, 0.24, f) * (1 - smooth(0.86, 1, f)); if (turn) { ask = x < -7 ? typo.slice(0, Math.floor((x + 10.4) / 3 * (typo.length + 1))) : x < -5.6 ? typo : word; state = x < -7 ? 0 : x < -5.6 ? 1 : 2; }
        p.ring.visible = x > -3.6 && x < 0; p.ring.scale.setScalar(1 + Math.max(0, -2.9 - x) * 0.5); p.inside.visible = f < 0.04; p.real.visible = up > 0.01;
        if (up > 0.01) { const s = lerp(p0(things[p.i]), p0(things[p.i]) * 1.45, up) * (f > 0.5 ? Math.max(0.01, up) : 1), k = smooth(0, 0.3, f); p.real.scale.setScalar(s); p.real.position.set(lerp(-2.4, 0, k), lerp(BELT, 2.2, k) + Math.sin(Math.min(1, f / 0.34) * Math.PI) * 1.2, lerp(Z, 4.2, k)); p.real.rotation.y = -0.35 + smooth(0, 0.7, f) * TAU + Math.sin(t * 2) * 0.1; pop = up; rays.position.set(p.real.position.x, p.real.position.y + 2.5, p.real.position.z - 2.2); }
      });
      if (ask + state !== shown) { shown = ask + state; write(ask, state); }
      rays.visible = pop > 0.02; rays.scale.setScalar(Math.max(0.01, pop)); rays.rotation.z = t * 0.5; beam.position.set(Math.sin(t * 1.5) * 4.4, 2.35, Z + 1.7);
    });
  }

  // 6. Blink: a shop in black, white and red. The label on the roof goes through the week, and on Thursday the price drops
  {
    const g = plot(6, "#d6d3cb", 31, 21), near = close(6), ink = "#17161c", paper = "#efeee6", red = "#c4122f", grey = "#8d8b86", Z = -4.2;
    for (let i = 0; i < 15; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) ground.box(2, 0.03, 2, -14 + i * 2, 0.3, 1.2 + j * 1.6 - 0.4, "#bdbab2");
    solid.box(25, 9.4, 5, 0, 0.3, Z - 1.4, ink); solid.box(25.6, 0.5, 5.8, 0, 9.7, Z - 1.2, paper); solid.box(24, 8.6, 0.2, 0, 0.8, Z + 1.15, paper);
    for (const x of [-12.4, 12.4]) solid.box(0.9, 9.4, 4.4, x, 0.3, Z + 1.3, ink);
    for (const y of [0.3, 4.95]) { solid.box(24.2, 0.55, 3.5, 0, y, Z + 2, y < 1 ? ink : grey); solid.box(24.2, 0.95, 0.16, 0, y - 0.25 + (y < 1 ? 0.25 : 0), Z + 3.82, ink); }
    // goods: the shapes on Blink's own shelf, five times the size of a person
    const can = (k, x, y, a, b) => { k.cyl(1.05, 1.05, 2.7, x, y, Z + 2, a, { seg: 18 }); k.cyl(1.08, 1.08, 1.1, x, y + 0.75, Z + 2, b, { seg: 18 }); k.cyl(0.95, 1.05, 0.14, x, y + 2.7, Z + 2, grey, { seg: 18 }); };
    const bottle = (k, x, y, a, b) => { k.cyl(0.85, 0.85, 2, x, y, Z + 2, a, { seg: 16 }); k.cyl(0.88, 0.88, 1, x, y + 0.5, Z + 2, b, { seg: 16 }); k.cyl(0.32, 0.85, 0.85, x, y + 2, Z + 2, a, { seg: 16 }); k.cyl(0.32, 0.32, 0.4, x, y + 2.85, Z + 2, a, { seg: 12 }); k.cyl(0.38, 0.38, 0.4, x, y + 3.25, Z + 2, red, { seg: 12 }); };
    const carton = (k, x, y, a, b) => { k.box(1.8, 2.5, 1.7, x, y, Z + 2, a); k.box(1.84, 0.95, 1.74, x, y + 0.7, Z + 2, b); k.slab([[-0.85, 0], [0.85, 0], [0, 0.85]], 1.8, x, y + 2.5, Z + 2, a, { ry: Math.PI / 2 }); k.box(1.8, 0.3, 0.12, x, y + 3.25, Z + 2, b); };
    const packet = (k, x, y, a, b) => { k.box(2.1, 3.3, 1.3, x, y, Z + 2, a); for (let i = 0; i < 4; i++) k.box(0.27, 0.95, 1.34, x - 0.78 + i * 0.52, y + 0.15, Z + 2, b); k.box(2.14, 0.85, 1.34, x, y + 1.7, Z + 2, b); };
    const jar = (k, x, y, a, b) => { k.cyl(1, 1, 2, x, y, Z + 2, a, { seg: 16 }); k.cyl(1.03, 1.03, 0.95, x, y + 0.5, Z + 2, b, { seg: 16 }); k.cyl(0.8, 1, 0.3, x, y + 2, Z + 2, a, { seg: 16 }); k.cyl(0.92, 0.92, 0.55, x, y + 2.3, Z + 2, b, { seg: 16 }); };
    const fruit = (k, x, y) => { for (const [a, b, c] of [[-0.95, 0, red], [0.95, 0, paper], [0, 0, grey], [-0.48, 1.05, paper], [0.5, 1.05, red], [0, 2.05, red]]) { k.ball(0.62, x + a, y + 0.6 + b * 0.92, Z + 2.3, c, { d: 2 }); k.box(0.1, 0.24, 0.1, x + a, y + 1.16 + b * 0.92, Z + 2.3, ink); } };
    const LOW = [[can, paper, red], [packet, ink, paper], [bottle, paper, ink], [fruit], [carton, paper, red], [jar, paper, ink], [packet, paper, red], [can, ink, paper]], HIGH = [[jar, paper, red], [carton, paper, ink], [can, red, paper], [bottle, ink, paper], [packet, red, paper], [fruit], [bottle, paper, red], [carton, ink, paper]];
    [LOW, HIGH].forEach((row, r) => row.forEach(([what, a, b], i) => { const x = -10.4 + i * 2.97, y = r ? 5.5 : 0.85; what(solid, x, y, a, b); const ly = r ? 4.78 : 0.4; solid.box(1.9, 0.78, 0.1, x, ly, Z + 3.95, paper); solid.box(0.85, 0.34, 0.06, x - 0.32, ly + 0.32, Z + 4.01, ink); solid.box(1.9, 0.18, 0.06, x, ly, Z + 4.01, (i + r) % 3 ? ink : red); }));
    // the label on the roof, drawn in dots like e-paper
    const DAYS = ["Mon", "Tue", "Wed", "Thu"], face = paint(1024, 384, () => {}), pen = face.image.getContext("2d"); face.magFilter = THREE.LinearFilter;
    const write = (day, flash) => {
      const off = flash === 1 || flash === 3, bg = off ? ink : paper, fg = off ? paper : ink, sale = day === 3 && flash !== 1; pen.fillStyle = bg; pen.fillRect(0, 0, 1024, 384); if (flash === 2) { face.needsUpdate = true; return; }
      pen.fillStyle = sale && !off ? red : fg; pen.textBaseline = "alphabetic"; pen.font = `800 330px ${FONT}`; const whole = sale ? "5" : "8"; pen.fillText(whole, 34, 300); const w = pen.measureText(whole).width; pen.font = `800 150px ${FONT}`; pen.fillText("99", 44 + w, 176);
      DAYS.forEach((d, i) => { const x = 520 + i * 122, on = i === day; pen.fillStyle = on ? (i === 3 && !off ? red : fg) : bg; pen.fillRect(x, 34, 112, 74); pen.fillStyle = on ? bg : fg; pen.font = `800 54px ${FONT}`; pen.textAlign = "center"; pen.fillText(d, x + 56, 92); pen.textAlign = "left"; });
      for (let i = 0; i <= Math.min(day, 3); i++) { const top = i === 3 ? 226 : 138; pen.fillStyle = i === 3 && !off ? red : fg; for (let a = 0; a < 122; a += 12) for (let b = top; b < 330; b += 12) if ((a / 12 + Math.round(b / 12)) % 2) pen.fillRect(520 + i * 122 + a, b, 8, 8); pen.fillRect(520 + i * 122, top - 8, 122, 10); }
      pen.fillStyle = fg; pen.fillRect(520, 330, 480, 8); face.needsUpdate = true;
    };
    write(0, 0); solid.box(15.8, 6.3, 0.7, 0, 10.9, Z + 0.8, ink); for (const s of [-1, 1]) solid.box(0.6, 1, 0.6, s * 5, 10.1, Z + 0.8, ink); const board = new THREE.Mesh(new THREE.PlaneGeometry(15, 5.62), new THREE.MeshBasicMaterial({ map: face })); board.position.set(0, 14.05, Z + 1.17); g.add(board);
    // the people who waited
    const spots = [[-8.8, 3.6], [-7, 4.9], [-5.3, 3.4], [-3.6, 4.7], [-1.7, 3.5], [0.2, 4.9], [2, 3.5], [3.9, 4.8], [5.6, 3.5], [7.4, 4.9], [9.1, 3.7]], folk = spots.map(([x, z]) => { const m = mesh((k) => person(k, 0, 0, 0, pick(SHIRTS), 1.45)); m.position.set(x, 0.3, z); m.rotation.y = Math.PI; g.add(m); return { m, x, z }; });
    const cart = mesh((k) => { for (let i = 0; i < 6; i++) k.box(0.09, 1, 0.09, -0.95 + i * 0.38, 0.75, 0.6, grey), k.box(0.09, 1, 0.09, -0.95 + i * 0.38, 0.75, -0.6, grey); for (const z of [-0.6, 0.6]) for (const y of [0.75, 1.2, 1.68]) k.box(2.1, 0.09, 0.09, 0, y, z, grey); k.box(2, 0.09, 1.2, 0, 0.7, 0, grey); k.box(0.1, 0.1, 1.4, -1.3, 1.85, 0, red); for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) k.cyl(0.16, 0.16, 0.1, x, 0.05, z, ink, { rx: Math.PI / 2, seg: 10 }), k.box(0.07, 0.6, 0.07, x, 0.15, z, grey); k.box(0.8, 1.3, 0.7, -0.4, 0.8, 0, red); k.box(0.82, 0.4, 0.72, -0.4, 1.2, 0, paper); k.cyl(0.36, 0.36, 1.1, 0.45, 0.8, 0, paper, { seg: 12 }); k.cyl(0.37, 0.37, 0.4, 0.45, 1.1, 0, ink, { seg: 12 }); person(k, -2, 0, 0, C.yellow, 1.45); }); g.add(cart);
    tree(-14, 7.8, 1.1, 0); tree(14.1, 7.6, 1.15, 1); tree(-9.4, -9, 1.5, 5); tree(9.8, -9.2, 1.4, 4);
    let clock = 0, shown = "00"; const LOOP = 9.6;
    ticks.push((t, dt) => {
      clock = mod(clock + dt * lerp(0.6, 1, near()), LOOP); const day = clock < 1.35 ? 0 : clock < 2.7 ? 1 : clock < 4.05 ? 2 : 3, since = day === 3 ? clock - 4.05 : day === 0 ? clock : 9, flash = since < 0.12 ? 1 : since < 0.22 ? 2 : since < 0.34 && day === 3 ? 3 : 0;
      if (`${day}${flash}` !== shown) { shown = `${day}${flash}`; write(day, flash); }
      const joy = day === 3 ? smooth(0.3, 0.6, since) * (1 - smooth(4.4, 5.2, since)) : 0;
      folk.forEach((f, i) => { f.m.position.y = 0.3 + joy * Math.abs(Math.sin(t * 6.5 + i * 0.9)) * 1.15; f.m.rotation.z = joy ? 0 : Math.sin(t * 1.1 + i * 1.7) * 0.06; f.m.rotation.y = Math.PI + joy * Math.sin(t * 3 + i) * 0.5; });
      const ride = day === 3 ? since / 5.55 : -1; cart.visible = ride >= 0 && ride < 1; cart.position.set(lerp(-14.5, 15.5, clamp(ride, 0, 1)), 0.3 + Math.abs(Math.sin(t * 11)) * 0.06, 7.2);
    });
  }

  // 7. Duneline: a sand dune in the middle of town, cut like a contour map. The car on it gains parts, then its body thins into contour lines
  {
    const g = plot(7, "#e9b27c", 31, 21), near = close(7), ink = "#1d1226", red = "#b3202c", Z = 1.6;
    const blob = (rx, rz, wob, seed, n = 40) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = 1 + wob * Math.sin(3 * a + seed) + wob * 0.6 * Math.sin(5 * a + seed * 2); return [Math.cos(a) * rx * r, Math.sin(a) * rz * r]; });
    const plate = (k, rx, rz, h, x, y, z, c, wob, seed) => k.slab(blob(rx, rz, wob, seed), h, x, y + h / 2, z, c, { rx: -Math.PI / 2 });
    const SAND = ["#6d2f5b", "#7f365e", "#93405f", "#a84c5e", "#bd5a59", "#cf6b53", "#de7f4f", "#ea9550", "#f3ac59", "#f8c06a", "#fbd07f"];
    // three dunes in stacked sheets, the tall one leaning like sand in the wind
    const hue = (f) => { const q = f * (SAND.length - 1), a = Math.min(SAND.length - 2, Math.floor(q)); return "#" + new THREE.Color(SAND[a]).lerp(new THREE.Color(SAND[a + 1]), q - a).getHexString(); };
    const dune = (rx, rz, x, z, n, h, lean, seed) => { for (let i = 0; i < n; i++) { const f = i / n, s = Math.pow(1 - f, 0.86); plate(solid, rx * s, rz * s * (1 - f * 0.35), h, x + lean * f * f * 1.1 + Math.sin(f * 4 + seed) * 0.5, 0.3 + i * h, z - f * 0.9, hue(f * (n * h > 8 ? 1 : 0.8)), 0.05 * (1 - f * 0.5), seed + f * 1.6); } };
    dune(13, 5.4, -1.6, -5.2, 20, 0.52, -6.5, 1);
    dune(8.4, 4.2, 8, -5, 13, 0.5, 4.2, 3);
    for (let i = 0; i < 6; i++) plate(ground, 13.6 - i * 1.25, 6.9 - i * 0.62, 0.05, 0, 0.3 + i * 0.05, Z + 0.3, ["#e3a673", "#efbd8b"][i % 2], 0.02, 2 + i * 0.3);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(4.6, 40), new THREE.MeshBasicMaterial({ color: "#ffd678", fog: false })); sun.position.set(5.4, 8.6, -9.4); g.add(sun);
    // the car, one sheet at a time. `thin` squeezes every sheet towards its middle, which leaves the contour lines
    const LOW = 0.85, TOP = 6.15, N = 17, T = (TOP - LOW) / N, WX = 4.05, WR = 1.42, car = new THREE.Group(), at = (y, list) => { for (let i = 1; i < list.length; i++) if (y <= list[i][0]) return lerp(list[i - 1][1], list[i][1], clamp((y - list[i - 1][0]) / (list[i][0] - list[i - 1][0]), 0, 1)); return list[list.length - 1][1]; };
    const nose = (y) => at(y, [[0.8, 6.0], [1.3, 6.5], [2.9, 6.55], [3.55, 6.15], [3.6, 3.1], [5.8, 1.15], [6.2, 0.8]]), tail = (y) => at(y, [[0.8, -6.1], [1.4, -6.45], [3.6, -6.4], [5.8, -5.55], [6.2, -5.2]]), half = (y) => at(y, [[0.8, 2.85], [1.4, 3.05], [3.4, 3.05], [3.65, 2.85], [5.7, 2.45], [6.2, 2.2]]);
    const pos = [], nor = [], col = [], slim = [], line = [], keep = (k, y, fill) => { pos.push(...k.pos); nor.push(...k.nor); col.push(...k.col); for (let j = 0; j < k.pos.length; j += 3) { const c = lin(fill ? ink : y < 1.5 ? "#c9546a" : "#ff9c68"); line.push(c[0], c[1], c[2]); if (fill) slim.push(3.2, 2.2, 0); else slim.push(k.pos[j], y + (k.pos[j + 1] - y) * 0.2, k.pos[j + 2]); } };
    for (let i = 0; i < N; i++) { // each sheet is an outline, plus a filling that vanishes when the car opens up
      const y0 = LOW + i * T, y = y0 + T / 2, rim = new Kit(), fill = new Kit(), w = half(y), a = tail(y), b = nose(y), glass = y > 3.62 && i < N - 2, c = y < 1.5 ? "#2b2430" : glass ? "#352c4a" : red, box = (k, x0, x1, z0, z1, cc = c) => { if (x1 - x0 > 0.04) k.box(x1 - x0, T, z1 - z0, (x0 + x1) / 2, y0, (z0 + z1) / 2, cc); };
      const cut = Math.abs(y - WR) < 1.8 ? Math.sqrt(1.8 * 1.8 - (y - WR) ** 2) : 0, spans = cut ? [[a, -WX - cut], [-WX + cut, WX - cut], [WX + cut, b]] : [[a, b]];
      for (const [x0, x1] of spans) for (const s of [-1, 1]) box(rim, x0, x1, s > 0 ? w - 0.34 : -w, s > 0 ? w : 0.34 - w); box(rim, a, a + 0.34, 0.34 - w, w - 0.34); box(rim, b - 0.34, b, 0.34 - w, w - 0.34); box(fill, a + 0.34, b - 0.34, 1.7 - w, w - 1.7, cut ? ink : c); if (!cut) for (const s of [-1, 1]) box(fill, a + 0.34, b - 0.34, s > 0 ? w - 1.7 : 0.34 - w, s > 0 ? w - 0.34 : 1.7 - w);
      if (cut) for (const [x0, x1] of spans) for (const s of [-1, 1]) box(fill, Math.max(x0, a + 0.34), Math.min(x1, b - 0.34), s > 0 ? w - 1.7 : 0.34 - w, s > 0 ? w - 0.34 : 1.7 - w);
      if (glass) for (const s of [-1, 1]) for (const x of [a + 0.35, -1.7, b - 0.32]) fill.box(0.42, T, 0.1, x, y0, s * w, red);
      keep(rim, y, false); keep(fill, y, true);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.morphAttributes.position = [new THREE.Float32BufferAttribute(slim, 3)]; geo.morphAttributes.color = [new THREE.Float32BufferAttribute(line, 3)];
    const body = new THREE.Mesh(geo, solidMat); body.castShadow = true; body.receiveShadow = true; car.add(body);
    car.add(mesh((k) => { // what the lines uncover
      for (const x of [0.2, -3.2]) for (const s of [-1, 1]) { k.box(1.5, 0.5, 1.7, x, 2.2, s * 1.25, "#f3e3cf"); k.box(0.5, 2.1, 1.7, x - 0.85, 2.5, s * 1.25, "#f3e3cf", { rz: 0.16 }); k.box(0.4, 0.55, 0.9, x - 1.15, 4.65, s * 1.25, "#f3e3cf"); }
      k.box(2.3, 1.5, 2.8, 4.4, 1.7, 0, "#f3a24c"); for (let i = 0; i < 4; i++) k.box(0.28, 0.24, 2.2, 3.6 + i * 0.52, 3.2, 0, "#ffd9a0"); k.box(0.5, 0.7, 4.4, 2.4, 3, 0, ink); k.add(unit("ring", () => new THREE.TorusGeometry(1, 0.17, 8, 26)), "#f3e3cf", 1.8, 3.6, 1.25, 0.6, 0.6, 0.6, { ry: Math.PI / 2 });
    }));
    car.add(mesh((k) => { // bumper, lamps' housings, mirrors
      k.box(0.3, 1.15, 5, 6.5, 1.05, 0, "#8f8a98"); k.box(0.34, 0.75, 4.2, 6.52, 1.22, 0, ink); k.box(0.2, 0.62, 5.6, 6.5, 2.42, 0, ink); for (const s of [-1, 1]) { k.box(0.5, 0.5, 0.75, 2.75, 3.75, s * 3.2, red); k.box(0.16, 0.5, 0.9, -6.5, 2.5, s * 2.4, "#ff5a3c"); }
    }), mesh((k) => { for (const s of [-1, 1]) { k.box(0.16, 0.16, 1.7, 6.66, 2.86, s * 1.85, C.white); for (let i = 0; i < 3; i++) k.box(0.16, 0.3, 0.36, 6.66, 2.46, s * (1.5 + i * 0.5), "#fff1c9"); } }, glowMat, false));
    const wheels = [], hub = (fancy) => mesh((k) => { k.cyl(WR, WR, 0.95, 0, -0.475, 0, "#1a1720", { seg: 22 }); k.cyl(0.95, 0.95, 1, 0, -0.5, 0, fancy ? ink : "#77727f", { seg: 18 }); if (fancy) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.box(1, 1.04, 0.26, Math.cos(a) * 0.46, -0.52, -Math.sin(a) * 0.46, "#e9e4ee", { ry: a }); } else for (let i = 0; i < 6; i++) k.cyl(0.13, 0.13, 1.03, Math.cos(i / 6 * TAU) * 0.6, -0.515, Math.sin(i / 6 * TAU) * 0.6, ink, { seg: 8 }); });
    for (const x of [-WX, WX]) for (const s of [-1, 1]) { const w = new THREE.Group(), plain = hub(false), alloy = hub(true); w.add(plain, alloy); w.rotation.x = Math.PI / 2; w.position.set(x, WR, s * 2.62); car.add(w); wheels.push({ plain, alloy }); }
    const rails = mesh((k) => { for (const s of [-1, 1]) { k.box(4.8, 0.2, 0.22, -2.4, 0.42, s * 1.95, "#e9e4ee"); for (const x of [-4.6, -0.2]) k.box(0.4, 0.45, 0.22, x, 0, s * 1.95, "#e9e4ee"); } }), sunroof = mesh((k) => k.box(3.9, 0.1, 3, -2.2, 0, 0, C.glass)), fogs = mesh((k) => { for (const s of [-1, 1]) k.box(0.2, 0.34, 0.6, 6.62, 1.4, s * 2.65, "#ffe08a"); }, glowMat, false); car.add(rails, sunroof, fogs);
    car.position.set(0, 0.6, Z); g.add(car);
    const dust = Array.from({ length: 9 }, (_, i) => { const m = mesh((k) => k.ball(0.34, 0, 0, 0, "#fbd9ab", { d: 0 }), solidMat, false); g.add(m); return { m, i }; });
    for (const [x, z] of [[-10.4, 5.6], [-9.1, 6.2], [9.4, 6.3], [10.9, 5.4]]) person(solid, x, z, 0.4, pick(SHIRTS), 1.3);
    palm(-13.8, 3.4, 1.25); palm(13.6, 1.6, 1.1); tree(14.2, 8.2, 1.05, 4); tree(-14.2, 8.4, 1, 2);
    let clock = 0; const LOOP = 15, pop = (a) => { const f = clamp((clock - a) / 0.45, 0, 1); return clock > LOOP - 0.6 ? 1 - smooth(LOOP - 0.6, LOOP - 0.15, clock) : f === 1 ? 1 : f * (1 + Math.sin(f * Math.PI) * 0.45); };
    ticks.push((t, dt) => {
      clock = mod(clock + dt * lerp(0.6, 1, near()), LOOP); const a = pop(1.4), f = pop(2.6), r = pop(3.8), s = pop(5), open = smooth(6.8, 8, clock) * (1 - smooth(12, 13, clock));
      for (const w of wheels) { w.alloy.visible = a > 0.02; w.plain.visible = a < 0.6; w.alloy.scale.setScalar(Math.max(0.01, a)); w.alloy.rotation.y = (1 - Math.min(1, a)) * 4; }
      fogs.visible = f > 0.05; rails.visible = r > 0.02; rails.scale.setScalar(Math.max(0.01, r)); rails.position.y = TOP + (1 - Math.min(1, r)) * 2.5; sunroof.visible = s > 0.02; sunroof.scale.set(Math.max(0.01, s), 1, Math.max(0.01, s)); sunroof.position.y = TOP - 0.02 + (1 - Math.min(1, s)) * 1.6;
      body.morphTargetInfluences[0] = open; car.rotation.y = -0.98 + Math.sin(t * 0.35) * 0.24;
      for (const d of dust) { const q = mod(t * 0.16 + d.i / 9, 1); d.m.position.set(lerp(-14, 14, q), 1 + Math.sin(q * 9 + d.i * 2) * 0.8 + d.i % 3 * 1.4, -1.5 + (d.i % 4) * 2.3); d.m.scale.setScalar(Math.sin(q * Math.PI) * (0.5 + (d.i % 3) * 0.3) + 0.01); }
    });
  }

  // 8. visual search: photograph one thing, and everything like it steps forward
  {
    const g = plot(8, "#f0cdb8", 30), near = close(8);
    solid.box(19, 11.4, 6, 0, 0.3, -5, "#ff8f6b"); solid.box(19.6, 0.5, 6.6, 0, 11.7, -5, C.white); solid.box(19.6, 0.4, 6.6, 0, 3.2, -5, C.white);
    lit.box(7.4, 2.3, 0.14, -5, 0.5, -1.98, C.glass); lit.box(7.4, 2.3, 0.14, 5, 0.5, -1.98, C.glass); solid.box(1.8, 2.5, 0.16, 0, 0.35, -1.98, C.ink); awning(-5, 3, -1.4, 8.4, 1.5, C.white, C.pink); awning(5, 3, -1.4, 8.4, 1.5, C.white, C.pink);
    const shoe = (k) => { k.slab([[-0.75, 0], [0.8, 0], [0.8, 0.28], [0.25, 0.5], [-0.05, 0.9], [-0.7, 0.95]], 0.5, 0, -0.45, 0, C.blue); k.box(1.62, 0.14, 0.56, 0.02, -0.55, 0, C.white); };
    const bag = (k) => { k.slab([[-0.62, 0], [0.62, 0], [0.48, 0.85], [-0.48, 0.85]], 0.42, 0, -0.5, 0, C.pink); k.box(0.1, 0.5, 0.1, -0.26, 0.3, 0, C.ink); k.box(0.1, 0.5, 0.1, 0.26, 0.3, 0, C.ink); k.box(0.62, 0.1, 0.1, 0, 0.78, 0, C.ink); };
    const shirt = (k) => { k.slab([[-0.45, -0.6], [0.45, -0.6], [0.45, 0.2], [0.85, 0], [0.98, 0.3], [0.4, 0.66], [-0.4, 0.66], [-0.98, 0.3], [-0.85, 0], [-0.45, 0.2]], 0.3, 0, 0, 0, C.yellow); };
    const hat = (k) => { k.cyl(0.92, 0.92, 0.1, 0, -0.36, 0, C.green, { seg: 14 }); k.cyl(0.42, 0.52, 0.62, 0, -0.3, 0, C.green, { seg: 14 }); k.cyl(0.54, 0.54, 0.14, 0, -0.26, 0, C.white, { seg: 14 }); };
    const kinds = [shoe, bag, shirt, hat], grid = [0, 1, 2, 0, 3, 2, 0, 3, 1, 2, 1, 3, 0, 2, 1], items = [];
    grid.forEach((kind, n) => { const x = -7.2 + (n % 5) * 3.6, y = 9.9 - Math.floor(n / 5) * 2.55; solid.box(3.1, 2.15, 0.3, x, y - 1.07, -1.95, "#fff1e2"); solid.box(3.3, 0.16, 0.8, x, y - 1.2, -1.7, C.white); const m = mesh(kinds[kind]); m.position.set(x, y - 0.1, -1.3); g.add(m); const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.15), new THREE.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0 })); halo.position.set(x, y, -1.78); g.add(halo); items.push({ m, halo, kind, x, on: 0 }); });
    // the photographer's camera
    for (const [dx, dz] of [[-0.7, 0.4], [0.7, 0.4], [0, -0.7]]) solid.box(0.12, 2.4, 0.12, 8.6 + dx * 0.6, 0.3, 5.2 + dz * 0.6, C.ink, { rz: dx * 0.22, rx: -dz * 0.22 });
    solid.box(2, 1.4, 1.1, 8.6, 2.6, 5.2, C.ink, { ry: 0.35 }); solid.cyl(0.5, 0.56, 0.7, 8.35, 2.95, 4.45, "#4b4a61", { seg: 12, rx: Math.PI / 2 }); solid.box(0.7, 0.4, 0.7, 8.6, 4, 5.2, C.red, { ry: 0.35 });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); flash.position.set(8.3, 4.2, 4.2); flash.scale.setScalar(9); g.add(flash);
    const glassG = mesh((k) => { k.add(unit("ring", () => new THREE.TorusGeometry(1, 0.17, 8, 26)), C.yellow, 0, 3.4, 0, 2.2, 2.2, 2.2); k.box(0.55, 2.4, 0.55, 1.95, -0.1, 0, C.red, { rz: 0.72 }); }); glassG.position.set(-4.5, 12.3, -4.6); g.add(glassG);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(2, 24), new THREE.MeshLambertMaterial({ color: "#d8f3ff", transparent: true, opacity: 0.45, side: THREE.DoubleSide })); lens.position.set(-4.5, 15.7, -4.6); g.add(lens);
    for (let i = 0; i < 7; i++) person(solid, -9 + i * 2.3 + R(), 2 + R() * 5); tree(-13, 3, 1.2, 0); tree(13, -2, 1.4, 4); tree(-13, -5, 1.4, 3);
    ticks.push((t, dt) => { const T = 3.6, n = Math.floor(t / T), f = t - n * T, want = [0, 2, 1, 3][n % 4]; flash.material.opacity = f < 0.28 ? (1 - f / 0.28) * 0.95 : 0; items.forEach((o) => { const hit = o.kind === want && f > 0.18 && f < T - 0.35; o.on = damp(o.on, hit ? 1 : 0, 9, dt); o.m.position.z = -1.3 + o.on * 1.5; o.m.scale.setScalar(1 + o.on * 0.5); o.m.rotation.y = o.on * Math.sin(t * 2.2) * 0.7; o.halo.material.opacity = o.on * 0.95; }); glassG.rotation.z = Math.sin(t * 0.9) * 0.07; });
  }

  // 9. price prediction: a street of towers that is really a price chart; three models vote on the last ones.
  // options.street holds the visitor's own prices, if they drew some on the price page: ten past, three guesses, each 0 to 10
  {
    const g = plot(9, "#e8d6a8", 32), near = close(9);
    const own = options.street?.map((v) => 1.4 + v * 0.84), hist = own?.slice(0, 10) || [6.6, 7.4, 6.9, 8.4, 9.3, 8.6, 7.6, 6.2, 5.6, 6.1], xs = (i) => -13 + i * 2.05;
    hist.forEach((h, i) => { const c = ["#2fa39a", "#46b5a4"][i % 2]; solid.box(1.75, h, 3.4, xs(i), 0.3, -4.6, c); solid.box(1.95, 0.25, 3.6, xs(i), 0.3 + h, -4.6, C.white); for (let y = 0.9; y < h - 0.5; y += 1.15) for (const s of [-0.42, 0.42]) win(0.5, 0.65, 0.12, xs(i) + s, y, -2.88); });
    const votes = [C.pink, C.yellow, C.blue].map((c, i) => { const m = mesh((k) => { k.box(1.75, 1, 3.4, 0, 0, 0, c); }); m.position.set(xs(10 + i) + 0.35, 0.3, -4.6); g.add(m); const cap = mesh((k) => k.box(1.95, 0.25, 3.6, 0, 0, 0, C.white)); g.add(cap); return { m, cap }; });
    const coinFace = paint(128, 128, (c) => { c.fillStyle = "#ffcf33"; c.fillRect(0, 0, 128, 128); c.strokeStyle = "#c98a0a"; c.lineWidth = 8; c.beginPath(); c.arc(64, 64, 52, 0, TAU); c.stroke(); c.fillStyle = "#8a5a00"; c.font = `800 82px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("₹", 64, 70); });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.34, 28).rotateX(Math.PI / 2), [new THREE.MeshLambertMaterial({ color: "#e0a312" }), new THREE.MeshLambertMaterial({ map: coinFace }), new THREE.MeshLambertMaterial({ map: coinFace })]); coin.geometry.rotateZ(Math.PI / 2); coin.castShadow = true; g.add(coin);
    for (let i = 0; i < 5; i++) { const x = -11 + i * 5.2, z = 3.4 + (i % 2) * 1.4, c = [C.red, C.green, C.pink, C.blue, C.orange][i]; solid.box(2.6, 0.9, 1.3, x, 0.3, z, C.wood); for (let j = 0; j < 8; j++) solid.ball(0.26, x - 1 + (j % 4) * 0.65, 1.32, z - 0.3 + Math.floor(j / 4) * 0.55, [["#f58a3c", "#ffc61a"], ["#7cc470", "#e0314b"], ["#ffc61a", "#fff1d6"], ["#e0314b", "#f58a3c"], ["#7cc470", "#ffc61a"]][i][j % 2], { d: 0 }); solid.cyl(0.06, 0.06, 2.6, x, 0.3, z, C.ink, { seg: 5 }); solid.cyl(0.05, 1.9, 0.9, x, 2.7, z, c, { seg: 8 }); person(solid, x + 1.8, z + 0.6); }
    tree(-15, 5, 1.1, 0); tree(15, 6, 1.2, 1); tree(15.4, -1, 1.2, 5);
    const T = 9; let hs = [5, 5, 5];
    const goal = own?.slice(10) || [7.2, 8.1, 7.7];
    ticks.push((t, dt) => {
      const f = (t % T) / T, vote = f > 0.62 && f < 0.97; votes.forEach((v, i) => { const h = vote ? goal[i] : 6.6 + Math.sin(t * (1.7 + i * 0.6) + i * 2) * 2.4; hs[i] = damp(hs[i], h, 6, dt); v.m.scale.y = hs[i]; v.cap.position.set(v.m.position.x, 0.3 + hs[i], -4.6); });
      const s = clamp(f / 0.82, 0, 1) * 12, i = Math.min(11, Math.floor(s)), k = s - i, top = (n) => (n < 10 ? hist[n] : hs[n - 10]) + 1.72, px = (n) => (n < 10 ? xs(n) : xs(n) + 0.35);
      coin.position.set(lerp(px(i), px(i + 1), k), lerp(top(i), top(i + 1), smooth(0, 1, k)) + Math.sin(k * Math.PI) * 1.35, -4.6); coin.rotation.z = s >= 12 ? 0 : -s * TAU * 0.5; coin.rotation.y = s >= 12 ? (t * 2.4) % TAU : 0.25;
    });
  }

  // 10. CommandOS: the CEO's tower sends work over three bridges and gets answers back
  {
    const g = plot(10, "#cfd6e6", 31), near = close(10);
    const tower = (x, z, w, h, c, d = w) => { solid.box(w, h, d, x, 0.3, z, c); solid.box(w + 0.4, 0.4, d + 0.4, x, h + 0.3, z, C.white); const cols = Math.floor(w / 1.15); for (let y = 1.2; y < h - 0.8; y += 1.5) for (let i = 0; i < cols; i++) { const o = (i + 0.5 - cols / 2) * (w / cols); win(0.78, 1, 0.12, x + o, y, z + d / 2); win(0.12, 1, 0.78, x + w / 2, y, z + o * d / w); win(0.12, 1, 0.78, x - w / 2, y, z + o * d / w); } };
    tower(0, -4, 6.4, 18, "#5b3f9e"); solid.box(4, 1.6, 4, 0, 18.7, -4, "#4b338a");
    solid.cyl(1.7, 1.5, 1, 0, 20.3, -4, C.yellow, { seg: 10 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; solid.cyl(0.02, 0.46, 1.2, Math.cos(a) * 1.35, 21.2, -4 + Math.sin(a) * 1.35, C.yellow, { seg: 6 }); glow.ball(0.2, Math.cos(a) * 1.35, 22.5, -4 + Math.sin(a) * 1.35, C.pink, { d: 1 }); }
    const agents = [[-11, -2, 4.8, 9.4, C.blue], [11, -2, 4.8, 11.4, C.green], [-6.6, 4.6, 0, 0, 0]]; tower(...agents[0]); tower(...agents[1]); tower(7.2, 4.8, 4.4, 6.4, "#ef8436");
    const top = [[-11, -2, 7.4], [11, -2, 9.2], [7.2, 4.8, 4.9]], hub = [[-3.2, -4, 7.4], [3.2, -4, 9.2], [2.6, -0.9, 4.9]];
    top.forEach((b, i) => { const a = hub[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); solid.box(l, 0.3, 1, (a[0] + b[0]) / 2, a[2], (a[1] + b[1]) / 2, C.white, { ry: -Math.atan2(dz, dx) }); });
    solid.cyl(1.2, 1.2, 0.2, -11, 10.1, -2, C.white, { seg: 14 }); solid.cyl(0.05, 0.05, 2, 11, 12, -2, C.ink, { seg: 5 }); glow.ball(0.22, 11, 14.1, -2, C.red, { d: 1 });
    ground.cyl(3, 3, 0.1, -5.4, 0.3, 5.2, "#7cc9dd", { seg: 20 }); solid.cyl(3.2, 3.2, 0.35, -5.4, 0.28, 5.2, C.white, { seg: 20 }); ground.cyl(2.85, 2.85, 0.05, -5.4, 0.62, 5.2, C.water, { seg: 20 }); solid.cyl(0.2, 0.5, 1.4, -5.4, 0.6, 5.2, C.white, { seg: 8 });
    for (let i = 0; i < 6; i++) person(solid, -9 + i * 1.7, 7.6 + R() * 1.4); for (const [x, z, k] of [[-13.6, 5, 0], [-10.8, 7.5, 1], [13.4, 7.6, 0], [2, 8, 2]]) tree(x, z, 1.05, k);
    const balls = []; top.forEach((b, i) => { for (let j = 0; j < 3; j++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: [C.yellow, "#7dffb2", "#ff9ccb"][i] })); g.add(m); balls.push({ m, i, j }); } });
    ticks.push((t) => balls.forEach((o) => { const T = 4.4, f = mod(t + o.j * 0.32 - o.i * 0.12, T) / T, a = hub[o.i], b = top[o.i], k = f < 0.36 ? smooth(0, 0.36, f) : f < 0.52 ? 1 : f < 0.88 ? 1 - smooth(0.52, 0.88, f) : 0; o.m.visible = (f > 0.01 && f < 0.36) || (f > 0.52 && f < 0.88); o.m.position.set(lerp(a[0], b[0], k), a[2] + 0.75 + Math.sin(k * Math.PI) * 0.5, lerp(a[1], b[1], k)); }));
  }

  // 11. heart-rate monitor: a hospital whose heart beats at 72, or at your own pulse once you have measured it
  {
    let ph = 0;
    const g = plot(11, "#dfe6ea", 30), near = close(11);
    solid.box(18, 8.4, 6.4, -1, 0.3, -4.6, C.white); solid.box(18.6, 0.5, 7, -1, 8.7, -4.6, C.red); solid.box(6.4, 5, 5.6, 10.8, 0.3, -4.4, "#f6cfd6"); solid.box(6.8, 0.4, 6, 10.8, 5.3, -4.4, C.white);
    for (let i = 0; i < 9; i++) { win(1.2, 1.2, 0.14, -9 + i * 2, 3.35, -1.36); if (Math.abs(i - 4) > 0.5) win(1.2, 1.5, 0.14, -9 + i * 2, 0.9, -1.36); } for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) win(1.2, 1.1, 0.14, 9 + i * 1.8, 1 + j * 2, -1.56);
    solid.box(2.6, 2.5, 0.2, -1, 0.35, -1.3, C.ink); solid.box(4.6, 0.3, 2.6, -1, 3, -0.2, C.red); for (const s of [-1, 1]) solid.cyl(0.12, 0.12, 2.7, -1 + s * 2, 0.3, 0.9, C.white, { seg: 8 });
    solid.box(0.75, 2.4, 0.2, 10.8, 5.9, -4.4, C.red); solid.box(2.4, 0.75, 0.2, 10.8, 6.72, -4.4, C.red);
    solid.box(15.6, 3.1, 0.3, -1, 5.15, -1.25, "#1a1233"); solid.box(16.1, 0.2, 0.5, -1, 5, -1.25, "#3b3553"); solid.box(16.1, 0.2, 0.5, -1, 8.2, -1.25, "#3b3553");
    const N = 74, trace = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.12), new THREE.MeshBasicMaterial({ color: "#ff5a78" }), N); trace.frustumCulled = false; g.add(trace);
    const beat = (x) => { x = mod(x, 1); const b = (c, w, a) => a * Math.exp(-Math.pow((x - c) / w, 2)); return b(0.2, 0.035, 0.16) - b(0.34, 0.014, 0.2) + b(0.38, 0.016, 1) - b(0.42, 0.016, 0.34) + b(0.62, 0.05, 0.24); };
    const s = new THREE.Shape(); s.moveTo(0, -1.9); s.bezierCurveTo(-0.6, -1.2, -2.3, -0.3, -2.3, 0.75); s.bezierCurveTo(-2.3, 2, -0.7, 2.3, 0, 1.05); s.bezierCurveTo(0.7, 2.3, 2.3, 2, 2.3, 0.75); s.bezierCurveTo(2.3, -0.3, 0.6, -1.2, 0, -1.9);
    const heartMat = new THREE.MeshLambertMaterial({ color: "#ff3d62", emissive: "#ff2150", emissiveIntensity: 0.15 }); const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.4, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.5), heartMat); heart.castShadow = true; heart.position.set(-1, 11.9, -4.4); g.add(heart); solid.cyl(0.3, 0.5, 1, -1, 9.1, -4.4, C.white, { seg: 8 });
    // ambulance
    solid.box(3.4, 1.5, 1.6, 6.2, 0.75, 3.6, C.white); solid.box(1.1, 1, 1.6, 8.35, 0.75, 3.6, C.white); solid.box(4.5, 0.25, 1.64, 6.8, 1.05, 3.6, C.red); solid.box(0.1, 0.55, 1.3, 8.86, 1.15, 3.6, C.glass); for (const x of [5.4, 8]) for (const z of [2.85, 4.35]) solid.cyl(0.4, 0.4, 0.3, x, 0.5, z, "#221d33", { seg: 10, rx: Math.PI / 2 });
    const siren = [C.red, "#4aa8ff"].map((c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.5), new THREE.MeshBasicMaterial({ color: c })); m.position.set(7.4, 2.4, 3.25 + i * 0.7); g.add(m); return m; });
    for (const [x, z, k] of [[-12.6, 3, 0], [-12.8, -6, 1], [-8.5, 6.4, 1], [13, 6.4, 0]]) tree(x, z, 1.1, k); person(solid, 3.2, 3.6, 0.3, C.white); person(solid, -4.4, 2.8, 0.3, C.teal); person(solid, -5.2, 3.2);
    ticks.push((t, dt) => {
      const bpm = state.bpm / 60; ph += dt * bpm; const v = beat(ph), h = 1 + Math.max(0, v) * 0.16; heart.scale.set(h, h, h); heart.rotation.y = Math.sin(t * 0.6) * 0.18; heartMat.emissiveIntensity = 0.12 + Math.max(0, v) * 0.7;
      const head = (t * 0.32) % 1; let py = null;
      for (let i = 0; i < N; i++) { const f = i / (N - 1), when = f <= head ? ph - (head - f) / 0.32 * bpm : ph - (1 + head - f) / 0.32 * bpm, y = beat(when) * 1.7 - 0.4, gap = mod(f - head, 1), q = py === null ? y : py, mid = (y + q) / 2, ht = Math.abs(y - q) + 0.13; _m.compose(_p.set(-8.4 + f * 14.8, 6.6 + mid, -1.03), _q.identity(), _s.set(gap < 0.06 && gap > 0 ? 0.001 : 0.215, ht, 1)); trace.setMatrixAt(i, _m); py = y; } trace.instanceMatrix.needsUpdate = true;
      siren.forEach((m, i) => { m.visible = Math.floor(t * 3) % 2 === i; });
    });
  }

  // 12. Braille to speech: a library whose windows spell "hello", or whatever the visitor wrote on the Braille page
  {
    const g = plot(12, "#d9cfe4", 31), near = close(12);
    const stone = "#f6e2c4", trim = "#fff6e6"; for (let i = 0; i < 3; i++) solid.box(24 - i, 0.3, 9.6 - i * 0.9, 0, 0.3 + i * 0.3, -3.6, "#e2d3bb");
    solid.box(21, 3.6, 6, 0, 1.2, -4.8, stone); lit.box(18.6, 2.5, 0.12, 0, 1.4, -1.8, C.glass); for (let i = 0; i < 9; i++) solid.cyl(0.32, 0.38, 3.3, -9.6 + i * 2.4, 1.2, -0.9, trim, { seg: 10 });
    solid.box(22, 0.7, 7.6, 0, 4.7, -4.2, trim); solid.box(21, 7.2, 6, 0, 5.4, -4.8, "#8a5cc4"); solid.box(22, 0.6, 7, 0, 12.6, -4.8, trim); solid.slab([[-7, 0], [7, 0], [0, 2.4]], 5.6, 0, 13.2, -4.8, stone); solid.cyl(0.8, 0.8, 0.2, 0, 13.95, -1.95, C.yellow, { seg: 14, rx: Math.PI / 2 });
    const off = new THREE.Color("#5b3a8c"), on = new THREE.Color("#ffe27a"), dots = [], glyphs = [];
    [0, 1, 2, 3, 4].forEach((n) => { const cx = -8.2 + n * 4.1; solid.box(3.2, 6.5, 0.2, cx, 5.75, -1.72, "#64409a"); { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ color: "#ffe27a", transparent: true, opacity: 0, depthWrite: false })); m.position.set(cx, 6.75, -1.55); g.add(m); glyphs.push(m); } for (let d = 1; d <= 6; d++) dots.push({ n, d: String(d), lit: false, x: cx + (d > 3 ? 0.72 : -0.72), y: 11.45 - ((d - 1) % 3) * 1.45, v: 0 }); });
    const lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 0.6, 0.22, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), dots.length); lamp.frustumCulled = false; dots.forEach((d, i) => { lamp.setMatrixAt(i, _m.makeTranslation(d.x, d.y, -1.55)); lamp.setColorAt(i, off); }); g.add(lamp);
    let shown = ""; const spell = (word) => { shown = word; const at = Math.floor((5 - word.length) / 2); glyphs.forEach((m, n) => { m.material.map?.dispose(); m.material.map = paint(128, 128, (c) => { c.fillStyle = "#fff"; c.font = `800 128px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(word[n - at] || "", 64, 66); }); m.material.needsUpdate = true; }); dots.forEach((d) => { d.lit = (DOTS[word[d.n - at]] || "").includes(d.d); }); }; spell("hello");
    // gramophone horn on the steps: the "speech" half
    solid.box(2, 1.2, 2, 9.6, 0.3, 4.2, C.wood); glow.cyl(1.5, 0.2, 2.1, 9.6, 2.1, 4.7, "#ffb81a", { seg: 12, rx: 1.1 }); solid.cyl(0.14, 0.14, 1.2, 9.6, 1.4, 3.9, C.yellow, { seg: 6 });
    const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 28), new THREE.MeshBasicMaterial({ color: "#ffe27a", transparent: true })); g.add(m); return m; });
    // an open book
    solid.box(3.4, 0.22, 4.2, -13, 1.45, 4.2, C.white, { rz: 0.22 }); solid.box(3.4, 0.22, 4.2, -9.75, 1.45, 4.2, C.white, { rz: -0.22 }); solid.box(3.5, 0.2, 4.4, -13, 1.2, 4.2, C.pink, { rz: 0.22 }); solid.box(3.5, 0.2, 4.4, -9.75, 1.2, 4.2, C.pink, { rz: -0.22 }); solid.box(1.6, 0.8, 2, -11.4, 0.3, 4.2, "#e2d3bb"); for (let i = 0; i < 6; i++) { solid.box(2.4, 0.05, 0.14, -13, 1.68, 2.8 + i * 0.5, "#b8a9c9", { rz: 0.22 }); solid.box(2.4, 0.05, 0.14, -9.75, 1.68, 2.8 + i * 0.5, "#b8a9c9", { rz: -0.22 }); }
    for (const [x, z, k] of [[-14, -5, 0], [14.2, -4, 1], [4.6, 6.6, 1], [-5, 7.4, 0]]) tree(x, z, 1.15, k); person(solid, 1.8, 4); person(solid, 0.6, 4.4); person(solid, -2.2, 3.4);
    const col = new THREE.Color();
    ticks.push((t, dt, _, night) => { if (state.word !== shown) spell(state.word); const T = 7.5, f = t % T; dots.forEach((d, i) => { const want = d.lit && f > 0.4 + d.n * 0.8 && f < T - 0.5 ? 1 : 0; d.v = damp(d.v, want, 10, dt); col.copy(off).lerp(on, d.v); lamp.setColorAt(i, col); }); lamp.instanceColor.needsUpdate = true; glyphs.forEach((m, n) => { m.material.opacity = damp(m.material.opacity, f > 0.75 + n * 0.8 && f < T - 0.5 ? 1 : 0, 10, dt); }); rings.forEach((m, i) => { const talk = f > 4.6 && f < T - 0.3, k = mod(t * 0.9 + i / 3, 1); m.visible = talk; m.position.set(9.6, 3.3 + k * 1.5, 5.8 + k * 3); m.rotation.x = -0.45; m.scale.setScalar(1 + k * 1.7); m.material.opacity = 1 - k; }); });
  }
  stand();

  /* ----- vehicles ----- */
  function wheel(k, x, y, z, r = 0.3, w = 0.22) { k.cyl(r, r, w, x, y - w / 2, z, "#221d33", { seg: 12, rx: Math.PI / 2 }); k.cyl(r * 0.5, r * 0.5, w + 0.04, x, y - w / 2 - 0.02, z, "#d9d3cf", { seg: 8, rx: Math.PI / 2 }); }
  function rickshaw(k) { // forward is +x
    k.box(2.7, 0.24, 1.42, -0.05, 0.4, 0, "#17432f"); k.slab([[-1.52, 0.5], [-1.6, 1.15], [-1.35, 1.22], [-0.2, 1.22], [-0.2, 0.5]], 1.5, 0, 0, 0, C.green); k.slab([[0.72, 0.42], [1.58, 0.42], [1.66, 0.68], [1.36, 1.2], [1.02, 1.32]], 1.02, 0, 0, 0, C.green); k.slab([[0.7, 0.42], [1.0, 0.42], [1.1, 1.3], [0.98, 1.3]], 1.44, 0, 0, 0, C.green);
    k.box(1.34, 0.16, 1.54, -0.86, 0.98, 0, C.yellow);
    k.slab([[-1.62, 1.18], [-1.7, 1.62], [-1.5, 2.12], [-1.1, 2.26], [0.55, 2.26], [1.14, 2.12], [1.16, 2.02], [0.55, 2.08], [-1.02, 2.08], [-1.3, 1.95], [-1.42, 1.6], [-1.4, 1.18]], 1.56, 0, 0, 0, C.yellow); k.slab([[-1.7, 1.4], [-1.55, 2.08], [-1.1, 2.24], [-0.72, 2.24], [-0.82, 1.7], [-1, 1.22], [-1.6, 1.22]], 0.05, 0, 0, 0.77, C.yellow); k.slab([[-1.7, 1.4], [-1.55, 2.08], [-1.1, 2.24], [-0.72, 2.24], [-0.82, 1.7], [-1, 1.22], [-1.6, 1.22]], 0.05, 0, 0, -0.77, C.yellow);
    k.box(0.1, 1.0, 0.09, 1.07, 1.2, 0.68, C.ink, { rz: 0 }); k.box(0.1, 1.0, 0.09, 1.07, 1.2, -0.68, C.ink); k.box(0.07, 0.95, 0.07, 0.1, 1.18, 0.72, C.ink); k.box(0.07, 0.95, 0.07, 0.1, 1.18, -0.72, C.ink);
    k.box(0.06, 0.72, 1.24, 1.08, 1.36, 0, "#bfe6f5"); k.box(0.5, 0.5, 1.3, -0.95, 0.75, 0, "#7d2433"); k.box(0.14, 0.75, 1.3, -1.28, 1, 0, "#7d2433"); k.box(0.42, 0.3, 0.7, 0.3, 0.75, 0, "#7d2433");
    k.cyl(0.2, 0.25, 0.62, 0.34, 1.0, 0, "#b9975b", { seg: 8 }); k.ball(0.2, 0.36, 1.78, 0, SKIN[1], { d: 1 }); k.ball(0.205, 0.33, 1.85, 0, "#241a26", { d: 1, sy: 0.7 }); k.box(0.5, 0.09, 0.09, 0.6, 1.35, 0.24, "#b9975b", { rz: -0.15 }); k.box(0.5, 0.09, 0.09, 0.6, 1.35, -0.24, "#b9975b", { rz: -0.15 });
    k.box(0.1, 0.09, 1, 0.86, 1.28, 0, C.ink); k.cyl(0.17, 0.17, 0.12, 1.6, 0.8, 0, "#fff3c4", { seg: 10, rz: Math.PI / 2 }); k.box(0.5, 0.1, 0.42, 1.36, 0.42, 0, C.green);
    for (const s of [-1, 1]) { k.box(0.06, 0.16, 0.2, -1.64, 0.85, s * 0.6, C.red); k.box(0.16, 0.12, 0.05, 1.12, 1.5, s * 0.84, C.ink); }
  }
  const hero = new THREE.Group(), body = new THREE.Group(); scene.add(hero); hero.add(body); hero.scale.setScalar(1.32);
  body.add(mesh(rickshaw));
  const wheels = [[1.2, 0.31, 0], [-0.98, 0.31, 0.66], [-0.98, 0.31, -0.66]].map((w) => { const m = mesh((k) => { wheel(k, 0, 0, 0, 0.32, 0.2); k.box(0.36, 0.08, 0.27, 0, -0.04, 0, "#8d86a6"); }); m.position.set(...w); hero.add(m); return m; });
  const hireMat = new THREE.MeshBasicMaterial({ map: paint(256, 80, (c) => { c.fillStyle = C.red; c.fillRect(0, 0, 256, 80); c.fillStyle = "#fff"; c.font = `800 56px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("FOR HIRE", 128, 45); }) });
  const hireSide = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.5), hireMat); body.add(hireSide); hireSide.position.set(-0.62, 2.58, 0.06); { const back = hireSide.clone(); back.rotation.y = Math.PI; back.position.z = -0.06; body.add(back); body.add(mesh((k) => { k.box(1.74, 0.6, 0.1, -0.62, 2.28, 0, C.ink); })); }
  const hat = mesh((k) => { k.cyl(0.62, 0.62, 0.24, 0, 0, 0, "#ffffff", { seg: 12 }); k.cyl(0.24, 0.55, 0.62, 0, 0.2, 0, C.red, { seg: 12 }); k.cyl(0.05, 0.25, 0.6, -0.16, 0.74, 0, C.red, { seg: 10, rz: 0.55 }); k.ball(0.17, -0.42, 1.2, 0, "#ffffff", { d: 1 }); }); hat.position.set(0.78, 2.2, 0); hat.rotation.z = -0.12; hat.scale.setScalar(0.8); body.add(hat);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: "#ffe6a8", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beam.position.set(4.6, 0.06, 0); hero.add(beam);

  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.34, 1), new THREE.MeshLambertMaterial({ color: "#fff7ee" }), 16); puffs.frustumCulled = false; scene.add(puffs);
  const puff = Array.from({ length: 16 }, () => ({ life: 0, x: 0, y: 0, z: 0 })); let puffAt = 0, puffN = 0;

  const TRAFFIC = [];
  function vehicle(build, u, speed, off = -2) { const m = mesh(build); scene.add(m); TRAFFIC.push({ m, u, speed, off }); }
  const car = (c) => (k) => { k.box(3.2, 0.6, 1.5, 0, 0.35, 0, c); k.slab([[-1.1, 0], [0.95, 0], [0.5, 0.62], [-0.8, 0.62]], 1.34, 0, 0.95, 0, "#a9d5e8"); k.box(1.2, 0.08, 1.3, -0.15, 1.55, 0, c); for (const x of [1, -1]) for (const z of [0.7, -0.7]) wheel(k, x, 0.35, z, 0.34); k.box(0.06, 0.18, 1.2, 1.62, 0.6, 0, "#fff3c4"); };
  const bus = (k) => { k.box(7.4, 2.5, 2.1, 0, 0.55, 0, "#1f74bd"); k.box(7.44, 0.42, 2.14, 0, 0.95, 0, C.white); k.box(7, 0.16, 1.9, 0, 3.05, 0, C.white); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(0.92, 0.85, 0.05, -2.8 + i * 1.12, 1.75, s * 1.06, "#bfe6f5"); k.box(0.06, 1.1, 1.8, 3.71, 1.5, 0, "#bfe6f5"); k.box(0.08, 0.34, 1.6, 3.72, 2.68, 0, C.yellow); for (const x of [2.4, -2.4]) for (const z of [0.95, -0.95]) wheel(k, x, 0.45, z, 0.46, 0.28); };
  const scooter = (k) => { k.box(1.3, 0.24, 0.3, 0, 0.45, 0, C.teal); k.box(0.12, 0.8, 0.3, 0.55, 0.45, 0, C.teal); wheel(k, 0.62, 0.3, 0, 0.3, 0.14); wheel(k, -0.58, 0.3, 0, 0.3, 0.14); k.cyl(0.18, 0.22, 0.7, -0.2, 0.75, 0, C.orange, { seg: 7 }); k.ball(0.23, -0.18, 1.65, 0, C.yellow, { d: 1 }); };
  vehicle(car(C.white), 0.2, 6); vehicle((k) => rickshaw(k), 0.29, 5); vehicle(car(C.red), 0.42, 6.4); vehicle(scooter, 0.5, 6.6, -1.6); vehicle(bus, 0.61, 5); vehicle(car("#f0b429"), 0.7, 6.1); vehicle((k) => rickshaw(k), 0.8, 5.3); vehicle(car(C.blue), 0.9, 6);
  { // a cow, unbothered, by the side of the road
    stand(frameAt(1.5 / PLACES, 5.3, 0.3)); const w = "#fbf3e6"; solid.box(1.7, 0.85, 0.75, 0, 0.95, 0, w); solid.box(0.5, 0.5, 0.45, 1.05, 1.5, 0, w); solid.box(0.3, 0.26, 0.36, 1.4, 1.48, 0, "#e7b8a8"); solid.ball(0.34, 0.45, 1.85, 0, w, { d: 0 }); for (const x of [-0.65, 0.65]) for (const z of [-0.25, 0.25]) solid.box(0.18, 0.75, 0.18, x, 0.3, z, w); for (const s of [-1, 1]) { solid.cyl(0.02, 0.07, 0.4, 1.02, 1.95, s * 0.17, s > 0 ? C.pink : C.yellow, { seg: 5, rx: s * 0.4 }); solid.box(0.12, 0.1, 0.3, 0.92, 1.72, s * 0.34, w); } solid.box(0.55, 0.4, 0.78, -0.3, 1.2, 0, "#9a6a48"); solid.box(0.07, 0.8, 0.07, -0.9, 0.9, 0, w); stand();
  }

  // people strolling along the pavements
  const walkers = [], WN = small ? 16 : 30;
  for (let i = 0; i < WN; i++) { const m = mesh((k) => person(k, 0, 0, 0)); scene.add(m); walkers.push({ m, u: R(), off: R() < 0.6 ? 5.4 : -5.3, v: (0.8 + R() * 0.7) * (R() < 0.5 ? 1 : -1), s: R() * 9 }); }

  // clouds
  const clouds = [], cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#fff4f0", emissiveIntensity: 0.5 });
  for (let i = 0; i < 12; i++) { const m = mesh((k) => { for (let j = 0; j < 5; j++) k.ball(2.4 + R() * 2.4, (j - 2) * 3.2, R() * 1.2, (R() - 0.5) * 3, "#ffffff", { d: 1, sy: 0.62 }); }, cloudMat, false); const a = (i / 12) * TAU + R() * 0.3; m.userData = { a, r: 105 + R() * 60, y: 34 + R() * 20 }; m.scale.setScalar(0.9 + R() * 0.8); scene.add(m); clouds.push(m); }

  // sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, night: { value: 0 }, time: { value: 0 } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec3 d; uniform vec3 top, low; uniform float night, time;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){ vec3 n = normalize(d); vec3 c = mix(low, top, smoothstep(0.02, 0.42, n.y));
        vec3 g = floor(n*170.); float s = h(g); vec3 f = fract(n*170.)-.5;
        c += night * step(.9965, s) * smoothstep(.42,.0,length(f)) * (.6+.4*sin(time*2.+s*4000.)) * smoothstep(.05,.3,n.y);
        gl_FragColor = vec4(c,1.); #include <colorspace_fragment>
      }`.replace("; #include", ";\n#include")
  }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(13, 40), new THREE.MeshBasicMaterial({ color: "#fff3cf", transparent: true, opacity: 0, fog: false, depthWrite: false })); { const a = ROAD.at(0.035); moon.position.set(a.ox * 400, 118, a.oz * 400); moon.lookAt(0, 0, 0); } scene.add(moon);

  // lights
  const sun = new THREE.DirectionalLight("#fff", 3), fill = new THREE.HemisphereLight("#fff", "#999", 1.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 40, bottom: -40, near: 10, far: 190 });
  scene.add(sun, sun.target, fill);

  // snow, in December
  const SN = small ? 700 : 1500, snowPos = new Float32Array(SN * 3), snowV = new Float32Array(SN); for (let i = 0; i < SN; i++) { snowPos[i * 3] = R() * 90; snowPos[i * 3 + 1] = R() * 46; snowPos[i * 3 + 2] = R() * 90; snowV[i] = 1.6 + R() * 2.4; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3)); const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: soft, color: "#ffffff", size: 0.75, transparent: true, depthWrite: false, opacity: 0.95 })); snow.frustumCulled = false; scene.add(snow);

  // fireworks, around New Year
  const FN = 80, bursts = Array.from({ length: 5 }, (_, i) => { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(FN * 3), 3)); const m = new THREE.Points(geo, new THREE.PointsMaterial({ map: soft, size: 7, color: ["#ff6b8a", "#ffd84a", "#7dffb2", "#7cc8ff", "#ff9cf0"][i], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.frustumCulled = false; scene.add(m); const dir = Array.from({ length: FN }, () => { const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; }); return { m, dir, t: -i * 0.7, x: 0, y: 0 }; });

  // hang lights on the lamp posts for the season
  const bulbs = mesh((k) => {
    const n = 324, cs = ["#ff5a5f", "#ffd84a", "#4be38a", "#58b7ff", "#ff8fd0"], hang = (u) => { const sag = Math.abs(mod(u * 54 - 0.25, 1) - 0.5) * 2, a = ROAD.at(u, 6.1); return new THREE.Vector3(a.x, 4.5 - (1 - sag * sag) * 0.8, a.z); };
    for (let i = 0; i < n; i++) {
      const u = i / n, post = (Math.floor(u * 54 - 0.25) + 0.25) / 54, bare = (q) => Math.abs(mod(q * PLACES + 0.5, 1) - 0.5) < 0.2 || Math.abs(q * PLACES - 1.5) < 0.16;
      if (bare(post) || bare(post + 1 / 54)) continue; // only between two lamp posts
      const a = hang(u), b = hang(u + 1 / n), d = b.clone().sub(a);
      k.box(d.length(), 0.045, 0.045, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, "#3b3553", { ry: -Math.atan2(d.z, d.x), rz: Math.atan2(d.y, Math.hypot(d.x, d.z)) });
      k.ball(0.17, a.x, a.y - 0.14, a.z, cs[i % 5], { d: 0 });
    }
    k.at(frameAt(0, OFF)); for (let i = 0; i < 44; i++) k.ball(0.17, -14.6 + i * 0.68, 0.98, 5.36, cs[i % 5], { d: 0 }); // and round the sign
  }, new THREE.MeshBasicMaterial({ vertexColors: true }), false); scene.add(bulbs);

  /* ----- put the merged kits in the scene ----- */
  const addKit = (kit, mat, cast, receive) => { const m = new THREE.Mesh(kit.geometry(), mat); m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; scene.add(m); kit.pos = kit.nor = kit.col = null; return m; };
  addKit(ground, solidMat, false, true); addKit(solid, solidMat, true, true); addKit(lit, windowMat, false, true); addKit(dark, solidMat, false, true); const glowMesh = addKit(glow, glowMat, false, false);

  /* ----- things you can click ----- */
  const hits = []; for (let i = 0; i < PLACES; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(27, i === 10 ? 20 : i === 4 || i === 5 || i === 6 ? 15 : 12, 17)); m.applyMatrix4(frameAt(i / PLACES, OFF)); m.translateY(i === 10 ? 10 : i === 4 || i === 5 || i === 6 ? 7.5 : 6); m.userData.stop = i; m.updateMatrixWorld(); hits.push(m); }
  const autoHit = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 3.4)); autoHit.userData.auto = true;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  /* ----- state ----- */
  const state = { p: 0, v: 0, target: 0, face: 1, way: 1, dock: 0, head: 0, bpm: 72, word: "hello", spin: 0, look: 0, lookTo: 0, tilt: 0, tiltTo: 0, time: 0, w: 1, h: 1, card: 0.34, hop: 0, hopV: 0, lift: 0 };
  const eye = new THREE.Vector3(), aimAt = new THREE.Vector3();

  function size(w, h, ratio) { state.w = w; state.h = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }

  function update(dt) {
    const s = state; s.time += dt;
    // drive towards the target: quick to start, never faster than the eye can follow
    const want = clamp((s.target - s.p) * 4.2, -2.6, 2.6); s.v = damp(s.v, want, 9, dt); s.p += s.v * dt; if (Math.abs(s.target - s.p) < 0.0004 && Math.abs(s.v) < 0.002) { s.p = s.target; s.v = 0; }
    s.look = damp(s.look, s.lookTo, 5, dt); s.tilt = damp(s.tilt, s.tiltTo, 5, dt); s.lift = damp(s.lift, clamp((Math.abs(s.v) - 0.9) / 1.7, 0, 1), 3, dt);
    pose(dt);
  }

  function pose(dt) {
    const s = state, p = clamp(s.p, 0, PLACES), nearest = Math.round(p), gapTo = Math.abs(p - nearest), stop = 1 - smooth(0.05, 0.46, gapTo), shot = SHOTS[nearest % PLACES];
    const u = p / PLACES, a = ROAD.at(u), day = dayAt(p), [sunPower, fillPower, night, fogNear, fogFar, sunHigh] = day.n, portrait = s.w / s.h < 0.8, t = s.time;
    for (let i = 0; i < PLACES; i++) places[i] = i === nearest % PLACES ? stop : 0;

    // the auto
    const lane = ROAD.at(u, 2.05); if (s.v < -0.3) s.way = -1; else if (s.v > -0.06) s.way = 1; s.face = damp(s.face, s.way, 9, dt);
    hero.position.set(lane.x, 0.26, lane.z); hero.rotation.y = -Math.atan2(lane.dz, lane.dx) + (Math.PI * (1 - s.face)) / 2;
    s.hopV += (-s.hop * 120 - s.hopV * 8) * dt; s.hop += s.hopV * dt; const speed = Math.abs(s.v) * (ROAD.total / PLACES); s.spin -= speed * dt / 0.42;
    body.position.y = Math.max(0, s.hop) + Math.sin(t * 38) * 0.012 + Math.abs(Math.sin(t * 9)) * 0.03 * clamp(speed / 12, 0, 1); body.rotation.z = clamp(speed * 0.0035, 0, 0.07) + s.hop * 0.25; body.rotation.x = clamp(speed * 0.004, 0, 0.1); wheels.forEach((w) => (w.rotation.z = s.spin)); autoHit.position.copy(hero.position).setY(1.8); autoHit.rotation.copy(hero.rotation); autoHit.updateMatrixWorld();
    hat.visible = festive.on; bulbs.visible = festive.on; beam.material.opacity = night * 0.85;
    puffAt -= dt * (speed > 2 ? 14 : 2.4); if (puffAt < 0) { puffAt = 1; const q = puff[puffN++ % 16], b = -2.1 * s.face; q.life = 1; q.x = lane.x + lane.dx * b; q.y = 0.75; q.z = lane.z + lane.dz * b; }
    puff.forEach((q, i) => { q.life = Math.max(0, q.life - dt * 1.7); q.y += dt * 0.7; const k = q.life > 0 ? Math.sin(q.life * Math.PI) * (speed > 2 ? 1.15 : 0.6) : 0.0001; puffs.setMatrixAt(i, _m.compose(_p.set(q.x, q.y, q.z), _q.identity(), _s.setScalar(k))); }); puffs.instanceMatrix.needsUpdate = true;

    TRAFFIC.forEach((c) => { c.u -= (c.speed * dt) / ROAD.total; const q = ROAD.at(c.u, c.off); c.m.position.set(q.x, 0.26, q.z); c.m.rotation.y = -Math.atan2(-q.dz, -q.dx); });
    walkers.forEach((w) => { w.u += (w.v * dt) / ROAD.total; const q = ROAD.at(w.u, w.off); w.m.position.set(q.x, 0.3 + Math.abs(Math.sin(t * 6 + w.s)) * 0.09, q.z); w.m.rotation.z = Math.sin(t * 6 + w.s) * 0.05; });
    clouds.forEach((c) => { const d = c.userData, g = d.a + t * 0.004; c.position.set(Math.cos(g) * d.r, d.y, Math.sin(g) * d.r); c.rotation.y = -g + Math.PI / 2; });
    ticks.forEach((f) => f(t, dt, stop, night));

    // camera: stands inside the ring and looks out
    const fov = portrait ? 40 : 30, k = 2 * Math.tan((fov * Math.PI) / 360), aspect = s.w / s.h, ends = nearest === 0 || nearest === PLACES;
    const freeW = portrait ? 1.12 : ends ? (s.h < 500 ? 0.5 : 0.86) : 1 - s.card, freeH = portrait ? (ends ? 0.44 : clamp(0.97 - s.dock - s.head, 0.3, 0.8)) : ends ? 0.62 : 0.84;
    const fit = Math.max((shot.w * (portrait ? 0.84 : 1)) / (k * aspect * freeW), shot.tall / (k * freeH)), travel = portrait ? 40 : 34;
    const dist = lerp(travel, fit, stop) + s.lift * 26, el = lerp(0.3, shot.el, stop) + s.tilt + s.lift * 0.3, yaw = lerp(-0.62, shot.yaw, stop) + s.look, out = lerp(2.5, shot.out, stop);
    aimAt.set(a.x + a.ox * out, lerp(1.6, shot.h, stop), a.z + a.oz * out); const ix = -a.ox, iz = -a.oz, cy = Math.cos(yaw), sy = Math.sin(yaw), dx = ix * cy + iz * sy, dz = -ix * sy + iz * cy;
    eye.set(aimAt.x + dx * dist * Math.cos(el), Math.max(1.6, aimAt.y + dist * Math.sin(el)), aimAt.z + dz * dist * Math.cos(el)); camera.position.copy(eye); camera.fov = fov; camera.aspect = aspect; camera.lookAt(aimAt);
    const sx = portrait || (ends && s.h >= 500) ? 0 : ends ? lerp(0, -0.23, stop) : lerp(0, -s.card * 0.5, stop), top = ends ? lerp(0, portrait ? -0.2 : -0.125, stop) : portrait ? lerp(0.04, (s.dock - s.head) / 2, stop) : 0; camera.setViewOffset(s.w, s.h, sx * s.w, top * s.h, s.w, s.h); camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    // light
    const [skyTop, skyLow, sunCol, fillTop, fillLow] = day.c; sky.material.uniforms.top.value.copy(skyTop); sky.material.uniforms.low.value.copy(skyLow); sky.material.uniforms.night.value = night; sky.material.uniforms.time.value = t; sky.position.copy(eye); scene.fog.color.copy(skyLow); scene.fog.near = Math.max(fogNear, dist + 12); scene.fog.far = Math.max(fogFar, dist + 190);
    sun.color.copy(sunCol); sun.intensity = sunPower; fill.color.copy(fillTop); fill.groundColor.copy(fillLow); fill.intensity = fillPower; const la = Math.atan2(dz, dx) + 0.85; sun.target.position.set(aimAt.x, 0, aimAt.z); sun.position.set(aimAt.x + Math.cos(la) * 70 * Math.cos(sunHigh), 85 * Math.sin(sunHigh), aimAt.z + Math.sin(la) * 70 * Math.cos(sunHigh));
    windowMat.emissiveIntensity = night * 1.05; cloudMat.emissiveIntensity = lerp(0.55, 0.04, night); poolMat.opacity = night * 0.62; letterFace.emissiveIntensity = night * 0.95; letterSide.emissiveIntensity = night * 0.9; glowMat.color.setScalar(lerp(0.92, 1.15, night)); moon.material.opacity = smooth(0.8, 1, night);

    snow.visible = festive.on; if (festive.on) { const bx = aimAt.x - 45, bz = aimAt.z - 45; for (let i = 0; i < SN; i++) { const j = i * 3; snowPos[j + 1] = mod(snowPos[j + 1] - snowV[i] * dt, 46); snowPos[j] = bx + mod(snowPos[j] - bx + Math.sin(t + i) * dt * 0.8, 90); snowPos[j + 2] = bz + mod(snowPos[j + 2] - bz, 90); } snowGeo.attributes.position.needsUpdate = true; }
    const party = festive.on && festive.newYear && p > PLACES - 1.4; bursts.forEach((b, i) => { b.m.visible = party; if (!party) return; b.t += dt * 0.55; if (b.t > 1) { b.t = 0; b.x = (R() - 0.5) * 80; b.y = 44 + R() * 20; b.m.material.color.set(pick(["#ff6b8a", "#ffd84a", "#7dffb2", "#7cc8ff", "#ff9cf0"])); } const e = Math.max(0, b.t), r = 19 * (1 - Math.pow(1 - e, 3)), arr = b.m.geometry.attributes.position.array, o = ROAD.at(0.002, 105); for (let n = 0; n < FN; n++) { const d = b.dir[n]; arr[n * 3] = o.x + o.dx * b.x + d[0] * r; arr[n * 3 + 1] = b.y + d[1] * r - e * e * 6; arr[n * 3 + 2] = o.z + o.dz * b.x + d[2] * r; } b.m.geometry.attributes.position.needsUpdate = true; b.m.material.opacity = b.t < 0 ? 0 : 1 - e * e; });
  }

  function hit(x, y) { // x, y from 0 to 1 across the canvas
    ndc.set(x * 2 - 1, 1 - y * 2); ray.setFromCamera(ndc, camera);
    const auto = ray.intersectObject(autoHit)[0]; if (auto) return { auto: true };
    const letter = ray.intersectObjects(letters, false)[0]; if (letter) return { letter: letter.object.userData.letter };
    const place = ray.intersectObjects(hits, false)[0]; return place && place.distance < 130 ? { stop: place.object.userData.stop } : null;
  }

  return {
    size, update, state, hit, festive, renderer, scene, camera,
    render() { renderer.render(scene, camera); },
    cowAt() { const a = ROAD.at(1.5 / PLACES, 5.3); return { x: a.x, z: a.z, ix: -a.ox, iz: -a.oz, dx: a.dx, dz: a.dz }; },
    clock() { return dayAt(clamp(state.p, 0, PLACES)).n[6]; },
    night() { return dayAt(clamp(state.p, 0, PLACES)).n[2]; },
    honk() { state.hopV = 5; },
    hopLetter(i, power = 9) { letters[i].userData.v = power; },
    jump(p) { state.p = state.target = p; state.v = 0; },
    shadows(on) { renderer.shadowMap.autoUpdate = on; },
    compile() { return renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(); }
  };
}
