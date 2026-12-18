// Pflanzentexturen als Array-Textur (512², alle im Code erzeugt):
//   Rinden (GPU-Rauschen, mit Normalen) und Blatt-/Wedelkarten (Canvas-Zeichnungen, mit Alpha).
//   albedo: rgb Farbe, a Deckung;  normal: rg Normale, b Rauheit, a Durchscheinen
import * as THREE from 'three';
import { passMaterial, runPass, makeArrayTarget, finishArrayTarget } from '../tex/gpu.js';

export const VL = {
  BARK_OAK: 0, BARK_BIRCH: 1, BARK_PINE: 2, BARK_PALM: 3, BARK_JUNGLE: 4, BARK_CYPRESS: 5, BARK_CHAR: 6, BARK_FERN: 7,
  LEAF_OAK: 8, LEAF_BIRCH: 9, LEAF_JUNGLE: 10, NEEDLES: 11, PALM_FROND: 12, FERN_FROND: 13, CYPRESS: 14, MOSS: 15,
  LEAF_BUSH: 16, SEDGE: 17, LIANA: 18, FLOWERS: 19, BIGLEAF: 20, REED: 21,
};
const COUNT = 22;
const SIZE = 512;

// ---------------- Rinden (GPU) ----------------
const BARK = /* glsl */`
uniform int uLayer;
uniform float uTexel;
vec3 C(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
void bark(vec2 uv, out vec3 col, out float h, out float rough) {
  rough = 0.85;
  if (uLayer == 0) { // Eiche: tiefe Längsrisse
    vec2 q = uv + vec2(0.04 * fbmP(uv * vec2(3.0, 2.0), vec2(3.0, 2.0), 3), 0.0);
    float r = ridgeP(q * vec2(9.0, 2.0), vec2(9.0, 2.0), 5);
    float f = fbmP(uv * vec2(24.0, 12.0), vec2(24.0, 12.0), 4) * 0.5 + 0.5;
    float lic = smoothstep(0.62, 0.75, fbmP(uv * vec2(5.0, 3.0) + 3.0, vec2(5.0, 3.0), 4) * 0.5 + 0.5);
    h = r * 0.75 + f * 0.25;
    col = mix(C(46.0, 38.0, 30.0), C(112.0, 100.0, 84.0), smoothstep(0.25, 0.85, h));
    col = mix(col, C(118.0, 128.0, 86.0), lic * 0.55);
  } else if (uLayer == 1) { // Birke: weiß mit dunklen Querstrichen
    float n = fbmP(uv * vec2(4.0, 3.0), vec2(4.0, 3.0), 4) * 0.5 + 0.5;
    vec2 g = uv * vec2(7.0, 26.0);
    vec2 c = floor(g); vec2 f = fract(g);
    vec3 hh = hash32(mod(c, vec2(7.0, 26.0)));
    float len = 0.25 + 0.5 * hh.x;
    float lent = step(0.45, hh.z) * smoothstep(len, len - 0.1, abs(f.x - 0.5) * 2.0) * smoothstep(0.35, 0.1, abs(f.y - 0.5 - (hh.y - 0.5) * 0.4));
    float patchM = smoothstep(0.66, 0.74, fbmP(uv * vec2(3.0, 2.0) + 8.0, vec2(3.0, 2.0), 4) * 0.5 + 0.5);
    col = mix(C(196.0, 190.0, 178.0), C(236.0, 232.0, 222.0), n);
    col = mix(col, C(36.0, 32.0, 30.0), max(lent * 0.9, patchM * 0.85));
    h = 0.6 - lent * 0.3 - patchM * 0.2 + n * 0.2;
    rough = 0.7;
  } else if (uLayer == 2) { // Kiefer: rötliche Platten
    vec2 q = uv * vec2(5.0, 3.0);
    vec3 w = worleyP(q + vec2(0.0, 0.0), vec2(5.0, 3.0), 0.9);
    float edge = smoothstep(0.0, 0.12, w.y - w.x);
    float f = fbmP(uv * vec2(30.0, 20.0), vec2(30.0, 20.0), 3) * 0.5 + 0.5;
    h = edge * (0.6 + 0.3 * w.z) + f * 0.1;
    col = mix(C(58.0, 38.0, 28.0), mix(C(128.0, 76.0, 48.0), C(150.0, 104.0, 74.0), w.z), edge);
    col *= 0.85 + 0.3 * f;
  } else if (uLayer == 3) { // Palme: Ringnarben, Fasern
    float ring = fract(uv.y * 14.0 + 0.08 * gnoiseP(vec2(uv.x * 4.0, uv.y * 14.0), vec2(4.0, 14.0)));
    float scar = smoothstep(0.0, 0.12, ring) * smoothstep(1.0, 0.8, ring);
    float fib = fbmP(uv * vec2(60.0, 6.0), vec2(60.0, 6.0), 3) * 0.5 + 0.5;
    h = scar * 0.6 + fib * 0.3;
    col = mix(C(70.0, 60.0, 48.0), C(140.0, 124.0, 100.0), scar * 0.7 + fib * 0.3);
  } else if (uLayer == 4) { // Urwaldriese: glatt, hell, Flechten und Moos
    float n = fbmP(uv * vec2(3.0, 6.0), vec2(3.0, 6.0), 5) * 0.5 + 0.5;
    float st = fbmP(uv * vec2(20.0, 2.0), vec2(20.0, 2.0), 3) * 0.5 + 0.5;
    float moss = smoothstep(0.55, 0.7, fbmP(uv * vec2(4.0, 3.0) + 2.0, vec2(4.0, 3.0), 4) * 0.5 + 0.5);
    float lic = smoothstep(0.6, 0.66, vnoiseP(uv * 18.0, vec2(18.0)));
    h = n * 0.5 + st * 0.3 + moss * 0.3;
    col = mix(C(110.0, 100.0, 82.0), C(160.0, 150.0, 126.0), n * 0.6 + st * 0.4);
    col = mix(col, C(176.0, 180.0, 160.0), lic * 0.5);
    col = mix(col, C(60.0, 86.0, 30.0), moss * 0.85);
    rough = 0.8;
  } else if (uLayer == 5) { // Sumpfzypresse: faserig, rötlich-grau
    float s = fbmP(uv * vec2(28.0, 2.5), vec2(28.0, 2.5), 4) * 0.5 + 0.5;
    float s2 = ridgeP(uv * vec2(12.0, 1.5), vec2(12.0, 1.5), 3);
    h = s * 0.5 + s2 * 0.5;
    col = mix(C(64.0, 50.0, 42.0), C(138.0, 112.0, 92.0), h);
    col = mix(col, C(110.0, 110.0, 96.0), smoothstep(0.6, 0.8, fbmP(uv * 4.0, vec2(4.0), 3) * 0.5 + 0.5) * 0.5);
  } else if (uLayer == 6) { // verkohlt
    vec3 w = worleyP(uv * vec2(6.0, 4.0), vec2(6.0, 4.0), 1.0);
    float cr = smoothstep(0.0, 0.08, w.y - w.x);
    float f = fbmP(uv * 20.0, vec2(20.0), 3) * 0.5 + 0.5;
    h = cr * (0.6 + 0.4 * w.z) + f * 0.1;
    col = mix(C(8.0, 7.0, 7.0), C(40.0, 36.0, 34.0), cr * f);
    col = mix(col, C(90.0, 86.0, 80.0), smoothstep(0.75, 0.9, f) * cr * 0.5);
    rough = 0.95;
  } else { // Baumfarn: dunkel, faserig mit Wedelnarben
    vec2 g = uv * vec2(6.0, 8.0);
    g.x += floor(g.y) * 0.5;
    vec2 f = fract(g) - 0.5;
    float d = abs(f.x) * 1.2 + abs(f.y);
    float scar = smoothstep(0.42, 0.3, d);
    float fib = fbmP(uv * vec2(50.0, 10.0), vec2(50.0, 10.0), 3) * 0.5 + 0.5;
    h = scar * 0.5 + fib * 0.4;
    col = mix(C(36.0, 28.0, 20.0), C(86.0, 66.0, 44.0), fib);
    col = mix(col, C(96.0, 78.0, 52.0), scar * 0.6);
  }
}
vec4 shade(vec2 uv) {
  vec3 c; float h, r;
  bark(uv, c, h, r);
  #ifdef NORMALS
    vec3 c2; float hx, hy, r2;
    bark(uv + vec2(uTexel, 0.0), c2, hx, r2);
    bark(uv + vec2(0.0, uTexel), c2, hy, r2);
    vec3 n = normalize(vec3((h - hx) * 5.0, (h - hy) * 5.0, 1.0));
    return vec4(n.xy * 0.5 + 0.5, r, 0.0);
  #else
    return vec4(c, 1.0);
  #endif
}
`;

