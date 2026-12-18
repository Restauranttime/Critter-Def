// Einfache Kollisionen: Kreise (Stämme, Felsen, Tiere) und gedrehte Kästen (Bauteile).
// Bäume und Felsen kommen direkt aus world.nodes; abgebaute Knoten (world.nodeAlive[i] = 0) zählen nicht.
import { NODE, isTree, isRock } from '../world/gen.js';

// Kollisionsradius je Knotenart (bei Größe 1)
const NODE_R = {
  [NODE.PALM]: 0.32, [NODE.OAK]: 0.55, [NODE.BIRCH]: 0.3, [NODE.PINE]: 0.42, [NODE.JUNGLE_TREE]: 0.95, [NODE.SWAMP_TREE]: 0.6,
  [NODE.DEAD_TREE]: 0.35, [NODE.TREE_FERN]: 0.25, [NODE.SNOW_PINE]: 0.42,
  [NODE.ROCK]: 1.35, [NODE.METAL_ROCK]: 1.25, [NODE.OBSIDIAN]: 1.0, [NODE.CRYSTAL]: 0.8, [NODE.SULFUR]: 0.9,
};
export function nodeRadius(kind, scale) { return (NODE_R[kind] || 0) * scale; }

// Treppe/Dach: steigt von lokal z=+hz (unten) nach z=−hz (oben)
function rampHeight(b, lz) {
  const t = Math.max(0, Math.min(1, (b.hz - lz) / (2 * b.hz)));
  return b.ramp.base + b.ramp.h * t;
}

export class Physics {
  constructor(world) {
    this.world = world;
    if (!world.nodeAlive) world.nodeAlive = new Uint8Array(world.nodes.count).fill(1);
    this.boxes = new Map();  // id → {x,z,y0,y1,hx,hz,cos,sin,walkTop,owner}
    this.grid = new Map();   // Zelle (16 m) → Set(ids)
    this.circles = new Set(); // bewegliche Kreise (Tiere) {x,z,r,y0,y1,ref}
    this._id = 1;
  }

  _cells(b) {
    const r = Math.hypot(b.hx, b.hz) + 0.5, out = [];
    for (let cz = Math.floor((b.z - r) / 16); cz <= Math.floor((b.z + r) / 16); cz++)
      for (let cx = Math.floor((b.x - r) / 16); cx <= Math.floor((b.x + r) / 16); cx++) out.push(cx + ',' + cz);
    return out;
  }
  // Kasten hinzufügen. walkTop: true = man kann oben drauf stehen (Fundament, Decke)
  addBox(b) {
    const id = this._id++;
    b.id = id; b.cos = Math.cos(b.rot || 0); b.sin = Math.sin(b.rot || 0);
    this.boxes.set(id, b);
    for (const c of this._cells(b)) { let s = this.grid.get(c); if (!s) this.grid.set(c, (s = new Set())); s.add(id); }
    return id;
  }
  removeBox(id) {
    const b = this.boxes.get(id); if (!b) return;
    for (const c of this._cells(b)) this.grid.get(c)?.delete(id);
    this.boxes.delete(id);
  }
  boxesNear(x, z, r, fn) {
    const seen = new Set();
    for (let cz = Math.floor((z - r) / 16); cz <= Math.floor((z + r) / 16); cz++)
      for (let cx = Math.floor((x - r) / 16); cx <= Math.floor((x + r) / 16); cx++) {
        const s = this.grid.get(cx + ',' + cz); if (!s) continue;
        for (const id of s) { if (seen.has(id)) continue; seen.add(id); fn(this.boxes.get(id)); }
      }
  }

