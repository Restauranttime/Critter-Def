// Modellieren mit vorzeichenbehafteten Abstandsfeldern (SDF):
// Grundformen (Kugel, Ellipsoid, Rundkegel, Rundquader), weiche Vereinigung,
// dünn besetztes Abtasten, Surface Nets, QEM-Vereinfachung, Zuschneiden an Skalarfeldern.
import * as THREE from 'three';

export const T_SPHERE = 0, T_ELL = 1, T_CONE = 2, T_BOX = 3;
export const OP_ADD = 0, OP_SUB = 1;

const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

// Eine Grundform. Lokales System über Matrix (Welt → lokal, nur Drehung + Verschiebung).
export class Prim {
  constructor(type) {
    this.t = type;
    this.op = OP_ADD;
    this.k = 0.02;          // Glättungsradius der Vereinigung
    this.r00 = 1; this.r01 = 0; this.r02 = 0; this.tx = 0;
    this.r10 = 0; this.r11 = 1; this.r12 = 0; this.ty = 0;
    this.r20 = 0; this.r21 = 0; this.r22 = 1; this.tz = 0;
    this.a = 0; this.b = 0; this.c = 0; this.d = 0; // Formparameter
    this.ex = 1; this.ez = 1; // Querschnitt (Kegel)
    this.cx = 0; this.cy = 0; this.cz = 0; this.R = 0; // Hüllkugel (Welt)
    this.bone = 0; this.bone2 = -1; this.bw = 1;        // Knochen (und Anteil)
    this.tag = 0;          // Bitmaske: 1 = Detail (Muskel), 2 = nur Haut (nicht Kleidung), 4 = Kopf
    this.wOnly = false;    // zählt nur für Gewichte
    this.noW = false;      // zählt nicht für Gewichte
  }
  // Welt→lokal aus einer lokal→Welt-Matrix setzen
  setFrame(m4) {
    _mi.copy(m4).invert();
    const e = _mi.elements;
    this.r00 = e[0]; this.r01 = e[4]; this.r02 = e[8]; this.tx = e[12];
    this.r10 = e[1]; this.r11 = e[5]; this.r12 = e[9]; this.ty = e[13];
    this.r20 = e[2]; this.r21 = e[6]; this.r22 = e[10]; this.tz = e[14];
    return this;
  }
  // Abstand in lokalen Koordinaten
  local(x, y, z) {
    const lx = this.r00 * x + this.r01 * y + this.r02 * z + this.tx;
    const ly = this.r10 * x + this.r11 * y + this.r12 * z + this.ty;
    const lz = this.r20 * x + this.r21 * y + this.r22 * z + this.tz;
    switch (this.t) {
      case T_SPHERE: return Math.sqrt(lx * lx + ly * ly + lz * lz) - this.a;
      case T_ELL: {
        const a = this.a, b = this.b, c = this.c;
        const px = lx / a, py = ly / b, pz = lz / c;
        const k0 = Math.sqrt(px * px + py * py + pz * pz);
        const qx = px / a, qy = py / b, qz = pz / c;
        const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
        if (k1 < 1e-9) return -Math.min(a, b, c);
        return k0 * (k0 - 1) / k1;
      }
      case T_CONE: {
        // Rundkegel entlang +Y von 0 bis h, Radien r1 (unten) r2 (oben); Querschnitt elliptisch über ex/ez
        const r1 = this.a, r2 = this.b, h = this.c;
        const qx = Math.sqrt((lx / this.ex) * (lx / this.ex) + (lz / this.ez) * (lz / this.ez)), qy = ly;
        const bb = (r1 - r2) / h, aa = Math.sqrt(Math.max(0, 1 - bb * bb));
        const k = -bb * qx + aa * qy;
        let d;
        if (k < 0) d = Math.sqrt(qx * qx + qy * qy) - r1;
        else if (k > aa * h) d = Math.sqrt(qx * qx + (qy - h) * (qy - h)) - r2;
        else d = qx * aa + qy * bb - r1;
        return d * this.d; // d = min(ex, ez)
      }
      case T_BOX: {
        const qx = Math.abs(lx) - this.a, qy = Math.abs(ly) - this.b, qz = Math.abs(lz) - this.c;
        const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0);
        return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - this.d;
      }
    }
    return 1e9;
  }
}

export function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export function smax(a, b, k) { return -smin(-a, -b, k); }

