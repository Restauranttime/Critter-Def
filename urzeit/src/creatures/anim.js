// Prozedurale Animation der Tiere: Gangarten (Schritt/Trab/Galopp/Rennen) mit Phase über die Strecke,
// Fuß-IK auf dem Gelände, Körperneigung am Hang und in Kurven, nachschwingender Schwanz und Hals,
// Atmen, Blinzeln, Kopf schaut zum Ziel, Aktionen (Angriff, Fressen, Trinken, Brüllen, Schlafen, K.o., Tot,
// Schwimmen, Fliegen) mit weichen Übergängen.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - Math.floor(x);
const wrapD = (d) => d - Math.round(d);

// Stützpunkt-Kurve: keys = [[t, v], …] (t aufsteigend), weich interpoliert
export function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      const f = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * f * f * (3 - 2 * f);
    }
  }
  return keys[keys.length - 1][1];
}

const DEF = {
  drop: 0, fwd: 0, lift: 0, sway: 0, pitch: 0, roll: 0, yaw: 0,
  spineP: 0, spineY: 0, spineR: 0, neckP: 0, neckY: 0, headP: 0, headY: 0, headR: 0,
  jaw: 0, tailP: 0, tailY: 0, tailWave: 0, gait: 1, fold: 0, limp: 0, side: 0, eyes: 0,
  breath: 1, breathRate: 1, armP: 0, armR: 0, paddle: 0, wing: 0, flap: 0, glide: 0, trunk: 0, trunkCurl: 0,
  rear: 0, swipe: 0, kick: 0, lookW: 1, frontDrop: 0, legFwd: 0,
};
const KEYS = Object.keys(DEF);

// Überblend-Geschwindigkeit je Aktion (1/s)
const RATE = { idle: 5, move: 5, attack: 16, attack2: 16, eat: 4, drink: 4, roar: 9, sleep: 2.2, ko: 7, dead: 6, swim: 3, fly: 4, takeoff: 6, land: 6 };

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const UP = new THREE.Vector3(0, 1, 0);

const _f1 = new THREE.Vector3(), _f2 = new THREE.Vector3(), _f3 = new THREE.Vector3();
function frameQuat(hinge, dir, out) {
  // Drehung aus Basis (h, d, h×d)
  const d = _f1.copy(dir).normalize();
  const h = _f2.copy(hinge).addScaledVector(d, -hinge.dot(d)).normalize();
  const z = _f3.crossVectors(h, d);
  _m1.makeBasis(h, d, z);
  return out.setFromRotationMatrix(_m1);
}

export class Animator {
  constructor(data, bones, root, cfg, uniforms, seed = 1) {
    this.d = data; this.bones = bones; this.root = root; this.cfg = cfg; this.u = uniforms;
    const nb = bones.length;
    this.nb = nb;
    this.parent = data.bones.map((b) => b.parent);
    this.rest = data.bones.map((b) => new THREE.Vector3(b.pos[0], b.pos[1], b.pos[2]));
    this.restLocal = data.bones.map((b, i) => b.parent < 0 ? this.rest[i].clone() : this.rest[i].clone().sub(this.rest[b.parent]));
    this.Q = Array.from({ length: nb }, () => new THREE.Quaternion());
    this.P = Array.from({ length: nb }, () => new THREE.Vector3());
    this.off = Array.from({ length: nb }, () => new THREE.Vector3());
    this.children = Array.from({ length: nb }, () => []);
    for (let i = 0; i < nb; i++) if (this.parent[i] >= 0) this.children[this.parent[i]].push(i);
    const rnd = mulberry(seed * 9301 + 49297);
    this.rnd = rnd;
    this.sideSign = rnd() < 0.5 ? 1 : -1;
    this.time = rnd() * 100;
    this.phase = rnd();
    this.speed = 0; this.turn = 0; this.run = 0;
    this.P0 = { ...DEF }; this.T = { ...DEF };
    this.act = 'idle'; this.prevAct = 'idle';
    this.blinkT = 1 + rnd() * 3; this.blink = 0;
    this.breathPh = rnd() * 6;
    this.lookY = 0; this.lookP = 0; this.idleLook = { y: 0, p: 0, t: 0 };
    this.flapPh = 0;
    const tail = data.axial.chain.slice(0, data.axial.chain.indexOf(data.axial.pelvis)).reverse();
    this.tail = tail;                       // vom Becken zur Spitze
    const ip = data.axial.chain.indexOf(data.axial.pelvis);
    const fwd = data.axial.chain.slice(ip + 1);
    this.pelvis = data.axial.pelvis;
    this.head = data.roles.head;
    this.jaw = data.roles.jaw ?? -1;
    this.neck = data.roles.neck || [];
    this.spine = fwd.filter((b) => !this.neck.includes(b) && b !== this.head);
    this.tailY = new Float32Array(tail.length); this.tailV = new Float32Array(tail.length);
    this.neckYs = 0; this.neckYv = 0;
    // Beine vorbereiten
    this.legs = data.legs.map((L) => this._prepLeg(L));
    this.arms = data.arms.map((L) => this._prepLeg(L));
    const hind = this.legs.filter((l) => !l.front), front = this.legs.filter((l) => l.front);
    this.hind = hind; this.front = front;
    this.quad = front.length > 0;
    this.hipH = hind.length ? hind.reduce((s, l) => s + l.hip.y, 0) / hind.length : 1;
    this.frontH = front.length ? front.reduce((s, l) => s + l.hip.y, 0) / front.length : this.hipH;
    this.zHind = hind.length ? hind.reduce((s, l) => s + l.contact.z, 0) / hind.length : 0;
    this.zFront = front.length ? front.reduce((s, l) => s + l.contact.z, 0) / front.length : this.rest[this.spine[this.spine.length - 1] ?? this.pelvis].z;
    this.legLen = hind.length ? hind[0].l1 + hind[0].l2 + (hind[0].l3 || 0) : 1;
    this.dims = cfg.dims;
    this._fk();
  }

