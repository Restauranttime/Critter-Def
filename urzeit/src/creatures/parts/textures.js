// Texturen der Tiere, alles im Code erzeugt (DataTexture, keine Dateien):
// * Detailtexturen (kachelbar, dreiachsig projiziert): RG = Normale, B = Hohlraum/Helligkeit, A = Rauheit
//   'schuppen', 'federn', 'fell', 'haut', 'panzer'
// * Karten-Atlas für Feder- und Haarkarten (RGBA mit Alpha)
// * Musterkarten je Art (u entlang des Körpers, v Rücken→Bauch): R dunkles Muster, G Bauch, B helles Muster, A Narben
import * as THREE from 'three';
import { mulberry32, makeNoise2, fbm } from '../../core/noise.js';

const cache = new Map();

function dataTex(data, w, h, opts = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// kachelbares Wertrauschen
function tileNoise(size, cells, seed) {
  const rnd = mulberry32(seed);
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y) => {
    const fx = (x / size) * cells, fy = (y / size) * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = g[((ix % cells + cells) % cells) + cells * ((iy % cells + cells) % cells)];
    const b = g[(((ix + 1) % cells + cells) % cells) + cells * ((iy % cells + cells) % cells)];
    const c = g[((ix % cells + cells) % cells) + cells * (((iy + 1) % cells + cells) % cells)];
    const d = g[(((ix + 1) % cells + cells) % cells) + cells * (((iy + 1) % cells + cells) % cells)];
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };
}
function tileFbm(size, base, oct, seed) {
  const ns = [];
  for (let o = 0; o < oct; o++) ns.push(tileNoise(size, base << o, seed + o * 17));
  return (x, y) => { let s = 0, a = 1, n = 0; for (let o = 0; o < oct; o++) { s += ns[o](x, y) * a; n += a; a *= 0.5; } return s / n; };
}

// Kachelbares Voronoi: liefert F1, F2 und Zellen-Zufall
function makeVoronoi(size, cells, seed, jitter = 0.85) {
  const rnd = mulberry32(seed);
  const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), pr = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) { px[i] = 0.5 + (rnd() - 0.5) * jitter; py[i] = 0.5 + (rnd() - 0.5) * jitter; pr[i] = rnd(); }
  const cs = size / cells;
  const out = { f1: 0, f2: 0, r: 0, dx: 0, dy: 0 };
  return (x, y) => {
    const cx = Math.floor(x / cs), cy = Math.floor(y / cs);
    let f1 = 1e9, f2 = 1e9, r = 0, dx1 = 0, dy1 = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const wx = ((gx % cells) + cells) % cells, wy = ((gy % cells) + cells) % cells;
      const k = wx + wy * cells;
      const qx = (gx + px[k]) * cs, qy = (gy + py[k]) * cs;
      const ddx = x - qx, ddy = y - qy;
      const d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < f1) { f2 = f1; f1 = d; r = pr[k]; dx1 = ddx; dy1 = ddy; } else if (d < f2) f2 = d;
    }
    out.f1 = f1 / cs; out.f2 = f2 / cs; out.r = r; out.dx = dx1 / cs; out.dy = dy1 / cs;
    return out;
  };
}

// Höhe + Helligkeit + Rauheit → RGBA-Daten
function pack(size, height, cav, rough, strength) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = x + y * size;
    const hl = height[((x - 1 + size) % size) + y * size], hr = height[((x + 1) % size) + y * size];
    const hd = height[x + ((y - 1 + size) % size) * size], hu = height[x + ((y + 1) % size) * size];
    let nx = (hl - hr) * strength, ny = (hd - hu) * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l;
    data[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    data[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, cav[i])) * 255);
    data[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, rough[i])) * 255);
  }
  return data;
}

const S = 512;

