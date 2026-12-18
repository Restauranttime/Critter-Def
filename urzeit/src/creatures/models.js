// Urzeit – Tiermodelle. Einstieg: createCreature(speciesId, opts).
// Jede Art wird beim ersten Gebrauch einmal prozedural erzeugt (Abstandsfeld → Netz → vereinfacht, LOD0/LOD1)
// und dann von allen Tieren dieser Art geteilt. Jedes Tier hat ein eigenes Skelett und eigene Farben.
import * as THREE from 'three';
import { Builder } from './parts/builder.js';
import { Animator } from './anim.js';
import { makeUniforms, createSkinMaterial, createCardMaterial } from './parts/material.js';
import { getDetailTexture, getCardAtlas, makePatternTexture } from './parts/textures.js';
import { mulberry32 } from '../core/noise.js';
import { createFish } from './parts/fish.js';
import { buildSaddle, mountBoneOf } from './parts/saddle.js';
import dodo from './parts/dodo.js';
import proto from './parts/proto.js';
import hypsi from './parts/hypsi.js';
import raptor from './parts/raptor.js';
import trike from './parts/trike.js';
import stego from './parts/stego.js';
import brachio from './parts/brachio.js';
import parasaur from './parts/parasaur.js';
import rex from './parts/rex.js';
import ptera from './parts/ptera.js';
import spino from './parts/spino.js';
import anky from './parts/anky.js';
import mammut from './parts/mammut.js';
import smilodon from './parts/smilodon.js';

const SPECIES = { dodo, proto, hypsi, raptor, trike, stego, brachio, parasaur, rex, ptera, spino, anky, mammut, smilodon };
export const SPECIES_LIST = [...Object.keys(SPECIES), 'fisch'];
export const BOSS_SCALE = { narbenkoenig: 1.7, frostriese: 1.8 };

const built = new Map();

// Art erzeugen (oder aus dem Zwischenspeicher). Dauert je Art einige hundert Millisekunden.
export function prepareSpecies(id, boss = null) {
  const key = id + (boss ? ':' + boss : '');
  if (built.has(key)) return built.get(key);
  const S = SPECIES[id];
  if (!S) throw new Error('Unbekannte Tierart: ' + id);
  const B = new Builder(id, { budget: boss ? [20000, 3000] : S.budget || [12000, 3000], ratio: S.ratio, hMax: S.hMax });
  if (S.cardEst) B._cardEst = S.cardEst;
  S.build(B, { boss });
  const d = B.build();
  d.S = S; d.boss = boss;
  // abgeleitete Maße
  const surf = d.surface;
  const nb = d.bones.length;
  const radDown = new Float32Array(nb).fill(0.05);
  let halfW = 0, bellyY = 1e9;
  const torso = new Set([d.axial.pelvis, ...(d.roles.spine || [])]);
  const ip = d.axial.chain.indexOf(d.axial.pelvis);
  for (const b of d.axial.chain.slice(ip, ip + 3)) torso.add(b);
  for (const v of surf) {
    const [b0, w0] = v.bw[0];
    if (w0 > 0.5) {
      const bp = d.bones[b0].pos;
      radDown[b0] = Math.max(radDown[b0], bp[1] - v.pm[1]);
    }
    if (torso.has(b0) && w0 > 0.4) { halfW = Math.max(halfW, Math.abs(v.pm[0])); bellyY = Math.min(bellyY, v.pm[1]); }
  }
  d.radDown = radDown;
  d.halfW = halfW || 0.3;
  d.bellyY = bellyY < 1e8 ? bellyY : 0.5;
  // Schwanzspitze als Endpunkt des letzten Schwanzglieds
  d.tips = {};
  const tailLast = d.axial.chain[0];
  d.tips[tailLast] = [0, d.bbox.min.y + 0, d.bbox.max.z].map((x, i) => (i === 1 ? d.bones[tailLast].pos[1] - 0.05 : i === 2 ? d.bbox.max.z - d.bones[tailLast].pos[2] : 0));
  d.tips[tailLast][1] = -0.05;
  built.set(key, d);
  return d;
}

