// Kopf und Gesicht: Schädel-/Gesichtsformen als Abstandsfeld, Augen (Augapfel, Lider mit Blinzeln, Wimpern),
// gemalte Gesichtstextur (Lippen, Brauen, Bartschatten, Rötungen).
import * as THREE from 'three';
import { ell, cone, box, sphere, OP_SUB, clipMesh, boundaryLoops } from './sdf.js';
import { B, clamp } from './skeleton.js';

// Gesichtsformen 0..3
export const FACES = [
  { name: 'Oval', jaw: 1.0, chin: 1.0, cheek: 1.0, nose: 1.0, noseW: 1.0, brow: 1.0, lips: 1.0, len: 1.0, round: 1.0 },
  { name: 'Kantig', jaw: 1.13, chin: 1.08, cheek: 1.04, nose: 1.02, noseW: 1.12, brow: 1.3, lips: 0.92, len: 1.0, round: 0.9 },
  { name: 'Schmal', jaw: 0.9, chin: 1.06, cheek: 1.12, nose: 1.12, noseW: 0.9, brow: 1.05, lips: 0.95, len: 1.06, round: 0.85 },
  { name: 'Weich', jaw: 0.97, chin: 0.9, cheek: 0.95, nose: 0.9, noseW: 1.04, brow: 0.82, lips: 1.1, len: 0.96, round: 1.25 },
];

// Mitte zwischen den Augäpfeln (Kopf-Lokal, Vorlage)
export const EYE_MID = [0, 0.056, -0.071];
export const EYE_X = 0.0315, EYE_R = 0.0118;

export function faceParams(look, P) {
  const f = { ...FACES[clamp(Math.round(look.face ?? 0), 0, 3)] };
  if (P.w) { f.jaw *= 0.92; f.brow *= 0.55; f.lips *= 1.12; f.nose *= 0.9; f.noseW *= 0.9; f.chin *= 0.9; f.len *= 0.97; }
  return f;
}

