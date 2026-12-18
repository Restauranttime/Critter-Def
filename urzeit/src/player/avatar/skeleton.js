// Skelett der Spielfigur: Proportionen (nach anthropometrischen Anteilen der Körpergröße) und Knochen.
// Blick nach −Z, rechte Körperseite = +X. Bindepose: A-Pose (Arme 40° vom Körper).
import * as THREE from 'three';

export const BONES = [
  'root', 'hips', 'spine', 'chest', 'neck', 'head',
  'clavL', 'upperArmL', 'forearmL', 'twistL', 'handL', 'fingersL', 'fingers2L', 'thumbL',
  'clavR', 'upperArmR', 'forearmR', 'twistR', 'handR', 'fingersR', 'fingers2R', 'thumbR',
  'thighL', 'shinL', 'footL', 'toesL', 'thighR', 'shinR', 'footR', 'toesR',
  'hair1', 'hair2',
];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const NB = BONES.length;
export const PARENT = BONES.map((n) => {
  switch (n) {
    case 'root': return -1;
    case 'hips': return B.root;
    case 'spine': return B.hips;
    case 'chest': return B.spine;
    case 'neck': return B.chest;
    case 'head': return B.neck;
    case 'hair1': return B.head;
    case 'hair2': return B.hair1;
  }
  const side = n.endsWith('L') ? 'L' : 'R';
  const base = n.slice(0, -1);
  const map = { clav: 'chest', upperArm: 'clav', forearm: 'upperArm', twist: 'forearm', hand: 'forearm', fingers: 'hand', fingers2: 'fingers', thumb: 'hand', thigh: 'hips', shin: 'thigh', foot: 'shin', toes: 'foot' };
  const p = map[base];
  return p === 'chest' || p === 'hips' ? B[p] : B[p + side];
});

// Knochen b2 ist Vorfahr/Nachfahr von b1 (höchstens 2 Schritte) → dürfen Hautgewichte teilen
const REL = new Uint8Array(NB * NB);
for (let a = 0; a < NB; a++) {
  REL[a * NB + a] = 1;
  let p = PARENT[a], steps = 0;
  while (p >= 0 && steps < 2) { REL[a * NB + p] = 1; REL[p * NB + a] = 1; p = PARENT[p]; steps++; }
}
export const related = (a, b) => REL[a * NB + b] === 1;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Proportionen in Vorlagen-Metern (Größe 1,80), danach mit s skaliert
export function proportions(look) {
  const w = look.sex === 'w';
  const H = (w ? 1.68 : 1.80) * clamp(look.height ?? 1, 0.9, 1.1);
  const s = H / 1.8;
  const b = clamp(look.build ?? 0.5, 0, 1);
  const P = {
    w, H, s, b,
    hipY: 0.952, kneeY: 0.512, ankleY: 0.074,
    hipX: w ? 0.098 : 0.091,
    kneeX: w ? 0.088 : 0.097,
    ankleX: w ? 0.094 : 0.104,
    spineY: 1.085, chestY: 1.285, neckY: 1.468, headY: 1.632,
    shoulderX: w ? 0.166 : 0.183 + b * 0.008, shoulderY: 1.455, shoulderZ: 0.012,
    clavX: 0.022, clavY: 1.452, clavZ: -0.045,
    upperArm: w ? 0.322 : 0.333, forearm: w ? 0.252 : 0.262, handLen: 0.19,
    armAngle: 0.70,
    footLen: 0.265,
  };
  return P;
}

// Knochen in Bindepose bauen. Gibt { bones, bind (Welt-Matrizen), inv, P, joints }
export function buildSkeleton(P) {
  const s = P.s;
  const bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
  const world = new Array(NB);
  const set = (i, x, y, z) => { world[i] = new THREE.Vector3(x * s, y * s, z * s); };
  set(B.root, 0, 0, 0);
  set(B.hips, 0, P.hipY, 0.0);
  set(B.spine, 0, P.spineY, 0.012);
  set(B.chest, 0, P.chestY, 0.012);
  set(B.neck, 0, P.neckY, 0.012);
  set(B.head, 0, P.headY, 0.004);
  const armDir = (side) => new THREE.Vector3(Math.sin(P.armAngle) * side, -Math.cos(P.armAngle), 0);
  for (const [side, S] of [[-1, 'L'], [1, 'R']]) {
    set(B['clav' + S], P.clavX * side, P.clavY, P.clavZ);
    set(B['upperArm' + S], P.shoulderX * side, P.shoulderY, P.shoulderZ);
    const sh = world[B['upperArm' + S]];
    const d = armDir(side);
    world[B['forearm' + S]] = sh.clone().addScaledVector(d, P.upperArm * s);
    world[B['hand' + S]] = world[B['forearm' + S]].clone().addScaledVector(d, P.forearm * s);
    world[B['twist' + S]] = world[B['forearm' + S]].clone().addScaledVector(d, P.forearm * 0.55 * s);
    set(B['thigh' + S], P.hipX * side, P.hipY, 0.0);
    set(B['shin' + S], P.kneeX * side, P.kneeY, -0.004);
    set(B['foot' + S], P.ankleX * side, P.ankleY, 0.012);
    set(B['toes' + S], (P.ankleX + 0.004) * side, 0.024, 0.012 - 0.142);
  }
  // Bindedrehungen: Arme (und alles darunter) um Z gekippt
  const rotW = new Array(NB).fill(null).map(() => new THREE.Quaternion());
  for (const [side, S] of [[-1, 'L'], [1, 'R']]) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), P.armAngle * side);
    for (const n of ['upperArm', 'forearm', 'twist', 'hand', 'fingers', 'fingers2', 'thumb']) rotW[B[n + S]].copy(q);
  }
  // Handknochen in Hand-Lokalkoordinaten (Finger entlang −Y, Handfläche −X rechts / +X links, Daumen −Z)
  for (const [side, S] of [[-1, 'L'], [1, 'R']]) {
    const hand = world[B['hand' + S]], q = rotW[B['hand' + S]];
    const loc = (x, y, z) => new THREE.Vector3(x * side * s, y * s, z * s).applyQuaternion(q).add(hand);
    world[B['fingers' + S]] = loc(0, -0.094, 0.0);
    world[B['fingers2' + S]] = loc(0, -0.094 - 0.046, 0.0);
    world[B['thumb' + S]] = loc(-0.009, -0.022, -0.02);
  }
  const head = world[B.head];
  world[B.hair1] = head.clone().add(new THREE.Vector3(0, 0.035 * s, 0.1 * s));
  world[B.hair2] = world[B.hair1].clone().add(new THREE.Vector3(0, -0.13 * s, 0.025 * s));

  // lokale Transformationen setzen
  const bind = new Array(NB), inv = new Array(NB);
  for (let i = 0; i < NB; i++) {
    const p = PARENT[i];
    const qW = rotW[i];
    if (p < 0) { bones[i].position.copy(world[i]); bones[i].quaternion.copy(qW); }
    else {
      const qpInv = rotW[p].clone().invert();
      bones[i].position.copy(world[i]).sub(world[p]).applyQuaternion(qpInv);
      bones[i].quaternion.copy(qpInv).multiply(qW);
      bones[p].add(bones[i]);
    }
    bind[i] = new THREE.Matrix4().compose(world[i], qW, new THREE.Vector3(1, 1, 1));
    inv[i] = bind[i].clone().invert();
  }
  const rest = bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }));
  return { bones, bind, inv, world, rotW, rest, P };
}
