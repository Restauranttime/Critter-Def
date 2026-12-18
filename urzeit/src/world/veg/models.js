// Prozedurale Pflanzen- und Steinmodelle (alles im Code erzeugt).
// Jedes Modell gibt es in zwei Stufen: nah (fein) und mittel (grob). Alle Geometrien haben dieselben Attribute,
// damit sie in einem BatchedMesh liegen können:
//   position, normal, uv, color (Umgebungsverdeckung/Farbe), aMat (x Texturebene, y Wiegen im Wind in m,
//   z Flattern, w Art + Schnee*0.5 als Nachkommateil)
import * as THREE from 'three';
import { VL } from './tex.js';
import { NODE } from '../gen.js';

export const FLAG = { BARK: 0, LEAF: 1, ROCK: 2, METAL: 3, OBSIDIAN: 4, CRYSTAL: 5, SULFUR: 6, BERRY: 7, FLINT: 8 };
const TL = { ROCK: 5, ASH: 7, GRAVEL: 8, DIRT: 9 }; // Ebenen der Bodentexturen (für Steine)

function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ---------------------------------------------------------------------------
// Geometrie-Baukasten
// ---------------------------------------------------------------------------
export class GB {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.M = []; this.I = []; }
  get n() { return this.P.length / 3; }
  v(p, nr, u, v, c, m) {
    this.P.push(p.x, p.y, p.z); this.N.push(nr.x, nr.y, nr.z); this.U.push(u, v);
    this.C.push(c[0], c[1], c[2]); this.M.push(m[0], m[1], m[2], m[3]);
    return this.n - 1;
  }
  t(a, b, c) { this.I.push(a, b, c); }
  q(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
  // Wiegen im Wind: mit der Höhe zunehmend (ab Stammfuß), in Metern bei voller Windstärke
  sway(H, k, y0 = 0) {
    for (let i = 0; i < this.n; i++) {
      const y = Math.max(0, this.P[i * 3 + 1] - y0) / H;
      this.M[i * 4 + 1] = k * H * Math.pow(Math.min(1.3, y), 1.6);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    const nr = new Float32Array(this.N);
    for (let i = 0; i < nr.length; i += 3) { const l = Math.hypot(nr[i], nr[i + 1], nr[i + 2]) || 1; nr[i] /= l; nr[i + 1] /= l; nr[i + 2] /= l; }
    g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.M, 4));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

// Rohr entlang eines Pfads (Stamm, Ast). pts: Vector3[], rad: Radien je Punkt
function tube(gb, pts, rad, sides, layer, o = {}) {
  const n = pts.length;
  const T = [], N1 = [], N2 = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    T.push(b.clone().sub(a).normalize());
  }
  let ref = Math.abs(T[0].y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  let n1 = V().crossVectors(T[0], ref).normalize();
  for (let i = 0; i < n; i++) {
    if (i > 0) { // Paralleltransport
      const ax = V().crossVectors(T[i - 1], T[i]);
      const s = ax.length();
      if (s > 1e-5) n1.applyAxisAngle(ax.normalize(), Math.asin(Math.min(1, s)));
    }
    n1.sub(T[i].clone().multiplyScalar(n1.dot(T[i]))).normalize();
    N1.push(n1.clone()); N2.push(V().crossVectors(T[i], n1).normalize());
  }
  const texW = o.texW || 1.1, texH = o.texH || 2.2;
  const uRep = Math.max(1, Math.round((2 * Math.PI * rad[0]) / texW));
  let len = o.v0 || 0;
  const base = gb.n;
  const flag = (o.flag ?? FLAG.BARK) + (o.snow || 0) * 0.5;
  for (let i = 0; i < n; i++) {
    if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
    const ao = o.ao ? o.ao(pts[i], i / (n - 1)) : 1;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const d = N1[i].clone().multiplyScalar(Math.cos(a)).add(N2[i].clone().multiplyScalar(Math.sin(a)));
      const p = pts[i].clone().add(d.clone().multiplyScalar(rad[i]));
      gb.v(p, d, (j / sides) * uRep, len / texH, [ao, ao, ao], [layer, 0, 0, flag]);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * (sides + 1) + j, b = a + sides + 1;
    gb.q(a, a + 1, b + 1, b);
  }
  if (o.cap) { // Deckel oben (abgebrochener Stamm)
    const c = gb.v(pts[n - 1], T[n - 1], 0.5, len / texH, [0.6, 0.6, 0.6], [layer, 0, 0, flag]);
    const r0 = base + (n - 1) * (sides + 1);
    for (let j = 0; j < sides; j++) gb.t(r0 + j, r0 + j + 1, c);
  }
  return len;
}

// Pfad mit Krümmung: Start, Richtung, Länge, Biegung (Vektor, wirkt quadratisch)
function path(p0, dir, L, bend, segs) {
  const out = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    out.push(p0.clone().add(dir.clone().multiplyScalar(L * t)).add(bend.clone().multiplyScalar(t * t * L)));
  }
  return out;
}
const taper = (n, r0, r1, flare = 0) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return r0 + (r1 - r0) * t + flare * Math.pow(1 - t, 6); });

