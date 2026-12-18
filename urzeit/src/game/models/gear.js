// Urzeit – Kleidung/Rüstung (4 Sätze × 5 Teile) und Sättel als Bodenmodelle (y = 0 unten, Vorderseite −Z).
import * as THREE from 'three';
import { M } from './geo.js';
import { rng } from './util.js';

const lerp = (a, b, t) => a + (b - a) * t;
const mulM = (a, b) => new THREE.Matrix4().multiplyMatrices(a, b);
const basis = (x, y, z, p = [0, 0, 0]) => new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...p);
const ringPts = (cx, cy, cz, r, n, sq = 1, plane = 'y') => {
  const p = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
    p.push(plane === 'y' ? [cx + c, cy, cz + s * sq] : plane === 'x' ? [cx, cy + c, cz + s * sq] : [cx + c, cy + s, cz]);
  }
  return p;
};
const sphere = (r) => new THREE.SphereGeometry(r, 6, 4);

const SET = {
  stoff: { k: 'cloth', t: 0xf0e6d2, trim: 'cord', tt: 0xffffff },
  fell: { k: 'leather', t: 0xe6ccae, trim: 'fur', tt: 0xf4ece0 },
  pelz: { k: 'fur', t: 0xfff6ea, trim: 'fur', tt: 0xd8c8b4 },
  metall: { k: 'iron', t: 0xf0ece8, trim: 'leather', tt: 0xd8c0a0 },
};
// Rumpf-Profil-Hilfe: Lathe mit Quetschung (vorne/hinten flacher), Vorderseite −Z
const SQ = 0.62;
function rOf(prof, y) {
  for (let i = 0; i < prof.length - 1; i++) if (y >= prof[i][1] && y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1] || 1));
  return prof[prof.length - 1][0];
}
function sleeves(g, key, tint, r0, r1, len = 1) {
  for (const s of [1, -1]) g.tube(key, [[0.16 * s, 0.5, 0], [0.235 * s, 0.38, 0.01], [lerp(0.235, 0.28, len) * s, lerp(0.38, 0.1, len), 0.02]], (t) => lerp(r0, r1, t), 8, { caps: true, tint });
}

