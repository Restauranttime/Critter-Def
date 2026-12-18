// Urzeit – prozedurale Oberflächen (Farbe + Normalen + AO/Rauheit/Metall), kachelbar, einmal erzeugt und geteilt.
// UVs der Modelle sind in Metern; jede Textur kennt ihre Kachelgröße (texture.repeat = 1/Kachel).
import * as THREE from 'three';
import { Painter, N, Nt, rng, clamp, smooth, lerp, hash2, hex, mix3 } from './util.js';

const fract = (x) => x - Math.floor(x);
const wrapd = (d) => d - Math.round(d); // kürzester Abstand auf dem Einheitskreis

// Zelluläres Rauschen (gejittertes Gitter, n Zellen je Kachel, kachelnd). x,y in Zelleinheiten.
const VCACHE = new Map();
function vpts(n, seed, jit) {
  const key = n + '|' + seed + '|' + jit;
  let c = VCACHE.get(key);
  if (!c) {
    c = { x: new Float32Array(n * n), y: new Float32Array(n * n) };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { c.x[j * n + i] = 0.5 + (hash2(i, j, seed) - 0.5) * jit; c.y[j * n + i] = 0.5 + (hash2(i, j, seed + 17) - 0.5) * jit; }
    VCACHE.set(key, c);
  }
  return c;
}
const VO = { d1: 0, d2: 0, id: 0, fx: 0, fy: 0 };
function voronoi(x, y, n, seed, jit = 0.85) {
  const c = vpts(n, seed, jit);
  const xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0, fx = 0, fy = 0;
  for (let oy = -1; oy <= 1; oy++) {
    const cy = yi + oy, wy = ((cy % n) + n) % n;
    for (let ox = -1; ox <= 1; ox++) {
      const cx = xi + ox, wx = ((cx % n) + n) % n, k = wy * n + wx;
      const px = cx + c.x[k], py = cy + c.y[k];
      const dx = px - x, dy = py - y, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = k; fx = px; fy = py; } else if (d < d2) d2 = d;
    }
  }
  VO.d1 = Math.sqrt(d1); VO.d2 = Math.sqrt(d2); VO.id = id; VO.fx = fx; VO.fy = fy;
  return VO;
}
// Farbmischung ohne Speicheranlage: schreibt in Painter-Pixel k
function lerpC(P, k, r, g, b, t) { P.r[k] += (r - P.r[k]) * t; P.g[k] += (g - P.g[k]) * t; P.b[k] += (b - P.b[k]) * t; }
function setC(P, k, c, f = 1) { P.r[k] = c[0] * f; P.g[k] = c[1] * f; P.b[k] = c[2] * f; }

// ---------------------------------------------------------------- Holz (Balken/Bretter), Maserung entlang u
function timber() {
  const W = 1024, H = 512, P = new Painter(W, H); // 2 m × 1 m
  const R = rng(11);
  const knots = [];
  for (let i = 0; i < 9; i++) knots.push({ u: R(), v: R(), r: 0.012 + R() * 0.02 });
  const checks = [];
  for (let i = 0; i < 26; i++) checks.push({ u: R(), v: R(), len: 0.05 + R() * 0.25, w: 0.0008 + R() * 0.0012 });
  const L = hex('#a8875f'), D = hex('#5e432a'), G = hex('#8a8378');
  P.each((u, v, i, j, k) => {
    let wob = (Nt(u, v, 1, 2, 0) - 0.5) * 0.06 + (Nt(u, v, 3, 6, 1) - 0.5) * 0.012;
    let knot = 0;
    for (let q = 0; q < knots.length; q++) {
      const kn = knots[q];
      const dx = wrapd(u - kn.u) * 2, dy = wrapd(v - kn.v);
      if (dx > 0.3 || dx < -0.3) continue;
      const rr = kn.r * kn.r, d2 = (dx * dx) / 9 + dy * dy;
      wob += Math.exp(-d2 / (rr * 6)) * kn.r * 0.9 * (dy < 0 ? -1 : 1);
      const e = Math.exp(-(dx * dx + dy * dy) / rr); if (e > knot) knot = e;
    }
    const f = fract((v + wob) * 110);
    const late = smooth(0.55, 0.85, f) * (1 - smooth(0.9, 1, f));
    const fiber = Nt(u, v, 2, 120, 2), big = Nt(u, v, 1, 1, 1);
    let crack = 0;
    for (let q = 0; q < checks.length; q++) {
      const c = checks[q];
      const du = wrapd(u - c.u) * 2;
      if (du > c.len || du < -c.len) continue;
      const taper = 1 - Math.abs(du) / c.len;
      const dv = Math.abs(wrapd(v - c.v + (Nt(u, 0.5, 4, 1, 2) - 0.5) * 0.004));
      const wdt = c.w * taper;
      if (dv < wdt * 2.5) { const e = smooth(wdt * 2.5, wdt * 0.6, dv) * taper; if (e > crack) crack = e; }
    }
    const t = clamp(late * 0.55 + (fiber - 0.5) * 0.35 + (big - 0.5) * 0.5 + 0.25 + knot * 0.6);
    P.r[k] = L[0] + (D[0] - L[0]) * t; P.g[k] = L[1] + (D[1] - L[1]) * t; P.b[k] = L[2] + (D[2] - L[2]) * t;
    lerpC(P, k, G[0], G[1], G[2], clamp((Nt(u, v, 2, 3, 2) - 0.45) * 0.8) * 0.5);
    lerpC(P, k, 0.16, 0.1, 0.06, crack * 0.9);
    P.hgt[k] = (1 - late) * 0.25 + fiber * 0.35 - crack * 1.2 - knot * 0.15 + Nt(u, v, 8, 16, 0) * 0.2;
    P.rough[k] = 0.78 + fiber * 0.12 + crack * 0.1;
  });
  P.cavity(4, 3);
  return { P, tile: [2, 1], strength: 1.6 };
}

