// Tiere: Erscheinen, Verhalten (KI), Kampf, Betäuben, Zähmen, Reiten, Kadaver.
import * as THREE from 'three';
import { SPECIES, BOSSES, statsAt, isPrey } from './species.js';
import { Inventory } from './inventory.js';
import { ITEMS } from './items.js';
import { BIOME } from '../world/gen.js';
import { hash2, mulberry32, clamp } from '../core/noise.js';

let factory = null;
// Aussehen kommt vom Tier-Modul; bis es da ist, gibt es einfache Platzhalter
export function setCreatureFactory(f) { factory = f; }

const CELL = 128;
const ACTIVE_R = 400, DESPAWN_R = 520, VISUAL_R = 420, LOD_R = 70;
const WILD_CAP = 46;
const _v = new THREE.Vector3();
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function placeholder(sp, opts) {
  const S = SPECIES[sp];
  const s = (opts.scale || 1) * (0.6 + S.size * 0.55);
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hash2(sp.length, sp.charCodeAt(0)) * 0.15 + 0.05, 0.35, 0.35) });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 0.7 * s, 1.8 * s), mat);
  body.position.y = 0.9 * s; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45 * s, 0.45 * s, 0.6 * s), mat);
  head.position.set(0, 1.25 * s, -1.1 * s); head.castShadow = true; g.add(head);
  return {
    root: g,
    info: { length: 2.4 * s, height: 1.5 * s, radius: 0.6 * s, mountOffset: new THREE.Vector3(0, 1.4 * s, 0), head, biteOffset: new THREE.Vector3(0, 1.2 * s, -1.5 * s), eyeHeight: 1.3 * s, attack: { duration: 0.8, hitAt: 0.45 }, attack2: null, canFly: !!S.flyer, canSwim: !!S.swimmer, quadruped: true, walkSpeed: S.walk, runSpeed: S.run },
    update(dt, st) { const ko = st.action === 'ko' || st.action === 'dead' || st.action === 'sleep'; g.rotation.z = ko ? 1.4 : 0; head.rotation.x = st.action === 'attack' ? -0.5 * Math.sin(Math.min(1, st.actionTime / 0.8) * Math.PI) : 0; },
    setSaddle() {}, setLod() {}, dispose() { g.traverse((o) => o.geometry?.dispose()); },
  };
}

