// Nachbearbeitung: HDR-Szene (MSAA 4×) → dezentes Bloom, Sonnenstrahlen, Farbabstimmung, ACES-Tonwerte
// (Belichtung kommt vom Himmel über renderer.toneMappingExposure), Vignette, Unterwasser-Verzerrung.
// API: const post = new Post(engine, sky); engine.renderHook = (dt) => post.render(dt);
// Ohne engine.q.post wird die Szene direkt gezeichnet.
import * as THREE from 'three';
import { ATMOS } from '../world/sky.js';

const VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const DOWN_FS = /* glsl */`
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThresh;   // < 0: ohne Schwelle
varying vec2 vUv;
vec3 tap(vec2 o) {
  vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
  if (uThresh > 0.0) {
    float l = max(c.r, max(c.g, c.b));
    float k = max(l - uThresh, 0.0); k = k * k / (k + uThresh * 0.5 + 1e-4);
    c *= k / max(l, 1e-4);
    c /= 1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.25; // gegen Glühwürmchen
  }
  return c;
}
void main() {
  vec3 c = tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
  c = c * 0.18 + tap(vec2(0.0)) * 0.28;
  gl_FragColor = vec4(c, 1.0);
}`;

const UP_FS = /* glsl */`
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uK;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1.0, -1.0) * uTexel).rgb
         + texture2D(tSrc, vUv + vec2(-1.0, 1.0) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1.0, 1.0) * uTexel).rgb;
  gl_FragColor = vec4(c * 0.25 * uK, 1.0);
}`;

// Himmelsmaske nahe der Sonne (Tiefe = fern) → radial verwischt
const SHAFT_FS = /* glsl */`
uniform sampler2D tDepth;
uniform sampler2D tSrc;
uniform vec2 uSun;      // Sonne in UV
uniform float uAspect;
uniform float uMode;    // 0: Maske, 1: Verwischen
varying vec2 vUv;
float mask(vec2 p) {
  float d = texture2D(tDepth, p).r;
  float sky = step(0.99995, d);
  vec2 q = (p - uSun) * vec2(uAspect, 1.0);
  return sky * exp(-dot(q, q) * 9.0);
}
void main() {
  if (uMode < 0.5) {
    gl_FragColor = vec4(vec3(mask(vUv)), 1.0);
    return;
  }
  vec2 dl = (vUv - uSun) / 28.0 * 0.95;
  vec2 p = vUv;
  float acc = 0.0, w = 1.0;
  for (int i = 0; i < 28; i++) {
    acc += texture2D(tSrc, p).r * w;
    w *= 0.955; p -= dl;
  }
  gl_FragColor = vec4(vec3(acc / 14.0), 1.0);
}`;

const COMP_FS = /* glsl */`
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tShaft;
uniform float uBloomK;
uniform vec3 uShaftCol;
uniform float uTime;
uniform float uUnder;
uniform vec3 uWaterCol;
uniform float uVig;
varying vec2 vUv;
float hh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  if (uUnder > 0.5) uv += vec2(sin(uv.y * 23.0 + uTime * 1.9), cos(uv.x * 17.0 + uTime * 1.6)) * 0.0022;
  vec3 c = texture2D(tScene, uv).rgb;
  c += texture2D(tBloom, uv).rgb * uBloomK;
  c += texture2D(tShaft, uv).r * uShaftCol;
  // Farbabstimmung im linearen Raum: leichte Sättigung, Schatten minimal kühler, Lichter minimal wärmer
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.07);
  c *= mix(vec3(0.97, 0.99, 1.04), vec3(1.03, 1.0, 0.96), smoothstep(0.02, 0.6, l));
  if (uUnder > 0.5) {
    vec2 q = vUv - 0.5;
    c = mix(c, uWaterCol * 1.2, clamp(dot(q, q) * 1.4, 0.0, 0.5));
  }
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.82);
  c *= 1.0 - uVig * smoothstep(0.12, 0.62, dot(q, q) * 2.2);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hh(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) / 255.0;
}`;

const _v = new THREE.Vector3(), _sz = new THREE.Vector2();

