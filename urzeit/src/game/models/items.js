// Urzeit – Gegenstandsmodelle: Werkzeuge, Waffen, Rohstoffe, Nahrung, Munition (+ Kleidung/Sättel aus gear.js).
// Gehaltene Dinge: Griffpunkt im Ursprung, Stiel entlang +Y, Klinge/Spitze nach −Z (Schusswaffen: Lauf nach −Z).
// Bodenmodelle (userData.ground = true): liegen mit y = 0 auf dem Boden, Mitte im Ursprung.
import * as THREE from 'three';
import { Geo, M, col } from './geo.js';
import { mat, glowMat, glassMat } from './materials.js';
import { rng, N } from './util.js';
import { makeFire, makeGlow } from './fx.js';
import { getTex } from './textures.js';
import { GEAR_BUILDERS } from './gear.js';
import { createStructureModel, STRUCTURE_INFO } from './structures.js';

const vary = (R, base, a = 0.12) => { const c = col(base); const f = 1 - a / 2 + R() * a; return [c[0] * f, c[1] * f, c[2] * f]; };
const POLE = 0xfff8ec, WALNUT = 0xd2b49a, ASH = 0xfff4e4;
const V = (...a) => new THREE.Vector3(...a);
// Basis-Matrix: Spalten = Bild der lokalen Achsen
const basis = (x, y, z, p = [0, 0, 0]) => new THREE.Matrix4().makeBasis(V(...x), V(...y), V(...z)).setPosition(...p);
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ Hilfen
// Geschlagene Klinge/Spitze: Umriss in einer Ebene, Grat in der Mitte, facettiert.
// plane 'x': Umriss [z, y], Dicke entlang x; 'z': Umriss [x, y]; 'y': Umriss [x, z]
function knapped(g, key, out, plane, depth, opt = {}) {
  const R = rng(opt.seed || 7);
  const to = plane === 'x' ? (a, b, d) => [d, b, a] : plane === 'y' ? (a, b, d) => [a, d, b] : (a, b, d) => [a, b, d];
  const ax = plane === 'x' ? [1, 0, 0] : plane === 'y' ? [0, 1, 0] : [0, 0, 1];
  const n = out.length;
  let cx = 0, cy = 0;
  for (const p of out) { cx += p[0]; cy += p[1]; }
  cx /= n; cy /= n;
  if (opt.c) { cx = opt.c[0]; cy = opt.c[1]; }
  const edge = typeof opt.edge === 'function' ? opt.edge : () => opt.edge || 0;
  const jit = opt.jit ?? 0.18;
  const o = { tint: opt.tint, us: opt.us || 4, m: opt.m };
  for (const s of [1, -1]) {
    const C = to(cx, cy, s * depth);
    const want = ax.map((q) => q * s);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = out[i], b = out[j];
      const ea = edge(i), eb = edge(j);
      const k = 0.38 + R() * 0.24;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dk = (ea + eb) / 2 + (depth - (ea + eb) / 2) * k * (1 - jit + R() * jit * 2);
      const Mp = to(mx + (cx - mx) * k, my + (cy - my) * k, s * dk);
      const A = to(a[0], a[1], s * ea), B = to(b[0], b[1], s * eb);
      g.polyOut(key, [A, B, Mp], want, o);
      g.polyOut(key, [B, C, Mp], want, o);
      g.polyOut(key, [C, A, Mp], want, o);
      if (s > 0 && (ea > 0 || eb > 0)) {
        const nx = b[1] - a[1], ny = -(b[0] - a[0]);
        const w = plane === 'x' ? [0, -nx, -ny] : plane === 'y' ? [-nx, 0, -ny] : [-nx, -ny, 0];
        const sgn = (cx - mx) * nx + (cy - my) * ny > 0 ? 1 : -1; // nach außen
        g.polyOut(key, [to(a[0], a[1], ea), to(b[0], b[1], eb), to(b[0], b[1], -eb), to(a[0], a[1], -ea)], w.map((q) => q * sgn), o);
      }
    }
  }
}
// Kristall: n-eckige Säule entlang +Y mit Spitze, flach schattiert
function shard(g, key, m, r, len, opt = {}) {
  const n = opt.n || 6, R = rng(opt.seed || 3), tip = opt.tip ?? 0.3;
  const w = Array.from({ length: n }, () => 0.85 + R() * 0.3);
  const ph = R() * 6.28;
  const ring = (y, f) => w.map((q, i) => { const a = ph + (i / n) * Math.PI * 2; return [Math.cos(a) * r * q * f, y, Math.sin(a) * r * q * f]; });
  const b = ring(0, 1), t = ring(len * (1 - tip), opt.flare ?? 1.06);
  const apex = [(R() - 0.5) * r * 0.5, len, (R() - 0.5) * r * 0.5];
  const o = { m, tint: opt.tint, us: opt.us || 4 };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = ph + ((i + 0.5) / n) * Math.PI * 2, out = [Math.cos(a), 0, Math.sin(a)];
    g.polyOut(key, [b[i], b[j], t[j], t[i]], out, o);
    g.polyOut(key, [t[i], t[j], apex], [out[0], 0.8, out[2]], o);
  }
  if (!opt.noBottom) g.polyOut(key, b.slice(), [0, -1, 0], o);
}
// Schnur-Wicklung (Wendel) um die Y-Achse
function lash(g, y0, y1, r, turns, opt = {}) {
  const pts = [], n = Math.max(6, Math.round(turns * 6));
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2 + (opt.ph || 0); pts.push([Math.cos(a) * r, y0 + (y1 - y0) * t, Math.sin(a) * r]); }
  g.tube(opt.key || 'cord', pts, opt.w || 0.0032, 4, { m: opt.m, tint: opt.tint });
}
// Holzstiel als leicht gebogenes Rohr
function haft(g, y0, y1, r0, r1, opt = {}) {
  const R = rng(opt.seed || 5), n = opt.n || 5, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([(R() - 0.5) * (opt.bend ?? 0.006), y0 + (y1 - y0) * t, (R() - 0.5) * (opt.bend ?? 0.006) + (opt.curve ? opt.curve(t) : 0)]); }
  const rr = (t) => { const r = r0 + (r1 - r0) * t; return opt.oval ? [r, r * opt.oval] : r; };
  g.tube(opt.key || 'pole', pts, rr, opt.radial || 7, { caps: true, tint: opt.tint ?? POLE, m: opt.m });
}
const ring = (cx, cy, cz, r, n = 16, plane = 'y') => {
  const p = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
    p.push(plane === 'y' ? [cx + c, cy, cz + s] : plane === 'x' ? [cx, cy + c, cz + s] : [cx + c, cy + s, cz]);
  }
  return p;
};
function disk(g, key, center, normal, r, seg = 8, opt = {}) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...normal).normalize());
  const m = new THREE.Matrix4().compose(V(...center), q, V(1, 1, 1));
  g.cyl(key, r, r, 0.001, seg, { ...opt, m, capTop: true, y0: -0.001 });
}
function log(g, A, B, r, seed, opt = {}) {
  g.cylAB('bark', A, B, r, r * 0.93, 7, { wobble: 0.18, rings: 2, tint: opt.tint });
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  disk(g, 'timber', A, d.map((q) => -q), r * 0.97, 7, { tint: 0xfff0dc });
  disk(g, 'timber', B, d, r * 0.9, 7, { tint: 0xfff0dc });
}
const sphere = (r, w = 7, h = 5) => new THREE.SphereGeometry(r, w, h);

// ------------------------------------------------------------------ Werkzeuge & Waffen
const B = {};
const HELD = {}; // id → Ansicht im Symbol: 'tool' | 'gun' | 'shield' | 'bow' | 'flat'

