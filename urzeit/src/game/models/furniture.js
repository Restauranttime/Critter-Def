// Urzeit – Möbel und Stationen (Lagerfeuer, Bett, Kisten, Werkbank, Schmelzofen …). Ursprung am Boden, Front nach −Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Geo, M, col } from './geo.js';
import { mat } from './materials.js';
import { rng, N, smooth } from './util.js';
import { makeFire, makeGlow, makeBillboards } from './fx.js';

const vary = (R, base, a = 0.12) => { const c = col(base); const f = 1 - a / 2 + R() * a; return [c[0] * f, c[1] * f, c[2] * f]; };
const WOOD = 0xf4efe8, WOOD_D = 0xc4b4a4, ROCK = 0xf0ece6;
const C = (x, y, z, hx, hy, hz, o = {}) => ({ x, y, z, hx, hy, hz, ...o });

export const FURNITURE_INFO = {
  lagerfeuer: { size: [1.3, 0.35, 1.3], colliders: [C(0, 0.12, 0, 0.55, 0.12, 0.55)], walkTop: false, light: [0, 0.6, 0] },
  schlafsack: { size: [0.95, 0.3, 2.05], colliders: [], walkTop: false },
  bett: { size: [1.2, 1.0, 2.2], colliders: [C(0, 0.3, 0, 0.6, 0.3, 1.1, { walk: true })], walkTop: true },
  kiste_klein: { size: [0.96, 0.66, 0.66], colliders: [C(0, 0.33, 0, 0.48, 0.33, 0.33, { walk: true })], walkTop: true },
  kiste_gross: { size: [1.6, 1.05, 1.0], colliders: [C(0, 0.5, 0, 0.8, 0.5, 0.5, { walk: true })], walkTop: true },
  werkbank: { size: [2.0, 1.65, 1.0], colliders: [C(0, 0.48, 0, 1.0, 0.48, 0.48)], walkTop: false },
  schmelzofen: { size: [1.6, 2.4, 1.6], colliders: [C(0, 0.8, 0.05, 0.75, 0.8, 0.75)], walkTop: false, light: [0, 0.9, -0.55] },
  moerser: { size: [0.7, 0.75, 0.7], colliders: [C(0, 0.3, 0, 0.32, 0.3, 0.32)], walkTop: false },
  kochtopf: { size: [1.3, 1.45, 1.3], colliders: [C(0, 0.35, 0, 0.55, 0.35, 0.55)], walkTop: false, light: [0, 0.5, 0] },
  wandfackel: { size: [0.3, 2.1, 0.45], colliders: [], walkTop: false, light: [0, 1.9, 0.33], wallMount: 'Halterung bei z = 0, Wand liegt auf der −Z-Seite, Fackel ragt nach +Z' },
  futtertrog: { size: [2.4, 0.75, 1.0], colliders: [C(0, 0.35, 0, 1.2, 0.35, 0.48)], walkTop: false },
  regentonne: { size: [0.95, 1.1, 0.95], colliders: [C(0, 0.5, 0, 0.45, 0.5, 0.45)], walkTop: false },
  beet: { size: [2.4, 0.45, 1.6], colliders: [C(0, 0.15, 0, 1.2, 0.15, 0.8, { walk: true })], walkTop: true },
};

// ------------------------------------------------------------------ Hilfen
function stoneRing(g, n, r, size, seed, y0 = 0, tint = ROCK) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R() * 0.2, s = size * (0.8 + R() * 0.45);
    g.rock('rock', s, s * (0.7 + R() * 0.4), s * (0.8 + R() * 0.3), { seed: seed * 13 + i, detail: 1, amp: 0.2, flatBottom: 0.45, y0: y0 - 0.02, tint: vary(R, tint, 0.25), us: 1, m: M([Math.cos(a) * r, 0, Math.sin(a) * r], [0, -a + R(), 0]) });
  }
}
function log(g, A, B, r, R, { charred = 0.5, bark = 'bark' } = {}) {
  const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B);
  const mid = a.clone().lerp(b, 1 - charred);
  g.cylAB(bark, A, mid.toArray(), r, r * 0.95, 7, { capBot: true, tint: vary(R, 0xffffff, 0.2), uo: [R(), R()] });
  g.cylAB('char', mid.toArray(), B, r * 0.95, r * 0.75, 7, { capTop: true, tint: 0xffffff, uo: [R(), R()] });
}
// gepolsterter Quader (abgerundet + Beulen)
function cushion(g, key, w, h, d, opt = {}) {
  const geo = new RoundedBoxGeometry(w, h, d, 3, Math.min(h, w, d) * (opt.round ?? 0.35));
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const s = opt.seed || 1;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = N(x * 60 + s * 30, z * 60 + y * 20, 1) - 0.5;
    if (y > h * 0.2) y += n * h * (opt.bumps ?? 0.25) + (1 - (2 * x / w) ** 2) * (1 - (2 * z / d) ** 2) * h * (opt.bulge ?? 0.15);
    pos.setXYZ(i, x, y + h / 2, z);
    uv.setXY(i, uv.getX(i) * Math.max(w, d), uv.getY(i) * Math.max(h, d));
  }
  geo.computeVertexNormals();
  g.geom(key, geo, opt);
}

