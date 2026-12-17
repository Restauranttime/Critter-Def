// Urzeit – Geometrie-Baukasten: sammelt Flächen nach Material, UVs in Metern, Vertex-Farben (Tönung, Schmutz).
import * as THREE from 'three';
import { N, rng } from './util.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _m3 = new THREE.Matrix3();
// Materialien mit Maserung entlang u: auf Rundkörpern u/v tauschen (Maserung längs)
export const UGRAIN = new Set(['timber', 'pole', 'steel', 'blued']);
const ID = new THREE.Matrix4();

export function col(c) {
  if (c == null) return [1, 1, 1];
  if (Array.isArray(c)) return c;
  const k = new THREE.Color(c); // linear
  return [k.r, k.g, k.b];
}
// Matrix aus Position / Euler / Skalierung
export function M(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], r[3] || 'XYZ'));
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(s[0], s[1], s[2]);
  return m.compose(new THREE.Vector3(p[0], p[1], p[2]), q, sc);
}
export const mul = (...ms) => ms.reduce((a, b) => new THREE.Matrix4().multiplyMatrices(a, b));

export class Geo {
  constructor() {
    this.groups = new Map();
    this.stack = [new THREE.Matrix4()];
    this.grime = null;   // fn(x,y,z) → Faktor 0..1 (lokale Bauteilkoordinaten)
  }
  get M() { return this.stack[this.stack.length - 1]; }
  push(m) { this.stack.push(new THREE.Matrix4().multiplyMatrices(this.M, m)); return this; }
  pop() { this.stack.pop(); return this; }
  g(key) {
    let g = this.groups.get(key);
    if (!g) { g = { p: [], n: [], uv: [], c: [], idx: [] }; this.groups.set(key, g); }
    return g;
  }
  _mat(opt) { return opt && opt.m ? new THREE.Matrix4().multiplyMatrices(this.M, opt.m) : this.M; }
  _vert(g, m, nm, p, n, u, v, tint) {
    if (this._swap) { const t = u; u = v; v = t; }
    _v.set(p[0], p[1], p[2]).applyMatrix4(m);
    _n.set(n[0], n[1], n[2]).applyMatrix3(nm).normalize();
    g.p.push(_v.x, _v.y, _v.z); g.n.push(_n.x, _n.y, _n.z); g.uv.push(u, v);
    let f = this.grime ? this.grime(_v.x, _v.y, _v.z) : 1;
    g.c.push(tint[0] * f, tint[1] * f, tint[2] * f);
    return g.p.length / 3 - 1;
  }

  // Ebenes Vieleck (konvex, gegen den Uhrzeigersinn von außen gesehen). UV: Projektion auf Achsen.
  poly(key, pts, opt = {}) {
    this._swap = false;
    if (opt.warp) pts = pts.map((p) => opt.warp(p[0], p[1], p[2]));
    const g = this.g(key), m = this._mat(opt), nm = _m3.getNormalMatrix(m).clone();
    _a.fromArray(pts[0]); _b.fromArray(pts[1]); _c.fromArray(pts[2]);
    const nrm = new THREE.Vector3().subVectors(_b, _a).cross(new THREE.Vector3().subVectors(_c, _a)).normalize();
    if (opt.normal) nrm.fromArray(opt.normal);
    const [ud, vd] = uvAxes(nrm, opt);
    const tint = col(opt.tint);
    const uo = opt.uo || [0, 0], us = opt.us || 1;
    const base = g.p.length / 3;
    for (const p of pts) {
      _v.fromArray(p);
      this._vert(g, m, nm, p, nrm.toArray(), (_v.dot(ud) + uo[0]) * us, (_v.dot(vd) + uo[1]) * us, tint);
    }
    for (let i = 1; i < pts.length - 1; i++) g.idx.push(base, base + i, base + i + 1);
    return this;
  }
  quad(key, a, b, c, d, opt) { return this.poly(key, [a, b, c, d], opt); }

