// Spinosaurus (≈14 m): langer, flacher Körper mit hohem Rückensegel, krokodilartiger Schnauze mit Kegelzähnen,
// kurzen Hinterbeinen mit breiten Füßen, kräftigen Armen mit großer Daumenkralle und einem hohen Paddelschwanz.
import { theropodLeg, hsl, pick, belly, bands, dorsal, mottle, sstep, axialAt, plateGeo } from './common.js';

const AX = [
  { f: -7.3, y: 1.92, w: 0.03, u: 0.04, d: 0.04 },
  { f: -6.5, y: 2.02, w: 0.07, u: 0.1, d: 0.1 },
  { f: -5.2, y: 2.16, w: 0.13, u: 0.2, d: 0.22 },
  { f: -3.8, y: 2.3, w: 0.21, u: 0.3, d: 0.34 },
  { f: -2.4, y: 2.4, w: 0.31, u: 0.38, d: 0.45 },
  { f: -1.0, y: 2.46, w: 0.44, u: 0.45, d: 0.6 },
  { f: 0.3, y: 2.5, w: 0.54, u: 0.48, d: 0.75 },
  { f: 1.5, y: 2.55, w: 0.58, u: 0.48, d: 0.84 },
  { f: 2.5, y: 2.6, w: 0.47, u: 0.42, d: 0.68 },
  { f: 3.2, y: 2.76, w: 0.3, u: 0.3, d: 0.42 },
  { f: 3.85, y: 3.0, w: 0.25, u: 0.25, d: 0.3 },
  { f: 4.4, y: 3.15, w: 0.24, u: 0.22, d: 0.26 },
];