// ---------------- Karten (Canvas) ----------------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// Blatt entlang +x ab Ursprung zeichnen
function leaf(ctx, len, wid, shape, fill, vein, r) {
  ctx.beginPath();
  const n = 18;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let w;
    if (shape === 'oak') w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7) * (0.78 + 0.22 * Math.cos(t * Math.PI * 9));
    else if (shape === 'heart') w = wid * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.9) * (t < 0.12 ? 1.3 : 1);
    else if (shape === 'lance') w = wid * Math.pow(Math.sin(Math.PI * t), 1.2);
    else if (shape === 'serrate') w = wid * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.8) * (1 + 0.08 * ((i & 1) ? 1 : -1));
    else w = wid * Math.pow(Math.sin(Math.PI * t), 0.85);
    pts.push([t * len, w]);
  }
  ctx.moveTo(0, 0);
  for (const [x, y] of pts) ctx.lineTo(x, -y);
  for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (vein) {
    ctx.strokeStyle = vein; ctx.lineWidth = Math.max(0.6, wid * 0.08);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.95, 0); ctx.stroke();
    ctx.lineWidth = Math.max(0.4, wid * 0.04);
    for (let t = 0.15; t < 0.85; t += 0.14) { ctx.beginPath(); ctx.moveTo(len * t, 0); ctx.lineTo(len * (t + 0.12), -wid * 0.6); ctx.moveTo(len * t, 0); ctx.lineTo(len * (t + 0.12), wid * 0.6); ctx.stroke(); }
  }
}

