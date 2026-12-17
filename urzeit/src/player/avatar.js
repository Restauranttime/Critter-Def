// Spielfigur von Urzeit: prozeduraler Mensch (Mann/Frau), anpassbar, mit Kleidung/Rüstung und Animationen.
//   const av = createAvatar(look); scene.add(av.root); av.update(dt, state)
// Alles wird im Code erzeugt (Abstandsfeld-Modellierung → Netz → Knochen-Skinning).
import * as THREE from 'three';
import { proportions, buildSkeleton, B, NB, clamp } from './avatar/skeleton.js';
import { buildShape, meshBody } from './avatar/body.js';
import { buildEyeParts, eyeGeometry, irisTexture, lashTexture, paintFace, headUVFn, skinRGB, EYE_MID } from './avatar/face.js';
import { patchSkin, makeEyeMaterial, skinDetailNormal } from './avatar/materials.js';
import { skinnedGeometry, mergeGeos } from './avatar/geo.js';
import { decimate } from './avatar/sdf.js';
import { buildHair, hairMaterial } from './avatar/hair.js';
import { Wardrobe } from './avatar/armor.js';
import { Animator, ATTACKS, gripFrame } from './avatar/anim.js';
import { FirstPersonRig } from './avatar/fp.js';

export const DEFAULT_LOOK = {
  sex: 'm', skin: 0.32, hair: 1, hairColor: '#3a2618', beard: 1, height: 1.0, build: 0.5, face: 0, eyes: '#4f6b3a',
};

// Für den Figur-Editor
export const LOOK_OPTIONS = {
  sex: [{ id: 'm', name: 'Mann' }, { id: 'w', name: 'Frau' }],
  skin: { min: 0, max: 1, name: 'Hautfarbe', presets: [0.05, 0.2, 0.35, 0.5, 0.68, 0.85, 1.0] },
  hair: {
    m: ['Stoppeln', 'Kurz', 'Undercut', 'Locken', 'Lang offen', 'Dutt'],
    w: ['Sehr kurz', 'Kurz (Bob)', 'Lang offen', 'Zopf', 'Dutt', 'Locken'],
  },
  hairColor: ['#120e0c', '#2b1b12', '#4a2f1c', '#6e4a2a', '#9a6a3c', '#c89a5a', '#e3c58f', '#8e3b1e', '#b8b2aa', '#e8e4dc'],
  beard: ['Glatt rasiert', 'Stoppeln', 'Kurzer Bart', 'Vollbart', 'Schnauzer'],
  height: { min: 0.9, max: 1.1, name: 'Größe' },
  build: { min: 0, max: 1, name: 'Körperbau (schlank – kräftig)' },
  face: ['Oval', 'Kantig', 'Schmal', 'Weich'],
  eyes: ['#3d2a1c', '#6b4423', '#8a6a35', '#4f6b3a', '#5b7f8f', '#3f6aa8', '#7a8a96'],
};

const ATTACH_NAMES = ['handR', 'handL', 'head'];
const shapeKey = (l) => `${l.sex}|${(+l.height).toFixed(3)}|${(+l.build).toFixed(3)}|${l.face | 0}`;

class Avatar {
  constructor(look) {
    this.root = new THREE.Group();
    this.root.name = 'Spielfigur';
    this.look = { ...DEFAULT_LOOK, ...(look || {}) };
    // Anbringpunkte bleiben über Neubauten hinweg dieselben Objekte
    this.handR = new THREE.Object3D(); this.handR.name = 'handR';
    this.handL = new THREE.Object3D(); this.handL.name = 'handL';
    this.head = new THREE.Object3D(); this.head.name = 'head';
    this.equipment = { head: null, chest: null, hands: null, legs: null, feet: null };
    this.held = null; this.heldKind = null;
    this.lod = 0;
    this._fpRigs = [];
    this.mats = this._makeMaterials();
    this.anim = new Animator(this);
    this._build();
  }

