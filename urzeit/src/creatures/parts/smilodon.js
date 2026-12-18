// Smilodon (≈2,4 m): kräftige Säbelzahnkatze mit muskulösen Vorderbeinen, kurzem Stummelschwanz,
// langen abgeflachten oberen Eckzähnen, kurzem gelbbraunem Fell mit schwachen Flecken.
import { hsl, pick, belly, dorsal, mottle, sstep, spots, lerp3 } from './common.js';

const AX = [
  { f: -0.6, y: 0.78, w: 0.025, u: 0.025, d: 0.025 },
  { f: -0.45, y: 0.86, w: 0.045, u: 0.05, d: 0.05 },
  { f: -0.2, y: 0.93, w: 0.15, u: 0.12, d: 0.17 },
  { f: 0.1, y: 0.96, w: 0.19, u: 0.13, d: 0.24 },
  { f: 0.45, y: 0.97, w: 0.2, u: 0.13, d: 0.28 },
  { f: 0.8, y: 1.0, w: 0.2, u: 0.15, d: 0.3 },
  { f: 1.05, y: 1.06, w: 0.14, u: 0.13, d: 0.17 },
  { f: 1.3, y: 1.14, w: 0.12, u: 0.12, d: 0.13 },
];

function catLeg(B, side, m, bones, P, R, uv) {
  const [b1, b2, b3, b4] = bones;
  const up = [0, 0, 1];
  B.sweep([
    { p: m([P.hip[0] * 0.8, P.hip[1] + R.top * 0.5, P.hip[2] + (R.topF || 0)]), rx: R.top * 0.75, ru: R.top, rd: R.top },
    { p: m(lerp3(P.hip, P.knee, 0.45)), rx: R.upper * 0.85, ru: R.upper, rd: R.upper * 1.05 },
    { p: m(P.knee), rx: R.knee, ru: R.knee, rd: R.knee },
  ], { k: R.top * 0.5, bones: b1, up, uv });
  B.sweep([
    { p: m(P.knee), rx: R.knee * 0.95, ru: R.knee, rd: R.knee },
    { p: m(lerp3(P.knee, P.ankle, 0.35)), rx: R.lower * 0.9, ru: R.lower, rd: R.lower * 1.1 },
    { p: m(P.ankle), rx: R.ankle, ru: R.ankle, rd: R.ankle },
  ], { k: R.knee * 0.4, bones: b2, up, uv });
  B.sweep([
    { p: m(P.ankle), rx: R.ankle * 0.9, ru: R.ankle * 0.9, rd: R.ankle },
    { p: m(P.ball), rx: R.paw * 0.8, ru: R.paw * 0.7, rd: R.paw * 0.6 },
  ], { k: R.ankle * 0.4, bones: b3, up, uv });
  B.ell(m([P.ball[0], P.ball[1] + R.paw * 0.15, P.ball[2] + R.paw * 0.55]), [R.paw * 1.05, R.paw * 0.6, R.paw * 0.5, R.paw * 0.9, R.paw * 0.6], { k: R.paw * 0.4, bones: b4 });
}

