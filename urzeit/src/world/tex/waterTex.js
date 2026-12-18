// Kachelbare Wassertextur: rg = Normale (kleine Wellen), b = Höhe, a = Schaummuster
import * as THREE from 'three';
import { passMaterial, runPass, makeTarget } from './gpu.js';

let cache = null;
export function getWaterTexture(renderer) {
  if (cache) return cache;
  const rt = makeTarget(256, 256, { mip: true });
  const body = /* glsl */`
    float wh(vec2 uv) {
      float h = 0.0;
      h += gnoiseP(uv * 4.0, vec2(4.0)) * 0.5;
      h += gnoiseP(uv * 8.0 + 1.3, vec2(8.0)) * 0.25;
      h += gnoiseP(uv * 16.0 + 2.1, vec2(16.0)) * 0.14;
      h += gnoiseP(uv * 32.0 + 5.7, vec2(32.0)) * 0.07;
      // kleine Kämme
      h += (1.0 - abs(gnoiseP(uv * 6.0 + 9.0, vec2(6.0)))) * 0.18;
      return h;
    }
    vec4 shade(vec2 uv) {
      float e = 1.0 / 256.0;
      float h = wh(uv), hx = wh(uv + vec2(e, 0.0)), hy = wh(uv + vec2(0.0, e));
      vec3 n = normalize(vec3((h - hx) * 9.0, (h - hy) * 9.0, 1.0));
      vec3 w = worleyP(uv * 10.0, vec2(10.0), 1.0);
      vec3 w2 = worleyP(uv * 23.0 + 0.4, vec2(23.0), 1.0);
      float bub = smoothstep(0.02, 0.12, w.y - w.x) * 0.55 + smoothstep(0.03, 0.1, w2.y - w2.x) * 0.45;
      float foam = clamp(1.0 - bub + (fbmP(uv * 5.0, vec2(5.0), 4)) * 0.5, 0.0, 1.0);
      return vec4(n.xy * 0.5 + 0.5, h * 0.5 + 0.5, foam);
    }`;
  const m = passMaterial(body);
  runPass(renderer, m, rt);
  m.dispose();
  rt.texture.anisotropy = 4;
  cache = rt.texture;
  return cache;
}