// Blattkarte: Ansatz B, Wuchsrichtung U, Seite S; Normale kugelförmig um die Krone
export function card(gb, B, U, S, w, h, layer, crown, o = {}) {
  const corners = [
    [B.clone().addScaledVector(S, -w / 2), 0, 0],
    [B.clone().addScaledVector(S, w / 2), 1, 0],
    [B.clone().addScaledVector(S, w / 2).addScaledVector(U, h), 1, 1],
    [B.clone().addScaledVector(S, -w / 2).addScaledVector(U, h), 0, 1],
  ];
  const uv = o.uv || [0, 0, 1, 1];
  const flag = FLAG.LEAF + (o.snow || 0) * 0.5;
  const tint = o.tint || [1, 1, 1];
  const idx = corners.map(([p, u, v]) => {
    let nr, ao;
    if (crown) {
      const d = p.clone().sub(crown.c).divide(crown.r);
      const l = d.length();
      nr = d.clone().divide(crown.r).normalize();
      let aoC = Math.min(1, Math.pow(l, 1.6));
      if (crown.sub) { // Traube: Normale halb zur Traubenkugel, Unterseite der Traube dunkler
        const ds = p.clone().sub(crown.sub.c).divideScalar(crown.sub.r);
        nr.multiplyScalar(0.62).addScaledVector(ds.clone().normalize(), 0.38).normalize();
        aoC *= 0.72 + 0.28 * Math.min(1, Math.max(0, ds.y * 0.5 + 0.6));
      }
      nr.lerp(UP, crown.up ?? 0.25).normalize();
      ao = (crown.ao0 ?? 0.42) + (1 - (crown.ao0 ?? 0.42)) * aoC;
      ao *= 0.78 + 0.22 * Math.min(1, Math.max(0, d.y * 0.5 + 0.6));
    } else { nr = o.normal || UP; ao = o.ao ?? 1; }
    if (o.vAo) ao *= 1 - o.vAo * (1 - v);
    const fl = (o.flutter ?? 1) * (0.25 + 0.75 * v);
    return gb.v(p, nr, uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v, [ao * tint[0], ao * tint[1], ao * tint[2]], [layer, 0, fl, flag]);
  });
  gb.q(idx[0], idx[1], idx[2], idx[3]);
}

// Wedel als gebogener Streifen (Palme, Baumfarn): Mittelrippe in der Mitte, leicht V-förmig gefaltet
export function frondStrip(gb, B, dir, L, W, segs, droop, layer, crownC, o = {}) {
  const side = V().crossVectors(dir, UP);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const fold = o.fold ?? 0.18;
  const rows = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = B.clone().addScaledVector(dir, L * t);
    p.y -= droop * L * t * t;
    const tan = dir.clone().multiplyScalar(L).add(V(0, -2 * droop * L * t, 0)).normalize();
    const nrm = V().crossVectors(side, tan).normalize();
    if (nrm.y < 0) nrm.negate();
    const w = W * (o.taper ? 1 - 0.55 * t : 1);
    const rise = nrm.clone().multiplyScalar(fold * w * 0.5);
    const lift = crownC ? p.clone().sub(crownC).normalize().lerp(nrm, 0.5).normalize() : nrm;
    const ao = (o.ao0 ?? 0.6) + (1 - (o.ao0 ?? 0.6)) * Math.min(1, t * 1.4);
    const fl = 0.15 + 0.85 * t;
    const flag = FLAG.LEAF + (o.snow || 0) * 0.5;
    rows.push([
      gb.v(p.clone().addScaledVector(side, -w / 2).add(rise), lift, 0, t, [ao, ao, ao], [layer, 0, fl, flag]),
      gb.v(p.clone(), lift, 0.5, t, [ao, ao, ao], [layer, 0, fl, flag]),
      gb.v(p.clone().addScaledVector(side, w / 2).add(rise), lift, 1, t, [ao, ao, ao], [layer, 0, fl, flag]),
    ]);
  }
  for (let i = 0; i < segs; i++) {
    const a = rows[i], b = rows[i + 1];
    gb.q(a[0], a[1], b[1], b[0]);
    gb.q(a[1], a[2], b[2], b[1]);
  }
}

// Ikosaeder-Kugel (indiziert), für Steine und Beeren
function icosphere(detail) {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => V(...v).normalize());
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) {
    const cache = new Map();
    const mid = (a, b) => {
      const k = a < b ? a * 100000 + b : b * 100000 + a;
      if (cache.has(k)) return cache.get(k);
      verts.push(verts[a].clone().add(verts[b]).normalize());
      cache.set(k, verts.length - 1);
      return verts.length - 1;
    };
    const nf = [];
    for (const [a, b, c] of faces) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    faces = nf;
  }
  return { verts, faces };
}

// einfaches Wertrauschen 3D für Verformungen
function noise3(seed) {
  const r = rng(seed);
  const perm = new Uint8Array(512), g = [];
  for (let i = 0; i < 256; i++) { perm[i] = i; g.push(r() * 2 - 1); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  const h = (x, y, z) => g[perm[(perm[(perm[x & 255] + y) & 255] + z) & 255]];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = s(x - xi), yf = s(y - yi), zf = s(z - zi);
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), xf), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
      L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf), zf);
  };
}

// verformter Stein. flat = facettiert (Kanten scharf)
function rock(gb, o) {
  const { verts, faces } = icosphere(o.detail);
  const nz = noise3(o.seed);
  const st = o.stretch || [1, 1, 1];
  const P = verts.map((v) => {
    let r = 1 + nz(v.x * 1.4 + 7, v.y * 1.4, v.z * 1.4) * (o.amp ?? 0.38) + nz(v.x * 3.3, v.y * 3.3 + 3, v.z * 3.3) * (o.amp2 ?? 0.12);
    if (o.facet) r += Math.abs(nz(v.x * 2.2, v.y * 2.2, v.z * 2.2 + 9)) * 0.25;
    const p = v.clone().multiplyScalar(r);
    if (p.y < -0.35) p.y = -0.35 + (p.y + 0.35) * 0.3; // flache Unterseite
    return V(p.x * st[0], p.y * st[1], p.z * st[2]);
  });
  let minY = Infinity;
  for (const p of P) minY = Math.min(minY, p.y);
  const sink = o.sink ?? 0.22;
  const H = Math.max(...P.map((p) => p.y)) - minY;
  const off = V(o.off?.x || 0, -minY - H * sink + (o.off?.y || 0), o.off?.z || 0);
  const sc = o.scale || 1;
  for (const p of P) p.add(off).multiplyScalar(sc);
  const flag = o.flag ?? FLAG.ROCK;
  const layer = o.layer ?? TL.ROCK;
  const tint = o.tint || [1, 1, 1];
  const aoOf = (p) => { const t = Math.min(1, Math.max(0, (p.y / sc + H * sink) / (H * 0.6))); return 0.55 + 0.45 * t; };
  if (o.facet) {
    for (const [a, b, c] of faces) {
      const n = V().subVectors(P[b], P[a]).cross(V().subVectors(P[c], P[a])).normalize();
      const ids = [a, b, c].map((k) => { const ao = aoOf(P[k]); return gb.v(P[k], n, 0, 0, [ao * tint[0], ao * tint[1], ao * tint[2]], [layer, 0, 0, flag]); });
      gb.t(ids[0], ids[1], ids[2]);
    }
  } else {
    const N = P.map(() => V());
    for (const [a, b, c] of faces) { const n = V().subVectors(P[b], P[a]).cross(V().subVectors(P[c], P[a])); N[a].add(n); N[b].add(n); N[c].add(n); }
    const base = gb.n;
    P.forEach((p, k) => { const ao = aoOf(p); gb.v(p, N[k], 0, 0, [ao * tint[0], ao * tint[1], ao * tint[2]], [layer, 0, 0, flag]); });
    for (const [a, b, c] of faces) gb.t(base + a, base + b, base + c);
  }
}

