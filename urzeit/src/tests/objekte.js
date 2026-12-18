// Testseite Objekt-Agent: Bauteile, Möbel, Werkzeuge/Waffen, Requisiten, Icons.
// URL: ?view=haus|teile|moebel|waffen|items|ruestung|props|nah  &mat=holz  &cam=x,y,z&look=x,y,z  &sun=az,el  &lit=1  &damage=0.7  &env=1  &icons=1  &fov=50
import * as THREE from 'three';
import { Engine } from '../core/engine.js';
import { createStructureModel, STRUCTURE_INFO, MATERIALS, PARTS, FURNITURE, structureTriangles } from '../game/models/structures.js';
import { texTimes } from '../game/models/textures.js';
import { setModelEnvMap, mat } from '../game/models/materials.js';
import { makeCanvas } from '../game/models/util.js';
import { createItemModel, ITEM_VIEW, itemTriangles } from '../game/models/items.js';
import { createProp, PROP_IDS } from '../game/models/props.js';
import { buildIcons, iconURL, ICON_IDS } from '../ui/icons.js';
import { ITEMS } from '../game/items.js';

const P = new URLSearchParams(location.search);
const view = P.get('view') || 'haus';
const num = (k, d) => (P.get(k) != null ? +P.get(k) : d);
const vec = (k) => (P.get(k) ? P.get(k).split(',').map(Number) : null);
const lit = P.get('lit') === '1';
const damage = num('damage', 0);

const app = document.getElementById('app');
const engine = new Engine(app, P.get('q') || 'hoch');
const { scene, camera, renderer } = engine;
document.getElementById('boot')?.remove();
camera.fov = num('fov', 50); camera.updateProjectionMatrix();

// ---------------------------------------------------------------- Himmel, Licht, Boden
scene.background = new THREE.Color(0xa9c8e2);
scene.fog = new THREE.Fog(0xb9d0e2, 60, 320);
const hemi = new THREE.HemisphereLight(0xd4e6ff, 0x6a5a40, 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.0);
const [saz, sel] = vec('sun') || [215, 38];
const sd = new THREE.Vector3(Math.sin(saz * Math.PI / 180) * Math.cos(sel * Math.PI / 180), Math.sin(sel * Math.PI / 180), Math.cos(saz * Math.PI / 180) * Math.cos(sel * Math.PI / 180));
sun.position.copy(sd).multiplyScalar(80);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
if (P.get('night') === '1') { scene.background.set(0x0c1220); scene.fog.color.set(0x0c1220); hemi.intensity = 0.08; sun.intensity = 0.05; }

function groundTex() {
  const c = makeCanvas(512), x = c.getContext('2d');
  x.fillStyle = '#5f6a3c'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const h = 70 + Math.random() * 30, l = 22 + Math.random() * 18, s = 25 + Math.random() * 25;
    x.fillStyle = `hsla(${h},${s}%,${l}%,0.5)`;
    const px = Math.random() * 512, py = Math.random() * 512;
    x.fillRect(px, py, 1 + Math.random() * 2, 3 + Math.random() * 6);
  }
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(110,90,60,${Math.random() * 0.3})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 14, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(80, 80); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: groundTex(), roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);

if (P.get('env') === '1') {
  import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    setModelEnvMap(env, 0.6);
  });
}

// ---------------------------------------------------------------- Aufbauten
const updaters = [];
const add = (obj, x, y, z, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; scene.add(obj); if (obj.userData.update) updaters.push(obj.userData.update); return obj; };
const S = (id, o) => createStructureModel(id, { damage, ...o });
const stats = {};

