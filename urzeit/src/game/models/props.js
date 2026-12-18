// Urzeit – Requisiten: Expeditionslager 1912, Beutel, Tagebuchseite, Zeitriss, Grab, Kompass, Zaun-Ruine.
// Ursprung am Boden (Zeitriss: Mitte des Risses), Vorderseite −Z. createProp(id, opts) → Object3D.
import * as THREE from 'three';
import { Geo, M, col } from './geo.js';
import { mat } from './materials.js';
import { rng, N, makeCanvas } from './util.js';
import { makeRiftPlane, makeMotes, makeGlow, makeBeam } from './fx.js';

const vary = (R, base, a = 0.12) => { const c = col(base); const f = 1 - a / 2 + R() * a; return [c[0] * f, c[1] * f, c[2] * f]; };
const lerp = (a, b, t) => a + (b - a) * t;
const POLE = 0xf4e6d0, CANVAS = 0xe6dcc0;

// ------------------------------------------------------------------ Leinwand-Texturen (einmal erzeugt)
let STENCIL = null, PAGE = null, DIAL = null;
function stencilTex() {
  if (STENCIL) return STENCIL;
  const c = makeCanvas(512, 128), x = c.getContext('2d');
  x.clearRect(0, 0, 512, 128);
  x.fillStyle = 'rgba(30,26,22,0.85)';
  x.font = 'bold 54px "Courier New", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('EXPEDITION', 256, 44);
  x.font = 'bold 46px "Courier New", monospace';
  x.fillText('— 1912 —', 256, 96);
  // abgenutzte Farbe: Löcher stanzen
  x.globalCompositeOperation = 'destination-out';
  const R = rng(5);
  for (let i = 0; i < 900; i++) { x.globalAlpha = 0.2 + R() * 0.6; x.fillRect(R() * 512, R() * 128, 1 + R() * 4, 1 + R() * 3); }
  STENCIL = new THREE.CanvasTexture(c); STENCIL.colorSpace = THREE.SRGBColorSpace; STENCIL.anisotropy = 4;
  return STENCIL;
}
function pageTex() {
  if (PAGE) return PAGE;
  const c = makeCanvas(256, 320), x = c.getContext('2d');
  const g = x.createRadialGradient(128, 160, 40, 128, 160, 220);
  g.addColorStop(0, '#efe2bf'); g.addColorStop(1, '#c9b183');
  x.fillStyle = g; x.fillRect(0, 0, 256, 320);
  const R = rng(17);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(120,90,40,${0.03 + R() * 0.05})`; x.beginPath(); x.arc(R() * 256, R() * 320, 6 + R() * 30, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(90,110,150,0.25)'; x.lineWidth = 1;
  for (let y = 40; y < 310; y += 18) { x.beginPath(); x.moveTo(14, y); x.lineTo(244, y); x.stroke(); }
  x.strokeStyle = 'rgba(40,30,25,0.85)'; x.lineWidth = 1.4;
  for (let y = 36; y < 300; y += 18) { // Handschrift-Krakel
    let px = 18 + R() * 8; const end = 230 - R() * (y > 260 ? 120 : 30);
    x.beginPath(); x.moveTo(px, y);
    while (px < end) { const w = 4 + R() * 7; x.quadraticCurveTo(px + w * 0.5, y - 4 - R() * 5, px + w, y - R() * 2); px += w; if (R() < 0.18) { px += 5; x.moveTo(px, y); } }
    x.stroke();
  }
  x.fillStyle = 'rgba(40,30,25,0.85)'; x.font = 'italic 15px serif'; x.fillText('14. Aug. 1912', 150, 22);
  PAGE = new THREE.CanvasTexture(c); PAGE.colorSpace = THREE.SRGBColorSpace; PAGE.anisotropy = 4;
  return PAGE;
}
function dialTex() {
  if (DIAL) return DIAL;
  const c = makeCanvas(128), x = c.getContext('2d');
  x.fillStyle = '#e9dfc6'; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill();
  x.strokeStyle = '#2a2420'; x.lineWidth = 2; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r0 = i % 8 ? 50 : 44; x.lineWidth = i % 8 ? 1 : 2; x.beginPath(); x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); x.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); x.stroke(); }
  x.fillStyle = '#2a2420'; x.font = 'bold 14px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  [['N', 0, -34], ['O', 34, 0], ['S', 0, 34], ['W', -34, 0]].forEach(([t, dx, dy]) => x.fillText(t, 64 + dx, 64 + dy));
  DIAL = new THREE.CanvasTexture(c); DIAL.colorSpace = THREE.SRGBColorSpace;
  return DIAL;
}

// ------------------------------------------------------------------ Geometrie-Bausteine
function stoneRing(g, n, r, size, seed) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R() * 0.2; g.rock('rock', size * (0.8 + R() * 0.4), size * (0.7 + R() * 0.4), size * (0.8 + R() * 0.3), { seed: seed * 10 + i, m: M([Math.cos(a) * r, -0.02, Math.sin(a) * r], [0, -a, 0]), tint: vary(R, 0xf0ece6) }); }
}
function rope(g, a, b, sag, r = 0.008, n = 6) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)]); }
  g.tube('cord', pts, r, 4);
}

const B = {};
B.kiste1912 = (g) => {
  const W = 0.9, H = 0.52, D = 0.56, R = rng(3);
  for (let i = 0; i < 4; i++) { const y0 = i * H / 4; g.bbox('timber', -W / 2, y0 + 0.002, -D / 2, W / 2, y0 + H / 4 - 0.004, D / 2, 0.006, { grain: 'x', tint: vary(R, 0xe8dcc8, 0.12) }); }
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) for (const z of [-D / 2 - 0.004, D / 2 + 0.004]) g.cbox('timber', x, H / 2, z, 0.06, H, 0.02, { tint: 0xd8c8b0 });
  g.push(M([0, H, D / 2], [-0.12, 0, 0]));
  g.bbox('timber', -W / 2 - 0.01, 0, -D - 0.01, W / 2 + 0.01, 0.045, 0.0, 0.006, { grain: 'x', tint: 0xe0d0b8 });
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) g.cbox('iron', x, 0.047, -D / 2, 0.04, 0.004, D + 0.02, { tint: 0xd8d0c8 });
  g.pop();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.cbox('iron', x * (W / 2 - 0.01), H / 2, z * (D / 2 + 0.006), 0.05, H + 0.01, 0.01, { tint: 0xd0c8c0 });
  for (const s of [1, -1]) { rope(g, [s * (W / 2 + 0.02), H * 0.7, -0.1], [s * (W / 2 + 0.02), H * 0.7, 0.1], 0.06, 0.009); g.cbox('iron', s * (W / 2 + 0.005), H * 0.7, 0, 0.012, 0.03, 0.26); }
  g.cbox('brass', 0, H - 0.05, -D / 2 - 0.008, 0.06, 0.07, 0.012);
};
B.zelt_ruine = (g) => {
  const R = rng(7);
  g.cylAB('pole', [-1.2, 0, 0], [-1.05, 1.7, 0.1], 0.035, 0.03, 7, { capTop: true, tint: POLE });
  g.cylAB('pole', [0.9, 0.04, 0.4], [1.8, 0.1, -0.9], 0.033, 0.03, 7, { capTop: true, capBot: true, tint: 0xe8d8c4 });
  g.cylAB('pole', [-1.05, 1.68, 0.1], [0.6, 0.35, 0.15], 0.028, 0.025, 6, { capTop: true, tint: POLE });
  const H = (u, v) => {
    const x = lerp(-1.25, 1.2, u), side = (v - 0.5) * 2;
    const ridge = x < -1.0 ? 1.68 : Math.max(0.1, 1.68 - (x + 1.0) * 0.6);
    const yy = ridge * (1 - Math.abs(side)) * (1 - Math.pow(Math.abs(side), 3) * 0.2);
    const sag = (N(u * 5 + 3, v * 5, 0) - 0.5) * 0.18;
    return [x + (N(u * 3, v * 3 + 8, 1) - 0.5) * 0.2, Math.max(0.02, yy + sag * (yy > 0.05 ? 1 : 0)), side * 1.15 + (Math.abs(side) > 0.9 ? (N(u * 9, 1, 2) - 0.5) * 0.3 : 0)];
  };
  g.surf('cloth', 14, 10, H, { su: 2.4, sv: 2.3, back: 0.01, tint: CANVAS });
  g.surf('cloth', 5, 4, (u, v) => [1.3 + u * 0.6 + (N(v * 4, u * 4, 1) - 0.5) * 0.15, 0.02 + Math.sin(u * 3 + v * 4) * 0.04 + 0.03, -0.4 + v * 0.9], { su: 0.6, sv: 0.9, back: 0.008, tint: 0xd8ccb0 });
  for (const [a, b] of [[[-1.05, 1.6, 0.1], [-2.1, 0.02, -0.8]], [[-1.05, 1.6, 0.1], [-2.0, 0.02, 1.0]], [[0.3, 0.6, 1.1], [0.6, 0.02, 1.9]]]) {
    rope(g, a, b, 0.05);
    g.cylAB('pole', [b[0], -0.08, b[2]], [b[0] + 0.04, 0.16, b[2]], 0.018, 0.014, 5, { capTop: true, tint: 0xe8d4bc });
  }
  for (let i = 0; i < 3; i++) g.rock('rock', 0.12, 0.1, 0.1, { seed: 70 + i, m: M([lerp(-0.6, 0.8, R()), 0, (R() > 0.5 ? 1 : -1) * 1.2]), tint: 0xe8e4de });
};
B.lager_feuerstelle = (g) => {
  stoneRing(g, 9, 0.48, 0.13, 3);
  g.lathe('ash', [[0.0, 0.03], [0.3, 0.02], [0.44, 0.0], [0.46, -0.01]], 12);
  const R = rng(9);
  for (let i = 0; i < 5; i++) { const a = R() * 6.28, l = 0.25 + R() * 0.15; g.cylAB('char', [Math.cos(a) * 0.05, 0.04, Math.sin(a) * 0.05], [Math.cos(a) * l, 0.03, Math.sin(a) * l], 0.035, 0.028, 6, { capTop: true, capBot: true, us: 3 }); }
  const top = [0, 1.25, 0];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; g.cylAB('pole', [Math.cos(a) * 0.62, -0.05, Math.sin(a) * 0.62], [top[0] + Math.cos(a) * 0.03, top[1] + 0.12, Math.sin(a) * 0.03], 0.022, 0.018, 6, { capTop: true, tint: 0xe8d4bc }); }
  g.tube('cord', [[0, 1.27, 0], [0.04, 1.24, 0.03], [-0.03, 1.22, 0.02], [0, 1.2, -0.03]], 0.012, 4);
  g.cylAB('iron', [0, 1.2, 0], [0, 0.62, 0], 0.004, 0.004, 4);
  g.lathe('iron', [[0.0, 0.32], [0.1, 0.33], [0.15, 0.37], [0.16, 0.45], [0.15, 0.53], [0.155, 0.55], [0.0, 0.55]], 12, { tint: 0xc8c0b8 });
  g.tube('iron', [[-0.15, 0.55, 0], [-0.1, 0.65, 0], [0, 0.68, 0], [0.1, 0.65, 0], [0.15, 0.55, 0]], 0.005, 4);
};
B.beutel = (g) => {
  g.lathe('leather', [[0.0, 0.0], [0.13, 0.01], [0.17, 0.08], [0.16, 0.18], [0.1, 0.27], [0.045, 0.31], [0.038, 0.33], [0.07, 0.37], [0.06, 0.39], [0.0, 0.392]], 12, { tint: 0xe0c8ac });
  g.cyl('cord', 0.045, 0.045, 0.018, 8, { y0: 0.31 });
  g.tube('cord', [[0.04, 0.32, 0.0], [0.12, 0.25, -0.1], [0.2, 0.04, -0.12], [0.26, 0.01, -0.05]], 0.006, 4);
  g.surf('leather', 3, 2, (u, v) => [0.1 + u * 0.1, 0.2 - v * 0.12, -0.155 - Math.sin(u * Math.PI) * 0.01], { su: 0.1, sv: 0.12, back: 0.004, tint: 0xc8a888 });
};
B.tagebuchseite = (g) => {
  g.rock('rock', 0.07, 0.055, 0.06, { seed: 11, m: M([0.06, 0.004, -0.05]), tint: 0xe8e4de });
};
B.grab = (g) => {
  g.lathe('soil', [[0.0, 0.26], [0.3, 0.24], [0.5, 0.15], [0.62, 0.04], [0.66, -0.02]], 12, { squash: 1, m: M([0, 0, 0], [0, 0, 0], [1, 1, 1.8]) });
  stoneRing(g, 10, 0.75, 0.11, 13);
  g.cylAB('pole', [0, -0.2, -1.05], [0.02, 1.0, -1.08], 0.035, 0.03, 7, { capTop: true, tint: 0xe8d4bc });
  g.cylAB('pole', [-0.3, 0.72, -1.08], [0.3, 0.74, -1.08], 0.03, 0.028, 7, { capTop: true, capBot: true, tint: 0xe8d4bc });
  for (const s of [1, -1]) g.tube('cord', [[0.035 * s, 0.68, -1.04], [0, 0.73, -1.12], [-0.035 * s, 0.78, -1.04]], 0.006, 4);
  // Tropenhelm am Kreuz
  g.lathe('cloth', [[0.16, -0.01], [0.17, 0.0], [0.11, 0.02], [0.1, 0.07], [0.075, 0.12], [0.03, 0.14], [0, 0.142]], 12, { m: M([0.02, 0.95, -1.08], [0.2, 0, 0.1], [1, 1, 1.15]), tint: 0xe8dcc0 });
};
B.kompass = (g) => {
  g.lathe('brass', [[0.0, 0.0], [0.03, 0.0], [0.034, 0.004], [0.034, 0.014], [0.031, 0.016], [0.0, 0.016]], 16);
  g.push(M([0, 0.016, 0.034], [-1.9, 0, 0]));
  g.lathe('brass', [[0.0, 0.0], [0.034, 0.0], [0.034, 0.008], [0.0, 0.006]], 16, { m: M([0, 0, -0.034]) });
  g.pop();
  g.cyl('brass', 0.005, 0.005, 0.01, 8, { m: M([0, 0.008, -0.037], [Math.PI / 2, 0, 0]), y0: -0.005, capTop: true, capBot: true });
  g.tube('brass', [[0, 0.008, -0.042], [0.008, 0.008, -0.048], [0, 0.008, -0.054], [-0.008, 0.008, -0.048], [0, 0.008, -0.042]], 0.0016, 3);
};
B.zaun_ruine = (g) => {
  const R = rng(21);
  const posts = [];
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i * 1.0, lean = (R() - 0.5) * 0.4 + (i === 3 ? 0.5 : 0), h = 1.1 + R() * 0.2;
    const top = [x + Math.sin(lean) * h, Math.cos(lean) * h, (R() - 0.5) * 0.1];
    posts.push(top);
    g.cylAB('pole', [x, -0.2, 0], top, 0.04, 0.035, 7, { capTop: true, tint: vary(R, 0xe8d4bc, 0.15) });
  }
  for (const y of [0.45, 0.85]) for (let i = 0; i < 3; i++) {
    if (i === 1 && y > 0.5) { rope(g, [posts[1][0] * 1, y, 0], [posts[1][0] + 0.25, 0.02, -0.2], 0.05, 0.003); rope(g, [posts[2][0], y, 0], [posts[2][0] - 0.3, 0.02, 0.15], 0.05, 0.003); continue; }
    const a = posts[i], b = posts[i + 1];
    rope(g, [a[0] * y / a[1] + (a[0] - (-1.5 + i)) * 0, y, 0], [b[0] - (b[0] - (-1.5 + (i + 1))) * (1 - y / b[1]), y, 0], 0.04 + R() * 0.05, 0.003, 8);
  }
  g.cylAB('pole', [-0.4, 0.03, 0.3], [0.7, 0.05, 0.55], 0.035, 0.03, 7, { capTop: true, capBot: true, tint: 0xd8c4ac });
};

// ------------------------------------------------------------------ Zusatz je Instanz
const EXTRA = {
  kiste1912(root) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155), new THREE.MeshStandardMaterial({ map: stencilTex(), transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(0, 0.3, -0.2865); m.rotation.y = Math.PI;
    root.add(m);
  },
  tagebuchseite(root) {
    const t = pageTex();
    const geo = new THREE.PlaneGeometry(0.21, 0.27, 4, 4);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 14) * 0.006 + (y > 0.1 ? (y - 0.1) * 0.25 : 0)); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, emissive: 0xffe2a0, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.95, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.rotation.z = 0.3;
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    const beam = makeBeam(0xffd890, 1.6, 0.45); root.add(beam);
    const gl = makeGlow(0xffd890, 0.7, 0.35); gl.position.y = 0.08; root.add(gl);
    root.userData.beam = beam;
    root.userData.setFound = (f) => { beam.visible = !f; gl.visible = !f; m.material.emissiveIntensity = f ? 0 : 0.35; };
  },
  beutel(root) {
    const beam = makeBeam(0xbfe0ff, 1.2, 0.35); beam.userData.material.opacity = 0.3; root.add(beam);
    root.userData.beam = beam;
  },
  kompass(root) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.029, 20), new THREE.MeshStandardMaterial({ map: dialTex(), roughness: 0.6 }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.0145; root.add(face);
    const nd = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.044, 4), new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.5 }));
    nd.rotation.set(-Math.PI / 2, 0, 0.6); nd.position.y = 0.0155; root.add(nd);
    const gl = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshStandardMaterial({ color: 0xd8eef0, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }));
    gl.rotation.x = -Math.PI / 2; gl.position.y = 0.0158; root.add(gl);
  },
  zeitriss(root) {
    const rift = makeRiftPlane(2.6, 4.4); root.add(rift);
    const motes = makeMotes(110, 3.2, 0xc8e8ff); motes.position.y = -2.4; root.add(motes);
    const glow = makeGlow(0xa070ff, 7, 0.45); root.add(glow);
    const glow2 = makeGlow(0x80e0ff, 3.5, 0.5); root.add(glow2);
    // Schwebende Gesteinsbrocken
    const g = new Geo(), R = rng(31);
    for (let i = 0; i < 9; i++) g.rock('rock', 0.12 + R() * 0.2, 0.1 + R() * 0.18, 0.12 + R() * 0.18, { seed: 300 + i, detail: 0, amp: 0.3, m: M([0, 0, 0]), tint: vary(R, 0xd8d0e0) });
    const geo = g.build();
    const rocks = new THREE.Group();
    const parts = [];
    const pos = geo.attributes.position;
    // jede Brocken-Gruppe einzeln drehen: Geometrie je Brocken aufteilen (9 kleine Meshes)
    const per = pos.count / 9;
    for (let i = 0; i < 9; i++) {
      const sub = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv', 'color']) { const a = geo.attributes[k]; sub.setAttribute(k, new THREE.BufferAttribute(a.array.slice(i * per * a.itemSize, (i + 1) * per * a.itemSize), a.itemSize)); }
      const idx = geo.index.array.filter((v) => v >= i * per && v < (i + 1) * per).map((v) => v - i * per);
      sub.setIndex(Array.from(idx));
      const m = new THREE.Mesh(sub, mat('rock'));
      m.castShadow = true;
      const a = (i / 9) * Math.PI * 2, r = 2.2 + R() * 1.4;
      parts.push({ m, a, r, y: -1.6 + R() * 3.4, sp: 0.15 + R() * 0.2, rs: (R() - 0.5) * 1.5 });
      rocks.add(m);
    }
    root.add(rocks);
    // verbrannter Boden
    const sg = new Geo();
    sg.lathe('ash', [[0, 0.02], [1.6, 0.01], [3.2, -0.04]], 20, { tint: 0x6a6460 });
    stoneRing(sg, 7, 3.0, 0.4, 41);
    const ground = new THREE.Mesh(sg.build(), [mat('ash'), mat('rock')]);
    ground.position.y = -2.5; ground.receiveShadow = true;
    root.add(ground);
    const light = new THREE.Object3D(); light.name = 'lightAnchor'; root.add(light); root.userData.lightAnchor = light;
    let t = 0, open = 0;
    root.userData.lightColor = 0xa890ff;
    root.userData.update = (dt) => {
      t += dt; open = Math.min(1, open + dt / 3);
      rift.material.uniforms.uOpen.value = 0.15 + 0.85 * open * open * (3 - 2 * open);
      for (const p of parts) { const a = p.a + t * p.sp; p.m.position.set(Math.cos(a) * p.r, p.y + Math.sin(t * 0.7 + p.a * 3) * 0.25, Math.sin(a) * p.r * 0.7); p.m.rotation.set(t * p.rs, t * p.rs * 0.7, 0); }
      const f = 0.85 + 0.1 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1);
      glow.material.opacity = 0.42 * f * open; glow2.material.opacity = 0.5 * f;
    };
    root.userData.setOpen = (f) => { open = f; };
    root.userData.update(0);
  },
};

// ------------------------------------------------------------------ Öffentlich
const GEO = {};
export const PROP_IDS = ['beutel', 'kiste1912', 'zelt_ruine', 'lager_feuerstelle', 'tagebuchseite', 'zeitriss', 'grab', 'kompass', 'zaun_ruine'];
export function createProp(id, opts = {}) {
  const root = new THREE.Group();
  root.name = id;
  root.userData.id = id;
  if (B[id]) {
    if (!GEO[id]) { const g = new Geo(); B[id](g); GEO[id] = g.build(); }
    const geo = GEO[id];
    const mesh = new THREE.Mesh(geo, geo.userData.keys.map((k) => mat(k)));
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  } else if (!EXTRA[id]) return null;
  EXTRA[id]?.(root, opts);
  return root;
}
