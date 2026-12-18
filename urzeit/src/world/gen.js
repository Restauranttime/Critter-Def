// Inselerzeugung für Urzeit.
// Koordinaten: x nach Osten, z nach Süden (Norden = -z), y nach oben, alles in Metern.
// Die Welt reicht von -2048 bis +2048. Der Meeresspiegel liegt bei y = 0.
import { makeNoise2, fbm, ridged, mulberry32, hash2, clamp, lerp, smoothstep } from '../core/noise.js';

export const BIOME = {
  OCEAN: 0, BEACH: 1, GRASS: 2, FOREST: 3, JUNGLE: 4, SWAMP: 5, MOUNTAIN: 6, SNOW: 7, VOLCANO: 8, TAIGA: 9,
};
export const BIOME_NAME = ['Meer', 'Strand', 'Grasland', 'Wald', 'Dschungel', 'Sumpf', 'Gebirge', 'Schneegebirge', 'Vulkan', 'Nadelwald'];

// Ressourcen- und Pflanzenarten (Knoten)
export const NODE = {
  PALM: 1, OAK: 2, BIRCH: 3, PINE: 4, JUNGLE_TREE: 5, SWAMP_TREE: 6, DEAD_TREE: 7, TREE_FERN: 8, SNOW_PINE: 9,
  BERRY_BUSH: 20, FIBER_PLANT: 21,
  ROCK: 30, METAL_ROCK: 32, OBSIDIAN: 33, CRYSTAL: 34, SULFUR: 35,
  STONE_PICKUP: 41, STICK_PICKUP: 42, FLINT_PICKUP: 43,
};
export const TREE_KINDS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const isTree = (k) => k >= 1 && k <= 9;
export const isBush = (k) => k === 20 || k === 21;
export const isRock = (k) => k >= 30 && k <= 35;
export const isPickup = (k) => k >= 41 && k <= 43;

const SIZE = 4096, HALF = 2048;
const N = 2049, CELL = SIZE / (N - 1);          // feines Raster: 2 m
const CN = 513, CCELL = SIZE / (CN - 1);        // grobes Raster: 8 m

// Feste Orte der Insel
const VOLC = { x: 980, z: -620, r: 580, h: 400, crater: 150, floor: 212 };
const SWAMP = { x: 820, z: 780, r: 430 };
const LAKES = [
  { name: 'Bergsee', x: -420, z: -880, r: 105, depth: 7 },
  { name: 'Dschungelsee', x: 560, z: 330, r: 85, depth: 5 },
];
const PLATEAU = { name: 'Frostfeld', x: -180, z: -1320, r: 135 };
const RIVERS = [
  { name: 'Westfluss', pts: [[-420, -880], [-560, -620], [-640, -330], [-880, 40], [-1120, 300], [-1420, 470], [-2000, 640]], w0: 4, w1: 16 },
  { name: 'Silberfluss', pts: [[60, -900], [120, -620], [40, -300], [-60, 60], [40, 420], [-20, 860], [60, 1300], [20, 2000]], w0: 3.5, w1: 18 },
  { name: 'Grünfluss', pts: [[420, -760], [430, -400], [560, -60], [560, 330], [760, 560], [1060, 820], [1420, 1060], [1900, 1400]], w0: 3.5, w1: 15 },
];

const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

