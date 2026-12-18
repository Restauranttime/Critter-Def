// Materialien der Pflanzen und Steine: ein gemeinsames MeshStandardMaterial (für BatchedMesh),
// Wind im Vertex-Shader, Textur-Arrays, Blätter mit Durchscheinen, Steine mit Dreifach-Projektion,
// Moos/Schnee/Asche je Instanz, Erzadern, Obsidian, leuchtende Kristalle, Schwefel.
import * as THREE from 'three';
import { SKYU } from '../sky.js';
import { getVegTextures } from './tex.js';
import { getTerrainTextures } from '../tex/terrainTex.js';

export const WIND_GLSL = /* glsl */`
uniform float uTime;
uniform vec4 uWind;
vec3 vegWind(vec3 p, vec4 m, vec3 ip) {
  float ws = uWind.z;
  float ph = dot(ip.xz, vec2(0.071, 0.053));
  float gust = 0.55 + 0.45 * sin(uTime * 0.63 + ph * 0.7) * sin(uTime * 0.27 + ph * 0.31 + 1.3);
  float sway = m.y * (0.15 + ws) * (0.45 + 0.55 * gust);
  vec2 wd = uWind.xy;
  vec3 off = vec3(wd.x, 0.0, wd.y) * sway * (0.7 + 0.3 * sin(uTime * 1.7 + ph * 2.0));
  off += vec3(-wd.y, 0.0, wd.x) * sway * 0.22 * sin(uTime * 1.25 + ph * 3.0);
  float fl = m.z * (0.02 + 0.08 * ws);
  off += fl * vec3(sin(uTime * 7.3 + p.x * 2.1 + p.y * 1.3 + ph), 0.6 * sin(uTime * 8.9 + p.z * 2.3 + ph), cos(uTime * 6.7 + p.y * 1.9 + ph));
  return off;
}
`;

const VERT_PARS = /* glsl */`
attribute vec4 aMat;
varying vec3 vVegUv;
varying vec4 vVegP;     // x Art, y Schnee, z Bedeckung (Instanz), w frei
varying vec3 vVegObj;
varying vec3 vVegObjN;
varying vec3 vVegTint;
varying float vVegFade;
uniform vec2 uFadeR;
${WIND_GLSL}
`;

const VERT_MAIN = /* glsl */`
#include <begin_vertex>
{
  #ifdef USE_BATCHING
    mat4 vegM = batchingMatrix;
  #else
    mat4 vegM = mat4(1.0);
  #endif
  vec3 vegIP = (modelMatrix * vec4(vegM[3].xyz, 1.0)).xyz;
  float vegS2 = max(dot(vegM[0].xyz, vegM[0].xyz), 1e-6);
  vec3 vegOff = vegWind(position, aMat, vegIP);
  transformed += (transpose(mat3(vegM)) * vegOff) / vegS2;
  vVegObj = position; vVegObjN = normal;
  vVegFade = smoothstep(uFadeR.x, uFadeR.y, distance(vegIP.xz, cameraPosition.xz));
  vVegUv = vec3(uv, aMat.x);
  float vegFl = floor(aMat.w + 0.01);
  vVegP = vec4(vegFl, (aMat.w - vegFl) * 2.0, 0.0, 0.0);
  #ifdef USE_BATCHING_COLOR
    vec4 vegIC = getBatchingColor(getIndirectIndex(gl_DrawID));
    vVegTint = vegIC.rgb; vVegP.z = vegIC.a;
  #else
    vVegTint = vec3(1.0);
  #endif
}
`;

const FRAG_PARS = /* glsl */`
#define VEG_SUN_SHADOW
float atmSunShadow = 1.0;
uniform highp sampler2DArray uVegAlb;
uniform highp sampler2DArray uVegNrm;
uniform highp sampler2DArray uTerAlb;
uniform highp sampler2DArray uTerNrm;
uniform vec3 uSunColor;
uniform vec3 uLightDir;
uniform float uWet;
uniform float uTime;
varying vec3 vVegUv;
varying vec4 vVegP;
varying vec3 vVegObj;
varying vec3 vVegObjN;
varying vec3 vVegTint;
varying float vVegFade;
float vegRough = 0.8, vegMetal = 0.0, vegTrans = 0.0;
vec3 vegEmit = vec3(0.0);
vec2 vegUV;
vec4 vegNS;
float vh13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vh13(i), vh13(i + vec3(1, 0, 0)), f.x), mix(vh13(i + vec3(0, 1, 0)), vh13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(vh13(i + vec3(0, 0, 1)), vh13(i + vec3(1, 0, 1)), f.x), mix(vh13(i + vec3(0, 1, 1)), vh13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
mat3 vegTBN(vec3 eye, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye);
  vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, n), q0p = cross(n, q0);
  vec3 T = q1p * st0.x + q0p * st1.x;
  vec3 B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(T * sc, B * sc, n);
}
`;

