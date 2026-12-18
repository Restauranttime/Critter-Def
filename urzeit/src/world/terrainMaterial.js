// Geländematerial: MeshStandardMaterial mit eigenem Splatting (onBeforeCompile), damit Licht, Schatten und Dunst stimmen.
//   terrain.setMaterial(createTerrainMaterial(engine, world))
// Aus den Ecken-Attributen bioA (Gras, Wald, Dschungel, Sumpf), bioB (Sand, Fels, Schnee, Asche) und aux
// (Wassertiefe, Flussabstand, Mulde) plus Steigung und Höhe wird je Pixel eine Mischung aus 10 erzeugten
// Bodentexturen berechnet (höhenbasierte Überblendung, zwei Maßstäbe gegen Kachelmuster, Felsen triplanar an Klippen).
// Unter Wasser: Absorption und Lichtmuster (Kaustiken); bei Regen dunkler und glänzender.
import * as THREE from 'three';
import { getTerrainTextures } from './tex/terrainTex.js';
import { SKYU, ATMOS, CLOUD_GLSL } from './sky.js';

const VERT_PARS = /* glsl */`
attribute vec4 bioA;
attribute vec4 bioB;
attribute vec4 aux;
varying vec3 vTW;
varying vec3 vTN;
varying vec4 vBA;
varying vec4 vBB;
varying vec4 vAux;
`;
const VERT_MAIN = /* glsl */`
vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTN = normalize(mat3(modelMatrix) * objectNormal);
vBA = bioA; vBB = bioB; vAux = aux;
`;

const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray uTA;
uniform highp sampler2DArray uTN;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uLightDir;
uniform float uTime;
uniform float uWet;
uniform vec4 uAtmWaterColT;
${CLOUD_GLSL}
varying vec3 vTW;
varying vec3 vTN;
varying vec4 vBA;
varying vec4 vBB;
varying vec4 vAux;
float terrRough = 0.9;
float terrAO = 1.0;
float terrCloud = 1.0;
vec3 terrNW = vec3(0.0, 1.0, 0.0);
float terrSnow = 0.0;
float terrDist = 0.0;
const mat2 TR1 = mat2(0.8253, -0.5646, 0.5646, 0.8253);
const mat2 TR2 = mat2(-0.416, -0.909, 0.909, -0.416);