HELD.steinaxt = 'tool';
B.steinaxt = (g) => {
  haft(g, -0.12, 0.6, 0.019, 0.022, { seed: 11, curve: (t) => Math.sin(t * Math.PI) * 0.008 });
  const head = [[0.05, 0.02], [0.025, 0.032], [-0.03, 0.04], [-0.095, 0.054], [-0.132, 0.058], [-0.15, 0.03], [-0.155, 0], [-0.15, -0.03], [-0.132, -0.058], [-0.095, -0.054], [-0.03, -0.04], [0.025, -0.032], [0.05, -0.02]];
  knapped(g, 'flint', head, 'x', 0.021, { m: M([0, 0.5, 0]), c: [-0.02, 0], edge: (i) => (i <= 2 || i >= 10 ? 0.012 : 0.0015), seed: 21, us: 5 });
  lash(g, 0.43, 0.465, 0.024, 4, { ph: 0.3 });
  lash(g, 0.535, 0.57, 0.024, 4, { ph: 1.1 });
  for (const s of [1, -1]) {
    g.tube('cord', [[0.023 * s, 0.445, 0.024], [0.025 * s, 0.5, 0.0], [0.023 * s, 0.555, -0.024]], 0.0034, 4);
    g.tube('cord', [[0.023 * s, 0.445, -0.024], [0.025 * s, 0.5, 0.0], [0.023 * s, 0.555, 0.024]], 0.0034, 4);
  }
};
HELD.steinpicke = 'tool';
B.steinpicke = (g) => {
  haft(g, -0.12, 0.62, 0.019, 0.023, { seed: 12 });
  const head = [[0.07, 0.014], [0.04, 0.03], [0.0, 0.036], [-0.06, 0.03], [-0.12, 0.016], [-0.175, 0.002], [-0.12, -0.014], [-0.06, -0.028], [0.0, -0.036], [0.04, -0.03], [0.07, -0.014]];
  knapped(g, 'rock', head, 'x', 0.024, { m: M([0, 0.53, 0], [0.12, 0, 0]), c: [0.0, 0], edge: (i) => (i === 5 ? 0.001 : i === 0 || i === 10 ? 0.01 : 0.006), seed: 31, us: 6, tint: 0xe8e2da });
  lash(g, 0.48, 0.505, 0.025, 3, { ph: 0.2 });
  lash(g, 0.56, 0.585, 0.025, 3, { ph: 0.9 });
  for (const s of [1, -1]) g.tube('cord', [[0.024 * s, 0.49, 0.024], [0.027 * s, 0.533, 0], [0.024 * s, 0.575, -0.024]], 0.0034, 4);
};
HELD.speer = 'tool';
B.speer = (g) => {
  haft(g, -0.95, 1.14, 0.0165, 0.0145, { seed: 13, n: 7, bend: 0.01 });
  const tip = [[0, 0.24], [0.021, 0.16], [0.027, 0.09], [0.019, 0.035], [0.011, 0.0], [-0.011, 0.0], [-0.019, 0.035], [-0.027, 0.09], [-0.021, 0.16]];
  knapped(g, 'flint', tip, 'z', 0.008, { m: M([0, 1.12, 0]), c: [0, 0.08], seed: 41, us: 6 });
  lash(g, 1.1, 1.16, 0.017, 7, { ph: 0.4 });
  // Faserquaste
  const R = rng(14);
  for (let i = 0; i < 6; i++) { const a = R() * 6.28; g.tube('cord', [[0, 1.1, 0], [Math.cos(a) * 0.02, 1.07, Math.sin(a) * 0.02], [Math.cos(a) * 0.03, 1.0 - R() * 0.03, Math.sin(a) * 0.03]], 0.002, 3, { tint: 0xd8c8a8 }); }
};
HELD.keule = 'tool';
B.keule = (g) => {
  g.lathe('pole', [[0.0, -0.13], [0.018, -0.128], [0.024, -0.115], [0.021, -0.09], [0.02, 0.05], [0.023, 0.18], [0.032, 0.3], [0.046, 0.41], [0.056, 0.49], [0.054, 0.56], [0.04, 0.605], [0.0, 0.62]], 9, { tint: 0xf0e2cc });
  const R = rng(15);
  for (let i = 0; i < 6; i++) {
    const a = R() * 6.28, y = 0.36 + R() * 0.2, r = y > 0.45 ? 0.05 : 0.038;
    g.rock('bark', 0.016, 0.03, 0.016, { m: M([Math.cos(a) * r, y - 0.015, Math.sin(a) * r], [0, -a, 0.9]), seed: 60 + i, detail: 0, amp: 0.3, tint: 0xd8c8b4 });
  }
  lash(g, -0.09, 0.1, 0.0225, 9, { key: 'leather', w: 0.0045, tint: 0xd8c0a8 });
};
HELD.schleuder = 'tool';
B.schleuder = (g) => {
  g.tube('pole', [[0, -0.09, 0], [0.002, -0.02, 0], [0, 0.05, 0]], 0.0135, 7, { caps: true, tint: 0xf0dcc4 });
  for (const s of [1, -1]) g.tube('pole', [[0, 0.04, 0], [0.018 * s, 0.085, 0], [0.04 * s, 0.13, 0], [0.046 * s, 0.17, 0]], (t) => 0.012 - t * 0.003, 6, { caps: true, tint: 0xf0dcc4 });
  lash(g, -0.07, 0.03, 0.0145, 10, { key: 'leather', w: 0.0035, tint: 0xe0c8b0 });
  // Sehnenbänder und Lederschlaufe mit Stein (zum Schützen hin, +Z)
  for (const s of [1, -1]) {
    lash(g, 0.15, 0.165, 0.0105, 3, { m: M([0.046 * s, 0, 0]), w: 0.0025 });
    g.tube('cord', [[0.046 * s, 0.16, 0.004], [0.036 * s, 0.158, 0.07], [0.016 * s, 0.156, 0.13]], 0.0032, 4, { tint: 0xc8a888 });
  }
  g.surf('leather', 4, 2, (u, v) => { const x = (u - 0.5) * 0.04, z = 0.13 + (v - 0.5) * 0.03; return [x, 0.156 - Math.cos((u - 0.5) * 3) * 0.006 + 0.006, z + Math.sin(u * Math.PI) * 0.01]; }, { back: 0.002, su: 0.05, sv: 0.03 });
  g.rock('rock', 0.014, 0.022, 0.014, { m: M([0, 0.148, 0.137]), seed: 77, detail: 0 });
};
HELD.bogen = 'bow';
B.bogen = (g) => {
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = i / 8 - 1; pts.push([0, t * 0.74, 0.155 * Math.pow(Math.abs(t), 1.8) - 0.004 * (1 - Math.abs(t))]); }
  g.tube('pole', pts, (t) => { const u = Math.abs(t * 2 - 1); const grip = u < 0.12 ? 1 : 0; return [lerp(0.017, 0.006, u) + grip * 0.004, lerp(0.016, 0.007, u) + grip * 0.001]; }, 6, { caps: true, tint: 0xf6e4c8 });
  lash(g, -0.07, 0.07, 0.019, 9, { key: 'leather', w: 0.004, tint: 0xd8b898 });
  g.cylAB('cord', [0, -0.728, 0.152], [0, 0.728, 0.152], 0.0022, 0.0022, 4, { tint: 0xeee0c8 });
  for (const s of [1, -1]) lash(g, 0.7 * s - 0.012, 0.7 * s + 0.012, 0.0075, 3, { m: M([0, 0, 0.13]), w: 0.0022 });
};
HELD.fackel = 'tool';
B.fackel = (g) => {
  haft(g, -0.24, 0.47, 0.016, 0.021, { seed: 16 });
  g.cyl('cloth', 0.03, 0.036, 0.15, 8, { y0: 0.4, wobble: 0.25, rings: 3, tint: 0x9a8670 });
  g.lathe('char', [[0.036, 0.548], [0.032, 0.565], [0.018, 0.578], [0.0, 0.582]], 8);
  lash(g, 0.41, 0.425, 0.032, 2);
  lash(g, 0.5, 0.515, 0.036, 2, { ph: 1 });
};
HELD.sichel = 'tool';
B.sichel = (g) => {
  const cy = 0.16, cz = -0.12, r = 0.12, pts = [[0, -0.11, 0.004], [0, -0.03, 0.0], [0, 0.04, -0.004]];
  for (let i = 0; i <= 13; i++) { const th = -0.75 + (i / 13) * 3.6; pts.push([0, cy + r * Math.sin(th), cz + r * Math.cos(th)]); }
  g.tube('pole', pts, (t, i) => (i < 3 ? 0.017 : [lerp(0.019, 0.006, (i - 3) / 13), lerp(0.012, 0.005, (i - 3) / 13)]), 6, { caps: true, tint: 0xf0dcc0 });
  lash(g, -0.1, 0.03, 0.018, 8, { key: 'leather', w: 0.0038, tint: 0xd8bc9c });
  // Feuerstein-Zähne an der Innenkante
  for (let k = 0; k < 7; k++) {
    const th = 0.05 + k * 0.36, rr = r - 0.017;
    const p = [0, cy + rr * Math.sin(th), cz + rr * Math.cos(th)];
    const m = new THREE.Matrix4().makeRotationX(-th).setPosition(...p);
    knapped(g, 'flint', [[0.006, -0.004], [-0.014, -0.006], [-0.016, 0.0], [-0.012, 0.006], [0.006, 0.004]], 'x', 0.003, { m, seed: 90 + k, c: [-0.004, 0], us: 8 });
  }
};
HELD.metallaxt = 'tool';
B.metallaxt = (g) => {
  haft(g, -0.13, 0.6, 0.0165, 0.0145, { seed: 17, oval: 0.78, curve: (t) => Math.sin(t * Math.PI * 1.3) * 0.012, tint: ASH });
  g.lathe('pole', [[0.0, -0.135], [0.019, -0.13], [0.021, -0.11], [0.016, -0.08]], 7, { squash: 0.8, tint: ASH });
  const th = (z) => (z > -0.02 ? 0.0185 : lerp(0.0185, 0.0055, Math.min(1, (-0.02 - z) / 0.07)));
  const body = [[0.05, 0.026], [0.03, 0.031], [0.0, 0.033], [-0.03, 0.03], [-0.06, 0.04], [-0.09, 0.058], [-0.09, -0.064], [-0.06, -0.044], [-0.03, -0.032], [0.0, -0.034], [0.03, -0.032], [0.05, -0.027]];
  const edge = [[-0.09, 0.058], [-0.104, 0.066], [-0.116, 0.052], [-0.121, 0.0], [-0.118, -0.05], [-0.106, -0.074], [-0.09, -0.064]];
  const head = M([0, 0.535, 0]);
  g.prism('iron', body, 'x', -1, 1, { m: head, warp: (x, y, z) => [x * th(z), y, z], skipEdge: (i) => i === 5, us: 4, tint: 0xe8e4de });
  g.prism('steel', edge, 'x', -1, 1, { m: head, warp: (x, y, z) => [x * lerp(0.0055, 0.0012, (-0.09 - z) / 0.031), y, z], skipEdge: (i) => i === 6, us: 4 });
  g.cbox('steel', 0, 0.567, 0, 0.004, 0.006, 0.026, { tint: 0xc8c0b8 }); // Keil
};
HELD.metallpicke = 'tool';
B.metallpicke = (g) => {
  haft(g, -0.13, 0.62, 0.017, 0.016, { seed: 18, oval: 0.8, tint: ASH });
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, z = lerp(0.2, -0.27, t), y = 0.565 + 0.02 * Math.sin(t * Math.PI) - (t > 0.6 ? (t - 0.6) * 0.09 : 0); pts.push([0, y, z]); }
  g.tube('iron', pts, (t) => { const m = 1 - Math.pow(Math.abs(t - 0.45) / 0.55, 1.6); return t < 0.45 ? [lerp(0.016, 0.018, m), lerp(0.004, 0.021, m)] : [lerp(0.0015, 0.018, m), lerp(0.0015, 0.021, m)]; }, 8, { caps: true, tint: 0xe8e4de });
  g.cyl('iron', 0.023, 0.023, 0.07, 10, { y0: 0.53, capTop: true, tint: 0xd8d4ce });
};
HELD.machete = 'tool';
B.machete = (g) => {
  const blade = [[0.012, 0.08], [0.012, 0.5], [0.003, 0.555], [-0.018, 0.585], [-0.04, 0.588], [-0.053, 0.565], [-0.054, 0.5], [-0.046, 0.3], [-0.036, 0.12], [-0.03, 0.08]];
  const th = (z) => lerp(0.0006, 0.0034, Math.max(0, Math.min(1, (z + 0.054) / 0.066)));
  g.prism('steel', blade, 'x', -1, 1, { warp: (x, y, z) => [x * th(z), y, z], us: 3, tint: 0xf0ece6 });
  const grip = [[0.016, -0.095], [0.02, -0.07], [0.017, 0.0], [0.015, 0.07], [0.014, 0.077], [-0.03, 0.077], [-0.027, 0.05], [-0.021, 0.0], [-0.025, -0.07], [-0.02, -0.095]];
  g.prism('timber', grip, 'x', -0.0125, 0.0125, { us: 1, grain: 'y', tint: WALNUT });
  g.cbox('iron', -0.008, 0.079, 0, 0.05, 0.006, 0.03, { tint: 0xd8d0c8 });
  for (const y of [-0.06, 0.0, 0.05]) g.cylAB('brass', [-0.0135, y, -0.004], [0.0135, y, -0.004], 0.004, 0.004, 6, { capTop: true, capBot: true });
};
HELD.armbrust = 'gun';
B.armbrust = (g) => {
  g.push(M([0, 0.055, -0.01]));
  const stock = [[-0.42, 0.03], [-0.42, 0.066], [0.08, 0.066], [0.36, 0.044], [0.372, -0.074], [0.33, -0.084], [0.1, -0.01], [0.04, -0.012], [0.03, -0.105], [-0.012, -0.11], [-0.008, -0.004], [-0.2, 0.018]];
  g.prism('timber', stock, 'x', -0.021, 0.021, { us: 1, grain: 'z', tint: WALNUT });
  g.cbox('iron', 0, 0.068, -0.2, 0.012, 0.004, 0.44, { tint: 0xc8c0b8 }); // Rinne
  const prod = [];
  for (let i = 0; i <= 12; i++) { const t = i / 6 - 1; prod.push([t * 0.33, 0.058, -0.405 + 0.075 * t * t]); }
  g.tube('blued', prod, (t) => { const u = Math.abs(t * 2 - 1); return [lerp(0.009, 0.006, u), lerp(0.022, 0.012, u)]; }, 6, { caps: true });
  for (const s of [1, -1]) g.cylAB('cord', [0.328 * s, 0.058, -0.33], [0.01 * s, 0.072, -0.06], 0.0022, 0.0022, 4);
  g.cylAB('bone', [-0.018, 0.072, -0.06], [0.018, 0.072, -0.06], 0.012, 0.012, 8, { capTop: true, capBot: true });
  for (const z of [-0.39, -0.42]) g.cbox('iron', 0, 0.058, z, 0.05, 0.03, 0.008);
  const st = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; st.push([Math.cos(a) * 0.05, 0.045 - Math.sin(a) * 0.012, -0.43 - Math.sin(a) * 0.08]); }
  g.tube('iron', st, 0.0055, 5);
  g.tube('iron', [[0, -0.008, 0.02], [0, -0.03, 0.018], [0, -0.045, 0.026]], 0.0035, 4);
  g.tube('iron', [[0, -0.008, -0.01], [0, -0.05, 0.0], [0, -0.055, 0.03], [0, -0.04, 0.05], [0, -0.012, 0.05]], 0.0025, 4);
  g.pop();
};
HELD.revolver = 'gun';
B.revolver = (g) => {
  g.push(M([0, 0.03, -0.06]));
  g.prism('blued', [[-0.04, 0.098], [0.058, 0.098], [0.074, 0.084], [0.07, 0.05], [0.055, 0.03], [0.04, 0.03], [0.03, 0.042], [-0.04, 0.042]], 'x', -0.0105, 0.0105, { us: 3 });
  g.lathe('blued', [[0.0, -0.029], [0.016, -0.029], [0.0195, -0.025], [0.0195, 0.025], [0.017, 0.029], [0.0, 0.029]], 12, { m: M([0, 0.068, -0.002], [Math.PI / 2, 0, 0]) });
  g.cylAB('blued', [0, 0.08, -0.04], [0, 0.08, -0.185], 0.0085, 0.008, 10, { capTop: true });
  disk(g, 'rubber', [0, 0.08, -0.1855], [0, 0, -1], 0.0042, 8);
  g.cylAB('blued', [0, 0.063, -0.035], [0, 0.063, -0.13], 0.0048, 0.0048, 6, { capTop: true });
  g.cbox('blued', 0, 0.09, -0.177, 0.003, 0.006, 0.008);
  g.prism('blued', [[0.06, 0.098], [0.072, 0.1], [0.085, 0.118], [0.078, 0.121], [0.064, 0.108]], 'x', -0.004, 0.004);
  g.prism('timber', [[0.032, 0.036], [0.07, 0.043], [0.085, -0.02], [0.092, -0.074], [0.076, -0.086], [0.042, -0.081], [0.036, -0.03], [0.026, 0.018]], 'x', -0.0145, 0.0145, { us: 1, grain: 'y', tint: WALNUT });
  g.prism('blued', [[0.07, 0.044], [0.074, 0.046], [0.096, -0.074], [0.092, -0.076]], 'x', -0.0148, 0.0148);
  g.tube('blued', [[0, 0.032, 0.022], [0, 0.016, 0.014], [0, 0.002, 0.018], [0, -0.006, 0.032], [0, 0.004, 0.048], [0, 0.024, 0.052]], 0.0024, 5);
  g.tube('blued', [[0, 0.035, 0.034], [0, 0.02, 0.031], [0, 0.009, 0.036]], 0.0021, 4);
  g.tube('iron', ring(0, -0.088, 0.084, 0.007, 8, 'x'), 0.0015, 3);
  g.pop();
};
HELD.gewehr = 'gun';
B.gewehr = (g) => {
  g.push(M([0, 0.02, -0.075]));
  const S = [[0.42, -0.018, 0.022, 0.064], [0.3, 0.0, 0.021, 0.054], [0.16, 0.024, 0.019, 0.036], [0.06, 0.04, 0.017, 0.023], [-0.02, 0.05, 0.019, 0.027], [-0.12, 0.052, 0.02, 0.024], [-0.3, 0.056, 0.019, 0.02], [-0.44, 0.06, 0.016, 0.015]];
  g.tube('timber', S.map((s) => [0, s[1], s[0]]), S.map((s) => [s[2], s[3]]), 9, { caps: true, tint: WALNUT });
  g.tube('timber', [[0, 0.035, 0.06], [0, 0.0, 0.07], [0, -0.045, 0.088]], [[0.016, 0.02], [0.016, 0.021], [0.017, 0.019]], 8, { caps: true, tint: WALNUT });
  g.tube('rubber', [[0, -0.018, 0.421], [0, -0.018, 0.432]], [[0.0225, 0.065], [0.0225, 0.065]], 9, { caps: true });
  g.cylAB('blued', [0, 0.085, -0.08], [0, 0.085, -0.705], 0.011, 0.0085, 10, { capTop: true });
  disk(g, 'rubber', [0, 0.085, -0.7055], [0, 0, -1], 0.0042, 8);
  g.cylAB('blued', [0, 0.085, 0.065], [0, 0.085, -0.1], 0.0145, 0.0145, 10, { capTop: true, capBot: true });
  g.cylAB('steel', [0.012, 0.087, 0.05], [0.048, 0.068, 0.056], 0.0035, 0.0035, 6);
  g.geom('steel', sphere(0.0075), { m: M([0.05, 0.066, 0.057]) });
  g.lathe('blued', [[0.0, -0.15], [0.017, -0.15], [0.019, -0.13], [0.017, -0.11], [0.012, -0.08], [0.012, 0.1], [0.016, 0.13], [0.021, 0.16], [0.021, 0.18], [0.0, 0.18]], 12, { m: M([0, 0.137, -0.03], [-Math.PI / 2, 0, 0]) });
  disk(g, 'glossy', [0, 0.137, -0.2105], [0, 0, -1], 0.017, 10, { tint: 0x3a5a6a });
  disk(g, 'glossy', [0, 0.137, 0.1205], [0, 0, 1], 0.014, 10, { tint: 0x3a5a6a });
  g.cylAB('blued', [0, 0.148, -0.03], [0, 0.158, -0.03], 0.008, 0.008, 8, { capTop: true });
  g.cylAB('blued', [0.012, 0.137, -0.03], [0.022, 0.137, -0.03], 0.007, 0.007, 8, { capTop: true });
  for (const z of [-0.08, 0.04]) { g.cbox('blued', 0, 0.112, z, 0.012, 0.03, 0.014); g.tube('blued', ring(0, 0.137, z, 0.0135, 10, 'z'), 0.0025, 4); }
  g.tube('blued', [[0, 0.04, 0.04], [0, 0.015, 0.032], [0, 0.002, 0.038], [0, 0.0, 0.06], [0, 0.012, 0.08], [0, 0.035, 0.086]], 0.0025, 5);
  g.tube('blued', [[0, 0.045, 0.052], [0, 0.03, 0.05], [0, 0.018, 0.055]], 0.0021, 4);
  g.cbox('blued', 0, 0.098, -0.695, 0.003, 0.008, 0.01);
  g.cylAB('blued', [0, 0.085, -0.44], [0, 0.085, -0.455], 0.013, 0.013, 8);
  g.tube('iron', ring(0, -0.008, -0.34, 0.008, 8, 'x'), 0.0018, 3);
  g.tube('iron', ring(0, -0.068, 0.3, 0.008, 8, 'x'), 0.0018, 3);
  g.pop();
};
HELD.fernglas = 'flat';
B.fernglas = (g) => {
  for (const s of [1, -1]) {
    const x = 0.034 * s;
    const m = M([x, 0.02, 0], [-Math.PI / 2, 0, 0]);
    g.lathe('brass', [[0.0, -0.075], [0.014, -0.075], [0.016, -0.07], [0.016, -0.05], [0.019, -0.048]], 10, { m, tint: 0x6a645a });
    g.lathe('leather', [[0.019, -0.048], [0.02, -0.03], [0.022, 0.03], [0.024, 0.045]], 10, { m, tint: 0x8a7a6a });
    g.lathe('brass', [[0.024, 0.045], [0.026, 0.05], [0.026, 0.07], [0.023, 0.072], [0.0, 0.072]], 10, { m });
    disk(g, 'glossy', [x, 0.02, -0.0725], [0, 0, -1], 0.022, 10, { tint: 0x2a4a5a });
    disk(g, 'glossy', [x, 0.02, 0.0755], [0, 0, 1], 0.011, 8, { tint: 0x2a4a5a });
  }
  for (const z of [-0.035, 0.05]) g.cbox('brass', 0, 0.02, z, 0.05, 0.008, 0.012, { tint: 0x7a7060 });
  g.cylAB('brass', [0, 0.02, -0.05], [0, 0.02, 0.062], 0.008, 0.008, 8, { capTop: true, capBot: true });
  g.cylAB('brass', [0, 0.02, 0.025], [0, 0.02, 0.04], 0.012, 0.012, 12, { capTop: true, capBot: true });
  g.tube('leather', [[-0.058, 0.03, -0.04], [-0.07, -0.04, -0.06], [0, -0.1, -0.05], [0.07, -0.04, -0.06], [0.058, 0.03, -0.04]], () => [0.008, 0.0015], 4, { tint: 0xa08870 });
};
HELD.holzschild = 'shield';
B.holzschild = (g) => {
  const R = rng(19), RAD = 0.34, z0 = -0.068, z1 = -0.046;
  for (let i = 0; i < 5; i++) {
    const x0 = -RAD + i * 0.136 + 0.0015, x1 = x0 + 0.133, pts = [];
    const k = 6;
    for (let j = 0; j <= k; j++) { const x = lerp(x0, x1, j / k); pts.push([x, -Math.sqrt(Math.max(0, RAD * RAD - x * x))]); }
    for (let j = k; j >= 0; j--) { const x = lerp(x0, x1, j / k); pts.push([x, Math.sqrt(Math.max(0, RAD * RAD - x * x))]); }
    const clean = pts.filter((p, idx) => idx === 0 || Math.hypot(p[0] - pts[idx - 1][0], p[1] - pts[idx - 1][1]) > 1e-4);
    g.prism('timber', clean, 'z', z0, z1, { grain: 'y', us: 1, tint: vary(R, 0xf4e6d2, 0.14) });
  }
  const rim = ring(0, 0, z0 / 2 + z1 / 2, RAD, 28, 'z');
  g.tube('leather', rim, () => [0.013, 0.006], 5, { tint: 0xd8bca0 });
  g.lathe('iron', [[0.08, 0], [0.075, 0.012], [0.055, 0.03], [0.02, 0.042], [0.0, 0.044]], 12, { m: M([0, 0, z0], [-Math.PI / 2, 0, 0]), tint: 0xe0dcd6 });
  for (const y of [-0.17, 0.17]) {
    g.cbox('timber', 0, y, z1 + 0.008, 0.5, 0.06, 0.016, { tint: 0xe8d8c4 });
    for (const x of [-0.2, -0.07, 0.07, 0.2]) g.cylAB('iron', [x, y, z0 - 0.003], [x, y, z0 + 0.001], 0.006, 0.006, 6, { capBot: true });
  }
  g.cylAB('pole', [0, -0.07, 0.0], [0, 0.07, 0.0], 0.014, 0.014, 7, { tint: 0xf0dcc4 });
  lash(g, -0.06, 0.06, 0.0155, 8, { key: 'leather', w: 0.004, tint: 0xd0b090 });
  for (const y of [-0.075, 0.075]) g.cbox('timber', 0, y, -0.019, 0.03, 0.02, 0.04, { tint: 0xe8d8c4 });
};

