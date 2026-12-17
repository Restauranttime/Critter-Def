// Urzeit – Effekte: Flammen, Rauch, Glühen, Zeitriss (Shader, animiert über die Uhr – kein update() nötig).
import * as THREE from 'three';
import { makeCanvas } from './util.js';

export const FX_TIME = { value: 0 };
const tick = () => { FX_TIME.value = performance.now() / 1000; };

const NOISE_GLSL = `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<4;i++){ s += a*vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;
// Zylindrische Billboards: Attribute center, corner (x −1..1, y 0..1), fsize, seed
const BILL_VERT = `
attribute vec3 center; attribute vec2 corner; attribute vec2 fsize; attribute float seed;
uniform float uTime;
varying vec2 vUv; varying float vSeed; varying float vLife;
#include <fog_pars_vertex>
void main(){
  vec4 wc = modelMatrix * vec4(center, 1.0);
  float sc = length(modelMatrix[1].xyz);
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 right = normalize(vec3(camR.x, 0.0, camR.z) + vec3(1e-5, 0.0, 0.0));
  vec2 sz = fsize * sc;
  float life = 0.0;
  #ifdef SMOKE
    life = fract(uTime * 0.22 + seed);
    wc.y += life * 2.4 * sc;
    wc.x += sin(seed * 20.0 + uTime * 0.5) * life * 0.4 * sc;
    sz *= 0.5 + life * 1.6;
  #endif
  vec3 wp = wc.xyz + right * corner.x * sz.x + vec3(0.0, 1.0, 0.0) * (corner.y - (SMOKE_CENTER)) * sz.y;
  vUv = vec2(corner.x * 0.5 + 0.5, corner.y); vSeed = seed; vLife = life;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FLAME_FRAG = `
uniform float uTime; uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC; uniform float uGain;
varying vec2 vUv; varying float vSeed;
#include <fog_pars_fragment>
${NOISE_GLSL}
void main(){
  vec2 uv = vUv;
  float t = uTime + vSeed * 13.0;
  float n = fbm(vec2(uv.x * 2.6 + vSeed * 7.0, uv.y * 2.2 - t * 2.6));
  float n2 = fbm(vec2(uv.x * 5.0 - vSeed * 3.0, uv.y * 4.0 - t * 4.1));
  float x = (uv.x - 0.5) * 2.0;
  x += (n - 0.5) * 0.9 * uv.y + sin(t * 3.0 + uv.y * 4.0) * 0.08 * uv.y;
  float width = mix(0.9, 0.06, pow(clamp(uv.y, 0.0, 1.0), 0.75));
  float body = 1.0 - smoothstep(width * 0.35, width, abs(x));
  float top = 1.0 - smoothstep(0.35 + n * 0.5, 0.95, uv.y + (n2 - 0.5) * 0.25);
  float base = smoothstep(0.0, 0.1, uv.y);
  float a = clamp(body * top * base, 0.0, 1.0);
  float core = (1.0 - smoothstep(0.0, width * 0.6, abs(x))) * (1.0 - smoothstep(0.05, 0.55, uv.y));
  vec3 col = mix(uColA, uColB, smoothstep(0.1, 0.7, a));
  col = mix(col, uColC, core * a);
  gl_FragColor = vec4(col * a * uGain, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SMOKE_FRAG = `
uniform float uTime; uniform vec3 uColA; uniform float uGain;
varying vec2 vUv; varying float vSeed; varying float vLife;
#include <fog_pars_fragment>
${NOISE_GLSL}
void main(){
  vec2 p = vUv * 2.0 - vec2(1.0, 1.0);
  float d = length(p);
  float n = fbm(vUv * 3.0 + vec2(vSeed * 5.0, -uTime * 0.3));
  float a = (1.0 - smoothstep(0.2, 1.0, d + (n - 0.5) * 0.6)) * smoothstep(0.0, 0.15, vLife) * (1.0 - smoothstep(0.5, 1.0, vLife));
  gl_FragColor = vec4(uColA, a * 0.22 * uGain);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const MATS = {};
function billMat(kind, cols) {
  const key = kind + (cols || []).join(',');
  if (MATS[key]) return MATS[key];
  const smoke = kind === 'smoke';
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uColA: { value: new THREE.Color(cols?.[0] ?? (smoke ? 0x7d7a76 : 0xff3a08)) },
      uColB: { value: new THREE.Color(cols?.[1] ?? 0xff8a20) },
      uColC: { value: new THREE.Color(cols?.[2] ?? 0xfff0c0) },
      uGain: { value: smoke ? 1 : 2.2 },
    }]),
    vertexShader: BILL_VERT.replace('(SMOKE_CENTER)', smoke ? '0.5' : '0.0'),
    fragmentShader: smoke ? SMOKE_FRAG : FLAME_FRAG,
    defines: smoke ? { SMOKE: 1 } : {},
    transparent: true, depthWrite: false, fog: smoke,
    blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  m.uniforms.uTime = FX_TIME;
  MATS[key] = m;
  return m;
}
// tongues: [{ p:[x,y,z], w, h, seed }]
export function makeBillboards(tongues, kind = 'flame', cols) {
  const n = tongues.length;
  const center = new Float32Array(n * 12), corner = new Float32Array(n * 8), fsize = new Float32Array(n * 8), seed = new Float32Array(n * 4), pos = new Float32Array(n * 12);
  const idx = [];
  tongues.forEach((t, i) => {
    const cs = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
    cs.forEach((c, k) => {
      center.set(t.p, (i * 4 + k) * 3); pos.set(t.p, (i * 4 + k) * 3);
      corner.set(c, (i * 4 + k) * 2); fsize.set([t.w / 2, t.h], (i * 4 + k) * 2); seed[i * 4 + k] = t.seed ?? Math.random();
    });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('center', new THREE.BufferAttribute(center, 3));
  g.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('fsize', new THREE.BufferAttribute(fsize, 2));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.setIndex(idx);
  // großzügige Grenzen (Billboards wachsen im Shader)
  let r = 0; for (const t of tongues) r = Math.max(r, Math.hypot(...t.p) + Math.max(t.w, t.h) * (kind === 'smoke' ? 3 : 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, kind === 'smoke' ? 1 : 0, 0), r + (kind === 'smoke' ? 2.5 : 0.2));
  const mesh = new THREE.Mesh(g, billMat(kind, cols));
  mesh.frustumCulled = true;
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.renderOrder = kind === 'smoke' ? 3 : 4;
  mesh.onBeforeRender = tick;
  return mesh;
}

// Weiches Leuchten (Sprite)
let GLOW_TEX = null;
function glowTex() {
  if (GLOW_TEX) return GLOW_TEX;
  const c = makeCanvas(128);
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  GLOW_TEX = new THREE.CanvasTexture(c);
  GLOW_TEX.colorSpace = THREE.SRGBColorSpace;
  return GLOW_TEX;
}
export function makeGlow(color, size, opacity = 0.6) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  s.renderOrder = 5;
  return s;
}

// Komplettes Feuer: Flammen + Glut-Leuchten + Rauch, mit setLit
export function makeFire({ radius = 0.3, height = 0.7, n = 6, seed = 1, smoke = true, glow = 0.9, cols } = {}) {
  const grp = new THREE.Group();
  const tongues = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed, r = i === 0 ? 0 : radius * (0.35 + ((i * 37) % 10) / 20);
    const big = i === 0 ? 1.15 : 0.6 + ((i * 53) % 10) / 25;
    tongues.push({ p: [Math.cos(a) * r, 0, Math.sin(a) * r], w: radius * 1.6 * big, h: height * big, seed: (seed * 7 + i * 0.137) % 1 });
  }
  const flames = makeBillboards(tongues, 'flame', cols);
  grp.add(flames);
  if (glow) { const g = makeGlow(0xff8a3a, radius * 6 * glow, 0.35); g.position.y = height * 0.35; grp.add(g); grp.userData.glow = g; }
  if (smoke) {
    const puffs = [];
    for (let i = 0; i < 5; i++) puffs.push({ p: [(i % 2 - 0.5) * radius * 0.5, height * 0.7, ((i * 3) % 2 - 0.5) * radius * 0.5], w: radius * 2.2, h: radius * 2.2, seed: i / 5 + seed * 0.1 });
    const sm = makeBillboards(puffs, 'smoke');
    grp.add(sm);
  }
  return grp;
}