  _makeMaterials() {
    const skin = patchSkin(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0, vertexColors: true }));
    skin.normalMap = skinDetailNormal(); skin.normalScale = new THREE.Vector2(0.12, 0.12);
    const faceCanvas = document.createElement('canvas'); faceCanvas.width = faceCanvas.height = 1024;
    const faceTex = new THREE.CanvasTexture(faceCanvas); faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4;
    const face = patchSkin(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.52, metalness: 0 }));
    const lash = new THREE.MeshStandardMaterial({ map: lashTexture(), color: 0x1a1210, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 });
    const eye = makeEyeMaterial(irisTexture(this.look.eyes));
    return { skin, face, faceCanvas, faceTex, lash, eye, hair: hairMaterial() };
  }

  // ---------- Aufbau ----------
  _build() {
    const look = this.look;
    const P = proportions(look); P.look = look;
    this.P = P;
    const skel = buildSkeleton(P);
    this.skelData = skel;
    // altes entfernen
    if (this.bones) this.root.remove(this.bones[0]);
    for (const m of this._meshes || []) { this.root.remove(m); m.geometry.dispose(); }
    this._meshes = [];
    this.bones = skel.bones;
    this.root.add(this.bones[0]);
    this.skeleton = new THREE.Skeleton(this.bones, skel.inv.map((m) => m.clone()));
    this.shape = buildShape(P, skel);
    this._shapeKey = shapeKey(look);
    // Netze
    const raw = meshBody(this.shape, P, skel, 1);
    this.raw = raw;
    this._buildSkinMeshes(raw, 0);
    // Anbringpunkte an die neuen Knochen hängen
    const gr = gripFrame(P);
    this.bones[B.handR].add(this.handR); this.handR.position.copy(gr.pos); this.handR.quaternion.copy(gr.quat);
    this.bones[B.handL].add(this.handL); this.handL.position.set(-gr.pos.x, gr.pos.y, gr.pos.z); this.handL.quaternion.copy(gr.quatL);
    this.bones[B.head].add(this.head); this.head.position.set(0, 0.06 * P.s, -0.02 * P.s);
    // Augen
    this._buildEyes();
    this._paintFace();
    // Haare, Kleidung
    this.hair = buildHair(this);
    this.wardrobe = this.wardrobe ? this.wardrobe.rebuild(this) : new Wardrobe(this);
    this.wardrobe.apply(this.equipment);
    this.anim.onRebuild();
    for (const fp of this._fpRigs) fp.rebuild();
  }

  _skinned(geo, mat, name, opts = {}) {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = name;
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    this.root.add(m);
    m.bind(this.skeleton, new THREE.Matrix4());
    if (opts.morph) m.morphTargetInfluences = [0];
    this._meshes.push(m);
    return m;
  }

  _buildSkinMeshes(raw, lod) {
    const P = this.P, skel = this.skelData, S = this.shape;
    const s = P.s;
    // Körperfärbung (Handflächen/Sohlen heller, Gelenke rötlicher, Nägel)
    const invH = { L: skel.inv[B.handL], R: skel.inv[B.handR] }, invF = { L: skel.inv[B.footL], R: skel.inv[B.footR] };
    const v = new THREE.Vector3();
    const tint = (x, y, z, c) => {
      const side = x < 0 ? 'L' : 'R';
      const sd = x < 0 ? -1 : 1;
      v.set(x, y, z).applyMatrix4(invH[side]);
      if (v.y < 0.03 * s && v.y > -0.22 * s && Math.abs(v.x) < 0.05 * s && Math.abs(v.z) < 0.09 * s) {
        const palm = clamp((-v.x * sd) / (0.012 * s), 0, 1);
        c[0] *= 1 + 0.07 * palm; c[1] *= 1 + 0.03 * palm; c[2] *= 1 + 0.04 * palm;
        // Nägel: Rückseite der Fingerspitzen
        if (v.y < -0.165 * s || (v.z < -0.03 * s && v.y < -0.09 * s)) {
          const back = clamp((v.x * sd) / (0.006 * s), 0, 1);
          c[0] = c[0] * (1 - back * 0.6) + 1.02 * back * 0.6; c[1] = c[1] * (1 - back * 0.6) + 0.86 * back * 0.6; c[2] = c[2] * (1 - back * 0.6) + 0.84 * back * 0.6;
        }
        // Knöchel rötlich
        const kn = Math.max(0, 1 - Math.abs(v.y + 0.095 * s) / (0.012 * s)) * clamp((v.x * sd) / (0.01 * s), 0, 1);
        c[1] *= 1 - 0.12 * kn; c[2] *= 1 - 0.1 * kn;
      }
      v.set(x, y, z).applyMatrix4(invF[side]);
      if (v.y < 0.02 * s && y < 0.012 * s) { c[0] *= 1.06; c[1] *= 1.03; c[2] *= 1.04; }
      // Knie / Ellbogen
      for (const j of [B.shinL, B.shinR, B.forearmL, B.forearmR]) {
        const p = skel.world[j];
        const d = Math.hypot(x - p.x, y - p.y, z - p.z);
        const k = Math.max(0, 1 - d / (0.06 * s)) * 0.1;
        c[1] *= 1 - k; c[2] *= 1 - k * 0.9;
      }
      // Brustwarzen (Männer)
      if (!P.w) for (const sd2 of [-1, 1]) {
        const d = Math.hypot(x - sd2 * 0.092 * s, y - 1.312 * s, (z + 0.1 * s) * 0.5);
        const k = Math.max(0, 1 - d / (0.016 * s));
        c[0] *= 1 - 0.18 * k; c[1] *= 1 - 0.3 * k; c[2] *= 1 - 0.28 * k;
      }
    };
    const bodyGeo = mergeGeos([
      skinnedGeometry(raw.body, S, skel, P, { colorFn: tint, uvFn: bodyUV(s), wrap: false }),
      skinnedGeometry(raw.handR, S, skel, P, { colorFn: tint, uvFn: bodyUV(s), wrap: false }),
      skinnedGeometry(raw.handL, S, skel, P, { colorFn: tint, uvFn: bodyUV(s), wrap: false }),
      skinnedGeometry(raw.footR, S, skel, P, { colorFn: tint, uvFn: bodyUV(s), wrap: false }),
      skinnedGeometry(raw.footL, S, skel, P, { colorFn: tint, uvFn: bodyUV(s), wrap: false }),
    ]);
    // Bereichskennung je Ecke (für Verdecken durch Kleidung)
    this.bodyGeo = bodyGeo;
    this.bodyIndexFull = bodyGeo.index.array.slice();
    this.bodyMesh = this._skinned(bodyGeo, this.mats.skin, 'Koerper');
    // Kopf + Lider
    const uvFn = headUVFn(P, skel);
    this.headUV = uvFn;
    const headGeo = skinnedGeometry(raw.head, S, skel, P, { uvFn });
    headGeo.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(headGeo.attributes.position.count * 3), 3)];
    const parts = [headGeo];
    const eyeParts = buildEyeParts(P, skel, this.look);
    this.eyeParts = eyeParts;
    const headOnly = (pos) => { const n = pos.length / 3; const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = B.head; sw[i * 4] = 1; } return { si, sw }; };
    for (const lid of eyeParts.lids) {
      const g = skinnedGeometry({ pos: lid.pos, idx: lid.idx }, S, skel, P, { uvFn, wrap: false, weights: headOnly, normals: (pos) => lidNormals(pos, lid, eyeParts) });
      g.morphAttributes.position = [new THREE.BufferAttribute(lid.morph, 3)];
      parts.push(g);
    }
    const hg = mergeGeos(parts);
    this.headMesh = this._skinned(hg, this.mats.face, 'Kopf', { morph: true });
    // Wimpern
    const lashGeos = eyeParts.lashes.map((L) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L.pos), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(L.uv), 2));
      const n = L.pos.length / 3; const { si, sw } = headOnly(L.pos);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      g.setIndex(L.idx);
      g.computeVertexNormals();
      g.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(L.morph), 3)];
      return g;
    });
    this.lashMesh = this._skinned(mergeGeos(lashGeos), this.mats.lash, 'Wimpern', { morph: true });
    this.lashMesh.castShadow = false;
  }

  _buildEyes() {
    for (const e of this._eyes || []) e.parent?.remove(e);
    this._eyes = [];
    const hp = this.skelData.world[B.head];
    for (const e of this.eyeParts.eyes) {
      const m = new THREE.Mesh(eyeGeometry(), this.mats.eye);
      m.scale.setScalar(e.r);
      m.position.copy(e.center).sub(hp);
      m.castShadow = false; m.receiveShadow = true;
      m.name = 'Auge';
      this.bones[B.head].add(m);
      this._eyes.push(m);
    }
  }

  _paintFace() {
    const P = this.P, hp = this.skelData.world[B.head], s = P.s;
    const uvFn = this.headUV, o = [0, 0];
    const uvOf = (x, y, z) => uvFn(hp.x + x * s, hp.y + y * s, hp.z + z * s, o).slice();
    paintFace(this.mats.faceCanvas, this.look, P, uvOf, null);
    this.mats.faceTex.needsUpdate = true;
    const sk = skinRGB(this.look.skin);
    this.mats.skin.color.setRGB(sk[0], sk[1], sk[2], THREE.SRGBColorSpace);
    const dark = this.look.skin;
    this.mats.skin.roughness = 0.58 - dark * 0.08; this.mats.face.roughness = 0.52 - dark * 0.08;
  }

  // ---------- Öffentliche Schnittstelle ----------
  setLook(look) {
    const old = this.look;
    this.look = { ...this.look, ...(look || {}) };
    const l = this.look;
    if (shapeKey(l) !== this._shapeKey) { this._build(); return this; }
    if (old.eyes !== l.eyes) { this.mats.eye.map = irisTexture(l.eyes); this.mats.eye.needsUpdate = true; }
    if (old.hair !== l.hair || old.beard !== l.beard || old.hairColor !== l.hairColor || old.sex !== l.sex) { this.hair?.dispose(); this.hair = buildHair(this); this.wardrobe.apply(this.equipment); }
    this._paintFace();
    for (const fp of this._fpRigs) fp.refreshLook();
    return this;
  }

  setEquipment(eq) {
    this.equipment = { head: null, chest: null, hands: null, legs: null, feet: null, ...(eq || {}) };
    this.wardrobe.apply(this.equipment);
    for (const fp of this._fpRigs) fp.refreshEquipment();
    return this;
  }

  setHeld(obj, kind = null) {
    if (this.held && this.held.parent === this.handR) this.handR.remove(this.held);
    this.held = obj || null;
    this.heldKind = obj ? (kind || 'einhand') : null;
    if (obj) this.handR.add(obj);
    this.anim.setHeld(this.heldKind, obj);
    return this;
  }

  attackInfo(kind = this.heldKind) {
    const a = ATTACKS[kind || 'faust'] || ATTACKS.einhand;
    return { duration: a.duration, hitAt: a.hitAt, hitTime: a.duration * a.hitAt };
  }
  // Dauer anderer Aktionen (z. B. 'harvest', 'throw', 'shoot', 'eat')
  actionInfo(action, kind = this.heldKind) { return this.anim.actionInfo(action, kind); }

  update(dt, state = {}) {
    this.anim.update(dt, state);
  }

  setLod(l) {
    l = l ? 1 : 0;
    if (l === this.lod) return;
    this.lod = l;
    this._applyLod();
  }
  _applyLod() {
    const l = this.lod;
    if (!this._lodGeo) this._lodGeo = {};
    if (l === 1 && !this._lodGeo.body) {
      const g = this.bodyGeo, hg = this.headMesh.geometry;
      this._lodGeo.body = simplifySkinned(g, 1100);
      this._lodGeo.head = simplifySkinned(hg, 420, true);
    }
    if (!this._lodGeo.full) this._lodGeo.full = { body: this.bodyMesh.geometry, head: this.headMesh.geometry };
    this.bodyMesh.geometry = l ? this._lodGeo.body : this._lodGeo.full.body;
    this.headMesh.geometry = l ? this._lodGeo.head : this._lodGeo.full.head;
    this.lashMesh.visible = !l;
    for (const e of this._eyes) e.visible = true;
    this.wardrobe.setLod(l);
    this.hair?.setLod(l);
  }

  createFirstPersonRig() {
    const fp = new FirstPersonRig(this);
    this._fpRigs.push(fp);
    return fp;
  }

  // Anzahl Dreiecke (sichtbar)
  triangles() {
    let n = 0;
    this.root.traverse((o) => { if ((o.isMesh) && o.visible && o.geometry?.index) { let vis = true; let p = o; while (p) { if (!p.visible) vis = false; p = p.parent; } if (vis) n += (o.geometry.drawRange.count < Infinity ? o.geometry.drawRange.count : o.geometry.index.count) / 3; } });
    return Math.round(n);
  }

  dispose() {
    for (const m of this._meshes) m.geometry.dispose();
    this.wardrobe?.dispose(); this.hair?.dispose();
  }
}

// Körper-UV (für feine Hautporen): einfache Ebenen-Projektion je Hauptachse
function bodyUV(s) {
  return (x, y, z, out) => {
    out[0] = (x + z * 0.7) / (0.12 * s); out[1] = (y + z * 0.3) / (0.12 * s);
    return out;
  };
}

function lidNormals(pos, lid, parts) {
  const n = new Float32Array(pos.length);
  // nächstgelegenes Auge
  for (let i = 0; i < pos.length; i += 3) {
    let best = null, bd = 1e9;
    for (const e of parts.eyes) { const d = Math.hypot(pos[i] - e.center.x, pos[i + 1] - e.center.y, pos[i + 2] - e.center.z); if (d < bd) { bd = d; best = e; } }
    let x = pos[i] - best.center.x, y = pos[i + 1] - best.center.y, z = pos[i + 2] - best.center.z;
    const l = Math.hypot(x, y, z) || 1;
    n[i] = x / l; n[i + 1] = y / l; n[i + 2] = z / l;
  }
  return n;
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

export function createAvatar(look) { return new Avatar(look); }
export { B as AVATAR_BONES };
