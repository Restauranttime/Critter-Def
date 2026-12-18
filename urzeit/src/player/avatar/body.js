// Körper der Spielfigur als Abstandsfeld (Anatomie aus Ellipsoiden/Rundkegeln) und daraus erzeugte Netze.
import * as THREE from 'three';
import { Shape, ell, cone, box, sphere, OP_SUB, polygonize, decimate, mirrorX, smax } from './sdf.js';
import { B, related, clamp } from './skeleton.js';
import { addHeadPrims } from './face.js';

export const TAG_DETAIL = 1, TAG_SKINONLY = 2, TAG_HEAD = 4, TAG_FINGERS = 8;
const I4 = new THREE.Matrix4();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Anatomie ----------
export function buildShape(P, skel) {
  const S = new Shape();
  const s = P.s, w = P.w, b = P.b;
  const musc = (w ? 0.45 : 1.0) * (0.6 + 0.8 * b);   // Muskeldefinition
  const lr = (w ? 0.9 : 1.0) * (0.86 + 0.28 * b);     // Gliedmaßen-Dicke
  const tw = 0.93 + 0.14 * b;                         // Rumpfbreite
  const V = (a) => a.map((v) => v * s);
  const add = (p, bone, k, tag = 0, bone2 = -1, bw = 1) => { p.bone = bone; p.k = k * s; p.tag = tag; p.bone2 = bone2; p.bw = bw; S.add(p); return p; };
  const E = (bone, c, r, k, tag, rot, bone2, bw) => add(ell(I4, V(c), V(r), rot), bone, k, tag, bone2, bw);
  const C = (bone, a, bb, r1, r2, k, tag, ex = 1, ez = 1, bone2, bw) => add(cone(I4, V(a), V(bb), r1 * s, r2 * s, ex, ez), bone, k, tag, bone2, bw);
  const BF = (i) => skel.bind[i];
  // lokale Formen (Knochenrahmen), x gespiegelt mit side
  const El = (bone, side, c, r, k, tag, rot, bone2, bw) => add(ell(BF(bone), V([c[0] * side, c[1], c[2]]), V(r), rot ? [rot[0], rot[1] * side, rot[2] * side] : null), bone, k, tag, bone2, bw);
  const Cl = (bone, side, a, bb, r1, r2, k, tag, ex = 1, ez = 1, bone2, bw) => add(cone(BF(bone), V([a[0] * side, a[1], a[2]]), V([bb[0] * side, bb[1], bb[2]]), r1 * s, r2 * s, ex, ez), bone, k, tag, bone2, bw);
  const Bl = (bone, side, c, half, round, k, tag, rot) => add(box(BF(bone), V([c[0] * side, c[1], c[2]]), V(half), round * s, rot ? [rot[0], rot[1] * side, rot[2] * side] : null), bone, k, tag);

  // ----- Rumpf (Weltkoordinaten der Vorlage) -----
  E(B.hips, [0, 0.975, 0.014], [(w ? 0.158 : 0.148) * tw, 0.115, w ? 0.108 : 0.1], 0.05);
  E(B.hips, [0, 1.035, -0.022], [(w ? 0.13 : 0.124) * tw, 0.09, 0.088], 0.05, 0, null, B.spine, 0.6);
  E(B.spine, [0, 1.125, 0.006], [(w ? 0.112 : 0.126) * tw, 0.11, w ? 0.08 : 0.086], 0.06);
  E(B.chest, [0, 1.285, 0.012], [(w ? 0.128 : 0.146) * tw, 0.165, w ? 0.09 : 0.099], 0.06);
  E(B.chest, [0, 1.388, 0.01], [(w ? 0.128 : 0.148) * tw, 0.084, w ? 0.085 : 0.09], 0.05);
  E(B.chest, [0, 1.3, 0.036], [(w ? 0.128 : 0.16 * (0.95 + 0.1 * musc)) * tw, 0.13, 0.07], 0.05);
  // Hüften / Gesäß
  for (const side of [-1, 1]) {
    const thigh = side < 0 ? B.thighL : B.thighR;
    E(B.hips, [side * (w ? 0.128 : 0.1), w ? 0.955 : 0.985, 0.012], [w ? 0.08 : 0.052, w ? 0.11 : 0.085, w ? 0.09 : 0.075], 0.05);
    E(B.hips, [side * (w ? 0.076 : 0.066), 0.925, w ? 0.074 : 0.068], [w ? 0.088 : 0.077, w ? 0.1 : 0.092, w ? 0.08 : 0.068], 0.045, 0, null, thigh, 0.6);
    // Brust
    if (w) {
      E(B.chest, [side * 0.074, 1.272, -0.072], [0.06, 0.056, 0.052], 0.045, 0, [0.12, side * 0.22, 0]);
    } else {
      E(B.chest, [side * 0.066, 1.34, -0.058], [0.075, 0.048, 0.026 + 0.01 * musc], 0.035, TAG_DETAIL, [0.1, 0, -side * 0.28]);
    }
    // Schulterblätter
    E(B.chest, [side * 0.082, 1.36, 0.074], [0.058, 0.07, 0.026], 0.04, TAG_DETAIL, [0, 0, side * 0.3]);
    // Trapez
    const clav = side < 0 ? B.clavL : B.clavR;
    C(B.chest, [0, 1.535, 0.03], [side * 0.158, 1.468, 0.018], w ? 0.032 : 0.04 + 0.006 * musc, w ? 0.024 : 0.03, 0.045, 0, 1, 1, clav, 0.6);
    // Schlüsselbein
    C(clav, [side * 0.028, 1.462, -0.056], [side * 0.152, 1.474, -0.012], 0.0105, 0.011, 0.022, TAG_DETAIL);
    // Kopfwender (Halsmuskel)
    C(B.neck, [side * 0.048, 1.62, 0.02], [side * 0.016, 1.47, -0.046], w ? 0.011 : 0.014, 0.011, 0.02, TAG_DETAIL);
  }
  if (!w) E(B.spine, [0, 1.15, -0.056], [0.084, 0.12, 0.03 + 0.012 * musc], 0.045, TAG_DETAIL);
  // Rückenrinne
  add(cone(I4, V([0, 1.0, 0.118]), V([0, 1.42, 0.106]), 0.011 * s, 0.011 * s), B.spine, 0.025, TAG_DETAIL).op = OP_SUB;
  // Hals
  C(B.neck, [0, 1.42, 0.014], [0, 1.66, -0.004], w ? 0.05 : 0.058, w ? 0.045 : 0.052, 0.04, 0, 1, 1.04);
  if (!w) E(B.neck, [0, 1.535, -0.048], [0.011, 0.015, 0.01], 0.015, TAG_DETAIL);

  // ----- Arme (Oberarm-Rahmen: −Y den Arm hinab, +X außen, −Z vorn) -----
  for (const side of [-1, 1]) {
    const S_ = side < 0 ? 'L' : 'R';
    const ua = B['upperArm' + S_], fa = B['forearm' + S_], hd = B['hand' + S_], cl = B['clav' + S_];
    const f1 = B['fingers' + S_], f2 = B['fingers2' + S_], th = B['thumb' + S_];
    const Lu = P.upperArm, Lf = P.forearm;
    El(ua, side, [0.014, -0.045, 0.002], [(0.05 + 0.012 * musc) * lr, 0.086, (0.056 + 0.008 * musc) * lr], 0.03, 0, null, cl, 0.8);
    Cl(ua, side, [0, 0.02, 0], [0, -Lu, 0], 0.045 * lr, 0.036 * lr, 0.03);
    El(ua, side, [0, -0.175, -0.02], [0.032 * lr, 0.085, (0.026 + 0.012 * musc) * lr], 0.025, TAG_DETAIL);
    El(ua, side, [0, -0.12, 0.022], [0.034 * lr, 0.1, (0.026 + 0.008 * musc) * lr], 0.025, TAG_DETAIL);
    Cl(fa, side, [0, 0.01, 0], [0, -Lf + 0.01, 0], 0.039 * lr, 0.025 * lr, 0.025, 0, 0.84, 1.12);
    El(fa, side, [0, -0.065, -0.006], [0.033 * lr, 0.08, (0.036 + 0.008 * musc) * lr], 0.03, TAG_DETAIL);
    El(fa, side, [0.004, 0.002, 0.024], [0.02, 0.025, 0.018], 0.02, TAG_DETAIL);
    // Hand (Hand-Rahmen: Finger −Y, Handfläche −X, Daumen −Z)
    const hs = w ? 0.93 : 1;
    const H = (c) => [c[0] * hs, c[1] * hs, c[2] * hs];
    Cl(hd, side, [0, 0.02, 0], H([0, -0.02, 0]), 0.025 * hs * lr, 0.026 * hs, 0.012, 0, 0.74, 1.12);
    Bl(hd, side, H([0.0, -0.052, 0.002]), H([0.006, 0.036, 0.03]), 0.011 * hs, 0.012, 0);
    El(hd, side, H([-0.008, -0.036, -0.026]), H([0.015, 0.027, 0.016]), 0.012, 0, [0, 0, 0.2]);
    El(hd, side, H([-0.006, -0.062, 0.029]), H([0.011, 0.03, 0.011]), 0.01);
    const fingers = [
      // z, mcpY, len1, len2, r1, r2, spread
      [-0.027, -0.093, 0.045, 0.047, 0.0094, 0.0074, -0.1],
      [-0.0085, -0.097, 0.049, 0.051, 0.0097, 0.0077, -0.02],
      [0.01, -0.094, 0.046, 0.048, 0.0091, 0.0072, 0.06],
      [0.0275, -0.087, 0.036, 0.038, 0.0081, 0.0064, 0.15],
    ];
    for (const [z, my, l1, l2, r1, r2, sp] of fingers) {
      const dz = Math.sin(sp), dy = -Math.cos(sp);
      const a = [0, my, z], m = [0, my + dy * l1, z + dz * l1], e = [0, my + dy * (l1 + l2), z + dz * (l1 + l2)];
      // vom Mittelhandknochen in den Finger
      Cl(hd, side, H([0.001, my + 0.035, z * 0.8]), H(a), r1 * hs * 1.05, r1 * hs, 0.008, TAG_FINGERS);
      Cl(f1, side, H(a), H(m), r1 * hs, (r1 + r2) * 0.5 * hs, 0.005, TAG_FINGERS, 1, 1, hd, 0.75);
      Cl(f2, side, H(m), H(e), (r1 + r2) * 0.5 * hs, r2 * hs, 0.004, TAG_FINGERS);
    }
    // Daumen
    const t0 = [-0.009, -0.022, -0.02], tdir = new THREE.Vector3(-0.32, -0.72, -0.6).normalize();
    const t1 = [t0[0] + tdir.x * 0.042, t0[1] + tdir.y * 0.042, t0[2] + tdir.z * 0.042];
    const t2 = [t1[0] + tdir.x * 0.033, t1[1] + tdir.y * 0.034, t1[2] + tdir.z * 0.03];
    const t3 = [t2[0] + tdir.x * 0.026 + 0.002, t2[1] + tdir.y * 0.028, t2[2] + tdir.z * 0.022];
    Cl(th, side, H(t0), H(t1), 0.0125 * hs, 0.0112 * hs, 0.01, TAG_FINGERS, 1, 1, hd, 0.5);
    Cl(th, side, H(t1), H(t2), 0.0108 * hs, 0.0098 * hs, 0.004, TAG_FINGERS);
    Cl(th, side, H(t2), H(t3), 0.0097 * hs, 0.0084 * hs, 0.004, TAG_FINGERS);
  }

  // ----- Beine (Oberschenkel-Rahmen: −Y hinab, +X außen, −Z vorn) -----
  for (const side of [-1, 1]) {
    const S_ = side < 0 ? 'L' : 'R';
    const th = B['thigh' + S_], sh = B['shin' + S_], ft = B['foot' + S_], to = B['toes' + S_];
    const kneeL = [(P.kneeX - P.hipX), P.kneeY - P.hipY, -0.004];
    const ankL = [(P.ankleX - P.kneeX), P.ankleY - P.kneeY, 0.016];
    Cl(th, side, [0, 0.02, 0], kneeL, (w ? 0.084 : 0.08) * lr, 0.05 * lr, 0.05);
    El(th, side, [0.01, -0.21, -0.026], [0.062 * lr, 0.17, (0.048 + 0.012 * musc) * lr], 0.03, TAG_DETAIL);
    El(th, side, [0, -0.2, 0.028], [0.056 * lr, 0.16, 0.048 * lr], 0.03, TAG_DETAIL);
    El(th, side, [-0.034, -0.085, 0.0], [0.05 * lr, 0.1, 0.058 * lr], 0.04);
    El(th, side, [-0.03 + kneeL[0] * 0.8, -0.35, -0.022], [0.034 * lr, 0.06, 0.034 * lr], 0.03, TAG_DETAIL);
    if (w) El(th, side, [0.036, -0.07, 0.012], [0.058, 0.1, 0.07], 0.05);
    El(sh, side, [0, 0.008, -0.04], [0.024, 0.028, 0.016], 0.02, 0, null, th, 0.5);
    Cl(sh, side, [0, 0.0, 0], ankL, 0.046 * lr, 0.029 * lr, 0.03);
    El(sh, side, [0.007, -0.115, 0.03], [0.044 * lr, 0.095, 0.044 * lr], 0.03);
    El(sh, side, [-0.014, -0.14, 0.028], [0.042 * lr, 0.09, 0.042 * lr], 0.03);
    Cl(sh, side, [0, -0.3, 0.034], [ankL[0], ankL[1] + 0.03, 0.05], 0.013, 0.012, 0.025);
    El(sh, side, [ankL[0] + 0.021, ankL[1] + 0.002, 0.016], [0.011, 0.014, 0.011], 0.012, TAG_DETAIL);
    El(sh, side, [ankL[0] - 0.02, ankL[1] + 0.008, 0.014], [0.011, 0.014, 0.011], 0.012, TAG_DETAIL);
    // Fuß (Fuß-Rahmen, Ursprung Knöchel)
    const fs = w ? 0.92 : 1;
    const F = (c) => [c[0] * fs, c[1] - (c[1] < -0.02 ? 0 : 0), c[2] * fs];
    add(sphere(BF(ft), V([0, 0, 0]), 0.03 * s * fs), ft, 0.02);
    El(ft, side, F([0, -0.04, 0.036]), [0.03 * fs, 0.034, 0.036 * fs], 0.02);
    Bl(ft, side, F([0.004, -0.046, -0.058]), [0.024 * fs, 0.012, 0.074 * fs], 0.016 * fs, 0.025, 0, [-0.1, 0, 0]);
    El(ft, side, F([0, -0.024, -0.04]), [0.03 * fs, 0.022, 0.06 * fs], 0.025, 0, [0.38, 0, 0]);
    El(ft, side, F([-0.004, -0.052, -0.13]), [0.045 * fs, 0.019, 0.026 * fs], 0.02, 0, null, to, 0.4);
    // Zehen (Zehen-Rahmen, Ursprung Fußballen)
    const toes = [[-0.025, 0.06, 0.0124], [-0.005, 0.045, 0.0086], [0.0105, 0.04, 0.0082], [0.0245, 0.034, 0.0078], [0.036, 0.028, 0.0072]];
    for (const [x, len, r] of toes) {
      Cl(to, side, F([x * 0.85, -0.004, 0.012]), F([x, -0.008, -len]), r * fs, r * 0.92 * fs, 0.006, TAG_FINGERS);
    }
  }
  // ----- Kopf -----
  addHeadPrims(S, P, skel, add);
  return S;
}