// Karten werden doppelt so groß gezeichnet und beim Kopieren verkleinert (glatte Alpha-Kanten)
function canvas() { const c = document.createElement('canvas'); c.width = c.height = SIZE * 2; const ctx = c.getContext('2d'); ctx.scale(2, 2); return [c, ctx]; }

// Zweig mit Blättern (Laubkarten): der Zweig wächst von unten Mitte nach oben, die Blätter füllen eine
// runde, dichte Traube (innen dunkler, außen heller) – so wirken Kronen voll statt durchsichtig
function leafCluster({ seed, shape, count, len, wid, hue, sat, light, twig = 'rgb(70,52,36)', spread = 1, droop = 0, cy = 0.5, rx = 0.44, ry = 0.42 }) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  const cx0 = SIZE / 2, cy0 = SIZE * (1 - cy);
  // Zweige
  const branches = [];
  const main = { x0: SIZE / 2, y0: SIZE, x1: SIZE / 2 + (r() - 0.5) * 40, y1: SIZE * 0.12 };
  branches.push(main);
  for (let i = 0; i < 9; i++) {
    const t = 0.2 + r() * 0.7;
    const bx = main.x0 + (main.x1 - main.x0) * t, by = main.y0 + (main.y1 - main.y0) * t;
    const side = i & 1 ? 1 : -1;
    branches.push({ x0: bx, y0: by, x1: bx + side * (70 + r() * 120) * spread, y1: by - 30 - r() * 100 + droop * 110 });
  }
  ctx.lineCap = 'round';
  for (const b of branches) {
    ctx.strokeStyle = twig; ctx.lineWidth = b === main ? 6 : 3;
    ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.quadraticCurveTo((b.x0 + b.x1) / 2 + (r() - 0.5) * 30, (b.y0 + b.y1) / 2, b.x1, b.y1); ctx.stroke();
  }
  // Blätter in drei Lagen: hinten dunkel, Mitte, vorne hell; dichter zur Mitte der Traube
  for (let pass = 0; pass < 3; pass++) {
    const n = Math.round(count * [0.4, 0.35, 0.25][pass]);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (pass === 2 ? 0.85 : 1);
      const x = cx0 + Math.cos(a) * rr * rx * SIZE, y = cy0 + Math.sin(a) * rr * ry * SIZE;
      const ang = Math.atan2(y - cy0, x - cx0) + (r() - 0.5) * 1.6 + droop * 0.9 * (Math.cos(a) > 0 ? 0.4 : -0.4);
      const s = 0.75 + r() * 0.5;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      const edge = Math.min(1, rr);
      const l = light + [-7, 0, 7][pass] + edge * 5 - (y - cy0) / SIZE * 10 + (r() - 0.5) * 9;
      leaf(ctx, len * s, wid * s, shape, hsl(hue + (r() - 0.5) * 12, sat + (r() - 0.5) * 10, l), pass === 2 ? hsl(hue + 10, sat - 10, l + 12, 0.5) : null, r);
      ctx.restore();
    }
  }
  return c;
}