// ------------------------------------------------------------------ Kopf
function kopf(g, set) {
  const S = SET[set];
  if (set === 'stoff') {
    g.lathe('cloth', [[0.098, 0.012], [0.1, 0.04], [0.097, 0.075], [0.084, 0.112], [0.058, 0.143], [0.025, 0.16], [0, 0.163]], 14, { tint: S.t });
    g.tube('cloth', ringPts(0, 0.014, 0, 0.1, 16), 0.013, 6, { tint: 0xe0d4c0 });
    g.geom('cloth', sphere(0.022), { m: M([0, 0.17, 0]), tint: 0xe0d4c0 });
  } else if (set === 'fell') {
    g.lathe('leather', [[0.1, 0.02], [0.1, 0.06], [0.09, 0.1], [0.066, 0.135], [0.03, 0.152], [0, 0.155]], 14, { tint: S.t });
    g.tube('fur', ringPts(0, 0.026, 0, 0.104, 16), 0.02, 6, { tint: S.tt });
    for (const s of [1, -1]) g.surf('fur', 3, 3, (u, v) => [s * (0.112 + v * 0.01), 0.03 - v * 0.085, (u - 0.5) * 0.085 * (1 - v * 0.35)], { back: 0.008, su: 0.08, sv: 0.08, flip: s < 0, tint: S.tt });
    g.tube('leather', [[0, 0.152, -0.03], [0, 0.155, 0.0], [0, 0.152, 0.03]], 0.004, 4, { tint: 0xc8a888 });
  } else if (set === 'pelz') {
    g.lathe('fur', [[0.112, 0.0], [0.116, 0.04], [0.114, 0.12], [0.104, 0.18], [0.07, 0.2], [0, 0.205]], 16, { tint: S.t });
    g.lathe('leather', [[0.072, 0.198], [0.05, 0.205], [0, 0.208]], 12, { tint: 0xc8a888 });
  } else {
    g.push(M([0, 0.13, 0]));
    g.lathe('iron', [[0.106, 0.0], [0.107, 0.04], [0.101, 0.09], [0.081, 0.13], [0.046, 0.156], [0, 0.164]], 18, { tint: S.t });
    g.lathe('iron', [[0.104, 0.004], [0.135, -0.006], [0.142, -0.002], [0.138, 0.004], [0.106, 0.012]], 18, { tint: 0xe0dcd8 });
    const crest = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; crest.push([0, Math.sin(a) * 0.163 + 0.002, Math.cos(a) * 0.106]); }
    g.tube('iron', crest.map(([x, y, z]) => [x, Math.min(y, 0.165), z * (y > 0.12 ? 0.9 : 1)]), 0.007, 5, { tint: 0xe8e4e0 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.geom('brass', sphere(0.0055), { m: M([Math.cos(a) * 0.107, 0.028, Math.sin(a) * 0.107]) }); }
    g.tube('leather', [[-0.1, 0.02, 0.0], [-0.09, -0.05, -0.01], [-0.04, -0.12, -0.02], [0.04, -0.12, -0.02], [0.09, -0.05, -0.01], [0.1, 0.02, 0.0]], () => [0.012, 0.003], 4, { tint: 0xd0b090 });
    g.pop();
  }
}
// ------------------------------------------------------------------ Brust
function brust(g, set) {
  const S = SET[set];
  if (set === 'stoff') {
    const P = [[0.175, 0.0], [0.168, 0.12], [0.172, 0.26], [0.188, 0.38], [0.19, 0.45], [0.17, 0.52], [0.115, 0.575], [0.072, 0.6], [0.068, 0.64], [0.0, 0.642]];
    g.lathe('cloth', P, 16, { squash: SQ, tint: S.t });
    sleeves(g, 'cloth', S.t, 0.06, 0.046, 1);
    g.tube('cloth', ringPts(0, 0.615, 0, 0.078, 14, SQ), 0.012, 5, { tint: 0xe4d8c4 });
    for (let i = 0; i < 5; i++) { const y = 0.14 + i * 0.09; g.geom('bone', sphere(0.0065), { m: M([0, y, -rOf(P, y) * SQ - 0.002]) }); }
  } else if (set === 'fell') {
    const P = [[0.18, 0.06], [0.172, 0.2], [0.186, 0.36], [0.192, 0.45], [0.172, 0.52], [0.12, 0.57], [0.08, 0.595], [0.0, 0.6]];
    g.lathe('leather', P, 16, { squash: SQ, tint: S.t });
    g.tube('fur', ringPts(0, 0.07, 0, 0.184, 18, SQ), 0.022, 6, { tint: S.tt });
    for (const s of [1, -1]) g.tube('fur', ringPts(0.165 * s, 0.45, 0, 0.065, 12, 1.2, 'x'), 0.018, 5, { tint: S.tt });
    g.tube('fur', ringPts(0, 0.585, 0, 0.088, 14, SQ), 0.02, 6, { tint: S.tt });
    const lace = []; for (let i = 0; i <= 8; i++) { const y = 0.15 + i * 0.045; lace.push([(i % 2 ? 0.018 : -0.018), y, -rOf(P, y) * SQ - 0.003]); }
    g.tube('cord', lace, 0.0028, 4);
  } else if (set === 'pelz') {
    const P = [[0.235, -0.3], [0.215, -0.1], [0.194, 0.08], [0.19, 0.25], [0.198, 0.4], [0.2, 0.46], [0.18, 0.53], [0.13, 0.575], [0.085, 0.6], [0.0, 0.605]];
    g.push(M([0, 0.3, 0]));
    g.lathe('fur', P, 16, { squash: SQ, tint: S.t });
    sleeves(g, 'fur', S.t, 0.074, 0.06, 1);
    g.tube('fur', ringPts(0, 0.595, 0, 0.1, 16, SQ + 0.1), 0.036, 6, { tint: S.tt });
    g.tube('leather', ringPts(0, 0.1, 0, rOf(P, 0.1) + 0.006, 20, SQ), () => [0.004, 0.022], 4, { tint: 0xc8a080 });
    g.cbox('brass', 0, 0.1, -rOf(P, 0.1) * SQ - 0.01, 0.04, 0.034, 0.008);
    g.pop();
  } else {
    const P = [[0.182, 0.06], [0.175, 0.14], [0.184, 0.3], [0.198, 0.42], [0.186, 0.5], [0.135, 0.56], [0.092, 0.585], [0.088, 0.6], [0.0, 0.602]];
    g.push(M([0, 0.12, 0]));
    g.lathe('iron', P, 18, { squash: SQ, tint: S.t });
    for (let k = 0; k < 2; k++) g.lathe('iron', [[0.186 + k * 0.006, 0.0 - k * 0.055], [0.19 + k * 0.006, 0.03 - k * 0.055], [0.183 + k * 0.006, 0.066 - k * 0.055]], 18, { squash: SQ + 0.04, tint: 0xe4e0dc });
    for (const s of [1, -1]) g.lathe('iron', [[0.085, 0], [0.08, 0.03], [0.055, 0.058], [0, 0.068]], 12, { m: M([0.17 * s, 0.47, 0], [0, 0, -0.75 * s]), tint: 0xe8e4e0 });
    for (let i = 0; i < 10; i++) { const a = Math.PI + (i / 9) * Math.PI; g.geom('brass', sphere(0.0055), { m: M([Math.cos(a) * 0.135, 0.556, Math.sin(a) * 0.135 * SQ - 0.004]) }); }
    for (const s of [1, -1]) g.tube('leather', [[0.1 * s, 0.6, -0.06], [0.12 * s, 0.63, 0], [0.1 * s, 0.6, 0.06]], () => [0.02, 0.004], 4, { tint: 0xd0b090 });
    g.pop();
  }
}
// ------------------------------------------------------------------ Hände (Paar, liegend, Finger nach −Z)
function glove(g, set, side) {
  const S = SET[set];
  const m = mulM(basis([1, 0, 0], [0, 0, -1], [0, 1, 0], [side * 0.075, 0.02, 0.03]), M([0, 0, 0], [0, 0, side * 0.15]));
  g.push(m);
  const palmK = set === 'metall' ? 'leather' : S.k, palmT = set === 'metall' ? 0xc8a888 : S.t;
  const mitten = set === 'pelz';
  g.lathe(palmK, mitten ? [[0.036, 0.0], [0.046, 0.03], [0.05, 0.08], [0.048, 0.13], [0.036, 0.162], [0.0, 0.17]] : [[0.034, 0.0], [0.043, 0.02], [0.046, 0.06], [0.044, 0.09], [0.032, 0.106], [0, 0.11]], 12, { squash: 0.44, tint: palmT });
  if (!mitten) {
    const L = [0.068, 0.08, 0.076, 0.06];
    for (let f = 0; f < 4; f++) {
      const x = -0.03 + f * 0.02;
      g.tube(set === 'metall' ? 'iron' : palmK, [[x * 0.9, 0.088, 0], [x, 0.088 + L[f] * 0.5, -0.002], [x * 1.08, 0.088 + L[f], -0.007]], set === 'metall' ? 0.0115 : 0.0105, 6, { caps: true, tint: set === 'metall' ? 0xe8e4e0 : palmT });
      if (set === 'metall') for (let k = 1; k < 3; k++) g.tube('iron', ringPts(x, 0.088 + L[f] * k / 3, -0.002, 0.0122, 6, 1, 'y'), 0.0015, 3);
    }
  }
  const ts = -side;
  g.tube(palmK, [[ts * 0.036, 0.025, 0], [ts * 0.058, 0.055, 0.002], [ts * 0.068, 0.09, 0.0]], 0.0125, 6, { caps: true, tint: palmT });
  if (set === 'metall') {
    g.surf('iron', 4, 3, (u, v) => [(u - 0.5) * 0.092, 0.005 + v * 0.085, 0.017 + 0.008 * Math.cos((u - 0.5) * Math.PI)], { back: 0.003, su: 0.1, sv: 0.1, tint: 0xece8e4 });
    g.lathe('iron', [[0.05, -0.075], [0.047, -0.03], [0.04, 0.0]], 12, { squash: 0.62, tint: 0xe4e0dc });
  } else {
    const cuffK = set === 'stoff' ? 'cloth' : 'fur';
    g.lathe(cuffK, [[0.0, -0.068], [0.044, -0.068], [0.05, -0.05], [0.048, -0.02], [0.04, 0.0]], 12, { squash: 0.62, tint: set === 'stoff' ? 0xe0d4c0 : S.tt });
    if (set === 'stoff') g.tube('cord', ringPts(0, -0.03, 0, 0.05, 10, 0.62), 0.003, 4);
  }
  g.pop();
}
function haende(g, set) { glove(g, set, -1); glove(g, set, 1); }
// ------------------------------------------------------------------ Beine
function beine(g, set) {
  const S = SET[set];
  if (set === 'metall') {
    for (const s of [1, -1]) {
      const x = 0.1 * s;
      g.surf('iron', 8, 5, (u, v) => { const a = Math.PI + 0.25 + u * (Math.PI - 0.5), y = 0.06 + v * 0.38, r = lerp(0.062, 0.074, v) + (v > 0.85 ? (v - 0.85) * 0.06 : 0); return [x + Math.cos(a) * r, y, Math.sin(a) * r * 0.9]; }, { back: 0.004, su: 0.2, sv: 0.4, tint: S.t });
      g.lathe('iron', [[0.055, 0], [0.05, 0.022], [0.028, 0.04], [0, 0.044]], 12, { m: M([x, 0.5, -0.045], [-Math.PI / 2, 0, 0]), tint: 0xe8e4e0 });
      for (const y of [0.12, 0.36]) g.surf('leather', 8, 1, (u, v) => { const a = u * Math.PI * 2, r = 0.068; return [x + Math.cos(a) * r, y + v * 0.025, Math.sin(a) * r * 0.9 + 0.004]; }, { su: 0.4, sv: 0.03, tint: 0xc8a888 });
      for (const y of [0.15, 0.39]) g.geom('brass', sphere(0.007), { m: M([x, y, -0.07]) });
    }
    return;
  }
  const wide = set === 'pelz' ? 1.12 : 1;
  g.lathe(S.k, [[0.168 * wide, 0.78], [0.174 * wide, 0.86], [0.17 * wide, 0.94], [0.15, 0.952], [0, 0.955]], 16, { squash: 0.68, tint: S.t });
  for (const s of [1, -1]) g.tube(S.k, [[0.088 * s, 0.86, 0], [0.098 * s, 0.6, -0.008], [0.1 * s, 0.32, -0.004], [0.1 * s, 0.05, 0.0]], (t) => lerp(0.09, 0.062, t) * wide, 9, { caps: true, tint: S.t });
  if (set === 'stoff') g.tube('cord', ringPts(0, 0.9, 0, 0.175, 18, 0.68), 0.006, 4);
  if (set === 'fell') { for (const s of [1, -1]) g.tube('fur', ringPts(0.1 * s, 0.07, 0, 0.064, 12), 0.016, 5, { tint: S.tt }); g.tube('leather', ringPts(0, 0.92, 0, 0.176, 18, 0.68), () => [0.004, 0.02], 4, { tint: 0xc8a080 }); }
  if (set === 'pelz') g.tube('leather', ringPts(0, 0.92, 0, 0.196, 18, 0.68), () => [0.004, 0.024], 4, { tint: 0xc8a080 });
}
// ------------------------------------------------------------------ Füße (Paar Stiefel)
function boot(g, set, x, yaw) {
  const S = SET[set];
  g.push(M([x, 0, 0], [0, yaw, 0]));
  const sole = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); sole.push([c * (s < 0 ? 0.05 : 0.045), s < 0 ? s * 0.155 : s * 0.1]); }
  g.prism('leather', sole, 'y', 0, 0.02, { tint: 0x8a7462 });
  const upK = set === 'pelz' ? 'fur' : set === 'stoff' ? 'cloth' : 'leather', upT = set === 'metall' ? 0xd0b498 : S.t;
  g.tube(upK, [[0, 0.05, 0.085], [0, 0.055, 0.02], [0, 0.046, -0.06], [0, 0.034, -0.115], [0, 0.026, -0.14]], [[0.045, 0.035], [0.048, 0.04], [0.049, 0.032], [0.042, 0.018], [0.03, 0.01]], 9, { caps: true, tint: upT });
  const H = set === 'stoff' ? 0.1 : set === 'fell' ? 0.22 : set === 'pelz' ? 0.3 : 0.25;
  g.cyl(upK, 0.05, set === 'pelz' ? 0.062 : 0.054, H - 0.03, 10, { y0: 0.03, m: M([0, 0, 0.055]), capTop: true, squash: 0.92, tint: upT });
  if (set === 'stoff') for (let k = 0; k < 3; k++) g.tube('cord', ringPts(0, 0.05 + k * 0.022, 0.055, 0.052, 10, 0.92), 0.003, 4);
  if (set === 'fell') { g.tube('fur', ringPts(0, H, 0.055, 0.058, 12, 0.92), 0.017, 5, { tint: S.tt }); const lace = []; for (let i = 0; i <= 6; i++) lace.push([(i % 2 ? 0.014 : -0.014), 0.06 + i * 0.022, 0.055 - 0.05]); g.tube('cord', lace, 0.0025, 4); }
  if (set === 'pelz') g.tube('fur', ringPts(0, H, 0.055, 0.066, 12, 0.92), 0.024, 5, { tint: S.tt });
  if (set === 'metall') {
    g.surf('iron', 6, 4, (u, v) => { const a = Math.PI * (0.1 + u * 0.8), z = lerp(-0.01, -0.15, v); const r = lerp(0.052, 0.034, v); return [-Math.cos(a) * r, 0.02 + Math.sin(a) * lerp(0.046, 0.024, v), z]; }, { back: 0.003, su: 0.15, sv: 0.15, tint: S.t });
    g.surf('iron', 6, 3, (u, v) => { const a = Math.PI + 0.3 + u * (Math.PI - 0.6); return [Math.cos(a) * 0.058, 0.07 + v * 0.17, 0.055 + Math.sin(a) * 0.055]; }, { back: 0.003, su: 0.15, sv: 0.2, tint: S.t });
    for (const y of [0.1, 0.2]) g.geom('brass', sphere(0.0055), { m: M([0, y, -0.004]) });
  }
  g.pop();
}
function fuesse(g, set) { boot(g, set, -0.075, 0.1); boot(g, set, 0.075, -0.1); }

