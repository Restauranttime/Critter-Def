// Testseite der Tiere: alle Arten nebeneinander auf einem sanften Hügel, oder eine Art groß.
// URL: sp=rex | action=move&speed=6 | t=1.3 | cam=side|front|top|three|back | boss=narbenkoenig | seed=3 | saddle=1 | lod=1
//      turn=0.5 | hurt=1 | wet=1 | alt=6 (Höhe über Boden, Flieger) | pitch=0.3 | look=1 (schaut zur Kamera) | zoom=1.5 | n=3 (Anzahl)
import * as THREE from 'three';
import { Engine } from '../core/engine.js';
import { createCreature, SPECIES_LIST, prepareSpecies } from '../creatures/models.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
document.getElementById('boot')?.remove();

const engine = new Engine(document.getElementById('app'), Q.get('q') || 'hoch');
const { scene, camera, renderer } = engine;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
scene.background = new THREE.Color(0xa9c8e6);
scene.fog = new THREE.Fog(0xb9d2ea, 120, 900);
const hemi = new THREE.HemisphereLight(0xd6e8ff, 0x5b5236, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

// Hügel
const hill = (x, z) => 0.9 * Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.05) + 0.35 * Math.sin(x * 0.13 + z * 0.09) + 0.002 * x;
{
  const g = new THREE.PlaneGeometry(600, 600, 240, 240);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, hill(x, z));
    const n = 0.5 + 0.5 * Math.sin(x * 0.7 + Math.sin(z * 0.5) * 2) * Math.cos(z * 0.6);
    const c = new THREE.Color().setHSL(0.24 + n * 0.04, 0.42, 0.26 + n * 0.06, THREE.SRGBColorSpace);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.receiveShadow = true;
  scene.add(m);
}

const sp = Q.get('boss') === 'narbenkoenig' ? 'rex' : Q.get('boss') === 'frostriese' ? 'mammut' : Q.get('sp');
const list = sp && sp.includes(',') ? sp.split(',') : sp ? Array.from({ length: num('n', 1) }, () => sp) : SPECIES_LIST.filter((s) => { try { prepareSpecies; return true; } catch { return false; } });
const action = Q.get('action') || (num('speed', 0) > 0.3 ? 'move' : 'idle');
const creatures = [];
const info = document.createElement('div');
info.style.cssText = 'position:fixed;left:6px;top:4px;font:11px/1.25 ui-monospace,monospace;color:#fff;text-shadow:0 1px 2px #000;z-index:5;white-space:pre;pointer-events:none';
document.body.appendChild(info);
const lines = [];

let x = 0;
const t0 = performance.now();
for (let i = 0; i < list.length; i++) {
  const id = list[i];
  let c;
  try {
    c = createCreature(id, { seed: num('seed', 1) + i, scale: num('scale', 1), boss: Q.get('boss') || null, saddle: Q.get('saddle') === '1' });
  } catch (e) { console.error(id, e); lines.push(id + ': FEHLER ' + e.message); continue; }
  const L = c.info.length;
  if (!sp) { x += L * 0.5 + 1.5; c.root.position.set(x, 0, 0); c.root.rotation.y = Math.PI / 2; x += L * 0.5 + 1.5; }
  else { c.root.position.set((i - (list.length - 1) / 2) * (c.info.length * 0.9 + 2), 0, i % 2 && !sp.includes(',') ? c.info.length * 0.4 : 0); c.root.rotation.y = num('yaw', 0); }
  const gx = c.root.position.x, gz = c.root.position.z;
  c.root.position.y = hill(gx, gz) + num('alt', 0);
  if (Q.get('lod') === '1') c.setLod(1);
  scene.add(c.root);
  creatures.push(c);
  if (id !== 'fisch') {
    const st = prepareSpecies(id, c.info.boss).stats;
    lines.push(`${id.padEnd(9)} L ${c.info.length.toFixed(1)} H ${c.info.height.toFixed(1)}  LOD0 ${st.tris0} / LOD1 ${st.tris1}  ${st.ms} ms (poly ${st.poly}, simp ${st.simp}, attr ${st.attr}) h=${(st.h * 100).toFixed(1)}cm`);
  }
}
lines.unshift(`Aufbau ${(performance.now() - t0).toFixed(0)} ms`);
info.textContent = Q.get('info') === '0' ? '' : lines.join('\n');

// Kamera
function frameCamera() {
  let cx, cy, cz, L, H;
  if (sp) { const c = creatures.reduce((a, b) => (b.info.length > a.info.length ? b : a)); L = Math.max(c.info.length, 1) * Math.max(1, (list.length + 1) / 2); H = c.info.height; cx = 0; cz = 0; cy = c.root.position.y; }
  else { L = x; H = 6; cx = x / 2; cz = 0; cy = 0; }
  const zoom = num('zoom', 1);
  const cam = Q.get('cam') || (sp ? 'three' : 'side');
  const D = (sp ? L * 1.05 + H * 0.6 : L * 0.62) / zoom;
  const tgt = new THREE.Vector3(cx, cy + H * 0.45, cz);
  if (cam === 'side') camera.position.set(cx + (sp ? D : 0), cy + H * 0.5, cz + (sp ? 0 : D));
  else if (cam === 'front') camera.position.set(cx, cy + H * 0.55, cz - D);
  else if (cam === 'back') camera.position.set(cx + D * 0.15, cy + H * 0.8, cz + D);
  else if (cam === 'top') camera.position.set(cx + 0.01, cy + D * 1.2, cz + 0.01);
  else if (cam === 'low') camera.position.set(cx + D * 0.6, cy + H * 0.15, cz - D * 0.55);
  else camera.position.set(cx + D * 0.72, cy + H * 0.75, cz - D * 0.62);
  if (!sp && cam !== 'side') camera.position.set(cx + 4, 10, cz + D * 0.9);
  camera.lookAt(tgt);
  const R = Math.max(L, H) * 0.8 + 10;
  sun.position.set(tgt.x + 60, tgt.y + 90, tgt.z + 40);
  sun.target.position.copy(tgt);
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 400 });
  sun.shadow.camera.updateProjectionMatrix();
}
frameCamera();
const lookPt = Q.get('look') === '1' ? camera.position : null;

const state = (c, t) => ({
  speed: num('speed', 0), turn: num('turn', 0), action, actionTime: t, look: lookPt,
  ground: (gx, gz) => hill(gx, gz), pitch: num('pitch', 0), hurt: num('hurt', 0), wet: Q.get('wet') === '1',
});
let simT = 0;
const tEnd = Q.has('t') ? num('t', 0) : null;
if (tEnd != null) {
  const dt = 1 / 60;
  while (simT < tEnd) { for (const c of creatures) c.update(dt, state(c, simT)); simT += dt; }
}
window.__tiere = { creatures, scene, camera, renderer };
engine.add((dt) => {
  if (tEnd != null) { for (const c of creatures) c.update(0, state(c, simT)); return; }
  simT += dt;
  for (const c of creatures) c.update(dt, state(c, simT));
});
engine.start();
