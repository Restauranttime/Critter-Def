// Tierkörper als Abstandsfeld (SDF): weiche Bausteine (Röhren mit Ellipsen-Querschnitt, Ellipsoide),
// glatt verschmolzen. Daraus wird mit „Surface Nets“ ein geschlossenes Netz ohne Nähte erzeugt.
// Koordinaten: Modellraum, x = rechts, y = oben, z = hinten (Tier schaut nach −Z).

const BIG = 1e9;

// Ein Segment: Röhrenstück (type 0) oder Ellipsoid (type 1). Alle Felder immer vorhanden (schnell in V8).
function Seg() {
  this.type = 0; this.shape = 0;
  this.ax = 0; this.ay = 0; this.az = 0; this.bx = 0; this.by = 0; this.bz = 0;
  this.abx = 0; this.aby = 0; this.abz = 0; this.len = 1; this.il2 = 1;
  this.tx = 0; this.ty = 0; this.tz = 0; this.ux = 0; this.uy = 1; this.uz = 0; this.sx = 1; this.sy = 0; this.sz = 0;
  this.rxa = 1; this.rua = 1; this.rda = 1; this.rxb = 1; this.rub = 1; this.rdb = 1; this.capA = 1; this.capB = 1;
  this.s0 = 0; this.s1 = 1; // Bogenlänge (0..1) am Anfang/Ende des Segments innerhalb der Form
  this.minx = 0; this.miny = 0; this.minz = 0; this.maxx = 0; this.maxy = 0; this.maxz = 0;
  this.wa = null; this.wb = null; // Knochengewichte an den Enden [[bone, w], …]
  this.ma = null; this.mb = null; // Materialwerte an den Enden
}

let _t = 0; // Parameter (0..1) des letzten ausgewerteten Segments
function segD(s, px, py, pz) {
  let qx = px - s.ax, qy = py - s.ay, qz = pz - s.az;
  if (s.type === 1) {
    // Ellipsoid (Näherung nach Quilez), oben/unten und vorn/hinten mit eigenen Radien
    const ex = qx * s.sx + qy * s.sy + qz * s.sz;
    const ey = qx * s.ux + qy * s.uy + qz * s.uz;
    const ez = qx * s.tx + qy * s.ty + qz * s.tz;
    const rx = s.rxa, ry = ey > 0 ? s.rua : s.rda, rz = ez > 0 ? s.capA : s.capB;
    const ax = ex / rx, ay = ey / ry, az = ez / rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / rx, by = ay / ry, bz = az / rz;
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    _t = 0.5;
    return k0 * (k0 - 1) / (k1 + 1e-12);
  }
  let t = (qx * s.abx + qy * s.aby + qz * s.abz) * s.il2;
  let rz = 1;
  if (t < 0) { t = 0; rz = s.capA; } else if (t > 1) { t = 1; rz = s.capB; }
  qx -= s.abx * t; qy -= s.aby * t; qz -= s.abz * t;
  const lx = qx * s.sx + qy * s.sy + qz * s.sz;
  const ly = qx * s.ux + qy * s.uy + qz * s.uz;
  const lz = qx * s.tx + qy * s.ty + qz * s.tz;
  const rx = s.rxa + (s.rxb - s.rxa) * t;
  const ry = ly > 0 ? s.rua + (s.rub - s.rua) * t : s.rda + (s.rdb - s.rda) * t;
  const ax = lx / rx, ay = ly / ry, az = lz / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
  const bx = ax / rx, by = ay / ry, bz = az / rz;
  const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  _t = t;
  return k0 * (k0 - 1) / (k1 + 1e-12);
}