// ---------- Netz-Erzeugung in Bereichen ----------
// Schnitte: Hals, Handgelenke, Knöchel (Ebenen in Knochenrahmen)
function cutPlanes(P, skel) {
  const s = P.s;
  const planes = [];
  const yNeck = (P.headY - 0.088) * s;
  planes.push({ kind: 'head', n: new THREE.Vector3(0, 1, 0), p: new THREE.Vector3(0, yNeck, 0), r: 0.3 * s });
  for (const S_ of ['L', 'R']) {
    const fa = skel.bind[B['forearm' + S_]];
    const n = new THREE.Vector3(0, -1, 0).transformDirection(fa);
    const p = new THREE.Vector3(0, -(P.forearm - 0.012) * s, 0).applyMatrix4(fa);
    planes.push({ kind: 'hand' + S_, n, p, r: 0.21 * s });
    const n2 = new THREE.Vector3(0, -1, 0);
    const p2 = new THREE.Vector3((S_ === 'L' ? -1 : 1) * P.ankleX * s, (P.ankleY + 0.07) * s, 0);
    planes.push({ kind: 'foot' + S_, n: n2, p: p2, r: 0.26 * s });
  }
  return planes;
}
const planeDist = (pl, x, y, z) => (x - pl.p.x) * pl.n.x + (y - pl.p.y) * pl.n.y + (z - pl.p.z) * pl.n.z;

