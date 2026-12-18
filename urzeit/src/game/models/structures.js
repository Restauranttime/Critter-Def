// Urzeit – Bauteile (Stroh, Holz, Stein, Metall) und Möbel/Stationen.
// createStructureModel(id, { damage }) → THREE.Group; je Bauteil-Art EINE geteilte Geometrie (Gruppen je Material).
// Maße laut ARCHITEKTUR.md: Raster 3 m, Wände 3 × 3 × 0,25 m (z −0,125..0,125), alles schaut nach −Z.
import * as THREE from 'three';
import { Geo, M, meshOf, col } from './geo.js';
import { mat, damagedMat } from './materials.js';
import { rng, smooth, N } from './util.js';
import { buildFurniture, FURNITURE_INFO } from './furniture.js';

export const MATERIALS = ['stroh', 'holz', 'stein', 'metall'];
export const PARTS = ['fundament', 'wand', 'tuerrahmen', 'tuer', 'fensterwand', 'decke', 'saeule', 'rampe', 'dach', 'torrahmen', 'tor'];
export const FURNITURE = ['lagerfeuer', 'schlafsack', 'bett', 'kiste_klein', 'kiste_gross', 'werkbank', 'schmelzofen', 'moerser', 'kochtopf', 'wandfackel', 'futtertrog', 'regentonne', 'beet'];

// Öffnungen
export const DOOR = { x0: -0.55, x1: 0.55, y0: 0, y1: 2.2 };
export const WINDOW = { x0: -0.6, x1: 0.6, y0: 1.0, y1: 2.1 };
export const GATE = { x0: -2.6, x1: 2.6, y0: 0, y1: 5.5 };
const HT = 0.125; // halbe Wanddicke

// ------------------------------------------------------------------ Helfer
const vary = (R, base, a = 0.12) => { const c = col(base); const f = 1 - a / 2 + R() * a; return [c[0] * f, c[1] * f * (0.98 + R() * 0.04), c[2] * f]; };
const grimeWall = (x, y) => 0.66 + 0.34 * smooth(-0.05, 0.75, y);
const grimeFund = (x, y) => (y < -0.02 ? 0.5 + 0.5 * smooth(-1.5, -0.2, y) : 1);
const grimeNone = null;
const SLOPE_R = Math.atan2(3, 3); // Treppe 45°
const ROOF_A = Math.atan2(1.5, 3); // Dach 26,57°

// Bretter-Reihen in einem Bereich (Raster global, damit Reihen über Öffnungen hinweg fluchten)
function rows(y0, y1, base, step) {
  const out = [];
  for (let k = 0; k < 40; k++) {
    const a = base + k * step, b = a + step;
    if (a >= y1 - 1e-4) break;
    if (b <= y0 + 1e-4) continue;
    out.push([Math.max(a, y0), Math.min(b, y1), k]);
  }
  return out;
}
const opening = (part) => (part === 'tuerrahmen' ? DOOR : part === 'fensterwand' ? WINDOW : null);

