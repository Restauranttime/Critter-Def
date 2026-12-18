// Das Feldbuch: Inventar, Herstellen, Baupläne, Werte, Tagebuch, Karte.
import { h, icon, itemIcon, tap, press, clear } from './dom.js';
import { openItemMenu } from './itemmenu.js';
import { ITEMS, BLUEPRINTS, ITEM_BP, CAT } from '../game/items.js';
import { STAT_INFO, EQUIP_SLOTS } from '../game/player.js';
import { STATION_NAMES } from '../game/building.js';
import { NOTES, GOALS } from '../game/story.js';
import { MapView } from './map.js';

const SLOT_LABEL = { kopf: 'Kopf', brust: 'Brust', haende: 'Hände', beine: 'Beine', fuesse: 'Füße' };
const TABS = [['inventar', 'Inventar', 'bag'], ['herstellen', 'Herstellen', 'hammer'], ['bauplaene', 'Baupläne', 'star'], ['werte', 'Werte', 'heart'], ['tagebuch', 'Tagebuch', 'book'], ['karte', 'Karte', 'map']];
const CRAFT_CATS = [['alle', 'Alle'], [CAT.WERKZEUG, 'Werkzeuge'], [CAT.WAFFE, 'Waffen'], [CAT.MUNI, 'Munition'], [CAT.RUEST, 'Kleidung'], [CAT.BAU, 'Bauen'], [CAT.MOEBEL, 'Einrichtung'], [CAT.SATTEL, 'Sättel'], ['stationen', 'Stationen']];

export function fmtTime(s) { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m > 0 ? `${m}:${String(s % 60).padStart(2, '0')} min` : `${s} s`; }

// Ein Feld mit Gegenstand
export function slotEl(game, s, opts = {}) {
  const el = h('div', { class: 'slot' + (opts.sel ? ' sel' : '') + (opts.cls ? ' ' + opts.cls : '') });
  if (!s) return el;
  const def = ITEMS[s.id];
  el.appendChild(itemIcon(game, s.id, def));
  if ((def?.stack || 1) > 1 || s.n > 1) el.appendChild(h('span', { class: 'n' }, String(s.n)));
  if (s.dur != null && (def?.tool || def?.armor)) {
    const mx = def.tool?.dur ?? def.armor?.dur ?? 100;
    const f = Math.max(0, s.dur) / mx;
    el.appendChild(h('span', { class: 'du' }, h('i', { style: { width: (f * 100).toFixed(0) + '%', background: f < 0.25 ? '#b8402f' : '' } })));
  }
  if (def?.spoil && s.age != null) {
    const f = 1 - s.age / def.spoil;
    el.appendChild(h('span', { class: 'sp', style: { background: f > 0.5 ? '#6a9a3a' : f > 0.2 ? '#c89a3a' : '#b8402f' } }));
  }
  if (opts.hk) el.appendChild(h('span', { class: 'hk' }, opts.hk));
  return el;
}

export class Book {
  constructor(ui) {
    this.ui = ui;
    this.tab = 'inventar';
    this.sel = null;         // gewählter Inventarplatz (Index) oder {equip: slot}
    this.craftCat = 'alle';
    this.craftSel = null;
    this.noteSel = 0;
  }
  get game() { return this.ui.game; }

  open(tab) {
    if (tab) this.tab = tab;
    const box = h('div', { class: 'leather book' });
    this.tabsEl = h('div', { class: 'tabs' });
    this.pageEl = h('div', { class: 'paper page' });
    const close = h('button', { class: 'closex' }, icon('close', 22));
    tap(close, () => this.ui.closeAll());
    box.append(close, this.tabsEl, this.pageEl);
    this.root = box;
    this.renderTabs();
    this.render();
    return box;
  }