function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return (a < b ? a : b) - h * h * k * 0.25;
}

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Catmull-Rom (uniform) für Zahlen/Vektoren
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export class SDFModel {
  constructor() {
    this.shapes = [];   // {id, neg, k, segs:[…], opts}
    this.segs = [];
  }

  // Röhre entlang einer glatten Kurve. nodes: [{p:[x,y,z], rx, ru, rd, up?}], opts: {k, neg, n, cap0, cap1, up, bones, mat, uv, imp, name}
  // bones(s01) → [[bone,w],…]; mat(s01) → {…}; jeweils am Knoten ausgewertet und im Segment linear gemischt.
  sweep(nodes, opts = {}) {
    const n0 = nodes.length;
    const get = (i) => nodes[Math.max(0, Math.min(n0 - 1, i))];
    // dicht abtasten
    const dense = [];
    const sub = 12;
    for (let i = 0; i < n0 - 1; i++) {
      const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
      for (let j = 0; j < sub; j++) {
        const t = j / sub;
        const p = [0, 1, 2].map((k) => cr(a.p[k], b.p[k], c.p[k], d.p[k], t));
        const rr = (key) => {
          const v = cr(a[key], b[key], c[key], d[key], t);
          return Math.max(v, Math.min(b[key], c[key]) * 0.6, 1e-3);
        };
        const up = (b.up || c.up) ? norm3([0, 1, 2].map((k) => (b.up || opts.up || [0, 1, 0])[k] * (1 - t) + (c.up || opts.up || [0, 1, 0])[k] * t)) : (opts.up || [0, 1, 0]);
        dense.push({ p, rx: rr('rx'), ru: rr('ru'), rd: rr('rd'), up });
      }
    }
    const last = nodes[n0 - 1];
    dense.push({ p: last.p.slice(), rx: last.rx, ru: last.ru, rd: last.rd, up: last.up || opts.up || [0, 1, 0] });
    // Bogenlänge
    const L = [0];
    for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i].p[0] - dense[i - 1].p[0], dense[i].p[1] - dense[i - 1].p[1], dense[i].p[2] - dense[i - 1].p[2]));
    const total = L[L.length - 1] || 1e-6;
    // Anzahl der Segmente: nach Länge und Dicke
    let avgR = 0; for (const d of dense) avgR += Math.min(d.rx, d.ru, d.rd); avgR /= dense.length;
    const nSeg = opts.n || Math.max(2, Math.min(64, Math.round(total / Math.max(avgR * 0.55, total / 64))));
    const samp = [];
    let j = 0;
    for (let i = 0; i <= nSeg; i++) {
      const s = (i / nSeg) * total;
      while (j < L.length - 2 && L[j + 1] < s) j++;
      const f = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]);
      const A = dense[j], B = dense[j + 1];
      samp.push({
        p: [0, 1, 2].map((k) => A.p[k] + (B.p[k] - A.p[k]) * f),
        rx: A.rx + (B.rx - A.rx) * f, ru: A.ru + (B.ru - A.ru) * f, rd: A.rd + (B.rd - A.rd) * f,
        up: norm3([0, 1, 2].map((k) => A.up[k] + (B.up[k] - A.up[k]) * f)), s01: s / total,
      });
    }
    const shape = { id: this.shapes.length, neg: !!opts.neg, k: opts.k || 0, segs: [], opts, samples: samp, length: total };
    this.shapes.push(shape);
    for (let i = 0; i < nSeg; i++) {
      const A = samp[i], B = samp[i + 1];
      const s = new Seg();
      s.type = 0; s.shape = shape.id;
      s.ax = A.p[0]; s.ay = A.p[1]; s.az = A.p[2]; s.bx = B.p[0]; s.by = B.p[1]; s.bz = B.p[2];
      s.abx = s.bx - s.ax; s.aby = s.by - s.ay; s.abz = s.bz - s.az;
      s.len = Math.hypot(s.abx, s.aby, s.abz) || 1e-6; s.il2 = 1 / (s.len * s.len);
      const T = [s.abx / s.len, s.aby / s.len, s.abz / s.len];
      let U = norm3([A.up[0] + B.up[0], A.up[1] + B.up[1], A.up[2] + B.up[2]]);
      // U senkrecht zu T machen
      const dd = dot(U, T); U = norm3([U[0] - T[0] * dd, U[1] - T[1] * dd, U[2] - T[2] * dd]);
      if (!isFinite(U[0]) || Math.abs(dot(U, T)) > 0.99) U = Math.abs(T[1]) < 0.9 ? norm3(cross(cross(T, [0, 1, 0]), T)) : norm3(cross(cross(T, [0, 0, -1]), T));
      const S = norm3(cross(U, T));
      s.tx = T[0]; s.ty = T[1]; s.tz = T[2]; s.ux = U[0]; s.uy = U[1]; s.uz = U[2]; s.sx = S[0]; s.sy = S[1]; s.sz = S[2];
      s.rxa = A.rx; s.rua = A.ru; s.rda = A.rd; s.rxb = B.rx; s.rub = B.ru; s.rdb = B.rd;
      const ra = (A.rx + A.ru + A.rd) / 3, rb = (B.rx + B.ru + B.rd) / 3;
      s.capA = i === 0 ? ra * (opts.cap0 ?? 1) : Math.min(A.rx, A.ru, A.rd);
      s.capB = i === nSeg - 1 ? rb * (opts.cap1 ?? 1) : Math.min(B.rx, B.ru, B.rd);
      s.s0 = A.s01; s.s1 = B.s01;
      s.wa = opts.bones ? (typeof opts.bones === 'function' ? opts.bones(A.s01, A.p) : [[opts.bones, 1]]) : null;
      s.wb = opts.bones ? (typeof opts.bones === 'function' ? opts.bones(B.s01, B.p) : [[opts.bones, 1]]) : null;
      s.ma = opts.mat ? (typeof opts.mat === 'function' ? opts.mat(A.s01) : opts.mat) : null;
      s.mb = opts.mat ? (typeof opts.mat === 'function' ? opts.mat(B.s01) : opts.mat) : null;
      const rmax = Math.max(A.rx, A.ru, A.rd, B.rx, B.ru, B.rd, s.capA, s.capB) * 1.05;
      s.minx = Math.min(s.ax, s.bx) - rmax; s.maxx = Math.max(s.ax, s.bx) + rmax;
      s.miny = Math.min(s.ay, s.by) - rmax; s.maxy = Math.max(s.ay, s.by) + rmax;
      s.minz = Math.min(s.az, s.bz) - rmax; s.maxz = Math.max(s.az, s.bz) + rmax;
      shape.segs.push(this.segs.length);
      this.segs.push(s);
    }
    return shape;
  }

  // Ellipsoid: c Mitte, r = [rx, ryOben, ryUnten, rzVorn(−Z), rzHinten(+Z)] oder [rx, ry, rz]; axes optional {x:[...], y:[...]} (z = x × y)
  ell(c, r, opts = {}) {
    const rr = r.length === 3 ? [r[0], r[1], r[1], r[2], r[2]] : r.length === 4 ? [r[0], r[1], r[2], r[3], r[3]] : r;
    let X = [1, 0, 0], Y = [0, 1, 0];
    if (opts.rot) {
      // Drehung (Euler YXZ: yaw, pitch, roll) – pitch > 0 hebt die Vorderseite (−Z)
      const [yaw, pitch, roll] = opts.rot;
      const rotv = (v) => {
        let [x, y, z] = v;
        // roll um Z
        let c1 = Math.cos(roll), s1 = Math.sin(roll);
        [x, y] = [x * c1 - y * s1, x * s1 + y * c1];
        // pitch um X
        c1 = Math.cos(pitch); s1 = Math.sin(pitch);
        [y, z] = [y * c1 - z * s1, y * s1 + z * c1];
        // yaw um Y
        c1 = Math.cos(yaw); s1 = Math.sin(yaw);
        [x, z] = [x * c1 + z * s1, -x * s1 + z * c1];
        return [x, y, z];
      };
      X = rotv(X); Y = rotv(Y);
    } else if (opts.axes) { X = norm3(opts.axes.x); Y = norm3(opts.axes.y); }
    const Z = norm3(cross(X, Y));
    const shape = { id: this.shapes.length, neg: !!opts.neg, k: opts.k || 0, segs: [], opts, center: c };
    this.shapes.push(shape);
    const s = new Seg();
    s.type = 1; s.shape = shape.id;
    s.ax = c[0]; s.ay = c[1]; s.az = c[2];
    s.sx = X[0]; s.sy = X[1]; s.sz = X[2]; s.ux = Y[0]; s.uy = Y[1]; s.uz = Y[2];
    // Z-Achse zeigt nach hinten (+Z): capA = hinten, capB = vorne
    s.tx = Z[0]; s.ty = Z[1]; s.tz = Z[2];
    s.rxa = rr[0]; s.rua = rr[1]; s.rda = rr[2]; s.capB = rr[3]; s.capA = rr[4];
    s.rxb = s.rxa; s.rub = s.rua; s.rdb = s.rda;
    s.wa = s.wb = opts.bones ? (typeof opts.bones === 'function' ? opts.bones(0.5, c) : [[opts.bones, 1]]) : null;
    s.ma = s.mb = opts.mat || null;
    const rmax = Math.max(...rr) * 1.05;
    s.minx = c[0] - rmax; s.maxx = c[0] + rmax; s.miny = c[1] - rmax; s.maxy = c[1] + rmax; s.minz = c[2] - rmax; s.maxz = c[2] + rmax;
    shape.segs.push(this.segs.length);
    this.segs.push(s);
    return shape;
  }

  // Beschleunigungsraster: je Zelle die Segmente in der Nähe (gruppiert nach Form, Abzüge zuletzt)
  prepare(cell, margin) {
    const B = this.bounds();
    const m = margin;
    this.g = { ox: B.min[0] - m, oy: B.min[1] - m, oz: B.min[2] - m, c: cell, m };
    const G = this.g;
    G.nx = Math.ceil((B.max[0] - B.min[0] + 2 * m) / cell) + 1;
    G.ny = Math.ceil((B.max[1] - B.min[1] + 2 * m) / cell) + 1;
    G.nz = Math.ceil((B.max[2] - B.min[2] + 2 * m) / cell) + 1;
    G.lists = new Array(G.nx * G.ny * G.nz);
    const order = [];
    for (const sh of this.shapes) if (!sh.neg) for (const si of sh.segs) order.push(si);
    for (const sh of this.shapes) if (sh.neg) for (const si of sh.segs) order.push(si);
    for (const si of order) {
      const s = this.segs[si], k = this.shapes[s.shape].k + m;
      const i0 = Math.max(0, Math.floor((s.minx - k - G.ox) / cell)), i1 = Math.min(G.nx - 1, Math.floor((s.maxx + k - G.ox) / cell));
      const j0 = Math.max(0, Math.floor((s.miny - k - G.oy) / cell)), j1 = Math.min(G.ny - 1, Math.floor((s.maxy + k - G.oy) / cell));
      const k0 = Math.max(0, Math.floor((s.minz - k - G.oz) / cell)), k1 = Math.min(G.nz - 1, Math.floor((s.maxz + k - G.oz) / cell));
      for (let c = k0; c <= k1; c++) for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) {
        const ci = a + G.nx * (b + G.ny * c);
        (G.lists[ci] || (G.lists[ci] = [])).push(si);
      }
    }
    this._negK = this.shapes.map((sh) => sh.k);
    this._neg = this.shapes.map((sh) => sh.neg);
  }
  _list(x, y, z) {
    const G = this.g;
    const i = Math.floor((x - G.ox) / G.c), j = Math.floor((y - G.oy) / G.c), k = Math.floor((z - G.oz) / G.c);
    if (i < 0 || j < 0 || k < 0 || i >= G.nx || j >= G.ny || k >= G.nz) return undefined;
    return G.lists[i + G.nx * (j + G.ny * k)] || null;
  }

  // Abstand an einem Punkt (alle Formen, mit Hüllkörper-Test)
  dist(x, y, z) {
    if (this.g) {
      const list = this._list(x, y, z);
      if (list === null) return this.g.m;
      if (list !== undefined) {
        let d = BIG, cur = -1, sd = BIG;
        const segs = this.segs, nk = this._negK, ng = this._neg;
        for (let n = 0; n < list.length; n++) {
          const s = segs[list[n]];
          if (s.shape !== cur) {
            if (cur >= 0) d = ng[cur] ? -smin(-d, sd, nk[cur]) : smin(d, sd, nk[cur]);
            cur = s.shape; sd = BIG;
          }
          const v = segD(s, x, y, z);
          if (v < sd) sd = v;
        }
        if (cur >= 0) d = ng[cur] ? -smin(-d, sd, nk[cur]) : smin(d, sd, nk[cur]);
        return d;
      }
    }
    return this.distSlow(x, y, z);
  }

  distSlow(x, y, z) {
    let d = BIG;
    const negs = [];
    for (const sh of this.shapes) {
      let sd = BIG;
      for (const si of sh.segs) {
        const s = this.segs[si];
        const m = sh.k + 0.05;
        if (x < s.minx - m || x > s.maxx + m || y < s.miny - m || y > s.maxy + m || z < s.minz - m || z > s.maxz + m) {
          // weit weg: grobe Abschätzung (Abstand zum Hüllkörper)
          const dx = Math.max(s.minx - x, 0, x - s.maxx), dy = Math.max(s.miny - y, 0, y - s.maxy), dz = Math.max(s.minz - z, 0, z - s.maxz);
          const e = Math.hypot(dx, dy, dz) + 0.01;
          if (e < sd) sd = e;
          continue;
        }
        const v = segD(s, x, y, z);
        if (v < sd) sd = v;
      }
      if (sh.neg) negs.push([sd, sh.k]);
      else d = smin(d, sd, sh.k);
    }
    for (const [sd, k] of negs) d = -smin(-d, sd, k);
    return d;
  }

  gradient(x, y, z, e, out) {
    const dx = this.dist(x + e, y, z) - this.dist(x - e, y, z);
    const dy = this.dist(x, y + e, z) - this.dist(x, y - e, z);
    const dz = this.dist(x, y, z + e) - this.dist(x, y, z - e);
    const l = Math.hypot(dx, dy, dz) || 1;
    out[0] = dx / l; out[1] = dy / l; out[2] = dz / l;
    return out;
  }

  // Formen einzeln auswerten (für Gewichte): liefert für jede Form {d, seg, t}
  shapeDists(x, y, z, out) {
    for (let i = 0; i < this.shapes.length; i++) {
      const o = out[i] || (out[i] = { d: 0, seg: -1, t: 0 });
      o.d = BIG; o.seg = -1; o.t = 0;
    }
    const list = this.g ? this._list(x, y, z) : undefined;
    const it = list || (list === null ? [] : this.segs.map((_, i) => i));
    for (let n = 0; n < it.length; n++) {
      const si = it[n];
      const s = this.segs[si];
      const v = segD(s, x, y, z);
      const o = out[s.shape];
      if (v < o.d) { o.d = v; o.seg = si; o.t = _t; }
    }
    return out;
  }

  bounds() {
    let mn = [BIG, BIG, BIG], mx = [-BIG, -BIG, -BIG];
    for (const sh of this.shapes) {
      if (sh.neg) continue;
      for (const si of sh.segs) {
        const s = this.segs[si];
        mn = [Math.min(mn[0], s.minx), Math.min(mn[1], s.miny), Math.min(mn[2], s.minz)];
        mx = [Math.max(mx[0], s.maxx), Math.max(mx[1], s.maxy), Math.max(mx[2], s.maxz)];
      }
    }
    return { min: mn, max: mx };
  }

  // Strahl von p in Richtung dir bis zur Oberfläche (Sphere Tracing). Gibt Abstand oder −1.
  trace(p, dir, maxT = 20, inside = false) {
    let t = 0;
    for (let i = 0; i < 200 && t < maxT; i++) {
      const d = this.dist(p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t);
      const dd = inside ? -d : d;
      if (dd < 0.0005) return t;
      t += Math.max(dd * 0.8, 0.001);
    }
    return -1;
  }
}