// ================================================================== HOLZ
const WOOD = 0xf4efe8, WOOD_D = 0xc4b4a4;
function holzWall(g, part) {
  const R = rng(part.length * 7 + 1);
  const op = opening(part);
  g.grime = grimeWall;
  const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  // Eckpfosten
  g.bbox('timber', -1.5, 0, -HT, -1.3, 3, HT, 0.02, T({ grain: 'y', skip: 'ny' }));
  g.bbox('timber', 1.3, 0, -HT, 1.5, 3, HT, 0.02, T({ grain: 'y', skip: 'ny' }));
  // Rähm oben
  g.bbox('timber', -1.3, 2.84, -HT, 1.3, 3.0, HT, 0.015, T({ skip: 'px nx' }));
  const jx = op ? [op.x0 - 0.12, op.x0, op.x1, op.x1 + 0.12] : null;
  // Schwelle unten (nicht unter der Tür)
  const sill = (a, b) => g.box('timber', a, 0, -0.118, b, 0.16, 0.118, T({ skip: 'px nx ny' }));
  if (part === 'tuerrahmen') { sill(-1.3, jx[0]); sill(jx[3], 1.3); } else sill(-1.3, 1.3);
  // Pfosten an der Öffnung + Sturz/Brüstung
  if (op) {
    const jy0 = part === 'tuerrahmen' ? 0 : 0.16;
    g.bbox('timber', jx[0], jy0, -HT, jx[1], 2.84, HT, 0.015, T({ grain: 'y', skip: 'ny' }));
    g.bbox('timber', jx[2], jy0, -HT, jx[3], 2.84, HT, 0.015, T({ grain: 'y', skip: 'ny' }));
    g.bbox('timber', op.x0, op.y1, -0.12, op.x1, op.y1 + 0.16, 0.12, 0.012, T({ skip: 'px nx' }));
    if (part === 'fensterwand') g.bbox('timber', op.x0 - 0.04, op.y0 - 0.1, -0.15, op.x1 + 0.04, op.y0, 0.15, 0.012, T());
  }
  // Bretter
  const regs = [];
  if (!op) regs.push([-1.3, 1.3, 0.16, 2.84]);
  else {
    regs.push([-1.3, jx[0], 0.16, 2.84], [jx[3], 1.3, 0.16, 2.84]);
    if (part === 'fensterwand') regs.push([op.x0, op.x1, 0.16, op.y0 - 0.1]);
    regs.push([op.x0, op.x1, op.y1 + 0.16, 2.84]);
  }
  for (const [x0, x1, y0, y1] of regs) {
    g.box('timber', x0, y0, -0.05, x1, y1, 0.05, { tint: [0.25, 0.2, 0.16], skip: 'px nx py ny' });
    for (const [a, b] of rows(y0, y1, 0.16, (2.84 - 0.16) / 9)) {
      const zf = 0.082 + R() * 0.012, zb = 0.082 + R() * 0.012;
      g.box('timber', x0, a + 0.004, -zf, x1, b - 0.004, zb, T({ skip: 'px nx' }));
    }
  }
  // Holznägel an den Verbindungen
  for (const s of [-1, 1]) for (const zz of [-HT - 0.008, HT]) {
    g.box('timber', s * 1.4 - 0.018, 2.9, zz, s * 1.4 + 0.018, 2.936, zz + 0.008, { tint: col(WOOD_D) });
    g.box('timber', s * 1.4 - 0.018, 0.06, zz, s * 1.4 + 0.018, 0.096, zz + 0.008, { tint: col(WOOD_D) });
  }
}
function holzFundament(g) {
  const R = rng(3);
  g.grime = grimeFund;
  const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  // Dielen oben (entlang x)
  const n = 10, w = 3 / n;
  for (let i = 0; i < n; i++) {
    const z0 = -1.5 + i * w + 0.004, z1 = -1.5 + (i + 1) * w - 0.004;
    g.box('timber', -1.5, -0.075, z0, 1.5, 0, z1, T({ skip: 'ny' }));
  }
  // Rahmen
  g.box('timber', -1.5, -0.34, -1.5, 1.5, -0.075, -1.3, T({ skip: 'py' }));
  g.box('timber', -1.5, -0.34, 1.3, 1.5, -0.075, 1.5, T({ skip: 'py' }));
  g.box('timber', -1.5, -0.34, -1.3, -1.3, -0.075, 1.3, T({ grain: 'z', skip: 'py pz nz' }));
  g.box('timber', 1.3, -0.34, -1.3, 1.5, -0.075, 1.3, T({ grain: 'z', skip: 'py pz nz' }));
  for (const x of [-0.45, 0.45]) g.box('timber', x - 0.08, -0.3, -1.3, x + 0.08, -0.075, 1.3, T({ grain: 'z', skip: 'py pz nz' }));
  // Pfosten + Steinfüße
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.bbox('timber', sx * 1.36 - 0.13, -1.32, sz * 1.36 - 0.13, sx * 1.36 + 0.13, -0.34, sz * 1.36 + 0.13, 0.02, T({ grain: 'y', skip: 'py' }));
    g.rock('rock', 0.2, 0.22, 0.2, { seed: 7 + sx * 3 + sz, detail: 0, amp: 0.12, flatBottom: 0.5, y0: -1.5, m: M([sx * 1.32, 0, sz * 1.32]) });
  }
  // Streben (Andreaskreuz je Seite)
  for (const side of [0, 1, 2, 3]) {
    const rot = side * Math.PI / 2;
    const L = Math.hypot(2.5, 0.95);
    const a = Math.atan2(0.95, 2.5);
    for (const sgn of [-1, 1]) {
      g.push(M([0, -0.83, 0], [0, rot, 0]));
      g.box('timber', -L / 2, -0.055, 1.36 - 0.04, L / 2, 0.055, 1.36 + 0.04, T({ m: M([0, 0, 0], [0, 0, sgn * a]), skip: 'px nx' }));
      g.pop();
    }
  }
}
function holzDecke(g) {
  const R = rng(4);
  const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  for (const x of [-1.05, 0, 1.05]) g.bbox('timber', x - 0.08, 0, -1.5, x + 0.08, 0.125, 1.5, 0.012, T({ grain: 'z' }));
  const n = 10, w = 3 / n;
  for (let i = 0; i < n; i++) {
    const z0 = -1.5 + i * w + 0.004, z1 = -1.5 + (i + 1) * w - 0.004;
    g.box('timber', -1.5, 0.125, z0, 1.5, 0.2, z1, T());
  }
}
function holzSaeule(g) {
  const R = rng(5);
  g.grime = grimeWall;
  const T = (o = {}) => ({ grain: 'y', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  g.bbox('timber', -0.2, 0, -0.2, 0.2, 0.14, 0.2, 0.02, T({ grain: 'x', skip: 'ny' }));
  g.bbox('timber', -0.16, 0.14, -0.16, 0.16, 2.84, 0.16, 0.025, T({ skip: 'ny py' }));
  g.bbox('timber', -0.2, 2.84, -0.2, 0.2, 3.0, 0.2, 0.02, T({ grain: 'x' }));
  // Kopfband-Klötze
  for (let s = 0; s < 4; s++) g.box('timber', -0.07, 2.62, 0.16, 0.07, 2.84, 0.2, T({ m: M([0, 0, 0], [0, s * Math.PI / 2, 0]), skip: 'nz' }));
}
function holzRampe(g) {
  const R = rng(6);
  const T = (o = {}) => ({ grain: 'x', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  // Wangen (geschlossen)
  const prof = [[1.5, 0], [1.5, 0.3], [-1.2, 3.0], [-1.5, 3.0], [-1.5, 2.55], [1.05, 0]];
  for (const s of [-1, 1]) g.prism('timber', prof, 'x', s > 0 ? 1.32 : -1.5, s > 0 ? 1.5 : -1.32, T({ u: [0, -0.7071, 0.7071], v: [0, 0.7071, 0.7071] }));
  // Stufen
  for (let i = 0; i < 10; i++) {
    const z1 = 1.5 - 0.3 * i, z0 = z1 - 0.32, y1 = 0.3 * (i + 1);
    g.bbox('timber', -1.32, y1 - 0.055, Math.max(-1.5, z0), 1.32, y1, z1 + 0.02, 0.01, T({ skip: 'px nx' }));
  }
  // Stützen
  for (const s of [-1, 1]) {
    g.bbox('timber', s * 1.41 - 0.09, 0, -1.5, s * 1.41 + 0.09, 2.55, -1.32, 0.015, T({ grain: 'y' }));
    g.bbox('timber', s * 1.41 - 0.08, 0, 0.0, s * 1.41 + 0.08, 1.05, 0.16, 0.015, T({ grain: 'y' }));
  }
}
// Dachhilfe: Fläche entlang des Gefälles; zu z gehört die Unterseiten-Höhe yb(z) = (1.5 - z) / 2
const yb = (z) => (1.5 - z) / 2;
const ROOF_UV = { u: [1, 0, 0], v: [0, Math.sin(ROOF_A), -Math.cos(ROOF_A)] };
function roofRows(g, key, base, rowLen, thick0, thick1, R, tint, opt = {}) {
  // Reihen (Keile) von der Traufe (z = 1,5) zum First (z = −1,5); rowLen entlang des Gefälles
  const L = Math.hypot(3, 1.5), n = Math.ceil(L / rowLen - 1e-3);
  const c = Math.cos(ROOF_A);
  for (let k = 0; k < n; k++) {
    const s0 = k * rowLen, s1 = Math.min(L, (k + 1) * rowLen);
    const za = 1.5 - s0 * c, zb = 1.5 - s1 * c;
    const off = (s) => base + 0; // Basis über der Unterseite
    const prof = [[za, yb(za) + base / c], [za, yb(za) + (base + thick0) / c], [zb, yb(zb) + (base + thick1) / c], [zb, yb(zb) + base / c]];
    g.prism(key, prof, 'x', -1.5, 1.5, { ...ROOF_UV, uo: [R ? R() * 3 : 0, -(base * Math.tan(ROOF_A) - 1.5 * Math.cos(ROOF_A))], tint: tint ? (Array.isArray(tint) ? tint : vary(R, tint, 0.15)) : undefined, skipEdge: (i) => i === 3, ...opt.extra });
  }
}
function holzDach(g) {
  const R = rng(8);
  const T = (o = {}) => ({ grain: [0, Math.sin(ROOF_A), -Math.cos(ROOF_A)], uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  const c = Math.cos(ROOF_A);
  // Sparren (Unterseite folgt der Dachlinie)
  for (const x of [-1.3, 0, 1.3]) {
    const prof = [[1.5, 0], [1.5, 0.14 / c], [-1.5, 1.5 + 0.14 / c], [-1.5, 1.5]];
    g.prism('timber', prof, 'x', x - 0.07, x + 0.07, T());
  }
  // Schalung
  const sh = [[1.5, 0.14 / c], [1.5, 0.17 / c], [-1.5, 1.5 + 0.17 / c], [-1.5, 1.5 + 0.14 / c]];
  g.prism('timber', sh, 'x', -1.5, 1.5, T({ grain: 'x' }));
  // Schindelreihen
  roofRows(g, 'shingle', 0.17, 0.2, 0.05, 0.018, R, 0xffffff, {});
}
function holzTorrahmen(g) {
  const R = rng(9);
  g.grime = grimeWall;
  const T = (o = {}) => ({ grain: 'y', uo: [R() * 2, R()], tint: vary(R, WOOD), ...o });
  g.bbox('timber', -3, 0, -0.2, -2.6, 6, 0.2, 0.03, T({ skip: 'ny' }));
  g.bbox('timber', 2.6, 0, -0.2, 3, 6, 0.2, 0.03, T({ skip: 'ny' }));
  g.bbox('timber', -2.6, 5.5, -0.2, 2.6, 6, 0.2, 0.03, T({ grain: 'x', skip: 'px nx' }));
  // Kopfbänder außen + Eisenkloben
  for (const s of [-1, 1]) {
    for (const y of [0.6, 4.9]) g.cyl('iron', 0.03, 0.03, 0.12, 8, { m: M([s * 2.6, y, 0], [0, 0, Math.PI / 2]), y0: -0.06, capTop: true, capBot: true, tint: 0xffffff });
    g.box('iron', s * 2.98 - 0.01, 5.2, -0.21, s * 2.98 + 0.01, 5.8, 0.21, { tint: 0xffffff });
  }
}
// Türblatt (Holz) im Scharnier-Raum: x 0..w (Scharnier bei x = 0), Mitte z = 0
function plankLeaf(g, w, h, y0, th, R, { braces = true, ironStraps = 2, mirror = 1, tintBase = WOOD, studs = false } = {}) {
  const T = (o = {}) => ({ grain: 'y', uo: [R() * 2, R()], tint: vary(R, tintBase), ...o });
  const X = (a, b) => mirror > 0 ? [a, b] : [-b, -a];
  const nb = Math.max(3, Math.round(w / 0.27)), bw = w / nb;
  for (let i = 0; i < nb; i++) {
    const [a, b] = X(i * bw + 0.003, (i + 1) * bw - 0.003);
    g.box('timber', a, y0, -th / 2 + R() * 0.004, b, y0 + h, th / 2 - R() * 0.004, T());
  }
  if (braces) {
    const ys = h > 3 ? [0.35, h / 2, h - 0.35] : [0.3, h - 0.3];
    for (const y of ys) { const [a, b] = X(0.05, w - 0.05); g.box('timber', a, y0 + y - 0.07, th / 2, b, y0 + y + 0.07, th / 2 + 0.035, T({ grain: 'x', skip: 'px nx' })); }
    for (let k = 0; k < ys.length - 1; k++) {
      const ya = ys[k] + 0.07, yb2 = ys[k + 1] - 0.07, L = Math.hypot(w - 0.2, yb2 - ya), ang = Math.atan2(yb2 - ya, (w - 0.2) * mirror) ;
      g.box('timber', -L / 2, -0.06, th / 2, L / 2, 0.06, th / 2 + 0.03, T({ grain: 'x', m: M([mirror * w / 2, y0 + (ya + yb2) / 2, 0], [0, 0, -ang]) }));
    }
  }
  const ys2 = ironStraps === 3 ? [0.35, h / 2, h - 0.35] : [0.32, h - 0.32];
  for (const y of ys2) {
    const [a, b] = X(-0.02, w * 0.72);
    g.box('iron', a, y0 + y - 0.035, -th / 2 - 0.008, b, y0 + y + 0.035, -th / 2, { tint: 0xffffff, skip: 'pz' });
    g.cyl('iron', 0.025, 0.025, 0.12, 8, { y0: y0 + y - 0.06, capTop: true, capBot: true, tint: 0xffffff });
  }
  if (studs) {
    for (let i = 1; i < 4; i++) for (let j = 1; j < 7; j++) {
      const x = mirror * (w * i / 4), y = y0 + h * j / 7;
      g.box('iron', x - 0.018, y - 0.018, -th / 2 - 0.012, x + 0.018, y + 0.018, -th / 2, { tint: 0xffffff, skip: 'pz' });
    }
  }
}
function ringHandle(g, x, y, zf, zb) {
  for (const z of [zf, zb]) {
    g.tube('iron', ringPts(x, y, z, 0.055), 0.008, 5, { tint: 0xffffff });
    g.box('iron', x - 0.025, y + 0.04, Math.min(z, z + Math.sign(z) * 0.02), x + 0.025, y + 0.09, Math.max(z, z + Math.sign(z) * 0.02), { tint: 0xffffff });
  }
}
function ringPts(x, y, z, r) { const p = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; p.push([x + Math.sin(a) * r * 0.9, y + 0.065 - r + Math.cos(a) * r, z]); } return p; }

// ================================================================== STROH
const POLE = 0xfff8ec, STRAW = 0xffffff;
function strohWall(g, part) {
  const R = rng(part.length * 3 + 2);
  const op = opening(part);
  g.grime = grimeWall;
  const P = (o = {}) => ({ tint: vary(R, POLE, 0.2), uo: [R(), R()], ...o });
  // Eckpfosten (Rundholz)
  for (const s of [-1, 1]) g.cyl('pole', 0.105, 0.095, 3.0, 7, P({ m: M([s * 1.39, 0, 0]), capTop: true, phase: R() }));
  // Ober- und Unterholm
  g.cyl('pole', 0.085, 0.085, 3, 7, P({ m: M([0, 2.9, 0], [0, 0, Math.PI / 2]), y0: -1.5, capTop: true, capBot: true }));
  const xs = op ? [op.x0 - 0.08, op.x1 + 0.08] : null;
  if (part === 'tuerrahmen') {
    g.cyl('pole', 0.075, 0.075, xs[0] + 1.5, 7, P({ m: M([-1.5, 0.08, 0], [0, 0, -Math.PI / 2]), capTop: true }));
    g.cyl('pole', 0.075, 0.075, 1.5 - xs[1], 7, P({ m: M([1.5, 0.08, 0], [0, 0, Math.PI / 2]), capTop: true }));
  } else g.cyl('pole', 0.075, 0.075, 3, 7, P({ m: M([0, 0.08, 0], [0, 0, Math.PI / 2]), y0: -1.5, capTop: true, capBot: true }));
  // Garben (senkrechte Bündel)
  const regs = [];
  if (!op) regs.push([-1.29, 1.29, 0.04, 2.84]);
  else {
    regs.push([-1.29, xs[0] - 0.06, 0.04, 2.84], [xs[1] + 0.06, 1.29, 0.04, 2.84]);
    if (part === 'fensterwand') regs.push([op.x0, op.x1, 0.04, op.y0 - 0.06]);
    regs.push([op.x0, op.x1, op.y1 + 0.08, 2.84]);
  }
  for (const [x0, x1, y0, y1] of regs) {
    const n = Math.max(1, Math.round((x1 - x0) / 0.32)), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w, b = a + w, f = 0.085 + R() * 0.02, e = 0.06;
      const prof = [[a, 0], [a + 0.05, e + 0.01], [(a + b) / 2, f], [b - 0.05, e + 0.012], [b, 0], [b - 0.05, -e - 0.01], [(a + b) / 2, -f + 0.005], [a + 0.05, -e]];
      const top = y1 + (R() - 0.5) * 0.04;
      g.prism('thatch', prof, 'y', y0, top, { tint: vary(R, STRAW, 0.18), uo: [R() * 1.5, R() * 1.5], noCap0: true });
    }
  }
  // Öffnungsrahmen
  if (op) {
    for (const x of xs) g.cyl('pole', 0.07, 0.065, 2.84 - (part === 'tuerrahmen' ? 0 : 0.04), 7, P({ m: M([x, part === 'tuerrahmen' ? 0 : 0.04, 0]), capTop: true }));
    g.cyl('pole', 0.075, 0.075, op.x1 - op.x0 + 0.4, 7, P({ m: M([0, op.y1 + 0.02, 0], [0, 0, Math.PI / 2]), y0: -(op.x1 - op.x0 + 0.4) / 2, capTop: true, capBot: true }));
    if (part === 'fensterwand') g.cyl('pole', 0.07, 0.07, op.x1 - op.x0 + 0.4, 7, P({ m: M([0, op.y0 - 0.02, 0], [0, 0, Math.PI / 2]), y0: -(op.x1 - op.x0 + 0.4) / 2, capTop: true, capBot: true }));
  }
  // Querlatten auf beiden Seiten, mit Schnurbund
  for (const y of [0.95, 2.0]) for (const z of [-0.105, 0.105]) {
    const segs = op ? [[-1.4, xs[0]], [xs[1], 1.4]] : [[-1.4, 1.4]];
    if (op && part === 'fensterwand' && y < op.y0) segs.splice(0, 2, [-1.4, 1.4]);
    if (op && y > op.y1) segs.splice(0, 2, [-1.4, 1.4]);
    for (const [a, b] of segs) {
      g.cyl('pole', 0.032, 0.032, b - a, 6, P({ m: M([a, y, z], [0, 0, -Math.PI / 2]), capTop: true, capBot: true }));
      for (const x of [a + 0.12, (a + b) / 2, b - 0.12]) if (b - a > 0.3) g.cyl('cord', 0.04, 0.04, 0.06, 6, { m: M([x, y, z], [0, 0, Math.PI / 2]), y0: -0.03, tint: 0xffffff });
    }
  }
}
function strohFundament(g) {
  const R = rng(13);
  g.grime = grimeFund;
  const P = (o = {}) => ({ tint: vary(R, POLE, 0.22), uo: [R(), R()], ...o });
  // Knüppelboden
  const n = 11, w = 2.96 / n;
  for (let i = 0; i < n; i++) {
    const z = -1.48 + (i + 0.5) * w, r = w / 2 - 0.004;
    g.cyl('pole', r, r * (0.92 + R() * 0.1), 3, 7, P({ m: M([0, -r, z], [0, 0, -Math.PI / 2]), y0: -1.5, capTop: true, capBot: true, phase: R() * 3 }));
  }
  // Tragbalken
  for (const x of [-1.32, 0, 1.32]) g.cyl('pole', 0.11, 0.11, 3, 7, P({ m: M([x, -0.37, 0], [Math.PI / 2, 0, 0]), y0: -1.5, capTop: true, capBot: true }));
  // Stelzen mit Steinfuß
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.cyl('pole', 0.13, 0.12, 1.24, 7, P({ m: M([sx * 1.32, -1.5, sz * 1.25]), capTop: true, phase: R() }));
    g.rock('rock', 0.19, 0.18, 0.19, { seed: 17 + sx * 2 + sz, detail: 0, amp: 0.15, flatBottom: 0.5, y0: -1.5, m: M([sx * 1.32, 0, sz * 1.25]) });
  }
  // Strebenpaar je Seite
  for (const sx of [-1, 1]) g.cylAB('pole', [sx * 1.32, -1.35, -1.25], [sx * 1.32, -0.45, 1.1], 0.06, 0.06, 6, P({ capTop: true, capBot: true }));
  for (const sz of [-1, 1]) g.cylAB('pole', [-1.25, -1.35, sz * 1.25], [1.1, -0.45, sz * 1.25], 0.06, 0.06, 6, P({ capTop: true, capBot: true }));
  // Schnurbünde an den Stelzen
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl('cord', 0.14, 0.14, 0.1, 7, { m: M([sx * 1.32, -0.5, sz * 1.25]), tint: 0xffffff });
}
function strohDecke(g) {
  const R = rng(14);
  const P = (o = {}) => ({ tint: vary(R, POLE, 0.22), uo: [R(), R()], ...o });
  const n = 12, w = 2.96 / n;
  for (let i = 0; i < n; i++) {
    const z = -1.48 + (i + 0.5) * w, r = 0.072;
    g.cyl('pole', r, r * (0.92 + R() * 0.1), 3, 6, P({ m: M([0, r, z], [0, 0, -Math.PI / 2]), y0: -1.5, capTop: true, capBot: true, phase: R() * 3 }));
  }
  // Strohmatte oben
  g.box('thatch', -1.5, 0.14, -1.5, 1.5, 0.2, 1.5, { grain: 'z', tint: vary(R, STRAW, 0.1), skip: 'ny' });
  // Schnurbünde
  for (const x of [-1.2, 0, 1.2]) g.box('cord', x - 0.03, 0.2, -1.5, x + 0.03, 0.205, 1.5, { grain: 'z', tint: 0xffffff, skip: 'ny' });
}
function strohSaeule(g) {
  const R = rng(15);
  g.grime = grimeWall;
  g.cyl('pole', 0.19, 0.17, 3.0, 9, { tint: vary(R, POLE, 0.1), capTop: true, phase: 0.3, wobble: 0.08, rings: 3 });
  for (const y of [0.35, 2.55]) g.cyl('cord', 0.2, 0.2, 0.12, 9, { y0: y, tint: 0xffffff });
}
function strohRampe(g) {
  const R = rng(16);
  const P = (o = {}) => ({ tint: vary(R, POLE, 0.2), uo: [R(), R()], ...o });
  // Wangen aus Rundholz
  for (const s of [-1, 1]) g.cylAB('pole', [s * 1.36, 0.12, 1.5], [s * 1.36, 2.88, -1.5], 0.12, 0.11, 7, P({ capTop: true, capBot: true }));
  // Stufen aus halben Stämmen (flache Seite oben)
  const semi = []; for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI; semi.push([Math.cos(a) * 0.16, Math.sin(a) * 0.11]); }
  for (let i = 0; i < 10; i++) {
    const zc = 1.5 - 0.3 * i - 0.15, yt = 0.3 * (i + 1);
    g.prism('pole', semi.map(([a, b]) => [zc + a, yt + b]).reverse(), 'x', -1.3, 1.3, P({ grain: 'x' }));
  }
  // Stützen
  for (const s of [-1, 1]) {
    g.cyl('pole', 0.09, 0.09, 2.7, 7, P({ m: M([s * 1.36, 0, -1.38]), capTop: true }));
    g.cyl('pole', 0.08, 0.08, 1.25, 7, P({ m: M([s * 1.36, 0, 0.12]), capTop: true }));
  }
}
function strohDach(g) {
  const R = rng(17);
  const c = Math.cos(ROOF_A), sn = Math.sin(ROOF_A);
  // Sparren + Lattung
  for (const x of [-1.32, 0, 1.32]) g.cylAB('pole', [x, 0.08, 1.5], [x, 1.58, -1.5], 0.075, 0.07, 6, { tint: vary(R, POLE, 0.2), capTop: true, capBot: true });
  for (let k = 0; k < 4; k++) { const z = 1.2 - k * 0.85; g.cyl('pole', 0.035, 0.035, 3, 5, { m: M([0, yb(z) + 0.16, z], [0, 0, Math.PI / 2]), y0: -1.5, tint: vary(R, POLE, 0.2) }); }
  // (s, n) → (z, y): s entlang des Gefälles ab Traufe, n senkrecht dazu
  const P = (s2, n) => [Math.max(-1.5, 1.5 - s2 * c + n * sn), s2 * sn + n * c];
  const L = Math.hypot(3, 1.5), nC = 5, step = L / nC, b = 0.15;
  for (let k = 0; k < nC; k++) {
    const s0 = k * step, s1 = (k + 1) * step + (k === nC - 1 ? 0.4 : 0.06);
    const seed = 40 + k * 7;
    const lip = (u) => (N(u * 60 + seed, seed * 3, 2) - 0.5) * 0.1 + (N(u * 210 + seed, seed, 1) - 0.5) * 0.05;
    // Profilpfad (unten vorne → Lippe → Rücken → unter die nächste Lage)
    const path = (u) => {
      const l = lip(u), e = k === 0 ? -0.04 : 0;
      return [P(s0 + 0.06 + l, b), P(s0 - 0.03 + l + e, b + 0.1), P(s0 + l * 0.6 + e, b + 0.26), P(s0 + step * 0.45, b + 0.3), P(s1, b + 0.2)];
    };
    g.surf('thatch', 10, 4, (u, v) => {
      const pp = path(u), t = v * 4, i = Math.min(3, Math.floor(t)), f = t - i;
      const A = pp[i], B = pp[i + 1];
      return [-1.5 + u * 3, A[1] + (B[1] - A[1]) * f, A[0] + (B[0] - A[0]) * f];
    }, { su: 3, sv: 0.7, tint: vary(R, 0xf2ece2, 0.14) });
    // Seitenkappen
    for (const u of [0, 1]) {
      const pp = path(u).map(([z, y]) => [z, y]);
      pp.push(P(s1, b));
      const x = -1.5 + u * 3;
      const v2 = pp.map((p2) => new THREE.Vector2(p2[0], p2[1]));
      for (const [i, j, kk] of THREE.ShapeUtils.triangulateShape(v2, [])) g.polyOut('thatch', [[x, pp[i][1], pp[i][0]], [x, pp[j][1], pp[j][0]], [x, pp[kk][1], pp[kk][0]]], [u ? 1 : -1, 0, 0], { tint: vary(R, 0xd8ccb8, 0.1) });
    }
  }
  // Unterseite der Strohlage (von innen sichtbar)
  g.polyOut('thatch', [[-1.5, ...P(0, b).reverse()], [1.5, ...P(0, b).reverse()], [1.5, ...P(L, b).reverse()], [-1.5, ...P(L, b).reverse()]], [0, -c, -sn], { ...ROOF_UV, tint: vary(R, 0xb8a888, 0.1) });
}
function strohTorrahmen(g) {
  const R = rng(18);
  g.grime = grimeWall;
  for (const s of [-1, 1]) {
    g.cyl('pole', 0.21, 0.19, 6.0, 9, { m: M([s * 2.8, 0, 0]), tint: vary(R, POLE, 0.1), capTop: true, wobble: 0.06, rings: 4 });
    for (const y of [0.5, 5.2, 5.75]) g.cyl('cord', 0.215, 0.215, 0.12, 9, { m: M([s * 2.8, y, 0]), tint: 0xffffff });
  }
  g.cyl('pole', 0.19, 0.19, 6.0, 9, { m: M([0, 5.78, 0], [0, 0, Math.PI / 2]), y0: -3, tint: vary(R, POLE, 0.1), capTop: true, capBot: true, wobble: 0.05, rings: 4 });
  // gekreuzte Kopfstangen
  for (const s of [-1, 1]) g.cylAB('pole', [s * 2.45, 5.55, 0.12], [s * 2.95, 6.0, 0.12], 0.06, 0.05, 6, { tint: vary(R, POLE, 0.1), capTop: true, capBot: true });
}
function strohLeaf(g, w, h, y0, R, mirror = 1) {
  const X = (x) => x * mirror;
  const P = (o = {}) => ({ tint: vary(R, POLE, 0.2), uo: [R(), R()], ...o });
  const r = h > 3 ? 0.075 : 0.045;
  // Rahmen
  g.cylAB('pole', [X(r), y0, 0], [X(r), y0 + h, 0], r, r, 6, P({ capTop: true, capBot: true }));
  g.cylAB('pole', [X(w - r), y0, 0], [X(w - r), y0 + h, 0], r, r, 6, P({ capTop: true, capBot: true }));
  for (const y of [y0 + r, y0 + h - r, ...(h > 3 ? [y0 + h / 2] : [])]) g.cylAB('pole', [X(0), y, 0], [X(w), y, 0], r * 0.9, r * 0.9, 6, P({ capTop: true, capBot: true }));
  g.cylAB('pole', [X(r * 2), y0 + r * 2, -r], [X(w - r * 2), y0 + h - r * 2, -r], r * 0.8, r * 0.8, 6, P({ capTop: true, capBot: true }));
  // Strohfüllung
  const n = Math.max(2, Math.round(w / 0.3)), bw = (w - 4 * r) / n;
  for (let i = 0; i < n; i++) {
    const a = X(2 * r + i * bw), b = X(2 * r + (i + 1) * bw);
    const [lo, hi] = a < b ? [a, b] : [b, a];
    g.cbox('thatch', (lo + hi) / 2, y0 + h / 2, 0.01, hi - lo - 0.01, h - 2 * r, r * 1.2, { tint: vary(R, STRAW, 0.15), uo: [R(), R()], skip: 'py ny' });
  }
}

// ================================================================== STEIN
const STONE = 0xffffff, DRESS = 0xf6f2ec;
function steinWall(g, part) {
  const R = rng(part.length * 5 + 3);
  const op = opening(part);
  g.grime = grimeWall;
  const D = (o = {}) => ({ tint: vary(R, DRESS, 0.1), uo: [R(), R()], ...o });
  const zf = 0.11;
  // Mauerkern (Bereiche)
  const core = (x0, x1, y0, y1, skip = '') => g.box('masonry', x0, y0, -zf, x1, y1, zf, { uo: [x0 * 0, 0], skip });
  const ox = op ? [op.x0 - 0.22, op.x1 + 0.22] : null;
  if (!op) core(-1.5, 1.5, 0.3, 2.82, 'py ny');
  else {
    core(-1.5, ox[0], 0.3, 2.82, 'py ny px');
    core(ox[1], 1.5, 0.3, 2.82, 'py ny nx');
    if (part === 'fensterwand') core(ox[0], ox[1], 0.3, op.y0 - 0.1, 'py ny px nx');
    core(ox[0], ox[1], op.y1 + 0.3, 2.82, 'py ny px nx');
  }
  // Sockel aus behauenen Quadern
  const blocks = (x0, x1, y0, y1, n, z, k, skip) => {
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) g.box(k || 'rock', x0 + i * w + 0.004, y0, -z, x0 + (i + 1) * w - 0.004, y1, z, D({ skip }));
  };
  if (part === 'tuerrahmen') { blocks(-1.5, op.x0, 0, 0.3, 2, HT, 'rock', 'ny'); blocks(op.x1, 1.5, 0, 0.3, 2, HT, 'rock', 'ny'); }
  else blocks(-1.5, 1.5, 0, 0.3, 5, HT, 'rock', 'ny');
  // Abdeckung oben
  blocks(-1.5, 1.5, 2.82, 3.0, 5, HT, 'rock', '');
  // Ecksteine (Laibung) an der Öffnung
  if (op) {
    const ys = []; let y = part === 'tuerrahmen' ? 0.0 : op.y0 - 0.1;
    const yEnd = op.y1 + 0.3;
    let k = 0;
    while (y < yEnd - 0.05) { const h = Math.min(0.32, yEnd - y); ys.push([y, y + h, k++]); y += h; }
    for (const s of [-1, 1]) for (const [a, b, kk] of ys) {
      if (a < 0.3 && part === 'tuerrahmen') { /* Sockel übernimmt */ }
      const wdt = kk % 2 ? 0.22 : 0.34;
      const x0 = s < 0 ? op.x0 - wdt : op.x1, x1 = s < 0 ? op.x0 : op.x1 + wdt;
      if (a < 0.3 && part === 'tuerrahmen') continue;
      g.box('rock', x0 + (s > 0 ? 0 : 0.004), a + 0.004, -HT, x1 - (s > 0 ? 0.004 : 0), b - 0.004, HT, D());
    }
    // Sturz
    g.box('rock', op.x0 - 0.22, op.y1, -HT, op.x1 + 0.22, op.y1 + 0.3, HT, D({ skip: '' }));
    if (part === 'fensterwand') g.box('rock', op.x0 - 0.06, op.y0 - 0.1, -0.15, op.x1 + 0.06, op.y0, 0.15, D());
    // Entlastungsbogen über der Tür
    if (part === 'tuerrahmen') {
      const n = 7, cx = 0, cy = op.y1 - 0.45, r0 = 1.0, r1 = 1.28, a0 = 0.55, a1 = Math.PI - 0.55;
      for (let i = 0; i < n; i++) {
        const t0 = a0 + (a1 - a0) * i / n + 0.006, t1 = a0 + (a1 - a0) * (i + 1) / n - 0.006;
        const p = (r, t) => [cx + Math.cos(t) * r, cy + Math.sin(t) * r];
        const prof = [p(r0, t0), p(r1, t0), p(r1, t1), p(r0, t1)].map(([x, y]) => [x, Math.min(2.82, y)]);
        g.prism('rock', prof, 'z', -HT, HT, D({ noCaps: false, skipEdge: (e) => e === 3 }));
      }
    }
  }
}
function steinFundament(g) {
  const R = rng(23);
  g.grime = grimeFund;
  g.box('flag', -1.5, -0.22, -1.5, 1.5, 0, 1.5, { skip: 'ny' });
  // Plattenkante (behauen) – eigene Flächen mit Fels
  g.box('masonry', -1.44, -1.5, -1.44, 1.44, -0.22, 1.44, { skip: 'py ny' });
  // vorspringender Fuß
  g.box('rock', -1.5, -1.5, -1.5, 1.5, -1.1, 1.5, { tint: vary(R, 0xe4e0d8, 0.05), skip: 'ny' });
}
function steinDecke(g) {
  g.bbox('flag', -1.5, 0, -1.5, 1.5, 0.2, 1.5, 0.02, {});
}
function steinSaeule(g) {
  const R = rng(25);
  g.grime = grimeWall;
  const D = (o = {}) => ({ tint: vary(R, DRESS, 0.08), uo: [R(), R()], ...o });
  g.bbox('rock', -0.2, 0, -0.2, 0.2, 0.28, 0.2, 0.025, D({ skip: 'ny' }));
  // Trommeln
  let y = 0.28;
  for (let i = 0; i < 4; i++) { const h = (2.72 - 0.28) / 4; g.bbox('rock', -0.165, y + 0.004, -0.165, 0.165, y + h - 0.004, 0.165, 0.02, D({ skip: i ? '' : 'ny' })); y += h; }
  g.bbox('rock', -0.2, 2.72, -0.2, 0.2, 3.0, 0.2, 0.025, D());
}
function steinRampe(g) {
  // massive Blockstufen
  for (let i = 0; i < 10; i++) {
    const zf = 1.5 - 0.3 * i, y0 = 0.3 * i, y1 = y0 + 0.3;
    g.box('masonry', -1.5, y0, -1.5, 1.5, y1 - 0.06, zf, { skip: (i ? 'ny ' : '') + 'py' });
    g.box('flag', -1.5, y1 - 0.06, -1.5, 1.5, y1, zf + 0.03, { skip: 'ny' });
  }
}
function steinDach(g) {
  const R = rng(27);
  const c = Math.cos(ROOF_A);
  for (const x of [-1.3, 0, 1.3]) {
    const prof = [[1.5, 0], [1.5, 0.14 / c], [-1.5, 1.5 + 0.14 / c], [-1.5, 1.5]];
    g.prism('timber', prof, 'x', x - 0.07, x + 0.07, { grain: [0, Math.sin(ROOF_A), -Math.cos(ROOF_A)], tint: vary(R, WOOD_D), uo: [R(), R()] });
  }
  const sh = [[1.5, 0.14 / c], [1.5, 0.17 / c], [-1.5, 1.5 + 0.17 / c], [-1.5, 1.5 + 0.14 / c]];
  g.prism('timber', sh, 'x', -1.5, 1.5, { grain: 'x', tint: vary(R, WOOD_D) });
  roofRows(g, 'slate', 0.17, 0.2, 0.035, 0.012, R, 0xffffff, {});
}
function steinTorrahmen(g) {
  const R = rng(28);
  g.grime = grimeWall;
  const D = (o = {}) => ({ tint: vary(R, DRESS, 0.1), uo: [R(), R()], ...o });
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -3 : 2.6, x1 = s < 0 ? -2.6 : 3;
    g.box('rock', x0 - (s < 0 ? 0 : 0.0), 0, -0.24, x1, 0.4, 0.24, D({ skip: 'ny' }));
    g.box('masonry', x0 + 0.02 * s * 0, 0.4, -0.2, x1, 5.3, 0.2, { skip: 'py ny' });
    // Ecksteine abwechselnd
    for (let k = 0; k < 8; k++) {
      const y = 0.4 + k * 0.61, wdt = k % 2 ? 0.25 : 0.4;
      const xa = s < 0 ? -2.6 - wdt : 2.6, xb = s < 0 ? -2.6 : 2.6 + wdt;
      g.box('rock', xa, y + 0.005, -0.215, xb, y + 0.605, 0.215, D());
    }
  }
  // scheitrechter Bogen aus Keilsteinen
  const n = 9, y0 = 5.3, y1 = 6.0;
  for (let i = 0; i < n; i++) {
    const xa = -3 + (6 * i) / n, xb = -3 + (6 * (i + 1)) / n;
    const fan = (x) => (x / 3) * 0.35;
    const prof = [[xa + 0.005, y0], [xb - 0.005, y0], [xb - 0.005 + fan(xb), y1], [xa + 0.005 + fan(xa), y1]];
    g.prism('rock', prof.map(([x, y]) => [Math.max(-3, Math.min(3, x)), y]), 'z', -0.22, 0.22, D());
  }
}