  // Höchste begehbare Fläche unter (x, y+step, z): Gelände oder Bauteil-Oberseite
  groundAt(x, z, y, step = 0.6, radius = 0.3) {
    let g = this.world.heightAt(x, z);
    this.boxesNear(x, z, radius + 1, (b) => {
      if (!b.walkTop) return;
      const lx = (x - b.x) * b.cos + (z - b.z) * b.sin, lz = -(x - b.x) * b.sin + (z - b.z) * b.cos;
      if (Math.abs(lx) > b.hx + radius * 0.5 || Math.abs(lz) > b.hz + radius * 0.5) return;
      const top = b.ramp ? rampHeight(b, lz) : b.y1;
      if (top <= y + step && top > g) g = top;
    });
    return g;
  }

  // Schiebt einen aufrechten Zylinder (x,z,r, Füße y, Höhe h) aus allen Hindernissen. Gibt true zurück, wenn etwas getroffen wurde.
  resolve(p, r, h, opts = {}) {
    let hit = false;
    const w = this.world;
    if (!opts.ignoreNodes) {
      w.forNodesNear(p.x, p.z, r + 3, (i) => {
        if (!w.nodeAlive[i]) return;
        const k = w.nodes.kind[i];
        if (!isTree(k) && !isRock(k)) return;
        const nr = nodeRadius(k, w.nodes.scale[i]);
        if (nr <= 0) return;
        if (isRock(k) && p.y > w.nodes.y[i] + nr * 1.1) return; // auf dem Felsen
        const dx = p.x - w.nodes.x[i], dz = p.z - w.nodes.z[i], d = Math.hypot(dx, dz), m = nr + r;
        if (d < m && d > 1e-4) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); hit = true; }
      });
    }
    this.boxesNear(p.x, p.z, r + 2, (b) => {
      if (b.y1 <= p.y + 0.45 || b.y0 >= p.y + h) return; // drüber oder drunter
      if (opts.ignore && opts.ignore.has(b.owner)) return;
      const dx = p.x - b.x, dz = p.z - b.z;
      const lx = dx * b.cos + dz * b.sin, lz = -dx * b.sin + dz * b.cos;
      if (b.ramp && p.y + 0.55 >= rampHeight(b, Math.max(-b.hz, Math.min(b.hz, lz)))) return; // auf der Treppe
      const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
      let ox = lx - cx, oz = lz - cz;
      const d = Math.hypot(ox, oz);
      if (d >= r) return;
      if (d < 1e-4) {
        // Mittelpunkt im Kasten: entlang der kürzesten Achse hinaus
        const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
        if (px < pz) { ox = Math.sign(lx) || 1; oz = 0; } else { ox = 0; oz = Math.sign(lz) || 1; }
        const push = (px < pz ? px : pz) + r;
        const wx = ox * b.cos - oz * b.sin, wz = ox * b.sin + oz * b.cos;
        p.x += wx * push; p.z += wz * push;
      } else {
        const push = r - d;
        ox /= d; oz /= d;
        const wx = ox * b.cos - oz * b.sin, wz = ox * b.sin + oz * b.cos;
        p.x += wx * push; p.z += wz * push;
      }
      hit = true;
    });
    if (opts.circles !== false) {
      for (const c of this.circles) {
        if (c.ref === opts.self || (opts.ignore && opts.ignore.has(c.ref))) continue;
        if (c.y0 > p.y + h || c.y1 < p.y) continue;
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-4) { const f = opts.soft ? 0.5 : 1; p.x += dx / d * (m - d) * f; p.z += dz / d * (m - d) * f; hit = true; }
      }
    }
    return hit;
  }

  // Strahl gegen Gelände (für Kamera, Bauen, Zielen). Gibt Entfernung oder Infinity zurück.
  rayTerrain(o, d, max = 200, step = 0.5) {
    const w = this.world;
    let prev = 0;
    for (let t = step; t <= max; t += step) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < w.heightAt(x, z)) {
        // fein nachsuchen
        let a = prev, b = t;
        for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (o.y + d.y * m < w.heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return (a + b) / 2;
      }
      prev = t;
      if (t > 30) step = Math.min(2, step * 1.04);
    }
    return Infinity;
  }
}