// ---------------------------------------------------------------------------------------------
// Surface Nets: Abstandsfeld → Dreiecksnetz. Nur nahe der Oberfläche wird fein ausgewertet.
// Linse: radiale Verzerrung, die eine Kugel (Mitte c, Weltradius R) m-fach feiner abtastet.
export function makeLens(c, R, m) {
  // g(r_q) = Weltradius; g' = 1/m innen, weicher Übergang auf 1 außen. Tabelle für g und Umkehrung.
  const n = 2048, rmax = R * m * 8;
  const rq = new Float64Array(n + 1), rw = new Float64Array(n + 1);
  const a = R * m * 0.8, b = R * m * 1.25;
  for (let i = 1; i <= n; i++) {
    const r0 = ((i - 1) / n) * rmax, r1 = (i / n) * rmax, rm = (r0 + r1) / 2;
    const t = Math.min(1, Math.max(0, (rm - a) / (b - a)));
    const gp = 1 / m + (1 - 1 / m) * t * t * (3 - 2 * t);
    rq[i] = r1; rw[i] = rw[i - 1] + gp * (r1 - r0);
  }
  const g = (r) => {
    if (r >= rmax) return rw[n] + (r - rmax);
    const f = (r / rmax) * n, i = Math.floor(f), t = f - i;
    return rw[i] + (rw[Math.min(n, i + 1)] - rw[i]) * t;
  };
  const ginv = (w) => {
    if (w >= rw[n]) return rmax + (w - rw[n]);
    let lo = 0, hi = n;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rw[mid] <= w) lo = mid; else hi = mid; }
    const t = (w - rw[lo]) / Math.max(1e-12, rw[hi] - rw[lo]);
    return rq[lo] + (rq[hi] - rq[lo]) * t;
  };
  const fw = (x, y, z, out) => {
    const dx = x - c[0], dy = y - c[1], dz = z - c[2];
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const s = r < 1e-9 ? 1 / m : g(r) / r;
    out[0] = c[0] + dx * s; out[1] = c[1] + dy * s; out[2] = c[2] + dz * s;
    return out;
  };
  const inv = (x, y, z, out) => {
    const dx = x - c[0], dy = y - c[1], dz = z - c[2];
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const s = r < 1e-9 ? m : ginv(r) / r;
    out[0] = c[0] + dx * s; out[1] = c[1] + dy * s; out[2] = c[2] + dz * s;
    return out;
  };
  return { fw, inv };
}

