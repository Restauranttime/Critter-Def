// Kleidung und Rüstungen (eigene Entwürfe, naturalistisch, selbst gemacht aus Faser, Fell, Pelz, Metall).
// Jedes Teil wird aus dem Körper-Abstandsfeld erzeugt: aufgeblasene Hülle, an Bereichsgrenzen zugeschnitten,
// mit Säumen/Pelzrändern (Röhren entlang der Ränder), Platten, Nieten. Haut darunter wird ausgeblendet.
// Sätze: stoff_* (Faserkleidung), fell_* (Fellrüstung), pelz_* (Pelz, warm), metall_* (Metallrüstung)
// Teile: _kopf, _brust, _haende, _beine, _fuesse. Ohne Kleidung: Lendentuch (und Brusttuch bei Frauen).
import * as THREE from 'three';
import { Shape, polygonize, decimate, clipMesh, boundaryLoops, smin } from './sdf.js';
import { B, clamp } from './skeleton.js';
import { TAG_DETAIL, TAG_FINGERS, skinAttributes } from './body.js';
import { mergeGeos, simplifySkinned } from './geo.js';

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = new THREE.Vector3();

// ---------------- Texturen (kachelbar, im Code gemalt) ----------------
function makeTex(N, fn, strength = 2.5) {
  const col = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  const c = [0, 0, 0];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const hh = fn(x, y, c); const i = y * N + x; h[i] = hh; col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'); const img = g.createImageData(N, N);
  const nv = document.createElement('canvas'); nv.width = nv.height = N;
  const ng = nv.getContext('2d'); const nimg = ng.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    img.data[i * 4] = clamp(col[i * 3], 0, 1) * 255; img.data[i * 4 + 1] = clamp(col[i * 3 + 1], 0, 1) * 255; img.data[i * 4 + 2] = clamp(col[i * 3 + 2], 0, 1) * 255; img.data[i * 4 + 3] = 255;
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N], dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    let ax = -dx * strength, ay = dy * strength, az = 1; const l = Math.hypot(ax, ay, az);
    nimg.data[i * 4] = (ax / l * 0.5 + 0.5) * 255; nimg.data[i * 4 + 1] = (ay / l * 0.5 + 0.5) * 255; nimg.data[i * 4 + 2] = (az / l * 0.5 + 0.5) * 255; nimg.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0); ng.putImageData(nimg, 0, 0);
  const map = new THREE.CanvasTexture(cv); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const nm = new THREE.CanvasTexture(nv); nm.wrapS = nm.wrapT = THREE.RepeatWrapping;
  return { map, normal: nm };
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// kachelbares Wertrauschen
function tileNoise(N, cells, seed) {
  const r = rng(seed); const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const fx = x / N * cells, fy = y / N * cells; const ix = Math.floor(fx), iy = Math.floor(fy); const tx = fx - ix, ty = fy - iy;
    const G = (a, b) => g[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (G(ix, iy) * (1 - sx) + G(ix + 1, iy) * sx) * (1 - sy) + (G(ix, iy + 1) * (1 - sx) + G(ix + 1, iy + 1) * sx) * sy;
  };
}
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  const N = 256;
  const n1 = tileNoise(N, 8, 3), n2 = tileNoise(N, 32, 5), n3 = tileNoise(N, 64, 9);
  let t;
  switch (name) {
    case 'fiber': // grob gewebte Pflanzenfaser
      t = makeTex(N, (x, y, c) => {
        const p = 8, cx = Math.floor(x / p), cy = Math.floor(y / p), u = (x % p) / p, v = (y % p) / p;
        const over = (cx + cy) % 2 === 0;
        const th = over ? Math.sin(Math.PI * v) : Math.sin(Math.PI * u);
        const fib = n3(x * 1.0, y * 3) * 0.3;
        const hh = th * 0.8 + fib;
        const k = 0.8 + 0.25 * n1(x, y) + 0.15 * th - 0.1 * n2(x, y);
        c[0] = 0.72 * k; c[1] = 0.64 * k; c[2] = 0.47 * k;
        return hh;
      }, 3); break;
    case 'linen': // feineres Tuch
      t = makeTex(N, (x, y, c) => {
        const th = 0.5 + 0.25 * Math.sin(x * Math.PI / 2) + 0.25 * Math.sin(y * Math.PI / 2);
        const k = 0.86 + 0.12 * n1(x, y) - 0.06 * n3(x, y);
        c[0] = 0.8 * k; c[1] = 0.74 * k; c[2] = 0.62 * k;
        return th * 0.5;
      }, 1.5); break;
    case 'rope': // gedrehte Schnur
      t = makeTex(N, (x, y, c) => {
        const s = Math.abs(Math.sin((x + y * 0.5) * Math.PI / 8));
        const k = 0.6 + 0.35 * s + 0.1 * n2(x, y);
        c[0] = 0.55 * k; c[1] = 0.45 * k; c[2] = 0.3 * k;
        return s;
      }, 3); break;
    case 'leather': { // Leder aus Flicken mit Nähten
      const r = rng(11); const seeds = []; for (let i = 0; i < 7; i++) seeds.push([r() * N, r() * N, 0.85 + r() * 0.3]);
      t = makeTex(N, (x, y, c) => {
        let d1 = 1e9, d2 = 1e9, tone = 1;
        for (const s of seeds) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
          const d = Math.hypot(x - s[0] - ox * N, y - s[1] - oy * N);
          if (d < d1) { d2 = d1; d1 = d; tone = s[2]; } else if (d < d2) d2 = d;
        }
        const edge = d2 - d1;
        const seam = edge < 3 ? 1 - edge / 3 : 0;
        const stitch = edge > 5 && edge < 7.5 && Math.floor((x + y) / 4) % 2 === 0 ? 1 : 0;
        const grain = n3(x, y) * 0.5 + n2(x, y) * 0.5;
        const k = tone * (0.85 + 0.25 * grain) * (1 - seam * 0.45) * (1 - smooth(8, 0, edge) * 0.15);
        c[0] = 0.46 * k; c[1] = 0.31 * k; c[2] = 0.19 * k;
        if (stitch) { c[0] = 0.62; c[1] = 0.55; c[2] = 0.42; }
        return grain * 0.35 - seam * 0.6 + stitch * 0.5;
      }, 2.5); break;
    }
    case 'fur': // dichter Pelz, Haare nach unten
      t = makeTex(N, (x, y, c) => {
        const s = n3(x * 4, y * 0.5) * 0.6 + n2(x * 2, y * 0.5) * 0.4;
        const k = 0.55 + 0.55 * s;
        const tip = n1(x, y);
        c[0] = (0.66 + 0.12 * tip) * k; c[1] = (0.58 + 0.1 * tip) * k; c[2] = (0.47 + 0.06 * tip) * k;
        return s * 1.4;
      }, 4); break;
    case 'fur2': // dunkler, gefleckter Fellbesatz
      t = makeTex(N, (x, y, c) => {
        const s = n3(x * 4, y * 0.5) * 0.6 + n2(x * 2, y * 0.5) * 0.4;
        const k = 0.45 + 0.6 * s;
        const spot = smooth(0.45, 0.7, n1(x * 1.5, y * 1.5));
        c[0] = (0.42 - spot * 0.15) * k; c[1] = (0.32 - spot * 0.12) * k; c[2] = (0.22 - spot * 0.08) * k;
        return s * 1.4;
      }, 4); break;
    case 'metal': { // gehämmertes Eisen mit Flugrost
      const r = rng(21); const H = new Float32Array(N * N);
      for (let i = 0; i < 90; i++) {
        const cx = r() * N, cy = r() * N, rad = 5 + r() * 12;
        for (let yy = Math.floor(cy - rad); yy <= cy + rad; yy++) for (let xx = Math.floor(cx - rad); xx <= cx + rad; xx++) {
          const q = Math.hypot(xx - cx, yy - cy) / rad;
          if (q < 1) H[((yy % N + N) % N) * N + ((xx % N + N) % N)] -= (1 - q * q) * 0.5;
        }
      }
      t = makeTex(N, (x, y, c) => {
        const hh = H[y * N + x];
        const rust = smooth(0.62, 0.8, n1(x, y) * 0.7 + n3(x, y) * 0.3);
        const k = 0.95 + 0.1 * n2(x, y) + hh * 0.1;
        c[0] = lerp3(0.5 * k, 0.42, rust); c[1] = lerp3(0.51 * k, 0.26, rust); c[2] = lerp3(0.52 * k, 0.16, rust);
        return hh + rust * 0.2;
      }, 1.6); break;
    }
    case 'chain': // Kettengeflecht
      t = makeTex(N, (x, y, c) => {
        const p = 8;
        let best = 0;
        for (const [ox, oy] of [[0, 0], [p / 2, p / 2], [p, 0], [0, p], [p, p], [-p / 2, p / 2], [p / 2, -p / 2]]) {
          const cx = Math.floor(x / p) * p + ox, cy = Math.floor(y / p) * p + oy;
          const d = Math.abs(Math.hypot(x - cx, (y - cy) * 1.2) - p * 0.42);
          best = Math.max(best, 1 - d / 1.4);
        }
        const k = 0.15 + 0.85 * clamp(best, 0, 1);
        const rust = smooth(0.6, 0.85, n1(x, y));
        c[0] = lerp3(0.55 * k, 0.4 * k, rust); c[1] = lerp3(0.56 * k, 0.27 * k, rust); c[2] = lerp3(0.58 * k, 0.17 * k, rust);
        return clamp(best, 0, 1);
      }, 3); break;
  }
  TEX[name] = t;
  return t;
}
function lerp3(a, b, t) { return a + (b - a) * t; }