function genScales(seed, big = 0.35) {
  // Kleine Schuppen, dazwischen größere Höckerschuppen (wie bei echter Dinosaurierhaut)
  const vS = makeVoronoi(S, 40, seed, 0.9);
  const vB = makeVoronoi(S, 11, seed + 5, 0.7);
  const nz = tileFbm(S, 8, 4, seed + 9);
  const H = new Float32Array(S * S), C = new Float32Array(S * S), R = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x + y * S;
    const b = vB(x, y);
    const bigCell = b.r < big;
    const eb = b.f2 - b.f1;
    let h, c;
    const n = nz(x, y);
    if (bigCell && b.f1 < 0.42) {
      // große, gewölbte Höckerschuppe
      const t = Math.min(1, b.f1 / 0.42);
      h = 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - t * t));
      const rim = Math.min(1, (0.42 - b.f1) / 0.06);
      h *= 0.6 + 0.4 * rim;
      c = 0.82 + 0.18 * (1 - t) * rim;
    } else {
      const s = vS(x, y);
      const e = s.f2 - s.f1;
      const dome = Math.min(1, e / 0.38);
      h = 0.25 + 0.4 * Math.sqrt(dome) * (0.8 + 0.4 * s.r);
      c = 0.58 + 0.42 * Math.min(1, e / 0.22) * (0.88 + 0.2 * s.r);
      // Ring um große Schuppen
      if (bigCell) { const rr = Math.min(1, Math.max(0, (b.f1 - 0.42) / 0.12)); h *= 0.6 + 0.4 * rr; c *= 0.8 + 0.2 * rr; }
    }
    h += (n - 0.5) * 0.12;
    H[i] = h; C[i] = c * (0.9 + 0.2 * n); R[i] = 0.55 + 0.4 * (1 - c) + (n - 0.5) * 0.2;
    void eb;
  }
  return pack(S, H, C, R, 6);
}

function genFeathers(seed) {
  // Dachziegelartig überlappende Konturfedern mit Schaft und Ästen; Federspitzen zeigen nach +v
  const rnd = mulberry32(seed);
  const H = new Float32Array(S * S), C = new Float32Array(S * S), R = new Float32Array(S * S);
  const cols = 16, rows = 22;
  const cw = S / cols, rh = S / rows;
  const jit = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) jit.push([(rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.3, 0.85 + rnd() * 0.3, rnd()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x + y * S;
    let best = -1, bh = 0, bc = 0;
    const r0 = Math.floor(y / rh);
    // Federn weiter unten (größere Reihe) liegen oben drauf
    for (let dr = 2; dr >= -1; dr--) {
      const r = r0 + dr;
      const wr = ((r % rows) + rows) % rows;
      const off = (r & 1) * 0.5;
      const c0 = Math.floor(x / cw - off);
      for (let dc = -1; dc <= 1; dc++) {
        const c = c0 + dc;
        const wc = ((c % cols) + cols) % cols;
        const J = jit[wc + wr * cols];
        const cx = (c + off + 0.5 + J[0]) * cw, tipY = (r + 1 + J[1]) * rh;
        const fw = cw * 0.62 * J[2], fl = rh * 2.6 * J[2];
        const lx = (x - cx) / fw;
        const ly = (tipY - y) / fl; // 0 an der Spitze, 1 am Ansatz
        if (ly < 0 || ly > 1) continue;
        const half = Math.sqrt(Math.max(0, 1 - Math.pow(1 - ly, 2))) * (1 - 0.35 * ly);
        if (Math.abs(lx) > half) continue;
        if (r > best) {
          best = r;
          const edge = 1 - Math.abs(lx) / Math.max(half, 1e-3);
          const shaft = Math.exp(-Math.pow(lx * 7, 2)) * 0.5;
          const barb = 0.5 + 0.5 * Math.sin((Math.abs(lx) * 2.2 + ly * 3.2) * 18 + J[3] * 6);
          bh = (1 - ly) * 0.45 + 0.35 * Math.sqrt(edge) + shaft * 0.3 + barb * 0.08;
          bc = 0.62 + 0.38 * Math.min(1, edge * 3) * (0.85 + 0.15 * barb) - shaft * 0.12 + (J[3] - 0.5) * 0.1;
        }
      }
    }
    if (best < -1e8) { bh = 0; bc = 0.4; }
    H[i] = bh; C[i] = bc; R[i] = 0.7 + 0.25 * (1 - bc);
  }
  return pack(S, H, C, R, 5);
}

function genFur(seed, len = 16, count = 9000) {
  // Haarsträhnen, die nach +v (unten/hinten) fallen
  const rnd = mulberry32(seed);
  const H = new Float32Array(S * S).fill(0.2);
  const nz = tileFbm(S, 6, 3, seed + 3);
  for (let n = 0; n < count; n++) {
    let x = rnd() * S, y = rnd() * S;
    const L = len * (0.6 + rnd() * 0.8);
    let ang = Math.PI / 2 + (rnd() - 0.5) * 0.5 + (nz(x, y) - 0.5) * 1.2;
    const w = 0.4 + rnd() * 0.5;
    for (let s = 0; s < L; s++) {
      const t = s / L;
      const v = w * Math.sin(t * Math.PI) * (0.7 + 0.3 * rnd());
      const ix = ((Math.round(x) % S) + S) % S, iy = ((Math.round(y) % S) + S) % S;
      H[ix + iy * S] = Math.max(H[ix + iy * S], 0.2 + v);
      const ix2 = (ix + 1) % S;
      H[ix2 + iy * S] = Math.max(H[ix2 + iy * S], 0.2 + v * 0.5);
      x += Math.cos(ang); y += Math.sin(ang);
      ang += (rnd() - 0.5) * 0.15;
    }
  }
  const C = new Float32Array(S * S), R = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) { C[i] = 0.55 + 0.5 * Math.min(1, H[i]); R[i] = 0.85; }
  return pack(S, H, C, R, 3.5);
}