export function polygonize(model, h, lens = null) {
  if (lens) return polygonizeLens(model, h, lens);
  const B = model.bounds();
  const pad = 2.5 * h;
  const ox = B.min[0] - pad, oy = B.min[1] - pad, oz = B.min[2] - pad;
  const C = 4; // grobe Zelle = 4 feine Zellen
  const ncx = Math.ceil((B.max[0] + pad - ox) / (h * C)), ncy = Math.ceil((B.max[1] + pad - oy) / (h * C)), ncz = Math.ceil((B.max[2] + pad - oz) / (h * C));
  const nx = ncx * C + 1, ny = ncy * C + 1, nz = ncz * C + 1;
  const H = h * C;
  const diag = H * Math.sqrt(3);
  // Listen der relevanten Segmente je grober Zelle
  const lists = new Array(ncx * ncy * ncz);
  const shapes = model.shapes, segs = model.segs;
  const order = [];
  for (const sh of shapes) if (!sh.neg) for (const si of sh.segs) order.push(si);
  for (const sh of shapes) if (sh.neg) for (const si of sh.segs) order.push(si);
  for (const si of order) {
    const s = segs[si], sh = shapes[s.shape];
    const m = sh.k + diag * 1.2;
    const i0 = Math.max(0, Math.floor((s.minx - m - ox) / H)), i1 = Math.min(ncx - 1, Math.floor((s.maxx + m - ox) / H));
    const j0 = Math.max(0, Math.floor((s.miny - m - oy) / H)), j1 = Math.min(ncy - 1, Math.floor((s.maxy + m - oy) / H));
    const k0 = Math.max(0, Math.floor((s.minz - m - oz) / H)), k1 = Math.min(ncz - 1, Math.floor((s.maxz + m - oz) / H));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ci = i + ncx * (j + ncy * k);
      (lists[ci] || (lists[ci] = [])).push(si);
    }
  }
  const negK = shapes.map((sh) => sh.k);
  const negFlag = shapes.map((sh) => sh.neg);
  function evalList(list, x, y, z) {
    if (!list) return BIG;
    let d = BIG, cur = -1, sd = BIG;
    for (let n = 0; n < list.length; n++) {
      const s = segs[list[n]];
      if (s.shape !== cur) {
        if (cur >= 0) d = negFlag[cur] ? -smin(-d, sd, negK[cur]) : smin(d, sd, negK[cur]);
        cur = s.shape; sd = BIG;
      }
      const v = segD(s, x, y, z);
      if (v < sd) sd = v;
    }
    if (cur >= 0) d = negFlag[cur] ? -smin(-d, sd, negK[cur]) : smin(d, sd, negK[cur]);
    return d;
  }
  // grobe Werte an den Ecken der groben Zellen
  const gcx = ncx + 1, gcy = ncy + 1;
  const coarse = new Float32Array(gcx * gcy * (ncz + 1));
  for (let k = 0; k <= ncz; k++) for (let j = 0; j <= ncy; j++) for (let i = 0; i <= ncx; i++) {
    const ci = Math.min(i, ncx - 1) + ncx * (Math.min(j, ncy - 1) + ncy * Math.min(k, ncz - 1));
    coarse[i + gcx * (j + gcy * k)] = evalList(lists[ci], ox + i * H, oy + j * H, oz + k * H);
  }
  // feines Feld
  const N = nx * ny * nz;
  const field = new Float32Array(N).fill(BIG);
  const done = new Uint8Array(N);
  const active = new Uint8Array(ncx * ncy * ncz);
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    let mn = BIG, neg = 0, pos = 0;
    for (let c = 0; c < 8; c++) {
      const v = coarse[(i + (c & 1)) + gcx * ((j + ((c >> 1) & 1)) + gcy * (k + (c >> 2)))];
      if (Math.abs(v) < mn) mn = Math.abs(v);
      if (v < 0) neg++; else pos++;
    }
    const ci = i + ncx * (j + ncy * k);
    if (neg && pos || mn < diag * 1.35) active[ci] = 1;
    else if (neg) {
      // ganz innen: Vorzeichen setzen
      for (let c = 0; c <= C; c++) for (let b = 0; b <= C; b++) {
        const base = i * C + nx * ((j * C + b) + ny * (k * C + c));
        for (let a = 0; a <= C; a++) if (!done[base + a]) field[base + a] = -BIG;
      }
    }
  }
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    const ci = i + ncx * (j + ncy * k);
    if (!active[ci]) continue;
    const list = lists[ci];
    for (let c = 0; c <= C; c++) for (let b = 0; b <= C; b++) {
      const gy = j * C + b, gz = k * C + c;
      const base = nx * (gy + ny * gz);
      for (let a = 0; a <= C; a++) {
        const gx = i * C + a, idx = base + gx;
        if (done[idx]) continue;
        done[idx] = 1;
        field[idx] = evalList(list, ox + gx * h, oy + gy * h, oz + gz * h);
      }
    }
  }
  // Ecken je Zelle → Punkt in der Zelle
  const cellIdx = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const pos = [];
  const cellList = [];
  const sx = 1, sy = nx, sz = nx * ny;
  const cornerOff = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cxyz = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const vals = new Float64Array(8);
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    if (!active[i + ncx * (j + ncy * k)]) continue;
    for (let c = 0; c < C; c++) for (let b = 0; b < C; b++) for (let a = 0; a < C; a++) {
      const gx = i * C + a, gy = j * C + b, gz = k * C + c;
      if (gx >= nx - 1 || gy >= ny - 1 || gz >= nz - 1) continue;
      const g0 = gx + nx * (gy + ny * gz);
      let mask = 0;
      for (let q = 0; q < 8; q++) { const v = field[g0 + cornerOff[q]]; vals[q] = v; if (v < 0) mask |= 1 << q; }
      if (mask === 0 || mask === 255) continue;
      let px = 0, py = 0, pz = 0, cnt = 0;
      for (const [e0, e1] of edges) {
        const v0 = vals[e0], v1 = vals[e1];
        if ((v0 < 0) === (v1 < 0)) continue;
        let t = v0 / (v0 - v1);
        if (!isFinite(t) || Math.abs(v0) > 1e8 || Math.abs(v1) > 1e8) t = 0.5;
        const A = cxyz[e0], Bc = cxyz[e1];
        px += A[0] + (Bc[0] - A[0]) * t; py += A[1] + (Bc[1] - A[1]) * t; pz += A[2] + (Bc[2] - A[2]) * t;
        cnt++;
      }
      const ci2 = gx + (nx - 1) * (gy + (ny - 1) * gz);
      cellIdx[ci2] = pos.length / 3;
      pos.push(ox + (gx + px / cnt) * h, oy + (gy + py / cnt) * h, oz + (gz + pz / cnt) * h);
      cellList.push(gx, gy, gz);
    }
  }
  // Vierecke über Kanten mit Vorzeichenwechsel
  const idx = [];
  const cid = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) ? -1 : cellIdx[x + (nx - 1) * (y + (ny - 1) * z)];
  const P = pos;
  function quad(a, b, c, d, flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) { const t = b; b = d; d = t; }
    // kürzere Diagonale
    const d1 = (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2;
    const d2 = (P[b * 3] - P[d * 3]) ** 2 + (P[b * 3 + 1] - P[d * 3 + 1]) ** 2 + (P[b * 3 + 2] - P[d * 3 + 2]) ** 2;
    if (d1 <= d2) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
  }
  for (let n = 0; n < cellList.length; n += 3) {
    const x = cellList[n], y = cellList[n + 1], z = cellList[n + 2];
    const g0 = x + nx * (y + ny * z);
    const v0 = field[g0] < 0;
    // Kante in x-Richtung (Ecke 0 → 1)
    if (v0 !== (field[g0 + sx] < 0) && y > 0 && z > 0) quad(cid(x, y, z), cid(x, y - 1, z), cid(x, y - 1, z - 1), cid(x, y, z - 1), !v0);
    if (v0 !== (field[g0 + sy] < 0) && x > 0 && z > 0) quad(cid(x, y, z), cid(x, y, z - 1), cid(x - 1, y, z - 1), cid(x - 1, y, z), !v0);
    if (v0 !== (field[g0 + sz] < 0) && x > 0 && y > 0) quad(cid(x, y, z), cid(x - 1, y, z), cid(x - 1, y - 1, z), cid(x, y - 1, z), !v0);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

// Ausrichtung prüfen: Dreiecksnormalen sollen nach außen zeigen (Gradient). Dreht bei Bedarf alle um.
export function orientOutward(model, mesh) {
  const P = mesh.positions, I = mesh.indices;
  let good = 0, bad = 0;
  const g = [0, 0, 0];
  const step = Math.max(1, Math.floor(I.length / 3 / 200));
  for (let t = 0; t < I.length / 3; t += step) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const cx = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, cy = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3;
    model.gradient(cx, cy, cz, 0.005, g);
    if (nx * g[0] + ny * g[1] + nz * g[2] > 0) good++; else bad++;
  }
  if (bad > good) for (let t = 0; t < I.length; t += 3) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; }
  return mesh;
}