// ---------------------------------------------------------------- Zeitriss
const RIFT_FRAG = `
uniform float uTime; uniform float uOpen;
varying vec2 vUv; varying float vSeed;
${NOISE_GLSL}
void main(){
  vec2 uv = vUv; float t = uTime;
  vec2 p = vec2((uv.x - 0.5) * 2.0, uv.y * 2.0 - 1.0);
  // linsenförmiger, zackiger Riss
  float lens = sqrt(max(0.0, 1.0 - p.y * p.y));
  float jag = (fbm(vec2(p.y * 6.0, t * 0.6)) - 0.5) * 0.35 + (vnoise(vec2(p.y * 23.0, t * 2.0)) - 0.5) * 0.12;
  float w = lens * (0.24 + 0.05 * sin(t * 1.3)) * uOpen;
  float d = abs(p.x + jag * lens) / max(w, 1e-3);
  float inside = 1.0 - smoothstep(0.75, 1.0, d);
  // Wirbel im Inneren
  float ang = atan(p.y, p.x * 3.0), rad = length(vec2(p.x * 3.0, p.y));
  float sw = fbm(vec2(ang * 1.5 + t * 0.7 - rad * 3.0, rad * 4.0 - t * 1.4));
  float sw2 = fbm(vec2(p.x * 8.0 + t * 0.4, p.y * 5.0 - t * 0.9));
  vec3 deep = vec3(0.05, 0.02, 0.18), violet = vec3(0.55, 0.2, 1.0), cyan = vec3(0.4, 0.95, 1.0), gold = vec3(1.0, 0.78, 0.4);
  vec3 col = mix(deep, violet, smoothstep(0.35, 0.75, sw));
  col = mix(col, cyan, smoothstep(0.62, 0.85, sw2) * 0.8);
  col += gold * pow(smoothstep(0.55, 0.9, sw * sw2 * 1.8), 2.0) * 0.6;
  // heller Rand
  float rim = smoothstep(0.55, 0.95, d) * (1.0 - smoothstep(0.95, 1.25, d));
  float flick = 0.85 + 0.15 * vnoise(vec2(t * 9.0, p.y * 3.0));
  col = mix(col, vec3(0.85, 0.95, 1.0) * 2.2, rim * flick);
  // äußerer Schein
  float halo = exp(-max(0.0, d - 1.0) * 2.2) * lens * (1.0 - inside) * 0.55;
  vec3 hc = mix(violet, cyan, 0.5 + 0.5 * sin(t * 0.8 + p.y * 3.0));
  vec3 outc = col * inside * 1.4 + hc * halo * flick;
  float a = clamp(inside + halo, 0.0, 1.0);
  gl_FragColor = vec4(outc, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function makeRiftPlane(w = 2.6, h = 4.4) {
  const g = makeBillboards([{ p: [0, 0, 0], w, h, seed: 0.3 }], 'flame');
  g.material = new THREE.ShaderMaterial({
    uniforms: { uTime: FX_TIME, uOpen: { value: 1 } },
    vertexShader: BILL_VERT.replace('(SMOKE_CENTER)', '0.0'),
    fragmentShader: RIFT_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  g.renderOrder = 6;
  return g;
}

// Funken-/Staubteilchen, die zum Riss gezogen werden (Points)
export function makeMotes(n = 90, radius = 3, color = 0xbfe8ff) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { seed[i] = Math.random(); pos.set([0, 0, 0], i * 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), radius + 3);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: FX_TIME, uR: { value: radius }, uCol: { value: new THREE.Color(color) }, uPx: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uTime; uniform float uR; varying float vA;
      void main(){
        float life = fract(uTime * (0.08 + seed * 0.07) + seed * 7.0);
        float a = seed * 40.0 + life * 3.0;
        float r = uR * (1.0 - life) + 0.1;
        vec3 p = vec3(cos(a) * r, 0.4 + seed * 3.6 + sin(life * 6.28 + seed) * 0.3 - life * 0.3, sin(a) * r * 0.6);
        vA = smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.85, 1.0, life));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (40.0 + seed * 40.0) / max(1.0, -mv.z);
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = (1.0 - smoothstep(0.1, 0.5, d)) * vA; gl_FragColor = vec4(uCol * a * 1.8, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, m);
  p.renderOrder = 6;
  p.onBeforeRender = tick;
  return p;
}

// Senkrechter, weicher Lichtschein (Tagebuchseite, Zeitsplitter)
export function makeBeam(color = 0xffd890, h = 2.2, w = 0.5) {
  const c = makeCanvas(32, 128);
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 128);
  const hg = x.createLinearGradient(0, 0, 32, 0);
  hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(0.5, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = hg; x.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const grp = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    pl.position.y = h / 2; pl.rotation.y = i * Math.PI / 2;
    pl.renderOrder = 5;
    grp.add(pl);
  }
  grp.userData.material = m;
  return grp;
}