// Kopfformen hinzufügen. add(p, bone, k, tag)
export function addHeadPrims(S, P, skel, add, look = P.look) {
  const s = P.s;
  const f = faceParams(look || {}, P);
  const hb = skel.bind[B.head];
  const E = EYE_MID;
  const V = (x, y, z) => [(E[0] + x) * s, (E[1] + y) * s, (E[2] + z) * s];
  const R = (a) => a.map((v) => v * s);
  const TAG = 4;
  const El = (c, r, k, rot) => add(ell(hb, V(...c), R(r), rot), B.head, k, TAG);
  const Co = (a, b, r1, r2, k) => add(cone(hb, V(...a), V(...b), r1 * s, r2 * s), B.head, k, TAG);
  const Sp = (c, r, k) => add(sphere(hb, V(...c), r * s), B.head, k, TAG);
  const w = P.w;
  // Schädel
  El([0, 0.028, 0.078], [w ? 0.073 : 0.076, w ? 0.09 : 0.094, w ? 0.096 : 0.099], 0.02);
  El([0, 0.0, 0.132], [0.056, 0.05, 0.04], 0.03);
  El([0, 0.042, 0.012], [0.061, 0.05, 0.03], 0.02);
  // Stirn-/Brauenwulst
  for (const sd of [-1, 1]) El([sd * 0.03, 0.017, -0.004 - 0.003 * f.brow], [0.024, 0.011, 0.011 + 0.002 * f.brow], 0.012, [0, 0, sd * 0.15]);
  El([0, 0.012, -0.008], [0.012, 0.012, 0.01], 0.01);
  // Mittelgesicht, Wangen
  El([0, -0.043 * f.len, 0.018], [0.05 * Math.sqrt(f.jaw), 0.05 * f.len, 0.044], 0.02);
  for (const sd of [-1, 1]) {
    El([sd * 0.046, -0.016, 0.004], [0.02 * f.cheek, 0.014, 0.024], 0.014, [0, sd * 0.5, 0]);
    El([sd * 0.034, -0.044 * f.len, -0.0], [0.024 * f.round, 0.026, 0.018 * f.round], 0.016);
    El([sd * 0.03, -0.019, -0.003], [0.02, 0.008, 0.01], 0.008);
    // Kiefer
    const ang = [sd * 0.052 * f.jaw, -0.07 * f.len, 0.058];
    const chin = [sd * 0.016 * f.jaw, -0.111 * f.len * f.chin, -0.006];
    Co(ang, chin, 0.012, 0.014 * f.jaw, 0.016);
    Co(ang, [sd * 0.058, -0.02, 0.07], 0.012, 0.011, 0.016);
    // Ohren
    El([sd * 0.073, -0.015, 0.085], [0.011, 0.03, 0.019], 0.006, [-0.2, sd * 0.35, 0]);
    Sp([sd * 0.073, -0.042, 0.083], 0.0075, 0.004);
    add(sphere(hb, V(sd * 0.081, -0.02, 0.083), 0.0088 * s), B.head, 0.003, TAG).op = OP_SUB;
    // Nasenflügel
    Sp([sd * 0.0128 * f.noseW, -0.039 * f.nose, -0.024], 0.0082 * f.noseW, 0.005);
  }
  El([0, -0.111 * f.len * f.chin, -0.01], [0.019 * f.jaw, 0.015, 0.013], 0.012);
  El([0, -0.085 * f.len, 0.03], [0.046 * f.jaw, 0.036, 0.046], 0.02);
  // Mund
  El([0, -0.068 * f.len, -0.006], [0.027, 0.024, 0.017], 0.015);
  El([0, -0.0655 * f.len, -0.0225], [0.021, 0.0062 * f.lips, 0.0068 * f.lips], 0.006, [-0.25, 0, 0]);
  El([0, -0.0775 * f.len, -0.0205], [0.0185, 0.0068 * f.lips, 0.0072 * f.lips], 0.006, [0.3, 0, 0]);
  add(box(hb, V(0, -0.0715 * f.len, -0.027), R([0.02, 0.0006, 0.009]), 0.0004 * s), B.head, 0.0025, TAG).op = OP_SUB;
  // Nase
  Co([0, 0.006, -0.01], [0, -0.03 * f.nose, -0.036 * f.nose], 0.0062 * f.noseW, 0.0088 * f.noseW, 0.008);
  Sp([0, -0.033 * f.nose, -0.037 * f.nose], 0.0098 * f.noseW, 0.006);
  El([0, -0.041 * f.nose, -0.03], [0.006, 0.004, 0.008], 0.004);
  for (const sd of [-1, 1]) add(ell(hb, V(sd * 0.0068, -0.0448 * f.nose, -0.03), R([0.0042, 0.0022, 0.0055])), B.head, 0.002, TAG).op = OP_SUB;
  // Augenhöhlen
  for (const sd of [-1, 1]) add(sphere(hb, V(sd * EYE_X, 0, 0), 0.0143 * s), B.head, 0.004, TAG).op = OP_SUB;
  return f;
}

// ---------- Zylindrische Kopf-UV ----------
export function headUVFn(P, skel) {
  const hp = skel.world[B.head], s = P.s;
  const cx = hp.x, cz = hp.z + 0.01 * s, y0 = hp.y - 0.12 * s, y1 = hp.y + 0.2 * s;
  return (x, y, z, out) => {
    out[0] = 0.5 + Math.atan2(x - cx, -(z - cz)) / (Math.PI * 2);
    out[1] = (y - y0) / (y1 - y0);
    return out;
  };
}