// kleine Kugel (Beere, Kokosnuss)
function ball(gb, c, r, col, detail = 0) {
  const { verts, faces } = icosphere(detail);
  const base = gb.n;
  for (const v of verts) gb.v(c.clone().addScaledVector(v, r), v, 0, 0, col, [0, 0, 0.2, FLAG.BERRY]);
  for (const [a, b, d] of faces) gb.t(base + a, base + b, base + d);
}

// Prisma mit Spitze (Kristall), facettiert
function prism(gb, B, dir, L, r, sides, flag) {
  const t = dir.clone().normalize();
  const n1 = V().crossVectors(t, Math.abs(t.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), n2 = V().crossVectors(t, n1);
  const ring = (c, rr) => Array.from({ length: sides }, (_, j) => { const a = j / sides * Math.PI * 2; return c.clone().addScaledVector(n1, Math.cos(a) * rr).addScaledVector(n2, Math.sin(a) * rr); });
  const r0 = ring(B, r), r1 = ring(B.clone().addScaledVector(t, L * 0.78), r * 0.92), tip = B.clone().addScaledVector(t, L);
  const face = (ps) => {
    const n = V().subVectors(ps[1], ps[0]).cross(V().subVectors(ps[2], ps[0])).normalize();
    const ids = ps.map((p, k) => gb.v(p, n, k / ps.length, 0, [1, 1, 1], [0, 0, 0, flag]));
    if (ids.length === 4) gb.q(ids[0], ids[1], ids[2], ids[3]); else gb.t(ids[0], ids[1], ids[2]);
  };
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    face([r0[j], r0[k], r1[k], r1[j]]);
    face([r1[j], r1[k], tip]);
  }
}

// zufällige Richtung, nach oben gewichtet
function dirUp(r, bias = 0.2) {
  const a = r() * Math.PI * 2, y = Math.min(1, Math.max(-1, r() * 2 - 1 + bias));
  const s = Math.sqrt(1 - y * y);
  return V(Math.cos(a) * s, y, Math.sin(a) * s);
}

// Laubkrone aus Karten
function leafCrown(gb, r, crown, count, size, layer, o = {}) {
  for (let i = 0; i < count; i++) {
    const d = dirUp(r, o.bias ?? 0.25);
    const rr = (o.rMin ?? 0.55) + r() * (1 - (o.rMin ?? 0.55));
    const pos = crown.c.clone().add(d.clone().multiply(crown.r).multiplyScalar(rr));
    const sz = size * (0.8 + r() * 0.4);
    const U = d.clone().add(V(0, o.upward ?? 0.7, 0)).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.6)).normalize();
    const S = V().crossVectors(U, V(r() - 0.5, r() - 0.5, r() - 0.5)).normalize();
    const B = pos.clone().addScaledVector(U, -sz * 0.45);
    const g = 0.92 + r() * 0.16;
    card(gb, B, U, S, sz, sz, layer, crown, { tint: [g * (0.97 + r() * 0.06), g, g * (0.95 + r() * 0.08)], snow: o.snow });
  }
}

// Volle Laubkrone aus Trauben: Traubenmitten in der Kronenhülle, je Traube mehrere nach außen gerichtete Karten,
// dazu große, dunkle Innenkarten gegen Durchsicht.
function clusterCrown(gb, r, crown, o) {
  const avgR = (crown.r.x + crown.r.y + crown.r.z) / 3;
  const cls = [];
  for (let i = 0; i < o.clusters; i++) {
    const d = dirUp(r, o.bias ?? 0.3);
    cls.push(crown.c.clone().add(d.multiply(crown.r).multiplyScalar(0.42 + r() * 0.42)));
  }
  const rnd3 = () => V(r() - 0.5, r() - 0.5, r() - 0.5);
  for (const cc of cls) {
    const R = avgR * (o.clR ?? 0.36) * (0.8 + r() * 0.4);
    const sub = { c: cc, r: R };
    for (let k = 0; k < o.per; k++) {
      const d = dirUp(r, 0.25);
      const pos = cc.clone().addScaledVector(d, R * (0.35 + r() * 0.6));
      const sz = o.size * (0.8 + r() * 0.4);
      const out = pos.clone().sub(crown.c).normalize();
      const U = d.multiplyScalar(0.55).addScaledVector(out, 0.45).add(V(0, o.upward ?? 0.5, 0)).addScaledVector(rnd3(), 0.5).normalize();
      const S = V().crossVectors(U, rnd3()).normalize();
      const g = 0.92 + r() * 0.16;
      card(gb, pos.clone().addScaledVector(U, -sz * 0.5), U, S, sz, sz, o.layer, { ...crown, sub }, { tint: [g * (0.97 + r() * 0.06), g, g * (0.95 + r() * 0.08)], snow: o.snow });
    }
  }
  for (let k = 0; k < (o.inner || 0); k++) {
    const pos = crown.c.clone().add(rnd3().multiply(crown.r).multiplyScalar(0.7));
    const sz = o.size * 1.5;
    const U = V(r() - 0.5, 1, r() - 0.5).normalize();
    const S = V().crossVectors(U, rnd3()).normalize();
    card(gb, pos.clone().addScaledVector(U, -sz * 0.5), U, S, sz, sz, o.layer, crown, { tint: [0.8, 0.8, 0.8] });
  }
}