// ================================================================== METALL
const IRONT = 0xffffff;
// I-Profil (Doppel-T) als 2D-Profil: Breite b (Flansch), Höhe h, Stärken
function iProfile(cx, cy, b, h, tf = 0.02, tw = 0.018) {
  const x0 = cx - b / 2, x1 = cx + b / 2, y0 = cy - h / 2, y1 = cy + h / 2, w0 = cx - tw / 2, w1 = cx + tw / 2;
  return [[x0, y0], [x1, y0], [x1, y0 + tf], [w1, y0 + tf], [w1, y1 - tf], [x1, y1 - tf], [x1, y1], [x0, y1], [x0, y1 - tf], [w0, y1 - tf], [w0, y0 + tf], [x0, y0 + tf]];
}
function metallWall(g, part) {
  const R = rng(part.length * 11 + 4);
  const op = opening(part);
  g.grime = grimeWall;
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  // Endständer (I-Profil, Flansche zeigen nach ±z)
  for (const s of [-1, 1]) g.prism('iron', iProfile(s * 1.43, 0, 0.14, 0.25, 0.018, 0.02).map(([x, z]) => [x, z]), 'y', 0, 3, I({ grain: 'y' }));
  // Schwelle / Rähm (U-Profil vereinfacht)
  const rail = (y0, y1, a, b) => g.box('iron', a, y0, -HT, b, y1, HT, I({ skip: 'px nx' }));
  rail(2.86, 3.0, -1.36, 1.36);
  if (part === 'tuerrahmen') { rail(0, 0.12, -1.36, op.x0 - 0.1); rail(0, 0.12, op.x1 + 0.1, 1.36); } else rail(0, 0.12, -1.36, 1.36);
  // Bleche (Vorder- und Rückhaut)
  const skin = (x0, x1, y0, y1) => {
    g.box('plate', x0, y0, -0.1, x1, y1, 0.1, { u: [1, 0, 0], v: [0, 1, 0], uo: [1.5, 0], skip: 'px nx py ny' });
    g.box('iron', x0, y0, -0.1, x1, y1, 0.1, { tint: [0.15, 0.15, 0.15], skip: 'pz nz' });
  };
  const xs = op ? [op.x0 - 0.08, op.x1 + 0.08] : null;
  if (!op) skin(-1.36, 1.36, 0.12, 2.86);
  else {
    skin(-1.36, xs[0], 0.12, 2.86); skin(xs[1], 1.36, 0.12, 2.86);
    if (part === 'fensterwand') skin(xs[0], xs[1], 0.12, op.y0 - 0.06);
    skin(xs[0], xs[1], op.y1 + 0.08, 2.86);
    // Zarge aus Winkeleisen
    for (const x of [op.x0 - 0.08, op.x1]) g.box('iron', x, part === 'tuerrahmen' ? 0 : op.y0 - 0.06, -HT, x + 0.08, op.y1 + 0.08, HT, I({ grain: 'y' }));
    g.box('iron', op.x0, op.y1, -HT, op.x1, op.y1 + 0.08, HT, I({ skip: 'px nx' }));
    if (part === 'fensterwand') g.box('iron', op.x0 - 0.1, op.y0 - 0.06, -0.15, op.x1 + 0.1, op.y0, 0.15, I());
  }
  // Aussteifung (Flacheisen) quer
  const st = (y) => {
    const segs = op && y > op.y0 - 0.06 && y < op.y1 + 0.08 ? [[-1.36, xs[0]], [xs[1], 1.36]] : op && part === 'tuerrahmen' && y < op.y1 ? [[-1.36, xs[0]], [xs[1], 1.36]] : [[-1.36, 1.36]];
    for (const [a, b] of segs) for (const z of [-1, 1]) g.box('iron', a, y - 0.04, z < 0 ? -0.118 : 0.1, b, y + 0.04, z < 0 ? -0.1 : 0.118, I({ skip: 'px nx' }));
  };
  st(1.5);
}
function metallFundament(g) {
  const R = rng(31);
  g.grime = grimeFund;
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  g.box('tread', -1.5, -0.03, -1.5, 1.5, 0, 1.5, { skip: 'ny' });
  // Randträger
  for (const s of [-1, 1]) {
    g.prism('iron', iProfile(s * 1.42, -0.2, 0.16, 0.34), 'x', -1.5, 1.5, I({ grain: 'x' }));
    g.prism('iron', iProfile(s * 1.42, -0.2, 0.16, 0.34), 'z', -1.34, 1.34, I({ grain: 'z' }));
  }
  g.prism('iron', iProfile(0, -0.19, 0.12, 0.3), 'z', -1.34, 1.34, I({ grain: 'z' }));
  // Stützen (Kastenprofil) mit Fußplatte
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.box('plate', sx * 1.34 - 0.1, -1.38, sz * 1.34 - 0.1, sx * 1.34 + 0.1, -0.37, sz * 1.34 + 0.1, { grain: 'y', skip: 'py ny', uo: [R(), R()] });
    g.box('iron', sx * 1.34 - 0.16, -1.5, sz * 1.34 - 0.16, sx * 1.34 + 0.16, -1.38, sz * 1.34 + 0.16, I());
  }
  // Kreuzverband (Flacheisen)
  for (let side = 0; side < 4; side++) {
    const L = Math.hypot(2.48, 0.95), a = Math.atan2(0.95, 2.48);
    for (const sgn of [-1, 1]) {
      g.push(M([0, -0.88, 0], [0, side * Math.PI / 2, 0]));
      g.box('iron', -L / 2, -0.04, 1.36, L / 2, 0.04, 1.38, I({ m: M([0, 0, sgn * 0.015], [0, 0, sgn * a]) }));
      g.pop();
    }
  }
}
function metallDecke(g) {
  const R = rng(32);
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  g.box('tread', -1.5, 0.17, -1.5, 1.5, 0.2, 1.5, {});
  for (const x of [-1.05, 0, 1.05]) g.prism('iron', iProfile(x, 0.085, 0.12, 0.17), 'z', -1.5, 1.5, I({ grain: 'z' }));
}
function metallSaeule(g) {
  const R = rng(33);
  g.grime = grimeWall;
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  g.box('iron', -0.2, 0, -0.2, 0.2, 0.04, 0.2, I({ skip: 'ny' }));
  // H-Profil
  g.prism('iron', iProfile(0, 0, 0.34, 0.34, 0.025, 0.022).map(([a, b]) => [b, a]), 'y', 0.04, 2.96, I({ grain: 'y' }));
  g.box('iron', -0.2, 2.96, -0.2, 0.2, 3.0, 0.2, I());
  // Knotenbleche
  for (const s of [-1, 1]) for (const y of [0.04, 2.96]) {
    const up = y < 1;
    const prof = up ? [[s * 0.011, 0.04], [s * 0.19, 0.04], [s * 0.011, 0.3]] : [[s * 0.011, 2.96], [s * 0.011, 2.7], [s * 0.19, 2.96]];
    g.prism('iron', prof, 'z', -0.008, 0.008, I());
  }
}
function metallRampe(g) {
  const R = rng(34);
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  const prof = [[1.5, 0], [1.5, 0.3], [-1.2, 3.0], [-1.5, 3.0], [-1.5, 2.62], [1.12, 0]];
  for (const s of [-1, 1]) {
    g.prism('iron', prof, 'x', s > 0 ? 1.43 : -1.45, s > 0 ? 1.45 : -1.43, I({ u: [0, -0.7071, 0.7071], v: [0, 0.7071, 0.7071] }));
    g.prism('iron', prof.map(([z, y]) => [z, y]), 'x', s > 0 ? 1.45 : -1.5, s > 0 ? 1.5 : -1.45, I({ u: [0, -0.7071, 0.7071], v: [0, 0.7071, 0.7071], noCaps: true, skipEdge: (i) => i !== 1 && i !== 4 }));
  }
  for (let i = 0; i < 10; i++) {
    const z1 = 1.5 - 0.3 * i, y1 = 0.3 * (i + 1);
    g.box('tread', -1.43, y1 - 0.02, Math.max(-1.5, z1 - 0.3), 1.43, y1, z1, { skip: 'px nx', uo: [R(), R()] });
    g.box('iron', -1.43, y1 - 0.07, z1 - 0.025, 1.43, y1 - 0.02, z1, I({ skip: 'px nx' }));
  }
  for (const s of [-1, 1]) {
    g.box('plate', s * 1.4 - 0.06, 0, -1.5, s * 1.4 + 0.06, 2.6, -1.38, { grain: 'y', uo: [R(), R()] });
    g.box('plate', s * 1.4 - 0.05, 0, 0.0, s * 1.4 + 0.05, 1.1, 0.1, { grain: 'y', uo: [R(), R()] });
  }
}
function metallDach(g) {
  const R = rng(35);
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  const c = Math.cos(ROOF_A), s = Math.sin(ROOF_A);
  // Sparren (I-Profile entlang des Gefälles)
  for (const x of [-1.32, 1.32]) {
    const prof = [[1.5, 0], [1.5, 0.12 / c], [-1.5, 1.5 + 0.12 / c], [-1.5, 1.5]];
    g.prism('iron', prof, 'x', x - 0.06, x + 0.06, I({ grain: [0, s, -c] }));
  }
  // Pfetten quer
  for (let k = 0; k < 3; k++) { const z = 1.05 - k * 1.05; g.box('iron', -1.5, yb(z) + 0.12 / c, z - 0.04, 1.5, yb(z) + 0.18 / c, z + 0.04, I({ grain: 'x', m: M([0, 0, 0]) })); }
  // Wellblech: Ober- und Unterseite
  const waves = 24, segs = waves * 4, base = 0.18 / c + 0.03;
  const amp = 0.022;
  for (const layer of [0, 1]) {
    for (let i = 0; i < segs; i++) {
      const x0 = -1.5 + (3 * i) / segs, x1 = -1.5 + (3 * (i + 1)) / segs;
      const h = (x) => Math.sin(((x + 1.5) / 3) * waves * Math.PI * 2) * amp;
      const off = layer ? -0.004 : 0;
      const A = [x0, yb(1.5) + base + h(x0) / c + off, 1.5], B = [x1, yb(1.5) + base + h(x1) / c + off, 1.5];
      const C = [x1, yb(-1.5) + base + h(x1) / c + off, -1.5], D = [x0, yb(-1.5) + base + h(x0) / c + off, -1.5];
      const pts = layer ? [A, D, C, B] : [A, B, C, D];
      g.poly('corr', pts, { u: [1, 0, 0], v: [0, s, -c], uo: [0, 0] });
    }
  }
}
function metallTorrahmen(g) {
  const R = rng(36);
  g.grime = grimeWall;
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  for (const sgn of [-1, 1]) {
    // Kastenstütze aus Blech mit Winkelkanten
    g.box('plate', sgn < 0 ? -3 : 2.6, 0.05, -0.2, sgn < 0 ? -2.6 : 3, 5.5, 0.2, { grain: 'y', uo: [R(), R()], skip: 'py ny' });
    for (const x of sgn < 0 ? [-3, -2.66] : [2.6, 2.94]) for (const z of [-0.2, 0.15]) g.box('iron', x, 0.05, z, x + 0.06, 5.5, z + 0.05, I({ grain: 'y' }));
    g.box('iron', sgn < 0 ? -3.0 : 2.55, 0, -0.25, sgn < 0 ? -2.55 : 3.0, 0.05, 0.25, I());
  }
  g.prism('iron', iProfile(0, 5.75, 0.4, 0.5, 0.03, 0.03).map(([a, b]) => [a, b]).map(([z, y]) => [z, y]), 'x', -3, 3, I({ grain: 'x' }));
  // Knotenbleche
  for (const sgn of [-1, 1]) for (const z of [-0.205, 0.205]) {
    const prof = sgn < 0 ? [[-2.6, 5.5], [-2.6, 4.9], [-2.0, 5.5]] : [[2.6, 5.5], [2.0, 5.5], [2.6, 4.9]];
    g.prism('iron', prof, 'z', z - 0.006, z + 0.006, I());
  }
}
function metallLeaf(g, w, h, y0, th, R, mirror = 1, door = false) {
  const X = (a, b) => (mirror > 0 ? [a, b] : [-b, -a]);
  const I = (o = {}) => ({ tint: IRONT, uo: [R(), R()], ...o });
  const [a, b] = X(0.01, w - 0.01);
  g.box('plate', a, y0, -th / 2, b, y0 + h, th / 2, { u: [1, 0, 0], v: [0, 1, 0], uo: [R(), R()] });
  // Rahmen / Steifen auf der Innenseite (+z)
  const fr = 0.07;
  g.box('iron', a, y0, th / 2, b, y0 + fr, th / 2 + 0.025, I({ skip: 'nz' }));
  g.box('iron', a, y0 + h - fr, th / 2, b, y0 + h, th / 2 + 0.025, I({ skip: 'nz' }));
  g.box('iron', a, y0 + fr, th / 2, a + fr, y0 + h - fr, th / 2 + 0.025, I({ skip: 'nz' }));
  g.box('iron', b - fr, y0 + fr, th / 2, b, y0 + h - fr, th / 2 + 0.025, I({ skip: 'nz' }));
  const L = Math.hypot(w - 2 * fr, h - 2 * fr), ang = Math.atan2(h - 2 * fr, (w - 2 * fr) * mirror);
  g.box('iron', -L / 2, -0.035, th / 2, L / 2, 0.035, th / 2 + 0.02, I({ m: M([mirror * w / 2, y0 + h / 2, 0], [0, 0, ang]) }));
  if (h > 3) g.box('iron', a, y0 + h / 2 - 0.035, th / 2, b, y0 + h / 2 + 0.035, th / 2 + 0.025, I());
  // Bänder (außen, −z)
  const ys = h > 3 ? [0.5, h / 2, h - 0.5] : [0.35, h - 0.35];
  for (const y of ys) {
    const [c, d] = X(-0.02, w * 0.35);
    g.box('iron', c, y0 + y - 0.05, -th / 2 - 0.012, d, y0 + y + 0.05, -th / 2, I({ skip: 'pz' }));
    g.cyl('iron', 0.03, 0.03, 0.16, 8, { y0: y0 + y - 0.08, capTop: true, capBot: true, tint: IRONT });
  }
  if (door) {
    // Sichtschlitz + Hebelgriff
    const xs = mirror * w * 0.5;
    g.box('iron', xs - 0.15, y0 + 1.55, -th / 2 - 0.02, xs + 0.15, y0 + 1.63, -th / 2, I());
    for (const z of [-1, 1]) {
      const zz = z < 0 ? -th / 2 - 0.05 : th / 2 + 0.05;
      g.box('iron', mirror * (w - 0.12) - 0.02, y0 + 1.0, Math.min(zz, z * th / 2), mirror * (w - 0.12) + 0.02, y0 + 1.08, Math.max(zz, z * th / 2), I());
      g.box('iron', mirror * (w - 0.12) - 0.16 * mirror - 0.015, y0 + 1.02, zz - 0.015, mirror * (w - 0.12) + 0.015, y0 + 1.06, zz + 0.015, I());
    }
  }
}

