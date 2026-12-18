// Das Spiel: verbindet Welt, Spieler, Tiere, Bauen, Herstellen, Überleben, Zeit, Wetter und Speichern.
import * as THREE from 'three';
import { Terrain } from '../world/terrain.js';
import { BIOME, NODE, isTree, isRock, isBush, isPickup } from '../world/gen.js';
import { Physics, nodeRadius } from './physics.js';
import { PlayerController } from '../player/controller.js';
import { PlayerState, EQUIP_SLOTS } from './player.js';
import { ITEMS, ITEM_BP, BLUEPRINTS, CAT } from './items.js';
import { Inventory } from './inventory.js';
import { Harvest, nodeGroup, NODE_LABEL, HAND } from './harvest.js';
import { Creatures } from './creatures.js';
import { SPECIES, BOSSES } from './species.js';
import { Building, STATION_NAMES } from './building.js';
import { Projectiles, aimAssist } from './combat.js';
import { Saves } from './save.js';
import { NOTES, HINTS, GOALS, ENDING } from './story.js';
import { PlaceholderSky, PlaceholderVegetation, placeholderAvatar, silentSound } from './placeholders.js';

export const DIFFICULTY = {
  entspannt: { name: 'Entspannt', dmgTaken: 0.5, hunger: 0.7, aggro: 0.7, harvest: 3, levelShift: -0.15, tame: 1.5, desc: 'Weniger Schaden, langsamer Hunger, Raubtiere bemerken dich später.' },
  normal: { name: 'Normal', dmgTaken: 1, hunger: 1, aggro: 1, harvest: 2, levelShift: 0, tame: 1, desc: 'Raptoren jagen im Rudel, ein T-Rex ist anfangs tödlich.' },
  brutal: { name: 'Brutal', dmgTaken: 1.6, hunger: 1.3, aggro: 1.3, harvest: 1.5, levelShift: 0.2, tame: 0.8, territorial: true, desc: 'Harte Tiere, harter Hunger. Auch große Pflanzenfresser verteidigen ihr Revier. Jeder Fehler kann tödlich sein.' },
};

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const DAY_START = 6, DAY_END = 20; // 30 min Tag, 10 min Nacht
export function timeRate(h) { return (h >= DAY_START && h < DAY_END) ? (DAY_END - DAY_START) / 1800 : (24 - DAY_END + DAY_START) / 600; } // Stunden pro Sekunde

// Landschaft: Gelände, Himmel, Wasser, Pflanzen, Nachbearbeitung. Wird schon im Hauptmenü gebraucht.
export function createStage(engine, world, mods = {}) {
  const st = {};
  if (!world.nodeAlive) world.nodeAlive = new Uint8Array(world.nodes.count).fill(1);
  st.terrain = new Terrain(world, engine.scene);
  if (mods.createTerrainMaterial) try { st.terrain.setMaterial(mods.createTerrainMaterial(engine, world)); } catch (e) { console.warn('Geländematerial', e); }
  try { st.sky = mods.Sky ? new mods.Sky(engine) : new PlaceholderSky(engine); } catch (e) { console.warn('Himmel', e); st.sky = new PlaceholderSky(engine); }
  try { st.water = mods.Water ? new mods.Water(engine, world, st.sky) : null; } catch (e) { console.warn('Wasser', e); st.water = null; }
  try { st.veg = mods.Vegetation ? new mods.Vegetation(engine, world) : new PlaceholderVegetation(engine, world); } catch (e) { console.warn('Pflanzen', e); st.veg = new PlaceholderVegetation(engine, world); }
  const setPost = () => {
    if (mods.Post && engine.q.post) {
      try { st.post ||= new mods.Post(engine, st.sky); engine.renderHook = (dt) => st.post.render(dt); } catch (e) { console.warn('Nachbearbeitung', e); engine.renderHook = null; }
    } else engine.renderHook = null;
  };
  setPost();
  (engine.onQuality ||= []).push(() => setPost());
  // Aktualisieren (Menü und Spiel)
  st.update = (dt, o) => {
    st.sky.update(dt, o);
    st.water?.update(dt, o.camera, { underwater: o.underwater });
    st.veg.update(dt, o.camera);
    st.terrain.update(o.camera);
    // Metall-Spiegelungen nachts dämpfen (Umgebungsbild ist ein Tageshimmel)
    if (mods.setModelEnvIntensity) {
      const f = 0.55 * (0.15 + 0.85 * (st.sky.dayFactor ?? 1));
      if (Math.abs(f - (st.envI ?? -1)) > 0.02) { st.envI = f; try { mods.setModelEnvIntensity(f); } catch { /* */ } }
    }
  };
  return st;
}

export class Game {
  constructor({ engine, world, input, mods, settings, ui }) {
    this.engine = engine; this.world = world; this.input = input; this.mods = mods || {}; this.settings = settings; this.ui = ui;
    this.scene = engine.scene; this.camera = engine.camera;
    this.seed = world.seed;
    this.clock = 0;          // Spielzeit in Sekunden (gesamt)
    this.time = 7.5;         // Tageszeit
    this.day = 1;
    this.weather = { state: 'klar', cloud: 0.2, rain: 0, fog: 0, next: 400 };
    this.flags = {};
    this.frame = 0;
    this.hintsShown = new Set();
    this.goalIdx = 0;
    this.drops = [];
    this.dropUid = 1;
    this.discovered = new Uint8Array(128 * 128);
    this.craftQueue = [];
    this.swing = null;
    this.aiming = false;
    this.riding = false; this.rideTarget = null;
    this.buildMode = false;
    this.sleeping = false;
    this.dead = false;
    this.messages = [];
    this.saveTimer = 20;
    this.lookTarget = null;
    this.useTarget = null;
    this.rift = null;
  }

  // ======================================================================
  // Aufbau
  // ======================================================================
  async init(save, opts = {}) {
    const { engine, world, mods } = this;
    this.diffKey = save?.diff || opts.diff || 'normal';
    this.diff = DIFFICULTY[this.diffKey];
    this.worldId = save?.id || Saves.newId();
    this.worldName = save?.name || opts.name || 'Meine Insel';
    // Landschaft (vom Menü übernommen oder neu)
    const st = opts.stage || createStage(engine, world, mods);
    this.stage = st;
    this.terrain = st.terrain; this.sky = st.sky; this.water = st.water; this.veg = st.veg; this.post = st.post;
    this.physics = new Physics(world);
    this.sound = mods.sound || silentSound;
    // Spieler
    this.ctrl = new PlayerController(world, this.physics);
    this.ctrl.view = this.settings.view || 'third';
    this.ctrl.camDistTarget = this.settings.camDist || 4.3;
    this.player = new PlayerState(this.diff);
    this.ppos = this.ctrl.pos;
    this.harvest = new Harvest(world, this);
    this.harvest.mul = this.diff.harvest;
    this.creatures = new Creatures(this);
    this.building = new Building(this);
    this.projectiles = new Projectiles(this);
    // Figur
    this.avatar = opts.avatar || (mods.createAvatar ? mods.createAvatar(save?.player?.look || opts.look || mods.DEFAULT_LOOK) : placeholderAvatar());
    this.scene.add(this.avatar.root);
    if (this.avatar.createFirstPersonRig) {
      this.fp = this.avatar.createFirstPersonRig();
      this.camera.add(this.fp.root);
      this.scene.add(this.camera);
    }
    // Spielerlicht (Fackel)
    this.torchLight = new THREE.PointLight(0xffa860, 0, 16, 1.7);
    this.scene.add(this.torchLight);
    // Tagebuchlager
    this.camps = [];
    for (let i = 0; i < world.pois.notes.length; i++) this.makeCamp(i, world.pois.notes[i]);

    this.player.onLevel = (l) => { this.msg(`Stufe ${l}!`, 'gross'); this.sound.play('level_auf'); this.hint('level'); };
    this.player.onEvent = (e) => { if (e === 'ko') { this.msg('Du bist eingeschlafen …', 'gross'); } };

    if (save) this.load(save);
    else {
      this.player.name = opts.name2 || opts.playerName || 'Gestrandete';
      this.player.look = opts.look || null;
      const sp = opts.spawn || world.pois.spawns[0];
      this.ctrl.spawnAt(sp.x, sp.z);
      this.player.inv.add('fackel', 1);
      this.player.hotbar[0] = 'fackel';
      this.respawnTime = 0;
      this.setTimeout(() => this.hint('start'), 3);
    }
    this.avatar.setLook?.(this.player.look || mods.DEFAULT_LOOK);
    this.refreshEquipment();
    this.creatures.update(0.016, this.ctx(true));
    this.terrain.update(this.camera, 999);
    this.reveal(true);
    return this;
  }