// ---------------------------------------------------------------------------
// Bäume
// ---------------------------------------------------------------------------
function broadleaf(seed, lod, p) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const lean = V((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
  const trunkTop = p.trunkH * (0.9 + r() * 0.2);
  const tp = path(V(), V(0, 1, 0), trunkTop, lean.clone().multiplyScalar(0.25), near ? 5 : 2);
  tube(gb, tp, taper(tp.length, p.r0, p.r1, p.flare), near ? p.sides : 5, p.bark, { ao: (q) => 0.55 + 0.45 * Math.min(1, q.y / 2.5) });
  const top = tp[tp.length - 1];
  const nb = near ? p.branches : Math.max(3, p.branches - 2);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r() * 0.8;
    const el = p.branchEl[0] + r() * (p.branchEl[1] - p.branchEl[0]);
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const st = tp[Math.max(1, tp.length - 1 - Math.floor(r() * 2))].clone();
    const L = p.branchL * (0.75 + r() * 0.5);
    const bp = path(st, d, L, V(0, p.branchBend, 0), near ? 3 : 1);
    tube(gb, bp, taper(bp.length, p.r1 * 0.75, 0.04), near ? 5 : 3, p.bark, { texW: 0.6 });
    if (near && p.twigs) {
      const e = bp[bp.length - 1];
      for (let k = 0; k < 2; k++) {
        const d2 = d.clone().add(V(r() - 0.5, 0.4 + r() * 0.4, r() - 0.5)).normalize();
        tube(gb, path(bp[2], d2, L * 0.45, V(0, 0.1, 0), 1), [0.05, 0.02], 3, p.bark, { texW: 0.4 });
      }
      void e;
    }
  }
  void top;
  const crown = { c: V(lean.x * trunkTop * 0.25, p.crownY, lean.z * trunkTop * 0.25), r: V(p.crownR[0], p.crownR[1], p.crownR[2]), up: 0.2 };
  crown.ao0 = 0.32;
  clusterCrown(gb, r, crown, near
    ? { clusters: p.clusters, per: p.per, size: p.cardSize, inner: p.inner, layer: p.leaf, bias: p.bias ?? 0.3, clR: p.clR }
    : { clusters: Math.round(p.clusters * 0.6), per: 3, size: p.cardSize * 1.55, inner: 3, layer: p.leaf, bias: p.bias ?? 0.3, clR: p.clR });
  return gb.sway(p.H, 0.018);
}

const OAK = { H: 12, trunkH: 4.0, r0: 0.46, r1: 0.3, flare: 0.3, sides: 8, bark: VL.BARK_OAK, branches: 7, branchEl: [0.35, 0.95], branchL: 4.0, branchBend: 0.25, twigs: true, crownY: 8.3, crownR: [4.8, 3.7, 4.8], clusters: 17, per: 8, inner: 10, cardSize: 2.5, clR: 0.36, leaf: VL.LEAF_OAK };
const BIRCH = { H: 13, trunkH: 7.5, r0: 0.25, r1: 0.14, flare: 0.1, sides: 7, bark: VL.BARK_BIRCH, branches: 6, branchEl: [0.6, 1.2], branchL: 2.6, branchBend: -0.1, twigs: true, crownY: 9.4, crownR: [3.0, 4.3, 3.0], clusters: 15, per: 7, inner: 6, cardSize: 2.0, clR: 0.42, leaf: VL.LEAF_BIRCH, bias: 0.15 };

