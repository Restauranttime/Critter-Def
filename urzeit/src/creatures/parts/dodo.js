// Dodo (≈0,75 m hoch): flugunfähiger Taubenvogel von Mauritius. Rundlicher Körper, winzige Stummelflügel,
// großer Hakenschnabel (blassgrau, dunklere Hakenspitze), nackte Gesichtshaut um das Auge,
// kurze kräftige gelbliche Beine, grau-braunes Gefieder mit gelocktem Schwanzbüschel. Watschelnder Gang.
import { hsl, pick, belly, dorsal, mottle, sstep, coat, nearestSurf, oneBone, CARD, lerp3, sub3, len3 } from './common.js';

// Vogelbein: befiederter Oberschenkel, nackter, gelb-ockerfarben beschuppter Lauf und Zehen (Hornfarbe über aColor)
const YEL = [0.62, 0.42, 0.1];
function birdLeg(B, side, m, bones, P, R, uv) {
  const [b1, b2, b3, b4] = bones;
  const up = [0, 0, 1];
  const yel = (k) => ({ ker: k, d2: 1, c: [1 - (1 - YEL[0]) * k, 1 - (1 - YEL[1]) * k, 1 - (1 - YEL[2]) * k] });
  const hipTop = [P.hip[0] * 0.85, P.hip[1] + R.thigh[0] * 0.5, P.hip[2] - R.thigh[0] * 0.15];
  B.sweep([
    { p: m(hipTop), rx: R.thigh[0] * 0.85, ru: R.thigh[0], rd: R.thigh[0] * 1.15 },
    { p: m(lerp3(P.hip, P.knee, 0.45)), rx: R.thigh[1], ru: R.thigh[1] * 1.1, rd: R.thigh[1] * 1.15 },
    { p: m(P.knee), rx: R.knee, ru: R.knee, rd: R.knee },
  ], { k: R.thigh[0] * 0.6, bones: b1, up, uv });
  // Unterschenkel: oben noch befiedert, unten nackt und gelb
  B.sweep([
    { p: m(P.knee), rx: R.knee * 0.95, ru: R.knee * 0.95, rd: R.knee * 1.05 },
    { p: m(lerp3(P.knee, P.ankle, 0.45)), rx: R.calf, ru: R.calf * 0.9, rd: R.calf * 1.1 },
    { p: m(P.ankle), rx: R.ankle, ru: R.ankle, rd: R.ankle },
  ], { k: R.knee * 0.5, bones: b2, up, uv, mat: (t) => yel(0.92 * sstep(0.35, 0.7, t)) });
  B.sweep([
    { p: m(P.ankle), rx: R.ankle, ru: R.ankle * 0.9, rd: R.ankle * 0.9 },
    { p: m(lerp3(P.ankle, P.ball, 0.5)), rx: R.mt, ru: R.mt * 0.85, rd: R.mt * 0.9 },
    { p: m(P.ball), rx: R.mt * 1.3, ru: R.mt * 0.8, rd: R.mt * 0.85 },
  ], { k: R.ankle * 0.4, bones: b3, up, uv, mat: yel(0.92) });
  for (const [i, t] of P.toes.entries()) {
    const base = lerp3(P.ball, t, 0.05), mid = lerp3(P.ball, t, 0.55), r = R.toe * (P.toeR?.[i] ?? 1);
    B.sweep([
      { p: m(base), rx: r * 1.05, ru: r * 0.85, rd: r * 0.9 },
      { p: m([mid[0], mid[1] + r * 0.15, mid[2]]), rx: r * 0.85, ru: r * 0.75, rd: r * 0.8 },
      { p: m(t), rx: r * 0.55, ru: r * 0.5, rd: r * 0.5 },
    ], { k: r * 0.6, bones: b4, up: [0, 1, 0], uv, mat: yel(0.92) });
    const dir = sub3(t, mid);
    B.horn({ base: m(lerp3(mid, t, 0.85)), dir: m([dir[0], dir[1] - 0.15 * len3(dir), dir[2]]), len: R.claw * (P.clawL?.[i] ?? 1), r: r * 0.55, curve: 0.35, bend: [0, -1, 0], bone: b4, mirror: false, color: [0.16, 0.13, 0.08], flat: 0.75 });
  }
}

