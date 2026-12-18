// Parasaurolophus (≈9 m): Hadrosaurier mit langem, nach hinten gebogenem Röhrenkamm, Entenschnabel,
// kräftigen Hinterbeinen mit Hufzehen und schlankeren Vorderbeinen, hoher Schwanz.
import { columnLeg, theropodLeg, nails, hsl, pick, belly, bands, dorsal, mottle, sstep } from './common.js';

const AX = [
  { f: -4.85, y: 1.6, w: 0.03, u: 0.04, d: 0.04 },
  { f: -4.1, y: 1.78, w: 0.07, u: 0.14, d: 0.15 },
  { f: -3.0, y: 2.0, w: 0.14, u: 0.27, d: 0.3 },
  { f: -1.8, y: 2.2, w: 0.27, u: 0.36, d: 0.45 },
  { f: -0.6, y: 2.34, w: 0.5, u: 0.42, d: 0.68 },
  { f: 0.5, y: 2.3, w: 0.6, u: 0.42, d: 0.78 },
  { f: 1.4, y: 2.12, w: 0.52, u: 0.38, d: 0.66 },
  { f: 2.0, y: 2.02, w: 0.34, u: 0.3, d: 0.42 },
  { f: 2.5, y: 2.1, w: 0.2, u: 0.2, d: 0.26 },
  { f: 2.95, y: 2.42, w: 0.16, u: 0.16, d: 0.2 },
  { f: 3.3, y: 2.76, w: 0.17, u: 0.17, d: 0.2 },
];