// ---------------------------------------------------------------- Stroh/Schilf, Halme entlang v
function thatch() {
  const S = 1024, P = new Painter(S); // 1,5 m
  const gold = hex('#bfa165'), pale = hex('#d6c493'), brown = hex('#76603e'), grey = hex('#8c8470');
  P.each((u, v, i, j, k) => {
    const s1 = Nt(u, v, 190, 2, 0), s2 = Nt(u, v + 0.37, 120, 3, 1, 50, 0);
    const bundle = Nt(u, v, 36, 2, 2);
    const clump = Nt(u, v, 6, 3, 0, 31, 7);
    const lay = s1 > s2 ? s1 : s2;
    const gap = smooth(0.42, 0.25, lay) * 0.9;
    const node = smooth(0.9, 0.97, Nt(u * 0.5, v, 60, 9, 2, 0, 90)) * 0.4;
    const t = clamp((lay - 0.45) * 2.5);
    P.r[k] = gold[0] + (pale[0] - gold[0]) * t; P.g[k] = gold[1] + (pale[1] - gold[1]) * t; P.b[k] = gold[2] + (pale[2] - gold[2]) * t;
    lerpC(P, k, brown[0], brown[1], brown[2], clamp((0.55 - bundle) * 1.5) * 0.7);
    lerpC(P, k, grey[0], grey[1], grey[2], clamp((clump - 0.45) * 1.6) * 0.65);
    lerpC(P, k, 0.18, 0.13, 0.07, gap);
    lerpC(P, k, brown[0], brown[1], brown[2], node);
    P.hgt[k] = lay * 0.8 + bundle * 0.4 - gap * 0.6;
    P.rough[k] = 0.82 - lay * 0.12;
  });
  P.cavity(3, 3);
  return { P, tile: [1.5, 1.5], strength: 2.2 };
}

// ---------------------------------------------------------------- Bruchsteinmauerwerk in Lagen
function masonry() {
  const S = 1024, P = new Painter(S), T = 2; // 2 m
  const R = rng(5);
  const rows = []; let y = 0;
  while (y < T - 0.12) { const h = 0.17 + R() * 0.16; rows.push({ y0: y, y1: y + h }); y += h; }
  const sc = T / y; for (const r of rows) { r.y0 *= sc; r.y1 *= sc; }
  const pal = [hex('#8b8a84'), hex('#9d927c'), hex('#6f6c66'), hex('#a08a6a'), hex('#7e8486'), hex('#b0a58e')];
  for (const r of rows) {
    r.st = []; let x = R() * 0.4; const x0 = x;
    while (x < x0 + T - 0.2) { const L = 0.22 + R() * 0.45; r.st.push({ a: x, b: x + L, c: pal[(R() * pal.length) | 0], t: 0.85 + R() * 0.3, s: R() }); x += L; }
    const sc2 = T / (x - x0); for (const s of r.st) { s.a = x0 + (s.a - x0) * sc2; s.b = x0 + (s.b - x0) * sc2; }
    r.x0 = x0;
  }
  const mortar = hex('#a39d90'), lichen = hex('#8d8f5e');
  P.each((u, v, i, j, k) => {
    const px = u * T + (Nt(u, v, 10, 10, 1) - 0.5) * 0.045, py = v * T + (Nt(u, v, 10, 10, 2) - 0.5) * 0.045;
    const yy = ((py % T) + T) % T;
    let row = rows[rows.length - 1];
    for (let q = 0; q < rows.length; q++) if (yy >= rows[q].y0 && yy < rows[q].y1) { row = rows[q]; break; }
    const xx = (((px - row.x0) % T) + T) % T + row.x0;
    let st = row.st[row.st.length - 1];
    for (let q = 0; q < row.st.length; q++) if (xx >= row.st[q].a && xx < row.st[q].b) { st = row.st[q]; break; }
    const d = Math.min(xx - st.a, st.b - xx, yy - row.y0, row.y1 - yy);
    const inside = d - (0.011 + Nt(u, v, 12, 12, 0) * 0.012);
    const m = smooth(-0.002, 0.006, inside);
    const rough = Nt(u, v, 24, 24, 0, st.s * 256, st.s * 97);
    const fine = Nt(u, v, 96, 96, 1);
    const dome = smooth(0, 0.06, inside);
    const f = st.t * (0.86 + rough * 0.28);
    P.r[k] = st.c[0] * f; P.g[k] = st.c[1] * f; P.b[k] = st.c[2] * f;
    lerpC(P, k, lichen[0], lichen[1], lichen[2], smooth(0.72, 0.85, Nt(u, v, 7, 7, 2, 40, 10)) * 0.5);
    const mf = 0.82 + fine * 0.3;
    lerpC(P, k, mortar[0] * mf, mortar[1] * mf, mortar[2] * mf, 1 - m);
    P.hgt[k] = m * (0.55 + dome * 0.45 + rough * 0.35 + fine * 0.08) + (1 - m) * (fine * 0.12);
    P.rough[k] = lerp(0.95, 0.82 + rough * 0.1, m);
  });
  P.cavity(6, 2.2);
  return { P, tile: [T, T], strength: 2.4 };
}

