// Abbauen von Bäumen, Büschen, Felsen, Erzen und Kadavern. Nachwachsen.
import { NODE, isTree, isPickup } from '../world/gen.js';

export function nodeGroup(kind) {
  if (isTree(kind)) return 'tree';
  if (kind === NODE.BERRY_BUSH) return 'bush';
  if (kind === NODE.FIBER_PLANT) return 'fiber';
  if (kind === NODE.ROCK) return 'rock';
  if (kind === NODE.METAL_ROCK) return 'metal';
  if (kind === NODE.OBSIDIAN) return 'obsidian';
  if (kind === NODE.CRYSTAL) return 'crystal';
  if (kind === NODE.SULFUR) return 'sulfur';
  if (isPickup(kind)) return 'pickup';
  return null;
}
export const NODE_LABEL = {
  tree: 'Baum', bush: 'Beerenbusch', fiber: 'Pflanze', rock: 'Fels', metal: 'Erzader', obsidian: 'Obsidian', crystal: 'Kristall', sulfur: 'Schwefel', pickup: 'Aufheben',
};
// Ausbeute je Treffer: [Gegenstand, Basis, Faktor-Schlüssel]
const OUT = {
  tree: [['holz', 2.0, 'tree'], ['stroh', 1.2, 'thatch']],
  bush: [['BEERE', 3.0, 'bush'], ['faser', 1.2, 'fiber']],
  fiber: [['faser', 4.0, 'fiber'], ['stroh', 0.5, 'thatch']],
  rock: [['stein', 2.0, 'rock'], ['feuerstein', 1.0, 'flint']],
  metal: [['metallerz', 1.0, 'metal'], ['stein', 0.8, 'rock']],
  obsidian: [['obsidian', 1.2, 'crystal'], ['stein', 0.6, 'rock']],
  crystal: [['kristall', 1.2, 'crystal']],
  sulfur: [['schwefel', 1.6, 'crystal'], ['stein', 0.5, 'rock']],
};
// Faktoren mit bloßen Händen
export const HAND = { tree: 0.5, thatch: 1.0, bush: 1.0, fiber: 1.0, rock: 0.5, flint: 0.3, metal: 0, crystal: 0, carcass: 0.6, hide: 0.3 };
// „Gesundheit“ (Anzahl Ausbeute-Einheiten) je Gruppe bei Größe 1
const HP = { tree: 26, bush: 6, fiber: 4, rock: 20, metal: 14, obsidian: 10, crystal: 8, sulfur: 10 };
const RESPAWN = { tree: 900, bush: 360, fiber: 300, rock: 720, metal: 900, obsidian: 900, crystal: 1200, sulfur: 900, pickup: 300 };

export class Harvest {
  constructor(world, game) {
    this.world = world;
    this.game = game;
    this.hp = new Map();       // Knoten → verbleibende Einheiten
    this.regrow = new Map();   // Knoten → Spielzeit (s), ab wann er nachwächst
    this.mul = game.diff?.harvest ?? 2;
  }

  berryOf(i) {
    const v = this.world.nodes.variant[i];
    return v === 3 ? 'schlafbeere' : v === 2 ? 'wachbeere' : 'beere';
  }

  // Treffer auf Knoten i. tool: harvest-Faktoren (oder HAND). power: Schlagkraft 0..1+. Gibt [{id,n}] zurück.
  hit(i, factors, power = 1) {
    const w = this.world;
    if (!w.nodeAlive[i]) return null;
    const k = w.nodes.kind[i], g = nodeGroup(k);
    if (!g) return null;
    if (g === 'pickup') {
      const out = k === NODE.STONE_PICKUP ? [{ id: 'stein', n: 2 }] : k === NODE.STICK_PICKUP ? [{ id: 'holz', n: 1 }, { id: 'faser', n: 1 }] : [{ id: 'feuerstein', n: 2 }];
      this.deplete(i, g);
      return out;
    }
    const sc = w.nodes.scale[i];
    let hp = this.hp.get(i);
    if (hp == null) hp = Math.max(3, HP[g] * sc * (g === 'tree' ? sc : 1));
    const out = [];
    let units = 0;
    for (const [id0, base, key] of OUT[g]) {
      const f = factors[key] ?? 0;
      if (f <= 0) continue;
      const amt = base * f * power * this.mul * (0.8 + Math.random() * 0.4);
      let n = Math.floor(amt); if (Math.random() < amt - n) n++;
      if (n > 0) {
        const id = id0 === 'BEERE' ? this.berryOf(i) : id0;
        out.push({ id, n });
        units += n / (base * this.mul);
      }
    }
    if (units === 0 && out.length === 0) return [];
    hp -= Math.max(0.5, units);
    if (hp <= 0) { this.hp.delete(i); this.deplete(i, g); }
    else this.hp.set(i, hp);
    return out;
  }

  deplete(i, g) {
    const w = this.world;
    w.nodeAlive[i] = 0;
    this.regrow.set(i, this.game.clock + RESPAWN[g] * (0.8 + Math.random() * 0.4));
    if (g === 'tree') this.game.veg?.fell?.(i); else this.game.veg?.setNodeVisible?.(i, false);
    this.game.onNodeDepleted?.(i, g);
  }

  // Nachwachsen (selten prüfen)
  update(px, pz) {
    const now = this.game.clock;
    for (const [i, t] of this.regrow) {
      if (now < t) continue;
      const dx = this.world.nodes.x[i] - px, dz = this.world.nodes.z[i] - pz;
      if (dx * dx + dz * dz < 45 * 45) continue; // nicht vor den Augen nachwachsen
      if (this.game.isBlockedByStructure?.(this.world.nodes.x[i], this.world.nodes.z[i])) { this.regrow.set(i, now + 600); continue; }
      this.regrow.delete(i);
      this.world.nodeAlive[i] = 1;
      this.game.veg?.setNodeVisible?.(i, true);
    }
  }

  toJSON() { return { hp: [...this.hp], regrow: [...this.regrow] }; }
  load(j) {
    if (!j) return;
    this.hp = new Map(j.hp || []);
    this.regrow = new Map(j.regrow || []);
    for (const [i] of this.regrow) this.world.nodeAlive[i] = 0;
  }
}
