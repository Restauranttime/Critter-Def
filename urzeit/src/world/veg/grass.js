// Bodenbewuchs rund um die Kamera, komplett auf der GPU platziert:
// ein festes Raster von Instanzen wandert in Zellschritten mit der Kamera (Positionen bleiben in der Welt stabil),
// Höhe aus der Höhentextur, Dichte aus einer Bewuchskarte (R Gras, G Schilf/Seegras, B Blumen, A Farne).
import * as THREE from 'three';
import { GB, card, frondStrip } from './models.js';
import { VL, getVegTextures } from './tex.js';
import { getHeightTexture, HEIGHT_GLSL } from '../tex/worldTex.js';
import { SKYU } from '../sky.js';
import { BIOME } from '../gen.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- Bewuchskarte ----------------
function densityTexture(world) {
  const S = 1024, N = world.N, half = world.half, cell = world.cell;
  const data = new Uint8Array(S * S * 4);
  const { h, water, biome } = world;
  const at = (i, j) => { i = Math.max(0, Math.min(N - 1, i)); j = Math.max(0, Math.min(N - 1, j)); return j * N + i; };
  const wet = (k) => water[k] > h[k] + 0.05;
  for (let ty = 0; ty < S; ty++) for (let tx = 0; tx < S; tx++) {
    const x = -half + (tx + 0.5) * (2 * half / S), z = -half + (ty + 0.5) * (2 * half / S);
    const gi = Math.round((x + half) / cell), gj = Math.round((z + half) / cell);
    const k = at(gi, gj);
    const y = h[k], b = biome[k];
    const sx = h[at(gi + 1, gj)] - h[at(gi - 1, gj)], sz = h[at(gi, gj + 1)] - h[at(gi, gj - 1)];
    const slope = Math.hypot(sx, sz) / (2 * cell);
    const inW = wet(k), sea = y < 0 && water[k] <= 0;
    let g = 0, r = 0, f = 0, fe = 0;
    if (!inW && !sea) {
      switch (b) {
        case BIOME.GRASS: g = 1; f = 0.75; break;
        case BIOME.FOREST: g = 0.55; f = 0.18; fe = 0.45; break;
        case BIOME.TAIGA: g = 0.38; f = 0.1; fe = 0.3; break;
        case BIOME.JUNGLE: g = 0.45; f = 0.05; fe = 1; break;
        case BIOME.SWAMP: g = 0.55; fe = 0.6; r = 0.35; break;
        case BIOME.BEACH: g = y > 1.8 ? 0.22 : 0; break;
        case BIOME.MOUNTAIN: g = y < 200 ? 0.45 : 0.1; f = y < 200 ? 0.4 : 0; break;
        case BIOME.VOLCANO: g = 0.03; break;
        default: g = 0;
      }
      const sl = Math.max(0, Math.min(1, (0.75 - slope) / 0.4));
      g *= sl; f *= sl; fe *= Math.min(1, sl * 1.3);
      // Ufer von Flüssen und Seen: Schilf
      let nearW = false;
      for (let d = -3; d <= 3 && !nearW; d += 3) for (let e = -3; e <= 3; e += 3) { const kk = at(gi + d, gj + e); if (wet(kk) && water[kk] > 0.3) { nearW = true; break; } }
      if (nearW) { r = Math.max(r, 0.85); g *= 0.7; }
    } else if (inW && !sea) {
      const dep = water[k] - y;
      if (dep < 0.8) r = 0.9 * (1 - dep / 0.8) + 0.1;
    } else if (sea && y > -7 && y < -0.9) {
      r = 0.75 * Math.min(1, (-0.9 - y) / 1.5) * Math.min(1, (y + 7) / 2);
    }
    const o = (ty * S + tx) * 4;
    data[o] = g * 255; data[o + 1] = r * 255; data[o + 2] = f * 255; data[o + 3] = fe * 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// ---------------- Geometrien (eine Instanz = ein Büschel) ----------------
function grassClump(blades) {
  const gb = new GB(), r = rng(9);
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2, rr = r() * 0.16;
    const base = V(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    const H = 0.4 + r() * 0.35, W = 0.045 + r() * 0.02;
    const lean = V(Math.cos(a) * (0.08 + r() * 0.18), 0, Math.sin(a) * (0.08 + r() * 0.18));
    const ya = r() * Math.PI;
    const side = V(Math.cos(ya), 0, Math.sin(ya));
    const fn = V(-side.z, 0.9, side.x).normalize();
    const pts = [0, 0.5, 1].map((t) => base.clone().add(V(0, H * t, 0)).addScaledVector(lean, H * t * t * 1.4));
    const col = (t) => { const c = 0.42 + 0.58 * t; return [c, c, c]; };
    const m = (t) => [-1, 0, t, 1];
    const i0 = gb.v(pts[0].clone().addScaledVector(side, -W / 2), fn, 0, 0, col(0), m(0));
    const i1 = gb.v(pts[0].clone().addScaledVector(side, W / 2), fn, 1, 0, col(0), m(0));
    const i2 = gb.v(pts[1].clone().addScaledVector(side, -W * 0.38), fn, 0, 0.5, col(0.5), m(0.5));
    const i3 = gb.v(pts[1].clone().addScaledVector(side, W * 0.38), fn, 1, 0.5, col(0.5), m(0.5));
    const i4 = gb.v(pts[2], fn, 0.5, 1, col(1), m(1));
    gb.q(i0, i1, i3, i2); gb.t(i2, i3, i4);
  }
  return gb.sway(0.75, 0.3).build();
}
function flowerClump() {
  const gb = new GB();
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI / 2 + 0.3;
    card(gb, V(), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), 0.42, 0.42, VL.FLOWERS, null, { normal: V(0, 1, 0), ao: 1, flutter: 0.6, uv: [0, 0, 0.5, 0.5] });
  }
  return gb.sway(0.45, 0.35).build();
}
function fernClump() {
  const gb = new GB(), r = rng(5);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.4;
    const el = 0.65 + r() * 0.3;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    frondStrip(gb, V(0, 0.02, 0), d, 0.95 + r() * 0.3, 0.5, 2, 0.45, VL.FERN_FROND, V(0, 0.1, 0), { fold: 0.15, ao0: 0.45 });
  }
  return gb.sway(0.8, 0.12).build();
}
function reedClump() {
  const gb = new GB();
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3;
    card(gb, V(), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), 1.0, 1.7, VL.REED, null, { normal: V(0, 1, 0), ao: 1, flutter: 0.4, vAo: 0.45 });
  }
  return gb.sway(1.7, 0.12).build();
}