// ---------------------------------------------------------------- Steinplatten (Boden)
function flagstone() {
  const S = 1024, P = new Painter(S), T = 2;
  const pal = [hex('#8e8a80'), hex('#9b927f'), hex('#7d7a74'), hex('#a49a86'), hex('#857f72')];
  const dirt = hex('#5a5347'), grout = hex('#6e675a');
  P.each((u, v, i, j, k) => {
    const n = 5;
    const vo = voronoi(u * n + (Nt(u, v, 8, 8, 1) - 0.5) * 0.12, v * n + (Nt(u, v, 8, 8, 2) - 0.5) * 0.12, n, 9, 0.75);
    const edge = (vo.d2 - vo.d1) * 0.5 * (T / n);
    const inside = edge - 0.01 - Nt(u, v, 20, 20, 0) * 0.006;
    const m = smooth(-0.002, 0.006, inside);
    const base = pal[(hash2(vo.id, 3) * pal.length) | 0], bf = 0.9 + hash2(vo.id, 7) * 0.2;
    const r1 = Nt(u, v, 16, 16, 0), r2 = Nt(u, v, 64, 64, 2);
    const f = bf * (0.85 + r1 * 0.25 + r2 * 0.08);
    P.r[k] = base[0] * f; P.g[k] = base[1] * f; P.b[k] = base[2] * f;
    lerpC(P, k, dirt[0], dirt[1], dirt[2], smooth(0.6, 0.85, Nt(u, v, 5, 5, 1)) * 0.25);
    const gf = 0.8 + r2 * 0.4;
    lerpC(P, k, grout[0] * gf, grout[1] * gf, grout[2] * gf, 1 - m);
    P.hgt[k] = m * (0.6 + smooth(0, 0.03, inside) * 0.3 + r1 * 0.25 + r2 * 0.06) + (1 - m) * r2 * 0.1;
    P.rough[k] = lerp(0.95, 0.75 + r1 * 0.15, m);
  });
  P.cavity(5, 2.5);
  return { P, tile: [T, T], strength: 2.2 };
}

// ---------------------------------------------------------------- Schindeln (Holz) / Schiefer: Reihen, v = hangaufwärts
function rowTiles({ seed, row, wmin, wmax, base, varc, grain, rough, rows = null }) {
  const S = 512, P = new Painter(S), T = 1;
  const R = rng(seed);
  const nrows = Math.round(T / row), rh = T / nrows;
  const layout = [];
  for (let r = 0; r < nrows; r++) {
    const xs = []; let x = R() * 0.1; const x0 = x;
    while (x < x0 + T - wmin) { const w = wmin + R() * (wmax - wmin); xs.push({ a: x, b: x + w, t: R(), s: R() }); x += w; }
    const sc = T / (x - x0); for (const s of xs) { s.a = x0 + (s.a - x0) * sc; s.b = x0 + (s.b - x0) * sc; }
    layout.push({ x0, xs, off: (R() - 0.5) * 0.02 });
  }
  P.each((u, v, i, j, k) => {
    const yy = v * T, r = Math.min(nrows - 1, Math.floor(yy / rh));
    const L = layout[r];
    let t = (yy - r * rh) / rh; // 0 = Unterkante
    const xx = (((u * T - L.x0) % T) + T) % T + L.x0;
    let s = L.xs[L.xs.length - 1];
    for (const q of L.xs) if (xx >= q.a && xx < q.b) { s = q; break; }
    const ed = Math.min(xx - s.a, s.b - xx);
    const bottomJag = (Nt(u, v, 24, 1, 1) - 0.5) * 0.25 * (grain ? 1 : 0.5);
    const gap = smooth(0.006, 0.0015, ed);
    const g = grain ? Nt(u + s.s, v, 40, 3, 2) : Nt(u, v, 24, 24, 2);
    const fine = Nt(u, v, 64, 64, 0);
    let c = mix3(base, varc, s.t);
    c = c.map((x) => x * (0.8 + g * 0.35 + fine * 0.05));
    const lich = smooth(0.74, 0.86, Nt(u, v, 6, 6, 1, 13, 7));
    c = mix3(c, hex('#9a9b6c'), lich * 0.45);
    const shade = smooth(0.0, 0.12, t + bottomJag * 0.3);
    c = c.map((x) => x * (0.65 + 0.35 * shade));
    c = mix3(c, [0.08, 0.07, 0.06], gap * 0.85);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = (1 - t) * 0.7 + g * 0.2 - gap * 0.6 + fine * 0.05;
    P.rough[k] = rough + g * 0.1;
  });
  P.cavity(4, 2);
  return { P, tile: [T, T], strength: 2.6 };
}
const shingle = () => rowTiles({ seed: 21, row: 0.2, wmin: 0.09, wmax: 0.22, base: hex('#5f5246'), varc: hex('#857462'), grain: true, rough: 0.8 });
const slate = () => rowTiles({ seed: 23, row: 0.2, wmin: 0.2, wmax: 0.3, base: hex('#4a5058'), varc: hex('#5e5b63'), grain: false, rough: 0.55 });

// ---------------------------------------------------------------- Farbe/Rost-Hilfe für Metall
const PAINT = hex('#5f6656'), RUST = hex('#7a4424'), RUST2 = hex('#a0602c'), IRON = hex('#55524d');
function paintWear(u, v, extra, chipF = 6) {
  const n = Nt(u, v, chipF, chipF, 0) * 0.55 + Nt(u, v, chipF * 4, chipF * 4, 1) * 0.45 + extra;
  return smooth(0.64, 0.69, n);
}