  renderTabs() {
    clear(this.tabsEl);
    const learn = this.ui.learnableCount();
    const pts = this.game.player.points;
    for (const [id, name, ic] of TABS) {
      const b = h('button', { class: 'tab' + (id === this.tab ? ' on' : '') }, icon(ic, 16), name);
      if (id === 'bauplaene' && learn) b.appendChild(h('span', { class: 'badge' }, learn));
      if (id === 'werte' && pts) b.appendChild(h('span', { class: 'badge' }, pts));
      tap(b, () => { this.tab = id; this.sel = null; this.renderTabs(); this.render(); this.ui.sound?.play?.('ui_blaettern', { vol: 0.5 }); });
      this.tabsEl.appendChild(b);
    }
  }

  // regelmäßig: neu zeichnen, wenn sich etwas geändert hat
  tick() {
    const g = this.game;
    const key = this.tab + '|' + g.player.inv.version + '|' + g.craftQueue.length + '|' + g.player.level + '|' + g.player.points + '|' + g.player.kp + '|' + g.player.known.size + '|' + (this.tab === 'herstellen' ? [...g.nearStations()].join() : '');
    if (this.tab === 'herstellen' && g.craftQueue.length) this.updateQueue();
    if (this.tab === 'karte') { if (g.mapDirty) this.mapView?.draw(); else if (g.frame % 15 === 0) this.mapView?.drawMarks(); }
    if (key !== this._key) { this._key = key; this.renderTabs(); this.render(true); }
  }

  render(soft) {
    const g = this.game;
    const pg = this.pageEl;
    const scrollY = soft ? pg.querySelector('.scroll')?.scrollTop : 0;
    clear(pg);
    this._key = this.tab + '|' + g.player.inv.version + '|' + g.craftQueue.length + '|' + g.player.level + '|' + g.player.points + '|' + g.player.kp + '|' + g.player.known.size + '|' + (this.tab === 'herstellen' ? [...g.nearStations()].join() : '');
    this[this.tab]?.(pg);
    if (soft && scrollY) { const s = pg.querySelector('.scroll'); if (s) s.scrollTop = scrollY; }
  }

  // ------------------------------------------------------------------ Inventar
  inventar(pg) {
    const g = this.game, p = g.player;
    const left = h('div', { class: 'col', style: { flex: 1 } });
    // Ausrüstung
    const eq = h('div', { class: 'eq' });
    for (const k of EQUIP_SLOTS) {
      const s = p.equip[k];
      const el = slotEl(g, s, { sel: this.sel?.equip === k });
      el.appendChild(h('span', { class: 'lab' }, SLOT_LABEL[k]));
      press(el, () => { this.sel = s ? { equip: k } : null; this.render(true); },
        s ? () => { const r = el.getBoundingClientRect(); this.sel = { equip: k }; this.render(true); openItemMenu(this.ui, r, { item: s, unequip: () => { g.unequip(k); this.sel = null; }, onDone: () => this.render(true) }); } : null);
      eq.appendChild(el);
    }
    const a = p.armor();
    const w = p.weight(), wm = p.weightMax;
    left.appendChild(h('div', { class: 'row', style: { gap: '10px', alignItems: 'stretch', marginBottom: '6px' } },
      h('div', { style: { flex: '1 1 auto', maxWidth: '330px' } }, eq),
      h('div', { class: 'col', style: { flex: 1, justifyContent: 'center', gap: '3px', fontSize: '12.5px', color: 'var(--tinte2)' } },
        h('div', { class: 'sumrow' }, icon('weight', 15), h('div', { class: 'wbar' + (w > wm ? ' over' : '') }, h('i', { style: { width: Math.min(100, 100 * w / wm).toFixed(0) + '%' } })), `${w.toFixed(0)} / ${wm} kg`),
        h('div', { class: 'sumrow' }, h('span', {}, `Rüstung ${Math.round(a.def)}`), h('span', {}, `Kälte ${Math.round(a.cold)}`), h('span', {}, `Hitze ${Math.round(a.heat)}`)))));
    // Gitter
    const grid = h('div', { class: 'grid' });
    p.inv.slots.forEach((s, i) => {
      const hk = s ? p.hotbar.indexOf(s.id) : -1;
      const el = slotEl(g, s, { sel: this.sel === i, hk: hk >= 0 && p.inv.firstIndex(s.id) === i ? String(hk + 1) : '' });
      press(el, () => {
        if (!s) { this.sel = null; this.render(true); return; }
        this.sel = this.sel === i ? null : i;
        this.render(true);
      }, s ? () => {
        // lang drücken: Name, Teilen, Menge, Ablegen
        const r = el.getBoundingClientRect();
        this.sel = i; this.render(true);
        openItemMenu(this.ui, r, { inv: p.inv, index: i, drop: true, onDone: () => { if (!p.inv.slots[this.sel]) this.sel = null; this.render(true); } });
      } : null);
      grid.appendChild(el);
    });
    left.appendChild(h('div', { class: 'scroll', style: { flex: 1 } }, grid));
    left.appendChild(h('div', { class: 'row sb', style: { paddingTop: '6px' } },
      h('span', { class: 'sub' }, `${p.inv.slots.filter(Boolean).length} / ${p.inv.size} Plätze`),
      h('button', { class: 'pbtn flat small', onclick: () => { p.inv.sort(); this.sel = null; } }, 'Sortieren')));
    pg.appendChild(left);
    pg.appendChild(this.detailPanel());
  }

