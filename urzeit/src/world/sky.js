// Himmel, Sonne, Mond, Sterne, Wolken, Dunst und Licht für Urzeit.
//   const sky = new Sky(engine)
//   sky.update(dt, { time, camera, weather:{cloud,rain,fog}, underwater, inCave })
//   sky.sunDir, sky.dayFactor, sky.sun (DirectionalLight mit Schatten, folgt der Kamera), sky.lightLevel
//
// Das Himmelslicht wird aus einem kleinen physikalischen Atmosphärenmodell (Rayleigh, Mie, Ozon)
// berechnet: einmal auf der Grafikkarte als kleine Nachschlagetabelle (Himmelsfarbe je Richtung),
// einmal in JS für Sonnenfarbe, Umgebungslicht (Kugelflächenfunktionen) und Dunstfarbe.
// Der Dunst (scene.fog) wird für ALLE Materialien durch einen Höhennebel mit Sonnenstreuung ersetzt.
import * as THREE from 'three';
import { NOISE_GLSL } from './tex/glsl.js';
import { passMaterial, runPass, makeTarget } from './tex/gpu.js';

// ---------------------------------------------------------------------------
// Gemeinsame Uniforms (werden von Gelände, Pflanzen, Wasser, Nachbearbeitung mitbenutzt)
// Die uAtm*-Werte sind absichtlich einfache Objekte (keine Vector4), damit three.js sie beim
// Klonen der Material-Uniforms nicht kopiert: so teilen sich alle Materialien dieselben Werte.
// ---------------------------------------------------------------------------
export const ATMOS = {
  uAtmFog: { value: { x: 0, y: 0, z: 1, w: 0 } },       // x Dichte am Meer (1/m), y Höhenabfall (1/m), z max. Deckkraft, w aktiv
  uAtmSun: { value: { x: 0, y: 1, z: 0, w: 6 } },       // xyz Richtung zur Sonne, w Exponent der Sonnenstreuung
  uAtmSunCol: { value: { x: 0, y: 0, z: 0, w: 0 } },    // rgb Zusatzfarbe in Sonnenrichtung
  uAtmWater: { value: { x: 0, y: 0, z: 1, w: 1 } },     // x Kamera unter Wasser, y Wasserhöhe, z Trübung, w Meer-Tönung an
  uAtmWaterCol: { value: { x: 0.01, y: 0.06, z: 0.08, w: 0 } }, // rgb Streufarbe des Wassers
};

export const SKYU = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },     // Richtung zur Sonne
  uLightDir: { value: new THREE.Vector3(0, 1, 0) },   // Richtung des Hauptlichts (Sonne oder Mond)
  uSunColor: { value: new THREE.Color(1, 1, 1) },     // Bestrahlung durch das Hauptlicht (wie DirectionalLight.color*intensity)
  uSkyAmb: { value: new THREE.Color(0.3, 0.4, 0.5) }, // mittlere Himmelsstrahlung von oben
  uSkyHorizon: { value: new THREE.Color(0.5, 0.6, 0.7) },
  uSkyLUT: { value: null },
  uCloudTex: { value: null },
  uCloudP: { value: new THREE.Vector4(0.4, 0, 0, 0) }, // x Bedeckung, y Regen, zw Windversatz (m)
  uWind: { value: new THREE.Vector4(0.8, 0.6, 0.4, 0) }, // xy Richtung (x,z), z Stärke 0..1, w Böen
  uWet: { value: 0 },                                  // Nässe durch Regen 0..1
  uNight: { value: 0 },
};

export const CLOUD_H = 1900;

// Wolkendichte (für Himmel und Wolkenschatten auf dem Boden)
export const CLOUD_GLSL = /* glsl */`
uniform sampler2D uCloudTex;
uniform vec4 uCloudP;
float cloudDensity(vec2 xz) {
  vec2 p = (xz + uCloudP.zw) / 16000.0;
  vec4 a = texture(uCloudTex, p);
  vec4 b = texture(uCloudTex, p * 3.3 + vec2(0.37, 0.71));
  float v = a.r * 0.58 + a.g * 0.22 + b.b * 0.20;
  float c = uCloudP.x;
  return smoothstep(1.0 - c * 0.92 - 0.06, 1.0 - c * 0.92 + 0.30, v);
}
float cloudShadowAt(vec3 wp, vec3 sunDir) {
  float t = (${CLOUD_H.toFixed(1)} - wp.y) / max(sunDir.y, 0.12);
  float d = cloudDensity(wp.xz + sunDir.xz * t);
  return 1.0 - d * 0.78;
}
`;