// ------------------------------------------------------------------ statische Geometrien
const BUILDERS = {
  lagerfeuer(g) {
    const R = rng(101);
    g.cyl('ash', 0.5, 0.42, 0.035, 14, { capTop: true, tint: 0xffffff });
    stoneRing(g, 11, 0.52, 0.13, 7);
    // Scheite als Pyramide
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      log(g, [Math.cos(a) * 0.46, 0.05, Math.sin(a) * 0.46], [Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05], 0.045, R, { charred: 0.55 });
    }
    // Glutstücke
    for (let i = 0; i < 6; i++) { const a = R() * 6.28, r = R() * 0.18; g.rock('char', 0.05, 0.04, 0.04, { seed: 300 + i, detail: 0, amp: 0.2, m: M([Math.cos(a) * r, 0.02, Math.sin(a) * r], [0, R() * 3, 0]) }); }
  },
  schlafsack(g) {
    const R = rng(102);
    // Fell als Unterlage (unregelmäßiger Umriss)
    const prof = [];
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; const r = 1 + (N(Math.cos(a) * 30 + 9, Math.sin(a) * 30 + 9, 2) - 0.5) * 0.35; prof.push([Math.cos(a) * 0.5 * r, Math.sin(a) * 1.02 * r]); }
    g.prism('fur', prof, 'y', 0, 0.025, { tint: 0x8a6a4c, us: 1, noCap0: true });
    // Schlafsack (Segeltuch, gerollt-oben-offen)
    const sq = 0.42;
    g.cyl('cloth', 0.31, 0.3, 1.65, 12, { m: M([0, 0.14, 0.92], [-Math.PI / 2, 0, 0]), squash: sq, rings: 5, wobble: 0.06, capBot: true, tint: 0x8a8a6a });
    // umgeschlagene Decke (Wollfutter) am Kopfende
    g.cyl('fur', 0.315, 0.315, 0.28, 12, { m: M([0, 0.14, -0.6], [-Math.PI / 2, 0, 0]), squash: sq * 1.08, capTop: true, tint: 0xb8a07c });
    // Kissen
    cushion(g, 'cloth', 0.6, 0.14, 0.32, { m: M([0, 0.03, -0.86]), tint: 0xc8bc9a, seed: 3 });
    // Lederriemen
    for (const z of [0.1, 0.65]) g.cyl('leather', 0.325, 0.325, 0.05, 12, { m: M([0, 0.14, z], [-Math.PI / 2, 0, 0]), squash: sq * 1.05, tint: 0x6a4a30 });
  },
  bett(g) {
    const R = rng(103);
    const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
    // Beine/Pfosten
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const h = sz < 0 ? 0.95 : 0.6;
      g.bbox('timber', sx * 0.6 - 0.06 * sx - 0.05, 0, sz * 1.1 - 0.06 * sz - 0.05, sx * 0.6 - 0.06 * sx + 0.05, h, sz * 1.1 - 0.06 * sz + 0.05, 0.012, T({ grain: 'y' }));
      g.cyl('timber', 0.04, 0.055, 0.06, 8, { y0: h, m: M([sx * 0.54, 0, sz * 1.04]), capTop: true, tint: vary(R, WOOD) });
    }
    // Rahmen
    for (const sx of [-1, 1]) g.box('timber', sx * 0.55 - 0.035, 0.22, -1.0, sx * 0.55 + 0.035, 0.36, 1.0, T({ grain: 'z' }));
    for (const sz of [-1, 1]) g.box('timber', -0.5, 0.22, sz * 1.04 - 0.035, 0.5, 0.36, sz * 1.04 + 0.035, T());
    // Kopf- und Fußteil (Bretter)
    for (let i = 0; i < 3; i++) g.box('timber', -0.5, 0.42 + i * 0.16, -1.06, 0.5, 0.56 + i * 0.16, -1.02, T());
    g.box('timber', -0.5, 0.4, 1.02, 0.5, 0.54, 1.06, T());
    // Strohmatratze, Felldecke, Kissen
    cushion(g, 'cloth', 1.04, 0.2, 2.0, { m: M([0, 0.32, 0]), tint: 0xd2c6a8, seed: 5, bulge: 0.2 });
    const top = 0.55;
    g.surf('fur', 12, 14, (u, v) => {
      const x = (u - 0.5) * 1.34, z = -0.15 + v * 1.25;
      const ax = Math.abs(x), over = Math.max(0, ax - 0.5);
      let y = top + 0.02 + (N(u * 40 + 3, v * 40, 2) - 0.5) * 0.04 - over * 0.2;
      if (over > 0) y -= over * 2.3;
      const xx = Math.sign(x) * (Math.min(ax, 0.5) + over * 0.25);
      return [xx, y, z + Math.sin(u * 12) * 0.01];
    }, { su: 1.3, sv: 1.3, back: 0.012, tint: 0x6d5038, backTint: 0x8a7458 });
    cushion(g, 'cloth', 0.62, 0.13, 0.34, { m: M([0, top - 0.02, -0.75]), tint: 0xe2d8c0, seed: 7 });
  },
  kiste_klein(g) { chest(g, 0.96, 0.5, 0.66, 0.66, 104, false); },
  kiste_gross(g) { chest(g, 1.6, 0.72, 1.0, 1.0, 105, true); },
  werkbank(g) {
    const R = rng(106);
    const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD_D, 0.15), ...o });
    // Platte aus drei Bohlen
    for (let i = 0; i < 3; i++) g.bbox('timber', -1.0, 0.86, -0.45 + i * 0.3 + 0.004, 1.0, 0.95, -0.45 + (i + 1) * 0.3 - 0.004, 0.01, T());
    // Beine + Zargen + Ablage
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.bbox('timber', sx * 0.88 - 0.055, 0, sz * 0.36 - 0.055, sx * 0.88 + 0.055, 0.86, sz * 0.36 + 0.055, 0.01, T({ grain: 'y' }));
    for (const sz of [-1, 1]) { g.box('timber', -0.83, 0.7, sz * 0.36 - 0.03, 0.83, 0.86, sz * 0.36 + 0.03, T()); g.box('timber', -0.83, 0.16, sz * 0.36 - 0.03, 0.83, 0.26, sz * 0.36 + 0.03, T()); }
    for (const sx of [-1, 1]) { g.box('timber', sx * 0.88 - 0.03, 0.16, -0.31, sx * 0.88 + 0.03, 0.26, 0.31, T({ grain: 'z' })); }
    for (let i = 0; i < 4; i++) g.box('timber', -0.83, 0.26, -0.33 + i * 0.165 + 0.004, 0.83, 0.29, -0.33 + (i + 1) * 0.165 - 0.004, T());
    // Rückwand mit Werkzeugen
    g.box('timber', -0.95, 0.95, 0.4, 0.95, 1.62, 0.44, T());
    for (const sx of [-1, 1]) g.box('timber', sx * 0.9 - 0.04, 0.95, 0.4, sx * 0.9 + 0.04, 1.64, 0.46, T({ grain: 'y' }));
    // Säge
    g.prism('steel', [[-0.62, 1.05], [-0.22, 1.12], [-0.22, 1.24], [-0.62, 1.2]], 'z', 0.385, 0.39, { u: [1, 0, 0], v: [0, 1, 0] });
    g.box('timber', -0.24, 1.1, 0.37, -0.12, 1.26, 0.4, T());
    // Hammer
    g.cyl('timber', 0.014, 0.016, 0.34, 6, { m: M([0.05, 1.05, 0.38]), tint: vary(R, WOOD) });
    g.box('iron', 0.0, 1.36, 0.36, 0.11, 1.41, 0.4, { tint: 0xffffff });
    // Zange
    g.cylAB('iron', [0.3, 1.08, 0.385], [0.36, 1.42, 0.385], 0.009, 0.009, 5, { tint: 0xffffff });
    g.cylAB('iron', [0.42, 1.08, 0.385], [0.36, 1.42, 0.385], 0.009, 0.009, 5, { tint: 0xffffff });
    // Haken
    for (const x of [-0.42, 0.05, 0.36, 0.7]) g.cyl('iron', 0.008, 0.008, 0.05, 4, { m: M([x, 1.45, 0.4], [Math.PI / 2, 0, 0]), y0: -0.05, tint: 0xffffff });
    // Bohrwinde-artiger Bogen
    g.tube('iron', [[0.62, 1.12, 0.38], [0.66, 1.3, 0.37], [0.8, 1.32, 0.37], [0.84, 1.14, 0.38]], 0.01, 5, { tint: 0xffffff });
    // Schraubstock vorne links
    g.bbox('timber', -0.95, 0.66, -0.56, -0.6, 0.95, -0.47, 0.01, T());
    g.cyl('iron', 0.02, 0.02, 0.3, 8, { m: M([-0.775, 0.8, -0.42], [Math.PI / 2, 0, 0]), y0: -0.2, capTop: true, capBot: true, tint: 0xffffff });
    g.cyl('timber', 0.015, 0.015, 0.32, 6, { m: M([-0.775, 0.8, -0.6], [0, 0, Math.PI / 2]), y0: -0.16, capTop: true, capBot: true, tint: vary(R, WOOD) });
    // kleiner Amboss rechts
    const anv = [[-0.12, 0], [0.12, 0], [0.09, 0.04], [0.06, 0.04], [0.06, 0.1], [0.16, 0.12], [0.2, 0.16], [-0.12, 0.16], [-0.18, 0.13], [-0.06, 0.1], [-0.06, 0.04], [-0.09, 0.04]];
    g.prism('iron', anv.map(([x, y]) => [x + 0.62, y + 0.95]), 'z', -0.12, 0.0, { tint: 0xffffff });
    // Metallbarren und Holzklotz
    for (let i = 0; i < 3; i++) g.cbbox('iron', 0.25 + i * 0.07, 0.975, -0.2, 0.06, 0.05, 0.2, 0.01, { tint: [0.75, 0.75, 0.78] });
    g.cyl('bark', 0.1, 0.1, 0.12, 8, { m: M([-0.35, 0.95, -0.05]), capTop: true, tint: 0xffffff });
  },
  schmelzofen(g) {
    const R = rng(107);
    const S = (o = {}) => ({ tint: vary(R, 0xffffff, 0.08), uo: [R(), R()], ...o });
    // Sockel aus Quadern
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      const x0 = -0.75 + i * 0.375, z0 = -0.75 + k * 0.75;
      g.box('rock', x0 + 0.005, 0, z0 + 0.005, x0 + 0.37, 0.28, z0 + 0.745, { tint: vary(R, ROCK, 0.15), skip: 'ny' });
    }
    // Ofenkörper (Mauerwerk) mit Öffnung vorne
    const y0 = 0.28, y1 = 1.45, hw = 0.6, op = 0.24, oy0 = 0.32, oy1 = 0.78;
    g.box('masonry', -hw, y0, -hw, hw, y1, hw, { skip: 'nz ny py', tint: [0.8, 0.74, 0.68] });
    g.box('masonry', -hw, y0, -hw, -op, y1, -hw + 0.001, { skip: 'pz px nx py ny', tint: [0.8, 0.74, 0.68] });
    g.box('masonry', op, y0, -hw, hw, y1, -hw + 0.001, { skip: 'pz px nx py ny', tint: [0.8, 0.74, 0.68] });
    g.box('masonry', -op, oy1, -hw, op, y1, -hw + 0.001, { skip: 'pz px nx py ny', tint: [0.62, 0.56, 0.5] });
    g.box('masonry', -op, y0, -hw, op, oy0, -hw + 0.001, { skip: 'pz px nx py ny', tint: [0.7, 0.64, 0.58] });
    // Laibung + Innenraum (dunkel)
    g.box('rock', -op, oy0, -hw, op, oy1, -hw + 0.35, { skip: 'nz pz', tint: [0.12, 0.1, 0.09] });
    g.box('rock', -op, oy0, -hw + 0.35, op, oy1, -hw + 0.36, { skip: 'nz px nx py ny', tint: [0.1, 0.08, 0.07] });
    // Bogenstein über der Öffnung
    g.box('rock', -op - 0.08, oy1, -hw - 0.04, op + 0.08, oy1 + 0.14, -hw + 0.05, S({ tint: [0.7, 0.66, 0.6] }));
    // Glutbett im Inneren
    for (let i = 0; i < 7; i++) g.rock('char', 0.06, 0.05, 0.05, { seed: 500 + i, detail: 0, amp: 0.25, y0: oy0, m: M([(R() - 0.5) * 0.34, 0, -hw + 0.08 + R() * 0.24], [0, R() * 3, 0]) });
    // Abdeckplatte + Kamin (Pyramidenstumpf)
    g.box('rock', -hw - 0.04, y1, -hw - 0.04, hw + 0.04, y1 + 0.1, hw + 0.04, S());
    g.cyl('masonry', 0.72, 0.36, 0.55, 4, { y0: y1 + 0.1, phase: Math.PI / 4, tint: [0.72, 0.66, 0.6] });
    g.cyl('masonry', 0.3, 0.27, 0.6, 4, { y0: y1 + 0.65, phase: Math.PI / 4, tint: [0.66, 0.6, 0.55] });
    g.cyl('rock', 0.33, 0.33, 0.08, 4, { y0: y1 + 1.25, phase: Math.PI / 4, capTop: true, tint: [0.3, 0.27, 0.25] });
    // Blasebalg rechts
    const bx = 0.78;
    g.box('timber', bx - 0.12, 0.28, -0.3, bx + 0.12, 0.31, 0.25, { grain: 'z', tint: vary(R, WOOD) });
    g.lathe('leather', [[0.02, 0], [0.14, 0.04], [0.17, 0.11], [0.15, 0.17], [0.02, 0.2]], 10, { m: M([bx, 0.33, -0.05], [Math.PI / 2, 0, 0], [1, 1, 0.55]), tint: 0x7a5a3a });
    g.box('timber', bx - 0.12, 0.37, -0.32, bx + 0.12, 0.4, 0.22, { grain: 'z', tint: vary(R, WOOD), m: M([0, 0.0, 0], [-0.12, 0, 0]) });
    g.cylAB('iron', [bx, 0.33, -0.32], [hw + 0.02, 0.45, -0.32], 0.03, 0.025, 7, { tint: 0xffffff });
    g.cyl('timber', 0.015, 0.015, 0.35, 5, { m: M([bx, 0.39, 0.22], [Math.PI / 2 - 0.12, 0, 0]), tint: vary(R, WOOD) });
    // Barren und Erz davor
    for (let i = 0; i < 3; i++) g.cbbox('iron', -0.85 + i * 0.09, 0.025, -0.75, 0.07, 0.05, 0.22, 0.012, { tint: [0.8, 0.8, 0.82] });
    for (let i = 0; i < 4; i++) g.rock('rock', 0.08, 0.07, 0.07, { seed: 600 + i, detail: 1, amp: 0.25, m: M([0.55 + (i % 2) * 0.12, 0, -0.85 + ((i / 2) | 0) * 0.12]), tint: [0.45, 0.36, 0.32] });
  },
  moerser(g) {
    const R = rng(108);
    // Baumstumpf
    g.cyl('bark', 0.29, 0.26, 0.34, 11, { tint: 0xffffff, wobble: 0.1, rings: 2 });
    g.cyl('timber', 0.255, 0.255, 0.01, 11, { y0: 0.335, capTop: true, tint: vary(R, 0xf0e4d0), wobble: 0.1 });
    // Steinmörser
    g.lathe('rock', [[0.1, 0.345], [0.2, 0.36], [0.235, 0.45], [0.23, 0.56], [0.21, 0.6], [0.17, 0.6], [0.15, 0.52], [0.1, 0.45], [0.0, 0.43]], 16, { tint: [0.8, 0.78, 0.74] });
    // Beerenbrei im Mörser
    g.cyl('meat', 0.14, 0.14, 0.01, 12, { y0: 0.5, capTop: true, tint: [0.35, 0.12, 0.45] });
    // Stößel (angelehnt)
    g.lathe('rock', [[0.0, 0], [0.04, 0.01], [0.045, 0.06], [0.03, 0.15], [0.028, 0.3], [0.033, 0.34], [0.0, 0.35]], 9, { m: M([0.05, 0.47, 0.02], [0, 0, -0.45]), tint: [0.75, 0.72, 0.68] });
    // ein paar Beeren und Blätter auf dem Stumpf
    const berry = new THREE.IcosahedronGeometry(0.018, 0);
    for (let i = 0; i < 7; i++) g.geom('glossy', berry, { m: M([-0.16 + (i % 3) * 0.035, 0.36, 0.12 + ((i / 3) | 0) * 0.03]), tint: i % 2 ? 0x3c2a6a : 0x5a2a7a });
  },
  kochtopf(g) {
    const R = rng(109);
    g.cyl('ash', 0.38, 0.32, 0.03, 12, { capTop: true, tint: 0xffffff });
    stoneRing(g, 8, 0.4, 0.11, 19);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.6; log(g, [Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34], [Math.cos(a) * 0.04, 0.2, Math.sin(a) * 0.04], 0.035, R, { charred: 0.6 }); }
    // Dreibein
    const top = [0, 1.38, 0];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; g.cylAB('pole', [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * -0.06, 1.45, Math.sin(a) * -0.06], 0.035, 0.028, 6, { capTop: true, capBot: true, tint: vary(R, 0xf6eee0, 0.2) }); }
    g.cyl('cord', 0.07, 0.07, 0.1, 7, { y0: 1.32, tint: 0xffffff });
    // Kette
    for (let i = 0; i < 6; i++) g.cyl('iron', 0.012, 0.012, 0.09, 4, { y0: 1.33 - (i + 1) * 0.095, m: M([0, 0, 0], [0, i * 1.57, 0]), tint: 0xffffff });
    // Gusseisentopf
    const potY = 0.42;
    g.lathe('iron', [[0, potY], [0.1, potY + 0.005], [0.19, potY + 0.05], [0.215, potY + 0.15], [0.205, potY + 0.26], [0.225, potY + 0.28], [0.22, potY + 0.3], [0.19, potY + 0.29], [0.185, potY + 0.2]], 16, { tint: [0.6, 0.6, 0.6] });
    g.cyl('cooked', 0.186, 0.186, 0.005, 14, { y0: potY + 0.215, capTop: true, tint: [0.75, 0.6, 0.45] });
    g.tube('iron', [[-0.22, potY + 0.28, 0], [-0.17, potY + 0.48, 0], [0, potY + 0.76, 0], [0.17, potY + 0.48, 0], [0.22, potY + 0.28, 0]], 0.008, 5, { tint: 0xffffff });
    for (let i = 0; i < 3; i++) g.cyl('iron', 0.018, 0.012, 0.05, 5, { y0: potY - 0.05, m: M([Math.cos(i * 2.09) * 0.11, 0, Math.sin(i * 2.09) * 0.11]), tint: 0xffffff });
    // Kelle angelehnt
    g.cylAB('timber', [0.5, 0, -0.35], [0.38, 0.55, -0.25], 0.012, 0.012, 5, { tint: vary(R, WOOD) });
  },
  wandfackel(g) {
    const R = rng(110);
    // Wandbrett + eiserner Halter (Wand bei z < 0)
    g.box('timber', -0.09, 1.38, 0, 0.09, 1.78, 0.035, { grain: 'y', tint: vary(R, WOOD_D) });
    for (const y of [1.44, 1.72]) g.cyl('iron', 0.012, 0.012, 0.012, 6, { m: M([0, y, 0.035], [Math.PI / 2, 0, 0]), capTop: true, tint: 0xffffff });
    g.tube('iron', [[0, 1.5, 0.035], [0, 1.52, 0.12], [0, 1.6, 0.2]], 0.012, 5, { tint: 0xffffff });
    g.tube('iron', [[0, 1.7, 0.035], [0, 1.69, 0.12], [0, 1.66, 0.19]], 0.012, 5, { tint: 0xffffff });
    g.cyl('iron', 0.045, 0.045, 0.04, 8, { m: M([0, 1.62, 0.21], [-0.3, 0, 0]), tint: 0xffffff });
    // Fackelstiel + umwickelter Kopf
    g.cylAB('pole', [0, 1.36, 0.15], [0, 1.82, 0.29], 0.022, 0.028, 6, { capBot: true, tint: vary(R, 0xf0e4d0) });
    g.cylAB('cloth', [0, 1.74, 0.265], [0, 1.88, 0.308], 0.045, 0.04, 8, { capTop: true, tint: [0.32, 0.26, 0.2] });
    g.cylAB('cord', [0, 1.73, 0.262], [0, 1.76, 0.27], 0.047, 0.047, 8, { tint: 0xffffff });
  },
  futtertrog(g) {
    const R = rng(111);
    const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
    // Trog (V-Form) entlang x
    const prof = [[-0.12, 0.38], [0.12, 0.38], [0.36, 0.7], [0.32, 0.72], [0.1, 0.43], [-0.1, 0.43], [-0.32, 0.72], [-0.36, 0.7]];
    g.prism('timber', prof, 'x', -1.1, 1.1, T());
    for (const s of [-1, 1]) g.prism('timber', [[-0.36, 0.38], [0.36, 0.38], [0.38, 0.74], [-0.38, 0.74]], 'x', s * 1.1 - 0.025, s * 1.1 + 0.025, T({ grain: 'z' }));
    // Böcke
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) g.cylAB('pole', [s * 0.95, 0, t * 0.42], [s * 0.95, 0.5, -t * 0.12], 0.045, 0.04, 6, { capTop: true, capBot: true, tint: vary(R, 0xf0e4d0) });
      g.box('timber', s * 0.95 - 0.04, 0.3, -0.35, s * 0.95 + 0.04, 0.38, 0.35, T({ grain: 'z' }));
    }
    // Heu-Füllung + Futter
    g.surf('thatch', 16, 5, (u, v) => {
      const x = -1.06 + u * 2.12, w = 0.1 + v * 0.22;
      const side = (v - 0.5) * 2;
      return [x, 0.6 + Math.cos(side * 1.4) * 0.08 + (N(u * 50, v * 9, 0) - 0.5) * 0.06, side * 0.3];
    }, { su: 2.1, sv: 0.6, tint: 0xd8c8a0 });
    const berry = new THREE.IcosahedronGeometry(0.03, 0);
    for (let i = 0; i < 14; i++) g.geom('glossy', berry, { m: M([-0.7 + R() * 0.5, 0.67, (R() - 0.5) * 0.3]), tint: R() > 0.5 ? 0x7a1820 : 0x3a2a6a });
    g.rock('meat', 0.12, 0.08, 0.09, { seed: 777, detail: 1, amp: 0.2, m: M([0.55, 0.62, 0.02], [0, 0.5, 0]), tint: 0xffffff });
  },
  regentonne(g) {
    const R = rng(112);
    // Fass aus Dauben
    const n = 14, prof = (r) => [[r * 0.82, 0.0], [r * 0.93, 0.25], [r, 0.5], [r * 0.93, 0.75], [r * 0.84, 0.98]];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + 0.004, a1 = ((i + 1) / n) * Math.PI * 2 - 0.004;
      g.lathe('timber', prof(0.44), 2, { a0, a1, tint: vary(R, WOOD, 0.22), uo: [R(), R()], uScale: 1 });
    }
    g.lathe('timber', prof(0.4).reverse(), 16, { tint: [0.35, 0.28, 0.2] });
    g.cyl('timber', 0.36, 0.36, 0.03, 16, { y0: 0.98, tint: [0.5, 0.4, 0.3] });
    // Reifen
    for (const [y, r] of [[0.1, 0.395], [0.33, 0.43], [0.67, 0.43], [0.9, 0.4]]) g.cyl('iron', r, r, 0.045, 18, { y0: y - 0.022, tint: 0xffffff });
    // Wasser
    g.cyl('water', 0.37, 0.37, 0.001, 18, { y0: 0.9, capTop: true, tint: 0xffffff });
    // Zapfhahn + Kelle
    g.cyl('timber', 0.03, 0.025, 0.12, 6, { m: M([0, 0.18, -0.38], [-Math.PI / 2, 0, 0]), capTop: true, tint: vary(R, WOOD_D) });
    g.cyl('timber', 0.015, 0.015, 0.06, 6, { m: M([0, 0.18, -0.48]), y0: -0.03, capTop: true, capBot: true, tint: vary(R, WOOD_D) });
    g.cylAB('timber', [0.26, 1.02, 0.1], [0.1, 1.3, 0.2], 0.014, 0.014, 5, { tint: vary(R, WOOD) });
    g.lathe('timber', [[0, 0.88], [0.05, 0.89], [0.07, 0.93], [0.07, 0.96]], 8, { m: M([0.27, 0.1, 0.09]), tint: vary(R, WOOD) });
  },
  beet(g) {
    const R = rng(113);
    // Einfassung aus Rundhölzern
    for (const s of [-1, 1]) {
      for (const y of [0.06, 0.18]) g.cyl('pole', 0.06, 0.06, 2.4, 7, { m: M([0, y, s * 0.74], [0, 0, Math.PI / 2]), y0: -1.2, capTop: true, capBot: true, tint: vary(R, 0xe8dcc8, 0.2), phase: R() });
      for (const y of [0.06, 0.18]) g.cyl('pole', 0.06, 0.06, 1.36, 7, { m: M([s * 1.14, y, 0], [Math.PI / 2, 0, 0]), y0: -0.68, capTop: true, capBot: true, tint: vary(R, 0xe8dcc8, 0.2), phase: R() });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl('pole', 0.05, 0.045, 0.32, 6, { m: M([sx * 1.17, 0, sz * 0.78]), capTop: true, tint: vary(R, 0xe8dcc8, 0.2) });
    // Erde (Hügel mit Furchen)
    g.surf('soil', 20, 12, (u, v) => {
      const x = -1.08 + u * 2.16, z = -0.68 + v * 1.36;
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const furrow = Math.cos(v * Math.PI * 6) * 0.025;
      return [x, 0.12 + smooth(0, 0.12, edge) * (0.12 + furrow) + (N(u * 40, v * 30, 1) - 0.5) * 0.03, z];
    }, { su: 2.2, sv: 1.4, tint: 0xffffff });
  },
};

