// Spielerwerte: Leben, Ausdauer, Hunger, Durst, Sauerstoff, Temperatur, Gewicht, Stufen, Ausrüstung.
import { ITEMS, xpForLevel, kpForLevel, MAX_LEVEL, BLUEPRINTS } from './items.js';
import { Inventory } from './inventory.js';

export const STAT_INFO = {
  hp: { name: 'Leben', per: 10, icon: '❤' },
  stamina: { name: 'Ausdauer', per: 10, icon: '⚡' },
  oxygen: { name: 'Sauerstoff', per: 20, icon: '◌' },
  food: { name: 'Hunger', per: 10, icon: '🍖' },
  water: { name: 'Durst', per: 10, icon: '💧' },
  weight: { name: 'Tragkraft', per: 10, icon: '⚖' },
  melee: { name: 'Nahkampf', per: 5, icon: '✊' },
  speed: { name: 'Tempo', per: 2, icon: '➶' },
  fortitude: { name: 'Abhärtung', per: 2, icon: '❄' },
};
const BASE = { hp: 100, stamina: 100, oxygen: 100, food: 100, water: 100, weight: 100, melee: 100, speed: 100, fortitude: 0 };
export const EQUIP_SLOTS = ['kopf', 'brust', 'haende', 'beine', 'fuesse'];

export class PlayerState {
  constructor(diff) {
    this.diff = diff; // Schwierigkeit {dmgTaken, hunger, ...}
    this.name = 'Gestrandete';
    this.look = null;
    this.level = 1;
    this.xp = 0;
    this.points = 0;          // Stufenpunkte für Werte
    this.kp = 0;              // Wissenspunkte für Baupläne
    this.lv = { hp: 0, stamina: 0, oxygen: 0, food: 0, water: 0, weight: 0, melee: 0, speed: 0, fortitude: 0 };
    this.known = new Set(BLUEPRINTS.filter((b) => b.known).map((b) => b.id));
    this.inv = new Inventory(72);
    this.equip = { kopf: null, brust: null, haende: null, beine: null, fuesse: null };
    this.hotbar = new Array(8).fill(null);   // Gegenstands-IDs (Verknüpfungen ins Inventar)
    this.active = -1;                        // gewählter Schnellslot
    this.hp = 100; this.stamina = 100; this.oxygen = 100; this.food = 100; this.water = 100; this.torpor = 0;
    this.temp = 22;          // gefühlte Temperatur
    this.ambient = 22;
    this.alive = true;
    this.sick = 0;           // Übelkeit (verdorbenes Fleisch)
    this.staminaDelay = 0;
    this.koTime = 0;
    this.notes = new Set();  // gefundene Tagebuchseiten
    this.stats = { kills: 0, tames: 0, crafted: 0, deaths: 0, walked: 0 };
    this.warn = {};          // letzte Warnzeiten
    this.onLevel = null;
    this.onEvent = null;     // (name, data)
  }

  max(k) { return BASE[k] + this.lv[k] * STAT_INFO[k].per; }
  get hpMax() { return this.max('hp'); }
  get staminaMax() { return this.max('stamina'); }
  get oxygenMax() { return this.max('oxygen'); }
  get foodMax() { return this.max('food'); }
  get waterMax() { return this.max('water'); }
  get weightMax() { return this.max('weight'); }
  get meleeMul() { return this.max('melee') / 100; }
  get speedMul() { return this.max('speed') / 100; }

  weight() {
    let w = this.inv.weight();
    for (const s of EQUIP_SLOTS) if (this.equip[s]) w += ITEMS[this.equip[s].id]?.w || 0;
    return w;
  }
  armor() {
    let def = 0, cold = 0, heat = 0;
    for (const s of EQUIP_SLOTS) {
      const e = this.equip[s];
      if (!e) continue;
      const a = ITEMS[e.id].armor;
      const f = e.dur > 0 ? 1 : 0.2;
      def += a.def * f; cold += a.cold * f; heat += a.heat * f;
    }
    return { def, cold, heat };
  }

