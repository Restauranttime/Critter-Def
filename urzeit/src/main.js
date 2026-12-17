// Urzeit – Einstieg
import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { generateWorld, BIOME_NAME } from './world/gen.js';
import { Terrain } from './world/terrain.js';
import { Physics } from './game/physics.js';
import { PlayerController } from './player/controller.js';

const $ = (id) => document.getElementById(id);
function bootProgress(f, msg) { $('bootBar').style.width = Math.round(f * 100) + '%'; if (msg) $('bootMsg').textContent = msg; }

async function main() {
  const params = new URLSearchParams(location.search);
  const seed = +(params.get('seed') || 1912);
  const world = await generateWorld(seed, bootProgress);
  const engine = new Engine($('app'), params.get('q') || 'hoch');
  const { scene, camera } = engine;

  // Vorläufiger Himmel und Licht (wird durch das Atmosphären-Modul ersetzt)
  scene.background = new THREE.Color(0x9cc4e4);
  scene.fog = new THREE.Fog(0xaecbe0, 200, 2600);
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a4a32, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 600 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({ color: 0x1f5d7a, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  const terrain = new Terrain(world, scene);
  const physics = new Physics(world);
  const player = new PlayerController(world, physics);
  const sp = world.pois.spawns[0];
  player.spawnAt(sp.x, sp.z);
  if (params.get('x')) player.spawnAt(+params.get('x'), +params.get('z'));
  if (params.get('yaw')) player.camYaw = player.yaw = +params.get('yaw');
  if (params.get('pitch')) player.camPitch = +params.get('pitch');

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 1.1, 4, 10), new THREE.MeshStandardMaterial({ color: 0xc9a27a }));
  body.castShadow = true;
  scene.add(body);

  const input = new Input(engine.renderer.domElement);
  input.autoRunEnabled = true;
  const dbg = document.createElement('div');
  dbg.style.cssText = 'position:fixed;left:calc(var(--sl) + 8px);top:calc(var(--st) + 6px);font:12px/1.3 ui-monospace,monospace;color:#fff;text-shadow:0 1px 2px #000;z-index:5;pointer-events:none;white-space:pre';
  document.body.appendChild(dbg);

  terrain.update(camera, 999);
  engine.add((dt) => {
    const inp = input.poll();
    player.updateLook(inp.look);
    if (inp.taps.has('camera')) player.toggleView();
    player.update(dt, inp.move, { sprintHeld: inp.btn.sprint || inp.stickFull, canSprint: true, jumpTap: inp.taps.has('jump'), jumpHeld: inp.btn.jump, diveHeld: inp.btn.crouch, crouchTap: inp.taps.has('crouch') });
    body.position.set(player.pos.x, player.pos.y + 0.88, player.pos.z);
    body.visible = player.view !== 'first';
    player.applyCamera(camera, dt);
    sun.position.set(player.pos.x + 160, player.pos.y + 260, player.pos.z + 90);
    sun.target.position.copy(player.pos);
    terrain.update(camera);
    if (engine.frame % 10 === 0) dbg.textContent = `${engine.fps.toFixed(0)} fps  ${engine.renderer.info.render.calls} calls  ${(engine.renderer.info.render.triangles / 1000).toFixed(0)}k tris\n${player.pos.x.toFixed(0)}, ${player.pos.y.toFixed(1)}, ${player.pos.z.toFixed(0)}  ${BIOME_NAME[world.biomeAt(player.pos.x, player.pos.z)]}  Welt ${world.genMs} ms`;
  });
  engine.start();
  window.__urzeit = { world, engine, player, terrain, physics, THREE };
  $('boot').style.opacity = 0;
  setTimeout(() => $('boot').remove(), 900);
}

main().catch((e) => { console.error(e); $('bootMsg').textContent = 'Fehler: ' + e.message; });
