// Hypsilophodon (≈2 m): kleiner, flinker Ornithopode mit Hornschnabel, großen Augen, langem Schwanz und langen Unterschenkeln.
import { theropodLeg, hsl, pick, belly, dorsal, mottle, sstep, spots } from './common.js';

export default {
  id: 'hypsi', name: 'Hypsilophodon',
  budget: [9000, 2000],
  detail: 'schuppen', detScale: 1 / 0.22, bump: 0.6, cavity: 0.45, rough: 0.75, pupil: 0.3,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 0.58, 0]);
    const tail = [[-0.2, 0.575], [-0.42, 0.565], [-0.64, 0.55], [-0.86, 0.535], [-1.06, 0.52], [-1.22, 0.51]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 0.6, 0.17]);
    B.bone('spine2', 'spine1', [0, 0.6, 0.34]);
    B.bone('neck1', 'spine2', [0, 0.63, 0.44]);
    B.bone('neck2', 'neck1', [0, 0.71, 0.53]);
    B.bone('head', 'neck2', [0, 0.79, 0.6]);
    B.bone('jaw', 'head', [0, 0.765, 0.635]);
    B.bone('breath', 'spine1', [0, 0.53, 0.22]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial([
      { f: -1.36, y: 0.5, w: 0.006, u: 0.006, d: 0.006 },
      { f: -1.05, y: 0.52, w: 0.022, u: 0.026, d: 0.03 },
      { f: -0.65, y: 0.55, w: 0.045, u: 0.05, d: 0.058 },
      { f: -0.28, y: 0.575, w: 0.075, u: 0.065, d: 0.088 },
      { f: 0.04, y: 0.595, w: 0.098, u: 0.07, d: 0.118 },
      { f: 0.24, y: 0.6, w: 0.102, u: 0.066, d: 0.125 },
      { f: 0.4, y: 0.61, w: 0.075, u: 0.062, d: 0.09 },
      { f: 0.5, y: 0.66, w: 0.048, u: 0.046, d: 0.055 },
      { f: 0.57, y: 0.74, w: 0.04, u: 0.042, d: 0.044 },
      { f: 0.61, y: 0.795, w: 0.038, u: 0.042, d: 0.04 },
    ], { chain: ['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 0.8, 0.7], [0, 0.785, 0.78]] });
    const beak = (s) => ({ ker: sstep(0.72, 0.85, s), c: [0.42 + 0.58 * (1 - sstep(0.72, 0.85, s)), 0.38 + 0.62 * (1 - sstep(0.72, 0.85, s)), 0.3 + 0.7 * (1 - sstep(0.72, 0.85, s))] });
    B.sweep([
      { p: [0, 0.815, 0.585], rx: 0.042, ru: 0.042, rd: 0.042 },
      { p: [0, 0.815, 0.64], rx: 0.047, ru: 0.043, rd: 0.042 },
      { p: [0, 0.8, 0.7], rx: 0.033, ru: 0.032, rd: 0.033 },
      { p: [0, 0.787, 0.758], rx: 0.019, ru: 0.02, rd: 0.022 },
      { p: [0, 0.78, 0.785], rx: 0.009, ru: 0.01, rd: 0.012 },
    ], { k: 0.025, bones: 'head', mat: beak });
    B.sweep([
      { p: [0, 0.772, 0.61], rx: 0.038, ru: 0.018, rd: 0.028 },
      { p: [0, 0.774, 0.69], rx: 0.03, ru: 0.014, rd: 0.022 },
      { p: [0, 0.776, 0.765], rx: 0.013, ru: 0.008, rd: 0.012 },
    ], { k: 0.018, bones: 'jaw', mat: (s) => ({ ker: sstep(0.65, 0.85, s), c: [0.45 + 0.55 * (1 - sstep(0.65, 0.85, s)), 0.4 + 0.6 * (1 - sstep(0.65, 0.85, s)), 0.32 + 0.68 * (1 - sstep(0.65, 0.85, s))] }) });
    B.cut([0, 0.783, 0.72], [0.06, 0.0045, 0.0045, 0.075, 0.06], { k: 0.004, mouth: true, band: 0.008 });
    for (const s of [1, -1]) B.cut([0.012 * s, 0.795, 0.77], [0.006, 0.005, 0.005, 0.01, 0.01], { k: 0.004 });
    B.mouth({ hinge: [0, 0.775, 0.625], tip: [0, 0.783, 0.785], head: 'head', jaw: 'jaw', back: 0.25 });
    B.lens([0, 0.8, 0.69], 0.13, 2.4);
    B.breath({ bone: 'breath', from: 0.5, to: 0.75, frac: 0.4 });
    B.eyes({ pos: [0.036, 0.826, 0.66], r: 0.0145, dir: [0.9, 0.15, 0.3], bone: 'head' });
    const P = { hip: [0.07, 0.55, 0.02], knee: [0.08, 0.36, 0.1], ankle: [0.075, 0.15, -0.04], ball: [0.07, 0.022, 0.06], tip: [0.07, 0.008, 0.15] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.16, pts: P,
      shapes: (B2, side, m, bones) => theropodLeg(B2, side, m, bones, { ...P, toes: [[0.07, 0.009, 0.155], [0.045, 0.009, 0.13], [0.095, 0.009, 0.13], [0.035, 0.03, 0.05]], toeR: [1, 0.9, 0.9, 0.7], clawL: [1, 0.9, 0.9, 0.6] },
        { thigh: [0.085, 0.07, 0.042], knee: 0.032, calf: 0.042, shin: 0.024, ankle: 0.017, mt: 0.015, toe: 0.011, claw: 0.018, kThigh: 0.05 }, { limb: true, rootM: [0.07 * side, 0.55, -0.02] }, { clawColor: [0.3, 0.28, 0.24] }),
    });
    B.limbPair({
      name: 'arm', parent: 'spine2', arm: true,
      pts: { hip: [0.06, 0.54, 0.38], knee: [0.07, 0.46, 0.355], ankle: [0.07, 0.4, 0.42], ball: [0.068, 0.375, 0.45], tip: [0.068, 0.34, 0.47] },
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.055, 0.56, 0.38]), rx: 0.024, ru: 0.026, rd: 0.026 }, { p: m([0.07, 0.46, 0.355]), rx: 0.014, ru: 0.014, rd: 0.014 }], { k: 0.02, bones: bones[0], up: [0, 0, 1] });
        B2.sweep([{ p: m([0.07, 0.46, 0.355]), rx: 0.013, ru: 0.013, rd: 0.013 }, { p: m([0.07, 0.4, 0.42]), rx: 0.009, ru: 0.009, rd: 0.009 }], { k: 0.008, bones: bones[1], up: [0, 1, 0] });
        B2.sweep([{ p: m([0.07, 0.4, 0.42]), rx: 0.01, ru: 0.007, rd: 0.007 }, { p: m([0.068, 0.375, 0.45]), rx: 0.011, ru: 0.006, rd: 0.006 }, { p: m([0.068, 0.345, 0.468]), rx: 0.006, ru: 0.004, rd: 0.004 }], { k: 0.006, bones: bones[2], up: [0, 1, 0] });
      },
    });
    B.info.mount = [0, 0.7, 0.1];
    B.info.bite = [0, 0.78, 0.79];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.55, 0.75, ctx, u);
    let dark = dorsal(v, 0.14, 0.12) * 0.6 + (mottle(u, v, ctx, 80) - 0.5) * 0.4;
    // helle Seitenstreifen bzw. Tupfen
    let light = 0;
    if (variant === 0) light = sstep(0.04, 0.0, Math.abs(v - 0.42 - 0.02 * ctx.fb(u * 20, 1))) * sstep(0.1, 0.25, u) * sstep(0.9, 0.8, u) * 0.8;
    else light = spots(u, v, ctx, 22, 0.4, 0.6) * 0.7;
    if (variant === 2) dark = Math.max(dark, spots(u, v, ctx, 14, 0.25, 0.45, 2) * 0.6);
    const eye = sstep(0.93, 0.95, u) * sstep(0.5, 0.35, v) * sstep(0.2, 0.32, v) * 0.6;
    return [Math.max(dark, eye), bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[75, 0.25, 0.32], [40, 0.3, 0.34], [95, 0.18, 0.3]]);
    return { base: hsl(rnd, v, [8, 0.05, 0.04]), dark: hsl(rnd, [v[0] - 10, v[1], v[2] * 0.5], [6, 0.04, 0.03]), belly: hsl(rnd, [50, 0.22, 0.66], [6, 0.05, 0.05]),
      light: hsl(rnd, [55, 0.25, 0.7], [6, 0.05, 0.05]), accent: hsl(rnd, [20, 0.4, 0.4]), iris: hsl(rnd, [30, 0.6, 0.3], [10, 0.1, 0.06]), mouth: '#8a4a42' };
  },
  anim: {
    walkSpeed: 2.2, runSpeed: 9.5, walkDuty: 0.62, runDuty: 0.33, minDuty: 0.3, bobWalk: 0.02, bobRun: -0.04, strideMul: 1.1,
    runLean: -0.1, runNeck: -0.15, runTail: 0.08, tailSway: 0.08, tailK: 90, tailD: 11, jawOpen: 0.5, nod: 0.05,
    attack: { type: 'bite', duration: 0.6, hitAt: 0.3, lunge: 0.15 }, attack2: null,
    eat: { neckP: -0.9, headP: -0.6, pitch: -0.3 }, drink: { neckP: -1.0, headP: -0.6, pitch: -0.32 },
    roar: { neckP: 0.3, headP: 0.2, dur: 1.0 }, sleep: { neckP: -0.3 }, armSwing: 0.15, armBend: 0.5,
  },
  info: { radius: 0.35, canSwim: true, canFly: false, quadruped: false },
};