// Wedel (Palme, Farn, Zypresse): Mittelrippe entlang v (unten Basis, oben Spitze), Fiedern seitlich
function frond({ seed, pinnae, pinnaLen, pinnaWid, hue, sat, light, angle = 0.95, sub = false, curl = 0, rachis = 'rgb(110,100,60)' }) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  const cx = SIZE / 2;
  ctx.strokeStyle = rachis; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, SIZE); ctx.lineTo(cx, 8); ctx.stroke();
  for (let i = 0; i < pinnae; i++) {
    const t = i / pinnae;
    const y = SIZE * (1 - 0.04 - t * 0.94);
    const lenF = pinnaLen * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) * (0.85 + 0.3 * r());
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(cx, y);
      ctx.rotate(side * (Math.PI / 2 - angle * (0.7 + 0.3 * t)) - Math.PI / 2 + (side > 0 ? Math.PI : 0) * 0);
      const a = side < 0 ? Math.PI : 0;
      ctx.rotate(a);
      const l = light + (r() - 0.5) * 10;
      if (sub) {
        // Fieder mit kleinen Fiederchen
        ctx.strokeStyle = hsl(hue, sat - 10, l - 8); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(lenF, curl * side); ctx.stroke();
        const nn = Math.max(4, Math.floor(lenF / 7));
        for (let k = 0; k < nn; k++) {
          const tt = k / nn, px = lenF * tt;
          const sl = pinnaWid * (1 - tt * 0.7);
          for (const s2 of [-1, 1]) {
            ctx.save(); ctx.translate(px, curl * side * tt); ctx.rotate(s2 * 1.0);
            leaf(ctx, sl, sl * 0.38, 'lance', hsl(hue + (r() - 0.5) * 8, sat, l + (s2 > 0 ? 4 : -2)), null, r);
            ctx.restore();
          }
        }
      } else {
        leaf(ctx, lenF, pinnaWid, 'lance', hsl(hue + (r() - 0.5) * 8, sat, l), hsl(hue, sat - 20, l + 12, 0.5), r);
      }
      ctx.restore();
    }
  }
  return c;
}

