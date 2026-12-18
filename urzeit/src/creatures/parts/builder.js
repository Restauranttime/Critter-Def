// Baukasten für Tierarten: Skelett, Körper als Abstandsfeld, Anbauteile, Karten (Federn/Haare).
// Eine Art beschreibt sich in „Art-Koordinaten“ [x, y, f]: x rechts, y oben, f vorwärts (Meter).
// build() erzeugt daraus geteilte Geometrien (LOD0/LOD1) mit Knochengewichten und Material-Attributen.
import * as THREE from 'three';
import { SDFModel, polygonize, orientOutward } from './sdf.js';
import { simplify } from './simplify.js';
import * as G from './geom.js';

export const M = (p) => [p[0], p[1], -p[2]];
const { sub, add, mul, dot, cross, len, nrm } = G.V3;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

const DEF_MAT = { c: [1, 1, 1], ker: 0, acc: 0, mouth: 0, d2: 0 };

export class Builder {
  constructor(id, opts = {}) {
    this.id = id;
    this.sdf = new SDFModel();
    this.bones = [];
    this.bmap = {};
    this.parts = [];
    this.cardFns = [];
    this.legs = [];
    this.arms = [];
    this.roles = { spine: [], neck: [], tail: [], extra: {} };
    this.axialDef = null;
    this.mouthDef = null;
    this.breathDef = null;
    this.imp = [];
    this.budget = opts.budget || [12000, 3000];
    this.ratio = opts.ratio || 3.2;
    this.hMax = opts.hMax || 1;
    this.ref = opts.ref || 2;
    this.info = {};
    this.weightFns = [];
  }

  // ---------------- Skelett ----------------
  bone(name, parent, p) {
    const i = this.bones.length;
    this.bones.push({ name, parent: parent == null ? -1 : (typeof parent === 'number' ? parent : this.bmap[parent]), pos: M(p) });
    if (parent != null && (typeof parent === 'number' ? parent : this.bmap[parent]) === undefined) throw new Error('Knochen fehlt: ' + parent);
    this.bmap[name] = i;
    return i;
  }
  bi(name) { if (typeof name === 'number') return name; const i = this.bmap[name]; if (i === undefined) throw new Error('Knochen fehlt: ' + name); return i; }
  bpos(name) { const p = this.bones[this.bi(name)].pos; return [p[0], p[1], -p[2]]; }

  _bones(b) {
    if (b == null) return undefined;
    if (typeof b === 'function') return (s, p) => b(s, [p[0], p[1], -p[2]]).map(([n, w]) => [this.bi(n), w]);
    if (Array.isArray(b)) { const r = b.map(([n, w]) => [this.bi(n), w]); return () => r; }
    return this.bi(b);
  }

  // ---------------- Körperformen ----------------
  // nodes: [{p:[x,y,f], rx, ru, rd, up?}] (oder {x?, y, f, w, u, d})
  sweep(nodes, o = {}) {
    const nn = nodes.map((n) => ({
      p: M(n.p || [n.x || 0, n.y, n.f]),
      rx: n.rx ?? n.w, ru: n.ru ?? n.u, rd: n.rd ?? n.d ?? n.u,
      up: n.up ? M(n.up) : undefined,
    }));
    const opts = { ...o, up: o.up ? M(o.up) : undefined, bones: this._bones(o.bones) };
    if (o.mat && typeof o.mat !== 'function') opts.mat = { ...DEF_MAT, ...o.mat };
    else if (typeof o.mat === 'function') opts.mat = (s) => ({ ...DEF_MAT, ...o.mat(s) });
    return this.sdf.sweep(nn, opts);
  }
  // r: [rx, ry, rz] oder [rx, ryOben, ryUnten, rzVorn, rzHinten]; rot: [yaw, pitch, roll]
  ell(c, r, o = {}) {
    let rr = r;
    if (r.length === 5) rr = [r[0], r[1], r[2], r[3], r[4]];
    const opts = { ...o, bones: this._bones(o.bones) };
    if (o.mat) opts.mat = { ...DEF_MAT, ...o.mat };
    if (o.axes) opts.axes = { x: M(o.axes.x), y: M(o.axes.y) };
    return this.sdf.ell(M(c), rr, opts);
  }
  cut(c, r, o = {}) { return this.ell(c, r, { ...o, neg: true }); }

