// Geschosse (Pfeile, Bolzen, Steine, Kugeln, geworfene Speere) und Zielhilfe.
import * as THREE from 'three';

const arrowGeo = (() => {
  const g = new THREE.CylinderGeometry(0.012, 0.012, 0.75, 5);
  g.rotateX(Math.PI / 2);
  return g;
})();
const tipGeo = (() => { const g = new THREE.ConeGeometry(0.03, 0.09, 6); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.42); return g; })();
const stoneGeo = new THREE.IcosahedronGeometry(0.05, 0);
const tracerGeo = (() => { const g = new THREE.CylinderGeometry(0.006, 0.006, 3.0, 4); g.rotateX(Math.PI / 2); return g; })();
const spearGeo = (() => { const g = new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6); g.rotateX(Math.PI / 2); return g; })();
const MAT = {
  wood: new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.8 }),
  tip: new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.4, metalness: 0.4 }),
  tranq: new THREE.MeshStandardMaterial({ color: 0x7a4fb0, roughness: 0.4, emissive: 0x2a1040 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8b8780, roughness: 0.9 }),
  tracer: new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.55 }),
};

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.group = new THREE.Group();
    game.scene.add(this.group);
  }

  // kind: 'pfeil'|'bolzen'|'stein'|'kugel'|'speer'
  fire({ kind, from, dir, speed, dmg, ko = 0, tranq = false, owner = 'player', blunt = false, item = null }) {
    let mesh;
    if (kind === 'stein') mesh = new THREE.Mesh(stoneGeo, MAT.stone);
    else if (kind === 'kugel') mesh = new THREE.Mesh(tracerGeo, MAT.tracer);
    else if (kind === 'speer') { mesh = new THREE.Group(); mesh.add(new THREE.Mesh(spearGeo, MAT.wood)); const t = new THREE.Mesh(tipGeo, MAT.tip); t.position.z = -0.6; mesh.add(t); }
    else { mesh = new THREE.Group(); mesh.add(new THREE.Mesh(arrowGeo, MAT.wood)); mesh.add(new THREE.Mesh(tipGeo, tranq ? MAT.tranq : MAT.tip)); if (kind === 'bolzen') mesh.scale.set(1.3, 1.3, 0.7); }
    mesh.position.copy(from);
    this.group.add(mesh);
    const grav = kind === 'kugel' ? 0.4 : kind === 'stein' ? 9.8 : kind === 'speer' ? 9.8 : 5.5;
    this.list.push({ kind, pos: from.clone(), vel: dir.clone().multiplyScalar(speed), grav, dmg, ko, tranq, owner, blunt, life: kind === 'kugel' ? 2.5 : 8, mesh, stuck: 0, item });
  }

  update(dt) {
    if (dt <= 0) return;
    const g = this.game, w = g.world;
    const seg = new THREE.Vector3(), tmp = new THREE.Vector3();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.stuck > 0) { p.stuck -= dt; if (p.stuck <= 0 || p.life <= 0) this.kill(i); continue; }
      if (p.life <= 0) { this.kill(i); continue; }
      const steps = Math.max(1, Math.ceil(p.vel.length() * dt / 1.5));
      const sdt = dt / steps;
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        p.vel.y -= p.grav * sdt;
        seg.copy(p.vel).multiplyScalar(sdt);
        const a = p.pos.clone(), b = p.pos.clone().add(seg);
        // Tiere
        let hitC = null, hitT = 1;
        for (const c of g.creatures.list) {
          if (c.dead || c === p.owner || (c.tamed && p.owner === 'player' && c.rider)) continue;
          if (Math.abs(c.x - a.x) > c.radius + 30 || Math.abs(c.z - a.z) > c.radius + 30) continue;
          // Abstand Strecke ↔ senkrechte Kapsel des Tiers
          const t = segPoint(a, b, c);
          if (t == null) continue;
          if (t < hitT) { hitT = t; hitC = c; }
        }
        // Spieler (von Tieren gibt es keine Geschosse, Platz für später)
        // Gelände
        const gy = w.heightAt(b.x, b.z);
        let terrainHit = b.y < gy;
        // Bauteile
        let structHit = false;
        g.physics.boxesNear(b.x, b.z, 1, (bx) => {
          if (structHit) return;
          const dx = b.x - bx.x, dz = b.z - bx.z; const lx = dx * bx.cos + dz * bx.sin, lz = -dx * bx.sin + dz * bx.cos;
          if (Math.abs(lx) < bx.hx && Math.abs(lz) < bx.hz && b.y > bx.y0 && b.y < bx.y1) structHit = true;
        });
        if (hitC) {
          tmp.lerpVectors(a, b, hitT);
          p.pos.copy(tmp);
          g.projectileHit(p, hitC, tmp);
          done = true;
          this.kill(i);
        } else if (terrainHit || structHit) {
          p.pos.copy(b);
          if (terrainHit) p.pos.y = gy + 0.02;
          g.sound?.play?.(p.kind === 'kugel' ? 'treffer_hart' : 'pfeil_trifft', { pos: p.pos, vol: 0.6 });
          if (p.kind === 'kugel' || p.kind === 'stein') { this.kill(i); done = true; }
          else { p.stuck = 6; p.vel.set(0, 0, 0); done = true; if (p.kind === 'speer' && p.item) { g.dropItem?.(p.item.id, 1, p.pos.x, p.pos.z, p.item); this.kill(i); } }
        } else p.pos.copy(b);
      }
      if (i < this.list.length && this.list[i] === p) {
        p.mesh.position.copy(p.pos);
        if (p.vel.lengthSq() > 0.01) p.mesh.lookAt(tmp.copy(p.pos).sub(p.vel));
      }
    }
  }
  kill(i) { const p = this.list[i]; this.group.remove(p.mesh); this.list.splice(i, 1); }
}

// Treffer einer Strecke a→b mit der Kapsel eines Tiers: gibt t (0..1) oder null
function segPoint(a, b, c) {
  const cy0 = c.y + c.height * 0.15, cy1 = c.y + c.height * 0.95;
  const r = c.radius * 1.05;
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
  let t = L2 > 1e-8 ? ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + dx * t, pz = a.z + dz * t, py = a.y + (b.y - a.y) * t;
  if (Math.hypot(px - c.x, pz - c.z) > r) return null;
  if (py < cy0 - 0.3 || py > cy1 + 0.3) return null;
  return t;
}

// Zielhilfe: lenkt dir leicht zum nächsten Tier in einem engen Kegel
export function aimAssist(game, origin, dir, maxDist = 90, cone = 0.11) {
  let best = null, bestA = cone;
  for (const c of game.creatures.list) {
    if (c.dead || (c.tamed)) continue;
    const t = new THREE.Vector3(c.x, c.y + c.height * 0.6, c.z).sub(origin);
    const d = t.length();
    if (d > maxDist || d < 1) continue;
    const a = t.normalize().angleTo(dir);
    if (a < bestA) { bestA = a; best = t.clone(); }
  }
  if (best) dir.lerp(best, 0.65).normalize();
  return dir;
}