// ------------------------------------------------------------------ Rohstoffe
B.holz = (g) => {
  log(g, [-0.26, 0.045, -0.05], [0.25, 0.04, -0.07], 0.045, 1);
  log(g, [-0.22, 0.045, 0.06], [0.27, 0.042, 0.04], 0.042, 2, { tint: 0xf0e8e0 });
  log(g, [-0.24, 0.12, 0.0], [0.24, 0.118, -0.02], 0.04, 3);
};
B.stein = (g) => {
  g.rock('rock', 0.1, 0.11, 0.085, { seed: 3, m: M([-0.04, 0, 0]) });
  g.rock('rock', 0.065, 0.075, 0.06, { seed: 5, m: M([0.1, 0, 0.05], [0, 1, 0]), tint: 0xe8e4e0 });
  g.rock('rock', 0.05, 0.05, 0.045, { seed: 8, m: M([0.07, 0, -0.08]), tint: 0xf0ece8 });
};
B.faser = (g) => {
  const R = rng(23);
  for (let i = 0; i < 14; i++) {
    const z = (R() - 0.5) * 0.08, y = 0.012 + R() * 0.03, pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, x = -0.26 + t * 0.52; pts.push([x, y + Math.sin(t * 3 + i) * 0.006 + (t < 0.15 || t > 0.85 ? 0.004 : 0), z * (1 + Math.abs(t - 0.5) * 1.6) + Math.sin(t * 5 + i) * 0.008]); }
    g.tube('leaf', pts, 0.0045, 3, { tint: vary(R, 0xf2ecc8, 0.2) });
  }
  g.cyl('cord', 0.04, 0.04, 0.02, 8, { m: M([0, 0.032, 0], [0, 0, Math.PI / 2]), y0: -0.01, squash: 0.8 });
};
B.stroh = (g) => {
  const m = M([0, 0.058, 0], [0, 0, Math.PI / 2]);
  g.lathe('thatch', [[0.0, -0.29], [0.07, -0.285], [0.08, -0.25], [0.058, -0.12], [0.052, 0], [0.058, 0.12], [0.085, 0.26], [0.074, 0.29], [0.0, 0.295]], 10, { m, squash: 0.75 });
  for (const x of [-0.11, 0.11]) g.cyl('cord', 0.056, 0.056, 0.018, 10, { m: mulM(m, M([0, x, 0])), y0: -0.009, squash: 0.77 });
};
const mulM = (a, b) => new THREE.Matrix4().multiplyMatrices(a, b);
B.feuerstein = (g) => {
  g.rock('flint', 0.07, 0.07, 0.06, { seed: 11, amp: 0.28 });
  g.rock('bone', 0.072, 0.03, 0.062, { seed: 11, amp: 0.28, m: M([0, -0.004, 0]), tint: 0xf0ece2 });
  knapped(g, 'flint', [[0.05, 0.0], [0.03, 0.035], [-0.02, 0.04], [-0.05, 0.01], [-0.035, -0.03], [0.02, -0.035]], 'y', 0.009, { m: M([0.12, 0.009, 0.05], [0, 0.6, 0]), seed: 5 });
  knapped(g, 'flint', [[0.04, 0.0], [0.02, 0.03], [-0.03, 0.025], [-0.04, -0.01], [0.0, -0.03]], 'y', 0.008, { m: M([-0.11, 0.008, 0.06], [0, 2.1, 0.1]), seed: 6 });
};
B.fell = (g) => {
  const W = 0.6, D = 0.42;
  const edge = (u, v) => 1 + (N(u * 7 + 3, v * 7 + 9, 0) - 0.5) * 0.25;
  const f = (u, v, dy) => {
    const e = edge(u, v), x = (u - 0.5) * W * (Math.abs(v - 0.5) > 0.4 ? e : 1), z = (v - 0.5) * D * (Math.abs(u - 0.5) > 0.4 ? e : 1);
    let y = 0.012 + Math.sin(u * 6.5 + 1) * Math.sin(v * 5) * 0.012 + dy;
    if (v > 0.7) y += (v - 0.7) * 0.12; // eingerollter Rand
    return [x, y, z];
  };
  g.surf('fur', 12, 8, (u, v) => f(u, v, 0.006), { su: W, sv: D, tint: 0xf6efe6 });
  g.surf('leather', 12, 8, (u, v) => f(u, v, 0), { su: W, sv: D, flip: true, tint: 0xf0dcc4 });
};
B.wolle = (g) => {
  const R = rng(29);
  for (let i = 0; i < 5; i++) g.rock('plain', 0.055 + R() * 0.03, 0.06 + R() * 0.03, 0.05 + R() * 0.03, { seed: 40 + i, detail: 2, amp: 0.3, m: M([(R() - 0.5) * 0.2, 0, (R() - 0.5) * 0.16]), tint: vary(R, 0xe8e0d2, 0.08) });
};
B.metallerz = (g) => {
  g.rock('rock', 0.11, 0.1, 0.09, { seed: 13, tint: 0xd8ccc4 });
  const R = rng(31);
  for (let i = 0; i < 6; i++) { const a = R() * 6.28; g.rock('iron', 0.025, 0.03, 0.022, { seed: 50 + i, detail: 0, m: M([Math.cos(a) * 0.08, 0.02 + R() * 0.05, Math.sin(a) * 0.07]), tint: 0xffd8b0 }); }
  g.rock('rock', 0.06, 0.06, 0.05, { seed: 17, m: M([0.12, 0, 0.06]), tint: 0xd0c4bc });
};
B.metall = (g) => {
  const prof = [[-0.045, 0], [0.045, 0], [0.036, 0.034], [-0.036, 0.034]];
  g.prism('iron', prof, 'x', -0.11, 0.11, { m: M([0, 0, -0.05]), us: 3, tint: 0xf0ece8 });
  g.prism('iron', prof, 'x', -0.11, 0.11, { m: M([0, 0, 0.05]), us: 3 });
  g.prism('iron', prof, 'x', -0.11, 0.11, { m: M([0, 0.034, 0], [0, Math.PI / 2, 0]), us: 3, tint: 0xe8e4e0 });
};
B.obsidian = (g) => {
  g.rock('obsidian', 0.1, 0.09, 0.08, { seed: 19, detail: 0, amp: 0.35 });
  knapped(g, 'obsidian', [[0.06, 0], [0.03, 0.04], [-0.04, 0.03], [-0.06, -0.01], [0.0, -0.04]], 'y', 0.01, { m: M([0.13, 0.01, 0.05], [0, 0.4, 0]), seed: 7 });
  knapped(g, 'obsidian', [[0.045, 0], [0.0, 0.03], [-0.045, 0.0], [0.0, -0.025]], 'y', 0.008, { m: M([-0.12, 0.008, 0.07], [0, 1.4, 0]), seed: 8 });
};
B.kristall = (g) => {
  g.rock('rock', 0.09, 0.05, 0.08, { seed: 23, tint: 0xd8d4d0 });
  const R = rng(37);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + R(), tilt = i === 0 ? 0 : 0.35 + R() * 0.4, len = i === 0 ? 0.24 : 0.1 + R() * 0.08;
    const m = M([Math.cos(a) * (i ? 0.03 : 0), 0.03, Math.sin(a) * (i ? 0.03 : 0)], [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt]);
    shard(g, 'crystal', m, i === 0 ? 0.035 : 0.02, len, { seed: 70 + i, noBottom: true });
  }
};
B.schwefel = (g) => {
  const R = rng(41);
  for (let i = 0; i < 5; i++) g.rock('plain', 0.04 + R() * 0.035, 0.045 + R() * 0.03, 0.04 + R() * 0.03, { seed: 80 + i, detail: 1, amp: 0.35, m: M([(R() - 0.5) * 0.18, 0, (R() - 0.5) * 0.16]), tint: vary(R, 0xd9c23a, 0.2) });
};
B.holzkohle = (g) => {
  const R = rng(43);
  for (let i = 0; i < 6; i++) g.rock('char', 0.03 + R() * 0.03, 0.035 + R() * 0.03, 0.03 + R() * 0.02, { seed: 90 + i, detail: 0, amp: 0.3, m: M([(R() - 0.5) * 0.2, 0, (R() - 0.5) * 0.16], [0, R() * 6, 0]), us: 3 });
};
B.schwarzpulver = (g) => {
  g.lathe('cloth', [[0.0, 0.0], [0.045, 0.004], [0.062, 0.035], [0.058, 0.075], [0.03, 0.1], [0.017, 0.112], [0.028, 0.13], [0.02, 0.142], [0.0, 0.145]], 10, { tint: 0xe8dcc8 });
  g.cyl('cord', 0.019, 0.019, 0.012, 8, { y0: 0.104 });
  g.lathe('soil', [[0.0, 0.0], [0.07, 0.0], [0.04, 0.008], [0.0, 0.016]], 9, { m: M([0.09, 0, 0.04]), tint: 0x585450 });
};
B.knochen = (g) => {
  const prof = [[0, -0.17], [0.02, -0.166], [0.031, -0.148], [0.028, -0.125], [0.016, -0.1], [0.012, -0.05], [0.011, 0.05], [0.013, 0.1], [0.024, 0.125], [0.032, 0.148], [0.022, 0.166], [0, 0.17]];
  g.lathe('bone', prof, 8, { m: M([0, 0.025, -0.03], [0, 0.3, Math.PI / 2]), squash: 0.75 });
  g.lathe('bone', prof.map(([r, y]) => [r * 0.8, y * 0.75]), 8, { m: M([0.02, 0.02, 0.06], [0, -0.5, Math.PI / 2]), squash: 0.75, tint: 0xf0e8dc });
};
B.ei = (g) => {
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, y = 0.2 * (1 - Math.cos(t * Math.PI)) / 2; prof.push([0.072 * Math.pow(Math.sin(t * Math.PI), 0.85) * (1 - 0.22 * t), y]); }
  g.lathe('bone', prof, 14, { m: M([0, 0.07, 0], [0, 0, 1.25]), tint: 0xfff4e4 });
};
// Zeitsplitter: Kristall mit glimmenden Rissen (eigenes Material, flackert)
function splitterGeo(g) {
  shard(g, 'zs', M([0, 0.0, 0], [0.25, 0, -0.5]), 0.035, 0.2, { seed: 101, n: 5, tip: 0.35 });
  shard(g, 'zs', M([0.04, 0.0, 0.02], [-0.3, 0, 0.7]), 0.022, 0.11, { seed: 102, n: 5 });
  shard(g, 'zs', M([-0.03, 0.0, 0.03], [0.6, 0, 0.3]), 0.018, 0.09, { seed: 103, n: 5 });
}
B.zeitsplitter_feuer = splitterGeo;
B.zeitsplitter_eis = splitterGeo;
const SPLIT = { zeitsplitter_feuer: { col: 0x4a1c06, em: 0xff7a1c, glow: 0xff9a3a }, zeitsplitter_eis: { col: 0x0c2a40, em: 0x7fd8ff, glow: 0x9ae8ff } };
function splitterMat(id) {
  const s = SPLIT[id], t = getTex('charwood');
  return new THREE.MeshStandardMaterial({ color: s.col, roughness: 0.18, metalness: 0.2, emissive: s.em, emissiveMap: t.emissiveMap || null, emissiveIntensity: 2.2, normalMap: getTex('flint').normalMap, transparent: true, opacity: 0.93 });
}