// ---------------------------------------------------------------------------
// Dunst-Chunks für alle Materialien
// ---------------------------------------------------------------------------
let fogInstalled = false;
function installFogChunks() {
  if (fogInstalled) return;
  fogInstalled = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorldPos;
#endif
`;
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorldPos = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );
#endif
`;
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorldPos;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  uniform vec4 uAtmFog;
  uniform vec4 uAtmSun;
  uniform vec4 uAtmSunCol;
  uniform vec4 uAtmWater;
  uniform vec4 uAtmWaterCol;
  vec3 atmApplyFog( vec3 col ) {
    if ( uAtmFog.w < 0.5 ) {
      #ifdef FOG_EXP2
        float f0 = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
      #else
        float f0 = smoothstep( fogNear, fogFar, vFogDepth );
      #endif
      return mix( col, fogColor, f0 );
    }
    vec3 dv = vFogWorldPos - cameraPosition;
    float dist = length( dv );
    vec3 rd = dv / max( dist, 1e-4 );
    vec3 sig = vec3( 0.36, 0.085, 0.06 ) * uAtmWater.z;
    if ( uAtmWater.x > 0.5 ) {
      // Kamera unter Wasser
      vec3 T = exp( - sig * dist );
      return col * T + uAtmWaterCol.rgb * ( 1.0 - T );
    }
    #ifndef ATM_NO_SEA_TINT
    if ( uAtmWater.w > 0.5 && vFogWorldPos.y < uAtmWater.y && cameraPosition.y > uAtmWater.y ) {
      float L = min( ( uAtmWater.y - vFogWorldPos.y ) / max( - rd.y, 0.03 ), dist );
      vec3 T = exp( - sig * L );
      col = col * T + uAtmWaterCol.rgb * ( 1.0 - T );
    }
    #endif
    float b = uAtmFog.y;
    float k = b * rd.y * dist;
    float integ = abs( k ) > 1e-4 ? ( 1.0 - exp( - k ) ) / k : 1.0;
    float od = uAtmFog.x * exp( - b * max( cameraPosition.y, 0.0 ) ) * dist * integ;
    float f = min( 1.0 - exp( - od ), uAtmFog.z );
    float s = max( dot( rd, uAtmSun.xyz ), 0.0 );
    vec3 fc = fogColor + uAtmSunCol.rgb * pow( s, uAtmSun.w );
    return mix( col, fc, f );
  }
#endif
`;
  // Dunst vor der Tonwertabbildung im linearen HDR-Raum mischen (gleich wie Himmelskuppel und Post)
  C.tonemapping_fragment = /* glsl */`
#if defined( USE_FOG ) && ! defined( ATM_FOG_DONE )
  gl_FragColor.rgb = atmApplyFog( gl_FragColor.rgb );
  #define ATM_FOG_DONE
#endif
` + C.tonemapping_fragment;
  C.fog_fragment = /* glsl */`
#if defined( USE_FOG ) && ! defined( ATM_FOG_DONE )
  gl_FragColor.rgb = atmApplyFog( gl_FragColor.rgb );
#endif
`;
  // Schatten am Rand der Schattenkarte weich ausblenden (keine harte Kante, wo die Karte endet)
  const from = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  if (C.lights_fragment_begin.includes(from)) {
    C.lights_fragment_begin = C.lights_fragment_begin.replace(from, /* glsl */`{
      float shv = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
      vec2 shc = vDirectionalShadowCoord[ i ].xy / vDirectionalShadowCoord[ i ].w;
      vec2 she = min( shc, 1.0 - shc );
      shv = mix( 1.0, shv, smoothstep( 0.0, 0.1, min( she.x, she.y ) ) );
      #ifdef VEG_SUN_SHADOW
      atmSunShadow = min( atmSunShadow, shv );
      #endif
      directLight.color *= ( directLight.visible && receiveShadow ) ? shv : 1.0;
    }`);
  }
  // Uniforms in alle eingebauten Shader eintragen (geteilte Werte, siehe ATMOS)
  const add = (u) => { if (u && u.fogColor) Object.assign(u, ATMOS); };
  for (const k in THREE.ShaderLib) add(THREE.ShaderLib[k].uniforms);
  Object.assign(THREE.UniformsLib.fog, ATMOS);
}

// ---------------------------------------------------------------------------
// Atmosphärenmodell (Konstanten gleich in JS und GLSL)
// ---------------------------------------------------------------------------
const RG = 6360e3, RT = 6420e3;
const BR = [5.802e-6, 13.558e-6, 33.1e-6];
const BO = [0.650e-6, 1.881e-6, 0.085e-6];
const HR = 8000, HM = 1200;
const SUN_E = 3.4;      // Bestrahlungsstärke der Sonne oberhalb der Atmosphäre (three-Einheiten)
const MOON_E = 0.022;   // Mondlicht (künstlerisch hell, damit man nachts etwas sieht)
const MS_K = 0.9;       // Näherung Mehrfachstreuung
const SKY_GAIN = 1.6;   // Himmel etwas heller als reine Einfachstreuung

const ATM_GLSL = /* glsl */`
const float RG = ${RG.toFixed(1)}, RT = ${RT.toFixed(1)};
const vec3 BR = vec3(${BR.map((v) => v.toExponential(4)).join(',')});
const vec3 BO = vec3(${BO.map((v) => v.toExponential(4)).join(',')});
const float HR = ${HR.toFixed(1)}, HM = ${HM.toFixed(1)};
uniform float uMieS, uMieE, uMieG, uCamH;
vec3 atmDens(float h) { return vec3(exp(-h / HR), exp(-h / HM), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
float atmExit(vec3 p, vec3 d, float R) { float b = dot(p, d); float c = dot(p, p) - R * R; return -b + sqrt(max(b * b - c, 0.0)); }
bool atmGround(vec3 p, vec3 d, out float t) { float b = dot(p, d); float c = dot(p, p) - RG * RG; float disc = b * b - c; t = -b - sqrt(max(disc, 0.0)); return disc > 0.0 && b < 0.0 && t > 0.0; }
vec3 atmExt(vec3 od) { return BR * od.x + vec3(uMieE) * od.y + BO * od.z; }
vec3 atmLightT(vec3 p, vec3 s) {
  float tg; if (atmGround(p, s, tg)) return vec3(0.0);
  float L = atmExit(p, s, RT), dt = L / 8.0; vec3 od = vec3(0.0);
  for (int i = 0; i < 8; i++) { float a = (float(i) + 0.5) / 8.0; vec3 q = p + s * (a * a * L); od += atmDens(length(q) - RG) * (2.0 * a * L / 8.0); }
  return exp(-atmExt(od));
}
float phaseR(float c) { return 0.0596831 * (1.0 + c * c); }
float phaseM(float c, float g) { float g2 = g * g; return 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5)); }
// Himmelsstrahlung in Richtung d, beleuchtet von Lichtquelle s mit Stärke E
vec3 atmSky(vec3 d, vec3 s, float E) {
  vec3 p0 = vec3(0.0, RG + uCamH, 0.0);
  float tMax = atmExit(p0, d, RT), tg;
  bool ground = atmGround(p0, d, tg);
  if (ground) tMax = tg;
  float mu = dot(d, s);
  float pR = phaseR(mu), pM = phaseM(mu, uMieG);
  vec3 od = vec3(0.0), sum = vec3(0.0);
  const int N = 24;
  for (int i = 0; i < N; i++) {
    float a = (float(i) + 0.5) / float(N);
    float t = tMax * a * a, dt = tMax * 2.0 * a / float(N);
    vec3 p = p0 + d * t;
    vec3 dn = atmDens(length(p) - RG);
    od += dn * dt;
    vec3 Tv = exp(-atmExt(od));
    vec3 Ts = atmLightT(p, s);
    vec3 sR = BR * dn.x, sM = vec3(uMieS * dn.y);
    sum += Tv * Ts * (sR * pR + sM * pM + (sR + sM) * ${(MS_K / (4 * Math.PI)).toFixed(5)}) * dt;
  }
  vec3 L = sum * E * ${SKY_GAIN.toFixed(3)};
  if (ground) {
    vec3 pg = p0 + d * tMax;
    vec3 n = normalize(pg);
    vec3 Tv = exp(-atmExt(od));
    L += Tv * atmLightT(pg, s) * max(dot(n, s), 0.0) * E * vec3(0.06, 0.07, 0.06);
  }
  return L;
}
`;

// JS-Variante desselben Modells (für Sonnenfarbe, Umgebungslicht, Dunstfarbe)
class AtmosJS {
  constructor() { this.mieS = 3.996e-6 * 1.5; this.mieE = this.mieS * 1.11; this.g = 0.78; this.camH = 120; }
  dens(h, out) { out[0] = Math.exp(-h / HR); out[1] = Math.exp(-h / HM); out[2] = Math.max(0, 1 - Math.abs(h - 25000) / 15000); return out; }
  static exitR(px, py, pz, dx, dy, dz, R) { const b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - R * R; return -b + Math.sqrt(Math.max(b * b - c, 0)); }
  static groundT(px, py, pz, dx, dy, dz) {
    const b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - RG * RG, disc = b * b - c;
    if (disc <= 0 || b >= 0) return -1; const t = -b - Math.sqrt(disc); return t > 0 ? t : -1;
  }
  // Transmission von Punkt p Richtung s
  lightT(px, py, pz, s, out, steps = 8) {
    if (AtmosJS.groundT(px, py, pz, s.x, s.y, s.z) > 0) { out[0] = out[1] = out[2] = 0; return out; }
    const L = AtmosJS.exitR(px, py, pz, s.x, s.y, s.z, RT);
    let o0 = 0, o1 = 0, o2 = 0; const dn = [0, 0, 0];
    for (let i = 0; i < steps; i++) {
      const a = (i + 0.5) / steps, t = a * a * L, dt = 2 * a * L / steps;
      const qx = px + s.x * t, qy = py + s.y * t, qz = pz + s.z * t;
      this.dens(Math.hypot(qx, qy, qz) - RG, dn);
      o0 += dn[0] * dt; o1 += dn[1] * dt; o2 += dn[2] * dt;
    }
    for (let c = 0; c < 3; c++) out[c] = Math.exp(-(BR[c] * o0 + this.mieE * o1 + BO[c] * o2));
    return out;
  }
  sky(d, s, E, out, N = 12) {
    const p0y = RG + this.camH;
    let tMax = AtmosJS.exitR(0, p0y, 0, d.x, d.y, d.z, RT);
    const tg = AtmosJS.groundT(0, p0y, 0, d.x, d.y, d.z);
    if (tg > 0) tMax = tg;
    const mu = d.x * s.x + d.y * s.y + d.z * s.z;
    const pR = 0.0596831 * (1 + mu * mu);
    const g = this.g, g2 = g * g;
    const pM = 0.1193662 * (1 - g2) * (1 + mu * mu) / ((2 + g2) * Math.pow(Math.max(1 + g2 - 2 * g * mu, 1e-4), 1.5));
    const ms = MS_K / (4 * Math.PI);
    let o0 = 0, o1 = 0, o2 = 0; const dn = [0, 0, 0], Ts = [0, 0, 0];
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) / N, t = tMax * a * a, dt = tMax * 2 * a / N;
      const px = d.x * t, py = p0y + d.y * t, pz = d.z * t;
      this.dens(Math.hypot(px, py, pz) - RG, dn);
      o0 += dn[0] * dt; o1 += dn[1] * dt; o2 += dn[2] * dt;
      this.lightT(px, py, pz, s, Ts, 6);
      const sM = this.mieS * dn[1];
      for (let c = 0; c < 3; c++) {
        const Tv = Math.exp(-(BR[c] * o0 + this.mieE * o1 + BO[c] * o2));
        const sR = BR[c] * dn[0];
        const v = Tv * Ts[c] * (sR * pR + sM * pM + (sR + sM) * ms) * dt;
        if (c === 0) r += v; else if (c === 1) gg += v; else b += v;
      }
    }
    out[0] = r * E * SKY_GAIN; out[1] = gg * E * SKY_GAIN; out[2] = b * E * SKY_GAIN;
    if (tg > 0) {
      // Boden: schwache Rückstreuung
      const T = [0, 0, 0];
      const px = d.x * tMax, py = p0y + d.y * tMax, pz = d.z * tMax;
      this.lightT(px, py, pz, s, T, 6);
      const l = Math.hypot(px, py, pz);
      const nd = Math.max(0, (px * s.x + py * s.y + pz * s.z) / l);
      for (let c = 0; c < 3; c++) out[c] += Math.exp(-(BR[c] * o0 + this.mieE * o1 + BO[c] * o2)) * T[c] * nd * E * [0.06, 0.07, 0.06][c];
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Shader: Nachschlagetabelle (Himmelsfarbe je Richtung)
// u = Azimut (atan(x, -z)), v = Höhe, nichtlinear (mehr Auflösung am Horizont)
// ---------------------------------------------------------------------------
const LUT_W = 192, LUT_H = 108;
export const LUT_FUNCS = /* glsl */`
const float PI_ = 3.14159265;
vec2 skyLutUV(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0));
  float t = sign(el) * sqrt(abs(el) / (PI_ * 0.5));
  return vec2(atan(d.x, -d.z) / (2.0 * PI_) + 0.5, 0.5 + 0.5 * t);
}
vec3 skyLutDir(vec2 uv) {
  float t = uv.y * 2.0 - 1.0;
  float el = sign(t) * t * t * PI_ * 0.5;
  float az = (uv.x - 0.5) * 2.0 * PI_;
  return vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
}
`;

// ---------------------------------------------------------------------------
// Himmelskuppel
// ---------------------------------------------------------------------------
const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;
const DOME_FRAG = /* glsl */`
varying vec3 vDir;
uniform sampler2D uSkyLUT;
uniform vec3 uSunDir, uMoonDir;
uniform vec3 uSunDisc, uMoonDisc;
uniform vec3 uCloudSun, uCloudAmb;
uniform float uTime, uStars, uExposure;
uniform mat3 uStarRot;
uniform vec3 uFogColor, uFogSun;
uniform float uFogExp, uHaze;
uniform float uUnder;
uniform vec3 uWaterCol;
${NOISE_GLSL}
${LUT_FUNCS}
${CLOUD_GLSL}
vec3 stars(vec3 d, float pix) {
  vec3 a = abs(d); vec2 uv; float face;
  if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; face = d.x > 0.0 ? 0.0 : 1.0; }
  else if (a.y > a.z) { uv = d.xz / a.y; face = d.y > 0.0 ? 2.0 : 3.0; }
  else { uv = d.xy / a.z; face = d.z > 0.0 ? 4.0 : 5.0; }
  vec3 col = vec3(0.0);
  for (int L = 0; L < 2; L++) {
    float grid = L == 0 ? 210.0 : 52.0;
    vec2 g = (uv * 0.5 + 0.5) * grid;
    vec2 cell = floor(g), f = fract(g);
    vec3 h = hash32(cell + face * 517.0 + float(L) * 91.0);
    float thr = L == 0 ? 0.9 : 0.86;
    if (h.z > thr) {
      vec2 sp = 0.2 + 0.6 * h.xy;
      float px = pix * grid + 1e-4;
      float dd = length(f - sp) / px;
      float m = (h.z - thr) / (1.0 - thr);
      float br = L == 0 ? 0.006 + 0.02 * m * m : 0.02 + 0.22 * pow(m, 4.0);
      float tw = 0.7 + 0.3 * sin(uTime * (2.0 + 5.0 * h.x) + h.y * 40.0);
      vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.65), fract(h.x * 7.31));
      col += tint * br * tw * exp(-dd * dd * 2.2);
    }
  }
  return col;
}
vec3 milkyWay(vec3 d) {
  vec3 n = normalize(vec3(0.25, 0.45, 0.86));
  vec3 e1 = normalize(cross(n, vec3(0.0, 1.0, 0.0)));
  vec3 e2 = cross(n, e1);
  float b = dot(d, n);
  float ang = atan(dot(d, e1), dot(d, e2));
  vec2 q = vec2(ang * 5.0, b * 14.0);
  float body = exp(-b * b / 0.035);
  float core = exp(-pow((ang - 0.6) * 1.1, 2.0)) * 0.8 + 0.35;
  float cl = 0.55 + 0.45 * (vnoise(q * 1.3) * 0.6 + vnoise(q * 3.1) * 0.3 + vnoise(q * 7.7) * 0.1);
  float dust = smoothstep(0.35, 0.75, vnoise(vec2(ang * 9.0, b * 40.0 + 3.0)) * 0.7 + vnoise(vec2(ang * 23.0, b * 90.0)) * 0.3) * exp(-b * b / 0.004);
  float m = body * core * cl * (1.0 - 0.75 * dust);
  float sp = step(0.985, hash12(floor(vec2(ang * 900.0, b * 900.0)))) * body;
  return vec3(0.55, 0.6, 0.78) * m * 0.012 + vec3(0.8, 0.85, 1.0) * sp * 0.012 * cl;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 dh = normalize(vec3(d.x, max(d.y, 0.0), d.z));
  vec3 sky = texture(uSkyLUT, skyLutUV(d)).rgb;
  // Horizont an den Bodendunst anpassen, damit Gelände und Himmel nahtlos ineinander übergehen
  float s = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5)), 0.0);
  vec3 fogc = uFogColor + uFogSun * pow(max(dot(d, uSunDir), 0.0), uFogExp);
  float hz = exp(-max(d.y, 0.0) * 22.0) * uHaze;
  sky = mix(sky, fogc, hz);
  if (d.y < 0.0) sky = mix(sky, fogc, smoothstep(0.0, -0.05, d.y));
  float pix = length(fwidth(d));
  float ext = exp(-0.12 / max(d.y + 0.02, 0.01));
  // Sterne und Milchstraße
  if (uStars > 0.001 && d.y > -0.05) {
    vec3 sd = uStarRot * d;
    sky += (stars(sd, pix) + milkyWay(sd)) * uStars * ext;
  }
  // Mond
  float mc = dot(d, uMoonDir);
  float mr = 0.0115;
  if (mc > cos(mr * 1.6)) {
    vec3 rt = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(rt, uMoonDir);
    vec2 l = vec2(dot(d, rt), dot(d, up)) / mr;
    float r2 = dot(l, l);
    if (r2 < 1.0) {
      vec3 nrm = rt * l.x + up * l.y - uMoonDir * sqrt(1.0 - r2);
      float lit = smoothstep(-0.05, 0.12, dot(nrm, uSunDir));
      float maria = 0.72 + 0.28 * smoothstep(0.35, 0.7, vnoise(l * 2.3 + 4.0) * 0.7 + vnoise(l * 6.0) * 0.3);
      float edge = 1.0 - smoothstep(0.92, 1.0, sqrt(r2));
      sky = mix(sky, sky * 0.2 + uMoonDisc * maria * (0.04 + lit), edge * ext);
    }
  }
  // Sonne
  float sc = dot(d, uSunDir);
  float sr = 0.0105;
  float sdist = acos(clamp(sc, -1.0, 1.0));
  if (sdist < sr * 3.0) {
    float r = sdist / sr;
    float limb = 1.0 - 0.55 * (1.0 - sqrt(max(1.0 - r * r, 0.0)));
    float disc = 1.0 - smoothstep(1.0 - pix / sr * 1.5, 1.0, r);
    sky += uSunDisc * limb * disc;
  }
  // Wolken
  if (d.y > 0.0) {
    float t = (${CLOUD_H.toFixed(1)} - cameraPosition.y) / max(d.y, 0.015);
    vec2 xz = cameraPosition.xz + d.xz * t;
    float dens = cloudDensity(xz);
    if (dens > 0.002) {
      vec3 sd2 = normalize(uSunDir + vec3(0.0, 0.05, 0.0));
      vec2 off = sd2.xz / max(sd2.y, 0.1) * 260.0;
      float occ = cloudDensity(xz + off) * 0.6 + cloudDensity(xz + off * 2.5) * 0.4;
      float shade = exp(-occ * 2.6) * (1.0 - 0.35 * dens);
      float g = 0.6, c = dot(d, uSunDir);
      float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.08;
      vec3 col = uCloudAmb * (1.05 - 0.45 * dens) + uCloudSun * shade * (0.55 + hg);
      col *= mix(1.0, 0.45, uCloudP.y * dens);
      float far = 1.0 - exp(-t / 26000.0);
      col = mix(col, sky, far * 0.85);
      float a = dens * smoothstep(0.0, 0.06, d.y) * (1.0 - far * 0.5);
      sky = mix(sky, col, a);
    }
  }
  if (uUnder > 0.5) sky = uWaterCol;
  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// Regen (Streifen um die Kamera)
