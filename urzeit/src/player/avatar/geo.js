// Hilfen: aus Rohnetzen (pos/idx) BufferGeometry mit Normalen, Hautgewichten, UV und Farben bauen.
import * as THREE from 'three';
import { skinAttributes, normalsFromShape } from './body.js';
import { decimate } from './sdf.js';

// UV zuweisen, Ecken an der Naht (u springt) verdoppeln. uvFn(x,y,z,out) → out=[u,v]
export function withUV(pos, idx, uvFn, wrap = true) {
  const n = pos.length / 3;
  const uv0 = new Float32Array(n * 2);
  const t = [0, 0];
  for (let i = 0; i < n; i++) { uvFn(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], t); uv0[i * 2] = t[0]; uv0[i * 2 + 1] = t[1]; }
  const outP = Array.from(pos), outUV = Array.from(uv0), src = [];
  for (let i = 0; i < n; i++) src.push(i);
  const dup = new Map();
  const outI = new Uint32Array(idx.length);
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f], b = idx[f + 1], c = idx[f + 2];
    let shift = false;
    if (wrap) {
      const ua = uv0[a * 2], ub = uv0[b * 2], uc = uv0[c * 2];
      shift = Math.max(ua, ub, uc) - Math.min(ua, ub, uc) > 0.5;
    }
    for (let k = 0; k < 3; k++) {
      const v = idx[f + k];
      if (shift && uv0[v * 2] < 0.5) {
        let d = dup.get(v);
        if (d === undefined) {
          d = outP.length / 3;
          outP.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          outUV.push(uv0[v * 2] + 1, uv0[v * 2 + 1]);
          src.push(v);
          dup.set(v, d);
        }
        outI[f + k] = d;
      } else outI[f + k] = v;
    }
  }
  return { pos: new Float32Array(outP), idx: outI, uv: new Float32Array(outUV), src };
}

// Vollständige Haut-Geometrie
export function skinnedGeometry(mesh, shape, skel, P, opts = {}) {
  let pos = mesh.pos, idx = mesh.idx, uv = mesh.uv || null;
  if (opts.uvFn && !uv) { const r = withUV(pos, idx, opts.uvFn, opts.wrap !== false); pos = r.pos; idx = r.idx; uv = r.uv; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const nrm = opts.normals ? opts.normals(pos) : normalsFromShape(pos, opts.normalShape || shape);
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const { si, sw } = opts.weights ? opts.weights(pos) : skinAttributes(pos, shape, skel, P, opts.customWeights);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (opts.colorFn) {
    const col = new Float32Array(pos.length);
    const c = [1, 1, 1];
    for (let i = 0; i < pos.length; i += 3) { c[0] = c[1] = c[2] = 1; opts.colorFn(pos[i], pos[i + 1], pos[i + 2], c); col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  g.setIndex(new THREE.BufferAttribute(idx instanceof Uint32Array ? idx : new Uint32Array(idx), 1));
  return g;
}

// Geometrien mit gleichen Attributen zusammenfügen
export function mergeGeos(list) {
  const names = Object.keys(list[0].attributes);
  const out = new THREE.BufferGeometry();
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  for (const n of names) {
    const a0 = list[0].attributes[n];
    const arr = new a0.array.constructor(nv * a0.itemSize);
    let o = 0;
    for (const g of list) { const a = g.attributes[n]; arr.set(a.array, o); o += a.array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, a0.itemSize, a0.normalized));
  }
  const idx = new Uint32Array(ni);
  let oi = 0, base = 0;
  for (const g of list) { const I = g.index.array; for (let i = 0; i < I.length; i++) idx[oi + i] = I[i] + base; oi += I.length; base += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  // Morph-Ziele (relativ)
  const mnames = Object.keys(list[0].morphAttributes || {});
  for (const mn of mnames) {
    const cnt = list[0].morphAttributes[mn].length;
    out.morphAttributes[mn] = [];
    for (let k = 0; k < cnt; k++) {
      const arr = new Float32Array(nv * 3);
      let o = 0;
      for (const g of list) { const a = g.morphAttributes[mn]?.[k]; if (a) arr.set(a.array, o); o += g.attributes.position.count * 3; }
      out.morphAttributes[mn].push(new THREE.BufferAttribute(arr, 3));
    }
    out.morphTargetsRelative = true;
  }
  return out;
}

// Teilmenge der Dreiecke (für Ich-Sicht-Arme oder verdeckte Körperteile)
export function subsetIndex(geo, keep) {
  const I = geo.index.array, out = [];
  for (let f = 0; f < I.length; f += 3) if (keep(I[f], I[f + 1], I[f + 2], f / 3)) out.push(I[f], I[f + 1], I[f + 2]);
  return new Uint32Array(out);
}

// Vereinfachen einer Haut-Geometrie für LOD (Attribute von der nächsten alten Ecke übernehmen)
export function simplifySkinned(g, target, hasMorph = false) {
  const pos = g.attributes.position.array, idx = g.index.array;
  const d = decimate(pos, idx, target, {});
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  // nächste Ecke suchen (Raster)
  const map = nearestMap(pos, d.pos);
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position') continue;
    const a = g.attributes[name];
    const arr = new a.array.constructor(map.length * a.itemSize);
    for (let i = 0; i < map.length; i++) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.array[map[i] * a.itemSize + k];
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(d.idx, 1));
  if (hasMorph && g.morphAttributes.position) {
    const a = g.morphAttributes.position[0];
    const arr = new Float32Array(map.length * 3);
    for (let i = 0; i < map.length; i++) for (let k = 0; k < 3; k++) arr[i * 3 + k] = a.array[map[i] * 3 + k];
    out.morphAttributes.position = [new THREE.BufferAttribute(arr, 3)];
    out.morphTargetsRelative = true;
  }
  return out;
}
function nearestMap(src, dst) {
  const cell = 0.02;
  const grid = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < src.length / 3; i++) { const k = key(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); }
  const out = new Int32Array(dst.length / 3);
  for (let j = 0; j < dst.length / 3; j++) {
    const x = dst[j * 3], y = dst[j * 3 + 1], z = dst[j * 3 + 2];
    let best = 0, bd = 1e9;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    for (let r = 0; r < 3 && bd === 1e9; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        const l = grid.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
        for (const i of l) { const d = (src[i * 3] - x) ** 2 + (src[i * 3 + 1] - y) ** 2 + (src[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
    }
    out[j] = best;
  }
  return out;
}