// ---------------------------------------------------------------- Genietete Bleche (Wände), versetzte Stöße
function plate() {
  const S = 1024, P = new Painter(S), T = 1.5; // Bleche 1,5 × 0,75 m, obere Reihe um 0,75 m versetzt
  const pitch = 0.0938, rr = 0.0135, off = 0.03;
  const yrs = [off, T / 2 - off, T / 2 + off, T - off];
  P.each((u, v, i, j, k) => {
    const x = u * T, y = v * T;
    const upper = y >= T / 2;
    const xs = upper ? (x + T / 2) % T : x; // senkrechte Naht je Reihe versetzt
    const sx = Math.min(xs, T - xs);
    const yh = y % (T / 2), sy = Math.min(yh, T / 2 - yh);
    const seam = Math.min(sx, sy);
    let riv = 0;
    const rx = Math.round((x - pitch / 2) / pitch) * pitch + pitch / 2;
    for (let q = 0; q < 4; q++) { const dx = x - rx, dy = y - yrs[q], d2 = dx * dx + dy * dy; if (d2 < rr * rr) { const e = Math.sqrt(1 - d2 / (rr * rr)); if (e > riv) riv = e; } }
    const ry = Math.round((y - pitch / 2) / pitch) * pitch + pitch / 2;
    for (const xr of [off, T - off]) { const dx = xs - xr, dy = y - ry, d2 = dx * dx + dy * dy; if (d2 < rr * rr) { const e = Math.sqrt(1 - d2 / (rr * rr)); if (e > riv) riv = e; } }
    // Roststreifen unter Nietreihen und an Nähten (unten = kleineres v)
    let streak = 0;
    for (const yr of [off, T / 2 + off]) {
      let dy = yr - y; if (dy < 0) dy += T; if (dy <= 0 || dy > 0.6) continue;
      const dx = x - rx;
      const e = Math.exp(-(dx * dx) / (0.00008 + dy * 0.0005)) * Math.exp(-dy / 0.22) * (0.4 + Nt(u, v, 40, 2, 2) * 0.9);
      if (e > streak) streak = e;
    }
    const rain = Nt(u, v, 30, 1, 1);
    const panel = smooth(0.0, 0.03, seam);
    const lapEdge = yh < 0.012 ? 0.3 : 0;
    const wear = paintWear(u, v, riv * 0.4 + (1 - smooth(0.004, 0.03, seam)) * 0.2);
    const big = Nt(u, v, 2, 2, 2), fine = Nt(u, v, 64, 64, 1), mid = Nt(u, v, 6, 6, 0, 30, 30);
    const f = 0.8 + big * 0.3 + fine * 0.05 + (rain - 0.5) * 0.12 + (mid - 0.5) * 0.15;
    setC(P, k, PAINT, f);
    const rt = smooth(0.4, 0.6, Nt(u, v, 12, 12, 2));
    lerpC(P, k, IRON[0] + (RUST[0] - IRON[0]) * rt, IRON[1] + (RUST[1] - IRON[1]) * rt, IRON[2] + (RUST[2] - IRON[2]) * rt, wear);
    const sr = clamp(streak * 1.2) * 0.7;
    lerpC(P, k, RUST[0] + (RUST2[0] - RUST[0]) * fine, RUST[1] + (RUST2[1] - RUST[1]) * fine, RUST[2] + (RUST2[2] - RUST[2]) * fine, sr);
    lerpC(P, k, 0.16, 0.15, 0.13, (1 - smooth(0.001, 0.0035, seam)) * 0.7);
    P.hgt[k] = panel * 0.45 + riv * 1.0 + lapEdge - wear * 0.06 + fine * 0.03 + big * 0.05;
    P.rough[k] = lerp(0.5 + big * 0.12, 0.82, wear) + streak * 0.2;
    P.metal[k] = wear * (1 - rt) * 0.55 + riv * 0.1;
  });
  P.cavity(3, 3);
  return { P, tile: [T, T], strength: 3 };
}

// ---------------------------------------------------------------- Wellblech (v = Gefälle abwärts → aufwärts)
function corrugated() {
  const S = 512, P = new Painter(S), T = 1;
  const galv = hex('#5f6462');
  P.each((u, v, i, j, k) => {
    const streak = Nt(u, v, 48, 2, 0), streak2 = Nt(u, v, 20, 1, 1);
    const fine = Nt(u, v, 64, 64, 2), big = Nt(u, v, 2, 2, 1);
    const rustA = smooth(0.5, 0.78, Nt(u, v, 4, 3, 2) * 0.55 + streak * 0.45);
    setC(P, k, galv, 0.78 + streak2 * 0.3 + fine * 0.05 + (big - 0.5) * 0.2);
    const t = clamp(rustA * 0.9 + (streak - 0.5) * 0.3 * rustA);
    lerpC(P, k, RUST[0] + (RUST2[0] - RUST[0]) * streak, RUST[1] + (RUST2[1] - RUST[1]) * streak, RUST[2] + (RUST2[2] - RUST[2]) * streak, t);
    const nx = (u * T * 8) % 1, nd = Math.hypot((nx - 0.5) / 8, Math.min(v, 1 - v) - 0.04);
    const nail = smooth(0.009, 0.004, nd);
    lerpC(P, k, 0.2, 0.18, 0.16, nail * 0.8);
    lerpC(P, k, RUST[0], RUST[1], RUST[2], smooth(0.04, 0.0, Math.abs((nx - 0.5) / 8)) * smooth(0.04, 0.2, v) * (1 - smooth(0.2, 0.4, v)) * 0.6);
    P.hgt[k] = streak * 0.15 + nail * 0.6 + fine * 0.05 - rustA * 0.05;
    P.rough[k] = lerp(0.48, 0.85, rustA);
    P.metal[k] = (1 - rustA) * 0.6;
  });
  return { P, tile: [T, T], strength: 2 };
}

