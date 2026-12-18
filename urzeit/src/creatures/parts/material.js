// Haut- und Karten-Material der Tiere (MeshStandardMaterial + eigener Shader-Teil).
// Farben je Tier über Uniforms (Grundfarbe, dunkles Muster, Bauch, helles Muster, Akzent, Iris),
// Muster aus der Musterkarte der Art, Schuppen/Federn/Fell als dreiachsig projizierte Detailtextur
// auf der Ruhelage (klebt an der Haut, auch wenn sich das Tier bewegt). Augen werden im Shader gezeichnet
// (Iris, Pupille, Lid zum Blinzeln, Glanzlicht).
import * as THREE from 'three';

const VERT_HEAD = /* glsl */`
#include <common>
attribute vec4 aColor;
attribute vec4 aExtra;
attribute vec2 aBody;
varying vec3 vRest;
varying vec3 vRestN;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
varying vec4 vCol;
varying vec4 vExt;
varying vec2 vBody;
`;
const VERT_AXES = /* glsl */`
#include <skinnormal_vertex>
#ifdef USE_SKINNING
  vAx = normalize(normalMatrix * (skinMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vAy = normalize(normalMatrix * (skinMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vAz = normalize(normalMatrix * (skinMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
#else
  vAx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
  vAy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
  vAz = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
#endif
`;
const VERT_BEGIN = /* glsl */`
#include <begin_vertex>
vRest = position;
vRestN = normal;
vCol = aColor;
vExt = aExtra;
vBody = aBody;
`;

const FRAG_HEAD = /* glsl */`
#include <common>
uniform sampler2D uPat;
uniform sampler2D uDet;
uniform sampler2D uDet2;
uniform vec4 uDetP;   // Maßstab 1, Maßstab 2, Relief, Hohlraum-Stärke
uniform vec3 uBase;
uniform vec3 uDark;
uniform vec3 uBelly;
uniform vec3 uLight;
uniform vec3 uAccent;
uniform vec3 uIris;
uniform vec3 uMouth;
uniform vec3 uScarCol;
uniform vec4 uFx;     // verletzt, nass, Lid (0 offen … 1 zu), Augenglühen
uniform vec4 uFx2;    // Narben, Pupillengröße, Pupille schmal (0 rund … 1 Schlitz), Glanzlicht
varying vec3 vRest;
varying vec3 vRestN;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
varying vec4 vCol;
varying vec4 vExt;
varying vec2 vBody;
`;

const FRAG_MAP = /* glsl */`
vec3 nR = normalize(vRestN);
vec3 bw = abs(nR); bw = bw * bw; bw = bw * bw; bw /= (bw.x + bw.y + bw.z);
vec3 rp = vRest * uDetP.x;
vec4 tX = texture2D(uDet, rp.zy);
vec4 tY = texture2D(uDet, rp.xz);
vec4 tZ = texture2D(uDet, rp.xy);
float d2w = vExt.a;
if (d2w > 0.01) {
  vec3 rp2 = vRest * uDetP.y;
  tX = mix(tX, texture2D(uDet2, rp2.zy), d2w);
  tY = mix(tY, texture2D(uDet2, rp2.xz), d2w);
  tZ = mix(tZ, texture2D(uDet2, rp2.xy), d2w);
}
vec4 det = tX * bw.x + tY * bw.y + tZ * bw.z;
vec4 pat = texture2D(uPat, vBody);
vec3 col = mix(uBase, uDark, pat.r);
col = mix(col, uLight, pat.b);
col = mix(col, uBelly, pat.g);
col = mix(col, uAccent, vExt.b);
col = mix(col, uScarCol, pat.a * uFx2.x);
col *= mix(1.0, det.b, uDetP.w);
col *= vCol.rgb;
col = mix(col, vCol.rgb * mix(0.8, 1.05, det.b), vCol.a);
col = mix(col, uMouth * mix(0.75, 1.0, det.b), vExt.r);
float eyeM = step(0.5, vExt.g);
float lid = 0.0, irisM = 0.0, glint = 0.0;
if (eyeM > 0.5) {
  vec2 e = vBody;
  float r = length(e);
  vec2 pe = vec2(e.x * mix(1.0, 3.2, uFx2.z), e.y);
  float pr = length(pe);
  float pupil = 1.0 - smoothstep(uFx2.y - 0.05, uFx2.y + 0.02, pr);
  irisM = 1.0 - smoothstep(0.78, 0.9, r);
  float ang = atan(e.y, e.x);
  vec3 iris = uIris * (0.7 + 0.22 * sin(ang * 23.0 + r * 9.0) + 0.35 * smoothstep(0.25, 0.75, r)) * (1.0 - 0.45 * smoothstep(0.6, 0.85, r));
  vec3 ec = mix(vec3(0.035, 0.03, 0.025), iris, irisM);
  ec = mix(ec, vec3(0.008), pupil);
  float lt = mix(1.15, -0.2, uFx.z), lb = mix(-1.15, -0.2, uFx.z);
  lid = max(smoothstep(lt - 0.05, lt + 0.05, e.y), 1.0 - smoothstep(lb - 0.05, lb + 0.05, e.y));
  col = mix(ec, uBase * 0.7 * vCol.rgb, lid);
  glint = (1.0 - lid) * (1.0 - smoothstep(0.07, 0.15, length(e - vec2(0.3, 0.38)))) * uFx2.w;
}
diffuseColor.rgb = col;
`;