function conifer(seed, lod, o) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const H = o.H * (0.92 + r() * 0.16);
  const tp = path(V(), V(0, 1, 0), H, V((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.04), near ? 6 : 2);
  tube(gb, tp, taper(tp.length, o.r0, 0.03, o.r0 * 0.7), near ? 7 : 4, VL.BARK_PINE, { ao: (q) => 0.5 + 0.5 * Math.min(1, q.y / 3), snow: o.snow ? 0.3 : 0 });
  const y0 = o.y0, top = H - 0.4;
  const Lat = (y) => o.minL + (o.maxL - o.minL) * Math.pow(Math.max(0, 1 - (y - y0) / (top - y0)), 0.95);
  const snow = o.snow ? 1 : 0;
  // innerer Kegel aus dichter Nadelmasse: geschlossene Silhouette, dunkles Inneres
  {
    const sides = near ? 8 : 6, ys = [y0 + 0.2, (y0 + top) * 0.5, top - 0.3];
    const base = gb.n;
    ys.forEach((y, k) => {
      const rr = Lat(y) * 0.48 + 0.15;
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * Math.PI * 2;
        const n = V(Math.cos(a), 0.55, Math.sin(a)).normalize();
        gb.v(V(Math.cos(a) * rr, y, Math.sin(a) * rr), n, 0.38 + 0.24 * (j % 2), 0.15 + 0.3 * (k / 2), [0.42, 0.42, 0.42], [VL.NEEDLES, 0, 0.1, FLAG.LEAF + snow * 0.25]);
      }
    });
    const tip = gb.v(V(0, top + 0.6, 0), UP, 0.5, 0.7, [0.6, 0.6, 0.6], [VL.NEEDLES, 0, 0.1, FLAG.LEAF + snow * 0.25]);
    for (let k = 0; k < 2; k++) for (let j = 0; j < sides; j++) { const a = base + k * (sides + 1) + j, b = a + sides + 1; gb.q(a, a + 1, b + 1, b); }
    for (let j = 0; j < sides; j++) gb.t(base + 2 * (sides + 1) + j, base + 2 * (sides + 1) + j + 1, tip);
  }
  // Astquirle: hängende Zweigkarten, dicht bis zum Boden
  const step = near ? o.step : o.step * 2.3;
  let whorl = 0;
  for (let y = y0; y < top - 0.5; y += step * (0.85 + r() * 0.3), whorl++) {
    const t = (y - y0) / (top - y0);
    const nb = near ? 7 : 5;
    const tint = 0.78 + 0.22 * t;
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + whorl * 0.9 + r() * 0.5;
      const L = Lat(y) * (0.85 + r() * 0.3) * (near ? 1 : 1.12);
      const droop = o.droop * (0.7 + r() * 0.6) * (0.6 + 0.8 * (1 - t));
      const d = V(Math.cos(a), -droop, Math.sin(a)).normalize();
      const S0 = V(-Math.sin(a), 0, Math.cos(a));
      const S = S0.clone().applyAxisAngle(d, (r() - 0.5) * 0.5);
      const crown = { c: V(0, y + L * 0.15, 0), r: V(L, L * 0.9, L), up: 0.35, ao0: 0.4 };
      card(gb, V(0, y, 0).addScaledVector(d, 0.08), d, S, L * 0.85, L * 1.05, VL.NEEDLES, crown, { snow, flutter: 0.5, tint: [tint, tint, tint] });
      if (near && i % 2 === 0) { // gekreuzte Karte für Tiefe
        const S2 = S0.clone().applyAxisAngle(d, Math.PI / 2 + (r() - 0.5) * 0.4);
        card(gb, V(0, y, 0).addScaledVector(d, 0.1), d, S2, L * 0.55, L * 0.95, VL.NEEDLES, crown, { snow, flutter: 0.5, tint: [tint * 0.9, tint * 0.9, tint * 0.9] });
      }
    }
  }
  // Spitze
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3;
    card(gb, V(0, top - 1.4, 0), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), 0.9, 2.2, VL.NEEDLES, null, { normal: UP, ao: 1, snow, flutter: 0.4 });
  }
  return gb.sway(H, 0.011);
}
const PINE = { H: 17, r0: 0.34, y0: 1.3, step: 0.66, minL: 0.5, maxL: 3.5, droop: 0.32 };
const SNOW_PINE = { H: 14, r0: 0.3, y0: 0.7, step: 0.56, minL: 0.45, maxL: 2.8, droop: 0.48, snow: true };

function palm(seed, lod) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const L = 8.5 + r() * 2.5;
  const la = r() * Math.PI * 2, lean = 0.18 + r() * 0.16;
  const bend = V(Math.cos(la) * lean, 0, Math.sin(la) * lean);
  const tp = path(V(), V(0, 1, 0), L, bend, near ? 8 : 3);
  tube(gb, tp, taper(tp.length, 0.24, 0.17, 0.14), near ? 7 : 5, VL.BARK_PALM, { texH: 1.6, texW: 0.9, ao: (q) => 0.7 + 0.3 * Math.min(1, q.y / 3) });
  const top = tp[tp.length - 1];
  const nf = near ? 12 : 8;
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * Math.PI * 2 + r() * 0.4;
    const el = (i % 3 === 0 ? 0.55 : 0.15) + (r() - 0.5) * 0.35;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    frondStrip(gb, top.clone().addScaledVector(d, 0.2), d, 4.4 + r() * 1.0, 1.7, near ? 6 : 3, 0.32 + r() * 0.22, VL.PALM_FROND, top, { fold: 0.3, taper: true, ao0: 0.55 });
  }
  if (near) for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    ball(gb, top.clone().add(V(Math.cos(a) * 0.28, -0.35 - r() * 0.2, Math.sin(a) * 0.28)), 0.13, [0.22, 0.17, 0.08], 1);
  }
  return gb.sway(L, 0.03);
}

function treeFern(seed, lod) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const L = 3.4 + r() * 1.6;
  const tp = path(V(), V(0, 1, 0), L, V((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4), near ? 4 : 2);
  tube(gb, tp, taper(tp.length, 0.2, 0.17, 0.1), near ? 6 : 4, VL.BARK_FERN, { texH: 1.4, ao: (q) => 0.6 + 0.4 * Math.min(1, q.y / 2) });
  const top = tp[tp.length - 1];
  const nf = near ? 13 : 8;
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * Math.PI * 2 + r() * 0.3;
    const el = 0.45 + (r() - 0.5) * 0.5;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    frondStrip(gb, top.clone(), d, 2.6 + r() * 0.8, 1.25, near ? 5 : 3, 0.55 + r() * 0.3, VL.FERN_FROND, top, { fold: 0.2, ao0: 0.5 });
  }
  return gb.sway(L + 1, 0.03);
}