// ---------------------------------------------------------------- Riffelblech (Böden)
function tread() {
  const S = 512, P = new Painter(S), T = 0.5;
  P.each((u, v, i, j, k) => {
    const n = 10, gx = u * n, gy = v * n;
    const ci = Math.floor(gx), cj = Math.floor(gy);
    const fx = gx - ci - 0.5, fy = gy - cj - 0.5;
    const s = (ci + cj) & 1 ? 1 : -1;
    const a = (fx + s * fy) * 0.7071, b = (fx - s * fy) * 0.7071;
    const d = (a * a) / 0.09 + (b * b) / 0.0045;
    const bump = smooth(1, 0.55, d);
    const fine = Nt(u, v, 32, 32, 1), big = Nt(u, v, 3, 3, 0);
    const rust = smooth(0.6, 0.78, big * 0.7 + fine * 0.3) * (1 - bump * 0.7);
    let c = hex('#5f625f').map((q) => q * (0.8 + fine * 0.3));
    c = mix3(c, hex('#8a8d8a'), bump * 0.5);
    c = mix3(c, mix3(RUST, RUST2, fine), rust * 0.8);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = bump * 0.8 + fine * 0.05;
    P.rough[k] = lerp(0.6, 0.35, bump) + rust * 0.35;
    P.metal[k] = (1 - rust) * 0.75;
  });
  P.cavity(3, 2);
  return { P, tile: [T, T], strength: 3 };
}

// ---------------------------------------------------------------- Schmiedeeisen (Beschläge, Axtköpfe)
function iron() {
  const S = 512, P = new Painter(S), T = 0.5;
  P.each((u, v, i, j, k) => {
    const vo = voronoi(u * 12, v * 12, 12, 3, 0.9);
    const dent = smooth(0.0, 0.55, vo.d1);
    const fine = Nt(u, v, 64, 64, 0), big = Nt(u, v, 1, 1, 1), mid = Nt(u, v, 4, 4, 2);
    const rust = smooth(0.68, 0.82, big * 0.8 + mid * 0.2);
    const f = 0.82 + fine * 0.12 + (1 - dent) * 0.1 + (mid - 0.5) * 0.12;
    setC(P, k, IRON, f);
    lerpC(P, k, RUST[0] * (0.8 + fine * 0.4), RUST[1] * (0.8 + fine * 0.4), RUST[2] * (0.8 + fine * 0.4), rust * 0.75);
    P.hgt[k] = dent * 0.35 + fine * 0.08 + rust * 0.1;
    P.rough[k] = lerp(0.45 + fine * 0.1, 0.85, rust);
    P.metal[k] = (1 - rust) * 0.7;
  });
  return { P, tile: [T, T], strength: 1.2 };
}

// ---------------------------------------------------------------- Stahl (Klingen, Läufe): gebürstet entlang u
function steel() {
  const S = 512, P = new Painter(S), T = 0.3;
  P.each((u, v, i, j, k) => {
    const br = Nt(u, v, 3, 160, 0), fine = Nt(u, v, 64, 64, 1), big = Nt(u, v, 2, 2, 2);
    const pit = smooth(0.8, 0.9, Nt(u, v, 40, 40, 2));
    const stain = smooth(0.55, 0.8, big);
    let c = hex('#a4a7a8').map((q) => q * (0.85 + br * 0.2));
    c = mix3(c, hex('#6d6a64'), stain * 0.45);
    c = mix3(c, RUST, pit * 0.6);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = br * 0.1 - pit * 0.3 + fine * 0.05;
    P.rough[k] = 0.28 + br * 0.1 + stain * 0.15 + pit * 0.3;
    P.metal[k] = 0.9 - pit * 0.6;
  });
  return { P, tile: [T, T], strength: 1 };
}

// ---------------------------------------------------------------- Messing
function brass() {
  const S = 256, P = new Painter(S), T = 0.15;
  P.each((u, v, i, j, k) => {
    const big = Nt(u, v, 3, 3, 0), fine = Nt(u, v, 32, 32, 1), scr = Nt(u, v, 2, 90, 2);
    const pat = smooth(0.55, 0.8, big);
    let c = hex('#c39a4c').map((q) => q * (0.85 + fine * 0.2));
    c = mix3(c, hex('#5f5a3a'), pat * 0.6);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = scr * 0.08 + fine * 0.05;
    P.rough[k] = 0.3 + pat * 0.35 + scr * 0.08;
    P.metal[k] = 0.92 - pat * 0.4;
  });
  return { P, tile: [T, T], strength: 1 };
}