// Truhe/Kiste: Bretter, Eisenecken, Seilgriffe (big = gewölbter Deckel mit Eisenbändern und Messingschloss)
function chest(g, W, Hb, D, _d, seed, big) {
  const R = rng(seed);
  const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, big ? WOOD_D : WOOD, 0.18), ...o });
  const sb = (k, x0, y0, z0, x1, y1, z1, o) => g.box(k, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), o);
  const hw = W / 2, hd = D / 2, th = 0.03;
  const nb = big ? 4 : 3, bh = Hb / nb;
  for (let i = 0; i < nb; i++) {
    const y0 = 0.04 + i * bh + 0.003, y1 = 0.04 + (i + 1) * bh - 0.003;
    g.box('timber', -hw + th, y0, -hd, hw - th, y1, -hd + th, T({ skip: 'px nx' }));
    g.box('timber', -hw + th, y0, hd - th, hw - th, y1, hd, T({ skip: 'px nx' }));
    g.box('timber', -hw, y0, -hd, -hw + th, y1, hd, T({ grain: 'z' }));
    g.box('timber', hw - th, y0, -hd, hw, y1, hd, T({ grain: 'z' }));
  }
  g.box('timber', -hw, 0, -hd, hw, 0.04, hd, T({ skip: 'ny' }));
  const top = Hb + 0.04;
  g.box('timber', -hw + th, top - 0.01, -hd + th, hw - th, top, hd - th, T({ skip: 'ny', tint: [0.2, 0.16, 0.12] }));
  // senkrechte Eckleisten außen auf der Front/Rückseite
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) sb('timber', sx * (hw - 0.07), 0, sz * hd, sx * hw, top, sz * (hd + 0.015), T({ grain: 'y' }));
  if (!big) {
    for (let i = 0; i < 3; i++) g.box('timber', -hw - 0.02, top + 0.005, -hd - 0.02 + i * (D + 0.04) / 3 + 0.003, hw + 0.02, top + 0.065, -hd - 0.02 + (i + 1) * (D + 0.04) / 3 - 0.003, T());
    for (const sx of [-0.7, 0.7]) g.box('timber', sx * hw - 0.04, top + 0.065, -hd - 0.02, sx * hw + 0.04, top + 0.095, hd + 0.02, T({ grain: 'z' }));
    g.box('iron', -0.04, top - 0.14, -hd - 0.03, 0.04, top + 0.03, -hd - 0.015, { tint: 0xffffff });
  } else {
    const r = hd + 0.02, sq = 0.55;
    g.cyl('timber', r, r, W + 0.04, 14, { m: M([-hw - 0.02, top, 0], [0, 0, -Math.PI / 2], [sq, 1, 1]), tint: vary(R, WOOD_D) });
    const arc = (rr) => { const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push([Math.cos(a) * rr, top + Math.sin(a) * rr * sq]); } return pts; };
    for (const s of [-1, 1]) g.prism('timber', arc(r), 'x', s * (hw + 0.02) - 0.012, s * (hw + 0.02) + 0.012, T({ grain: 'z' }));
    for (const x of [-0.62, 0, 0.62]) {
      g.tube('iron', arc(r + 0.006).map(([z, y]) => [x * hw, y, z]), () => [0.006, 0.03], 4, { tint: 0xffffff, up: [1, 0, 0] });
      sb('iron', x * hw - 0.03, 0.04, -hd - 0.015, x * hw + 0.03, top, -hd - 0.023, { tint: 0xffffff });
      sb('iron', x * hw - 0.03, 0.04, hd + 0.015, x * hw + 0.03, top, hd + 0.023, { tint: 0xffffff });
    }
    g.cbbox('brass', 0, top - 0.07, -hd - 0.04, 0.09, 0.11, 0.03, 0.008, { tint: 0xffffff });
    g.tube('brass', [[-0.03, top - 0.02, -hd - 0.045], [-0.03, top + 0.03, -hd - 0.045], [0.03, top + 0.03, -hd - 0.045], [0.03, top - 0.02, -hd - 0.045]], 0.008, 5, { tint: 0xffffff });
  }
  // Eisenwinkel an den Ecken (Front/Rück- und Seitenfläche)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.0, top - 0.11]) {
    sb('iron', sx * (hw - 0.13), y, sz * (hd + 0.015), sx * (hw + 0.004), y + 0.11, sz * (hd + 0.023), { tint: 0xffffff });
    sb('iron', sx * hw, y, sz * (hd - 0.13), sx * (hw + 0.008), y + 0.11, sz * (hd + 0.023), { tint: 0xffffff });
  }
  // Seilgriffe
  for (const s of [-1, 1]) {
    const x = s * (hw + 0.035);
    g.tube('cord', [[x - s * 0.03, top * 0.62, -0.12], [x + s * 0.02, top * 0.55, -0.1], [x + s * 0.04, top * 0.48, 0], [x + s * 0.02, top * 0.55, 0.1], [x - s * 0.03, top * 0.62, 0.12]], 0.016, 6, { tint: 0xffffff });
  }
}

