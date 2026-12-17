// Prozedurale Bodentexturen (kachelbar, 512², als Array-Textur):
//   albedo: rgb = Farbe, a = Höhe (für Höhenüberblendung)
//   normal: rg = Normale xy (0..1), b = Rauheit, a = Hohlraum/AO
// Ebenen: 0 Gras, 1 Waldboden, 2 Dschungelboden, 3 Sumpfschlamm, 4 Sand, 5 Fels, 6 Schnee, 7 Vulkanasche, 8 Kies, 9 Erde
import * as THREE from 'three';
import { passMaterial, runPass, makeArrayTarget, finishArrayTarget } from './gpu.js';

export const TERR_LAYERS = { GRASS: 0, FOREST: 1, JUNGLE: 2, MUD: 3, SAND: 4, ROCK: 5, SNOW: 6, ASH: 7, GRAVEL: 8, DIRT: 9 };
const COUNT = 10;
const SIZE = 512;

const GEN = /* glsl */`
uniform int uLayer;
uniform float uTexel;
vec3 C(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// Ein Blatt in einer Zelle: Maske und Höhe
float leafCells(vec2 uv, float scale, float seed, out float id, out float vein) {
  vec2 g = uv * scale;
  vec2 i = floor(g), f = fract(g);
  float best = 0.0; id = 0.0; vein = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 c = mod(i + o, vec2(scale));
    vec3 h = hash32(c + seed);
    vec2 p = o + h.xy - f;
    p = rot(h.z * 6.283) * p;
    float len = 0.55 + 0.25 * fract(h.x * 13.1), wid = 0.22 + 0.1 * fract(h.y * 7.7);
    vec2 q = p / vec2(len, wid);
    float e = 1.0 - dot(q, q);
    float tip = smoothstep(-0.1, 0.4, q.x + 1.0 - abs(q.y) * 1.5);
    float m = smoothstep(0.0, 0.15, e) * tip;
    float hh = m * (0.5 + 0.5 * fract(h.z * 31.7));
    if (hh > best) { best = hh; id = fract(h.x * 91.3 + h.y * 17.1); vein = 1.0 - smoothstep(0.0, 0.06, abs(q.y)) ; }
  }
  return best;
}

void layer(vec2 uv, out vec3 col, out float h, out float rough) {
  vec2 P = vec2(1.0);
  if (uLayer == 0) { // Gras (Draufsicht: Büschel, Halme, etwas Erde)
    float base = fbmP(uv * 6.0, vec2(6.0), 5) * 0.5 + 0.5;
    vec3 wc = worleyP(uv * 48.0, vec2(48.0), 1.0);
    float clump = 1.0 - smoothstep(0.0, 0.7, wc.x);
    float f1 = vnoiseP(uv * 256.0, vec2(256.0));
    float f2 = vnoiseP(uv * 128.0 + 3.0, vec2(128.0));
    float blades = clamp(clump * 0.55 + f1 * 0.3 + f2 * 0.25, 0.0, 1.0);
    float soil = smoothstep(0.36, 0.2, base + 0.12 * (f2 - 0.5));
    h = blades * (1.0 - soil * 0.7) * 0.8 + base * 0.2;
    vec3 dark = C(44.0, 54.0, 24.0), mid = C(86.0, 102.0, 44.0), light = C(124.0, 128.0, 66.0), dry = C(140.0, 128.0, 82.0);
    col = mix(dark, mid, smoothstep(0.15, 0.55, blades));
    col = mix(col, light, smoothstep(0.6, 0.95, blades) * 0.6);
    col = mix(col, col * vec3(1.06, 0.98, 0.9), wc.z);
    col = mix(col, dry, smoothstep(0.5, 0.8, fbmP(uv * 3.0 + 5.0, vec2(3.0), 3) * 0.5 + 0.5) * 0.4);
    col = mix(col, C(92.0, 74.0, 52.0) * (0.8 + 0.4 * f1), soil);
    rough = 0.92;
  } else if (uLayer == 1) { // Waldboden: Laubstreu, Erde, Moos, Zweige
    float id1, v1, id2, v2;
    float l1 = leafCells(uv, 40.0, 3.0, id1, v1);
    float l2 = leafCells(uv + 0.031, 28.0, 11.0, id2, v2);
    float top = max(l1, l2 * 1.05);
    float id = l2 * 1.05 > l1 ? id2 : id1;
    float vein = l2 * 1.05 > l1 ? v2 : v1;
    float soilN = fbmP(uv * 8.0, vec2(8.0), 5) * 0.5 + 0.5;
    float moss = smoothstep(0.55, 0.7, fbmP(uv * 3.0 + 1.7, vec2(3.0), 4) * 0.5 + 0.5);
    float twig = smoothstep(0.035, 0.0, abs(gnoiseP(uv * 10.0 + 3.0, vec2(10.0)))) * step(0.3, vnoiseP(uv * 5.0, vec2(5.0)));
    vec3 soil = mix(C(50.0, 40.0, 30.0), C(78.0, 64.0, 46.0), soilN);
    vec3 lc = id < 0.3 ? C(96.0, 80.0, 58.0) : id < 0.55 ? C(82.0, 68.0, 50.0) : id < 0.72 ? C(110.0, 94.0, 66.0) : id < 0.88 ? C(66.0, 56.0, 42.0) : id < 0.95 ? C(112.0, 84.0, 54.0) : C(90.0, 92.0, 58.0);
    lc *= 0.85 + 0.3 * vnoiseP(uv * 200.0, vec2(200.0));
    lc = mix(lc, lc * 0.7, vein * 0.5);
    col = mix(soil, lc, smoothstep(0.02, 0.12, top) * 0.85);
    vec3 mossC = mix(C(54.0, 70.0, 28.0), C(88.0, 102.0, 44.0), vnoiseP(uv * 160.0, vec2(160.0)));
    col = mix(col, mossC, moss * (1.0 - smoothstep(0.1, 0.4, top) * 0.6));
    col = mix(col, C(60.0, 44.0, 30.0), twig * 0.8);
    h = 0.25 * soilN + top * 0.6 + moss * 0.15 + twig * 0.2;
    rough = 0.9;
  } else if (uLayer == 2) { // Dschungelboden: dunkle Erde, große Blätter, Moos, Wurzeln
    float id1, v1;
    float l1 = leafCells(uv, 18.0, 5.0, id1, v1);
    float soilN = fbmP(uv * 7.0, vec2(7.0), 5) * 0.5 + 0.5;
    float moss = smoothstep(0.45, 0.65, fbmP(uv * 4.0 + 9.0, vec2(4.0), 4) * 0.5 + 0.5);
    float root = smoothstep(0.05, 0.0, abs(gnoiseP(uv * 4.0 + 1.3, vec2(4.0)) + 0.1 * gnoiseP(uv * 23.0, vec2(23.0))));
    vec3 soil = mix(C(34.0, 26.0, 18.0), C(62.0, 46.0, 30.0), soilN);
    vec3 lc = id1 < 0.4 ? C(64.0, 74.0, 30.0) : id1 < 0.7 ? C(98.0, 76.0, 40.0) : C(56.0, 44.0, 28.0);
    lc = mix(lc, lc * 0.65, v1 * 0.6);
    col = mix(soil, lc, smoothstep(0.02, 0.1, l1) * 0.9);
    col = mix(col, mix(C(40.0, 70.0, 22.0), C(70.0, 100.0, 30.0), vnoiseP(uv * 140.0, vec2(140.0))), moss * 0.85);
    col = mix(col, C(74.0, 58.0, 40.0), root * 0.9);
    h = soilN * 0.3 + l1 * 0.4 + moss * 0.2 + root * 0.35;
    rough = mix(0.85, 0.6, moss * 0.0 + l1 * 0.3);
  } else if (uLayer == 3) { // Sumpfschlamm
    float n = fbmP(uv * 5.0, vec2(5.0), 6) * 0.5 + 0.5;
    float d = fbmP(uv * 20.0 + 4.0, vec2(20.0), 3) * 0.5 + 0.5;
    float puddle = smoothstep(0.42, 0.36, n);
    float algae = smoothstep(0.5, 0.65, fbmP(uv * 9.0 + 2.0, vec2(9.0), 4) * 0.5 + 0.5);
    vec3 wc = worleyP(uv * 30.0, vec2(30.0), 1.0);
    float debris = smoothstep(0.12, 0.05, wc.x) * step(0.7, wc.z);
    col = mix(C(44.0, 38.0, 24.0), C(76.0, 66.0, 40.0), n * 0.7 + d * 0.3);
    col = mix(col, C(58.0, 74.0, 28.0), algae * 0.6);
    col = mix(col, C(30.0, 28.0, 18.0), puddle * 0.7);
    col = mix(col, C(96.0, 80.0, 52.0), debris * 0.6);
    h = n * 0.7 + d * 0.2 - puddle * 0.2 + debris * 0.1;
    rough = mix(0.62, 0.12, puddle);
  } else if (uLayer == 4) { // Sand mit Rippeln
    float n = fbmP(uv * 4.0, vec2(4.0), 5) * 0.5 + 0.5;
    float warp = fbmP(uv * 3.0 + 2.0, vec2(3.0), 3);
    float rip = sin(6.2831 * (uv.y * 14.0 + uv.x * 2.0 + warp * 0.9));
    float rip2 = sin(6.2831 * (uv.y * 31.0 - uv.x * 5.0 + warp * 1.7)) * 0.35;
    float grain = hash12(floor(uv * 512.0)) - 0.5;
    vec3 wc = worleyP(uv * 40.0, vec2(40.0), 1.0);
    float shell = smoothstep(0.1, 0.04, wc.x) * step(0.93, wc.z);
    float pebble = smoothstep(0.16, 0.08, wc.x) * step(0.86, wc.z) * (1.0 - step(0.93, wc.z));
    col = mix(C(196.0, 176.0, 132.0), C(222.0, 204.0, 160.0), n);
    col *= 1.0 + grain * 0.12 + rip * 0.03;
    col = mix(col, C(238.0, 228.0, 210.0), shell);
    col = mix(col, C(140.0, 126.0, 104.0), pebble * 0.8);
    h = 0.4 + 0.18 * rip + 0.08 * rip2 + 0.2 * n + grain * 0.05 + (shell + pebble) * 0.25;
    rough = 0.95;
  } else if (uLayer == 5) { // Fels
    vec2 q = uv + 0.06 * vec2(fbmP(uv * 4.0, vec2(4.0), 4), fbmP(uv * 4.0 + 7.0, vec2(4.0), 4));
    float r = ridgeP(q * 4.0, vec2(4.0), 6);
    vec3 w1 = worleyP(q * 6.0, vec2(6.0), 1.0);
    vec3 w2 = worleyP(q * 17.0 + 3.0, vec2(17.0), 1.0);
    float crack = smoothstep(0.06, 0.0, w1.y - w1.x) * 0.9 + smoothstep(0.05, 0.0, w2.y - w2.x) * 0.5;
    float strata = sin(6.2831 * (q.y * 9.0 + fbmP(q * 2.0, vec2(2.0), 3) * 1.2)) * 0.5 + 0.5;
    float fine = fbmP(uv * 64.0, vec2(64.0), 3) * 0.5 + 0.5;
    float lichen = smoothstep(0.62, 0.72, fbmP(uv * 10.0 + 5.0, vec2(10.0), 4) * 0.5 + 0.5);
    col = mix(C(98.0, 92.0, 84.0), C(150.0, 142.0, 128.0), r * 0.6 + fine * 0.4);
    col *= 0.85 + 0.25 * strata;
    col = mix(col, col * vec3(1.05, 0.95, 0.85), w1.z * 0.5);
    col = mix(col, mix(C(150.0, 150.0, 90.0), C(170.0, 120.0, 60.0), step(0.5, hash12(floor(uv * 40.0)))), lichen * 0.45);
    col *= 1.0 - crack * 0.55;
    h = r * 0.55 + fine * 0.15 + strata * 0.15 + w1.x * 0.15 - crack * 0.35;
    rough = 0.82 - lichen * 0.05;
  } else if (uLayer == 6) { // Schnee
    float n = fbmP(uv * 3.0, vec2(3.0), 5) * 0.5 + 0.5;
    float wind = sin(6.2831 * (uv.y * 6.0 + fbmP(uv * 2.0, vec2(2.0), 3) * 1.3)) * 0.5 + 0.5;
    float fine = vnoiseP(uv * 128.0, vec2(128.0));
    col = mix(C(212.0, 222.0, 238.0), C(246.0, 248.0, 252.0), n * 0.6 + wind * 0.25 + fine * 0.15);
    h = n * 0.6 + wind * 0.3 + fine * 0.1;
    rough = 0.7;
  } else if (uLayer == 7) { // Vulkanasche, Lapilli
    float n = fbmP(uv * 6.0, vec2(6.0), 5) * 0.5 + 0.5;
    vec3 wc = worleyP(uv * 26.0, vec2(26.0), 1.0);
    float lap = smoothstep(0.32, 0.18, wc.x) * step(0.55, wc.z);
    float grain = hash12(floor(uv * 512.0));
    vec3 w2 = worleyP(uv * 5.0, vec2(5.0), 1.0);
    float crust = smoothstep(0.05, 0.0, w2.y - w2.x);
    col = mix(C(38.0, 35.0, 34.0), C(66.0, 60.0, 56.0), n);
    col = mix(col, wc.z > 0.85 ? C(96.0, 52.0, 38.0) : C(28.0, 26.0, 26.0), lap * 0.85);
    col *= 0.9 + 0.2 * grain;
    col *= 1.0 - crust * 0.4;
    h = n * 0.4 + lap * 0.5 + grain * 0.05 - crust * 0.2;
    rough = 0.9;
  } else if (uLayer == 8) { // Kies, Flusssteine
    vec3 w1 = worleyP(uv * 14.0, vec2(14.0), 1.0);
    vec3 w2 = worleyP(uv * 31.0 + 0.5, vec2(31.0), 1.0);
    float s1 = smoothstep(0.0, 0.35, w1.y - w1.x), s2 = smoothstep(0.0, 0.3, w2.y - w2.x);
    float big = s1 * step(0.35, w1.z);
    float stone = max(big, s2 * 0.8);
    float idS = big > s2 * 0.8 ? w1.z : w2.z;
    vec3 sc = idS < 0.3 ? C(120.0, 112.0, 102.0) : idS < 0.55 ? C(150.0, 140.0, 122.0) : idS < 0.75 ? C(96.0, 90.0, 86.0) : idS < 0.9 ? C(132.0, 110.0, 88.0) : C(176.0, 168.0, 156.0);
    sc *= 0.85 + 0.3 * vnoiseP(uv * 120.0, vec2(120.0));
    col = mix(C(92.0, 82.0, 64.0), sc, smoothstep(0.02, 0.15, stone));
    h = stone * 0.85 + 0.1 * (fbmP(uv * 8.0, vec2(8.0), 3) * 0.5 + 0.5);
    rough = mix(0.9, 0.55, stone);
  } else { // Erde
    float n = fbmP(uv * 6.0, vec2(6.0), 6) * 0.5 + 0.5;
    vec3 wc = worleyP(uv * 22.0, vec2(22.0), 1.0);
    float st = smoothstep(0.25, 0.12, wc.x) * step(0.82, wc.z);
    vec3 w2 = worleyP(uv * 7.0 + 0.3, vec2(7.0), 1.0);
    float crack = smoothstep(0.035, 0.0, w2.y - w2.x) * smoothstep(0.5, 0.6, n);
    col = mix(C(78.0, 58.0, 40.0), C(124.0, 98.0, 68.0), n);
    col = mix(col, C(130.0, 124.0, 112.0), st * 0.85);
    col *= 1.0 - crack * 0.4;
    h = n * 0.6 + st * 0.4 - crack * 0.3;
    rough = 0.93;
  }
}

vec4 shade(vec2 uv) {
  vec3 c; float h, r;
  layer(uv, c, h, r);
  #ifdef NORMALS
    vec3 c2; float hx, hy, r2;
    float e = uTexel;
    layer(uv + vec2(e, 0.0), c2, hx, r2);
    layer(uv + vec2(0.0, e), c2, hy, r2);
    float s = uLayer == 6 ? 1.2 : uLayer == 4 ? 2.0 : 4.0;
    vec3 n = normalize(vec3((h - hx) * s, (h - hy) * s, 1.0));
    return vec4(n.xy * 0.5 + 0.5, r, clamp(0.55 + h * 0.6, 0.0, 1.0));
  #else
    return vec4(c, clamp(h, 0.0, 1.0));
  #endif
}
`;

let cache = null;
export function getTerrainTextures(renderer) {
  if (cache) return cache;
  const alb = makeArrayTarget(SIZE, COUNT, { srgb: true });
  const nrm = makeArrayTarget(SIZE, COUNT, {});
  const u = { uLayer: { value: 0 }, uTexel: { value: 1 / SIZE } };
  const mA = passMaterial(GEN, u);
  const mN = passMaterial(GEN, u, { NORMALS: '' });
  for (let i = 0; i < COUNT; i++) {
    u.uLayer.value = i;
    runPass(renderer, mA, alb, i);
    runPass(renderer, mN, nrm, i);
  }
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  finishArrayTarget(renderer, alb, aniso);
  finishArrayTarget(renderer, nrm, aniso);
  mA.dispose(); mN.dispose();
  cache = { albedo: alb.texture, normal: nrm.texture, count: COUNT };
  return cache;
}