// Sammlung von Grundformen = ein Körper
export class Shape {
  constructor() {
    this.prims = [];
    this.kMul = 1;          // Faktor für alle Glättungsradien (für weiche Kleidung)
    this.tagMask = 0;       // Formen mit (tag & tagMask) werden ausgelassen
    this.offset = 0;        // nach außen aufblasen
    this.floor = true;      // Fußsohle bei y = 0 abschneiden
    this.extra = null;      // (x,y,z,d) => d  zusätzliche Verformung
    this._list = null;
  }
  add(p) { this.prims.push(p); this._list = null; return p; }
  _active() {
    if (this._list) return this._list;
    const m = this.tagMask;
    this._list = this.prims.filter((p) => !(p.tag & m) && !p.wOnly);
    return this._list;
  }
  eval(x, y, z) {
    const L = this._active(), km = this.kMul;
    let d = 1e9;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
      const lb = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.R;
      const k = p.k * km;
      if (p.op === OP_ADD) {
        if (lb > d + k) continue;
        d = smin(d, p.local(x, y, z), k);
      } else {
        if (lb > k - d) continue;
        d = smax(d, -p.local(x, y, z), k);
      }
    }
    if (this.floor) d = smax(d, -y, 0.006);
    if (this.extra) d = this.extra(x, y, z, d);
    return d - this.offset;
  }
  grad(x, y, z, out, e = 0.0007) {
    const gx = this.eval(x + e, y, z) - this.eval(x - e, y, z);
    const gy = this.eval(x, y + e, z) - this.eval(x, y - e, z);
    const gz = this.eval(x, y, z + e) - this.eval(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
    return out;
  }
  // Punkt auf die Oberfläche ziehen (Newton-Schritte)
  project(p, iters = 3, maxMove = 0.02) {
    const g = [0, 0, 0];
    const x0 = p[0], y0 = p[1], z0 = p[2];
    for (let i = 0; i < iters; i++) {
      const d = this.eval(p[0], p[1], p[2]);
      if (Math.abs(d) < 1e-5) break;
      this.grad(p[0], p[1], p[2], g);
      p[0] -= g[0] * d; p[1] -= g[1] * d; p[2] -= g[2] * d;
    }
    const mx = p[0] - x0, my = p[1] - y0, mz = p[2] - z0, ml = Math.hypot(mx, my, mz);
    if (ml > maxMove) { const s = maxMove / ml; p[0] = x0 + mx * s; p[1] = y0 + my * s; p[2] = z0 + mz * s; }
    return p;
  }
  // Hautgewichte: bis zu 4 Knochen. related(b1,b2) begrenzt die Mischung auf verbundene Knochen.
  weights(x, y, z, related, outI, outW, K = 0.035) {
    const L = this.prims;
    let best = 1e9, bestBone = 0;
    const ds = this._ds || (this._ds = new Float64Array(L.length));
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      if (p.op !== OP_ADD || p.noW) { ds[i] = 1e9; continue; }
      const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
      const lb = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.R;
      if (lb > best + K * 3) { ds[i] = 1e9; continue; }
      const d = p.local(x, y, z);
      ds[i] = d;
      if (d < best) { best = d; bestBone = p.bone; }
    }
    const acc = this._acc || (this._acc = new Float64Array(64));
    acc.fill(0);
    for (let i = 0; i < L.length; i++) {
      const d = ds[i];
      if (d > best + K) continue;
      const p = L[i];
      let w = 1 - (d - best) / K; w *= w;
      if (related(bestBone, p.bone)) acc[p.bone] += w * p.bw;
      if (p.bone2 >= 0 && related(bestBone, p.bone2)) acc[p.bone2] += w * (1 - p.bw);
    }
    pickTop4(acc, outI, outW);
  }
}

export function pickTop4(acc, outI, outW) {
  for (let j = 0; j < 4; j++) { outI[j] = 0; outW[j] = 0; }
  for (let b = 0; b < acc.length; b++) {
    const w = acc[b];
    if (w <= 0) continue;
    let j = 3;
    if (w <= outW[3]) continue;
    while (j > 0 && outW[j - 1] < w) { outW[j] = outW[j - 1]; outI[j] = outI[j - 1]; j--; }
    outW[j] = w; outI[j] = b;
  }
  let s = outW[0] + outW[1] + outW[2] + outW[3];
  if (s <= 0) { outW[0] = 1; s = 1; }
  for (let j = 0; j < 4; j++) outW[j] /= s;
}

