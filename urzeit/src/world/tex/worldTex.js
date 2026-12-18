// Weltdaten als Texturen für Shader (Geländehöhe für Wassertiefe, Gras-Platzierung usw.)
import * as THREE from 'three';

const cache = new WeakMap();

// Höhenkarte (R32F, 2049², 2 m), Abtastung im Shader mit terrH(xz)
export function getHeightTexture(world) {
  let c = cache.get(world);
  if (c) return c;
  const t = new THREE.DataTexture(world.h, world.N, world.N, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  c = { tex: t, info: new THREE.Vector3(world.half, world.cell, world.N) };
  cache.set(world, c);
  return c;
}

export const HEIGHT_GLSL = /* glsl */`
uniform highp sampler2D uHeightTex;
uniform vec3 uHInfo; // half, cell, N
float terrH(vec2 xz) {
  vec2 f = clamp((xz + uHInfo.x) / uHInfo.y, vec2(0.0), vec2(uHInfo.z - 1.001));
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float a = texelFetch(uHeightTex, i, 0).r, b = texelFetch(uHeightTex, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uHeightTex, i + ivec2(0, 1), 0).r, d = texelFetch(uHeightTex, i + ivec2(1, 1), 0).r;
  float h = mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
  // außerhalb der Welt: tiefes Meer
  vec2 o = max(abs(xz) - uHInfo.x, 0.0);
  return h - (o.x + o.y) * 0.08;
}
`;