export async function generateWorld(seed = 1912, onProgress = () => {}) {
  const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
  const nz = [];
  for (let i = 0; i < 16; i++) nz.push(makeNoise2(seed * 31 + i * 1013));
  const rnd = mulberry32(seed ^ 0x5eed);

  // ---------- 1. Grobe Höhenkarte (8 m) ----------
  onProgress(0.02, 'Die Insel hebt sich aus dem Meer …');
  await nextFrame();
  const ch = new Float32Array(CN * CN);
  const cMount = new Float32Array(CN * CN); // wie stark Gebirge (für Erosion und Biome)
  for (let j = 0; j < CN; j++) {
    const z = -HALF + j * CCELL;
    for (let i = 0; i < CN; i++) {
      const x = -HALF + i * CCELL;
      const r = macroHeight(nz, x, z);
      ch[j * CN + i] = r.h;
      cMount[j * CN + i] = r.m;
    }
  }

  // ---------- 2. Erosion im Gebirge ----------
  onProgress(0.15, 'Regen formt die Berge …');
  await nextFrame();
  erode(ch, CN, rnd, 90000);

  // ---------- 3. Feines Raster (2 m) mit Details ----------
  onProgress(0.3, 'Felsen und Hügel …');
  await nextFrame();
  const h = new Float32Array(N * N);
  const nd1 = nz[12], nd2 = nz[13];
  for (let j = 0; j < N; j++) {
    const z = -HALF + j * CELL;
    const cz = (j * CELL) / CCELL, cj = Math.min(CN - 2, cz | 0), fz = cz - cj;
    for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL;
      const cx = (i * CELL) / CCELL, ci = Math.min(CN - 2, cx | 0), fx = cx - ci;
      const k = cj * CN + ci;
      const a = ch[k], b = ch[k + 1], c = ch[k + CN], d = ch[k + CN + 1];
      const base = (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
      const m = cMount[k];
      // Feine Unebenheiten, im Gebirge rauer
      const rough = 0.35 + m * 2.2 + (base > 2 ? 0.25 : 0.05);
      const det = nd1(x / 23, z / 23) * 0.9 + nd2(x / 9.5, z / 9.5) * 0.35;
      h[j * N + i] = base + det * rough;
    }
    if ((j & 127) === 0) { onProgress(0.3 + 0.2 * (j / N), 'Felsen und Hügel …'); await nextFrame(); }
  }

  // ---------- 4. Flüsse, Seen, Plateau ----------
  onProgress(0.52, 'Flüsse graben sich Täler …');
  await nextFrame();
  const water = new Float32Array(N * N).fill(-1e4);
  const riverDist = new Float32Array(N * N).fill(1e4); // Abstand zur nächsten Flussmitte (für Uferbewuchs)
  const rivers = [];
  // Seehöhe vor den Flüssen festlegen: ein Fluss, der in einem See entspringt, liegt nie über dem Seespiegel
  for (const L of LAKES) L.level = hGet(h, L.x, L.z) - 5.2;
  for (const R of RIVERS) rivers.push(carveRiver(h, water, riverDist, R, nz[14], LAKES));
  for (const L of LAKES) carveLake(h, water, L);
  flatten(h, PLATEAU.x, PLATEAU.z, PLATEAU.r, null, 0.85);

  // ---------- 5. Biome ----------
  onProgress(0.66, 'Pflanzen breiten sich aus …');
  await nextFrame();
  const biome = new Uint8Array(N * N);
  const nb1 = nz[9], nb2 = nz[10], nb3 = nz[11];
  for (let j = 0; j < N; j++) {
    const z = -HALF + j * CELL;
    for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL;
      const k = j * N + i;
      biome[k] = biomeOf(x, z, h, k, i, j, nb1, nb2, nb3, water[k]);
    }
    if ((j & 255) === 0) await nextFrame();
  }

  const world = makeWorld({ h, water, biome, riverDist, rivers, seed });

  // ---------- 6. Bäume, Steine, Büsche ----------
  onProgress(0.8, 'Bäume wachsen …');
  await nextFrame();
  placeNodes(world, nz, seed);
  onProgress(0.95, 'Die Tiere erwachen …');
  await nextFrame();
  world.pois = findPOIs(world);
  world.genMs = Math.round((typeof performance !== 'undefined' ? performance : Date).now() - t0);
  onProgress(1, 'Fertig');
  return world;
}

// ======================================================================
// Großform der Insel
// ======================================================================
function macroHeight(nz, x, z) {
  const [n0, n1, n2, n3, n4, n5, n6, n7, n8] = nz;
  // Verzerrung, damit nichts kreisrund aussieht
  const wx = x + 210 * fbm(n0, x / 950, z / 950, 3);
  const wz = z + 210 * fbm(n1, x / 950 + 31.7, z / 950 - 17.3, 3);
  const d = Math.hypot(wx, wz * 1.05);
  const ang = Math.atan2(wz, wx);
  const R = 1660 + 170 * fbm(n2, Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5, 4)
    + 90 * Math.max(0, -Math.sin(ang)); // im Norden etwas breiter
  const coast = 1 - d / R; // > 0 an Land

  // Flachland, Hügel
  const westness = smoothstep(-100, -900, x + 200 * fbm(n3, x / 600, z / 600, 2));
  const low = 4 + 16 * (0.5 + 0.5 * fbm(n3, x / 820, z / 820, 5)) + 6 * fbm(n4, x / 260, z / 260, 3);
  const hillAmp = lerp(75, 26, westness);
  const hills = Math.pow(Math.max(0, fbm(n5, x / 520 + 3, z / 520 - 8, 5) + 0.15), 1.6) * hillAmp;

  // Gebirge im Norden
  let mN = smoothstep(-330, -960, z + 140 * fbm(n6, x / 640, z / 640, 3));
  mN *= smoothstep(1350, 750, Math.abs(x + 150 + 120 * fbm(n7, x / 500, z / 500, 2)));
  const rid = ridged(n8, x / 700 + 11, z / 700 - 4, 7, 2.05, 0.52);
  const mount = (rid * rid * 1.35 + rid * 0.25) * 560 * mN;

  const inland = smoothstep(0.0, 0.16, coast);
  let hLand = 1.2 + 3.0 * smoothstep(0, 0.05, coast) + inland * (low + hills) + mount * smoothstep(0.02, 0.14, coast);

  // Sumpf: flach, knapp über dem Meer, mit Tümpeln
  const ds = Math.hypot(x - SWAMP.x, z - SWAMP.z) + 90 * fbm(n0, x / 300 + 50, z / 300, 3);
  const sw = smoothstep(SWAMP.r, SWAMP.r * 0.55, ds);
  if (sw > 0) {
    const pools = 0.7 + 1.5 * fbm(n4, x / 70 + 9, z / 70 - 3, 3);
    hLand = lerp(hLand, pools, sw);
  }

  // Vulkan mit Krater und Zugang von Süden
  const dv = Math.hypot(x - VOLC.x, z - VOLC.z);
  let cone = 0;
  if (dv < VOLC.r) {
    const va = Math.atan2(z - VOLC.z, x - VOLC.x);
    const t = 1 - dv / VOLC.r;
    const rib = 1 + 0.08 * ridged(n7, va * 3.2 + 4, dv / 90, 3); // Rinnen am Hang
    cone = VOLC.h * Math.pow(t, 1.45) * rib;
    const rimH = VOLC.h * Math.pow(1 - VOLC.crater / VOLC.r, 1.45) * 1.04;
    if (dv < VOLC.crater) {
      const u = smoothstep(VOLC.crater * 0.55, VOLC.crater, dv);
      cone = lerp(VOLC.floor + 2 * fbm(n5, x / 30, z / 30, 2), rimH + 6, u * u);
    }
    // Schlucht in den Krater (von Süden, va ≈ +90°)
    let da = va - Math.PI * 0.5; da = Math.atan2(Math.sin(da), Math.cos(da));
    const gap = smoothstep(0.24, 0.1, Math.abs(da));
    if (gap > 0 && dv > VOLC.crater * 0.5) {
      const ramp = VOLC.floor + 1.5 + Math.max(0, dv - VOLC.crater * 0.62) * 0.42;
      cone = Math.min(cone, lerp(cone, ramp, gap));
    }
  }
  if (cone > 0) {
    // weiches Maximum
    const k = 18;
    const a = hLand, b = cone;
    const hh = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
    hLand = lerp(a, b, hh) + k * hh * (1 - hh);
  }

  // Meeresboden
  const sea = -1.5 - 55 * smoothstep(0, 0.3, -coast) - 6 * fbm(n1, x / 200, z / 200, 2);
  const landF = smoothstep(-0.035, 0.012, coast);
  const hh = lerp(sea, hLand, landF);
  return { h: hh, m: clamp(mN * smoothstep(40, 160, mount) + (dv < VOLC.r ? smoothstep(VOLC.r, VOLC.r * 0.4, dv) * 0.7 : 0), 0, 1) };
}