function genSkin(seed) {
  // feine, ledrige Haut mit Falten (Flughaut, Rüssel, Fußsohlen, Nase)
  const v = makeVoronoi(S, 64, seed, 0.95);
  const nz = tileFbm(S, 4, 5, seed + 1);
  const H = new Float32Array(S * S), C = new Float32Array(S * S), R = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x + y * S;
    const c = v(x, y);
    const e = Math.min(1, (c.f2 - c.f1) / 0.3);
    const n = nz(x, y);
    const wr = 1 - Math.abs(Math.sin((y / S) * Math.PI * 26 + n * 9)) ;
    H[i] = 0.4 * Math.sqrt(e) + 0.25 * Math.pow(wr, 6) * -1 + n * 0.3;
    C[i] = 0.72 + 0.28 * e - Math.pow(wr, 6) * 0.15;
    R[i] = 0.6 + (1 - e) * 0.25;
  }
  return pack(S, H, C, R, 4);
}

function genArmor(seed) {
  // Knochenplatten (Osteoderme) mit Rillen, dazwischen kleine Schuppen
  const vB = makeVoronoi(S, 7, seed, 0.6);
  const vS = makeVoronoi(S, 48, seed + 2, 0.9);
  const nz = tileFbm(S, 8, 4, seed + 4);
  const H = new Float32Array(S * S), C = new Float32Array(S * S), R = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x + y * S;
    const b = vB(x, y);
    const n = nz(x, y);
    const e = b.f2 - b.f1;
    let h, c;
    if (e > 0.12) {
      const t = Math.min(1, (e - 0.12) / 0.25);
      h = 0.5 + 0.4 * Math.sqrt(t) + (n - 0.5) * 0.25 + 0.05 * Math.sin(b.f1 * 60);
      c = 0.75 + 0.25 * t;
    } else {
      const s = vS(x, y);
      h = 0.2 + 0.2 * Math.sqrt(Math.min(1, (s.f2 - s.f1) / 0.3));
      c = 0.55 + 0.2 * Math.min(1, (s.f2 - s.f1) / 0.2);
    }
    H[i] = h; C[i] = c * (0.9 + 0.2 * n); R[i] = 0.55 + 0.35 * (1 - c);
  }
  return pack(S, H, C, R, 6);
}

export function getDetailTexture(kind) {
  const key = 'det:' + kind;
  if (cache.has(key)) return cache.get(key);
  let data;
  if (kind === 'schuppen') data = genScales(11);
  else if (kind === 'schuppen_grob') data = genScales(23, 0.55);
  else if (kind === 'federn') data = genFeathers(7);
  else if (kind === 'fell') data = genFur(5, 14, 9000);
  else if (kind === 'wolle') data = genFur(9, 26, 7000);
  else if (kind === 'panzer') data = genArmor(3);
  else data = genSkin(13);
  const t = dataTex(data, S, S);
  cache.set(key, t);
  return t;
}

