// Urzeit – Inventar-Symbole (96 px, transparent) aus den echten 3D-Modellen, „Feldbuch 1912“-Anmutung.
// await buildIcons(renderer, onProgress?) → rendert seitenweise (4×4 Zellen à 128 px) in ein Render-Target,
// Tonwert/sRGB im eigenen Durchgang, dann 2D-Nachbearbeitung (Tusche-Kontur, weicher Schatten) → Blob-URLs.
// Ergebnis wird im localStorage zwischengespeichert (Atlas-PNG); iconURL(id) → URL oder null.
import * as THREE from 'three';
import { ITEMS } from '../game/items.js';
import { createItemModel, ITEM_VIEW } from '../game/models/items.js';
import { createStructureModel, STRUCTURE_INFO } from '../game/models/structures.js';

export const ICON_IDS = Object.keys(ITEMS);
export const ICON_SIZE = 96;
const ICON_VERSION = 3;
const CELL = 128, PER = 4; // Render-Zelle, Zellen je Seitenkante
const URLS = {};
export function iconURL(id) { return URLS[id] || null; }
export function iconURLs() { return { ...URLS }; }

const cacheKey = () => `urzeit-icons-v${ICON_VERSION}-${ICON_IDS.length}-${hashStr(ICON_IDS.join(','))}`;
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));
const toURL = (c) => new Promise((res) => { if (c.toBlob) c.toBlob((b) => res(b ? URL.createObjectURL(b) : c.toDataURL()), 'image/png'); else res(c.toDataURL()); });
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ------------------------------------------------------------------ Szene
const CAM_DIR = new THREE.Vector3(0.52, 0.62, -0.86).normalize(); // von vorne-rechts-oben (Vorderseite = −Z)
function makeStage() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x5a4634, 1.1));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(-1.2, 2.4, -1.4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xd8e4ff, 0.7); fill.position.set(2, 0.6, -0.5); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffe8c8, 1.1); rim.position.set(0.6, 1.2, 2.2); scene.add(rim);
  const pivot = new THREE.Group(); scene.add(pivot);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  return { scene, pivot, cam };
}
// Ausrichtung je Ansicht: gehaltene Dinge diagonal flach zur Kamera, Schusswaffen seitlich, Schild von vorn
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3();
function poseFor(view) {
  _b.copy(CAM_DIR); _r.crossVectors(new THREE.Vector3(0, 1, 0), _b).normalize(); _u.crossVectors(_b, _r).normalize();
  const m = new THREE.Matrix4();
  const S = Math.SQRT1_2;
  if (view === 'tool' || view === 'bow') {
    const X = _b.clone().negate(), Y = _r.clone().add(_u).multiplyScalar(S), Z = _r.clone().sub(_u).multiplyScalar(S);
    m.makeBasis(X, Y, Z);
    m.multiply(new THREE.Matrix4().makeRotationY(view === 'bow' ? -0.5 : -0.42)).multiply(new THREE.Matrix4().makeRotationX(0.12));
  } else if (view === 'gun') {
    const c = Math.cos(-0.32), s = Math.sin(-0.32);
    const r2 = _r.clone().multiplyScalar(c).addScaledVector(_u, s), u2 = _r.clone().multiplyScalar(-s).addScaledVector(_u, c);
    m.makeBasis(_b.clone().negate(), u2, r2);
    m.multiply(new THREE.Matrix4().makeRotationY(-0.35));
  } else if (view === 'shield') {
    m.makeBasis(_r.clone().negate(), _u.clone(), _b.clone().negate());
    m.multiply(new THREE.Matrix4().makeRotationY(0.45)).multiply(new THREE.Matrix4().makeRotationX(-0.2));
  }
  return m; // Bodenmodelle: Einheitsmatrix (Kamera schaut schräg von oben)
}
function modelFor(id) {
  if (STRUCTURE_INFO[id]) {
    const o = createStructureModel(id);
    o.userData.setLit?.(true);
    o.userData.setOpen?.(0, 1, true);
    return { obj: o, view: 'ground' };
  }
  const o = createItemModel(id);
  o.traverse((q) => { if (q.isSprite) q.visible = false; }); // Leucht-Sprites nicht ins Symbol
  return { obj: o, view: ITEM_VIEW[id] || 'ground' };
}
const _box = new THREE.Box3(), _tmp = new THREE.Box3(), _v = new THREE.Vector3();
function fit(stage, obj) {
  // Rahmen nur aus „festen“ Meshes (keine Flammen/Leuchtsprites)
  obj.updateMatrixWorld(true);
  const view = stage.cam.matrixWorldInverse;
  _box.makeEmpty();
  obj.traverse((o) => {
    if (!o.isMesh || o.material?.isShaderMaterial || (o.material?.blending === THREE.AdditiveBlending)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(view);
      _box.expandByPoint(_v);
    }
  });
  if (_box.isEmpty()) _box.set(_tmp.min.set(-0.3, -0.3, -1), _tmp.max.set(0.3, 0.3, 1));
  const cx = (_box.min.x + _box.max.x) / 2, cy = (_box.min.y + _box.max.y) / 2;
  const half = Math.max(_box.max.x - _box.min.x, _box.max.y - _box.min.y) / 2 / 0.86;
  const c = stage.cam;
  c.left = cx - half; c.right = cx + half; c.top = cy + half; c.bottom = cy - half;
  c.near = -_box.max.z - 10; c.far = -_box.min.z + 10;
  c.updateProjectionMatrix();
}