// ======================================================================
// Wassertropfen-Erosion auf dem groben Raster (nur Berge)
// ======================================================================
function erode(H, n, rnd, drops) {
  const inertia = 0.06, capF = 3.2, minCap = 0.01, depR = 0.25, eroR = 0.32, evap = 0.025, grav = 9, life = 42;
  const sample = (x, y) => {
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * n + i;
    const a = H[k], b = H[k + 1], c = H[k + n], d = H[k + n + 1];
    return { h: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, gx: (b - a) * (1 - v) + (d - c) * v, gy: (c - a) * (1 - u) + (d - b) * u };
  };
  // Pinsel mit Radius 2 für weiche Rinnen
  const br = [];
  let bw = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const w = Math.max(0, 2.5 - Math.hypot(dx, dy)); if (w > 0) { br.push([dx, dy, w]); bw += w; } }
  for (const b of br) b[2] /= bw;
  let made = 0, tries = 0;
  while (made < drops && tries < drops * 6) {
    tries++;
    let x = 3 + rnd() * (n - 7), y = 3 + rnd() * (n - 7);
    if (H[(y | 0) * n + (x | 0)] < 45) continue;
    made++;
    let dx = 0, dy = 0, sp = 1, wat = 1, sed = 0;
    for (let l = 0; l < life; l++) {
      const i = x | 0, j = y | 0, u = x - i, v = y - j;
      const s = sample(x, y);
      dx = dx * inertia - s.gx * (1 - inertia);
      dy = dy * inertia - s.gy * (1 - inertia);
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) break;
      dx /= len; dy /= len;
      const nx = x + dx, ny = y + dy;
      if (nx < 3 || ny < 3 || nx > n - 4 || ny > n - 4) break;
      const nh = sample(nx, ny).h;
      const dh = nh - s.h;
      const cap = Math.max(-dh * sp * wat * capF, minCap);
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depR;
        sed -= amt;
        const k = j * n + i;
        H[k] += amt * (1 - u) * (1 - v); H[k + 1] += amt * u * (1 - v); H[k + n] += amt * (1 - u) * v; H[k + n + 1] += amt * u * v;
      } else {
        const amt = Math.min((cap - sed) * eroR, -dh);
        for (const [bx, by, w] of br) {
          const k = (j + by) * n + (i + bx);
          const take = Math.min(H[k] > 2 ? amt * w : 0, Math.max(0, H[k] - 1));
          H[k] -= take;
          sed += take;
        }
      }
      sp = Math.sqrt(Math.max(0, sp * sp + -dh * grav * 0.1));
      wat *= 1 - evap;
      x = nx; y = ny;
    }
  }
}