// ================================================================== Zusammenbau
const BUILD = {
  holz: { wall: holzWall, fundament: holzFundament, decke: holzDecke, saeule: holzSaeule, rampe: holzRampe, dach: holzDach, torrahmen: holzTorrahmen },
  stroh: { wall: strohWall, fundament: strohFundament, decke: strohDecke, saeule: strohSaeule, rampe: strohRampe, dach: strohDach, torrahmen: strohTorrahmen },
  stein: { wall: steinWall, fundament: steinFundament, decke: steinDecke, saeule: steinSaeule, rampe: steinRampe, dach: steinDach, torrahmen: steinTorrahmen },
  metall: { wall: metallWall, fundament: metallFundament, decke: metallDecke, saeule: metallSaeule, rampe: metallRampe, dach: metallDach, torrahmen: metallTorrahmen },
};
// Türblatt / Torflügel im Scharnier-Raum (Scharnier bei x = 0)
function buildLeaf(g, matName, kind, side) {
  const R = rng((kind === 'tor' ? 50 : 40) + side * 3 + matName.length);
  const door = kind === 'tuer';
  const w = door ? 1.09 : 2.585, h = door ? 2.17 : 5.46, y0 = door ? 0.015 : 0.02;
  const mirror = side;
  if (matName === 'holz') {
    plankLeaf(g, w, h, y0, door ? 0.06 : 0.09, R, { mirror, ironStraps: door ? 2 : 3 });
    if (door) ringHandle(g, mirror * (w - 0.16), 1.0, -0.04, 0.075);
  } else if (matName === 'stroh') {
    strohLeaf(g, w, h, y0, R, mirror);
    if (door) g.cyl('cord', 0.012, 0.012, 0.2, 5, { m: M([mirror * (w - 0.12), 1.0, -0.06], [0, 0, 0]), tint: 0xffffff });
  } else if (matName === 'stein') {
    plankLeaf(g, w, h, y0, door ? 0.09 : 0.12, R, { mirror, ironStraps: 3, tintBase: WOOD_D, studs: true });
    if (door) ringHandle(g, mirror * (w - 0.16), 1.0, -0.055, 0.09);
  } else metallLeaf(g, w, h, y0, door ? 0.05 : 0.07, R, mirror, door);
}

