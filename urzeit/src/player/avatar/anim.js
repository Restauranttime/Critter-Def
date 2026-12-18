// Prozedurale Animation der Spielfigur.
// Ebenen: Fortbewegung (Stehen/Gehen/Rennen/Schleichen, Luft, Schwimmen, Reiten, Liegen) + Aktionen (Oberkörper,
// Hand-Ziele per IK) + Füße per IK (Phase über zurückgelegte Strecke → Sohlen rutschen nicht) + Haare, Blinzeln.
import * as THREE from 'three';
import { B, NB, clamp } from './skeleton.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, tgt, rate, dt) => cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
const TAU = Math.PI * 2;

// Euler-Reihenfolgen je Knochen: Glieder 'ZXY', Rumpf 'YXZ'
const ORDER = [];
for (let i = 0; i < NB; i++) ORDER.push('YXZ');
for (const n of ['upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'clav', 'fingers', 'fingers2', 'thumb', 'toes', 'twist']) {
  for (const s of ['L', 'R']) ORDER[B[n + s]] = 'ZXY';
}

// ---------- Angriffe / Aktionen ----------
// Dauer (s) und Trefferzeitpunkt (Anteil 0..1)
export const ATTACKS = {
  faust: { duration: 0.46, hitAt: 0.45 },
  einhand: { duration: 0.62, hitAt: 0.47 },
  zweihand: { duration: 0.95, hitAt: 0.56 },
  speer: { duration: 0.62, hitAt: 0.44 },
  fackel: { duration: 0.6, hitAt: 0.47 },
  wurf: { duration: 0.72, hitAt: 0.56 },
  bogen: { duration: 0.55, hitAt: 0.62 },
  schusswaffe: { duration: 0.4, hitAt: 0.1 },
};
const ACTION_DUR = { harvest: 0.72, throw: 0.72, shoot: 0.45, eat: 1.3, drink: 1.5, build: 0.85, pickup: 0.9, jump: 0.5 };

// Griffrahmen an der Hand: Ursprung in der geschlossenen Faust, +Y = Daumenrichtung (Stiel), −Z = Fingerrichtung
export function gripFrame(P) {
  const s = P.s * (P.w ? 0.93 : 1);
  const quat = new Q().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2);
  return { pos: new V3(-0.016 * s, -0.078 * s, -0.002 * s), quat, quatL: quat.clone() };
}