// Fichtenzweig: Hauptast unten Mitte → Spitze, dichte Seitenzweige voller kurzer Nadeln, dreieckige Silhouette
function spruceBranch(seed, hue = 146, sat = 26, light = 24) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  const cx = SIZE / 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(70,50,36)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx, SIZE); ctx.lineTo(cx, 10); ctx.stroke();
  const twigs = [];
  for (let i = 0; i < 22; i++) {
    const t = 0.04 + i / 22 * 0.92;
    const y = SIZE * (1 - t);
    const L = SIZE * 0.47 * Math.pow(1 - t, 0.75) * (0.8 + r() * 0.35) + 14;
    for (const side of [-1, 1]) twigs.push({ x0: cx, y0: y, x1: cx + side * L, y1: y - L * (0.25 + r() * 0.35), t });
  }
  // zwei Lagen Nadeln: dunkel hinten, heller vorne
  for (let pass = 0; pass < 2; pass++) {
    for (const tw of twigs) {
      ctx.strokeStyle = 'rgb(60,45,32)'; ctx.lineWidth = 2;
      if (pass === 0) { ctx.beginPath(); ctx.moveTo(tw.x0, tw.y0); ctx.lineTo(tw.x1, tw.y1); ctx.stroke(); }
      const dx = tw.x1 - tw.x0, dy = tw.y1 - tw.y0, len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      const nn = Math.floor(len / (pass ? 3.2 : 2.6));
      for (let k = 0; k < nn; k++) {
        const f = k / nn;
        const px = tw.x0 + dx * f, py = tw.y0 + dy * f;
        const nl = (9 + r() * 7) * (1 - f * 0.35);
        for (const sd of [-1, 1]) {
          const a = Math.atan2(uy, ux) + sd * (0.75 + r() * 0.5) - 0.15;
          const l = light + (pass ? 6 : -3) + (r() - 0.5) * 8 + (1 - tw.t) * 2;
          ctx.strokeStyle = hsl(hue + (r() - 0.5) * 14, sat + (r() - 0.5) * 8, l);
          ctx.lineWidth = 1.6 + r() * 0.8;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * nl, py + Math.sin(a) * nl); ctx.stroke();
        }
      }
    }
  }
  return c;
}

function mossStrands(seed) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  for (let i = 0; i < 160; i++) {
    const x = 20 + r() * (SIZE - 40);
    const len = SIZE * (0.4 + r() * 0.6);
    ctx.strokeStyle = hsl(70 + r() * 20, 12 + r() * 10, 50 + r() * 15, 0.9);
    ctx.lineWidth = 1 + r() * 2.5;
    ctx.beginPath(); ctx.moveTo(x, 0);
    let px = x;
    for (let y = 0; y < len; y += 16) { px += (r() - 0.5) * 9; ctx.lineTo(px, y); }
    ctx.stroke();
  }
  return c;
}

function sedgeBlade(seed, hue = 78) {
  const [c, ctx] = canvas();
  const g = ctx.createLinearGradient(0, SIZE, 0, 0);
  g.addColorStop(0, hsl(hue - 18, 35, 32)); g.addColorStop(0.5, hsl(hue, 45, 36)); g.addColorStop(1, hsl(hue - 30, 50, 52));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(SIZE * 0.18, SIZE); ctx.quadraticCurveTo(SIZE * 0.2, SIZE * 0.3, SIZE * 0.5, 0); ctx.quadraticCurveTo(SIZE * 0.8, SIZE * 0.3, SIZE * 0.82, SIZE); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = hsl(hue, 30, 52, 0.6); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(SIZE * 0.5, SIZE); ctx.lineTo(SIZE * 0.5, 10); ctx.stroke();
  const r = rng(seed);
  for (let i = 0; i < 30; i++) { ctx.strokeStyle = hsl(hue, 30, 30 + r() * 20, 0.25); ctx.lineWidth = 1; const x = SIZE * (0.25 + r() * 0.5); ctx.beginPath(); ctx.moveTo(x, SIZE); ctx.lineTo(SIZE * 0.5 + (x - SIZE * 0.5) * 0.1, 0); ctx.stroke(); }
  return c;
}

function liana(seed) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  for (let v = 0; v < 3; v++) {
    let x = SIZE * (0.25 + v * 0.25);
    ctx.strokeStyle = 'rgb(70,60,40)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, 0);
    const pts = [];
    for (let y = 0; y <= SIZE; y += 24) { x += (r() - 0.5) * 14; pts.push([x, y]); ctx.lineTo(x, y); }
    ctx.stroke();
    for (const [px, py] of pts) {
      if (r() < 0.25) continue;
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 2 + (r() - 0.5) * 2.4);
      leaf(ctx, 30 + r() * 20, 14 + r() * 6, 'heart', hsl(100 + r() * 15, 45, 25 + r() * 12), hsl(100, 30, 40, 0.4), r);
      ctx.restore();
    }
  }
  return c;
}

