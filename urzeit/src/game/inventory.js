// Inventar mit Stapeln, Gewicht, Haltbarkeit und Verderben.
import { ITEMS } from './items.js';

export class Inventory {
  constructor(size = 60, opts = {}) {
    this.size = size;
    this.slots = new Array(size).fill(null); // {id, n, dur?, age?, mag?}
    this.spoilMul = opts.spoilMul ?? 1;       // <1 = langsamer (Kisten, Kühlung)
    this.onChange = null;
    this.version = 0;
  }
  changed() { this.version++; this.onChange?.(); }

  weight() {
    let w = 0;
    for (const s of this.slots) if (s) w += (ITEMS[s.id]?.w || 0) * s.n;
    return w;
  }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; }
  has(need) { for (const [id, n] of Object.entries(need)) if (this.count(id) < n) return false; return true; }
  firstIndex(id) { return this.slots.findIndex((s) => s && s.id === id); }
  freeSlots() { let n = 0; for (const s of this.slots) if (!s) n++; return n; }

  // Fügt hinzu, gibt die Menge zurück, die nicht mehr passte
  add(id, n = 1, extra = null) {
    const def = ITEMS[id];
    if (!def || n <= 0) return n;
    const stack = def.stack || 1;
    if (stack > 1 && !extra) {
      for (const s of this.slots) {
        if (n <= 0) break;
        if (s && s.id === id && s.n < stack) {
          const put = Math.min(stack - s.n, n);
          // Haltbarkeit mitteln, damit frisch und alt gemischt werden
          if (def.spoil) s.age = ((s.age || 0) * s.n) / (s.n + put);
          s.n += put; n -= put;
        }
      }
    }
    for (let i = 0; i < this.size && n > 0; i++) {
      if (this.slots[i]) continue;
      const put = Math.min(stack, n);
      const s = { id, n: put };
      if (def.tool || def.armor) s.dur = def.tool?.dur ?? def.armor?.dur ?? 100;
      if (def.tool?.mag) s.mag = 0;
      if (def.spoil) s.age = 0;
      if (extra) Object.assign(s, extra);
      this.slots[i] = s;
      n -= put;
    }
    this.changed();
    return n;
  }

  remove(id, n = 1) {
    let left = n;
    // zuerst die ältesten (verderbenden) Stapel nehmen
    const idx = this.slots.map((s, i) => [s, i]).filter(([s]) => s && s.id === id).sort((a, b) => (b[0].age || 0) - (a[0].age || 0));
    for (const [s, i] of idx) {
      if (left <= 0) break;
      const take = Math.min(s.n, left);
      s.n -= take; left -= take;
      if (s.n <= 0) this.slots[i] = null;
    }
    if (left !== n) this.changed();
    return n - left;
  }
  removeAll(need) { for (const [id, n] of Object.entries(need)) this.remove(id, n); }

  takeSlot(i, n = null) {
    const s = this.slots[i];
    if (!s) return null;
    if (n == null || n >= s.n) { this.slots[i] = null; this.changed(); return s; }
    s.n -= n; this.changed();
    return { ...s, n };
  }
  putSlot(i, s) {
    const cur = this.slots[i];
    if (!cur) { this.slots[i] = s; this.changed(); return null; }
    if (cur.id === s.id && (ITEMS[s.id]?.stack || 1) > 1) {
      const room = (ITEMS[s.id].stack || 1) - cur.n;
      const put = Math.min(room, s.n);
      cur.n += put; s.n -= put; this.changed();
      return s.n > 0 ? s : null;
    }
    this.slots[i] = s; this.changed();
    return cur; // getauscht
  }
  addStack(s) { // ganzen Stapel (mit Haltbarkeit usw.) einfügen
    const def = ITEMS[s.id];
    if (!def) return s;
    if ((def.stack || 1) === 1) {
      const i = this.slots.indexOf(null);
      if (i < 0) return s;
      this.slots[i] = s; this.changed(); return null;
    }
    const extra = s.age ? null : null;
    const left = this.add(s.id, s.n, extra);
    return left > 0 ? { ...s, n: left } : null;
  }
  // Alles in ein anderes Inventar umlagern
  moveAllTo(other) {
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (!s) continue;
      const rest = other.addStack(s);
      this.slots[i] = rest;
    }
    this.changed();
  }
  sort() {
    const items = this.slots.filter(Boolean);
    const order = Object.keys(ITEMS);
    items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id) || b.n - a.n);
    // gleiche Stapel zusammenlegen
    const merged = [];
    for (const s of items) {
      const st = ITEMS[s.id]?.stack || 1;
      const last = merged[merged.length - 1];
      if (last && last.id === s.id && st > 1 && last.n < st) {
        const put = Math.min(st - last.n, s.n);
        last.n += put; s.n -= put;
        if (s.n > 0) merged.push(s);
      } else merged.push(s);
    }
    this.slots = new Array(this.size).fill(null);
    merged.slice(0, this.size).forEach((s, i) => (this.slots[i] = s));
    this.changed();
  }

  // Verderben: dt in Sekunden
  tick(dt) {
    let ch = false;
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (!s) continue;
      const def = ITEMS[s.id];
      if (!def?.spoil) continue;
      s.age = (s.age || 0) + dt * this.spoilMul;
      if (s.age >= def.spoil) {
        // ein Stück verdirbt, der Rest beginnt neu
        s.n -= 1; s.age = 0; ch = true;
        if (def.spoilTo) { const put = this.add(def.spoilTo, 1); if (put) {/* voll: verfällt */} }
        if (s.n <= 0) this.slots[i] = null;
      }
    }
    if (ch) this.changed();
  }

  toJSON() { return { size: this.size, slots: this.slots }; }
  static from(j, opts) { const inv = new Inventory(j?.size || 60, opts); if (j?.slots) j.slots.forEach((s, i) => { if (i < inv.size) inv.slots[i] = s; }); return inv; }
}
