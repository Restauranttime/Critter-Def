// Spielerbewegung (Laufen, Rennen, Ducken, Springen, Schwimmen, Tauchen) und Kamera (3. Person / Ich-Sicht).
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export class PlayerController {
  constructor(world, physics) {
    this.world = world;
    this.physics = physics;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;            // Blickrichtung des Körpers
    this.camYaw = 0;
    this.camPitch = -0.12;
    this.onGround = false;
    this.swimming = false;
    this.underwater = false; // Kopf unter Wasser
    this.crouch = false;
    this.sprinting = false;
    this.radius = 0.34;
    this.height = 1.78;
    this.view = 'third';     // 'third' | 'first'
    this.camDist = 4.3;
    this.camDistTarget = 4.3;
    this.shoulder = 0.55;
    this.speed = 0;          // aktuelle Horizontalgeschwindigkeit (für Animation)
    this.fallSpeed = 0;      // Aufprallgeschwindigkeit der letzten Landung (für Fallschaden)
    this.landed = 0;
    this.sens = 0.0052;
    this.camFollow = true; this.camFollowSpeed = 1; this.lookIdle = 9;
    this.invertY = false;
    this.waterY = 0;
    this.groundY = 0;
    this.slide = 0;
    this._camPos = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this.eyeOffset = 1.62;
    this.mounted = null;     // beim Reiten übernimmt das Reittier die Bewegung
  }

  spawnAt(x, z) {
    this.pos.set(x, this.world.heightAt(x, z) + 0.05, z);
    this.vel.set(0, 0, 0);
    // zur Inselmitte blicken
    this.yaw = this.camYaw = Math.atan2(x, z);
  }

  // look: {x,y} in Pixeln; mods: {speedMul, canSprint, canJump, sprintHeld, jumpTap, crouchTap, aiming}
  updateLook(look) {
    if (Math.abs(look.x) + Math.abs(look.y) > 0.5) this.lookIdle = 0;
    this.camYaw -= look.x * this.sens;
    this.camPitch -= look.y * this.sens * (this.invertY ? -1 : 1);
    this.camPitch = Math.max(-1.35, Math.min(1.25, this.camPitch));
  }

  // Kamera dreht sich beim Laufen sanft hinter die Figur (3. Person). heading = Blickrichtung des Körpers bzw. Reittiers.
  followCamera(dt, heading, speed, ref = 4.4) {
    this.lookIdle = (this.lookIdle ?? 9) + dt;
    if (!this.camFollow || this.view === 'first' || speed < 0.6 || this.lookIdle < 0.9) return;
    const d = Math.atan2(Math.sin(heading - this.camYaw), Math.cos(heading - this.camYaw));
    if (Math.abs(d) > 2.5) return; // rückwärts laufen: Kamera nicht herumreißen
    this.camYaw += d * (1 - Math.exp(-dt * 1.6 * (this.camFollowSpeed ?? 1) * Math.min(1, speed / ref)));
  }

  update(dt, move, mods) {
    if (dt <= 0) return;
    const w = this.world, p = this.pos;
    if (mods.crouchTap) this.crouch = !this.crouch;
    const waterY = w.waterAt(p.x, p.z);
    this.waterY = waterY;
    const depth = waterY - p.y;
    const wasSwim = this.swimming;
    this.swimming = depth > 1.25 || (wasSwim && depth > 1.05);
    if (this.swimming) this.crouch = false;
    const moving = Math.hypot(move.x, move.y) > 0.05;
    this.sprinting = !!(mods.sprintHeld && mods.canSprint && moving && move.y > 0.3 && !this.crouch);

    // Wunschgeschwindigkeit relativ zur Kamera
    const fwdX = -Math.sin(this.camYaw), fwdZ = -Math.cos(this.camYaw);
    const rgtX = Math.cos(this.camYaw), rgtZ = -Math.sin(this.camYaw);
    let base = this.swimming ? 3.0 : this.crouch ? 1.9 : this.sprinting ? 7.6 : 4.4;
    if (!this.swimming && depth > 0.5) base *= 0.75; // durch flaches Wasser waten
    base *= mods.speedMul ?? 1;
    let wx = (fwdX * move.y + rgtX * move.x) * base;
    let wz = (fwdZ * move.y + rgtZ * move.x) * base;

    const accel = this.onGround || this.swimming ? 14 : 2.5;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (wx - this.vel.x) * k;
    this.vel.z += (wz - this.vel.z) * k;

    if (this.swimming) {
      // Auftrieb: Kopf an die Oberfläche, mit Ducken tauchen, mit Springen auftauchen
      const surfaceFeet = waterY - 1.45;
      let vy = 0;
      if (mods.diveHeld) vy = -2.4;
      else if (mods.jumpHeld) vy = 2.4;
      else vy = (surfaceFeet - p.y) * 2.5;
      // Blick nach unten/oben beim Schwimmen nach vorne
      if (move.y > 0.3 && Math.abs(this.camPitch) > 0.45 && !mods.jumpHeld) vy += Math.sin(this.camPitch) * base * move.y;
      this.vel.y += (vy - this.vel.y) * (1 - Math.exp(-5 * dt));
      this.onGround = false;
    } else {
      this.vel.y -= 21 * dt;
      if (mods.jumpTap && this.onGround && mods.canJump !== false && !this.crouch) { this.vel.y = 6.6; this.onGround = false; this.jumped = true; }
    }

    // Bewegen
    const prevY = p.y;
    p.x += this.vel.x * dt; p.z += this.vel.z * dt; p.y += this.vel.y * dt;
    this.physics.resolve(p, this.radius, this.height, { self: this, ignore: this.ignoreSet });
    // Weltgrenze
    const lim = w.half - 30;
    p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));

    const g = this.physics.groundAt(p.x, p.z, prevY, 0.65, this.radius);
    this.groundY = g;
    if (p.y <= g + 0.02) {
      if (!this.onGround && this.vel.y < -1) { this.fallSpeed = -this.vel.y; this.landed = 0.3; }
      p.y = g;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    } else if (this.onGround && p.y - g < 0.45 && this.vel.y <= 0) {
      // bergab am Boden bleiben
      p.y = g; this.vel.y = 0;
    } else if (!this.swimming) this.onGround = false;
    if (this.swimming && p.y < g) p.y = g;

    // Zu steile Hänge: abrutschen
    if (this.onGround && !this.swimming) {
      const n = w.normalAt(p.x, p.z);
      const tooSteep = n.y < 0.62 && Math.abs(g - w.heightAt(p.x, p.z)) < 0.05;
      if (tooSteep) {
        this.slide = Math.min(1, this.slide + dt * 3);
        this.vel.x += n.x * 22 * dt * this.slide; this.vel.z += n.z * 22 * dt * this.slide;
      } else this.slide = Math.max(0, this.slide - dt * 4);
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.underwater = p.y + this.eyeOffset < waterY - 0.05;
    this.landed = Math.max(0, this.landed - dt);

    // Körper dreht sich in Laufrichtung (3. Person) oder mit der Kamera (Ich-Sicht, Zielen)
    if (this.view === 'first' || mods.aiming) this.yaw = this.camYaw;
    else if (this.speed > 0.4) {
      const target = Math.atan2(-this.vel.x, -this.vel.z);
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-10 * dt));
    }
  }

  toggleView() { this.view = this.view === 'third' ? 'first' : 'third'; }

  // Kamera setzen. focus: Punkt, um den die Kamera kreist (beim Reiten der Kopf/Sattel des Tiers), dist: Abstand
  applyCamera(camera, dt, focus = null, dist = null, aiming = false) {
    const p = this.pos;
    const crouchDrop = this.crouch ? 0.55 : 0;
    if (this.view === 'first' && !focus) {
      camera.position.set(p.x - Math.sin(this.camYaw) * 0.12, p.y + this.eyeOffset - crouchDrop, p.z - Math.cos(this.camYaw) * 0.12);
      camera.rotation.set(this.camPitch, this.camYaw, 0, 'YXZ');
      return;
    }
    const target = focus ? focus.clone() : this._tmp.set(p.x, p.y + 1.55 - crouchDrop, p.z);
    const wantDist = dist ?? (aiming ? 2.2 : this.camDistTarget);
    this.camDist += (wantDist - this.camDist) * (1 - Math.exp(-8 * dt));
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const back = new THREE.Vector3(Math.sin(this.camYaw) * cp, -sp, Math.cos(this.camYaw) * cp);
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const sh = focus ? 0 : (aiming ? 0.75 : this.shoulder);
    const origin = target.clone().addScaledVector(right, sh * 0.6);
    // Gelände zwischen Spieler und Kamera?
    let d = this.camDist;
    for (let t = 0.3; t <= this.camDist; t += 0.25) {
      const x = origin.x + back.x * t, y = origin.y + back.y * t, z = origin.z + back.z * t;
      if (y < this.world.heightAt(x, z) + 0.35) { d = Math.max(0.4, t - 0.3); break; }
    }
    const pos = origin.clone().addScaledVector(back, d).addScaledVector(right, sh * 0.4);
    const gy = this.world.heightAt(pos.x, pos.z) + 0.3;
    if (pos.y < gy) pos.y = gy;
    camera.position.copy(pos);
    camera.rotation.set(this.camPitch, this.camYaw, 0, 'YXZ');
  }
}
