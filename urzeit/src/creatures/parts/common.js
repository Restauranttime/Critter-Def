// Gemeinsame Helfer der Arten: Farbvarianten, Musterbausteine, Gliedmaßen-Formen.
import * as THREE from 'three';
import { sstep, CARD_SLOTS } from './textures.js';
export const CARD = { contour: CARD_SLOTS[0], flight: CARD_SLOTS[1], hair: CARD_SLOTS[2], down: CARD_SLOTS[3] };

export { sstep };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Farbe aus HSL mit Zufallsstreuung: [h (0..360), s, l], Streuung [dh, ds, dl]
export function hsl(rnd, base, spread = [0, 0, 0]) {
  const c = new THREE.Color();
  const h = (base[0] + (rnd() - 0.5) * 2 * spread[0]) / 360;
  const s = clamp(base[1] + (rnd() - 0.5) * 2 * spread[1], 0, 1);
  const l = clamp(base[2] + (rnd() - 0.5) * 2 * spread[2], 0, 1);
  c.setHSL(((h % 1) + 1) % 1, s, l, THREE.SRGBColorSpace);
  return c;
}
export const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length) % arr.length];

// ---- Musterbausteine (u entlang Körper 0 Schwanz → 1 Schnauze, v 0 Rücken → 1 Bauch)
export function belly(v, v0 = 0.62, v1 = 0.82, ctx = null, u = 0) {
  const n = ctx ? ctx.fb(u * 18, v * 6, 3) * 0.06 : 0;
  return sstep(v0 + n, v1 + n, v);
}
// Querbänder über Rücken/Flanken, unregelmäßig
export function bands(u, v, ctx, freq, width = 0.35, vmax = 0.62, irr = 0.25) {
  const n = ctx.fb(u * 9 + 3, v * 5, 3);
  const x = u * freq + n * irr * 3 + v * 0.6 * (ctx.seed % 2 ? 1 : -1);
  const s = Math.abs(((x % 1) + 1) % 1 - 0.5) * 2; // 0 Mitte des Bandes … 1
  const band = sstep(width + 0.08, width - 0.08, 1 - s);
  return band * sstep(vmax + 0.05, vmax - 0.12, v);
}
// Flecken (Rosetten/Tupfen) über Rauschen
export function spots(u, v, ctx, scale, thr = 0.35, vmax = 0.7, aspect = 1) {
  const n = ctx.noise(u * scale * 4 * aspect, v * scale) * 0.7 + ctx.noise2(u * scale * 9 * aspect, v * scale * 2.2) * 0.3;
  return sstep(thr, thr + 0.12, n) * sstep(vmax + 0.06, vmax - 0.1, v);
}
// Rückenstreifen / dunkle Oberseite
export function dorsal(v, w = 0.18, soft = 0.12) { return sstep(w + soft, w - soft * 0.3, v); }
export function mottle(u, v, ctx, s = 30) { return ctx.fb(u * s, v * s * 0.25, 4) * 0.5 + 0.5; }

