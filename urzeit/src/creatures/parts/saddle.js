// Sättel: aus der Körperoberfläche der Art abgeleitet (Sitz liegt auf dem Rücken auf, Bauchgurt folgt dem
// Rumpfquerschnitt, Steigbügel hängen seitlich). Brachiosaurus bekommt eine Holzplattform.
// Geometrie je Art einmal erzeugt und geteilt; jedes Tier hängt seinen Sattel an den Reitknochen.
import * as THREE from 'three';

const cache = new Map();
let mats = null;
function getMats() {
  if (!mats) mats = {
    leder: new THREE.MeshStandardMaterial({ color: '#5a3820', roughness: 0.75 }),
    dunkel: new THREE.MeshStandardMaterial({ color: '#2e1d12', roughness: 0.8 }),
    metall: new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.35, metalness: 0.85 }),
    holz: new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.85 }),
  };
  return mats;
}

// Knochen, an dem Sattel und Reitpunkt hängen
export function mountBoneOf(d) {
  if (d.S.mountBone) return d.bones.findIndex((b) => b.name === d.S.mountBone);
  const m = d.info.mount;
  if (!m) return d.axial.pelvis;
  const mp = [m[0], m[1], -m[2]];
  const ip = d.axial.chain.indexOf(d.axial.pelvis);
  let best = d.axial.pelvis, bd = 1e9;
  for (const b of d.axial.chain.slice(ip, ip + 3)) {
    const p = d.bones[b].pos;
    const dd = Math.abs(p[2] - mp[2]);
    if (dd < bd) { bd = dd; best = b; }
  }
  return best;
}

class GB {
  constructor() { this.pos = []; this.nrm = []; this.idx = []; }
  add(g, mtx) {
    const o = this.pos.length / 3;
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mtx);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mtx); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.nrm.push(v.x, v.y, v.z);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(g.index.getX(i) + o);
    else for (let i = 0; i < p.count; i++) this.idx.push(i + o);
    g.dispose();
  }
  box(c, size, rotY = 0, rotX = 0, rotZ = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ)), new THREE.Vector3(1, 1, 1));
    this.add(new THREE.BoxGeometry(size[0], size[1], size[2]), m);
  }
  raw(pos, idx) { const o = this.pos.length / 3; for (const v of pos) this.pos.push(v); for (const i of idx) this.idx.push(i + o); this._rawN = true; }
  geo(off) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    const P = new Float32Array(this.pos); for (let i = 0; i < P.length; i += 3) { P[i] -= off[0]; P[i + 1] -= off[1]; P[i + 2] -= off[2]; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setIndex(this.idx);
    if (this._rawN || this.nrm.length !== this.pos.length) g.computeVertexNormals();
    else g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    return g;
  }
}

