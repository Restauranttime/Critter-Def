// Karte der Insel im Stil einer kolorierten Expeditionskarte: Relief, Höhenlinien, Nebel über Unentdecktem, Markierungen.
import { h, icon, clear } from './dom.js';
import { BIOME } from '../world/gen.js';

const RES = 1024;
const BCOL = {
  [BIOME.OCEAN]: [150, 180, 172], [BIOME.BEACH]: [226, 211, 160], [BIOME.GRASS]: [170, 178, 108], [BIOME.FOREST]: [124, 146, 86],
  [BIOME.JUNGLE]: [92, 132, 72], [BIOME.SWAMP]: [118, 130, 86], [BIOME.MOUNTAIN]: [156, 146, 128], [BIOME.SNOW]: [236, 233, 224],
  [BIOME.VOLCANO]: [112, 94, 84], [BIOME.TAIGA]: [134, 150, 112],
};
let baseCache = null;

export function renderBaseMap(world) {
  if (baseCache && baseCache.world === world) return baseCache.canvas;
  const N = world.N, H = world.h, W = world.water, B = world.biome;
  const step = (N - 1) / RES;
  const cv = document.createElement('canvas');
  cv.width = cv.height = RES;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(RES, RES);
  const d = img.data;
  const at = (i, j) => H[Math.min(N - 1, Math.round(j * step)) * N + Math.min(N - 1, Math.round(i * step))];
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      const gi = Math.min(N - 1, Math.round(i * step)), gj = Math.min(N - 1, Math.round(j * step));
      const k = gj * N + gi;
      const hh = H[k], ww = W[k];
      let r, g, b;
      if (ww > hh + 0.05 && ww > 0.01 || hh < 0) {
        // Wasser: Tiefe färbt
        const depth = Math.max(0, (ww > 0 ? ww : 0) - hh);
        const t = Math.min(1, depth / 40);
        if (ww > 0.5) { r = 104; g = 150; b = 172; } // Fluss / See
        else { r = 168 - 70 * t; g = 196 - 62 * t; b = 192 - 40 * t; }
        // Brandungslinie
        if (depth < 1.2 && ww <= 0.5) { r += 25; g += 22; b += 14; }
      } else {
        const c = BCOL[B[k]] || BCOL[BIOME.GRASS];
        r = c[0]; g = c[1]; b = c[2];
        // Relief (Licht von Nordwesten)
        const hx = at(i + 1, j) - at(i - 1, j), hz = at(i, j + 1) - at(i, j - 1);
        const sh = Math.max(-0.55, Math.min(0.45, (-hx - hz) * 0.055));
        const f = 1 + sh;
        r *= f; g *= f; b *= f;
        // Höhenlinien alle 40 m
        const c0 = Math.floor(hh / 40), c1 = Math.floor(at(i + 1, j) / 40), c2 = Math.floor(at(i, j + 1) / 40);
        if (c0 !== c1 || c0 !== c2) { r *= 0.8; g *= 0.76; b *= 0.7; }
        // Lava
        if (world.volcano && Math.hypot(i * 4 - 2048 - world.volcano.x, j * 4 - 2048 - world.volcano.z) < 46) { r = 214; g = 96; b = 42; }
      }
      // Papierkorn
      const n = (rnd() - 0.5) * 10;
      const o = (j * RES + i) * 4;
      d[o] = Math.max(0, Math.min(255, r * 0.86 + 232 * 0.14 + n));
      d[o + 1] = Math.max(0, Math.min(255, g * 0.86 + 216 * 0.14 + n));
      d[o + 2] = Math.max(0, Math.min(255, b * 0.86 + 176 * 0.14 + n));
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Gitternetz und Rand
  ctx.strokeStyle = 'rgba(70,45,20,.16)';
  ctx.lineWidth = 1;
  for (let k = 1; k < 8; k++) { const p = k * RES / 8; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, RES); ctx.moveTo(0, p); ctx.lineTo(RES, p); ctx.stroke(); }
  ctx.font = 'italic 600 15px Georgia, serif';
  ctx.fillStyle = 'rgba(60,40,20,.55)';
  const labels = [['Nordgipfel', -200, -1500], ['Feuerberg', 980, -620], ['Grüner Sumpf', 820, 820], ['Südstrand', 0, 1650], ['Westküste', -1600, 500]];
  for (const [t, x, z] of labels) { const w = ctx.measureText(t).width; ctx.fillText(t, (x + 2048) / 4 - w / 2, (z + 2048) / 4); }
  baseCache = { world, canvas: cv };
  return cv;
}

