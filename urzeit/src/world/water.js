// Wasser für Urzeit: Meer mit Gerstner-Wellen und Brandung, Flüsse und Seen aus world.water (mit Fließrichtung,
// Stromschnellen und Wasserfällen), Gischt, Lava-See im Vulkankrater mit Rauch, Ansicht von unten (Unterwasser).
//   const water = new Water(engine, world, sky); water.update(dt, camera, { underwater })
// Die Färbung des Untergrunds (Absorption, Kaustiken) macht das Geländematerial; die Wasseroberfläche
// liefert Spiegelung (Himmel, Wolken, Sonnenglitzern), Schaum und in großer Tiefe die Wasserfarbe.
import * as THREE from 'three';
import { SKYU, ATMOS, CLOUD_GLSL, LUT_FUNCS, CLOUD_H } from './sky.js';
import { getHeightTexture, HEIGHT_GLSL } from './tex/worldTex.js';
import { getWaterTexture } from './tex/waterTex.js';
import { NOISE_GLSL } from './tex/glsl.js';

const COMMON = /* glsl */`
uniform sampler2D uSkyLUT;
uniform sampler2D uWaterTex;
uniform vec3 uSunDir;
uniform vec3 uLightDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmb;
uniform float uTime;
uniform vec4 uWind;
uniform vec4 uWaterC;
uniform float uUnderCam;
${CLOUD_GLSL}
${HEIGHT_GLSL}
${LUT_FUNCS}
vec3 skyRefl(vec3 R) {
  R.y = max(R.y, 0.035);
  R = normalize(R);
  vec3 s = texture(uSkyLUT, skyLutUV(R)).rgb;
  float t = (${CLOUD_H.toFixed(1)} - cameraPosition.y) / max(R.y, 0.03);
  float d = cloudDensity(cameraPosition.xz + R.xz * t) * smoothstep(0.0, 0.12, R.y);
  vec3 cc = uSkyAmb * 1.5 + uSunColor * 0.1;
  return mix(s, cc, d * 0.85);
}
vec3 sunSpec(vec3 N, vec3 V, float rough) {
  vec3 L = uLightDir;
  vec3 H = normalize(V + L);
  float nh = max(dot(N, H), 0.0), nl = max(dot(N, L), 0.0), lh = max(dot(L, H), 0.05);
  float a = rough * rough, a2 = a * a;
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * dd * dd);
  float F = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  return uSunColor * min(D * F * 0.25 / (lh * lh) * nl, 60.0);
}
float fresnelW(float c) { return 0.02 + 0.98 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
`;

// ---------------------------------------------------------------------------
// Meer
// ---------------------------------------------------------------------------
const WAVES = /* glsl */`
// Richtung (Winkel relativ zum Wind), Wellenlänge, Steilheit
const int NWV = 5;
const vec3 WV[5] = vec3[5](vec3(0.0, 34.0, 0.16), vec3(0.55, 21.0, 0.15), vec3(-0.45, 13.0, 0.13), vec3(1.1, 7.5, 0.10), vec3(-1.0, 4.6, 0.08));
void waves(vec2 p, float amp, float t, inout vec3 disp, inout vec3 T, inout vec3 B) {
  float wa = atan(uWind.y, uWind.x);
  for (int i = 0; i < NWV; i++) {
    vec3 w = WV[i];
    float a = wa + w.x;
    vec2 d = vec2(cos(a), sin(a));
    float k = 6.2831853 / w.y;
    float c = sqrt(9.81 / k);
    float s = w.z * amp;
    float f = k * (dot(d, p) - c * t) + float(i) * 1.7;
    float sf = sin(f), cf = cos(f);
    float A = s / k;
    disp += vec3(d.x * A * cf, A * sf, d.y * A * cf);
    T += vec3(-d.x * d.x * s * sf, d.x * s * cf, -d.x * d.y * s * sf);
    B += vec3(-d.x * d.y * s * sf, d.y * s * cf, -d.y * d.y * s * sf);
  }
}
`;