export const OVERLAP = 0.016;

// Feld für einen Bereich: 'body' (ohne Kopf/Hände/Füße) oder ein Teil
function regionField(shape, planes, part, s) {
  const ov = OVERLAP * s;
  if (part === 'body') {
    return (x, y, z) => {
      let d = shape.eval(x, y, z);
      let cut = -1e9, taper = 0;
      for (const pl of planes) {
        const dx = x - pl.p.x, dy = y - pl.p.y, dz = z - pl.p.z;
        if (dx * dx + dy * dy + dz * dz > pl.r * pl.r) continue;
        const pd = planeDist(pl, x, y, z);
        if (pd > cut) cut = pd;
        taper += 0.0012 * smooth(-ov, 0, pd);
      }
      return Math.max(d + taper, cut);
    };
  }
  const pl = planes.find((q) => q.kind === part);
  return (x, y, z) => Math.max(shape.eval(x, y, z), -(planeDist(pl, x, y, z) + ov));
}

// Gewichte → Attribute; Unterarm-Verdrehung auf twist-Knochen verteilen
export function skinAttributes(pos, shape, skel, P, custom = null) {
  const n = pos.length / 3;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const oi = [0, 0, 0, 0], ow = [0, 0, 0, 0];
  const acc = new Float64Array(64);
  const fa = { L: skel.bind[B.forearmL], R: skel.bind[B.forearmR] };
  const faInv = { L: skel.inv[B.forearmL], R: skel.inv[B.forearmR] };
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (custom && custom(x, y, z, oi, ow)) { /* eigene Gewichte */ }
    else shape.weights(x, y, z, related, oi, ow, 0.035 * P.s);
    // Verdrehung
    acc.fill(0);
    for (let j = 0; j < 4; j++) acc[oi[j]] += ow[j];
    for (const S_ of ['L', 'R']) {
      const f = B['forearm' + S_];
      if (acc[f] > 0) {
        v.set(x, y, z).applyMatrix4(faInv[S_]);
        const t = clamp(-v.y / (P.forearm * P.s), 0, 1);
        const tw = smooth(0.25, 0.95, t);
        acc[B['twist' + S_]] += acc[f] * tw;
        acc[f] *= 1 - tw;
      }
    }
    let cnt = 0;
    for (let b = 0; b < 64 && cnt < 64; b++) if (acc[b] > 0) cnt++;
    // Top 4
    const tmpI = [0, 0, 0, 0], tmpW = [0, 0, 0, 0];
    for (let b = 0; b < 64; b++) {
      const wv = acc[b];
      if (wv <= tmpW[3]) continue;
      let j = 3;
      while (j > 0 && tmpW[j - 1] < wv) { tmpW[j] = tmpW[j - 1]; tmpI[j] = tmpI[j - 1]; j--; }
      tmpW[j] = wv; tmpI[j] = b;
    }
    const sum = tmpW[0] + tmpW[1] + tmpW[2] + tmpW[3] || 1;
    for (let j = 0; j < 4; j++) { si[i * 4 + j] = tmpI[j]; sw[i * 4 + j] = tmpW[j] / sum; }
  }
  return { si, sw };
}