  // Hauptkörper von der Schwanzspitze bis zum Hinterkopf. chain: Knochen in Reihenfolge (Schwanzspitze → Kopf)
  axial(nodes, o) {
    const sh = this.sweep(nodes, { k: o.k || 0, cap0: o.cap0 ?? 1, cap1: o.cap1 ?? 1, mat: o.mat, n: o.n });
    this.axialDef = { shape: sh, chain: o.chain, pelvis: o.pelvis || 'pelvis', ext: (o.ext || []).map(M), blend: o.blend ?? 0.32 };
    return sh;
  }

  // ---------------- Gliedmaßen ----------------
  // def (rechte Seite, x > 0): name, parent, pts: {hip, knee, ankle, ball, tip}, front, kind, pole,
  // shapes(B, side, m, bones) → zusätzliche Formen (Muskeln, Zehen)
  limb(def, side) {
    const sfx = side > 0 ? 'R' : 'L';
    const m = (p) => [p[0] * side, p[1], p[2]];
    const P = def.pts;
    const b1 = this.bone(def.name + '1' + sfx, def.parent, m(P.hip));
    const b2 = this.bone(def.name + '2' + sfx, b1, m(P.knee));
    const b3 = this.bone(def.name + '3' + sfx, b2, m(P.ankle));
    const b4 = P.ball ? this.bone(def.name + '4' + sfx, b3, m(P.ball)) : -1;
    const bones = [b1, b2, b3, b4];
    def.shapes?.(this, side, m, bones);
    const leg = {
      bones, side, front: !!def.front, kind: def.kind || 'digi', name: def.name + sfx,
      hip: M(m(P.hip)), knee: M(m(P.knee)), ankle: M(m(P.ankle)), ball: P.ball ? M(m(P.ball)) : null,
      tip: P.tip ? M(m(P.tip)) : null, contact: M(m(P.contact || P.ball || P.ankle)),
      pole: M(def.pole ? m(def.pole) : (def.front ? [0, 0, -1] : [0, 0, 1])),
      lift: def.lift ?? 0.18, mtAngle: def.mtAngle, locomotor: def.locomotor !== false,
    };
    if (def.arm) this.arms.push(leg); else this.legs.push(leg);
    return leg;
  }
  limbPair(def) { return [this.limb(def, 1), this.limb(def, -1)]; }

  // ---------------- Anbauteile ----------------
  // geo: {pos, nrm, idx} in Art-Koordinaten wenn o.spec, sonst Modell; bones: Name | [[Name,w]] | 'surface'
  part(geo, o = {}) {
    const g = o.model ? geo : { pos: flipZ(geo.pos), nrm: flipZ(geo.nrm), idx: flipWinding(geo.idx) };
    this.parts.push({ geo: g, bones: o.bones === 'surface' ? 'surface' : this._bones(o.bones), mat: { ...DEF_MAT, ...(o.mat || {}) }, uv: o.uv || 'axial', eye: o.eye || null, lod: o.lod ?? 2, cast: o.cast ?? true });
  }

  // Augenpaar: pos (rechts), r, dir (Blickrichtung rechts), bone; Augenhöhle wird ausgeschnitten
  eyes(def) {
    for (const side of [1, -1]) {
      const m = (p) => [p[0] * side, p[1], p[2]];
      const c = m(def.pos), d = nrm(m(def.dir));
      this.cut(add(c, mul(d, def.r * 0.1)), [def.r * 1.12, def.r * 1.12, def.r * 1.12], { k: def.r * 0.5 });
      if (def.lid !== false) {
        // Lidwulst
        this.ell(add(add(c, mul(d, def.r * 0.25)), [0, def.r * 0.75, 0]), [def.r * 0.95, def.r * 0.35, def.r * 0.8], { k: def.r * 0.7, bones: def.bone, axes: { x: nrm(cross([0, 1, 0], d)), y: [0, 1, 0] } });
      }
      const dm = M(d);
      for (const [lod, ws, hs] of [[0, 14, 10], [1, 8, 5]]) {
        const g = G.sphere(M(c), def.r, dm, ws, hs);
        this.part(g, { model: true, bones: def.bone, mat: { c: [0.9, 0.9, 0.9] }, eye: { c: M(c), f: dm, side }, lod, uv: null });
      }
    }
    this.info.eyePos = def.pos;
  }