// ------------------------------------------------------------------ Aufbau mit Dynamik (Feuer etc.)
const GEO = {};
export function furnitureGeometry(id) {
  if (GEO[id]) return GEO[id];
  const g = new Geo();
  BUILDERS[id](g);
  GEO[id] = g.build();
  return GEO[id];
}
export function buildFurniture(id, opts = {}) {
  const geo = furnitureGeometry(id);
  const root = new THREE.Group();
  root.name = id;
  const charMat = geo.userData.keys.includes('char') ? mat('char').clone() : null;
  const mats = geo.userData.keys.map((k) => (k === 'char' ? charMat : mat(k)));
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  const info = FURNITURE_INFO[id];
  root.userData.id = id;
  root.userData.info = info;
  root.userData.parts = [{ geometry: geo, material: mats, object: mesh }];
  if (info.light) { const a = new THREE.Object3D(); a.position.set(...info.light); a.name = 'lightAnchor'; root.add(a); root.userData.lightAnchor = a; }
  let fire = null;
  if (id === 'lagerfeuer') { fire = makeFire({ radius: 0.24, height: 0.85, n: 7, seed: 0.37 }); fire.position.y = 0.06; }
  if (id === 'kochtopf') { fire = makeFire({ radius: 0.16, height: 0.45, n: 5, seed: 0.71, smoke: false }); fire.position.y = 0.05; const steam = makeBillboards([{ p: [0, 0.75, 0], w: 0.3, h: 0.3, seed: 0.1 }, { p: [0.05, 0.75, 0.03], w: 0.3, h: 0.3, seed: 0.55 }], 'smoke', [0xe8e8e8]); fire.add(steam); }
  if (id === 'wandfackel') { fire = makeFire({ radius: 0.07, height: 0.36, n: 4, seed: 0.13, glow: 0.8 }); fire.position.set(0, 1.83, 0.3); }
  if (id === 'schmelzofen') {
    fire = new THREE.Group();
    const f = makeFire({ radius: 0.14, height: 0.34, n: 5, seed: 0.5, smoke: false, glow: 0 }); f.position.set(0, 0.34, -0.4); fire.add(f);
    const gl = makeGlow(0xff6a20, 1.3, 0.5); gl.position.set(0, 0.55, -0.66); fire.add(gl);
    const sm = makeBillboards([0, 1, 2, 3].map((i) => ({ p: [0, 2.6, 0], w: 0.5, h: 0.5, seed: i / 4 })), 'smoke', [0x5a5754]); fire.add(sm);
  }
  if (fire) {
    root.add(fire);
    let lit = id === 'wandfackel';
    const R = Math.random() * 10;
    const apply = () => {
      fire.visible = lit;
      if (charMat) charMat.emissiveIntensity = lit ? 1.6 : 0.0;
    };
    if (charMat) mesh.onBeforeRender = () => { if (lit) { const t = performance.now() / 1000 + R; charMat.emissiveIntensity = 1.3 + Math.sin(t * 5.3) * 0.25 + Math.sin(t * 13.1) * 0.15; } };
    root.userData.setLit = (on) => { lit = !!on; apply(); };
    root.userData.isLit = () => lit;
    root.userData.fire = fire;
    apply();
  }
  if (id === 'beet') {
    const plants = new THREE.Group();
    const anchors = [];
    for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) {
      const p = new THREE.Vector3(-0.78 + k * 0.52, 0.22, -0.3 + i * 0.6);
      anchors.push(p);
      const pl = berryBush(i * 4 + k);
      pl.position.copy(p);
      plants.add(pl);
    }
    root.add(plants);
    root.userData.plantAnchors = anchors;
    root.userData.setGrowth = (f) => { plants.visible = f > 0.02; plants.children.forEach((c, i) => c.scale.setScalar(Math.max(0.05, Math.min(1, f * (0.85 + (i % 3) * 0.08))))); };
    root.userData.setGrowth(opts.growth ?? 1);
  }
  return root;
}

