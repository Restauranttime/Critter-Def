// Ankylosaurus (≈7 m): flacher, sehr breiter Panzerrumpf aus Knochenplatten (Osteodermen), Seitenstacheln,
// breiter Schädel mit Hornfortsätzen, kurze stämmige Beine und ein steifer Schwanz mit großer Knochenkeule.
import { columnLeg, nails, hsl, pick, belly, dorsal, mottle, sstep, axialAt } from './common.js';

const AX = [
  { f: -3.45, y: 1.0, w: 0.07, u: 0.06, d: 0.06 },
  { f: -2.8, y: 1.1, w: 0.14, u: 0.13, d: 0.14 },
  { f: -1.8, y: 1.3, w: 0.32, u: 0.26, d: 0.32 },
  { f: -0.8, y: 1.5, w: 0.75, u: 0.42, d: 0.6 },
  { f: 0.3, y: 1.6, w: 1.15, u: 0.5, d: 0.76 },
  { f: 1.3, y: 1.5, w: 1.05, u: 0.46, d: 0.7 },
  { f: 1.9, y: 1.36, w: 0.74, u: 0.38, d: 0.54 },
  { f: 2.35, y: 1.22, w: 0.46, u: 0.3, d: 0.4 },
  { f: 2.62, y: 1.18, w: 0.44, u: 0.32, d: 0.38 },
];

