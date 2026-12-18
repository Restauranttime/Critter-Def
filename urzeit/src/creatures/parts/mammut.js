// Wollhaarmammut (≈3,6 m Schulterhöhe): hoher Schädel-Dom, Schulterbuckel, abfallender Rücken, dichtes langes Fell
// (Fellkarten), kleine Ohren, kurzer Schwanz, Rüssel mit vier Gliedern, gewaltige gedrehte Stoßzähne.
// Boss „Frostriese“: weißes Frostfell, Eiskristalle, noch größere Stoßzähne.
import * as G from './geom.js';
import { columnLeg, nails, hsl, pick, belly, dorsal, mottle, sstep, coat, CARD, outward } from './common.js';

function catmull(P, n) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(P[P.length - 1]);
  return out;
}

const AX = [
  { f: -1.55, y: 1.95, w: 0.04, u: 0.04, d: 0.04 },
  { f: -1.25, y: 2.1, w: 0.08, u: 0.08, d: 0.09 },
  { f: -0.85, y: 2.35, w: 0.45, u: 0.42, d: 0.6 },
  { f: -0.45, y: 2.52, w: 0.85, u: 0.66, d: 0.95 },
  { f: 0.4, y: 2.7, w: 1.02, u: 0.76, d: 1.12 },
  { f: 1.3, y: 2.88, w: 1.0, u: 0.82, d: 1.15 },
  { f: 2.05, y: 2.98, w: 0.82, u: 0.82, d: 0.98 },
  { f: 2.55, y: 2.96, w: 0.56, u: 0.62, d: 0.72 },
  { f: 2.85, y: 3.05, w: 0.52, u: 0.66, d: 0.74 },
];

