// Testseite Spielfigur: node build.mjs --entry src/tests/figur.js --out dist/figur.html
// URL: ?sex=w&hair=2&skin=0.6&build=0.8&face=1&beard=3&armor=fell&action=attack&held=axt&t=0.3&speed=5&cam=front|side|three|back|face|fp|hands
//      &mode=row (alle Rüstungssätze) | looks (verschiedene Looks) | one
import * as THREE from 'three';
import { createAvatar, DEFAULT_LOOK } from '../player/avatar.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const str = (k, d) => (Q.has(k) ? Q.get(k) : d);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);
document.getElementById('boot')?.remove();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fbfd8);
scene.fog = new THREE.Fog(0x9fbfd8, 30, 90);
const camera = new THREE.PerspectiveCamera(num('fov', 40), innerWidth / innerHeight, 0.05, 200);

// Licht: Sonne + Himmel, einfache Umgebung für Glanz
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x6b5a42, 0.85));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.set(4, 7, 3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 30 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
{
  const pm = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.35,0.3,0.24), vec3(0.75,0.85,1.0), smoothstep(-0.2,0.5,h)); c += vec3(1.5,1.3,1.0)*pow(max(dot(normalize(vP), normalize(vec3(4.,7.,3.5))),0.),64.)*3.; gl_FragColor = vec4(c,1.); }',
  }));
  env.add(sky);
  scene.environment = pm.fromScene(env, 0.04).texture;
  scene.environmentIntensity = num('env', 0.6);
}
// Boden
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#6f7a4a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${70 + Math.random() * 30},${25 + Math.random() * 20}%,${25 + Math.random() * 18}%)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2 + Math.random() * 4); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
}

// Platzhalter-Gegenstände (Griffpunkt im Ursprung, Stiel +Y, Klinge/Spitze −Z)
function placeholder(id) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.8 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.4, metalness: 0.6 });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  if (id === 'axt' || id === 'keule' || id === 'picke') {
    add(new THREE.CylinderGeometry(0.016, 0.019, 0.62, 8), wood, 0, 0.2, 0);
    if (id === 'axt') add(new THREE.BoxGeometry(0.03, 0.09, 0.13), stone, 0, 0.45, -0.05);
    if (id === 'keule') add(new THREE.SphereGeometry(0.06, 10, 8), wood, 0, 0.47, 0);
    if (id === 'picke') add(new THREE.BoxGeometry(0.03, 0.04, 0.34), stone, 0, 0.46, -0.03);
  } else if (id === 'speer') {
    add(new THREE.CylinderGeometry(0.014, 0.016, 1.9, 8), wood, 0, 0.35, 0);
    add(new THREE.ConeGeometry(0.03, 0.16, 6), stone, 0, 1.36, 0);
  } else if (id === 'bogen') {
    const c = new THREE.TorusGeometry(0.62, 0.012, 6, 24, 1.6);
    const b = add(c, wood, 0.55, 0, 0); b.rotation.z = Math.PI - 0.8; b.position.set(0, 0, 0.42); b.rotation.set(0, Math.PI / 2, 0.8 + Math.PI);
    add(new THREE.CylinderGeometry(0.002, 0.002, 1.18, 4), new THREE.MeshBasicMaterial({ color: 0xddd8c8 }), 0, 0, 0.11);
  } else if (id === 'gewehr') {
    add(new THREE.BoxGeometry(0.04, 0.09, 0.32), wood, 0, -0.02, 0.12);
    add(new THREE.CylinderGeometry(0.011, 0.011, 0.7, 8), metal, 0, 0.04, -0.33, Math.PI / 2);
    add(new THREE.BoxGeometry(0.035, 0.05, 0.25), wood, 0, 0.02, -0.12);
  } else if (id === 'fackel') {
    add(new THREE.CylinderGeometry(0.018, 0.016, 0.55, 8), wood, 0, 0.12, 0);
    add(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a20, emissiveIntensity: 2 }), 0, 0.42, 0);
  } else if (id === 'stein') {
    add(new THREE.DodecahedronGeometry(0.05), stone, 0, 0, 0);
  }
  return g;
}
const HELD_KIND = { axt: 'einhand', keule: 'einhand', picke: 'einhand', speer: 'speer', bogen: 'bogen', gewehr: 'schusswaffe', fackel: 'fackel', stein: 'wurf', axt2: 'zweihand' };
const ARMOR = (set) => set === 'none' ? {} : { head: set + '_kopf', chest: set + '_brust', hands: set + '_haende', legs: set + '_beine', feet: set + '_fuesse' };