export default {
  id: 'anky', name: 'Ankylosaurus',
  budget: [12000, 3000],
  detail: 'panzer', detScale: 1 / 0.45, bump: 0.9, cavity: 0.6, rough: 0.82, pupil: 0.3,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 1.55, 0]);
    const tail = [[-0.8, 1.45], [-1.6, 1.3], [-2.35, 1.16], [-3.0, 1.06]];
    let prev = 'pelvis';
    tail.forEach(([f, y], i) => { B.bone('tail' + (i + 1), prev, [0, y, f]); prev = 'tail' + (i + 1); });
    B.bone('spine1', 'pelvis', [0, 1.58, 1.0]);
    B.bone('spine2', 'spine1', [0, 1.4, 1.8]);
    B.bone('neck1', 'spine2', [0, 1.24, 2.3]);
    B.bone('head', 'neck1', [0, 1.2, 2.6]);
    B.bone('jaw', 'head', [0, 0.97, 2.78]);
    B.bone('breath', 'spine1', [0, 1.05, 0.9]);
    B.roles.neck = [B.bi('neck1')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail4', 'tail3', 'tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'head'], ext: [[0, 1.12, 3.0], [0, 1.02, 3.3]] });
    const beak = (k0, k1) => (s) => { const k = sstep(k0, k1, s); return { ker: k, c: [1 - 0.88 * k, 1 - 0.9 * k, 1 - 0.92 * k] }; };
    B.sweep([
      { p: [0, 1.26, 2.62], rx: 0.42, ru: 0.24, rd: 0.3 },
      { p: [0, 1.22, 2.96], rx: 0.34, ru: 0.21, rd: 0.27 },
      { p: [0, 1.1, 3.24], rx: 0.2, ru: 0.13, rd: 0.16 },
      { p: [0, 1.02, 3.34], rx: 0.13, ru: 0.08, rd: 0.09 },
    ], { k: 0.08, bones: 'head', mat: beak(0.72, 0.92) });
    B.sweep([
      { p: [0, 0.97, 2.76], rx: 0.3, ru: 0.1, rd: 0.12 },
      { p: [0, 0.94, 3.12], rx: 0.18, ru: 0.08, rd: 0.09 },
      { p: [0, 0.95, 3.28], rx: 0.1, ru: 0.05, rd: 0.06 },
    ], { k: 0.06, bones: 'jaw', mat: beak(0.6, 0.9) });
    B.cut([0, 1.0, 3.1], [0.22, 0.012, 0.012, 0.24, 0.22], { k: 0.012, mouth: true, band: 0.02 });
    B.mouth({ hinge: [0, 1.02, 2.75], tip: [0, 1.0, 3.33], head: 'head', jaw: 'jaw', back: 0.3 });
    B.eyes({ pos: [0.3, 1.27, 2.86], r: 0.036, dir: [0.9, 0.15, 0.35], bone: 'head' });
    B.lens([0, 1.15, 2.95], 0.6, 2.0);
    B.breath({ bone: 'breath', from: 0.4, to: 0.72, frac: 0.3 });
    // Hörner am Schädel
    B.horn({ base: [0.38, 1.38, 2.55], dir: [0.6, 0.35, -0.7], len: 0.26, r: 0.09, bone: 'head', color: [0.22, 0.19, 0.16], ker: 0.7, flat: 0.7 });
    B.horn({ base: [0.38, 1.0, 2.68], dir: [0.6, -0.55, -0.4], len: 0.22, r: 0.08, bone: 'head', color: [0.22, 0.19, 0.16], ker: 0.7, flat: 0.7 });
    // Osteodermen: Querreihen auf dem Rücken
    const rows = [];
    for (let f = 2.15; f > -2.9; f -= 0.42) rows.push(f);
    rows.forEach((f, ri) => {
      const a = axialAt(AX, f);
      const n = Math.max(2, Math.round(a.w * 4.2));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5 + (ri % 2) * 0.5) / (n + 0.5);
        const ang = t * Math.PI * 0.46;
        for (const s of [1, -1]) {
          const x = Math.sin(ang) * a.w * 0.97 * s, y = a.y + Math.cos(ang) * a.u * 0.97;
          const r = Math.min(0.16, 0.05 + a.w * 0.1);
          B.ell([x, y, f], [r, r * 0.55, r * 0.3, r * 0.9, r * 0.9], { k: 0.03, axes: { x: [Math.cos(ang) * s, -Math.sin(ang), 0], y: [Math.sin(ang) * s, Math.cos(ang), 0] } });
        }
      }
      // Seitenstacheln
      if (f > -2.0 && f < 2.0 && a.w > 0.5) {
        for (const s of [1, -1]) B.horn({ base: [a.w * 0.92 * s, a.y - a.d * 0.15, f], dir: [s, -0.1, -0.35], len: 0.24, r: 0.08, bone: f > 0.9 ? 'spine1' : 'pelvis', mirror: false, color: [0.2, 0.18, 0.15], ker: 0.5, flat: 0.35, segs: 2, sides: 5 });
      }
    });
    // Nackenringe
    for (const f of [2.25, 2.48]) for (const s of [1, -1]) B.ell([0.22 * s, 1.5, f], [0.12, 0.08, 0.05, 0.1, 0.1], { k: 0.03, bones: 'neck1' });
    // Schwanzkeule
    B.ell([0, 1.0, -3.55], [0.3, 0.17, 0.17, 0.2, 0.3], { k: 0.06, bones: 'tail4' });
    for (const s of [1, -1]) B.ell([0.2 * s, 1.0, -3.58], [0.2, 0.16, 0.16, 0.24, 0.26], { k: 0.05, bones: 'tail4' });
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.66, 1.32, 0.0], knee: [0.78, 0.8, 0.22], ankle: [0.76, 0.3, 0.0], contact: [0.76, 0.05, 0.1] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'column', lift: 0.14, pts: hindP, pole: [0.3, 0, 1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, hindP, { top: 0.432, upper: 0.288, knee: 0.18, lower: 0.18, ankle: 0.132, foot: 0.18, kTop: 0.264  }, uvL(0.66, 1.32, 0)(side), { footF: 0.04 });
        nails(B2, side, m, bones[2], [0.76, 0.06, 0.24], 3, 0.16, 0.045, 0.08);
      },
    });
    const frontP = { hip: [0.6, 1.12, 1.8], knee: [0.8, 0.7, 1.62], ankle: [0.74, 0.26, 1.82], contact: [0.74, 0.05, 1.88] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'column', front: true, lift: 0.14, pts: frontP, pole: [0.5, 0, -1],
      shapes: (B2, side, m, bones) => {
        columnLeg(B2, side, m, bones, frontP, { top: 0.336, upper: 0.216, knee: 0.156, lower: 0.144, ankle: 0.108, foot: 0.144, kTop: 0.216  }, uvL(0.6, 1.12, 1.8)(side), { front: true, footF: 0.03 });
        nails(B2, side, m, bones[2], [0.74, 0.06, 1.99], 4, 0.15, 0.035, 0.07);
      },
    });
    B.info.mount = [0, 2.08, 0.4];
    B.info.bite = [0, 1.0, 3.35];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.6, 0.78, ctx, u);
    let dark = dorsal(v, 0.25, 0.15) * 0.45 + (mottle(u, v, ctx, 70) - 0.5) * 0.4;
    if (variant === 2) dark = Math.max(dark, sstep(0.2, 0.0, Math.abs(((u * 14) % 1) - 0.5)) * 0.35 * sstep(0.6, 0.4, v));
    const light = sstep(0.45, 0.65, v) * 0.3;
    return [Math.max(0, Math.min(1, dark)), bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[32, 0.2, 0.3], [55, 0.14, 0.28], [15, 0.22, 0.27]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 8, v[1], v[2] * 0.45], [5, 0.04, 0.03]), belly: hsl(rnd, [38, 0.16, 0.5], [6, 0.05, 0.05]),
      light: hsl(rnd, [42, 0.2, 0.55]), accent: hsl(rnd, [20, 0.35, 0.35]), iris: hsl(rnd, [30, 0.5, 0.25], [8, 0.1, 0.05]), mouth: '#6f4038' };
  },
  anim: {
    walkSpeed: 2.0, runSpeed: 5.6, walkDuty: 0.7, runDuty: 0.48, minDuty: 0.42, trot: true, bobWalk: 0.012, bobRun: 0.015,
    runLean: 0, runNeck: -0.03, runTail: 0.02, tailSway: 0.04, tailK: 45, tailD: 9, jawOpen: 0.4, nod: 0.03, headStab: 0.3,
    attack: { type: 'tail', duration: 1.3, hitAt: 0.55 }, attack2: null,
    eat: { neckP: -0.3, headP: -0.35, pitch: -0.03 }, drink: { neckP: -0.35, headP: -0.4, pitch: -0.05 },
    roar: { neckP: 0.15, headP: 0.2, dur: 1.2 }, sleep: { neckP: -0.1, headP: -0.1, drop: 0.7 },
  },
  info: { radius: 1.2, canSwim: false, canFly: false, quadruped: true },
};