// ---------------------------------------------------------------------------------------------
// Karten-Atlas 512×512: [0] Konturfeder, [1] Schwungfeder, [2] Haarsträhne lang, [3] Flaum/kurzes Fell
export const CARD_SLOTS = [
  [0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5], [0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1],
];
export function getCardAtlas() {
  if (cache.has('cards')) return cache.get('cards');
  const N = 512, data = new Uint8Array(N * N * 4);
  const rnd = mulberry32(77);
  const put = (x, y, lum, a) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = (x + y * N) * 4;
    if (a > data[i + 3] / 255) { data[i] = data[i + 1] = data[i + 2] = Math.round(Math.min(1, lum) * 255); data[i + 3] = Math.round(a * 255); }
  };
  // Federn: Ansatz bei v0 des Feldes, Spitze bei v1
  const feather = (x0, y0, w, h, asym, slim) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = y / h; // 0 Ansatz … 1 Spitze
      const u = (x / w) * 2 - 1;
      const shape = Math.pow(Math.sin(Math.min(1, v * 1.08) * Math.PI * 0.5 + 0.08), 0.6) * Math.pow(1 - v, 0.32) * slim;
      const lim = u < 0 ? shape * (1 - asym) : shape * (1 + asym * 0.3);
      if (Math.abs(u) > lim || v < 0.05) continue;
      const shaft = Math.abs(u) < 0.035 ? 1 : 0;
      const barbs = 0.5 + 0.5 * Math.sin((Math.abs(u) * 1.4 - v) * 70);
      const edge = 1 - Math.abs(u) / Math.max(lim, 1e-3);
      const lum = shaft ? 0.95 : 0.6 + 0.3 * barbs * (0.6 + 0.4 * edge) + 0.1 * edge;
      const a = edge < 0.08 ? (0.3 + 0.6 * barbs) : 1;
      put(x0 + x, y0 + y, lum, a);
    }
  };
  feather(0, 0, 256, 256, 0.0, 0.92);
  feather(256, 0, 256, 256, 0.45, 0.55);
  // Haarsträhne (lang, wellig), Ansatz bei v0, Spitze bei v1
  const lock = (x0, y0, w, h, n, wav, len) => {
    for (let k = 0; k < n; k++) {
      let x = w * (0.32 + rnd() * 0.36), y = 0;
      const spread = (rnd() - 0.5) * 0.9;
      const ph = rnd() * 6.28;
      const L = h * len * (0.7 + rnd() * 0.3);
      const lum0 = 0.55 + rnd() * 0.45;
      for (let s = 0; s < L; s++) {
        const t = s / L;
        const xx = x + spread * s * 0.5 + Math.sin(t * 9 + ph) * wav * t;
        const a = t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15;
        const lum = lum0 * (0.75 + 0.25 * t);
        put(x0 + Math.round(xx), y0 + Math.round(y + s), lum, a);
        put(x0 + Math.round(xx) + 1, y0 + Math.round(y + s), lum * 0.85, a * 0.8);
      }
    }
  };
  lock(0, 256, 256, 256, 260, 5, 0.98);
  lock(256, 256, 256, 256, 340, 2, 0.6);
  const t = dataTex(data, N, N, { clamp: true });
  cache.set('cards', t);
  return t;
}

// ---------------------------------------------------------------------------------------------
// Musterkarte je Art: fn(u, v, ctx) → [r, g, b, a] (0..1). u: Schwanzspitze 0 → Schnauze 1, v: Rücken 0 → Bauch 1
export function makePatternTexture(key, fn, seed, W = 512, Hh = 128) {
  if (cache.has('pat:' + key)) return cache.get('pat:' + key);
  const data = new Uint8Array(W * Hh * 4);
  const ctx = { rnd: mulberry32(seed), noise: makeNoise2(seed), noise2: makeNoise2(seed + 7), fbm, seed };
  ctx.fb = (x, y, o = 4) => fbm(ctx.noise, x, y, o);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / Hh;
    const r = fn(u, v, ctx);
    const i = (x + y * W) * 4;
    for (let k = 0; k < 4; k++) data[i + k] = Math.round(Math.min(1, Math.max(0, r[k] || 0)) * 255);
  }
  const t = dataTex(data, W, Hh, { clamp: true });
  cache.set('pat:' + key, t);
  return t;
}

export const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