// ---------------------------------------------------------------- Leder (neutral braun, per Vertex-Farbe getönt)
function leather() {
  const S = 512, P = new Painter(S), T = 0.4;
  P.each((u, v, i, j, k) => {
    const vo = voronoi(u * 120, v * 120, 120, 5, 0.9);
    const peb = smooth(0.0, 0.45, vo.d2 - vo.d1);
    const big = Nt(u, v, 2, 2, 0), mid = Nt(u, v, 8, 8, 1);
    const cr1 = Math.abs(Nt(u, v, 3, 3, 2) - 0.5), crease = smooth(0.012, 0.0, cr1) * smooth(0.3, 0.7, mid);
    const wear = smooth(0.55, 0.8, big);
    let c = hex('#7a5233').map((q) => q * (0.82 + mid * 0.3 + peb * 0.06));
    c = mix3(c, hex('#a57a52'), wear * 0.45);
    c = mix3(c, hex('#3a2416'), crease * 0.6);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = peb * 0.35 - crease * 0.8 + mid * 0.1;
    P.rough[k] = 0.62 + peb * 0.12 - wear * 0.12;
  });
  P.cavity(2, 3);
  return { P, tile: [T, T], strength: 1.6 };
}

// ---------------------------------------------------------------- Schnurwicklung (Bänder quer zur Länge v)
function cord() {
  const S = 256, P = new Painter(S), T = 0.05; // Kachel 5 cm, 8 Windungen
  P.each((u, v, i, j, k) => {
    const band = fract(v * 8 + u * 1);
    const prof = Math.sin(band * Math.PI);
    const twist = fract((u * 6 - v * 8 * 3) + band * 0.5);
    const tw = Math.sin(twist * Math.PI * 2) * 0.5 + 0.5;
    const fine = Nt(u, v, 32, 32, 0);
    let c = hex('#a88b5c').map((q) => q * (0.55 + prof * 0.45 + tw * 0.08 + fine * 0.15));
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = prof * 0.8 + tw * 0.15 + fine * 0.1;
    P.rough[k] = 0.88;
  });
  return { P, tile: [T, T], strength: 3 };
}

// ---------------------------------------------------------------- Feuerstein (Abschläge)
function flint() {
  const S = 512, P = new Painter(S), T = 0.15;
  P.each((u, v, i, j, k) => {
    const n = 7;
    const vo = voronoi(u * n + (Nt(u, v, 4, 4, 1) - 0.5) * 0.3, v * n + (Nt(u, v, 4, 4, 2) - 0.5) * 0.3, n, 13, 0.9);
    const edge = vo.d2 - vo.d1;
    const ridge = smooth(0.08, 0.0, edge);
    const rip = Math.sin(vo.d1 * 70 + hash2(vo.id, 4) * 6) * 0.5 + 0.5;
    const big = Nt(u, v, 2, 2, 0), fine = Nt(u, v, 48, 48, 2);
    const cortex = smooth(0.68, 0.76, big);
    let c = mix3(hex('#4a4540'), hex('#6d655b'), hash2(vo.id, 9) * 0.6 + rip * 0.15);
    c = mix3(c, hex('#8c8274'), ridge * 0.35);
    c = mix3(c, hex('#cfc6b0').map((q) => q * (0.85 + fine * 0.2)), cortex);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = (1 - cortex) * (vo.d1 * -0.6 + ridge * 0.4 + rip * 0.06) + cortex * (0.2 + fine * 0.3);
    P.rough[k] = lerp(0.32 + rip * 0.06, 0.9, cortex);
  });
  return { P, tile: [T, T], strength: 2.2 };
}

// ---------------------------------------------------------------- Knochen
function bone() {
  const S = 256, P = new Painter(S), T = 0.2;
  P.each((u, v, i, j, k) => {
    const st = Nt(u, v, 24, 2, 0), fine = Nt(u, v, 48, 48, 1), big = Nt(u, v, 3, 3, 2);
    const pore = smooth(0.78, 0.86, fine);
    let c = hex('#d8cfb6').map((q) => q * (0.85 + st * 0.15));
    c = mix3(c, hex('#9a8466'), smooth(0.5, 0.85, big) * 0.6);
    c = mix3(c, hex('#5a4a38'), pore * 0.5);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = st * 0.2 - pore * 0.4;
    P.rough[k] = 0.55 + big * 0.2;
  });
  return { P, tile: [T, T], strength: 1.5 };
}

// ---------------------------------------------------------------- Fell (neutral, wird getönt), Strähnen entlang v
function fur() {
  const S = 512, P = new Painter(S), T = 0.3;
  P.each((u, v, i, j, k) => {
    const wu = u + (Nt(u, v, 3, 3, 1) - 0.5) * 0.06;
    const s1 = Nt(wu, v, 110, 6, 0), s2 = Nt(wu, v, 40, 3, 2), lock = Nt(wu, v, 10, 5, 1);
    const tip = fract(v * 5 + lock * 1.3);
    const hgt = s1 * 0.45 + s2 * 0.35 + lock * 0.3;
    let c = hex('#b8a88e').map((q) => q * (0.45 + hgt * 0.6 + tip * 0.1));
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = hgt;
    P.rough[k] = 0.9;
  });
  P.cavity(3, 3);
  return { P, tile: [T, T], strength: 3 };
}

// ---------------------------------------------------------------- Segeltuch / Stoff
function cloth() {
  const S = 256, P = new Painter(S), T = 0.04; // 16 Fäden je Kachel
  P.each((u, v, i, j, k) => {
    const n = 16, gx = u * n, gy = v * n, ci = Math.floor(gx), cj = Math.floor(gy);
    const fx = gx - ci, fy = gy - cj;
    const over = (ci + cj) & 1;
    const pu = Math.sin(fy * Math.PI), pv = Math.sin(fx * Math.PI);
    const h = over ? pu * 0.7 + 0.3 : pv * 0.7 + 0.3;
    const fine = Nt(u, v, 32, 32, 0), slub = Nt(u, v, 4, 64, 1);
    let c = hex('#c4b79a').map((q) => q * (0.78 + h * 0.2 + slub * 0.1));
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = h * 0.6 + fine * 0.1;
    P.rough[k] = 0.92;
  });
  return { P, tile: [T, T], strength: 2 };
}

