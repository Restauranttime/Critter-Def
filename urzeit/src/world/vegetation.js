// Vegetation und Ressourcen-Knoten (Bäume, Büsche, Steine, Erze, Aufsammelbares) für alle world.nodes.
// API (ARCHITEKTUR.md):
//   const veg = new Vegetation(engine, world);
//   veg.update(dt, camera); veg.setNodeVisible(i, bool); veg.hit(i, strength); veg.fell(i); veg.pick(ray, maxDist) → i | -1
// Aufbau:
//   nah + Schattenbereich: BatchedMesh A (feine/grobe Modelle, wirft Schatten)   → 1 Zeichenaufruf + 1 im Schattenpass
//   mittlere Entfernung:   BatchedMesh B (grobe Modelle, ohne Schattenwurf)        → 1 Zeichenaufruf
//   Ferne:                 Billboards aus gebackenem Atlas                          → 1 Zeichenaufruf
//   Bodenbewuchs:          Gras, Blumen, Farne, Schilf/Seegras auf der GPU          → 4 Zeichenaufrufe
import * as THREE from 'three';
import { NODE, BIOME, isTree, isRock, isPickup } from './gen.js';
import { buildCatalog } from './veg/models.js';
import { createVegMaterials } from './veg/material.js';
import { bakeImpostors, createImpostorMesh } from './veg/impostor.js';
import { GroundCover } from './veg/grass.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const _ax = new THREE.Vector3(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4(), _e = new THREE.Euler();
const hash = (i, k) => { let h = Math.imul(i ^ (k * 0x9E3779B1), 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

export class Vegetation {
  constructor(engine, world) {
    this.engine = engine; this.world = world; this.scene = engine.scene;
    const nd = this.nd = world.nodes;
    if (!world.nodeAlive) world.nodeAlive = new Uint8Array(nd.count).fill(1);
    const renderer = engine.renderer;

    // Modelle und Zuordnung je Knoten
    const cat = buildCatalog();
    this.models = cat.models;
    const n = nd.count;
    this.model = new Int16Array(n);
    this.cover = new Float32Array(n);
    const trees = [];
    for (let i = 0; i < n; i++) {
      const k = nd.kind[i];
      const b = world.biomeAt(nd.x[i], nd.z[i]);
      this.model[i] = cat.pick(k, nd.variant[i], b === BIOME.JUNGLE || b === BIOME.SWAMP);
      const y = nd.y[i];
      let cov = 0;
      if (isRock(k) && k !== NODE.CRYSTAL) {
        if (b === BIOME.SNOW || y > 235) cov = 0.5;
        else if (b === BIOME.VOLCANO) cov = 0.75;
        else if (b === BIOME.FOREST || b === BIOME.JUNGLE || b === BIOME.SWAMP || b === BIOME.TAIGA) cov = 0.25;
      } else if (k === NODE.PINE && y > 200) cov = 0.5;
      this.cover[i] = cov;
      if (isTree(k) && this.model[i] >= 0) trees.push(i);
    }
    this.trees = Int32Array.from(trees);
    this.hidden = new Uint8Array(n);
    this.where = new Uint8Array(n);      // 0 keiner, 1 Stapel A, 2 Stapel B
    this.inst = new Int32Array(n).fill(-1);
    this.geoOf = new Int16Array(n).fill(-1);
    this.seen = new Uint32Array(n);
    this.stamp = 0;
    this.active = [];

    // Materialien und Stapel
    const { mat, depth, uniforms } = createVegMaterials(renderer);
    this.mat = mat; this.vegU = uniforms;
    let vA = 0, iA = 0, vB = 0, iB = 0;
    for (const m of this.models) {
      vA += m.near.attributes.position.count + (m.mid !== m.near ? m.mid.attributes.position.count : 0);
      iA += m.near.index.count + (m.mid !== m.near ? m.mid.index.count : 0);
      vB += m.mid.attributes.position.count; iB += m.mid.index.count;
    }
    const mk = (cap, vc, ic, shadow, name) => {
      const b = new THREE.BatchedMesh(cap, vc, ic, mat);
      b.name = name; b.frustumCulled = false; b.perObjectFrustumCulled = true; b.sortObjects = shadow;
      b.castShadow = shadow; b.receiveShadow = true;
      if (shadow) b.customDepthMaterial = depth;
      this.scene.add(b);
      return b;
    };
    this.A = mk(3500, vA, iA, true, 'land-pflanzen-nah');
    this.B = mk(6000, vB, iB, false, 'land-pflanzen-mittel');
    this.gA = this.models.map((m) => { const near = this.A.addGeometry(m.near); return { near, mid: m.mid !== m.near ? this.A.addGeometry(m.mid) : near }; });
    this.gB = this.models.map((m) => this.B.addGeometry(m.mid));
    this.batches = [null, this.A, this.B];

    // Ferne Bäume
    const treeModels = [];
    this.impCell = new Int16Array(this.models.length).fill(-1);
    this.models.forEach((m, k) => { if (m.tree) { this.impCell[k] = treeModels.length; treeModels.push(m); } });
    this.bake = bakeImpostors(renderer, treeModels);
    this.imp = createImpostorMesh(this.bake, Math.min(this.trees.length + 16, 24000));
    this.scene.add(this.imp.mesh);
    this.impLast = null;

    // Bodenbewuchs
    this.cover3 = new GroundCover(engine, world);

    // Treffer-Teilchen
    this._initParticles();

    this.hits = new Map();   // i → { t, s, dx, dz }
    this.fells = new Map();  // i → { t, ax, az }
    this.last = null;
    this.dirty = true;
    this.timer = 0;
    this._applyQuality(engine.q || {});
    (engine.onQuality ||= []).push((q) => { this._applyQuality(q || engine.q || {}); });
  }

  _applyQuality(q) {
    const sh = q.shadow || 2048;
    const view = q.view || 2200;
    const lvl = sh >= 4096 ? 2 : sh >= 2048 ? 1 : 0;
    this.R = {
      near: [36, 48, 58][lvl],
      shadow: [62, 90, 125][lvl],
      mid: [170, 220, 270][lvl],
      small: [55, 75, 95][lvl],
      pickup: [40, 52, 65][lvl],
      view: view * 0.92,
    };
    // weicher Übergang (Rasterüberblendung) zwischen 3D-Bäumen und Billboards
    this.imp.uniforms.uImpMin.value = this.R.mid - 18; this.imp.uniforms.uImpMax.value = this.R.mid;
    this.vegU.uFadeR.value.set(this.R.mid - 18, this.R.mid);
    this.cover3.setDensity(q.grass ?? 1);
    this.dirty = true; this.impLast = null;
  }

  _visible(i) { return this.world.nodeAlive[i] && !this.hidden[i] && this.model[i] >= 0; }

  _matrix(i, out) {
    const nd = this.nd, s = nd.scale[i];
    _q.setFromAxisAngle(_ax.set(0, 1, 0), nd.rot[i]);
    return out.compose(_p.set(nd.x[i], nd.y[i], nd.z[i]), _q, _s.set(s, s, s));
  }

  _color(i) {
    const k = this.nd.kind[i];
    const h1 = hash(i, 1), h2 = hash(i, 2), h3 = hash(i, 3);
    if (isTree(k) || k === NODE.BERRY_BUSH || k === NODE.FIBER_PLANT) _c.setRGB(0.9 + 0.2 * h1, 0.92 + 0.16 * h2, 0.86 + 0.24 * h3);
    else { const g = 0.85 + 0.25 * h1; _c.setRGB(g, g * (0.97 + 0.06 * h2), g * (0.95 + 0.08 * h3)); }
    return _c;
  }

  _add(i, which, geoModel) {
    const b = this.batches[which];
    const m = this.model[i];
    const geo = which === 1 ? (geoModel ? this.gA[m].near : this.gA[m].mid) : this.gB[m];
    let id;
    try { id = b.addInstance(geo); } catch (e) { return false; }
    b.setMatrixAt(id, this._matrix(i, _m));
    b.setColorAt(id, this._color(i));
    b._colorsTexture.image.data[id * 4 + 3] = this.cover[i];
    this.where[i] = which; this.inst[i] = id; this.geoOf[i] = geo;
    return true;
  }

  _remove(i) {
    const w = this.where[i];
    if (!w) return;
    this.batches[w].deleteInstance(this.inst[i]);
    this.where[i] = 0; this.inst[i] = -1; this.geoOf[i] = -1;
  }

  _rebuild(cx, cz) {
    const R = this.R, nd = this.nd;
    const st = ++this.stamp;
    const next = [];
    const nearR2 = R.near * R.near, shR2 = R.shadow * R.shadow, smallR2 = R.small * R.small, pickR2 = R.pickup * R.pickup;
    this.world.forNodesNear(cx, cz, R.mid, (i, d2) => {
      if (!this._visible(i) && !this.fells.has(i)) return;
      const k = nd.kind[i];
      const M = this.models[this.model[i]];
      if (!M) return;
      if (M.small && d2 > (isPickup(k) ? pickR2 : smallR2)) return;
      if (!M.tree && !M.small && d2 > R.mid * R.mid * 0.6) return; // Steine nicht ganz so weit
      const which = d2 < shR2 ? 1 : 2;
      const nearGeo = d2 < nearR2 || this.fells.has(i);
      const geo = which === 1 ? (nearGeo ? this.gA[this.model[i]].near : this.gA[this.model[i]].mid) : this.gB[this.model[i]];
      if (this.where[i] !== which) { this._remove(i); if (!this._add(i, which, nearGeo)) return; }
      else if (this.geoOf[i] !== geo) { this.batches[which].setGeometryIdAt(this.inst[i], geo); this.geoOf[i] = geo; }
      this.seen[i] = st;
      next.push(i);
    });
    for (const i of this.fells.keys()) if (this.seen[i] !== st && this.where[i]) { this.seen[i] = st; next.push(i); }
    for (const i of this.active) if (this.seen[i] !== st) this._remove(i);
    this.active = next;
    if (this.A._colorsTexture) this.A._colorsTexture.needsUpdate = true;
    if (this.B._colorsTexture) this.B._colorsTexture.needsUpdate = true;
  }

  _rebuildImpostors(cx, cz) {
    const nd = this.nd, R = this.R, imp = this.imp;
    const P = imp.aPos.array, C = imp.aCell.array;
    const r0 = Math.max(0, R.mid - 40), r02 = r0 * r0, r12 = R.view * R.view;
    let c = 0;
    for (const i of this.trees) {
      if (!this._visible(i)) continue;
      const dx = nd.x[i] - cx, dz = nd.z[i] - cz, d2 = dx * dx + dz * dz;
      if (d2 < r02 || d2 > r12) continue;
      if (c >= imp.capacity) break;
      const cell = this.bake.cells[this.impCell[this.model[i]]];
      const s = nd.scale[i];
      P[c * 4] = nd.x[i]; P[c * 4 + 1] = nd.y[i] + cell.yOff * s; P[c * 4 + 2] = nd.z[i]; P[c * 4 + 3] = cell.size * s;
      C[c * 2] = this.impCell[this.model[i]]; C[c * 2 + 1] = nd.rot[i] > Math.PI ? 1 : 0;
      c++;
    }
    imp.mesh.geometry.instanceCount = c;
    imp.aPos.needsUpdate = true; imp.aCell.needsUpdate = true;
    imp.aPos.clearUpdateRanges(); imp.aPos.addUpdateRange(0, c * 4);
    imp.aCell.clearUpdateRanges(); imp.aCell.addUpdateRange(0, c * 2);
    this.impLast = { x: cx, z: cz };
  }

  update(dt, camera) {
    dt = Math.min(dt || 0.016, 0.1);
    const p = camera.position;
    this.timer += dt;
    if (this.dirty || !this.last || Math.hypot(p.x - this.last.x, p.z - this.last.z) > 4 || this.timer > 1.5) {
      this.dirty = false; this.timer = 0;
      this._rebuild(p.x, p.z);
      this.last = { x: p.x, z: p.z };
    }
    if (!this.impLast || Math.hypot(p.x - this.impLast.x, p.z - this.impLast.z) > 30) this._rebuildImpostors(p.x, p.z);
    this._animate(dt, camera);
    this._updateParticles(dt);
    this.cover3.update(camera);
  }

  // ------------------------------------------------------------------ Wackeln / Fällen
  _animate(dt, camera) {
    const nd = this.nd;
    for (const [i, h] of this.hits) {
      h.t += dt;
      const w = this.where[i];
      if (!w || this.fells.has(i)) { if (h.t > 1) this.hits.delete(i); continue; }
      const k = nd.kind[i];
      const amp = (isTree(k) ? 0.045 : 0.16) * h.s;
      const done = h.t > 0.9;
      const ang = done ? 0 : amp * Math.sin(h.t * 22) * Math.exp(-h.t * 5);
      this._matrix(i, _m);
      if (ang !== 0) this._pivot(i, _ax.set(-h.dz, 0, h.dx).normalize(), ang, 0);
      this.batches[w].setMatrixAt(this.inst[i], _m);
      if (done) this.hits.delete(i);
    }
    for (const [i, f] of this.fells) {
      f.t += dt;
      let w = this.where[i];
      if (!w) { if (!this._add(i, 1, true)) { this.fells.delete(i); continue; } w = 1; this.active.push(i); this.seen[i] = this.stamp; }
      const T = 1.7;
      let ang;
      if (f.t < T) ang = (Math.PI / 2 - 0.08) * Math.pow(f.t / T, 2.2);
      else ang = Math.PI / 2 - 0.08 + 0.05 * Math.sin((f.t - T) * 14) * Math.exp(-(f.t - T) * 6);
      const sink = f.t > 2.0 ? (f.t - 2.0) * 3 : 0;
      this._matrix(i, _m);
      this._pivot(i, _ax.set(f.az, 0, -f.ax), ang, sink);
      this.batches[w].setMatrixAt(this.inst[i], _m);
      if (f.t > 1.75 && !f.dust) { f.dust = true; this._burst(i, 26, 'dust', f.ax, f.az); }
      if (f.t > 2.5) {
        this.fells.delete(i);
        this.hidden[i] = 1;
        this._remove(i);
        this.impLast = null;
      }
    }
  }

  // _m = T(fuß - sink) * R(achse, winkel) * T(-fuß) * _m
  _pivot(i, axis, ang, sink) {
    const nd = this.nd;
    _t.makeTranslation(-nd.x[i], -nd.y[i], -nd.z[i]); _m.premultiply(_t);
    _r.makeRotationAxis(axis, ang); _m.premultiply(_r);
    _t.makeTranslation(nd.x[i], nd.y[i] - sink, nd.z[i]); _m.premultiply(_t);
  }

  setNodeVisible(i, v) {
    if (i < 0 || i >= this.nd.count) return;
    this.hidden[i] = v ? 0 : 1;
    if (!v && !this.fells.has(i)) this._remove(i);
    this.dirty = true;
    if (isTree(this.nd.kind[i])) this.impLast = null;
  }

  hit(i, strength = 1) {
    if (i < 0 || i >= this.nd.count) return;
    const nd = this.nd, cam = this.engine.camera;
    let dx = nd.x[i] - cam.position.x, dz = nd.z[i] - cam.position.z;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    this.hits.set(i, { t: 0, s: Math.min(2, strength), dx, dz });
    const k = nd.kind[i];
    if (!isPickup(k)) this._burst(i, Math.round(8 + 10 * Math.min(1.5, strength)), isTree(k) ? 'wood' : isRock(k) ? 'stone' : 'leaf', dx, dz);
  }

  fell(i) {
    if (i < 0 || i >= this.nd.count || this.fells.has(i)) return;
    const nd = this.nd, cam = this.engine.camera;
    let ax = nd.x[i] - cam.position.x, az = nd.z[i] - cam.position.z;
    const l = Math.hypot(ax, az) || 1;
    this.fells.set(i, { t: 0, ax: ax / l, az: az / l });
    this.hits.delete(i);
  }

  // Strahl gegen Knoten (Stamm als Zylinder, sonst Kugel). Gibt den nächsten Knoten zurück oder -1.
  pick(ray, maxDist = 6) {
    const o = ray.origin, d = ray.direction, nd = this.nd;
    let best = -1, bestT = maxDist;
    const mx = o.x + d.x * maxDist * 0.5, mz = o.z + d.z * maxDist * 0.5;
    this.world.forNodesNear(mx, mz, maxDist * 0.5 + 8, (i) => {
      if (!this._visible(i)) return;
      const k = nd.kind[i], s = nd.scale[i], M = this.models[this.model[i]];
      const px = nd.x[i], py = nd.y[i], pz = nd.z[i];
      let t = Infinity;
      if (isTree(k)) {
        const r = (k === NODE.JUNGLE_TREE ? 0.9 : k === NODE.SWAMP_TREE ? 0.8 : 0.45) * s;
        const ox = o.x - px, oz = o.z - pz;
        const a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r;
        if (a > 1e-8) { const disc = b * b - a * c; if (disc >= 0) t = (-b - Math.sqrt(disc)) / a; }
        else if (c <= 0) t = 0;
        if (t < 0 && c <= 0) t = 0;
        if (t !== Infinity) { const y = o.y + d.y * t; if (y < py - 0.5 || y > py + M.height * s * 0.6) t = Infinity; }
      } else {
        const R = Math.max(0.35, Math.min(M.radius, M.height) * s * (isPickup(k) ? 1.2 : 0.75));
        const cy = py + Math.min(M.height * s * 0.45, R);
        const ox = o.x - px, oy = o.y - cy, oz = o.z - pz;
        const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - R * R;
        const disc = b * b - c;
        if (disc >= 0) { t = -b - Math.sqrt(disc); if (t < 0 && c <= 0) t = 0; }
      }
      if (t >= 0 && t < bestT) { bestT = t; best = i; }
    });
    return best;
  }

  // ------------------------------------------------------------------ Teilchen (Späne, Blätter, Steinsplitter, Staub)
  _initParticles() {
    const N = 192;
    const g = new THREE.TetrahedronGeometry(0.06, 0);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
    this.parts = new THREE.InstancedMesh(g, m, N);
    this.parts.name = 'land-splitter';
    this.parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts.count = 0; this.parts.frustumCulled = false; this.parts.castShadow = false;
    this.parts.setColorAt(0, new THREE.Color(1, 1, 1));
    this.scene.add(this.parts);
    this.pd = Array.from({ length: N }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, rx: 0, ry: 0, col: new THREE.Color() }));
    this.pNext = 0;
  }
  _burst(i, count, type, dx, dz) {
    const nd = this.nd, M = this.models[this.model[i]];
    const s = nd.scale[i];
    const h = type === 'wood' ? 1.1 : type === 'dust' ? 0.2 : Math.min(M.height * s * 0.6, 1.2);
    const pal = type === 'wood' ? [[0.32, 0.2, 0.1], [0.55, 0.4, 0.22], [0.12, 0.25, 0.06]]
      : type === 'stone' ? [[0.32, 0.31, 0.3], [0.5, 0.48, 0.45]]
        : type === 'dust' ? [[0.3, 0.26, 0.2], [0.18, 0.28, 0.08]] : [[0.12, 0.26, 0.06], [0.2, 0.35, 0.1]];
    for (let k = 0; k < count; k++) {
      const p = this.pd[this.pNext]; this.pNext = (this.pNext + 1) % this.pd.length;
      const a = Math.random() * Math.PI * 2;
      const sp = type === 'dust' ? 2.5 : 2 + Math.random() * 2.5;
      p.x = nd.x[i] - (dx || 0) * 0.4 + (type === 'dust' ? (dx || 0) * 6 * Math.random() : 0); p.y = nd.y[i] + h; p.z = nd.z[i] - (dz || 0) * 0.4 + (type === 'dust' ? (dz || 0) * 6 * Math.random() : 0);
      p.vx = Math.cos(a) * sp * 0.6 - (dx || 0) * 1.5; p.vy = 1.5 + Math.random() * 3; p.vz = Math.sin(a) * sp * 0.6 - (dz || 0) * 1.5;
      p.life = 0.9 + Math.random() * 0.6; p.s = (type === 'leaf' ? 1.3 : 0.7) + Math.random() * 0.8; p.rx = Math.random() * 6; p.ry = Math.random() * 6;
      const c = pal[(Math.random() * pal.length) | 0]; p.col.setRGB(c[0], c[1], c[2]);
    }
  }
  _updateParticles(dt) {
    let n = 0;
    const P = this.parts, w = this.world;
    for (const p of this.pd) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy -= 9.5 * dt; p.vx *= 1 - dt * 1.2; p.vz *= 1 - dt * 1.2;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const g = w.heightAt(p.x, p.z) + 0.03;
      if (p.y < g) { p.y = g; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; }
      p.rx += dt * 9; p.ry += dt * 7;
      const sc = p.s * Math.min(1, p.life * 3);
      _q.setFromEuler(_e.set(p.rx, p.ry, 0));
      P.setMatrixAt(n, _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(sc, sc, sc)));
      P.setColorAt(n, p.col);
      n++;
    }
    P.count = n;
    P.visible = n > 0;
    if (n) { P.instanceMatrix.needsUpdate = true; P.instanceColor.needsUpdate = true; }
  }
}