// ---------------- Material: dreiplanar im Bindungsraum (wandert mit dem Skinning mit) ----------------
const MATDEF = {
  fiber: { tex: 'fiber', color: 0xffffff, rough: 0.95, scale: 9, nscale: 0.9 },
  linen: { tex: 'linen', color: 0xffffff, rough: 0.9, scale: 14, nscale: 0.6 },
  rope: { tex: 'rope', color: 0xffffff, rough: 0.95, scale: 18, nscale: 1 },
  wrap: { tex: 'fiber', color: 0xd8ccb0, rough: 0.95, scale: 16, nscale: 0.9 },
  straw: { tex: 'fiber', color: 0xf0e0a8, rough: 0.9, scale: 12, nscale: 1 },
  leather: { tex: 'leather', color: 0xffffff, rough: 0.72, scale: 3.2, nscale: 0.8 },
  darkleather: { tex: 'leather', color: 0x8a7a6a, rough: 0.6, scale: 3.6, nscale: 0.8 },
  fur: { tex: 'fur', color: 0xffffff, rough: 1, scale: 7, nscale: 1.2 },
  fur2: { tex: 'fur2', color: 0xffffff, rough: 1, scale: 7, nscale: 1.2 },
  metal: { tex: 'metal', color: 0xffffff, rough: 0.42, metal: 0.75, scale: 3, nscale: 0.6 },
  chain: { tex: 'chain', color: 0xffffff, rough: 0.45, metal: 0.7, scale: 22, nscale: 1 },
};
const MATS = {};
export function garmentMaterial(name) {
  if (MATS[name]) return MATS[name];
  const d = MATDEF[name];
  const T = tex(d.tex);
  const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normal, color: d.color, roughness: d.rough, metalness: d.metal || 0, side: THREE.DoubleSide });
  m.normalScale.set(d.nscale, d.nscale);
  const scale = d.scale;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.triScale = { value: scale };
    sh.vertexShader = 'varying vec3 vBP; varying vec3 vBN; varying mat3 vB2V;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      vBP = position; vBN = normal;
      #ifdef USE_SKINNING
        vB2V = normalMatrix * mat3( skinMatrix );
      #else
        vB2V = normalMatrix;
      #endif`);
    sh.fragmentShader = 'uniform float triScale; varying vec3 vBP; varying vec3 vBN; varying mat3 vB2V;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 tnb = normalize( vBN );
        vec3 tw = pow( abs( tnb ), vec3( 4.0 ) ); tw /= ( tw.x + tw.y + tw.z );
        vec2 uvX = vBP.zy * triScale, uvY = vBP.xz * triScale, uvZ = vBP.xy * triScale;
        vec4 tcol = texture2D( map, uvX ) * tw.x + texture2D( map, uvY ) * tw.y + texture2D( map, uvZ ) * tw.z;
        diffuseColor *= tcol;`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 tX = texture2D( normalMap, uvX ).xyz * 2.0 - 1.0; tX.xy *= normalScale;
          vec3 tY = texture2D( normalMap, uvY ).xyz * 2.0 - 1.0; tY.xy *= normalScale;
          vec3 tZ = texture2D( normalMap, uvZ ).xyz * 2.0 - 1.0; tZ.xy *= normalScale;
          tX = vec3( tX.xy + tnb.zy, abs( tX.z ) * tnb.x );
          tY = vec3( tY.xy + tnb.xz, abs( tY.z ) * tnb.y );
          tZ = vec3( tZ.xy + tnb.xy, abs( tZ.z ) * tnb.z );
          vec3 wn = normalize( tX.zyx * tw.x + tY.xzy * tw.y + tZ.xyz * tw.z );
          normal = normalize( vB2V * wn ) * faceDirection;
        }`);
  };
  m.customProgramCacheKey = () => 'avTri_' + name;
  MATS[name] = m;
  return m;
}

// ---------------- Koordinaten-Hilfen (Vorlagen-Meter) ----------------
function coords(av) {
  const sk = av.skelData, P = av.P, s = P.s;
  const inv = sk.inv;
  const v = new THREE.Vector3();
  // alle Eingaben in Vorlagen-Metern (Welt / s)
  const loc = (bone, x, y, z) => v.set(x * s, y * s, z * s).applyMatrix4(inv[bone]).multiplyScalar(1 / s);
  const Lt = P.hipY - P.kneeY, Ls = P.kneeY - P.ankleY;
  const hp = sk.world[B.head], hx = hp.x / s, hy0 = hp.y / s, hz = hp.z / s;
  return {
    P, s, Lt, Ls, Lu: P.upperArm, Lf: P.forearm, hz,
    // Arm-Koordinate: Strecke ab Schultergelenk entlang des Arms (−1 = nicht am Arm)
    arm(x, y, z) {
      const sd = x < 0 ? 'L' : 'R';
      const a = loc(B['upperArm' + sd], x, y, z); const a1 = -a.y, r1 = Math.hypot(a.x, a.z);
      if (a1 < -0.02 || r1 > 0.11) return -1;
      if (a1 < P.upperArm) return a1;
      const f = loc(B['forearm' + sd], x, y, z); const a2 = -f.y;
      if (a2 < P.forearm) return P.upperArm + Math.max(0, a2);
      return P.upperArm + P.forearm + -loc(B['hand' + sd], x, y, z).y;
    },
    // Bein-Koordinate: Strecke ab Hüftgelenk (−1 = nicht am Bein)
    leg(x, y, z) {
      const sd = x < 0 ? 'L' : 'R';
      if (y > P.hipY + 0.02) return -1;
      const t = loc(B['thigh' + sd], x, y, z); const a1 = -t.y, r1 = Math.hypot(t.x, t.z);
      if (r1 > 0.16) return -1;
      if (a1 < Lt) return Math.max(0, a1);
      const sh = loc(B['shin' + sd], x, y, z); const a2 = -sh.y;
      if (a2 < Ls) return Lt + Math.max(0, a2);
      return Lt + Ls + (P.ankleY - y);
    },
    local: (bone, x, y, z) => loc(bone, x, y, z).clone(),
    // Winkel um die Kopfachse (0 = vorn, π = hinten) und Höhe relativ zum Kopfgelenk
    headA(x, y, z) { return Math.atan2(x - hx, -(z - hz - 0.01)); },
    headY(y) { return y - hy0; },
    headR(x, z) { return Math.hypot((x - hx) / 0.09, (z - hz - 0.005) / 0.115); },
  };
}

