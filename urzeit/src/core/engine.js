// 3D-Grundgerüst: Renderer, Szene, Kamera, Spielschleife.
import * as THREE from 'three';

export const QUALITY = {
  // Auflösung (Anteil der Bildschirm-Pixeldichte), Schattenkarte, Sichtweite, Gras, Nachbearbeitung
  niedrig: { dpr: 1.25, shadow: 1024, view: 1400, grass: 0.35, post: false, msaa: true },
  mittel: { dpr: 1.75, shadow: 2048, view: 2200, grass: 0.7, post: true, msaa: true },
  hoch: { dpr: 2.25, shadow: 4096, view: 3200, grass: 1.0, post: true, msaa: true },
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
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
  }

  setQuality(name) {
    this.qualityName = name;
    this.q = QUALITY[name] || QUALITY.hoch;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.dpr));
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
      this.time += dt;
      this.frame++;
      for (const fn of this.updaters) fn(this.paused ? 0 : dt, this.time, dt);
      if (this.renderHook) this.renderHook(dt);
      else this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(loop);
  }
}
