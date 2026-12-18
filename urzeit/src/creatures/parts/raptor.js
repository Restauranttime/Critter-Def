// Utahraptor (≈5 m): kräftiger Dromaeosaurier, vollständig gefiedert (Schwungfedern an den Armen, Schwanzfächer),
// große Sichelkralle an der zweiten Zehe, beschuppte Füße.
import { theropodLeg, hsl, pick, belly, bands, dorsal, mottle, sstep, coat, nearestSurf, oneBone, lerp3, CARD } from './common.js';

export default {
  id: 'raptor', name: 'Utahraptor',
  budget: [12000, 3000], cardEst: [2900, 700],
  detail: 'federn', detScale: 1 / 0.35, detail2: 'schuppen', det2Scale: 1 / 0.25, bump: 0.55, cavity: 0.55, rough: 0.85, pupil: 0.3,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 1.35, 0]);
    const tail = [[-0.4, 1.34], [-0.85, 1.32], [-1.3, 1.29], [-1.75, 1.26], [-2.2, 1.23], [-2.6, 1.2]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 1.38, 0.38]);
    B.bone('spine2', 'spine1', [0, 1.34, 0.72]);
    B.bone('neck1', 'spine2', [0, 1.4, 0.88]);
    B.bone('neck2', 'neck1', [0, 1.55, 1.07]);
    B.bone('head', 'neck2', [0, 1.69, 1.24]);
    B.bone('jaw', 'head', [0, 1.6, 1.31]);
    B.bone('breath', 'spine1', [0, 1.18, 0.4]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial([
      { f: -2.98, y: 1.18, w: 0.015, u: 0.015, d: 0.015 },
      { f: -2.4, y: 1.22, w: 0.05, u: 0.06, d: 0.07 },
      { f: -1.6, y: 1.27, w: 0.08, u: 0.09, d: 0.115 },
      { f: -0.8, y: 1.31, w: 0.125, u: 0.13, d: 0.19 },
      { f: -0.2, y: 1.36, w: 0.175, u: 0.15, d: 0.27 },
      { f: 0.25, y: 1.38, w: 0.225, u: 0.15, d: 0.35 },
      { f: 0.6, y: 1.36, w: 0.215, u: 0.16, d: 0.33 },
      { f: 0.86, y: 1.39, w: 0.15, u: 0.14, d: 0.2 },
      { f: 1.05, y: 1.51, w: 0.105, u: 0.1, d: 0.125 },
      { f: 1.23, y: 1.66, w: 0.095, u: 0.095, d: 0.1 },
    ], { chain: ['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 1.68, 1.5], [0, 1.63, 1.95]] });
    const snout = (s) => ({ d2: sstep(0.55, 0.8, s) });
    B.sweep([
      { p: [0, 1.71, 1.2], rx: 0.1, ru: 0.1, rd: 0.11 },
      { p: [0, 1.72, 1.38], rx: 0.112, ru: 0.098, rd: 0.12 },
      { p: [0, 1.7, 1.58], rx: 0.085, ru: 0.09, rd: 0.1 },
      { p: [0, 1.67, 1.76], rx: 0.06, ru: 0.068, rd: 0.07 },
      { p: [0, 1.63, 1.9], rx: 0.033, ru: 0.04, rd: 0.045 },
    ], { k: 0.05, bones: 'head', mat: snout });
    B.sweep([
      { p: [0, 1.585, 1.28], rx: 0.09, ru: 0.04, rd: 0.06 },
      { p: [0, 1.588, 1.5], rx: 0.078, ru: 0.034, rd: 0.054 },
      { p: [0, 1.59, 1.75], rx: 0.048, ru: 0.025, rd: 0.038 },
      { p: [0, 1.594, 1.91], rx: 0.026, ru: 0.017, rd: 0.022 },
    ], { k: 0.035, bones: 'jaw', mat: snout });
    B.cut([0, 1.605, 1.62], [0.16, 0.0065, 0.0065, 0.32, 0.27], { k: 0.006, mouth: true, band: 0.012 });
    for (const s of [1, -1]) {
      B.ell([0.065 * s, 1.79, 1.4], [0.035, 0.02, 0.02, 0.06, 0.05], { k: 0.025, bones: 'head' });
      B.cut([0.028 * s, 1.66, 1.9], [0.012, 0.009, 0.009, 0.018, 0.018], { k: 0.008 });
    }
    B.mouth({ hinge: [0, 1.6, 1.3], tip: [0, 1.61, 1.93], head: 'head', jaw: 'jaw', back: 0.25 });
    B.lens([0, 1.67, 1.58], 0.4, 2.4);
    B.breath({ bone: 'breath', from: 0.5, to: 0.72, frac: 0.4 });
    B.eyes({ pos: [0.074, 1.745, 1.39], r: 0.022, dir: [0.85, 0.12, 0.5], bone: 'head' });
    B.teeth({ bone: 'head', pts: [[0.022, 1.615, 1.9], [0.045, 1.613, 1.72], [0.065, 1.61, 1.5], [0.075, 1.61, 1.36]], n: 13, len: [0.032, 0.022], dir: [0, -1, 0.2], curve: 0.35, vary: true });
    B.teeth({ bone: 'jaw', pts: [[0.02, 1.598, 1.88], [0.04, 1.598, 1.7], [0.058, 1.597, 1.5], [0.066, 1.596, 1.38]], n: 12, len: [0.026, 0.018], dir: [0, 1, 0.15], curve: 0.3, vary: true });
    const P = { hip: [0.17, 1.28, 0.02], knee: [0.19, 0.78, 0.21], ankle: [0.18, 0.32, -0.01], ball: [0.17, 0.05, 0.13], tip: [0.17, 0.02, 0.38] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.15, pts: P,
      shapes: (B2, side, m, bones) => {
        theropodLeg(B2, side, m, bones, { ...P, toes: [[0.17, 0.02, 0.4], [0.22, 0.02, 0.36]], toeR: [1, 0.95], clawL: [1, 0.9] },
          { thigh: [0.25, 0.21, 0.12], knee: 0.085, calf: 0.11, shin: 0.06, ankle: 0.05, mt: 0.046, toe: 0.032, claw: 0.065, kThigh: 0.13 }, { limb: true, rootM: [0.17 * side, 1.28, -0.02] }, { footD2: 1, clawColor: [0.16, 0.15, 0.14] });
        // Sichelkralle an der zweiten Zehe (hochgeklappt)
        B2.sweep([{ p: m([0.13, 0.06, 0.15]), rx: 0.03, ru: 0.03, rd: 0.03 }, { p: m([0.12, 0.1, 0.24]), rx: 0.024, ru: 0.024, rd: 0.024 }], { k: 0.025, bones: bones[3], up: [0, 1, 0], mat: { d2: 1 } });
        B2.horn({ base: m([0.12, 0.105, 0.24]), dir: m([0, 0.45, 1]), len: 0.2, r: 0.026, curve: 0.65, bend: [0, -1, 0], bone: bones[3], mirror: false, color: [0.12, 0.11, 0.1], flat: 0.6, segs: 6 });
      },
    });
    B.limbPair({
      name: 'arm', parent: 'spine2', arm: true,
      pts: { hip: [0.14, 1.22, 0.66], knee: [0.2, 1.04, 0.47], ankle: [0.21, 1.08, 0.76], ball: [0.2, 1.02, 0.9], tip: [0.19, 0.92, 0.99] },
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.13, 1.25, 0.66]), rx: 0.065, ru: 0.07, rd: 0.07 }, { p: m([0.2, 1.04, 0.47]), rx: 0.04, ru: 0.04, rd: 0.04 }], { k: 0.05, bones: bones[0], up: [0, 0, 1] });
        B2.sweep([{ p: m([0.2, 1.04, 0.47]), rx: 0.035, ru: 0.035, rd: 0.035 }, { p: m([0.21, 1.08, 0.76]), rx: 0.024, ru: 0.024, rd: 0.024 }], { k: 0.02, bones: bones[1], up: [0, 1, 0] });
        B2.sweep([{ p: m([0.21, 1.08, 0.76]), rx: 0.022, ru: 0.02, rd: 0.02 }, { p: m([0.2, 1.02, 0.9]), rx: 0.02, ru: 0.016, rd: 0.016 }], { k: 0.012, bones: bones[2], up: [0, 1, 0] });
        for (const [dx, l] of [[-0.012, 0.1], [0.012, 0.13], [0.0, 0.11]]) {
          B2.sweep([{ p: m([0.2 + dx, 1.02, 0.9]), rx: 0.011, ru: 0.011, rd: 0.011 }, { p: m([0.195 + dx, 1.02 - l * 0.6, 0.9 + l * 0.7]), rx: 0.008, ru: 0.008, rd: 0.008 }], { k: 0.008, bones: bones[3], up: [0, 1, 0], mat: { d2: 1 } });
          B2.horn({ base: m([0.195 + dx, 1.02 - l * 0.6, 0.9 + l * 0.7]), dir: m([0, -0.7, 0.4]), len: 0.06, r: 0.009, bone: bones[3], mirror: false, curve: 0.45, bend: m([0, -0.3, -1]), segs: 3, sides: 5, color: [0.12, 0.11, 0.1] });
        }
      },
    });
    B.cards((S) => {
      const D = S.B;
      // Konturfedern über Rücken, Flanken, Hals, Schwanz (nicht an Schnauze/Füßen)
      coat(S, { spacing: 0.085, len: 0.16, width: 0.07, slot: CARD.contour, vmax: 0.78, umax: 0.88, lift: 0.1, down: 0.25, keep: 0.25, seed: 3,
        filter: (v) => v.p[1] > 0.6 && v.mat.d2 < 0.3, lenFn: (v) => 0.12 + 0.1 * sstep(0.88, 0.7, v.u) * sstep(0.2, 0.5, v.u) });
      // Haube/Mähne an Hals und Hinterkopf
      coat(S, { spacing: 0.05, len: 0.1, width: 0.05, slot: CARD.down, vmax: 0.3, umin: 0.8, umax: 0.9, lift: 0.22, down: 0.1, keep: 0.3, seed: 9 });
      // Schwanzfächer
      const tb = ['tail6', 'tail5', 'tail4', 'tail3'].map((n) => D.bi(n));
      for (let i = 0; i < 18; i++) {
        const f = -1.3 - i * 0.095;
        for (const s of [1, -1]) {
          const v = nearestSurf(S, [0.09 * s, 1.26, f]);
          const L = 0.28 + 0.14 * Math.sin((i / 17) * Math.PI * 0.9);
          S.card({ base: [0.02 * s, 1.27 - i * 0.004, f], dir: [0.75 * s, 0.02, -0.65], normal: [0, 1, 0], width: 0.075, length: L, slot: CARD.flight, bw: v.bw, uv: v.uv, lift: 0.05, sag: 0.08, segs: 2, lod: i % 2 ? 0 : undefined, wl: 1.8, tint: [1, 1, 1], ao: 0.8 });
        }
        void tb;
      }
      // Schwungfedern an Unterarm und Hand
      for (const s of [1, -1]) {
        const fa = D.bi('arm2' + (s > 0 ? 'R' : 'L')), hd = D.bi('arm3' + (s > 0 ? 'R' : 'L'));
        for (let i = 0; i < 11; i++) {
          const t = i / 10;
          const base = t < 0.55 ? lerp3([0.2, 1.04, 0.5], [0.21, 1.07, 0.76], t / 0.55) : lerp3([0.21, 1.07, 0.76], [0.2, 1.0, 0.95], (t - 0.55) / 0.45);
          const v = nearestSurf(S, [base[0] * s, base[1], base[2]]);
          S.card({ base: [base[0] * s + 0.015 * s, base[1] - 0.01, base[2]], dir: [0.1 * s, -0.25, -1], normal: [s, 0.2, 0], width: 0.075, length: 0.26 + 0.18 * t, slot: CARD.flight,
            bw: oneBone(t < 0.55 ? fa : hd), uv: [v.uv[0], 0.3], lift: 0.0, sag: -0.05, segs: 2, lod: i % 2 ? 0 : undefined, wl: 1.8, ao: 0.85, tint: [0.85, 0.85, 0.85] });
        }
      }
    });
    B.info.mount = [0, 1.62, 0.25];
    B.info.bite = [0, 1.6, 1.95];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.55, 0.78, ctx, u);
    let dark = dorsal(v, 0.15, 0.15) * 0.55 + (mottle(u, v, ctx, 70) - 0.5) * 0.3;
    // Schwanzbinden
    dark = Math.max(dark, bands(u, v, ctx, 30, 0.42, 0.9, 0.1) * sstep(0.3, 0.12, u) * 0.85);
    if (variant === 1) dark = Math.max(dark, bands(u, v, ctx, 26, 0.3, 0.5, 0.3) * sstep(0.25, 0.4, u) * sstep(0.85, 0.75, u) * 0.6);
    const mask = sstep(0.9, 0.93, u) * sstep(0.48, 0.36, v) * sstep(0.18, 0.3, v) * 0.85; // Augenstreif
    const light = (variant === 2 ? sstep(0.25, 0.1, Math.abs(v - 0.45)) * sstep(0.35, 0.5, u) * sstep(0.8, 0.7, u) * 0.5 : 0) + sstep(0.9, 0.95, u) * sstep(0.55, 0.75, v) * 0.6;
    return [Math.max(dark, mask), bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[28, 0.3, 0.3], [20, 0.18, 0.26], [35, 0.4, 0.33], [210, 0.06, 0.3]]);
    return { base: hsl(rnd, v, [6, 0.05, 0.04]), dark: hsl(rnd, [v[0] - 5, v[1] * 0.9, v[2] * 0.4], [5, 0.04, 0.03]), belly: hsl(rnd, [40, 0.18, 0.64], [6, 0.05, 0.05]),
      light: hsl(rnd, [40, 0.15, 0.78], [6, 0.05, 0.04]), accent: hsl(rnd, [5, 0.5, 0.4]), iris: hsl(rnd, [42, 0.85, 0.48], [8, 0.1, 0.06]), mouth: '#7e3e38' };
  },
  anim: {
    walkSpeed: 3.2, runSpeed: 12.5, walkDuty: 0.62, runDuty: 0.34, minDuty: 0.3, bobWalk: 0.02, bobRun: -0.035,
    runLean: -0.12, runNeck: -0.2, runTail: 0.1, tailSway: 0.05, tailK: 70, tailD: 10, jawOpen: 0.7, nod: 0.04,
    attack: { type: 'bite', duration: 0.75, hitAt: 0.42, lunge: 0.3 }, attack2: { type: 'pounce', duration: 1.0, hitAt: 0.55 },
    eat: { neckP: -0.85, headP: -0.5, pitch: -0.3 }, drink: { neckP: -0.95, headP: -0.55, pitch: -0.32 },
    roar: { neckP: 0.2, headP: 0.2, dur: 1.2 }, sleep: { neckP: -0.3 }, armSwing: 0.06, armBend: 0.2,
  },
  info: { radius: 0.6, canSwim: true, canFly: false, quadruped: false },
};