  _prepLeg(L) {
    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const g = {
      ...L, hip: V(L.hip), knee: V(L.knee), ankle: V(L.ankle), ball: L.ball ? V(L.ball) : null, tip: L.tip ? V(L.tip) : null,
      contact: V(L.contact), pole: V(L.pole).normalize(),
    };
    g.end = g.ball || g.contact;           // Ende des Mittelfußes
    g.l1 = g.knee.distanceTo(g.hip); g.l2 = g.ankle.distanceTo(g.knee); g.l3 = g.end.distanceTo(g.ankle);
    g.restDir = [g.knee.clone().sub(g.hip), g.ankle.clone().sub(g.knee), g.end.clone().sub(g.ankle), g.tip ? g.tip.clone().sub(g.ball) : null];
    const n0 = new THREE.Vector3().crossVectors(g.ankle.clone().sub(g.hip), g.pole).normalize();
    if (n0.lengthSq() < 0.5) n0.set(1, 0, 0);
    g.n0 = n0;
    g.restQinv = g.restDir.map((d) => (d ? frameQuat(n0, d, new THREE.Quaternion()).invert() : null));
    // Winkel des Mittelfußes in Ruhe (gegen die Waagerechte, nach hinten oben)
    const md = g.ankle.clone().sub(g.end);
    g.mt0 = Math.atan2(md.y, Math.max(1e-4, Math.hypot(md.z, md.x) * Math.sign(md.z || 1)));
    if (L.mtAngle != null) g.mt0 = L.mtAngle;
    g.phaseOff = 0;
    g.target = new THREE.Vector3();
    g.C = new THREE.Vector3(); g.K = new THREE.Vector3(); g.Hn = new THREE.Vector3(); g.Po = new THREE.Vector3(); g.D = new THREE.Vector3();
    g.qa = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
    return g;
  }

  // Vorwärtskinematik im Wurzelraum
  _fk() {
    for (let i = 0; i < this.nb; i++) this._fk1(i);
  }
  _fk1(i) {
    const p = this.parent[i], b = this.bones[i];
    if (p < 0) { this.Q[i].copy(b.quaternion); this.P[i].copy(this.restLocal[i]).add(this.off[i]); }
    else {
      this.Q[i].multiplyQuaternions(this.Q[p], b.quaternion);
      this.P[i].copy(this.restLocal[i]).add(this.off[i]).applyQuaternion(this.Q[p]).add(this.P[p]);
    }
  }
  _fkTree(i) { this._fk1(i); for (const c of this.children[i]) this._fkTree(c); }

  // Bodenhöhe im lokalen Raum
  _groundL(x, z) {
    const g = this._ground;
    if (!g) return 0;
    const r = this.root, s = r.scale.x || 1;
    const c = this._cy, sn = this._sy;
    const wx = r.position.x + (x * c + z * sn) * s, wz = r.position.z + (-x * sn + z * c) * s;
    const gy = g(wx, wz);
    if (!isFinite(gy)) return 0;
    return clamp((gy - r.position.y) / s, -this.hipH * 0.8, this.hipH * 0.8);
  }

  setLocal(i, x, y, z) { _e.set(x, y, z, 'YXZ'); this.bones[i].quaternion.setFromEuler(_e); }