export class MapView {
  constructor(game, onClose) {
    this.game = game;
    this.zoom = 1; this.px = 0; this.py = 0;
    this.el = h('div', { class: 'mapwrap' });
    this.cv = document.createElement('canvas');
    this.cv.width = this.cv.height = RES;
    this.el.appendChild(this.cv);
    this.marks = h('div', { style: { position: 'absolute', inset: 0, pointerEvents: 'none' } });
    this.el.appendChild(this.marks);
    const zb = (t, f) => { const b = h('button', { class: 'pbtn small', style: { width: '40px', fontSize: '20px' } }, t); b.onclick = f; return b; };
    this.el.appendChild(h('div', { class: 'mapzoom' }, zb('+', () => this.zoomBy(1.5)), zb('−', () => this.zoomBy(1 / 1.5)), zb('◎', () => this.center())));
    this.el.appendChild(h('div', { class: 'maplegend' }, 'Tippen: Wegpunkt setzen', h('br'), '● Ich  ✚ Beutel  ▣ Bett  ✎ Lager  ☠ Gegner'));
    this.bind();
  }

  draw() {
    const g = this.game;
    const ctx = this.cv.getContext('2d');
    ctx.drawImage(renderBaseMap(g.world), 0, 0);
    // Nebel über Unentdecktem
    const fog = document.createElement('canvas');
    fog.width = fog.height = 128;
    const fx = fog.getContext('2d');
    const im = fx.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) { const o = i * 4; im.data[o] = 226; im.data[o + 1] = 210; im.data[o + 2] = 170; im.data[o + 3] = g.discovered[i] ? 0 : 245; }
    fx.putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fog, 0, 0, RES, RES);
    g.mapDirty = false;
    this.layout();
    this.drawMarks();
  }

  w2m(x, z) { return [(x + 2048) / 4096 * RES, (z + 2048) / 4096 * RES]; }

  layout() {
    const r = this.el.getBoundingClientRect();
    if (!r.width) return;
    const base = Math.max(r.width, r.height) / RES;
    this.scale = base * this.zoom;
    if (this._first !== true) { this._first = true; this.center(); return; }
    this.clamp();
    this.cv.style.transform = `translate(${this.px}px,${this.py}px) scale(${this.scale})`;
    this.drawMarks();
  }
  clamp() {
    const r = this.el.getBoundingClientRect();
    const s = RES * this.scale;
    this.px = Math.min(0, Math.max(r.width - s, this.px));
    this.py = Math.min(0, Math.max(r.height - s, this.py));
  }
  center() {
    const r = this.el.getBoundingClientRect();
    const g = this.game;
    const p = g.riding ? g.rideTarget : g.ppos;
    const [mx, my] = this.w2m(p.x, p.z);
    if (!this.scale) this.scale = Math.max(r.width, r.height) / RES * this.zoom;
    this.px = r.width / 2 - mx * this.scale;
    this.py = r.height / 2 - my * this.scale;
    this.clamp();
    this.cv.style.transform = `translate(${this.px}px,${this.py}px) scale(${this.scale})`;
    this.drawMarks();
  }
  zoomBy(f, cx, cy) {
    const r = this.el.getBoundingClientRect();
    cx ??= r.width / 2; cy ??= r.height / 2;
    const old = this.scale;
    this.zoom = Math.max(1, Math.min(6, this.zoom * f));
    const base = Math.max(r.width, r.height) / RES;
    this.scale = base * this.zoom;
    this.px = cx - (cx - this.px) * (this.scale / old);
    this.py = cy - (cy - this.py) * (this.scale / old);
    this.clamp();
    this.cv.style.transform = `translate(${this.px}px,${this.py}px) scale(${this.scale})`;
    this.drawMarks();
  }

  drawMarks() {
    const g = this.game;
    if (!this.scale) return;
    clear(this.marks);
    const put = (x, z, content, cls = '') => {
      const [mx, my] = this.w2m(x, z);
      const el = h('div', { class: 'mk ' + cls, style: { left: (this.px + mx * this.scale) + 'px', top: (this.py + my * this.scale) + 'px' } }, content);
      this.marks.appendChild(el);
      return el;
    };
    const seen = (x, z) => { const i = Math.floor((x + 2048) / 32), j = Math.floor((z + 2048) / 32); return g.discovered[j * 128 + i]; };
    for (const c of g.camps) if (seen(c.x, c.z)) put(c.x, c.z, h('span', {}, g.player.notes.has(c.i) ? '✓' : '✎', ' ', h('small', {}, c.name)));
    for (const b of g.world.pois.bosses) if (seen(b.x, b.z) && !g.creatures.bossDead.has(b.id)) put(b.x, b.z, h('span', { style: { color: '#8a1c10', fontSize: '15px' } }, '☠'));
    for (const s of g.building.list) if (s.piece === 'bett' || s.piece === 'schlafsack') put(s.x, s.z, h('span', { style: { color: '#3a5a8a' } }, '▣'));
    for (const c of g.creatures.list) if (c.tamed && !c.dead) put(c.x, c.z, h('span', { style: { color: '#4a6a2a', fontSize: '10px' } }, '◆'));
    if (g.deathBag && g.drops.includes(g.deathBag)) put(g.deathBag.x, g.deathBag.z, h('span', { style: { color: '#b8402f', fontSize: '16px' } }, '✚'));
    if (g.rift) put(g.rift.x, g.rift.z, h('span', { style: { color: '#c87a1a', fontSize: '18px' } }, '✺'));
    if (g.waypoint) put(g.waypoint.x, g.waypoint.z, h('span', { style: { color: '#8a6a2a', fontSize: '18px' } }, '⚑'));
    const p = g.riding ? g.rideTarget : g.ppos;
    const arrow = h('div', { class: 'me', html: `<svg viewBox="0 0 20 20" width="20" height="20" style="transform:rotate(${(-g.ctrl.camYaw * 180 / Math.PI).toFixed(0)}deg)"><path d="M10 1l6 17-6-4-6 4z" fill="#b8402f" stroke="#fff" stroke-width="1.5"/></svg>` });
    put(p.x, p.z, arrow);
  }

  bind() {
    const pts = new Map();
    let pinch = null, moved = 0, t0 = 0;
    this.el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      this.el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0; t0 = performance.now();
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; }
    });
    this.el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const r = this.el.getBoundingClientRect();
        this.zoomBy(d / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        pinch.d = d;
      } else if (pts.size === 1) {
        this.px += dx; this.py += dy; this.clamp();
        this.cv.style.transform = `translate(${this.px}px,${this.py}px) scale(${this.scale})`;
        this.drawMarks();
      }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (moved < 8 && performance.now() - t0 < 400 && pts.size === 0) {
        const r = this.el.getBoundingClientRect();
        const mx = (e.clientX - r.left - this.px) / this.scale, my = (e.clientY - r.top - this.py) / this.scale;
        const x = mx / RES * 4096 - 2048, z = my / RES * 4096 - 2048;
        const g = this.game;
        if (g.waypoint && Math.hypot(g.waypoint.x - x, g.waypoint.z - z) < 60 / this.zoom) g.waypoint = null;
        else g.waypoint = { x, z };
        this.drawMarks();
      }
    };
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('pointercancel', up);
    this.el.addEventListener('wheel', (e) => { e.preventDefault(); const r = this.el.getBoundingClientRect(); this.zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }
}