// Tonwert-Durchgang (ACES wie im Spiel, sRGB, Ent-Vormultiplizieren, Y-Spiegelung, leichte Sepia-Tönung)
function makePost() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, uExp: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tSrc; uniform float uExp; varying vec2 vUv;
      vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 aces(vec3 c){
        const mat3 IN = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
        const mat3 OUT = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));
        c *= uExp / 0.6; c = IN * c; c = RRTAndODTFit(c); c = OUT * c; return clamp(c, 0.0, 1.0);
      }
      vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec4 s = texture2D(tSrc, vec2(vUv.x, 1.0 - vUv.y));
        float a = clamp(s.a, 0.0, 1.0);
        vec3 c = a > 0.0 ? s.rgb / max(a, 1e-4) : vec3(0.0);
        c = toSRGB(aces(c));
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(c, l * vec3(1.06, 0.98, 0.84), 0.12);
        gl_FragColor = vec4(c, a);
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  return { scene, cam: new THREE.Camera(), mat };
}

// 2D: Tusche-Kontur + weicher Schatten, 96 px
const INK = '#2b1d12';
function finishIcon(src, sx, sy) {
  const S = ICON_SIZE, k = S / CELL;
  const a = canvas(S); const ax = a.getContext('2d');
  ax.imageSmoothingQuality = 'high';
  ax.drawImage(src, sx, sy, CELL, CELL, 0, 0, S, S);
  const sil = canvas(S); const sx2 = sil.getContext('2d');
  sx2.drawImage(a, 0, 0); sx2.globalCompositeOperation = 'source-in'; sx2.fillStyle = INK; sx2.fillRect(0, 0, S, S);
  const o = canvas(S); const ox = o.getContext('2d');
  ox.globalAlpha = 0.55;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) ox.drawImage(sil, dx, dy);
  ox.globalAlpha = 1;
  const out = canvas(S); const x = out.getContext('2d');
  x.shadowColor = 'rgba(30,20,10,0.42)'; x.shadowBlur = 4; x.shadowOffsetX = 1.5 * k * 1.33; x.shadowOffsetY = 2.5;
  x.drawImage(o, 0, 0);
  x.shadowColor = 'transparent';
  x.drawImage(a, 0, 0);
  return out;
}