const patterns = new Map();
function getPattern(d, variant, seedBoss) {
  const S = d.S;
  const key = S.id + ':' + variant + ':' + (d.boss || '');
  if (patterns.has(key)) return patterns.get(key);
  let scars = null;
  if (d.boss === 'narbenkoenig') {
    const R = mulberry32(31);
    const cuts = [];
    for (let i = 0; i < 26; i++) cuts.push({ u: 0.2 + R() * 0.78, v: 0.05 + R() * 0.65, a: (R() - 0.5) * 1.2, l: 0.02 + R() * 0.06, w: 0.004 + R() * 0.006 });
    scars = (u, v) => {
      let s = 0;
      for (const c of cuts) {
        const du = (u - c.u) * 4, dv = v - c.v;
        const ca = Math.cos(c.a), sa = Math.sin(c.a);
        const x = du * ca + dv * sa, y = -du * sa + dv * ca;
        if (Math.abs(x) > c.l) continue;
        const w = c.w * 4 * (1 - Math.abs(x) / c.l * 0.7);
        s = Math.max(s, sstep2(w, w * 0.3, Math.abs(y)));
      }
      return s;
    };
  }
  const tex = makePatternTexture(key, (u, v, ctx) => { ctx.scars = scars; return S.pattern(u, v, ctx, variant, d.boss); }, 1000 + variant * 97 + S.id.length * 13);
  patterns.set(key, tex);
  void seedBoss;
  return tex;
}
const sstep2 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const IDENT = new THREE.Matrix4();