function curl(x, y, z) { return Math.sin(x * 190 + Math.sin(y * 150) * 2) * Math.sin(y * 170 + Math.sin(z * 160) * 2) * Math.sin(z * 180 + Math.sin(x * 140) * 2); }

// ---------------- Teile (Entwürfe) ----------------
// Schicht: { mat, off, k, tag, region(x,y,z) <0 = innen (Vorlagen-Meter, Welt-Bindung), box, h, tri, mirror, lumpy,
//            extra(x,y,z,d) → d, rim: {r, mat, lumpy}, studs: {gap, inset, r}, skirt, hide }
function defs(C) {
  const P = C.P, w = P.w;
  const hipY = P.hipY, chestY = P.chestY, Lt = C.Lt, Ls = C.Ls, Lu = C.Lu, Lf = C.Lf;
  const BOX = {
    chest: [[-0.64, hipY - 0.42, -0.27], [0.64, 1.64, 0.27]],
    legs: [[-0.32, -0.04, -0.26], [0.32, hipY + 0.22, 0.26]],
    feet: [[0.0, -0.035, -0.29], [0.26, 0.52, 0.18]],
    hands: [[0.34, 0.58, -0.15], [0.8, 1.16, 0.13]],
    head: [[-0.24, 1.42, -0.25], [0.24, 1.95, 0.25]],
  };
  const neckline = (x, y, z, depth = 0.03, back = 0) => y - (1.462 - depth * smooth(0.0, -0.09, z) - back * smooth(0, 0.09, z) - 0.01 * Math.abs(x) / 0.07);
  const armCut = (x, y, z, len) => { const a = C.arm(x, y, z); return a < 0 ? -1 : a - len; };
  const legCut = (x, y, z, len) => { const a = C.leg(x, y, z); return a < 0 ? -1 : a - len; };
  const notArm = (x, y, z) => (C.arm(x, y, z) > 0.03 ? 1 : -1);
  const notLeg = (x, y, z) => (C.leg(x, y, z) > 0.0 ? 1 : -1);
  const headLine = (x, y, z, front, ears, back) => {
    // Rand einer Kopfbedeckung: über der Stirn, an den Seiten über/unter den Ohren
    const a = Math.abs(C.headA(x, y, z)), hy = C.headY(y);
    const line = a < 0.9 ? front + 0.006 * a : a < 2.0 ? lerp3(front, ears, smooth(0.9, 1.5, a)) : lerp3(ears, back, smooth(2.0, 2.8, a));
    return line - hy;
  };
  const skirtCone = (top, bot, rTop, rBot) => (x, y, z, d) => {
    if (y > top + 0.05 || y < bot - 0.05) return d;
    const t = clamp((top - y) / (top - bot), 0, 1);
    const r = lerp3(rTop, rBot, t);
    const q = Math.hypot(x / 1.18, (z - 0.012) / 0.95) - r;
    const cap = Math.max(q, Math.max(bot - y, y - top));
    return smin(d, cap, 0.04);
  };
  const lumpy = (amp, f = 1) => (x, y, z, d) => d - amp * (0.5 + 0.5 * curl(x * f, y * f, z * f));
  const join = (...fs) => (x, y, z, d) => { for (const f of fs) d = f(x, y, z, d); return d; };
  const M = (a, ...b) => Math.max(a, ...b);
  // Linien (Gürtel, Schnüre): Halbraum, an dessen Rand eine Röhre entsteht
  const belt = (y0) => (x, y, z) => M(y - y0, Math.abs(x) - 0.3);
  const legLine = (len) => (x, y, z) => { const a = C.leg(x, y, z); return a < 0 ? 0.2 : len - a; };

  const D = {};
  // ===== Unterwäsche =====
  D.unter_lenden = {
    slot: 'legs', layers: [{
      mat: 'linen', off: 0.006, k: 1.6, tag: TAG_DETAIL, box: BOX.legs, h: 0.012, tri: 520, hide: true,
      region: (x, y, z) => M(y - (hipY + 0.045), legCut(x, y, z, 0.07 + 0.03 * smooth(0, -0.06, z)), (hipY - 0.2) - y),
      extra: (x, y, z, d) => { // Vorder- und Rücklappen
        const fx = Math.max(0, Math.abs(x) - 0.07), fy = Math.max(0, Math.abs(y - (hipY - 0.12)) - 0.12);
        const f1 = Math.hypot(fx, fy, Math.max(0, Math.abs(z + 0.105) - 0.003)) - 0.004;
        const f2 = Math.hypot(fx, fy * 0.8, Math.max(0, Math.abs(z - 0.13) - 0.003)) - 0.004;
        return smin(d, Math.min(f1, f2), 0.03);
      },
      rim: { r: 0.004, mat: 'linen' }, skirt: true,
    }, {
      mat: 'rope', off: 0.008, k: 1.8, tag: TAG_DETAIL, box: BOX.legs, h: 0.01, line: { r: 0.006 },
      region: belt(hipY + 0.035),
    }],
  };
  D.unter_brust = {
    slot: 'chest', layers: [{
      mat: 'linen', off: 0.006, k: 3, tag: TAG_DETAIL, box: BOX.chest, h: 0.012, tri: 420, hide: true,
      region: (x, y, z) => M(Math.abs(y - (chestY - 0.01)) - 0.07, notArm(x, y, z)),
      rim: { r: 0.004, mat: 'linen' },
    }],
  };
  // ===== Stoff (Faser) =====
  // Strohhut aus geflochtener Faser mit breiter, leicht hängender Krempe und Schnurband
  const brimH = (q) => 0.092 - 0.032 * smooth(1.25, 2.05, q);
  D.stoff_kopf = {
    slot: 'head', hair: 1, layers: [{
      mat: 'straw', off: 0.014, k: 3, tag: TAG_DETAIL, box: BOX.head, h: 0.0075, tri: 640,
      region: (x, y, z) => { const q = C.headR(x, z), hy = C.headY(y); return Math.min(0.088 - hy, M(Math.abs(hy - brimH(q)) - 0.012, 1.2 - q)); },
      extra: (x, y, z, d) => {
        const q = C.headR(x, z), hy = C.headY(y);
        const brim = Math.max((q - 2.05) * 0.1, Math.abs(hy - brimH(q)) - 0.0035);
        return smin(d, brim, 0.012);
      },
      rim: { r: 0.0045, mat: 'straw' },
    }, {
      mat: 'rope', off: 0.016, k: 3, tag: TAG_DETAIL, box: BOX.head, h: 0.007, line: { r: 0.0055 },
      region: (x, y, z) => C.headY(y) - 0.1,
    }],
  };
  D.stoff_brust = {
    slot: 'chest', layers: [{
      mat: 'fiber', off: 0.011, k: 2.4, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.chest, h: 0.018, tri: 1000, hide: true, skirt: true,
      region: (x, y, z) => M(neckline(x, y, z, 0.05), armCut(x, y, z, 0.15), (hipY - 0.13) - y),
      extra: skirtCone(hipY + 0.06, hipY - 0.14, w ? 0.17 : 0.16, w ? 0.2 : 0.185),
      rim: { r: 0.006, mat: 'fiber' },
    }, {
      mat: 'rope', off: 0.014, k: 2.6, tag: TAG_DETAIL, box: BOX.chest, h: 0.01, line: { r: 0.0065 },
      region: belt(hipY + 0.11),
    }],
  };
  D.stoff_haende = {
    slot: 'hands', layers: [{
      mat: 'wrap', tight: true, hide: true,
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; const hd = a - Lu - Lf; return M(-(hd + 0.09), hd - 0.085); },
      rim: { r: 0.003, mat: 'wrap' },
    }],
  };
  D.stoff_beine = {
    slot: 'legs', layers: [{
      mat: 'fiber', off: 0.012, k: 2.4, tag: TAG_DETAIL, box: BOX.legs, h: 0.017, tri: 900, hide: true,
      region: (x, y, z) => M(y - (hipY + 0.07), legCut(x, y, z, Lt + Ls * 0.62)),
      rim: { r: 0.006, mat: 'fiber' },
    }, {
      mat: 'rope', off: 0.013, k: 2.4, tag: TAG_DETAIL, box: BOX.legs, h: 0.01, line: { r: 0.006 },
      region: belt(hipY + 0.055),
    }],
  };
  D.stoff_fuesse = {
    slot: 'feet', layers: [{
      mat: 'wrap', off: 0.004, k: 1.2, tag: TAG_DETAIL, box: BOX.feet, h: 0.007, tri: 300, mirror: true, hide: true,
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; const ft = C.local(B.footR, Math.abs(x), y, z); return M(Lt + Ls - 0.12 - a, -ft.z - 0.135); },
      rim: { r: 0.004, mat: 'wrap' },
    }, {
      mat: 'darkleather', off: 0.003, k: 1, tag: 0, box: BOX.feet, h: 0.006, tri: 160, mirror: true,
      region: (x, y, z) => y - 0.012,
      extra: (x, y, z, d) => d - 0.004,
    }],
  };
  // ===== Fell (Leder + Fellbesatz) =====
  D.fell_kopf = {
    slot: 'head', hair: 1, layers: [{
      mat: 'leather', off: 0.008, k: 2.5, tag: TAG_DETAIL, box: BOX.head, h: 0.007, tri: 600,
      region: (x, y, z) => { const a = Math.abs(C.headA(x, y, z)); const flap = smooth(1.15, 1.45, a) * (1 - smooth(1.9, 2.2, a)); return headLine(x, y, z, 0.082, 0.02 - flap * 0.085, -0.02); },
      rim: { r: 0.011, mat: 'fur2', lumpy: 0.5 },
    }],
  };
  D.fell_brust = {
    slot: 'chest', layers: [{
      mat: 'leather', off: 0.013, k: 2.4, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.chest, h: 0.018, tri: 1100, hide: true, skirt: true,
      region: (x, y, z) => M(neckline(x, y, z, 0.035), armCut(x, y, z, Lu + 0.04), (hipY - 0.17) - y),
      extra: skirtCone(hipY + 0.05, hipY - 0.18, w ? 0.175 : 0.165, w ? 0.205 : 0.19),
      rim: { r: 0.006, mat: 'darkleather' },
    }, {
      mat: 'fur2', off: 0.032, k: 3, tag: TAG_DETAIL, box: BOX.chest, h: 0.013, tri: 700, lumpy: 0.008,
      region: (x, y, z) => M(1.33 - y - 0.06 * smooth(0, 0.1, z), armCut(x, y, z, 0.09), Math.abs(x) - 0.3),
      rim: { r: 0.012, mat: 'fur2', lumpy: 0.6 },
    }, {
      mat: 'darkleather', off: 0.016, k: 2.6, tag: TAG_DETAIL, box: BOX.chest, h: 0.01, line: { r: 0.0055, flat: 3.4 },
      region: belt(hipY + 0.1),
    }],
  };
  D.fell_haende = {
    slot: 'hands', layers: [{
      mat: 'leather', tight: true, hide: true,
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; return Lu + Lf - 0.07 - a; },
    }, {
      mat: 'fur2', off: 0.013, k: 1.5, tag: TAG_DETAIL, box: BOX.hands, h: 0.006, tri: 220, mirror: true, lumpy: 0.004,
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; return Math.abs(a - (Lu + Lf - 0.055)) - 0.022; },
      rim: { r: 0.008, mat: 'fur2', lumpy: 0.5 },
    }],
  };
  D.fell_beine = {
    slot: 'legs', layers: [{
      mat: 'leather', off: 0.01, k: 2.2, tag: TAG_DETAIL, box: BOX.legs, h: 0.017, tri: 900, hide: true,
      region: (x, y, z) => M(y - (hipY + 0.08), legCut(x, y, z, Lt + Ls - 0.05)),
      rim: { r: 0.005, mat: 'darkleather' },
    }, {
      mat: 'darkleather', off: 0.017, k: 2.2, tag: TAG_DETAIL, box: BOX.legs, h: 0.01, tri: 260,
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return M(Math.abs(a - Lt) - 0.075, z + 0.0); },
      rim: { r: 0.004, mat: 'rope' },
    }],
  };
  D.fell_fuesse = {
    slot: 'feet', layers: [{
      mat: 'leather', off: 0.007, k: 1.4, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.feet, h: 0.007, tri: 520, mirror: true, hide: true,
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return Lt + Ls - 0.22 - a; },
    }, {
      mat: 'fur2', off: 0.02, k: 1.5, tag: TAG_DETAIL, box: BOX.feet, h: 0.008, tri: 220, mirror: true, lumpy: 0.006,
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return Math.abs(a - (Lt + Ls - 0.205)) - 0.03; },
      rim: { r: 0.01, mat: 'fur2', lumpy: 0.6 },
    }, {
      mat: 'rope', off: 0.009, k: 1.4, tag: TAG_DETAIL, box: BOX.feet, h: 0.006, mirror: true, line: { r: 0.0042 },
      region: legLine(Lt + Ls - 0.15),
    }, {
      mat: 'rope', off: 0.009, k: 1.4, tag: TAG_DETAIL, box: BOX.feet, h: 0.006, mirror: true, line: { r: 0.0042 },
      region: legLine(Lt + Ls - 0.21),
    }],
  };
  // ===== Pelz (dick, warm) =====
  D.pelz_kopf = {
    slot: 'head', hair: 1, layers: [{
      mat: 'fur', off: 0.022, k: 3, tag: TAG_DETAIL, box: BOX.head, h: 0.008, tri: 800, lumpy: 0.007,
      region: (x, y, z) => { const a = Math.abs(C.headA(x, y, z)); const flap = smooth(1.1, 1.4, a) * (1 - smooth(1.95, 2.3, a)); return headLine(x, y, z, 0.075, 0.015 - flap * 0.095, -0.03); },
      rim: { r: 0.016, mat: 'fur', lumpy: 0.7 },
    }],
  };
  D.pelz_brust = {
    slot: 'chest', layers: [{
      mat: 'fur', off: 0.028, k: 3.2, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.chest, h: 0.018, tri: 1200, hide: true, skirt: true, lumpy: 0.007,
      region: (x, y, z) => M(neckline(x, y, z, 0.02, -0.01), armCut(x, y, z, Lu + Lf - 0.04), (hipY - 0.2) - y),
      extra: skirtCone(hipY + 0.06, hipY - 0.21, w ? 0.19 : 0.18, w ? 0.225 : 0.215),
      rim: { r: 0.02, mat: 'fur', lumpy: 0.7 },
    }, {
      mat: 'darkleather', off: 0.036, k: 3.2, tag: TAG_DETAIL, box: BOX.chest, h: 0.012, line: { r: 0.006, flat: 3.6 },
      region: belt(hipY + 0.1),
    }],
  };
  D.pelz_haende = {
    slot: 'hands', layers: [{
      mat: 'fur', off: 0.012, k: 2.5, tag: TAG_DETAIL, box: BOX.hands, h: 0.006, tri: 520, mirror: true, hide: true, lumpy: 0.004,
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; return Lu + Lf - 0.08 - a; },
      rim: { r: 0.014, mat: 'fur', lumpy: 0.7 },
    }],
  };
  D.pelz_beine = {
    slot: 'legs', layers: [{
      mat: 'fur', off: 0.02, k: 2.6, tag: TAG_DETAIL, box: BOX.legs, h: 0.017, tri: 1000, hide: true, lumpy: 0.006,
      region: (x, y, z) => M(y - (hipY + 0.08), legCut(x, y, z, Lt + Ls - 0.08)),
      rim: { r: 0.012, mat: 'fur', lumpy: 0.6 },
    }],
  };
  D.pelz_fuesse = {
    slot: 'feet', layers: [{
      mat: 'fur', off: 0.017, k: 2, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.feet, h: 0.008, tri: 600, mirror: true, hide: true, lumpy: 0.005,
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return Lt + Ls - 0.3 - a; },
      rim: { r: 0.015, mat: 'fur', lumpy: 0.7 },
    }, {
      mat: 'darkleather', off: 0.012, k: 1.4, tag: 0, box: BOX.feet, h: 0.007, tri: 160, mirror: true,
      region: (x, y, z) => y - 0.022,
      extra: (x, y, z, d) => d - 0.008,
    }, {
      mat: 'rope', off: 0.021, k: 2, tag: TAG_DETAIL, box: BOX.feet, h: 0.007, mirror: true, line: { r: 0.005 },
      region: legLine(Lt + Ls - 0.16),
    }, {
      mat: 'rope', off: 0.021, k: 2, tag: TAG_DETAIL, box: BOX.feet, h: 0.007, mirror: true, line: { r: 0.005 },
      region: legLine(Lt + Ls - 0.24),
    }],
  };
  // ===== Metall (Eisen, genietet, Kettengeflecht) =====
  D.metall_kopf = {
    slot: 'head', hair: 1, layers: [{
      mat: 'metal', off: 0.019, k: 4, tag: TAG_DETAIL, box: BOX.head, h: 0.0109, tri: 700,
      region: (x, y, z) => headLine(x, y, z, 0.08, 0.035, 0.0),
      extra: (x, y, z, d) => d - Math.max(0, 0.007 - Math.abs(x) * 0.5) * smooth(0.07, 0.13, C.headY(y)), // Grat über den Scheitel
      rim: { r: 0.006, mat: 'metal' }, studs: { gap: 0.035, inset: 0.014, r: 0.0042 },
    }, {
      mat: 'metal', off: 0.017, k: 3, tag: TAG_DETAIL, box: BOX.head, h: 0.0094, tri: 260, // Wangenschutz
      region: (x, y, z) => { const a = Math.abs(C.headA(x, y, z)), hy = C.headY(y); return M(0.62 - a, a - 1.45, hy - 0.05, -0.035 - hy); },
      rim: { r: 0.004, mat: 'metal' }, studs: { gap: 0.04, inset: 0.01, r: 0.0035 },
    }, {
      mat: 'chain', off: 0.012, k: 2.5, tag: TAG_DETAIL, box: BOX.head, h: 0.008, tri: 360, // Kettenbehang im Nacken
      region: (x, y, z) => { const a = Math.abs(C.headA(x, y, z)), hy = C.headY(y); return M(1.45 - a, hy - 0.01, -0.13 - hy, C.headR(x, z) - 1.45); },
      rim: { r: 0.003, mat: 'chain' },
    }],
  };
  D.metall_brust = {
    slot: 'chest', layers: [{
      mat: 'chain', off: 0.009, k: 2.2, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.chest, h: 0.018, tri: 1000, hide: true, skirt: true,
      region: (x, y, z) => M(neckline(x, y, z, 0.03), armCut(x, y, z, 0.2), (hipY - 0.15) - y),
      extra: skirtCone(hipY + 0.05, hipY - 0.16, w ? 0.17 : 0.16, w ? 0.2 : 0.185),
      rim: { r: 0.004, mat: 'chain' },
    }, {
      mat: 'metal', off: 0.034, k: 4.5, tag: TAG_DETAIL, box: BOX.chest, h: 0.0188, tri: 700, // Brust- und Rückenplatte
      region: (x, y, z) => M(y - 1.43 + 0.03 * smooth(0, 0.05, -z), (hipY + 0.06) - y, Math.abs(x) - 0.165 + 0.04 * smooth(1.3, 1.43, y), armCut(x, y, z, -0.01), Math.abs(z) < 0.015 && Math.abs(x) > 0.12 ? 1 : -1),
      rim: { r: 0.006, mat: 'metal' }, studs: { gap: 0.05, inset: 0.015, r: 0.0045 },
    }, {
      mat: 'metal', off: 0.048, k: 3, tag: TAG_DETAIL, box: BOX.chest, h: 0.0174, tri: 360, // Schulterplatten
      region: (x, y, z) => { const a = C.arm(x, y, z); return M(a < 0 ? 1 : a - 0.13, 1.39 - y, 0.13 - Math.abs(x)); },
      rim: { r: 0.006, mat: 'metal' }, studs: { gap: 0.05, inset: 0.014, r: 0.0045 },
    }, {
      mat: 'darkleather', off: 0.034, k: 3, tag: TAG_DETAIL, box: BOX.chest, h: 0.01, line: { r: 0.006, flat: 3.6 },
      region: belt(hipY + 0.085),
    }],
  };
  D.metall_haende = {
    slot: 'hands', layers: [{
      mat: 'darkleather', tight: true, hide: true,
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; return Lu + Lf - 0.05 - a; },
    }, {
      mat: 'metal', off: 0.014, k: 2, tag: TAG_DETAIL, box: BOX.hands, h: 0.0087, tri: 260, mirror: true, // Stulpe
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; return Math.abs(a - (Lu + Lf - 0.065)) - 0.055; },
      rim: { r: 0.004, mat: 'metal' }, studs: { gap: 0.03, inset: 0.008, r: 0.003 },
    }, {
      mat: 'metal', off: 0.008, k: 1.5, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.hands, h: 0.0072, tri: 160, mirror: true, // Handrücken
      region: (x, y, z) => { const a = C.arm(x, y, z); if (a < 0) return 1; const sd = x < 0 ? 'L' : 'R'; const hl = C.local(B['hand' + sd], x, y, z); const hd = a - Lu - Lf; return M(0.012 - hd, hd - 0.085, -hl.x * (x < 0 ? -1 : 1) + 0.004); },
      rim: { r: 0.003, mat: 'metal' },
    }],
  };
  D.metall_beine = {
    slot: 'legs', layers: [{
      mat: 'chain', off: 0.008, k: 2, tag: TAG_DETAIL, box: BOX.legs, h: 0.017, tri: 900, hide: true,
      region: (x, y, z) => M(y - (hipY + 0.07), legCut(x, y, z, Lt + Ls - 0.06)),
      rim: { r: 0.004, mat: 'chain' },
    }, {
      mat: 'metal', off: 0.026, k: 3, tag: TAG_DETAIL, box: BOX.legs, h: 0.0174, tri: 420, // Oberschenkelplatten
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return M(0.08 - a, a - (Lt - 0.06), z + 0.01); },
      rim: { r: 0.005, mat: 'metal' }, studs: { gap: 0.05, inset: 0.012, r: 0.004 },
    }, {
      mat: 'metal', off: 0.03, k: 2.5, tag: TAG_DETAIL, box: BOX.legs, h: 0.0145, tri: 240, // Kniekacheln
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return M(Math.abs(a - Lt) - 0.06, z + 0.0); },
      rim: { r: 0.005, mat: 'metal' }, studs: { gap: 0.04, inset: 0.01, r: 0.004 },
    }],
  };
  D.metall_fuesse = {
    slot: 'feet', layers: [{
      mat: 'darkleather', off: 0.007, k: 1.4, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.feet, h: 0.007, tri: 480, mirror: true, hide: true,
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return Lt + Ls - 0.18 - a; },
    }, {
      mat: 'metal', off: 0.02, k: 2, tag: TAG_DETAIL, box: BOX.feet, h: 0.0101, tri: 300, mirror: true, // Beinschiene
      region: (x, y, z) => { const a = C.leg(x, y, z); if (a < 0) return 1; return M(Math.abs(a - (Lt + Ls * 0.62)) - Ls * 0.3, z - 0.012); },
      rim: { r: 0.005, mat: 'metal' }, studs: { gap: 0.04, inset: 0.01, r: 0.0038 },
    }, {
      mat: 'metal', off: 0.012, k: 1.5, tag: TAG_DETAIL | TAG_FINGERS, box: BOX.feet, h: 0.0087, tri: 200, mirror: true, // Zehenkappe
      region: (x, y, z) => { const ft = C.local(B.footR, Math.abs(x), y, z); return M(ft.z + 0.11, 0.01 - y); },
      rim: { r: 0.004, mat: 'metal' },
    }],
  };
  return D;
}

