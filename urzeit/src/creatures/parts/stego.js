// Stegosaurus (≈8 m): kleiner, tief getragener Kopf mit Hornschnabel, hoch gewölbter Rücken über langen Hinterbeinen,
// zwei versetzte Reihen großer Knochenplatten und vier Schwanzstacheln (Thagomizer).
import { columnLeg, nails, hsl, pick, belly, dorsal, mottle, sstep, spots, axialAt, plateGeo } from './common.js';

const AX = [
  { f: -4.5, y: 1.62, w: 0.04, u: 0.04, d: 0.04 },
  { f: -3.8, y: 1.8, w: 0.1, u: 0.12, d: 0.13 },
  { f: -2.8, y: 2.08, w: 0.2, u: 0.22, d: 0.27 },
  { f: -1.6, y: 2.36, w: 0.37, u: 0.33, d: 0.52 },
  { f: -0.5, y: 2.5, w: 0.62, u: 0.42, d: 0.78 },
  { f: 0.5, y: 2.36, w: 0.74, u: 0.42, d: 0.88 },
  { f: 1.3, y: 2.05, w: 0.66, u: 0.37, d: 0.76 },
  { f: 1.9, y: 1.72, w: 0.44, u: 0.29, d: 0.54 },
  { f: 2.4, y: 1.44, w: 0.22, u: 0.2, d: 0.27 },
  { f: 2.8, y: 1.2, w: 0.15, u: 0.15, d: 0.17 },
  { f: 3.12, y: 1.06, w: 0.13, u: 0.12, d: 0.13 },
];

