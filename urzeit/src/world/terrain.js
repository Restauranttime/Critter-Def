// Gelände in 256-m-Kacheln mit 5 Detailstufen (LOD) und Schürzen gegen Spalten.
// Material ist austauschbar: terrain.setMaterial(mat). Jede Ecke hat die Attribute
//   position, normal, biome (vec4: Gewichte für Gras/Wald/Dschungel/Sumpf usw. siehe unten), slope (float)
//   aux (vec4, für das Geländematerial): x = Wassertiefe (Wasserspiegel − Gelände, negativ = Höhe über dem Wasser),
//        y = Abstand zur Flussmitte (m, max. 200), z = Mulde/Kuppe (Höhe minus Umgebungsmittel, m), w = frei
import * as THREE from 'three';
import { BIOME } from './gen.js';

const CH = 256;                    // Kachelgröße in m
const STEPS = [2, 4, 8, 16, 32];   // Eckenabstand je LOD
const DIST = [190, 480, 950, 1800, 1e9];

// Biome werden auf 8 Kanäle gemappt: a = (Gras, Wald/Nadelwald-Boden, Dschungel, Sumpf), b = (Strand/Sand, Fels, Schnee, Vulkanasche)
const BIO_CH = {
  [BIOME.GRASS]: [0, 0], [BIOME.FOREST]: [0, 1], [BIOME.TAIGA]: [0, 1], [BIOME.JUNGLE]: [0, 2], [BIOME.SWAMP]: [0, 3],
  [BIOME.BEACH]: [1, 0], [BIOME.OCEAN]: [1, 0], [BIOME.MOUNTAIN]: [1, 1], [BIOME.SNOW]: [1, 2], [BIOME.VOLCANO]: [1, 3],
};