  xpNext() { return xpForLevel(this.level); }
  addXP(n) {
    if (this.level >= MAX_LEVEL) return;
    this.xp += n;
    while (this.level < MAX_LEVEL && this.xp >= xpForLevel(this.level)) {
      this.level++;
      this.points += 1;
      this.kp += kpForLevel(this.level);
      this.onLevel?.(this.level);
    }
  }
  spendPoint(k) {
    if (this.points <= 0 || !(k in this.lv)) return false;
    this.points--; this.lv[k]++;
    if (k === 'hp') this.hp += STAT_INFO.hp.per;
    if (k === 'stamina') this.stamina += STAT_INFO.stamina.per;
    if (k === 'food') this.food += STAT_INFO.food.per;
    if (k === 'water') this.water += STAT_INFO.water.per;
    if (k === 'oxygen') this.oxygen += STAT_INFO.oxygen.per;
    return true;
  }
  canLearn(bp) { return !this.known.has(bp.id) && this.level >= bp.lvl && this.kp >= bp.kp; }
  learn(bp) { if (!this.canLearn(bp)) return false; this.kp -= bp.kp; this.known.add(bp.id); return true; }
  knowsItem(id, ITEM_BP) { const b = ITEM_BP[id]; return !b || this.known.has(b.id); }

  heal(n) { this.hp = Math.min(this.hpMax, this.hp + n); }

  // dmg: roher Schaden; gibt tatsächlichen Schaden zurück
  damage(dmg, opts = {}) {
    if (!this.alive) return 0;
    let d = dmg * (this.diff?.dmgTaken ?? 1);
    if (!opts.pure) {
      const { def } = this.armor();
      d *= 100 / (100 + def);
      // Rüstung nutzt sich ab
      for (const s of EQUIP_SLOTS) if (this.equip[s]) this.equip[s].dur = Math.max(0, this.equip[s].dur - dmg * 0.02);
    }
    this.hp -= d;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
    return d;
  }

  // Jede Runde: Verbrauch und Wirkungen. env: {sprinting, swimming, underwater, temp (Umgebung), moving, nearFire, working}
  tick(dt, env) {
    if (!this.alive || dt <= 0) return;
    const D = this.diff || {};
    const hungerMul = D.hunger ?? 1;
    const a = this.armor();
    // Gefühlte Temperatur: Umgebung + Kleidung (Kälteschutz wirkt bei Kälte, Hitzeschutz bei Hitze)
    const amb = env.temp;
    this.ambient = amb;
    let feel = amb;
    if (amb < 20) feel = Math.min(20, amb + a.cold + this.max('fortitude') * 0.8);
    if (amb > 28) feel = Math.max(28, amb - Math.max(0, a.heat) - this.max('fortitude') * 0.5);
    if (amb > 28 && a.heat < 0) feel -= a.heat; // warme Kleidung in der Hitze
    this.temp += (feel - this.temp) * Math.min(1, dt * 0.25);
    const cold = Math.max(0, 8 - this.temp) / 10, hot = Math.max(0, this.temp - 32) / 10;

    let foodUse = 0.05 * (1 + cold * 1.5), waterUse = 0.075 * (1 + hot * 2);
    if (env.sprinting) { foodUse *= 1.8; waterUse *= 1.8; }
    if (env.working) { foodUse *= 1.2; waterUse *= 1.2; }
    this.food = Math.max(0, this.food - foodUse * hungerMul * dt);
    this.water = Math.max(0, this.water - waterUse * hungerMul * dt);

    // Ausdauer
    if (env.sprinting || env.flying) { this.stamina = Math.max(0, this.stamina - 9 * dt); this.staminaDelay = 1.0; }
    else if (env.swimming && env.moving) { this.stamina = Math.max(0, this.stamina - 2.5 * dt); this.staminaDelay = 0.6; }
    else {
      this.staminaDelay -= dt;
      if (this.staminaDelay <= 0 && this.food > 0 && this.water > 0) this.stamina = Math.min(this.staminaMax, this.stamina + 16 * dt);
    }

    // Sauerstoff
    if (env.underwater) {
      this.oxygen = Math.max(0, this.oxygen - 5 * dt);
      if (this.oxygen <= 0) this.damage(7 * dt, { pure: true });
    } else this.oxygen = Math.min(this.oxygenMax, this.oxygen + 25 * dt);

    // Leben: Heilung bei vollem Magen, Schaden bei Hunger/Durst/Kälte/Hitze
    if (this.food > 5 && this.water > 5 && this.temp > 0 && this.temp < 42) {
      const reg = 0.45 * (this.hpMax / 100);
      if (this.hp < this.hpMax) { this.hp = Math.min(this.hpMax, this.hp + reg * dt); this.food = Math.max(0, this.food - 0.04 * dt); }
    }
    if (this.food <= 0) this.damage(0.6 * dt, { pure: true });
    if (this.water <= 0) this.damage(1.0 * dt, { pure: true });
    if (this.temp < -2) this.damage(0.5 * (-2 - this.temp) / 5 * dt, { pure: true });
    if (this.temp > 46) this.damage(0.5 * (this.temp - 46) / 5 * dt, { pure: true });

    // Betäubung (Schlafbeeren)
    if (this.torpor > 0) {
      this.torpor = Math.max(0, this.torpor - 4 * dt);
      if (this.torpor >= 100 && this.koTime <= 0) { this.koTime = 12; this.onEvent?.('ko'); }
    }
    if (this.koTime > 0) this.koTime -= dt;
    if (this.sick > 0) this.sick -= dt;
  }