export default {
  id: 'stego', name: 'Stegosaurus',
  budget: [12000, 3000],
  detail: 'schuppen_grob', detScale: 1 / 0.5, bump: 0.75, cavity: 0.5, rough: 0.8, pupil: 0.3,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 2.45, 0]);
    const tail = [[-0.9, 2.32], [-1.8, 2.15], [-2.6, 1.98], [-3.3, 1.84], [-3.95, 1.7]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 2.3, 1.0]);
    B.bone('spine2', 'spine1', [0, 1.78, 1.85]);
    B.bone('neck1', 'spine2', [0, 1.45, 2.4]);
    B.bone('neck2', 'neck1', [0, 1.22, 2.8]);
    B.bone('head', 'neck2', [0, 1.06, 3.12]);
    B.bone('jaw', 'head', [0, 0.95, 3.22]);
    B.bone('breath', 'spine1', [0, 1.75, 1.0]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 0.98, 3.45], [0, 0.93, 3.62]] });
    const beak = (k0, k1) => (s) => { const k = sstep(k0, k1, s); return { ker: k, c: [1 - 0.88 * k, 1 - 0.9 * k, 1 - 0.92 * k] }; };
    B.sweep([
      { p: [0, 1.1, 3.1], rx: 0.12, ru: 0.11, rd: 0.12 },
      { p: [0, 1.07, 3.32], rx: 0.105, ru: 0.09, rd: 0.12 },
      { p: [0, 0.99, 3.52], rx: 0.065, ru: 0.065, rd: 0.08 },
      { p: [0, 0.94, 3.64], rx: 0.03, ru: 0.035, rd: 0.04 },
    ], { k: 0.05, bones: 'head', mat: beak(0.7, 0.88) });
    B.sweep([
      { p: [0, 0.94, 3.18], rx: 0.09, ru: 0.05, rd: 0.07 },
      { p: [0, 0.9, 3.46], rx: 0.06, ru: 0.04, rd: 0.05 },
      { p: [0, 0.9, 3.6], rx: 0.03, ru: 0.025, rd: 0.03 },
    ], { k: 0.04, bones: 'jaw', mat: beak(0.65, 0.88) });
    B.cut([0, 0.94, 3.48], [0.13, 0.008, 0.008, 0.18, 0.16], { k: 0.008, mouth: true, band: 0.014 });
    B.mouth({ hinge: [0, 0.97, 3.2], tip: [0, 0.94, 3.63], head: 'head', jaw: 'jaw', back: 0.3 });
    B.eyes({ pos: [0.095, 1.13, 3.3], r: 0.026, dir: [0.9, 0.15, 0.3], bone: 'head' });
    B.lens([0, 1.05, 3.38], 0.38, 2.4);
    B.breath({ bone: 'breath', from: 0.4, to: 0.72, frac: 0.35 });
    // Platten: zwei versetzte Reihen
    const N = 17;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const f = 2.55 - t * 5.9;
      const a = axialAt(AX, f);
      const size = Math.sin(Math.PI * Math.pow(t, 0.85)) * 0.85 + 0.15;
      const H = 0.18 + 0.72 * size, L = 0.25 + 0.55 * size;
      const s = i % 2 ? 1 : -1;
      const x = 0.07 * s;
      const top = a.y + a.u * 0.92;
      for (const lod of [0, 1]) {
        const g = plateGeo([x, top - 0.06, f], [0.12 * s, 1, 0], [0, 0, 1], L, H, 0.035 + 0.02 * size, { lean: 0.18, segs: lod ? 8 : 16, rings: lod ? 1 : 3 });
        B.part(g, { bones: 'surface', mat: { acc: 0.25 + 0.2 * size }, lod });
      }
    }
    // Thagomizer
    for (const [f, len, ang] of [[-3.55, 0.75, 0.55], [-3.95, 0.68, 0.4]]) {
      const a = axialAt(AX, f);
      B.horn({ base: [0.06, a.y + a.u * 0.6, f], dir: [0.75, 0.42 + ang * 0.2, -0.55], len, r: 0.065, bone: f < -3.7 ? 'tail5' : 'tail4', curve: 0.15, bend: [0, 1, 0], segs: 4, sides: 7, color: [0.3, 0.27, 0.22] });
    }
    // Kehlknöchelchen
    for (let i = 0; i < 6; i++) B.ell([((i % 2) - 0.5) * 0.08, 1.12 - i * 0.03, 2.95 - i * 0.12], [0.04, 0.03, 0.03, 0.04, 0.04], { k: 0.03, bones: i < 3 ? 'neck2' : 'neck1' });
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.46, 2.2, 0.05], knee: [0.52, 1.28, 0.3], ankle: [0.5, 0.42, 0.0], contact: [0.5, 0.05, 0.12] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'column', lift: 0.12, pts: hindP,
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, hindP, { top: 0.528, upper: 0.324, knee: 0.204, lower: 0.192, ankle: 0.144, foot: 0.204, kTop: 0.336  }, uvL(0.46, 2.2, 0)(side), { footF: 0.04 });
        nails(B2, side, m, bones[2], [0.5, 0.06, 0.27], 3, 0.18, 0.05, 0.09);
      },
    });
    const frontP = { hip: [0.46, 1.5, 1.85], knee: [0.56, 0.95, 1.7], ankle: [0.5, 0.33, 1.9], contact: [0.5, 0.05, 1.96] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.12, pts: frontP, pole: [0.3, 0, -1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.36, upper: 0.216, knee: 0.156, lower: 0.144, ankle: 0.12, foot: 0.156, kTop: 0.24  }, uvL(0.46, 1.5, 1.85)(side), { front: true, footF: 0.03 });
        nails(B2, side, m, bones[2], [0.5, 0.06, 2.08], 4, 0.16, 0.038, 0.07);
      },
    });
    B.info.mount = [0, 2.95, -0.1];
    B.info.bite = [0, 0.93, 3.66];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.62, 0.82, ctx, u);
    let dark = dorsal(v, 0.22, 0.14) * 0.55;
    if (variant === 1) dark = Math.max(dark, spots(u, v, ctx, 16, 0.32, 0.65, 1.4) * 0.5);
    dark = Math.min(1, dark + (mottle(u, v, ctx, 50) - 0.5) * 0.35);
    let light = 0;
    if (variant !== 1) light = sstep(0.05, 0.0, Math.abs(v - 0.5 - 0.04 * ctx.fb(u * 18, 2))) * sstep(0.1, 0.25, u) * sstep(0.85, 0.75, u) * 0.6;
    return [dark, bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[95, 0.16, 0.3], [35, 0.22, 0.32], [60, 0.18, 0.3]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 10, v[1], v[2] * 0.5], [5, 0.04, 0.03]), belly: hsl(rnd, [45, 0.18, 0.58], [6, 0.05, 0.05]),
      light: hsl(rnd, [48, 0.25, 0.62]), accent: hsl(rnd, pick(rnd, [[6, 0.55, 0.38], [25, 0.6, 0.42], [350, 0.4, 0.33]])), iris: hsl(rnd, [40, 0.55, 0.3], [8, 0.1, 0.05]), mouth: '#7a4a40' };
  },
  anim: {
    walkSpeed: 2.2, runSpeed: 6.2, walkDuty: 0.7, runDuty: 0.48, minDuty: 0.42, trot: true, bobWalk: 0.012, bobRun: 0.018,
    runLean: 0, runNeck: -0.05, runTail: 0.05, tailSway: 0.07, tailK: 40, tailD: 8, jawOpen: 0.4, nod: 0.04, headStab: 0.3,
    attack: { type: 'tail', duration: 1.2, hitAt: 0.5 }, attack2: null,
    eat: { neckP: -0.25, headP: -0.35, pitch: -0.02 }, drink: { neckP: -0.35, headP: -0.4, pitch: -0.05 },
    roar: { neckP: 0.25, headP: 0.25, dur: 1.2 }, sleep: { neckP: -0.1, headP: -0.1, drop: 1.25 },
  },
  info: { radius: 1.1, canSwim: false, canFly: false, quadruped: true },
};