export class Creatures {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.scene = game.scene;
    this.list = [];
    this.cells = new Map();      // Zelle → { pop: Set(uid), cool: Zeit }
    this.uid = 1;
    this.rnd = mulberry32(game.seed * 7 + 99);
    this.spawnTimer = 0;
    this.bossDead = new Set();
  }

  // ---------------- Erzeugen ----------------
  create(sp, x, z, opts = {}) {
    const S = SPECIES[sp];
    const boss = opts.boss || null;
    const level = opts.level || 1;
    const st = statsAt(sp, level, boss);
    const scale = boss ? BOSSES[boss].scale : (opts.scale || 1);
    const c = {
      uid: opts.uid || this.uid++, sp, S, boss, level, x, z, y: this.world.heightAt(x, z), yaw: opts.yaw ?? this.rnd() * Math.PI * 2,
      vx: 0, vz: 0, vy: 0, speed: 0, turn: 0, scale,
      hp: st.hp, hpMax: st.hp, dmg: st.dmg, torpor: 0, torporMax: st.torpor, stamina: st.stamina, staminaMax: st.stamina,
      weightMax: st.weight, speedMul: st.speed,
      state: 'wander', action: 'idle', actionTime: 0, target: null, home: { x, z }, goal: null, timer: this.rnd() * 3, think: this.rnd() * 0.3,
      atkCool: 0, hurt: 0, tamed: false, owner: null, name: S.short, cell: opts.cell || null, pack: opts.pack || 0,
      visual: null, collider: null, dead: false, deadTime: 0, drops: null, alt: 0, alarmCool: 0, soundCool: 2 + this.rnd() * 10,
      tame: null, inv: null, saddle: false, mode: 'folgen', stance: 'neutral', lv: { hp: 0, stamina: 0, weight: 0, melee: 0, speed: 0, food: 0 }, points: 0, xp: 0,
      food: 100, foodMax: 100, eggTimer: 200 + this.rnd() * 200, rider: null, rideInput: null, aggroUntil: 0, lastHitBy: null, inWater: false, flying: !!S.flyer && !opts.tamed,
    };
    c.radius = 0.6; c.height = 1.5;
    this.attachVisual(c);
    this.game.sound?.prepare?.(sp);
    c.collider = { x, z, r: c.radius, y0: c.y, y1: c.y + c.height, ref: c };
    this.game.physics.circles.add(c.collider);
    this.list.push(c);
    return c;
  }

  attachVisual(c) {
    if (c.visual) return;
    const f = factory || placeholder;
    try { c.visual = f(c.sp, { seed: c.uid * 13 + (c.colorSeed || 0), scale: c.scale, saddle: c.saddle, boss: c.boss }); }
    catch (e) { console.warn('Tiermodell', c.sp, e); c.visual = placeholder(c.sp, { scale: c.scale }); }
    const I = c.visual.info;
    c.radius = I.radius; c.height = I.height;
    if (c.collider) { c.collider.r = c.radius; }
    c.visual.setSaddle?.(c.saddle);
    c.visual.root.position.set(c.x, c.y, c.z);
    c.visual.root.rotation.y = c.yaw;
    this.scene.add(c.visual.root);
  }
  dropVisual(c) {
    if (!c.visual) return;
    this.scene.remove(c.visual.root);
    c.visual.dispose?.();
    c.visual = null;
  }

  remove(c) {
    this.dropVisual(c);
    this.game.physics.circles.delete(c.collider);
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
    if (c.cell) this.cells.get(c.cell)?.pop.delete(c.uid);
    if (this.game.rideTarget === c) this.game.dismount?.();
  }

  // ---------------- Erscheinen um den Spieler ----------------
  levelFor(sp, x, z) {
    const S = SPECIES[sp];
    const [lo, hi] = S.level;
    // Süden leicht, Norden/Vulkan schwer
    const north = clamp((1400 - z) / 3000, 0, 1);
    const vol = Math.hypot(x - this.world.volcano.x, z - this.world.volcano.z) < 700 ? 0.25 : 0;
    const d = clamp(north * 0.85 + vol + (this.game.diff?.levelShift ?? 0), 0, 1);
    const r = this.rnd();
    const top = lo + (hi - lo) * Math.min(1, 0.35 + d * 0.75);
    return Math.max(1, Math.round(lo + (top - lo) * Math.pow(r, 1.3)));
  }

  pickSpecies(biome, rr, waterCell) {
    const opts = [];
    for (const [id, S] of Object.entries(SPECIES)) {
      if (waterCell) { if (S.waterOnly || (S.riverSpawn && waterCell === 'river')) opts.push([id, S.waterOnly ? 3 : (id === 'spino' && (biome === BIOME.SWAMP || biome === BIOME.JUNGLE) ? 0.3 : 0)]); continue; }
      if (S.waterOnly) continue;
      for (const [b, w] of S.spawn) if (b === biome) opts.push([id, w]);
    }
    const sum = opts.reduce((a, o) => a + o[1], 0);
    if (sum <= 0) return null;
    let r = rr * sum;
    for (const [id, w] of opts) { r -= w; if (r <= 0) return id; }
    return opts[opts.length - 1][0];
  }

  spawnAround(px, pz, initial = false) {
    const w = this.world;
    const ci = Math.floor((px + 2048) / CELL), cj = Math.floor((pz + 2048) / CELL);
    const R = Math.ceil(ACTIVE_R / CELL);
    let wild = 0;
    for (const c of this.list) if (!c.tamed && !c.boss) wild++;
    const now = this.game.clock;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      if (wild >= WILD_CAP) return;
      const i = ci + di, j = cj + dj;
      const cx = -2048 + (i + 0.5) * CELL, cz = -2048 + (j + 0.5) * CELL;
      const d = Math.hypot(cx - px, cz - pz);
      if (d > ACTIVE_R) continue;
      if (!initial && d < 150) continue;
      const key = i + ',' + j;
      let cell = this.cells.get(key);
      if (!cell) { cell = { pop: new Set(), cool: 0 }; this.cells.set(key, cell); }
      if (cell.pop.size > 0 || now < cell.cool) continue;
      // einmal „würfeln“, dann eine Weile Ruhe in dieser Zelle
      cell.cool = now + 240 + this.rnd() * 240;
      const x = cx + (this.rnd() - 0.5) * CELL * 0.8, z = cz + (this.rnd() - 0.5) * CELL * 0.8;
      if (!w.inBounds(x, z)) continue;
      const gy = w.heightAt(x, z), wy = w.waterAt(x, z);
      const depth = wy - gy;
      let waterCell = null;
      if (depth > 1.6) waterCell = wy > 0.5 ? 'river' : (depth < 25 ? 'sea' : null);
      if (depth > 0.3 && !waterCell) continue;
      if (waterCell === 'sea' && this.rnd() > 0.55) continue;
      if (!waterCell && this.rnd() > 0.62) continue;
      const biome = w.biomeAt(x, z);
      const sp = this.pickSpecies(waterCell ? biome : biome, this.rnd(), waterCell);
      if (!sp) continue;
      const S = SPECIES[sp];
      const n = S.group[0] + Math.floor(this.rnd() * (S.group[1] - S.group[0] + 1));
      const pack = this.uid * 31 + 7;
      for (let k = 0; k < n; k++) {
        const a = this.rnd() * Math.PI * 2, r = 2 + this.rnd() * (3 + S.size * 2);
        const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
        if (!S.swimmer && w.isWater(sx, sz) && w.waterAt(sx, sz) - w.heightAt(sx, sz) > 0.6) continue;
        if (S.waterOnly && w.waterAt(sx, sz) - w.heightAt(sx, sz) < 1.2) continue;
        const c = this.create(sp, sx, sz, { level: this.levelFor(sp, sx, sz), cell: key, pack });
        if (S.flyer) { c.alt = 25 + this.rnd() * 30; c.y = w.heightAt(sx, sz) + c.alt; }
        if (S.waterOnly) c.y = w.waterAt(sx, sz) - 1 - this.rnd() * Math.min(4, depth - 1.5);
        cell.pop.add(c.uid);
        wild++;
      }
    }
  }

  spawnBosses(px, pz) {
    for (const b of this.world.pois.bosses) {
      if (this.bossDead.has(b.id)) continue;
      const d = Math.hypot(b.x - px, b.z - pz);
      const present = this.list.find((c) => c.boss === b.id);
      if (!present && d < 260) {
        const c = this.create(BOSSES[b.id].base, b.x, b.z, { boss: b.id, level: BOSSES[b.id].level });
        c.home = { x: b.x, z: b.z };
        c.name = BOSSES[b.id].name;
        c.state = 'wander';
        this.game.onBossNear?.(c);
      } else if (present && d > 600) this.remove(present);
    }
  }

  // ---------------- Abfragen ----------------
  nearest(x, z, r, filter) {
    let best = null, bd = r * r;
    for (const c of this.list) {
      if (filter && !filter(c)) continue;
      const dx = c.x - x, dz = c.z - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  alive(c) { return c && !c.dead && this.list.includes(c); }

  // ---------------- Schaden ----------------
  // src: 'player' | creature; ko: Betäubung
  damage(c, dmg, ko = 0, src = 'player', opts = {}) {
    if (c.dead) return 0;
    const S = c.S;
    let d = dmg;
    if (S.armored && !opts.blunt) d *= 1 - S.armored;
    if (c.tamed) {
      const melee = 1;
      d *= 1 / melee;
    }
    if (c.boss && opts.byTame) d *= 1.0;
    c.hp -= d;
    c.hurt = 1;
    c.lastHitBy = src;
    if (ko > 0 && !c.boss) {
      c.torpor = Math.min(c.torporMax * 1.6, c.torpor + ko * (opts.koMul || 1));
    }
    // Zähmen: Schaden während K.o. senkt die Wirksamkeit
    if (c.state === 'ko' && c.tame && d > 0) c.tame.eff = Math.max(0, c.tame.eff - Math.min(0.3, (d / c.hpMax) * 1.6));
    this.game.sound?.creature?.(c.sp, 'schmerz', { pos: c, scale: c.scale });
    if (c.hp <= 0) { this.kill(c, src); return d; }
    if (c.torpor >= c.torporMax && c.state !== 'ko' && !c.boss && !c.tamed && S.tame) this.knockOut(c);
    else if (c.state !== 'ko') this.react(c, src);
    return d;
  }

  react(c, src) {
    const S = c.S;
    if (c.tamed) {
      if (src !== 'player' && src && c.stance !== 'passiv') { c.target = src; c.state = 'chase'; c.aggroUntil = this.game.clock + 15; }
      return;
    }
    if (S.temper === 'flucht' || (S.temper === 'scheu' && c.hp > c.hpMax * 0.2)) { this.flee(c, src); return; }
    c.target = src; c.state = 'chase'; c.aggroUntil = this.game.clock + 25;
    // Rudel hilft
    if (c.pack) for (const o of this.list) if (o !== c && o.pack === c.pack && !o.dead && o.state !== 'ko' && Math.hypot(o.x - c.x, o.z - c.z) < 50) { o.target = src; o.state = 'chase'; o.aggroUntil = c.aggroUntil; }
  }

  flee(c, from) {
    c.state = 'flee';
    c.timer = 5 + this.rnd() * 4;
    const fx = from === 'player' ? this.game.ppos.x : from?.x ?? c.x, fz = from === 'player' ? this.game.ppos.z : from?.z ?? c.z;
    const a = Math.atan2(c.x - fx, c.z - fz) + (this.rnd() - 0.5) * 0.8;
    c.goal = { x: c.x + Math.sin(a) * 60, z: c.z + Math.cos(a) * 60 };
    if (c.S.alarm && c.alarmCool <= 0) {
      c.alarmCool = 8;
      this.game.sound?.creature?.(c.sp, 'ruf', { pos: c, scale: c.scale });
      for (const o of this.list) if (o !== c && !o.tamed && !o.dead && o.state !== 'ko' && (o.S.temper === 'flucht' || o.S.temper === 'scheu') && Math.hypot(o.x - c.x, o.z - c.z) < 45) { o.state = 'flee'; o.timer = 6; o.goal = { x: o.x + (o.x - fx) * 2, z: o.z + (o.z - fz) * 2 }; }
    }
  }

  knockOut(c) {
    c.state = 'ko'; c.action = 'ko'; c.actionTime = 0; c.target = null; c.vx = c.vz = 0; c.speed = 0;
    if (!c.tame) c.tame = { progress: 0, eff: 1, eat: 0, inv: new Inventory(20) };
    if (c.S.flyer) c.flying = false;
    this.game.onKO?.(c);
    this.game.sound?.creature?.(c.sp, 'schlaf', { pos: c, scale: c.scale });
  }

  kill(c, src) {
    c.dead = true; c.state = 'dead'; c.action = 'dead'; c.actionTime = 0; c.hp = 0; c.deadTime = this.game.clock;
    c.vx = c.vz = 0; c.speed = 0;
    const S = c.S;
    // Beute im Kadaver
    const mult = 1 + (c.level - 1) * 0.02;
    c.drops = {};
    for (const [id, n] of Object.entries(S.drops)) c.drops[id] = Math.max(1, Math.round(n * mult * (c.boss ? 3 : 1)));
    if (c.boss === 'narbenkoenig') c.drops.zeitsplitter_feuer = 1;
    if (c.boss === 'frostriese') c.drops.zeitsplitter_eis = 1;
    c.carcassHP = Object.values(c.drops).reduce((a, b) => a + b, 0);
    if (c.flying) c.flying = false;
    this.game.sound?.creature?.(c.sp, 'tod', { pos: c, scale: c.scale });
    if (c.cell) { const cell = this.cells.get(c.cell); if (cell) { cell.pop.delete(c.uid); cell.cool = this.game.clock + 300; } }
    if (c.boss) this.bossDead.add(c.boss);
    this.game.onKill?.(c, src);
  }

  // Kadaver zerlegen: factors aus Werkzeug; gibt [{id,n}]
  harvestCarcass(c, factors, power = 1) {
    if (!c.dead || !c.drops) return null;
    const out = [];
    const take = (id, f) => {
      if (!c.drops[id]) return;
      // zufällig runden: auch kleine Faktoren (bloße Hände) bringen im Mittel ihren Anteil
      const x = (0.6 + Math.random() * 0.8) * f * power * (c.S.size >= 4 ? 2 : 1);
      let n = Math.max(0, Math.floor(x + Math.random()));
      n = Math.min(n, c.drops[id]);
      if (n > 0) { c.drops[id] -= n; out.push({ id, n }); }
    };
    const fc = factors.carcass ?? 0, fh = factors.hide ?? fc * 0.5;
    take('fleisch_roh', fc);
    take('fell', fh);
    take('wolle', fh);
    take('knochen', fc * 0.4);
    if (fc >= 2) take('edelfleisch_roh', fc * 0.3);
    take('fisch_roh', Math.max(1, fc));
    for (const id of ['zeitsplitter_feuer', 'zeitsplitter_eis']) if (c.drops[id] && out.length === 0 || (c.drops[id] && Math.random() < 0.5)) take(id, 1);
    const left = Object.values(c.drops).reduce((a, b) => a + b, 0);
    if (left <= 0 || out.length === 0 && fc <= 0.2) { if (left <= 0) c.drops = null; }
    if (!c.drops) c.removeAt = this.game.clock + 2;
    return out;
  }

  // ---------------- Zähmen ----------------
  tameNeed(c) { return (8 + c.level * 0.45) / (c.S.tame?.rate || 1); }
  foodValue(c, id) {
    const T = c.S.tame; if (!T || !T.foods.includes(id)) return 0;
    if (id === 'zaehmfutter') return 4;
    return ITEMS[id]?.taming || 1;
  }
  finishTame(c) {
    const eff = c.tame?.eff ?? 1;
    const bonus = Math.floor(c.level * 0.5 * eff);
    c.level += bonus;
    const st = statsAt(c.sp, c.level);
    Object.assign(c, { hpMax: st.hp, hp: st.hp, dmg: st.dmg, torporMax: st.torpor, staminaMax: st.stamina, stamina: st.stamina, weightMax: st.weight });
    c.tamed = true; c.owner = 'player'; c.state = 'follow'; c.action = 'idle'; c.torpor = 0;
    c.inv = c.tame?.inv || new Inventory(40);
    c.inv.size = 40; while (c.inv.slots.length < 40) c.inv.slots.push(null);
    c.tame = null; c.mode = 'folgen'; c.food = c.foodMax * 0.8; c.flying = false;
    if (c.cell) { this.cells.get(c.cell)?.pop.delete(c.uid); c.cell = null; }
    c.pack = 0;
    this.game.onTamed?.(c, bonus, eff);
  }

  tamedStat(c, k) {
    const base = statsAt(c.sp, c.level);
    const per = { hp: 0.05, stamina: 0.05, weight: 0.04, melee: 0.03, speed: 0.015, food: 0.05 }[k];
    return 1 + per * (c.lv[k] || 0);
  }
  spendTamePoint(c, k) {
    if (c.points <= 0) return false;
    c.points--; c.lv[k] = (c.lv[k] || 0) + 1;
    const st = statsAt(c.sp, c.level);
    c.hpMax = Math.round(st.hp * this.tamedStat(c, 'hp')); if (k === 'hp') c.hp += st.hp * 0.05;
    c.staminaMax = Math.round(st.stamina * this.tamedStat(c, 'stamina'));
    c.weightMax = Math.round(st.weight * this.tamedStat(c, 'weight'));
    c.dmg = st.dmg * this.tamedStat(c, 'melee');
    c.speedMul = this.tamedStat(c, 'speed');
    c.foodMax = 100 * this.tamedStat(c, 'food');
    return true;
  }
  addTameXP(c, n) {
    c.xp += n;
    const need = 40 * Math.pow(c.level, 1.4);
    while (c.xp >= need * (1 + (c.lvlGained || 0) * 0.05)) { c.xp -= need; c.level++; c.points++; c.lvlGained = (c.lvlGained || 0) + 1; this.game.onTameLevel?.(c); }
  }

  // ---------------- Bewegung ----------------
  steer(c, dt, gx, gz, speed, opts = {}) {
    const w = this.world;
    const want = Math.atan2(-(gx - c.x), -(gz - c.z));
    const turnRate = (c.S.size <= 1 ? 6 : c.S.size <= 3 ? 3.5 : c.S.size <= 5 ? 2.0 : 1.3) * (opts.turnMul || 1);
    let d = angDiff(want, c.yaw);
    // Hindernis voraus? (Wasser, Steilhang)
    const look = c.radius * 2 + 3;
    const ax = c.x - Math.sin(c.yaw) * look, az = c.z - Math.cos(c.yaw) * look;
    const ay = w.heightAt(ax, az), awy = w.waterAt(ax, az);
    const S = c.S;
    let blocked = false;
    if (!S.swimmer && !c.flying && awy - ay > 0.9 + c.height * 0.25) blocked = true;
    if (S.waterOnly && awy - ay < 1.2) blocked = true;
    if (!c.flying && !S.waterOnly && Math.abs(ay - c.y) / look > 0.9 && ay > c.y) blocked = true;
    if (!w.inBounds(ax, az)) blocked = true;
    if (blocked) { d = (c._side || 1) * Math.PI * 0.6; if (this.rnd() < 0.02) c._side = -(c._side || 1); c.stuck = (c.stuck || 0) + dt; }
    else c.stuck = Math.max(0, (c.stuck || 0) - dt);
    const maxT = turnRate * dt;
    const t = clamp(d, -maxT, maxT);
    c.yaw += t;
    c.turn = t / Math.max(dt, 1e-4);
    const ease = blocked ? 0.3 : clamp(1.4 - Math.abs(d) / 1.6, 0.25, 1);
    const target = speed * ease;
    c.speed += (target - c.speed) * (1 - Math.exp(-(S.size <= 2 ? 5 : 2.2) * dt));
  }

  move(c, dt) {
    const w = this.world;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    c.x += fx * c.speed * dt;
    c.z += fz * c.speed * dt;
    const p = _v.set(c.x, c.y, c.z);
    if (!c.S.waterOnly) this.game.physics.resolve(p, c.radius * 0.75, c.height, { self: c, soft: true, ignoreNodes: c.S.size >= 6 });
    c.x = clamp(p.x, -2000, 2000); c.z = clamp(p.z, -2000, 2000);
    const gy = w.heightAt(c.x, c.z), wy = w.waterAt(c.x, c.z);
    const depth = wy - gy;
    c.inWater = depth > c.height * 0.55;
    if (c.flying) {
      const targetY = Math.max(gy, wy) + c.alt;
      c.y += (targetY - c.y) * (1 - Math.exp(-1.2 * dt));
    } else if (c.S.waterOnly) {
      const tgt = clamp(c.y, gy + 0.4, wy - 0.4);
      c.y += (tgt - c.y) * Math.min(1, dt * 2);
    } else if (c.inWater && c.S.swimmer) {
      const tgt = Math.max(gy, wy - c.height * 0.75);
      c.y += (tgt - c.y) * Math.min(1, dt * 3);
    } else if (c.inWater) {
      c.y = Math.max(gy, wy - c.height * 0.8);
    } else {
      const fg = this.game.physics.groundAt(c.x, c.z, c.y + 0.5, 0.8, c.radius * 0.5);
      c.y += (fg - c.y) * Math.min(1, dt * 12);
      if (Math.abs(fg - c.y) > 3) c.y = fg;
    }
  }

  // ---------------- Haupt-Schleife ----------------
  update(dt, ctx) {
    if (dt <= 0) return;
    const g = this.game;
    const px = ctx.px, pz = ctx.pz;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 1.5;
      this.spawnAround(px, pz, ctx.initial);
      this.spawnBosses(px, pz);
      // weit Entferntes entfernen
      for (const c of [...this.list]) {
        const d = Math.hypot(c.x - px, c.z - pz);
        if (!c.tamed && !c.boss && d > DESPAWN_R && c.state !== 'ko') this.remove(c);
        else if (c.dead && c.removeAt && g.clock > c.removeAt) this.remove(c);
        else if (c.dead && g.clock - c.deadTime > 420) this.remove(c);
      }
    }
    for (const c of this.list) {
      const dist = Math.hypot(c.x - px, c.z - pz);
      c.dist = dist;
      // Sichtbarkeit
      if (dist < VISUAL_R && !c.visual) this.attachVisual(c);
      else if (dist > VISUAL_R + 40 && c.visual && !c.tamed) this.dropVisual(c);
      c.hurt = Math.max(0, c.hurt - dt * 3);
      c.atkCool -= dt; c.alarmCool -= dt; c.actionTime += dt;
      // Denken (nicht jede Runde)
      c.think -= dt;
      const far = dist > 160;
      if (c.think <= 0) { c.think = far ? 0.6 : 0.2; if (!c.rider) this.think(c, ctx); }
      if (c.rider) this.rideUpdate(c, dt, ctx);
      else this.act(c, dt, ctx);
      if (!c.dead && c.state !== 'ko') this.move(c, dt);
      else c.speed = 0;
      // Betäubung klingt ab
      if (c.state === 'ko') this.koUpdate(c, dt);
      else if (c.torpor > 0) c.torpor = Math.max(0, c.torpor - c.torporMax * 0.03 * dt);
      if (c.tamed) this.tamedUpkeep(c, dt, ctx);
      // Geräusche ab und zu
      c.soundCool -= dt;
      if (c.soundCool <= 0 && !c.dead && dist < 160) {
        c.soundCool = 8 + this.rnd() * 18;
        if (c.state !== 'ko') g.sound?.creature?.(c.sp, c.state === 'chase' ? 'bruell' : 'ruf', { pos: c, scale: c.scale });
      }
      // Ausdauer
      if (c.speed > (c.visual?.info.walkSpeed || c.S.walk) * 1.3) c.stamina = Math.max(0, c.stamina - 6 * dt);
      else c.stamina = Math.min(c.staminaMax, c.stamina + 10 * dt);
      // Kollider
      c.collider.x = c.x; c.collider.z = c.z; c.collider.r = c.dead || c.state === 'ko' ? c.radius * 0.7 : c.radius * 0.85;
      c.collider.y0 = c.y; c.collider.y1 = c.y + c.height;
      // Aussehen
      if (c.visual && (dist < 160 || g.frame % 2 === 0)) {
        const v = c.visual;
        v.root.position.set(c.x, c.y, c.z);
        v.root.rotation.y = c.yaw;
        if (v.setLod && (c._lod !== (dist > LOD_R ? 1 : 0))) { c._lod = dist > LOD_R ? 1 : 0; v.setLod(c._lod); }
        const act = c.dead ? 'dead' : c.state === 'ko' ? 'ko' : c.flying ? (c.action === 'attack' ? 'attack' : 'fly') : c.inWater && c.S.swimmer ? (c.action === 'attack' ? 'attack' : 'swim') : c.action === 'idle' && c.speed > 0.3 ? 'move' : c.action;
        v.update(dist < 160 ? dt : dt * 2, { speed: c.speed, turn: c.turn, action: act, actionTime: c.actionTime, look: c.lookAt || null, ground: (x, z) => this.world.heightAt(x, z), pitch: c.pitch || 0, hurt: c.hurt, wet: c.inWater });
      }
    }
  }

  think(c, ctx) {
    const g = this.game, S = c.S;
    if (c.dead || c.state === 'ko') return;
    if (c.tamed) return this.thinkTamed(c, ctx);
    const pd = Math.hypot(c.x - ctx.px, c.z - ctx.pz);
    const stealth = (ctx.crouch ? 0.55 : 1) * (ctx.night ? 0.75 : 1) * (g.diff?.aggro ?? 1);
    const sees = ctx.playerAlive && pd < S.sight * stealth;
    if (c.boss) return this.thinkBoss(c, ctx, pd);
    // Zielsuche
    if (c.state === 'chase') {
      const tgt = c.target;
      const tx = tgt === 'player' ? ctx.px : tgt?.x, tz = tgt === 'player' ? ctx.pz : tgt?.z;
      const lost = tgt == null || (tgt === 'player' ? !ctx.playerAlive : (tgt.dead || !this.list.includes(tgt))) || Math.hypot(c.x - tx, c.z - tz) > S.sight * 2.2 || g.clock > c.aggroUntil;
      if (lost) { c.state = 'wander'; c.target = null; c.goal = null; }
      // Raubtier, das von einem Reiter auf großem Tier verfolgt wird, gibt evtl. auf
      return;
    }
    if (c.state === 'flee') { if ((c.timer -= 0.2) <= 0) { c.state = 'wander'; c.goal = null; } return; }
    if (S.temper === 'jaeger' && sees && pd < S.aggro * stealth * (ctx.riding ? 1.2 : 1)) {
      // kleinere Jäger trauen sich nicht an großen Reittieren heran
      if (!(ctx.riding && ctx.rideSize > S.size + 1)) { c.target = 'player'; c.state = 'chase'; c.aggroUntil = g.clock + 30; this.react(c, 'player'); g.onAggro?.(c); return; }
    }
    // Revier-Tiere (Triceratops, Stegosaurus, Ankylosaurus, Mammut): nur auf „Brutal“ verteidigen sie ihr Revier –
    // und auch dann erst nach einer Drohung, wenn man trotzdem sehr nah bleibt. Sonst wehren sie sich nur, wenn man sie angreift.
    if (S.temper === 'revier' && g.diff?.territorial && sees && pd < S.aggro * stealth) {
      if (!c.warnedAt || g.clock - c.warnedAt > 20) { c.warnedAt = g.clock; c.action = 'roar'; c.actionTime = 0; g.sound?.creature?.(c.sp, 'bruell', { pos: c, scale: c.scale }); return; }
      if (g.clock - c.warnedAt > 3 && pd < S.aggro * 0.6 * stealth) { c.target = 'player'; c.state = 'chase'; c.aggroUntil = g.clock + 12; g.onAggro?.(c); return; }
    }
    if ((S.temper === 'flucht' || S.temper === 'scheu') && sees && pd < S.sight * 0.55 * stealth && !(c.S.tame?.mode === 'passiv' && ctx.crouch && ctx.holdingFoodFor === c.sp)) { this.flee(c, 'player'); return; }
    // Jäger jagen Beute, Beute flieht vor Jägern
    if (this.rnd() < 0.25) {
      for (const o of this.list) {
        if (o === c || o.dead || o.state === 'ko') continue;
        const d = Math.hypot(o.x - c.x, o.z - c.z);
        if (d > 40) continue;
        if (S.temper === 'jaeger' && !o.tamed && isPrey(c.sp, o.sp) && d < S.aggro * 0.8 && this.rnd() < 0.3) { c.target = o; c.state = 'chase'; c.aggroUntil = g.clock + 20; break; }
        if ((S.temper === 'flucht' || S.temper === 'scheu') && o.S.temper === 'jaeger' && isPrey(o.sp, c.sp) && d < S.sight * 0.5) { this.flee(c, o); break; }
        if (S.temper === 'jaeger' && o.tamed && !o.rider && isPrey(c.sp, o.sp) && d < S.aggro * 0.6) { c.target = o; c.state = 'chase'; c.aggroUntil = g.clock + 20; break; }
      }
    }
    // Herumstreifen
    if (c.state === 'wander' || c.state === 'idle' || c.state === 'graze') {
      c.timer -= 0.2;
      if (c.timer <= 0) {
        const r = this.rnd();
        if (r < 0.45) {
          c.state = 'wander';
          const a = this.rnd() * Math.PI * 2;
          let rr = 10 + this.rnd() * (25 + S.size * 6);
          const hx = c.home.x, hz = c.home.z;
          if (S.flyer) rr *= 2.5;
          c.goal = { x: hx + Math.cos(a) * rr, z: hz + Math.sin(a) * rr };
          c.timer = 6 + this.rnd() * 10;
        } else if (r < 0.8) { c.state = 'graze'; c.goal = null; c.timer = 4 + this.rnd() * 8; c.action = S.diet === 'pflanzen' && this.rnd() < 0.7 ? 'eat' : 'idle'; c.actionTime = 0; }
        else { c.state = 'idle'; c.goal = null; c.timer = 3 + this.rnd() * 5; c.action = 'idle'; }
        if (S.flyer) { c.alt = 18 + this.rnd() * 40; }
      }
    }
  }

  thinkBoss(c, ctx, pd) {
    const g = this.game;
    if (!ctx.playerAlive || pd > 220) { c.state = 'wander'; c.target = null; if (Math.hypot(c.x - c.home.x, c.z - c.home.z) > 40) c.goal = { ...c.home }; return; }
    if (pd < 140 && c.state !== 'chase') { c.state = 'chase'; c.target = 'player'; c.aggroUntil = g.clock + 999; c.action = 'roar'; c.actionTime = 0; g.sound?.creature?.(c.sp, 'bruell', { pos: c, scale: c.scale }); g.onBossFight?.(c); }
    // Frostriese ruft Säbelzahnkatzen
    const B = BOSSES[c.boss];
    if (B.summons) {
      c.summoned = c.summoned || 0;
      const thr = [0.7, 0.4];
      if (c.summoned < thr.length && c.hp < c.hpMax * thr[c.summoned]) {
        c.summoned++;
        c.action = 'roar'; c.actionTime = 0;
        for (let k = 0; k < 2; k++) {
          const a = this.rnd() * Math.PI * 2;
          const s = this.create(B.summons, c.x + Math.cos(a) * 18, c.z + Math.sin(a) * 18, { level: 22 });
          s.target = 'player'; s.state = 'chase'; s.aggroUntil = g.clock + 60;
        }
        g.onBossSummon?.(c);
      }
    }
  }

  thinkTamed(c, ctx) {
    const g = this.game;
    if (c.state === 'chase') {
      const t = c.target;
      if (!t || t === 'player' || t.dead || !this.list.includes(t) || g.clock > c.aggroUntil) { c.state = c.mode === 'bleiben' ? 'stay' : 'follow'; c.target = null; }
      return;
    }
    // aggressive Haltung: wilde Feinde in der Nähe angreifen
    if (c.stance === 'aggressiv' || (c.stance === 'neutral' && c.mode === 'folgen')) {
      const foe = this.nearest(c.x, c.z, c.stance === 'aggressiv' ? 30 : 18, (o) => !o.tamed && !o.dead && o.state !== 'ko' && (o.state === 'chase' && (o.target === 'player' || o.target?.tamed)) || (c.stance === 'aggressiv' && !o.tamed && !o.dead && o.state !== 'ko' && o.S.temper !== 'flucht' && o.S.size > 0));
      if (foe) { c.target = foe; c.state = 'chase'; c.aggroUntil = g.clock + 20; return; }
    }
    if (c.mode === 'folgen') c.state = 'follow';
    else if (c.mode === 'bleiben') c.state = 'stay';
    else c.state = 'wanderTame';
  }

  act(c, dt, ctx) {
    const S = c.S, g = this.game;
    if (c.dead || c.state === 'ko') return;
    const walk = (c.visual?.info.walkSpeed || S.walk) * c.speedMul, run = (c.visual?.info.runSpeed || S.run) * c.speedMul;
    // laufende Aktion (Angriff, Brüllen) zu Ende spielen
    const A = c.visual?.info.attack || { duration: 0.8, hitAt: 0.45 };
    if (c.action === 'attack') {
      if (!c.hitDone && c.actionTime >= A.duration * A.hitAt) { c.hitDone = true; this.resolveAttack(c); }
      if (c.actionTime >= A.duration) c.action = 'idle';
      c.speed *= 0.9;
      return;
    }
    if (c.action === 'roar' && c.actionTime < 1.6) { c.speed *= 0.9; return; }
    if (c.action === 'roar') c.action = 'idle';
    if (c.state === 'chase') {
      const t = c.target;
      const tx = t === 'player' ? ctx.px : t.x, tz = t === 'player' ? ctx.pz : t.z;
      const tr = t === 'player' ? (ctx.riding ? ctx.rideRadius : 0.4) : t.radius;
      const d = Math.hypot(tx - c.x, tz - c.z);
      const reach = c.radius + tr + (c.visual?.info.length || 2) * 0.25 + 0.6;
      c.lookAt = _v.set(tx, (t === 'player' ? ctx.py + 1.4 : t.y + t.height * 0.6), tz).clone();
      if (d < reach) {
        const face = angDiff(Math.atan2(-(tx - c.x), -(tz - c.z)), c.yaw);
        c.yaw += clamp(face, -3 * dt, 3 * dt);
        c.speed *= 0.8;
        if (c.atkCool <= 0 && Math.abs(face) < 0.6) { c.action = 'attack'; c.actionTime = 0; c.hitDone = false; c.atkCool = A.duration + 0.5 + this.rnd() * 0.6; g.sound?.creature?.(c.sp, 'angriff', { pos: c, scale: c.scale }); }
      } else {
        const sp = c.stamina > 5 ? run : walk * 1.2;
        this.steer(c, dt, tx, tz, c.flying ? Math.max(sp, 10) : sp, { turnMul: 1.3 });
        if (c.flying) c.alt = Math.max(2, c.alt - dt * 8); // Flieger stoßen herab
      }
      return;
    }
    c.lookAt = null;
    if (c.state === 'flee' && c.goal) { this.steer(c, dt, c.goal.x, c.goal.z, c.stamina > 5 ? run : walk * 1.5); return; }
    if (c.state === 'follow') {
      const d = Math.hypot(ctx.px - c.x, ctx.pz - c.z);
      const keep = c.radius + 2.5 + (c.slot || 0) * 0.8;
      if (d > keep) this.steer(c, dt, ctx.px, ctx.pz, d > 18 ? run : d > keep + 4 ? walk * 1.6 : walk);
      else { c.speed *= 0.85; if (c.speed < 0.2) c.action = 'idle'; }
      if (d > 140 && !c.S.waterOnly) { c.x = ctx.px + 4; c.z = ctx.pz + 4; c.y = this.world.heightAt(c.x, c.z); } // aufholen
      return;
    }
    if (c.state === 'stay') { c.speed *= 0.85; return; }
    if (c.state === 'wanderTame') {
      if (!c.goal || Math.hypot(c.goal.x - c.x, c.goal.z - c.z) < 2) { const a = this.rnd() * 6.28; c.goal = { x: (c.anchor?.x ?? c.x) + Math.cos(a) * 15, z: (c.anchor?.z ?? c.z) + Math.sin(a) * 15 }; }
      this.steer(c, dt, c.goal.x, c.goal.z, walk * 0.6);
      return;
    }
    if (c.state === 'wander' && c.goal) {
      const d = Math.hypot(c.goal.x - c.x, c.goal.z - c.z);
      if (d < 2 + c.radius || (c.stuck || 0) > 3) { c.goal = null; c.state = 'idle'; c.timer = 2 + this.rnd() * 4; c.stuck = 0; }
      else this.steer(c, dt, c.goal.x, c.goal.z, S.flyer ? (S.fly || 14) : walk);
      if (c.action !== 'idle' && c.action !== 'move') c.action = 'idle';
      return;
    }
    c.speed *= Math.exp(-3 * dt);
    if (S.flyer && c.flying) this.steer(c, dt, c.home.x + Math.cos(g.clock * 0.05 + c.uid) * 60, c.home.z + Math.sin(g.clock * 0.05 + c.uid) * 60, S.fly || 14);
    if (S.waterOnly) this.steer(c, dt, c.home.x + Math.cos(g.clock * 0.2 + c.uid) * 8, c.home.z + Math.sin(g.clock * 0.2 + c.uid) * 8, walk);
  }

  resolveAttack(c) {
    const g = this.game;
    const t = c.target;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const reach = c.radius + (c.visual?.info.length || 2) * 0.3 + 1.6;
    const inFront = (x, z, r) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d > reach + r) return false;
      return (dx * fx + dz * fz) / (d || 1) > 0.2 || d < c.radius + r;
    };
    if (t === 'player' || (c.boss && g.ppos)) {
      const pr = g.riding ? g.rideTarget.radius : 0.4;
      const px = g.riding ? g.rideTarget.x : g.ppos.x, pz = g.riding ? g.rideTarget.z : g.ppos.z;
      if (inFront(px, pz, pr)) {
        if (g.riding) this.damage(g.rideTarget, c.dmg, 0, c);
        else g.damagePlayer(c.dmg, c);
        if (c.boss && this.rnd() < 0.35) g.onBossStomp?.(c);
      }
      return;
    }
    if (t && t !== 'player' && !t.dead && inFront(t.x, t.z, t.radius)) {
      this.damage(t, c.dmg, 0, c, { byTame: c.tamed });
      if (t.dead && c.tamed) this.addTameXP(c, t.S.xp * (1 + t.level * 0.1));
    }
  }

  koUpdate(c, dt) {
    const S = c.S;
    c.torpor -= c.torporMax * 0.011 * dt;   // ~90 s ohne Schlafmittel
    const T = c.tame;
    if (T) {
      T.eat -= dt;
      if (T.eat <= 0) {
        // frisst Lieblingsfutter aus seinem Futter-Inventar, das Beste zuerst
        let best = null, bv = 0;
        for (const s of T.inv.slots) if (s) { const v = this.foodValue(c, s.id); if (v > bv) { bv = v; best = s.id; } }
        if (best) {
          T.inv.remove(best, 1);
          T.progress += bv / this.tameNeed(c);
          T.eat = 3.2;
          c.action = 'ko';
          this.game.onTameEat?.(c, best);
          if (T.progress >= 1) { this.finishTame(c); return; }
        } else T.eat = 1;
      }
    }
    if (c.torpor <= 0) {
      c.torpor = 0;
      c.state = S.temper === 'jaeger' || S.temper === 'revier' ? 'chase' : 'flee';
      c.target = 'player'; c.aggroUntil = this.game.clock + 20;
      if (c.state === 'flee') this.flee(c, 'player');
      c.action = 'roar'; c.actionTime = 0;
      if (c.tame) { c.tame.progress *= 0.5; }
      this.game.onWake?.(c);
    }
  }

  // Passives Zähmen (von Hand füttern)
  feedPassive(c, foodId) {
    const T = c.S.tame;
    if (!T || T.mode !== 'passiv' || c.tamed || c.dead) return 'nein';
    c.tame = c.tame || { progress: 0, eff: 1, eat: 0, inv: new Inventory(10), cool: 0 };
    if (this.game.clock < (c.tame.cool || 0)) return 'warten';
    c.tame.progress += (foodId === 'zaehmfutter' ? 2.5 : 1) / T.feeds;
    c.tame.cool = this.game.clock + 12;
    c.state = 'idle'; c.action = 'eat'; c.actionTime = 0; c.speed = 0; c.timer = 4;
    if (c.tame.progress >= 1) { this.finishTame(c); return 'fertig'; }
    return 'gefressen';
  }

  tamedUpkeep(c, dt, ctx) {
    const g = this.game;
    if (c.dead) return;
    c.food = Math.max(0, c.food - 0.035 * dt * (c.S.size >= 6 ? 1.4 : 1));
    if (c.food < c.foodMax * 0.7) {
      c._feedT = (c._feedT || 0) - dt;
      if (c._feedT <= 0) {
        c._feedT = 2;
        const foods = c.S.tame?.foods || [];
        const eatFrom = (inv) => { for (const f of foods) if (f !== 'zaehmfutter' && inv.count(f) > 0) { inv.remove(f, 1); c.food = Math.min(c.foodMax, c.food + (ITEMS[f]?.food?.food || 10) * 2); return true; } return false; };
        if (!(c.inv && eatFrom(c.inv))) {
          const trough = g.building?.nearestStation?.(c.x, c.z, 25, 'futtertrog');
          if (trough?.inv) eatFrom(trough.inv);
        }
      }
    }
    if (c.food <= 0) c.hp = Math.max(1, c.hp - c.hpMax * 0.002 * dt);
    else if (c.hp < c.hpMax && c.state !== 'chase') c.hp = Math.min(c.hpMax, c.hp + c.hpMax * 0.004 * dt);
    // Eier legen
    if (c.S.eggs && c.food > c.foodMax * 0.5) {
      c.eggTimer -= dt;
      if (c.eggTimer <= 0) { c.eggTimer = 240 + this.rnd() * 180; g.dropItem?.('ei', 1, c.x + 1, c.z + 1); }
    }
  }

  // ---------------- Reiten ----------------
  rideUpdate(c, dt, ctx) {
    const inp = c.rideInput || { move: { x: 0, y: 0 } };
    const S = c.S, g = this.game;
    const A = c.visual?.info.attack || { duration: 0.8, hitAt: 0.45 };
    if (c.action === 'attack') {
      if (!c.hitDone && c.actionTime >= A.duration * A.hitAt) { c.hitDone = true; g.rideAttackHit?.(c); }
      if (c.actionTime >= A.duration) c.action = 'idle';
    }
    if (inp.attack && c.action !== 'attack' && c.atkCool <= 0) { c.action = 'attack'; c.actionTime = 0; c.hitDone = false; c.atkCool = A.duration + 0.15; g.sound?.creature?.(c.sp, 'angriff', { pos: c, scale: c.scale }); }
    const walk = (c.visual?.info.walkSpeed || S.walk) * c.speedMul, run = (c.visual?.info.runSpeed || S.run) * c.speedMul;
    const mx = inp.move.x, my = inp.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const sprint = inp.sprint && c.stamina > 2;
    const overweight = c.inv && c.inv.weight() > c.weightMax;
    let target = mag * (sprint ? run : walk * 1.3) * (overweight ? 0.3 : 1);
    if (c.flying) target = mag * (sprint ? (S.fly || 22) * 1.35 : (S.fly || 22)) + 4;
    // Richtung: relativ zur Kamera
    if (mag > 0.05) {
      const want = inp.camYaw + Math.atan2(-mx, my);
      const d = angDiff(want, c.yaw);
      const tr = (S.size <= 2 ? 6 : S.size <= 4 ? 3 : 1.8) * dt;
      c.yaw += clamp(d, -tr, tr);
      c.turn = clamp(d, -tr, tr) / dt;
      if (Math.abs(d) > 2.2 && !c.flying) target *= 0.3;
    } else c.turn = 0;
    c.speed += (target - c.speed) * (1 - Math.exp(-(S.size <= 2 ? 4 : 2) * dt));
    if (sprint && mag > 0.1) c.stamina = Math.max(0, c.stamina - 8 * dt);
    // Fliegen
    if (S.flyer) {
      if (!c.flying && inp.jump && c.stamina > 10) { c.flying = true; c.alt = Math.max(3, c.y - this.world.heightAt(c.x, c.z)) + 2; c.action = 'takeoff'; c.actionTime = 0; }
      if (c.flying) {
        const gy = Math.max(this.world.heightAt(c.x, c.z), this.world.waterAt(c.x, c.z));
        let climb = 0;
        if (inp.jump) climb = 9; else if (inp.down) climb = -11;
        else if (mag > 0.1) climb = clamp(-inp.camPitch * 1.2, -1, 1) * c.speed * 0.7;
        if (c.stamina <= 0) climb = Math.min(climb, -3);
        c.y += climb * dt;
        c.stamina = Math.max(0, c.stamina - (sprint ? 6 : 1.2) * dt);
        c.pitch = clamp(-climb / 15, -0.6, 0.6);
        if (c.y <= gy + 0.3) { c.flying = false; c.y = gy; c.pitch = 0; c.action = 'land'; c.actionTime = 0; }
        c.alt = c.y - gy;
      }
    } else if (inp.jumpTap && S.ride?.jump && !c.inWater && Math.abs(c.vy) < 0.1) { c.vy = S.ride.jump; }
    if (c.vy !== 0 || c.y > this.world.heightAt(c.x, c.z) + 0.2 && !c.flying && !c.inWater) {
      c.vy -= 22 * dt; c.y += c.vy * dt;
      const gy = this.game.physics.groundAt(c.x, c.z, c.y + 0.5, 0.8, c.radius * 0.5);
      if (c.y <= gy) { c.y = gy; c.vy = 0; }
    }
    if (c.inWater && S.swimmer && inp.down) c.y -= 3 * dt;
    if (c.action !== 'attack' && c.action !== 'takeoff' && c.action !== 'land') c.action = c.speed > 0.3 ? 'move' : 'idle';
    else if ((c.action === 'takeoff' || c.action === 'land') && c.actionTime > 1) c.action = 'idle';
  }

  // ---------------- Speichern ----------------
  serializeTamed() {
    return this.list.filter((c) => c.tamed && !c.dead).map((c) => ({
      uid: c.uid, sp: c.sp, level: c.level, x: c.x, z: c.z, y: c.y, yaw: c.yaw, hp: c.hp, food: c.food, name: c.name, saddle: c.saddle,
      mode: c.mode, stance: c.stance, lv: c.lv, points: c.points, xp: c.xp, inv: c.inv?.toJSON(), anchor: c.anchor, lvlGained: c.lvlGained || 0, colorSeed: c.colorSeed || 0,
    }));
  }
  loadTamed(arr) {
    for (const d of arr || []) {
      const c = this.create(d.sp, d.x, d.z, { level: d.level, uid: d.uid, tamed: true, yaw: d.yaw });
      c.tamed = true; c.owner = 'player'; c.name = d.name; c.saddle = d.saddle; c.mode = d.mode; c.stance = d.stance; c.lv = d.lv || c.lv;
      c.points = d.points || 0; c.xp = d.xp || 0; c.inv = Inventory.from(d.inv || { size: 40 }); c.anchor = d.anchor; c.lvlGained = d.lvlGained || 0;
      c.flying = false; c.state = c.mode === 'bleiben' ? 'stay' : 'follow';
      for (const k of Object.keys(c.lv)) { const n = c.lv[k]; c.lv[k] = 0; c.points += n; for (let q = 0; q < n; q++) this.spendTamePoint(c, k); }
      c.hp = Math.min(c.hpMax, d.hp); c.food = d.food ?? 80;
      c.visual?.setSaddle?.(c.saddle);
      c.y = d.y ?? c.y;
      this.uid = Math.max(this.uid, d.uid + 1);
    }
  }
}
