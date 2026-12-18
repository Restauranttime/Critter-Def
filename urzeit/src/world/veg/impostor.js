// Ferne Bäume als Billboards: jedes Baummodell wird einmal von der Seite in einen Atlas gebacken
// (Farbe mit Verdeckung + Normalen), draußen zeigt ein zur Kamera gedrehtes Rechteck das Bild.
import * as THREE from 'three';
import { getVegTextures } from './tex.js';

const COLS = 8, ROWS = 4, CELL = 256;

const BAKE_VS = /* glsl */`
in vec4 aMat;
in vec3 color;
out vec3 vUv3; out vec3 vN; out vec3 vC; out vec2 vF;
void main() {
  vUv3 = vec3(uv, aMat.x);
  vN = normalize(normalMatrix * normal);
  vC = color;
  float f = floor(aMat.w + 0.01);
  vF = vec2(f, (aMat.w - f) * 2.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BAKE_FS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uVegAlb;
uniform int uMode;
in vec3 vUv3; in vec3 vN; in vec3 vC; in vec2 vF;
out vec4 outColor;
void main() {
  vec4 a = vF.x < 1.5 ? texture(uVegAlb, vUv3) : vec4(vec3(0.3), 1.0);
  if (vF.x > 6.5 && vF.x < 7.5) a.rgb = vec3(1.0);
  if (a.a < 0.4) discard;
  vec3 n = normalize(vN);
  bool leaf = vF.x > 0.5 && vF.x < 1.5;
  if (!leaf && !gl_FrontFacing) n = -n;
  vec3 col = a.rgb * vC;
  if (vF.y > 0.0) col = mix(col, vec3(0.86, 0.9, 0.96), smoothstep(0.1, 0.6, n.y + 0.25) * vF.y);
  outColor = uMode == 0 ? vec4(col, 1.0) : vec4(n * 0.5 + 0.5, 1.0);
}`;

// Bäckt die Modelle (Liste mit .near Geometrien). Rückgabe: { albedo, normal, cells: [{ size, yOff }] }
export function bakeImpostors(renderer, models) {
  const vt = getVegTextures(renderer);
  const mk = (srgb) => {
    const rt = new THREE.WebGLRenderTarget(COLS * CELL, ROWS * CELL, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    rt.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return rt;
  };
  const alb = mk(true), nrm = mk(false);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BAKE_VS, fragmentShader: BAKE_FS, side: THREE.DoubleSide, uniforms: { uVegAlb: { value: vt.albedo }, uMode: { value: 0 } } });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(models[0].near, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  const cells = [];
  renderer.autoClear = false;
  for (const [rt, mode, clear] of [[alb, 0, [0.035, 0.05, 0.025]], [nrm, 1, [0.5, 0.6, 0.85]]]) {
    rt.scissorTest = false; rt.viewport.set(0, 0, COLS * CELL, ROWS * CELL);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(new THREE.Color().setRGB(clear[0], clear[1], clear[2], THREE.LinearSRGBColorSpace), 0);
    renderer.clear(true, true, true);
    mat.uniforms.uMode.value = mode;
    models.forEach((m, i) => {
      const H = m.height, R = m.radius;
      const S = Math.max(2 * R, H) * 1.04;
      const cy = H / 2;
      if (mode === 0) cells.push({ size: S, yOff: cy - S / 2 });
      cam.left = -S / 2; cam.right = S / 2; cam.top = S / 2; cam.bottom = -S / 2;
      cam.position.set(0, cy, 100); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      mesh.geometry = m.near;
      const x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL;
      rt.viewport.set(x, y, CELL, CELL); rt.scissor.set(x, y, CELL, CELL); rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    });
    rt.scissorTest = false; rt.viewport.set(0, 0, COLS * CELL, ROWS * CELL);
  }
  renderer.setRenderTarget(prevRT);
  renderer.autoClear = prevAuto;
  renderer.setClearColor(prevClear, prevAlpha);
  mat.dispose();
  return { albedo: alb.texture, normal: nrm.texture, cells, targets: [alb, nrm] };
}

// Billboard-Mesh: Instanzattribute aPos (xyz Fußpunkt, w Größe), aCell (x Zelle, y gespiegelt)
export function createImpostorMesh(bake, capacity) {
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  geo.setAttribute('normal', plane.attributes.normal);
  geo.setAttribute('uv', plane.attributes.uv);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  aPos.setUsage(THREE.DynamicDrawUsage); aCell.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', aPos); geo.setAttribute('aCell', aCell);
  geo.instanceCount = 0;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
  const U = { uImpAlb: { value: bake.albedo }, uImpNrm: { value: bake.normal }, uImpMin: { value: 200 }, uImpMax: { value: 220 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aPos;
attribute vec2 aCell;
uniform float uImpMin, uImpMax;
varying float vImpFade;
varying vec2 vImpUv;
varying vec3 vImpR, vImpU, vImpF;
varying float vImpFlip;`)
      .replace('#include <project_vertex>', `
vec3 ctr = aPos.xyz; float S = aPos.w;
float impD = length(ctr.xz - cameraPosition.xz);
if (impD < uImpMin) S = 0.0;
vImpFade = smoothstep(uImpMin, uImpMax, impD);
vec3 toC = cameraPosition - ctr; toC.y = 0.0;
toC = normalize(toC + vec3(1e-4, 0.0, 0.0));
vec3 rgt = vec3(toC.z, 0.0, -toC.x);
vec3 wp = ctr + rgt * (position.x * S) + vec3(0.0, position.y * S, 0.0);
wp.y -= clamp((impD - 450.0) * 0.004, 0.0, 6.0); // grobes fernes Gelände liegt an Graten tiefer
vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
gl_Position = projectionMatrix * mvPosition;
vImpR = mat3(viewMatrix) * rgt; vImpU = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); vImpF = mat3(viewMatrix) * toC;
vImpFlip = aCell.y;
vec2 uvl = vec2(aCell.y > 0.5 ? 1.0 - uv.x : uv.x, uv.y);
vImpUv = (vec2(mod(aCell.x, ${COLS}.0), floor(aCell.x / ${COLS}.0)) + uvl) / vec2(${COLS}.0, ${ROWS}.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uImpAlb;
uniform sampler2D uImpNrm;
varying vec2 vImpUv;
varying vec3 vImpR, vImpU, vImpF;
varying float vImpFlip;
varying float vImpFade;`)
      .replace('#include <map_fragment>', `if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vImpFade) discard;
{ vec4 ia = texture(uImpAlb, vImpUv); diffuseColor.rgb *= ia.rgb; diffuseColor.a = clamp(ia.a * 1.6 - 0.1, 0.0, 1.0); }`)
      .replace('#include <normal_fragment_begin>', `
float faceDirection = 1.0;
vec3 inb = texture(uImpNrm, vImpUv).xyz * 2.0 - 1.0;
if (vImpFlip > 0.5) inb.x = -inb.x;
vec3 normal = normalize(vImpR * inb.x + vImpU * inb.y + vImpF * inb.z);
vec3 nonPerturbedNormal = normal;`);
  };
  mat.customProgramCacheKey = () => 'urzeit-impostor-2';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.name = 'land-impostors';
  return { mesh, aPos, aCell, capacity, uniforms: U };
}