  update(dt, st) {
    dt = clamp(dt || 0, 0, 0.1);
    this.time += dt;
    const cfg = this.cfg;
    this._ground = st.ground || null;
    this._cy = Math.cos(this.root.rotation.y); this._sy = Math.sin(this.root.rotation.y);
    const act = st.action || 'idle';
    if (act !== this.act) { this.prevAct = this.act; this.act = act; }
    const at = st.actionTime || 0;
    const spd = Math.max(0, st.speed || 0);
    this.speed += (spd - this.speed) * (1 - Math.exp(-7 * dt));
    this.turn += (clamp(st.turn || 0, -3, 3) - this.turn) * (1 - Math.exp(-5 * dt));
    const v = this.speed;
    this.run = sstep(cfg.walkSpeed * 1.15, cfg.runSpeed * 0.85, v);
    // Gangphase
    const h = this.hipH;
    const veff = Math.max(v, Math.abs(this.turn) * h * 0.5);
    const Fr = (veff * veff) / (9.81 * Math.max(0.2, h));
    const stride = h * Math.max(0.55, 2.3 * Math.pow(Fr, 0.3)) * (cfg.strideMul || 1);
    this.stride = stride;
    const lying = act === 'sleep' || act === 'ko' || act === 'dead';
    const locomote = !lying && act !== 'fly' && act !== 'takeoff' && act !== 'swim';
    if (locomote || act === 'swim') this.phase = frac(this.phase + (veff * dt) / stride);
    this.duty = Math.max(cfg.minDuty || 0.3, lerp(cfg.walkDuty || 0.66, cfg.runDuty || 0.38, sstep(0.35, 1.3, Fr)));
    this.moving = sstep(0.05, 0.35, veff / Math.max(0.3, cfg.walkSpeed) * 2);
    // Zielpose
    const T = this.T;
    for (const k of KEYS) T[k] = DEF[k];
    this._locoPose(T);
    this._actionPose(act, at, T, st);
    cfg.pose?.(this, act, at, T, st);
    let rate = RATE[act] || 5;
    if (this.prevAct === 'attack' || this.prevAct === 'attack2') rate = Math.max(rate, 8);
    const k = 1 - Math.exp(-rate * dt);
    const P = this.P0;
    for (const key of KEYS) P[key] += (T[key] - P[key]) * k;
    // Blinzeln
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkT = 2.5 + this.rnd() * 4; this.blink = 0.0001; }
    if (this.blink > 0) { this.blink += dt / 0.18; if (this.blink >= 1) this.blink = 0; }
    const bl = this.blink > 0 ? Math.sin(this.blink * Math.PI) : 0;
    this._solve(dt, st);
    // Material
    if (this.u) {
      this.u.uFx.value.x = clamp(st.hurt || 0, 0, 1) * 0.9;
      const wt = st.wet ? 1 : 0;
      this.u.uFx.value.y += (wt - this.u.uFx.value.y) * (1 - Math.exp(-(wt ? 3 : 0.15) * dt));
      this.u.uFx.value.z = Math.max(P.eyes, bl);
    }
  }

  // Grundhaltung abhängig von Geschwindigkeit
  _locoPose(T) {
    const c = this.cfg, run = this.run, mv = this.moving;
    T.pitch = (c.runLean ?? -0.08) * run;
    T.neckP = (c.runNeck ?? -0.1) * run;
    T.headP = -(c.runNeck ?? -0.1) * run * 0.6;
    T.tailP = (c.runTail ?? 0.06) * run + (c.idleTail ?? -0.04) * (1 - mv);
    T.breathRate = 1 + run * 1.2;
    T.breath = 1 + run * 0.6;
  }

  _actionPose(act, t, T, st) {
    const c = this.cfg;
    const A = act === 'attack' ? c.attack : act === 'attack2' ? c.attack2 : null;
    if (A) {
      const tau = clamp(t / A.duration, 0, 1);
      ATTACKS[A.type]?.(this, tau, A.hitAt, T, A);
      return;
    }
    switch (act) {
      case 'eat': {
        const e = c.eat || {};
        T.neckP = e.neckP ?? -0.6; T.headP = e.headP ?? -0.4; T.pitch = e.pitch ?? -0.05; T.frontDrop = e.frontDrop || 0;
        T.jaw = 0.12 + 0.12 * Math.sin(t * 9) * sstep(0.6, 1, t); T.lookW = 0.2; T.trunk = e.trunk || 0; T.trunkCurl = e.trunkCurl ? e.trunkCurl * (0.5 + 0.5 * Math.sin(t * 2.2)) : 0;
        T.neckY = 0.12 * Math.sin(t * 0.7);
        break;
      }
      case 'drink': {
        const e = c.drink || c.eat || {};
        T.neckP = (e.neckP ?? -0.6) * 1.08; T.headP = (e.headP ?? -0.4) - 0.1; T.pitch = (e.pitch ?? -0.05) - 0.04; T.frontDrop = (e.frontDrop || 0) * 1.2;
        T.jaw = 0.06 + 0.06 * Math.max(0, Math.sin(t * 5)); T.lookW = 0; T.trunk = e.trunk || 0; T.trunkCurl = e.trunkCurl || 0;
        break;
      }
      case 'roar': {
        const r = c.roar || {};
        const env = sstep(0, 0.35, t) * (1 - sstep(r.dur ?? 1.8, (r.dur ?? 1.8) + 0.5, t));
        T.neckP = lerp(T.neckP, r.neckP ?? 0.25, env); T.headP = lerp(T.headP, r.headP ?? 0.15, env);
        T.jaw = env * (0.95 + 0.05 * Math.sin(t * 40)); T.pitch += (r.pitch ?? 0.05) * env; T.tailP += 0.15 * env;
        T.headR = 0.06 * Math.sin(t * 3) * env; T.neckY = (r.sweep ?? 0.25) * Math.sin(t * 1.6) * env; T.lookW = 0.3;
        T.trunk = (r.trunk || 0) * env; T.rear = (r.rear || 0) * env; T.armP = 0.3 * env;
        break;
      }
      case 'sleep': {
        const s = c.sleep || {};
        T.drop = s.drop ?? this.hipH * 0.7; T.fold = 1; T.gait = 0; T.neckP = s.neckP ?? -0.35; T.headP = s.headP ?? -0.15;
        T.neckY = s.neckY ?? 0.35 * this.sideSign; T.tailY = s.tailY ?? -0.5 * this.sideSign; T.tailP = s.tailP ?? 0; T.eyes = 1;
        T.breath = 1.3; T.breathRate = 0.45; T.pitch = s.pitch ?? 0; T.lookW = 0; T.side = s.side || 0; T.limp = s.side ? 1 : 0;
        T.armP = s.armP ?? 0.4;
        break;
      }
      case 'ko': case 'dead': {
        const s = c.ko || {};
        const fall = sstep(0, 0.9, t);
        const dead = act === 'dead';
        T.side = Math.pow(fall, 1.6); T.limp = fall; T.gait = 1 - fall; T.drop = (this.hipH - (s.halfW ?? this.dims.halfW)) * Math.pow(fall, 1.5);
        T.neckP = -0.05; T.neckY = -0.25 * fall; T.headP = 0; T.tailY = 0.2 * fall; T.tailP = 0;
        T.eyes = dead ? 0.72 : 0.9; T.jaw = dead ? 0.35 : 0.15 + 0.08 * Math.sin(t * 2.4);
        T.breath = dead ? 0 : 2.4; T.breathRate = dead ? 0 : 1.7; T.lookW = 0; T.armP = 0.2;
        break;
      }
      case 'swim': {
        const s = c.swim || {};
        T.drop = s.drop ?? this.hipH * 0.85; T.gait = 0; T.paddle = 1; T.tailWave = 1;
        T.neckP = s.neckP ?? 0.25; T.headP = s.headP ?? -0.1; T.pitch = s.pitch ?? 0.04; T.lookW = 0.6; T.armP = 0.6;
        break;
      }
      default: break;
    }
  }

  _solve(dt, st) {
    const P = this.P0, c = this.cfg, B = this.bones;
    const ph = this.phase, run = this.run, mv = this.moving;
    const two = Math.PI * 2;
    // --- Atem
    this.breathPh += dt * two * 0.28 * P.breathRate;
    const br = Math.sin(this.breathPh) * P.breath;
    // --- Gelände unter Vorder-/Hinterbeinen
    let gH = 0, gF = 0, gL = 0, gR = 0, nL = 0, nR = 0;
    if (this._ground) {
      for (const l of this.hind) { const g = this._groundL(l.contact.x, l.contact.z); gH += g; if (l.side < 0) { gL += g; nL++; } else { gR += g; nR++; } }
      gH /= Math.max(1, this.hind.length);
      if (this.front.length) { for (const l of this.front) gF += this._groundL(l.contact.x, l.contact.z); gF /= this.front.length; }
      else gF = this._groundL(0, this.zFront);
      gL /= Math.max(1, nL); gR /= Math.max(1, nR);
    }
    const lenFH = Math.max(0.3, Math.abs(this.zHind - this.zFront));
    const slope = Math.atan2(gF - gH, lenFH);
    const side = P.side;
    const align = this.quad ? 0.85 : 0.35;
    const minH = Math.min(gL, gR, gH);
    // --- Becken
    const pv = this.pelvis;
    const duty = this.duty;
    const bobA = this.hipH * lerp(c.bobWalk ?? 0.018, c.bobRun ?? -0.035, run) * mv * P.gait;
    const bob = this.quad ? bobA * 0.6 * Math.cos(two * 2 * (ph - duty * 0.5)) : bobA * Math.cos(two * 2 * (ph - duty * 0.5));
    const sway = this.quad ? 0 : -this.hipH * 0.025 * (c.waddle ?? 1) * (1 - run) * mv * Math.cos(two * (ph - duty * 0.5)) * P.gait;
    const yawOsc = (this.quad ? 0.03 : 0.07) * Math.sin(two * ph) * mv * P.gait * (1 - 0.5 * run);
    const rollOsc = (this.quad ? 0.015 : 0.03) * (c.waddle ?? 1) * Math.sin(two * ph) * mv * P.gait;
    const pitchOsc = this.quad ? 0.012 * Math.sin(two * 2 * ph) * mv * (1 + run * 2) * P.gait : 0;
    const bank = clamp(this.turn * this.speed * 0.025, -0.25, 0.25) * (1 - side);
    const groundY = lerp(gH, minH, 0.5) * (1 - side) + (side > 0 ? this._groundL(0, this.rest[pv].z) * side : 0);
    this.off[pv].set(sway, groundY - P.drop + bob + P.lift + br * this.hipH * 0.004, -P.fwd);
    const pitch = P.pitch + slope * align * (1 - side) + pitchOsc + P.rear * (c.rearPitch ?? 0.4);
    const roll = P.roll + bank + rollOsc + side * Math.PI * 0.5 * this.sideSign;
    _e.set(pitch, P.yaw + yawOsc, roll, 'YXZ');
    B[pv].quaternion.setFromEuler(_e);
    // --- Wirbelsäule
    const ns = this.spine.length;
    const turnBend = clamp(this.turn * 0.12, -0.3, 0.3) * (1 - side);
    for (let i = 0; i < ns; i++) {
      this.setLocal(this.spine[i], (P.spineP + br * 0.012 - pitch * (this.quad ? 0 : 0.25) + P.rear * (c.rearSpine ?? 0)) / ns - (i === ns - 1 ? P.frontDrop : 0), (P.spineY + turnBend - yawOsc * 0.8) / ns, P.spineR / ns);
    }
    // --- Hals und Kopf
    this._look(dt, st, pitch);
    const nn = this.neck.length;
    // Hals schwingt bei Kurven nach (Feder)
    const nyT = clamp(this.turn * 0.18, -0.5, 0.5) * (1 - side);
    this.neckYv += ((nyT - this.neckYs) * 30 - this.neckYv * 7) * dt;
    this.neckYs += this.neckYv * dt;
    const stab = -pitch * (c.headStab ?? 0.7) - (bob / this.hipH) * 0.6;
    const nodP = Math.sin(two * 2 * ph) * (c.nod ?? 0.025) * mv * P.gait;
    for (let i = 0; i < nn; i++) {
      const w = (i + 1) / nn;
      this.setLocal(this.neck[i], (P.neckP + this.lookP * 0.55 * P.lookW + stab * 0.6) / nn + nodP / nn + br * 0.006, (P.neckY + this.lookY * 0.55 * P.lookW + this.neckYs - yawOsc * 0.5) / nn, 0);
      void w;
    }
    if (this.head >= 0) this.setLocal(this.head, P.headP + this.lookP * 0.45 * P.lookW + stab * 0.4 - nodP * 0.5, P.headY + this.lookY * 0.45 * P.lookW, P.headR);
    if (this.jaw >= 0) this.setLocal(this.jaw, -P.jaw * (c.jawOpen ?? 0.6), 0, 0);
    // --- Schwanz (Feder-Dämpfer je Glied)
    const nt = this.tail.length;
    const tailYT = -clamp(this.turn * 0.35, -0.9, 0.9) * (1 - side) + P.tailY;
    for (let i = 0; i < nt; i++) {
      const f = (i + 1) / nt;
      const swayT = (c.tailSway ?? 0.05) * Math.sin(two * ph - f * 1.8) * mv * P.gait - yawOsc * 1.2;
      const wave = P.tailWave * (c.tailWaveAmp ?? 0.35) * Math.sin(this.time * 5 - f * 4.5) * f;
      const target = (tailYT / nt) * (0.6 + f) + swayT / nt * 2 + wave;
      const kk = (c.tailK ?? 60) * (1.2 - f * 0.6), dd = (c.tailD ?? 9);
      this.tailV[i] += ((target - this.tailY[i]) * kk - this.tailV[i] * dd) * dt;
      this.tailY[i] += this.tailV[i] * dt;
      const tp = (P.tailP + (c.tailDroop ?? 0) * (1 - mv)) / nt + (bob / this.hipH) * 0.4 * f - pitch * (this.quad ? 0 : 0.3) / nt;
      this.setLocal(this.tail[i], tp + br * 0.003, this.tailY[i], 0);
    }
    c.custom?.(this, P, dt, st);
    // --- Vorwärtskinematik bis zu den Hüften
    this._fk();
    // Schwanz und Hals nicht in den Boden
    if (this._ground) {
      this._clampChain(this.tail, c.tailRad);
      if (side > 0.2 || P.fold > 0.2 || P.neckP < -0.3) this._clampChain([...this.neck, this.head].filter((b) => b >= 0), c.neckRad, true);
    }
    // --- Beine
    for (const L of this.legs) this._leg(L, P, dt);
    for (const L of this.arms) this._arm(L, P, dt);
    if (this.d.breath) { const s = 1 + br * (c.breathAmp ?? 0.025); this.bones[this.d.breath.bone].scale.set(s, s, s); }
    c.customLate?.(this, P, dt, st);
  }

  _look(dt, st, bodyPitch) {
    let ty = 0, tp = 0;
    const lk = st.look;
    if (lk && this.head >= 0) {
      const r = this.root, s = r.scale.x || 1;
      const dx = lk.x - r.position.x, dz = lk.z - r.position.z, dy = (lk.y - r.position.y) / s;
      // in lokale Richtung drehen
      const lx = (dx * this._cy - dz * this._sy) / s, lz = (dx * this._sy + dz * this._cy) / s;
      const hp = this.P[this.head];
      const ddx = lx - hp.x, ddz = lz - hp.z, ddy = dy - hp.y;
      ty = Math.atan2(-ddx, -ddz);
      tp = Math.atan2(ddy, Math.hypot(ddx, ddz)) + bodyPitch * 0.5;
      ty = clamp(ty, -1.25, 1.25); tp = clamp(tp, -0.6, 0.55);
    } else {
      // ab und zu umschauen
      const il = this.idleLook;
      il.t -= dt;
      if (il.t <= 0) { il.t = 2 + this.rnd() * 5; il.y = (this.rnd() - 0.5) * 1.1 * (1 - this.moving); il.p = (this.rnd() - 0.4) * 0.25; }
      ty = il.y; tp = il.p;
    }
    const k = 1 - Math.exp(-4 * dt);
    this.lookY += (ty - this.lookY) * k; this.lookP += (tp - this.lookP) * k;
  }

  _clampChain(chain, radii, isNeck = false) {
    for (let n = 0; n < chain.length; n++) {
      const i = chain[n];
      const next = n + 1 < chain.length ? chain[n + 1] : -1;
      // Endpunkt dieses Glieds
      const endLocal = next >= 0 ? this.restLocal[next] : (this.d.tips?.[i] ? _v4.fromArray(this.d.tips[i]) : null);
      if (!endLocal) continue;
      const E = _v1.copy(endLocal).applyQuaternion(this.Q[i]).add(this.P[i]);
      const r = (radii?.[n] ?? this.d.radDown?.[i] ?? 0.1);
      const gy = this._groundL(E.x, E.z) + r;
      if (E.y >= gy) continue;
      const dir = _v2.copy(E).sub(this.P[i]);
      const L = dir.length();
      if (L < 1e-4) continue;
      dir.divideScalar(L);
      const ax = _v3.crossVectors(dir, UP);
      if (ax.lengthSq() < 1e-6) continue;
      ax.normalize();
      const ang = Math.min(1.2, Math.asin(clamp((gy - E.y) / L, 0, 1)) * 1.05);
      _q1.setFromAxisAngle(ax, ang);
      this.Q[i].premultiply(_q1);
      const p = this.parent[i];
      _q2.copy(this.Q[p]).invert();
      this.bones[i].quaternion.multiplyQuaternions(_q2, this.Q[i]);
      this._fkTree(i);
      void isNeck;
    }
  }

  // Bein: Schritt-Zyklus + IK
  _leg(L, P, dt) {
    const c = this.cfg, ph = this.phase, mv = this.moving, run = this.run;
    const duty = this.duty;
    // Phasen-Versatz je nach Gangart
    let off;
    if (!this.quad) off = L.side < 0 ? 0 : 0.5;
    else {
      const walk = L.front ? (L.side < 0 ? 0.25 : 0.75) : (L.side < 0 ? 0 : 0.5);
      let alt = walk;
      if (c.gallop) alt = L.front ? (L.side < 0 ? 0.55 : 0.65) : (L.side < 0 ? 0 : 0.1);
      else if (c.trot) alt = L.front ? (L.side < 0 ? 0.5 : 0) : (L.side < 0 ? 0 : 0.5);
      off = frac(walk + wrapD(alt - walk) * run);
    }
    const lp = frac(ph + off);
    const stepLen = this.stride * duty * mv;
    let along, lift = 0, s;
    const stance = lp < duty;
    if (stance) { s = lp / duty; along = (0.5 - s) * stepLen; }
    else { s = (lp - duty) / (1 - duty); const e = s * s * (3 - 2 * s); along = (-0.5 + e) * stepLen; lift = Math.pow(Math.sin(Math.PI * s), 0.8) * (L.lift * this.legLen) * mv * (0.6 + 0.6 * run); }
    const hip = this.P[L.bones[0]];
    // Fußziel im Wurzelraum
    const yaw = P.yaw;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    let tx = L.contact.x, tz = L.contact.z - along - (L.front ? 0 : 0) + (L.front ? -P.legFwd : 0);
    // Körperverschiebung (Vorstoß) bewegt Füße nicht
    // Ausfallen bei Drehung um den Körper
    const rx = tx * cy + tz * sy, rz = -tx * sy + tz * cy;
    tx = lerp(tx, rx, 0.6); tz = lerp(tz, rz, 0.6);
    // Faltung (liegen): Füße unter den Körper
    if (P.fold > 0.001) {
      const fz = L.front ? hip.z + this.legLen * 0.35 : hip.z - (L.l3 || 0.2) * 0.4;
      tx = lerp(tx, hip.x * 1.05 + L.side * 0.04 * this.legLen, P.fold); tz = lerp(tz, fz, P.fold);
    }
    let ty = this._groundL(tx, tz) + L.contact.y * (1 - P.fold * 0.5) + lift * P.gait;
    // Aufbäumen/Pranke: Vorderbeine heben
    if (L.front && P.rear > 0) { ty += P.rear * this.legLen * 0.5; tz -= P.rear * this.legLen * 0.25; }
    if (P.swipe > 0 && L.front && L.side > 0) { ty += P.swipe * this.legLen * 0.45; tz -= P.swipe * this.legLen * 0.5; tx += P.swipe * 0.1 * this.legLen; }
    if (P.kick > 0 && !L.front) { ty += P.kick * this.legLen * 0.35; tz -= P.kick * this.legLen * 0.45; }
    // Paddeln beim Schwimmen
    if (P.paddle > 0.001) {
      const pp = this.time * 2.2 + (L.side > 0 ? Math.PI : 0) + (L.front ? 1.6 : 0);
      const px = L.contact.x * 1.2, pz = L.contact.z + Math.sin(pp) * this.legLen * 0.35, py = hip.y - this.legLen * 0.55 + Math.cos(pp) * this.legLen * 0.15;
      tx = lerp(tx, px, P.paddle); tz = lerp(tz, pz, P.paddle); ty = lerp(ty, py, P.paddle);
    }
    const T = L.target.set(tx, ty, tz);
    // Mittelfuß-Winkel
    let mt = L.mt0;
    if (L.kind !== 'column') {
      if (stance) mt += sstep(0.62, 1, s) * (c.heelLift ?? 0.45) * mv;
      else mt += Math.sin(Math.PI * s) * 0.35 * mv + (1 - s) * (c.heelLift ?? 0.45) * mv * 0.5;
      mt = lerp(mt, c.foldMt ?? 0.08, P.fold);
    } else {
      if (!stance) mt += Math.sin(Math.PI * s) * 0.25 * mv;
    }
    const back = _v4.set(Math.sin(yaw), 0, Math.cos(yaw)); // +Z = hinten
    if (L.front && L.kind === 'column') back.multiplyScalar(-1);
    const l3 = L.l3;
    const C = L.C.set(T.x + back.x * Math.cos(mt) * l3, T.y + Math.sin(mt) * l3, T.z + back.z * Math.cos(mt) * l3);
    // 2-Glied-IK Hüfte → Knie → Knöchel
    const A = hip;
    const d = L.D.copy(C).sub(A);
    let dl = d.length();
    const maxL = (L.l1 + L.l2) * 0.999, minL = Math.abs(L.l1 - L.l2) * 1.05 + 1e-3;
    if (dl > maxL) { d.multiplyScalar(maxL / dl); C.copy(A).add(d); dl = maxL; }
    if (dl < minL) { d.multiplyScalar(minL / Math.max(dl, 1e-5)); C.copy(A).add(d); dl = minL; }
    d.normalize();
    const pole = L.Po.copy(L.pole).applyQuaternion(this.Q[this.parent[L.bones[0]]]);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const ca = clamp((L.l1 * L.l1 + dl * dl - L.l2 * L.l2) / (2 * L.l1 * dl), -1, 1);
    const sa = Math.sqrt(1 - ca * ca);
    const knee = L.K.copy(A).addScaledVector(d, ca * L.l1).addScaledVector(pole, sa * L.l1);
    const hinge = L.Hn.crossVectors(d, pole).normalize();
    // Knochen ausrichten
    const b = L.bones;
    const q1 = frameQuat(hinge, _v1.copy(knee).sub(A), L.qa[0]).multiply(L.restQinv[0]);
    const q2 = frameQuat(hinge, _v1.copy(C).sub(knee), L.qa[1]).multiply(L.restQinv[1]);
    const q3 = frameQuat(hinge, _v1.copy(T).sub(C), L.qa[2]).multiply(L.restQinv[2]);
    let q4 = null;
    if (b[3] >= 0 && L.tip) {
      // Zehen flach nach vorn (Bodenneigung), in der Schwungphase eingerollt
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const g0 = this._groundL(T.x, T.z), g1 = this._groundL(T.x + fx * 0.3 * L.l3, T.z + fz * 0.3 * L.l3);
      const td = _v2.set(fx, (g1 - g0) / (0.3 * L.l3), fz).normalize();
      const restT = L.restDir[3];
      const curl = (!stance ? Math.sin(Math.PI * s) * 0.7 * mv : 0) + P.fold * 0.3;
      const restPitch = Math.atan2(restT.y, Math.hypot(restT.x, restT.z));
      _q3.setFromAxisAngle(hinge, -curl + restPitch);
      td.applyQuaternion(_q3);
      q4 = frameQuat(hinge, td, L.qa[3]).multiply(L.restQinv[3]);
    }
    // Schlaff (auf der Seite liegend): FK-Pose überblenden
    const parentQ = this.Q[this.parent[b[0]]];
    const qs = [q1, q2, q3, q4];
    let prevQ = parentQ;
    for (let i = 0; i < 4; i++) {
      if (b[i] < 0 || !qs[i]) continue;
      const local = _q2.copy(prevQ).invert().multiply(qs[i]);
      if (P.limp > 0.001) {
        const limp = this._limpQ(L, i, _q3);
        local.slerp(limp, P.limp);
      }
      this.bones[b[i]].quaternion.copy(local);
      this._fk1(b[i]);
      prevQ = this.Q[b[i]];
    }
  }

  _limpQ(L, i, out) {
    // schlaffe Beine: Knie leicht gebeugt, oben liegende Beine sinken etwas
    const up = L.side * this.sideSign > 0 ? -1 : 1;
    const bendK = L.front ? -1 : 1;
    if (i === 0) _e.set(0.25 * (L.front ? -1 : 1), 0, up * 0.25, 'YXZ');
    else if (i === 1) _e.set(-0.5 * bendK, 0, 0, 'YXZ');
    else if (i === 2) _e.set(0.6 * bendK, 0, 0, 'YXZ');
    else _e.set(0.4, 0, 0, 'YXZ');
    return out.setFromEuler(_e);
  }

  // Arme der Zweibeiner: Pendeln, Aktionen
  _arm(L, P, dt) {
    const c = this.cfg, ph = this.phase, mv = this.moving;
    const sw = Math.sin(Math.PI * 2 * (ph + (L.side < 0 ? 0.5 : 0))) * (c.armSwing ?? 0.12) * mv;
    const a = P.armP, rl = P.armR;
    const b = L.bones;
    const limp = P.limp;
    this.setLocal(b[0], -sw - a * 0.8 + limp * 0.3, 0, L.side * (rl * 0.5 + 0.05 * Math.sin(this.time * 0.9)));
    this.setLocal(b[1], (c.armBend ?? 0.25) + a * 0.9 - limp * 0.2, 0, 0);
    if (b[2] >= 0) this.setLocal(b[2], -0.1 - a * 0.3, 0, 0);
    if (b[3] >= 0) this.setLocal(b[3], 0.3 + a * 0.4, 0, 0);
  }
}