// ---------- Augen ----------
// Lider: Kugelschalen-Flicken mit mandelförmiger Öffnung + Lidrand; Blinzeln als Morph (relative Verschiebung)
export function buildEyeParts(P, skel, look) {
  const s = P.s;
  const hp = skel.world[B.head];
  const out = { lids: [], lashes: [], eyes: [] };
  for (const sd of [-1, 1]) {
    const C = new THREE.Vector3((EYE_MID[0] + sd * EYE_X) * s, EYE_MID[1] * s, EYE_MID[2] * s).add(hp);
    const rl = 0.0129 * s, ri = 0.0108 * s, re = EYE_R * s;
    // Öffnung in (t = seitlich, f = Höhe), t>0 = außen
    const tIn = -1.0, tOut = 1.08;
    const corner = (t) => -0.03 + 0.09 * (t - tIn) / (tOut - tIn);
    const up = (t) => { const u = clamp((t - tIn) / (tOut - tIn), 0, 1); return corner(t) + 0.44 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.9)), 0.75); };
    const lo = (t) => { const u = clamp((t - tIn) / (tOut - tIn), 0, 1); return corner(t) - 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.1)), 0.9); };
    const inside = (t, f) => {
      const u = (t - tIn) / (tOut - tIn);
      if (u <= 0 || u >= 1) return -Math.min(Math.abs(u), Math.abs(u - 1)) * 0.5 - 0.001;
      return Math.min(up(t) - f, f - lo(t));
    };
    const dir = (t, f, o) => o.set(Math.sin(t) * Math.cos(f) * sd, Math.sin(f), -Math.cos(t) * Math.cos(f));
    const NT = 18, NF = 15, t0 = -1.5, t1 = 1.55, f0 = -0.95, f1 = 1.0;
    const ppos = [], pidx = [];
    for (let j = 0; j <= NF; j++) for (let i = 0; i <= NT; i++) ppos.push(t0 + (t1 - t0) * i / NT, f0 + (f1 - f0) * j / NF, 0);
    for (let j = 0; j < NF; j++) for (let i = 0; i < NT; i++) {
      const a = j * (NT + 1) + i, b = a + 1, c = a + NT + 1, d = c + 1;
      if (sd > 0) pidx.push(a, c, b, b, c, d); else pidx.push(a, b, c, b, d, c);
    }
    const cl = clipMesh(new Float32Array(ppos), pidx, (t, f) => inside(t, f));
    const nv = cl.pos.length / 3;
    const loops = boundaryLoops(cl.idx, nv);
    // Rand = Schleife mit kleinster Ausdehnung (Mandel)
    let rim = null, best = 1e9;
    for (const L of loops) {
      let mt = 0; for (const v of L) mt += Math.abs(cl.pos[v * 3]);
      mt /= L.length;
      if (mt < best) { best = mt; rim = L; }
    }
    const pos = [], morph = [], idx = [];
    const tmp = new THREE.Vector3();
    const blinkF = (t, f) => {
      // obere Hälfte klappt nach unten
      const u = (t - tIn) / (tOut - tIn);
      const mid = (up(t) + lo(t)) * 0.5;
      if (f < mid - 0.02) return 0;
      const target = lo(t) + 0.03;
      const amt = (up(t) - target) * clamp(1 - (f - up(t)) / 0.75, 0, 1) * clamp(Math.min(u + 0.15, 1.15 - u) * 4, 0, 1);
      return Math.max(0, amt);
    };
    const pushV = (t, f, r) => {
      dir(t, f, tmp).multiplyScalar(r).add(C);
      pos.push(tmp.x, tmp.y, tmp.z);
      const df = blinkF(t, f);
      dir(t, f - df, tmp).multiplyScalar(r).add(C);
      morph.push(tmp.x - pos[pos.length - 3], tmp.y - pos[pos.length - 2], tmp.z - pos[pos.length - 1]);
    };
    for (let v = 0; v < nv; v++) pushV(cl.pos[v * 3], cl.pos[v * 3 + 1], rl);
    for (const i of cl.idx) idx.push(i);
    // Lidrand nach innen
    if (rim) {
      const base = pos.length / 3;
      for (const v of rim) {
        const t = cl.pos[v * 3], f = cl.pos[v * 3 + 1];
        pushV(t, f, ri);
      }
      const n = rim.length;
      for (let k = 0; k < n; k++) {
        const a = rim[k], b = rim[(k + 1) % n], a2 = base + k, b2 = base + (k + 1) % n;
        idx.push(a, b, b2, a, b2, a2);
      }
      // Wimpern am Oberlid
      const lp = [], lm = [], li = [], luv = [];
      const upper = rim.filter((v) => { const t = cl.pos[v * 3], f = cl.pos[v * 3 + 1]; return f > (up(t) + lo(t)) / 2 && t > tIn + 0.08 && t < tOut - 0.05; });
      upper.sort((a, b) => cl.pos[a * 3] - cl.pos[b * 3]);
      const lashLen = (P.w ? 0.0085 : 0.0068) * s;
      for (let k = 0; k < upper.length; k++) {
        const v = upper[k];
        const t = cl.pos[v * 3], f = cl.pos[v * 3 + 1];
        const u = (t - tIn) / (tOut - tIn);
        const ln = lashLen * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.1)));
        // Ansatz knapp über dem Rand, Spitze nach vorn-oben geschwungen
        const df = blinkF(t, f);
        for (const [ff, rr, vv] of [[f + 0.01, rl * 1.002, 0], [f + 0.06, rl + ln * 0.75, 0.6], [f + 0.2, rl + ln, 1]]) {
          dir(t, ff, tmp).multiplyScalar(rr).add(C);
          lp.push(tmp.x, tmp.y, tmp.z);
          const p0 = tmp.clone();
          dir(t, ff - df * (vv < 0.5 ? 1 : 0.85), tmp).multiplyScalar(rr).add(C);
          lm.push(tmp.x - p0.x, tmp.y - p0.y, tmp.z - p0.z);
          luv.push(u, vv);
        }
      }
      for (let k = 0; k < upper.length - 1; k++) {
        const a = k * 3, b = (k + 1) * 3;
        for (let r = 0; r < 2; r++) li.push(a + r, b + r, b + r + 1, a + r, b + r + 1, a + r + 1);
      }
      out.lashes.push({ pos: lp, morph: lm, idx: li, uv: luv });
    }
    out.lids.push({ pos: new Float32Array(pos), idx, morph: new Float32Array(morph) });
    out.eyes.push({ center: C.clone(), r: re, side: sd });
  }
  return out;
}