// ---------------- Erzeugung einer Schicht ----------------
export let DEBUG = null;
export function setArmorDebug(v) { DEBUG = v; }
function buildLayer(av, L, C) {
  if (L.tight) return null; // hauteng: Körpernetz mit anderem Material (siehe Wardrobe._tight)
  const P = av.P, s = P.s, skel = av.skelData;
  const S = new Shape();
  for (const p of av.shape.prims) S.add(p);
  S.tagMask = L.tag || 0; S.kMul = L.k || 1; S.offset = (L.off || 0) * s;
  const extra = L.extra, lumpAmp = L.lumpy || 0;
  const field = (x, y, z) => {
    let d = S.eval(x, y, z);
    if (extra) d = extra(x / s, y / s, z / s, d / s) * s;
    if (lumpAmp) d -= lumpAmp * s * (0.5 + 0.5 * curl(x / s, y / s, z / s));
    return d;
  };
  const region = (x, y, z) => L.region(x / s, y / s, z / s);
  const hh = (L.h || 0.014) * s, margin = 2.5 * hh;
  // Bereich schon beim Abtasten berücksichtigen: weit außerhalb nichts berechnen (Blöcke fallen weg)
  const line = L.line;
  const fieldR = (x, y, z) => {
    const rg = region(x, y, z) * s;
    const r = (line ? Math.abs(rg) : rg) - margin;
    if (r > 0.05 * s) return r;
    return Math.max(field(x, y, z), r);
  };
  const box = L.box;
  let m = polygonize(fieldR, { min: box[0].map((v) => v * s), max: box[1].map((v) => v * s), h: hh });
  if (!m.idx.length) return null;
  let c = clipMesh(m.pos, m.idx, region);
  c = dropSmall(c, line ? 4 : 24);
  if (!c.idx.length) return null;
  if (!line) c = decimate(c.pos, c.idx, Math.round((L.tri || 600) * 0.6), {});
  if (DEBUG) DEBUG.push([L.mat, c.idx.length / 3]);
  // Säume / Ränder entlang der Schnittkanten
  const extraParts = [];
  if (L.rim || L.studs || line) {
    const loops = boundaryLoops(c.idx, c.pos.length / 3);
    for (const loop of loops) {
      if (loop.length < 6) continue;
      const pts = loop.map((v) => new THREE.Vector3(c.pos[v * 3], c.pos[v * 3 + 1], c.pos[v * 3 + 2]));
      let per = 0; for (let i = 0; i < pts.length; i++) per += pts[i].distanceTo(pts[(i + 1) % pts.length]);
      if (per < 0.09 * s) continue;
      if (line) { let e = 0; for (const p of pts) e += Math.abs(region(p.x, p.y, p.z)); if (e / pts.length > 0.004) continue; }
      // glätten
      for (let it = 0; it < 2; it++) { const q = pts.map((p) => p.clone()); for (let i = 0; i < pts.length; i++) pts[i].copy(q[(i - 1 + q.length) % q.length]).add(q[(i + 1) % q.length]).multiplyScalar(0.25).addScaledVector(q[i], 0.5); }
      if (line) extraParts.push(tube(pts, field, line.r * s, 0, s, L.mat, line.flat || 1));
      if (L.rim) extraParts.push(tube(pts, field, L.rim.r * s, L.rim.lumpy || 0, s, L.rim.mat || L.mat));
      if (L.studs) extraParts.push(studs(pts, field, region, L.studs, s));
    }
  }
  const out = [];
  const custom = L.skirt ? skirtWeights(av) : null;
  const mk = (mesh, mat) => {
    const g = garmentGeometry(mesh, field, av, custom);
    out.push({ mat, geo: g });
  };
  if (!line) mk(c, L.mat);
  for (const e of extraParts) if (e && e.mesh.idx.length) mk(e.mesh, e.mat);
  if (L.mirror) for (const o of out.slice()) out.push({ mat: o.mat, geo: mirrorGeo(o.geo, av) });
  return out;
}