const OCEAN_VERT = /* glsl */`
uniform vec3 uCam;
uniform float uTime;
uniform vec4 uWind;
uniform highp sampler2D uHeightTex;
uniform vec3 uHInfo;
varying vec3 vWP;
varying vec2 vXZ;
varying float vAmp;
#include <fog_pars_vertex>
float terrHv(vec2 xz) {
  vec2 f = clamp((xz + uHInfo.x) / uHInfo.y, vec2(0.0), vec2(uHInfo.z - 1.001));
  ivec2 i = ivec2(floor(f)); vec2 t = f - vec2(i);
  float a = texelFetch(uHeightTex, i, 0).r, b = texelFetch(uHeightTex, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uHeightTex, i + ivec2(0, 1), 0).r, d = texelFetch(uHeightTex, i + ivec2(1, 1), 0).r;
  vec2 o = max(abs(xz) - uHInfo.x, 0.0);
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y) - (o.x + o.y) * 0.08;
}
${WAVES}
void main() {
  vec2 xz = position.xz + uCam.xz;
  float depth = -terrHv(xz);
  float dist = length(xz - uCam.xz);
  float open = smoothstep(1150.0, 1420.0, length(xz));
  float amp = smoothstep(-0.3, 7.0, depth) * (0.35 + 0.65 * open) * (0.6 + 0.8 * uWind.z);
  vAmp = amp;
  float vf = 1.0 - smoothstep(220.0, 520.0, dist);
  vec3 disp = vec3(0.0), T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0);
  if (vf > 0.0) waves(xz, amp * vf, uTime, disp, T, B);
  vec3 wp = vec3(xz.x, 0.0, xz.y) + disp;
  vWP = wp; vXZ = xz;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const OCEAN_FRAG = /* glsl */`
varying vec3 vWP;
varying vec2 vXZ;
varying float vAmp;
${COMMON}
${WAVES}
#include <fog_pars_fragment>
void main() {
  vec3 V = cameraPosition - vWP;
  float dist = length(V); V /= dist;
  float depth = -terrH(vXZ);
  float fadeW = 1.0 - smoothstep(300.0, 1600.0, dist);
  vec3 disp = vec3(0.0), T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0);
  waves(vXZ, vAmp * fadeW, uTime, disp, T, B);
  vec3 N = normalize(cross(B, T));
  // feine Wellen (zwei Lagen, gegeneinander laufend)
  vec2 wd = uWind.xy;
  vec2 u1 = vXZ / 6.5 + wd * uTime * 0.045;
  vec2 u2 = mat2(0.8, -0.6, 0.6, 0.8) * vXZ / 15.0 - vec2(-wd.y, wd.x) * uTime * 0.03;
  vec4 t1 = texture(uWaterTex, u1), t2 = texture(uWaterTex, u2);
  vec2 dn = (t1.xy * 2.0 - 1.0) * 0.6 + (t2.xy * 2.0 - 1.0) * 0.5;
  float dStr = (0.22 + 0.2 * uWind.z) * (1.0 - smoothstep(30.0, 700.0, dist) * 0.8);
  N = normalize(N + vec3(dn.x, 0.0, dn.y) * dStr);
  if (!gl_FrontFacing) {
    // von unten: Snellius-Fenster und Totalreflexion
    vec3 I = -V;
    vec3 Nd = -N;
    vec3 Rf = refract(I, -Nd, 1.333);
    vec3 col;
    if (dot(Rf, Rf) < 0.01) col = uWaterC.rgb * 1.2;
    else col = mix(uWaterC.rgb, skyRefl(Rf) * 0.8, smoothstep(0.0, 0.3, Rf.y));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  float NV = max(dot(N, V), 0.0);
  float F = fresnelW(NV);
  vec3 R = reflect(-V, N);
  float rough = 0.05 + smoothstep(50.0, 1500.0, dist) * 0.16;
  vec3 refl = skyRefl(R) * 0.9;
  vec3 spec = sunSpec(N, V, rough) * smoothstep(-0.02, 0.05, uLightDir.y);
  // Schaum: Brandung an der Küste und Schaumkronen auf Wellenkämmen
  float open = smoothstep(1150.0, 1420.0, length(vXZ));
  vec4 ft = texture(uWaterTex, vXZ / 5.0 + wd * uTime * 0.02);
  vec4 ft2 = texture(uWaterTex, vXZ / 11.0 - wd * uTime * 0.015 + 0.3);
  float foamPat = ft.a * 0.6 + ft2.a * 0.4;
  float shore = 1.0 - smoothstep(0.0, 0.45, depth);
  float bands = smoothstep(0.75, 0.98, sin(depth * 4.5 - uTime * 1.1 + ft2.b * 5.0) * 0.5 + 0.5) * smoothstep(0.05, 0.3, depth) * (1.0 - smoothstep(0.5, 1.3, depth));
  float foam = clamp(shore * 0.6 + bands * 0.7 * open, 0.0, 1.0) * smoothstep(0.35, 0.7, foamPat + shore * 0.25);
  float crest = clamp(disp.y / max(vAmp * 1.8, 0.05), 0.0, 1.0);
  foam = max(foam, smoothstep(0.85, 1.0, crest) * smoothstep(0.55, 0.8, foamPat) * smoothstep(0.45, 0.9, uWind.z) * 0.6);
  foam = clamp(foam, 0.0, 1.0) * fadeW;
  // Licht auf dem Schaum
  vec3 foamCol = (uSunColor * max(uLightDir.y, 0.0) * 0.8 + uSkyAmb * 2.2) * 0.85;
  // Durchscheinen der Wellenkämme (gegen die Sonne)
  float sss = pow(max(dot(-V, uLightDir) * 0.5 + 0.5, 0.0), 4.0) * crest * 0.6;
  vec3 body = uWaterC.rgb * (1.0 + sss * 3.0) * vec3(0.8, 1.05, 1.1);
  // Tiefe: im tiefen Wasser deckt die Oberfläche ganz (keine Welt darunter)
  float opq = smoothstep(18.0, 60.0, depth);
  float edge = smoothstep(-0.05, 0.25, depth + disp.y * 0.6);
  vec3 prem = refl * F + spec + body * (1.0 - F) * opq + body * sss * (1.0 - opq) * 0.5;
  float a = F + (1.0 - F) * opq;
  prem = prem * (1.0 - foam) + foamCol * foam;
  a = a * (1.0 - foam) + foam;
  a = clamp(a, 0.0, 1.0) * edge;
  prem *= edge;
  vec3 straight = prem / max(a, 1e-3);
  gl_FragColor = vec4(straight, max(a, 0.001));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}