  makeCamp(i, p) {
    const mods = this.mods;
    const grp = new THREE.Group();
    grp.position.set(p.x, this.world.heightAt(p.x, p.z), p.z);
    const add = (id, x, z, r = 0, o) => {
      let obj = null;
      try { obj = mods.createProp ? mods.createProp(id, o) : null; } catch (e) { obj = null; }
      if (!obj) { obj = new THREE.Mesh(new THREE.BoxGeometry(id === 'tagebuchseite' ? 0.3 : 1, id === 'tagebuchseite' ? 0.05 : 0.6, id === 'tagebuchseite' ? 0.4 : 0.7), new THREE.MeshStandardMaterial({ color: id === 'tagebuchseite' ? 0xf2e6c8 : 0x6a5030 })); obj.position.y = 0.2; }
      obj.position.x += x; obj.position.z += z; obj.rotation.y = r;
      obj.position.y = this.world.heightAt(p.x + x, p.z + z) - grp.position.y + (obj.position.y || 0);
      obj.traverse((o2) => { if (o2.isMesh) { o2.castShadow = true; o2.receiveShadow = true; } });
      grp.add(obj);
      return obj;
    };
    add('zelt_ruine', 3, -2, 0.6);
    add('kiste1912', -1.8, 1.2, 0.3);
    add('lager_feuerstelle', 0.5, 2.4, 0);
    const page = add('tagebuchseite', -1.2, 0.2, 1.1);
    this.scene.add(grp);
    this.camps.push({ i, x: p.x, z: p.z, grp, page, name: p.name });
    // Kollision für Zelt
    this.physics.addBox({ x: p.x + 3, z: p.z - 2, y0: grp.position.y - 1, y1: grp.position.y + 1.6, hx: 1.3, hz: 1.1, rot: -0.6 });
    // Expeditionskiste mit etwas Beute
    this.drops.push({ uid: this.dropUid++, kind: 'kiste1912', x: p.x - 1.8, y: grp.position.y, z: p.z + 1.2, inv: this.campLoot(i), obj: null, keep: true, campIndex: i });
  }
  campLoot(i) {
    const inv = new Inventory(12);
    const pools = [
      [['fleisch_gebraten', 3], ['steinpfeil', 6], ['faser', 30]],
      [['wasserschlauch', 1], ['beere', 20], ['fell', 6]],
      [['betaeubungstrank', 3], ['keule', 1], ['stroh', 30]],
      [['schleuder', 1], ['schlafbeere', 20], ['holz', 30]],
      [['fell_kopf', 1], ['fell_fuesse', 1], ['feuerstein', 20]],
      [['pelz_brust', 1], ['wolle', 10], ['metall', 6]],
      [['metallpicke', 1], ['patrone', 6], ['metall', 10]],
      [['revolver', 1], ['patrone', 12], ['schwarzpulver', 10]],
      [['gewehr', 1], ['betaeubungspatrone', 10], ['pelz_haende', 1]],
    ][i] || [];
    for (const [id, n] of pools) inv.add(id, n);
    return inv;
  }

  // ======================================================================
  // Hilfen
  // ======================================================================
  msg(text, kind = 'info') { this.ui?.message?.(text, kind); }
  hint(key) {
    if (!this.settings.hints || this.hintsShown.has(key)) return;
    this.hintsShown.add(key);
    this.ui?.hint?.(HINTS[key] || key);
  }
  setTimeout(fn, s) { (this._timers ||= []).push({ t: this.clock + s, fn }); }
  voiceRate() { return (this.player.look || this.mods.DEFAULT_LOOK)?.sex === 'm' ? 1 : 1.2; }
  isNight() { return this.time < DAY_START + 0.2 || this.time > DAY_END - 0.3; }
  icon(id) { try { return this.mods.iconURL?.(id) || null; } catch { return null; } }
  ctx(initial = false) {
    const p = this.ppos;
    return {
      px: this.riding ? this.rideTarget.x : p.x, pz: this.riding ? this.rideTarget.z : p.z, py: p.y, crouch: this.ctrl.crouch && !this.riding,
      night: this.isNight(), playerAlive: !this.dead, riding: this.riding, rideSize: this.rideTarget?.S.size || 0, rideRadius: this.rideTarget?.radius || 0,
      initial, holdingFoodFor: this.heldFoodFor(), t: this.engine.time, dark: (this.sky?.dayFactor ?? 1) < 0.35, rain: this.weather.rain,
    };
  }
  heldFoodFor() {
    // passives Zähmen: wer Beeren dabei hat und schleicht, verschreckt Hypsilophodons nicht
    return this.player.inv.count('beere') > 0 || this.player.inv.count('zaehmfutter') > 0 ? 'hypsi' : null;
  }

  activeItem() {
    const p = this.player;
    if (p.active < 0) return null;
    const id = p.hotbar[p.active];
    if (!id) return null;
    const i = p.inv.firstIndex(id);
    if (i < 0) return null;
    return { id, slot: p.inv.slots[i], index: i, def: ITEMS[id] };
  }
  activeTool() { const a = this.activeItem(); return a?.def.tool ? a : null; }

