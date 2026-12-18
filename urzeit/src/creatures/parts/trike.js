// Triceratops (≈8 m): massiger Ceratopside mit großem Nackenschild, zwei langen Brauenhörnern, Nasenhorn,
// Hornschnabel, Säulenbeinen (Vorderbeine leicht abgespreizt) und dicker, grob beschuppter Haut.
import { columnLeg, nails, hsl, pick, belly, bands, dorsal, mottle, sstep, spots } from './common.js';

const AX = [
  { f: -4.3, y: 1.35, w: 0.03, u: 0.03, d: 0.03 },
  { f: -3.6, y: 1.55, w: 0.09, u: 0.11, d: 0.12 },
  { f: -2.6, y: 1.82, w: 0.2, u: 0.23, d: 0.29 },
  { f: -1.5, y: 2.06, w: 0.42, u: 0.37, d: 0.52 },
  { f: -0.5, y: 2.2, w: 0.78, u: 0.46, d: 0.74 },
  { f: 0.6, y: 2.2, w: 0.98, u: 0.5, d: 0.9 },
  { f: 1.5, y: 2.05, w: 0.94, u: 0.48, d: 0.86 },
  { f: 2.2, y: 1.86, w: 0.7, u: 0.43, d: 0.66 },
  { f: 2.65, y: 1.8, w: 0.46, u: 0.4, d: 0.48 },
  { f: 2.95, y: 1.84, w: 0.4, u: 0.38, d: 0.44 },
];