`;

// ---------------------------------------------------------------------------
// Flüsse und Seen
// ---------------------------------------------------------------------------
const RIVER_VERT = /* glsl */`
attribute vec3 aFlow; // xz Strömung (m/s), y Steilheit 0..1
varying vec3 vWP;
varying vec3 vFlow;
varying vec3 vNrm;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz; vFlow = aFlow; vNrm = normal;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const RIVER_FRAG = /* glsl */`
varying vec3 vWP;
varying vec3 vFlow;
varying vec3 vNrm;
${COMMON}
#include <fog_pars_fragment>
void main() {
  vec3 V = cameraPosition - vWP;
  float dist = length(V); V /= dist;
  vec2 fl = vFlow.xz;
  float speed = length(fl);
  float steep = vFlow.y;
  vec3 Ng = normalize(vNrm);
  // Strömungs-Normalen (zwei Phasen, überblendet)
  float ph0 = fract(uTime * 0.22), ph1 = fract(uTime * 0.22 + 0.5);
  float wb = abs(ph0 - 0.5) * 2.0;
  vec2 xz = vWP.xz;
  vec2 ua = xz / 4.5 - fl * ph0 * 4.5 / 4.5, ub = xz / 4.5 - fl * ph1 * 4.5 / 4.5 + 0.47;
  vec4 ta = texture(uWaterTex, ua), tb = texture(uWaterTex, ub);
  vec4 tw = mix(ta, tb, wb);
  vec4 tl = texture(uWaterTex, xz / 11.0 + uWind.xy * uTime * 0.03);
  vec2 dn = (tw.xy * 2.0 - 1.0) * (0.25 + min(speed, 3.0) * 0.25) + (tl.xy * 2.0 - 1.0) * 0.25;
  vec3 N = normalize(Ng + vec3(dn.x, 0.0, dn.y) * (1.0 - smoothstep(60.0, 600.0, dist) * 0.7));
  float NV = max(dot(N, V), 0.0);
  float F = fresnelW(NV);
  vec3 refl = skyRefl(reflect(-V, N)) * 0.8;
  vec3 spec = sunSpec(N, V, 0.06) * smoothstep(-0.02, 0.05, uLightDir.y);
  // Schaum: Stromschnellen, Wasserfälle, Ufer
  float depth = vWP.y - terrH(xz);
  float fallFoam = smoothstep(0.15, 0.5, steep);
  vec2 fuv = fallFoam > 0.01 ? vec2(dot(xz, vec2(-fl.y, fl.x)) / max(speed, 0.1) * 0.35, vWP.y * 0.25 + uTime * 2.2) : xz / 3.0 - fl * uTime * 0.35;
  vec4 ft = texture(uWaterTex, fuv);
  float rapids = smoothstep(1.4, 3.0, speed) * 0.6 + fallFoam;
  float shoreF = (1.0 - smoothstep(0.0, 0.5, depth)) * 0.35;
  float foam = clamp(rapids + shoreF, 0.0, 1.0) * smoothstep(0.35, 0.75, ft.a + rapids * 0.3);
  foam = max(foam, fallFoam * 0.75);
  vec3 foamCol = (uSunColor * max(uLightDir.y, 0.0) * 0.75 + uSkyAmb * 2.2) * 0.85;
  vec3 body = uWaterC.rgb * vec3(0.9, 1.15, 0.85);
  float opq = smoothstep(4.0, 14.0, depth) * 0.6 + fallFoam * 0.3;
  vec3 prem = refl * F + spec + body * (1.0 - F) * opq;
  float a = F + (1.0 - F) * opq;
  prem = prem * (1.0 - foam) + foamCol * foam;
  a = a * (1.0 - foam) + foam;
  float edge = smoothstep(-0.02, 0.18, depth);
  a = clamp(a, 0.0, 1.0) * edge; prem *= edge;
  gl_FragColor = vec4(prem / max(a, 1e-3), max(a, 0.001));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}
`;