// Schlüsselbilder: t (0..1), p = Griffposition (Raum siehe space), r = Griff-Euler (Gegenstand: +Y Stiel, −Z Klinge/Mündung),
// sp = [x,y,z] Brust/Rücken-Zusatz, l = linke Hand: 'shaft' (am Stiel, Abstand d) | [x,y,z] | null, d, hip = Becken-Absenkung
const TR = {
  holdNone: null,
  // --- Halten (ohne Aktion) ---
  hold_einhand: { space: 'chest', keys: [{ t: 0, p: [0.215, -0.47, -0.05], r: [-1.25, 0.05, 0.12] }] },
  hold_zweihand: { space: 'chest', keys: [{ t: 0, p: [0.17, 0.0, -0.13], r: [0.95, -0.1, -0.35] }] },
  hold_speer: { space: 'chest', keys: [{ t: 0, p: [0.2, -0.38, -0.12], r: [-0.25, 0, 0.05] }] },
  hold_fackel: { space: 'chest', keys: [{ t: 0, p: [0.23, -0.13, -0.33], r: [-0.12, 0, 0.05] }] },
  hold_wurf: { space: 'chest', keys: [{ t: 0, p: [0.215, -0.45, -0.07], r: [-1.3, 0, 0.1] }] },
  hold_schusswaffe: { space: 'chest', keys: [{ t: 0, p: [0.17, -0.2, -0.2], r: [0.75, 0.15, 0.55], l: [-0.06, -0.02, -0.36] }] },
  hold_bogen: { space: 'chest', left: true, keys: [{ t: 0, p: [-0.215, -0.44, -0.06], r: [-1.35, 0, -0.1] }] },
  // --- Angriffe ---
  atk_faust: {
    space: 'chest', keys: [
      { t: 0, p: [0.13, 0.04, -0.24], r: [-1.3, 0, 0.5], l: [-0.11, 0.08, -0.24], sp: [0, 0, 0] },
      { t: 0.25, p: [0.16, 0.02, -0.14], r: [-1.3, 0, 0.5], l: [-0.1, 0.1, -0.26], sp: [0.03, -0.22, 0] },
      { t: 0.45, p: [0.02, 0.12, -0.58], r: [-1.45, 0, 0.25], l: [-0.1, 0.1, -0.2], sp: [-0.06, 0.32, 0] },
      { t: 0.62, p: [0.06, 0.1, -0.5], r: [-1.4, 0, 0.3], l: [-0.1, 0.1, -0.22], sp: [-0.04, 0.22, 0] },
      { t: 1, p: [0.13, 0.04, -0.24], r: [-1.3, 0, 0.5], l: [-0.11, 0.08, -0.24], sp: [0, 0, 0] },
    ],
  },
  atk_einhand: {
    space: 'chest', keys: [
      { t: 0, p: [0.22, -0.2, -0.32], r: [-0.6, 0, 0], sp: [0, 0, 0] },
      { t: 0.3, p: [0.24, 0.27, 0.02], r: [1.15, 0, -0.35], sp: [0.12, -0.4, 0.05] },
      { t: 0.47, p: [0.03, -0.08, -0.56], r: [-1.2, 0, 0.35], sp: [-0.28, 0.32, 0] },
      { t: 0.64, p: [-0.06, -0.3, -0.42], r: [-1.6, 0, 0.5], sp: [-0.32, 0.38, 0] },
      { t: 1, p: [0.22, -0.2, -0.32], r: [-0.6, 0, 0], sp: [0, 0, 0] },
    ],
  },
  atk_zweihand: {
    space: 'chest', keys: [
      { t: 0, p: [0.12, -0.18, -0.33], r: [-0.45, 0, 0.6], l: 'shaft', d: -0.24, sp: [0, 0, 0] },
      { t: 0.36, p: [0.3, 0.28, 0.1], r: [1.3, -0.3, -0.55], l: 'shaft', d: -0.26, sp: [0.12, -0.62, 0.05] },
      { t: 0.56, p: [0.02, -0.12, -0.56], r: [-1.15, 0, 0.6], l: 'shaft', d: -0.26, sp: [-0.35, 0.45, 0] },
      { t: 0.74, p: [-0.24, -0.4, -0.3], r: [-1.7, 0.4, 1.0], l: 'shaft', d: -0.24, sp: [-0.4, 0.7, 0] },
      { t: 1, p: [0.12, -0.18, -0.33], r: [-0.45, 0, 0.6], l: 'shaft', d: -0.24, sp: [0, 0, 0] },
    ],
  },
  atk_speer: {
    space: 'chest', keys: [
      { t: 0, p: [0.16, -0.24, -0.08], r: [-1.42, 0, 0.05], l: 'shaft', d: 0.4, sp: [0, -0.15, 0] },
      { t: 0.26, p: [0.19, -0.19, 0.1], r: [-1.45, 0, 0.05], l: 'shaft', d: 0.38, sp: [0.05, -0.3, 0] },
      { t: 0.44, p: [0.06, -0.12, -0.52], r: [-1.55, 0, 0.02], l: 'shaft', d: 0.36, sp: [-0.25, 0.25, 0] },
      { t: 0.62, p: [0.07, -0.13, -0.46], r: [-1.55, 0, 0.02], l: 'shaft', d: 0.36, sp: [-0.2, 0.2, 0] },
      { t: 1, p: [0.16, -0.24, -0.08], r: [-1.42, 0, 0.05], l: 'shaft', d: 0.4, sp: [0, -0.15, 0] },
    ],
  },
  atk_wurf: {
    space: 'chest', keys: [
      { t: 0, p: [0.22, -0.2, -0.3], r: [-0.8, 0, 0], sp: [0, 0, 0] },
      { t: 0.36, p: [0.3, 0.3, 0.22], r: [-1.2, 0, 0], l: [-0.2, 0.1, -0.4], sp: [0.15, -0.5, 0.08] },
      { t: 0.56, p: [0.12, 0.22, -0.5], r: [-1.5, 0, 0], l: [-0.18, -0.2, -0.1], sp: [-0.2, 0.35, 0] },
      { t: 0.78, p: [-0.1, -0.25, -0.42], r: [-1.9, 0, 0.3], l: [-0.22, -0.35, 0.05], sp: [-0.35, 0.45, 0] },
      { t: 1, p: [0.22, -0.2, -0.3], r: [-0.8, 0, 0], sp: [0, 0, 0] },
    ],
  },
  // Bogen: links hält den Bogen (Ziel-Raum), rechts zieht die Sehne
  aim_bogen: {
    space: 'aim', left: true, keys: [{ t: 0, p: [-0.04, 0.1, -0.62], r: [0, 0, -0.12], rr: [0.05, 0.2, -0.04], sp: [0, -0.5, 0] }],
  },
  atk_bogen: {
    space: 'aim', left: true, keys: [
      { t: 0, p: [-0.06, -0.05, -0.5], r: [0, 0, -0.1], rr: [-0.02, 0.05, -0.42], sp: [0, -0.4, 0] },
      { t: 0.5, p: [-0.04, 0.1, -0.62], r: [0, 0, -0.12], rr: [0.05, 0.2, -0.04], sp: [0, -0.5, 0] },
      { t: 0.62, p: [-0.04, 0.1, -0.62], r: [0, 0, -0.12], rr: [0.08, 0.22, 0.06], sp: [0, -0.5, 0] },
      { t: 1, p: [-0.05, 0.02, -0.55], r: [0, 0, -0.1], rr: [0.08, 0.05, -0.3], sp: [0, -0.42, 0] },
    ],
  },
  shoot_bogen: {
    space: 'aim', left: true, keys: [
      { t: 0, p: [-0.04, 0.1, -0.62], r: [0, 0, -0.12], rr: [0.05, 0.2, -0.04], sp: [0, -0.5, 0] },
      { t: 0.15, p: [-0.04, 0.11, -0.64], r: [0, 0, -0.12], rr: [0.12, 0.22, 0.08], sp: [0, -0.52, 0] },
      { t: 1, p: [-0.04, 0.1, -0.62], r: [0, 0, -0.12], rr: [0.06, 0.12, -0.2], sp: [0, -0.48, 0] },
    ],
  },
  aim_schusswaffe: { space: 'aim', keys: [{ t: 0, p: [0.075, 0.115, -0.2], r: [0, 0, 0], l: [0.02, 0.085, -0.5], sp: [0, -0.12, 0], head: [-0.08, -0.08, -0.1] }] },
  shoot_schusswaffe: {
    space: 'aim', keys: [
      { t: 0, p: [0.075, 0.115, -0.2], r: [0, 0, 0], l: [0.02, 0.085, -0.5], sp: [0, -0.12, 0], head: [-0.08, -0.08, -0.1] },
      { t: 0.1, p: [0.08, 0.15, -0.12], r: [0.22, 0, 0], l: [0.025, 0.13, -0.42], sp: [0.08, -0.12, 0], head: [-0.02, -0.08, -0.1] },
      { t: 1, p: [0.075, 0.115, -0.2], r: [0, 0, 0], l: [0.02, 0.085, -0.5], sp: [0, -0.12, 0], head: [-0.08, -0.08, -0.1] },
    ],
  },
  aim_wurf: { space: 'aim', keys: [{ t: 0, p: [0.27, 0.27, 0.16], r: [-1.35, 0, 0], l: [-0.22, 0.12, -0.42], sp: [0.08, -0.45, 0.05] }] },
  aim_speer: { space: 'aim', keys: [{ t: 0, p: [0.26, 0.26, 0.14], r: [-1.5, 0, 0], l: [-0.22, 0.12, -0.42], sp: [0.08, -0.45, 0.05] }] },
  aim_einhand: { space: 'chest', keys: [{ t: 0, p: [0.2, -0.08, -0.36], r: [-0.25, 0, 0.25], l: [-0.14, 0.0, -0.3], sp: [-0.08, -0.15, 0] }] },
  aim_zweihand: { space: 'chest', keys: [{ t: 0, p: [0.1, -0.12, -0.36], r: [-0.25, 0, 0.55], l: 'shaft', d: -0.24, sp: [-0.08, -0.15, 0] }] },
  aim_faust: { space: 'chest', keys: [{ t: 0, p: [0.12, 0.06, -0.26], r: [-1.3, 0, 0.5], l: [-0.11, 0.1, -0.24], sp: [-0.05, -0.1, 0] }] },
  // --- Abbauen (Hacken) ---
  harvest_tool: {
    space: 'chest', keys: [
      { t: 0, p: [0.2, -0.15, -0.36], r: [-0.5, 0, 0.1], sp: [-0.15, 0, 0] },
      { t: 0.35, p: [0.25, 0.2, -0.08], r: [0.95, 0, -0.2], sp: [0.0, -0.3, 0] },
      { t: 0.55, p: [0.06, -0.36, -0.5], r: [-1.25, 0, 0.3], sp: [-0.45, 0.25, 0] },
      { t: 0.7, p: [0.05, -0.38, -0.46], r: [-1.3, 0, 0.3], sp: [-0.45, 0.25, 0] },
      { t: 1, p: [0.2, -0.15, -0.36], r: [-0.5, 0, 0.1], sp: [-0.15, 0, 0] },
    ],
  },
  harvest_hand: {
    space: 'chest', keys: [
      { t: 0, p: [0.18, -0.3, -0.3], r: [-1.4, 0, 0], sp: [-0.2, 0, 0], open: 1 },
      { t: 0.4, p: [0.1, -0.45, -0.5], r: [-1.6, 0, 0.4], l: [-0.12, -0.4, -0.45], sp: [-0.5, 0.1, 0], open: 1 },
      { t: 0.6, p: [0.12, -0.42, -0.46], r: [-1.6, 0, 0.4], l: [-0.12, -0.38, -0.42], sp: [-0.5, 0.1, 0], open: 0 },
      { t: 1, p: [0.18, -0.3, -0.3], r: [-1.4, 0, 0], sp: [-0.2, 0, 0], open: 0 },
    ],
  },
  throw: null, // = atk_wurf
  eat: {
    space: 'chest', keys: [
      { t: 0, p: [0.2, -0.3, -0.25], r: [-1.2, 0, 0.3], sp: [0, 0, 0] },
      { t: 0.3, p: [0.035, 0.34, -0.15], r: [-0.4, 0.3, 1.1], sp: [-0.05, 0.05, 0], head: [-0.15, 0, 0] },
      { t: 0.45, p: [0.03, 0.33, -0.13], r: [-0.4, 0.3, 1.1], sp: [-0.05, 0.05, 0], head: [-0.1, 0, 0] },
      { t: 0.6, p: [0.05, 0.31, -0.16], r: [-0.4, 0.3, 1.1], sp: [-0.05, 0.05, 0], head: [-0.15, 0, 0] },
      { t: 1, p: [0.2, -0.3, -0.25], r: [-1.2, 0, 0.3], sp: [0, 0, 0] },
    ],
  },
  drink: {
    space: 'chest', keys: [
      { t: 0, p: [0.2, -0.3, -0.25], r: [-1.2, 0, 0.3], sp: [0, 0, 0] },
      { t: 0.3, p: [0.03, 0.36, -0.12], r: [0.5, 0.3, 1.3], sp: [0.12, 0, 0], head: [0.4, 0, 0] },
      { t: 0.75, p: [0.03, 0.37, -0.1], r: [0.8, 0.3, 1.3], sp: [0.15, 0, 0], head: [0.5, 0, 0] },
      { t: 1, p: [0.2, -0.3, -0.25], r: [-1.2, 0, 0.3], sp: [0, 0, 0] },
    ],
  },
  build: {
    space: 'chest', keys: [
      { t: 0, p: [0.13, -0.18, -0.4], r: [-1.5, 0, 0.4], l: [-0.13, -0.18, -0.4], sp: [-0.1, 0, 0], open: 1 },
      { t: 0.5, p: [0.13, -0.32, -0.5], r: [-1.6, 0, 0.4], l: [-0.13, -0.32, -0.5], sp: [-0.3, 0, 0], open: 1 },
      { t: 1, p: [0.13, -0.18, -0.4], r: [-1.5, 0, 0.4], l: [-0.13, -0.18, -0.4], sp: [-0.1, 0, 0], open: 1 },
    ],
  },
  pickup: {
    space: 'root', keys: [
      { t: 0, p: [0.22, 0.72, -0.12], r: [-1.4, 0, 0.1], sp: [0, 0, 0], hip: 0, open: 1 },
      { t: 0.45, p: [0.14, 0.1, -0.38], r: [-1.9, 0, 0.4], sp: [-0.55, 0.15, 0], hip: 0.36, open: 1 },
      { t: 0.55, p: [0.14, 0.1, -0.38], r: [-1.9, 0, 0.4], sp: [-0.55, 0.15, 0], hip: 0.36, open: 0 },
      { t: 1, p: [0.22, 0.72, -0.12], r: [-1.4, 0, 0.1], sp: [0, 0, 0], hip: 0, open: 0 },
    ],
  },
  shoot_other: {
    space: 'chest', keys: [
      { t: 0, p: [0.2, -0.1, -0.4], r: [-0.4, 0, 0], sp: [0, 0, 0] },
      { t: 0.15, p: [0.2, -0.02, -0.32], r: [0.0, 0, 0], sp: [0.08, 0, 0] },
      { t: 1, p: [0.2, -0.1, -0.4], r: [-0.4, 0, 0], sp: [0, 0, 0] },
    ],
  },
};
TR.throw = TR.atk_wurf;
TR.atk_fackel = TR.atk_einhand;
TR.atk_schusswaffe = TR.shoot_schusswaffe;
TR.aim_fackel = TR.aim_einhand;
// Ich-Sicht: Haltepositionen so, dass Hände und Gegenstand unten im Bild liegen (Raum 'chest', in der Ich-Sicht angehoben)
const FP_HOLD = {
  faust: { space: 'chest', keys: [{ t: 0, p: [0.2, -0.1, -0.4], r: [-1.25, 0, 0.45], l: [-0.2, -0.1, -0.4] }] },
  einhand: { space: 'chest', keys: [{ t: 0, p: [0.2, -0.03, -0.44], r: [-0.75, 0.35, 0.15] }] },
  zweihand: { space: 'chest', keys: [{ t: 0, p: [0.15, -0.08, -0.42], r: [-0.55, 0.3, 0.55], l: 'shaft', d: -0.16 }] },
  speer: { space: 'chest', keys: [{ t: 0, p: [0.18, -0.08, -0.36], r: [-1.45, 0.06, 0], l: 'shaft', d: 0.3 }] },
  fackel: { space: 'chest', keys: [{ t: 0, p: [0.22, -0.02, -0.45], r: [-0.18, 0, 0.06] }] },
  wurf: { space: 'chest', keys: [{ t: 0, p: [0.2, -0.04, -0.42], r: [-0.6, 0.1, 0.15] }] },
  schusswaffe: { space: 'chest', keys: [{ t: 0, p: [0.13, 0.02, -0.42], r: [0, 0, 0], l: [-0.01, -0.02, -0.56] }] },
  bogen: { space: 'chest', left: true, keys: [{ t: 0, p: [-0.16, 0.0, -0.5], r: [0, 0, -0.25] }] },
};