// Rock-/Saumgewichte: unterhalb der Hüfte zwischen Becken und Oberschenkeln mischen, damit der Saum nicht zerreißt
function skirtWeights(av) {
  const P = av.P, s = P.s;
  return (x, y, z, oi, ow) => {
    const yy = y / s;
    if (yy > P.hipY + 0.04) return false;
    const t = 0.5 * smooth(P.hipY + 0.04, P.hipY - 0.18, yy);
    const xr = clamp(0.5 + x / s / 0.16, 0, 1);
    oi[0] = B.hips; ow[0] = 1 - t; oi[1] = B.thighR; ow[1] = t * xr; oi[2] = B.thighL; ow[2] = t * (1 - xr); oi[3] = B.spine; ow[3] = 0;
    return true;
  };
}

// kleine abgetrennte Inseln (Schnittreste) entfernen
function dropSmall(m, minTris) {
  const nv = m.pos.length / 3, I = m.idx, nf = I.length / 3;
  const par = new Int32Array(nv); for (let i = 0; i < nv; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let f = 0; f < nf; f++) { const a = find(I[f * 3]), b = find(I[f * 3 + 1]), c = find(I[f * 3 + 2]); par[b] = a; par[find(c)] = a; }
  const cnt = new Map();
  for (let f = 0; f < nf; f++) { const r = find(I[f * 3]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  let maxC = 0; for (const v of cnt.values()) maxC = Math.max(maxC, v);
  const lim = Math.min(minTris, maxC);
  const out = [];
  for (let f = 0; f < nf; f++) if (cnt.get(find(I[f * 3])) >= lim) out.push(I[f * 3], I[f * 3 + 1], I[f * 3 + 2]);
  return { pos: m.pos, idx: out };
}

function garmentGeometry(mesh, field, av, custom = null) {
  const P = av.P, skel = av.skelData;
  const g = new THREE.BufferGeometry();
  const pos = mesh.pos instanceof Float32Array ? mesh.pos : new Float32Array(mesh.pos);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  let nrm = mesh.nrm;
  if (!nrm) {
    nrm = new Float32Array(pos.length);
    const e = 0.0007;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      nrm[i] = gx / l; nrm[i + 1] = gy / l; nrm[i + 2] = gz / l;
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const { si, sw } = skinAttributes(pos, av.shape, skel, P, custom);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(mesh.idx instanceof Uint32Array ? mesh.idx : new Uint32Array(mesh.idx), 1));
  return g;
}

// An x = 0 spiegeln: Positionen/Normalen spiegeln, Knochen L↔R tauschen
const SWAP = (() => {
  const m = new Uint16Array(64);
  for (let i = 0; i < 64; i++) m[i] = i;
  for (const [n, i] of Object.entries(B)) {
    if (n.endsWith('L')) { const r = B[n.slice(0, -1) + 'R']; if (r !== undefined) { m[i] = r; m[r] = i; } }
  }
  return m;
})();
function mirrorGeo(g) {
  const o = new THREE.BufferGeometry();
  const p = Float32Array.from(g.attributes.position.array), n = Float32Array.from(g.attributes.normal.array);
  for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; n[i] = -n[i]; }
  const si = Uint16Array.from(g.attributes.skinIndex.array); for (let i = 0; i < si.length; i++) si[i] = SWAP[si[i]];
  o.setAttribute('position', new THREE.BufferAttribute(p, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  o.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  o.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(g.attributes.skinWeight.array), 4));
  const idx = Uint32Array.from(g.index.array); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  o.setIndex(new THREE.BufferAttribute(idx, 1));
  return o;
}

// Röhre entlang einer geschlossenen Randlinie (Saum, Pelzrand, gerollte Plattenkante)
function tube(pts, field, r, lumpy, s, mat, flat = 1) {
  const n = pts.length;
  // auf etwa gleichmäßige Abstände bringen
  let len = 0; for (let i = 0; i < n; i++) len += pts[i].distanceTo(pts[(i + 1) % n]);
  const seg = Math.max(8, Math.min(48, Math.round(len / (Math.max(0.04, r * 6 / s) * s))));
  const res = [];
  let acc = 0, j = 0;
  const step = len / seg;
  for (let k = 0; k < seg; k++) {
    const target = k * step;
    while (acc + pts[j % n].distanceTo(pts[(j + 1) % n]) < target && j < n * 2) { acc += pts[j % n].distanceTo(pts[(j + 1) % n]); j++; }
    const a = pts[j % n], b = pts[(j + 1) % n];
    const t = clamp((target - acc) / (a.distanceTo(b) || 1), 0, 1);
    res.push(a.clone().lerp(b, t));
  }
  const R = lumpy ? 5 : flat > 1 ? 6 : 4;
  const pos = [], idx = [], nrm = [];
  const g = new THREE.Vector3(), tg = new THREE.Vector3(), bn = new THREE.Vector3();
  const e = 0.0007;
  for (let k = 0; k < seg; k++) {
    const p = res[k];
    g.set(field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z), field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z), field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e)).normalize();
    tg.subVectors(res[(k + 1) % seg], res[(k - 1 + seg) % seg]).normalize();
    bn.crossVectors(tg, g).normalize();
    const nn = new THREE.Vector3().crossVectors(bn, tg).normalize();
    for (let q = 0; q < R; q++) {
      const a = q / R * Math.PI * 2;
      const rr = r * (1 + (lumpy ? lumpy * (0.5 * Math.sin(k * 2.7 + q * 1.3) + 0.5 * Math.sin(k * 1.1 + q * 2.9 + 1)) : 0));
      const d = nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(bn, Math.sin(a) * flat);
      const dn = nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(bn, Math.sin(a) / flat).normalize();
      const c = p.clone().addScaledVector(nn, r * 0.35);
      pos.push(c.x + d.x * rr, c.y + d.y * rr, c.z + d.z * rr);
      nrm.push(dn.x, dn.y, dn.z);
    }
  }
  for (let k = 0; k < seg; k++) for (let q = 0; q < R; q++) {
    const a = k * R + q, b = k * R + (q + 1) % R, c = ((k + 1) % seg) * R + q, d = ((k + 1) % seg) * R + (q + 1) % R;
    idx.push(a, c, b, b, c, d);
  }
  return { mat, mesh: { pos: new Float32Array(pos), idx: new Uint32Array(idx), nrm: new Float32Array(nrm) } };
}