  // Zahnreihe: pts (rechte Seite, vorn → hinten) entlang des Kieferrands, dir: Wuchsrichtung, len [vorn, hinten]
  teeth(def) {
    for (const side of [1, -1]) {
      const m = (p) => [p[0] * side, p[1], p[2]];
      const pts = def.pts.map(m);
      for (let i = 0; i < def.n; i++) {
        if (def.skip?.(i, side)) continue;
        const t = def.n === 1 ? 0 : i / (def.n - 1);
        const fi = t * (pts.length - 1);
        const i0 = Math.floor(fi), i1 = Math.min(pts.length - 1, i0 + 1), f = fi - i0;
        const base = [0, 1, 2].map((k) => lerp(pts[i0][k], pts[i1][k], f));
        let L = lerp(def.len[0], def.len[1], t) * (def.vary ? 0.8 + 0.4 * Math.abs(Math.sin(i * 7.3 + side)) : 1);
        if (def.size) L *= def.size(i, t, side);
        const r = L * (def.thick || 0.28);
        const g = G.horn(M(base), M(def.dir), L, r, { segs: 2, sides: 5, bend: M(def.bend || [0, 0, -1]), curve: def.curve ?? 0.25, flat: 0.65, up: M([side, 0, 0]) });
        this.part(g, { model: true, bones: def.bone, mat: { c: def.color || [0.93, 0.88, 0.74], ker: 1 }, lod: 0 });
      }
    }
  }

  // Kralle/Horn an einem Knochen: base, dir, len, r, bend, curve (beidseitig wenn mirror)
  horn(def) {
    const sides = def.mirror === false ? [1] : [1, -1];
    for (const side of sides) {
      const m = (p) => [p[0] * side, p[1], p[2]];
      const bone = typeof def.bone === 'function' ? def.bone(side) : def.bone;
      for (const lod of [0, 1]) {
        if (lod === 1 && def.lod1 === false) continue;
        const g = G.horn(M(m(def.base)), M(m(def.dir)), def.len, def.r, {
          segs: lod ? Math.max(2, Math.ceil((def.segs || 4) / 2)) : (def.segs || 4), sides: lod ? Math.max(4, Math.ceil((def.sides || 7) / 2)) : (def.sides || 7),
          bend: M(m(def.bend || [0, -1, 0])), curve: def.curve || 0, flat: def.flat, pow: def.pow,
        });
        this.part(g, { model: true, bones: bone, mat: { c: def.color || [0.22, 0.2, 0.18], ker: def.ker ?? 1, ...(def.mat || {}) }, lod, uv: def.uv });
      }
    }
  }

  mouth(def) { this.mouthDef = { hinge: M(def.hinge), tip: M(def.tip), head: this.bi(def.head), jaw: this.bi(def.jaw), back: def.back ?? 0.25 }; }
  breath(def) { this.breathDef = { bone: this.bi(def.bone), s0: def.from, s1: def.to, frac: def.frac ?? 0.45 }; }
  important(c, r, w) { this.imp.push({ c: M(c), r, w }); }
  // feineres Netz um den Kopf: Mitte c, Radius R (Meter), Faktor m
  lens(c, R, m = 2.8) { this.lensDef = { c: M(c), R, m }; }
  cards(fn) { this.cardFns.push(fn); }
  weights(fn) { this.weightFns.push(fn); }

  // Oberflächenpunkt: von p in Richtung dir (beide Art-Koordinaten); inside = p liegt im Körper
  surf(p, dir, inside = false, maxT = 10) {
    const pm = M(p), dm = nrm(M(dir));
    const t = this.sdf.trace(pm, dm, maxT, inside);
    if (t < 0) return null;
    const q = add(pm, mul(dm, t));
    return [q[0], q[1], -q[2]];
  }