const FRAG_ROUGH = /* glsl */`
float roughnessFactor = roughness * mix(0.82, 1.15, det.a);
roughnessFactor = mix(roughnessFactor, 0.42, vCol.a);
roughnessFactor = mix(roughnessFactor, 0.32, vExt.r);
roughnessFactor = mix(roughnessFactor, mix(0.1, 0.65, lid), eyeM);
roughnessFactor *= mix(1.0, 0.5, uFx.y);
`;

const FRAG_NORMAL = /* glsl */`
{
  float bk = uDetP.z * (1.0 - eyeM) * (1.0 - 0.6 * vExt.r);
  vec2 nX = (tX.xy * 2.0 - 1.0) * bk;
  vec2 nY = (tY.xy * 2.0 - 1.0) * bk;
  vec2 nZ = (tZ.xy * 2.0 - 1.0) * bk;
  vec3 tnX = vec3(nX + nR.zy, nR.x);
  vec3 tnY = vec3(nY + nR.xz, nR.y);
  vec3 tnZ = vec3(nZ + nR.xy, nR.z);
  vec3 nP = normalize(tnX.zyx * bw.x + tnY.xzy * bw.y + tnZ.xyz * bw.z);
  normal = normalize(vAx * nP.x + vAy * nP.y + vAz * nP.z);
}
`;

const FRAG_EMIS = /* glsl */`
#include <emissivemap_fragment>
totalEmissiveRadiance += uFx.x * vec3(0.5, 0.025, 0.015) * (1.0 - eyeM);
totalEmissiveRadiance += eyeM * (vec3(glint) * 0.9 + (1.0 - lid) * irisM * uFx.w * vec3(1.0, 0.42, 0.08) * 2.2);
`;

function skinOBC(shader) {
  Object.assign(shader.uniforms, this.userData.u);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', VERT_HEAD)
    .replace('#include <skinnormal_vertex>', VERT_AXES)
    .replace('#include <begin_vertex>', VERT_BEGIN);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', FRAG_HEAD)
    .replace('#include <map_fragment>', FRAG_MAP)
    .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
    .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
    .replace('#include <emissivemap_fragment>', FRAG_EMIS);
}

// Karten (Federn, Haare): Farbe aus dem Muster des Körpers darunter, Normale = Körpernormale
const CARD_FRAG_MAP = /* glsl */`
vec4 tc = texture2D(map, vMapUv);
vec4 pat = texture2D(uPat, vBody);
vec3 col = mix(uBase, uDark, pat.r);
col = mix(col, uLight, pat.b);
col = mix(col, uBelly, pat.g);
col = mix(col, uAccent, vExt.b);
col *= tc.rgb * vCol.rgb;
col = mix(col, vCol.rgb * tc.rgb, vCol.a);
diffuseColor.rgb = col;
diffuseColor.a *= tc.a;
`;
const CARD_FRAG_NORMAL = /* glsl */`
#include <normal_fragment_begin>
normal = normalize(vNormal);
`;
function cardOBC(shader) {
  Object.assign(shader.uniforms, this.userData.u);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', VERT_HEAD)
    .replace('#include <begin_vertex>', VERT_BEGIN);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', FRAG_HEAD)
    .replace('#include <map_fragment>', CARD_FRAG_MAP)
    .replace('#include <normal_fragment_begin>', CARD_FRAG_NORMAL)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uFx.x * vec3(0.5, 0.025, 0.015);');
}

const col3 = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));

// Uniforms je Tier (geteilt von Haut- und Kartenmaterial dieses Tiers)
export function makeUniforms(shared, pal) {
  return {
    uPat: { value: shared.pattern },
    uDet: { value: shared.detail },
    uDet2: { value: shared.detail2 || shared.detail },
    uDetP: { value: new THREE.Vector4(shared.detScale, shared.det2Scale || shared.detScale, shared.bump ?? 0.6, shared.cavity ?? 0.6) },
    uBase: { value: col3(pal.base) },
    uDark: { value: col3(pal.dark) },
    uBelly: { value: col3(pal.belly) },
    uLight: { value: col3(pal.light) },
    uAccent: { value: col3(pal.accent) },
    uIris: { value: col3(pal.iris) },
    uMouth: { value: col3(pal.mouth || '#7a3b34') },
    uScarCol: { value: col3(pal.scar || '#8a5a4e') },
    uFx: { value: new THREE.Vector4(0, 0, 0, pal.eyeGlow || 0) },
    uFx2: { value: new THREE.Vector4(pal.scars || 0, shared.pupil ?? 0.32, shared.slit ?? 0, shared.glint ?? 0.85) },
  };
}

export function createSkinMaterial(u, rough = 0.78) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: 0 });
  m.userData.u = u;
  m.onBeforeCompile = skinOBC;
  return m;
}

export function createCardMaterial(u, atlas, rough = 0.85) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: 0, map: atlas, alphaTest: 0.45, side: THREE.DoubleSide });
  m.alphaToCoverage = true;
  m.userData.u = u;
  m.onBeforeCompile = cardOBC;
  return m;
}
