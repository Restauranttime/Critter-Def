// Kleine Geometrie-Bausteine für Anbauteile (Zähne, Krallen, Hörner, Stoßzähne, Platten, Augen).
// Alle Punkte im Modellraum (x rechts, y oben, z hinten). Rückgabe: {pos:[], nrm:[], idx:[]}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V3 = { sub, add, mul, dot, cross, len, nrm };

export function computeNormals(g) {
  const n = new Float32Array(g.pos.length);
  const P = g.pos, I = g.idx;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const f = cross(u, v);
    for (const k of [a, b, c]) { n[k] += f[0]; n[k + 1] += f[1]; n[k + 2] += f[2]; }
  }
  g.nrm = [];
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; g.nrm.push(n[i] / l, n[i + 1] / l, n[i + 2] / l); }
  return g;
}

// Röhre entlang einer Mittellinie; radii[i] = Radius oder [rx, ry]; Ende spitz wenn Radius 0.
// opts: sides, up (Bezugsrichtung für den Querschnitt), capA (Anfang schließen), capB
export function tube(pts, radii, opts = {}) {
  const sides = opts.sides || 6;
  const g = { pos: [], nrm: [], idx: [] };
  const n = pts.length;
  let prevSide = null;
  for (let i = 0; i < n; i++) {
    const T = nrm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let up = opts.up || [0, 1, 0];
    if (Math.abs(dot(up, T)) > 0.95) up = [0, 0, -1];
    let S = prevSide && !opts.up ? nrm(cross(cross(T, prevSide), T)) : nrm(cross(up, T));
    if (!isFinite(S[0])) S = [1, 0, 0];
    prevSide = S;
    const U = nrm(cross(T, S));
    const r = radii[i];
    const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (opts.twist || 0);
      const ca = Math.cos(a), sa = Math.sin(a);
      g.pos.push(...add(pts[i], add(mul(S, ca * rx), mul(U, sa * ry))));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + (s + 1) % sides, c = a + sides, d = b + sides;
    g.idx.push(a, c, b, b, c, d);
  }
  const cap = (i, flip) => {
    const c = g.pos.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let s = 0; s < sides; s++) { cx += g.pos[(i * sides + s) * 3]; cy += g.pos[(i * sides + s) * 3 + 1]; cz += g.pos[(i * sides + s) * 3 + 2]; }
    g.pos.push(cx / sides, cy / sides, cz / sides);
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s, b = i * sides + (s + 1) % sides;
      if (flip) g.idx.push(c, b, a); else g.idx.push(c, a, b);
    }
  };
  if (opts.capA !== false) cap(0, false);
  if (opts.capB !== false) cap(n - 1, true);
  return computeNormals(g);
}

// gebogener Kegel: Basis, Richtung, Länge, Basisradius, Krümmung (Richtung bend, Stärke curve)
export function hornPts(base, dir, length, segs, bend, curve) {
  const pts = [];
  const D = nrm(dir), Bd = nrm(bend);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(add(base, add(mul(D, t * length), mul(Bd, curve * length * t * t))));
  }
  return pts;
}
export function horn(base, dir, length, r0, opts = {}) {
  const segs = opts.segs || 4;
  const pts = hornPts(base, dir, length, segs, opts.bend || [0, -1, 0], opts.curve || 0);
  const radii = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = r0 * Math.pow(1 - t, opts.pow || 0.9) + (i === segs ? 0 : r0 * 0.02);
    radii.push(opts.flat ? [r * opts.flat, r] : r);
  }
  radii[segs] = 0.0001;
  return tube(pts, radii, { sides: opts.sides || 6, capB: false, up: opts.up });
}

// UV-Kugel (für Augen) mit Pol entlang dir
export function sphere(c, r, dir, wseg = 12, hseg = 8) {
  const g = { pos: [], nrm: [], idx: [] };
  const F = nrm(dir);
  let up = Math.abs(F[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0];
  const S = nrm(cross(up, F)), U = nrm(cross(F, S));
  for (let j = 0; j <= hseg; j++) {
    const th = (j / hseg) * Math.PI;
    for (let i = 0; i <= wseg; i++) {
      const ph = (i / wseg) * Math.PI * 2;
      const l = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
      const w = add(add(mul(S, l[0]), mul(U, l[1])), mul(F, l[2]));
      g.pos.push(c[0] + w[0] * r, c[1] + w[1] * r, c[2] + w[2] * r);
      g.nrm.push(w[0], w[1], w[2]);
    }
  }
  for (let j = 0; j < hseg; j++) for (let i = 0; i < wseg; i++) {
    const a = j * (wseg + 1) + i, b = a + 1, c2 = a + wseg + 1, d = c2 + 1;
    if (j > 0) g.idx.push(a, c2, b);
    if (j < hseg - 1) g.idx.push(b, c2, d);
  }
  return g;
}

// Linsenförmige Platte: Umriss outline(t) → [x, y] (t 0..1, ein Umlauf, y nach oben), Dicke in der Mitte, Ebene mit Normalen side
// origin = Fußpunkt, up = Richtung der Plattenhöhe, fwd = Richtung der Plattenbreite, side = Dickenrichtung
export function plate(origin, up, fwd, side, outline, thick, rings = 4, segs = 16) {
  const g = { pos: [], nrm: [], idx: [] };
  const U = nrm(up), Fw = nrm(fwd), Sd = nrm(side);
  // Mittelpunkt des Umrisses
  let mx = 0, my = 0;
  for (let i = 0; i < segs; i++) { const [x, y] = outline(i / segs); mx += x; my += y; }
  mx /= segs; my /= segs;
  const pt = (x, y, z) => add(origin, add(add(mul(Fw, x), mul(U, y)), mul(Sd, z)));
  for (const sgn of [1, -1]) {
    const base = g.pos.length / 3;
    g.pos.push(...pt(mx, my, thick * sgn));
    for (let r = 1; r <= rings; r++) {
      const f = r / rings;
      for (let i = 0; i < segs; i++) {
        const [x, y] = outline(i / segs);
        const px = mx + (x - mx) * f, py = my + (y - my) * f;
        const z = thick * Math.sqrt(Math.max(0, 1 - f * f)) * sgn + (r === rings ? 0 : 0);
        g.pos.push(...pt(px, py, r === rings ? thick * 0.08 * sgn : z));
      }
    }
    for (let i = 0; i < segs; i++) {
      const a = base + 1 + i, b = base + 1 + (i + 1) % segs;
      if (sgn > 0) g.idx.push(base, a, b); else g.idx.push(base, b, a);
    }
    for (let r = 1; r < rings; r++) for (let i = 0; i < segs; i++) {
      const a = base + 1 + (r - 1) * segs + i, b = base + 1 + (r - 1) * segs + (i + 1) % segs;
      const c = a + segs, d = b + segs;
      if (sgn > 0) g.idx.push(a, c, b, b, c, d); else g.idx.push(a, b, c, b, d, c);
    }
  }
  // Rand schließen
  const n1 = 1 + rings * segs;
  for (let i = 0; i < segs; i++) {
    const a = 1 + (rings - 1) * segs + i, b = 1 + (rings - 1) * segs + (i + 1) % segs;
    const c = n1 + a, d = n1 + b;
    g.idx.push(a, b, c, b, d, c);
  }
  return computeNormals(g);
}

export function mergeGeoms(list) {
  const g = { pos: [], nrm: [], idx: [] };
  for (const p of list) {
    const o = g.pos.length / 3;
    g.pos.push(...p.pos); g.nrm.push(...p.nrm);
    for (const i of p.idx) g.idx.push(i + o);
  }
  return g;
}