// ---------------------------------------------------------------------------
// Lava
// ---------------------------------------------------------------------------
const LAVA_VERT = /* glsl */`
varying vec3 vWP;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const LAVA_FRAG = /* glsl */`
uniform float uTime;
uniform vec3 uCenter;
varying vec3 vWP;
${NOISE_GLSL}
#include <fog_pars_fragment>
vec3 worl(vec2 x) {
  vec2 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(y));
    vec2 o = hash22(i + g); o = 0.5 + 0.4 * sin(uTime * 0.15 + 6.28 * o);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(i + g); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
void main() {
  vec2 p = vWP.xz - uCenter.xz;
  float r = length(p);
  vec2 sw = vec2(-p.y, p.x) / max(r, 1.0) * uTime * 0.25;
  vec2 q = (p + sw) / 5.5;
  q += 0.4 * vec2(vnoise(q * 0.7 + uTime * 0.05), vnoise(q * 0.7 + 7.0 - uTime * 0.04));
  vec3 w = worl(q);
  float crack = 1.0 - smoothstep(0.0, 0.16, w.y - w.x);
  float pulse = 0.6 + 0.4 * sin(uTime * 0.8 + w.z * 20.0);
  float n = vnoise(p * 0.9 + uTime * 0.3) * 0.6 + vnoise(p * 2.7 - uTime * 0.2) * 0.4;
  float heat = clamp(crack * (0.7 + 0.5 * pulse) + smoothstep(0.62, 0.9, n) * 0.5 + smoothstep(38.0, 46.0, r) * 0.8, 0.0, 1.4);
  vec3 crust = mix(vec3(0.025, 0.018, 0.016), vec3(0.08, 0.04, 0.03), w.z) * (0.7 + 0.6 * n);
  vec3 glow = mix(vec3(2.2, 0.35, 0.05), vec3(6.0, 2.6, 0.6), smoothstep(0.6, 1.2, heat));
  vec3 col = mix(crust, glow, smoothstep(0.25, 0.9, heat));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// ---------------------------------------------------------------------------
// Gischt und Rauch (Billboards)
// ---------------------------------------------------------------------------
const PUFF_VERT = /* glsl */`
attribute vec4 aPos;   // xyz Ursprung, w Art (0 Gischt, 1 Rauch, 2 Dampf)
attribute vec4 aSeed;  // x Phase, y Größe, z Geschwindigkeit, w Seitwärts
uniform float uTime;
uniform vec4 uWind;
varying vec2 vUv;
varying float vA;
varying float vKind;
varying float vLife;
#include <fog_pars_vertex>
void main() {
  float kind = aPos.w;
  float life = kind < 0.5 ? 2.2 : 14.0;
  float t = fract(uTime / life + aSeed.x);
  vec3 p = aPos.xyz;
  vec2 side = vec2(cos(aSeed.w * 6.28), sin(aSeed.w * 6.28));
  float size;
  if (kind < 0.5) {
    p += vec3(side.x * t * 4.0, t * aSeed.z * 5.0 - t * t * 2.0, side.y * t * 4.0);
    size = aSeed.y * (0.7 + t * 2.2);
    vA = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.5, 1.0, t)) * 0.5;
  } else {
    p += vec3(side.x * t * 10.0 + uWind.x * t * 40.0, t * 85.0 * aSeed.z, side.y * t * 10.0 + uWind.y * t * 40.0);
    size = aSeed.y * (1.0 + t * 3.0);
    vA = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.4, 1.0, t)) * (kind > 1.5 ? 0.25 : 0.42);
  }
  vKind = kind; vLife = t;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = p + (camR * (position.x - 0.5) + camU * (position.y - 0.5)) * size;
  vUv = position.xy;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  vA *= 1.0 - smoothstep(500.0, 900.0, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const PUFF_FRAG = /* glsl */`
uniform vec3 uSunColor;
uniform vec3 uSkyAmb;
uniform vec3 uLightDir;
varying vec2 vUv;
varying float vA;
varying float vKind;
varying float vLife;
${NOISE_GLSL}
#include <fog_pars_fragment>
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float n = vnoise(vUv * 4.0 + vLife * 3.0 + vKind * 5.0) * 0.5 + vnoise(vUv * 9.0 - vLife * 2.0) * 0.5;
  float m = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.6);
  float a = m * vA;
  if (a < 0.003) discard;
  vec3 light = uSunColor * max(uLightDir.y, 0.0) * 0.55 + uSkyAmb * 2.4;
  vec3 col = vKind < 0.5 ? light * 0.95 : vKind < 1.5 ? light * 0.28 + vec3(0.25, 0.05, 0.0) * smoothstep(0.3, 0.0, vLife) : light * 0.8;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// ---------------------------------------------------------------------------