// ---- Theropoden-Bein (rechte Seite). P: {hip, knee, ankle, ball, tip, toes:[[x,y,f]…]}, R: Radien
export function theropodLeg(B, side, m, bones, P, R, uv, o = {}) {
  const [b1, b2, b3, b4] = bones;
  const up = [0, 0, 1];
  const feet = { d2: o.footD2 ?? 0, c: o.footTint || [0.8, 0.78, 0.74], ker: o.footKer ?? 0 };
  // Oberschenkel mit kräftiger Muskulatur, oben breit in den Körper übergehend
  const hipTop = [P.hip[0] * 0.85, P.hip[1] + R.thigh[0] * 0.55, P.hip[2] - R.thigh[0] * 0.15];
  B.sweep([
    { p: m(hipTop), rx: R.thigh[0] * 0.85, ru: R.thigh[0] * 1.05, rd: R.thigh[0] * 1.2 },
    { p: m(lerp3(P.hip, P.knee, 0.35)), rx: R.thigh[1], ru: R.thigh[1] * 1.15, rd: R.thigh[1] * 1.2 },
    { p: m(lerp3(P.hip, P.knee, 0.8)), rx: R.thigh[2] * 1.05, ru: R.thigh[2] * 1.1, rd: R.thigh[2] },
    { p: m(P.knee), rx: R.knee, ru: R.knee * 1.05, rd: R.knee },
  ], { k: R.kThigh ?? R.thigh[0] * 0.6, bones: b1, up, uv });
  // Unterschenkel mit Wadenmuskel hinten oben
  B.sweep([
    { p: m(P.knee), rx: R.knee * 0.95, ru: R.knee * 0.95, rd: R.knee * 1.1 },
    { p: m(lerp3(P.knee, P.ankle, 0.3)), rx: R.calf * 0.85, ru: R.calf * 0.7, rd: R.calf * 1.15 },
    { p: m(lerp3(P.knee, P.ankle, 0.7)), rx: R.shin * 0.85, ru: R.shin * 0.75, rd: R.shin * 0.85 },
    { p: m(P.ankle), rx: R.ankle, ru: R.ankle * 0.85, rd: R.ankle * 0.9 },
  ], { k: R.knee * 0.5, bones: b2, up, uv });
  // Mittelfuß
  B.sweep([
    { p: m(P.ankle), rx: R.ankle * 0.95, ru: R.ankle * 0.8, rd: R.ankle * 0.85 },
    { p: m(lerp3(P.ankle, P.ball, 0.5)), rx: R.mt * 0.95, ru: R.mt * 0.7, rd: R.mt * 0.8 },
    { p: m(P.ball), rx: R.mt * 1.25, ru: R.mt * 0.75, rd: R.mt * 0.8 },
  ], { k: R.ankle * 0.4, bones: b3, up, uv, mat: feet });
  // Zehen
  for (const [i, t] of P.toes.entries()) {
    const base = lerp3(P.ball, t, 0.05);
    const mid = lerp3(P.ball, t, 0.55);
    const r = R.toe * (P.toeR?.[i] ?? 1);
    B.sweep([
      { p: m(base), rx: r * 1.05, ru: r * 0.85, rd: r * 0.9 },
      { p: m([mid[0], mid[1] + r * 0.15, mid[2]]), rx: r * 0.85, ru: r * 0.75, rd: r * 0.8 },
      { p: m(t), rx: r * 0.55, ru: r * 0.5, rd: r * 0.5 },
    ], { k: r * 0.6, bones: b4, up: [0, 1, 0], uv, mat: feet });
    const dir = sub3(t, mid);
    B.horn({ base: m(lerp3(mid, t, 0.85)), dir: m([dir[0], dir[1] - 0.15 * len3(dir), dir[2]]), len: R.claw * (P.clawL?.[i] ?? 1), r: r * 0.55, curve: 0.35, bend: [0, -1, 0], bone: b4, mirror: false, color: o.clawColor, flat: 0.75 });
  }
}

export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
export const nrm3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Säulenbein (Elefant, Sauropode, Stego/Anky-Vorderbein): hip→knee→ankle→contact (Sohle)
export function columnLeg(B, side, m, bones, P, R, uv, o = {}) {
  const [b1, b2, b3] = bones;
  const up = o.front ? [0, 0, -1] : [0, 0, 1];
  const top = [P.hip[0] * 0.9, P.hip[1] + R.top * 0.45, P.hip[2] + (o.topF || 0)];
  B.sweep([
    { p: m(top), rx: R.top * 0.9, ru: R.top * 1.1, rd: R.top * 1.1 },
    { p: m(lerp3(P.hip, P.knee, 0.45)), rx: R.upper, ru: R.upper * 1.05, rd: R.upper * 1.1 },
    { p: m(P.knee), rx: R.knee, ru: R.knee, rd: R.knee * 1.05 },
  ], { k: R.kTop ?? R.top * 0.55, bones: b1, up, uv });
  B.sweep([
    { p: m(P.knee), rx: R.knee * 0.95, ru: R.knee * 0.95, rd: R.knee },
    { p: m(lerp3(P.knee, P.ankle, 0.4)), rx: R.lower * 1.05, ru: R.lower, rd: R.lower * 1.1 },
    { p: m(P.ankle), rx: R.ankle, ru: R.ankle, rd: R.ankle },
  ], { k: R.knee * 0.45, bones: b2, up, uv });
  // Fuß: breite Säule mit Sohle
  const sole = [P.ankle[0], (P.contact?.[1] ?? 0) + 0.0, P.ankle[2] + (o.footF || 0)];
  B.sweep([
    { p: m(P.ankle), rx: R.ankle * 1.0, ru: R.ankle, rd: R.ankle },
    { p: m(lerp3(P.ankle, sole, 0.6)), rx: R.foot * 0.95, ru: R.foot * (o.footFront ?? 1.05), rd: R.foot * 0.95 },
    { p: m([sole[0], sole[1] + R.foot * 0.25, sole[2]]), rx: R.foot, ru: R.foot * (o.footFront ?? 1.1), rd: R.foot },
  ], { k: R.ankle * 0.4, bones: b3, up: [0, 0, 1], uv, cap1: 0.35, mat: o.footMat });
}