// ------------------------------------------------------------------ Aufbau
let building = null;
export function buildIcons(renderer, onProgress, opts = {}) {
  if (!building) building = run(renderer, onProgress || (() => {}), opts).catch((e) => { console.warn('Symbole', e); building = null; return URLS; });
  return building;
}
async function run(renderer, onProgress, opts) {
  const t0 = performance.now();
  const ids = ICON_IDS;
  if (opts.cache !== false && await fromCache(ids, onProgress)) { buildIcons.time = performance.now() - t0; return URLS; }
  const stage = makeStage(), post = makePost();
  const W = CELL * PER;
  const rt = new THREE.WebGLRenderTarget(W, W, { type: THREE.HalfFloatType, samples: 4, colorSpace: THREE.LinearSRGBColorSpace });
  const out = new THREE.WebGLRenderTarget(W, W, { type: THREE.UnsignedByteType, depthBuffer: false });
  const prev = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sm: renderer.shadowMap.autoUpdate };
  const pix = new Uint8Array(W * W * 4);
  const page = canvas(W); const px = page.getContext('2d');
  const img = px.createImageData(W, W);
  const atlas = canvas(ICON_SIZE * 12, ICON_SIZE * Math.ceil(ids.length / 12)); const atx = atlas.getContext('2d');
  const pending = [];
  const perPage = PER * PER;
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  try {
    for (let p0 = 0; p0 < ids.length; p0 += perPage) {
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0); renderer.clear(true, true, true);
      const n = Math.min(perPage, ids.length - p0);
      for (let i = 0; i < n; i++) {
        const id = ids[p0 + i];
        let m;
        try { m = modelFor(id); } catch (e) { console.warn('Symbol', id, e); continue; }
        stage.pivot.clear();
        const holder = new THREE.Group();
        holder.add(m.obj);
        holder.matrixAutoUpdate = false; holder.matrix.copy(poseFor(m.view));
        stage.pivot.add(holder);
        stage.cam.position.copy(CAM_DIR).multiplyScalar(20); stage.cam.lookAt(0, 0, 0); stage.cam.updateMatrixWorld(true);
        fit(stage, holder);
        const cx = (i % PER) * CELL, cy = Math.floor(i / PER) * CELL;
        rt.viewport.set(cx, W - cy - CELL, CELL, CELL); rt.scissor.set(cx, W - cy - CELL, CELL, CELL); rt.scissorTest = true;
        renderer.setRenderTarget(rt);
        renderer.clearDepth();
        renderer.render(stage.scene, stage.cam);
        stage.pivot.clear();
      }
      rt.scissorTest = false; rt.viewport.set(0, 0, W, W); rt.scissor.set(0, 0, W, W);
      post.mat.uniforms.tSrc.value = rt.texture;
      post.mat.uniforms.uExp.value = renderer.toneMappingExposure || 1;
      renderer.setRenderTarget(out); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
      renderer.render(post.scene, post.cam);
      renderer.readRenderTargetPixels(out, 0, 0, W, W, pix);
      img.data.set(pix); px.putImageData(img, 0, 0);
      for (let i = 0; i < n; i++) {
        const k = p0 + i, id = ids[k];
        const c = finishIcon(page, (i % PER) * CELL, Math.floor(i / PER) * CELL);
        atx.drawImage(c, (k % 12) * ICON_SIZE, Math.floor(k / 12) * ICON_SIZE);
        pending.push(toURL(c).then((u) => { URLS[id] = u; }));
      }
      onProgress(Math.min(0.97, (p0 + n) / ids.length));
      await frame();
    }
  } finally {
    renderer.setRenderTarget(prev.rt); renderer.autoClear = prev.auto; renderer.setClearColor(prev.cc, prev.ca); renderer.shadowMap.autoUpdate = prev.sm;
    rt.dispose(); out.dispose();
  }
  await Promise.all(pending);
  if (opts.cache !== false) { try { localStorage.setItem(cacheKey(), atlas.toDataURL('image/png')); } catch (e) { /* Speicher voll: egal */ } }
  buildIcons.time = performance.now() - t0;
  onProgress(1);
  return URLS;
}
async function fromCache(ids, onProgress) {
  let data = null;
  try { data = localStorage.getItem(cacheKey()); } catch (e) { data = null; }
  if (!data) return false;
  const im = new Image();
  const ok = await new Promise((res) => { im.onload = () => res(true); im.onerror = () => res(false); im.src = data; });
  if (!ok) return false;
  const pend = ids.map((id, k) => {
    const c = canvas(ICON_SIZE);
    c.getContext('2d').drawImage(im, (k % 12) * ICON_SIZE, Math.floor(k / 12) * ICON_SIZE, ICON_SIZE, ICON_SIZE, 0, 0, ICON_SIZE, ICON_SIZE);
    return toURL(c).then((u) => { URLS[id] = u; });
  });
  await Promise.all(pend);
  onProgress(1);
  return true;
}
// Zwischenspeicher verwerfen (z. B. nach Modelländerungen)
export function clearIconCache() { try { for (const k of Object.keys(localStorage)) if (k.startsWith('urzeit-icons-')) localStorage.removeItem(k); } catch (e) { /* */ } }