function jungleTree(seed, lod) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const H = 21 + r() * 4;
  const tp = path(V(), V(0, 1, 0), H * 0.82, V((r() - 0.5) * 0.15, 0, (r() - 0.5) * 0.15), near ? 7 : 3);
  tube(gb, tp, taper(tp.length, 0.62, 0.34, 0.25), near ? 9 : 5, VL.BARK_JUNGLE, { texW: 1.4, texH: 2.6, ao: (q) => 0.5 + 0.5 * Math.min(1, q.y / 6) });
  // Brettwurzeln: dünne Flossen am Stammfuß
  const nfin = near ? 5 : 4;
  for (let i = 0; i < nfin; i++) {
    const a = (i / nfin) * Math.PI * 2 + r() * 0.5;
    const d = V(Math.cos(a), 0, Math.sin(a));
    const n = V(-d.z, 0, d.x);
    const h = 2.4 + r() * 1.4, out = 1.8 + r() * 1.0;
    const pts = [V().addScaledVector(d, 0.45), V(0, h, 0).addScaledVector(d, 0.5), V(0, h * 0.35, 0).addScaledVector(d, 0.5 + out * 0.45), V(0, -0.2, 0).addScaledVector(d, 0.5 + out)];
    const ids = pts.map((p, k) => gb.v(p, n, [0.1, 0.9, 0.55, 0.9][k], [0, 1.2, 0.5, 0][k], [0.55 + 0.25 * (p.y / h), 0.55 + 0.25 * (p.y / h), 0.55 + 0.25 * (p.y / h)], [VL.BARK_JUNGLE, 0, 0, FLAG.BARK]));
    gb.q(ids[0], ids[3], ids[2], ids[1]);
  }
  const top = tp[tp.length - 1];
  const crown = { c: V(top.x, H * 0.86, top.z), r: V(7.6, 3.4, 7.6), up: 0.3, ao0: 0.3 };
  const nb = near ? 6 : 4;
  const tips = [];
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r() * 0.6;
    const d = V(Math.cos(a), 0.45 + r() * 0.3, Math.sin(a)).normalize();
    const st = tp[tp.length - 2 + (i & 1)].clone();
    const bp = path(st, d, 5.5 + r() * 2, V(0, -0.15, 0), near ? 3 : 1);
    tube(gb, bp, taper(bp.length, 0.24, 0.06), near ? 5 : 3, VL.BARK_JUNGLE, { texW: 0.9 });
    tips.push(bp[Math.floor(bp.length * 0.6)]);
  }
  clusterCrown(gb, r, crown, near ? { clusters: 18, per: 7, size: 3.4, inner: 8, layer: VL.LEAF_JUNGLE, bias: 0.45, clR: 0.3, upward: 0.8 } : { clusters: 11, per: 3, size: 5.0, inner: 3, layer: VL.LEAF_JUNGLE, bias: 0.45, clR: 0.3, upward: 0.8 });
  // Lianen hängen von den Ästen
  const nl = near ? 5 : 2;
  for (let i = 0; i < nl; i++) {
    const t = tips[i % tips.length];
    const len = 7 + r() * 6;
    const a = r() * Math.PI;
    card(gb, t.clone().add(V(0, -len, 0)), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), 1.4, len, VL.LIANA, null, { normal: V(Math.cos(a + 1.57), 0.3, Math.sin(a + 1.57)), ao: 0.7, flutter: 0.5 });
  }
  return gb.sway(H, 0.01);
}

function swampTree(seed, lod) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const H = 14 + r() * 3;
  const tp = path(V(), V(0, 1, 0), H, V((r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2), near ? 8 : 3);
  const rad = tp.map((p) => 0.16 + 0.22 * (1 - p.y / H) + 0.75 * Math.exp(-p.y / 0.9));
  tube(gb, tp, rad, near ? 9 : 5, VL.BARK_CYPRESS, { texW: 1.2, ao: (q) => 0.5 + 0.5 * Math.min(1, q.y / 3) });
  const nb = near ? 7 : 4;
  const ends = [];
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r() * 0.7;
    const y = H * (0.45 + 0.45 * (i / nb));
    const d = V(Math.cos(a), 0.15 + r() * 0.25, Math.sin(a)).normalize();
    const L = (3.8 - 1.8 * (i / nb)) * (0.8 + r() * 0.4);
    const bp = path(V(tp[0].x, y, tp[0].z), d, L, V(0, 0.1, 0), near ? 2 : 1);
    tube(gb, bp, [0.14, 0.09, 0.04].slice(0, bp.length), near ? 4 : 3, VL.BARK_CYPRESS, { texW: 0.6 });
    ends.push(bp[bp.length - 1]);
  }
  for (const e of ends) {
    const crown = { c: e.clone().add(V(0, 0.3, 0)), r: V(2.2, 1.0, 2.2), up: 0.4, ao0: 0.5 };
    leafCrown(gb, r, crown, near ? 9 : 3, near ? 2.1 : 3.0, VL.CYPRESS, { rMin: 0.3, bias: 0.4, upward: 0.4 });
  }
  const cc = { c: V(0, H * 0.95, 0), r: V(1.8, 1.6, 1.8), up: 0.3 };
  leafCrown(gb, r, cc, near ? 8 : 3, near ? 2.0 : 2.8, VL.CYPRESS, { rMin: 0.3 });
  // Bartmoos
  const nm = near ? 9 : 3;
  for (let i = 0; i < nm; i++) {
    const e = ends[i % ends.length].clone().lerp(V(0, ends[i % ends.length].y, 0), r() * 0.6);
    const len = 2.2 + r() * 1.8, a = r() * Math.PI;
    card(gb, e.clone().add(V(0, -len, 0)), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), 1.1, len, VL.MOSS, null, { normal: V(0, 0.4, 1).normalize(), ao: 0.85, flutter: 0.8 });
  }
  return gb.sway(H, 0.012);
}