// ---------- Grundform-Bausteine (Koordinaten in einem Bezugsrahmen, z. B. Knochen-Bindematrix) ----------
function finish(p, frame, local, R) {
  _m.multiplyMatrices(frame, local);
  p.setFrame(_m);
  _v.setFromMatrixPosition(_m);
  p.cx = _v.x; p.cy = _v.y; p.cz = _v.z; p.R = R;
  return p;
}
function localMat(cx, cy, cz, rx = 0, ry = 0, rz = 0, order = 'XYZ') {
  _e.set(rx, ry, rz, order);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_v2.set(cx, cy, cz), _q, _s);
}
export function sphere(frame, c, r) {
  const p = new Prim(T_SPHERE); p.a = r;
  return finish(p, frame, localMat(c[0], c[1], c[2]), r);
}
export function ell(frame, c, rad, rot = null) {
  const p = new Prim(T_ELL); p.a = rad[0]; p.b = rad[1]; p.c = rad[2];
  return finish(p, frame, localMat(c[0], c[1], c[2], ...(rot || [0, 0, 0])), Math.max(rad[0], rad[1], rad[2]));
}
// Rundkegel von Punkt a nach b. up: Hilfsvektor für die Ausrichtung des elliptischen Querschnitts (ex entlang X-Achse)
export function cone(frame, a, b, r1, r2, ex = 1, ez = 1, side = null) {
  const p = new Prim(T_CONE);
  const ax = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const h = Math.max(1e-4, ax.length()); ax.normalize();
  const ref = side ? new THREE.Vector3(...side) : (Math.abs(ax.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
  const zx = new THREE.Vector3().crossVectors(ref, ax).normalize();
  const xx = new THREE.Vector3().crossVectors(ax, zx).normalize();
  const local = new THREE.Matrix4().makeBasis(xx, ax, zx).setPosition(a[0], a[1], a[2]);
  p.a = r1; p.b = r2; p.c = h; p.ex = ex; p.ez = ez; p.d = Math.min(ex, ez);
  // Hüllkugel um die Mitte
  const R = h / 2 + Math.max(r1, r2) * Math.max(ex, ez);
  _m.multiplyMatrices(frame, local);
  p.setFrame(_m);
  _v.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).applyMatrix4(frame);
  p.cx = _v.x; p.cy = _v.y; p.cz = _v.z; p.R = R;
  return p;
}
export function box(frame, c, half, round, rot = null) {
  const p = new Prim(T_BOX); p.a = half[0]; p.b = half[1]; p.c = half[2]; p.d = round;
  return finish(p, frame, localMat(c[0], c[1], c[2], ...(rot || [0, 0, 0])), Math.hypot(half[0], half[1], half[2]) + round);
}

// ---------- Abtasten und Surface Nets ----------
// region: { frame: Matrix4 (lokal→Welt), min:[x,y,z], max:[x,y,z], h }
// fn(x,y,z) in Weltkoordinaten. Ergebnis: { pos: Float32Array (Welt), idx: Uint32Array }
export function polygonize(fn, region) {
  const h = region.h;
  const fr = region.frame ? region.frame.elements : null;
  const nx = Math.ceil((region.max[0] - region.min[0]) / h) + 1;
  const ny = Math.ceil((region.max[1] - region.min[1]) / h) + 1;
  const nz = Math.ceil((region.max[2] - region.min[2]) / h) + 1;
  const ox = region.min[0], oy = region.min[1], oz = region.min[2];
  const N = nx * ny * nz;
  const vals = new Float32Array(N).fill(NaN);
  const toWorld = (lx, ly, lz, out) => {
    if (!fr) { out[0] = lx; out[1] = ly; out[2] = lz; return out; }
    out[0] = fr[0] * lx + fr[4] * ly + fr[8] * lz + fr[12];
    out[1] = fr[1] * lx + fr[5] * ly + fr[9] * lz + fr[13];
    out[2] = fr[2] * lx + fr[6] * ly + fr[10] * lz + fr[14];
    return out;
  };
  const w = [0, 0, 0];
  const F = (i, j, k) => { toWorld(ox + i * h, oy + j * h, oz + k * h, w); return fn(w[0], w[1], w[2]); };
  // Blöcke von B Zellen: weit von der Oberfläche entfernte Blöcke überspringen
  const B = 4;
  const bnx = Math.ceil((nx - 1) / B), bny = Math.ceil((ny - 1) / B), bnz = Math.ceil((nz - 1) / B);
  const far = [], near = [];
  const halfDiag = B * h * 0.8660254 * 1.35 + h;
  for (let bk = 0; bk < bnz; bk++) for (let bj = 0; bj < bny; bj++) for (let bi = 0; bi < bnx; bi++) {
    const i0 = bi * B, j0 = bj * B, k0 = bk * B;
    const i1 = Math.min(nx - 1, i0 + B), j1 = Math.min(ny - 1, j0 + B), k1 = Math.min(nz - 1, k0 + B);
    const dc = F((i0 + i1) / 2, (j0 + j1) / 2, (k0 + k1) / 2);
    if (Math.abs(dc) > halfDiag) { far.push(i0, j0, k0, i1, j1, k1, dc); continue; }
    near.push(i0, j0, k0, i1, j1, k1);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const id = i + nx * (j + ny * k);
      if (vals[id] !== vals[id]) vals[id] = F(i, j, k);
    }
  }
  for (let f = 0; f < far.length; f += 7) {
    const v = far[f + 6];
    for (let k = far[f + 2]; k <= far[f + 5]; k++) for (let j = far[f + 1]; j <= far[f + 4]; j++) for (let i = far[f]; i <= far[f + 3]; i++) {
      const id = i + nx * (j + ny * k);
      if (vals[id] !== vals[id]) vals[id] = v;
    }
  }
  // Zellen mit Vorzeichenwechsel → eine Ecke je Zelle (nur in Blöcken nahe der Oberfläche)
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellV = new Int32Array(cx * cy * cz).fill(-1);
  const pos = [];
  const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];
  const cv = new Float64Array(8);
  for (let n = 0; n < near.length; n += 6) {
    const i0 = near[n], j0 = near[n + 1], k0 = near[n + 2], i1 = near[n + 3], j1 = near[n + 4], k1 = near[n + 5];
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const base = i + nx * (j + ny * k);
      cv[0] = vals[base]; cv[1] = vals[base + 1]; cv[2] = vals[base + nx]; cv[3] = vals[base + nx + 1];
      const b2 = base + nx * ny;
      cv[4] = vals[b2]; cv[5] = vals[b2 + 1]; cv[6] = vals[b2 + nx]; cv[7] = vals[b2 + nx + 1];
      let mask = 0;
      for (let c = 0; c < 8; c++) if (cv[c] < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (let e = 0; e < 12; e++) {
        const ea = EA[e], eb = EB[e];
        const va = cv[ea], vb = cv[eb];
        if ((va < 0) === (vb < 0)) continue;
        const t = va / (va - vb);
        const ax = ea & 1, ay = (ea >> 1) & 1, az = (ea >> 2) & 1;
        sx += ax + ((eb & 1) - ax) * t; sy += ay + (((eb >> 1) & 1) - ay) * t; sz += az + (((eb >> 2) & 1) - az) * t; cnt++;
      }
      cellV[i + cx * (j + cy * k)] = pos.length / 3;
      toWorld(ox + (i + sx / cnt) * h, oy + (j + sy / cnt) * h, oz + (k + sz / cnt) * h, w);
      pos.push(w[0], w[1], w[2]);
    }
  }
  const idx = [];
  const C = (i, j, k) => cellV[i + cx * (j + cy * k)];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) { const t = b; b = d; d = t; }
    const dac = dist2(pos, a, c), dbd = dist2(pos, b, d);
    if (dac <= dbd) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
  };
  // Für jede Gitterkante mit Vorzeichenwechsel ein Viereck aus den 4 angrenzenden Zellen
  for (let n = 0; n < near.length; n += 6) {
    const i0 = near[n], j0 = near[n + 1], k0 = near[n + 2], i1 = near[n + 3], j1 = near[n + 4], k1 = near[n + 5];
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const v0 = vals[i + nx * (j + ny * k)];
      const in0 = v0 < 0;
      if (j >= 1 && k >= 1) {
        const v1 = vals[(i + 1) + nx * (j + ny * k)];
        if ((v1 < 0) !== in0) quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), !in0);
      }
      if (i >= 1 && k >= 1) {
        const v1 = vals[i + nx * ((j + 1) + ny * k)];
        if ((v1 < 0) !== in0) quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), !in0);
      }
      if (i >= 1 && j >= 1) {
        const v1 = vals[i + nx * (j + ny * (k + 1))];
        if ((v1 < 0) !== in0) quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), !in0);
      }
    }
  }
  return { pos: new Float32Array(pos), idx };
}
function dist2(p, a, b) {
  const dx = p[a * 3] - p[b * 3], dy = p[a * 3 + 1] - p[b * 3 + 1], dz = p[a * 3 + 2] - p[b * 3 + 2];
  return dx * dx + dy * dy + dz * dz;
}