// ======================================================================
// Flüsse und Seen
// ======================================================================
function catmull(pts, steps) {
  const out = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const p0 = pts[Math.max(0, s - 1)], p1 = pts[s], p2 = pts[s + 1], p3 = pts[Math.min(pts.length - 1, s + 2)];
    for (let t = 0; t < steps; t++) {
      const u = t / steps, u2 = u * u, u3 = u2 * u;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function hGet(h, x, z) {
  const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
  const i = clamp(fx | 0, 0, N - 2), j = clamp(fz | 0, 0, N - 2), u = clamp(fx - i, 0, 1), v = clamp(fz - j, 0, 1);
  const k = j * N + i;
  return h[k] * (1 - u) * (1 - v) + h[k + 1] * u * (1 - v) + h[k + N] * (1 - u) * v + h[k + N + 1] * u * v;
}

function carveRiver(h, water, riverDist, R, nzw, lakes = []) {
  // Kontrollpunkte leicht mäandern lassen, dann dicht abtasten (alle ~4 m)
  const ctrl = R.pts.map(([x, z], i) => (i === 0 || i === R.pts.length - 1) ? [x, z] : [x + 60 * nzw(x / 300, z / 300), z + 60 * nzw(z / 300 + 7, x / 300)]);
  let pts = catmull(ctrl, 24);
  // gleichmäßig auf ~4 m
  const even = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = even[even.length - 1], b = pts[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc += d;
    if (acc >= 4) { even.push(b); acc = 0; }
  }
  // Mäander: seitlich versetzen (an Quelle und Mündung weniger)
  {
    const m = even.length, bent = [];
    let s = 0;
    for (let i = 0; i < m; i++) {
      if (i > 0) s += Math.hypot(even[i][0] - even[i - 1][0], even[i][1] - even[i - 1][1]);
      const a = even[Math.max(0, i - 2)], b = even[Math.min(m - 1, i + 2)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const taper = smoothstep(0, 0.08, i / m) * smoothstep(1, 0.9, i / m);
      const off = (nzw(s / 210 + R.w0 * 7, 3.3) * 42 + nzw(s / 75, 9.1 + R.w1) * 11) * taper;
      bent.push([even[i][0] - tz * off, even[i][1] + tx * off]);
    }
    pts = bent;
  }
  const n = pts.length;
  // Wasserhöhe: fällt nur, nie über dem ursprünglichen Gelände
  const surf = new Float32Array(n);
  let run = hGet(h, pts[0][0], pts[0][1]) - 1.2;
  for (let i = 0; i < n; i++) {
    const g = hGet(h, pts[i][0], pts[i][1]);
    run = Math.min(run, g - 1.0);
    // durch einen See: danach nie höher als dessen Spiegel
    for (const L of lakes) if (Math.hypot(pts[i][0] - L.x, pts[i][1] - L.z) < L.r * 0.9) run = Math.min(run, L.level - 0.05);
    // sanft ausgleichen: Fluss soll nicht zu steil werden, außer an Wasserfällen
    surf[i] = run;
  }
  // Glätten von hinten (Gefälle begrenzen, ergibt Stufen/Wasserfälle nur bei großen Sprüngen)
  for (let i = n - 2; i >= 0; i--) surf[i] = Math.min(surf[i], surf[i + 1] + (surf[i] - surf[i + 1] > 14 ? 100 : 0.9));
  for (let i = 0; i < n; i++) if (surf[i] < 0.15) surf[i] = Math.min(surf[i], 0.15 - (i / n) * 0.2);
  const out = { name: R.name, pts: [] };
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const W = lerp(R.w0, R.w1, Math.pow(t, 0.8));
    const depth = lerp(1.4, 3.2, t);
    out.pts.push({ x: pts[i][0], z: pts[i][1], y: surf[i], w: W, d: depth });
  }
  // Einschneiden
  const VAL = 46;
  // Zwei Durchgänge: erst Tal + Uferwall, dann das Flussbett noch einmal, damit der Uferwall eines
  // Abschnitts das Bett des Nachbarabschnitts (in Kurven) nicht wieder auffüllt.
  for (let pass = 0; pass < 2; pass++)
  for (let s = 0; s < n - 1; s++) {
    const A = out.pts[s], B = out.pts[s + 1];
    const minX = Math.min(A.x, B.x) - (A.w + VAL + 4), maxX = Math.max(A.x, B.x) + (A.w + VAL + 4);
    const minZ = Math.min(A.z, B.z) - (A.w + VAL + 4), maxZ = Math.max(A.z, B.z) + (A.w + VAL + 4);
    const i0 = clamp(Math.floor((minX + HALF) / CELL), 0, N - 1), i1 = clamp(Math.ceil((maxX + HALF) / CELL), 0, N - 1);
    const j0 = clamp(Math.floor((minZ + HALF) / CELL), 0, N - 1), j1 = clamp(Math.ceil((maxZ + HALF) / CELL), 0, N - 1);
    const ex = B.x - A.x, ez = B.z - A.z, el = ex * ex + ez * ez || 1;
    for (let j = j0; j <= j1; j++) {
      const z = -HALF + j * CELL;
      for (let i = i0; i <= i1; i++) {
        const x = -HALF + i * CELL;
        const t = clamp(((x - A.x) * ex + (z - A.z) * ez) / el, 0, 1);
        const px = A.x + ex * t, pz = A.z + ez * t;
        const d = Math.hypot(x - px, z - pz);
        const k = j * N + i;
        const W = lerp(A.w, B.w, t), y = lerp(A.y, B.y, t), dep = lerp(A.d, B.d, t);
        if (d > W + VAL) continue;
        if (pass === 1) {
          if (d < W) { const tb = y - dep * (1 - (d / W) * (d / W)) - 0.15; if (tb < h[k]) h[k] = tb; }
          continue;
        }
        if (d < riverDist[k]) riverDist[k] = d;
        let target;
        if (d < W) target = y - dep * (1 - (d / W) * (d / W)) - 0.15;
        else target = y + 0.35 + Math.pow(d - W, 1.25) * 0.42;
        if (target < h[k]) h[k] = target;
        // Uferwall, falls das Gelände neben dem Fluss zu tief ist
        if (d >= W && d < W + 5 && h[k] < y + 0.3 && y > 0.5) h[k] = y + 0.3;
        if (d < W + 1.0 && y > water[k]) water[k] = y;
      }
    }
  }
  return out;
}

function carveLake(h, water, L) {
  const level = L.level;
  const reach = L.r + 60;
  const i0 = clamp(Math.floor((L.x - reach + HALF) / CELL), 0, N - 1), i1 = clamp(Math.ceil((L.x + reach + HALF) / CELL), 0, N - 1);
  const j0 = clamp(Math.floor((L.z - reach + HALF) / CELL), 0, N - 1), j1 = clamp(Math.ceil((L.z + reach + HALF) / CELL), 0, N - 1);
  for (let j = j0; j <= j1; j++) {
    const z = -HALF + j * CELL;
    for (let i = i0; i <= i1; i++) {
      const x = -HALF + i * CELL;
      const a = Math.atan2(z - L.z, x - L.x);
      const rr = L.r * (1 + 0.18 * Math.sin(a * 3 + L.x) + 0.1 * Math.sin(a * 5 + L.z));
      const d = Math.hypot(x - L.x, z - L.z);
      const k = j * N + i;
      let target;
      if (d < rr) target = level - L.depth * (1 - (d / rr) * (d / rr)) - 0.2;
      else target = level + 0.3 + Math.pow(d - rr, 1.2) * 0.38;
      if (target < h[k]) h[k] = target;
      if (d >= rr && d < rr + 6 && h[k] < level + 0.3) h[k] = level + 0.3;
      if (d < rr + 1) water[k] = level;
    }
  }
}

function flatten(h, cx, cz, r, level, strength) {
  const lv = level ?? hGet(h, cx, cz);
  const reach = r * 1.8;
  const i0 = clamp(Math.floor((cx - reach + HALF) / CELL), 0, N - 1), i1 = clamp(Math.ceil((cx + reach + HALF) / CELL), 0, N - 1);
  const j0 = clamp(Math.floor((cz - reach + HALF) / CELL), 0, N - 1), j1 = clamp(Math.ceil((cz + reach + HALF) / CELL), 0, N - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL;
    const d = Math.hypot(x - cx, z - cz);
    const w = smoothstep(reach, r * 0.7, d) * strength;
    const k = j * N + i;
    h[k] = lerp(h[k], lv + (h[k] - lv) * 0.12, w);
  }
}

// ======================================================================
// Biome
// ======================================================================
function biomeOf(x, z, h, k, i, j, nb1, nb2, nb3, wat) {
  const y = h[k];
  if (y < -0.6 && wat < -100) return BIOME.OCEAN;
  // Steigung
  const il = Math.max(0, i - 1), ir = Math.min(N - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(N - 1, j + 1);
  const gx = (h[j * N + ir] - h[j * N + il]) / ((ir - il) * CELL);
  const gz = (h[ju * N + i] - h[jd * N + i]) / ((ju - jd) * CELL);
  const slope = Math.hypot(gx, gz);
  const n1 = nb1(x / 420, z / 420), n2 = nb2(x / 160, z / 160), n3 = nb3(x / 900, z / 900);

  const dv = Math.hypot(x - VOLC.x, z - VOLC.z);
  if (dv < VOLC.r * (0.66 + 0.1 * n1) && y > 25) return BIOME.VOLCANO;

  if (y > 255 + 35 * n1 || (z < -1180 + 120 * n3 && y > 70 + 30 * n2)) return BIOME.SNOW;
  if (y > 165 + 30 * n1 || (slope > 0.95 && y > 30)) return BIOME.MOUNTAIN;

  const ds = Math.hypot(x - SWAMP.x, z - SWAMP.z) + 90 * n3;
  if (ds < SWAMP.r * 0.78 && y < 9) return BIOME.SWAMP;

  if (y < 2.6 + 1.6 * n2 && slope < 0.35 && wat < -100) return BIOME.BEACH;

  if (y > 85 + 25 * n2 || z < -700 + 100 * n1) return BIOME.TAIGA;
  const east = x + 220 * n3 - 30 * n1;
  if (east > 260 && z > -520) return BIOME.JUNGLE;
  const west = x + 240 * n1;
  if (west < -220) return (n2 + n3 * 0.6 > 0.55) ? BIOME.FOREST : BIOME.GRASS;
  return (n2 * 0.7 + n1 * 0.5 < -0.45) ? BIOME.GRASS : BIOME.FOREST;
}

// ======================================================================
// Welt-Objekt mit Abfragen
// ======================================================================
function makeWorld({ h, water, biome, riverDist, rivers, seed }) {
  const world = {
    seed, size: SIZE, half: HALF, N, cell: CELL, h, water, biome, riverDist, rivers,
    lakes: LAKES.map((l) => ({ ...l })), volcano: { ...VOLC, lavaLevel: VOLC.floor - 1.5 }, swamp: { ...SWAMP }, plateau: { ...PLATEAU },
    seaLevel: 0,
    heightAt(x, z) { return hGet(h, x, z); },
    // Höhe der Wasseroberfläche an dieser Stelle (Meer = 0). Liegt sie unter dem Gelände, ist dort kein Wasser.
    waterAt(x, z) {
      const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
      const i = clamp(Math.round(fx), 0, N - 1), j = clamp(Math.round(fz), 0, N - 1);
      const w = water[j * N + i];
      return w > 0 ? w : 0;
    },
    isWater(x, z) { return this.waterAt(x, z) > this.heightAt(x, z) + 0.05; },
    biomeAt(x, z) {
      const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1);
      return biome[j * N + i];
    },
    normalAt(x, z, out = { x: 0, y: 1, z: 0 }) {
      const e = CELL;
      const hx = hGet(h, x + e, z) - hGet(h, x - e, z);
      const hz = hGet(h, x, z + e) - hGet(h, x, z - e);
      const nx = -hx, ny = 2 * e, nz = -hz, l = Math.hypot(nx, ny, nz);
      out.x = nx / l; out.y = ny / l; out.z = nz / l;
      return out;
    },
    slopeAt(x, z) { const n = this.normalAt(x, z); return Math.acos(clamp(n.y, -1, 1)); },
    inBounds(x, z) { return x > -HALF + 4 && x < HALF - 4 && z > -HALF + 4 && z < HALF - 4; },
    // Temperatur in °C ohne Tageszeit-Einfluss (die kommt im Spiel dazu)
    baseTemperature(x, z, y) {
      const b = this.biomeAt(x, z);
      let t = 24 - Math.max(0, y) * 0.065;
      if (b === BIOME.SNOW) t -= 14; else if (b === BIOME.TAIGA) t -= 5; else if (b === BIOME.JUNGLE) t += 4; else if (b === BIOME.SWAMP) t += 3; else if (b === BIOME.BEACH) t += 2;
      const dv = Math.hypot(x - VOLC.x, z - VOLC.z);
      if (dv < VOLC.crater * 1.3) t += 18 * smoothstep(VOLC.crater * 1.3, 40, dv);
      return t;
    },
    lavaAt(x, z) {
      const dv = Math.hypot(x - VOLC.x, z - VOLC.z);
      return dv < 46 ? VOLC.floor - 1.5 : -1e4;
    },
  };
  return world;
}

// ======================================================================
// Ressourcen verteilen
// ======================================================================
function placeNodes(world, nz, seed) {
  const cap = 260000;
  const kind = new Uint8Array(cap), X = new Float32Array(cap), Y = new Float32Array(cap), Z = new Float32Array(cap);
  const ROT = new Float32Array(cap), SC = new Float32Array(cap), VAR = new Uint8Array(cap);
  let n = 0;
  const add = (k, x, z, s, v) => {
    if (n >= cap) return;
    kind[n] = k; X[n] = x; Z[n] = z; Y[n] = world.heightAt(x, z); ROT[n] = hash2(x * 10, z * 10, 7) * Math.PI * 2; SC[n] = s; VAR[n] = v; n++;
  };
  const clump = nz[15];
  // Dichten pro Biom: [Art, Dichte pro 1000 m², Größe min, max]
  const T = BIOME;
  const trees = {
    [T.BEACH]: [[NODE.PALM, 1.4, 0.8, 1.25]],
    [T.GRASS]: [[NODE.OAK, 0.45, 0.8, 1.35], [NODE.BIRCH, 0.12, 0.8, 1.2]],
    [T.FOREST]: [[NODE.OAK, 4.5, 0.75, 1.4], [NODE.BIRCH, 2.4, 0.8, 1.25], [NODE.PINE, 0.6, 0.8, 1.2]],
    [T.TAIGA]: [[NODE.PINE, 6.0, 0.7, 1.5], [NODE.BIRCH, 0.5, 0.8, 1.1]],
    [T.JUNGLE]: [[NODE.JUNGLE_TREE, 5.0, 0.7, 1.45], [NODE.TREE_FERN, 4.2, 0.7, 1.3], [NODE.PALM, 0.6, 0.9, 1.3]],
    [T.SWAMP]: [[NODE.SWAMP_TREE, 4.0, 0.7, 1.35], [NODE.TREE_FERN, 0.8, 0.7, 1.1]],
    [T.MOUNTAIN]: [[NODE.PINE, 0.5, 0.6, 1.0]],
    [T.SNOW]: [[NODE.SNOW_PINE, 1.0, 0.6, 1.2]],
    [T.VOLCANO]: [[NODE.DEAD_TREE, 0.35, 0.7, 1.2]],
  };
  const bushes = {
    [T.GRASS]: [[NODE.BERRY_BUSH, 1.6], [NODE.FIBER_PLANT, 2.2]],
    [T.FOREST]: [[NODE.BERRY_BUSH, 2.6], [NODE.FIBER_PLANT, 3.0]],
    [T.TAIGA]: [[NODE.BERRY_BUSH, 1.2], [NODE.FIBER_PLANT, 1.2]],
    [T.JUNGLE]: [[NODE.BERRY_BUSH, 2.6], [NODE.FIBER_PLANT, 5.0]],
    [T.SWAMP]: [[NODE.FIBER_PLANT, 4.0], [NODE.BERRY_BUSH, 0.8]],
    [T.BEACH]: [[NODE.FIBER_PLANT, 0.9], [NODE.BERRY_BUSH, 0.4]],
    [T.SNOW]: [[NODE.BERRY_BUSH, 0.3]],
  };
  const rocks = {
    [T.BEACH]: [[NODE.ROCK, 0.5], [NODE.STONE_PICKUP, 1.8], [NODE.STICK_PICKUP, 0.6], [NODE.FLINT_PICKUP, 0.4]],
    [T.GRASS]: [[NODE.ROCK, 0.6], [NODE.STONE_PICKUP, 0.9], [NODE.STICK_PICKUP, 0.4], [NODE.FLINT_PICKUP, 0.4]],
    [T.FOREST]: [[NODE.ROCK, 0.8], [NODE.STONE_PICKUP, 0.8], [NODE.STICK_PICKUP, 2.0], [NODE.FLINT_PICKUP, 0.3]],
    [T.TAIGA]: [[NODE.ROCK, 1.3], [NODE.STONE_PICKUP, 0.8], [NODE.STICK_PICKUP, 1.2], [NODE.METAL_ROCK, 0.25]],
    [T.JUNGLE]: [[NODE.ROCK, 0.6], [NODE.STICK_PICKUP, 1.6], [NODE.STONE_PICKUP, 0.4]],
    [T.SWAMP]: [[NODE.ROCK, 0.3], [NODE.STICK_PICKUP, 1.0]],
    [T.MOUNTAIN]: [[NODE.ROCK, 3.2], [NODE.METAL_ROCK, 1.6], [NODE.CRYSTAL, 0.25], [NODE.STONE_PICKUP, 1.0], [NODE.FLINT_PICKUP, 0.6]],
    [T.SNOW]: [[NODE.ROCK, 1.5], [NODE.METAL_ROCK, 1.2], [NODE.CRYSTAL, 0.7]],
    [T.VOLCANO]: [[NODE.ROCK, 2.0], [NODE.METAL_ROCK, 1.4], [NODE.OBSIDIAN, 1.2], [NODE.SULFUR, 0.9]],
  };
  const SP = 6; // Rasterweite für Platzierung
  const g = Math.floor(SIZE / SP);
  for (let gj = 0; gj < g; gj++) {
    for (let gi = 0; gi < g; gi++) {
      const bx = -HALF + gi * SP, bz = -HALF + gj * SP;
      const x = bx + hash2(gi, gj, seed) * SP, z = bz + hash2(gi, gj, seed + 1) * SP;
      if (!world.inBounds(x, z)) continue;
      const y = world.heightAt(x, z);
      if (y < 0.4) continue;
      if (world.waterAt(x, z) > y - 0.2) continue;
      const b = world.biomeAt(x, z);
      const slope = world.slopeAt(x, z);
      const area = SP * SP / 1000;
      const cl = 0.5 + 0.9 * clump(x / 140, z / 140); // Haine und Lichtungen
      const r = hash2(gi, gj, seed + 2);
      let acc = 0;
      const tl = trees[b];
      if (tl && slope < 0.62) {
        const nearRiver = world.riverDist[Math.round((z + HALF) / CELL) * N + Math.round((x + HALF) / CELL)] < 26;
        for (const [k, dens, s0, s1] of tl) {
          let d = dens * Math.max(0, cl) * area;
          if (nearRiver && k !== NODE.PALM) d *= 1.6;
          acc += d;
          if (r < acc) { add(k, x, z, lerp(s0, s1, hash2(gi, gj, seed + 3)), (hash2(gi, gj, seed + 4) * 4) | 0); break; }
        }
        if (r < acc) continue;
      }
      // Büsche und Steine bekommen eigene Zufallszahl im selben Feld
      const r2 = hash2(gi, gj, seed + 5);
      acc = 0;
      const bl = bushes[b];
      if (bl && slope < 0.7) {
        for (const [k, dens] of bl) { acc += dens * area * (0.6 + 0.6 * Math.max(0, cl)); if (r2 < acc) { add(k, x, z, lerp(0.75, 1.25, hash2(gi, gj, seed + 6)), (hash2(gi, gj, seed + 7) * 4) | 0); break; } }
        if (r2 < acc) continue;
      }
      const r3 = hash2(gi, gj, seed + 8);
      acc = 0;
      const rl = rocks[b];
      if (rl) {
        for (const [k, dens] of rl) { acc += dens * area; if (r3 < acc) { add(k, x, z, lerp(0.6, 1.5, Math.pow(hash2(gi, gj, seed + 9), 2)), (hash2(gi, gj, seed + 10) * 4) | 0); break; } }
      }
    }
  }
  world.nodes = { count: n, kind: kind.slice(0, n), x: X.slice(0, n), y: Y.slice(0, n), z: Z.slice(0, n), rot: ROT.slice(0, n), scale: SC.slice(0, n), variant: VAR.slice(0, n) };
  buildNodeGrid(world);
}

// Raster für schnelle Nachbarschaftsabfragen (32-m-Zellen)
function buildNodeGrid(world) {
  const GC = 32, GN = SIZE / GC;
  const nd = world.nodes;
  const counts = new Int32Array(GN * GN + 1);
  const cellOf = (i) => clamp(Math.floor((nd.z[i] + HALF) / GC), 0, GN - 1) * GN + clamp(Math.floor((nd.x[i] + HALF) / GC), 0, GN - 1);
  for (let i = 0; i < nd.count; i++) counts[cellOf(i) + 1]++;
  for (let c = 0; c < GN * GN; c++) counts[c + 1] += counts[c];
  const items = new Int32Array(nd.count);
  const fill = counts.slice(0, GN * GN);
  for (let i = 0; i < nd.count; i++) items[fill[cellOf(i)]++] = i;
  world.nodeGrid = { GC, GN, start: counts, items };
  // Alle Knoten in einem Umkreis aufzählen
  world.forNodesNear = (x, z, r, fn) => {
    const c0 = clamp(Math.floor((x - r + HALF) / GC), 0, GN - 1), c1 = clamp(Math.floor((x + r + HALF) / GC), 0, GN - 1);
    const r0 = clamp(Math.floor((z - r + HALF) / GC), 0, GN - 1), r1 = clamp(Math.floor((z + r + HALF) / GC), 0, GN - 1);
    const r2 = r * r;
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
      const c = rr * GN + cc;
      for (let p = counts[c]; p < counts[c + 1]; p++) {
        const i = items[p];
        const dx = nd.x[i] - x, dz = nd.z[i] - z;
        if (dx * dx + dz * dz <= r2) if (fn(i, dx * dx + dz * dz) === false) return;
      }
    }
  };
}

// ======================================================================
// Besondere Orte
// ======================================================================
function findPOIs(world) {
  const spawns = [];
  const coastPoint = (deg, name) => {
    const a = (deg * Math.PI) / 180;
    const dx = Math.cos(a), dz = Math.sin(a);
    let last = null;
    for (let r = 2000; r > 200; r -= 2) {
      const x = dx * r, z = dz * r;
      if (world.heightAt(x, z) > 1.0 && !world.isWater(x, z)) { last = { x: x - dx * 14, z: z - dz * 14 }; break; }
    }
    if (last) spawns.push({ name, x: last.x, z: last.z, y: world.heightAt(last.x, last.z) });
  };
  coastPoint(90, 'Südstrand');
  coastPoint(128, 'Möwenbucht');
  coastPoint(160, 'Westküste');
  coastPoint(55, 'Palmenküste');
  coastPoint(20, 'Ostküste');
  const notes = [];
  // Lager der Expedition von 1912 (Tagebuchseiten); Orte über die Insel verteilt
  const camps = [
    ['Landungsplatz', 40, 1380], ['Flusslager', -60, 300], ['Grasland-Posten', -1050, 380], ['Dschungelhütte', 720, 120],
    ['Sumpfsteg', 880, 760], ['Bergsee-Zelt', -330, -800], ['Passhöhe', 80, -1000], ['Kraterrand', 990, -380], ['Frostlager', -160, -1240],
  ];
  for (const [name, x, z] of camps) {
    // auf festen, trockenen Boden schieben
    let bx = x, bz = z, best = 1e9;
    for (let t = 0; t < 40; t++) {
      const ax = x + (t ? (hash2(t, x, 3) - 0.5) * 90 : 0), az = z + (t ? (hash2(t, z, 4) - 0.5) * 90 : 0);
      const y = world.heightAt(ax, az);
      const bad = (world.isWater(ax, az) ? 100 : 0) + world.slopeAt(ax, az) * 20 + (y < 1 ? 100 : 0);
      if (bad < best) { best = bad; bx = ax; bz = az; }
    }
    notes.push({ name, x: bx, z: bz, y: world.heightAt(bx, bz) });
  }
  return {
    spawns,
    notes,
    volcano: world.volcano,
    bosses: [
      { id: 'narbenkoenig', name: 'Narbenkönig', x: VOLC.x, z: VOLC.z + 20, y: world.heightAt(VOLC.x, VOLC.z + 20) },
      { id: 'frostriese', name: 'Frostriese', x: PLATEAU.x, z: PLATEAU.z, y: world.heightAt(PLATEAU.x, PLATEAU.z) },
    ],
  };
}