// Nieten (kleine Halbkugeln) entlang der Kante, etwas nach innen versetzt
function studs(pts, field, region, st, s) {
  const n = pts.length;
  let len = 0; for (let i = 0; i < n; i++) len += pts[i].distanceTo(pts[(i + 1) % n]);
  const cnt = Math.floor(len / (st.gap * s));
  if (cnt < 2) return null;
  const pos = [], idx = [], nrm = [];
  const e = 0.0007, g = new THREE.Vector3(), tg = new THREE.Vector3(), bn = new THREE.Vector3();
  let acc = 0, j = 0;
  for (let k = 0; k < cnt; k++) {
    const target = (k + 0.5) * len / cnt;
    while (acc + pts[j % n].distanceTo(pts[(j + 1) % n]) < target && j < n * 2) { acc += pts[j % n].distanceTo(pts[(j + 1) % n]); j++; }
    const a = pts[j % n], b = pts[(j + 1) % n];
    const p = a.clone().lerp(b, clamp((target - acc) / (a.distanceTo(b) || 1), 0, 1));
    g.set(field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z), field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z), field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e)).normalize();
    tg.subVectors(b, a).normalize(); bn.crossVectors(tg, g).normalize();
    // nach innen = zur Seite, auf der die Fläche liegt
    const c1 = p.clone().addScaledVector(bn, -st.inset * s), c2 = p.clone().addScaledVector(bn, st.inset * s);
    const c = region(c1.x, c1.y, c1.z) < region(c2.x, c2.y, c2.z) ? c1 : c2;
    const fd = field(c.x, c.y, c.z); c.addScaledVector(g, -fd);
    const base = pos.length / 3;
    const r = st.r * s;
    const u = new THREE.Vector3().crossVectors(g, tg).normalize();
    pos.push(c.x + g.x * r * 0.9, c.y + g.y * r * 0.9, c.z + g.z * r * 0.9); nrm.push(g.x, g.y, g.z);
    for (let q = 0; q < 6; q++) {
      const ang = q / 6 * Math.PI * 2;
      const d = tg.clone().multiplyScalar(Math.cos(ang)).addScaledVector(u, Math.sin(ang));
      pos.push(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r);
      const nn = d.clone().add(g).normalize(); nrm.push(nn.x, nn.y, nn.z);
    }
    for (let q = 0; q < 6; q++) idx.push(base, base + 1 + q, base + 1 + (q + 1) % 6);
  }
  return { mat: 'metal', mesh: { pos: new Float32Array(pos), idx: new Uint32Array(idx), nrm: new Float32Array(nrm) } };
}