// ---- Karten (Federn/Haare) auf der Körperoberfläche verteilen
// o: {spacing, len, width, slot, vmin, vmax, umin, umax, lift, down, keep (Anteil auch in LOD1), tint, filter(v), lenFn(v), sag, taper, segs, seed}
export function coat(S, o) {
  const cell = o.spacing;
  const used = new Set();
  let a = (o.seed || 7) >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const order = S.surf.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
  let n = 0;
  for (const i of order) {
    const v = S.surf[i];
    if (v.v < (o.vmin ?? 0) || v.v > (o.vmax ?? 1) || v.u < (o.umin ?? 0) || v.u > (o.umax ?? 1)) continue;
    if (o.filter && !o.filter(v)) continue;
    const key = Math.floor(v.p[0] / cell) + ',' + Math.floor(v.p[1] / cell) + ',' + Math.floor(v.p[2] / cell);
    if (used.has(key)) continue;
    used.add(key);
    const nn = v.n;
    // Richtung: nach hinten (−f) und etwas nach unten, in der Tangentialebene
    let d = [0, -(o.down ?? 0.3), -1];
    if (o.dirFn) d = o.dirFn(v);
    const dn = d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2];
    d = nrm3([d[0] - nn[0] * dn, d[1] - nn[1] * dn, d[2] - nn[2] * dn]);
    const L = (o.lenFn ? o.lenFn(v) : o.len) * (0.8 + rnd() * 0.4);
    const W = o.width * (0.85 + rnd() * 0.3);
    const lift = (o.lift ?? 0.15) * (0.7 + rnd() * 0.6);
    const sink = o.sink ?? 0.15;
    S.card({
      base: [v.p[0] - nn[0] * L * sink, v.p[1] - nn[1] * L * sink, v.p[2] - nn[2] * L * sink], dir: d, normal: nn, width: W, length: L, slot: o.slot,
      bw: v.bw, uv: v.uv, lift, sag: o.sag ?? 0, taper: o.taper, segs: o.segs || 2, lod: rnd() < (o.keep ?? 0.25) ? undefined : 0, wl: o.wl || 1.6,
      tint: o.tint ? o.tint(v, rnd) : [1, 1, 1], acc: o.acc ? o.acc(v) : 0, ao: o.ao ?? 0.7,
    });
    n++;
    if (o.max && n >= o.max) break;
  }
  return n;
}

export function nearestSurf(S, p, filter = null) {
  let best = null, bd = 1e18;
  for (const v of S.surf) {
    if (filter && !filter(v)) continue;
    const d = (v.p[0] - p[0]) ** 2 + (v.p[1] - p[1]) ** 2 + (v.p[2] - p[2]) ** 2;
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}
export const oneBone = (b) => [[b, 1], [0, 0], [0, 0], [0, 0]];

// ---- Nägel/Hufe vorn an einem Säulenfuß (rechte Seite): c Mitte der Sohle vorn, n Anzahl, spread Breite
export function nails(B, side, m, bone, c, n, spread, r, len, color = [0.13, 0.11, 0.09], dir = [0, -0.35, 1]) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const a = t * 1.1;
    const base = [c[0] + t * spread, c[1], c[2] - Math.abs(t) * spread * 0.45];
    B.horn({ base: m(base), dir: m([dir[0] + Math.sin(a) * 0.6, dir[1], dir[2] * Math.cos(a)]), len, r, curve: 0.2, bend: [0, -1, 0], bone, mirror: false, color, flat: 0.6, segs: 2, sides: 6 });
  }
}

// Hauptkörper-Knoten auswerten (für Platten/Stacheln entlang des Rückens): f → {y, w, u, d}
export function axialAt(nodes, f) {
  if (f <= nodes[0].f) return nodes[0];
  for (let i = 1; i < nodes.length; i++) {
    if (f <= nodes[i].f) {
      const a = nodes[i - 1], b = nodes[i], t = (f - a.f) / (b.f - a.f);
      return { f, y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), u: lerp(a.u, b.u, t), d: lerp(a.d, b.d, t) };
    }
  }
  return nodes[nodes.length - 1];
}

// Geschlossenes Teil-Netz nach außen orientieren (Vorzeichen des Volumens), Normalen neu
export function outward(g, computeNormals) {
  const P = g.pos, I = g.idx;
  let vol = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  if (vol < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  return computeNormals(g);
}

// Platte (Stegosaurus, Segel): Umriss in der Ebene (fwd, up); L Länge, H Höhe; Art-Koordinaten
import { plate as plateRaw, computeNormals as cn } from './geom.js';
export function plateGeo(origin, up, fwd, L, H, thick, o = {}) {
  const lean = o.lean ?? 0.12, sink = o.sink ?? 0.15, pw = o.pw ?? 0.75, prof = o.profile;
  const outline = prof || ((t) => {
    const a = t * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    if (s >= 0) { const e = Math.pow(s, pw); return [0.5 * L * c * (1 - 0.3 * e) - lean * L * e, H * e]; }
    return [0.48 * L * c, sink * H * s];
  });
  const side = nrm3([up[1] * fwd[2] - up[2] * fwd[1], up[2] * fwd[0] - up[0] * fwd[2], up[0] * fwd[1] - up[1] * fwd[0]]);
  return outward(plateRaw(origin, up, fwd, side, outline, thick, o.rings ?? 3, o.segs ?? 20), cn);
}