export class Water {
  constructor(engine, world, sky) {
    this.engine = engine;
    this.world = world;
    this.sky = sky;
    const scene = engine.scene, renderer = engine.renderer;
    const ht = getHeightTexture(world);
    const wtex = getWaterTexture(renderer);
    this.group = new THREE.Group();
    this.group.name = 'wasser';
    scene.add(this.group);
    const fogU = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    Object.assign(fogU, ATMOS); // geteilte Werte wieder verknüpfen
    this.u = {
      ...fogU,
      uSkyLUT: SKYU.uSkyLUT, uWaterTex: { value: wtex }, uSunDir: SKYU.uSunDir, uLightDir: SKYU.uLightDir, uSunColor: SKYU.uSunColor,
      uSkyAmb: SKYU.uSkyAmb, uTime: SKYU.uTime, uWind: SKYU.uWind, uWaterC: ATMOS.uAtmWaterCol, uUnderCam: { value: 0 },
      uCloudTex: SKYU.uCloudTex, uCloudP: SKYU.uCloudP, uHeightTex: { value: ht.tex }, uHInfo: { value: ht.info },
      uCam: { value: new THREE.Vector3() },
    };

    // Meer: Polarraster um die Kamera (fein nah, grob bis zum Horizont)
    this.ocean = new THREE.Mesh(oceanGeometry(), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG, fog: true, transparent: true,
      depthWrite: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.ocean.frustumCulled = false;
    this.ocean.renderOrder = 2;
    this.ocean.name = 'meer';
    this.group.add(this.ocean);

    // Flüsse und Seen
    const rg = buildRiverGeometry(world);
    this.falls = rg.userData.falls;
    this.river = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: RIVER_VERT, fragmentShader: RIVER_FRAG, fog: true, transparent: true,
      depthWrite: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.river.renderOrder = 3;
    this.river.name = 'fluesse';
    this.group.add(this.river);

    // Lava
    const v = world.volcano;
    const lavaU = { ...fogU, uTime: SKYU.uTime, uCenter: { value: new THREE.Vector3(v.x, v.lavaLevel, v.z) } };
    const lg = new THREE.CircleGeometry(47, 72, 0, Math.PI * 2);
    lg.rotateX(-Math.PI / 2);
    this.lava = new THREE.Mesh(lg, new THREE.ShaderMaterial({ uniforms: lavaU, vertexShader: LAVA_VERT, fragmentShader: LAVA_FRAG, fog: true }));
    this.lava.position.set(v.x, v.lavaLevel + 0.15, v.z);
    this.lava.name = 'lava';
    this.group.add(this.lava);

    // Gischt an Wasserfällen, Rauch über der Lava
    this.puffs = buildPuffs(world, this.falls);
    const pu = { ...fogU, uTime: SKYU.uTime, uWind: SKYU.uWind, uSunColor: SKYU.uSunColor, uSkyAmb: SKYU.uSkyAmb, uLightDir: SKYU.uLightDir };
    this.puffMesh = new THREE.Mesh(this.puffs, new THREE.ShaderMaterial({
      uniforms: pu, vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, fog: true, transparent: true, depthWrite: false,
    }));
    this.puffMesh.frustumCulled = false;
    this.puffMesh.renderOrder = 5;
    this.puffMesh.name = 'gischt';
    this.group.add(this.puffMesh);
    this.underwater = false;
  }

  update(dt, camera, o = {}) {
    this.u.uCam.value.set(camera.position.x, 0, camera.position.z);
    this.underwater = !!o.underwater;
    this.u.uUnderCam.value = this.underwater ? 1 : 0;
    // Lava und Rauch nur in der Nähe zeichnen
    const v = this.world.volcano;
    const dv = Math.hypot(camera.position.x - v.x, camera.position.z - v.z);
    this.lava.visible = dv < 2600;
  }
}

function oceanGeometry() {
  const SEG = 160, RINGS = 92;
  const pos = [], idx = [];
  pos.push(0, 0, 0);
  const radius = (k) => 0.55 * (Math.pow(1.088, k) - 1) / 0.088;
  for (let k = 1; k <= RINGS; k++) {
    const r = Math.min(radius(k), 9000);
    for (let s = 0; s < SEG; s++) { const a = s / SEG * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  }
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let k = 1; k < RINGS; k++) {
    const a0 = 1 + (k - 1) * SEG, a1 = 1 + k * SEG;
    for (let s = 0; s < SEG; s++) {
      const s1 = (s + 1) % SEG;
      idx.push(a0 + s, a0 + s1, a1 + s, a0 + s1, a1 + s1, a1 + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// Netz aus dem Wasserraster (4-m-Raster), Höhe = Wasserspiegel, Strömung aus den Flussläufen
function buildRiverGeometry(world) {
  const N = world.N, H = world.half, C = world.cell, W = world.water, h = world.h;
  const S = 2; // jede 2. Zelle → 4 m
  const M = Math.floor((N - 1) / S) + 1;
  const lvl = new Float32Array(M * M).fill(-1e4);
  const wet = new Uint8Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const k = (j * S) * N + i * S;
    // höchster Wasserstand in der Umgebung der groben Zelle
    let best = -1e4, under = false;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = Math.min(N - 1, Math.max(0, i * S + di)), jj = Math.min(N - 1, Math.max(0, j * S + dj));
      const kk = jj * N + ii;
      if (W[kk] > 0.35) { if (W[kk] > best) best = W[kk]; if (W[kk] > h[kk] - 0.05) under = true; }
    }
    lvl[j * M + i] = best;
    wet[j * M + i] = under ? 1 : 0;
  }
  // Seen: Flusspegel im See auf den Seespiegel begrenzen (sonst erhöhter Streifen quer über den See)
  for (const L of world.lakes) {
    const r = L.r * 1.3 + 8;
    for (let j = Math.max(0, Math.floor((L.z - r + H) / (S * C))); j <= Math.min(M - 1, Math.ceil((L.z + r + H) / (S * C))); j++)
      for (let i = Math.max(0, Math.floor((L.x - r + H) / (S * C))); i <= Math.min(M - 1, Math.ceil((L.x + r + H) / (S * C))); i++) {
        const x = -H + i * S * C, z = -H + j * S * C;
        if (Math.hypot(x - L.x, z - L.z) < r && lvl[j * M + i] > L.level + 0.2) lvl[j * M + i] = L.level;
      }
  }
  // Rand: Ecken ohne Wasser bekommen den Stand des Nachbarn
  const lv2 = lvl.slice();
  for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
    const k = j * M + i;
    if (lvl[k] > -1e3) continue;
    let best = -1e4;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = lvl[k + dj * M + di]; if (v > best) best = v; }
    lv2[k] = best;
  }
  // Flusspunkte für Strömung (Raster 32 m)
  const G = 32, GN = Math.ceil(world.size / G);
  const buckets = new Map();
  const rp = [];
  for (const r of world.rivers) {
    for (let i = 0; i < r.pts.length; i++) {
      const p = r.pts[i], q = r.pts[Math.min(r.pts.length - 1, i + 1)], o = r.pts[Math.max(0, i - 1)];
      let dx = q.x - o.x, dz = q.z - o.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const slope = Math.max(0, (o.y - q.y) / Math.max(l, 1));
      const sp = Math.min(3.5, 0.5 + slope * 25);
      const e = { x: p.x, z: p.z, w: p.w, fx: dx * sp, fz: dz * sp };
      rp.push(e);
      const key = Math.floor((p.z + H) / G) * GN + Math.floor((p.x + H) / G);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(e);
    }
  }
  const flowAt = (x, z) => {
    const cx = Math.floor((x + H) / G), cz = Math.floor((z + H) / G);
    let best = null, bd = 1e9;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const arr = buckets.get((cz + a) * GN + cx + b); if (!arr) continue;
      for (const e of arr) { const d = (e.x - x) ** 2 + (e.z - z) ** 2; if (d < bd) { bd = d; best = e; } }
    }
    if (!best || Math.sqrt(bd) > best.w + 14) return [0, 0];
    return [best.fx, best.fz];
  };
  const pos = [], nor = [], flow = [], idx = [];
  const vmap = new Int32Array(M * M).fill(-1);
  const vert = (i, j) => {
    const k = j * M + i;
    if (vmap[k] >= 0) return vmap[k];
    const x = -H + i * S * C, z = -H + j * S * C, y = lv2[k];
    vmap[k] = pos.length / 3;
    pos.push(x, y, z);
    const [fx, fz] = flowAt(x, z);
    flow.push(fx, 0, fz);
    nor.push(0, 1, 0);
    return vmap[k];
  };
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) {
    const k = j * M + i;
    if (!(wet[k] || wet[k + 1] || wet[k + M] || wet[k + M + 1])) continue;
    if (lv2[k] < -1e3 || lv2[k + 1] < -1e3 || lv2[k + M] < -1e3 || lv2[k + M + 1] < -1e3) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
    idx.push(a, c, b, b, c, d);
  }
  // Normalen und Steilheit (Wasserfälle)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let v = 0; v < n.count; v++) {
    let ny = n.getY(v);
    if (ny < 0) { n.setXYZ(v, -n.getX(v), -ny, -n.getZ(v)); ny = -ny; }
    flow[v * 3 + 1] = Math.min(1, Math.max(0, (0.97 - ny) * 3));
    // im Wasserfall fließt es den Hang hinab
    if (ny < 0.9) { flow[v * 3] = n.getX(v) * 4; flow[v * 3 + 2] = n.getZ(v) * 4; }
  }
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  g.computeBoundingSphere();
  // Wasserfälle finden (für Gischt): große Sprünge im Flusslauf
  const falls = [];
  for (const r of world.rivers) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i];
    if (a.y - b.y > 2.5) falls.push({ x: b.x, y: b.y, z: b.z, h: a.y - b.y, w: b.w });
  }
  g.userData.falls = falls;
  return g;
}

function buildPuffs(world, falls) {
  const P = [], S = [];
  const rnd = mulberry(77);
  for (const f of falls) {
    const n = Math.min(40, 14 + Math.floor(f.h));
    for (let i = 0; i < n; i++) {
      P.push(f.x + (rnd() - 0.5) * f.w * 1.6, f.y + 0.3, f.z + (rnd() - 0.5) * f.w * 1.6, 0);
      S.push(rnd(), 1.2 + rnd() * 1.8, 0.5 + rnd(), rnd());
    }
  }
  const v = world.volcano;
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 40;
    P.push(v.x + Math.cos(a) * r, v.lavaLevel + 1, v.z + Math.sin(a) * r, i < 34 ? 1 : 2);
    S.push(rnd(), 14 + rnd() * 18, 0.6 + rnd() * 0.6, rnd());
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(P), 4));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(S), 4));
  g.instanceCount = P.length / 4;
  return g;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