// ------------------------------------------------------------------ Sättel
function saddle(g, o) {
  const s = o.s, Rb = 0.42 * s * (o.wide || 1), L = 0.78 * s, lift = o.lift || 0;
  const R = rng(o.seed || 1);
  const blanketK = o.furBlanket ? 'fur' : 'cloth';
  g.surf(blanketK, 12, 6, (u, v) => { const th = (u - 0.5) * 2.1; return [Rb * Math.sin(th), Rb * (Math.cos(th) - 1) + 0.012 * s, (v - 0.5) * L * 1.15]; }, { su: 2.2 * Rb, sv: L * 1.15, back: 0.012 * s, tint: o.blanket });
  for (const e of [-1, 1]) {
    const th = e * 1.05, pts = [];
    for (let i = 0; i <= 6; i++) pts.push([Rb * Math.sin(th) * 1.01, Rb * (Math.cos(th) - 1) + 0.012 * s, (i / 6 - 0.5) * L * 1.15]);
    g.tube(o.trimK || 'cord', pts, 0.012 * s, 5, { tint: o.trim || 0xd8c8a8 });
  }
  g.push(M([0, lift, 0]));
  const seat = (u, v, off) => {
    const th = (u - 0.5) * 1.2, z = (v - 0.5) * 0.62 * s;
    const e = Math.abs(v - 0.5) * 2, rise = (v < 0.5 ? 0.09 : 0.14) * s * Math.pow(e, 3) * (1 - Math.abs(u - 0.5) * 1.2);
    const r = Rb + 0.035 * s + off;
    return [r * Math.sin(th), r * Math.cos(th) - Rb + rise, z];
  };
  g.surf('leather', 8, 8, (u, v) => seat(u, v, 0), { su: 0.6 * s, sv: 0.62 * s, back: 0.022 * s, tint: o.leather || 0xe8d0b4 });
  for (const e of [-1, 1]) g.surf('leather', 3, 4, (u, v) => { const th = e * (0.62 + u * 0.48), z = (v - 0.5) * 0.44 * s, r = Rb + 0.026 * s; return [r * Math.sin(th), r * Math.cos(th) - Rb, z]; }, { su: 0.3 * s, sv: 0.44 * s, back: 0.008 * s, flip: e < 0, tint: o.leather2 || 0xd8bc9c });
  g.cyl('leather', 0.022 * s, 0.03 * s, 0.07 * s, 8, { m: M([0, 0.08 * s, -0.3 * s], [-0.35, 0, 0]), capTop: true, tint: o.leather || 0xe8d0b4 });
  // Gurt und Schnallen
  for (const e of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 5; i++) { const th = e * (1.0 + i * 0.12); pts.push([(Rb + 0.014 * s) * Math.sin(th), (Rb + 0.014 * s) * Math.cos(th) - Rb, 0.02 * s]); }
    g.tube('leather', pts, () => [0.004 * s, 0.03 * s], 4, { tint: 0xc8a888 });
    const th = e * 1.2; g.cbox('brass', (Rb + 0.02 * s) * Math.sin(th), (Rb + 0.02 * s) * Math.cos(th) - Rb, 0.02 * s, 0.012 * s, 0.045 * s, 0.045 * s);
  }
  if (o.stirrups !== false) for (const e of [-1, 1]) {
    const th = e * 0.75, x = (Rb + 0.04 * s) * Math.sin(th) + e * 0.01 * s, y0 = (Rb + 0.04 * s) * Math.cos(th) - Rb, len = 0.32 * s;
    g.cbox('leather', x, y0 - len / 2, 0.02 * s, 0.006 * s, len, 0.03 * s, { tint: 0xc8a888 });
    const st = [[0, 0, -0.012], [0, -0.03, -0.05], [0, -0.12, -0.058], [0, -0.13, 0], [0, -0.12, 0.058], [0, -0.03, 0.05], [0, 0, 0.012]].map(([a, b, c]) => [x, y0 - len + b * s, 0.02 * s + c * s]);
    g.tube('iron', st, 0.007 * s, 5);
  }
  if (o.handle) {
    const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push([Math.cos(a) * 0.13 * s, 0.07 * s + Math.sin(a) * 0.14 * s, -0.33 * s]); }
    g.tube('iron', pts, 0.011 * s, 6);
    g.tube('leather', pts.slice(3, 6), 0.015 * s, 6, { tint: 0xc8a888 });
  }
  if (o.highBack) g.surf('leather', 5, 3, (u, v) => { const th = (u - 0.5) * 1.0, r = Rb + 0.04 * s; return [r * Math.sin(th), r * Math.cos(th) - Rb + 0.1 * s + v * 0.16 * s, 0.31 * s + v * 0.03 * s]; }, { back: 0.02 * s, su: 0.4 * s, sv: 0.2 * s, tint: o.leather || 0xe8d0b4 });
  if (o.studs) for (let i = 0; i < 10; i++) { const th = (i / 9 - 0.5) * 1.1; const r = Rb + 0.06 * s; g.geom('iron', sphere(0.012 * s), { m: M([r * Math.sin(th), r * Math.cos(th) - Rb + 0.13 * s, 0.31 * s]) }); }
  if (o.plates) for (const e of [-1, 1]) for (let k = 0; k < 3; k++) {
    const th = e * (0.68 + k * 0.17), r = Rb + 0.035 * s + k * 0.004 * s;
    g.surf('iron', 2, 2, (u, v) => { const t = th + e * (u - 0.5) * 0.2; return [r * Math.sin(t), r * Math.cos(t) - Rb, (v - 0.5) * 0.36 * s]; }, { back: 0.005 * s, flip: e < 0, su: 0.2 * s, sv: 0.4 * s, tint: 0xe8e4e0 });
  }
  g.pop();
  if (o.frame) { // Holzgestell (Stegosaurus: Sitz über den Platten; Flugsaurier: Spanten)
    for (const z of [-0.25 * s, 0.25 * s]) {
      const pts = []; for (let i = 0; i <= 8; i++) { const th = (i / 8 - 0.5) * 2.4; pts.push([(Rb + 0.03 * s) * Math.sin(th), (Rb + 0.03 * s) * Math.cos(th) - Rb, z]); }
      g.tube('pole', pts, 0.018 * s, 6, { caps: true, tint: 0xf0dcc4 });
      if (lift) for (const e of [-1, 1]) g.cylAB('pole', [e * 0.2 * s, -0.02 * s, z], [e * 0.16 * s, lift + 0.02 * s, z], 0.016 * s, 0.016 * s, 6, { capTop: true, tint: 0xf0dcc4 });
    }
    if (lift) for (const e of [-1, 1]) g.cylAB('pole', [e * 0.18 * s, lift * 0.6, -0.28 * s], [e * 0.18 * s, lift * 0.6, 0.28 * s], 0.014 * s, 0.014 * s, 6, { capTop: true, capBot: true, tint: 0xf0dcc4 });
  }
  if (o.wings) for (const e of [-1, 1]) g.cylAB('pole', [e * 0.15 * s, 0.02 * s, 0], [e * 0.75 * s, -0.12 * s, 0.05 * s], 0.016 * s, 0.01 * s, 6, { capTop: true, tint: 0xf0dcc4 });
  void R;
}
function platform(g) {
  const s = 1.0, W = 1.7, D = 1.7, y = 0.22;
  const Rb = 1.2;
  for (const z of [-0.6, 0, 0.6]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const th = (i / 8 - 0.5) * 1.6; pts.push([Rb * Math.sin(th), Rb * (Math.cos(th) - 1) + 0.05, z]); }
    g.tube('pole', pts, 0.04, 6, { caps: true, tint: 0xf0dcc4 });
    for (const e of [-1, 1]) g.cylAB('pole', [e * 0.55, -0.1, z], [e * 0.55, y, z], 0.035, 0.035, 6, { capTop: true, tint: 0xf0dcc4 });
  }
  const R = rng(9);
  for (let i = 0; i < 9; i++) { const x = -W / 2 + (i + 0.5) * (W / 9); g.bbox('timber', x - W / 18 + 0.004, y, -D / 2, x + W / 18 - 0.004, y + 0.045, D / 2, 0.006, { grain: 'z', tint: [0.9 + R() * 0.1, 0.86 + R() * 0.1, 0.8 + R() * 0.1] }); }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.cylAB('pole', [x * (W / 2 - 0.05), y, z * (D / 2 - 0.05)], [x * (W / 2 - 0.05), y + 0.6, z * (D / 2 - 0.05)], 0.03, 0.028, 6, { capTop: true, tint: 0xf0dcc4 });
  const top = y + 0.56, c = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, z]) => [x * (W / 2 - 0.05), top, z * (D / 2 - 0.05)]);
  for (let i = 0; i < 4; i++) g.cylAB('pole', c[i], c[i + 1], 0.022, 0.022, 6, { tint: 0xf0dcc4 });
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[i + 1]; g.tube('cord', [0, 0.25, 0.5, 0.75, 1].map((t) => [lerp(a[0], b[0], t), top - 0.25 - Math.sin(t * Math.PI) * 0.05, lerp(a[2], b[2], t)]), 0.008, 4); }
  for (const e of [-1, 1]) g.tube('leather', [[e * 0.55, -0.1, 0.3], [e * 0.95, -0.55, 0.3], [e * 1.1, -1.0, 0.3]], () => [0.006, 0.05], 4, { tint: 0xc8a888 });
  g.lathe('timber', [[0.0, 0], [0.16, 0], [0.18, 0.05], [0.18, 0.3], [0.16, 0.35], [0, 0.35]], 10, { m: M([0.5, y + 0.045, 0.5]), tint: 0xe8d8c4 });
  g.cbox('timber', -0.45, y + 0.045 + 0.15, -0.45, 0.4, 0.3, 0.3, { tint: 0xf0e0cc });
  void s;
}
const SADDLES = {
  raptor: { s: 0.8, blanket: 0xb05a40 },
  parasaur: { s: 1.0, blanket: 0x6a8a5a },
  trike: { s: 1.25, blanket: 0x4a6a8a, handle: true },
  ptera: { s: 0.9, blanket: 0x8a7a5a, stirrups: false, frame: true, wings: true },
  stego: { s: 1.25, blanket: 0x7a5a8a, frame: true, lift: 0.22 },
  smilodon: { s: 0.85, blanket: 0x9a7a4a, trimK: 'fur', trim: 0xf0e4d4 },
  anky: { s: 1.3, blanket: 0x5a6a5a, plates: true, wide: 1.2 },
  mammut: { s: 1.55, furBlanket: true, blanket: 0xf0e0cc, handle: true, wide: 1.15 },
  rex: { s: 1.6, blanket: 0x8a2a20, handle: true, studs: true, highBack: true, plates: true },
  spino: { s: 1.6, blanket: 0x2a5a6a, handle: true, highBack: true },
};

// ------------------------------------------------------------------ Export
export const GEAR_BUILDERS = {};
for (const set of ['stoff', 'fell', 'pelz', 'metall']) {
  GEAR_BUILDERS[`${set}_kopf`] = (g) => kopf(g, set);
  GEAR_BUILDERS[`${set}_brust`] = (g) => brust(g, set);
  GEAR_BUILDERS[`${set}_haende`] = (g) => haende(g, set);
  GEAR_BUILDERS[`${set}_beine`] = (g) => beine(g, set);
  GEAR_BUILDERS[`${set}_fuesse`] = (g) => fuesse(g, set);
}
for (const [sp, o] of Object.entries(SADDLES)) {
  GEAR_BUILDERS[`sattel_${sp}`] = (g) => { const h = 0.42 * o.s * (o.wide || 1) * 1.05; g.push(M([0, h, 0])); saddle(g, o); g.pop(); };
}
GEAR_BUILDERS.sattel_brachio = (g) => { g.push(M([0, 1.1, 0])); platform(g); g.pop(); };