export function createCreature(id, opts = {}) {
  if (id === 'fisch') return createFish(opts);
  const boss = opts.boss || null;
  const d = prepareSpecies(id, boss);
  const S = d.S;
  const seed = opts.seed ?? 1;
  const rnd = mulberry32((seed * 2654435761) >>> 0);
  rnd(); rnd();
  const variant = Math.abs(Math.floor(seed)) % (S.variants || 1);
  const pal = S.palette(rnd, { boss, variant });
  const shared = {
    pattern: getPattern(d, variant), detail: getDetailTexture(S.detail || 'schuppen'), detail2: S.detail2 ? getDetailTexture(S.detail2) : null,
    detScale: S.detScale || 1, det2Scale: S.det2Scale || S.detScale || 1, bump: S.bump, cavity: S.cavity, pupil: S.pupil, slit: S.slit, glint: S.glint,
  };
  const u = makeUniforms(shared, pal);
  const skinMat = createSkinMaterial(u, S.rough ?? 0.78);
  const cardMat = d.cards ? createCardMaterial(u, getCardAtlas(), S.cardRough ?? 0.85) : null;
  // Skelett
  const root = new THREE.Group();
  root.name = 'tier_' + id;
  const bones = d.bones.map((b, i) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    const p = b.parent >= 0 ? [b.pos[0] - d.bones[b.parent].pos[0], b.pos[1] - d.bones[b.parent].pos[1], b.pos[2] - d.bones[b.parent].pos[2]] : b.pos;
    bone.position.set(p[0], p[1], p[2]);
    void i;
    return bone;
  });
  bones.forEach((bone, i) => { const pi = d.bones[i].parent; if (pi >= 0) bones[pi].add(bone); else root.add(bone); });
  const skeleton = new THREE.Skeleton(bones, d.boneInv.map((m) => m.clone()));
  const mk = (geo, mat, cast) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(skeleton, IDENT);
    m.castShadow = cast; m.receiveShadow = true;
    m.boundingSphere = d.bsphere;
    m.frustumCulled = true;
    root.add(m);
    return m;
  };
  const lod0 = mk(d.geo[0], skinMat, true);
  const lod1 = mk(d.geo[1], skinMat, true);
  lod1.visible = false;
  const cards0 = d.cards ? mk(d.cards[0], cardMat, S.cardShadow ?? true) : null;
  const cards1 = d.cards && d.cards[1] ? mk(d.cards[1], cardMat, false) : null;
  if (cards1) cards1.visible = false;
  // Größe
  const bscale = boss ? BOSS_SCALE[boss] : 1;
  const scale = (opts.scale ?? 1) * bscale;
  root.scale.setScalar(scale);
  // Babys: größerer Kopf
  if (!boss && scale < 0.7 && d.roles.head >= 0) { const k = 1 + (0.7 - scale) * 0.9; bones[d.roles.head].scale.setScalar(k); }
  const A = S.anim;
  const bb = d.bbox;
  const cfg = { ...A, dims: { halfW: d.halfW, bellyY: d.bellyY }, custom: S.custom, customLate: S.customLate, pose: S.pose, tailRad: null };
  const animator = new Animator(d, bones, root, cfg, u, seed);
  // Infos (Meter, bezogen auf root, bereits skaliert)
  const head = bones[d.roles.head];
  const mount = S.build && d.info.mount ? new THREE.Vector3(d.info.mount[0], d.info.mount[1], -d.info.mount[2]) : new THREE.Vector3(0, bb.max.y * 0.8, 0);
  const bite = d.info.bite ? new THREE.Vector3(d.info.bite[0], d.info.bite[1], -d.info.bite[2]) : new THREE.Vector3(0, bb.max.y * 0.7, bb.min.z);
  const eyeP = d.info.eyePos ? d.info.eyePos[1] : bb.max.y * 0.85;
  const mountPoint = new THREE.Object3D();
  const mb = mountBoneOf(d);
  mountPoint.position.copy(mount).sub(new THREE.Vector3(...d.bones[mb].pos));
  bones[mb].add(mountPoint);
  const biteObj = new THREE.Object3D();
  biteObj.position.copy(bite).sub(new THREE.Vector3(...d.bones[d.roles.head].pos));
  head.add(biteObj);
  const info = {
    length: (bb.max.z - bb.min.z) * scale, height: bb.max.y * scale, radius: (S.info.radius ?? Math.max(d.halfW * 1.2, (bb.max.z - bb.min.z) * 0.18)) * scale,
    mountOffset: mount.clone().multiplyScalar(scale), head, biteOffset: bite.clone().multiplyScalar(scale), eyeHeight: eyeP * scale,
    attack: { duration: A.attack.duration, hitAt: A.attack.hitAt / A.attack.duration * (A.attack.hitAt <= 1 ? A.attack.duration : 1) },
    attack2: A.attack2 ? { duration: A.attack2.duration, hitAt: A.attack2.hitAt } : null,
    canFly: !!S.info.canFly, canSwim: !!S.info.canSwim, quadruped: !!S.info.quadruped,
    walkSpeed: A.walkSpeed * Math.sqrt(scale / bscale) * (boss ? 1.1 : 1), runSpeed: A.runSpeed * Math.sqrt(scale / bscale) * (boss ? 1.1 : 1),
    mount: mountPoint, bite: biteObj, species: id, boss,
  };
  info.attack = { duration: A.attack.duration, hitAt: A.attack.hitAt };
  let saddle = null, saddleOn = false, lod = 0;
  const c = {
    root, info, skeleton, animator, uniforms: u,
    update(dt, state) { animator.update(dt, state || {}); },
    setSaddle(on) {
      saddleOn = !!on;
      if (saddleOn && !saddle) { saddle = buildSaddle(d, bones); }
      if (saddle) saddle.visible = saddleOn;
    },
    setLod(l) {
      lod = l ? 1 : 0;
      lod0.visible = lod === 0; lod1.visible = lod === 1;
      if (cards0) cards0.visible = lod === 0;
      if (cards1) cards1.visible = lod === 1;
      if (saddle) saddle.traverse((o) => { if (o.isMesh) o.castShadow = lod === 0; });
    },
    dispose() {
      skinMat.dispose(); cardMat?.dispose(); skeleton.dispose();
      root.traverse((o) => { if (o.userData.tiereOwn) { o.geometry?.dispose(); o.material?.dispose(); } });
      root.removeFromParent();
    },
  };
  if (opts.saddle) c.setSaddle(true);
  animator.update(0, { speed: 0, action: 'idle', actionTime: 0 });
  return c;
}

// Alle (oder einige) Arten vorbereiten, mit Fortschritt (für den Ladebildschirm)
export async function prewarmCreatures(list = SPECIES_LIST, onProgress = null) {
  let i = 0;
  for (const id of list) {
    if (id !== 'fisch') prepareSpecies(id);
    i++;
    onProgress?.(i / list.length, id);
    await new Promise((r) => setTimeout(r, 0));
  }
}

export function speciesStats(id, boss = null) { return prepareSpecies(id, boss).stats; }