function flowers(seed) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  const q = SIZE / 2;
  const kinds = [
    { petals: 14, pl: 44, pw: 11, col: 'rgb(246,244,236)', center: 'rgb(236,190,40)' },  // Margerite
    { petals: 5, pl: 34, pw: 20, col: 'rgb(250,214,40)', center: 'rgb(200,150,20)' },     // Hahnenfuß
    { petals: 6, pl: 36, pw: 16, col: 'rgb(130,100,210)', center: 'rgb(240,230,180)' },    // blau-violett
    { petals: 5, pl: 42, pw: 26, col: 'rgb(214,52,40)', center: 'rgb(40,30,30)' },         // rot
  ];
  kinds.forEach((k, i) => {
    const ox = (i % 2) * q, oy = Math.floor(i / 2) * q;
    // Stängel
    ctx.strokeStyle = 'rgb(70,110,40)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(ox + q / 2, oy + q); ctx.quadraticCurveTo(ox + q / 2 + 10, oy + q * 0.6, ox + q / 2, oy + q * 0.36); ctx.stroke();
    ctx.save(); ctx.translate(ox + q * 0.42, oy + q * 0.78); ctx.rotate(-2.3); leaf(ctx, 60, 12, 'lance', 'rgb(70,110,40)', null, r); ctx.restore();
    ctx.save(); ctx.translate(ox + q / 2, oy + q * 0.34);
    for (let p = 0; p < k.petals; p++) {
      ctx.save(); ctx.rotate(p / k.petals * Math.PI * 2 + r() * 0.2); ctx.scale(1, 0.75);
      leaf(ctx, k.pl, k.pw * 0.5, 'oval', k.col, null, r); ctx.restore();
    }
    ctx.fillStyle = k.center; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
  return c;
}

function bigLeaf(seed) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  ctx.strokeStyle = 'rgb(90,110,50)'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(SIZE / 2, SIZE); ctx.lineTo(SIZE / 2, SIZE * 0.62); ctx.stroke();
  ctx.save(); ctx.translate(SIZE / 2, SIZE * 0.64); ctx.rotate(-Math.PI / 2);
  leaf(ctx, SIZE * 0.6, SIZE * 0.3, 'heart', 'rgb(46,92,34)', 'rgba(150,190,110,0.6)', r);
  ctx.restore();
  return c;
}

function reedCard(seed) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    const x = SIZE * (0.15 + 0.7 * r());
    const top = SIZE * (0.05 + r() * 0.3);
    ctx.strokeStyle = hsl(75 + r() * 15, 35, 35 + r() * 15); ctx.lineWidth = 5 + r() * 4;
    ctx.beginPath(); ctx.moveTo(x, SIZE); ctx.quadraticCurveTo(x + (r() - 0.5) * 40, (SIZE + top) / 2, x + (r() - 0.5) * 70, top); ctx.stroke();
    if (r() < 0.45) { ctx.fillStyle = 'rgb(96,64,40)'; ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * 20, top + 50, 8, 36, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  return c;
}