  // ---------------- Erzeugen ----------------
  _axialPrep() {
    const A = this.axialDef;
    const sm = A.shape.samples;
    const pts = sm.map((s) => ({ p: s.p, up: s.up }));
    for (const e of A.ext) pts.push({ p: e, up: pts[pts.length - 1].up });
    let L = 0;
    pts[0].s = 0;
    for (let i = 1; i < pts.length; i++) { L += len(sub(pts[i].p, pts[i - 1].p)); pts[i].s = L; }
    A.pts = pts; A.total = L; A.bodyLen = A.shape.length;
    // Gelenke auf die Kurve projizieren
    A.js = A.chain.map((n) => this.projectAxial(this.bones[this.bi(n)].pos).s);
    A.jb = A.chain.map((n) => this.bi(n));
    const ip = A.chain.indexOf(A.pelvis);
    A.ip = ip;
    // Gewichte der Segmente des Hauptkörpers
    for (const si of A.shape.segs) {
      const s = this.sdf.segs[si];
      s.wa = this.axialWeights(s.s0 * A.bodyLen);
      s.wb = this.axialWeights(s.s1 * A.bodyLen);
    }
  }
  axialWeights(s) {
    const A = this.axialDef, js = A.js, n = js.length;
    const H = (j) => {
      if (j < 0) return 1; if (j >= n) return 0;
      const gl = j > 0 ? js[j] - js[j - 1] : 1e9, gr = j < n - 1 ? js[j + 1] - js[j] : 1e9;
      const b = Math.max(0.01, A.blend * Math.min(gl, gr));
      return sstep(js[j] - b, js[j] + b, s);
    };
    const out = new Map();
    for (let j = -1; j < n; j++) {
      const w = H(j) - H(j + 1);
      if (w < 1e-4) continue;
      let bone;
      if (j < 0) bone = A.jb[0];
      else if (j >= n - 1) bone = A.jb[n - 1];
      else bone = j + 1 <= A.ip ? A.jb[j + 1] : A.jb[j];
      out.set(bone, (out.get(bone) || 0) + w);
    }
    return [...out.entries()];
  }
  projectAxial(p) {
    const A = this.axialDef, P = A.pts;
    let best = 1e18, bi = 0, bt = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i].p, b = P[i + 1].p;
      const ab = sub(b, a), ap = sub(p, a);
      const t = clamp(dot(ap, ab) / Math.max(1e-12, dot(ab, ab)), 0, 1);
      const d = sub(ap, mul(ab, t));
      const dd = dot(d, d);
      if (dd < best) { best = dd; bi = i; bt = t; }
    }
    const a = P[bi], b = P[bi + 1];
    const T = nrm(sub(b.p, a.p));
    const c = add(a.p, mul(sub(b.p, a.p), bt));
    let U = nrm(add(mul(a.up, 1 - bt), mul(b.up, bt)));
    U = nrm(sub(U, mul(T, dot(U, T))));
    let R = sub(p, c);
    R = sub(R, mul(T, dot(R, T)));
    const rl = len(R);
    const v = rl < 1e-6 ? 0.5 : Math.acos(clamp(dot(R, U) / rl, -1, 1)) / Math.PI;
    const s = lerp(a.s, b.s, bt);
    return { s, u: s / A.total, v, dist: Math.sqrt(best) };
  }

  // Attribute für einen Punkt der Körperoberfläche
  _attrs(p, out) {
    const sdf = this.sdf, nb = this.bones.length;
    const n = sdf.gradient(p[0], p[1], p[2], this.hEps, [0, 0, 0]);
    out.n = n;
    const sd = sdf.shapeDists(p[0], p[1], p[2], this._sd || (this._sd = []));
    let dmin = 1e9;
    for (let i = 0; i < sdf.shapes.length; i++) if (!sdf.shapes[i].neg && sd[i].d < dmin) dmin = sd[i].d;
    const bw = this._bw || (this._bw = new Float64Array(nb));
    bw.fill(0);
    let wsum = 0;
    const mat = { c: [0, 0, 0], ker: 0, acc: 0, mouth: 0, d2: 0 };
    let uvL = 0, uL = 0, vL = 0;
    const ax = this.projectAxial(p);
    for (let i = 0; i < sdf.shapes.length; i++) {
      const sh = sdf.shapes[i];
      const o = sd[i];
      if (o.seg < 0) continue;
      if (sh.neg) {
        if (sh.opts.mouth) { const band = sh.opts.band || 0.02; const f = clamp(1 - Math.abs(o.d) / band, 0, 1); if (f > mat.mouth) mat.mouth = f; }
        continue;
      }
      const sig = Math.max(0.4 * sh.k, this.sigMin) * (sh.opts.sig || 1);
      const dd = o.d - dmin;
      if (dd > sig * 6) continue;
      const w = Math.exp(-dd / sig);
      const s = sdf.segs[o.seg];
      wsum += w;
      if (s.wa) {
        for (const [b, ww] of s.wa) bw[b] += w * ww * (1 - o.t);
        for (const [b, ww] of s.wb) bw[b] += w * ww * o.t;
      }
      const ma = s.ma || DEF_MAT, mb = s.mb || DEF_MAT;
      for (let k = 0; k < 3; k++) mat.c[k] += w * lerp(ma.c[k], mb.c[k], o.t);
      mat.ker += w * lerp(ma.ker, mb.ker, o.t);
      mat.acc += w * lerp(ma.acc, mb.acc, o.t);
      mat.d2 += w * lerp(ma.d2, mb.d2, o.t);
      mat.mouth = Math.max(mat.mouth, lerp(ma.mouth, mb.mouth, o.t));
      if (sh.opts.uv && sh.opts.uv.limb) {
        const L = sh.opts.uv;
        if (L.u == null) L.u = this.projectAxial(L.rootM).u;
        // radial um das Segment
        const T = [s.tx, s.ty, s.tz];
        const c = [s.ax + s.abx * o.t, s.ay + s.aby * o.t, s.az + s.abz * o.t];
        let R = sub(p, c); R = nrm(sub(R, mul(T, dot(R, T))));
        const inward = [-Math.sign(L.rootM[0] || 1), 0, 0];
        const vv = clamp(0.56 + 0.3 * dot(R, inward) + (L.dv || 0), 0.42, 0.95);
        uvL += w; uL += w * (L.u + (L.du || 0) * o.t); vL += w * vv;
      }
    }
    if (wsum <= 0) wsum = 1;
    for (let k = 0; k < 3; k++) mat.c[k] /= wsum;
    mat.ker /= wsum; mat.acc /= wsum; mat.d2 /= wsum;
    // Musterkoordinaten
    const fl = uvL / wsum;
    out.uv = [lerp(ax.u, uvL > 0 ? uL / uvL : ax.u, fl), lerp(ax.v, uvL > 0 ? vL / uvL : ax.v, fl)];
    // Kiefer: Kopf-Gewicht unterhalb der Mundlinie geht an den Unterkiefer
    const Mo = this.mouthDef;
    if (Mo && bw[Mo.head] > 0) {
      const dir = sub(Mo.tip, Mo.hinge);
      const Lm = Math.hypot(dir[1], dir[2]);
      const dy = dir[1] / Lm, dz = dir[2] / Lm;
      const ry = p[1] - Mo.hinge[1], rz = p[2] - Mo.hinge[2];
      const along = (ry * dy + rz * dz) / Lm;
      const s = -ry * dz + rz * dy; // > 0 oberhalb (bei Blick nach −Z)
      const sUp = (dz < 0 ? -1 : 1) * s;
      const band = lerp(0.16 * Lm, 0.012 * Lm, sstep(-0.05, 0.3, along));
      const f = (1 - sstep(-band, band, sUp)) * sstep(-Mo.back, 0.02, along);
      const moved = bw[Mo.head] * f;
      bw[Mo.head] -= moved; bw[Mo.jaw] += moved;
    }
    // Atmung
    const Br = this.breathDef;
    if (Br && ax.s > Br.s0 * this.axialDef.total && ax.s < Br.s1 * this.axialDef.total) {
      const f = Br.frac * Math.sin(Math.PI * (ax.s / this.axialDef.total - Br.s0) / (Br.s1 - Br.s0)) * sstep(0.15, 0.55, ax.v);
      for (let b = 0; b < nb; b++) if (b !== Br.bone && bw[b] > 0) { const mv = bw[b] * f; bw[b] -= mv; bw[Br.bone] += mv; }
    }
    for (const fn of this.weightFns) fn(p, bw, ax);
    out.bw = top4(bw);
    out.mat = mat;
    out.ax = ax;
    return out;
  }

  _ao(p, n) {
    const D = this.aoDist;
    let occ = 0;
    const W = [0.32, 0.26, 0.2, 0.14, 0.08];
    for (let i = 1; i <= 5; i++) {
      const h = (D * i) / 5;
      const d = this.sdf.dist(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h);
      occ += W[i - 1] * clamp((h - d) / h, 0, 1);
    }
    let ao = clamp(1 - 1.35 * occ, 0.2, 1);
    ao *= 1 - 0.16 * Math.max(0, -n[1]);
    return ao;
  }

  build() {
    const t0 = performance.now();
    if (!this.axialDef) throw new Error('Art ohne Hauptkörper');
    this._axialPrep();
    const B = this.sdf.bounds();
    const ext = Math.max(B.max[0] - B.min[0], B.max[1] - B.min[1], B.max[2] - B.min[2]);
    this.ref = ext;
    let maxK = 0; for (const sh of this.sdf.shapes) maxK = Math.max(maxK, sh.k);
    this.aoDist = this.aoDist || ext * 0.035;
    this.sdf.prepare(ext / 40, Math.max(maxK, this.aoDist * 1.2) + ext * 0.02);
    this.sigMin = ext * 0.004;
    // Auflösung bestimmen
    const h0 = ext / 60;
    const m0 = polygonize(this.sdf, h0, this.lensDef);
    const area = (m0.indices.length / 3) * h0 * h0 / 2.1;
    // Anbauteile zählen
    const partTris = [0, 0];
    for (const pt of this.parts) for (const l of [0, 1]) if (pt.lod === 2 || pt.lod === l) partTris[l] += pt.geo.idx.length / 3;
    this._cardEst = this._cardEst || [0, 0];
    const tgt0 = Math.max(2000, this.budget[0] - partTris[0] - this._cardEst[0]);
    const tgt1 = Math.max(600, this.budget[1] - partTris[1] - this._cardEst[1]);
    let h = Math.sqrt(2.1 * area / (this.ratio * tgt0));
    h = Math.min(h, this.hMax);
    this.h = h; this.hEps = h * 0.35;
    const t1 = performance.now();
    const fine = orientOutward(this.sdf, polygonize(this.sdf, h, this.lensDef));
    const t2 = performance.now();
    const impFn = this.imp.length ? (x, y, z) => {
      let w = 1;
      for (const r of this.imp) { const d = Math.hypot(x - r.c[0], y - r.c[1], z - r.c[2]); if (d < r.r) w = Math.max(w, lerp(r.w, 1, d / r.r)); }
      return w;
    } : null;
    const l0 = simplify(fine.positions, fine.indices, tgt0, impFn);
    const l1 = simplify(l0.positions, l0.indices, tgt1, impFn);
    const t3 = performance.now();
    const body0 = this._bodyAttrs(l0, true);
    const body1 = this._bodyAttrs(l1, false);
    const t4 = performance.now();
    const geo0 = this._assemble(body0, 0);
    const geo1 = this._assemble(body1, 1);
    // Karten
    const cards = this._buildCards(body0);
    const t5 = performance.now();
    const stats = {
      ms: Math.round(t5 - t0), poly: Math.round(t2 - t1), simp: Math.round(t3 - t2), attr: Math.round(t4 - t3), cards: Math.round(t5 - t4),
      fine: fine.indices.length / 3, h,
      tris0: geo0.index.count / 3 + (cards ? cards[0].index.count / 3 : 0), tris1: geo1.index.count / 3 + (cards && cards[1] ? cards[1].index.count / 3 : 0),
    };
    // Ruhelage-Inverse der Knochen
    const boneInv = this.bones.map((b) => new THREE.Matrix4().makeTranslation(-b.pos[0], -b.pos[1], -b.pos[2]));
    geo0.computeBoundingBox(); geo0.computeBoundingSphere();
    const bs = geo0.boundingSphere.clone(); bs.radius *= 1.35;
    return {
      id: this.id, geo: [geo0, geo1], cards, bones: this.bones, boneInv, legs: this.legs, arms: this.arms, roles: this.roles,
      axial: { chain: this.axialDef.chain.map((n) => this.bi(n)), pelvis: this.bi(this.axialDef.pelvis) },
      mouth: this.mouthDef, breath: this.breathDef, bbox: geo0.boundingBox.clone(), bsphere: bs, stats, info: this.info,
      surface: body0.surf,
    };
  }

  _bodyAttrs(mesh, keepSurf) {
    const P = mesh.positions, nv = P.length / 3;
    const out = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), sk: new Uint16Array(nv * 4), sw: new Float32Array(nv * 4), col: new Uint8Array(nv * 4), ext: new Uint8Array(nv * 4), uv: new Float32Array(nv * 2), idx: mesh.indices };
    const tmp = {}, g = [0, 0, 0];
    const surf = keepSurf ? [] : null;
    for (let i = 0; i < nv; i++) {
      let p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
      // auf die Oberfläche ziehen
      for (let it = 0; it < 2; it++) {
        const d = this.sdf.dist(p[0], p[1], p[2]);
        if (Math.abs(d) < this.h * 0.02) break;
        this.sdf.gradient(p[0], p[1], p[2], this.hEps, g);
        const st = clamp(d, -this.h * 0.6, this.h * 0.6);
        p = [p[0] - g[0] * st, p[1] - g[1] * st, p[2] - g[2] * st];
      }
      this._attrs(p, tmp);
      const ao = this._ao(p, tmp.n);
      out.pos.set(p, i * 3);
      out.nrm.set(tmp.n, i * 3);
      for (let k = 0; k < 4; k++) { out.sk[i * 4 + k] = tmp.bw[k][0]; out.sw[i * 4 + k] = tmp.bw[k][1]; }
      const m = tmp.mat;
      const warm = 1 - ao;
      const cr = m.c[0] * Math.pow(ao, 0.85) * (1 + 0.1 * warm), cg = m.c[1] * ao, cb = m.c[2] * Math.pow(ao, 1.12) * (1 - 0.08 * warm);
      out.col[i * 4] = to8(cr); out.col[i * 4 + 1] = to8(cg); out.col[i * 4 + 2] = to8(cb); out.col[i * 4 + 3] = to8(m.ker);
      out.ext[i * 4] = to8(m.mouth); out.ext[i * 4 + 1] = 0; out.ext[i * 4 + 2] = to8(m.acc); out.ext[i * 4 + 3] = to8(m.d2);
      out.uv[i * 2] = tmp.uv[0]; out.uv[i * 2 + 1] = tmp.uv[1];
      if (surf) surf.push({ p: [p[0], p[1], -p[2]], n: [tmp.n[0], tmp.n[1], -tmp.n[2]], pm: p, nm: tmp.n.slice(), bw: tmp.bw.map((x) => x.slice()), uv: tmp.uv.slice(), ao, u: tmp.ax.u, v: tmp.ax.v, s: tmp.ax.s, mat: { ...m, c: m.c.slice() } });
    }
    out.surf = surf;
    return out;
  }

  _partAttrs(pt) {
    const g = pt.geo, nv = g.pos.length / 3;
    const out = { pos: new Float32Array(g.pos), nrm: new Float32Array(g.nrm), sk: new Uint16Array(nv * 4), sw: new Float32Array(nv * 4), col: new Uint8Array(nv * 4), ext: new Uint8Array(nv * 4), uv: new Float32Array(nv * 2), idx: g.idx };
    const tmp = {};
    let bwConst = null;
    if (typeof pt.bones === 'number') bwConst = [[pt.bones, 1], [0, 0], [0, 0], [0, 0]];
    for (let i = 0; i < nv; i++) {
      const p = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]];
      let bw = bwConst;
      if (!bw) {
        if (pt.bones === 'surface') { this._attrs(p, tmp); bw = tmp.bw; }
        else {
          const arr = new Float64Array(this.bones.length);
          for (const [b, w] of pt.bones(0, p)) arr[b] += w;
          bw = top4(arr);
        }
      }
      for (let k = 0; k < 4; k++) { out.sk[i * 4 + k] = bw[k][0]; out.sw[i * 4 + k] = bw[k][1]; }
      const m = pt.mat;
      out.col[i * 4] = to8(m.c[0]); out.col[i * 4 + 1] = to8(m.c[1]); out.col[i * 4 + 2] = to8(m.c[2]); out.col[i * 4 + 3] = to8(m.ker);
      out.ext[i * 4] = to8(m.mouth); out.ext[i * 4 + 1] = pt.eye ? 255 : 0; out.ext[i * 4 + 2] = to8(m.acc); out.ext[i * 4 + 3] = to8(m.d2);
      if (pt.eye) {
        const E = pt.eye;
        const e = nrm(sub(p, E.c));
        let up = [0, 1, 0];
        const S = nrm(cross(up, E.f)); const U = nrm(cross(E.f, S));
        out.uv[i * 2] = dot(e, S) * E.side; out.uv[i * 2 + 1] = dot(e, U);
      } else if (Array.isArray(pt.uv)) { out.uv[i * 2] = pt.uv[0]; out.uv[i * 2 + 1] = pt.uv[1]; }
      else { const a = this.projectAxial(p); out.uv[i * 2] = a.u; out.uv[i * 2 + 1] = a.v; }
    }
    return out;
  }

  _assemble(body, lod) {
    const list = [body];
    for (const pt of this.parts) if (pt.lod === 2 || pt.lod === lod) list.push(pt._attr || (pt._attr = this._partAttrs(pt)));
    return toGeometry(list);
  }

  _buildCards(body0) {
    if (!this.cardFns.length) return null;
    const cards = [];
    const S = {
      surf: body0.surf, B: this,
      card: (c) => cards.push(c),
    };
    for (const fn of this.cardFns) fn(S);
    if (!cards.length) return null;
    const make = (lod) => {
      const list = cards.filter((c) => lod === 0 ? c.lod !== 1 : c.lod !== 0 && (c.lod === 1 || c.keep));
      const pos = [], nr = [], uv = [], sk = [], sw = [], col = [], ext = [], body = [], idx = [];
      for (const c of list) {
        const segs = lod ? 1 : (c.segs || 2);
        const base = M(c.base), dir = nrm(M(c.dir)), nn = nrm(M(c.normal));
        let side = c.side ? nrm(M(c.side)) : nrm(cross(nn, dir));
        if (!isFinite(side[0])) side = [1, 0, 0];
        const W = c.width * (lod ? (c.wl || 1.3) : 1), L = c.length;
        const slot = c.slot;
        const sag = c.sag || 0;
        const o = pos.length / 3;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          // Biegung: zur Normalen hin (−sag = vom Körper weg)
          const ctr = add(add(base, mul(dir, L * t)), mul(nn, -sag * L * t * t + (c.lift || 0) * L * t));
          const w = W * (c.taper ? lerp(1, c.taper, t) : 1);
          for (const sgn of [-1, 1]) {
            const q = add(ctr, mul(side, sgn * w * 0.5));
            pos.push(...q);
            const cn = nrm(add(nn, mul(dir, 0.15)));
            nr.push(...cn);
            uv.push(lerp(slot[0], slot[2], sgn < 0 ? 0.02 : 0.98), lerp(slot[1], slot[3], 0.02 + 0.96 * t));
            for (let k = 0; k < 4; k++) { sk.push(c.bw[k][0]); sw.push(c.bw[k][1]); }
            const tint = c.tint || [1, 1, 1];
            const ao = lerp(c.ao ?? 0.75, 1, t);
            col.push(to8(tint[0] * ao), to8(tint[1] * ao), to8(tint[2] * ao), to8(c.solid || 0));
            ext.push(0, 0, to8(c.acc || 0), 0);
            body.push(c.uv[0], c.uv[1]);
          }
        }
        for (let i = 0; i < segs; i++) {
          const a = o + i * 2, b = a + 1, cc = a + 2, d = a + 3;
          idx.push(a, cc, b, b, cc, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sk, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      g.setAttribute('aColor', new THREE.Uint8BufferAttribute(col, 4, true));
      g.setAttribute('aExtra', new THREE.Uint8BufferAttribute(ext, 4, true));
      g.setAttribute('aBody', new THREE.Float32BufferAttribute(body, 2));
      g.setIndex(pos.length / 3 > 65535 ? idx : idx);
      return g;
    };
    const g1 = make(1);
    return [make(0), g1.index.count ? g1 : null];
  }

  // Oberflächengewichte für beliebige Punkte (Modellraum)
  weightsAt(pm) { const t = {}; this._attrs(pm, t); return t; }
}

function to8(v) { return Math.round(clamp(v, 0, 1) * 255); }
function flipZ(a) { const o = a.slice(); for (let i = 2; i < o.length; i += 3) o[i] = -o[i]; return o; }
function flipWinding(idx) { const o = idx.slice(); for (let i = 0; i < o.length; i += 3) { const t = o[i + 1]; o[i + 1] = o[i + 2]; o[i + 2] = t; } return o; }
function top4(bw) {
  const list = [];
  for (let b = 0; b < bw.length; b++) if (bw[b] > 1e-4) list.push([b, bw[b]]);
  list.sort((a, b) => b[1] - a[1]);
  const r = list.slice(0, 4);
  let s = 0; for (const x of r) s += x[1];
  if (s <= 0) return [[0, 1], [0, 0], [0, 0], [0, 0]];
  for (const x of r) x[1] /= s;
  while (r.length < 4) r.push([0, 0]);
  return r;
}

function toGeometry(list) {
  let nv = 0, ni = 0;
  for (const p of list) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), nr = new Float32Array(nv * 3), sk = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
  const col = new Uint8Array(nv * 4), ext = new Uint8Array(nv * 4), uv = new Float32Array(nv * 2);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0, oi = 0;
  for (const p of list) {
    const n = p.pos.length / 3;
    pos.set(p.pos, ov * 3); nr.set(p.nrm, ov * 3); sk.set(p.sk, ov * 4); sw.set(p.sw, ov * 4);
    col.set(p.col, ov * 4); ext.set(p.ext, ov * 4); uv.set(p.uv, ov * 2);
    for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov;
    ov += n; oi += p.idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(sk, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aExtra', new THREE.BufferAttribute(ext, 4, true));
  g.setAttribute('aBody', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