export default {
  id: 'mammut', name: 'Wollhaarmammut',
  budget: [12000, 3000], cardEst: [3600, 500],
  detail: 'wolle', detScale: 1 / 0.25, bump: 0.7, cavity: 0.6, rough: 0.92, pupil: 0.4, cardRough: 0.9,
  variants: 3,
  build(B, o) {
    const frost = o.boss === 'frostriese';
    B.bone('pelvis', null, [0, 2.55, 0]);
    B.bone('tail1', 'pelvis', [0, 2.35, -0.75]);
    B.bone('tail2', 'tail1', [0, 2.12, -1.2]);
    B.bone('spine1', 'pelvis', [0, 2.82, 1.0]);
    B.bone('spine2', 'spine1', [0, 3.0, 1.9]);
    B.bone('neck1', 'spine2', [0, 3.0, 2.45]);
    B.bone('head', 'neck1', [0, 3.1, 2.78]);
    B.bone('jaw', 'head', [0, 2.62, 2.98]);
    B.bone('trunk1', 'head', [0, 2.62, 3.38]);
    B.bone('trunk2', 'trunk1', [0, 1.98, 3.5]);
    B.bone('trunk3', 'trunk2', [0, 1.38, 3.55]);
    B.bone('trunk4', 'trunk3', [0, 0.88, 3.52]);
    B.bone('breath', 'spine1', [0, 2.0, 1.2]);
    B.roles.neck = [B.bi('neck1')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.roles.trunk = ['trunk1', 'trunk2', 'trunk3', 'trunk4'].map((n) => B.bi(n));
    B.axial(AX, { chain: ['tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'head'], ext: [[0, 3.05, 3.15]] });
    // Schulterbuckel und Schädel-Dom
    B.ell([0, 3.62, 2.0], [0.55, 0.32, 0.3, 0.6, 0.75], { k: 0.3, bones: [['spine2', 0.7], ['spine1', 0.3]] });
    B.ell([0, 3.55, 2.88], [0.4, 0.42, 0.4, 0.36, 0.4], { k: 0.2, bones: 'head' });
    B.sweep([
      { p: [0, 3.25, 3.02], rx: 0.4, ru: 0.32, rd: 0.4 },
      { p: [0, 2.86, 3.28], rx: 0.34, ru: 0.26, rd: 0.3 },
      { p: [0, 2.64, 3.36], rx: 0.27, ru: 0.22, rd: 0.24 },
    ], { k: 0.15, bones: 'head' });
    for (const s of [1, -1]) {
      B.ell([0.2 * s, 2.66, 3.22], [0.16, 0.18, 0.16, 0.16, 0.14], { k: 0.1, bones: 'head' });
      // kleine Ohren
      B.ell([0.42 * s, 3.25, 2.7], [0.06, 0.2, 0.18, 0.14, 0.12], { k: 0.08, bones: 'head', axes: { x: [1 * s, 0, -0.3], y: [0, 1, 0] } });
    }
    // Rüssel
    const tr = [[0, 2.72, 3.36, 0.24], [0, 1.98, 3.5, 0.17], [0, 1.38, 3.55, 0.13], [0, 0.88, 3.52, 0.1], [0, 0.44, 3.44, 0.075]];
    for (let i = 0; i < 4; i++) {
      const a = tr[i], b = tr[i + 1];
      B.sweep([{ p: [a[0], a[1], a[2]], rx: a[3], ru: a[3], rd: a[3] }, { p: [b[0], b[1], b[2]], rx: b[3], ru: b[3], rd: b[3] }], { k: 0.05, bones: 'trunk' + (i + 1), cap1: i === 3 ? 0.6 : 1 });
    }
    B.ell([0, 0.42, 3.46], [0.07, 0.05, 0.04, 0.08, 0.06], { k: 0.03, bones: 'trunk4', mat: { c: [0.35, 0.3, 0.28], ker: 0.4 } });
    // Unterkiefer und Maul
    B.sweep([
      { p: [0, 2.56, 2.98], rx: 0.22, ru: 0.12, rd: 0.16 },
      { p: [0, 2.42, 3.22], rx: 0.11, ru: 0.08, rd: 0.09 },
    ], { k: 0.08, bones: 'jaw' });
    B.cut([0, 2.53, 3.2], [0.12, 0.012, 0.012, 0.1, 0.18], { k: 0.012, mouth: true, band: 0.02 });
    B.mouth({ hinge: [0, 2.6, 2.95], tip: [0, 2.5, 3.28], head: 'head', jaw: 'jaw', back: 0.2 });
    B.eyes({ pos: [0.33, 3.08, 3.02], r: 0.038, dir: [0.9, 0.05, 0.4], bone: 'head' });
    B.lens([0, 3.0, 3.1], 0.75, 1.8);
    B.breath({ bone: 'breath', from: 0.35, to: 0.75, frac: 0.35 });
    // Stoßzähne: Spirale nach außen, unten, vorn, oben und innen
    const S = frost ? 1.3 : 1.0;
    const P0 = [0.22, 2.62, 3.28];
    const ctrl = [[0, 0, 0], [0.13, -0.5, 0.32], [0.38, -0.82, 0.85], [0.52, -0.72, 1.45], [0.42, -0.35, 1.85], [0.18, 0.02, 1.95]].map((d) => [P0[0] + d[0] * S, P0[1] + d[1] * S, P0[2] + d[2] * S]);
    for (const lod of [0, 1]) {
      const pts = catmull(ctrl, lod ? 2 : 5);
      const radii = pts.map((_, i) => { const t = i / (pts.length - 1); return Math.max(0.012, 0.115 * S * Math.pow(1 - t, 0.7)); });
      for (const s of [1, -1]) {
        const g = outward(G.tube(pts.map((p) => [p[0] * s, p[1], p[2]]), radii, { sides: lod ? 6 : 10 }), G.computeNormals);
        B.part(g, { bones: 'head', mat: { c: frost ? [0.78, 0.84, 0.88] : [0.72, 0.64, 0.5], ker: 1 }, lod });
      }
    }
    // Beine
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.6, 2.3, 0.0], knee: [0.62, 1.3, 0.14], ankle: [0.6, 0.36, 0.0], contact: [0.6, 0.06, 0.07] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'column', lift: 0.1, pts: hindP,
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, hindP, { top: 0.55, upper: 0.36, knee: 0.27, lower: 0.25, ankle: 0.22, foot: 0.27, kTop: 0.3 }, uvL(0.6, 2.3, 0)(side), { footF: 0.02 });
        nails(B2, side, m, bones[2], [0.6, 0.06, 0.32], 4, 0.3, 0.05, 0.06, [0.2, 0.18, 0.15], [0, -0.6, 1]);
      },
    });
    const frontP = { hip: [0.6, 2.55, 2.1], knee: [0.62, 1.45, 1.98], ankle: [0.6, 0.4, 2.1], contact: [0.6, 0.06, 2.14] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.1, pts: frontP,
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.52, upper: 0.34, knee: 0.27, lower: 0.25, ankle: 0.23, foot: 0.29, kTop: 0.3 }, uvL(0.6, 2.55, 2.1)(side), { front: true, footF: 0.02 });
        nails(B2, side, m, bones[2], [0.6, 0.06, 2.42], 5, 0.34, 0.05, 0.06, [0.2, 0.18, 0.15], [0, -0.6, 1]);
      },
    });
    // Eiskristalle des Frostriesen
    if (frost) {
      let a = 17;
      const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      const spots = [[0, 3.95, 2.0], [0.3, 3.85, 1.6], [-0.35, 3.8, 2.3], [0.5, 3.5, 1.0], [-0.55, 3.45, 0.6], [0.2, 3.5, 0.2], [-0.15, 3.35, -0.3], [0.65, 3.2, 1.9], [-0.7, 3.1, 1.4], [0, 3.95, 2.9], [0.3, 3.85, 3.0]];
      spots.forEach((p, i) => {
        const bone = p[2] > 2.6 ? 'head' : p[2] > 1.4 ? 'spine2' : p[2] > 0.5 ? 'spine1' : 'pelvis';
        for (let k = 0; k < 3; k++) {
          const d = [p[0] * 0.8 + (r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9];
          B.horn({ base: [p[0], p[1] - 0.08, p[2]], dir: d, len: 0.25 + r() * 0.3, r: 0.05 + r() * 0.04, bone, mirror: false, sides: 6, segs: 2, pow: 0.4, color: [0.62, 0.82, 0.95], ker: 1, lod1: k === 0 });
        }
        void i;
      });
    }
    B.info.mount = [0, 3.85, 1.15];
    B.info.bite = [0, 1.2, 4.6];
    // Fell: lange Haarsträhnen an Flanken, Bauch, Kehle und Beinansätzen, kürzer am Rücken
    B.cards((Sx) => {
      coat(Sx, {
        spacing: 0.24, len: 0.45, width: 0.2, slot: CARD.hair, vmin: 0.25, vmax: 1, umin: 0.04, lift: -0.05, sag: -0.08, sink: 0.25, keep: 0.14, seed: 5, wl: 1.7, ao: 0.6,
        lenFn: (v) => 0.25 + 0.55 * sstep(0.3, 0.75, v.v) * (v.p[1] > 0.9 ? 1 : 0.4), dirFn: () => [0, -1, -0.25],
        filter: (v) => v.p[1] > 0.55 && !(v.p[2] > 3.15 && v.p[1] < 2.6), tint: (v, rnd) => [0.85 + rnd() * 0.3, 0.85 + rnd() * 0.25, 0.85 + rnd() * 0.2],
      });
      coat(Sx, { spacing: 0.3, len: 0.3, width: 0.22, slot: CARD.hair, vmin: 0, vmax: 0.25, umin: 0.04, lift: 0.1, sink: 0.25, keep: 0.12, seed: 8, wl: 1.7, ao: 0.7, dirFn: () => [0, -0.6, -1] });
    });
  },
  pattern(u, v, ctx, variant, boss) {
    const bel = belly(v, 0.55, 0.85, ctx, u) * 0.6;
    let dark = dorsal(v, 0.15, 0.2) * 0.35 + (mottle(u, v, ctx, 40) - 0.5) * 0.45;
    const legs = sstep(0.75, 0.95, v) * 0.3;
    const light = boss ? 0.2 : (variant === 2 ? sstep(0.4, 0.8, v) * 0.3 : 0);
    return [Math.max(0, Math.min(1, dark + legs)), bel, light, 0];
  },
  palette(rnd, o) {
    if (o.boss === 'frostriese') {
      return { base: hsl(rnd, [205, 0.12, 0.8]), dark: hsl(rnd, [210, 0.14, 0.58]), belly: hsl(rnd, [200, 0.1, 0.88]), light: hsl(rnd, [195, 0.25, 0.92]),
        accent: hsl(rnd, [195, 0.4, 0.7]), iris: '#9fe6ff', mouth: '#6a4a52', eyeGlow: 0.5 };
    }
    const v = pick(rnd, [[18, 0.45, 0.22], [25, 0.38, 0.28], [12, 0.3, 0.17]]);
    return { base: hsl(rnd, v, [5, 0.05, 0.03]), dark: hsl(rnd, [v[0] - 6, v[1] * 0.8, v[2] * 0.5], [4, 0.04, 0.02]), belly: hsl(rnd, [v[0] + 6, v[1] * 0.8, v[2] * 1.3], [5, 0.05, 0.04]),
      light: hsl(rnd, [30, 0.35, 0.45]), accent: hsl(rnd, [20, 0.3, 0.25]), iris: hsl(rnd, [28, 0.5, 0.22], [6, 0.1, 0.05]), mouth: '#5a3a35' };
  },
  anim: {
    walkSpeed: 2.6, runSpeed: 7.4, walkDuty: 0.68, runDuty: 0.52, minDuty: 0.48, trot: false, bobWalk: 0.012, bobRun: 0.02, strideMul: 0.95,
    runLean: 0, runNeck: -0.05, runTail: 0.1, tailSway: 0.15, tailK: 60, tailD: 8, jawOpen: 0.4, nod: 0.04, headStab: 0.4,
    attack: { type: 'tusk', duration: 1.2, hitAt: 0.55 },
    attack2: { type: 'stomp', duration: 1.5, hitAt: 0.62 },
    eat: { neckP: -0.25, headP: -0.15, pitch: -0.02, trunk: 0.3, trunkCurl: 1 }, drink: { neckP: -0.3, headP: -0.2, pitch: -0.03, trunk: 0.1, trunkCurl: 0.6 },
    roar: { neckP: 0.25, headP: 0.3, dur: 1.6, trunk: 1.4, rear: 0.4 }, sleep: { neckP: -0.2, headP: -0.1, drop: 1.25 },
    rearPitch: 0.3,
  },
  custom(an, P, dt) {
    const T = an.d.roles.trunk;
    if (!T) return;
    const t = an.time;
    for (let i = 0; i < T.length; i++) {
      const f = (i + 1) / T.length;
      const sway = (0.06 + 0.04 * f) * Math.sin(t * 1.1 - i * 0.7) * (1 - P.trunk * 0.7) + 0.08 * Math.sin(Math.PI * 2 * an.phase - i) * an.moving;
      const raise = P.trunk * (0.25 + 0.35 * f) + P.trunkCurl * (i < 2 ? 0.25 : -0.9 * f);
      an.setLocal(T[i], raise + sway, 0, 0.05 * Math.sin(t * 0.8 + i * 0.9));
    }
  },
  info: { radius: 1.5, canSwim: true, canFly: false, quadruped: true },
};