export function normalsFromShape(pos, shape) {
  const n = new Float32Array(pos.length);
  const g = [0, 0, 0];
  for (let i = 0; i < pos.length; i += 3) {
    shape.grad(pos[i], pos[i + 1], pos[i + 2], g);
    n[i] = g[0]; n[i + 1] = g[1]; n[i + 2] = g[2];
  }
  return n;
}

// Netze aller Körperbereiche. Ergebnis: { body, head, handR, handL, footR, footL } je {pos, idx}
export function meshBody(shape, P, skel, q = 1) {
  const s = P.s;
  const planes = cutPlanes(P, skel);
  const out = {};
  const projector = (fn) => {
    const g = [0, 0, 0];
    return (p) => {
      for (let it = 0; it < 2; it++) {
        const d = fn(p[0], p[1], p[2]);
        if (Math.abs(d) < 2e-5) break;
        const e = 0.0006;
        const gx = fn(p[0] + e, p[1], p[2]) - fn(p[0] - e, p[1], p[2]);
        const gy = fn(p[0], p[1] + e, p[2]) - fn(p[0], p[1] - e, p[2]);
        const gz = fn(p[0], p[1], p[2] + e) - fn(p[0], p[1], p[2] - e);
        const l = Math.hypot(gx, gy, gz) || 1;
        p[0] -= gx / l * d; p[1] -= gy / l * d; p[2] -= gz / l * d;
      }
      return p;
    };
  };
  // Rumpf + Glieder
  {
    const fn = regionField(shape, planes, 'body', s);
    const m = polygonize(fn, { min: [-0.62 * s, 0.03 * s, -0.2 * s], max: [0.62 * s, (P.headY - 0.07) * s, 0.22 * s], h: 0.0165 * s });
    const imp = (x, y, z) => {
      // Gelenke dichter
      let f = 1;
      for (const j of [B.forearmL, B.forearmR, B.shinL, B.shinR, B.upperArmL, B.upperArmR, B.thighL, B.thighR]) {
        const p = skel.world[j];
        const d = Math.hypot(x - p.x, y - p.y, z - p.z);
        f += 3 * Math.max(0, 1 - d / (0.09 * s));
      }
      return f;
    };
    out.body = decimate(m.pos, m.idx, Math.round(3200 * q), { importance: imp, project: projector(fn) });
  }
  // Kopf
  {
    const fn = regionField(shape, planes, 'head', s);
    const hp = skel.world[B.head];
    const m = polygonize(fn, { min: [-0.105 * s, hp.y - 0.11 * s, -0.15 * s], max: [0.105 * s, hp.y + 0.2 * s, 0.135 * s], h: 0.0034 * s });
    const E = new THREE.Vector3(0, 0.056 * s, -0.071 * s).add(hp);
    const imp = (x, y, z) => {
      const d = Math.hypot(x - E.x, (y - E.y) * 0.8 + 0.03 * s, z - E.z);
      return 1 + 5 * Math.max(0, 1 - d / (0.075 * s)) * (z < E.z + 0.04 * s ? 1 : 0.2);
    };
    out.head = decimate(m.pos, m.idx, Math.round(1900 * q), { importance: imp, project: projector(fn) });
  }
  // Hand (rechts, dann spiegeln)
  {
    const fn = regionField(shape, planes, 'handR', s);
    const fr = skel.bind[B.handR];
    const m = polygonize(fn, { frame: fr, min: [-0.04 * s, -0.215 * s, -0.08 * s], max: [0.04 * s, 0.035 * s, 0.05 * s], h: 0.0027 * s });
    out.handR = decimate(m.pos, m.idx, Math.round(480 * q), { project: projector(fn) });
    out.handL = mirrorX(out.handR);
  }
  // Fuß
  {
    const fn = regionField(shape, planes, 'footR', s);
    const fr = skel.bind[B.footR];
    const m = polygonize(fn, { frame: fr, min: [-0.065 * s, -(P.ankleY + 0.01) * s, -0.235 * s], max: [0.065 * s, 0.1 * s, 0.085 * s], h: 0.0052 * s });
    out.footR = decimate(m.pos, m.idx, Math.round(300 * q), { project: projector(fn) });
    out.footL = mirrorX(out.footR);
  }
  return out;
}
