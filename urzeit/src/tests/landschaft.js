// Testseite der Landschaftsgrafik (Himmel, Gelände, Pflanzen, Wasser, Nachbearbeitung).
// Parameter: x, z (Position), h (Augenhöhe über Boden) oder y (absolut), yaw, pitch, time (0..24), q (niedrig|mittel|hoch),
//   cloud, rain, fog (0..1), under=1 (unter Wasser), mods=sky,terr,veg,water,post (Standard: alle), speed (Zeitraffer), walk=1
import * as THREE from 'three';
import { Engine } from '../core/engine.js';
import { generateWorld, BIOME_NAME } from '../world/gen.js';
import { Terrain } from '../world/terrain.js';
import { Sky } from '../world/sky.js';
import { createTerrainMaterial } from '../world/terrainMaterial.js';
import { Vegetation } from '../world/vegetation.js';
import { Water } from '../world/water.js';
import { Post } from '../core/post.js';

const $ = (id) => document.getElementById(id);
function bootProgress(f, msg) { const b = $('bootBar'); if (b) b.style.width = Math.round(f * 100) + '%'; if (msg && $('bootMsg')) $('bootMsg').textContent = msg; }

async function main() {
  const P = new URLSearchParams(location.search);
  const num = (k, d) => (P.has(k) ? +P.get(k) : d);
  const mods = new Set((P.get('mods') || 'sky,terr,veg,water,post').split(','));
  const world = await generateWorld(+(P.get('seed') || 1912), bootProgress);
  world.nodeAlive = new Uint8Array(world.nodes.count).fill(1);
  if (P.get('fixriver') !== '0') repairRiverBeds(world); // NUR TESTSEITE: gleicht den Uferwall-Fehler in gen.js aus
  const engine = new Engine($('app'), P.get('q') || 'hoch');
  const { scene, camera, renderer } = engine;
  renderer.info.autoReset = false;

  const t0 = performance.now();
  const timing = {};
  const sky = new Sky(engine);
  timing.sky = performance.now() - t0;
  const terrain = new Terrain(world, scene);
  let t1 = performance.now();
  if (mods.has('terr')) terrain.setMaterial(createTerrainMaterial(engine, world));
  timing.terrMat = performance.now() - t1;
  t1 = performance.now();
  const veg = mods.has('veg') ? new Vegetation(engine, world) : null;
  timing.veg = performance.now() - t1;
  t1 = performance.now();
  const water = mods.has('water') ? new Water(engine, world, sky) : null;
  timing.water = performance.now() - t1;
  const post = mods.has('post') ? new Post(engine, sky) : null;
  if (post) engine.renderHook = (dt) => post.render(dt);

  // Kamera
  const x = num('x', world.pois.spawns[0].x), z = num('z', world.pois.spawns[0].z);
  const gy = world.heightAt(x, z);
  let camY = P.has('y') ? num('y', 0) : Math.max(gy, world.waterAt(x, z) - (P.get('under') ? 3 : -0.2)) + num('h', 1.7);
  if (P.get('under')) camY = Math.min(camY, world.waterAt(x, z) - 2.5);
  camera.position.set(x, camY, z);
  camera.rotation.set(num('pitch', -0.05), num('yaw', 0), 0, 'YXZ');
  const walk = P.get('walk') === '1';
  let time = num('time', 9);
  const speed = num('speed', 0);
  const weather = { cloud: num('cloud', 0.3), rain: num('rain', 0), fog: num('fog', 0) };

  const dbg = document.createElement('div');
  dbg.style.cssText = 'position:fixed;left:8px;top:6px;font:11px/1.3 ui-monospace,monospace;color:#fff;text-shadow:0 1px 2px #000;z-index:5;pointer-events:none;white-space:pre';
  document.body.appendChild(dbg);

  terrain.update(camera, 999);
  let first = true;
  const stats = { calls: 0, tris: 0, frames: 0 };
  engine.add((dt) => {
    renderer.info.reset();
    time += dt * speed / 3600 * 24;
    if (walk) { camera.position.x += -Math.sin(camera.rotation.y) * dt * 4; camera.position.z += -Math.cos(camera.rotation.y) * dt * 4; camera.position.y = world.heightAt(camera.position.x, camera.position.z) + 1.7; }
    const wl = world.waterAt(camera.position.x, camera.position.z);
    const under = camera.position.y < wl - 0.05 && wl > world.heightAt(camera.position.x, camera.position.z);
    sky.update(first ? 1 : dt, { time, camera, weather, underwater: under, waterLevel: wl, snap: first });
    terrain.update(camera);
    veg?.update(dt, camera);
    water?.update(dt, camera, { underwater: under });
    first = false;
  });
  // Nach dem Rendern messen
  const origHook = engine.renderHook;
  engine.renderHook = (dt) => {
    if (origHook) origHook(dt); else renderer.render(scene, camera);
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; stats.frames++;
    if (engine.frame % 5 === 0 || stats.frames < 5) {
      dbg.textContent = `${engine.fps.toFixed(0)} fps  ${stats.calls} calls  ${(stats.tris / 1000).toFixed(0)}k tris  ${engine.qualityName}\n` +
        `${camera.position.x.toFixed(0)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(0)}  ${BIOME_NAME[world.biomeAt(camera.position.x, camera.position.z)]}  t=${time.toFixed(2)}  exp=${sky.exposure.toFixed(2)}`;
    }
  };
  engine.start();
  window.__land = { world, engine, sky, terrain, veg, water, post, stats, timing, THREE, camera };
  $('boot').style.opacity = 0;
  setTimeout(() => $('boot')?.remove(), 900);
}

// Nur für die Testseite: in gen.js hebt die Uferwall-Regel (d >= W) pro Segment das Bett der Nachbarsegmente an.
// Hier wird das Flussbett nachträglich für alle Segmente erneut abgesenkt (so sollte die Korrektur in gen.js wirken).
function repairRiverBeds(world) {
  const N = world.N, H = world.half, C = world.cell, h = world.h;
  for (const r of world.rivers) for (let s = 0; s < r.pts.length - 1; s++) {
    const A = r.pts[s], B = r.pts[s + 1];
    const R = Math.max(A.w, B.w) + 1;
    const i0 = Math.max(0, Math.floor((Math.min(A.x, B.x) - R + H) / C)), i1 = Math.min(N - 1, Math.ceil((Math.max(A.x, B.x) + R + H) / C));
    const j0 = Math.max(0, Math.floor((Math.min(A.z, B.z) - R + H) / C)), j1 = Math.min(N - 1, Math.ceil((Math.max(A.z, B.z) + R + H) / C));
    const ex = B.x - A.x, ez = B.z - A.z, el = ex * ex + ez * ez || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -H + i * C, z = -H + j * C;
      const t = Math.min(1, Math.max(0, ((x - A.x) * ex + (z - A.z) * ez) / el));
      const d = Math.hypot(x - A.x - ex * t, z - A.z - ez * t);
      const W = A.w + (B.w - A.w) * t, y = A.y + (B.y - A.y) * t, dep = A.d + (B.d - A.d) * t;
      if (d < W) { const target = y - dep * (1 - (d / W) * (d / W)) - 0.15; const k = j * N + i; if (target < h[k]) h[k] = target; }
    }
  }
}

main().catch((e) => { console.error(e); const m = $('bootMsg'); if (m) m.textContent = 'Fehler: ' + e.message; });
