// Tyrannosaurus rex (≈12 m). Moderne Rekonstruktion: massiger Rumpf, tiefer Schädel mit Lippen über den Zähnen,
// nach vorn gerichtete Augen, winzige zweifingrige Arme, kräftige Beine, schuppige Haut.
import { theropodLeg, hsl, pick, belly, bands, dorsal, mottle, sstep, lerp } from './common.js';

export default {
  id: 'rex', name: 'Tyrannosaurus',
  budget: [19000, 3000],
  detail: 'schuppen', detScale: 1 / 0.9, bump: 0.75, cavity: 0.55, rough: 0.8,
  pupil: 0.26, slit: 0.15,
  variants: 3,
  build(B, o) {
    const boss = o.boss === 'narbenkoenig';
    // Skelett
    B.bone('pelvis', null, [0, 3.45, 0]);
    const tail = [[-1.0, 3.33], [-2.0, 3.13], [-3.0, 2.93], [-3.95, 2.74], [-4.85, 2.56], [-5.65, 2.42], [-6.3, 2.3]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 3.5, 1.2]);
    B.bone('spine2', 'spine1', [0, 3.42, 2.3]);
    B.bone('neck1', 'spine2', [0, 3.5, 2.95]);
    B.bone('neck2', 'neck1', [0, 3.72, 3.4]);
    B.bone('head', 'neck2', [0, 3.86, 3.88]);
    B.bone('jaw', 'head', [0, 3.42, 4.0]);
    B.bone('breath', 'spine1', [0, 2.95, 1.3]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')];
    B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    // Hauptkörper
    B.axial([
      { f: -6.85, y: 2.22, w: 0.03, u: 0.03, d: 0.03 },
      { f: -6.2, y: 2.31, w: 0.075, u: 0.095, d: 0.1 },
      { f: -5.2, y: 2.49, w: 0.13, u: 0.17, d: 0.21 },
      { f: -4.0, y: 2.74, w: 0.21, u: 0.26, d: 0.34 },
      { f: -2.8, y: 2.99, w: 0.31, u: 0.35, d: 0.5 },
      { f: -1.6, y: 3.24, w: 0.43, u: 0.42, d: 0.66 },
      { f: -0.5, y: 3.42, w: 0.56, u: 0.47, d: 0.82 },
      { f: 0.6, y: 3.5, w: 0.72, u: 0.47, d: 1.06 },
      { f: 1.55, y: 3.45, w: 0.79, u: 0.45, d: 1.22 },
      { f: 2.35, y: 3.36, w: 0.66, u: 0.47, d: 1.02 },
      { f: 2.95, y: 3.46, w: 0.5, u: 0.44, d: 0.76 },
      { f: 3.4, y: 3.7, w: 0.43, u: 0.4, d: 0.56 },
      { f: 3.85, y: 3.88, w: 0.4, u: 0.36, d: 0.44 },
    ], { chain: ['tail7', 'tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 3.8, 4.6], [0, 3.72, 5.3]] });
    // Schädel (oben) entlang der Kopfachse
    B.sweep([
      { p: [0, 3.92, 3.82], rx: 0.4, ru: 0.34, rd: 0.42 },
      { p: [0, 3.92, 4.12], rx: 0.45, ru: 0.34, rd: 0.44 },
      { p: [0, 3.88, 4.5], rx: 0.36, ru: 0.31, rd: 0.4 },
      { p: [0, 3.82, 4.85], rx: 0.27, ru: 0.27, rd: 0.33 },
      { p: [0, 3.76, 5.14], rx: 0.19, ru: 0.22, rd: 0.27 },
      { p: [0, 3.71, 5.3], rx: 0.11, ru: 0.13, rd: 0.17 },
    ], { k: 0.16, bones: 'head', cap1: 0.7 });
    // Unterkiefer
    B.sweep([
      { p: [0, 3.33, 3.88], rx: 0.36, ru: 0.17, rd: 0.24 },
      { p: [0, 3.35, 4.3], rx: 0.37, ru: 0.16, rd: 0.25 },
      { p: [0, 3.39, 4.7], rx: 0.3, ru: 0.13, rd: 0.2 },
      { p: [0, 3.43, 5.05], rx: 0.21, ru: 0.1, rd: 0.15 },
      { p: [0, 3.46, 5.24], rx: 0.13, ru: 0.07, rd: 0.1 },
    ], { k: 0.12, bones: 'jaw', cap1: 0.7 });
    // Mundspalte
    B.cut([0, 3.5, 4.8], [0.5, 0.017, 0.017, 0.62, 0.6], { k: 0.02, mouth: true, band: 0.03 });
    B.lens([0, 3.72, 4.55], 0.85, 2.6);
    // Wangen / Jochbogen, Brauenwulst, Tränenbein-Höcker
    for (const s of [1, -1]) {
      B.ell([0.36 * s, 3.66, 4.02], [0.11, 0.16, 0.16, 0.22, 0.2], { k: 0.1, bones: 'head' });
      B.ell([0.27 * s, 4.18, 4.28], [0.07, 0.05, 0.05, 0.12, 0.1], { k: 0.07, bones: 'head' });
      B.ell([0.22 * s, 4.15, 4.55], [0.06, 0.05, 0.05, 0.13, 0.1], { k: 0.08, bones: 'head' });
      B.cut([0.1 * s, 3.83, 5.14], [0.035, 0.028, 0.028, 0.06, 0.06], { k: 0.03 });
      // Halsmuskeln zum Hinterkopf
      B.sweep([{ p: [0.24 * s, 3.75, 2.9], rx: 0.2, ru: 0.22, rd: 0.24 }, { p: [0.26 * s, 3.9, 3.7], rx: 0.18, ru: 0.2, rd: 0.22 }], { k: 0.2, bones: [['neck2', 1]] });
    }
    B.mouth({ hinge: [0, 3.44, 3.95], tip: [0, 3.5, 5.3], head: 'head', jaw: 'jaw', back: 0.3 });
    B.breath({ bone: 'breath', from: 0.55, to: 0.8, frac: 0.4 });
    B.important([0, 3.8, 4.6], 1.0, 4);
    B.important([0.45, 0.2, 0.5], 0.6, 2.5);
    B.important([-0.45, 0.2, 0.5], 0.6, 2.5);
    // Augen
    B.eyes({ pos: [0.31, 3.98, 4.27], r: 0.058, dir: [0.75, 0.12, 0.65], bone: 'head' });
    // Zähne (unter Lippen versteckt, beim Öffnen sichtbar)
    const broken = boss ? (i, side) => i === 2 && side > 0 : null;
    B.teeth({ bone: 'head', pts: [[0.1, 3.52, 5.15], [0.17, 3.51, 4.9], [0.22, 3.5, 4.55], [0.25, 3.5, 4.25]], n: 12, len: [0.1, 0.055], dir: [0, -1, 0.15], bend: [0, 0, -1], curve: 0.3, vary: true, skip: broken });
    B.teeth({ bone: 'jaw', pts: [[0.085, 3.485, 5.1], [0.15, 3.485, 4.85], [0.2, 3.48, 4.5], [0.23, 3.475, 4.25]], n: 11, len: [0.075, 0.045], dir: [0, 1, 0.1], bend: [0, 0, -1], curve: 0.25, vary: true });
    if (boss) B.horn({ base: [0.2, 3.48, 4.9], dir: [0, -1, 0.1], len: 0.04, r: 0.03, bone: 'head', mirror: false, color: [0.75, 0.7, 0.58] });
    // Beine
    const uvL = (side) => ({ limb: true, rootM: [0.5 * side, 3.25, -0.05] });
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.12,
      pts: { hip: [0.5, 3.25, 0.05], knee: [0.56, 1.95, 0.42], ankle: [0.5, 0.82, -0.13], ball: [0.46, 0.17, 0.25], tip: [0.46, 0.06, 0.82] },
      shapes: (B2, side, m, bones) => {
        theropodLeg(B2, side, m, bones, {
          hip: [0.5, 3.25, 0.05], knee: [0.56, 1.95, 0.42], ankle: [0.5, 0.82, -0.13], ball: [0.46, 0.17, 0.25],
          toes: [[0.46, 0.07, 0.85], [0.31, 0.07, 0.66], [0.62, 0.07, 0.68]], toeR: [1, 0.9, 0.9], clawL: [1, 0.9, 0.9],
        }, { thigh: [0.58, 0.5, 0.31], knee: 0.22, calf: 0.3, shin: 0.17, ankle: 0.13, mt: 0.13, toe: 0.09, claw: 0.17, kThigh: 0.38 }, uvL(side));
        // Schwanz-Oberschenkel-Muskel (Caudofemoralis)
        B2.ell(m([0.33, 3.05, -0.7]), [0.3, 0.36, 0.4, 0.5, 0.8], { k: 0.25, bones: [[bones[0], 0.6], ['pelvis', 0.4]] });
      },
    });
    // Ärmchen
    B.limbPair({
      name: 'arm', parent: 'spine2', arm: true,
      pts: { hip: [0.42, 2.92, 2.42], knee: [0.5, 2.62, 2.58], ankle: [0.52, 2.6, 2.9], ball: [0.5, 2.55, 3.0], tip: [0.49, 2.42, 3.12] },
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.38, 3.0, 2.38]), rx: 0.13, ru: 0.14, rd: 0.14 }, { p: m([0.5, 2.62, 2.58]), rx: 0.08, ru: 0.08, rd: 0.08 }], { k: 0.12, bones: bones[0], up: [0, 0, 1] });
        B2.sweep([{ p: m([0.5, 2.62, 2.58]), rx: 0.075, ru: 0.075, rd: 0.075 }, { p: m([0.52, 2.6, 2.9]), rx: 0.055, ru: 0.055, rd: 0.055 }], { k: 0.04, bones: bones[1], up: [0, 1, 0] });
        B2.sweep([{ p: m([0.52, 2.6, 2.9]), rx: 0.055, ru: 0.045, rd: 0.045 }, { p: m([0.5, 2.55, 3.0]), rx: 0.05, ru: 0.04, rd: 0.04 }], { k: 0.03, bones: bones[2], up: [0, 1, 0] });
        for (const dx of [-0.025, 0.025]) {
          B2.sweep([{ p: m([0.5 + dx, 2.55, 3.0]), rx: 0.025, ru: 0.025, rd: 0.025 }, { p: m([0.49 + dx, 2.44, 3.1]), rx: 0.018, ru: 0.018, rd: 0.018 }], { k: 0.015, bones: bones[3], up: [0, 1, 0] });
          B2.horn({ base: m([0.49 + dx, 2.45, 3.09]), dir: m([0, -0.6, 0.4]), len: 0.07, r: 0.016, bone: bones[3], mirror: false, curve: 0.3, bend: m([0, -0.3, -1]), segs: 3, sides: 5 });
        }
      },
    });
    // Rückenhöcker (kleine Schuppenreihe)
    B.info.mount = [0, 4.02, 1.0];
    B.info.bite = [0, 3.5, 5.3];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.8, ctx, u);
    let dark = dorsal(v, 0.16, 0.16) * 0.55;
    if (variant === 0) dark = Math.max(dark, bands(u, v, ctx, 22, 0.3, 0.55, 0.25) * 0.65 * sstep(0.08, 0.25, u) * sstep(0.95, 0.85, u));
    if (variant === 1) dark = Math.max(dark, (ctx.fb(u * 40, v * 8, 4) > 0.15 ? 0.55 : 0) * sstep(0.68, 0.45, v));
    if (variant === 2) dark = Math.max(dark, bands(u, v, ctx, 14, 0.22, 0.5, 0.45) * 0.5);
    const m = mottle(u, v, ctx, 60);
    dark = Math.min(1, dark + (m - 0.5) * 0.35);
    // dunkle Schnauzenoberseite, helle Kehle
    const face = sstep(0.92, 0.96, u) * sstep(0.35, 0.1, v) * 0.5;
    const light = sstep(0.86, 0.9, u) * sstep(0.55, 0.85, v) * 0.5 + (ctx.noise2(u * 140, v * 30) > 0.55 ? 0.25 : 0) * sstep(0.7, 0.4, v);
    const scar = ctx.scars ? ctx.scars(u, v) : 0;
    return [Math.max(dark, face), bel, light, scar];
  },
  palette(rnd, o) {
    if (o.boss === 'narbenkoenig') {
      return { base: hsl(rnd, [22, 0.14, 0.2]), dark: hsl(rnd, [15, 0.12, 0.09]), belly: hsl(rnd, [30, 0.12, 0.32]), light: hsl(rnd, [25, 0.1, 0.36]),
        accent: hsl(rnd, [8, 0.45, 0.28]), iris: '#ff7a1a', mouth: '#5a2420', scar: '#9a6f62', scars: 1, eyeGlow: 0.6 };
    }
    const v = pick(rnd, [[28, 0.32, 0.3], [35, 0.22, 0.3], [18, 0.35, 0.28], [80, 0.12, 0.28]]);
    return {
      base: hsl(rnd, v, [6, 0.05, 0.04]), dark: hsl(rnd, [v[0] - 6, v[1] * 0.9, v[2] * 0.45], [5, 0.04, 0.03]),
      belly: hsl(rnd, [v[0] + 8, v[1] * 0.6, Math.min(0.62, v[2] * 1.75)], [5, 0.05, 0.04]), light: hsl(rnd, [40, 0.2, 0.55], [8, 0.05, 0.05]),
      accent: hsl(rnd, [10, 0.4, 0.35]), iris: hsl(rnd, [38, 0.8, 0.45], [8, 0.1, 0.08]), mouth: '#7b3a33',
    };
  },
  anim: {
    walkSpeed: 3.4, runSpeed: 9.8, walkDuty: 0.68, runDuty: 0.45, minDuty: 0.42, bobWalk: 0.02, bobRun: -0.025,
    runLean: -0.06, runNeck: -0.12, runTail: 0.05, tailSway: 0.06, tailK: 30, tailD: 7, jawOpen: 0.75, nod: 0.03,
    attack: { type: 'bite', duration: 1.1, hitAt: 0.55, lunge: 0.22 },
    attack2: { type: 'tail', duration: 1.3, hitAt: 0.5 },
    eat: { neckP: -0.75, headP: -0.55, pitch: -0.18 }, drink: { neckP: -0.8, headP: -0.6, pitch: -0.22 },
    roar: { neckP: 0.15, headP: 0.25, dur: 2.0 },
    sleep: { neckP: -0.2, headP: 0.0 },
    armSwing: 0.05, armBend: 0.6,
  },
  info: { radius: 1.6, canSwim: false, canFly: false, quadruped: false },
};