// ---------- QEM-Vereinfachung (Garland/Heckbert) ----------
// opts: { project(p:[x,y,z]) , importance(x,y,z) → Faktor, lockBoundary: true }
export function decimate(posIn, idxIn, target, opts = {}) {
  const nv = posIn.length / 3, nf = idxIn.length / 3;
  if (nf <= target) return { pos: Float32Array.from(posIn), idx: Uint32Array.from(idxIn) };
  const P = Float64Array.from(posIn);
  const F = Int32Array.from(idxIn);
  const fAlive = new Uint8Array(nf).fill(1);
  const vAlive = new Uint8Array(nv).fill(1);
  const locked = new Uint8Array(nv);
  const stamp = new Int32Array(nv);
  const Q = new Float64Array(nv * 10);
  const vf = new Array(nv);
  for (let i = 0; i < nv; i++) vf[i] = [];
  for (let f = 0; f < nf; f++) for (let c = 0; c < 3; c++) vf[F[f * 3 + c]].push(f);
  const imp = opts.importance;
  const addPlane = (v, a, b, c, d, w) => {
    const q = v * 10;
    Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d;
    Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d;
    Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d;
  };
  for (let f = 0; f < nf; f++) {
    const a = F[f * 3], b = F[f * 3 + 1], c = F[f * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-14) continue;
    nx /= l; ny /= l; nz /= l;
    const d = -(nx * P[a * 3] + ny * P[a * 3 + 1] + nz * P[a * 3 + 2]);
    let w = l * 0.5;
    if (imp) w *= imp((P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3);
    addPlane(a, nx, ny, nz, d, w); addPlane(b, nx, ny, nz, d, w); addPlane(c, nx, ny, nz, d, w);
  }
  // Kanten / Rand: Halbkanten sortieren
  const ne0 = nf * 3;
  const ek = new Float64Array(ne0);
  for (let f = 0; f < nf; f++) for (let c = 0; c < 3; c++) {
    const a = F[f * 3 + c], b = F[f * 3 + (c + 1) % 3];
    ek[f * 3 + c] = a < b ? a * nv + b : b * nv + a;
  }
  ek.sort();
  const uniqueEdges = [];
  for (let i = 0; i < ne0;) {
    let j = i + 1;
    while (j < ne0 && ek[j] === ek[i]) j++;
    const key = ek[i], a = Math.floor(key / nv), b = key - a * nv;
    if (j - i === 1) { locked[a] = 1; locked[b] = 1; }
    uniqueEdges.push(a, b);
    i = j;
  }
  if (opts.lock) for (let v = 0; v < nv; v++) if (opts.lock(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])) locked[v] = 1;
  // Heap (Kosten direkt im Heap, Einträge in wachsenden Typ-Arrays)
  let cap = 1 << 16;
  let ha = new Int32Array(cap), hb = new Int32Array(cap), hsa = new Int32Array(cap), hsb = new Int32Array(cap);
  let hx = new Float64Array(cap), hy = new Float64Array(cap), hz = new Float64Array(cap);
  let ne = 0;
  let hcap = 1 << 16, hsize = 0;
  let HC = new Float64Array(hcap), HI = new Int32Array(hcap);
  const grow = () => {
    const c2 = cap * 2;
    const g = (A, T) => { const n = new T(c2); n.set(A); return n; };
    ha = g(ha, Int32Array); hb = g(hb, Int32Array); hsa = g(hsa, Int32Array); hsb = g(hsb, Int32Array);
    hx = g(hx, Float64Array); hy = g(hy, Float64Array); hz = g(hz, Float64Array);
    cap = c2;
  };
  const hpush = (cost, e) => {
    if (hsize >= hcap) { const c2 = hcap * 2; const n1 = new Float64Array(c2); n1.set(HC); HC = n1; const n2 = new Int32Array(c2); n2.set(HI); HI = n2; hcap = c2; }
    let i = hsize++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cost < HC[p]) { HC[i] = HC[p]; HI[i] = HI[p]; i = p; } else break;
    }
    HC[i] = cost; HI[i] = e;
  };
  const hpop = () => {
    const top = HI[0];
    hsize--;
    if (hsize > 0) {
      const c = HC[hsize], e = HI[hsize];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= hsize) break;
        let m = l;
        if (l + 1 < hsize && HC[l + 1] < HC[l]) m = l + 1;
        if (HC[m] < c) { HC[i] = HC[m]; HI[i] = HI[m]; i = m; } else break;
      }
      HC[i] = c; HI[i] = e;
    }
    return top;
  };
  const qv = (q, x, y, z) => Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9];
  const QS = new Float64Array(10);
  const qsum = (a, b) => { for (let i = 0; i < 10; i++) QS[i] = Q[a * 10 + i] + Q[b * 10 + i]; };
  const qsv = (x, y, z) => QS[0] * x * x + 2 * QS[1] * x * y + 2 * QS[2] * x * z + 2 * QS[3] * x + QS[4] * y * y + 2 * QS[5] * y * z + 2 * QS[6] * y + QS[7] * z * z + 2 * QS[8] * z + QS[9];
  const pushEdge = (a, b) => {
    if (locked[a] && locked[b]) return;
    qsum(a, b);
    let x, y, z;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
    if (locked[a]) { x = ax; y = ay; z = az; }
    else if (locked[b]) { x = bx; y = by; z = bz; }
    else {
      // optimaler Punkt
      const a11 = QS[0], a12 = QS[1], a13 = QS[2], a22 = QS[4], a23 = QS[5], a33 = QS[7];
      const det = a11 * (a22 * a33 - a23 * a23) - a12 * (a12 * a33 - a23 * a13) + a13 * (a12 * a23 - a22 * a13);
      const scale = Math.abs(a11) + Math.abs(a22) + Math.abs(a33);
      let ok = false;
      if (Math.abs(det) > 1e-12 * scale * scale * scale && scale > 0) {
        const b1 = -QS[3], b2 = -QS[6], b3 = -QS[8];
        x = (b1 * (a22 * a33 - a23 * a23) - a12 * (b2 * a33 - a23 * b3) + a13 * (b2 * a23 - a22 * b3)) / det;
        y = (a11 * (b2 * a33 - a23 * b3) - b1 * (a12 * a33 - a23 * a13) + a13 * (a12 * b3 - b2 * a13)) / det;
        z = (a11 * (a22 * b3 - b2 * a23) - a12 * (a12 * b3 - b2 * a13) + b1 * (a12 * a23 - a22 * a13)) / det;
        const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
        const el = Math.hypot(ax - bx, ay - by, az - bz);
        ok = Math.hypot(x - mx, y - my, z - mz) < el;
      }
      if (!ok) {
        const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
        const ca = qsv(ax, ay, az), cb = qsv(bx, by, bz), cm = qsv(mx, my, mz);
        if (cm <= ca && cm <= cb) { x = mx; y = my; z = mz; } else if (ca <= cb) { x = ax; y = ay; z = az; } else { x = bx; y = by; z = bz; }
      }
    }
    const cost = Math.max(0, qsv(x, y, z));
    if (ne >= cap) grow();
    const e = ne++;
    ha[e] = a; hb[e] = b; hsa[e] = stamp[a]; hsb[e] = stamp[b]; hx[e] = x; hy[e] = y; hz[e] = z;
    hpush(cost, e);
  };
  for (let i = 0; i < uniqueEdges.length; i += 2) pushEdge(uniqueEdges[i], uniqueEdges[i + 1]);
  let faces = 0;
  for (let f = 0; f < nf; f++) faces++;
  const mark = new Int32Array(nv), mark2 = new Int32Array(nv);
  let markId = 0;
  const np = [0, 0, 0];
  const proj = opts.project;
  let guard = 0;
  while (faces > target && hsize > 0 && guard++ < 5e6) {
    const e = hpop();
    let a = ha[e], b = hb[e];
    if (!vAlive[a] || !vAlive[b] || hsa[e] !== stamp[a] || hsb[e] !== stamp[b]) continue;
    if (locked[a] && locked[b]) continue;
    if (locked[b]) { const t = a; a = b; b = t; }
    let x = hx[e], y = hy[e], z = hz[e];
    // Verbindungsbedingung (gemeinsame Nachbarn = gegenüberliegende Ecken der geteilten Dreiecke)
    markId++;
    for (const f of vf[a]) if (fAlive[f]) for (let c = 0; c < 3; c++) mark[F[f * 3 + c]] = markId;
    let shared = 0, common = 0;
    markId++;
    const mB = markId;
    for (const f of vf[b]) {
      if (!fAlive[f]) continue;
      let hasA = false;
      for (let c = 0; c < 3; c++) if (F[f * 3 + c] === a) hasA = true;
      if (hasA) shared++;
      for (let c = 0; c < 3; c++) {
        const v = F[f * 3 + c];
        if (v === a || v === b || mark2[v] === mB) continue;
        mark2[v] = mB;
        if (mark[v] === mB - 1) common++;
      }
    }
    if (shared === 0 || common > shared) continue;
    // Umklapp-Prüfung
    let bad = false;
    for (let pass = 0; pass < 2 && !bad; pass++) {
      const vtx = pass === 0 ? a : b;
      const L = vf[vtx];
      for (let li = 0; li < L.length; li++) {
        const f = L[li];
        if (!fAlive[f]) continue;
        const f3 = f * 3;
        const i0 = F[f3], i1 = F[f3 + 1], i2 = F[f3 + 2];
        if ((i0 === a || i1 === a || i2 === a) && (i0 === b || i1 === b || i2 === b)) continue;
        const p0 = i0 * 3, p1 = i1 * 3, p2 = i2 * 3;
        const ax0 = P[p0], ay0 = P[p0 + 1], az0 = P[p0 + 2];
        const bx0 = P[p1], by0 = P[p1 + 1], bz0 = P[p1 + 2];
        const cx0 = P[p2], cy0 = P[p2 + 1], cz0 = P[p2 + 2];
        let ux = bx0 - ax0, uy = by0 - ay0, uz = bz0 - az0, wx = cx0 - ax0, wy = cy0 - ay0, wz = cz0 - az0;
        const n1x = uy * wz - uz * wy, n1y = uz * wx - ux * wz, n1z = ux * wy - uy * wx;
        let qx0 = ax0, qy0 = ay0, qz0 = az0, qx1 = bx0, qy1 = by0, qz1 = bz0, qx2 = cx0, qy2 = cy0, qz2 = cz0;
        if (i0 === vtx) { qx0 = x; qy0 = y; qz0 = z; } else if (i1 === vtx) { qx1 = x; qy1 = y; qz1 = z; } else { qx2 = x; qy2 = y; qz2 = z; }
        ux = qx1 - qx0; uy = qy1 - qy0; uz = qz1 - qz0; wx = qx2 - qx0; wy = qy2 - qy0; wz = qz2 - qz0;
        const n2x = uy * wz - uz * wy, n2y = uz * wx - ux * wz, n2z = ux * wy - uy * wx;
        const l1 = Math.sqrt(n1x * n1x + n1y * n1y + n1z * n1z), l2 = Math.sqrt(n2x * n2x + n2y * n2y + n2z * n2z);
        if (l2 < l1 * 0.02 || n1x * n2x + n1y * n2y + n1z * n2z < 0.35 * l1 * l2) { bad = true; break; }
      }
    }
    if (bad) continue;
    // Zusammenlegen b → a
    P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z;
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    for (const f of vf[b]) {
      if (!fAlive[f]) continue;
      let hasA = false;
      for (let c = 0; c < 3; c++) if (F[f * 3 + c] === a) hasA = true;
      if (hasA) { fAlive[f] = 0; faces--; continue; }
      for (let c = 0; c < 3; c++) if (F[f * 3 + c] === b) F[f * 3 + c] = a;
      vf[a].push(f);
    }
    vAlive[b] = 0; vf[b] = [];
    vf[a] = vf[a].filter((f) => fAlive[f]);
    stamp[a]++;
    markId++;
    for (const f of vf[a]) for (let c = 0; c < 3; c++) { const v = F[f * 3 + c]; if (v !== a && mark[v] !== markId) { mark[v] = markId; pushEdge(a, v); } }
  }
  // Verdichten
  if (proj) for (let v = 0; v < nv; v++) if (vAlive[v] && !locked[v]) { np[0] = P[v * 3]; np[1] = P[v * 3 + 1]; np[2] = P[v * 3 + 2]; proj(np); P[v * 3] = np[0]; P[v * 3 + 1] = np[1]; P[v * 3 + 2] = np[2]; }
  const map = new Int32Array(nv).fill(-1);
  const outP = [];
  const outI = [];
  for (let f = 0; f < nf; f++) {
    if (!fAlive[f]) continue;
    for (let c = 0; c < 3; c++) {
      const v = F[f * 3 + c];
      if (map[v] < 0) { map[v] = outP.length / 3; outP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      outI.push(map[v]);
    }
  }
  return { pos: new Float32Array(outP), idx: new Uint32Array(outI) };
}