function buildGeo(d) {
  const surf = d.surface;
  const axialSet = new Set(d.axial.chain);
  const body = surf.filter((v) => axialSet.has(v.bw[0][0]) || v.pm[1] > d.bbox.max.y * 0.5);
  const M = d.info.mount ? [d.info.mount[0], d.info.mount[1], -d.info.mount[2]] : [0, d.bbox.max.y * 0.8, 0];
  const ext = d.bbox.max.y;
  const top = (x, z, r) => {
    let best = -1e9;
    for (const v of body) if (Math.abs(v.pm[0] - x) < r && Math.abs(v.pm[2] - z) < r && v.pm[1] > best) best = v.pm[1];
    return best > -1e8 ? best : M[1] - 0.05;
  };
  const leder = new GB(), dunkel = new GB(), metall = new GB(), holz = new GB();
  const big = d.S.id === 'brachio';
  const hw = big ? 1.1 : Math.min(0.42, Math.max(0.16, d.halfW * 0.62));
  const hl = big ? 1.35 : Math.min(0.5, Math.max(0.2, hw * 1.25));
  const th = big ? 0.12 : Math.max(0.03, hw * 0.16);
  const sr = Math.max(0.03, Math.min(hw, hl) * 0.25);
  const seatY = top(M[0], M[2], sr);
  const lift = M[1] - seatY; // Abstand Reitpunkt über der Haut
  if (big) {
    // Plattform: Deck, Geländer, Stützen
    const deckY = Math.max(top(0, M[2] - hl * 0.8, sr * 2), top(0, M[2] + hl * 0.8, sr * 2), seatY) + 0.25;
    holz.box([0, deckY, M[2]], [hw * 2, 0.12, hl * 2]);
    for (const sx of [-1, 1]) {
      holz.box([sx * hw, deckY + 0.35, M[2]], [0.08, 0.08, hl * 2]);
      for (const sz of [-1, -0.33, 0.33, 1]) holz.box([sx * hw, deckY + 0.18, M[2] + sz * hl], [0.08, 0.36, 0.08]);
      for (const sz of [-0.7, 0.7]) { const y0 = top(sx * hw * 0.5, M[2] + sz * hl, sr * 2); holz.box([sx * hw * 0.5, (y0 + deckY) / 2, M[2] + sz * hl], [0.14, Math.max(0.1, deckY - y0), 0.14]); }
    }
    holz.box([0, deckY + 0.35, M[2] - hl], [hw * 2, 0.08, 0.08]);
    leder.box([0, deckY + 0.12, M[2] + hl * 0.2], [0.6, 0.12, 0.7]);
  } else {
    // Sitz: Netz über der Rückenoberfläche
    const nx = 8, nz = 8;
    const pos = [], idx = [];
    const grid = [];
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
      const u = i / nx * 2 - 1, w = k / nz * 2 - 1;
      const x = M[0] + u * hw, z = M[2] + w * hl;
      const sy = top(x, z, sr) ;
      // Rand absenken, hinten Hinterzwiesel, vorn Knauf
      const edge = Math.max(Math.abs(u), Math.abs(w));
      const rise = (w > 0.55 ? (w - 0.55) * 2.2 : 0) * th * 1.6 + (w < -0.7 ? (-0.7 - w) * 3 : 0) * th * 1.2;
      grid.push([x, sy + 0.012 + th * (1 - Math.pow(edge, 6)) + rise * (1 - Math.abs(u) * 0.6), z, sy + 0.004]);
    }
    const n = (nx + 1) * (nz + 1);
    for (const g of grid) pos.push(g[0], g[1], g[2]);
    for (const g of grid) pos.push(g[0], g[3], g[2]);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const a = k * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
      idx.push(a, c, b, b, c, e);
      idx.push(n + a, n + b, n + c, n + b, n + e, n + c);
    }
    const border = [];
    for (let i = 0; i < nx; i++) border.push(i);
    for (let k = 0; k < nz; k++) border.push(k * (nx + 1) + nx);
    for (let i = nx; i > 0; i--) border.push(nz * (nx + 1) + i);
    for (let k = nz; k > 0; k--) border.push(k * (nx + 1));
    for (let j = 0; j < border.length; j++) { const a = border[j], b = border[(j + 1) % border.length]; idx.push(a, b, n + a, b, n + b, n + a); }
    leder.raw(pos, idx);
    // Knauf
    dunkel.box([M[0], top(M[0], M[2] - hl * 0.9, sr) + th * 2.2, M[2] - hl * 0.85], [hw * 0.25, th * 2.2, th * 1.6], 0, -0.3);
  }
  // Bauchgurte: Ring um den Rumpf im Querschnitt bei z
  const ring = (z0, wdt) => {
    const band = body.filter((v) => Math.abs(v.pm[2] - z0) < Math.max(0.03, ext * 0.03));
    if (band.length < 12) return;
    let cy = 0; for (const v of band) cy += v.pm[1]; cy /= band.length;
    const N = 20, pts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const dx = Math.sin(a), dy = Math.cos(a);
      let best = null, bs = -1e9;
      for (const v of band) {
        const rx = v.pm[0], ry = v.pm[1] - cy, r = Math.hypot(rx, ry) || 1;
        const s = (rx * dx + ry * dy) / r + r * 1e-3;
        if (s > bs) { bs = s; best = v; }
      }
      const r = Math.hypot(best.pm[0], best.pm[1] - cy);
      pts.push([dx * r * 1.02 + dx * 0.012, cy + dy * r * 1.02 + dy * 0.012, z0]);
    }
    const pos = [], idx = [];
    for (const p of pts) pos.push(p[0], p[1], p[2] - wdt / 2, p[0], p[1], p[2] + wdt / 2);
    for (let i = 0; i < N; i++) { const a = i * 2, b = ((i + 1) % N) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); idx.push(a, a + 1, b, b, a + 1, b + 1); }
    dunkel.raw(pos, idx);
    return pts;
  };
  const strapW = big ? 0.3 : Math.max(0.04, hw * 0.3);
  const pts = ring(M[2], strapW);
  if (big) { ring(M[2] - hl * 0.8, strapW); ring(M[2] + hl * 0.8, strapW); }
  // Steigbügel
  if (!big && pts) {
    for (const s of [1, -1]) {
      const sideP = pts.reduce((b, p) => (p[0] * s > b[0] * s ? p : b), pts[0]);
      const L = Math.max(0.15, Math.min(0.5, (sideP[1] - d.bellyY) * 0.9 + 0.12));
      const x = sideP[0] + s * 0.03, y0 = sideP[1] + 0.02;
      dunkel.box([x, y0 - L / 2, M[2] - hl * 0.15], [0.02, L, strapW * 0.5]);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y0 - L - 0.05, M[2] - hl * 0.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
      metall.add(new THREE.TorusGeometry(0.06, 0.012, 4, 10), m);
      metall.box([x - s * 0.01, sideP[1] - 0.02, M[2] - hl * 0.15], [0.025, 0.05, strapW * 0.8]);
    }
  }
  void lift;
  return { leder, dunkel, metall, holz };
}

export function buildSaddle(d, bones) {
  const key = d.S.id + ':' + (d.boss || '');
  const bi = mountBoneOf(d);
  const off = d.bones[bi].pos;
  if (!cache.has(key)) {
    const parts = buildGeo(d);
    const out = [];
    const ms = getMats();
    for (const k of ['leder', 'dunkel', 'metall', 'holz']) { const g = parts[k].geo(off); if (g) { g.computeBoundingSphere(); out.push([g, ms[k]]); } }
    cache.set(key, out);
  }
  const grp = new THREE.Group();
  grp.name = 'sattel';
  for (const [g, m] of cache.get(key)) {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    grp.add(mesh);
  }
  bones[bi].add(grp);
  return grp;
}