// ------------------------------------------------------------------ Nahrung
function berries(g, color, seed) {
  const R = rng(seed);
  g.tube('bark', [[-0.07, 0.012, 0.02], [-0.02, 0.018, 0.0], [0.04, 0.02, -0.01], [0.08, 0.03, -0.02]], 0.004, 4, { tint: 0xc8b8a0 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + 0.5, x0 = -0.04 + i * 0.04;
    g.surf('leaf', 2, 3, (u, v) => { const w = Math.sin(v * Math.PI) * 0.022, r = v * 0.07, s = (u - 0.5) * 2 * w; return [x0 + Math.cos(a) * r - Math.sin(a) * s, 0.02 + v * 0.012 - v * v * 0.02 + Math.abs(s) * 0.3, Math.sin(a) * r + Math.cos(a) * s]; }, { su: 0.05, sv: 0.07 });
  }
  const b = sphere(0.013, 7, 5);
  for (let i = 0; i < 11; i++) { const a = R() * 6.28, r = R() * 0.05; g.geom('glossy', b, { m: M([0.03 + Math.cos(a) * r, 0.013 + R() * 0.02, Math.sin(a) * r * 0.8], [0, 0, 0], 0.85 + R() * 0.35), tint: vary(R, color, 0.25) }); }
}
B.beere = (g) => berries(g, 0xa01828, 51);
B.schlafbeere = (g) => berries(g, 0x3c2c78, 52);
B.wachbeere = (g) => berries(g, 0xe8a018, 53);
function drumstick(g, key, tint) {
  const m = M([0, 0.05, 0], [0, 0.3, Math.PI / 2]);
  g.lathe(key, [[0.0, -0.1], [0.04, -0.095], [0.06, -0.06], [0.064, -0.01], [0.055, 0.04], [0.035, 0.075], [0.02, 0.09], [0.0, 0.095]], 11, { m, squash: 0.78, tint });
  g.lathe('bone', [[0.012, 0.07], [0.011, 0.14], [0.017, 0.155], [0.022, 0.17], [0.015, 0.182], [0.0, 0.184]], 7, { m });
}
B.fleisch_roh = (g) => drumstick(g, 'meat');
B.fleisch_gebraten = (g) => drumstick(g, 'cooked');
B.fleisch_verdorben = (g) => drumstick(g, 'meat', 0xa0a878);
function steak(g, key, fat) {
  const out = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = 0.1 * (1 + 0.16 * Math.cos(2 * a) - 0.1 * Math.sin(a)); out.push([Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.8]); }
  g.prism(key, out, 'y', 0.0, 0.045, { us: 2 });
  const rim = out.slice(8, 14).concat([out[0]]).map(([x, z]) => [x * 1.04, 0.024, z * 1.04]);
  g.tube('wax', rim, () => [0.012, 0.022], 6, { tint: fat });
}
B.edelfleisch_roh = (g) => steak(g, 'meat', 0xf2e8dc);
B.edelfleisch_gebraten = (g) => steak(g, 'cooked', 0xd8a868);
function fish(g, body, fin) {
  const m = basis([0, 0, 1], [1, 0, 0], [0, 1, 0], [-0.15, 0.025, 0]);
  g.lathe(body.k, [[0, 0], [0.012, 0.02], [0.028, 0.06], [0.043, 0.12], [0.046, 0.18], [0.04, 0.24], [0.026, 0.282], [0.0, 0.3]], 12, { m, squash: 0.48, tint: body.t });
  const tail = [[0, 0.0, 0], [-0.045, -0.06, 0], [0.045, -0.06, 0], [0, -0.03, 0]];
  g.poly(fin.k, [tail[0], tail[1], tail[3]], { m, tint: fin.t, normal: [0, 0, 1] });
  g.poly(fin.k, [tail[0], tail[3], tail[2]], { m, tint: fin.t, normal: [0, 0, 1] });
  g.poly(fin.k, [[0.04, 0.1, 0], [0.065, 0.16, 0], [0.042, 0.2, 0]], { m, tint: fin.t, normal: [0, 0, 1] });
  g.geom('glossy', sphere(0.0065, 6, 4), { m: mulM(m, M([0.012, 0.265, 0.016])), tint: 0x101010 });
}
B.fisch_roh = (g) => fish(g, { k: 'glossy', t: 0x9aa6a0 }, { k: 'glossy', t: 0x6a7470 });
B.fisch_gebraten = (g) => fish(g, { k: 'cooked' }, { k: 'char' });
B.zaehmfutter = (g) => {
  g.rock('leaf', 0.08, 0.09, 0.07, { seed: 61, detail: 1, amp: 0.12, tint: 0xd8e0b0 });
  g.tube('cord', ring(0, 0.045, 0, 0.075, 14, 'y'), 0.004, 4);
  g.tube('cord', ring(0, 0.045, 0, 0.068, 14, 'x').map(([x, y, z]) => [x, Math.max(0.004, y), z]), 0.004, 4);
  g.geom('glossy', sphere(0.012, 6, 4), { m: M([0.0, 0.092, 0.0]), tint: 0x8a1828 });
};
function skin(g, full) {
  const sq = full ? 0.62 : 0.24, f = full ? 1.08 : 1;
  const m = basis([0, 0, 1], [1, 0, 0], [0, 1, 0], [-0.15, full ? 0.065 : 0.026, 0]);
  g.lathe('leather', [[0, 0], [0.06 * f, 0.012], [0.095 * f, 0.06], [0.1 * f, 0.15], [0.08 * f, 0.21], [0.035, 0.25], [0.02, 0.27], [0.02, 0.29]], 12, { m, squash: sq, tint: 0xe8d0b4 });
  g.cyl('pole', 0.016, 0.012, 0.03, 7, { m: mulM(m, M([0, 0.285, 0])), capTop: true, tint: 0xf0dcc4 });
  g.cyl('cord', 0.022, 0.022, 0.01, 7, { m: mulM(m, M([0, 0.262, 0])), squash: sq + 0.3 });
  g.tube('cord', [[-0.11, 0.02, 0.0], [-0.15, 0.04, 0.08], [-0.05, full ? 0.11 : 0.04, 0.1], [0.08, full ? 0.1 : 0.03, 0.05], [0.13, 0.02, 0.0]], 0.0035, 4);
}
B.wasserschlauch = (g) => skin(g, false);
B.wasserschlauch_voll = (g) => skin(g, true);
B.betaeubungstrank = (g) => {
  g.cyl('pole', 0.0115, 0.0125, 0.03, 7, { y0: 0.135, capTop: true, tint: 0xd8c0a0 });
  g.cyl('cord', 0.0135, 0.0135, 0.006, 7, { y0: 0.128 });
};
function trankExtra(root) {
  const glass = new THREE.Mesh(latheGeo([[0.0, 0.0], [0.042, 0.0], [0.048, 0.01], [0.05, 0.06], [0.04, 0.09], [0.014, 0.112], [0.012, 0.14], [0.015, 0.145]], 14), glassMat(0xe8f0ff, 0.32));
  const liq = new THREE.Mesh(latheGeo([[0.0, 0.004], [0.04, 0.004], [0.045, 0.012], [0.047, 0.06], [0.04, 0.072], [0.0, 0.072]], 12), glowMat(0x8a3aff, 0.9, { base: 0x3a1060, rough: 0.2 }));
  liq.castShadow = true;
  root.add(liq, glass);
}
function latheGeo(prof, seg) { return new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg); }