const FRAG_MAP = /* glsl */`
if (vVegFade > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vVegFade) discard;
{
  float fl = vVegP.x;
  vec4 A = vec4(1.0);
  vegNS = vec4(0.5, 0.5, 0.8, 0.0);
  vegUV = vVegUv.xy;
  bool leaf = fl > 0.5 && fl < 1.5;
  // Blattkarten direkt vor der Kamera ausblenden, damit sie nicht das Bild verdecken (glatter Schnitt, kein Punktmuster)
  if (leaf && length(vViewPosition) < 0.9) discard;
  if (fl < 1.5) {
    A = texture(uVegAlb, vVegUv);
    vegNS = texture(uVegNrm, vVegUv);
  } else if (fl > 6.5 && fl < 7.5) {          // Beere / Frucht
    vegNS = vec4(0.5, 0.5, 0.32, 0.0);
  } else if (fl > 4.5 && fl < 5.5) {          // Kristall
    vegNS = vec4(0.5, 0.5, 0.08, 0.0);
  } else {                                     // Gestein: Dreifach-Projektion im Objektraum
    vec3 bw = pow(abs(normalize(vVegObjN)), vec3(4.0)); bw /= dot(bw, vec3(1.0));
    vec3 P = vVegObj * 0.6 + vVegTint * 3.0;
    float L = vVegUv.z;
    A = texture(uTerAlb, vec3(P.zy, L)) * bw.x + texture(uTerAlb, vec3(P.xz, L)) * bw.y + texture(uTerAlb, vec3(P.xy, L)) * bw.z;
    vegUV = bw.y > max(bw.x, bw.z) ? P.xz : (bw.x > bw.z ? P.zy : P.xy);
    vegNS = texture(uTerNrm, vec3(vegUV, L));
    A.a = 1.0;
  }
  vec3 col = A.rgb;
  vegRough = vegNS.b;
  vegTrans = leaf ? vegNS.a : 0.0;
  vec3 wN = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
  float nn = vn3(vVegObj * 2.3) * 0.6 + vn3(vVegObj * 7.1) * 0.4;
  if (leaf) col *= vVegTint;
  else if (fl < 0.5) col *= mix(vec3(1.0), vVegTint, 0.5);
  else col *= mix(vec3(1.0), vVegTint, 0.35);
  if (fl > 2.5 && fl < 3.5) {          // Erzadern: Rost und Metallglanz
    float v = smoothstep(0.08, 0.0, abs(vn3(vVegObj * vec3(1.7, 3.1, 1.7)) - 0.5) - 0.02 * nn);
    col = mix(col * vec3(0.72, 0.68, 0.66), vec3(0.36, 0.17, 0.07), v * 0.9);
    col = mix(col, vec3(0.55, 0.5, 0.45), v * smoothstep(0.75, 0.95, vn3(vVegObj * 25.0)));
    vegMetal = v * 0.6; vegRough = mix(vegRough, 0.4, v);
  } else if (fl > 3.5 && fl < 4.5) {   // Obsidian: schwarzes Glas
    col = vec3(0.012, 0.011, 0.016) + A.rgb * 0.02;
    vegRough = 0.1 + 0.15 * nn;
  } else if (fl > 4.5 && fl < 5.5) {   // Kristall: kühles Leuchten von innen
    float h = clamp(vVegObj.y * 0.6, 0.0, 1.0);
    col = mix(vec3(0.16, 0.42, 0.7), vec3(0.6, 0.38, 0.85), h);
    float pulse = 0.75 + 0.25 * sin(uTime * 1.3 + dot(vVegTint, vec3(20.0)));
    vegEmit = mix(vec3(0.05, 0.35, 0.65), vec3(0.45, 0.2, 0.75), h) * (0.55 + 0.6 * h) * pulse;
  } else if (fl > 5.5 && fl < 6.5) {   // Schwefel
    float c = smoothstep(0.35, 0.75, nn);
    col = mix(vec3(0.62, 0.5, 0.05), vec3(0.92, 0.82, 0.22), c) * (0.75 + 0.35 * A.r);
    col = mix(col, vec3(0.35, 0.3, 0.2), smoothstep(0.62, 0.8, vn3(vVegObj * 5.0)) * 0.6);
    vegRough = 0.85;
  } else if (fl > 7.5) {               // Feuerstein: dunkel, glasig, helle Rinde
    float cortex = smoothstep(0.55, 0.7, nn);
    col = mix(vec3(0.07, 0.06, 0.055), vec3(0.62, 0.58, 0.5), cortex);
    vegRough = mix(0.28, 0.85, cortex);
  }
  // Bedeckung: Moos (0.25), Schnee (0.5), Asche (0.75)
  float cov = vVegP.z;
  float snowAmt = max(vVegP.y, step(0.4, cov) * step(cov, 0.6));
  if (fl > 1.5 && abs(fl - 5.0) > 0.5 && abs(fl - 7.0) > 0.5) {
    if (cov > 0.15 && cov < 0.35) {
      float m = smoothstep(0.3, 0.75, wN.y + (nn - 0.5) * 0.7);
      col = mix(col, vec3(0.06, 0.1, 0.025) * (0.8 + 0.4 * nn), m * 0.9);
      vegRough = mix(vegRough, 0.95, m);
    } else if (cov > 0.65) {
      col *= mix(vec3(1.0), vec3(0.45, 0.42, 0.4), smoothstep(0.2, 0.7, wN.y + (nn - 0.5) * 0.5));
    }
  }
  if (snowAmt > 0.0 && abs(fl - 5.0) > 0.5) {
    float s = smoothstep(0.15, 0.55, wN.y + (nn - 0.5) * 0.5 + (leaf ? 0.25 : 0.0)) * snowAmt;
    col = mix(col, vec3(0.86, 0.9, 0.96), s);
    vegRough = mix(vegRough, 0.55, s); vegTrans *= 1.0 - s;
  }
  float wet = uWet * (leaf ? 0.4 : 1.0);
  col *= 1.0 - 0.3 * wet;
  vegRough *= 1.0 - 0.45 * wet;
  diffuseColor.rgb *= col;
  diffuseColor.a = leaf ? A.a : 1.0;
}
`;