  // Quader von (x0,y0,z0) bis (x1,y1,z1). opt.skip: Zeichenkette mit 'px nx py ny pz nz' (ausgelassene Seiten)
  box(key, x0, y0, z0, x1, y1, z1, opt = {}) {
    const s = opt.skip || '';
    const P = (x, y, z) => [x, y, z];
    if (!s.includes('pz')) this.poly(key, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], opt);
    if (!s.includes('nz')) this.poly(key, [P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)], opt);
    if (!s.includes('px')) this.poly(key, [P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)], opt);
    if (!s.includes('nx')) this.poly(key, [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], opt);
    if (!s.includes('py')) this.poly(key, [P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)], opt);
    if (!s.includes('ny')) this.poly(key, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], opt);
    return this;
  }
  // Quader über Mittelpunkt + Größe
  cbox(key, cx, cy, cz, sx, sy, sz, opt) { return this.box(key, cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, opt); }

  // Quader mit gefasten Kanten (Fase b)
  bbox(key, x0, y0, z0, x1, y1, z1, b, opt = {}) {
    b = Math.min(b, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2);
    const s = opt.skip || '';
    const X = [x0, x0 + b, x1 - b, x1], Y = [y0, y0 + b, y1 - b, y1], Z = [z0, z0 + b, z1 - b, z1];
    const p = (i, j, k) => [X[i], Y[j], Z[k]];
    // Hauptflächen
    if (!s.includes('pz')) this.poly(key, [p(1, 1, 3), p(2, 1, 3), p(2, 2, 3), p(1, 2, 3)], opt);
    if (!s.includes('nz')) this.poly(key, [p(2, 1, 0), p(1, 1, 0), p(1, 2, 0), p(2, 2, 0)], opt);
    if (!s.includes('px')) this.poly(key, [p(3, 1, 2), p(3, 1, 1), p(3, 2, 1), p(3, 2, 2)], opt);
    if (!s.includes('nx')) this.poly(key, [p(0, 1, 1), p(0, 1, 2), p(0, 2, 2), p(0, 2, 1)], opt);
    if (!s.includes('py')) this.poly(key, [p(1, 3, 2), p(2, 3, 2), p(2, 3, 1), p(1, 3, 1)], opt);
    if (!s.includes('ny')) this.poly(key, [p(1, 0, 1), p(2, 0, 1), p(2, 0, 2), p(1, 0, 2)], opt);
    // Kantenfasen (12)
    const e = (a, b2, c, d) => this.poly(key, [a, b2, c, d], opt);
    // Kanten parallel zu x
    e(p(1, 3, 2), p(1, 2, 3), p(2, 2, 3), p(2, 3, 2)); // oben vorne(+z)
    e(p(2, 3, 1), p(2, 2, 0), p(1, 2, 0), p(1, 3, 1)); // oben hinten
    if (!s.includes('ny')) {
      e(p(1, 1, 3), p(1, 0, 2), p(2, 0, 2), p(2, 1, 3));
      e(p(2, 1, 0), p(2, 0, 1), p(1, 0, 1), p(1, 1, 0));
    }
    // Kanten parallel zu z
    e(p(3, 2, 1), p(2, 3, 1), p(2, 3, 2), p(3, 2, 2)); // oben rechts
    e(p(0, 2, 2), p(1, 3, 2), p(1, 3, 1), p(0, 2, 1)); // oben links
    if (!s.includes('ny')) {
      e(p(2, 0, 1), p(3, 1, 1), p(3, 1, 2), p(2, 0, 2));
      e(p(1, 0, 2), p(0, 1, 2), p(0, 1, 1), p(1, 0, 1));
    }
    // senkrechte Kanten (parallel zu y)
    e(p(2, 1, 3), p(3, 1, 2), p(3, 2, 2), p(2, 2, 3));
    e(p(3, 1, 1), p(2, 1, 0), p(2, 2, 0), p(3, 2, 1));
    e(p(1, 1, 0), p(0, 1, 1), p(0, 2, 1), p(1, 2, 0));
    e(p(0, 1, 2), p(1, 1, 3), p(1, 2, 3), p(0, 2, 2));
    // Ecken (8)
    const t = (a, b2, c) => this.poly(key, [a, b2, c], opt);
    t(p(2, 3, 2), p(2, 2, 3), p(3, 2, 2)); t(p(1, 3, 2), p(0, 2, 2), p(1, 2, 3));
    t(p(2, 3, 1), p(3, 2, 1), p(2, 2, 0)); t(p(1, 3, 1), p(1, 2, 0), p(0, 2, 1));
    if (!s.includes('ny')) {
      t(p(2, 0, 2), p(3, 1, 2), p(2, 1, 3)); t(p(1, 0, 2), p(1, 1, 3), p(0, 1, 2));
      t(p(2, 0, 1), p(2, 1, 0), p(3, 1, 1)); t(p(1, 0, 1), p(0, 1, 1), p(1, 1, 0));
    }
    return this;
  }
  // Vieleck mit gewünschter Normalenrichtung (Reihenfolge wird bei Bedarf umgedreht)
  polyOut(key, pts, want, opt = {}) {
    _a.fromArray(pts[0]); _b.fromArray(pts[1]); _c.fromArray(pts[2]);
    const n = new THREE.Vector3().subVectors(_b, _a).cross(new THREE.Vector3().subVectors(_c, _a));
    if (n.x * want[0] + n.y * want[1] + n.z * want[2] < 0) pts = pts.slice().reverse();
    return this.poly(key, pts, opt);
  }
  cbbox(key, cx, cy, cz, sx, sy, sz, b, opt) { return this.bbox(key, cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, b, opt); }

  // Prisma: 2D-Profil extrudiert entlang einer Achse von a0 bis a1.
  // axis 'x': Punkt [z, y]; axis 'z': Punkt [x, y]; axis 'y': Punkt [x, z]
  prism(key, prof, axis, a0, a1, opt = {}) {
    const to = (pt, a) => axis === 'x' ? [a, pt[1], pt[0]] : axis === 'z' ? [pt[0], pt[1], a] : [pt[0], a, pt[1]];
    const dir = (d0, d1) => axis === 'x' ? [0, d1, d0] : axis === 'z' ? [d0, d1, 0] : [d0, 0, d1];
    const n = prof.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const p0 = prof[i], p1 = prof[(i + 1) % n]; area += p0[0] * p1[1] - p1[0] * p0[1]; }
    const sgn = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const p0 = prof[i], p1 = prof[(i + 1) % n];
      if (opt.skipEdge && opt.skipEdge(i)) continue;
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      this.polyOut(key, [to(p0, a0), to(p1, a0), to(p1, a1), to(p0, a1)], dir(dy * sgn, -dx * sgn), opt);
    }
    if (!opt.noCaps) {
      const v2 = prof.map((p) => new THREE.Vector2(p[0], p[1]));
      const tris = THREE.ShapeUtils.triangulateShape(v2, []);
      const ax = axis === 'x' ? [1, 0, 0] : axis === 'z' ? [0, 0, 1] : [0, 1, 0];
      for (const [i, j, k] of tris) {
        const A = prof[i], B = prof[j], C = prof[k];
        if (!opt.noCap1) this.polyOut(key, [to(A, a1), to(B, a1), to(C, a1)], ax, opt);
        if (!opt.noCap0) this.polyOut(key, [to(A, a0), to(B, a0), to(C, a0)], ax.map((q) => -q), opt);
      }
    }
    return this;
  }

  // Kegelstumpf/Zylinder entlang +Y von y0 bis y0+h. UVs: u = Umfang (m), v = Höhe (m)
  cyl(key, r0, r1, h, seg = 8, opt = {}) {
    this._swap = UGRAIN.has(key) && !opt.noSwap;
    const g = this.g(key), m = this._mat(opt), nm = _m3.getNormalMatrix(m).clone();
    const tint = col(opt.tint), y0 = opt.y0 || 0, uo = opt.uo || [0, 0];
    const rings = opt.rings || 1, ph = opt.phase || 0, wob = opt.wobble || 0, sq = opt.squash || 1;
    const slope = (r0 - r1) / h;
    const base = g.p.length / 3;
    const rr = (r0 + r1) / 2;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, y = y0 + h * t, r = r0 + (r1 - r0) * t;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 + ph;
        const w = wob ? 1 + (N(Math.cos(a) * 20 + 50, y * 30 + Math.sin(a) * 20, 1) - 0.5) * wob : 1;
        const x = Math.cos(a) * r * w, z = Math.sin(a) * r * w * sq;
        const nn = new THREE.Vector3(Math.cos(a), slope, Math.sin(a) / sq).normalize();
        this._vert(g, m, nm, [x, y, z], [nn.x, nn.y, nn.z], (i / seg) * Math.PI * 2 * rr + uo[0], y + uo[1], tint);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + seg + 1;
      g.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const cap = (y, r, up) => {
      const c0 = g.p.length / 3;
      this._vert(g, m, nm, [0, y, 0], [0, up ? 1 : -1, 0], uo[0], uo[1], tint);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 + ph;
        this._vert(g, m, nm, [Math.cos(a) * r, y, Math.sin(a) * r * sq], [0, up ? 1 : -1, 0], Math.cos(a) * r + uo[0], Math.sin(a) * r + uo[1], tint);
      }
      for (let i = 0; i < seg; i++) up ? g.idx.push(c0, c0 + i + 2, c0 + i + 1) : g.idx.push(c0, c0 + i + 1, c0 + i + 2);
    };
    if (opt.capTop) cap(y0 + h, r1, true);
    if (opt.capBot) cap(y0, r0, false);
    return this;
  }
  // Zylinder zwischen zwei Punkten
  cylAB(key, A, B, r0, r1, seg, opt = {}) {
    const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B);
    const d = new THREE.Vector3().subVectors(b, a), L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    if (opt.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), opt.roll));
    const m = new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1));
    return this.cyl(key, r0, r1, L, seg, { ...opt, m: opt.m ? mul(opt.m, m) : m });
  }

  // Drehkörper: prof = [[r, y], ...] von unten nach oben; glatte Normalen
  lathe(key, prof, seg = 12, opt = {}) {
    this._swap = UGRAIN.has(key) && !opt.noSwap;
    const g = this.g(key), m = this._mat(opt), nm = _m3.getNormalMatrix(m).clone();
    const tint = col(opt.tint), uo = opt.uo || [0, 0], sq = opt.squash || 1, a0 = opt.a0 || 0, a1 = opt.a1 ?? Math.PI * 2;
    const n = prof.length, base = g.p.length / 3;
    // Bogenlänge für v
    const sv = [0];
    for (let j = 1; j < n; j++) sv.push(sv[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
    let rmax = 0; for (const p of prof) rmax = Math.max(rmax, p[0]);
    for (let j = 0; j < n; j++) {
      const jp = Math.max(0, j - 1), jn = Math.min(n - 1, j + 1);
      const dr = prof[jn][0] - prof[jp][0], dy = prof[jn][1] - prof[jp][1];
      const nr = dy, ny = -dr; // Außen-Normale in (r, y)
      const ln = Math.hypot(nr, ny) || 1;
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (i / seg) * (a1 - a0), ca = Math.cos(a), sa = Math.sin(a);
        const r = prof[j][0];
        const nn = new THREE.Vector3(ca * nr / ln, ny / ln, sa * nr / ln / sq).normalize();
        this._vert(g, m, nm, [ca * r, prof[j][1], sa * r * sq], [nn.x, nn.y, nn.z], (i / seg) * (a1 - a0) * rmax * (opt.uScale || 1) + uo[0], sv[j] + uo[1], tint);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + seg + 1;
      g.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return this;
  }

  // Rohr entlang Punkten (Array von [x,y,z]) mit Radius je Punkt (Zahl oder [rx, ry] elliptisch). Parallel-Transport.
  tube(key, pts, radii, radial = 8, opt = {}) {
    this._swap = UGRAIN.has(key) && !opt.noSwap;
    const g = this.g(key), m = this._mat(opt), nm = _m3.getNormalMatrix(m).clone();
    const tint = col(opt.tint), n = pts.length, base = g.p.length / 3;
    const P = pts.map((p) => new THREE.Vector3(...p));
    const T = P.map((p, i) => new THREE.Vector3().subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize());
    let nrm = new THREE.Vector3();
    const up = opt.up ? new THREE.Vector3(...opt.up) : (Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0));
    nrm.crossVectors(T[0], up).normalize();
    let len = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        len += P[i].distanceTo(P[i - 1]);
        const q = new THREE.Quaternion().setFromUnitVectors(T[i - 1], T[i]);
        nrm.applyQuaternion(q).normalize();
      }
      const bin = new THREE.Vector3().crossVectors(T[i], nrm).normalize();
      let r = typeof radii === 'function' ? radii(i / (n - 1), i) : Array.isArray(radii) ? radii[i] : radii;
      const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
      const rav = (rx + ry) / 2;
      for (let k = 0; k <= radial; k++) {
        const a = (k / radial) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const off = new THREE.Vector3().addScaledVector(nrm, ca * rx).addScaledVector(bin, sa * ry);
        const nn = new THREE.Vector3().addScaledVector(nrm, ca / (rx || 1e-4)).addScaledVector(bin, sa / (ry || 1e-4)).normalize();
        const p = P[i].clone().add(off);
        this._vert(g, m, nm, [p.x, p.y, p.z], [nn.x, nn.y, nn.z], (k / radial) * Math.PI * 2 * rav * (opt.uScale || 1), len, tint);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < radial; k++) {
      const a = base + i * (radial + 1) + k, b = a + radial + 1;
      g.idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    if (opt.caps) {
      for (const [i, dir] of [[0, -1], [n - 1, 1]]) {
        const c0 = g.p.length / 3, t = T[i].clone().multiplyScalar(dir);
        this._vert(g, m, nm, P[i].toArray(), t.toArray(), 0, 0, tint);
        const ring = base + i * (radial + 1);
        for (let k = 0; k <= radial; k++) {
          const q = g.p.slice((ring + k) * 3, (ring + k) * 3 + 3);
          // Punkte liegen schon transformiert vor → direkt kopieren
          g.p.push(q[0], q[1], q[2]);
          _n.copy(t).applyMatrix3(nm).normalize(); g.n.push(_n.x, _n.y, _n.z);
          g.uv.push(Math.cos(k / radial * 6.283) * 0.02, Math.sin(k / radial * 6.283) * 0.02);
          g.c.push(tint[0], tint[1], tint[2]);
        }
        for (let k = 0; k < radial; k++) dir > 0 ? g.idx.push(c0, c0 + 1 + k, c0 + 2 + k) : g.idx.push(c0, c0 + 2 + k, c0 + 1 + k);
      }
    }
    return this;
  }

  // Fremde BufferGeometry übernehmen (UVs werden mit opt.us skaliert)
  geom(key, geo, opt = {}) {
    this._swap = false;
    const g = this.g(key), m = this._mat(opt), nm = _m3.getNormalMatrix(m).clone();
    const tint = col(opt.tint), us = opt.us || 1;
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const base = g.p.length / 3;
    for (let i = 0; i < pos.count; i++) {
      this._vert(g, m, nm, [pos.getX(i), pos.getY(i), pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)], uv ? uv.getX(i) * us : 0, uv ? uv.getY(i) * us : 0, tint);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) g.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < pos.count; i++) g.idx.push(base + i);
    return this;
  }

  // Unregelmäßiger Stein (Ikosaeder, verschoben, kantig). size [x,y,z], UV über dominante Achse je Dreieck
  rock(key, sx, sy, sz, opt = {}) {
    const seed = opt.seed || 1, R = rng(seed);
    const ico = new THREE.IcosahedronGeometry(1, opt.detail ?? 1).toNonIndexed();
    const pos = ico.attributes.position;
    const amp = opt.amp ?? 0.22;
    const ox = R() * 200, oy = R() * 200;
    const disp = (x, y, z) => {
      const n = N(x * 40 + ox + z * 23, y * 40 + oy + z * 17, 0) * 0.7 + N(x * 90 + oy, z * 90 + ox, 1) * 0.3;
      return 1 + (n - 0.5) * 2 * amp;
    };
    const flatB = opt.flatBottom ?? 0.35;
    const P = [];
    let mn = 1e9, mx = -1e9;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const d = disp(x, y, z);
      x *= d; y *= d; z *= d;
      if (y < -1 + flatB) y = -1 + flatB + (y + 1 - flatB) * 0.2;
      mn = Math.min(mn, y); mx = Math.max(mx, y);
      P.push([x * sx, y, z * sz]);
    }
    for (const p of P) p[1] = (p[1] - mn) / (mx - mn) * sy + (opt.y0 || 0);
    for (let i = 0; i < P.length; i += 3) {
      const A = P[i], B = P[i + 1], C = P[i + 2];
      this.poly(key, [A, B, C], { ...opt, tint: opt.tint, us: opt.us || 1 });
    }
    return this;
  }

  // Freiform-Fläche: fn(u, v) → [x, y, z] für u,v ∈ [0,1]; Normalen über Differenzen. opt.su/opt.sv: UV-Längen (m).
  // opt.back: Dicke → zusätzliche Rückseite (umgekehrt), opt.flip: Vorderseite umdrehen
  surf(key, nu, nv, fn, opt = {}) {
    this._swap = false;
    const g = this.g(key), m = this._mat(opt), nm = _m3.getNormalMatrix(m).clone();
    const tint = col(opt.tint), su = opt.su || 1, sv = opt.sv || 1;
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[Math.min(nv, Math.max(0, j)) * (nu + 1) + Math.min(nu, Math.max(0, i))];
    const nor = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = at(i + 1, j), b = at(i - 1, j), c = at(i, j + 1), d = at(i, j - 1);
      const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      const n = new THREE.Vector3(du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]).normalize();
      if (opt.flip) n.negate();
      nor.push(n);
    }
    const sides = opt.back ? [0, 1] : [0];
    for (const s of sides) {
      const base = g.p.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = j * (nu + 1) + i, p = P[k], n = nor[k];
        const off = s ? -opt.back : 0;
        this._vert(g, m, nm, [p[0] + n.x * off, p[1] + n.y * off, p[2] + n.z * off], s ? [-n.x, -n.y, -n.z] : [n.x, n.y, n.z], (i / nu) * su, (j / nv) * sv, opt.backTint && s ? col(opt.backTint) : tint);
      }
      const flip = !!opt.flip !== !!s;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (!flip) g.idx.push(a, b, c, b, d, c); else g.idx.push(a, c, b, b, c, d);
      }
    }
    return this;
  }

  tris() { let t = 0; for (const g of this.groups.values()) t += g.idx.length / 3; return t; }

  build(order) {
    const keys = order ? order.filter((k) => this.groups.has(k)) : [...this.groups.keys()];
    let nv = 0, ni = 0;
    for (const k of keys) { const g = this.groups.get(k); nv += g.p.length / 3; ni += g.idx.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), cl = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const geo = new THREE.BufferGeometry();
    let vo = 0, io = 0;
    keys.forEach((k, mi) => {
      const g = this.groups.get(k);
      pos.set(g.p, vo * 3); nor.set(g.n, vo * 3); uv.set(g.uv, vo * 2); cl.set(g.c, vo * 3);
      for (let i = 0; i < g.idx.length; i++) idx[io + i] = g.idx[i] + vo;
      geo.addGroup(io, g.idx.length, mi);
      vo += g.p.length / 3; io += g.idx.length;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    geo.userData.keys = keys;
    return geo;
  }
}

// UV-Achsen einer Fläche: opt.u / opt.v (Vektoren) oder opt.grain ('x'|'y'|'z' = Maserung entlang u)
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
function uvAxes(n, opt) {
  if (opt.u && opt.v) return [new THREE.Vector3(...opt.u), new THREE.Vector3(...opt.v)];
  let g = opt.grain ? (typeof opt.grain === 'string' ? AX[opt.grain] : new THREE.Vector3(...opt.grain)) : null;
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (g && Math.abs(n.dot(g)) < 0.75) {
    const u = g.clone().addScaledVector(n, -n.dot(g)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    // v möglichst nach oben (bzw. +z bei Böden) zeigen lassen
    const ref = ay > 0.7 ? AX.z : AX.y;
    if (v.dot(ref) < 0 && Math.abs(v.dot(ref)) > 1e-3) v.negate();
    return [u, v];
  }
  if (ay >= ax && ay >= az) return [AX.x, AX.z];
  if (ax >= az) return [AX.z, AX.y];
  return [AX.x, AX.y];
}

// Mesh aus Geo mit Materialliste (Schlüssel → Material)
export function meshOf(geo, matFn, { cast = true, receive = true } = {}) {
  const mats = geo.userData.keys.map((k) => matFn(k));
  const mesh = new THREE.Mesh(geo, mats.length === 1 ? mats[0] : mats);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  return mesh;
}