// ---------------------------------------------------------------------------
const RAIN_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uRainBox;
uniform vec3 uCamPos;
uniform vec2 uWindV;
varying float vA;
varying float vV;
void main() {
  float B = uRainBox;
  float sp = 9.0 + 3.0 * aSeed.w;
  vec3 vel = vec3(uWindV.x, -sp, uWindV.y);
  vec3 p = aSeed.xyz * B + vel * uTime;
  p = mod(p - uCamPos + B * 0.5, B) - B * 0.5 + uCamPos;
  vec3 dir = normalize(vel);
  vec3 toCam = normalize(cameraPosition - p);
  vec3 side = normalize(cross(dir, toCam)) * 0.012;
  float len = 0.55;
  vec3 wp = p + side * (position.x * 2.0 - 1.0) + dir * len * position.y;
  vA = 1.0 - smoothstep(B * 0.25, B * 0.5, length(p - uCamPos));
  vV = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const RAIN_FRAG = /* glsl */`
uniform float uRain;
uniform vec3 uRainCol;
varying float vA;
varying float vV;
void main() {
  float a = vA * uRain * 0.33 * sin(vV * 3.14159);
  gl_FragColor = vec4(uRainCol * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
export class Sky {
  constructor(engine) {
    installFogChunks();
    this.engine = engine;
    const scene = engine.scene, renderer = engine.renderer;
    this.scene = scene;
    this.renderer = renderer;
    this.atm = new AtmosJS();
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.moonDir = new THREE.Vector3(0, -1, 0);
    this.lightDir = new THREE.Vector3(0, 1, 0);
    this.dayFactor = 1;
    this.lightLevel = 1;
    this.time = 9;
    this.exposure = 1;
    this.underwater = false;
    this.inCave = false;
    this.weather = { cloud: 0.3, rain: 0, fog: 0 };
    this._w = { cloud: 0.3, rain: 0, fog: 0 };
    this.windAngle = 0.7;
    this.cloudOffset = new THREE.Vector2(0, 0);

    // Licht: Sonne/Mond (eine Richtungslichtquelle mit Schatten) + Umgebungslicht (Kugelflächenfunktionen)
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = true;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 1.6;
    scene.add(sun, sun.target);
    this.sun = sun;
    this.probe = new THREE.LightProbe(new THREE.SphericalHarmonics3(), 1);
    scene.add(this.probe);
    this.hemi = this.probe; // Kompatibilität: "Umgebungslicht"
    this._applyQuality(engine.q);
    (engine.onQuality ||= []).push((q) => this._applyQuality(q));

    // Wolkenrauschen (kachelbar) auf der Grafikkarte
    this.cloudRT = makeTarget(256, 256, { mip: true });
    runPass(renderer, passMaterial(/* glsl */`
      vec4 shade(vec2 uv) {
        vec2 p = uv * 4.0;
        float a = fbmP(p, vec2(4.0), 6) * 0.5 + 0.5;
        float w = 1.0 - worleyP(uv * 6.0, vec2(6.0), 1.0).x;
        a = a * 0.75 + w * 0.25;
        float b = 1.0 - abs(fbmP(uv * 8.0 + 3.1, vec2(8.0), 5));
        float c = 1.0 - worleyP(uv * 12.0 + 0.5, vec2(12.0), 0.9).x;
        c = c * 0.6 + (fbmP(uv * 16.0, vec2(16.0), 4) * 0.5 + 0.5) * 0.4;
        float d = fbmP(vec2(uv.x * 3.0, uv.y * 24.0), vec2(3.0, 24.0), 4) * 0.5 + 0.5;
        return vec4(a, b, c, d);
      }`), this.cloudRT);
    SKYU.uCloudTex.value = this.cloudRT.texture;

    // Himmels-Nachschlagetabelle
    this.lutRT = makeTarget(LUT_W, LUT_H, { mip: false, type: THREE.HalfFloatType, wrap: THREE.ClampToEdgeWrapping });
    this.lutRT.texture.wrapS = THREE.RepeatWrapping;
    this.lutMat = passMaterial(/* glsl */`
      uniform vec3 uSunDir, uMoonDir;
      uniform float uSunE, uMoonE;
      uniform vec3 uNightBase;
      ${ATM_GLSL}
      ${LUT_FUNCS}
      vec4 shade(vec2 uv) {
        vec3 d = skyLutDir(uv);
        vec3 L = vec3(0.0);
        if (uSunDir.y > -0.3) L += atmSky(d, uSunDir, uSunE);
        if (uMoonE > 0.0 && uMoonDir.y > -0.2) L += atmSky(d, uMoonDir, uMoonE);
        L += uNightBase * (0.6 + 0.4 * clamp(1.0 - d.y, 0.0, 1.0));
        return vec4(L, 1.0);
      }`, {
      uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3() }, uSunE: { value: SUN_E }, uMoonE: { value: MOON_E },
      uNightBase: { value: new THREE.Vector3() },
      uMieS: { value: 0 }, uMieE: { value: 0 }, uMieG: { value: 0.78 }, uCamH: { value: 120 },
    });
    SKYU.uSkyLUT.value = this.lutRT.texture;

    // Kuppel
    this.domeU = {
      uSkyLUT: SKYU.uSkyLUT, uCloudTex: SKYU.uCloudTex, uCloudP: SKYU.uCloudP, uTime: SKYU.uTime,
      uSunDir: SKYU.uSunDir, uMoonDir: { value: this.moonDir }, uSunDisc: { value: new THREE.Vector3() }, uMoonDisc: { value: new THREE.Vector3() },
      uCloudSun: { value: new THREE.Vector3() }, uCloudAmb: { value: new THREE.Vector3() }, uStars: { value: 0 }, uExposure: { value: 1 },
      uStarRot: { value: new THREE.Matrix3() }, uFogColor: { value: new THREE.Vector3() }, uFogSun: { value: new THREE.Vector3() }, uFogExp: { value: 6 }, uHaze: { value: 1 },
      uUnder: { value: 0 }, uWaterCol: { value: new THREE.Vector3() },
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), new THREE.ShaderMaterial({
      uniforms: this.domeU, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG,
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    }));
    dome.frustumCulled = false;
    dome.renderOrder = 1e6; // nach allen undurchsichtigen Objekten: nur sichtbare Himmelspixel werden berechnet
    dome.name = 'himmel';
    scene.add(dome);
    this.dome = dome;

    // Regen
    const RN = 7000;
    const rg = new THREE.InstancedBufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
    rg.setIndex([0, 1, 2, 2, 1, 3]);
    const seeds = new Float32Array(RN * 4);
    for (let i = 0; i < RN * 4; i++) seeds[i] = Math.random();
    rg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    rg.instanceCount = 0;
    this.rainU = { uTime: { value: 0 }, uRainBox: { value: 26 }, uCamPos: { value: new THREE.Vector3() }, uWindV: { value: new THREE.Vector2() }, uRain: { value: 0 }, uRainCol: { value: new THREE.Color(0.6, 0.65, 0.7) } };
    const rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      uniforms: this.rainU, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    rain.frustumCulled = false;
    rain.renderOrder = 10;
    rain.visible = false;
    scene.add(rain);
    this.rain = rain;
    this.rainMax = RN;

    // Nebel: Ersatz-Werte für Materialien ohne die erweiterten Uniforms
    scene.fog = new THREE.Fog(0xaabbcc, 50, engine.q.view);
    ATMOS.uAtmFog.value.w = 1;

    this._lastLut = { sx: 9, sy: 9, sz: 9, mx: 9, my: 9, c: -1, r: -1, f: -1 };
    this._lastAmb = -1;
    this._sh = new THREE.SphericalHarmonics3();
    this._dirs = fibonacciDirs(64);
    this._tmp = [0, 0, 0];
    this._v = new THREE.Vector3();
    this._lightM = new THREE.Matrix4();
    this.fogInfo = { color: new THREE.Color(), sun: new THREE.Color(), exp: 6 };
    this.sunIrr = new THREE.Color();
    this.skyIrr = 1;
    this._frame = 0;
  }

  _applyQuality(q) {
    const s = q.shadow || 2048;
    this.sun.shadow.mapSize.set(s, s);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.shadowSize = s >= 4096 ? 230 : s >= 2048 ? 160 : 110;
    if (this.scene.fog) this.scene.fog.far = q.view;
  }

  // Sonnenstand: Breite 24°, Deklination +12° (tropischer Sommer). x = Osten, z = Süden
  static sunDirAt(time, out) {
    const H = (time - 12) / 24 * Math.PI * 2, lat = 24 * Math.PI / 180, dec = 12 * Math.PI / 180;
    const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
    const east = -Math.cos(dec) * Math.sin(H);
    const north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H);
    return out.set(east, up, -north).normalize();
  }

  update(dt, o = {}) {
    const camera = o.camera || this.engine.camera;
    const time = o.time ?? this.time;
    this.time = time;
    const W = o.weather || {};
    const kw = 1 - Math.exp(-(dt || 0.016) * 0.5);
    const w = this._w;
    w.cloud += ((W.cloud ?? 0.3) - w.cloud) * (o.snap ? 1 : kw);
    w.rain += ((W.rain ?? 0) - w.rain) * (o.snap ? 1 : kw);
    w.fog += ((W.fog ?? 0) - w.fog) * (o.snap ? 1 : kw);
    this.underwater = !!o.underwater;
    this.inCave = !!o.inCave;
    const T = this.engine.time;
    SKYU.uTime.value = T;
    this._frame++;

    // Sonne und Mond
    Sky.sunDirAt(time, this.sunDir);
    Sky.sunDirAt(time + 12.9, this.moonDir);
    this.moonDir.y = this.moonDir.y * 0.9 + 0.08; this.moonDir.normalize();
    const sunUp = this.sunDir.y, moonUp = this.moonDir.y;
    this.dayFactor = smooth(-0.08, 0.12, sunUp);
    const useSun = sunUp > -0.04 || moonUp < 0.05;
    const L = useSun ? this.sunDir : this.moonDir;
    this.lightDir.copy(L);
    if (this.lightDir.y < 0.06) { this.lightDir.y = 0.06; this.lightDir.normalize(); }
    SKYU.uSunDir.value.copy(this.sunDir);
    SKYU.uLightDir.value.copy(this.lightDir);

    // Wind (dreht langsam)
    this.windAngle += dt * 0.004;
    const ws = 0.3 + 0.45 * w.rain + 0.15 * w.cloud;
    const wx = Math.cos(this.windAngle), wz = Math.sin(this.windAngle);
    SKYU.uWind.value.set(wx, wz, ws, 0.5 + 0.5 * Math.sin(T * 0.21) * Math.sin(T * 0.13));
    this.cloudOffset.x -= wx * dt * (8 + 20 * ws);
    this.cloudOffset.y -= wz * dt * (8 + 20 * ws);
    const cov = Math.min(1, 0.12 + w.cloud * 0.8 + w.rain * 0.5);
    SKYU.uCloudP.value.set(cov, Math.min(1, w.rain * 1.2 + Math.max(0, w.cloud - 0.7)), this.cloudOffset.x, this.cloudOffset.y);
    SKYU.uWet.value += ((w.rain > 0.15 ? 1 : 0) - SKYU.uWet.value) * (dt || 0) * (w.rain > 0.15 ? 0.08 : 0.02);
    SKYU.uWet.value = Math.min(1, Math.max(0, SKYU.uWet.value));

    // Dunst durch Wetter
    this.atm.mieS = 3.996e-6 * (1.4 + w.cloud * 1.5 + w.rain * 6 + w.fog * 10);
    this.atm.mieE = this.atm.mieS * 1.11;

    // Atmosphäre neu berechnen, wenn sich etwas merklich geändert hat
    const lk = this._lastLut;
    const changed = Math.abs(lk.sx - this.sunDir.x) + Math.abs(lk.sy - this.sunDir.y) + Math.abs(lk.sz - this.sunDir.z) > 0.0015 ||
      Math.abs(lk.c - w.cloud) > 0.02 || Math.abs(lk.r - w.rain) > 0.02 || Math.abs(lk.f - w.fog) > 0.02 || o.snap;
    if (changed) {
      lk.sx = this.sunDir.x; lk.sy = this.sunDir.y; lk.sz = this.sunDir.z; lk.c = w.cloud; lk.r = w.rain; lk.f = w.fog;
      this._updateLighting(w);
      this._renderLut();
    }

    // Belichtung (Augenanpassung, nachts nicht ganz auf Tageshelligkeit)
    const Ev = this.sunIrr.g * Math.max(0, this.lightDir.y) * (this.inCave ? 0.25 : 1) + this.skyIrr * (this.inCave ? 0.2 : 1);
    const targetExp = Math.min(7, Math.max(0.35, 1.9 / Math.pow(Math.max(Ev, 1e-4), 0.5)));
    this.exposure += (targetExp - this.exposure) * (o.snap ? 1 : 1 - Math.exp(-(dt || 0.016) * 1.5));
    this.renderer.toneMappingExposure = this.exposure;
    this.lightLevel = Math.min(1, Math.max(0, (Ev - 0.02) / 1.2)) * (this.inCave ? 0.3 : 1);

    // Sternenhimmel dreht sich langsam um den Himmelsnordpol
    const ang = time / 24 * Math.PI * 2;
    const lat = 24 * Math.PI / 180;
    const m = new THREE.Matrix4().makeRotationX(-(Math.PI / 2 - lat)).multiply(new THREE.Matrix4().makeRotationY(ang));
    this.domeU.uStarRot.value.setFromMatrix4(m);
    this.domeU.uStars.value = (1 - smooth(-0.22, -0.05, sunUp)) * (1 - cov * 0.9);
    this.domeU.uUnder.value = this.underwater ? 1 : 0;

    // Unterwasser
    const aw = ATMOS.uAtmWater.value;
    aw.x = this.underwater ? 1 : 0;
    aw.y = o.waterLevel ?? 0;
    const lw = this.sunIrr.g * Math.max(0.05, this.lightDir.y) + this.skyIrr;
    ATMOS.uAtmWaterCol.value.x = 0.0045 * lw; ATMOS.uAtmWaterCol.value.y = 0.026 * lw; ATMOS.uAtmWaterCol.value.z = 0.044 * lw;
    aw.z = 1 + w.rain * 0.5;
    this.domeU.uWaterCol.value.set(ATMOS.uAtmWaterCol.value.x, ATMOS.uAtmWaterCol.value.y, ATMOS.uAtmWaterCol.value.z);

    // Nebeldichte: Sichtweite engine.q.view, Wetter-Nebel liegt am Boden
    const view = this.engine.q.view || 2200;
    const af = ATMOS.uAtmFog.value;
    const baseD = 2.6 / view;
    af.x = baseD + w.fog * 0.016 + w.rain * 2.2 / 700;
    af.y = 1 / (320 - w.fog * 230);
    af.z = 1;
    if (this.underwater) { af.x = 0.0; }

    // Licht der Szene
    this._placeSun(camera);
    // Regen
    const rr = w.rain;
    this.rain.visible = rr > 0.02 && !this.underwater;
    if (this.rain.visible) {
      this.rain.geometry.instanceCount = Math.floor(this.rainMax * Math.min(1, rr));
      this.rainU.uTime.value = T;
      this.rainU.uCamPos.value.copy(camera.position);
      this.rainU.uWindV.value.set(wx * ws * 3, wz * ws * 3);
      this.rainU.uRain.value = Math.min(1, rr * 1.3);
      const amb = this.skyIrr * 0.6 + this.sunIrr.g * 0.1;
      this.rainU.uRainCol.value.setRGB(amb * 0.5, amb * 0.55, amb * 0.6);
    }
    SKYU.uNight.value = 1 - this.dayFactor;
  }

  // Sonnenfarbe, Umgebungslicht (SH), Dunst- und Wolkenfarben aus dem JS-Modell
  _updateLighting(w) {
    const atm = this.atm, s = this.sunDir, mo = this.moonDir, t = this._tmp;
    const p0y = RG + atm.camH;
    // Hauptlicht
    const useMoon = !(s.y > -0.04 || mo.y < 0.05);
    const ld = useMoon ? mo : s;
    const E = useMoon ? MOON_E : SUN_E;
    atm.lightT(0, p0y, 0, ld, t, 16);
    const cloudDim = 1 - 0.55 * Math.min(1, w.cloud * 0.9 + w.rain) ;
    const fade = useMoon ? smooth(-0.02, 0.15, mo.y) : smooth(-0.04, 0.04, s.y);
    this.sunIrr.setRGB(t[0] * E * cloudDim * fade, t[1] * E * cloudDim * fade, t[2] * E * cloudDim * fade);
    if (useMoon) this.sunIrr.multiply(new THREE.Color(0.75, 0.85, 1.15));
    this.sun.color.copy(this.sunIrr);
    this.sun.intensity = 1;
    SKYU.uSunColor.value.copy(this.sunIrr);
    // Sonnenscheibe (Strahlung, gedeckelt für Bloom)
    atm.lightT(0, p0y, 0, s, t, 16);
    const disc = 60 * (1 - 0.8 * Math.min(1, w.cloud * 0.6 + w.rain));
    this.domeU.uSunDisc.value.set(t[0] * disc, t[1] * disc, t[2] * disc);
    atm.lightT(0, p0y, 0, mo, t, 16);
    this.domeU.uMoonDisc.value.set(t[0] * 1.1, t[1] * 1.15, t[2] * 1.25);

    // Umgebungslicht aus 64 Richtungen (Himmel oben, Boden unten)
    const sh = this._sh; sh.zero();
    const basis = new Array(9).fill(0);
    const dv = new THREE.Vector3();
    const sky = [0, 0, 0], moonSky = [0, 0, 0];
    let up = [0, 0, 0], horiz = [0, 0, 0], nUp = 0, nH = 0;
    const nightBase = [0.0009, 0.0013, 0.0026];
    const over = Math.min(1, w.cloud * 0.9 + w.rain * 0.8);
    for (const d of this._dirs) {
      dv.copy(d);
      let r, g, b;
      if (d.y > -0.02) {
        const dd = { x: d.x, y: Math.max(d.y, 0.02), z: d.z };
        const ddn = Math.hypot(dd.x, dd.y, dd.z); dd.x /= ddn; dd.y /= ddn; dd.z /= ddn;
        sky[0] = sky[1] = sky[2] = 0;
        if (s.y > -0.3) atm.sky(dd, s, SUN_E, sky, 10);
        if (mo.y > -0.2) { atm.sky(dd, mo, MOON_E, moonSky, 8); sky[0] += moonSky[0]; sky[1] += moonSky[1]; sky[2] += moonSky[2]; }
        r = sky[0] + nightBase[0]; g = sky[1] + nightBase[1]; b = sky[2] + nightBase[2];
        // Bewölkung: Himmel wird grauer und gleichmäßiger
        const lum = (r * 0.3 + g * 0.6 + b * 0.1);
        r = r + (lum * 1.1 - r) * over; g = g + (lum * 1.1 - g) * over; b = b + (lum * 1.15 - b) * over;
        up[0] += r * d.y; up[1] += g * d.y; up[2] += b * d.y; nUp += d.y;
        if (d.y < 0.3) { horiz[0] += r; horiz[1] += g; horiz[2] += b; nH++; }
      } else {
        // Boden: grünlich-braune Rückstrahlung
        const Es = this.sunIrr.g * Math.max(0, this.lightDir.y) + this.skyIrr;
        r = Es * 0.11 / Math.PI * 0.9; g = Es * 0.13 / Math.PI; b = Es * 0.08 / Math.PI;
      }
      THREE.SphericalHarmonics3.getBasisAt(dv, basis);
      for (let k = 0; k < 9; k++) {
        const c = sh.coefficients[k];
        c.x += r * basis[k]; c.y += g * basis[k]; c.z += b * basis[k];
      }
    }
    const wgt = 4 * Math.PI / this._dirs.length;
    for (const c of sh.coefficients) c.multiplyScalar(wgt);
    this.probe.sh.copy(sh);
    this.probe.intensity = this.inCave ? 0.2 : 1.35;
    this.skyIrr = Math.PI * up[1] / Math.max(nUp, 1e-3) * 1.0;
    const ua = Math.max(nUp, 1e-3);
    SKYU.uSkyAmb.value.setRGB(up[0] / ua, up[1] / ua, up[2] / ua);
    SKYU.uSkyHorizon.value.setRGB(horiz[0] / Math.max(nH, 1), horiz[1] / Math.max(nH, 1), horiz[2] / Math.max(nH, 1));
    this.domeU.uCloudAmb.value.set(up[0] / ua * 1.6, up[1] / ua * 1.6, up[2] / ua * 1.6);
    // Wolken: Sonnenlicht in Wolkenhöhe
    atm.lightT(0, RG + CLOUD_H, 0, s, t, 12);
    const cs = SUN_E * 0.2 * smooth(-0.06, 0.03, s.y);
    atm.lightT(0, RG + CLOUD_H, 0, mo, sky, 12);
    const cm = MOON_E * 0.2 * smooth(-0.05, 0.1, mo.y) * (1 - this.dayFactor);
    this.domeU.uCloudSun.value.set(t[0] * cs + sky[0] * cm, t[1] * cs + sky[1] * cm, t[2] * cs + sky[2] * cm);

    // Dunstfarbe am Horizont: von der Sonne abgewandt (Grundfarbe) und zur Sonne hin (Zusatz)
    const sh2 = Math.hypot(s.x, s.z) || 1;
    const away = { x: -s.x / sh2 * 0.999, y: 0.035, z: -s.z / sh2 * 0.999 };
    const toward = { x: s.x / sh2 * 0.999, y: 0.035, z: s.z / sh2 * 0.999 };
    const side = { x: -s.z / sh2 * 0.999, y: 0.035, z: s.x / sh2 * 0.999 };
    const ca = [0, 0, 0], ct = [0, 0, 0], cs2 = [0, 0, 0], tmp = [0, 0, 0];
    const evalH = (dir, out) => {
      out[0] = nightBase[0] * 1.3; out[1] = nightBase[1] * 1.3; out[2] = nightBase[2] * 1.3;
      if (s.y > -0.3) { atm.sky(dir, s, SUN_E, tmp, 12); out[0] += tmp[0]; out[1] += tmp[1]; out[2] += tmp[2]; }
      if (mo.y > -0.2) { atm.sky(dir, mo, MOON_E, tmp, 8); out[0] += tmp[0]; out[1] += tmp[1]; out[2] += tmp[2]; }
      const lum = out[0] * 0.3 + out[1] * 0.6 + out[2] * 0.1;
      for (let c = 0; c < 3; c++) out[c] = out[c] + (lum * (c === 2 ? 1.05 : 1.0) - out[c]) * over * 0.85;
    };
    evalH(away, ca); evalH(toward, ct); evalH(side, cs2);
    // Grundfarbe = Mittel aus abgewandt und seitlich; Zusatz = Überschuss zur Sonne
    const base = [(ca[0] + cs2[0]) * 0.5, (ca[1] + cs2[1]) * 0.5, (ca[2] + cs2[2]) * 0.5];
    const fogDark = 1 - 0.35 * w.rain;
    this.fogInfo.color.setRGB(base[0] * fogDark, base[1] * fogDark, base[2] * fogDark);
    this.fogInfo.sun.setRGB(Math.max(0, ct[0] - base[0]) * fogDark, Math.max(0, ct[1] - base[1]) * fogDark, Math.max(0, ct[2] - base[2]) * fogDark);
    this.scene.fog.color.copy(this.fogInfo.color);
    const fsc = ATMOS.uAtmSunCol.value; fsc.x = this.fogInfo.sun.r; fsc.y = this.fogInfo.sun.g; fsc.z = this.fogInfo.sun.b;
    const sa = ATMOS.uAtmSun.value; sa.x = s.x; sa.y = s.y; sa.z = s.z; sa.w = 5.0;
    this.domeU.uFogColor.value.set(this.fogInfo.color.r, this.fogInfo.color.g, this.fogInfo.color.b);
    this.domeU.uFogSun.value.set(fsc.x, fsc.y, fsc.z);
    this.domeU.uFogExp.value = 5.0;
    this.domeU.uHaze.value = 0.55 + 0.45 * Math.min(1, w.fog + w.rain);
  }

  _renderLut() {
    const u = this.lutMat.uniforms;
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.moonDir);
    u.uMieS.value = this.atm.mieS; u.uMieE.value = this.atm.mieE; u.uMieG.value = this.atm.g;
    u.uMoonE.value = this.sunDir.y < 0.1 ? MOON_E : 0;
    u.uNightBase.value.set(0.0009, 0.0013, 0.0026);
    runPass(this.renderer, this.lutMat, this.lutRT);
  }

  // Schattenkamera folgt der Blickrichtung, auf Texel ausgerichtet (kein Flimmern beim Gehen)
  _placeSun(camera) {
    const sun = this.sun, S = this.shadowSize;
    const cp = camera.position;
    const fx = -Math.sin(camera.rotation.y), fz = -Math.cos(camera.rotation.y);
    const cx = cp.x + fx * S * 0.32, cz = cp.z + fz * S * 0.32;
    const cy = cp.y;
    const L = this.lightDir;
    // Lichtbasis
    const ux = Math.abs(L.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(ux, L).normalize();
    const upv = new THREE.Vector3().crossVectors(L, right).normalize();
    const c = new THREE.Vector3(cx, cy, cz);
    const texel = S / sun.shadow.mapSize.x;
    const a = Math.round(c.dot(right) / texel) * texel, b = Math.round(c.dot(upv) / texel) * texel, d = c.dot(L);
    c.copy(right).multiplyScalar(a).addScaledVector(upv, b).addScaledVector(L, d);
    const dist = 700;
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(L, dist);
    const cam = sun.shadow.camera;
    cam.left = -S / 2; cam.right = S / 2; cam.top = S / 2; cam.bottom = -S / 2;
    cam.near = dist - 450; cam.far = dist + 350;
    cam.updateProjectionMatrix();
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    sun.castShadow = this.lightDir.y > 0.02 && this.sunIrr.g > 0.002;
  }
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function fibonacciDirs(n) {
  const out = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * ga;
    out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return out;
}