const look0 = { ...DEFAULT_LOOK };
for (const k of ['sex', 'hairColor', 'eyes']) if (Q.has(k)) look0[k] = (k !== 'sex' ? '#' : '') + Q.get(k).replace('#', '');
for (const k of ['skin', 'hair', 'beard', 'height', 'build', 'face']) if (Q.has(k)) look0[k] = +Q.get(k);
if (Q.get('sex') === 'w' && !Q.has('beard')) look0.beard = 0;
const mode = str('mode', 'one');
const avatars = [];
const t0 = performance.now();
const state = {
  speed: num('speed', 0), onGround: str('air', '') !== '1', swimming: str('swim', '') === '1', underwater: str('under', '') === '1',
  crouch: str('crouch', '') === '1', sprint: num('speed', 0) > 6, action: str('action', 'idle'), actionTime: 0, aimPitch: num('pitch', 0),
  riding: str('ride', '') === '1', dead: str('dead', '') === '1',
};
function place(av, x, z, yaw) { av.root.position.set(x, state.swimming ? -0.0 : 0, z); av.root.rotation.y = yaw; scene.add(av.root); avatars.push(av); }
if (mode === 'row') {
  const sets = ['none', 'stoff', 'fell', 'pelz', 'metall'];
  sets.forEach((set, i) => { const av = createAvatar({ ...look0, sex: i % 2 ? 'w' : look0.sex, beard: i % 2 ? 0 : look0.beard }); av.setEquipment(ARMOR(set)); place(av, (i - 2) * 0.95, 0, 0); });
} else if (mode === 'looks') {
  const looks = [
    { sex: 'm', skin: 0.1, hair: 1, hairColor: '#6e4a2a', beard: 2, face: 0, build: 0.4 },
    { sex: 'w', skin: 0.35, hair: 2, hairColor: '#2b1b12', beard: 0, face: 3, build: 0.3 },
    { sex: 'm', skin: 0.85, hair: 3, hairColor: '#120e0c', beard: 3, face: 1, build: 0.9 },
    { sex: 'w', skin: 0.6, hair: 4, hairColor: '#8e3b1e', beard: 0, face: 2, build: 0.6 },
    { sex: 'm', skin: 0.45, hair: 2, hairColor: '#c89a5a', beard: 4, face: 2, build: 0.15, height: 0.93 },
    { sex: 'w', skin: 0.05, hair: 3, hairColor: '#e3c58f', beard: 0, face: 0, build: 0.5, height: 1.06 },
  ];
  looks.forEach((l, i) => place(createAvatar({ ...look0, ...l, eyes: look0.eyes }), (i - 2.5) * 0.8, 0, 0));
} else {
  const av = createAvatar(look0);
  av.setEquipment(Q.has('armor') ? ARMOR(Q.get('armor')) : {});
  place(av, 0, 0, num('yaw', 0));
}
const genMs = performance.now() - t0;
const held = str('held', '');
if (held && held !== 'none') for (const av of avatars) av.setHeld(placeholder(held === 'axt2' ? 'axt' : held), str('kind', HELD_KIND[held] || 'einhand'));

// Kamera
const cam = str('cam', mode === 'one' ? 'three' : 'front');
const H = 1.8;
let fp = null;
if (cam === 'fp') {
  scene.add(camera);
  fp = avatars[0].createFirstPersonRig();
  camera.add(fp.root);
  if (held && held !== 'none') fp.setHeld(placeholder(held === 'axt2' ? 'axt' : held), str('kind', HELD_KIND[held] || 'einhand'));
  camera.position.set(0, 1.62, 0); camera.rotation.set(state.aimPitch, 0, 0, 'YXZ');
  avatars[0].root.visible = false;
} else {
  const views = {
    front: [0, 1.05, mode === 'one' ? -3.4 : -6.2, 0, 0.95, 0],
    back: [0, 1.2, 3.4, 0, 1.0, 0],
    side: [3.4, 1.05, 0, 0, 0.95, 0],
    three: [2.1, 1.5, -2.8, 0, 0.95, 0],
    face: [0.18, 1.7, -0.62, 0, 1.66, 0],
    hands: [0.45, 1.0, -0.9, 0.3, 0.95, 0],
    top: [1.5, 3.2, -1.5, 0, 0.3, 0],
  };
  const v = views[cam] || views.three;
  const d = num('dist', 1);
  camera.position.set(v[0] * d, v[1], v[2] * d);
  if (Q.has('cy')) camera.position.y = num('cy', 1);
  camera.lookAt(v[3], Q.has('ty') ? num('ty', 1) : v[4], v[5]);
}
const info = document.createElement('div');
info.style.cssText = 'position:fixed;left:8px;top:6px;font:12px/1.3 monospace;color:#fff;text-shadow:0 1px 2px #000;white-space:pre;z-index:9';
document.body.appendChild(info);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();

// Zeit: feste Schritte, Aktionszeit über t (Anteil der Aktionsdauer bei attack, sonst Sekunden)
const tAct = num('t', 0);
let frames = 0;
const freeze = Q.has('t');
function step(dt) {
  const kind = avatars[0].heldKind;
  for (const av of avatars) {
    const info2 = state.action === 'attack' ? av.attackInfo(kind) : av.actionInfo(state.action, kind);
    const at = freeze ? tAct * (state.action === 'attack' || state.action === 'throw' || state.action === 'shoot' || state.action === 'pickup' ? info2.duration : 1) : (performance.now() / 1000) % Math.max(0.5, info2.duration + 0.4);
    av.update(dt, { ...state, actionTime: at });
  }
  if (fp) {
    const info2 = state.action === 'attack' ? avatars[0].attackInfo(fp.heldKind) : avatars[0].actionInfo(state.action, fp.heldKind);
    fp.update(dt, { ...state, actionTime: freeze ? tAct * info2.duration : (performance.now() / 1000) % (info2.duration + 0.4) });
  }
}
// Vorlauf: Gangzyklus bis zur gewünschten Phase
const pre = num('pre', 40);
for (let i = 0; i < pre; i++) step(1 / 30);
function loop() {
  requestAnimationFrame(loop);
  if (!freeze) step(1 / 60);
  renderer.render(scene, camera);
  if (frames++ % 20 === 0) info.textContent = `Figur  ${avatars.length}×  Erzeugung ${genMs.toFixed(0)} ms  Dreiecke (1. Figur) ${avatars[0].triangles()}  Draw Calls ${renderer.info.render.calls}`;
}
loop();
window.__fig = { avatars, scene, camera, renderer, fp };
