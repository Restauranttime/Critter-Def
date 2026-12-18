// Gegenstands-Menü (lang auf ein Feld drücken): zeigt, was der Gegenstand ist, und bietet
// Teilen (Hälfte, 10, 1, eigene Menge), Umlagern in Kisten/Gepäck und Ablegen an.
import { h, itemIcon, tap } from './dom.js';
import { ITEMS } from '../game/items.js';

let current = null;
export function closeItemMenu() { if (current) { current.remove(); current = null; } }
export function itemMenuOpen() { return !!current; }

// rect: Lage des gedrückten Feldes (getBoundingClientRect)
// opts: { inv, index, dst, dstLabel, drop, onDone }  – oder für Ausrüstung: { item, unequip }
export function openItemMenu(ui, rect, opts) {
  closeItemMenu();
  const g = ui.game; if (!g) return;
  const p = g.player, inv = opts.inv, i = opts.index;
  const s0 = inv ? inv.slots[i] : opts.item;
  if (!s0) return;
  const id = s0.id, def = ITEMS[id] || { name: id };
  const stackable = (def.stack || 1) > 1;

  const back = h('div', { class: 'imenu-back' });
  back.addEventListener('pointerdown', (e) => { if (e.target === back) { e.preventDefault(); closeItemMenu(); } });
  const box = h('div', { class: 'imenu paper' });
  back.appendChild(box);
  current = back;
  (ui.root || document.body).appendChild(back);
  g.sound?.play?.('ui_tipp', { vol: 0.4 });

  // ---- Kopf: was ist das? ----
  const n0 = s0.n || 1;
  box.appendChild(h('div', { class: 'ihead' },
    h('div', { class: 'slot' }, itemIcon(g, id, def)),
    h('div', { class: 'col', style: { minWidth: 0 } },
      h('b', {}, def.name || id),
      h('small', { class: 'sub' }, [def.cat, n0 > 1 ? `${n0} Stück` : null, def.w ? `${(def.w * n0).toFixed(1)} kg` : null].filter(Boolean).join(' · ')))));
  if (def.desc) box.appendChild(h('div', { class: 'ds' }, def.desc));

  const done = () => { closeItemMenu(); opts.onDone?.(); };
  const fixHeld = () => { if (p.active >= 0 && p.inv.count(p.hotbar[p.active]) <= 0) { p.active = -1; g.refreshHeld(); } };
  // der Stapel kann sich inzwischen geändert haben (z. B. Feuer brät Fleisch) – dann lieber nichts tun
  const cur = () => { const s = inv?.slots[i]; return s && s.id === id ? s : null; };

  const split = (n) => {
    const s = cur(); if (!s || n <= 0 || n >= s.n) return done();
    const free = inv.slots.indexOf(null);
    if (free < 0) { g.msg('Kein freier Platz zum Teilen.'); return done(); }
    const part = inv.takeSlot(i, n);
    inv.slots[free] = part; inv.changed();
    g.sound?.play?.('ui_ablegen', { vol: 0.5 });
    done();
  };
  const move = (n) => {
    const s = cur(); if (!s || !opts.dst) return done();
    const part = inv.takeSlot(i, Math.min(n, s.n));
    const rest = opts.dst.addStack(part);
    if (rest) {
      const c = inv.slots[i];
      if (!c) inv.slots[i] = rest; else if (c.id === rest.id) c.n += rest.n; else inv.addStack(rest);
      inv.changed(); g.msg('Kein Platz mehr.');
    }
    if (inv === p.inv || opts.dst === p.inv) fixHeld();
    g.sound?.play?.('ui_ablegen', { vol: 0.5 });
    done();
  };
  const drop = (n) => {
    const s = cur(); if (!s) return done();
    const st = inv.takeSlot(i, Math.min(n, s.n));
    if (st) {
      const x = g.ppos.x - Math.sin(g.ctrl.yaw) * 1.2, z = g.ppos.z - Math.cos(g.ctrl.yaw) * 1.2;
      g.dropItem(st.id, st.n, x, z, st);
      fixHeld();
    }
    done();
  };

  const row = (label, ...btns) => box.appendChild(h('div', { class: 'irow' }, label ? h('span', { class: 'ilab' }, label) : null, ...btns.filter(Boolean)));
  const B = (text, fn, cls = '') => { const b = h('button', { class: 'pbtn small ' + cls }, text); tap(b, fn); return b; };

  if (!inv) {
    // Ausrüstung: nur ansehen / ausziehen
    if (opts.unequip) row(null, B('Ausziehen', () => { opts.unequip(); done(); }, 'gold'));
    row(null, B('Schließen', closeItemMenu, 'flat'));
    place(box, rect);
    return;
  }

  const n = n0, half = Math.floor(n / 2);
  if (opts.dst) {
    const to = opts.dstLabel || 'Umlagern:';
    row(to, B(n > 1 ? `Alle (${n})` : 'Umlagern', () => move(n), 'gold'), n > 1 ? B(`Hälfte (${n - half})`, () => move(n - half)) : null, n > 10 ? B('10', () => move(10)) : null, n > 1 ? B('1', () => move(1)) : null);
  }
  if (stackable && n > 1) {
    row('Teilen:', B(`Hälfte (${half})`, () => split(half), opts.dst ? '' : 'gold'), n > 10 ? B('10', () => split(10)) : null, B('1', () => split(1)));
  }
  if (stackable && n > 2) {
    // eigene Menge
    let amt = Math.max(1, half);
    const val = h('b', { class: 'ival' }, String(amt));
    const rng = h('input', { type: 'range', min: 1, max: n - 1, step: 1, value: amt, class: 'irange' });
    const set = (v) => { amt = Math.max(1, Math.min(n - 1, Math.round(v))); rng.value = amt; val.textContent = String(amt); for (const b of amtBtns) b.querySelector('i').textContent = String(amt); };
    rng.addEventListener('input', () => set(+rng.value));
    const step = (d) => { const b = h('button', { class: 'pbtn small flat istep' }, d < 0 ? '−' : '+'); tap(b, () => set(amt + d)); return b; };
    box.appendChild(h('div', { class: 'irow' }, h('span', { class: 'ilab' }, 'Menge:'), step(-1), rng, step(1), val));
    const AB = (text, fn, cls = '') => { const b = h('button', { class: 'pbtn small ' + cls }, text + ' ', h('i', {}, String(amt))); tap(b, () => fn(amt)); return b; };
    const amtBtns = [AB('Abteilen', split), opts.dst ? AB('Umlagern', move) : null, opts.drop ? AB('Ablegen', drop, 'flat') : null].filter(Boolean);
    row(null, ...amtBtns);
  }
  if (opts.drop) row(null, B(n > 1 ? `Alle ablegen (${n})` : 'Ablegen', () => drop(n), 'flat'), B('Schließen', closeItemMenu, 'flat'));
  else row(null, B('Schließen', closeItemMenu, 'flat'));
  place(box, rect);
}

// Menü neben das Feld setzen, ganz im Bild halten
function place(box, rect) {
  const vw = window.innerWidth, vh = window.visualViewport?.height || window.innerHeight;
  const bw = box.offsetWidth || 270, bh = box.offsetHeight || 200;
  let x = rect ? rect.right + 8 : (vw - bw) / 2;
  if (rect && x + bw > vw - 8) x = rect.left - bw - 8;
  if (x < 8) x = Math.max(8, Math.min(vw - bw - 8, (rect ? rect.left + rect.width / 2 : vw / 2) - bw / 2));
  let y = rect ? rect.top + rect.height / 2 - bh / 2 : (vh - bh) / 2;
  y = Math.max(8, Math.min(vh - bh - 8, y));
  box.style.left = x + 'px'; box.style.top = y + 'px';
}