export class Terrain {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    scene.add(this.group);
    this.n = world.size / CH;
    this.chunks = [];
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      const x0 = -world.half + i * CH, z0 = -world.half + j * CH;
      // Höhenbereich für Sichtbarkeitsprüfung
      let lo = 1e9, hi = -1e9;
      for (let z = z0; z <= z0 + CH; z += 16) for (let x = x0; x <= x0 + CH; x += 16) { const y = world.heightAt(x, z); if (y < lo) lo = y; if (y > hi) hi = y; }
      const box = new THREE.Box3(new THREE.Vector3(x0, lo - 10, z0), new THREE.Vector3(x0 + CH, hi + 2, z0 + CH));
      this.chunks.push({ i, j, x0, z0, box, lod: -1, meshes: [], allUnder: hi < -45 });
    }
    this._v = new THREE.Vector3();
    this.lodBias = 1;
  }

  setMaterial(mat) {
    this.material = mat;
    for (const c of this.chunks) for (const m of c.meshes) if (m) m.material = mat;
  }

  buildGeometry(c, lod) {
    const w = this.world, step = STEPS[lod], n = CH / step + 1;
    const vcount = n * n + 4 * n; // + Schürze
    const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), bioA = new Float32Array(vcount * 4), bioB = new Float32Array(vcount * 4), col = new Float32Array(vcount * 3);
    const aux = new Float32Array(vcount * 4);
    const NN = w.N, HALF = w.half, CELL = w.cell;
    const nrm = { x: 0, y: 1, z: 0 };
    const setV = (k, x, z, drop) => {
      const y = w.heightAt(x, z) - drop;
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      w.normalAt(x, z, nrm);
      // Zusatzwerte für das Geländematerial
      const h0 = y + drop;
      aux[k * 4] = w.waterAt(x, z) - h0;
      const ri = Math.min(NN - 1, Math.max(0, Math.round((x + HALF) / CELL))), rj = Math.min(NN - 1, Math.max(0, Math.round((z + HALF) / CELL)));
      aux[k * 4 + 1] = Math.min(200, w.riverDist[rj * NN + ri]);
      aux[k * 4 + 2] = h0 - 0.25 * (w.heightAt(x + 6, z) + w.heightAt(x - 6, z) + w.heightAt(x, z + 6) + w.heightAt(x, z - 6));
      nor[k * 3] = nrm.x; nor[k * 3 + 1] = nrm.y; nor[k * 3 + 2] = nrm.z;
      // Biom-Gewichte: 5 Proben (Mitte + Kreuz) für weiche Übergänge
      const s = Math.max(4, step);
      for (const [ox, oz, wt] of [[0, 0, 0.4], [s, 0, 0.15], [-s, 0, 0.15], [0, s, 0.15], [0, -s, 0.15]]) {
        const b = w.biomeAt(x + ox, z + oz);
        const [set, ch] = BIO_CH[b] || [0, 0];
        (set ? bioB : bioA)[k * 4 + ch] += wt;
      }
      // Platzhalterfarbe (bis das richtige Geländematerial da ist)
      const g = [0.30, 0.42, 0.16], f = [0.22, 0.30, 0.12], jn = [0.16, 0.30, 0.10], sw = [0.25, 0.26, 0.14];
      const sa = [0.76, 0.69, 0.50], ro = [0.42, 0.40, 0.37], sn = [0.92, 0.94, 0.97], vo = [0.18, 0.16, 0.15];
      let r = 0, gg = 0, bb = 0;
      const A = [g, f, jn, sw], B = [sa, ro, sn, vo];
      for (let q = 0; q < 4; q++) { const wa = bioA[k * 4 + q], wb = bioB[k * 4 + q]; r += A[q][0] * wa + B[q][0] * wb; gg += A[q][1] * wa + B[q][1] * wb; bb += A[q][2] * wa + B[q][2] * wb; }
      const cliff = Math.min(1, Math.max(0, (1 - nrm.y - 0.25) * 3));
      col[k * 3] = r * (1 - cliff) + 0.38 * cliff; col[k * 3 + 1] = gg * (1 - cliff) + 0.35 * cliff; col[k * 3 + 2] = bb * (1 - cliff) + 0.32 * cliff;
    };
    let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) setV(k++, c.x0 + i * step, c.z0 + j * step, 0);
    const drop = 3 + step * 1.5;
    const skirt = [];
    // Schürzen-Ecken: oben, unten, links, rechts
    for (let i = 0; i < n; i++) { skirt.push(k); setV(k++, c.x0 + i * step, c.z0, drop); }
    for (let i = 0; i < n; i++) { skirt.push(k); setV(k++, c.x0 + i * step, c.z0 + CH, drop); }
    for (let j = 0; j < n; j++) { skirt.push(k); setV(k++, c.x0, c.z0 + j * step, drop); }
    for (let j = 0; j < n; j++) { skirt.push(k); setV(k++, c.x0 + CH, c.z0 + j * step, drop); }
    const idx = [];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, cc = a + n, d = cc + 1;
      // Diagonale abwechseln für gleichmäßigere Form
      if ((i + j) & 1) idx.push(a, cc, b, b, cc, d); else idx.push(a, cc, d, a, d, b);
    }
    const base = n * n;
    for (let i = 0; i < n - 1; i++) {
      // oben (z0): Rand-Ecken a=i, b=i+1; Schürze s=base+i
      let a = i, b = i + 1, sa = base + i, sb = base + i + 1;
      idx.push(a, b, sa, b, sb, sa);
      a = (n - 1) * n + i; b = a + 1; sa = base + n + i; sb = sa + 1;
      idx.push(a, sa, b, b, sa, sb);
      a = i * n; b = (i + 1) * n; sa = base + 2 * n + i; sb = sa + 1;
      idx.push(a, sa, b, b, sa, sb);
      a = i * n + n - 1; b = (i + 1) * n + n - 1; sa = base + 3 * n + i; sb = sa + 1;
      idx.push(a, b, sa, b, sb, sa);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('bioA', new THREE.BufferAttribute(bioA, 4));
    geo.setAttribute('bioB', new THREE.BufferAttribute(bioB, 4));
    geo.setAttribute('aux', new THREE.BufferAttribute(aux, 4));
    geo.setIndex(vcount > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    geo.boundingBox = c.box.clone();
    geo.boundingSphere = c.box.getBoundingSphere(new THREE.Sphere());
    return geo;
  }

  // Jede Runde: passende Detailstufe je Kachel; höchstens ein paar neue Kacheln pro Runde bauen
  update(camera, budget = 3) {
    const p = camera.position;
    // Nach einem großen Sprung (Start, Wiederbeleben, Schnellreise) die nahen Kacheln sofort fein bauen,
    // sonst stehen Felsen und Bäume kurz auf grobem Gelände in der Luft.
    const jump = !this._lp || Math.hypot(p.x - this._lp.x, p.z - this._lp.z) > 120;
    this._lp = { x: p.x, z: p.z };
    const todo = [];
    for (const c of this.chunks) {
      const d = c.box.distanceToPoint(this._v.set(p.x, Math.max(c.box.min.y, Math.min(p.y, c.box.max.y)), p.z)) / this.lodBias;
      let lod = 0;
      while (lod < 4 && d > DIST[lod]) lod++;
      if (c.allUnder && lod < 3) lod = 3;
      if (lod !== c.lod) todo.push({ c, d, lod });
    }
    // nächste Kacheln zuerst
    todo.sort((a, b) => a.d - b.d);
    let built = 0;
    for (const { c, lod } of todo) {
      if (!c.meshes[lod]) {
        const urgent = c.lod < 0 || (lod <= 1 && (jump || c.lod - lod >= 2));
        if (built >= budget && !urgent) continue;
        const m = new THREE.Mesh(this.buildGeometry(c, lod), this.material);
        m.receiveShadow = true;
        m.castShadow = lod <= 1;
        m.matrixAutoUpdate = false;
        m.userData.chunk = c;
        m.userData.lod = lod;
        c.meshes[lod] = m;
        built++;
      }
      if (c.lod >= 0 && c.meshes[c.lod]) this.group.remove(c.meshes[c.lod]);
      this.group.add(c.meshes[lod]);
      c.lod = lod;
      for (let l = 0; l < lod - 1; l++) if (c.meshes[l]) { c.meshes[l].geometry.dispose(); c.meshes[l] = null; }
    }
    return built;
  }
}