  // ======================================================================
  // Ausrüstung / Hand
  // ======================================================================
  refreshEquipment() {
    // Die Figur erwartet englische Platznamen (head, chest, hands, legs, feet)
    const SLOT = { kopf: 'head', brust: 'chest', haende: 'hands', beine: 'legs', fuesse: 'feet' };
    const eq = {};
    for (const s of EQUIP_SLOTS) eq[SLOT[s]] = this.player.equip[s]?.id || null;
    this.avatar.setEquipment?.(eq);
    this.refreshHeld();
  }
  refreshHeld() {
    const a = this.activeItem();
    const id = a && (a.def.tool) ? a.id : null;
    if (id === this._heldId) return;
    this._heldId = id;
    const mk = () => { if (!id) return null; try { return this.mods.createItemModel ? this.mods.createItemModel(id) : null; } catch { return null; } };
    const kind = id ? ITEMS[id].hold || 'einhand' : null;
    const m1 = mk();
    if (m1 || !id) this.avatar.setHeld?.(m1, kind);
    else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), new THREE.MeshStandardMaterial({ color: 0x8a6a42 })); b.position.y = 0.3; this.avatar.setHeld?.(b, kind); }
    if (this.fp) this.fp.setHeld(mk(), kind);
    this._heldTorch = id === 'fackel' ? true : false;
    this.aiming = false;
    if (this.buildMode && !(a && a.def.build)) this.exitBuild();
  }
  selectSlot(i) {
    const p = this.player;
    if (this.riding) return;
    const id = p.hotbar[i];
    if (!id) { p.active = -1; this.refreshHeld(); return; }
    const def = ITEMS[id];
    if (!def || p.inv.count(id) <= 0) { this.msg(`Kein ${def?.name || id} mehr da.`); return; }
    if (def.food || def.drink) { this.eat(id); return; }
    if (def.armor) { this.equip(p.inv.firstIndex(id)); return; }
    if (def.build) { p.active = i; this.refreshHeld(); this.enterBuild(id); return; }
    p.active = p.active === i ? -1 : i;
    this.refreshHeld();
  }
  autoHotbar(id) {
    const def = ITEMS[id];
    if (!def || !(def.tool || def.build || def.food?.food > 15)) return;
    const p = this.player;
    if (p.hotbar.includes(id)) return;
    const free = p.hotbar.indexOf(null);
    if (free >= 0) p.hotbar[free] = id;
  }
  equip(invIndex) {
    const p = this.player;
    const s = p.inv.slots[invIndex];
    if (!s) return;
    const a = ITEMS[s.id].armor;
    if (!a) return;
    p.inv.slots[invIndex] = null;
    const old = p.equip[a.slot];
    p.equip[a.slot] = s;
    if (old) p.inv.addStack(old);
    p.inv.changed();
    this.refreshEquipment();
    this.sound.play('ui_ablegen');
  }
  unequip(slot) {
    const p = this.player;
    const e = p.equip[slot];
    if (!e) return;
    if (p.inv.addStack(e)) { this.msg('Inventar voll.'); return; }
    p.equip[slot] = null;
    this.refreshEquipment();
  }

  // ======================================================================
  // Essen, Trinken
  // ======================================================================
  eat(id) {
    const r = this.player.eat(id);
    if (r === 'satt') { this.msg('Du bist satt.'); return; }
    if (!r) return;
    this.sound.play(r === 'trinken' ? 'trinken' : 'essen');
    this.actionAnim(r === 'trinken' ? 'drink' : 'eat', 1.0);
    if (id === 'fleisch_gebraten' || id === 'edelfleisch_gebraten' || id === 'fisch_gebraten') this.flags.ateCooked = true;
    if (ITEMS[id].food?.sick) this.msg('Dir wird übel …');
  }
  canDrinkHere() {
    const p = this.ppos, w = this.world;
    if (w.waterAt(p.x, p.z) > p.y - 0.1 && w.isWater(p.x, p.z)) return true;
    // Ufer: vor dir Wasser
    const fx = p.x - Math.sin(this.ctrl.yaw) * 1.6, fz = p.z - Math.cos(this.ctrl.yaw) * 1.6;
    return w.isWater(fx, fz) && w.waterAt(fx, fz) > p.y - 1.4;
  }
  drinkWater() {
    this.player.drink(20);
    // Wasserschläuche füllen
    let filled = 0;
    while (this.player.inv.count('wasserschlauch') > 0) { this.player.inv.remove('wasserschlauch', 1); this.player.inv.add('wasserschlauch_voll', 1); filled++; }
    this.sound.play('trinken');
    this.actionAnim('drink', 1.0);
    if (filled) this.msg(`${filled} Wasserschlauch gefüllt.`);
  }

  // ======================================================================
  // Herstellen
  // ======================================================================
  recipeState(id) {
    const def = ITEMS[id], r = def?.recipe;
    if (!r) return { ok: false, why: 'Nicht herstellbar' };
    if (!this.player.knowsItem(id, ITEM_BP)) return { ok: false, why: 'Bauplan fehlt', locked: true };
    if (r.station && !this.nearStations().has(r.station)) return { ok: false, why: `Braucht ${STATION_NAMES[r.station] || r.station}${r.station === 'kochtopf' ? ' (brennend)' : ''} in der Nähe`, station: r.station };
    if (!this.player.inv.has(r.in)) return { ok: false, why: 'Zu wenig Material' };
    return { ok: true };
  }
  nearStations() {
    if (this._stCache && this._stCache.f === this.frame) return this._stCache.s;
    const p = this.ppos;
    const s = this.building.stationsNear(p.x, p.y, p.z, 4.5);
    this._stCache = { f: this.frame, s };
    return s;
  }
  maxCraftable(id) {
    const r = ITEMS[id]?.recipe; if (!r) return 0;
    let n = 999;
    for (const [k, v] of Object.entries(r.in)) n = Math.min(n, Math.floor(this.player.inv.count(k) / v));
    return n;
  }
  craft(id, n = 1) {
    let made = 0;
    for (let k = 0; k < n; k++) {
      const st = this.recipeState(id);
      if (!st.ok) { if (!made) { this.msg(st.why); this.sound.play('fehler'); } break; }
      const r = ITEMS[id].recipe;
      this.player.inv.removeAll(r.in);
      this.craftQueue.push({ id, t: 0, time: r.time / (this.diffKey === 'entspannt' ? 1.5 : 1), out: r.out || 1, cost: r.in });
      made++;
    }
    if (made) this.sound.play('herstellen');
    return made;
  }
  cancelCraft(i) {
    const q = this.craftQueue[i]; if (!q) return;
    for (const [k, v] of Object.entries(q.cost)) this.player.inv.add(k, v);
    this.craftQueue.splice(i, 1);
  }
  updateCrafting(dt) {
    const q = this.craftQueue[0];
    if (!q) return;
    q.t += dt;
    if (q.t >= q.time) {
      this.craftQueue.shift();
      const left = this.player.inv.add(q.id, q.out);
      if (left > 0) this.dropItem(q.id, left, this.ppos.x, this.ppos.z);
      this.player.stats.crafted++;
      if (q.id === 'steinaxt') this.flags.craftedAxe = true;
      const xp = 1 + Object.values(q.cost).reduce((a, b) => a + b, 0) * 0.12;
      this.player.addXP(xp);
      this.sound.play('herstellen_fertig');
      this.ui?.pickup?.(q.id, q.out);
      this.autoHotbar(q.id);
    }
  }

  // ======================================================================
  // Gegenstände am Boden, Beutel
  // ======================================================================
  dropItem(id, n, x, z, extra) {
    const y = this.physics.groundAt(x, z, this.ppos.y + 2);
    const inv = new Inventory(1); inv.size = 1;
    if (extra) { inv.slots[0] = { ...extra, id, n }; } else inv.add(id, n);
    this.addDrop({ kind: 'item', x, y, z, inv, life: 900 });
  }
  addDrop(d) {
    d.uid = this.dropUid++;
    let obj = null;
    const id = d.kind === 'item' ? d.inv.slots[0]?.id : d.kind;
    try { obj = d.kind === 'item' ? (this.mods.createItemModel?.(id) || null) : (this.mods.createProp?.(d.kind === 'beutel' ? 'beutel' : d.kind) || null); } catch { obj = null; }
    if (!obj) obj = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.35), new THREE.MeshStandardMaterial({ color: d.kind === 'beutel' ? 0x6e4a2a : 0xb09060, emissive: 0x221100 }));
    const lying = d.kind === 'item' && !obj.userData?.ground;
    if (d.kind === 'item') { if (lying) obj.rotation.z = Math.PI / 2; obj.rotation.y = Math.random() * 6; }
    obj.position.set(d.x, d.y + (lying ? 0.06 : 0), d.z);
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(obj);
    d.obj = obj; d.t = this.clock;
    this.drops.push(d);
    return d;
  }
  removeDrop(d) { if (d.obj) this.scene.remove(d.obj); const i = this.drops.indexOf(d); if (i >= 0) this.drops.splice(i, 1); }
  takeDrop(d) {
    if (d.kind === 'item') {
      const s = d.inv.slots[0];
      if (!s) { this.removeDrop(d); return; }
      const rest = this.player.inv.addStack(s);
      if (rest) { this.msg('Inventar voll.'); d.inv.slots[0] = rest; return; }
      this.ui?.pickup?.(s.id, s.n);
      this.autoHotbar(s.id);
      this.removeDrop(d);
      this.sound.play('aufheben');
      this.actionAnim('pickup', 0.6);
    } else this.ui?.openContainer?.(d);
  }

  // ======================================================================
  // Aktionen jede Runde
  // ======================================================================
  actionAnim(a, dur) { this.pAction = a; this.pActionT = 0; this.pActionDur = dur; }

  startSwing() {
    const tool = this.activeTool();
    const def = tool?.def.tool;
    if (this.swing || this.dead) return;
    if (this.player.stamina < 3) { this.msg('Keine Puste mehr …'); return; }
    if (def && ['bow', 'crossbow', 'gun', 'sling'].includes(def.kind)) return this.shoot(tool);
    if (def?.kind === 'spear' && this.aiming) return this.throwSpear(tool);
    if (def?.kind === 'glass') { this.aiming = !this.aiming; return; }
    if (def?.kind === 'shield') return;
    const tgt = this.findMeleeTarget(def?.range || 2.1);
    const kind = tgt?.type === 'node' ? 'harvest' : 'attack';
    const ai = this.avatar.attackInfo?.(ITEMS[tool?.id]?.hold || (tool ? 'einhand' : null)) || { duration: 0.6, hitAt: 0.45 };
    const dur = (def?.speed || 0.55) * (ai.duration / 0.6);
    this.swing = { t: 0, dur, hitAt: ai.hitAt, hit: false, tool, kind };
    this.actionAnim(kind, dur);
    this.player.stamina = Math.max(0, this.player.stamina - (kind === 'harvest' ? 2.5 : 4));
    this.player.staminaDelay = 0.8;
    this.sound.play(tool ? 'schwung' : 'faust', { vol: 0.6 });
  }

  updateSwing(dt) {
    const s = this.swing;
    if (!s) return;
    s.t += dt;
    if (!s.hit && s.t >= s.dur * s.hitAt) { s.hit = true; this.meleeHit(s.tool); }
    if (s.t >= s.dur) this.swing = null;
  }

  // Ziel vor dem Spieler: Tier, Kadaver, Knoten
  findMeleeTarget(range) {
    const p = this.ppos;
    const yaw = this.ctrl.view === 'first' || this.ctrl.speed < 0.5 ? this.ctrl.camYaw : this.ctrl.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null, bd = 1e9;
    for (const c of this.creatures.list) {
      if (c.rider) continue;
      const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) - c.radius;
      if (d > range + 0.3) continue;
      if (c.y > p.y + 2.5 + c.height || c.y + c.height < p.y - 1) continue;
      const dot = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
      if (dot < 0.35 && d > 0.3) continue;
      const score = d - dot;
      if (score < bd) { bd = score; best = { type: c.dead ? 'carcass' : 'creature', c }; }
    }
    if (best) return best;
    const w = this.world;
    let bi = -1;
    w.forNodesNear(p.x, p.z, range + 2.5, (i) => {
      if (!w.nodeAlive[i]) return;
      const k = w.nodes.kind[i];
      if (isPickup(k)) return;
      const r = Math.max(0.4, nodeRadius(k, w.nodes.scale[i]) || (isBush(k) ? 0.7 : 0.4));
      const dx = w.nodes.x[i] - p.x, dz = w.nodes.z[i] - p.z, dd = Math.hypot(dx, dz);
      const d = dd - r;
      if (d > range) return;
      const dot = (dx * fx + dz * fz) / (dd || 1);
      if (dot < 0.25 && d > 0.2) return;
      const score = d - dot * 0.8;
      if (score < bd) { bd = score; bi = i; }
    });
    if (bi >= 0) return { type: 'node', i: bi };
    return null;
  }

  meleeHit(tool) {
    const def = tool?.def.tool;
    const p = this.player;
    const tgt = this.findMeleeTarget((def?.range || 2.1) + 0.3);
    const factors = def?.harvest || HAND;
    if (!tgt) { this.sound.play('hieb_leer', { vol: 0.4 }); return; }
    if (tgt.type === 'creature') {
      const c = tgt.c;
      if (c.tamed) { this.msg(`${c.name} ist gezähmt.`); return; }
      const dmg = (def?.dmg || 5) * p.meleeMul;
      const ko = (def?.ko ?? (tool ? 0 : 6)) * p.meleeMul * (c.S.size <= 2 ? 1 : 0.6);
      this.creatures.damage(c, dmg, ko, 'player', { blunt: !tool || def?.kind === 'club' });
      this.sound.play('hieb_fleisch', { pos: c });
      this.ui?.hitMarker?.();
      this.wearTool(tool, 1);
      if (c.state === 'ko' && c.tame?.progress === 0) this.hint('ko');
    } else if (tgt.type === 'carcass') {
      const out = this.creatures.harvestCarcass(tgt.c, factors, 1);
      this.giveAll(out);
      this.sound.play('hieb_fleisch', { pos: tgt.c });
      this.wearTool(tool, 0.5);
    } else if (tgt.type === 'node') {
      const i = tgt.i;
      const k = this.world.nodes.kind[i];
      const g = nodeGroup(k);
      if ((g === 'metal' || g === 'crystal' || g === 'obsidian' || g === 'sulfur') && !(factors.metal || factors.crystal)) { this.msg('Dafür brauchst du eine Spitzhacke.'); this.sound.play('hieb_stein', { pos: this.ppos, vol: 0.5 }); return; }
      if (!tool && (g === 'rock')) { p.damage(1, { pure: true }); }
      const out = this.harvest.hit(i, factors, 1);
      this.veg?.hit?.(i, 1);
      this.giveAll(out);
      this.sound.play(g === 'tree' ? 'hieb_holz' : g === 'bush' || g === 'fiber' ? 'hieb_busch' : 'hieb_stein', { pos: { x: this.world.nodes.x[i], y: this.world.nodes.y[i] + 1, z: this.world.nodes.z[i] } });
      if (g === 'tree' && !this.world.nodeAlive[i]) this.sound.play('baum_faellt', { pos: { x: this.world.nodes.x[i], y: this.world.nodes.y[i], z: this.world.nodes.z[i] } });
      this.wearTool(tool, 0.5);
    }
  }

  giveAll(out, xpMul = 1) {
    if (!out) return;
    let xp = 0;
    for (const { id, n } of out) {
      const left = this.player.inv.add(id, n);
      if (left > 0) { this.dropItem(id, left, this.ppos.x, this.ppos.z); this.msg('Inventar voll!'); }
      this.ui?.pickup?.(id, n - left);
      xp += n * 0.3;
    }
    this.player.addXP(xp * xpMul);
  }
  wearTool(tool, amt) {
    if (!tool?.slot || tool.slot.dur == null) return;
    tool.slot.dur -= amt;
    if (tool.slot.dur <= 0) { this.msg(`${tool.def.name} ist zerbrochen!`); this.player.inv.remove(tool.id, 1); this.player.inv.changed(); this.refreshHeld(); }
  }

  // ---------------- Fernkampf ----------------
  ammoFor(tool) {
    const list = tool.def.tool.ammo || [];
    const pref = tool.slot.ammoSel;
    if (pref && list.includes(pref) && this.player.inv.count(pref) > 0) return pref;
    for (const a of list) if (this.player.inv.count(a) > 0) return a;
    return null;
  }
  cycleAmmo() {
    const tool = this.activeTool(); if (!tool?.def.tool.ammo) return;
    const list = tool.def.tool.ammo.filter((a) => this.player.inv.count(a) > 0 || a === tool.slot.ammoSel);
    if (!list.length) return;
    const i = list.indexOf(tool.slot.ammoSel);
    tool.slot.ammoSel = list[(i + 1) % list.length];
    if (tool.def.tool.mag) { // Magazin leeren
      if (tool.slot.mag > 0 && tool.slot.magType) this.player.inv.add(tool.slot.magType, tool.slot.mag);
      tool.slot.mag = 0;
    }
    this.msg(`Munition: ${ITEMS[tool.slot.ammoSel].name}`);
  }
  aimDir() {
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return d;
  }
  shoot(tool) {
    const T = tool.def.tool;
    if (this._shotCool > 0) return;
    let ammo;
    if (T.mag) {
      if (!tool.slot.mag) { this.reload(); return; }
      ammo = tool.slot.magType;
      tool.slot.mag--;
    } else {
      ammo = this.ammoFor(tool);
      if (!ammo) { this.msg(T.kind === 'sling' ? 'Keine Steine.' : 'Keine Munition.'); this.sound.play('klick_leer'); return; }
      this.player.inv.remove(ammo, 1);
    }
    const from = this.camera.position.clone();
    const dir = this.aimDir();
    // Startpunkt etwas vor der Kamera, damit man nicht sich selbst trifft
    from.addScaledVector(dir, this.ctrl.view === 'first' ? 0.6 : this.ctrl.camDist + 0.8);
    if (this.settings.aimAssist) aimAssist(this, from, dir);
    const A = ITEMS[ammo].ammo || { dmg: 5, ko: 0 };
    const kind = T.kind === 'sling' ? 'stein' : T.kind === 'bow' ? 'pfeil' : T.kind === 'crossbow' ? 'bolzen' : 'kugel';
    const speed = kind === 'stein' ? 38 : kind === 'pfeil' ? 62 : kind === 'bolzen' ? 85 : 280;
    const dmg = (T.kind === 'sling' ? T.dmg : A.dmg * (T.dmg || 1)) * (kind === 'stein' || kind === 'pfeil' ? 1 : 1);
    const ko = T.kind === 'sling' ? T.ko : A.ko;
    this.projectiles.fire({ kind, from, dir, speed, dmg, ko, tranq: ko > 0 && kind !== 'stein', blunt: kind === 'stein' });
    this.sound.play(T.kind === 'sling' ? 'schleuder' : T.kind === 'bow' ? 'pfeil_los' : T.kind === 'crossbow' ? 'armbrust' : tool.id === 'gewehr' ? 'gewehr' : 'revolver');
    this.actionAnim('shoot', 0.35);
    this._shotCool = T.speed;
    this.wearTool(tool, 1);
    if (T.kind === 'gun' || T.kind === 'crossbow') this.ui?.recoil?.(T.kind === 'gun' ? 1 : 0.5);
  }
  reload() {
    const tool = this.activeTool();
    if (!tool?.def.tool.mag || this._reloading) return;
    const ammo = this.ammoFor(tool);
    if (!ammo) { this.msg('Keine Patronen.'); this.sound.play('klick_leer'); return; }
    const T = tool.def.tool;
    if (tool.slot.mag >= T.mag && tool.slot.magType === ammo) return;
    this._reloading = T.reload;
    this.sound.play('nachladen');
    this.actionAnim('build', T.reload);
    this._reloadTool = tool;
  }
  finishReload() {
    const tool = this._reloadTool; this._reloadTool = null;
    if (!tool || this.activeItem()?.slot !== tool.slot) return;
    const T = tool.def.tool;
    if (tool.slot.mag > 0 && tool.slot.magType) this.player.inv.add(tool.slot.magType, tool.slot.mag);
    const ammo = this.ammoFor(tool);
    if (!ammo) return;
    const n = Math.min(T.mag, this.player.inv.count(ammo));
    this.player.inv.remove(ammo, n);
    tool.slot.mag = n; tool.slot.magType = ammo;
  }
  throwSpear(tool) {
    const from = this.camera.position.clone();
    const dir = this.aimDir();
    from.addScaledVector(dir, this.ctrl.view === 'first' ? 0.6 : this.ctrl.camDist + 0.8);
    if (this.settings.aimAssist) aimAssist(this, from, dir, 50, 0.13);
    const slot = { ...tool.slot };
    this.player.inv.remove(tool.id, 1);
    this.projectiles.fire({ kind: 'speer', from, dir, speed: 30, dmg: tool.def.tool.throwDmg * this.player.meleeMul, ko: 0, item: { ...slot, id: tool.id } });
    this.sound.play('schwung');
    this.actionAnim('throw', 0.5);
    this.aiming = false;
    this.refreshHeld();
  }
  projectileHit(p, c, at) {
    if (p.owner === 'player' && c.tamed) return;
    const dmg = p.dmg * (p.kind === 'speer' ? 1 : 1);
    this.creatures.damage(c, dmg, p.ko, 'player', { blunt: p.blunt });
    this.sound.play(p.kind === 'kugel' ? 'treffer_hart' : 'pfeil_trifft', { pos: at });
    this.ui?.hitMarker?.(p.ko > 0);
    if (p.kind === 'speer' && p.item) this.dropItem(p.item.id, 1, at.x, at.z, p.item);
    if (p.ko > 0 && c.state !== 'ko' && !c.dead && c.torpor > 0) this.ui?.torporPeek?.(c);
  }

  // ---------------- Benutzen ----------------
  findUseTarget() {
    const p = this.ppos, w = this.world;
    const yaw = this.ctrl.camYaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const front = (x, z, maxD, cone = 0.0) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d <= maxD && (d < 1.4 || (dx * fx + dz * fz) / d > cone); };
    // Reittier absteigen
    if (this.riding) return { type: 'dismount', label: 'Absteigen' };
    // Riss
    if (this.rift && Math.hypot(this.rift.x - p.x, this.rift.z - p.z) < 9) return { type: 'rift', label: 'Riss betreten' };
    // Beutel / Gegenstände / Expeditionskisten
    let best = null, bd = 2.8;
    for (const d of this.drops) { const dd = Math.hypot(d.x - p.x, d.z - p.z); if (dd < bd && Math.abs(d.y - p.y) < 2.5) { bd = dd; best = d; } }
    if (best) return { type: 'drop', d: best, label: best.kind === 'item' ? `Aufheben: ${ITEMS[best.inv.slots[0]?.id]?.name || ''}` : best.kind === 'beutel' ? 'Beutel öffnen' : 'Kiste öffnen' };
    // Tagebuchseiten
    for (const c of this.camps) if (!this.player.notes.has(c.i) && Math.hypot(c.x - 1.2 - p.x, c.z + 0.2 - p.z) < 3.2) return { type: 'note', camp: c, label: 'Tagebuchseite lesen' };
    // Tiere
    let cb = null, cd = 1e9;
    for (const c of this.creatures.list) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z) - c.radius;
      if (d > 3 || !front(c.x, c.z, 3 + c.radius, -0.2)) continue;
      if (d < cd) { cd = d; cb = c; }
    }
    if (cb) {
      if (cb.tamed) return { type: 'tamed', c: cb, label: cb.name };
      if (cb.state === 'ko' && cb.S.tame?.mode === 'ko') return { type: 'tame', c: cb, label: 'Zähmen' };
      if (cb.S.tame?.mode === 'passiv') {
        const food = ['zaehmfutter', 'beere'].find((f) => this.player.inv.count(f) > 0);
        if (food) return { type: 'feed', c: cb, food, label: 'Füttern' };
      }
    }
    // Bauten
    const s = this.building.near(p.x, p.y + 1, p.z, 3.4, (s) => front(s.x, s.z, 3.6, -0.3) || ['fundament', 'decke'].includes(s.piece) === false && Math.hypot(s.x - p.x, s.z - p.z) < 1.5);
    if (s) {
      const L = { tuer: s.open ? 'Tür schließen' : 'Tür öffnen', tor: s.open ? 'Tor schließen' : 'Tor öffnen', kiste_klein: 'Kiste öffnen', kiste_gross: 'Kiste öffnen', lagerfeuer: 'Lagerfeuer', schmelzofen: 'Schmelzofen', kochtopf: 'Kochtopf', futtertrog: 'Futtertrog', regentonne: 'Regentonne', bett: 'Bett', schlafsack: 'Schlafsack', beet: 'Beet', moerser: 'Mörser', werkbank: 'Werkbank' }[s.piece];
      if (L) return { type: 'structure', s, label: L };
    }
    // Aufsammeln, Büsche pflücken
    let ni = -1, nd = 2.6;
    w.forNodesNear(p.x, p.z, 3.2, (i) => {
      if (!w.nodeAlive[i]) return;
      const k = w.nodes.kind[i];
      if (!isPickup(k) && !isBush(k)) return;
      const d = Math.hypot(w.nodes.x[i] - p.x, w.nodes.z[i] - p.z);
      if (d < nd && front(w.nodes.x[i], w.nodes.z[i], 3, -0.4)) { nd = d; ni = i; }
    });
    if (ni >= 0) { const k = w.nodes.kind[ni]; return { type: 'pick', i: ni, label: isPickup(k) ? (k === NODE.STONE_PICKUP ? 'Stein aufheben' : k === NODE.STICK_PICKUP ? 'Ast aufheben' : 'Feuerstein aufheben') : k === NODE.BERRY_BUSH ? 'Beeren pflücken' : 'Faser rupfen' }; }
    // Bauteil anvisiert → Abreißen
    if (s) return { type: 'piece', s, label: ITEMS[s.id].name };
    // Wasser
    if (this.canDrinkHere()) return { type: 'drink', label: 'Trinken' };
    return null;
  }

  use() {
    const t = this.useTarget || this.findUseTarget();
    if (!t || this.dead) return;
    switch (t.type) {
      case 'dismount': this.dismount(); break;
      case 'drop': this.takeDrop(t.d); break;
      case 'note': this.readNote(t.camp); break;
      case 'tamed': this.ui?.openCreature?.(t.c); break;
      case 'tame': this.ui?.openTame?.(t.c); break;
      case 'feed': {
        const r = this.creatures.feedPassive(t.c, t.food);
        if (r === 'warten') this.msg(`${t.c.S.name} ist noch nicht wieder hungrig.`);
        else if (r !== 'nein') { this.player.inv.remove(t.food, 1); this.sound.play('essen', { pos: t.c }); if (r === 'gefressen') this.msg(`${t.c.S.name} frisst aus deiner Hand (${Math.round(t.c.tame.progress * 100)} %)`); }
        break;
      }
      case 'structure': this.useStructure(t.s); break;
      case 'pick': {
        const k = this.world.nodes.kind[t.i];
        const out = this.harvest.hit(t.i, isPickup(k) ? HAND : HAND, 1);
        this.veg?.hit?.(t.i, 0.5);
        this.giveAll(out);
        this.sound.play(isPickup(k) ? 'aufheben' : 'hieb_busch');
        this.actionAnim('pickup', 0.6);
        break;
      }
      case 'piece': this.ui?.openPiece?.(t.s); break;
      case 'drink': this.drinkWater(); break;
      case 'rift': this.enterRift(); break;
    }
  }
  useStructure(s) {
    const pc = s.piece;
    if (pc === 'tuer' || pc === 'tor') { const o = this.building.toggleDoor(s); this.sound.play(o ? 'tuer_auf' : 'tuer_zu', { pos: s }); return; }
    if (pc === 'bett' || pc === 'schlafsack') { this.ui?.openBed?.(s); return; }
    if (pc === 'regentonne') {
      if (s.water < 5) { this.msg('Die Tonne ist leer. Sie füllt sich bei Regen.'); return; }
      const n = Math.min(s.water, 30); s.water -= n; this.player.drink(n);
      let filled = 0; while (s.water >= 10 && this.player.inv.count('wasserschlauch') > 0) { s.water -= 10; this.player.inv.remove('wasserschlauch', 1); this.player.inv.add('wasserschlauch_voll', 1); filled++; }
      this.sound.play('trinken'); if (filled) this.msg(`${filled} Wasserschlauch gefüllt.`);
      return;
    }
    if (s.inv) { this.ui?.openContainer?.(s); return; }
    this.ui?.openPiece?.(s);
  }
  demolish(s) {
    const r = ITEMS[s.id].recipe?.in || {};
    for (const [k, v] of Object.entries(r)) { const n = Math.floor(v * 0.5 * (s.hp / s.hpMax)); if (n > 0) this.player.inv.add(k, n); }
    if (s.inv) for (const sl of s.inv.slots) if (sl) { const rest = this.player.inv.addStack(sl); if (rest) this.dropItem(rest.id, rest.n, s.x, s.z, rest); }
    this.building.remove(s);
    this.sound.play('abreissen', { pos: s });
  }
  pickUpStructure(s) { // Möbel ganz zurück
    if (s.inv && s.inv.slots.some(Boolean)) { this.msg('Erst leeren.'); return; }
    this.building.remove(s);
    this.player.inv.add(s.id, 1);
    this.sound.play('aufheben');
  }
  readNote(camp) {
    this.player.notes.add(camp.i);
    this.player.addXP(120);
    camp.page.visible = false;
    this.sound.play('tagebuch');
    this.ui?.openNote?.(NOTES[camp.i]);
    this.hint('note');
  }

  // ---------------- Bauen ----------------
  enterBuild(id) { this.buildMode = true; this.building.startGhost(id); this.hint('build'); this.ui?.setMode?.('build'); }
  exitBuild() { this.buildMode = false; this.building.stopGhost(); this.ui?.setMode?.(this.riding ? 'ride' : 'walk'); }
  placeBuild() {
    const pl = this.building.place;
    if (!pl) return;
    if (!pl.ok) { this.msg(pl.why || 'Hier geht das nicht.'); this.sound.play('fehler'); return; }
    if (this.player.inv.count(pl.id) <= 0) { this.msg('Keine mehr übrig.'); this.exitBuild(); return; }
    this.player.inv.remove(pl.id, 1);
    const s = this.building.add(pl.id, pl.x, pl.y, pl.z, pl.rot);
    const mat = s.mat || 'holz';
    this.sound.play(`bauen_${mat}`, { pos: s });
    this.player.addXP(2);
    this.actionAnim('build', 0.5);
    if (this.player.inv.count(pl.id) <= 0) this.exitBuild();
  }

  // ---------------- Reiten ----------------
  mount(c) {
    if (!c.saddle) { this.msg('Dafür braucht das Tier einen Sattel.'); return; }
    if (this.player.weight() > this.player.weightMax * 1.5) { this.msg('Du bist zu schwer beladen.'); return; }
    this.riding = true; this.rideTarget = c; c.rider = this.player; c.state = 'ridden';
    this.flags.rode = true;
    this.exitBuild();
    this.ui?.setMode?.('ride');
    this.ui?.closeAll?.();
    this.sound.play('sattel');
    this.ctrl.ignoreSet = new Set([c]);
  }
  dismount() {
    const c = this.rideTarget;
    if (!c) return;
    c.rider = null; c.rideInput = null; c.state = c.mode === 'bleiben' ? 'stay' : 'follow';
    if (c.flying) { c.flying = false; }
    this.riding = false; this.rideTarget = null;
    // neben dem Tier absetzen
    const a = c.yaw + Math.PI / 2;
    let x = c.x + Math.sin(a) * (c.radius + 1.2), z = c.z + Math.cos(a) * (c.radius + 1.2);
    this.ctrl.pos.set(x, Math.max(this.world.heightAt(x, z), c.y), z);
    this.ctrl.vel.set(0, 0, 0);
    this.ui?.setMode?.('walk');
    this.ctrl.ignoreSet = null;
  }
  rideAttackHit(c) {
    // Treffer vor dem Reittier: Tiere, Kadaver, Ressourcen
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const reach = c.radius + (c.visual?.info.length || 3) * 0.35 + 1.8;
    const hx = c.x + fx * reach * 0.6, hz = c.z + fz * reach * 0.6;
    let any = false;
    for (const o of this.creatures.list) {
      if (o === c || (o.tamed && !o.dead)) continue;
      const d = Math.hypot(o.x - hx, o.z - hz) - o.radius;
      if (d > reach * 0.6) continue;
      if (o.dead) { const out = this.creatures.harvestCarcass(o, c.S.ride?.harvest?.carcass ? { carcass: c.S.ride.harvest.carcass, hide: c.S.ride.harvest.hide || c.S.ride.harvest.carcass * 0.6 } : { carcass: 1.5, hide: 1 }, 1); this.giveRide(c, out); any = true; continue; }
      this.creatures.damage(o, c.dmg, 0, c);
      if (o.dead) { this.creatures.addTameXP(c, o.S.xp * (1 + o.level * 0.1)); this.player.addXP(o.S.xp * 0.5); }
      any = true;
    }
    const H = c.S.ride?.harvest;
    const w = this.world;
    const f = H ? { tree: H.tree || 0, thatch: H.thatch || 0, bush: H.bush || 0, fiber: H.fiber || 0, rock: H.rock || 0, flint: (H.rock || 0) * 0.6, metal: H.metal || 0, crystal: H.crystal || 0 } : { tree: 0.3, thatch: 0.6, bush: 1, fiber: 1, rock: 0.2 };
    let n = 0;
    w.forNodesNear(hx, hz, reach * 0.7, (i) => {
      if (!w.nodeAlive[i] || isPickup(w.nodes.kind[i]) || n >= 3) return;
      const out = this.harvest.hit(i, f, 1);
      if (out && out.length) { this.giveRide(c, out); this.veg?.hit?.(i, 1); n++; any = true; }
    });
    if (any) this.sound.play('treffer', { pos: c });
  }
  giveRide(c, out) {
    if (!out) return;
    for (const { id, n } of out) {
      let left = this.player.inv.add(id, n);
      if (left > 0 && c.inv) left = c.inv.add(id, left);
      if (left > 0) this.dropItem(id, left, c.x, c.z);
      this.ui?.pickup?.(id, n - left);
    }
    this.player.addXP(out.reduce((a, o) => a + o.n, 0) * 0.15);
  }

  // Befehle per Pfiff
  whistle(cmd) {
    const p = this.ppos;
    let n = 0;
    for (const c of this.creatures.list) {
      if (!c.tamed || c.dead || c.rider || Math.hypot(c.x - p.x, c.z - p.z) > 70) continue;
      n++;
      if (cmd === 'folgen') { c.mode = 'folgen'; c.state = 'follow'; }
      if (cmd === 'bleiben') { c.mode = 'bleiben'; c.state = 'stay'; c.anchor = { x: c.x, z: c.z }; }
      if (cmd === 'angriff') {
        const t = this.lookTarget?.type === 'creature' ? this.lookTarget.c : null;
        if (t && !t.tamed) { c.target = t; c.state = 'chase'; c.aggroUntil = this.clock + 30; }
      }
      if (cmd === 'aggressiv' || cmd === 'neutral' || cmd === 'passiv') c.stance = cmd;
    }
    this.sound.play('pfiff');
    if (n) this.msg(`${n} Tier${n > 1 ? 'e' : ''}: ${{ folgen: 'Folgt mir!', bleiben: 'Bleibt hier!', angriff: 'Angriff!', aggressiv: 'Aggressiv', neutral: 'Neutral', passiv: 'Passiv' }[cmd]}`);
    else this.msg('Keine gezähmten Tiere in Hörweite.');
  }

  // Zähmen: Futter geben
  giveTameFood(c, id, n) {
    if (!c.tame) return;
    const have = this.player.inv.count(id);
    const k = Math.min(n, have);
    if (k <= 0) return;
    this.player.inv.remove(id, k);
    c.tame.inv.add(id, k);
    this.sound.play('ui_ablegen');
  }
  giveNarcotic(c, id) {
    if (this.player.inv.count(id) <= 0) return false;
    this.player.inv.remove(id, 1);
    c.torpor = Math.min(c.torporMax, c.torpor + c.torporMax * (ITEMS[id].narcotic / 100) * 1.5 + ITEMS[id].narcotic * 6);
    this.sound.play('essen', { pos: c });
    return true;
  }

  // ======================================================================
  // Schaden, Tod, Wiederbeleben
  // ======================================================================
  damagePlayer(dmg, src) {
    if (this.dead) return;
    // Schild blockt von vorne
    const t = this.activeTool();
    if (t?.def.tool.kind === 'shield' && src && src.x != null) {
      const dx = src.x - this.ppos.x, dz = src.z - this.ppos.z, l = Math.hypot(dx, dz) || 1;
      const dot = (dx * -Math.sin(this.ctrl.yaw) + dz * -Math.cos(this.ctrl.yaw)) / l;
      if (dot > 0.3) { dmg *= 1 - t.def.tool.block; this.wearTool(t, dmg * 0.1); this.sound.play('treffer_hart'); }
    }
    const d = this.player.damage(dmg);
    this.ui?.hurt?.(Math.min(1, d / 30));
    this.sound.play(d > 25 ? 'schaden_schwer' : 'schaden', { rate: this.voiceRate() });
    if (!this.player.alive) this.die();
  }
  die() {
    if (this.dead) return;
    this.dead = true;
    if (this.riding) this.dismount();
    this.exitBuild();
    this.player.stats.deaths++;
    this.sound.play('tod', { rate: this.voiceRate() });
    // Beutel mit allem
    const p = this.player;
    const bag = new Inventory(p.inv.size + 6);
    for (const s of p.inv.slots) if (s) bag.addStack(s);
    for (const k of EQUIP_SLOTS) if (p.equip[k]) { bag.addStack(p.equip[k]); p.equip[k] = null; }
    p.inv = new Inventory(72);
    p.active = -1;
    if (bag.slots.some(Boolean)) {
      const d = this.addDrop({ kind: 'beutel', x: this.ppos.x, y: this.ppos.y, z: this.ppos.z, inv: bag, keep: true, life: 3600 });
      this.deathBag = d;
    }
    this.refreshEquipment();
    this.ui?.closeAll?.();
    this.setTimeout(() => { this.ui?.openDeath?.(); this.hint('death'); }, 2.2);
  }
  respawnOptions() {
    const out = this.world.pois.spawns.map((s) => ({ type: 'strand', name: s.name, x: s.x, z: s.z }));
    for (const s of this.building.list) if (s.piece === 'bett' || s.piece === 'schlafsack') out.push({ type: s.piece, name: s.piece === 'bett' ? 'Bett' : 'Schlafsack', x: s.x, z: s.z, s });
    return out;
  }
  respawn(opt) {
    const p = this.player;
    p.alive = true; p.hp = p.hpMax; p.stamina = p.staminaMax; p.food = Math.max(p.food, p.foodMax * 0.6); p.water = Math.max(p.water, p.waterMax * 0.6); p.oxygen = p.oxygenMax; p.temp = 22; p.torpor = 0;
    this.dead = false;
    let x = opt.x, z = opt.z;
    if (opt.s) { x = opt.s.x + 1.2; z = opt.s.z; if (opt.type === 'schlafsack') this.building.remove(opt.s); }
    this.ctrl.spawnAt(x, z);
    if (opt.s) this.ctrl.pos.y = this.physics.groundAt(x, z, opt.s.y + 1);
    this.refreshHeld();
    this.sound.play('auftauchen');
  }

  // ======================================================================
  // Bosse, Ende
  // ======================================================================
  onBossNear(c) { this.hint('boss'); }
  onBossFight(c) { this.ui?.bossBar?.(c); this.sound.setMusic?.('boss'); this.sound.play('boss_auftritt'); }
  onBossStomp(c) { this.ctrl.vel.y = 4; this.msg('Der Boden bebt!'); this.ui?.shake?.(0.8); }
  onBossSummon(c) { this.msg(`${c.name} ruft Verstärkung!`, 'gross'); }
  nearBossArena(x, z) { return this.world.pois.bosses.some((b) => Math.hypot(b.x - x, b.z - z) < 90); }
  checkRift() {
    if (this.rift || !this.creatures.bossDead.has('narbenkoenig') || !this.creatures.bossDead.has('frostriese')) return;
    const v = this.world.volcano;
    const x = v.x, z = v.z + 70, y = this.world.heightAt(x, z) + 2.5;
    let obj = null;
    try { obj = this.mods.createProp?.('zeitriss') || null; } catch { obj = null; }
    if (!obj) obj = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.25, 12, 40), new THREE.MeshBasicMaterial({ color: 0xffd28a }));
    obj.position.set(x, y, z);
    this.scene.add(obj);
    this.rift = { x, z, y, obj };
    this.msg('Im Krater hat sich etwas geöffnet …', 'gross');
    this.rift.sound = this.sound.play('zeitriss', { pos: { x, y, z } });
  }
  enterRift() {
    const p = this.player;
    if (p.inv.count('zeitsplitter_feuer') < 1 || p.inv.count('zeitsplitter_eis') < 1) { this.msg('Du brauchst beide Zeitsplitter.'); return; }
    this.flags.ending = true;
    this.ui?.openEnding?.(ENDING);
  }

  // ======================================================================
  // Ereignisse aus Modulen
  // ======================================================================
  onKill(c, src) {
    if (src === 'player' || src?.tamed) {
      this.player.addXP(c.S.xp * (1 + c.level * 0.06) * (c.boss ? 10 : 1));
      this.player.stats.kills++;
    }
    if (c.boss) { this.msg(`${c.name} ist besiegt!`, 'gross'); this.ui?.bossBar?.(null); this.sound.setMusic?.('ruhe'); this.sound.play('erfolg'); this.checkRift(); }
  }
  onKO(c) { this.msg(`${c.S.name} ist betäubt!`); this.hint('ko'); }
  onWake(c) { this.msg(`${c.S.name} ist aufgewacht!`); }
  onTamed(c, bonus, eff) {
    this.player.stats.tames++;
    this.player.addXP(c.S.xp * 2);
    this.msg(`${c.S.name} gezähmt! (+${bonus} Stufen)`, 'gross');
    this.sound.play('zaehmen_fertig');
    this.hint('tamed');
    this.ui?.tamed?.(c);
  }
  onTameEat(c, id) { this.sound.play('zaehmen_fortschritt', { pos: c, vol: 0.5 }); }
  onAggro(c) { this._dangerT = 12; }
  onTameLevel(c) { this.msg(`${c.name} ist jetzt Stufe ${c.level}.`); }
  onStationEvent(s, e) {
    if (Math.hypot(s.x - this.ppos.x, s.z - this.ppos.z) > 60) return;
    const n = STATION_NAMES[s.piece] || 'Feuer';
    if (e === 'aus') this.msg(`${n}: Kein Brennstoff mehr, das Feuer ist aus.`);
    if (e === 'regen') this.msg(`Der Regen hat das ${n} gelöscht.`);
  }

  // ======================================================================
  // Karte
  // ======================================================================
  reveal(force) {
    const p = this.riding ? this.rideTarget : this.ppos;
    const ci = Math.floor((p.x + 2048) / 32), cj = Math.floor((p.z + 2048) / 32);
    const r = this.riding && this.rideTarget.flying ? 9 : 4;
    let ch = false;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (di * di + dj * dj > r * r) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= 128 || j >= 128) continue;
      if (!this.discovered[j * 128 + i]) { this.discovered[j * 128 + i] = 1; ch = true; }
    }
    if (ch || force) this.mapDirty = true;
  }

  // ======================================================================
  // Haupt-Schleife
  // ======================================================================
  update(dt, inp) {
    this.frame++;
    const p = this.player, ctrl = this.ctrl;
    const rdt = dt;
    if (this.sleeping) dt *= 40;
    this.clock += dt;
    // Zeit und Wetter
    this.time += timeRate(this.time) * dt;
    if (this.time >= 24) { this.time -= 24; this.day++; }
    this.updateWeather(dt);
    if (this._timers) for (let i = this._timers.length - 1; i >= 0; i--) if (this.clock >= this._timers[i].t) { const f = this._timers[i].fn; this._timers.splice(i, 1); f(); }
    this._shotCool = Math.max(0, (this._shotCool || 0) - dt);
    if (this._reloading > 0) { this._reloading -= dt; if (this._reloading <= 0) { this._reloading = 0; this.finishReload(); } }
    if (this.sleeping && (this.time > 6.5 && this.time < 7 || this._dangerT > 0 || p.food < 5 || p.water < 5)) this.wake();

    const modal = this.ui?.isModal?.();
    const allowMove = !this.dead && p.koTime <= 0 && !this.sleeping && !modal;
    // Eingabe
    if (allowMove) ctrl.updateLook(inp.look);
    const T = inp.taps;
    if (allowMove) {
      if (T.has('camera')) { ctrl.toggleView(); this.settings.view = ctrl.view; }
      if (inp.wheel) ctrl.camDistTarget = Math.max(2, Math.min(9, ctrl.camDistTarget + inp.wheel * 0.5));
      for (let i = 0; i < 8; i++) if (T.has('slot' + i)) this.selectSlot(i);
      if (T.has('aim')) { const t = this.activeTool(); if (t && ['bow', 'crossbow', 'gun', 'sling', 'spear', 'glass'].includes(t.def.tool.kind)) this.aiming = !this.aiming; }
      if (T.has('reload')) this.reload();
      if (T.has('ammo')) this.cycleAmmo();
      if (T.has('use')) this.use();
      if (T.has('mount')) { const c = this.useTarget?.type === 'tamed' ? this.useTarget.c : null; if (this.riding) this.dismount(); else if (c) this.mount(c); }
      if (this.buildMode) {
        if (T.has('rotate')) this.building.rotateGhost();
        if (T.has('place') || T.has('attack')) this.placeBuild();
        if (T.has('cancel')) this.exitBuild();
      } else if (!this.riding) {
        const holdOk = this.settings.holdHarvest && inp.btn.attack;
        if (T.has('attack') || holdOk) this.startSwing();
      }
    }
    if (T.has('inventory') && !this.dead) this.ui?.toggleBook?.();
    if (T.has('map') && !this.dead) this.ui?.openMap?.();
    if (T.has('menu')) this.ui?.togglePause?.();

    // Bewegung
    const enc = p.weight() / p.weightMax;
    if (enc > 1) this.hint('weight');
    if (this.riding) {
      const c = this.rideTarget;
      if (!this.creatures.alive(c) || c.dead) { this.dismount(); }
      else {
        c.rideInput = { move: allowMove ? inp.move : { x: 0, y: 0 }, sprint: inp.btn.sprint || inp.stickFull, jump: inp.btn.jump, jumpTap: T.has('jump'), down: inp.btn.crouch, attack: allowMove && (inp.btn.attack || T.has('attack')), camYaw: ctrl.camYaw, camPitch: ctrl.camPitch };
        const mo = c.visual?.info.mountOffset || new THREE.Vector3(0, c.height, 0);
        _v.copy(mo).applyAxisAngle(_v2.set(0, 1, 0), c.yaw);
        ctrl.pos.set(c.x + _v.x, c.y + _v.y - 0.85, c.z + _v.z);
        ctrl.vel.set(0, 0, 0);
        ctrl.yaw = c.yaw;
        if (allowMove) ctrl.followCamera(dt, c.yaw, Math.abs(c.speed || 0), Math.max(3, (c.S.walk || 3) * 2));
        ctrl.swimming = false; ctrl.underwater = this.world.waterAt(ctrl.pos.x, ctrl.pos.z) > ctrl.pos.y + 1.6; ctrl.onGround = true; ctrl.speed = 0;
      }
    } else {
      const speedMul = p.speedMul * (enc > 1.2 ? 0.05 : enc > 1 ? 0.45 : 1) * (p.stamina <= 0 ? 0.7 : 1) * (this.aiming ? 0.6 : 1);
      ctrl.update(allowMove ? dt : 0, allowMove ? inp.move : { x: 0, y: 0 }, {
        speedMul, canSprint: p.stamina > 1 && enc <= 1, sprintHeld: inp.btn.sprint || inp.stickFull, jumpTap: T.has('jump'), jumpHeld: inp.btn.jump,
        diveHeld: inp.btn.crouch, crouchTap: !this.buildMode && T.has('crouch'), canJump: p.stamina > 8 && enc <= 1, aiming: this.aiming || this.buildMode,
      });
      if (allowMove && !this.aiming && !this.buildMode) ctrl.followCamera(dt, ctrl.yaw, ctrl.speed);
      if (ctrl.jumped) { ctrl.jumped = false; p.stamina = Math.max(0, p.stamina - 8); this.sound.play('sprung', { vol: 0.5, rate: this.voiceRate() }); }
      if (ctrl.landed > 0.29) {
        if (ctrl.fallSpeed > 13) { const d = (ctrl.fallSpeed - 13) * 9; this.damagePlayer(d, null); }
        this.sound.play('landen', { vol: Math.min(1, ctrl.fallSpeed / 12) });
        ctrl.landed = 0.28;
      }
    }
    // Lava
    const lv = this.world.lavaAt(ctrl.pos.x, ctrl.pos.z);
    if (ctrl.pos.y < lv + 0.6 && !this.dead) this.damagePlayer(60 * dt, null);

    this.updateSwing(dt);
    this.updateCrafting(rdt * (this.sleeping ? 1 : 1));
    // Spielerwerte
    const temp = this.temperature();
    p.tick(dt, { sprinting: ctrl.sprinting && !this.riding, swimming: ctrl.swimming, underwater: ctrl.underwater, moving: ctrl.speed > 0.5, temp, working: !!this.swing, flying: false });
    if (!p.alive && !this.dead) this.die();
    p.inv.tick(dt);
    this.harvest.update(ctrl.pos.x, ctrl.pos.z);
    this.creatures.update(dt, this.ctx());
    this.projectiles.update(dt);
    this.building.update(dt, { px: ctrl.pos.x, pz: ctrl.pos.z, t: this.engine.time, dark: (this.sky?.dayFactor ?? 1) < 0.4, rain: this.weather.rain });
    if (this.building.ghost) this.building.updateGhost(this.camera);
    this._dangerT = Math.max(0, (this._dangerT || 0) - dt);
    // Gegenstände am Boden verfallen
    if (this.frame % 60 === 0) for (const d of [...this.drops]) if (!d.keep && this.clock - d.t > (d.life || 900)) this.removeDrop(d);
    else if (d.kind === 'beutel' && this.clock - d.t > (d.life || 3600)) this.removeDrop(d);

    // Ziele für Anzeige
    if (this.frame % 6 === 0) {
      this.useTarget = this.dead ? null : this.findUseTarget();
      this.lookTarget = this.computeLookTarget();
    }
    // Hinweise und Ziele
    if (this.frame % 30 === 0) this.checkHints();

    // Figur
    this.updateAvatar(dt);
    // Kamera
    if (this.riding) {
      const c = this.rideTarget;
      const I = c.visual?.info;
      const focus = new THREE.Vector3(c.x, c.y + (I?.height || c.height) * 0.85 + 0.8, c.z);
      ctrl.applyCamera(this.camera, rdt, focus, 3.5 + (I?.length || 3) * 0.75);
    } else ctrl.applyCamera(this.camera, rdt, null, null, this.aiming);
    const wantFov = this.aiming && this.activeTool()?.def.tool.scope ? 22 : this.aiming && this.activeTool()?.def.tool.kind === 'glass' ? 16 : this.settings.fov || 62;
    if (Math.abs(this.camera.fov - wantFov) > 0.1) { this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, rdt * 10); this.camera.updateProjectionMatrix(); }

    // Licht der Fackel
    const torchOn = this._heldTorch && !this.riding && !ctrl.underwater;
    this.torchLight.intensity += ((torchOn ? 18 : 0) - this.torchLight.intensity) * Math.min(1, rdt * 6);
    if (this.torchLight.intensity > 0.1) {
      const hp = this.avatar.handR ? this.avatar.handR.getWorldPosition(_v) : _v.copy(ctrl.pos).setY(ctrl.pos.y + 1.6);
      this.torchLight.position.copy(hp).add(_v2.set(0, 0.4, 0));
      this.torchLight.intensity *= 0.92 + 0.08 * Math.sin(this.engine.time * 17);
    }

    // Umgebung
    const camUnder = this.world.waterAt(this.camera.position.x, this.camera.position.z) > this.camera.position.y;
    this.sky.update(rdt, { time: this.time, camera: this.camera, weather: this.weather, underwater: camUnder, inCave: false });
    this.water?.update(rdt, this.camera, { underwater: camUnder });
    this.veg.update(rdt, this.camera);
    this.terrain.update(this.camera);
    if (this.rift?.obj?.userData?.update) this.rift.obj.userData.update(rdt);
    for (const d of this.drops) if (d.obj?.userData?.update) d.obj.userData.update(rdt);
    if (this.frame % 20 === 0) this.reveal();
    // Ton
    this.updateSound(rdt, camUnder);
    // Speichern
    this.saveTimer -= rdt;
    if (this.saveTimer <= 0) { this.saveTimer = 30; this.save(); }
  }

  temperature() {
    const p = this.ctrl.pos;
    let t = this.world.baseTemperature(p.x, p.z, p.y);
    const h = this.time;
    t += -7 + 10 * Math.max(0, Math.sin(((h - 7) / 24) * Math.PI * 2)) + (this.isNight() ? -2 : 0);
    t -= this.weather.rain * 5;
    if (this.ctrl.swimming) t -= 4;
    t += this.building.warmthAt(p.x, p.y, p.z);
    if (this._heldTorch) t += 4;
    if (this.building.roofed(p.x, p.y, p.z)) t += 3;
    return t;
  }

  updateWeather(dt) {
    const W = this.weather;
    W.next -= dt;
    if (W.next <= 0) {
      const r = Math.random();
      W.state = r < 0.5 ? 'klar' : r < 0.75 ? 'wolkig' : r < 0.9 ? 'regen' : 'nebel';
      if (W.state === 'nebel' && (this.time > 11 && this.time < 20)) W.state = 'wolkig';
      W.next = 360 + Math.random() * 480;
    }
    const tgt = { klar: [0.15, 0, 0], wolkig: [0.6, 0, 0.02], regen: [0.9, 1, 0.25], nebel: [0.4, 0, 0.8] }[W.state];
    const k = Math.min(1, dt * 0.02);
    W.cloud += (tgt[0] - W.cloud) * k; W.rain += (tgt[1] - W.rain) * k; W.fog += (tgt[2] - W.fog) * k;
  }

  computeLookTarget() {
    // Tier im Fadenkreuz (für Anzeige und Pfiff-Angriff)
    const o = this.camera.position, d = this.aimDir();
    let best = null, bt = 120;
    for (const c of this.creatures.list) {
      if (c === this.rideTarget) continue;
      const cx = c.x - o.x, cy = c.y + c.height * 0.6 - o.y, cz = c.z - o.z;
      const t = cx * d.x + cy * d.y + cz * d.z;
      if (t < 0 || t > bt) continue;
      const px = o.x + d.x * t - c.x, py = o.y + d.y * t - (c.y + c.height * 0.55), pz = o.z + d.z * t - c.z;
      const r = Math.max(c.radius, c.height * 0.5) * 1.2 + 0.3;
      if (px * px + pz * pz + py * py * 0.5 < r * r) { bt = t; best = { type: 'creature', c }; }
    }
    return best;
  }

  updateAvatar(dt) {
    const ctrl = this.ctrl, av = this.avatar;
    this.pActionT = (this.pActionT || 0) + dt;
    if (this.pAction && this.pActionT > this.pActionDur) this.pAction = null;
    const act = this.dead ? 'ko' : this.player.koTime > 0 ? 'ko' : this.sleeping ? 'sleep' : this.aiming ? (this.pAction === 'shoot' ? 'shoot' : 'aim') : this.pAction || (!ctrl.onGround && !ctrl.swimming ? (ctrl.vel.y > 0 ? 'jump' : 'fall') : 'idle');
    const rc = this.riding ? this.rideTarget : null;
    const st = { speed: rc ? 0 : ctrl.speed, onGround: ctrl.onGround, swimming: ctrl.swimming && !rc, underwater: ctrl.underwater, crouch: ctrl.crouch, sprint: ctrl.sprinting, action: act, actionTime: this.pActionT, aimPitch: ctrl.camPitch, riding: this.riding, dead: this.dead };
    // Reiten: Sitzpunkt der Figur = Sattelpunkt des Tiers (bewegt sich mit der Animation)
    const mount = rc?.visual?.info?.mount;
    if (mount) { rc.visual.root.updateMatrixWorld(true); mount.getWorldPosition(av.root.position); st.rideSpread = Math.min(1, Math.max(0.3, (rc.radius || 1) / 2)); }
    else if (rc) av.root.position.set(ctrl.pos.x, ctrl.pos.y + 0.85, ctrl.pos.z);
    else av.root.position.copy(ctrl.pos);
    av.root.rotation.y = this.riding ? this.rideTarget.yaw : ctrl.yaw;
    av.update(dt, st);
    av.root.visible = ctrl.view !== 'first' || this.riding || this.dead;
    if (this.fp) { this.fp.root.visible = ctrl.view === 'first' && !this.riding && !this.dead; if (this.fp.root.visible) this.fp.update(dt, st); }
  }

  updateSound(dt, camUnder) {
    const s = this.sound;
    s.setListener?.(this.camera.position, this.ctrl.camYaw);
    if (this.frame % 30 === 0) {
      const p = this.ctrl.pos;
      const nearWater = this.world.isWater(p.x + 8, p.z) || this.world.isWater(p.x - 8, p.z) || this.world.isWater(p.x, p.z + 8) || this.world.isWater(p.x, p.z - 8) ? 1 : 0;
      s.setAmbience?.({ biome: this.world.biomeAt(p.x, p.z), time: this.time, underwater: camUnder, rain: this.weather.rain, nearWater, wind: Math.min(1, Math.max(0, p.y / 300) + this.weather.cloud * 0.3), inCave: false });
      const danger = this.creatures.list.some((c) => !c.tamed && !c.dead && c.state === 'chase' && (c.target === 'player' || c.target?.tamed) && c.dist < 80);
      const boss = this.creatures.list.some((c) => c.boss && c.state === 'chase');
      s.setMusic?.(boss ? 'boss' : danger ? 'kampf' : this._dangerT > 0 ? 'gefahr' : this.isNight() ? 'nacht' : 'erkunden');
    }
    // Schritte
    const ctrl = this.ctrl;
    if (!this.riding && ctrl.onGround && ctrl.speed > 0.8) {
      this._step = (this._step || 0) + ctrl.speed * dt;
      const stride = ctrl.sprinting ? 1.6 : 1.1;
      if (this._step > stride) {
        this._step = 0;
        const p = ctrl.pos, b = this.world.biomeAt(p.x, p.z);
        const onWood = Math.abs(this.physics.groundAt(p.x, p.z, p.y + 0.2) - this.world.heightAt(p.x, p.z)) > 0.05;
        const surf = this.world.waterAt(p.x, p.z) > p.y + 0.05 ? 'wasser' : onWood ? 'holz' : b === BIOME.BEACH ? 'sand' : b === BIOME.SNOW ? 'schnee' : b === BIOME.MOUNTAIN || b === BIOME.VOLCANO ? 'stein' : b === BIOME.SWAMP ? 'matsch' : 'gras';
        s.play('schritt_' + surf, { vol: ctrl.crouch ? 0.25 : ctrl.sprinting ? 0.8 : 0.5 });
      }
    }
    if (ctrl.swimming && ctrl.speed > 0.5 && this.frame % 50 === 0) s.play('schwimmen', { vol: 0.5 });
    s.update?.(dt);
  }

  checkHints() {
    const p = this.player;
    if (p.water < p.waterMax * 0.25) this.hint('thirst');
    if (p.food < p.foodMax * 0.25) this.hint('hunger');
    if (this.time > 19 && this.time < 19.6) this.hint('night');
    if (p.temp < 6) this.hint('cold');
    if (p.temp > 36) this.hint('hot');
    if (p.inv.count('feuerstein') > 0 && p.inv.count('holz') > 1 && p.inv.count('faser') >= 8) this.hint('axe');
    if (this.creatures.list.some((c) => c.state === 'ko' && !c.tamed && c.dist < 20)) this.hint('ko');
    // Ziele
    while (this.goalIdx < GOALS.length && GOALS[this.goalIdx].check(this)) {
      this.goalIdx++;
      this.player.addXP(25 + this.goalIdx * 10);
      this.sound.play('erfolg');
      if (this.goalIdx < GOALS.length) this.ui?.goal?.(GOALS[this.goalIdx].text, true);
    }
  }
  currentGoal() { return GOALS[this.goalIdx]?.text || null; }

  sleep() {
    const danger = this.creatures.list.some((c) => !c.tamed && !c.dead && c.state === 'chase');
    if (danger) { this.msg('Du kannst nicht schlafen, wenn Gefahr droht.'); return false; }
    if (!this.isNight() && this.time > 6 && this.time < 18) { this.msg('Du bist nicht müde. Schlafen geht ab dem Abend.'); return false; }
    this.sleeping = true;
    this.ui?.setSleeping?.(true);
    return true;
  }
  wake() { this.sleeping = false; this.ui?.setSleeping?.(false); }

  // ======================================================================
  // Speichern / Laden
  // ======================================================================
  serialize() {
    const nb = [];
    for (const d of this.drops) if (d.kind !== 'kiste1912' || d.inv.slots.some(Boolean)) nb.push({ kind: d.kind, x: d.x, y: d.y, z: d.z, inv: d.inv.toJSON(), t: d.t, life: d.life, keep: d.keep, campIndex: d.campIndex });
    return {
      id: this.worldId, name: this.worldName, seed: this.seed, diff: this.diffKey, version: 1,
      clock: this.clock, time: this.time, day: this.day, weather: this.weather, flags: this.flags, goalIdx: this.goalIdx, hints: [...this.hintsShown],
      played: (this._played || 0) + this.clock - (this._loadedClock || 0),
      pos: { x: this.ctrl.pos.x, y: this.ctrl.pos.y, z: this.ctrl.pos.z, yaw: this.ctrl.camYaw },
      player: this.player.toJSON(), dead: this.dead,
      harvest: this.harvest.toJSON(), structures: this.building.toJSON(), tamed: this.creatures.serializeTamed(), bossDead: [...this.creatures.bossDead],
      drops: nb, discovered: btoa(String.fromCharCode(...compress(this.discovered))), craftQueue: this.craftQueue,
      riding: this.riding ? this.rideTarget.uid : null,
    };
  }
  async save() {
    if (this.ended) return;
    try { await Saves.save(this.serialize()); this.ui?.saved?.(); } catch (e) { console.warn('Speichern fehlgeschlagen', e); }
  }
  load(d) {
    this.clock = d.clock || 0; this._loadedClock = this.clock; this._played = d.played || 0;
    this.time = d.time ?? 8; this.day = d.day || 1;
    if (d.weather) Object.assign(this.weather, d.weather);
    this.flags = d.flags || {}; this.goalIdx = d.goalIdx || 0; this.hintsShown = new Set(d.hints || []);
    this.player.load(d.player);
    this.harvest.load(d.harvest);
    for (let i = 0; i < this.world.nodes.count; i++) if (!this.world.nodeAlive[i]) this.veg.setNodeVisible?.(i, false);
    this.building.load(d.structures);
    this.creatures.loadTamed(d.tamed);
    this.creatures.bossDead = new Set(d.bossDead || []);
    // Expeditionskisten: geleerte nicht wieder füllen
    const camps = this.drops.filter((x) => x.kind === 'kiste1912');
    for (const c of camps) { const saved = (d.drops || []).find((x) => x.kind === 'kiste1912' && x.campIndex === c.campIndex); c.inv = saved ? Inventory.from(saved.inv) : new Inventory(12); }
    for (const x of d.drops || []) if (x.kind !== 'kiste1912') { const dd = this.addDrop({ kind: x.kind, x: x.x, y: x.y, z: x.z, inv: Inventory.from(x.inv), keep: x.keep, life: x.life }); dd.t = x.t ?? this.clock; }
    for (const c of this.camps) if (this.player.notes.has(c.i)) c.page.visible = false;
    if (d.discovered) try { const raw = atob(d.discovered); const arr = decompress(Uint8Array.from(raw, (ch) => ch.charCodeAt(0)), this.discovered.length); this.discovered.set(arr); } catch {}
    this.craftQueue = d.craftQueue || [];
    if (d.pos) { this.ctrl.pos.set(d.pos.x, d.pos.y, d.pos.z); this.ctrl.camYaw = this.ctrl.yaw = d.pos.yaw || 0; }
    this.ctrl.pos.y = Math.max(this.ctrl.pos.y, this.world.heightAt(this.ctrl.pos.x, this.ctrl.pos.z));
    this.checkRift();
    if (d.riding) { const c = this.creatures.list.find((x) => x.uid === d.riding); if (c && c.saddle) this.setTimeout(() => this.mount(c), 0.1); }
    if (d.dead || d.player?.alive === false) { this.dead = true; this.player.alive = false; this.setTimeout(() => this.ui?.openDeath?.(), 0.5); }
  }
}

// einfache Lauflängen-Kodierung für die Entdeckungskarte
function compress(a) { const out = []; let i = 0; while (i < a.length) { const v = a[i]; let n = 1; while (i + n < a.length && a[i + n] === v && n < 255) n++; out.push(v, n); i += n; } return out; }
function decompress(b, len) { const out = new Uint8Array(len); let k = 0; for (let i = 0; i < b.length; i += 2) { out.fill(b[i], k, k + b[i + 1]); k += b[i + 1]; } return out; }