const FRAG_NORMAL = /* glsl */`
#include <normal_fragment_maps>
{
  float fl = vVegP.x;
  if (fl > 0.5 && fl < 1.5) {
    normal = normalize(vNormal);                      // Blätter: weiche Kronen-Normale, nicht umdrehen
  } else if (fl < 0.5 || abs(fl - 2.0) < 0.5 || abs(fl - 3.0) < 0.5 || abs(fl - 6.0) < 0.5) {
    vec3 mn = vec3(vegNS.xy * 2.0 - 1.0, 0.0);
    mn.z = sqrt(max(0.0, 1.0 - dot(mn.xy, mn.xy)));
    normal = normalize(vegTBN(-vViewPosition, normal, vegUV) * mn);
  }
}
`;

const FRAG_LIGHT = /* glsl */`
#include <lights_fragment_end>
if (vegTrans > 0.0) {
  vec3 Lv = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
  vec3 Vv = normalize(vViewPosition);
  float back = 0.65 * pow(clamp(dot(-Vv, Lv), 0.0, 1.0), 3.0) + 0.35 * clamp(dot(-normal, Lv) * 0.5 + 0.3, 0.0, 1.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * vegTrans * back * atmSunShadow * 0.9;
}
`;

let shared = null;
function sharedUniforms(renderer) {
  if (shared) return shared;
  const vt = getVegTextures(renderer), tt = getTerrainTextures(renderer);
  shared = {
    uVegAlb: { value: vt.albedo }, uVegNrm: { value: vt.normal },
    uTerAlb: { value: tt.albedo }, uTerNrm: { value: tt.normal },
    uTime: SKYU.uTime, uWind: SKYU.uWind, uSunColor: SKYU.uSunColor, uLightDir: SKYU.uLightDir, uWet: SKYU.uWet,
    uFadeR: { value: new THREE.Vector2(1e5, 1e5 + 1) },
  };
  return shared;
}

// Hauptmaterial (DoubleSide, Alpha-zu-Abdeckung) + passendes Tiefenmaterial für Schatten
export function createVegMaterials(renderer) {
  const U = sharedUniforms(renderer);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, roughness: 1, metalness: 0 });
  mat.shadowSide = THREE.DoubleSide;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <color_vertex>', '#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_BATCHING_COLOR )\n vColor = vec4(1.0);\n #ifdef USE_COLOR\n vColor.rgb = color;\n #endif\n#endif')
      .replace('#include <begin_vertex>', VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vegRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vegMetal;')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vegEmit;')
      .replace('#include <lights_fragment_end>', FRAG_LIGHT);
  };
  mat.customProgramCacheKey = () => 'urzeit-veg-2';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uVegAlb;\nvarying vec3 vVegUv;\nvarying vec4 vVegP;\n')
      .replace('#include <map_fragment>', 'if (vVegP.x > 0.5 && vVegP.x < 1.5) diffuseColor.a = texture(uVegAlb, vVegUv).a;');
  };
  depth.customProgramCacheKey = () => 'urzeit-veg-depth-2';
  return { mat, depth, uniforms: U };
}