const GEO = {};
function partOf(id) {
  const i = id.indexOf('_');
  return { material: id.slice(0, i), part: id.slice(i + 1) };
}
function buildGeometry(id) {
  if (GEO[id]) return GEO[id];
  const { material, part } = partOf(id);
  const B = BUILD[material];
  const g = new Geo();
  let leaves = null;
  if (part === 'wand' || part === 'tuerrahmen' || part === 'fensterwand') B.wall(g, part);
  else if (part === 'tuer' || part === 'tor') {
    leaves = [];
    const sides = part === 'tuer' ? [1] : [1, -1];
    for (const s of sides) { const lg = new Geo(); buildLeaf(lg, material, part, s); leaves.push(lg.build()); }
  } else B[part](g);
  GEO[id] = leaves ? { leaves } : { geo: g.build() };
  return GEO[id];
}

// ------------------------------------------------------------------ STRUCTURE_INFO
const C = (x, y, z, hx, hy, hz) => ({ x, y, z, hx, hy, hz });
function partInfo(part) {
  switch (part) {
    case 'fundament': return { size: [3, 1.5, 3], colliders: [C(0, -0.75, 0, 1.5, 0.75, 1.5)], walkTop: true };
    case 'wand': return { size: [3, 3, 0.25], colliders: [C(0, 1.5, 0, 1.5, 1.5, HT)], walkTop: false };
    case 'tuerrahmen': return { size: [3, 3, 0.25], colliders: [C(-1.025, 1.5, 0, 0.475, 1.5, HT), C(1.025, 1.5, 0, 0.475, 1.5, HT), C(0, 2.6, 0, 0.55, 0.4, HT)], walkTop: false, opening: { ...DOOR } };
    case 'fensterwand': return { size: [3, 3, 0.25], colliders: [C(-1.05, 1.5, 0, 0.45, 1.5, HT), C(1.05, 1.5, 0, 0.45, 1.5, HT), C(0, 0.5, 0, 0.6, 0.5, HT), C(0, 2.55, 0, 0.6, 0.45, HT)], walkTop: false, opening: { ...WINDOW } };
    case 'tuer': return { size: [1.1, 2.2, 0.1], colliders: [{ ...C(0, 1.1, 0, 0.55, 1.1, 0.06), door: true }], walkTop: false, openable: true, hinges: [[-0.55, 0, 0]] };
    case 'decke': return { size: [3, 0.2, 3], colliders: [C(0, 0.1, 0, 1.5, 0.1, 1.5)], walkTop: true };
    case 'saeule': return { size: [0.4, 3, 0.4], colliders: [C(0, 1.5, 0, 0.2, 1.5, 0.2)], walkTop: true };
    // Treppe/Dach: eine schräge Box im Format von building.js (ramp = Höhenzuwachs von z=+1,5 nach z=−1,5)
    case 'rampe': return { size: [3, 3, 3], colliders: [{ ...C(0, 1.5, 0, 1.5, 1.5, 1.5), ramp: 3 }], walkTop: true, steps: 10 };
    // Dachhaut liegt 0,22 m über der Nennschräge (Sparren + Deckung)
    case 'dach': return { size: [3, 1.75, 3], colliders: [{ ...C(0, 0.97, 0, 1.5, 0.75, 1.5), ramp: 1.5 }], walkTop: true };
    case 'torrahmen': return { size: [6, 6, 0.4], colliders: [C(-2.8, 3, 0, 0.2, 3, 0.2), C(2.8, 3, 0, 0.2, 3, 0.2), C(0, 5.75, 0, 2.6, 0.25, 0.2)], walkTop: false, opening: { ...GATE } };
    case 'tor': return { size: [5.2, 5.5, 0.15], colliders: [{ ...C(0, 2.75, 0, 2.6, 2.75, 0.08), door: true }], walkTop: false, openable: true, hinges: [[-2.6, 0, 0], [2.6, 0, 0]] };
  }
}
export const STRUCTURE_INFO = {};
for (const m of MATERIALS) for (const p of PARTS) STRUCTURE_INFO[`${m}_${p}`] = { kind: p, material: m, ...partInfo(p) };
for (const f of FURNITURE) STRUCTURE_INFO[f] = { kind: f, material: null, ...FURNITURE_INFO[f] };
export const STRUCTURE_IDS = Object.keys(STRUCTURE_INFO);