function trackFor(action, kind) {
  const k = kind || 'faust';
  switch (action) {
    case 'attack': return { tr: TR['atk_' + k] || TR.atk_einhand, dur: (ATTACKS[k] || ATTACKS.einhand).duration, loop: false };
    case 'aim': return { tr: TR['aim_' + k] || TR.aim_faust, dur: 1, loop: false, hold: true };
    case 'shoot': return { tr: k === 'bogen' ? TR.shoot_bogen : k === 'schusswaffe' ? TR.shoot_schusswaffe : TR.shoot_other, dur: ACTION_DUR.shoot, loop: false };
    case 'throw': return { tr: TR.atk_wurf, dur: ACTION_DUR.throw, loop: false };
    case 'harvest': return { tr: kind && kind !== 'bogen' && kind !== 'schusswaffe' ? TR.harvest_tool : TR.harvest_hand, dur: ACTION_DUR.harvest, loop: true };
    case 'eat': return { tr: TR.eat, dur: ACTION_DUR.eat, loop: true };
    case 'drink': return { tr: TR.drink, dur: ACTION_DUR.drink, loop: true };
    case 'build': return { tr: TR.build, dur: ACTION_DUR.build, loop: true };
    case 'pickup': return { tr: TR.pickup, dur: ACTION_DUR.pickup, loop: false };
  }
  return null;
}

// Schlüsselbilder auswerten (weiche Übergänge)
const _kv = { p: [0, 0, 0], r: [0, 0, 0], rr: null, l: null, d: 0, sp: [0, 0, 0], head: [0, 0, 0], hip: 0, open: 0, lShaft: false };
function evalTrack(tr, u) {
  const K = tr.keys;
  let i = 0;
  while (i < K.length - 1 && K[i + 1].t <= u) i++;
  const a = K[i], b = K[Math.min(K.length - 1, i + 1)];
  let f = b.t > a.t ? clamp((u - a.t) / (b.t - a.t), 0, 1) : 0;
  f = f * f * (3 - 2 * f);
  const L3 = (x, y, out) => { for (let k = 0; k < 3; k++) out[k] = lerp(x ? x[k] : 0, y ? y[k] : 0, f); return out; };
  const o = _kv;
  L3(a.p, b.p, o.p); L3(a.r, b.r, o.r); L3(a.sp, b.sp, o.sp); L3(a.head, b.head, o.head);
  o.rr = a.rr ? L3(a.rr, b.rr, o.rrBuf || (o.rrBuf = [0, 0, 0])) : null;
  o.hip = lerp(a.hip || 0, b.hip || 0, f);
  o.open = lerp(a.open || 0, b.open || 0, f);
  o.lShaft = a.l === 'shaft';
  o.d = lerp(a.d || 0, b.d || 0, f);
  if (Array.isArray(a.l)) o.l = L3(a.l, Array.isArray(b.l) ? b.l : a.l, o.lBuf || (o.lBuf = [0, 0, 0]));
  else o.l = null;
  return o;
}
export { evalTrack, trackFor, TR };

// ---------- Hilfen ----------
const _e = new THREE.Euler(), _q = new Q(), _q2 = new Q(), _q3 = new Q(), _m = new THREE.Matrix4();
const _A = new V3(), _Bv = new V3(), _C = new V3(), _T = new V3(), _v1 = new V3(), _v2 = new V3(), _v3 = new V3(), _ax = new V3();

function rotateWorld(bone, axis, angle) {
  if (Math.abs(angle) < 1e-6) return;
  _q.setFromAxisAngle(axis, angle);
  bone.getWorldQuaternion(_q2);
  _q2.premultiply(_q);
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q2));
  bone.updateMatrixWorld(true);
}
export function setWorldQuat(bone, qw) {
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3).multiply(qw);
  bone.updateMatrixWorld(true);
}
const angleBetween = (a, b) => { const l = a.length() * b.length(); return l < 1e-12 ? 0 : Math.acos(clamp(a.dot(b) / l, -1, 1)); };

