// Ich-Sicht-Arme: eigenes Skelett mit denselben Animationen (Animator im Ich-Sicht-Modus),
// Unterarme/Hände der Spielfigur samt Ärmeln/Handschuhen der aktuellen Kleidung, Gegenstand in der Hand.
//   const fp = av.createFirstPersonRig(); camera.add(fp.root); fp.setHeld(obj, kind); fp.update(dt, state)
import * as THREE from 'three';
import { buildSkeleton, B, clamp } from './skeleton.js';
import { Animator, gripFrame } from './anim.js';
import { EYE_MID } from './face.js';
import { garmentMaterial, disposeShared } from './armor.js';

const ARM_BONES = new Set(['upperArm', 'forearm', 'twist', 'hand', 'fingers', 'fingers2', 'thumb'].flatMap((n) => [B[n + 'L'], B[n + 'R']]));

export class FirstPersonRig {
  constructor(av) {
    this.av = av;
    this.root = new THREE.Group();
    this.root.name = 'IchSichtArme';
    this.rig = new THREE.Group();          // Skelett-Wurzel (Augen im Ursprung der Kamera)
    this.root.add(this.rig);
    this.handR = new THREE.Object3D(); this.handR.name = 'fpHandR';
    this.handL = new THREE.Object3D(); this.handL.name = 'fpHandL';
    this.held = null; this.heldKind = null;
    this.meshes = [];
    this.bobT = 0; this.bob = new THREE.Vector3(); this.sway = new THREE.Vector2();
    this.rebuild();
  }

  rebuild() {
    const av = this.av, P = av.P, s = P.s;
    if (this.proxy?.bones) this.rig.remove(this.proxy.bones[0]);
    const sk = buildSkeleton(P);
    this.skelData = sk;
    this.bones = sk.bones;
    this.rig.add(this.bones[0]);
    this.skeleton = new THREE.Skeleton(this.bones, sk.inv.map((m) => m.clone()));
    // Stellvertreter für den Animator (ohne Kopf, Haare, Gesicht)
    this.proxy = { P, skelData: sk, bones: this.bones, root: this.rig, hair: null, headMesh: null, lashMesh: null, _eyes: [] };
    const prevKind = this.anim?.heldKind ?? this.heldKind;
    this.anim = new Animator(this.proxy);
    this.anim.fp = true;
    this.anim.setHeld(prevKind);
    // Augenmitte in den Ursprung
    const hp = sk.world[B.head];
    this.eye = new THREE.Vector3(0, hp.y + EYE_MID[1] * s, hp.z + EYE_MID[2] * s);
    this.rig.position.set(0, -this.eye.y, -this.eye.z + 0.03 * s);
    // Anbringpunkte
    const gr = gripFrame(P);
    this.bones[B.handR].add(this.handR); this.handR.position.copy(gr.pos); this.handR.quaternion.copy(gr.quat);
    this.bones[B.handL].add(this.handL); this.handL.position.set(-gr.pos.x, gr.pos.y, gr.pos.z); this.handL.quaternion.copy(gr.quatL);
    this._keepCache = null;
    this.refreshEquipment();
  }

