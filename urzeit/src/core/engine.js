// 3D-Grundgerüst: Renderer, Szene, Kamera, Spielschleife.
import * as THREE from 'three';

export const QUALITY = {
  // Auflösung (Anteil der Bildschirm-Pixeldichte), Schattenkarte, Sichtweite, Gras, Nachbearbeitung
  niedrig: { dpr: 1.25, shadow: 1024, view: 1400, grass: 0.35, post: false, msaa: true },
  mittel: { dpr: 1.75, shadow: 2048, view: 2200, grass: 0.7, post: true, msaa: true },
  hoch: { dpr: 2.0, shadow: 4096, view: 3200, grass: 1.0, post: true, msaa: true },
};

export class Engine {
  constructor(container, qualityName = 'hoch') {
    this.container = container;
    this.qualityName = qualityName;
    this.q = QUALITY[qualityName] || QUALITY.hoch;
    const r = new THREE.WebGLRenderer({ antialias: this.q.msaa, powerPreference: 'high-performance', alpha: false, stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.dpr));
    r.domElement.id = 'gl';
    container.appendChild(r.domElement);
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.12, 6000);
    this.camera.rotation.order = 'YXZ';
    this.time = 0;          // Sekunden seit Start (Echtzeit, ohne Pausen)
    this.frame = 0;
    this.updaters = [];     // fn(dt, t)
    this.renderHook = null; // optional: eigene Render-Funktion (z. B. Nachbearbeitung)
    this.paused = false;
    this.fps = 60;
    this._last = 0;
    // Dynamische Auflösung: bei Rucklern weniger Pixel, wenn wieder Luft ist, mehr (mit Sperrzeit gegen Pendeln)
    this.dyn = { scale: 1, acc: 0, n: 0, block: 0, enabled: true };
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
  }

  pixelRatio() { return Math.max(1, Math.min(window.devicePixelRatio || 1, this.q.dpr) * this.dyn.scale); }

  setQuality(name) {
    this.qualityName = name;
    this.q = QUALITY[name] || QUALITY.hoch;
    this.dyn.scale = 1; this.dyn.block = 0;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.resize();
    for (const fn of this.onQuality || []) fn(this.q, name);
  }

  resize() {
    const w = window.innerWidth, h = window.visualViewport?.height || window.innerHeight;
    document.documentElement.style.setProperty('--vh', h + 'px');
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.width = w; this.height = h;
    for (const fn of this.onResize || []) fn(w, h);
  }

  dynRes(dt) {
    const d = this.dyn;
    if (!d.enabled || this.paused || document.hidden) { d.acc = 0; d.n = 0; return; }
    d.acc += dt; d.n++;
    if (d.block > 0) d.block -= dt;
    if (d.acc < 2) return;
    const fps = d.n / d.acc; d.acc = 0; d.n = 0;
    let s = d.scale;
    // starke Einbrüche (z. B. wenn das Handy warm wird und heruntertaktet): schneller und weiter herunter
    if (fps < 44 && s > 0.55) { s = Math.max(0.55, s - (fps < 32 ? 0.15 : 0.1)); d.block = d.raised ? 40 : 8; d.raised = false; }
    else if (fps > 57 && s < 1 && d.block <= 0) { s = Math.min(1, s + 0.05); d.raised = true; }
    else d.raised = false;
    if (s !== d.scale) {
      const before = this.pixelRatio();
      d.scale = s;
      if (this.pixelRatio() !== before) { this.renderer.setPixelRatio(this.pixelRatio()); this.resize(); }
    }
  }

  add(fn) { this.updaters.push(fn); return fn; }
  remove(fn) { const i = this.updaters.indexOf(fn); if (i >= 0) this.updaters.splice(i, 1); }

  start() {
    const loop = (ms) => {
      requestAnimationFrame(loop);
      const now = ms / 1000;
      let dt = this._last ? now - this._last : 1 / 60;
      this._last = now;
      if (dt > 0.1) dt = 0.1;
      if (dt <= 0) return;
      this.fps = this.fps * 0.95 + (1 / dt) * 0.05;
      this.dynRes(dt);
      this.time += dt;
      this.frame++;
      for (const fn of this.updaters) fn(this.paused ? 0 : dt, this.time, dt);
      if (this.renderHook) this.renderHook(dt);
      else this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(loop);
  }
}