export default {
  id: 'trike', name: 'Triceratops',
  budget: [12000, 3000],
  detail: 'schuppen_grob', detScale: 1 / 0.6, bump: 0.8, cavity: 0.55, rough: 0.82, pupil: 0.3,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 2.2, 0]);
    const tail = [[-0.8, 2.15], [-1.6, 2.02], [-2.4, 1.86], [-3.1, 1.7], [-3.75, 1.5]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 2.22, 1.0]);
    B.bone('spine2', 'spine1', [0, 2.0, 2.0]);
    B.bone('neck1', 'spine2', [0, 1.85, 2.5]);
    B.bone('head', 'neck1', [0, 1.88, 2.85]);
    B.bone('jaw', 'head', [0, 1.52, 3.25]);
    B.bone('breath', 'spine1', [0, 1.6, 1.2]);
    B.roles.neck = [B.bi('neck1')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'head'], ext: [[0, 1.6, 3.6], [0, 1.3, 4.0]] });
    const beak = (s) => { const k = sstep(0.62, 0.8, s); return { ker: k, c: [1 - 0.88 * k, 1 - 0.9 * k, 1 - 0.92 * k] }; };
    // Schädel
    B.sweep([
      { p: [0, 1.98, 2.88], rx: 0.42, ru: 0.34, rd: 0.4 },
      { p: [0, 1.9, 3.28], rx: 0.36, ru: 0.3, rd: 0.42 },
      { p: [0, 1.66, 3.72], rx: 0.2, ru: 0.24, rd: 0.3 },
      { p: [0, 1.4, 3.98], rx: 0.11, ru: 0.13, rd: 0.13 },
      { p: [0, 1.18, 4.07], rx: 0.05, ru: 0.06, rd: 0.05 },
    ], { k: 0.12, bones: 'head', mat: beak, cap1: 0.6 });
    // Unterkiefer
    B.sweep([
      { p: [0, 1.44, 3.18], rx: 0.3, ru: 0.12, rd: 0.18 },
      { p: [0, 1.26, 3.66], rx: 0.18, ru: 0.1, rd: 0.13 },
      { p: [0, 1.14, 3.96], rx: 0.06, ru: 0.06, rd: 0.06 },
    ], { k: 0.08, bones: 'jaw', mat: (s) => { const k = sstep(0.55, 0.8, s); return { ker: k, c: [1 - 0.88 * k, 1 - 0.9 * k, 1 - 0.92 * k] }; } });
    B.cut([0, 1.37, 3.62], [0.4, 0.014, 0.014, 0.42, 0.4], { k: 0.015, mouth: true, band: 0.03 });
    B.mouth({ hinge: [0, 1.45, 3.15], tip: [0, 1.22, 4.04], head: 'head', jaw: 'jaw', back: 0.3 });
    // Nackenschild
    const Y = [0, 0.78, -0.62], L = Math.hypot(Y[1], Y[2]);
    const Yn = [0, Y[1] / L, Y[2] / L];
    const fc = [0, 2.1 + Yn[1] * 0.62, 2.9 + Yn[2] * 0.62];
    B.ell(fc, [1.0, 0.82, 0.7, 0.09, 0.09], { k: 0.14, bones: 'head', axes: { x: [1, 0, 0], y: Yn }, mat: { acc: 0.35 } });
    B.ell([0, fc[1] - 0.05, fc[2] + 0.03], [0.6, 0.6, 0.6, 0.12, 0.12], { k: 0.12, bones: 'head', axes: { x: [1, 0, 0], y: Yn } });
    // Randzacken (Epoccipitalia)
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 0.5;
      const pr = [Math.sin(a) * 1.0, Math.cos(a) * 0.82];
      const base = [pr[0], fc[1] + Yn[1] * pr[1], fc[2] + Yn[2] * pr[1]];
      const dir = [Math.sin(a), Yn[1] * Math.cos(a), Yn[2] * Math.cos(a)];
      B.horn({ base, dir, len: 0.14, r: 0.07, bone: 'head', mirror: i > 0, color: [0.3, 0.26, 0.21], ker: 0.6, flat: 0.45, segs: 2, sides: 5, lod1: false });
    }
    // Hörner
    B.horn({ base: [0.21, 2.12, 3.18], dir: [0.18, 0.62, 0.78], len: 1.0, r: 0.11, bone: 'head', curve: 0.35, bend: [0, -0.4, 1], segs: 5, sides: 8, color: [0.34, 0.3, 0.24] });
    B.horn({ base: [0, 1.74, 3.78], dir: [0, 0.8, 0.45], len: 0.28, r: 0.075, bone: 'head', mirror: false, curve: 0.2, bend: [0, 0, 1], color: [0.3, 0.27, 0.22] });
    B.horn({ base: [0.38, 1.5, 3.2], dir: [0.85, -0.45, 0.1], len: 0.16, r: 0.07, bone: 'head', curve: 0.1, color: [0.26, 0.23, 0.19] });
    for (const s of [1, -1]) {
      B.ell([0.3 * s, 2.05, 3.12], [0.12, 0.09, 0.08, 0.14, 0.12], { k: 0.08, bones: 'head' });
      B.cut([0.08 * s, 1.62, 3.78], [0.045, 0.05, 0.05, 0.07, 0.07], { k: 0.04 });
    }
    B.eyes({ pos: [0.34, 1.98, 3.14], r: 0.05, dir: [0.9, 0.1, 0.35], bone: 'head' });
    B.lens([0, 1.75, 3.5], 0.85, 2.0);
    B.important([0, 1.7, 3.6], 0.9, 3);
    B.breath({ bone: 'breath', from: 0.45, to: 0.75, frac: 0.35 });
    // Beine
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.56, 1.95, 0.05], knee: [0.62, 1.12, 0.3], ankle: [0.6, 0.42, 0.02], contact: [0.6, 0.05, 0.14] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'column', lift: 0.12, pts: hindP,
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, hindP, { top: 0.576, upper: 0.384, knee: 0.24, lower: 0.24, ankle: 0.18, foot: 0.24, kTop: 0.36  }, uvL(0.56, 1.95, 0)(side), { footF: 0.05 });
        nails(B2, side, m, bones[2], [0.6, 0.06, 0.32], 3, 0.22, 0.06, 0.1);
      },
    });
    const frontP = { hip: [0.58, 1.6, 2.08], knee: [0.74, 1.05, 1.9], ankle: [0.66, 0.36, 2.12], contact: [0.66, 0.05, 2.2] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.12, pts: frontP, pole: [0.4, 0, -1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.432, upper: 0.264, knee: 0.204, lower: 0.18, ankle: 0.144, foot: 0.192, kTop: 0.3  }, uvL(0.58, 1.6, 2.08)(side), { front: true, footF: 0.04 });
        nails(B2, side, m, bones[2], [0.66, 0.06, 2.35], 4, 0.2, 0.045, 0.08);
      },
    });
    B.info.mount = [0, 2.75, 0.55];
    B.info.bite = [0, 1.2, 4.1];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.8, ctx, u);
    let dark = dorsal(v, 0.2, 0.15) * 0.5;
    if (variant === 0) dark = Math.max(dark, bands(u, v, ctx, 16, 0.25, 0.6, 0.3) * 0.5);
    if (variant === 1) dark = Math.max(dark, spots(u, v, ctx, 12, 0.3, 0.6, 1.6) * 0.55);
    dark = Math.min(1, dark + (mottle(u, v, ctx, 50) - 0.5) * 0.4);
    const light = sstep(0.55, 0.85, v) * 0.25 + (variant === 2 ? sstep(0.3, 0.1, Math.abs(v - 0.35)) * 0.3 * sstep(0.2, 0.4, u) : 0);
    return [dark, bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[30, 0.2, 0.33], [70, 0.12, 0.3], [18, 0.25, 0.3]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 8, v[1], v[2] * 0.5], [5, 0.04, 0.03]), belly: hsl(rnd, [40, 0.15, 0.55], [6, 0.05, 0.05]),
      light: hsl(rnd, [45, 0.2, 0.6]), accent: hsl(rnd, pick(rnd, [[8, 0.5, 0.35], [30, 0.55, 0.4], [200, 0.25, 0.35]])), iris: hsl(rnd, [35, 0.6, 0.3], [8, 0.1, 0.05]), mouth: '#7d4a40' };
  },
  anim: {
    walkSpeed: 2.8, runSpeed: 8.6, walkDuty: 0.68, runDuty: 0.42, minDuty: 0.38, trot: true, bobWalk: 0.015, bobRun: 0.02, strideMul: 1.0,
    runLean: 0, runNeck: -0.05, runTail: 0.03, tailSway: 0.05, tailK: 50, tailD: 9, jawOpen: 0.45, nod: 0.03, headStab: 0.4,
    attack: { type: 'horn', duration: 1.2, hitAt: 0.55 },
    attack2: { type: 'sweep', duration: 1.0, hitAt: 0.5 },
    eat: { neckP: -0.35, headP: -0.45, pitch: -0.05 }, drink: { neckP: -0.4, headP: -0.5, pitch: -0.08 },
    roar: { neckP: 0.1, headP: 0.25, dur: 1.4 }, sleep: { neckP: -0.15, headP: -0.2, drop: 0.95 },
  },
  info: { radius: 1.3, canSwim: false, canFly: false, quadruped: true },
};