function house(m, ox, oz) {
  const Y = 0.7;
  for (const dx of [-1.5, 1.5]) for (const dz of [-1.5, 1.5]) add(S(`${m}_fundament`), ox + dx, Y, oz + dz);
  // Vorderseite (−Z): Türrahmen + Tür, Fensterwand
  add(S(`${m}_tuerrahmen`), ox - 1.5, Y, oz - 3);
  const door = add(S(`${m}_tuer`), ox - 1.5, Y, oz - 3);
  door.userData.setOpen?.(0.3);
  add(S(`${m}_fensterwand`), ox + 1.5, Y, oz - 3);
  // Rückseite
  add(S(`${m}_wand`), ox - 1.5, Y, oz + 3, Math.PI);
  add(S(`${m}_wand`), ox + 1.5, Y, oz + 3, Math.PI);
  // Seiten
  add(S(`${m}_fensterwand`), ox - 3, Y, oz - 1.5, Math.PI / 2);
  add(S(`${m}_wand`), ox - 3, Y, oz + 1.5, Math.PI / 2);
  add(S(`${m}_wand`), ox + 3, Y, oz - 1.5, -Math.PI / 2);
  add(S(`${m}_fensterwand`), ox + 3, Y, oz + 1.5, -Math.PI / 2);
  // Ecksäulen
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(S(`${m}_saeule`), ox + sx * 3, Y, oz + sz * 3);
  // hinten Decke, vorne Pultdach (steigt zur Mitte)
  for (const dx of [-1.5, 1.5]) { add(S(`${m}_decke`), ox + dx, Y + 3, oz + 1.5); add(S(`${m}_dach`), ox + dx, Y + 3, oz - 1.5, Math.PI); }
  // Treppe außen rechts hinten
  add(S(`${m}_fundament`), ox + 4.5, Y, oz + 1.5);
  add(S(`${m}_rampe`), ox + 4.5, Y, oz + 1.5, Math.PI / 2);
  // Tor davor
  add(S(`${m}_torrahmen`), ox - 8, 0, oz + 1);
  const gate = add(S(`${m}_tor`), ox - 8, 0, oz + 1);
  gate.userData.setOpen?.(0.25);
}
const HX = { stroh: 33, holz: 11, stein: -11, metall: -33 };

let camPos = [0, 10, -40], camLook = [0, 3, 0];
if (view === 'haus') {
  const mats = P.get('mat') ? [P.get('mat')] : MATERIALS;
  for (const m of mats) house(m, HX[m], 0);
  if (P.get('mat')) { const ox = HX[P.get('mat')]; camPos = [ox + 7, 6, -14]; camLook = [ox - 1.5, 2.4, 0]; }
  else { camPos = [0, 22, -62]; camLook = [0, 1, 0]; }
} else if (view === 'teile') {
  // alle Bauteile nebeneinander, je Material eine Reihe
  MATERIALS.forEach((m, r) => {
    const z = -12 + r * 8;
    const parts = ['fundament', 'wand', 'tuerrahmen', 'fensterwand', 'decke', 'saeule', 'rampe', 'dach'];
    parts.forEach((p, i) => {
      const o = add(S(`${m}_${p}`), -21 + i * 4.2, p === 'fundament' ? 1.5 : p === 'decke' ? 0 : 0, z);
      if (p === 'tuerrahmen') { const d = add(S(`${m}_tuer`), -21 + i * 4.2, 0, z); d.userData.setOpen?.(0.4); }
    });
    add(S(`${m}_torrahmen`), 16, 0, z); const t = add(S(`${m}_tor`), 16, 0, z); t.userData.setOpen?.(0.15);
  });
  camPos = [0, 14, -34]; camLook = [0, 1.5, -2];
} else if (view === 'moebel') {
  FURNITURE.forEach((f, i) => {
    const o = add(S(f), -9 + (i % 7) * 3, f === 'wandfackel' ? 0 : 0, -2 + Math.floor(i / 7) * 4, f === 'wandfackel' ? Math.PI : 0);
    o.userData.setLit?.(lit || f === 'wandfackel');
    if (f === 'wandfackel') { const w = add(S('stein_wand'), -9 + (i % 7) * 3, 0, -2 + Math.floor(i / 7) * 4 - 0.125); w.scale.set(0.25, 1, 1); }
  });
  camPos = [0, 5.5, -11]; camLook = [0, 0.6, 0.6];
}