void terrSample(float L, vec2 xz, float nearW, float farW, out vec4 A, out vec4 N) {
  vec2 u2 = TR1 * xz * (1.0 / 15.3) + vec2(0.37, 0.11);
  A = texture(uTA, vec3(u2, L)); N = texture(uTN, vec3(u2, L));
  if (nearW > 0.001) {
    vec2 u1 = xz * 0.25;
    vec4 a1 = texture(uTA, vec3(u1, L)), n1 = texture(uTN, vec3(u1, L));
    A = mix(A, a1, 0.6 * nearW); N = mix(N, n1, 0.6 * nearW);
  }
  if (farW > 0.001) {
    vec2 u3 = TR2 * xz * (1.0 / 61.0) + vec2(0.71, 0.29);
    vec4 a3 = texture(uTA, vec3(u3, L)), n3 = texture(uTN, vec3(u3, L));
    A = mix(A, a3, 0.5 * farW); N = mix(N, n3, 0.5 * farW);
  }
}
float thash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float caustic(vec2 p, float t) {
  vec2 q = p * 0.9;
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    q += vec2(sin(q.y * 1.3 + t * 0.9 + float(i)), cos(q.x * 1.1 - t * 0.7 + float(i) * 1.7)) * 0.55;
    c += abs(sin(q.x * 1.7 + q.y * 1.3));
  }
  c /= 3.0;
  return pow(clamp(1.0 - c, 0.0, 1.0), 5.0) * 3.0;
}
`;

// Splatting: ersetzt map_fragment
const FRAG_SPLAT = /* glsl */`
{
  vec3 Nw = normalize(vTN);
  vec2 xz = vTW.xz;
  float y = vTW.y;
  terrDist = length(vTW - cameraPosition);
  float nearW = 1.0 - smoothstep(22.0, 55.0, terrDist);
  float farW = smoothstep(110.0, 380.0, terrDist);
  float slope = 1.0 - Nw.y;
  vec4 mac = texture(uCloudTex, xz * (1.0 / 730.0));
  float m1 = mac.r, m2 = texture(uCloudTex, xz * (1.0 / 177.0) + 0.5).b;
  vec4 A4 = vBA, B4 = vBB;
  float sumw = dot(A4, vec4(1.0)) + dot(B4, vec4(1.0));
  A4 /= max(sumw, 1e-3); B4 /= max(sumw, 1e-3);
  float W[10];
  W[0] = A4.x; W[1] = A4.y; W[2] = A4.z; W[3] = A4.w;
  W[4] = B4.x; W[5] = B4.y; W[6] = B4.z; W[7] = B4.w; W[8] = 0.0; W[9] = 0.0;
  // Gebirge: flache Stellen mit Kies, Erde und Matten
  float mflat = smoothstep(0.28, 0.08, slope);
  float mr = W[5];
  W[8] += mr * mflat * (0.25 + 0.5 * m2);
  W[9] += mr * mflat * 0.25;
  W[0] += mr * mflat * 0.6 * smoothstep(0.45, 0.62, m1) * smoothstep(240.0, 150.0, y);
  W[5] = mr * (1.0 - mflat * 0.75);
  // Erdflecken im Gras und Wald, an mäßigen Hängen
  float dp = smoothstep(0.66, 0.8, m2 + slope * 1.2);
  W[9] += (W[0] * 0.6 + W[1] * 0.4) * dp;
  W[0] *= 1.0 - dp * 0.5;
  // Nadelwald (hoch/nördlich): mehr Erde und Kies zwischen der Streu
  W[9] += W[1] * smoothstep(60.0, 120.0, y) * 0.3;
  // Wasser: Ufer, Flussbett, Meeresgrund
  float depth = vAux.x;
  float wl = y + depth;
  float isSea = 1.0 - smoothstep(0.08, 0.3, wl);
  float under = smoothstep(-0.1, 0.4, depth);
  float shore = smoothstep(-1.6, -0.05, depth) * (1.0 - under);
  float nearRiver = 1.0 - smoothstep(20.0, 40.0, vAux.y);
  float inland = 1.0 - isSea;
  W[8] += under * inland * (0.6 + 0.8 * m2) + shore * inland * nearRiver * 1.2;
  W[3] += under * inland * (1.0 - m2) * 0.6;
  W[4] += under * isSea * 1.5 + shore * isSea * 0.5;
  for (int i = 0; i < 8; i++) if (i != 3 && i != 4) W[i] *= 1.0 - under * 0.9;
  // Schnee über der Schneegrenze auf flachen Stellen
  float snowLine = 228.0 + (m1 - 0.5) * 90.0;
  float sn = smoothstep(snowLine - 12.0, snowLine + 30.0, y) * smoothstep(0.62, 0.32, slope);
  W[6] = max(W[6], sn * 1.4);
  // Klippen
  float cliff = smoothstep(0.30, 0.50, slope + (m2 - 0.5) * 0.12);
  for (int i = 0; i < 10; i++) W[i] *= 1.0 - cliff;
  // drei stärkste Ebenen suchen
  int i0 = 0, i1 = 1, i2 = 2; float w0 = -1.0, w1 = -1.0, w2 = -1.0;
  for (int i = 0; i < 10; i++) {
    float w = W[i];
    if (w > w0) { w2 = w1; i2 = i1; w1 = w0; i1 = i0; w0 = w; i0 = i; }
    else if (w > w1) { w2 = w1; i2 = i1; w1 = w; i1 = i; }
    else if (w > w2) { w2 = w; i2 = i; }
  }
  vec4 Aa, Na, Ab = vec4(0.0), Nb = vec4(0.5, 0.5, 0.9, 1.0), Ac = vec4(0.0), Nc = vec4(0.5, 0.5, 0.9, 1.0);
  terrSample(float(i0), xz, nearW, farW, Aa, Na);
  if (w1 > 0.02) terrSample(float(i1), xz, nearW, farW, Ab, Nb); else w1 = 0.0;
  if (w2 > 0.04) terrSample(float(i2), xz, nearW, farW, Ac, Nc); else w2 = 0.0;
  // Felsen an Klippen: triplanar
  vec4 Ar = vec4(0.0), Nr = vec4(0.5, 0.5, 0.9, 1.0);
  vec3 rockPert = vec3(0.0);
  if (cliff > 0.01) {
    vec3 bw = pow(abs(Nw), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
    vec3 p = vTW * (1.0 / 9.0);
    vec4 ax = texture(uTA, vec3(p.zy, 5.0)), nx = texture(uTN, vec3(p.zy, 5.0));
    vec4 ay = texture(uTA, vec3(p.xz, 5.0)), ny = texture(uTN, vec3(p.xz, 5.0));
    vec4 az = texture(uTA, vec3(p.xy, 5.0)), nz = texture(uTN, vec3(p.xy, 5.0));
    Ar = ax * bw.x + ay * bw.y + az * bw.z;
    Nr = nx * bw.x + ny * bw.y + nz * bw.z;
    vec2 tx = nx.xy * 2.0 - 1.0, ty = ny.xy * 2.0 - 1.0, tz = nz.xy * 2.0 - 1.0;
    rockPert = vec3(0.0, tx.y, tx.x) * bw.x + vec3(ty.x, 0.0, ty.y) * bw.y + vec3(tz.x, tz.y, 0.0) * bw.z;
    // weitere Maßstab gegen Wiederholung
    vec4 ay2 = texture(uTA, vec3(TR1 * p.xz * 0.27, 5.0));
    Ar.rgb *= 0.75 + 0.5 * ay2.a;
  }
  // Höhenbasierte Überblendung
  float k = 0.55, dep = 0.18;
  float ha = w0 + Aa.a * k, hb = w1 > 0.0 ? w1 + Ab.a * k : -9.0, hc = w2 > 0.0 ? w2 + Ac.a * k : -9.0;
  float hr = cliff > 0.01 ? cliff * 1.2 + Ar.a * k : -9.0;
  float hm = max(max(ha, hb), max(hc, hr)) - dep;
  float ba = max(ha - hm, 0.0), bb = max(hb - hm, 0.0), bc = max(hc - hm, 0.0), br = max(hr - hm, 0.0);
  float bs = ba + bb + bc + br + 1e-5;
  ba /= bs; bb /= bs; bc /= bs; br /= bs;
  // Gesteinsfarbe je nach Gegend (Vulkan dunkel, Küste sandig, Gebirge grau)
  vec3 rockTint = mix(vec3(1.0), vec3(0.42, 0.38, 0.37), smoothstep(0.2, 0.6, B4.w + A4.w * 0.0));
  rockTint *= mix(vec3(1.0), vec3(1.12, 1.02, 0.82), smoothstep(0.2, 0.7, B4.x + isSea * 0.3));
  rockTint *= mix(vec3(1.0), vec3(0.9, 0.86, 0.8), smoothstep(0.3, 0.7, A4.z + A4.y));
  Ar.rgb *= rockTint;
  vec3 alb = Aa.rgb * ba + Ab.rgb * bb + Ac.rgb * bc + Ar.rgb * br;
  vec4 nn = Na * ba + Nb * bb + Nc * bc + Nr * br;
  // Schneereste in Felsspalten oberhalb der Schneegrenze
  float snowRock = smoothstep(snowLine - 20.0, snowLine + 60.0, y) * br * smoothstep(0.55, 0.35, Ar.a) * smoothstep(0.85, 0.5, slope);
  alb = mix(alb, vec3(0.82, 0.86, 0.92), snowRock);
  terrSnow = (i0 == 6 ? ba : 0.0) + (i1 == 6 ? bb : 0.0) + (i2 == 6 ? bc : 0.0) + snowRock;
  // Großflächige Farbvariation
  float isGrass = (i0 == 0 ? ba : 0.0) + (i1 == 0 ? bb : 0.0) + (i2 == 0 ? bc : 0.0);
  alb *= 0.86 + 0.28 * m1;
  vec3 dryG = alb * vec3(1.18, 1.05, 0.72), lushG = alb * vec3(0.82, 1.02, 0.78);
  alb = mix(alb, mix(lushG, dryG, smoothstep(0.35, 0.75, m2)), isGrass * 0.7);
  alb = mix(alb, alb * vec3(0.85, 1.0, 0.8), isGrass * nearRiver * 0.6);
  // Normale
  vec2 tn = nn.xy * 2.0 - 1.0;
  float ns = mix(1.0, 0.35, farW);
  vec3 pert = vec3(tn.x, 0.0, tn.y) * (1.0 - br) + rockPert * br * 1.4;
  terrNW = normalize(Nw + pert * ns * 0.9);
  terrRough = nn.b;
  terrAO = mix(1.0, nn.a, 0.6) * clamp(1.0 + vAux.z * 0.12, 0.55, 1.0);
  // Nässe: Ufer und Regen
  float wet = max(shore * (1.0 - smoothstep(-0.6, -1.6, depth) * 0.0), uWet * smoothstep(0.5, 0.15, slope) * 0.8) * (1.0 - terrSnow);
  wet = max(wet, under);
  alb *= mix(1.0, 0.58, wet);
  terrRough = mix(terrRough, 0.22, wet * 0.85);
  diffuseColor.rgb *= alb;
  terrCloud = cloudShadowAt(vTW, uLightDir);
}
`;

const FRAG_UNDER = /* glsl */`
{
  float depth = vAux.x;
  if (depth > 0.0) {
    float wl = vTW.y + depth;
    float isSea = 1.0 - smoothstep(0.08, 0.3, wl);
    vec3 sig = mix(vec3(0.55, 0.24, 0.30), vec3(0.34, 0.075, 0.055), isSea);
    vec3 rd = normalize(vTW - cameraPosition);
    float c = caustic(vTW.xz * 0.6 + uLightDir.xz * depth * 0.3, uTime * 1.3) * smoothstep(0.0, 0.6, depth);
    vec3 Tsun = exp(-sig * depth / max(uLightDir.y, 0.2));
    outgoingLight += diffuseColor.rgb * uSunColor * c * Tsun * max(uLightDir.y, 0.0) * 0.35 * terrCloud;
    if (cameraPosition.y > wl) {
      float L = depth / max(-rd.y, 0.04);
      L = min(L, terrDist);
      vec3 T = exp(-sig * (L + depth * 0.6));
      vec3 sc = uAtmWaterColT.rgb * mix(vec3(1.1, 1.05, 0.45), vec3(1.0), isSea);
      outgoingLight = outgoingLight * T + sc * (1.0 - exp(-sig * L));
    } else {
      outgoingLight *= exp(-sig * depth * 0.6);
    }
  }
  // Glitzern im Schnee
  if (terrSnow > 0.3) {
    vec3 rd = normalize(vTW - cameraPosition);
    float g = thash(floor(vTW.xz * 45.0 + rd.xz * 9.0));
    float sp = step(0.9975, g) * max(dot(terrNW, uLightDir), 0.0) * terrCloud;
    outgoingLight += uSunColor * sp * terrSnow * 2.5 * (1.0 - smoothstep(10.0, 40.0, terrDist));
  }
}
`;

export function createTerrainMaterial(engine, world) {
  const tex = getTerrainTextures(engine.renderer);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  mat.name = 'gelaende';
  mat.defines = { ATM_NO_SEA_TINT: '' };
  const uniforms = {
    uTA: { value: tex.albedo }, uTN: { value: tex.normal },
    uSunDir: SKYU.uSunDir, uSunColor: SKYU.uSunColor, uLightDir: SKYU.uLightDir, uTime: SKYU.uTime, uWet: SKYU.uWet,
    uCloudTex: SKYU.uCloudTex, uCloudP: SKYU.uCloudP,
    uAtmWaterColT: ATMOS.uAtmWaterCol,
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + VERT_MAIN);
    const lightsBegin = THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= terrCloud;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', FRAG_SPLAT)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = terrRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(terrNW, 0.0)).xyz);')
      .replace('#include <lights_fragment_begin>', lightsBegin)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= terrAO; reflectedLight.indirectSpecular *= terrAO;')
      .replace('#include <opaque_fragment>', FRAG_UNDER + '\n#include <opaque_fragment>');
  };
  return mat;
}