// Augapfel-Geometrie (Hornhaut gewölbt), UV: Iris in der Mitte (vorne = −Z)
let _eyeGeo = null;
export function eyeGeometry() {
  if (_eyeGeo) return _eyeGeo;
  const g = new THREE.SphereGeometry(1, 20, 16);
  g.rotateX(-Math.PI / 2); // Pol nach −Z? (SphereGeometry Pol an +Y) → nach −Z drehen
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Winkel von der Blickachse (−Z)
    const a = Math.acos(clamp(-z, -1, 1));
    const bulge = a < 0.62 ? 0.06 * Math.cos(a / 0.62 * Math.PI / 2) ** 2 : 0;
    const r = 1 + bulge;
    p.setXYZ(i, x * r, y * r, z * r);
    // planare UV von vorne
    uv.setXY(i, 0.5 + x * 0.5, 0.5 + y * 0.5);
    if (z > 0.2) uv.setXY(i, 0.02, 0.02);
  }
  g.computeVertexNormals();
  _eyeGeo = g;
  return g;
}

// ---------- Texturen ----------
const _c = new THREE.Color();
export function hexToRGB(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
const toCSS = (r, g, b, a = 1) => `rgba(${Math.round(clamp(r, 0, 1) * 255)},${Math.round(clamp(g, 0, 1) * 255)},${Math.round(clamp(b, 0, 1) * 255)},${a})`;

// Hautfarbe (sRGB 0..1) aus Regler 0..1
const SKIN = [[0.96, 0.83, 0.76], [0.92, 0.74, 0.62], [0.83, 0.62, 0.47], [0.68, 0.46, 0.32], [0.5, 0.32, 0.22], [0.3, 0.19, 0.13]];
export function skinRGB(t) {
  t = clamp(t, 0, 1) * (SKIN.length - 1);
  const i = Math.min(SKIN.length - 2, Math.floor(t)), f = t - i;
  return SKIN[i].map((v, k) => v + (SKIN[i + 1][k] - v) * f);
}

let _irisCache = new Map();
export function irisTexture(hex) {
  if (_irisCache.has(hex)) return _irisCache.get(hex);
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const [r, gg, b] = hexToRGB(hex);
  // Lederhaut
  g.fillStyle = toCSS(0.93, 0.9, 0.86); g.fillRect(0, 0, N, N);
  const rg = g.createRadialGradient(N / 2, N / 2, N * 0.2, N / 2, N / 2, N / 2);
  rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(190,120,110,0.35)');
  g.fillStyle = rg; g.fillRect(0, 0, N, N);
  // Äderchen
  g.strokeStyle = 'rgba(170,60,60,0.25)'; g.lineWidth = 0.7;
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2; let rr = N * 0.5, x = N / 2 + Math.cos(a) * rr, y = N / 2 + Math.sin(a) * rr;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { rr -= N * 0.035; const aa = a + (Math.random() - 0.5) * 0.3; x = N / 2 + Math.cos(aa) * rr; y = N / 2 + Math.sin(aa) * rr; g.lineTo(x, y); }
    g.stroke();
  }
  const ir = N * 0.205, pr = N * 0.075; // Iris (Hornhaut-Ø 11,7 mm von 24 mm)
  // Iris-Grund
  const gi = g.createRadialGradient(N / 2, N / 2, pr, N / 2, N / 2, ir);
  gi.addColorStop(0, toCSS(r * 0.55 + 0.25, gg * 0.55 + 0.18, b * 0.5 + 0.08));
  gi.addColorStop(0.35, toCSS(r, gg, b));
  gi.addColorStop(0.85, toCSS(r * 0.75, gg * 0.75, b * 0.8));
  gi.addColorStop(1, toCSS(r * 0.25, gg * 0.25, b * 0.3));
  g.fillStyle = gi; g.beginPath(); g.arc(N / 2, N / 2, ir, 0, Math.PI * 2); g.fill();
  // Fasern
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2, l = 0.5 + Math.random() * 0.5;
    const bright = Math.random() < 0.5;
    g.strokeStyle = bright ? toCSS(r * 1.35 + 0.1, gg * 1.35 + 0.1, b * 1.3 + 0.08, 0.35) : toCSS(r * 0.4, gg * 0.4, b * 0.45, 0.35);
    g.lineWidth = 0.6 + Math.random();
    g.beginPath(); g.moveTo(N / 2 + Math.cos(a) * pr * 1.05, N / 2 + Math.sin(a) * pr * 1.05);
    const a2 = a + (Math.random() - 0.5) * 0.25;
    g.lineTo(N / 2 + Math.cos(a2) * (pr + (ir - pr) * l), N / 2 + Math.sin(a2) * (pr + (ir - pr) * l)); g.stroke();
  }
  // Limbusring
  g.strokeStyle = 'rgba(20,16,14,0.55)'; g.lineWidth = N * 0.018;
  g.beginPath(); g.arc(N / 2, N / 2, ir - N * 0.008, 0, Math.PI * 2); g.stroke();
  // Pupille
  g.fillStyle = '#070606'; g.beginPath(); g.arc(N / 2, N / 2, pr, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _irisCache.set(hex, t);
  return t;
}