// Gegenstände: waffen (gehaltene, aufrecht), items (Bodenmodelle), ruestung (Kleidung+Sättel), props
const itemsOf = (f) => Object.keys(ITEMS).filter(f);
if (view === 'waffen' || view === 'items' || view === 'ruestung') {
  const ids = view === 'waffen' ? Object.keys(ITEM_VIEW) : view === 'ruestung' ? itemsOf((id) => /^(stoff|fell|pelz|metall)_(kopf|brust|haende|beine|fuesse)$|^sattel_/.test(id))
    : itemsOf((id) => !ITEM_VIEW[id] && !STRUCTURE_INFO[id] && !/^(stoff|fell|pelz|metall)_|^sattel_/.test(id));
  const cols = view === 'waffen' ? 8 : view === 'ruestung' ? 8 : 9, dx = view === 'ruestung' ? 1.4 : view === 'waffen' ? 0.6 : 0.5;
  ids.forEach((id, i) => {
    const o = createItemModel(id);
    const x = ((i % cols) - (cols - 1) / 2) * dx, z = Math.floor(i / cols) * dx * (view === 'waffen' ? 2.2 : 1.1);
    o.position.set(-x, view === 'waffen' ? 0.15 : 0, z);
    if (view === 'ruestung' && id.startsWith('sattel_')) { const b = new THREE.Box3().setFromObject(o); const s = 1.2 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); o.scale.setScalar(Math.min(1, s)); }
    scene.add(o);
    if (P.get('stats') === '1') stats[id] = itemTriangles(id);
    if (o.userData.update) updaters.push(o.userData.update);
  });
  const rows = Math.ceil(ids.length / cols), dz = rows * dx * (view === 'waffen' ? 2.2 : 1.1);
  camPos = [0, dz * 0.9 + 1, -dz * 0.7 - 1.2]; camLook = [0, 0.1, dz * 0.4];
} else if (view === 'props') {
  PROP_IDS.forEach((id, i) => {
    const o = createProp(id);
    const x = ((i % 5) - 2) * 5, z = Math.floor(i / 5) * 6;
    o.position.set(-x, id === 'zeitriss' ? 2.5 : 0, z);
    scene.add(o);
    if (o.userData.update) updaters.push(o.userData.update);
  });
  camPos = [0, 9, -13]; camLook = [0, 0.8, 4];
}
if (P.get('icons') === '1') {
  const t0i = performance.now();
  buildIcons(renderer, (f) => { document.title = 'icons ' + Math.round(f * 100); }).then(() => {
    const ms = performance.now() - t0i;
    console.log('ICONS ' + ICON_IDS.length + ' in ' + Math.round(ms) + ' ms (build ' + Math.round(buildIcons.time || 0) + ')');
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#d9c9a3;display:flex;flex-wrap:wrap;align-content:flex-start;gap:2px;padding:4px;z-index:9';
    for (const id of ICON_IDS) { const im = document.createElement('img'); im.src = iconURL(id) || ''; im.title = id; im.style.cssText = 'width:72px;height:72px;background:rgba(255,255,255,0.12);border-radius:6px'; box.appendChild(im); }
    document.body.appendChild(box);
  });
}

if (view === 'tex') {
  const names = (P.get('names') || 'timber,pole,thatch,masonry,flag,shingle,slate,plate,corr,tread,iron,steel,brass,leather,cord,flint,obsidian,bone,fur,cloth,rock,bark,soil,char,meat,cooked,leaf').split(',');
  const sz = num('sz', 1);
  names.forEach((n, i) => {
    const g = new THREE.PlaneGeometry(sz, sz);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * sz, uv.getY(k) * sz);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3));
    const m = new THREE.Mesh(g, mat(n));
    m.position.set(((i % 7) - 3) * (sz + 0.15), 0.2 + (3 - Math.floor(i / 7)) * (sz + 0.15) + sz / 2, 0);
    m.rotation.y = Math.PI;
    scene.add(m);
  });
  camPos = [0, 2.3 + sz * 1.5, -4.2 * sz - 2]; camLook = [0, 2.3 + sz * 1.2, 0];
}

// ---------------------------------------------------------------- Kamera
camera.position.fromArray(vec('cam') || camPos);
camera.lookAt(new THREE.Vector3().fromArray(vec('look') || camLook));
sun.target.position.copy(new THREE.Vector3().fromArray(vec('look') || camLook));
sun.position.copy(sun.target.position).addScaledVector(sd, 80);

// Dreiecks-Statistik
if (P.get('stats') === '1') {
  for (const m of MATERIALS) for (const p of PARTS) stats[`${m}_${p}`] = structureTriangles(`${m}_${p}`);
  for (const f of FURNITURE) stats[f] = structureTriangles(f);
  console.log('TRIS ' + JSON.stringify(stats));
}
console.log('TEX ' + JSON.stringify(texTimes));

let t0 = performance.now();
engine.add((dt) => { for (const u of updaters) u(dt); });
engine.start();
setTimeout(() => console.log('calls ' + renderer.info.render.calls + ' tris ' + renderer.info.render.triangles), 3000);
window.__t = { scene, camera, renderer, THREE };