function deadTree(seed, lod) {
  const r = rng(seed), gb = new GB();
  const near = lod === 0;
  const H = 6 + r() * 3;
  const tp = path(V(), V(0, 1, 0), H, V((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5), near ? 5 : 2);
  tube(gb, tp, taper(tp.length, 0.3, 0.07, 0.15), near ? 6 : 4, VL.BARK_CHAR, { cap: true });
  const nb = near ? 5 : 3;
  for (let i = 0; i < nb; i++) {
    const a = r() * Math.PI * 2;
    const st = tp[2 + Math.floor(r() * (tp.length - 2))];
    const d = V(Math.cos(a), 0.5 + r() * 0.6, Math.sin(a)).normalize();
    const bp = path(st, d, 1.5 + r() * 2.2, V((r() - 0.5) * 0.5, 0.2, (r() - 0.5) * 0.5), near ? 2 : 1);
    tube(gb, bp, taper(bp.length, 0.08, 0.02), 3, VL.BARK_CHAR, { texW: 0.5 });
  }
  return gb.sway(H, 0.004);
}

// ---------------------------------------------------------------------------
// Büsche und Kleinpflanzen
// ---------------------------------------------------------------------------
const BERRY_COL = [[0.55, 0.03, 0.05], [0.09, 0.12, 0.42], [0.9, 0.48, 0.04], [0.2, 0.03, 0.24]]; // rot, blau, orange (Wachbeeren), dunkelviolett (Schlafbeeren)
function berryBush(variant, lod) {
  const r = rng(100 + variant), gb = new GB();
  const near = lod === 0;
  const crown = { c: V(0, 0.62, 0), r: V(1.05, 0.72, 1.05), up: 0.3, ao0: 0.4 };
  leafCrown(gb, r, crown, near ? 30 : 12, near ? 1.15 : 1.6, VL.LEAF_BUSH, { rMin: 0.35, bias: 0.3, upward: 0.5 });
  const nbr = near ? 42 : 16;
  const col = BERRY_COL[variant];
  for (let i = 0; i < nbr; i++) {
    const d = dirUp(r, 0.35);
    const p = crown.c.clone().add(d.multiply(crown.r).multiplyScalar(0.88 + r() * 0.12));
    const k = 0.85 + r() * 0.3;
    const rr = near ? 0.045 + r() * 0.02 : 0.085;
    // Trauben aus 2-3 Beeren
    ball(gb, p, rr, [col[0] * k, col[1] * k, col[2] * k], 0);
    if (near && r() < 0.6) ball(gb, p.clone().add(V((r() - 0.5) * 0.1, -0.06, (r() - 0.5) * 0.1)), rr * 0.9, [col[0] * k * 0.8, col[1] * k * 0.8, col[2] * k * 0.8], 0);
  }
  return gb.sway(1.4, 0.05);
}

function fiberPlant(variant, lod, jungle) {
  const r = rng(200 + variant + (jungle ? 10 : 0)), gb = new GB();
  const near = lod === 0;
  if (!jungle) {
    const nb = near ? 16 : 7;
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + r() * 0.6;
      const out = 0.25 + r() * 0.45;
      const d = V(Math.cos(a) * out, 1, Math.sin(a) * out).normalize();
      const L = 1.0 + r() * 0.7;
      frondStrip(gb, V(Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08), d, L, near ? 0.3 : 0.42, near ? 3 : 2, 0.18 + r() * 0.2, VL.SEDGE, null, { fold: 0.0, ao0: 0.45 });
    }
  } else {
    const nb = near ? 8 : 5;
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + r() * 0.5;
      const d = V(Math.cos(a) * 0.8, 0.9, Math.sin(a) * 0.8).normalize();
      const S = V(-Math.sin(a), 0, Math.cos(a));
      const sz = 1.0 + r() * 0.4;
      card(gb, V(0, 0, 0), d, S, sz, sz * 1.25, VL.BIGLEAF, { c: V(0, 0.4, 0), r: V(1, 0.8, 1), up: 0.4, ao0: 0.45 }, { flutter: 0.7 });
    }
  }
  return gb.sway(1.4, 0.07);
}

// ---------------------------------------------------------------------------
// Steine, Erze, Aufsammelbares
// ---------------------------------------------------------------------------
const ROCK_SHAPES = [
  { stretch: [1.25, 0.95, 1.1], amp: 0.36 },
  { stretch: [1.8, 0.62, 1.35], amp: 0.3 },
  { stretch: [0.95, 1.6, 0.9], amp: 0.42, amp2: 0.18 },
];
function rockModel(shape, lod, flag, layer, seed, tint) {
  const gb = new GB();
  rock(gb, { ...ROCK_SHAPES[shape], detail: lod === 0 ? 3 : 1, seed: 300 + shape * 7 + seed, flag, layer, tint, scale: 1.05 });
  return gb;
}
function obsidianModel(lod) {
  const gb = new GB(), r = rng(400);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + r();
    rock(gb, { detail: lod === 0 ? 1 : 0, seed: 410 + i, stretch: [0.55, 1.1 + r() * 0.6, 0.5], amp: 0.5, facet: true, flag: FLAG.OBSIDIAN, layer: TL.ROCK, off: { x: Math.cos(a) * 0.55, y: 0, z: Math.sin(a) * 0.55 }, sink: 0.25 });
  }
  return gb;
}
function crystalModel(lod) {
  const gb = new GB(), r = rng(500);
  rock(gb, { detail: 1, seed: 501, stretch: [0.9, 0.45, 0.8], amp: 0.3, flag: FLAG.ROCK, layer: TL.ROCK });
  const n = lod === 0 ? 8 : 5;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, tilt = 0.15 + r() * 0.55;
    const d = V(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    prism(gb, V(Math.cos(a) * 0.25, 0.15, Math.sin(a) * 0.25), d, 0.7 + r() * 1.1, 0.08 + r() * 0.1, 6, FLAG.CRYSTAL);
  }
  return gb;
}
function pickupModel(kind) {
  const gb = new GB(), r = rng(600 + kind);
  if (kind === NODE.STONE_PICKUP) {
    for (let i = 0; i < 3; i++) rock(gb, { detail: 1, seed: 610 + i, stretch: [0.22, 0.14, 0.18], amp: 0.25, flag: FLAG.ROCK, layer: TL.GRAVEL, tint: [1.35, 1.35, 1.3], off: { x: (r() - 0.5) * 0.7, y: 0, z: (r() - 0.5) * 0.7 }, sink: 0.15 });
  } else if (kind === NODE.FLINT_PICKUP) {
    for (let i = 0; i < 3; i++) rock(gb, { detail: 1, seed: 620 + i, stretch: [0.2, 0.13, 0.16], amp: 0.45, facet: true, flag: FLAG.FLINT, layer: TL.ROCK, off: { x: (r() - 0.5) * 0.7, y: 0, z: (r() - 0.5) * 0.7 }, sink: 0.1 });
  } else {
    for (let i = 0; i < 3; i++) {
      const a = r() * Math.PI, L = 0.9 + r() * 0.5;
      const d = V(Math.cos(a), 0.02, Math.sin(a));
      const st = V((r() - 0.5) * 0.4, 0.05 + i * 0.045, (r() - 0.5) * 0.4).addScaledVector(d, -L / 2);
      tube(gb, path(st, d, L, V(0, 0.02, 0), 2), [0.04, 0.035, 0.025], 5, VL.BARK_OAK, { texW: 0.3, texH: 0.8, ao: () => 1.15 });
      tube(gb, path(st.clone().addScaledVector(d, L * 0.6), V(-d.z, 0.15, d.x).normalize(), 0.3, V(), 1), [0.022, 0.012], 3, VL.BARK_OAK, { texW: 0.2, ao: () => 1.1 });
    }
  }
  return gb;
}