let _lashTex = null;
export function lashTexture() {
  if (_lashTex) return _lashTex;
  const W = 256, H = 32, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(15,10,8,1)';
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * W, l = H * (0.55 + Math.random() * 0.45), lean = (Math.random() - 0.3) * 8;
    g.lineWidth = 0.8 + Math.random() * 0.8;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + lean * 0.3, l * 0.6, x + lean, l); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _lashTex = t;
  return t;
}

// Gesichtstextur. feat: Funktion (x,y,z Kopf-Lokal Vorlage) → [u,v]
export function paintFace(canvas, look, P, uvOf, f) {
  const W = canvas.width, H = canvas.height;
  const g = canvas.getContext('2d');
  const sk = skinRGB(look.skin ?? 0.3);
  const dark = look.skin ?? 0.3;
  const hair = hexToRGB(look.hairColor || '#3b2a1e');
  const px = (uv) => [uv[0] * W, (1 - uv[1]) * H];
  const at = (x, y, z) => px(uvOf(EYE_MID[0] + x, EYE_MID[1] + y, EYE_MID[2] + z));
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = toCSS(...sk); g.fillRect(0, 0, W, H);
  // leichte Hautunruhe
  const rnd = mulberry(1234);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W, y = rnd() * H, r = 1 + rnd() * 3.5;
    const v = (rnd() - 0.5) * 0.07;
    g.fillStyle = toCSS(sk[0] + v + 0.02, sk[1] + v, sk[2] + v, 0.25); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const blob = (c, rx, ry, col, a, rot = 0) => {
    g.save(); g.translate(c[0], c[1]); g.rotate(rot); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, toCSS(...col, a)); gr.addColorStop(1, toCSS(...col, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
  };
  const scale = W / 1024;
  const red = [sk[0] * 0.95 + 0.05, sk[1] * 0.62, sk[2] * 0.62];
  // Wangen, Nase, Ohren rötlich
  for (const sd of [-1, 1]) {
    blob(at(sd * 0.04, -0.035, -0.012), 46 * scale, 34 * scale, red, 0.22 - dark * 0.1);
    blob(at(sd * 0.075, -0.015, 0.085), 30 * scale, 50 * scale, red, 0.3);
  }
  blob(at(0, -0.032, -0.038), 16 * scale, 14 * scale, red, 0.25);
  // Augenpartie: Lidschatten-Ton und Lidfalte
  for (const sd of [-1, 1]) {
    const c = at(sd * EYE_X, 0.002, -0.012);
    blob(c, 40 * scale, 26 * scale, [sk[0] * 0.78, sk[1] * 0.62, sk[2] * 0.62], 0.35);
    const c2 = at(sd * EYE_X, -0.012, -0.01);
    blob(c2, 30 * scale, 12 * scale, [sk[0] * 0.75, sk[1] * 0.6, sk[2] * 0.66], 0.25);
    // Wimpernlinie (dunkler Rand am Oberlid)
    g.strokeStyle = toCSS(0.08, 0.05, 0.04, P.w ? 0.65 : 0.45); g.lineWidth = (P.w ? 5 : 3.5) * scale;
    g.beginPath();
    for (let k = 0; k <= 12; k++) {
      const t = -0.95 + 2.0 * k / 12;
      const u = (t + 1.0) / 2.08;
      const fy = -0.03 + 0.09 * u + 0.44 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.9)), 0.75);
      const p = at(sd * (EYE_X + Math.sin(t) * 0.0129 * Math.cos(fy)), Math.sin(fy) * 0.0129 + 0.0004, -Math.cos(t) * Math.cos(fy) * 0.0129);
      k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
    }
    g.stroke();
  }
  // Augenbrauen: viele kurze Härchen entlang eines Bogens
  const brow = [hair[0] * 0.8, hair[1] * 0.78, hair[2] * 0.76];
  for (const sd of [-1, 1]) {
    const n = 140;
    for (let i = 0; i < n; i++) {
      const t = rnd();
      const x = sd * (0.011 + t * 0.04);
      const arch = P.w ? 0.022 + 0.008 * Math.sin(t * 2.6) : 0.019 + 0.004 * Math.sin(t * 2.4);
      const thick = (P.w ? 0.0032 : 0.0048) * (1 - t * 0.6) * (0.85 + 0.3 * (f?.brow ?? 1) * 0.5);
      const y = arch + (rnd() - 0.5) * 2 * thick - t * 0.003;
      const p = at(x, y, -0.014 - 0.003 * (1 - t));
      const ang = (sd > 0 ? -1 : 1) * (0.25 + t * 0.55) + (t < 0.15 ? sd * -0.9 : 0);
      const len = (6 + rnd() * 6) * scale;
      g.strokeStyle = toCSS(...brow, 0.35 + rnd() * 0.35); g.lineWidth = (1.1 + rnd() * 0.9) * scale;
      g.beginPath(); g.moveTo(p[0], p[1]);
      g.lineTo(p[0] + Math.cos(ang) * len * sd, p[1] - Math.sin(Math.abs(ang)) * len * 0.5 - len * 0.2);
      g.stroke();
    }
  }
  // Lippen
  const lipCol = [sk[0] * 0.78 + 0.12, sk[1] * 0.5 + 0.04, sk[2] * 0.52 + 0.05].map((v) => v * (1 - dark * 0.25));
  const lipA = P.w ? 0.8 : 0.6;
  const ul = at(0, -0.066, -0.024), ll = at(0, -0.078, -0.022);
  const lipW = 0.0205;
  const lw = Math.abs(at(lipW, -0.07, -0.02)[0] - at(-lipW, -0.07, -0.02)[0]) / 2;
  const lipShape = (c, h, up) => {
    g.save(); g.translate(c[0], c[1]);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, lw);
    gr.addColorStop(0, toCSS(...lipCol, lipA)); gr.addColorStop(0.75, toCSS(...lipCol, lipA * 0.85)); gr.addColorStop(1, toCSS(...lipCol, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-lw, 0);
    if (up) { g.bezierCurveTo(-lw * 0.5, -h * 0.5, -lw * 0.25, -h * 1.15, 0, -h * 0.8); g.bezierCurveTo(lw * 0.25, -h * 1.15, lw * 0.5, -h * 0.5, lw, 0); }
    else { g.bezierCurveTo(lw * 0.5, h * 1.2, -lw * 0.5, h * 1.2, -lw, 0); }
    g.closePath(); g.fill(); g.restore();
  };
  const lh = Math.abs(ll[1] - ul[1]);
  const mid = [(ul[0] + ll[0]) / 2, (ul[1] + ll[1]) / 2];
  lipShape(mid, lh * 0.95, true);
  lipShape(mid, lh * 1.0, false);
  // Mundlinie
  g.strokeStyle = toCSS(lipCol[0] * 0.45, lipCol[1] * 0.35, lipCol[2] * 0.35, 0.8); g.lineWidth = 2.2 * scale;
  g.beginPath(); g.moveTo(mid[0] - lw * 0.95, mid[1] + 1 * scale); g.quadraticCurveTo(mid[0], mid[1] - 1.5 * scale, mid[0] + lw * 0.95, mid[1] + 1 * scale); g.stroke();
  // Nasenlöcher
  for (const sd of [-1, 1]) blob(at(sd * 0.0068, -0.0448, -0.03), 7 * scale, 4 * scale, [0.12, 0.06, 0.05], 0.7);
  // Bart-/Stoppelschatten (Männer)
  const beard = look.sex === 'w' ? 0 : (look.beard ?? 0);
  if (look.sex !== 'w') {
    const amt = beard === 0 ? 0.06 : beard === 4 ? 0.12 : beard === 1 ? 0.3 : 0.4;
    beardMask(g, at, scale, (x, y, a) => {
      g.fillStyle = toCSS(hair[0] * 0.7, hair[1] * 0.65, hair[2] * 0.62, a * amt);
      g.fillRect(x, y, 1.1 * scale, 1.1 * scale);
    }, rnd, beard === 0 ? 4000 : 22000);
  }
  // Kopfhaut: Haarfarbe am Haaransatz (lässt kurzes Haar dichter wirken)
  if ((look.hair ?? 1) >= 0) {
    const hcol = [hair[0] * 0.9, hair[1] * 0.85, hair[2] * 0.82];
    const amt = (look.hair ?? 1) === 0 ? 0.55 : 0.85;
    for (let i = 0; i < 26000; i++) {
      const u = rnd(), v = 0.55 + rnd() * 0.45;
      const x = u * W, y = (1 - v) * H;
      const m = scalpMask(u, v, P);
      if (m <= 0) continue;
      g.fillStyle = toCSS(...hcol, amt * m * (0.4 + rnd() * 0.6));
      g.fillRect(x, y, 1.5 * scale, (3 + rnd() * 4) * scale);
    }
  }
}