export default {
  id: 'dodo', name: 'Dodo',
  budget: [6000, 1500], cardEst: [2200, 300],
  detail: 'federn', detScale: 1 / 0.07, detail2: 'schuppen', det2Scale: 1 / 0.05, bump: 0.5, cavity: 0.5, rough: 0.86, pupil: 0.35,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 0.4, 0]);
    B.bone('tail1', 'pelvis', [0, 0.43, -0.17]);
    B.bone('tail2', 'tail1', [0, 0.47, -0.25]);
    B.bone('spine1', 'pelvis', [0, 0.43, 0.13]);
    B.bone('neck1', 'spine1', [0, 0.5, 0.2]);
    B.bone('neck2', 'neck1', [0, 0.6, 0.24]);
    B.bone('head', 'neck2', [0, 0.68, 0.28]);
    B.bone('jaw', 'head', [0, 0.668, 0.33]);
    B.bone('breath', 'pelvis', [0, 0.32, 0.06]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial([
      { f: -0.3, y: 0.48, w: 0.02, u: 0.02, d: 0.02 },
      { f: -0.22, y: 0.45, w: 0.08, u: 0.07, d: 0.08 },
      { f: -0.1, y: 0.42, w: 0.17, u: 0.16, d: 0.18 },
      { f: 0.05, y: 0.42, w: 0.2, u: 0.18, d: 0.2 },
      { f: 0.16, y: 0.45, w: 0.165, u: 0.15, d: 0.17 },
      { f: 0.22, y: 0.52, w: 0.08, u: 0.075, d: 0.085 },
      { f: 0.25, y: 0.6, w: 0.055, u: 0.055, d: 0.06 },
      { f: 0.28, y: 0.68, w: 0.058, u: 0.06, d: 0.058 },
    ], { chain: ['tail2', 'tail1', 'pelvis', 'spine1', 'neck1', 'neck2', 'head'], ext: [[0, 0.69, 0.4], [0, 0.65, 0.5]] });
    // Kopf und Hakenschnabel
    B.ell([0, 0.705, 0.3], [0.056, 0.056, 0.05, 0.055, 0.055], { k: 0.025, bones: 'head' });
    const beak = (s) => {
      const k = sstep(0.08, 0.25, s), tip = sstep(0.72, 0.9, s);
      return { ker: k, c: [1 - (1 - (0.5 - 0.37 * tip)) * k, 1 - (1 - (0.5 - 0.38 * tip)) * k, 1 - (1 - (0.42 - 0.32 * tip)) * k] };
    };
    B.sweep([
      { p: [0, 0.704, 0.33], rx: 0.04, ru: 0.044, rd: 0.04 },
      { p: [0, 0.7, 0.4], rx: 0.032, ru: 0.042, rd: 0.032 },
      { p: [0, 0.688, 0.465], rx: 0.024, ru: 0.034, rd: 0.026 },
      { p: [0, 0.666, 0.5], rx: 0.016, ru: 0.02, rd: 0.02 },
      { p: [0, 0.638, 0.503], rx: 0.007, ru: 0.008, rd: 0.01 },
    ], { k: 0.015, bones: 'head', mat: beak, cap1: 0.6 });
    B.sweep([
      { p: [0, 0.664, 0.33], rx: 0.034, ru: 0.014, rd: 0.022 },
      { p: [0, 0.66, 0.41], rx: 0.024, ru: 0.012, rd: 0.018 },
      { p: [0, 0.656, 0.468], rx: 0.012, ru: 0.008, rd: 0.01 },
    ], { k: 0.012, bones: 'jaw', mat: (s) => { const k = sstep(0.05, 0.25, s); return { ker: k, c: [1 - 0.5 * k, 1 - 0.5 * k, 1 - 0.58 * k] }; } });
    B.cut([0, 0.672, 0.42], [0.045, 0.0028, 0.0028, 0.07, 0.08], { k: 0.003, mouth: true, band: 0.006 });
    B.mouth({ hinge: [0, 0.672, 0.32], tip: [0, 0.668, 0.49], head: 'head', jaw: 'jaw', back: 0.25 });
    for (const s of [1, -1]) B.cut([0.016 * s, 0.712, 0.452], [0.005, 0.004, 0.004, 0.01, 0.01], { k: 0.003 });
    B.eyes({ pos: [0.04, 0.716, 0.332], r: 0.011, dir: [0.95, 0.1, 0.2], bone: 'head' });
    B.lens([0, 0.69, 0.41], 0.14, 2.2);
    B.breath({ bone: 'breath', from: 0.25, to: 0.65, frac: 0.35 });
    // Beine
    const P = { hip: [0.085, 0.33, 0.02], knee: [0.1, 0.22, 0.07], ankle: [0.095, 0.1, -0.015], ball: [0.09, 0.018, 0.035], tip: [0.09, 0.008, 0.1] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.2, pts: P,
      shapes: (B2, side, m, bones) => birdLeg(B2, side, m, bones, { ...P, toes: [[0.09, 0.01, 0.108], [0.055, 0.01, 0.09], [0.125, 0.01, 0.09], [0.08, 0.013, -0.025]], toeR: [1, 0.95, 0.95, 0.8], clawL: [1, 0.9, 0.9, 0.7] },
        { thigh: [0.08, 0.065, 0.045], knee: 0.036, calf: 0.034, ankle: 0.027, mt: 0.025, toe: 0.015, claw: 0.018 }, { limb: true, rootM: [0.085 * side, 0.33, 0] }),
    });
    // Stummelflügel
    B.limbPair({
      name: 'arm', parent: 'spine1', arm: true,
      pts: { hip: [0.17, 0.48, 0.1], knee: [0.2, 0.45, 0.04], ankle: [0.2, 0.44, -0.03], ball: [0.195, 0.43, -0.06], tip: [0.19, 0.42, -0.09] },
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.15, 0.48, 0.1]), rx: 0.025, ru: 0.03, rd: 0.03 }, { p: m([0.2, 0.45, 0.04]), rx: 0.015, ru: 0.02, rd: 0.02 }], { k: 0.02, bones: bones[0] });
        B2.sweep([{ p: m([0.2, 0.45, 0.04]), rx: 0.013, ru: 0.016, rd: 0.016 }, { p: m([0.2, 0.44, -0.03]), rx: 0.01, ru: 0.012, rd: 0.012 }], { k: 0.01, bones: bones[1] });
      },
    });
    B.cards((S) => {
      const D = S.B;
      // Konturgefieder über Körper und Hals (nicht Gesicht, Schnabel, Füße)
      coat(S, { spacing: 0.04, len: 0.07, width: 0.048, slot: CARD.contour, vmax: 1, umax: 0.86, lift: 0.08, down: 0.3, keep: 0.18, seed: 4, sink: 0.25,
        filter: (v) => v.p[1] > 0.2 && v.mat.d2 < 0.3 && v.mat.ker < 0.2, lenFn: (v) => 0.05 + 0.03 * sstep(0.3, 0.7, v.u) * sstep(0.85, 0.7, v.u) });
      // Flügelfedern
      for (const s of [1, -1]) {
        const a1 = D.bi('arm1' + (s > 0 ? 'R' : 'L')), a2 = D.bi('arm2' + (s > 0 ? 'R' : 'L'));
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          const base = [0.19 * s, 0.465 - 0.02 * t, 0.07 - 0.1 * t];
          const v = nearestSurf(S, base);
          S.card({ base, dir: [0.15 * s, -0.4, -1], normal: [s, 0.3, 0], width: 0.04, length: 0.1 + 0.03 * Math.sin(Math.PI * t), slot: CARD.flight,
            bw: oneBone(t < 0.5 ? a1 : a2), uv: [v.uv[0], 0.35], lift: 0, sag: -0.03, segs: 2, lod: i % 2 ? 0 : undefined, wl: 1.6, ao: 0.8, tint: [0.8, 0.8, 0.82] });
        }
      }
      // gelockter Schwanzbüschel
      const t2 = D.bi('tail2'), t1 = D.bi('tail1');
      for (let i = 0; i < 9; i++) {
        const a = (i / 8 - 0.5) * 1.6;
        const v = nearestSurf(S, [0, 0.47, -0.25]);
        S.card({ base: [Math.sin(a) * 0.03, 0.46 + Math.abs(a) * -0.01, -0.24], dir: [Math.sin(a) * 0.5, 0.75, -0.6], normal: [Math.sin(a), 0.3, 0.8], width: 0.045, length: 0.12 + 0.03 * Math.cos(a),
          slot: CARD.contour, bw: [[t2, 0.7], [t1, 0.3], [0, 0], [0, 0]], uv: [0.02, 0.2], lift: 0, sag: 0.45, segs: 3, lod: i % 3 ? 0 : undefined, wl: 1.8, ao: 0.9, tint: [1.15, 1.12, 1.05], acc: 0 });
      }
    });
    B.info.mount = [0, 0.62, 0.0];
    B.info.bite = [0, 0.64, 0.5];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.55, 0.85, ctx, u) * 0.8;
    let dark = dorsal(v, 0.2, 0.2) * 0.4 + (mottle(u, v, ctx, 40) - 0.5) * 0.25;
    // Flügel und Rücken etwas dunkler, Kopf dunkler grau
    dark += sstep(0.78, 0.86, u) * sstep(0.95, 0.88, u) * 0.35;
    const light = sstep(0.2, 0.05, u) * 0.7 + (variant === 2 ? sstep(0.55, 0.8, v) * 0.3 : 0);
    // nackte Gesichtshaut ums Auge (hell)
    const face = sstep(0.9, 0.93, u) * sstep(0.5, 0.3, v) * sstep(0.1, 0.22, v) * 0.6;
    return [Math.max(0, Math.min(1, dark)), Math.max(bel, face), light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[30, 0.12, 0.38], [215, 0.08, 0.4], [25, 0.18, 0.33]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] + 5, v[1] * 0.8, v[2] * 0.55], [5, 0.03, 0.03]), belly: hsl(rnd, [v[0] + 10, v[1] * 0.8, v[2] * 1.45], [5, 0.04, 0.04]),
      light: hsl(rnd, [45, 0.08, 0.86], [6, 0.03, 0.03]), accent: hsl(rnd, [40, 0.3, 0.6]), iris: hsl(rnd, [50, 0.75, 0.55], [6, 0.1, 0.05]), mouth: '#8a5a52' };
  },
  anim: {
    walkSpeed: 1.0, runSpeed: 3.2, walkDuty: 0.64, runDuty: 0.4, minDuty: 0.36, bobWalk: 0.03, bobRun: 0.02, strideMul: 0.8, waddle: 4,
    runLean: -0.1, runNeck: -0.15, runTail: 0.05, tailSway: 0.12, tailK: 90, tailD: 11, jawOpen: 0.5, nod: 0.08, headStab: 0.6,
    attack: { type: 'peck', duration: 0.6, hitAt: 0.45 }, attack2: null,
    eat: { neckP: -1.25, headP: -0.55, pitch: -0.35 }, drink: { neckP: -1.3, headP: -0.6, pitch: -0.38 },
    roar: { neckP: 0.35, headP: 0.25, dur: 0.9 }, sleep: { neckP: -0.5, headP: 0.2, drop: 0.2 }, armSwing: 0.25, armBend: 0.1,
  },
  // Picken beim Fressen
  pose(an, act, at, T) {
    if (act === 'eat') { const p = Math.max(0, Math.sin(at * 7.5)); T.neckP -= 0.3 * p * p; T.headP -= 0.25 * p; }
  },
  info: { radius: 0.25, canSwim: false, canFly: false, quadruped: false },
};