// ------------------------------------------------------------------ Öffentlich
function matsFor(geo, damage) {
  const lvl = damage >= 0.8 ? 1 : damage >= 0.5 ? 0.6 : 0;
  return geo.userData.keys.map((k) => (lvl ? damagedMat(k, lvl) : mat(k)));
}
export function createStructureModel(id, opts = {}) {
  if (FURNITURE.includes(id)) return buildFurniture(id, opts);
  const info = STRUCTURE_INFO[id];
  if (!info) throw new Error('Unbekanntes Bauteil: ' + id);
  const G = buildGeometry(id);
  const root = new THREE.Group();
  root.name = id;
  const damage = opts.damage || 0;
  const meshes = [];
  if (G.geo) {
    const mesh = new THREE.Mesh(G.geo, matsFor(G.geo, damage));
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh); meshes.push(mesh);
  } else {
    // Tür/Tor: Drehpunkt-Gruppen an den Scharnieren
    const pivots = [];
    info.hinges.forEach((h, i) => {
      const piv = new THREE.Group();
      piv.position.set(h[0], h[1], h[2]);
      const mesh = new THREE.Mesh(G.leaves[i], matsFor(G.leaves[i], damage));
      mesh.castShadow = mesh.receiveShadow = true;
      piv.add(mesh); root.add(piv); pivots.push(piv); meshes.push(mesh);
    });
    // setOpen(true|false|0..1, dir = 1, sofort = false): dir +1 schwingt nach −Z, −1 nach +Z.
    // Die Flügel drehen weich (ca. 0,6 s) in die Zielstellung; das passiert beim Zeichnen, kein update nötig.
    let cur = 0, target = 0, sgn = 1, last = 0;
    const apply = () => pivots.forEach((p, i) => { p.rotation.y = (i === 0 ? 1 : -1) * sgn * cur * 1.75; });
    root.userData.setOpen = (f, dir = 1, instant = false) => {
      target = Math.max(0, Math.min(1, +f || 0)); sgn = dir < 0 ? -1 : 1;
      if (instant) { cur = target; apply(); }
      last = performance.now();
    };
    root.userData.isOpen = () => target > 0.5;
    meshes[0].onBeforeRender = () => {
      if (cur === target) return;
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const d = target - cur, st = dt / 0.6;
      cur = Math.abs(d) <= st ? target : cur + Math.sign(d) * st;
      apply();
    };
    root.userData.pivots = pivots;
  }
  root.userData.id = id;
  root.userData.info = info;
  root.userData.parts = meshes.map((m) => ({ geometry: m.geometry, material: m.material, object: m }));
  root.userData.setDamage = (d) => { for (const m of meshes) m.material = matsFor(m.geometry, d); };
  return root;
}
// Geteilte Geometrie + Materialien (für InstancedMesh). Für Tür/Tor: Liste der Flügel.
export function getStructureGeometry(id, damage = 0) {
  if (FURNITURE.includes(id)) return null;
  const G = buildGeometry(id);
  if (G.geo) return { geometry: G.geo, material: matsFor(G.geo, damage) };
  return { leaves: G.leaves.map((geo) => ({ geometry: geo, material: matsFor(geo, damage) })) };
}
export function structureTriangles(id) {
  const o = createStructureModel(id);
  let t = 0;
  o.traverse((m) => { if (m.isMesh) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  return t;
}