// Haaransatz in UV (u: 0.5 = vorne). Ergebnis 0..1
export function scalpMask(u, v, P) {
  const a = (u - 0.5) * Math.PI * 2; // Winkel, 0 = vorne
  const fa = Math.abs(a);
  // Haaransatz-Höhe (v) über dem Winkel
  let line;
  if (fa < 0.75) line = 0.735 + 0.02 * (fa / 0.75) ** 2 - 0.01;        // Stirn
  else if (fa < 1.35) line = 0.745 - 0.12 * ((fa - 0.75) / 0.6);         // Schläfe/Koteletten
  else if (fa < 1.9) line = 0.64 + 0.06 * Math.sin((fa - 1.35) / 0.55 * Math.PI); // um das Ohr
  else line = 0.6 - 0.07 * ((fa - 1.9) / (Math.PI - 1.9));               // Nacken
  return clamp((v - line) / 0.025, 0, 1);
}

function beardMask(g, at, scale, dot, rnd, n) {
  // Bartbereich: Oberlippe, Kinn, Kieferlinie, Wangen unten
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * 0.13, y = -0.03 - rnd() * 0.1;
    const ax = Math.abs(x);
    // Ausschluss: Lippen, über der Wangenlinie
    const cheekLine = -0.035 - ax * 0.25;
    if (y > cheekLine) continue;
    if (ax < 0.024 && y < -0.06 && y > -0.084) continue;
    if (ax > 0.062) continue;
    const z = -0.022 + ax * ax * 9 + (y < -0.1 ? 0.02 : 0);
    const p = at(x, y, z);
    dot(p[0], p[1], 0.6 + rnd() * 0.4);
  }
}

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