export default {
  id: 'smilodon', name: 'Smilodon',
  budget: [10000, 2400],
  detail: 'fell', detScale: 1 / 0.12, bump: 0.55, cavity: 0.35, rough: 0.88, pupil: 0.35, slit: 0.0,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 0.93, 0]);
    B.bone('tail1', 'pelvis', [0, 0.92, -0.25]);
    B.bone('tail2', 'tail1', [0, 0.85, -0.45]);
    B.bone('spine1', 'pelvis', [0, 0.97, 0.42]);
    B.bone('spine2', 'spine1', [0, 1.0, 0.82]);
    B.bone('neck1', 'spine2', [0, 1.05, 1.08]);
    B.bone('head', 'neck1', [0, 1.15, 1.34]);
    B.bone('jaw', 'head', [0, 1.06, 1.42]);
    B.bone('breath', 'spine1', [0, 0.78, 0.6]);
    B.roles.neck = [B.bi('neck1')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail2', 'tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'head'], ext: [[0, 1.13, 1.58], [0, 1.1, 1.72]] });
    // Kopf
    B.ell([0, 1.21, 1.42], [0.13, 0.11, 0.1, 0.12, 0.13], { k: 0.05, bones: 'head' });
    B.sweep([
      { p: [0, 1.18, 1.5], rx: 0.1, ru: 0.08, rd: 0.09 },
      { p: [0, 1.15, 1.62], rx: 0.08, ru: 0.065, rd: 0.075 },
      { p: [0, 1.13, 1.71], rx: 0.055, ru: 0.05, rd: 0.05 },
    ], { k: 0.04, bones: 'head' });
    B.ell([0, 1.17, 1.725], [0.03, 0.022, 0.02, 0.02, 0.02], { k: 0.015, bones: 'head', mat: { c: [0.15, 0.1, 0.09], ker: 0.8 } });
    for (const s of [1, -1]) {
      B.ell([0.075 * s, 1.07, 1.62], [0.045, 0.04, 0.035, 0.07, 0.06], { k: 0.025, bones: 'head' });
      B.ell([0.095 * s, 1.31, 1.33], [0.04, 0.05, 0.02, 0.02, 0.025], { k: 0.03, bones: 'head' });
      B.ell([0.12 * s, 1.14, 1.4], [0.04, 0.05, 0.05, 0.06, 0.06], { k: 0.04, bones: 'head' });
    }
    B.sweep([
      { p: [0, 1.04, 1.4], rx: 0.08, ru: 0.035, rd: 0.05 },
      { p: [0, 1.03, 1.58], rx: 0.055, ru: 0.03, rd: 0.05 },
      { p: [0, 1.04, 1.67], rx: 0.035, ru: 0.025, rd: 0.04 },
    ], { k: 0.03, bones: 'jaw' });
    B.cut([0, 1.075, 1.6], [0.1, 0.006, 0.006, 0.12, 0.14], { k: 0.006, mouth: true, band: 0.012 });
    B.mouth({ hinge: [0, 1.09, 1.4], tip: [0, 1.07, 1.7], head: 'head', jaw: 'jaw', back: 0.3 });
    B.eyes({ pos: [0.06, 1.24, 1.58], r: 0.018, dir: [0.55, 0.15, 0.85], bone: 'head' });
    // Säbelzähne
    B.horn({ base: [0.04, 1.09, 1.665], dir: [0.06, -1, -0.12], len: 0.2, r: 0.017, bone: 'head', curve: 0.35, bend: [0, 0, -1], flat: 0.45, segs: 5, sides: 7, color: [0.85, 0.8, 0.68] });
    B.teeth({ bone: 'jaw', pts: [[0.025, 1.06, 1.67], [0.04, 1.06, 1.63]], n: 2, len: [0.02, 0.015], dir: [0, 1, 0.1], bend: [0, 0, -1] });
    B.lens([0, 1.15, 1.52], 0.25, 2.4);
    B.breath({ bone: 'breath', from: 0.45, to: 0.75, frac: 0.35 });
    const uvL = (x, y, f) => (side) => ({ limb: true, rootM: [x * side, y, f] });
    const hindP = { hip: [0.13, 0.86, -0.06], knee: [0.15, 0.55, 0.18], ankle: [0.14, 0.24, -0.12], ball: [0.13, 0.05, 0.0], tip: [0.13, 0.02, 0.1] };
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.16, pts: hindP,
      shapes: (B2, side, m, bones) => catLeg(B2, side, m, bones, hindP, { top: 0.15, upper: 0.1, knee: 0.055, lower: 0.055, ankle: 0.035, paw: 0.05, topF: -0.03 }, uvL(0.13, 0.86, 0)(side)),
    });
    const frontP = { hip: [0.13, 0.86, 0.82], knee: [0.15, 0.52, 0.72], ankle: [0.14, 0.12, 0.84], ball: [0.14, 0.04, 0.9], tip: [0.14, 0.02, 0.98] };
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'digi', front: true, lift: 0.14, pts: frontP, mtAngle: 1.2,
      shapes: (B2, side, m, bones) => catLeg(B2, side, m, bones, frontP, { top: 0.15, upper: 0.09, knee: 0.06, lower: 0.06, ankle: 0.042, paw: 0.058, topF: 0.03 }, uvL(0.13, 0.86, 0.82)(side)),
    });
    B.info.mount = [0, 1.2, 0.35];
    B.info.bite = [0, 1.05, 1.72];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.55, 0.78, ctx, u);
    let dark = dorsal(v, 0.14, 0.14) * 0.45;
    if (variant !== 1) dark = Math.max(dark, spots(u, v, ctx, 26, 0.42, 0.65) * (variant === 2 ? 0.55 : 0.3));
    dark = Math.min(1, dark + (mottle(u, v, ctx, 80) - 0.5) * 0.25);
    const face = sstep(0.9, 0.95, u) * sstep(0.45, 0.75, v) * 0.6;
    return [dark, Math.max(bel, face), 0, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[32, 0.42, 0.42], [26, 0.35, 0.36], [38, 0.3, 0.46]]);
    return { base: hsl(rnd, v, [4, 0.05, 0.04]), dark: hsl(rnd, [v[0] - 6, v[1], v[2] * 0.5], [4, 0.04, 0.03]), belly: hsl(rnd, [40, 0.25, 0.75], [5, 0.05, 0.04]),
      light: hsl(rnd, [40, 0.3, 0.7]), accent: hsl(rnd, [20, 0.4, 0.3]), iris: hsl(rnd, [45, 0.75, 0.45], [6, 0.1, 0.06]), mouth: '#8a4a48' };
  },
  anim: {
    walkSpeed: 2.6, runSpeed: 12, walkDuty: 0.62, runDuty: 0.3, minDuty: 0.28, gallop: true, bobWalk: 0.012, bobRun: 0.04, strideMul: 1.1,
    runLean: -0.02, runNeck: -0.12, runTail: 0.1, tailSway: 0.1, tailK: 80, tailD: 10, jawOpen: 1.1, nod: 0.04, headStab: 0.6, idleTail: -0.3,
    attack: { type: 'pounce', duration: 0.9, hitAt: 0.5 },
    attack2: { type: 'swipe', duration: 0.8, hitAt: 0.5 },
    eat: { neckP: -0.75, headP: -0.3, pitch: -0.05, frontDrop: 0.15 }, drink: { neckP: -0.85, headP: -0.25, pitch: -0.12, frontDrop: 0.25 },
    roar: { neckP: 0.2, headP: 0.35, dur: 1.3 }, sleep: { neckP: -0.3, headP: 0.1, drop: 0.62, side: 1 },
    heelLift: 0.3,
  },
  info: { radius: 0.45, canSwim: true, canFly: false, quadruped: true },
};