// ---------------------------------------------------------------------------------------------
// Angriffe: tau 0..1, hit = Trefferzeitpunkt
const ATTACKS = {
  bite(an, tau, hit, T, A) {
    const w0 = hit * 0.55;
    T.neckP += track(tau, [[0, 0], [w0, A.up ?? 0.2], [hit, -(A.down ?? 0.2)], [hit + 0.15, -(A.down ?? 0.2) * 0.6], [1, 0]]);
    T.headP += track(tau, [[0, 0], [w0, 0.15], [hit, -0.15], [1, 0]]);
    T.jaw = track(tau, [[0, 0], [w0, 0.6], [hit - 0.08, 1], [hit, 0.05], [hit + 0.2, 0.1], [1, 0]]);
    T.fwd = an.hipH * (A.lunge ?? 0.18) * track(tau, [[0, 0], [w0, -0.3], [hit, 1], [hit + 0.2, 0.7], [1, 0]]);
    T.pitch += track(tau, [[0, 0], [w0, 0.06], [hit, -0.08], [1, 0]]);
    T.tailP += track(tau, [[0, 0], [w0, -0.05], [hit, 0.12], [1, 0]]);
    T.armP = track(tau, [[0, 0], [hit, 0.8], [1, 0]]);
    T.lookW = 0.5;
  },
  peck(an, tau, hit, T, A) {
    T.neckP += track(tau, [[0, 0], [hit * 0.6, 0.3], [hit, -0.5], [1, 0]]);
    T.headP += track(tau, [[0, 0], [hit * 0.6, 0.2], [hit, -0.4], [1, 0]]);
    T.jaw = track(tau, [[0, 0], [hit * 0.6, 0.8], [hit, 0], [1, 0]]);
    T.fwd = an.hipH * 0.15 * track(tau, [[0, 0], [hit, 1], [1, 0]]);
  },
  horn(an, tau, hit, T, A) {
    T.neckP += track(tau, [[0, 0], [hit * 0.6, -0.35], [hit, -0.05], [hit + 0.15, 0.15], [1, 0]]);
    T.headP += track(tau, [[0, 0], [hit * 0.6, -0.3], [hit, 0.35], [1, 0]]);
    T.fwd = an.hipH * 0.35 * track(tau, [[0, 0], [hit * 0.6, -0.4], [hit, 1], [hit + 0.2, 0.6], [1, 0]]);
    T.pitch += track(tau, [[0, 0], [hit * 0.6, -0.06], [hit, 0.08], [1, 0]]);
    T.headY = track(tau, [[0, 0], [hit, 0.15], [1, 0]]);
    T.lookW = 0.4;
  },
  sweep(an, tau, hit, T, A) {
    T.neckY += track(tau, [[0, 0], [hit * 0.6, 0.55], [hit, -0.6], [1, 0]]);
    T.headR = track(tau, [[0, 0], [hit * 0.6, 0.3], [hit, -0.3], [1, 0]]);
    T.neckP += -0.2 * Math.sin(Math.PI * tau);
    T.yaw = track(tau, [[0, 0], [hit * 0.6, 0.15], [hit, -0.2], [1, 0]]);
    T.lookW = 0;
  },
  tail(an, tau, hit, T, A) {
    const s = A.dir ?? 1;
    T.yaw = s * track(tau, [[0, 0], [hit * 0.6, 0.35], [hit, -0.4], [hit + 0.2, -0.3], [1, 0]]);
    T.tailY = s * track(tau, [[0, 0], [hit * 0.6, 0.9], [hit, -2.2], [hit + 0.2, -1.4], [1, 0]]);
    T.spineY = s * track(tau, [[0, 0], [hit * 0.6, 0.25], [hit, -0.3], [1, 0]]);
    T.neckY = s * track(tau, [[0, 0], [hit, 0.5], [1, 0]]);
    T.tailP += 0.15 * Math.sin(Math.PI * tau);
    T.lookW = 0.3;
  },
  stomp(an, tau, hit, T, A) {
    T.rear = track(tau, [[0, 0], [hit * 0.75, 1], [hit, 0], [1, 0]]);
    T.neckP += track(tau, [[0, 0], [hit * 0.75, 0.3], [hit, -0.1], [1, 0]]);
    T.tailP += track(tau, [[0, 0], [hit * 0.75, -0.15], [1, 0]]);
    T.trunk = track(tau, [[0, 0], [hit * 0.75, 1], [hit, 0.3], [1, 0]]);
    T.jaw = track(tau, [[0, 0], [hit * 0.75, 0.5], [1, 0]]);
    T.lookW = 0.3;
  },
  tusk(an, tau, hit, T, A) {
    T.neckP += track(tau, [[0, 0], [hit * 0.6, -0.3], [hit, 0.35], [1, 0]]);
    T.headP += track(tau, [[0, 0], [hit * 0.6, -0.25], [hit, 0.3], [1, 0]]);
    T.neckY = track(tau, [[0, 0], [hit * 0.6, -0.3], [hit, 0.35], [1, 0]]);
    T.headR = track(tau, [[0, 0], [hit * 0.6, -0.15], [hit, 0.2], [1, 0]]);
    T.fwd = an.hipH * 0.15 * track(tau, [[0, 0], [hit, 1], [1, 0]]);
    T.trunk = track(tau, [[0, 0], [hit * 0.6, 0.6], [hit, 0.2], [1, 0]]);
    T.lookW = 0.2;
  },
  swipe(an, tau, hit, T, A) {
    T.swipe = track(tau, [[0, 0], [hit * 0.7, 1], [hit, 0.6], [1, 0]]);
    T.armP = track(tau, [[0, 0], [hit * 0.7, 1.2], [hit, 0.3], [1, 0]]);
    T.armR = track(tau, [[0, 0], [hit * 0.7, 0.4], [hit, -0.2], [1, 0]]);
    T.roll = track(tau, [[0, 0], [hit * 0.7, -0.12], [hit, 0.05], [1, 0]]);
    T.neckP += track(tau, [[0, 0], [hit * 0.7, 0.2], [1, 0]]);
    T.jaw = track(tau, [[0, 0], [hit * 0.7, 0.7], [1, 0]]);
    T.pitch += track(tau, [[0, 0], [hit * 0.7, 0.08], [hit, -0.03], [1, 0]]);
  },
  pounce(an, tau, hit, T, A) {
    T.drop = an.hipH * track(tau, [[0, 0], [hit * 0.5, 0.25], [hit * 0.8, -0.15], [hit, -0.05], [1, 0]]);
    T.fwd = an.hipH * 0.5 * track(tau, [[0, 0], [hit * 0.5, -0.3], [hit, 1], [hit + 0.2, 0.8], [1, 0]]);
    T.kick = track(tau, [[0, 0], [hit * 0.7, 0], [hit, 1], [hit + 0.2, 0.5], [1, 0]]);
    T.pitch += track(tau, [[0, 0], [hit * 0.5, -0.1], [hit, 0.15], [1, 0]]);
    T.armP = track(tau, [[0, 0], [hit, 1.1], [1, 0]]);
    T.jaw = track(tau, [[0, 0], [hit, 0.8], [1, 0]]);
    T.neckP += track(tau, [[0, 0], [hit, 0.15], [1, 0]]);
  },
};

function mulberry(a) {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