const LEAF_DEFS = {
  [VL.LEAF_OAK]: () => leafCluster({ seed: 11, shape: 'oak', count: 230, len: 50, wid: 18, hue: 90, sat: 44, light: 26 }),
  [VL.LEAF_BIRCH]: () => leafCluster({ seed: 12, shape: 'serrate', count: 260, len: 34, wid: 14, hue: 84, sat: 48, light: 32, droop: 0.6, twig: 'rgb(60,40,30)', cy: 0.48, rx: 0.42, ry: 0.44 }),
  [VL.LEAF_JUNGLE]: () => leafCluster({ seed: 13, shape: 'oval', count: 80, len: 96, wid: 34, hue: 106, sat: 46, light: 23, spread: 1.2, rx: 0.46, ry: 0.4 }),
  [VL.NEEDLES]: () => spruceBranch(14),
  [VL.PALM_FROND]: () => frond({ seed: 15, pinnae: 34, pinnaLen: 250, pinnaWid: 13, hue: 78, sat: 48, light: 32, angle: 0.75, rachis: 'rgb(150,140,80)' }),
  [VL.FERN_FROND]: () => frond({ seed: 16, pinnae: 30, pinnaLen: 215, pinnaWid: 15, hue: 98, sat: 48, light: 29, angle: 1.05, rachis: 'rgb(95,110,50)' }),
  [VL.CYPRESS]: () => frond({ seed: 17, pinnae: 40, pinnaLen: 150, pinnaWid: 14, hue: 92, sat: 36, light: 28, angle: 0.9, sub: true, curl: 0, rachis: 'rgb(90,70,50)' }),
  [VL.MOSS]: () => mossStrands(18),
  [VL.LEAF_BUSH]: () => leafCluster({ seed: 19, shape: 'lance', count: 200, len: 40, wid: 13, hue: 100, sat: 40, light: 24 }),
  [VL.SEDGE]: () => sedgeBlade(20),
  [VL.LIANA]: () => liana(21),
  [VL.FLOWERS]: () => flowers(22),
  [VL.BIGLEAF]: () => bigLeaf(23),
  [VL.REED]: () => reedCard(24),
};

let cache = null;
export function getVegTextures(renderer) {
  if (cache) return cache;
  const alb = makeArrayTarget(SIZE, COUNT, { srgb: true });
  const nrm = makeArrayTarget(SIZE, COUNT, {});
  const u = { uLayer: { value: 0 }, uTexel: { value: 1 / SIZE } };
  const mA = passMaterial(BARK, u), mN = passMaterial(BARK, u, { NORMALS: '' });
  for (let i = 0; i <= VL.BARK_FERN; i++) { u.uLayer.value = i; runPass(renderer, mA, alb, i); runPass(renderer, mN, nrm, i); }
  // Karten: Canvas → Ebene kopieren; Normale flach, Alpha-Rand leicht ausgedehnt (gegen dunkle Säume)
  const ct = new THREE.CanvasTexture(document.createElement('canvas'));
  ct.colorSpace = THREE.SRGBColorSpace;
  ct.flipY = true;
  const copy = passMaterial(/* glsl */`
    uniform sampler2D uSrc;
    uniform float uTr;
    vec4 shade(vec2 uv) {
      vec4 c = texture(uSrc, uv);
      // Farbe in transparente Ränder ausbluten lassen (Mipmaps ohne dunkle Säume)
      if (c.a < 0.5) {
        vec4 acc = vec4(0.0);
        for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { vec4 s = texture(uSrc, uv + vec2(x, y) * 3.0 / 512.0); acc += vec4(s.rgb * s.a, s.a); }
        if (acc.a > 0.0) c.rgb = acc.rgb / acc.a;
      }
      return vec4(c.rgb, c.a);
    }`, { uSrc: { value: ct }, uTr: { value: 0 } });
  const flat = passMaterial(/* glsl */`
    uniform float uRough;
    uniform float uTrans;
    vec4 shade(vec2 uv) { return vec4(0.5, 0.5, uRough, uTrans); }`, { uRough: { value: 0.6 }, uTrans: { value: 0.6 } });
  for (const k in LEAF_DEFS) {
    const i = +k;
    const cv = LEAF_DEFS[k]();
    ct.image = cv; ct.needsUpdate = true;
    runPass(renderer, copy, alb, i);
    flat.uniforms.uRough.value = i === VL.LEAF_JUNGLE || i === VL.BIGLEAF ? 0.45 : 0.7;
    flat.uniforms.uTrans.value = i === VL.MOSS ? 0.3 : i === VL.NEEDLES || i === VL.CYPRESS ? 0.45 : 0.75;
    runPass(renderer, flat, nrm, i);
  }
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  finishArrayTarget(renderer, alb, aniso);
  finishArrayTarget(renderer, nrm, aniso);
  mA.dispose(); mN.dispose(); copy.dispose(); flat.dispose(); ct.dispose();
  cache = { albedo: alb.texture, normal: nrm.texture, count: COUNT };
  return cache;
}