  detailPanel() {
    const g = this.game, p = g.player;
    const panel = h('div', { class: 'detail' });
    let s = null, fromEquip = null;
    if (this.sel?.equip) { s = p.equip[this.sel.equip]; fromEquip = this.sel.equip; }
    else if (typeof this.sel === 'number') s = p.inv.slots[this.sel];
    if (!s) {
      panel.append(h('h3', {}, p.name || 'Feldbuch'), h('div', { class: 'ds' }, 'Tippe einen Gegenstand an, um ihn zu benutzen, anzuziehen oder in die Schnellleiste zu legen. Lang drücken: Name, Teilen und Ablegen.'));
      panel.appendChild(this.hotbarEditor(null));
      return panel;
    }
    const def = ITEMS[s.id];
    panel.appendChild(h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, h('div', { class: 'slot', style: { width: '58px', flex: 'none' } }, itemIcon(g, s.id, def)), h('div', {}, h('h3', {}, def.name), h('small', { class: 'sub' }, def.cat))));
    if (def.desc) panel.appendChild(h('div', { class: 'ds' }, def.desc));
    const kv = (k, v) => panel.appendChild(h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v)));
    kv('Gewicht', `${(def.w * s.n).toFixed(1)} kg`);
    if (def.food) { const f = def.food; if (f.food) kv('Sättigung', `${f.food > 0 ? '+' : ''}${f.food}`); if (f.water) kv('Wasser', `${f.water > 0 ? '+' : ''}${f.water}`); if (f.hp) kv('Leben', `${f.hp > 0 ? '+' : ''}${f.hp}`); if (f.torpor) kv('Betäubung', `${f.torpor > 0 ? '+' : ''}${f.torpor}`); }
    if (def.drink) kv('Wasser', `+${def.drink}`);
    if (def.spoil && s.age != null) kv('Verdirbt in', fmtTime(def.spoil - s.age));
    if (def.tool?.dmg && def.tool.kind !== 'gun' && def.tool.kind !== 'bow' && def.tool.kind !== 'crossbow') kv('Schaden', Math.round(def.tool.dmg * p.meleeMul));
    if (def.tool?.mag) kv('Magazin', `${s.mag || 0} / ${def.tool.mag}`);
    if (def.armor) { kv('Rüstung', def.armor.def); if (def.armor.cold) kv('Kälteschutz', def.armor.cold.toFixed(0)); if (def.armor.heat) kv('Hitzeschutz', def.armor.heat.toFixed(0)); }
    if (s.dur != null && (def.tool || def.armor)) kv('Haltbarkeit', `${Math.round(Math.max(0, s.dur))} / ${def.tool?.dur ?? def.armor?.dur}`);
    if (def.ammo) kv('Treffer', `${def.ammo.dmg} Schaden${def.ammo.ko ? ` · ${def.ammo.ko} Betäubung` : ''}`);
    if (def.saddle) panel.appendChild(h('div', { class: 'ds' }, 'Öffne ein gezähmtes Tier dieser Art und lege ihm den Sattel an.'));
    const acts = h('div', { class: 'acts' });
    const btn = (t, f, cls = '') => { const b = h('button', { class: 'pbtn small ' + cls }, t); tap(b, () => { f(); this.render(true); }); acts.appendChild(b); };
    if (fromEquip) btn('Ausziehen', () => { g.unequip(fromEquip); this.sel = null; });
    else {
      if (def.food || def.drink) btn(def.drink ? 'Trinken' : 'Essen', () => { g.eat(s.id); if (!p.inv.slots[this.sel]) this.sel = null; }, 'gold');
      if (def.armor) btn('Anziehen', () => { g.equip(this.sel); this.sel = null; }, 'gold');
      if (def.build) btn('Bauen', () => { let hk = p.hotbar.indexOf(s.id); if (hk < 0) { hk = p.hotbar.indexOf(null); if (hk < 0) hk = 7; p.hotbar[hk] = s.id; } this.ui.closeAll(); g.selectSlot(hk); }, 'gold');
      if (def.tool) btn(p.active >= 0 && p.hotbar[p.active] === s.id ? 'Weglegen' : 'In die Hand', () => { let hk = p.hotbar.indexOf(s.id); if (hk < 0) { hk = p.hotbar.indexOf(null); if (hk < 0) hk = 7; p.hotbar[hk] = s.id; } g.selectSlot(hk); });
      if (s.n > 1) btn('Teilen', () => { const half = Math.floor(s.n / 2); const free = p.inv.slots.indexOf(null); if (free < 0) return g.msg('Kein Platz.'); s.n -= half; p.inv.slots[free] = { ...s, n: half }; p.inv.changed(); });
      btn('Ablegen', () => {
        const x = g.ppos.x - Math.sin(g.ctrl.yaw) * 1.2, z = g.ppos.z - Math.cos(g.ctrl.yaw) * 1.2;
        const st = p.inv.takeSlot(this.sel);
        if (st) { g.dropItem(st.id, st.n, x, z, st); if (p.hotbar[p.active] === st.id && p.inv.count(st.id) <= 0) { p.active = -1; g.refreshHeld(); } }
        this.sel = null;
      }, 'flat');
    }
    panel.appendChild(acts);
    if (!fromEquip && (def.tool || def.food || def.build || def.drink)) panel.appendChild(this.hotbarEditor(s.id));
    return panel;
  }

  hotbarEditor(id) {
    const g = this.game, p = g.player;
    const box = h('div', { style: { marginTop: '4px' } }, h('div', { class: 'sub', style: { marginBottom: '4px' } }, id ? 'In die Schnellleiste legen:' : 'Schnellleiste (antippen zum Leeren):'));
    const row = h('div', { class: 'row', style: { gap: '4px', flexWrap: 'nowrap' } });
    for (let i = 0; i < 8; i++) {
      const cur = p.hotbar[i];
      const el = slotEl(g, cur ? { id: cur, n: p.inv.count(cur) } : null, { sel: cur && cur === id });
      el.style.flex = '1'; el.style.minWidth = '0';
      el.appendChild(h('span', { class: 'hk' }, String(i + 1)));
      tap(el, () => {
        if (id) { const old = p.hotbar.indexOf(id); if (old >= 0) p.hotbar[old] = null; p.hotbar[i] = cur === id ? null : id; }
        else p.hotbar[i] = null;
        if (p.active === i) { p.active = -1; g.refreshHeld(); }
        this.render(true);
      });
      row.appendChild(el);
    }
    box.appendChild(row);
    return box;
  }

  // ------------------------------------------------------------------ Herstellen
  herstellen(pg) {
    const g = this.game, p = g.player;
    const left = h('div', { class: 'col', style: { flex: 1 } });
    const cats = h('div', { class: 'cats' });
    for (const [id, name] of CRAFT_CATS) { const b = h('button', { class: 'cat' + (this.craftCat === id ? ' on' : '') }, name); tap(b, () => { this.craftCat = id; this.render(); }); cats.appendChild(b); }
    left.appendChild(cats);
    const near = g.nearStations();
    const ids = Object.keys(ITEMS).filter((id) => {
      const d = ITEMS[id];
      if (!d.recipe || !p.knowsItem(id, ITEM_BP)) return false;
      if (this.craftCat === 'alle') return true;
      if (this.craftCat === 'stationen') return !!d.recipe.station;
      return d.cat === this.craftCat;
    });
    // erst Herstellbare, dann der Rest
    ids.sort((a, b) => (g.recipeState(b).ok - g.recipeState(a).ok));
    const grid = h('div', { class: 'grid' });
    for (const id of ids) {
      const st = g.recipeState(id);
      const el = slotEl(g, { id, n: ITEMS[id].recipe.out || 1 }, { sel: this.craftSel === id, cls: st.ok ? '' : 'miss' });
      if (!(ITEMS[id].recipe.out > 1)) el.querySelector('.n')?.remove();
      tap(el, () => { this.craftSel = id; this.render(true); });
      grid.appendChild(el);
    }
    if (!ids.length) grid.appendChild(h('div', { class: 'sub', style: { gridColumn: '1/-1', padding: '10px' } }, 'Noch nichts in dieser Gruppe. Neue Baupläne lernst du mit Wissenspunkten.'));
    left.appendChild(h('div', { class: 'scroll', style: { flex: 1 } }, grid));
    this.queueEl = h('div', { class: 'queue' });
    left.appendChild(this.queueEl);
    this.updateQueue(true);
    if (near.size) left.appendChild(h('div', { class: 'sub', style: { paddingTop: '4px', fontSize: '12px' } }, 'In der Nähe: ' + [...near].map((s) => STATION_NAMES[s]).join(', ')));
    pg.appendChild(left);
    // Details
    const panel = h('div', { class: 'detail' });
    const id = this.craftSel && ids.includes(this.craftSel) ? this.craftSel : ids.find((i) => g.recipeState(i).ok) || ids[0];
    if (id) {
      this.craftSel = id;
      const def = ITEMS[id], r = def.recipe, st = g.recipeState(id);
      panel.appendChild(h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, h('div', { class: 'slot', style: { width: '58px', flex: 'none' } }, itemIcon(g, id, def)), h('div', {}, h('h3', {}, def.name + (r.out > 1 ? ` ×${r.out}` : '')), h('small', { class: 'sub' }, `${r.time.toFixed(0)} s` + (r.station ? ` · ${STATION_NAMES[r.station]}` : '')))));
      if (def.desc) panel.appendChild(h('div', { class: 'ds' }, def.desc));
      for (const [k, v] of Object.entries(r.in)) {
        const have = p.inv.count(k);
        panel.appendChild(h('div', { class: 'need' + (have < v ? ' miss' : '') }, itemIcon(g, k, ITEMS[k]), ITEMS[k]?.name || k, h('b', {}, `${have} / ${v}`)));
      }
      if (!st.ok) panel.appendChild(h('div', { class: 'ds', style: { color: '#9a3a2a' } }, st.why));
      const max = g.maxCraftable(id);
      const acts = h('div', { class: 'acts' });
      for (const [t, n] of [['1×', 1], ['5×', 5], [`Alle (${max})`, Math.min(max, 100)]]) {
        const b = h('button', { class: 'pbtn small ' + (n === 1 ? 'gold' : '') }, t);
        if (!st.ok || n > max || n <= 0) b.disabled = true;
        tap(b, () => { g.craft(id, n); this.render(true); });
        acts.appendChild(b);
      }
      panel.appendChild(acts);
    }
    pg.appendChild(panel);
  }
  updateQueue(force) {
    const g = this.game, q = g.craftQueue;
    if (!this.queueEl) return;
    const key = q.map((x) => x.id).join();
    if (force || key !== this._qkey) {
      this._qkey = key;
      clear(this.queueEl);
      if (q.length) this.queueEl.appendChild(h('span', { class: 'sub', style: { alignSelf: 'center', marginRight: '4px' } }, 'In Arbeit:'));
      q.slice(0, 10).forEach((it, i) => {
        const el = slotEl(g, { id: it.id, n: it.out });
        el.appendChild(h('span', { class: 'pr' }, h('i', {})));
        tap(el, () => { g.cancelCraft(i); this.render(true); });
        this.queueEl.appendChild(el);
      });
      if (q.length > 10) this.queueEl.appendChild(h('span', { class: 'sub' }, `+${q.length - 10}`));
    }
    const first = this.queueEl.querySelector('.pr i');
    if (first && q[0]) first.style.width = (100 * q[0].t / q[0].time).toFixed(0) + '%';
  }

  // ------------------------------------------------------------------ Baupläne
  bauplaene(pg) {
    const g = this.game, p = g.player;
    const col = h('div', { class: 'col', style: { flex: 1 } });
    col.appendChild(h('div', { class: 'row sb', style: { padding: '0 4px 8px' } }, h('h2', {}, 'Baupläne'), h('span', { class: 'kp' }, `Wissenspunkte: ${p.kp} · Stufe ${p.level}`)));
    const list = h('div', { class: 'scroll', style: { flex: 1, paddingRight: '4px' } });
    const bps = [...BLUEPRINTS].sort((a, b) => (p.known.has(a.id) - p.known.has(b.id)) || a.lvl - b.lvl);
    for (const bp of bps) {
      const known = p.known.has(bp.id), can = p.canLearn(bp);
      const ics = h('div', { class: 'ics' });
      for (const id of bp.items.slice(0, 4)) ics.appendChild(itemIcon(g, id, ITEMS[id]));
      const row = h('div', { class: 'bp' + (known ? ' known' : can ? ' can' : '') }, ics,
        h('div', { class: 't' }, h('b', {}, bp.name), h('small', {}, bp.items.map((i) => ITEMS[i]?.name).join(', '))),
        h('span', { class: 'lv' }, known ? '✓ gelernt' : `Stufe ${bp.lvl}`));
      if (!known) {
        const b = h('button', { class: 'pbtn small ' + (can ? 'gold' : '') }, `${bp.kp} WP`);
        if (!can) b.disabled = true;
        tap(b, () => { if (p.learn(bp)) { g.sound.play('lernen'); g.msg(`Gelernt: ${bp.name}`); this.render(true); } });
        row.appendChild(b);
      }
      list.appendChild(row);
    }
    col.appendChild(list);
    pg.appendChild(col);
  }

  // ------------------------------------------------------------------ Werte
  werte(pg) {
    const g = this.game, p = g.player;
    const left = h('div', { class: 'col scroll', style: { flex: 1.2, paddingRight: '6px' } });
    const xpPrev = p.level > 1 ? Math.round(30 * Math.pow(p.level - 1, 1.75)) : 0;
    left.appendChild(h('div', { class: 'row sb', style: { padding: '0 4px 6px' } }, h('h2', {}, `${p.name} · Stufe ${p.level}`), h('span', { class: 'kp' }, p.points ? `${p.points} Punkte frei` : '')));
    left.appendChild(h('div', { class: 'kvline', style: { padding: '0 4px 8px' } }, h('span', {}, 'Erfahrung'), h('div', { class: 'pbar' }, h('i', { style: { width: (100 * (p.xp - xpPrev) / Math.max(1, p.xpNext() - xpPrev)).toFixed(0) + '%', background: '#a8823a' } })), h('b', {}, `${Math.floor(p.xp)} / ${p.xpNext()}`)));
    const icons = { hp: 'heart', stamina: 'bolt', oxygen: 'lungs', food: 'food', water: 'drop', weight: 'weight', melee: 'fist', speed: 'sprint', fortitude: 'temp' };
    for (const [k, info] of Object.entries(STAT_INFO)) {
      let v;
      if (k === 'melee' || k === 'speed') v = `${p.max(k)} %`;
      else if (k === 'fortitude') v = `${p.max(k)}`;
      else if (k === 'weight') v = `${p.weight().toFixed(0)} / ${p.max(k)}`;
      else v = `${Math.round(p[k] ?? p.max(k))} / ${p.max(k)}`;
      const add = h('button', { class: 'add' }, '+');
      if (p.points <= 0) add.disabled = true;
      tap(add, () => { if (p.spendPoint(k)) { g.sound.play('ui_tipp'); this.render(true); } });
      left.appendChild(h('div', { class: 'stat' }, icon(icons[k], 20), h('span', { class: 'nm' }, info.name), h('span', { class: 'v' }, v), h('span', { class: 'sub', style: { fontSize: '11px', minWidth: '28px' } }, p.lv[k] ? `+${p.lv[k]}` : ''), add));
    }
    pg.appendChild(left);
    const right = h('div', { class: 'detail' });
    const S = p.stats;
    right.append(h('h3', {}, 'Bilanz'));
    const kv = (k, v) => right.appendChild(h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v)));
    kv('Überlebte Tage', g.day);
    kv('Gezähmte Tiere', S.tames);
    kv('Erlegte Tiere', S.kills);
    kv('Hergestellt', S.crafted);
    kv('Tode', S.deaths);
    kv('Tagebuchseiten', `${p.notes.size} / ${NOTES.length}`);
    kv('Gefühlte Temperatur', `${Math.round(p.temp)} °C`);
    kv('Schwierigkeit', g.diff.name);
    const a = p.armor();
    kv('Rüstung', Math.round(a.def));
    pg.appendChild(right);
  }

  // ------------------------------------------------------------------ Tagebuch
  tagebuch(pg) {
    const g = this.game, p = g.player;
    const left = h('div', { class: 'col scroll notelist', style: { width: '230px', flex: 'none' } });
    left.appendChild(h('h3', { style: { padding: '2px 6px 6px' } }, 'Expedition 1912'));
    NOTES.forEach((n, i) => {
      const found = p.notes.has(i);
      const it = h('button', { class: 'it' + (found ? '' : ' miss') + (this.noteSel === i && found ? ' on' : ''), style: { width: '100%', textAlign: 'left' } }, found ? n.title : `Seite ${i + 1} · ${n.camp}?`);
      if (found) tap(it, () => { this.noteSel = i; this.render(true); });
      left.appendChild(it);
    });
    left.appendChild(h('h3', { style: { padding: '12px 6px 6px' } }, 'Ziele'));
    const goals = h('div', { class: 'goals', style: { padding: '0 6px' } });
    GOALS.forEach((G, i) => goals.appendChild(h('div', { class: 'g' + (i < g.goalIdx ? ' done' : i === g.goalIdx ? ' cur' : '') }, h('span', { class: 'box' }), G.text)));
    left.appendChild(goals);
    pg.appendChild(left);
    const right = h('div', { class: 'col scroll', style: { flex: 1 } });
    const n = NOTES[this.noteSel];
    if (n && p.notes.has(this.noteSel)) right.appendChild(noteEl(n));
    else right.appendChild(h('div', { class: 'note' }, h('h3', {}, 'Tagebuch'), h('p', {}, 'Auf der Insel liegen neun Seiten aus dem Tagebuch einer Expedition von 1912 verstreut – an alten Lagerplätzen. Jede Seite erzählt ein Stück davon, was mit ihnen geschah. Und was es mit dem Flimmern auf sich hat.')));
    pg.appendChild(right);
  }

  // ------------------------------------------------------------------ Karte
  karte(pg) {
    const col = h('div', { class: 'col', style: { flex: 1 } });
    this.mapView = new MapView(this.game);
    col.appendChild(this.mapView.el);
    pg.appendChild(col);
    requestAnimationFrame(() => this.mapView.draw());
  }
}

export function noteEl(n) {
  return h('div', { class: 'note' }, h('h3', {}, n.title), h('div', { class: 'au' }, n.author), ...n.text.split('\n').map((t) => h('p', {}, t)));
}