// ---------------------------------------------------------------------------
// Katalog: alle Modelle + Zuordnung Knotenart/Variante → Modell
// ---------------------------------------------------------------------------
// Rückgabe: { models: [{ name, near: BufferGeometry, mid: BufferGeometry, tree, height, radius }], pick(kind, variant, jungle) → Modellindex }
export function buildCatalog() {
  const models = [];
  const add = (name, nearGb, midGb, info = {}) => {
    const near = nearGb.build(), mid = midGb ? midGb.build() : near;
    const bb = near.boundingBox;
    models.push({ name, near, mid, tree: !!info.tree, height: bb.max.y, radius: Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z), shadow: info.shadow ?? true, small: !!info.small });
    return models.length - 1;
  };
  const T = {};
  const tree = (k, name, f) => { T[k] = [0, 1].map((v) => add(name + v, f(k * 31 + v * 7, 0), f(k * 31 + v * 7, 1), { tree: true })); };
  tree(NODE.OAK, 'eiche', (s, l) => broadleaf(s, l, OAK));
  tree(NODE.BIRCH, 'birke', (s, l) => broadleaf(s, l, BIRCH));
  tree(NODE.PINE, 'kiefer', (s, l) => conifer(s, l, PINE));
  tree(NODE.SNOW_PINE, 'schneetanne', (s, l) => conifer(s, l, SNOW_PINE));
  tree(NODE.PALM, 'palme', (s, l) => palm(s, l));
  tree(NODE.TREE_FERN, 'baumfarn', (s, l) => treeFern(s, l));
  tree(NODE.JUNGLE_TREE, 'urwaldriese', (s, l) => jungleTree(s, l));
  tree(NODE.SWAMP_TREE, 'sumpfzypresse', (s, l) => swampTree(s, l));
  tree(NODE.DEAD_TREE, 'totholz', (s, l) => deadTree(s, l));
  const BB = [0, 1, 2, 3].map((v) => add('beerenbusch' + v, berryBush(v, 0), berryBush(v, 1), { small: true }));
  const FS = [0, 1].map((v) => add('faser' + v, fiberPlant(v, 0, false), fiberPlant(v, 1, false), { small: true, shadow: false }));
  const FJ = [0, 1].map((v) => add('blattpflanze' + v, fiberPlant(v, 0, true), fiberPlant(v, 1, true), { small: true, shadow: false }));
  const RK = [0, 1, 2].map((s) => add('fels' + s, rockModel(s, 0, FLAG.ROCK, TL.ROCK, 0), rockModel(s, 1, FLAG.ROCK, TL.ROCK, 0)));
  const MT = [0, 2].map((s) => add('erzfels' + s, rockModel(s, 0, FLAG.METAL, TL.ROCK, 50), rockModel(s, 1, FLAG.METAL, TL.ROCK, 50)));
  const OB = add('obsidian', obsidianModel(0), obsidianModel(1));
  const CR = add('kristall', crystalModel(0), crystalModel(1));
  const SU = add('schwefel', (() => { const g = new GB(); rock(g, { detail: 2, seed: 700, stretch: [1.2, 0.5, 1.1], amp: 0.3, amp2: 0.2, flag: FLAG.SULFUR, layer: TL.ASH }); return g; })(),
    (() => { const g = new GB(); rock(g, { detail: 1, seed: 700, stretch: [1.2, 0.5, 1.1], amp: 0.3, amp2: 0.2, flag: FLAG.SULFUR, layer: TL.ASH }); return g; })());
  const PS = add('stein', pickupModel(NODE.STONE_PICKUP), null, { small: true, shadow: false });
  const PK = add('stock', pickupModel(NODE.STICK_PICKUP), null, { small: true, shadow: false });
  const PF = add('feuerstein', pickupModel(NODE.FLINT_PICKUP), null, { small: true, shadow: false });
  const pick = (k, v, jungle) => {
    if (T[k]) return T[k][v & 1];
    switch (k) {
      case NODE.BERRY_BUSH: return BB[v & 3];
      case NODE.FIBER_PLANT: return jungle ? FJ[v & 1] : FS[v & 1];
      case NODE.ROCK: return RK[v % 3];
      case NODE.METAL_ROCK: return MT[v & 1];
      case NODE.OBSIDIAN: return OB;
      case NODE.CRYSTAL: return CR;
      case NODE.SULFUR: return SU;
      case NODE.STONE_PICKUP: return PS;
      case NODE.STICK_PICKUP: return PK;
      case NODE.FLINT_PICKUP: return PF;
    }
    return -1;
  };
  return { models, pick };
}