  eat(id) {
    const def = ITEMS[id];
    if (!def) return false;
    if (def.drink) {
      this.water = Math.min(this.waterMax, this.water + def.drink);
      this.inv.remove(id, 1);
      if (def.empties) this.inv.add(def.empties, 1);
      return 'trinken';
    }
    const f = def.food;
    if (!f) return false;
    if (this.food >= this.foodMax - 1 && (f.food || 0) > 0 && !f.torpor && !f.stamina) return 'satt';
    this.inv.remove(id, 1);
    this.food = Math.min(this.foodMax, this.food + (f.food || 0));
    this.water = Math.max(0, Math.min(this.waterMax, this.water + (f.water || 0)));
    if (f.hp) { if (f.hp > 0) this.heal(f.hp); else this.damage(-f.hp, { pure: true }); }
    if (f.torpor) this.torpor = Math.max(0, this.torpor + f.torpor);
    if (f.stamina) this.stamina = Math.min(this.staminaMax, this.stamina + f.stamina);
    if (f.sick) this.sick = 20;
    return 'essen';
  }
  drink(n) { this.water = Math.min(this.waterMax, this.water + n); }

  toJSON() {
    return {
      name: this.name, look: this.look, level: this.level, xp: this.xp, points: this.points, kp: this.kp, lv: this.lv,
      known: [...this.known], inv: this.inv.toJSON(), equip: this.equip, hotbar: this.hotbar, active: this.active,
      hp: this.hp, stamina: this.stamina, oxygen: this.oxygen, food: this.food, water: this.water, temp: this.temp,
      notes: [...this.notes], stats: this.stats, alive: this.alive,
    };
  }
  load(j) {
    if (!j) return;
    Object.assign(this, {
      name: j.name, look: j.look, level: j.level, xp: j.xp, points: j.points, kp: j.kp, lv: { ...this.lv, ...j.lv },
      equip: { ...this.equip, ...j.equip }, hotbar: j.hotbar || this.hotbar, active: j.active ?? -1,
      hp: j.hp, stamina: j.stamina, oxygen: j.oxygen ?? 100, food: j.food, water: j.water, temp: j.temp ?? 22,
      stats: { ...this.stats, ...j.stats }, alive: j.alive !== false,
    });
    this.known = new Set(j.known || []);
    for (const b of BLUEPRINTS) if (b.known) this.known.add(b.id);
    this.notes = new Set(j.notes || []);
    this.inv = Inventory.from(j.inv);
  }
}