export class Post {
  constructor(engine, sky) {
    this.engine = engine; this.sky = sky;
    const r = this.renderer = engine.renderer;
    const ext = r.extensions;
    const hdr = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    this.type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.maxSamples = Math.min(4, r.capabilities.maxSamples || 4);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mk = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.mDown = mk(DOWN_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 1 } });
    this.mUp = mk(UP_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uK: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mShaft = mk(SHAFT_FS, { tDepth: { value: null }, tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uMode: { value: 0 } });
    this.mComp = mk(COMP_FS, {
      tScene: { value: null }, tBloom: { value: null }, tShaft: { value: null }, uBloomK: { value: 0.07 }, uShaftCol: { value: new THREE.Vector3() },
      uTime: { value: 0 }, uUnder: { value: 0 }, uWaterCol: { value: new THREE.Vector3() }, uVig: { value: 0.28 },
    }, { toneMapped: true });
    this.time = 0;
    this.w = 0; this.h = 0;
    this.targets = [];
  }

  _alloc(w, h) {
    for (const t of this.targets) t.dispose();
    const opt = { type: this.type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: this.type, samples: this.maxSamples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt.depthTexture = new THREE.DepthTexture(w, h);
    this.rt.depthTexture.type = THREE.UnsignedIntType;
    this.bloom = [];
    let bw = w, bh = h;
    for (let i = 0; i < 5; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); this.bloom.push(new THREE.WebGLRenderTarget(bw, bh, opt)); }
    const sw = Math.max(1, w >> 2), sh = Math.max(1, h >> 2);
    this.shA = new THREE.WebGLRenderTarget(sw, sh, { ...opt, type: THREE.UnsignedByteType });
    this.shB = new THREE.WebGLRenderTarget(sw, sh, { ...opt, type: THREE.UnsignedByteType });
    this.targets = [this.rt, ...this.bloom, this.shA, this.shB];
    this.w = w; this.h = h;
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qScene, this.qCam);
  }

  render(dt) {
    const e = this.engine, r = this.renderer;
    if (!e.q || !e.q.post) { r.setRenderTarget(null); r.render(e.scene, e.camera); return; }
    this.time += dt || 0.016;
    r.getDrawingBufferSize(_sz);
    if (_sz.x !== this.w || _sz.y !== this.h) this._alloc(_sz.x, _sz.y);
    const exp = Math.max(1e-3, r.toneMappingExposure || 1);

    // Szene in HDR
    r.setRenderTarget(this.rt);
    r.render(e.scene, e.camera);
    const auto = r.autoClear;
    r.autoClear = false;

    // Bloom: Abwärtskette mit weicher Schwelle, dann aufwärts addieren
    const md = this.mDown.uniforms;
    let src = this.rt.texture, sw = this.w, sh = this.h;
    for (let i = 0; i < this.bloom.length; i++) {
      md.tSrc.value = src; md.uTexel.value.set(1 / sw, 1 / sh); md.uThresh.value = i === 0 ? 1.15 / exp : -1;
      this._pass(this.mDown, this.bloom[i]);
      src = this.bloom[i].texture; sw = this.bloom[i].width; sh = this.bloom[i].height;
    }
    const mu = this.mUp.uniforms;
    for (let i = this.bloom.length - 1; i > 0; i--) {
      const s = this.bloom[i];
      mu.tSrc.value = s.texture; mu.uTexel.value.set(0.5 / s.width, 0.5 / s.height); mu.uK.value = 0.85;
      this._pass(this.mUp, this.bloom[i - 1]);
    }

    // Sonnenstrahlen (nur wenn die Sonne vor der Kamera steht und Tag ist)
    const cu = this.mComp.uniforms;
    const sky = this.sky;
    const sunDir = sky?.sunDir;
    let shaft = 0;
    const under = ATMOS.uAtmWater.value.x > 0.5;
    if (sunDir && !under) {
      const cam = e.camera;
      _v.copy(sunDir).multiplyScalar(1000).add(cam.position).project(cam);
      const fwd = cam.getWorldDirection(new THREE.Vector3()).dot(sunDir);
      const on = fwd > 0 && Math.abs(_v.x) < 1.6 && Math.abs(_v.y) < 1.6;
      shaft = on ? Math.min(1, fwd * 1.6) * Math.max(0, Math.min(1, sunDir.y * 6 + 0.3)) * (sky.dayFactor ?? 1) : 0;
      if (shaft > 0.01) {
        const ms = this.mShaft.uniforms;
        ms.tDepth.value = this.rt.depthTexture; ms.uSun.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5); ms.uAspect.value = this.w / this.h;
        ms.uMode.value = 0; this._pass(this.mShaft, this.shA);
        ms.tSrc.value = this.shA.texture; ms.uMode.value = 1; this._pass(this.mShaft, this.shB);
      }
    }
    const sc = sky?.sun ? sky.sun.color : null;
    const si = sky?.sun ? sky.sun.intensity : 0;
    const k = shaft * 0.09;
    if (sc) cu.uShaftCol.value.set(sc.r * si * k, sc.g * si * k, sc.b * si * k); else cu.uShaftCol.value.set(0, 0, 0);

    // Zusammensetzen auf den Bildschirm
    cu.tScene.value = this.rt.texture; cu.tBloom.value = this.bloom[0].texture; cu.tShaft.value = this.shB.texture;
    cu.uTime.value = this.time; cu.uUnder.value = under ? 1 : 0;
    const wc = ATMOS.uAtmWaterCol.value; cu.uWaterCol.value.set(wc.x, wc.y, wc.z);
    if (shaft <= 0.01) cu.uShaftCol.value.set(0, 0, 0);
    this._pass(this.mComp, null);
    r.autoClear = auto;
  }

  dispose() { for (const t of this.targets) t.dispose(); }
}
