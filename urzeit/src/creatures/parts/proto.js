// Protoceratops (≈2 m): kleiner, gedrungener Ceratopsier ohne lange Hörner. Schwerer Papageienschnabel,
// breiter knöcherner Nackenschild, kleiner Nasenhöcker, Jochbein-Fortsätze, kurzer, seitlich hoher Schwanz,
// sandfarbene Haut mit dunkleren Flecken und Binden.
import { columnLeg, nails, hsl, pick, belly, bands, dorsal, mottle, sstep, spots } from './common.js';

export default {
  id: 'proto', name: 'Protoceratops',
  budget: [9000, 2200],
  detail: 'schuppen', detScale: 1 / 0.12, bump: 0.7, cavity: 0.5, rough: 0.8, pupil: 0.32,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 0.62, 0]);
    B.bone('tail1', 'pelvis', [0, 0.6, -0.3]);
    B.bone('tail2', 'tail1', [0, 0.55, -0.55]);
    B.bone('tail3', 'tail2', [0, 0.49, -0.78]);
    B.bone('spine1', 'pelvis', [0, 0.63, 0.3]);
    B.bone('spine2', 'spine1', [0, 0.56, 0.55]);
    B.bone('neck1', 'spine2', [0, 0.52, 0.7]);
    B.bone('head', 'neck1', [0, 0.56, 0.8]);
    B.bone('jaw', 'head', [0, 0.45, 0.9]);
    B.bone('breath', 'spine1', [0, 0.45, 0.32]);
    B.roles.neck = [B.bi('neck1')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial([
      { f: -0.97, y: 0.44, w: 0.012, u: 0.015, d: 0.015 },
      { f: -0.8, y: 0.48, w: 0.03, u: 0.065, d: 0.05 },
      { f: -0.55, y: 0.54, w: 0.06, u: 0.105, d: 0.09 },
      { f: -0.3, y: 0.6, w: 0.12, u: 0.14, d: 0.14 },
      { f: 0.0, y: 0.63, w: 0.2, u: 0.17, d: 0.22 },
      { f: 0.3, y: 0.62, w: 0.22, u: 0.16, d: 0.24 },
      { f: 0.52, y: 0.56, w: 0.17, u: 0.13, d: 0.18 },
      { f: 0.68, y: 0.52, w: 0.11, u: 0.1, d: 0.11 },
      { f: 0.8, y: 0.56, w: 0.11, u: 0.1, d: 0.11 },
    ], { chain: ['tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'head'], ext: [[0, 0.5, 0.95], [0, 0.42, 1.05]] });
    const beak = (k0, k1) => (s) => { const k = sstep(k0, k1, s); return { ker: k, c: [1 - 0.8 * k, 1 - 0.82 * k, 1 - 0.85 * k] }; };
    B.sweep([
      { p: [0, 0.6, 0.79], rx: 0.1, ru: 0.08, rd: 0.1 },
      { p: [0, 0.58, 0.91], rx: 0.08, ru: 0.08, rd: 0.11 },
      { p: [0, 0.51, 0.995], rx: 0.045, ru: 0.06, rd: 0.07 },
      { p: [0, 0.44, 1.04], rx: 0.024, ru: 0.03, rd: 0.03 },
      { p: [0, 0.405, 1.045], rx: 0.01, ru: 0.012, rd: 0.012 },
    ], { k: 0.03, bones: 'head', mat: beak(0.62, 0.78), cap1: 0.6 });
    B.ell([0, 0.645, 0.955], [0.022, 0.03, 0.02, 0.03, 0.04], { k: 0.02, bones: 'head' });
    B.sweep([
      { p: [0, 0.46, 0.86], rx: 0.08, ru: 0.04, rd: 0.06 },
      { p: [0, 0.425, 0.97], rx: 0.04, ru: 0.035, rd: 0.04 },
      { p: [0, 0.405, 1.025], rx: 0.015, ru: 0.015, rd: 0.015 },
    ], { k: 0.025, bones: 'jaw', mat: beak(0.55, 0.8) });
    B.cut([0, 0.462, 0.96], [0.06, 0.004, 0.004, 0.08, 0.08], { k: 0.004, mouth: true, band: 0.008 });
    B.mouth({ hinge: [0, 0.47, 0.84], tip: [0, 0.43, 1.04], head: 'head', jaw: 'jaw', back: 0.3 });
    // Nackenschild
    const Yl = Math.hypot(0.55, 0.85), Yn = [0, 0.55 / Yl, -0.85 / Yl];
    const fc = [0, 0.64 + Yn[1] * 0.15, 0.77 + Yn[2] * 0.15];
    B.ell(fc, [0.23, 0.16, 0.15, 0.024, 0.024], { k: 0.035, bones: 'head', axes: { x: [1, 0, 0], y: Yn }, mat: { acc: 0.3 } });
    B.ell([0, fc[1] - 0.04, fc[2] + 0.02], [0.12, 0.12, 0.12, 0.035, 0.035], { k: 0.03, bones: 'head', axes: { x: [1, 0, 0], y: Yn } });
    for (const s of [1, -1]) {
      B.horn({ base: [0.095 * s, 0.47, 0.86], dir: [0.8 * s, -0.55, 0.1], len: 0.045, r: 0.02, bone: 'head', mirror: false, color: [0.3, 0.26, 0.21], ker: 0.6, flat: 0.6, segs: 2, sides: 5 });
      B.cut([0.025 * s, 0.53, 1.0], [0.012, 0.012, 0.012, 0.018, 0.018], { k: 0.01 });
    }
    B.eyes({ pos: [0.072, 0.605, 0.885], r: 0.017, dir: [0.9, 0.15, 0.35], bone: 'head' });
    B.lens([0, 0.58, 0.9], 0.26, 2.0);
    B.important([0, 0.55, 0.92], 0.25, 3);
    B.breath({ bone: 'breath', from: 0.4, to: 0.72, frac: 0.35 });
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f], dv: -0.22 }); // Innenseite nicht in den hellen Bauchbereich
    const hindP = { hip: [0.15, 0.56, 0.02], knee: [0.17, 0.33, 0.09], ankle: [0.16, 0.12, -0.03], contact: [0.16, 0.02, 0.02] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'column', lift: 0.15, pts: hindP,
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, hindP, { top: 0.15, upper: 0.1, knee: 0.058, lower: 0.058, ankle: 0.042, foot: 0.055, kTop: 0.085 }, uvL(0.15, 0.56, 0)(side), { footF: 0.03 });
        nails(B2, side, m, bones[2], [0.16, 0.02, 0.09], 4, 0.07, 0.016, 0.035);
      },
    });
    const frontP = { hip: [0.14, 0.46, 0.55], knee: [0.2, 0.28, 0.5], ankle: [0.18, 0.1, 0.57], contact: [0.18, 0.02, 0.6] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.15, pts: frontP, pole: [0.4, 0, -1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.1, upper: 0.065, knee: 0.045, lower: 0.042, ankle: 0.032, foot: 0.042, kTop: 0.06 }, uvL(0.14, 0.46, 0.55)(side), { front: true, footF: 0.02 });
        nails(B2, side, m, bones[2], [0.18, 0.02, 0.645], 4, 0.06, 0.013, 0.028);
      },
    });
    B.info.mount = [0, 0.8, 0.15];
    B.info.bite = [0, 0.41, 1.05];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.8, ctx, u);
    let dark = dorsal(v, 0.18, 0.15) * 0.45;
    if (variant === 0) dark = Math.max(dark, bands(u, v, ctx, 14, 0.25, 0.6, 0.35) * 0.55);
    if (variant === 1) dark = Math.max(dark, spots(u, v, ctx, 18, 0.32, 0.65, 1.3) * 0.6);
    if (variant === 2) dark = Math.max(dark, bands(u, v, ctx, 9, 0.2, 0.5, 0.5) * 0.45, spots(u, v, ctx, 26, 0.4, 0.6) * 0.4);
    dark = Math.min(1, dark + (mottle(u, v, ctx, 60) - 0.5) * 0.35);
    const light = sstep(0.55, 0.8, v) * 0.2;
    return [dark, bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[38, 0.35, 0.5], [30, 0.4, 0.44], [45, 0.3, 0.52]]);
    return { base: hsl(rnd, v, [5, 0.05, 0.04]), dark: hsl(rnd, [v[0] - 10, v[1] * 0.9, v[2] * 0.5], [5, 0.04, 0.03]), belly: hsl(rnd, [45, 0.25, 0.7], [5, 0.05, 0.04]),
      light: hsl(rnd, [45, 0.3, 0.72]), accent: hsl(rnd, pick(rnd, [[12, 0.55, 0.4], [25, 0.6, 0.42], [345, 0.4, 0.38]])), iris: hsl(rnd, [35, 0.6, 0.3], [8, 0.1, 0.05]), mouth: '#7d4a40' };
  },
  anim: {
    walkSpeed: 1.8, runSpeed: 5.5, walkDuty: 0.66, runDuty: 0.4, minDuty: 0.36, trot: true, bobWalk: 0.018, bobRun: 0.025, strideMul: 1.0,
    runLean: 0, runNeck: -0.06, runTail: 0.04, tailSway: 0.08, tailK: 60, tailD: 9, jawOpen: 0.5, nod: 0.04, headStab: 0.4,
    attack: { type: 'bite', duration: 0.7, hitAt: 0.42, lunge: 0.2 }, attack2: null,
    eat: { neckP: -0.45, headP: -0.5, pitch: -0.08 }, drink: { neckP: -0.5, headP: -0.55, pitch: -0.1 },
    roar: { neckP: 0.15, headP: 0.25, dur: 1.0 }, sleep: { neckP: -0.15, headP: -0.2, drop: 0.3 },
  },
  info: { radius: 0.4, canSwim: false, canFly: false, quadruped: true },
};