export default {
  id: 'parasaur', name: 'Parasaurolophus',
  budget: [12000, 3000],
  detail: 'schuppen', detScale: 1 / 0.45, bump: 0.7, cavity: 0.5, rough: 0.78, pupil: 0.3,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 2.32, 0]);
    const tail = [[-0.9, 2.26], [-1.8, 2.16], [-2.7, 2.04], [-3.5, 1.9], [-4.25, 1.74]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 2.3, 1.05]);
    B.bone('spine2', 'spine1', [0, 2.05, 1.95]);
    B.bone('neck1', 'spine2', [0, 2.06, 2.5]);
    B.bone('neck2', 'neck1', [0, 2.4, 2.95]);
    B.bone('head', 'neck2', [0, 2.78, 3.3]);
    B.bone('jaw', 'head', [0, 2.6, 3.48]);
    B.bone('breath', 'spine1', [0, 1.7, 1.1]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 2.6, 3.8], [0, 2.45, 4.1]] });
    const beak = (k0, k1) => (s) => { const k = sstep(k0, k1, s); return { ker: k, c: [1 - 0.88 * k, 1 - 0.9 * k, 1 - 0.92 * k] }; };
    B.sweep([
      { p: [0, 2.86, 3.26], rx: 0.17, ru: 0.16, rd: 0.2 },
      { p: [0, 2.74, 3.6], rx: 0.14, ru: 0.13, rd: 0.19 },
      { p: [0, 2.57, 3.9], rx: 0.12, ru: 0.09, rd: 0.12 },
      { p: [0, 2.49, 4.08], rx: 0.13, ru: 0.06, rd: 0.06 },
    ], { k: 0.07, bones: 'head', mat: beak(0.72, 0.9) });
    B.sweep([
      { p: [0, 2.56, 3.4], rx: 0.13, ru: 0.07, rd: 0.12 },
      { p: [0, 2.45, 3.84], rx: 0.11, ru: 0.05, rd: 0.08 },
      { p: [0, 2.41, 4.03], rx: 0.11, ru: 0.03, rd: 0.04 },
    ], { k: 0.05, bones: 'jaw', mat: beak(0.65, 0.88) });
    B.cut([0, 2.5, 3.8], [0.2, 0.01, 0.01, 0.3, 0.28], { k: 0.01, mouth: true, band: 0.02 });
    B.mouth({ hinge: [0, 2.56, 3.38], tip: [0, 2.46, 4.08], head: 'head', jaw: 'jaw', back: 0.3 });
    // Röhrenkamm
    B.sweep([
      { p: [0, 2.94, 3.42], rx: 0.06, ru: 0.08, rd: 0.08 },
      { p: [0, 3.12, 3.0], rx: 0.065, ru: 0.08, rd: 0.07 },
      { p: [0, 3.24, 2.55], rx: 0.06, ru: 0.075, rd: 0.065 },
      { p: [0, 3.28, 2.25], rx: 0.045, ru: 0.05, rd: 0.05 },
    ], { k: 0.07, bones: 'head', mat: { acc: 0.4 } });
    for (const s of [1, -1]) B.cut([0.07 * s, 2.55, 4.0], [0.03, 0.025, 0.025, 0.05, 0.05], { k: 0.02 });
    B.eyes({ pos: [0.13, 2.92, 3.42], r: 0.035, dir: [0.9, 0.15, 0.3], bone: 'head' });
    B.lens([0, 2.85, 3.4], 0.75, 2.2);
    B.breath({ bone: 'breath', from: 0.4, to: 0.7, frac: 0.35 });
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.42, 2.08, 0.05], knee: [0.48, 1.25, 0.38], ankle: [0.45, 0.48, -0.1], ball: [0.43, 0.09, 0.12], tip: [0.43, 0.04, 0.36] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.12, pts: hindP,
      shapes: (B2, side, m, bones) => theropodLeg(B2, side, m, bones, { ...hindP, toes: [[0.43, 0.05, 0.38], [0.33, 0.05, 0.3], [0.53, 0.05, 0.3]], toeR: [1, 0.95, 0.95], clawL: [0.6, 0.55, 0.55] },
        { thigh: [0.4, 0.33, 0.2], knee: 0.15, calf: 0.2, shin: 0.12, ankle: 0.1, mt: 0.1, toe: 0.08, claw: 0.1, kThigh: 0.25 }, uvL(0.42, 2.08, 0)(side), { clawColor: [0.12, 0.1, 0.08] }),
    });
    const frontP = { hip: [0.34, 1.68, 2.0], knee: [0.4, 1.12, 1.85], ankle: [0.38, 0.42, 2.06], contact: [0.38, 0.05, 2.14] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.12, pts: frontP, pole: [0.2, 0, -1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.2, upper: 0.12, knee: 0.08, lower: 0.075, ankle: 0.06, foot: 0.08, kTop: 0.13 }, uvL(0.34, 1.68, 2.0)(side), { front: true, footF: 0.03 });
        nails(B2, side, m, bones[2], [0.38, 0.05, 2.2], 3, 0.1, 0.03, 0.05);
      },
    });
    B.info.mount = [0, 2.85, 0.5];
    B.info.bite = [0, 2.45, 4.1];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.8, ctx, u);
    let dark = dorsal(v, 0.18, 0.14) * 0.5;
    if (variant === 0) dark = Math.max(dark, bands(u, v, ctx, 20, 0.28, 0.55, 0.2) * 0.6 * sstep(0.1, 0.25, u) * sstep(0.9, 0.8, u));
    if (variant === 2) dark = Math.max(dark, (ctx.fb(u * 34, v * 7, 4) > 0.2 ? 0.5 : 0) * sstep(0.65, 0.45, v));
    dark = Math.min(1, dark + (mottle(u, v, ctx, 60) - 0.5) * 0.3);
    const light = sstep(0.05, 0.0, Math.abs(v - 0.45)) * 0.4 * sstep(0.15, 0.3, u) * sstep(0.85, 0.7, u);
    return [dark, bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[25, 0.3, 0.35], [45, 0.25, 0.36], [190, 0.12, 0.32]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 8, v[1], v[2] * 0.5], [5, 0.04, 0.03]), belly: hsl(rnd, [42, 0.2, 0.62], [6, 0.05, 0.05]),
      light: hsl(rnd, [45, 0.25, 0.65]), accent: hsl(rnd, pick(rnd, [[8, 0.6, 0.4], [30, 0.65, 0.45], [200, 0.35, 0.4]])), iris: hsl(rnd, [35, 0.6, 0.3], [8, 0.1, 0.05]), mouth: '#7b4a42' };
  },
  anim: {
    walkSpeed: 3.0, runSpeed: 13, walkDuty: 0.66, runDuty: 0.38, minDuty: 0.34, trot: true, bobWalk: 0.015, bobRun: 0.03, strideMul: 1.05,
    runLean: -0.02, runNeck: -0.12, runTail: 0.06, tailSway: 0.06, tailK: 40, tailD: 8, jawOpen: 0.45, nod: 0.04, headStab: 0.5,
    attack: { type: 'tail', duration: 1.2, hitAt: 0.5 }, attack2: null,
    eat: { neckP: -0.7, headP: -0.45, pitch: -0.06 }, drink: { neckP: -0.8, headP: -0.5, pitch: -0.1 },
    roar: { neckP: 0.45, headP: 0.35, dur: 1.8 }, sleep: { neckP: -0.4, headP: -0.2, drop: 1.15 },
  },
  info: { radius: 1.0, canSwim: true, canFly: false, quadruped: true },
};