// Zwei-Knochen-IK (Oberarm/Unterarm/Hand oder Oberschenkel/Schienbein/Fuß), target/pole in Welt
const _sv = [new Q(), new Q()];
export function ik2(upper, lower, end, target, pole, w = 1) {
  if (w <= 0.001) return;
  _sv[0].copy(upper.quaternion); _sv[1].copy(lower.quaternion);
  upper.getWorldPosition(_A); lower.getWorldPosition(_Bv); end.getWorldPosition(_C);
  const lab = _A.distanceTo(_Bv), lcb = _Bv.distanceTo(_C);
  const lat = clamp(_A.distanceTo(target), Math.abs(lab - lcb) + 1e-3, lab + lcb - 1e-4);
  // 1) Gelenkwinkel
  const ba = _v1.subVectors(_A, _Bv), bc = _v2.subVectors(_C, _Bv);
  const cur = angleBetween(ba, bc);
  const want = Math.acos(clamp((lab * lab + lcb * lcb - lat * lat) / (2 * lab * lcb), -1, 1));
  _ax.crossVectors(ba, bc);
  if (_ax.lengthSq() < 1e-10) { _v3.subVectors(pole, _Bv); _ax.crossVectors(ba, _v3); }
  if (_ax.lengthSq() > 1e-12) { _ax.normalize(); rotateWorld(lower, _ax, want - cur); }
  // 2) Schwenken
  end.getWorldPosition(_C);
  const ac = _v1.subVectors(_C, _A), at = _v2.subVectors(target, _A);
  _ax.crossVectors(ac, at);
  if (_ax.lengthSq() > 1e-12) { _ax.normalize(); rotateWorld(upper, _ax, angleBetween(ac, at)); }
  // 3) Gelenk zur Pol-Richtung drehen
  lower.getWorldPosition(_Bv);
  _ax.subVectors(target, _A).normalize();
  const e = _v1.subVectors(_Bv, _A); e.addScaledVector(_ax, -e.dot(_ax));
  const p = _v2.subVectors(pole, _A); p.addScaledVector(_ax, -p.dot(_ax));
  if (e.lengthSq() > 1e-10 && p.lengthSq() > 1e-10) {
    const ang = Math.atan2(_v3.crossVectors(e, p).dot(_ax), e.dot(p));
    rotateWorld(upper, _ax, ang);
  }
  if (w < 0.999) {
    upper.quaternion.slerpQuaternions(_sv[0], upper.quaternion.clone(), w);
    lower.quaternion.slerpQuaternions(_sv[1], lower.quaternion.clone(), w);
    upper.updateMatrixWorld(true);
  }
}

// Kleine Rauschfunktion (glatt, 1D)
function vnoise(x, seed) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const s = Math.sin((n + seed * 57.13) * 127.1) * 43758.5453; return s - Math.floor(s); };
  const u = f * f * (3 - 2 * f);
  return lerp(h(i), h(i + 1), u) * 2 - 1;
}

// ---------- Animator ----------
const _mFP = new THREE.Matrix4();
export class Animator {
  constructor(av) {
    this.av = av;
    this.rot = new Float32Array(NB * 3);
    this.tmp = new Float32Array(NB * 3);
    this.hip = new V3();
    this.phase = 0;
    this.t = 0;
    this.speedS = 0; this.crouchS = 0; this.sprintS = 0;
    this.modeW = { ground: 1, air: 0, swim: 0, ride: 0, lie: 0 };
    this.actW = 0; this.holdW = 0;
    this.act = null; this.actKind = null; this.actTime = 0; this.lastAction = 'idle'; this.lastActT = 0;
    this.punchSide = 1;
    this.airT = 0; this.landT = 1; this.landAmt = 0; this.wasGround = true;
    this.blinkT = 2; this.blink = 0;
    this.lookT = 0; this.look = new V3(); this.lookTarget = new V3(); this.eyeT = 0; this.eyeDir = new THREE.Vector2();
    this.heldKind = null;
    this.hairPts = null;
    this.feet = [{ p: new V3(), pitch: 0, toe: 0 }, { p: new V3(), pitch: 0, toe: 0 }];
    this.swimPhase = 0;
    this.fp = false;
  }
  onRebuild() { this.hairPts = null; }
  setHeld(kind) { this.heldKind = kind; }
  actionInfo(action, kind) {
    if (action === 'attack') { const a = ATTACKS[kind || 'faust'] || ATTACKS.einhand; return { duration: a.duration, hitAt: a.hitAt }; }
    const d = ACTION_DUR[action] || 0.6;
    const hit = { harvest: 0.55, throw: 0.56, shoot: 0.02, eat: 0.45, drink: 0.6, build: 0.5, pickup: 0.5 }[action] ?? 0.5;
    return { duration: d, hitAt: hit };
  }

  update(dt, st) {
    const av = this.av;
    if (!av.bones) return;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const P = av.P, s = P.s;
    const bones = av.bones, rest = av.skelData.rest;
    const action = st.action || 'idle';
    const kind = st.kind !== undefined ? st.kind : this.heldKind;
    // ---- Zustände glätten ----
    const lying = st.dead || action === 'sleep' || action === 'ko';
    const tgt = { ground: 0, air: 0, swim: 0, ride: 0, lie: 0 };
    if (lying) tgt.lie = 1;
    else if (st.riding) tgt.ride = 1;
    else if (st.swimming || st.underwater) tgt.swim = 1;
    else if (st.onGround === false || action === 'fall') tgt.air = 1;
    else tgt.ground = 1;
    const rate = lying ? 3 : tgt.air ? 9 : 7;
    let wsum = 0;
    for (const k in tgt) { this.modeW[k] = damp(this.modeW[k], tgt[k], rate, dt); wsum += this.modeW[k]; }
    for (const k in tgt) this.modeW[k] /= wsum;
    const spd = Math.max(0, st.speed || 0);
    this.speedS = damp(this.speedS, spd, 10, dt);
    this.crouchS = damp(this.crouchS, st.crouch ? 1 : 0, 8, dt);
    // Landung
    if (tgt.air) this.airT += dt;
    if (!tgt.air && !this.wasGround && this.airT > 0.15) { this.landT = 0; this.landAmt = clamp(this.airT * 0.9, 0.25, 1); }
    if (!tgt.air) this.airT = 0;
    this.wasGround = !tgt.air;
    this.landT += dt;
    // ---- Aktion ----
    const at = st.actionTime ?? 0;
    if (action !== this.lastAction || at < this.lastActT - 0.05) {
      if (action === 'attack' && (kind == null || kind === 'faust')) this.punchSide = -this.punchSide;
    }
    this.lastAction = action; this.lastActT = at;
    const tk = trackFor(action, kind);
    const actActive = !!tk && !lying;
    if (actActive) { this.act = tk; this.actKind = kind; this.actTime = at; this.actName = action; }
    else if (this.act && !this.act.hold && !this.act.loop) this.actTime += dt; // auslaufen lassen
    this.actW = damp(this.actW, actActive ? 1 : 0, actActive ? 14 : 6, dt);
    if (!actActive && this.actW < 0.01) this.act = null;
    const holdTrack = this.fp ? (FP_HOLD[kind || 'faust'] || FP_HOLD.einhand) : kind ? TR['hold_' + kind] : null;
    this.holdW = damp(this.holdW, holdTrack && !lying && !st.swimming ? 1 : 0, 8, dt);

    // ---- Grundpose ----
    const rot = this.rot; rot.fill(0);
    this.hip.set(0, 0, 0);
    this.hipRot = [0, 0, 0];
    const w = this.modeW;
    let legIK = 0;
    const acc = (fn, wt) => {
      if (wt < 0.002) return;
      const r = this.tmp; r.fill(0);
      const h = fn.call(this, r, dt, st, s);
      for (let i = 0; i < NB * 3; i++) rot[i] += r[i] * wt;
      this.hip.x += h.hip[0] * wt; this.hip.y += h.hip[1] * wt; this.hip.z += h.hip[2] * wt;
      for (let k = 0; k < 3; k++) this.hipRot[k] += h.hipRot[k] * wt;
      legIK += (h.legIK || 0) * wt;
    };
    acc(this._ground, w.ground);
    acc(this._air, w.air);
    acc(this._swim, w.swim);
    acc(this._ride, w.ride);
    acc(this._lie, w.lie);
    // Atmen, Kopf umschauen
    const breath = Math.sin(this.t * (lying ? 1.4 : 2.0 + this.speedS * 0.25));
    const live = st.dead ? 0 : 1;
    rot[B.chest * 3] += breath * 0.012 * live;
    rot[B.clavL * 3 + 2] -= breath * 0.012 * live; rot[B.clavR * 3 + 2] += breath * 0.012 * live;
    const idleW = w.ground * (1 - smooth(0.2, 1.2, this.speedS)) * (1 - this.actW) * live;
    rot[B.head * 3 + 1] += vnoise(this.t * 0.35, 1) * 0.35 * idleW;
    rot[B.head * 3] += vnoise(this.t * 0.3, 2) * 0.1 * idleW;
    rot[B.neck * 3 + 1] += vnoise(this.t * 0.35, 1) * 0.15 * idleW;

    // ---- Aktion (Oberkörper) ----
    let kv = null;
    if (this.act && this.actW > 0.001) {
      const a = this.act;
      let u = a.hold ? 0 : this.actTime / a.dur;
      u = a.loop ? u - Math.floor(u) : clamp(u, 0, 1);
      kv = evalTrack(a.tr, u);
      const aw = this.actW;
      rot[B.spine * 3] += kv.sp[0] * 0.45 * aw; rot[B.chest * 3] += kv.sp[0] * 0.55 * aw;
      rot[B.spine * 3 + 1] += kv.sp[1] * 0.4 * aw; rot[B.chest * 3 + 1] += kv.sp[1] * 0.6 * aw;
      rot[B.chest * 3 + 2] += kv.sp[2] * aw;
      rot[B.head * 3] += kv.head[0] * aw - kv.sp[0] * 0.5 * aw; rot[B.head * 3 + 1] += kv.head[1] * aw - kv.sp[1] * 0.7 * aw; rot[B.head * 3 + 2] += kv.head[2] * aw;
      // Zielen: Oberkörper folgt aimPitch
      if (a.tr.space === 'aim') {
        const ap = clamp(st.aimPitch || 0, -1.2, 1.2) * aw;
        rot[B.spine * 3] += ap * 0.3; rot[B.chest * 3] += ap * 0.4; rot[B.neck * 3] += ap * 0.15; rot[B.head * 3] += ap * 0.15;
      }
      this.hip.y -= (kv.hip || 0) * s * aw;
      // Arme für IK vorbeugen (natürliche Ellbogenrichtung)
      for (const [S_, sd] of [['L', -1], ['R', 1]]) {
        const ua = B['upperArm' + S_], fa = B['forearm' + S_];
        rot[ua * 3] = lerp(rot[ua * 3], 0.5, aw); rot[ua * 3 + 2] = lerp(rot[ua * 3 + 2], -sd * 0.45, aw);
        rot[fa * 3] = lerp(rot[fa * 3], 1.0, aw);
      }
    }
    // Arme bei gehaltenem Gegenstand ruhiger
    // ---- Auf Knochen anwenden ----
    for (let i = 0; i < NB; i++) {
      const b = bones[i], r = rest[i];
      b.position.copy(r.p);
      _e.set(rot[i * 3], rot[i * 3 + 1], rot[i * 3 + 2], ORDER[i]);
      _q.setFromEuler(_e);
      b.quaternion.copy(r.q).multiply(_q);
    }
    bones[B.hips].position.add(this.hip);
    _e.set(this.hipRot[0], this.hipRot[1], this.hipRot[2], 'YXZ');
    bones[B.hips].quaternion.premultiply(_q.setFromEuler(_e));
    av.root.updateMatrixWorld(true);

    // ---- Füße (IK) ----
    if (legIK > 0.01) {
      for (const [li, S_] of [[0, 'L'], [1, 'R']]) {
        const f = this.feet[li];
        const th = bones[B['thigh' + S_]], sh = bones[B['shin' + S_]], ft = bones[B['foot' + S_]];
        _T.copy(f.p).applyMatrix4(av.root.matrixWorld);
        const sd = li === 0 ? -1 : 1;
        // Knie zeigt nach vorn
        _v3.set(sd * (P.hipX + 0.03) * s, 0.55 * s, -1.2 * s).applyMatrix4(av.root.matrixWorld);
        ik2(th, sh, ft, _T, _v3.clone(), legIK);
        // Fuß-Neigung in Welt
        av.root.getWorldQuaternion(_q2);
        _e.set(f.pitch, f.yaw || 0, 0, 'YXZ');
        _q2.multiply(_q.setFromEuler(_e));
        const cur = ft.getWorldQuaternion(new Q());
        setWorldQuat(ft, cur.slerp(_q2, legIK));
        _e.set(f.toe * legIK, 0, 0, 'ZXY');
        bones[B['toes' + S_]].quaternion.copy(rest[B['toes' + S_]].q).multiply(_q.setFromEuler(_e));
        bones[B['toes' + S_]].updateMatrixWorld(true);
      }
    }

    // ---- Hände (IK) ----
    this._hands(dt, st, kv, kind, holdTrack);
    // ---- Finger ----
    this._fingers(st, kv, kind);
    // ---- Haare, Lider, Augen ----
    this._hair(dt, st);
    this._face(dt, st);
  }