// ------------------------------------------------------------------ Munition
function arrow(g, z, opt) {
  const L = opt.len, y = 0.012;
  g.push(M([0, y, z], [0, opt.yaw || 0, 0]));
  g.cylAB('pole', [-L / 2, 0, 0], [L / 2 - 0.02, 0, 0], opt.r, opt.r, 6, { tint: opt.shaft || 0xfff0dc });
  if (opt.tip === 'flint') knapped(g, 'flint', [[0.05, 0], [0.025, 0.01], [0.0, 0.009], [0.0, -0.009], [0.025, -0.01]], 'y', 0.0035, { m: M([L / 2 - 0.025, 0, 0]), seed: 3, us: 8 });
  else if (opt.tip !== 'needle') g.cylAB('iron', [L / 2 - 0.022, 0, 0], [L / 2 + 0.03, 0, 0], opt.r * 1.5, 0.0005, 4, { capBot: true });
  lash(g, -0.012, 0.012, opt.r + 0.001, 3, { m: M([L / 2 - 0.03, 0, 0], [0, 0, Math.PI / 2]), w: 0.0018, tint: opt.wrap });
  if (opt.dart) {
    const m = M([L / 2 - (opt.tip === 'needle' ? 0.045 : 0.065), 0, 0], [0, 0, -Math.PI / 2]);
    opt.dartFn(m);
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a), x0 = -L / 2 + 0.02, x1 = x0 + opt.fl;
    const h = opt.fh;
    const P = [[x0, c * opt.r, s * opt.r], [x1, c * opt.r, s * opt.r], [x0 + opt.fl * 0.25, c * (opt.r + h), s * (opt.r + h)], [x0, c * (opt.r + h * 0.8), s * (opt.r + h * 0.8)]];
    g.poly(opt.fk, [P[0], P[1], P[2], P[3]], { tint: opt.ft });
    g.poly(opt.fk, [P[3], P[2], P[1], P[0]], { tint: opt.ft });
  }
  g.cylAB('bone', [-L / 2 - 0.008, 0, 0], [-L / 2 + 0.006, 0, 0], opt.r * 1.2, opt.r * 1.1, 6, { capBot: true });
  g.pop();
}
const ARROW = { len: 0.74, r: 0.0042, tip: 'flint', fl: 0.11, fh: 0.014, fk: 'plain', ft: 0xd8d0c4 };
const BOLT = { len: 0.38, r: 0.0055, tip: 'iron', fl: 0.07, fh: 0.012, fk: 'leather', ft: 0xe0c8a8, shaft: 0xf4e0c4 };
B.steinpfeil = (g) => { arrow(g, -0.02, ARROW); arrow(g, 0.03, { ...ARROW, yaw: 0.12 }); };
B.betaeubungspfeil = (g) => {
  const dart = (m) => g.cyl('glossy', 0.0075, 0.0055, 0.035, 7, { m, capTop: true, capBot: true, tint: 0x7a3ac8 });
  arrow(g, -0.02, { ...ARROW, wrap: 0xb090e0, dart: true, dartFn: dart, ft: 0xc8b8e0 });
  arrow(g, 0.03, { ...ARROW, yaw: 0.12, wrap: 0xb090e0, dart: true, dartFn: dart, ft: 0xc8b8e0 });
};
B.bolzen = (g) => { arrow(g, -0.025, BOLT); arrow(g, 0.0, { ...BOLT, yaw: 0.08 }); arrow(g, 0.028, { ...BOLT, yaw: -0.05 }); };
B.betaeubungsbolzen = (g) => {
  const amp = (m) => {
    g.lathe('glossy', [[0.0, 0.0], [0.0068, 0.0], [0.0073, 0.004], [0.0073, 0.025], [0.005, 0.03], [0.0, 0.031]], 8, { m, tint: 0x8a3ae0 });
    g.lathe('steel', [[0.0076, -0.003], [0.0076, 0.004], [0.0, 0.0045]], 8, { m });
    g.cyl('steel', 0.0014, 0.0004, 0.04, 4, { m, y0: 0.03 });
  };
  for (const [z, yaw] of [[-0.02, 0], [0.02, 0.07]]) arrow(g, z, { ...BOLT, yaw, tip: 'needle', wrap: 0xb090e0, dart: true, dartFn: amp, ft: 0xc8b0e0 });
};
function cartridge(g, m, tipCol) {
  g.lathe('brass', [[0.0, 0.0], [0.0065, 0.0], [0.0066, 0.0012], [0.0058, 0.0016], [0.0059, 0.004], [0.0062, 0.04], [0.0058, 0.046], [0.0042, 0.05], [0.0042, 0.06]], 10, { m });
  g.lathe('glossy', [[0.0041, 0.06], [0.0041, 0.068], [0.0034, 0.076], [0.0015, 0.081], [0.0, 0.082]], 10, { m, tint: tipCol || 0xc07a4c });
}
function cartridges(g, tip) {
  const R = rng(71);
  for (let i = 0; i < 3; i++) cartridge(g, M([-0.03 + i * 0.016, 0.0062, -0.02 + i * 0.012], [0, 0.4 + R() * 0.4, -Math.PI / 2]), tip);
  cartridge(g, M([0.04, 0, 0.03]), tip);
  cartridge(g, M([0.06, 0, 0.012]), tip);
}
B.patrone = (g) => cartridges(g, null);
B.betaeubungspatrone = (g) => cartridges(g, 0x8a4ad8);