// ---------------------------------------------------------------- Naturfels
function rock() {
  const S = 512, P = new Painter(S), T = 1;
  P.each((u, v, i, j, k) => {
    const a = Nt(u, v, 2, 2, 0), b = Nt(u, v, 8, 8, 1), c1 = Nt(u, v, 32, 32, 2), d = Nt(u, v, 96, 96, 0);
    const crack = smooth(0.015, 0.0, Math.abs(Nt(u, v, 4, 4, 2) - 0.5)) * smooth(0.4, 0.6, b);
    const lich = smooth(0.7, 0.8, Nt(u, v, 6, 6, 0, 77, 9));
    const lich2 = smooth(0.78, 0.84, Nt(u, v, 12, 12, 1, 9, 3));
    let c = hex('#87847c').map((q) => q * (0.7 + a * 0.25 + b * 0.15 + d * 0.08));
    c = mix3(c, hex('#a8a37a'), lich * 0.5);
    c = mix3(c, hex('#d8d6c8'), lich2 * 0.5);
    c = mix3(c, [0.15, 0.14, 0.13], crack * 0.8);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = a * 0.4 + b * 0.35 + c1 * 0.2 + d * 0.06 - crack * 0.6 + lich2 * 0.05;
    P.rough[k] = 0.85 - lich2 * 0.05;
  });
  P.cavity(5, 2);
  return { P, tile: [T, T], strength: 2.5 };
}

// ---------------------------------------------------------------- Borke (Rinde), Furchen entlang v
function bark() {
  const S = 512, P = new Painter(S), T = 0.6;
  P.each((u, v, i, j, k) => {
    const wu = u + (Nt(u, v, 2, 4, 1) - 0.5) * 0.05;
    const f = Nt(wu, v, 18, 2, 0), f2 = Nt(wu, v, 50, 4, 2);
    const ridge = smooth(0.35, 0.65, f);
    const hc = smooth(0.85, 0.9, Nt(u, v, 6, 30, 1)) * ridge;
    const moss = smooth(0.66, 0.78, Nt(u, v, 3, 3, 2, 5, 5));
    let c = mix3(hex('#2e241c'), hex('#6d5f50'), ridge * 0.8 + f2 * 0.2);
    c = mix3(c, hex('#56602e'), moss * 0.55);
    c = mix3(c, [0.1, 0.08, 0.06], hc);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = ridge * 0.8 + f2 * 0.25 - hc * 0.5 + moss * 0.1;
    P.rough[k] = 0.92;
  });
  P.cavity(4, 2.5);
  return { P, tile: [T, T], strength: 3 };
}

// ---------------------------------------------------------------- Erde / Asche
function soil() {
  const S = 512, P = new Painter(S), T = 0.6;
  P.each((u, v, i, j, k) => {
    const a = Nt(u, v, 4, 4, 0), b = Nt(u, v, 24, 24, 1), c1 = Nt(u, v, 80, 80, 2);
    const vo = voronoi(u * 30, v * 30, 30, 21, 0.9);
    const peb = smooth(0.35, 0.2, vo.d1) * (hash2(vo.id, 2) > 0.7 ? 1 : 0);
    let c = hex('#4a3826').map((q) => q * (0.7 + a * 0.3 + b * 0.2 + c1 * 0.1));
    c = mix3(c, hex('#8a8070').map((q) => q * (0.8 + hash2(vo.id, 5) * 0.3)), peb);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = a * 0.3 + b * 0.3 + c1 * 0.15 + peb * 0.5;
    P.rough[k] = 0.95 - peb * 0.15;
  });
  P.cavity(3, 2);
  return { P, tile: [T, T], strength: 2.5 };
}

// ---------------------------------------------------------------- Verkohltes Holz mit Glutrissen (emissiveMap)
function charwood() {
  const S = 256, P = new Painter(S), T = 0.3;
  P.emis = new Float32Array(S * S);
  P.each((u, v, i, j, k) => {
    const vo = voronoi(u * 10 + (Nt(u, v, 4, 4, 1) - 0.5) * 0.4, v * 6, 10, 7, 0.8);
    const edge = vo.d2 - vo.d1;
    const crack = smooth(0.09, 0.0, edge);
    const ash = smooth(0.55, 0.75, Nt(u, v, 6, 6, 0));
    let c = mix3(hex('#1a1614'), hex('#3a3430'), Nt(u, v, 32, 32, 2));
    c = mix3(c, hex('#8a8782'), ash * 0.7);
    c = mix3(c, [0.05, 0.03, 0.02], crack);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = (1 - crack) * 0.6 + ash * 0.1;
    P.rough[k] = 0.95;
    P.emis[k] = crack * (0.6 + Nt(u, v, 8, 8, 1) * 0.6) * (1 - ash);
  });
  return { P, tile: [T, T], strength: 2.5 };
}