  // Raum für Hand-Ziele → Welt
  _spaceMatrix(space, st, out) {
    const av = this.av, bones = av.bones, s = av.P.s;
    if (space === 'chest') {
      // Brustknochen, Ursprung auf Schulterhöhe-Mitte
      out.copy(bones[B.chest].matrixWorld);
      // Ich-Sicht: Handziele anheben und nach oben drehen, damit sie im Bild liegen
      if (this.fp) out.multiply(_mFP.makeRotationX(0.3).setPosition(0, 0.16 * s, -0.13 * s));
      return out;
    }
    if (space === 'aim') {
      // Wurzel-Ausrichtung, Ursprung am Brustknochen, um aimPitch geneigt
      bones[B.chest].getWorldPosition(_v1);
      av.root.getWorldQuaternion(_q2);
      _e.set(clamp(st.aimPitch || 0, -1.2, 1.2), 0, 0, 'YXZ');
      _q2.multiply(_q.setFromEuler(_e));
      out.compose(_v1, _q2, new V3(1, 1, 1));
      return out;
    }
    out.copy(av.root.matrixWorld);
    return out;
  }

  _hands(dt, st, kv, kind, holdTrack) {
    const av = this.av, bones = av.bones, s = av.P.s, P = av.P;
    const aw = kv ? this.actW : 0;
    const hw = this.holdW * (1 - aw);
    if (aw < 0.01 && hw < 0.01) return;
    const gr = gripFrame(P);
    const M = new THREE.Matrix4();
    // Ziel (Griff) aus Schlüsselbild
    let src = kv, srcSpace = kv ? this.act.tr.space : null, left = kv ? !!this.act.tr.left : false;
    let wgt = aw;
    if (!kv) { src = evalTrack(holdTrack, 0); srcSpace = holdTrack.space; left = !!holdTrack.left; wgt = hw; }
    // Gehen: Haltepose leicht schwingen
    const sw = !kv ? Math.sin(this.phase * TAU) * 0.04 * smooth(0.3, 2, this.speedS) : 0;
    this._spaceMatrix(srcSpace, st, M);
    const mirror = this.punchSide < 0 && kv && this.act.tr === TR.atk_faust;
    const p = new V3(src.p[0] * (mirror ? -1 : 1) * s, src.p[1] * s, (src.p[2] + sw) * s).applyMatrix4(M);
    _e.set(src.r[0], src.r[1] * (mirror ? -1 : 1), src.r[2] * (mirror ? -1 : 1), 'YXZ');
    const qM = new Q().setFromRotationMatrix(M);
    const gq = qM.clone().multiply(new Q().setFromEuler(_e));
    // Hand aus Griff
    const solveHand = (S_, gripPos, gripQ, w) => {
      const sd = S_ === 'L' ? -1 : 1;
      const hq = gripQ.clone().multiply((S_ === 'L' ? gr.quatL : gr.quat).clone().invert());
      const gp = new V3(gr.pos.x * sd, gr.pos.y, gr.pos.z).applyQuaternion(hq);
      const wrist = gripPos.clone().sub(gp);
      const ua = bones[B['upperArm' + S_]], fa = bones[B['forearm' + S_]], hd = bones[B['hand' + S_]];
      // Ellbogen nach außen/unten/hinten
      const pole = new V3(sd * 0.55 * s, -0.35 * s, 0.4 * s).applyMatrix4(bones[B.chest].matrixWorld);
      ik2(ua, fa, hd, wrist, pole, w);
      const cur = hd.getWorldQuaternion(new Q());
      setWorldQuat(hd, cur.slerp(hq, w));
      // Unterarm-Drehung auf den twist-Knochen verteilen
      const tw = bones[B['twist' + S_]];
      const rel = fa.getWorldQuaternion(new Q()).invert().multiply(hd.getWorldQuaternion(new Q()));
      const tq = new Q(0, rel.y, 0, rel.w).normalize();
      tw.quaternion.copy(av.skelData.rest[B['twist' + S_]].q).multiply(new Q().slerpQuaternions(new Q(), tq, 0.5));
      tw.updateMatrixWorld(true);
    };
    const mainSide = left ? 'L' : (mirror ? 'L' : 'R');
    solveHand(mainSide, p, gq, wgt);
    // Bogen: rechte Hand an der Sehne
    if (src.rr) {
      const pr = new V3(src.rr[0] * s, src.rr[1] * s, src.rr[2] * s).applyMatrix4(M);
      const q2 = qM.clone().multiply(new Q().setFromEuler(new THREE.Euler(0.1, 0, Math.PI / 2 + 0.2, 'YXZ')));
      solveHand('R', pr, q2, wgt);
    }
    // zweite Hand
    const other = mainSide === 'R' ? 'L' : 'R';
    if (src.lShaft) {
      const up = new V3(0, 1, 0).applyQuaternion(gq);
      const pl = p.clone().addScaledVector(up, src.d * s);
      // linke Hand greift den Stiel, Daumen in gleicher Richtung (bei Speer: entgegen)
      const ql = gq.clone();
      if (src.d > 0) ql.multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), Math.PI));
      solveHand(other, pl, ql, wgt);
    } else if (src.l) {
      const pl = new V3(src.l[0] * (mirror ? -1 : 1) * s, src.l[1] * s, src.l[2] * s).applyMatrix4(M);
      const ql = qM.clone().multiply(new Q().setFromEuler(new THREE.Euler(-1.2, 0, mirror ? 0.6 : -0.6, 'YXZ')));
      if (kind === 'schusswaffe') ql.copy(gq).multiply(new Q().setFromEuler(new THREE.Euler(0, 0, -1.3, 'YXZ')));
      solveHand(other, pl, ql, wgt);
    }
  }

  _fingers(st, kv, kind) {
    const av = this.av, bones = av.bones, rest = av.skelData.rest;
    const holdingR = !!kind && kind !== 'bogen';
    const holdingL = kind === 'bogen';
    const open = kv ? kv.open : 0;
    const fist = (kv && this.act.tr === TR.atk_faust) || (this.actName === 'aim' && !kind);
    const relax = st.dead || st.action === 'sleep' || st.action === 'ko' ? 0.15 : 0.32;
    const twoHand = kv && (kv.lShaft || kv.l);
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      let c = relax;
      if (S_ === 'R' && holdingR) c = 1;
      if (S_ === 'L' && holdingL) c = 1;
      if (S_ === 'L' && twoHand) c = 0.9;
      if (fist) c = 1.05;
      if (st.riding) c = 0.85;
      if (this.modeW.swim > 0.5) c = 0.08;
      c = lerp(c, 0.05, open * (S_ === 'R' || twoHand ? 1 : 0));
      // Bogensehne: Zug-Finger
      if (S_ === 'R' && kv && kv.rr) c = 0.55;
      const f1 = bones[B['fingers' + S_]], f2 = bones[B['fingers2' + S_]], th = bones[B['thumb' + S_]];
      _e.set(0, 0, -sd * c * 1.45, 'ZXY'); f1.quaternion.copy(rest[B['fingers' + S_]].q).multiply(_q.setFromEuler(_e));
      _e.set(0, 0, -sd * c * 1.5, 'ZXY'); f2.quaternion.copy(rest[B['fingers2' + S_]].q).multiply(_q.setFromEuler(_e));
      _e.set(c * 0.25, -sd * c * 0.35, -sd * c * 0.55, 'ZXY'); th.quaternion.copy(rest[B['thumb' + S_]].q).multiply(_q.setFromEuler(_e));
      f1.updateMatrixWorld(true); th.updateMatrixWorld(true);
    }
  }

  // ---- Fortbewegung am Boden ----
  _ground(r, dt, st, s) {
    const P = this.av.P;
    const v = this.speedS;
    const cr = this.crouchS;
    const run = smooth(2.4, 4.2, v) * (1 - cr);
    const sprint = smooth(5.2, 7.2, v) * (1 - cr);
    const cad = clamp(0.9 + 0.17 * v, 0.9, 1.62) * lerp(1, 0.85, cr);
    const C = Math.max(v / cad, 0.001);
    if (dt > 0) this.phase = (this.phase + v * dt / C) % 1;
    const moveW = smooth(0.05, 0.6, v);
    let D = lerp(0.6, 0.36, run);
    const maxS = lerp(0.74, 0.9, run) * lerp(1, 0.78, cr) * s;
    if (D * C > maxS) D = maxS / C;
    const S = D * C;
    const ph = this.phase;
    const hipX = P.hipX * s;
    const ankY = P.ankleY * s;
    const ball = { y: -(P.ankleY - 0.024) * s, z: -0.142 * s };
    const heel = { y: -(P.ankleY - 0.008) * s, z: 0.05 * s };
    for (const [li, off] of [[0, 0], [1, 0.5]]) {
      const sd = li === 0 ? -1 : 1;
      const f = this.feet[li];
      const p = (ph + off) % 1;
      let z, y = 0, pitch = 0, toe = 0;
      if (p < D) {
        const u = p / D;
        z = lerp(-S / 2, S / 2, u);
        // Abrollen: Ferse auf (Zehen hoch) → flach → Ferse hoch (über den Ballen)
        if (u < 0.18) pitch = lerp(0.22, 0, u / 0.18) * (1 - run * 0.8);
        if (u > 0.55) { pitch = -lerp(0, 0.55 + run * 0.25, (u - 0.55) / 0.45); toe = -pitch * 0.9; }
      } else {
        const u = (p - D) / (1 - D);
        const e = u * u * (3 - 2 * u);
        z = lerp(S / 2, -S / 2, e) + run * 0.22 * s * Math.sin(Math.PI * Math.min(1, u * 1.5)) * (1 - u);
        y = (lerp(0.11, 0.3, run) * Math.pow(Math.sin(Math.PI * Math.pow(u, lerp(1, 0.75, run))), 1.2) + 0.02) * s * lerp(1, 0.8, cr);
        pitch = lerp(-0.6 - run * 0.3, 0.2, smooth(0, 0.75, u));
      }
      // Ruhestand
      const restZ = (li === 0 ? -0.03 : 0.05) * s * (1 - cr) + (li === 0 ? -0.12 : 0.1) * s * cr;
      z = lerp(restZ, z, moveW); y *= moveW; pitch *= moveW; toe *= moveW;
      // Knöchelposition aus Drehpunkt (Ferse bzw. Ballen am Boden)
      let ax = sd * (hipX + lerp(0.012, 0.0, run) * s + cr * 0.06 * s), ay = ankY + y, az = z;
      if (pitch < 0 && y < 0.001 * s) {
        // um den Ballen drehen
        const cy = Math.cos(pitch), sy = Math.sin(pitch);
        const by = ball.y * cy - ball.z * sy, bz = ball.y * sy + ball.z * cy;
        ay = ankY + (ball.y - by); az = z + (ball.z - bz);
      } else if (pitch > 0 && y < 0.001 * s) {
        const cy = Math.cos(pitch), sy = Math.sin(pitch);
        const hy = heel.y * cy - heel.z * sy, hz = heel.y * sy + heel.z * cy;
        ay = ankY + (heel.y - hy); az = z + (heel.z - hz);
      }
      f.p.set(ax, ay, az); f.pitch = pitch; f.toe = toe; f.yaw = -sd * 0.08;
    }
    // Becken
    const bobPh = TAU * 2 * (ph - D / 2);
    const bob = lerp(0.018, -0.035, run) * s * Math.cos(bobPh) * moveW;
    let hy = -lerp(0.0, 0.05, run) * s * moveW - 0.018 * s * moveW - cr * 0.34 * s + bob;
    // Landung federt
    if (this.landT < 0.5) hy -= Math.sin(Math.min(1, this.landT / 0.45) * Math.PI) * 0.12 * s * this.landAmt;
    const sway = -0.022 * s * Math.cos(TAU * (ph - D / 2)) * (1 - run) * moveW;
    const idleSway = vnoise(this.t * 0.25, 5) * 0.012 * s * (1 - moveW);
    const hip = [sway + idleSway, hy, 0.02 * s * cr];
    const twist = Math.cos(TAU * ph) * lerp(0.1, 0.2, run) * moveW;
    const lean = -lerp(0.03, 0.16 + sprint * 0.1, run) * moveW - cr * 0.12;
    const hipRot = [lean * 0.5 + cr * -0.25, -twist, Math.cos(TAU * (ph - D / 2)) * 0.04 * moveW * (1 - run)];
    r[B.spine * 3] = lean * 0.5 - cr * 0.18; r[B.chest * 3] = lean * 0.4 - cr * 0.12;
    r[B.spine * 3 + 1] = twist * 0.6; r[B.chest * 3 + 1] = twist * 0.75;
    r[B.neck * 3] = -lean * 0.4 + cr * 0.25; r[B.head * 3] = -lean * 0.4 + cr * 0.2;
    r[B.head * 3 + 1] = -twist * 0.25;
    // Arme schwingen
    const amp = lerp(0.32, 0.62 + sprint * 0.25, run) * moveW * lerp(1, 0.5, cr);
    const elbow = lerp(0.22, 1.35 + sprint * 0.15, run) + cr * 0.5;
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      const ua = B['upperArm' + S_], fa = B['forearm' + S_], hd = B['hand' + S_];
      const swing = sd * Math.cos(TAU * ph) * amp;
      r[ua * 3] = swing + 0.06 + cr * 0.35 + run * 0.05;
      r[ua * 3 + 2] = -sd * (P.armAngle - 0.13 - 0.05 * this.av.P.b) + sd * run * 0.06;
      r[ua * 3 + 1] = sd * 0.1;
      r[fa * 3] = elbow + Math.max(0, swing) * lerp(0.3, 0.6, run);
      r[fa * 3 + 1] = -sd * 0.25;
      r[hd * 3 + 2] = sd * 0.08; r[hd * 3] = 0.05;
    }
    return { hip, hipRot, legIK: 1 };
  }

  // ---- Sprung / Fall ----
  _air(r, dt, st, s) {
    const P = this.av.P;
    const t = this.airT;
    const fall = smooth(0.35, 1.0, t);
    const flail = Math.sin(this.t * 9);
    // Beine angezogen (IK in Wurzelraum)
    const tuck = (1 - fall) * 0.7 + 0.25;
    for (const [li, sd] of [[0, -1], [1, 1]]) {
      const f = this.feet[li];
      const fwd = (li === 0 ? -0.12 : 0.14) * s + fall * flail * sd * 0.08 * s;
      f.p.set(sd * (P.hipX + 0.03) * s, (P.ankleY + 0.28 * tuck + 0.05) * s, fwd);
      f.pitch = -0.4; f.toe = 0.1; f.yaw = 0;
    }
    const hip = [0, 0, 0];
    const hipRot = [-0.08, 0, 0];
    r[B.spine * 3] = -0.06; r[B.chest * 3] = -0.04 + fall * 0.1;
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      const ua = B['upperArm' + S_], fa = B['forearm' + S_];
      r[ua * 3] = 0.3 + fall * (0.4 + flail * sd * 0.25);
      r[ua * 3 + 2] = -sd * (P.armAngle - 0.45 - fall * 0.35);
      r[fa * 3] = 0.6 + fall * 0.2;
    }
    r[B.head * 3] = 0.1;
    return { hip, hipRot, legIK: 1 };
  }

  // ---- Schwimmen ----
  _swim(r, dt, st, s) {
    const P = this.av.P;
    const v = this.speedS;
    const move = smooth(0.2, 1.2, v);
    const under = st.underwater ? 1 : 0;
    const fast = smooth(2.2, 3.0, v) * (1 - under); // Kraulen an der Oberfläche
    this.swimPhase += dt * lerp(0.6, 0.75 + v * 0.18, move);
    const ph = this.swimPhase % 1;
    const pitchUnder = clamp(st.aimPitch || 0, -1.2, 1.2) * under * move;
    // Körperlage: waagerecht beim Schwimmen, aufrecht beim Wassertreten
    const horiz = move;
    const tilt = -lerp(0.25, Math.PI / 2 - 0.12, horiz) - pitchUnder * 0.8;
    const hip = [0, lerp(0.02, 0.36, horiz) * s, lerp(0.05, 0.55, horiz) * s];
    const hipRot = [tilt, 0, fast * Math.sin(ph * TAU) * 0.35];
    r[B.spine * 3] = 0.04 * horiz; r[B.chest * 3] = 0.06 * horiz;
    r[B.neck * 3] = lerp(0.1, 0.75 - under * 0.4, horiz) + pitchUnder * 0.3; r[B.head * 3] = lerp(0.05, 0.45 - under * 0.3, horiz);
    // Beine: Wassertreten (Radfahren) / Froschbeinschlag / Kraulbeinschlag
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      const th = B['thigh' + S_], sh = B['shin' + S_], ft = B['foot' + S_];
      const off = sd < 0 ? 0 : 0.5;
      const tread = Math.sin((ph + off) * TAU);
      // Frosch: anziehen → spreizen → strecken
      const fk = ph < 0.5 ? smooth(0, 0.5, ph) : 1 - smooth(0.5, 0.75, ph);
      const flutter = Math.sin((this.t * 6) + off * TAU) * 0.3;
      const frog = 1 - fast;
      r[th * 3] = lerp(0.35 + tread * 0.35, lerp(fk * 0.7, flutter * 0.6, fast), horiz);
      r[th * 3 + 2] = sd * lerp(0.08, fk * 0.45 * frog + 0.04, horiz);
      r[sh * 3] = -lerp(0.6 + tread * 0.4, lerp(fk * 1.6, 0.25 + Math.max(0, flutter), fast), horiz);
      r[ft * 3] = -lerp(0.4, 0.9, horiz);
    }
    // Arme: Kraulen / Brustschwimmen / Wassertreten (Wriggeln)
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      const ua = B['upperArm' + S_], fa = B['forearm' + S_], hd = B['hand' + S_];
      // Brust: vorstrecken (0..0.35), Zug nach außen/hinten (0.35..0.7), Hände unter der Brust zusammen (0.7..1)
      let fx, fz, el;
      if (ph < 0.35) { const u = ph / 0.35; fx = lerp(1.2, 2.9, u); fz = lerp(0.55, 0.25, u); el = lerp(1.6, 0.15, u); }
      else if (ph < 0.7) { const u = (ph - 0.35) / 0.35; fx = lerp(2.9, 1.6, u); fz = lerp(0.25, 1.15, u); el = lerp(0.15, 0.9, u); }
      else { const u = (ph - 0.7) / 0.3; fx = lerp(1.6, 1.2, u); fz = lerp(1.15, 0.55, u); el = lerp(0.9, 1.6, u); }
      // Kraulen: wechselnd
      const cp = (ph + (sd < 0 ? 0 : 0.5)) % 1;
      const cfx = cp < 0.5 ? lerp(3.0, -0.2, cp / 0.5) : lerp(-0.2, 3.0, (cp - 0.5) / 0.5);
      const cfz = cp < 0.5 ? 0.25 : 0.25 + Math.sin((cp - 0.5) / 0.5 * Math.PI) * 0.9;
      const cel = cp < 0.5 ? 0.3 + Math.sin(cp / 0.5 * Math.PI) * 0.6 : 0.4 + Math.sin((cp - 0.5) / 0.5 * Math.PI) * 0.9;
      const scull = Math.sin(this.t * 3 + (sd < 0 ? 0 : 1.5));
      r[ua * 3] = lerp(0.35, lerp(fx, cfx, fast), horiz);
      r[ua * 3 + 2] = -sd * lerp(P.armAngle - 0.75 + scull * 0.15, P.armAngle - lerp(fz, cfz, fast), horiz);
      r[fa * 3] = lerp(1.2 + scull * 0.2, lerp(el, cel, fast), horiz);
      r[fa * 3 + 1] = -sd * 0.4;
      r[hd * 3 + 2] = sd * lerp(scull * 0.4, 0.2, horiz);
    }
    return { hip, hipRot, legIK: 0 };
  }

  // ---- Reiten: Sitzpunkt (Gesäß) im Ursprung der Wurzel ----
  _ride(r, dt, st, s) {
    const P = this.av.P;
    const v = this.speedS;
    const spread = clamp(st.rideSpread ?? 0.55, 0, 1);
    this.ridePh = (this.ridePh || 0) + dt * (1.2 + v * 0.25);
    const bounce = Math.sin(this.ridePh * TAU) * smooth(0.5, 3, v);
    const hip = [0, (0.085 - P.hipY) * s + bounce * 0.025 * s, 0];
    const hipRot = [-0.05 - smooth(2, 8, v) * 0.15 + bounce * 0.03, 0, 0];
    r[B.spine * 3] = -0.06 - smooth(3, 9, v) * 0.15; r[B.chest * 3] = -0.04;
    r[B.head * 3] = 0.12 + smooth(3, 9, v) * 0.15;
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      const th = B['thigh' + S_], sh = B['shin' + S_], ft = B['foot' + S_];
      r[th * 3] = 1.25 - spread * 0.25; r[th * 3 + 2] = sd * (0.35 + spread * 0.5); r[th * 3 + 1] = -sd * 0.15;
      r[sh * 3] = -(1.45 - spread * 0.2) - bounce * 0.05; r[ft * 3] = 0.15; r[sh * 3 + 2] = -sd * spread * 0.15;
      const ua = B['upperArm' + S_], fa = B['forearm' + S_], hd = B['hand' + S_];
      r[ua * 3] = 0.55 + bounce * 0.03; r[ua * 3 + 2] = -sd * (P.armAngle - 0.3); r[ua * 3 + 1] = sd * 0.2;
      r[fa * 3] = 1.25; r[fa * 3 + 1] = -sd * 0.6;
      r[hd * 3 + 2] = -sd * 0.2;
    }
    return { hip, hipRot, legIK: 0 };
  }

  // ---- Liegen: schlafen (Seite), k.o. (Rücken, ausgestreckt), tot (schlaff) ----
  _lie(r, dt, st, s) {
    const P = this.av.P;
    const sleep = !st.dead && st.action === 'sleep';
    const dead = !!st.dead;
    const hip = [0, (0.12 - P.hipY) * s, 0.1 * s];
    if (sleep) {
      // auf der Seite, leicht eingerollt
      const hipRot = [Math.PI / 2 - 0.05, 0, -Math.PI / 2 + 0.25];
      hip[1] = (0.15 - P.hipY) * s;
      r[B.spine * 3] = -0.2; r[B.chest * 3] = -0.15; r[B.neck * 3] = -0.2; r[B.head * 3] = 0.1; r[B.head * 3 + 2] = -0.2;
      for (const [S_, sd] of [['L', -1], ['R', 1]]) {
        const th = B['thigh' + S_], sh = B['shin' + S_], ft = B['foot' + S_];
        r[th * 3] = sd > 0 ? 0.9 : 0.6; r[sh * 3] = sd > 0 ? -1.3 : -1.0; r[ft * 3] = -0.4;
        r[th * 3 + 2] = sd * 0.05;
        const ua = B['upperArm' + S_], fa = B['forearm' + S_];
        r[ua * 3] = sd > 0 ? 1.1 : 0.9; r[ua * 3 + 2] = -sd * (P.armAngle - 0.1); r[fa * 3] = sd > 0 ? 1.6 : 1.3;
      }
      return { hip, hipRot, legIK: 0 };
    }
    // Rückenlage
    const hipRot = [Math.PI / 2 - 0.02, 0, dead ? 0.1 : 0];
    r[B.neck * 3] = 0.1; r[B.head * 3] = 0.1; r[B.head * 3 + 1] = dead ? 0.7 : 0.35; r[B.head * 3 + 2] = dead ? 0.25 : 0;
    r[B.spine * 3] = 0.03; r[B.chest * 3] = 0.03;
    for (const [S_, sd] of [['L', -1], ['R', 1]]) {
      const th = B['thigh' + S_], sh = B['shin' + S_], ft = B['foot' + S_];
      const bent = sd > 0 && !dead ? 1 : 0;
      r[th * 3] = 0.08 + bent * 0.55; r[th * 3 + 2] = sd * (0.12 + (1 - bent) * 0.08); r[th * 3 + 1] = sd * 0.35;
      r[sh * 3] = -0.05 - bent * 0.9; r[ft * 3] = -0.6;
      const ua = B['upperArm' + S_], fa = B['forearm' + S_];
      r[ua * 3 + 2] = sd * (dead ? 0.35 : 0.15) * (sd > 0 ? 1.2 : 0.8); r[ua * 3] = -0.1; r[ua * 3 + 1] = sd * 0.4;
      r[fa * 3] = sd > 0 ? 0.3 : 0.6;
    }
    return { hip, hipRot, legIK: 0 };
  }

  // ---- Haare (2-Glied-Kette, Verlet) ----
  _hair(dt, st) {
    const av = this.av, bones = av.bones;
    const h1 = bones[B.hair1], h2 = bones[B.hair2];
    if (!av.hair || !av.hair.dynamic) { return; }
    const s = av.P.s;
    const L1 = av.skelData.rest[B.hair2].p.length();
    const L2 = 0.13 * s;
    const p0 = h1.getWorldPosition(new V3());
    if (!this.hairPts || dt <= 0) {
      const down = new V3(0, -1, 0.15).normalize();
      this.hairPts = [p0.clone(), p0.clone().addScaledVector(down, L1), p0.clone().addScaledVector(down, L1 + L2)];
      this.hairPrev = this.hairPts.map((p) => p.clone());
      if (dt <= 0) return;
    }
    const pts = this.hairPts, prev = this.hairPrev;
    pts[0].copy(p0); prev[0].copy(p0);
    const g = new V3(0, -9.8 * dt * dt, 0);
    for (let i = 1; i < 3; i++) {
      const vel = pts[i].clone().sub(prev[i]).multiplyScalar(0.9);
      prev[i].copy(pts[i]);
      pts[i].add(vel).add(g);
    }
    const head = bones[B.head].getWorldPosition(new V3());
    const chest = bones[B.chest].getWorldPosition(new V3());
    const neck = bones[B.neck].getWorldPosition(new V3());
    const fwd = new V3(0, 0, -1).applyQuaternion(bones[B.chest].getWorldQuaternion(new Q()));
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i < 3; i++) {
        const a = pts[i - 1], b = pts[i], L = i === 1 ? L1 : L2;
        const d = b.clone().sub(a); const l = d.length() || 1e-6;
        b.copy(a).addScaledVector(d, L / l);
        // Kollision: Kopf, Hals, Rücken (Haare bleiben hinter dem Körper)
        for (const [c, rad] of [[head.clone().add(new V3(0, 0.04 * s, 0.01 * s)), 0.105 * s], [neck, 0.075 * s], [chest.clone().addScaledVector(fwd, -0.01 * s), 0.16 * s]]) {
          const e = b.clone().sub(c); const el = e.length();
          if (el < rad) b.copy(c).addScaledVector(e, rad / (el || 1e-6));
        }
      }
    }
    // Knochen ausrichten
    const align = (bone, from, to, restDir) => {
      const dirW = to.clone().sub(from).normalize();
      const pq = bone.parent.getWorldQuaternion(new Q());
      const dirP = dirW.applyQuaternion(pq.clone().invert());
      const rq = av.skelData.rest[bones.indexOf(bone)].q;
      const restP = restDir.clone().applyQuaternion(rq);
      const q = new Q().setFromUnitVectors(restP.normalize(), dirP);
      bone.quaternion.copy(q.multiply(rq));
      bone.updateMatrixWorld(true);
    };
    const d1 = av.skelData.rest[B.hair2].p.clone().normalize();
    align(h1, pts[0], pts[1], d1);
    align(h2, pts[1], pts[2], d1);
  }

  // ---- Blinzeln, Augenbewegung ----
  _face(dt, st) {
    const av = this.av;
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkT = 1.8 + Math.random() * 4; this.blinkStart = this.t; }
    const bt = this.t - (this.blinkStart ?? -10);
    let b = bt < 0.2 ? Math.sin(bt / 0.2 * Math.PI) : 0;
    if (st.action === 'sleep' || st.action === 'ko' || st.dead) b = st.dead ? 0.75 : 1;
    if (st.underwater) b = Math.max(b, 0.35);
    if (st.blink !== undefined) b = st.blink;
    this.blink = b;
    if (av.headMesh?.morphTargetInfluences) av.headMesh.morphTargetInfluences[0] = b;
    if (av.lashMesh?.morphTargetInfluences) av.lashMesh.morphTargetInfluences[0] = b;
    // Blicksprünge
    this.eyeT -= dt;
    if (this.eyeT <= 0) { this.eyeT = 0.6 + Math.random() * 2.2; this.eyeDir.set((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.14); }
    for (const e of av._eyes || []) { e.rotation.y = damp(e.rotation.y, -this.eyeDir.x, 30, dt); e.rotation.x = damp(e.rotation.x, this.eyeDir.y, 30, dt); }
  }
}