// Wie polygonize, aber das Raster liegt im verzerrten Raum der Linse (feiner um lens.c).
function polygonizeLens(model, h, L) {
  const lens = makeLens(L.c, L.R, L.m);
  const B = model.bounds();
  const tmp = [0, 0, 0];
  // Grenzen im verzerrten Raum (Kastenoberfläche abtasten)
  const mn = [BIG, BIG, BIG], mx = [-BIG, -BIG, -BIG];
  const S = 8;
  for (let a = 0; a <= S; a++) for (let b = 0; b <= S; b++) for (let f = 0; f < 6; f++) {
    const u = a / S, v = b / S;
    const p = [0, 0, 0];
    const ax = f >> 1, o1 = (ax + 1) % 3, o2 = (ax + 2) % 3;
    p[ax] = f & 1 ? B.max[ax] : B.min[ax];
    p[o1] = B.min[o1] + (B.max[o1] - B.min[o1]) * u;
    p[o2] = B.min[o2] + (B.max[o2] - B.min[o2]) * v;
    lens.inv(p[0], p[1], p[2], tmp);
    for (let k = 0; k < 3; k++) { if (tmp[k] < mn[k]) mn[k] = tmp[k]; if (tmp[k] > mx[k]) mx[k] = tmp[k]; }
  }
  const pad = 2.5 * h;
  const ox = mn[0] - pad, oy = mn[1] - pad, oz = mn[2] - pad;
  const C = 4, H = h * C, diag = H * Math.sqrt(3);
  const ncx = Math.ceil((mx[0] + pad - ox) / H), ncy = Math.ceil((mx[1] + pad - oy) / H), ncz = Math.ceil((mx[2] + pad - oz) / H);
  const nx = ncx * C + 1, ny = ncy * C + 1, nz = ncz * C + 1;
  // Segmentlisten je grober Zelle (Weltbereich der Zelle über ihre Ecken bestimmt)
  const segs = model.segs, shapes = model.shapes;
  const order = [];
  for (const sh of shapes) if (!sh.neg) for (const si of sh.segs) order.push(si);
  for (const sh of shapes) if (sh.neg) for (const si of sh.segs) order.push(si);
  const negK = shapes.map((sh) => sh.k), negFlag = shapes.map((sh) => sh.neg);
  const lists = new Array(ncx * ncy * ncz);
  const wmin = [0, 0, 0], wmax = [0, 0, 0];
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    wmin[0] = wmin[1] = wmin[2] = BIG; wmax[0] = wmax[1] = wmax[2] = -BIG;
    for (let c = 0; c < 9; c++) {
      const fx = c === 8 ? 0.5 : (c & 1), fy = c === 8 ? 0.5 : ((c >> 1) & 1), fz = c === 8 ? 0.5 : (c >> 2);
      lens.fw(ox + (i + fx) * H, oy + (j + fy) * H, oz + (k + fz) * H, tmp);
      for (let q = 0; q < 3; q++) { if (tmp[q] < wmin[q]) wmin[q] = tmp[q]; if (tmp[q] > wmax[q]) wmax[q] = tmp[q]; }
    }
    const ext = Math.max(wmax[0] - wmin[0], wmax[1] - wmin[1], wmax[2] - wmin[2]);
    const list = [];
    for (const si of order) {
      const s = segs[si], m = negK[s.shape] + ext * 1.3;
      if (s.maxx < wmin[0] - m || s.minx > wmax[0] + m || s.maxy < wmin[1] - m || s.miny > wmax[1] + m || s.maxz < wmin[2] - m || s.minz > wmax[2] + m) continue;
      list.push(si);
    }
    if (list.length) lists[i + ncx * (j + ncy * k)] = list;
  }
  const evalList = (list, x, y, z) => {
    if (!list) return BIG;
    lens.fw(x, y, z, tmp);
    const px = tmp[0], py = tmp[1], pz = tmp[2];
    let d = BIG, cur = -1, sd = BIG;
    for (let n = 0; n < list.length; n++) {
      const s = segs[list[n]];
      if (s.shape !== cur) {
        if (cur >= 0) d = negFlag[cur] ? -smin(-d, sd, negK[cur]) : smin(d, sd, negK[cur]);
        cur = s.shape; sd = BIG;
      }
      const v = segD(s, px, py, pz);
      if (v < sd) sd = v;
    }
    if (cur >= 0) d = negFlag[cur] ? -smin(-d, sd, negK[cur]) : smin(d, sd, negK[cur]);
    return d;
  };
  const gcx = ncx + 1, gcy = ncy + 1;
  const coarse = new Float32Array(gcx * gcy * (ncz + 1));
  for (let k = 0; k <= ncz; k++) for (let j = 0; j <= ncy; j++) for (let i = 0; i <= ncx; i++) {
    const ci = Math.min(i, ncx - 1) + ncx * (Math.min(j, ncy - 1) + ncy * Math.min(k, ncz - 1));
    coarse[i + gcx * (j + gcy * k)] = evalList(lists[ci], ox + i * H, oy + j * H, oz + k * H);
  }
  const N = nx * ny * nz;
  const field = new Float32Array(N).fill(BIG);
  const done = new Uint8Array(N);
  const active = new Uint8Array(ncx * ncy * ncz);
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    let m = BIG, neg = 0, pos = 0;
    for (let c = 0; c < 8; c++) {
      const v = coarse[(i + (c & 1)) + gcx * ((j + ((c >> 1) & 1)) + gcy * (k + (c >> 2)))];
      if (Math.abs(v) < m) m = Math.abs(v);
      if (v < 0) neg++; else pos++;
    }
    const ci = i + ncx * (j + ncy * k);
    if (neg && pos || m < diag * 1.35) active[ci] = 1;
    else if (neg) {
      for (let c = 0; c <= C; c++) for (let b = 0; b <= C; b++) {
        const base = i * C + nx * ((j * C + b) + ny * (k * C + c));
        for (let a = 0; a <= C; a++) if (!done[base + a]) field[base + a] = -BIG;
      }
    }
  }
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    if (!active[i + ncx * (j + ncy * k)]) continue;
    const list = lists[i + ncx * (j + ncy * k)];
    for (let c = 0; c <= C; c++) for (let b = 0; b <= C; b++) {
      const gy = j * C + b, gz = k * C + c;
      const base = nx * (gy + ny * gz);
      for (let a = 0; a <= C; a++) {
        const gx = i * C + a, idx = base + gx;
        if (done[idx]) continue;
        done[idx] = 1;
        field[idx] = evalList(list, ox + gx * h, oy + gy * h, oz + gz * h);
      }
    }
  }
  const cellIdx = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const pos = [], cellList = [];
  const sx = 1, sy = nx, sz = nx * ny;
  const cornerOff = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cxyz = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const vals = new Float64Array(8);
  for (let k = 0; k < ncz; k++) for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
    if (!active[i + ncx * (j + ncy * k)]) continue;
    for (let c = 0; c < C; c++) for (let b = 0; b < C; b++) for (let a = 0; a < C; a++) {
      const gx = i * C + a, gy = j * C + b, gz = k * C + c;
      if (gx >= nx - 1 || gy >= ny - 1 || gz >= nz - 1) continue;
      const g0 = gx + nx * (gy + ny * gz);
      let mask = 0;
      for (let q = 0; q < 8; q++) { const v = field[g0 + cornerOff[q]]; vals[q] = v; if (v < 0) mask |= 1 << q; }
      if (mask === 0 || mask === 255) continue;
      let px = 0, py = 0, pz = 0, cnt = 0;
      for (const [e0, e1] of edges) {
        const v0 = vals[e0], v1 = vals[e1];
        if ((v0 < 0) === (v1 < 0)) continue;
        let t = v0 / (v0 - v1);
        if (!isFinite(t) || Math.abs(v0) > 1e8 || Math.abs(v1) > 1e8) t = 0.5;
        const A = cxyz[e0], Bc = cxyz[e1];
        px += A[0] + (Bc[0] - A[0]) * t; py += A[1] + (Bc[1] - A[1]) * t; pz += A[2] + (Bc[2] - A[2]) * t;
        cnt++;
      }
      cellIdx[gx + (nx - 1) * (gy + (ny - 1) * gz)] = pos.length / 3;
      lens.fw(ox + (gx + px / cnt) * h, oy + (gy + py / cnt) * h, oz + (gz + pz / cnt) * h, tmp);
      pos.push(tmp[0], tmp[1], tmp[2]);
      cellList.push(gx, gy, gz);
    }
  }
  const idx = [];
  const cid = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) ? -1 : cellIdx[x + (nx - 1) * (y + (ny - 1) * z)];
  const P = pos;
  function quad(a, b, c, d, flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) { const t = b; b = d; d = t; }
    const d1 = (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2;
    const d2 = (P[b * 3] - P[d * 3]) ** 2 + (P[b * 3 + 1] - P[d * 3 + 1]) ** 2 + (P[b * 3 + 2] - P[d * 3 + 2]) ** 2;
    if (d1 <= d2) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
  }
  for (let n = 0; n < cellList.length; n += 3) {
    const x = cellList[n], y = cellList[n + 1], z = cellList[n + 2];
    const g0 = x + nx * (y + ny * z);
    const v0 = field[g0] < 0;
    if (v0 !== (field[g0 + sx] < 0) && y > 0 && z > 0) quad(cid(x, y, z), cid(x, y - 1, z), cid(x, y - 1, z - 1), cid(x, y, z - 1), !v0);
    if (v0 !== (field[g0 + sy] < 0) && x > 0 && z > 0) quad(cid(x, y, z), cid(x, y, z - 1), cid(x - 1, y, z - 1), cid(x - 1, y, z), !v0);
    if (v0 !== (field[g0 + sz] < 0) && x > 0 && y > 0) quad(cid(x, y, z), cid(x - 1, y, z), cid(x - 1, y - 1, z), cid(x, y - 1, z), !v0);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}