// ---------------- Shader ----------------
const VERT_PARS = /* glsl */`
attribute vec4 aMat;
attribute vec3 aGrid;
uniform sampler2D uDens;
uniform vec4 uCov;    // x Rasterweite, y Radius, z Kanal, w Art (0 Gras, 1 Blumen, 2 Farn, 3 Schilf)
uniform vec4 uCov2;   // x min. Größe, y max. Größe, z Blickkegel-Kosinus
uniform vec2 uCamF;   // Blickrichtung (xz) der Kamera
uniform float uTime;
uniform vec4 uWind;
varying vec3 vCovUv;
varying vec3 vCovTint;
varying float vCovTrans;
${HEIGHT_GLSL}
vec2 covH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float covN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(covH2(i).x, covH2(i + vec2(1, 0)).x, f.x), mix(covH2(i + vec2(0, 1)).x, covH2(i + vec2(1, 1)).x, f.x), f.y); }
`;
const VERT_NORMAL = /* glsl */`
#include <beginnormal_vertex>
vec2 covC = floor(cameraPosition.xz / uCov.x) + aGrid.xy;
vec2 covJ = covH2(covC);
vec2 covXZ = (covC + covJ) * uCov.x;
vec4 covD = texture(uDens, (covXZ + 2048.0) / 4096.0);
float covDen = uCov.z < 0.5 ? covD.r : (uCov.z < 1.5 ? covD.g : (uCov.z < 2.5 ? covD.b : covD.a));
float covPn = covN(covXZ * 0.045) * 0.65 + covN(covXZ * 0.19) * 0.35;
if (uCov.w < 0.5) covDen *= smoothstep(0.12, 0.55, covPn + covDen * 0.45 - 0.2);
else if (uCov.w < 1.5) covDen *= smoothstep(0.55, 0.8, covN(covXZ * 0.07 + 17.0)) * 1.4;
vec2 covRel = covXZ - cameraPosition.xz;
float covDist = length(covRel);
float covRnd = covH2(covC * 1.37 + vec2(11.1, 5.3)).x; // nur von der Weltzelle abhängig, sonst springt das Gras beim Laufen
float covFade = smoothstep(uCov.y, uCov.y * 0.72, covDist);
float covView = step(uCov2.z, dot(covRel / max(covDist, 1e-3), uCamF)) + step(covDist, 6.0);
float covKeep = step(covRnd, covDen) * step(0.001, covFade) * min(covView, 1.0);
float covH = terrH(covXZ);
float covSea = 0.0;
if (uCov.w > 2.5 && covH < -0.3) covSea = 1.0;                   // Seegras statt Schilf
float covSc = mix(uCov2.x, uCov2.y, fract(covRnd * 13.7 + covJ.y)) * covKeep * (0.35 + 0.65 * covFade) * (covSea > 0.5 ? 0.75 : 1.0);
float covYaw = covJ.x * 6.2832 + covRnd * 3.0;
float covCs = cos(covYaw), covSn = sin(covYaw);
objectNormal = vec3(covCs * objectNormal.x + covSn * objectNormal.z, objectNormal.y, -covSn * objectNormal.x + covCs * objectNormal.z);
`;
const VERT_BEGIN = /* glsl */`
vec3 transformed = position * covSc;
transformed = vec3(covCs * transformed.x + covSn * transformed.z, transformed.y, -covSn * transformed.x + covCs * transformed.z);
{
  float ws = uWind.z;
  float wave = sin(dot(covXZ, uWind.xy) * 0.32 - uTime * (covSea > 0.5 ? 0.8 : 2.1) + covJ.x * 2.0) * 0.5 + 0.5;
  float amp = aMat.y * covSc * (covSea > 0.5 ? 1.6 : (0.25 + ws * 1.5)) * (0.35 + 0.65 * wave);
  vec2 wo = (covSea > 0.5 ? vec2(sin(uTime * 0.7 + covXZ.x * 0.2), cos(uTime * 0.6 + covXZ.y * 0.2)) : uWind.xy) * amp;
  float fl = aMat.z * covSc * (0.015 + 0.05 * ws) * sin(uTime * 9.0 + covXZ.x * 3.0 + position.y * 4.0);
  transformed += vec3(wo.x + fl, -dot(wo, wo) * 0.35, wo.y - fl);
}
transformed += vec3(covXZ.x, covH - (covKeep > 0.5 ? 0.02 : 80.0), covXZ.y);
float covLayer = covSea > 0.5 ? ${VL.SEDGE}.0 : aMat.x;
vec2 covUv = uv;
if (uCov.w > 0.5 && uCov.w < 1.5) covUv = uv + vec2(step(0.5, fract(covRnd * 5.3)), step(0.5, fract(covRnd * 9.1))) * 0.5;
vCovUv = vec3(covUv, covLayer);
float dry = covN(covXZ * 0.021 + 3.0);
vec3 lush = vec3(0.115, 0.19, 0.045), dryC = vec3(0.24, 0.22, 0.09);
vCovTint = uCov.w < 0.5 ? mix(lush, dryC, smoothstep(0.45, 0.85, dry) * 0.75) * (0.85 + 0.3 * covJ.y) : vec3(0.92 + 0.16 * covJ.y);
if (covSea > 0.5) vCovTint = vec3(0.55, 0.75, 0.6);
vCovTrans = uCov.w < 0.5 ? 0.55 : 0.6;
`;
const FRAG_PARS = /* glsl */`
#define VEG_SUN_SHADOW
float atmSunShadow = 1.0;
uniform highp sampler2DArray uVegAlb;
uniform vec3 uSunColor;
uniform vec3 uLightDir;
varying vec3 vCovUv;
varying vec3 vCovTint;
varying float vCovTrans;
`;

