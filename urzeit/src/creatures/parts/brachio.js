// Brachiosaurus (≈22 m lang, ≈12 m hoch): lange Vorderbeine, steil getragener Hals, kleiner Kopf mit hohem
// Nasenbogen, tonnenförmiger Rumpf, Säulenbeine mit Elefantenfüßen, Daumenkralle vorn.
import { columnLeg, nails, hsl, pick, belly, dorsal, mottle, sstep, bands } from './common.js';

const AX = [
  { f: -11.3, y: 1.75, w: 0.04, u: 0.04, d: 0.04 },
  { f: -10.3, y: 2.0, w: 0.1, u: 0.11, d: 0.12 },
  { f: -8.5, y: 2.55, w: 0.2, u: 0.23, d: 0.27 },
  { f: -6.5, y: 3.25, w: 0.35, u: 0.37, d: 0.46 },
  { f: -4.5, y: 3.88, w: 0.56, u: 0.5, d: 0.74 },
  { f: -2.5, y: 4.32, w: 0.88, u: 0.64, d: 1.08 },
  { f: -0.7, y: 4.62, w: 1.22, u: 0.74, d: 1.42 },
  { f: 1.2, y: 5.0, w: 1.38, u: 0.8, d: 1.66 },
  { f: 2.9, y: 5.45, w: 1.32, u: 0.8, d: 1.62 },
  { f: 4.0, y: 5.88, w: 1.02, u: 0.66, d: 1.25 },
  { f: 4.9, y: 6.62, w: 0.62, u: 0.55, d: 0.76 },
  { f: 6.0, y: 7.82, w: 0.42, u: 0.4, d: 0.53 },
  { f: 7.1, y: 9.0, w: 0.34, u: 0.33, d: 0.42 },
  { f: 8.2, y: 10.2, w: 0.29, u: 0.28, d: 0.34 },
  { f: 9.0, y: 11.08, w: 0.26, u: 0.26, d: 0.3 },
  { f: 9.45, y: 11.58, w: 0.25, u: 0.28, d: 0.28 },
];