// ------------------------------------------------------------------ Zusatzteile je Instanz
const EXTRA = {
  fackel(root, mesh, mats) {
    const charMat = mats.find((m) => m.userData.key === 'char');
    const fire = makeFire({ radius: 0.045, height: 0.3, n: 4, seed: 0.21, glow: 0.9 });
    fire.position.y = 0.565;
    root.add(fire);
    const a = new THREE.Object3D(); a.name = 'lightAnchor'; a.position.set(0, 0.68, 0); root.add(a);
    root.userData.lightAnchor = a;
    let lit = true;
    const R = Math.random() * 10;
    const apply = () => { fire.visible = lit; if (charMat) charMat.emissiveIntensity = lit ? 1.5 : 0; };
    mesh.onBeforeRender = () => { if (lit && charMat) { const t = performance.now() / 1000 + R; charMat.emissiveIntensity = 1.3 + Math.sin(t * 6.1) * 0.25 + Math.sin(t * 14.3) * 0.15; } };
    root.userData.setLit = (on) => { lit = !!on; apply(); };
    root.userData.isLit = () => lit;
    root.userData.fire = fire;
    apply();
  },
  zeitsplitter_feuer: (root, mesh) => splitterExtra(root, mesh, 'zeitsplitter_feuer'),
  zeitsplitter_eis: (root, mesh) => splitterExtra(root, mesh, 'zeitsplitter_eis'),
  betaeubungstrank: trankExtra,
};
function splitterExtra(root, mesh, id) {
  const m = mesh.material.find ? mesh.material.find((q) => q.userData.key === 'zs') : mesh.material;
  const glow = makeGlow(SPLIT[id].glow, 0.55, 0.45);
  glow.position.y = 0.09;
  root.add(glow);
  root.userData.glow = glow;
  const R = Math.random() * 10;
  mesh.onBeforeRender = () => {
    const t = performance.now() / 1000 + R;
    const f = 0.75 + 0.18 * Math.sin(t * 7.3) + 0.12 * Math.sin(t * 17.9 + 1.3) + 0.08 * Math.sin(t * 2.1);
    m.emissiveIntensity = 2.2 * f;
    glow.material.opacity = 0.32 + 0.16 * f;
  };
}