// kleiner Beerenstrauch (geteilte Geometrie)
let BUSH = null;
function berryBush(seed) {
  if (!BUSH) {
    const g = new Geo();
    const R = rng(900);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, tilt = 0.5 + R() * 0.5, len = 0.16 + R() * 0.08;
      g.surf('leaf', 2, 3, (u, v) => {
        const w = Math.sin(v * Math.PI) * 0.05 * (1 - v * 0.3);
        const r = v * len, y = Math.sin(tilt) * r - v * v * 0.05;
        const x = Math.cos(tilt) * r;
        const s = (u - 0.5) * 2 * w;
        return [Math.cos(a) * x - Math.sin(a) * s, 0.02 + y + Math.abs(s) * 0.4, Math.sin(a) * x + Math.cos(a) * s];
      }, { su: 0.1, sv: 0.2, tint: vary(R, 0xffffff, 0.25) });
    }
    g.cyl('leaf', 0.01, 0.006, 0.12, 4, { tint: [0.6, 0.5, 0.3] });
    const berry = new THREE.IcosahedronGeometry(0.016, 0);
    for (let i = 0; i < 7; i++) { const a = R() * 6.28, r = 0.05 + R() * 0.08; g.geom('glossy', berry, { m: M([Math.cos(a) * r, 0.06 + R() * 0.1, Math.sin(a) * r]), tint: 0x8a1a28 }); }
    BUSH = g.build();
  }
  const m = new THREE.Mesh(BUSH, BUSH.userData.keys.map((k) => mat(k)));
  m.castShadow = true; m.receiveShadow = true;
  m.rotation.y = seed * 2.1;
  return m;
}