// ---------- Zuschneiden an einem Skalarfeld (behalten, wo s < 0) ----------
export function clipMesh(pos, idx, sfn, project = null) {
  const nv = pos.length / 3;
  const s = new Float64Array(nv);
  for (let v = 0; v < nv; v++) s[v] = sfn(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  const outP = Array.from(pos);
  const outI = [];
  const emap = new Map();
  const cut = (a, b) => {
    const key = a < b ? a * nv + b : b * nv + a;
    let id = emap.get(key);
    if (id !== undefined) return id;
    const t = s[a] / (s[a] - s[b]);
    const p = [pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t, pos[a * 3 + 1] + (pos[b * 3 + 1] - pos[a * 3 + 1]) * t, pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * t];
    if (project) project(p);
    id = outP.length / 3;
    outP.push(p[0], p[1], p[2]);
    emap.set(key, id);
    return id;
  };
  for (let f = 0; f < idx.length; f += 3) {
    const v = [idx[f], idx[f + 1], idx[f + 2]];
    const ins = v.map((i) => s[i] < 0);
    const n = ins[0] + ins[1] + ins[2];
    if (n === 3) { outI.push(v[0], v[1], v[2]); continue; }
    if (n === 0) continue;
    // so drehen, dass die Sonderecke vorne steht
    let r = 0;
    if (n === 1) r = ins[0] ? 0 : ins[1] ? 1 : 2;
    else r = !ins[0] ? 0 : !ins[1] ? 1 : 2;
    const a = v[r], b = v[(r + 1) % 3], c = v[(r + 2) % 3];
    const ab = cut(a, b), ac = cut(a, c);
    if (n === 1) outI.push(a, ab, ac);
    else { outI.push(ab, b, c, ab, c, ac); }
  }
  // unbenutzte Ecken entfernen
  const used = new Int32Array(outP.length / 3).fill(-1);
  const P2 = [], I2 = [];
  for (const i of outI) { if (used[i] < 0) { used[i] = P2.length / 3; P2.push(outP[i * 3], outP[i * 3 + 1], outP[i * 3 + 2]); } I2.push(used[i]); }
  return { pos: new Float32Array(P2), idx: I2 };
}

// Randschleifen einer offenen Fläche (geordnete Eckenlisten)
export function boundaryLoops(idx, nv) {
  const half = new Map();
  for (let f = 0; f < idx.length; f += 3) for (let c = 0; c < 3; c++) {
    const a = idx[f + c], b = idx[f + (c + 1) % 3];
    half.set(a * nv + b, 1);
  }
  const next = new Map();
  for (const key of half.keys()) {
    const a = Math.floor(key / nv), b = key - a * nv;
    if (!half.has(b * nv + a)) next.set(a, b);
  }
  const loops = [];
  const done = new Set();
  for (const start of next.keys()) {
    if (done.has(start)) continue;
    const loop = [];
    let v = start, guard = 0;
    while (!done.has(v) && guard++ < 100000) { done.add(v); loop.push(v); v = next.get(v); if (v === undefined) break; }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

// Netze zusammenfügen
export function mergeMeshes(list) {
  let nv = 0, ni = 0;
  for (const m of list) { nv += m.pos.length; ni += m.idx.length; }
  const pos = new Float32Array(nv), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const m of list) {
    pos.set(m.pos, ov);
    const base = ov / 3;
    for (let i = 0; i < m.idx.length; i++) idx[oi + i] = m.idx[i] + base;
    ov += m.pos.length; oi += m.idx.length;
  }
  return { pos, idx };
}

// An x = 0 spiegeln (Windungsrichtung umdrehen)
export function mirrorX(m) {
  const pos = Float32Array.from(m.pos);
  for (let i = 0; i < pos.length; i += 3) pos[i] = -pos[i];
  const idx = Uint32Array.from(m.idx);
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  return { pos, idx };
}

// Netz mit Ecken auf die Oberfläche ziehen
export function projectAll(m, shape, iters = 2) {
  const p = [0, 0, 0];
  for (let i = 0; i < m.pos.length; i += 3) {
    p[0] = m.pos[i]; p[1] = m.pos[i + 1]; p[2] = m.pos[i + 2];
    shape.project(p, iters, 0.01);
    m.pos[i] = p[0]; m.pos[i + 1] = p[1]; m.pos[i + 2] = p[2];
  }
  return m;
}