export default {
  id: 'spino', name: 'Spinosaurus',
  budget: [12000, 3000],
  detail: 'schuppen', detScale: 1 / 0.7, bump: 0.7, cavity: 0.5, rough: 0.72, pupil: 0.26, slit: 0.15,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 2.45, 0]);
    const tail = [[-1.0, 2.42], [-2.0, 2.36], [-3.0, 2.29], [-4.0, 2.21], [-5.0, 2.13], [-5.9, 2.05], [-6.7, 1.98]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 2.52, 1.3]);
    B.bone('spine2', 'spine1', [0, 2.58, 2.5]);
    B.bone('neck1', 'spine2', [0, 2.75, 3.2]);
    B.bone('neck2', 'neck1', [0, 3.0, 3.85]);
    B.bone('head', 'neck2', [0, 3.15, 4.4]);
    B.bone('jaw', 'head', [0, 2.95, 4.6]);
    B.bone('breath', 'spine1', [0, 1.95, 1.4]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail7', 'tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 3.05, 5.4], [0, 2.97, 6.6]] });
    // langer, schmaler Schädel mit Nasenkamm und Rosette vorn
    B.sweep([
      { p: [0, 3.25, 4.35], rx: 0.24, ru: 0.2, rd: 0.24 },
      { p: [0, 3.27, 4.8], rx: 0.19, ru: 0.21, rd: 0.22 },
      { p: [0, 3.12, 5.4], rx: 0.12, ru: 0.12, rd: 0.15 },
      { p: [0, 3.03, 6.0], rx: 0.095, ru: 0.09, rd: 0.12 },
      { p: [0, 3.0, 6.4], rx: 0.125, ru: 0.1, rd: 0.12 },
      { p: [0, 2.98, 6.62], rx: 0.07, ru: 0.06, rd: 0.07 },
    ], { k: 0.08, bones: 'head', cap1: 0.6 });
    B.sweep([
      { p: [0, 2.95, 4.55], rx: 0.2, ru: 0.08, rd: 0.15 },
      { p: [0, 2.92, 5.4], rx: 0.11, ru: 0.06, rd: 0.1 },
      { p: [0, 2.9, 6.1], rx: 0.08, ru: 0.05, rd: 0.08 },
      { p: [0, 2.9, 6.5], rx: 0.1, ru: 0.05, rd: 0.07 },
    ], { k: 0.06, bones: 'jaw' });
    B.cut([0, 2.97, 5.6], [0.14, 0.012, 0.012, 1.05, 1.0], { k: 0.012, mouth: true, band: 0.025 });
    B.mouth({ hinge: [0, 2.98, 4.55], tip: [0, 2.97, 6.62], head: 'head', jaw: 'jaw', back: 0.25 });
    for (const s of [1, -1]) B.cut([0.05 * s, 3.2, 5.35], [0.025, 0.02, 0.02, 0.06, 0.06], { k: 0.02 });
    B.eyes({ pos: [0.17, 3.36, 4.62], r: 0.045, dir: [0.85, 0.2, 0.45], bone: 'head' });
    B.teeth({ bone: 'head', pts: [[0.1, 2.97, 6.5], [0.1, 2.98, 6.1], [0.1, 3.0, 5.5], [0.15, 3.0, 4.95]], n: 13, len: [0.12, 0.06], dir: [0.1, -1, 0.1], bend: [0, 0, -1], curve: 0.15, vary: true, thick: 0.25 });
    B.teeth({ bone: 'jaw', pts: [[0.08, 2.95, 6.45], [0.08, 2.95, 6.05], [0.09, 2.95, 5.5], [0.13, 2.95, 4.95]], n: 12, len: [0.1, 0.05], dir: [0.1, 1, 0.1], bend: [0, 0, -1], curve: 0.15, vary: true, thick: 0.25 });
    B.lens([0, 3.1, 5.5], 1.25, 2.4);
    B.important([0, 3.1, 5.5], 1.3, 3);
    B.breath({ bone: 'breath', from: 0.5, to: 0.75, frac: 0.35 });
    // Rückensegel (Teilnetz, folgt der Wirbelsäule)
    const sail = (f0, f1, hFn, thick, lod) => {
      const n = lod ? 10 : 30;
      const top = (f) => { const a = axialAt(AX, f); return a.y + a.u * 0.85; };
      const prof = (t) => {
        // Umriss in (fwd, up) relativ zum Ursprung bei f0
        const L = f1 - f0;
        if (t < 0.5) { const s = t * 2; const f = f1 - s * L; return [f - f0, top(f) - top(f0) + hFn((f - f0) / L)]; }
        const s = (t - 0.5) * 2; const f = f0 + s * L; return [f - f0, top(f) - top(f0) - 0.25];
      };
      const g = plateGeo([0, top(f0), f0], [0, 1, 0], [0, 0, 1], 1, 1, thick, { profile: prof, segs: n * 2, rings: lod ? 1 : 3 });
      return g;
    };
    for (const lod of [0, 1]) {
      B.part(sail(-2.6, 2.9, (s) => 1.65 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.85)), 0.9), 0.06, lod), { bones: 'surface', mat: { acc: 0.45 }, lod });
      B.part(sail(-7.0, -1.8, (s) => 0.75 * Math.pow(Math.sin(Math.PI * Math.pow(s, 1.25)), 0.8), 0.04, lod), { bones: 'surface', mat: { acc: 0.2 }, lod });
    }
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.42, 2.22, 0.05], knee: [0.48, 1.38, 0.38], ankle: [0.45, 0.58, -0.08], ball: [0.43, 0.12, 0.18], tip: [0.43, 0.05, 0.62] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.14, pts: hindP,
      shapes: (B2, side, m, bones) => theropodLeg(B2, side, m, bones, { ...hindP, toes: [[0.43, 0.06, 0.66], [0.25, 0.06, 0.55], [0.61, 0.06, 0.55], [0.3, 0.1, 0.05]], toeR: [1, 0.95, 0.95, 0.6], clawL: [1, 0.9, 0.9, 0.5] },
        { thigh: [0.44, 0.36, 0.22], knee: 0.16, calf: 0.21, shin: 0.12, ankle: 0.1, mt: 0.1, toe: 0.075, claw: 0.12, kThigh: 0.28 }, uvL(0.42, 2.22, 0)(side), { clawColor: [0.14, 0.12, 0.1] }),
    });
    B.limbPair({
      name: 'arm', parent: 'spine2', arm: true,
      pts: { hip: [0.4, 2.2, 2.45], knee: [0.5, 1.62, 2.38], ankle: [0.52, 1.25, 2.82], ball: [0.5, 1.15, 2.98], tip: [0.48, 1.0, 3.12] },
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.36, 2.35, 2.45]), rx: 0.17, ru: 0.19, rd: 0.19 }, { p: m([0.5, 1.62, 2.38]), rx: 0.1, ru: 0.1, rd: 0.1 }], { k: 0.12, bones: bones[0], up: [0, 0, 1] });
        B2.sweep([{ p: m([0.5, 1.62, 2.38]), rx: 0.095, ru: 0.095, rd: 0.095 }, { p: m([0.52, 1.25, 2.82]), rx: 0.07, ru: 0.07, rd: 0.07 }], { k: 0.05, bones: bones[1], up: [0, 1, 0] });
        B2.sweep([{ p: m([0.52, 1.25, 2.82]), rx: 0.075, ru: 0.06, rd: 0.06 }, { p: m([0.5, 1.15, 2.98]), rx: 0.07, ru: 0.05, rd: 0.05 }], { k: 0.04, bones: bones[2], up: [0, 1, 0] });
        for (const [dx, L] of [[-0.06, 0.26], [0, 0.16], [0.05, 0.14]]) {
          B2.sweep([{ p: m([0.5 + dx, 1.15, 2.98]), rx: 0.03, ru: 0.03, rd: 0.03 }, { p: m([0.49 + dx, 1.03, 3.1]), rx: 0.022, ru: 0.022, rd: 0.022 }], { k: 0.02, bones: bones[3], up: [0, 1, 0] });
          B2.horn({ base: m([0.49 + dx, 1.04, 3.09]), dir: m([0, -0.5, 0.5]), len: L, r: 0.028, bone: bones[3], mirror: false, curve: 0.35, bend: m([0, -0.3, -1]), segs: 3, sides: 6, color: [0.13, 0.11, 0.09] });
        }
      },
    });
    B.info.mount = [0, 3.12, 3.0];
    B.info.bite = [0, 2.97, 6.6];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.8, ctx, u);
    let dark = dorsal(v, 0.18, 0.16) * 0.55;
    if (variant === 0) dark = Math.max(dark, bands(u, v, ctx, 18, 0.25, 0.6, 0.35) * 0.55);
    if (variant === 2) dark = Math.max(dark, (ctx.fb(u * 46, v * 9, 4) > 0.18 ? 0.55 : 0) * sstep(0.7, 0.45, v));
    dark = Math.min(1, dark + (mottle(u, v, ctx, 60) - 0.5) * 0.35);
    const light = sstep(0.55, 0.85, v) * 0.2 + sstep(0.9, 0.95, u) * sstep(0.5, 0.8, v) * 0.4;
    return [dark, bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[200, 0.1, 0.3], [30, 0.25, 0.3], [90, 0.12, 0.28]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 6, v[1], v[2] * 0.45], [5, 0.04, 0.03]), belly: hsl(rnd, [40, 0.15, 0.6], [6, 0.05, 0.05]),
      light: hsl(rnd, [45, 0.2, 0.65]), accent: hsl(rnd, pick(rnd, [[10, 0.6, 0.42], [30, 0.65, 0.45], [350, 0.45, 0.36]])), iris: hsl(rnd, [40, 0.75, 0.42], [8, 0.1, 0.06]), mouth: '#7b3a36' };
  },
  anim: {
    walkSpeed: 3.0, runSpeed: 9, walkDuty: 0.66, runDuty: 0.42, minDuty: 0.4, bobWalk: 0.02, bobRun: -0.02,
    runLean: -0.05, runNeck: -0.1, runTail: 0.04, tailSway: 0.08, tailK: 28, tailD: 6, tailWaveAmp: 0.45, jawOpen: 0.55, nod: 0.03,
    attack: { type: 'bite', duration: 1.0, hitAt: 0.5, lunge: 0.25 },
    attack2: { type: 'swipe', duration: 1.0, hitAt: 0.55 },
    eat: { neckP: -0.8, headP: -0.55, pitch: -0.2 }, drink: { neckP: -0.85, headP: -0.6, pitch: -0.24 },
    roar: { neckP: 0.2, headP: 0.25, dur: 1.8 }, sleep: { neckP: -0.2, headP: 0.0 },
    swim: { neckP: 0.2, headP: -0.05, pitch: 0.02 }, armSwing: 0.08, armBend: 0.5,
  },
  info: { radius: 1.4, canSwim: true, canFly: false, quadruped: false },
};