  // Ecken, die zu Unterarm/Hand gehören (Bindepose: ab etwa Mitte Oberarm)
  _keepMask(geo) {
    const av = this.av, P = av.P, s = P.s, sk = av.skelData;
    const si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array, pos = geo.attributes.position.array;
    const n = geo.attributes.position.count;
    const keep = new Uint8Array(n);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      let armW = 0;
      for (let j = 0; j < 4; j++) if (ARM_BONES.has(si[i * 4 + j])) armW += sw[i * 4 + j];
      if (armW < 0.6) continue;
      const x = pos[i * 3];
      v.set(x, pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(sk.inv[x < 0 ? B.upperArmL : B.upperArmR]);
      if (-v.y > P.upperArm * s * 0.45) keep[i] = 1;
    }
    return keep;
  }
  _subset(geo) {
    const keep = this._keepMask(geo);
    const I = geo.index.array, out = [];
    for (let f = 0; f < I.length; f += 3) if (keep[I[f]] && keep[I[f + 1]] && keep[I[f + 2]]) out.push(I[f], I[f + 1], I[f + 2]);
    if (!out.length) return null;
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a); // Puffer teilen
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1));
    return g;
  }
  _clear() {
    for (const m of this.meshes) { m.parent?.remove(m); disposeShared(m.geometry); } // Puffer gehören der Figur
    this.meshes = [];
  }
  _add(geo, mat, name) {
    if (!geo) return;
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = name; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
    this.rig.add(m);
    m.bind(this.skeleton, new THREE.Matrix4());
    this.meshes.push(m);
  }
  // Haut (ohne verdeckte Teile) + Kleidung der Arme neu zusammenstellen
  refreshEquipment() {
    const av = this.av;
    this._clear();
    if (av.bodyGeo) this._add(this._subset(av.bodyGeo), av.mats.skin, 'fpHaut');
    for (const m of av.wardrobe?.merged || []) this._add(this._subset(m.geo), garmentMaterial(m.mat), 'fpKleidung_' + m.mat);
  }
  refreshLook() { this.refreshEquipment(); } // Hautfarbe kommt über das gemeinsame Material

  // Gegenstand in der Ich-Sicht (eigenes Objekt, nicht dasselbe wie in der 3.-Person-Figur!)
  setHeld(obj, kind = null) {
    if (this.held) this.held.parent?.remove(this.held);
    this.held = obj || null;
    this.heldKind = obj ? (kind || obj.userData?.holdKind || 'einhand') : null;
    if (obj) (this.heldKind === 'bogen' ? this.handL : this.handR).add(obj);
    this.anim.setHeld(this.heldKind);
    return this;
  }

  update(dt, st = {}) {
    dt = Math.min(dt || 0, 0.1);
    const lying = st.dead || st.action === 'sleep' || st.action === 'ko';
    this.root.visible = !lying;
    if (lying) return;
    // Ich-Sicht: Kamera trägt Blickneigung und Hocken; Arme bleiben im Bild
    const fs = {
      speed: st.swimming || st.underwater || st.riding ? 0 : st.speed || 0,
      onGround: st.swimming || st.underwater || st.riding ? true : st.onGround !== false,
      swimming: false, underwater: false, crouch: false, sprint: !!st.sprint,
      action: st.action === 'jump' || st.action === 'fall' ? 'idle' : st.action || 'idle',
      actionTime: st.actionTime || 0, aimPitch: 0, riding: false, dead: false, kind: st.kind,
    };
    if (st.onGround === false && !st.swimming) fs.onGround = true;
    this.anim.update(dt, fs);
    // Wippen beim Gehen, leichtes Schwimmen/Atmen
    const v = st.swimming || st.underwater ? 0.6 : clamp(st.speed || 0, 0, 8);
    this.bobT += dt * (v > 0.2 ? 5 + v * 0.9 : 1.2);
    const amp = v > 0.2 ? 0.006 + v * 0.0016 : 0.0015;
    const tx = Math.sin(this.bobT) * amp, ty = -Math.abs(Math.cos(this.bobT)) * amp * 1.3;
    const air = st.onGround === false && !st.swimming ? -0.03 : 0;
    this.bob.x += (tx - this.bob.x) * Math.min(1, dt * 12);
    this.bob.y += (ty + air - this.bob.y) * Math.min(1, dt * 10);
    const s = this.av.P.s;
    this.rig.position.set(this.bob.x, -this.eye.y + this.bob.y, -this.eye.z + 0.03 * s);
    this.rig.rotation.z = this.bob.x * 0.8;
  }

  dispose() { this._clear(); this.root.parent?.remove(this.root); }
}