// Geometrie freigeben, deren Attribute mit einer anderen geteilt sind (nur Index löschen)
export function disposeShared(g) {
  for (const k of Object.keys(g.attributes)) g.deleteAttribute(k);
  g.dispose();
}

// ---------------- Kleiderschrank ----------------
export const ARMOR_IDS = ['stoff', 'fell', 'pelz', 'metall'].flatMap((m) => ['kopf', 'brust', 'haende', 'beine', 'fuesse'].map((t) => `${m}_${t}`));
const SLOT_OF = { kopf: 'head', brust: 'chest', haende: 'hands', beine: 'legs', fuesse: 'feet' };

export class Wardrobe {
  constructor(av) { this.av = av; this.cache = new Map(); this.meshes = []; this.merged = []; this.lod = 0; this.current = []; }
  rebuild(av) {
    this.av = av;
    for (const p of this.cache.values()) for (const l of p.parts) l.geo.dispose();
    this.cache.clear();
    this._C = null; this._D = null;
    this._clearMeshes();
    return this;
  }
  _piece(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    const C = this._C || (this._C = coords(this.av));
    const D = this._D || (this._D = defs(C));
    const d = D[id];
    if (!d) return null;
    const parts = [];
    for (const L of d.layers) { const r = buildLayer(this.av, L, C); if (r) parts.push(...r); }
    const tight = d.layers.filter((L) => L.tight).map((L) => this._tightLayer(L));
    for (const t of tight) parts.push(...t.rims);
    // Dreiecksbudget je Teil einhalten
    const BUDGET = { head: 750, chest: 1900, hands: 700, legs: 1100, feet: 800 };
    const tot = parts.reduce((a, p) => a + p.geo.index.count / 3, 0), bud = BUDGET[d.slot] || 1500;
    if (tot > bud) {
      const f = bud / tot;
      for (const p of parts) {
        const n = p.geo.index.count / 3;
        if (n > 40) { const g2 = simplifySkinned(p.geo, Math.max(24, Math.round(n * f))); p.geo.dispose(); p.geo = g2; }
      }
    }
    const piece = { id, def: d, parts, tight, cover: null };
    this.cache.set(id, piece);
    return piece;
  }
  _clearMeshes() {
    for (const m of this.meshes) { m.parent?.remove(m); if (m.userData.tight) disposeShared(m.geometry); else m.geometry.dispose(); if (m.userData.lod) m.userData.lod.dispose(); }
    this.meshes = []; this.merged = [];
  }
  apply(eq) {
    const av = this.av;
    if (this._C && this._C.P !== av.P) { this._C = null; this._D = null; this.cache.clear(); }
    const ids = [];
    for (const slot of ['head', 'chest', 'hands', 'legs', 'feet']) {
      const id = eq[slot];
      if (id && this._valid(id)) ids.push(id);
    }
    if (!eq.legs || !this._valid(eq.legs)) ids.push('unter_lenden');
    if (av.P.w && (!eq.chest || !this._valid(eq.chest))) ids.push('unter_brust');
    this.current = ids;
    const pieces = ids.map((id) => this._piece(id)).filter(Boolean);
    // nach Material zusammenfassen
    this._clearMeshes();
    const byMat = new Map();
    for (const p of pieces) for (const part of p.parts) { if (!byMat.has(part.mat)) byMat.set(part.mat, []); byMat.get(part.mat).push(part.geo); }
    for (const [mat, geos] of byMat) {
      const g = geos.length === 1 ? geos[0].clone() : mergeGeos(geos);
      const m = new THREE.SkinnedMesh(g, garmentMaterial(mat));
      m.name = 'Kleidung_' + mat; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      av.root.add(m);
      m.bind(av.skeleton, new THREE.Matrix4());
      this.meshes.push(m);
      this.merged.push({ mat, geo: g });
    }
    // hautenge Teile (Handschuhe, Wickel): Körpernetz-Ausschnitt mit Kleidungsmaterial, Finger bleiben beweglich
    const bg = av.bodyGeo;
    if (bg) for (const p of pieces) for (const t of p.tight) {
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, bg.attributes[k]);
      g.setIndex(new THREE.BufferAttribute(t.idx, 1));
      const m = new THREE.SkinnedMesh(g, garmentMaterial(t.mat));
      m.name = 'Kleidung_eng_' + t.mat; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.userData.tight = true;
      av.root.add(m);
      m.bind(av.skeleton, new THREE.Matrix4());
      this.meshes.push(m);
      this.merged.push({ mat: t.mat, geo: g, tight: true });
    }
    if (this.lod) this.setLod(1, true);
    // Haut unter Kleidung ausblenden
    this._hideBody(pieces);
    // Haare unter Kopfbedeckung
    const head = pieces.find((p) => p.def.slot === 'head');
    av.hair?.setCovered?.(head ? head.def.hair || 1 : 0);
  }
  // hauteng: Ecken des Körpernetzes im Bereich, Dreiecke ganz darin, Saum entlang des Rands
  _tightLayer(L) {
    const av = this.av, g = av.bodyGeo, s = av.P.s;
    const pos = g.attributes.position.array, n = pos.length / 3;
    const inside = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (L.region(pos[i * 3] / s, pos[i * 3 + 1] / s, pos[i * 3 + 2] / s) < 0) inside[i] = 1;
    const full = av.bodyIndexFull, out = [];
    for (let f = 0; f < full.length; f += 3) if (inside[full[f]] && inside[full[f + 1]] && inside[full[f + 2]]) out.push(full[f], full[f + 1], full[f + 2]);
    const verts = []; for (let i = 0; i < n; i++) if (inside[i]) verts.push(i);
    const rims = [];
    if (L.rim) {
      const field = (x, y, z) => av.shape.eval(x, y, z) - 0.0015 * s;
      for (const loop of boundaryLoops(out, n)) {
        if (loop.length < 8) continue;
        const pts = loop.map((v) => new THREE.Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]));
        for (let it = 0; it < 3; it++) { const q = pts.map((p) => p.clone()); for (let i = 0; i < pts.length; i++) pts[i].copy(q[(i - 1 + q.length) % q.length]).add(q[(i + 1) % q.length]).multiplyScalar(0.25).addScaledVector(q[i], 0.5); }
        const t = tube(pts, field, L.rim.r * s, L.rim.lumpy || 0, s, L.rim.mat || L.mat);
        rims.push({ mat: t.mat, geo: garmentGeometry(t.mesh, field, av) });
      }
    }
    return { mat: L.mat, idx: new Uint32Array(out), verts, rims };
  }
  _valid(id) { return !!(this._D || (this._D = defs(this._C || (this._C = coords(this.av)))))[id]; }
  _hideBody(pieces) {
    const av = this.av, g = av.bodyGeo, s = av.P.s;
    if (!g) return;
    const pos = g.attributes.position.array, n = pos.length / 3;
    const cov = new Uint8Array(n);
    const margin = 0.016;
    for (const p of pieces) {
      if (!p.coverMask) {
        p.coverMask = new Uint8Array(n);
        const hl = p.def.layers.filter((l) => l.hide && !l.tight);
        for (const t of p.tight) for (const i of t.verts) p.coverMask[i] = 1;
        for (let i = 0; i < n; i++) {
          const x = pos[i * 3] / s, y = pos[i * 3 + 1] / s, z = pos[i * 3 + 2] / s;
          for (const L of hl) {
            if (L.mirror && x < 0) { if (L.region(-x, y, z) < -margin) { p.coverMask[i] = 1; break; } }
            else if (L.region(x, y, z) < -margin) { p.coverMask[i] = 1; break; }
          }
        }
      }
      for (let i = 0; i < n; i++) cov[i] |= p.coverMask[i];
    }
    const full = av.bodyIndexFull;
    const out = [];
    for (let f = 0; f < full.length; f += 3) if (!(cov[full[f]] && cov[full[f + 1]] && cov[full[f + 2]])) out.push(full[f], full[f + 1], full[f + 2]);
    const idx = new Uint32Array(out);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    av.bodyCover = cov;
    if (av._lodGeo?.body) av._lodGeo.body = null; // LOD neu bauen
    if (av.lod) av._applyLod?.();
  }
  // Teile im Voraus erzeugen (je Teil ein Zeitschritt), damit späteres Anlegen nicht ruckelt
  prewarm(ids, done) {
    const list = ids.filter((id) => this._valid(id) && !this.cache.has(id));
    const step = () => { const id = list.shift(); if (id) { this._piece(id); setTimeout(step, 0); } else done?.(); };
    setTimeout(step, 0);
  }
  setLod(l, force = false) {
    if (l === this.lod && !force) return;
    this.lod = l;
    for (const m of this.meshes) {
      if (m.userData.tight) continue;
      if (!m.userData.full) m.userData.full = m.geometry;
      if (l && !m.userData.lod) m.userData.lod = simplifySkinned(m.userData.full, Math.max(60, Math.round(m.userData.full.index.count / 3 * 0.22)));
      m.geometry = l ? m.userData.lod : m.userData.full;
    }
  }
  dispose() { this._clearMeshes(); for (const p of this.cache.values()) for (const l of p.parts) l.geo.dispose(); this.cache.clear(); }
}