// ------------------------------------------------------------------ Aufbau & Öffentlich
Object.assign(B, GEAR_BUILDERS);
const GEO = {};
const PER_INSTANCE = new Set(['char', 'zs']);
function geometryFor(id) {
  if (GEO[id]) return GEO[id];
  const g = new Geo();
  B[id](g);
  GEO[id] = g.build();
  return GEO[id];
}
function materialFor(key, id) {
  let m;
  if (key === 'zs') m = splitterMat(id);
  else if (key === 'char' && (id === 'fackel')) m = mat('char').clone();
  else m = mat(key);
  if (PER_INSTANCE.has(key)) m.userData = { ...m.userData, key };
  return m;
}
export const ITEM_MODEL_IDS = Object.keys(B);
export const ITEM_VIEW = HELD;
export function hasItemModel(id) { return !!B[id] || !!STRUCTURE_INFO[id]; }

// Gegenstandsmodell (immer ein neues Object3D; Geometrie und die meisten Materialien sind geteilt)
export function createItemModel(id) {
  if (!B[id]) {
    if (STRUCTURE_INFO[id]) return structureMiniature(id);
    return fallbackModel(id);
  }
  const geo = geometryFor(id);
  const mats = geo.userData.keys.map((k) => materialFor(k, id));
  const mesh = new THREE.Mesh(geo, mats.length === 1 ? mats[0] : mats);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const root = new THREE.Group();
  root.name = id;
  root.add(mesh);
  root.userData.id = id;
  root.userData.ground = !HELD[id];
  root.userData.view = HELD[id] || 'ground';
  if (EXTRA[id]) EXTRA[id](root, mesh, Array.isArray(mesh.material) ? mesh.material : [mesh.material]);
  if (id === 'gewehr' || id === 'revolver' || id === 'armbrust') {
    const mz = new THREE.Object3D(); mz.name = 'muzzle';
    mz.position.set(0, id === 'gewehr' ? 0.105 : id === 'revolver' ? 0.11 : 0.13, id === 'gewehr' ? -0.78 : id === 'revolver' ? -0.245 : -0.47);
    root.add(mz); root.userData.muzzle = mz;
  }
  if (id === 'gewehr') { const e = new THREE.Object3D(); e.name = 'eye'; e.position.set(0, 0.157, 0.1); root.add(e); root.userData.eye = e; root.userData.scope = true; }
  if (id === 'bogen') { const n = new THREE.Object3D(); n.name = 'nock'; n.position.set(0, 0, 0.152); root.add(n); root.userData.nock = n; }
  return root;
}
// Bauteil/Möbel als kleines Bündel-Modell (für abgelegte Bau-Gegenstände), max. ~0,6 m
function structureMiniature(id) {
  const inner = createStructureModel(id);
  const info = STRUCTURE_INFO[id];
  const s = info.size ? 0.6 / Math.max(...info.size) : 0.2;
  inner.scale.setScalar(Math.min(1, s));
  const box = new THREE.Box3().setFromObject(inner);
  inner.position.y = -box.min.y;
  const root = new THREE.Group();
  root.add(inner);
  root.name = id;
  root.userData.id = id; root.userData.ground = true; root.userData.view = 'ground';
  root.userData.setLit = inner.userData.setLit;
  return root;
}
function fallbackModel(id) {
  const g = new Geo();
  g.lathe('cloth', [[0.0, 0.0], [0.08, 0.005], [0.1, 0.06], [0.085, 0.12], [0.03, 0.15], [0.02, 0.17], [0.035, 0.19], [0.0, 0.195]], 10, { tint: 0xe8dcc8 });
  g.cyl('cord', 0.022, 0.022, 0.012, 8, { y0: 0.152 });
  const geo = g.build();
  const mesh = new THREE.Mesh(geo, geo.userData.keys.map((k) => mat(k)));
  mesh.castShadow = mesh.receiveShadow = true;
  const root = new THREE.Group(); root.add(mesh); root.name = id;
  root.userData.id = id; root.userData.ground = true; root.userData.view = 'ground'; root.userData.fallback = true;
  return root;
}
export function itemTriangles(id) {
  if (!B[id]) return 0;
  const geo = geometryFor(id);
  return geo.index.count / 3;
}