// ---------------------------------------------------------------- Fleisch (roh, marmoriert) / gebraten
function meat() {
  const S = 256, P = new Painter(S), T = 0.15;
  P.each((u, v, i, j, k) => {
    const f = Nt(u, v, 4, 24, 0), m = Math.abs(Nt(u, v, 3, 3, 1) - 0.5), m2 = Math.abs(Nt(u, v, 6, 6, 2) - 0.5);
    const fat = Math.max(smooth(0.03, 0.0, m), smooth(0.018, 0.0, m2) * 0.7);
    let c = mix3(hex('#8e2a22'), hex('#b2463a'), f);
    c = mix3(c, hex('#eadbc8'), fat * 0.85);
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = f * 0.4 + fat * 0.2;
    P.rough[k] = 0.4 + f * 0.1;
  });
  return { P, tile: [T, T], strength: 1.5 };
}
function cooked() {
  const S = 256, P = new Painter(S), T = 0.15;
  P.each((u, v, i, j, k) => {
    const a = Nt(u, v, 6, 6, 0), b = Nt(u, v, 24, 24, 1);
    const grill = smooth(0.12, 0.0, Math.abs(fract(u * 5 + v * 5) - 0.5) - 0.38);
    const char = smooth(0.62, 0.8, a * 0.7 + b * 0.3);
    let c = mix3(hex('#6b3418'), hex('#9a5a2a'), b);
    c = mix3(c, hex('#2a140a'), Math.max(char, grill * 0.8));
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = a * 0.4 + b * 0.3 - grill * 0.3;
    P.rough[k] = 0.55 + char * 0.3;
  });
  P.cavity(3, 2);
  return { P, tile: [T, T], strength: 2 };
}

// ---------------------------------------------------------------- Pflanzenblatt (Beet, Beeren)
function leaf() {
  const S = 256, P = new Painter(S), T = 0.12;
  P.each((u, v, i, j, k) => {
    const vein = smooth(0.02, 0.0, Math.abs(fract(u * 4 + Math.abs(v - 0.5) * 3) - 0.5) - 0.46);
    const a = Nt(u, v, 6, 6, 0), b = Nt(u, v, 32, 32, 1);
    let c = mix3(hex('#3f6a2a'), hex('#5d8a36'), a);
    c = mix3(c, hex('#8fb060'), vein * 0.5);
    c = c.map((q) => q * (0.9 + b * 0.15));
    P.col(k, c[0], c[1], c[2]);
    P.hgt[k] = vein * 0.4 + b * 0.1;
    P.rough[k] = 0.6;
  });
  return { P, tile: [T, T], strength: 1.5 };
}

// ---------------------------------------------------------------- Schadensüberlagerung (für Bauteile ab 50 %)
function damage() {
  const S = 512, P = new Painter(S), T = 2;
  const R = rng(77);
  const cracks = [];
  for (let c = 0; c < 22; c++) {
    let x = R(), y = R(), a = R() * Math.PI * 2; const pts = [[x, y]];
    const n = 8 + (R() * 14) | 0;
    for (let s = 0; s < n; s++) { a += (R() - 0.5) * 1.2; x += Math.cos(a) * 0.012; y += Math.sin(a) * 0.012; pts.push([x, y]); }
    cracks.push(pts);
  }
  // R: Risse, G: Ruß/Brand, B: Abplatzer
  const cr = new Float32Array(S * S);
  for (const pts of cracks) {
    for (let s = 0; s < pts.length - 1; s++) {
      const [x0, y0] = pts[s], [x1, y1] = pts[s + 1];
      const w = 1 - s / pts.length;
      for (let t = 0; t <= 1; t += 0.1) {
        const x = lerp(x0, x1, t), y = lerp(y0, y1, t);
        const ci = Math.floor(fract(x) * S), cj = Math.floor(fract(y) * S);
        const rad = Math.max(1, Math.round(1.6 * w));
        for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
          const kk = ((cj + dj + S) % S) * S + ((ci + di + S) % S);
          cr[kk] = Math.max(cr[kk], (1 - Math.hypot(di, dj) / (rad + 1)) * (0.6 + 0.4 * w));
        }
      }
    }
  }
  P.each((u, v, i, j, k) => {
    const soot = smooth(0.5, 0.72, Nt(u, v, 3, 3, 0) * 0.7 + Nt(u, v, 12, 12, 1) * 0.3);
    const chip = smooth(0.74, 0.8, Nt(u, v, 10, 10, 2));
    P.col(k, cr[k], soot, chip);
  });
  return P;
}

// ---------------------------------------------------------------- Bibliothek
const GEN = { timber, thatch, masonry, flagstone, shingle, slate, plate, corrugated, tread, iron, steel, brass, leather, cord, flint, bone, fur, cloth, rock, bark, soil, charwood, meat, cooked, leaf };
const TEX = {};
export const texTimes = {};
export function getTex(name) {
  if (TEX[name]) return TEX[name];
  const t0 = performance.now();
  const g = GEN[name]();
  TEX[name] = g.P.textures({ strength: g.strength, tile: g.tile });
  TEX[name].tile = g.tile;
  texTimes[name] = Math.round(performance.now() - t0);
  return TEX[name];
}
let DMG = null;
export function getDamageTex() {
  if (DMG) return DMG;
  const P = damage();
  const n = P.w * P.h, d = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) { d[k * 4] = P.r[k] * 255; d[k * 4 + 1] = P.g[k] * 255; d[k * 4 + 2] = P.b[k] * 255; d[k * 4 + 3] = 255; }
  DMG = new THREE.DataTexture(d, P.w, P.h);
  DMG.wrapS = DMG.wrapT = THREE.RepeatWrapping;
  DMG.magFilter = THREE.LinearFilter; DMG.minFilter = THREE.LinearMipmapLinearFilter; DMG.generateMipmaps = true;
  DMG.needsUpdate = true;
  return DMG;
}
export const TEX_NAMES = Object.keys(GEN);