function makeMaterial(U, cards) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, alphaTest: cards ? 0.5 : 0, alphaToCoverage: cards });
  const LU = {
    uCov: { value: new THREE.Vector4() }, uCov2: { value: new THREE.Vector4() }, uCamF: { value: new THREE.Vector2(0, -1) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, LU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', cards
        ? '{ if (length(vViewPosition) < 0.9) discard; vec4 A = texture(uVegAlb, vCovUv); diffuseColor.rgb *= A.rgb * vCovTint; diffuseColor.a = A.a; }'
        : 'diffuseColor.rgb *= vCovTint;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  vec3 Lv = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
  vec3 Vv = normalize(vViewPosition);
  float back = 0.6 * pow(clamp(dot(-Vv, Lv), 0.0, 1.0), 3.0) + 0.25;
  reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * vCovTrans * back * atmSunShadow * 0.6;
}`);
  };
  mat.customProgramCacheKey = () => 'urzeit-cover-' + (cards ? 1 : 0);
  return { mat, LU };
}

// Ebenen: Art, Geometrie, Rasterweite (bei voller Dichte), Radius, Kanal, Größe min/max
const LAYERS = [
  { kind: 0, geo: () => grassClump(5), sp: 0.42, R: 21, ch: 0, s0: 0.75, s1: 1.35, cards: false },
  { kind: 1, geo: flowerClump, sp: 1.25, R: 26, ch: 2, s0: 0.8, s1: 1.3, cards: true },
  { kind: 2, geo: fernClump, sp: 2.3, R: 36, ch: 3, s0: 0.7, s1: 1.4, cards: true },
  { kind: 3, geo: reedClump, sp: 1.05, R: 30, ch: 1, s0: 0.75, s1: 1.25, cards: true },
];

export class GroundCover {
  constructor(engine, world) {
    this.engine = engine; this.world = world;
    const ht = getHeightTexture(world), vt = getVegTextures(engine.renderer);
    this.U = {
      uDens: { value: densityTexture(world) }, uHeightTex: { value: ht.tex }, uHInfo: { value: ht.info },
      uVegAlb: { value: vt.albedo }, uTime: SKYU.uTime, uWind: SKYU.uWind, uSunColor: SKYU.uSunColor, uLightDir: SKYU.uLightDir,
    };
    this.group = new THREE.Group();
    this.group.name = 'land-bodenbewuchs';
    engine.scene.add(this.group);
    this.layers = LAYERS.map((L) => {
      const base = L.geo();
      const { mat, LU } = makeMaterial(this.U, L.cards);
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = base.index;
      for (const k of ['position', 'normal', 'uv', 'color', 'aMat']) geo.setAttribute(k, base.attributes[k]);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
      mesh.renderOrder = -1;
      this.group.add(mesh);
      return { L, mesh, geo, LU };
    });
    this.setDensity(engine.q?.grass ?? 1);
  }
  setDensity(d) {
    d = Math.max(0.05, d);
    this.density = d;
    for (const ly of this.layers) {
      const { L, geo, LU } = ly;
      const sp = L.sp / Math.sqrt(Math.min(1, d) * (L.kind === 0 ? 1 : 0.5 + 0.5 * d));
      const R = L.R * (L.kind === 0 ? 0.75 + 0.25 * d : 1);
      const n = Math.ceil(R / sp);
      const cnt = (2 * n + 1) * (2 * n + 1);
      const arr = new Float32Array(cnt * 3);
      const r = rng(77 + L.kind);
      let o = 0;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { arr[o++] = i; arr[o++] = j; arr[o++] = r(); }
      geo.setAttribute('aGrid', new THREE.InstancedBufferAttribute(arr, 3));
      geo.instanceCount = cnt;
      LU.uCov.value.set(sp, R, L.ch, L.kind);
      LU.uCov2.value.set(L.s0, L.s1, -0.45, 0);
      ly.mesh.visible = d > 0.06;
    }
  }
  update(camera) {
    const f = camera.getWorldDirection(_v);
    const l = Math.hypot(f.x, f.z) || 1;
    // Blickkegel großzügig (Querformat, weiter Winkel); bei steilem Blick nach unten alles zeichnen
    const cosLim = Math.abs(f.y) > 0.8 ? -1 : -0.42;
    for (const ly of this.layers) { ly.LU.uCamF.value.set(f.x / l, f.z / l); ly.LU.uCov2.value.z = cosLim; }
  }
}
const _v = new THREE.Vector3();