export default {
  id: 'brachio', name: 'Brachiosaurus',
  budget: [20000, 3000],
  detail: 'schuppen_grob', detScale: 1 / 1.1, bump: 0.7, cavity: 0.5, rough: 0.82, pupil: 0.32,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 4.45, 0]);
    const tail = [[-1.5, 4.3], [-3.0, 3.95], [-4.5, 3.55], [-6.0, 3.1], [-7.4, 2.7], [-8.7, 2.35], [-9.8, 2.08], [-10.7, 1.88]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 4.85, 1.4]);
    B.bone('spine2', 'spine1', [0, 5.4, 2.9]);
    const neck = [[6.0, 4.45], [7.15, 5.5], [8.3, 6.55], [9.4, 7.55], [10.5, 8.55]];
    prev = 'spine2';
    neck.forEach(([y, f], i) => { B.bone('neck' + (i + 1), prev, [0, y, f]); prev = 'neck' + (i + 1); });
    B.bone('head', 'neck5', [0, 11.55, 9.45]);
    B.bone('jaw', 'head', [0, 11.32, 9.72]);
    B.bone('breath', 'spine1', [0, 4.0, 1.6]);
    B.roles.neck = [1, 2, 3, 4, 5].map((i) => B.bi('neck' + i)); B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail8', 'tail7', 'tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'head'], ext: [[0, 11.5, 10.1], [0, 11.3, 10.6]] });
    // Kopf mit Nasenbogen
    B.sweep([
      { p: [0, 11.74, 9.42], rx: 0.25, ru: 0.28, rd: 0.28 },
      { p: [0, 11.82, 9.86], rx: 0.24, ru: 0.36, rd: 0.3 },
      { p: [0, 11.5, 10.32], rx: 0.2, ru: 0.2, rd: 0.22 },
      { p: [0, 11.3, 10.58], rx: 0.15, ru: 0.13, rd: 0.14 },
    ], { k: 0.12, bones: 'head', cap1: 0.6 });
    B.ell([0, 12.04, 9.78], [0.16, 0.2, 0.1, 0.26, 0.26], { k: 0.12, bones: 'head' });
    B.sweep([
      { p: [0, 11.33, 9.68], rx: 0.2, ru: 0.08, rd: 0.13 },
      { p: [0, 11.22, 10.3], rx: 0.16, ru: 0.07, rd: 0.1 },
      { p: [0, 11.18, 10.55], rx: 0.11, ru: 0.06, rd: 0.07 },
    ], { k: 0.08, bones: 'jaw' });
    B.cut([0, 11.29, 10.25], [0.3, 0.012, 0.012, 0.34, 0.32], { k: 0.012, mouth: true, band: 0.025 });
    B.mouth({ hinge: [0, 11.34, 9.65], tip: [0, 11.27, 10.6], head: 'head', jaw: 'jaw', back: 0.25 });
    for (const s of [1, -1]) B.cut([0.08 * s, 12.12, 9.92], [0.05, 0.06, 0.06, 0.09, 0.09], { k: 0.04 });
    B.eyes({ pos: [0.2, 11.86, 9.58], r: 0.055, dir: [0.9, 0.2, 0.3], bone: 'head' });
    B.teeth({ bone: 'head', pts: [[0.06, 11.3, 10.52], [0.13, 11.29, 10.35], [0.17, 11.3, 10.12]], n: 6, len: [0.05, 0.035], dir: [0, -1, 0.3], bend: [0, 0, 1], curve: 0.1, thick: 0.35 });
    B.lens([0, 11.6, 10.0], 1.05, 2.8);
    B.important([0, 11.6, 10.0], 1.2, 3);
    B.breath({ bone: 'breath', from: 0.42, to: 0.6, frac: 0.35 });
    // Beine
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.86, 3.95, 0.1], knee: [0.92, 2.3, 0.3], ankle: [0.9, 0.72, 0.02], contact: [0.9, 0.08, 0.22] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'column', lift: 0.08, pts: hindP,
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, hindP, { top: 0.95, upper: 0.62, knee: 0.4, lower: 0.42, ankle: 0.33, foot: 0.45, kTop: 0.55 }, uvL(0.86, 3.95, 0.1)(side), { footF: 0.08 });
        nails(B2, side, m, bones[2], [0.9, 0.12, 0.6], 3, 0.42, 0.1, 0.22);
      },
    });
    const frontP = { hip: [0.92, 4.95, 3.9], knee: [1.0, 3.15, 3.65], ankle: [0.95, 0.95, 3.88], contact: [0.95, 0.08, 3.95] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.08, pts: frontP, pole: [0.3, 0, -1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.78, upper: 0.48, knee: 0.34, lower: 0.34, ankle: 0.27, foot: 0.33, kTop: 0.45 }, uvL(0.92, 4.95, 3.9)(side), { front: true, footF: 0.03 });
        B2.horn({ base: m([0.85, 0.35, 4.22]), dir: m([-0.3, -0.2, 1]), len: 0.26, r: 0.08, bone: bones[2], mirror: false, curve: 0.3, bend: [0, -1, 0], color: [0.14, 0.12, 0.1] });
      },
    });
    B.info.mount = [0, 6.15, 1.6];
    B.info.bite = [0, 11.25, 10.65];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.82, ctx, u);
    let dark = dorsal(v, 0.22, 0.16) * 0.5;
    if (variant === 1) dark = Math.max(dark, bands(u, v, ctx, 26, 0.22, 0.55, 0.35) * 0.4);
    dark = Math.min(1, dark + (mottle(u, v, ctx, 70) - 0.5) * 0.35);
    const light = (variant === 2 ? sstep(0.5, 0.65, ctx.noise(u * 60, v * 10)) * 0.35 * sstep(0.7, 0.4, v) : 0) + sstep(0.82, 0.95, u) * sstep(0.5, 0.8, v) * 0.3;
    return [dark, bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[30, 0.12, 0.36], [90, 0.1, 0.33], [210, 0.06, 0.34]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 8, v[1], v[2] * 0.55], [5, 0.04, 0.03]), belly: hsl(rnd, [40, 0.12, 0.58], [6, 0.05, 0.05]),
      light: hsl(rnd, [45, 0.15, 0.65]), accent: hsl(rnd, [15, 0.4, 0.4]), iris: hsl(rnd, [35, 0.5, 0.3], [8, 0.1, 0.05]), mouth: '#7d4d45' };
  },
  anim: {
    walkSpeed: 2.0, runSpeed: 4.2, walkDuty: 0.72, runDuty: 0.6, minDuty: 0.55, trot: false, bobWalk: 0.008, bobRun: 0.012, strideMul: 0.9,
    runLean: 0, runNeck: -0.03, runTail: 0.02, tailSway: 0.06, tailK: 18, tailD: 5, jawOpen: 0.4, nod: 0.015, headStab: 0.2, idleTail: 0,
    attack: { type: 'stomp', duration: 1.8, hitAt: 0.62 },
    attack2: { type: 'tail', duration: 1.6, hitAt: 0.5 },
    eat: { neckP: 0.15, headP: -0.35, pitch: 0 }, drink: { neckP: -1.55, headP: -0.25, pitch: -0.03 },
    roar: { neckP: 0.3, headP: 0.3, dur: 1.8 }, sleep: { neckP: -0.9, headP: 0.3, drop: 1.6 },
    rearPitch: 0.25, rearSpine: 0.1,
  },
  info: { radius: 2.4, canSwim: false, canFly: false, quadruped: true },
};
