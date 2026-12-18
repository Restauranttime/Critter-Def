// Fenster: Behälter & Stationen, Tier, Zähmen, Bauteil, Bett, Tod, Tagebuchseite, Ende, Pause, Einstellungen.
import { h, icon, itemIcon, tap, press, clear } from './dom.js';
import { openItemMenu, closeItemMenu } from './itemmenu.js';
import { slotEl, noteEl, fmtTime } from './book.js';
import { ITEMS } from '../game/items.js';
import { STATION_NAMES } from '../game/building.js';
import { saveSettings, DEFAULT_SETTINGS, Saves } from '../game/save.js';
import { SPECIES } from '../game/species.js';

const win = (title, ...kids) => {
  const close = h('button', { class: 'closex' }, icon('close', 22));
  const box = h('div', { class: 'leather win' }, close, h('div', { class: 'paper' }, title ? h('h2', { style: { paddingRight: '40px' } }, title) : null, ...kids));
  box._close = close;
  return box;
};
const pbar = (f, col) => h('div', { class: 'pbar' }, h('i', { style: { width: (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%', background: col } }));
const kvbar = (label, f, col, txt) => h('div', { class: 'kvline' }, h('span', {}, label), pbar(f, col), h('b', {}, txt));
const seg = (opts, cur, fn) => { const s = h('div', { class: 'seg' }); for (const [v, t] of opts) { const b = h('button', { class: v === cur ? 'on' : '' }, t); tap(b, () => fn(v)); s.appendChild(b); } return s; };

// ======================================================================
// Behälter: Kisten, Beutel, Stationen, Tier-Inventar
// ======================================================================
export function containerScreen(ui, target) {
  const g = ui.game, p = g.player;
  const inv = target.inv;
  const piece = target.piece || null;
  const title = target.kind === 'beutel' ? 'Dein Beutel' : target.kind === 'kiste1912' ? 'Expeditionskiste (1912)' : target.sp ? `${target.name} – Gepäck` : (ITEMS[target.id]?.name || 'Kiste');
  const box = h('div', { class: 'leather win wide', style: { height: 'min(560px,100%)' } });
  const close = h('button', { class: 'closex' }, icon('close', 22));
  tap(close, () => ui.closeAll());
  const paper = h('div', { class: 'paper', style: { flex: 1, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 } });
  box.append(close, paper);
  let key = '';
  const render = () => {
    key = p.inv.version + '|' + inv.version + '|' + (target.lit ? 1 : 0);
    const st0 = paper.querySelectorAll('.scroll');
    const sc = [...st0].map((e) => e.scrollTop);
    clear(paper);
    // Kopf mit Stationssteuerung
    const head = h('div', { class: 'row sb', style: { paddingRight: '40px' } }, h('h2', {}, title));
    if (piece === 'lagerfeuer' || piece === 'schmelzofen' || piece === 'kochtopf') {
      const b = h('button', { class: 'pbtn small ' + (target.lit ? 'red' : 'gold') }, target.lit ? 'Löschen' : 'Anzünden');
      tap(b, () => { const r = g.building.ignite(target); if (r === null) g.msg('Kein Brennstoff (Holz, Holzkohle oder Stroh) drin.'); else g.sound.play(r ? 'feuer_an' : 'feuer_aus', { pos: target }); render(); });
      head.appendChild(b);
    }
    paper.appendChild(head);
    const info = stationInfo(target);
    if (info) paper.appendChild(h('div', { class: 'sub' }, info));
    // zwei Spalten
    const mk = (src, dst, label, all) => {
      const col = h('div', { class: 'col' });
      col.appendChild(h('div', { class: 'ctitle' }, h('span', {}, label, h('small', { class: 'sub', style: { marginLeft: '6px', fontWeight: 400 } }, `${src.slots.filter(Boolean).length}/${src.size}`)), h('button', { class: 'pbtn flat small', onclick: () => { src.moveAllTo(dst); if (src === p.inv) g.refreshHeld(); render(); } }, all)));
      const grid = h('div', { class: 'grid' });
      src.slots.forEach((s, i) => {
        const el = slotEl(g, s);
        if (s) press(el, () => {
          const st = src.takeSlot(i);
          const rest = dst.addStack(st);
          if (rest) { src.slots[i] = rest; src.changed(); g.msg('Kein Platz mehr.'); }
          g.sound.play('ui_ablegen', { vol: 0.5 });
          if (src === p.inv && p.active >= 0 && p.inv.count(p.hotbar[p.active]) <= 0) { p.active = -1; g.refreshHeld(); }
          render();
        }, () => openItemMenu(ui, el.getBoundingClientRect(), { inv: src, index: i, dst, dstLabel: src === p.inv ? 'Hineinlegen:' : 'Nehmen:', onDone: render }));
        grid.appendChild(el);
      });
      col.appendChild(h('div', { class: 'scroll', style: { flex: 1 } }, grid));
      return col;
    };
    paper.appendChild(h('div', { class: 'split' }, mk(p.inv, inv, 'Du', 'Alles ablegen'), mk(inv, p.inv, target.sp ? target.name : 'Inhalt', 'Alles nehmen')));
    paper.appendChild(h('div', { class: 'sub', style: { fontSize: '11.5px', textAlign: 'center' } }, 'Antippen: ganzen Stapel umlagern · Lang drücken: Menge wählen, teilen'));
    paper.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = sc[i] || 0; });
  };
  render();
  box._tick = () => {
    if (p.inv.version + '|' + inv.version + '|' + (target.lit ? 1 : 0) !== key) render();
    const d = target.x != null ? Math.hypot(target.x - g.ppos.x, target.z - g.ppos.z) : 0;
    if (d > 7 && !target.sp) ui.closeAll();
    if (target.sp && Math.hypot(target.x - g.ppos.x, target.z - g.ppos.z) > 12) ui.closeAll();
    // leerer Beutel verschwindet
    if ((target.kind === 'beutel' || target.kind === 'item') && !inv.slots.some(Boolean)) { g.removeDrop(target); ui.closeAll(); }
  };
  return box;
}

function stationInfo(s) {
  switch (s.piece) {
    case 'lagerfeuer': return `${s.lit ? 'Brennt' : 'Aus'}. Leg Holz, Holzkohle oder Stroh hinein und rohes Fleisch oder Fisch zum Braten. Aus Holz entsteht nebenbei Holzkohle.`;
    case 'schmelzofen': return `${s.lit ? 'Heizt' : 'Kalt'}. Braucht Holz oder Holzkohle. Je 2 Metallerz werden zu 1 Metallbarren.`;
    case 'kochtopf': return `${s.lit ? 'Kocht' : 'Kalt'}. Braucht Brennstoff. Brennend kannst du im Feldbuch Zähmfutter kochen, wenn du daneben stehst.`;
    case 'futtertrog': return 'Gezähmte Tiere in der Nähe fressen von hier: Beeren für Pflanzenfresser, Fleisch für Fleischfresser.';
    case 'beet': return 'Leg Beeren hinein (Wald-, Schlaf- oder Wachbeeren). Sie wachsen langsam nach.';
    case 'kiste_klein': case 'kiste_gross': return 'Was hier liegt, verdirbt langsamer.';
    default: return s.kind === 'beutel' ? 'Alles, was du beim Tod bei dir hattest.' : s.kind === 'kiste1912' ? 'Die Expedition hat hier etwas zurückgelassen.' : '';
  }
}

// ======================================================================
// Gezähmtes Tier
// ======================================================================
export function creatureScreen(ui, c) {
  const g = ui.game, p = g.player;
  const box = h('div', { class: 'leather win wide', style: { height: 'min(560px,100%)' } });
  const close = h('button', { class: 'closex' }, icon('close', 22));
  tap(close, () => ui.closeAll());
  const paper = h('div', { class: 'paper', style: { flex: 1, padding: '12px 16px', display: 'flex', flexDirection: 'row', gap: '14px', minHeight: 0 } });
  box.append(close, paper);
  let key = '';
  const render = () => {
    key = [c.level, c.points, c.mode, c.stance, c.saddle, p.inv.version, c.inv?.version].join('|');
    clear(paper);
    const S = c.S;
    const left = h('div', { class: 'col scroll', style: { flex: 1.1, gap: '7px', paddingRight: '4px' } });
    const name = h('input', { class: 'txt', value: c.name, maxlength: 18, style: { fontWeight: 700, fontSize: '18px' } });
    name.addEventListener('change', () => { c.name = name.value.trim() || S.short; });
    left.append(name, h('div', { class: 'sub' }, `${S.name} · Stufe ${c.level}${c.points ? ` · ${c.points} Punkte frei` : ''}`));
    const st = (k, label, cur, max, col) => {
      const add = h('button', { class: 'add', style: { width: '26px', height: '26px', borderRadius: '50%', background: 'linear-gradient(#e2c26e,#b18a36)', color: '#2a1c0f', fontWeight: 700, flex: 'none' } }, '+');
      if (c.points <= 0 || !k) add.style.visibility = 'hidden';
      tap(add, () => { g.creatures.spendTamePoint(c, k); render(); });
      return h('div', { class: 'kvline' }, h('span', {}, label), pbar(cur / max, col), h('b', {}, `${Math.round(cur)} / ${Math.round(max)}`), add);
    };
    left.append(
      st('hp', 'Leben', c.hp, c.hpMax, '#c8503a'),
      st('stamina', 'Ausdauer', c.stamina, c.staminaMax, '#c8a43a'),
      st('food', 'Hunger', c.food, c.foodMax, '#c88a3a'),
      st('weight', 'Tragkraft', c.inv?.weight() || 0, c.weightMax, '#7a6a4a'),
      st('melee', 'Kraft', c.dmg, c.dmg, '#8a5a3a'),
      st('speed', 'Tempo', c.speedMul * 100, c.speedMul * 100, '#5a7a8a'));
    const need = 40 * Math.pow(c.level, 1.4) * (1 + (c.lvlGained || 0) * 0.05);
    left.append(h('div', { class: 'kvline' }, h('span', {}, 'Erfahrung'), pbar(c.xp / need, '#a8823a'), h('b', {}, `${Math.floor(c.xp)} / ${Math.round(need)}`), h('span', { style: { width: '26px' } })));
    left.append(h('div', { class: 'sub', style: { marginTop: '4px' } }, S.desc || ''));
    paper.appendChild(left);
    const right = h('div', { class: 'col', style: { flex: 1, gap: '9px' } });
    right.append(h('h3', {}, 'Befehle'),
      h('div', { class: 'row' }, seg([['folgen', 'Folgen'], ['bleiben', 'Bleiben']], c.mode, (v) => { c.mode = v; c.state = v === 'bleiben' ? 'stay' : 'follow'; if (v === 'bleiben') c.anchor = { x: c.x, z: c.z }; render(); })),
      h('div', { class: 'row' }, seg([['aggressiv', 'Aggressiv'], ['neutral', 'Neutral'], ['passiv', 'Passiv']], c.stance, (v) => { c.stance = v; render(); })),
      h('div', { class: 'sub', style: { fontSize: '12px' } }, c.stance === 'aggressiv' ? 'Greift alles in der Nähe an.' : c.stance === 'neutral' ? 'Wehrt sich und schützt dich.' : 'Kämpft nie, auch nicht, wenn es angegriffen wird.'));
    const saddleId = 'sattel_' + c.sp;
    const acts = h('div', { class: 'row', style: { marginTop: '4px' } });
    if (ITEMS[saddleId]) {
      if (c.saddle) {
        const ride = h('button', { class: 'pbtn gold' }, icon('saddle', 18), 'Reiten');
        tap(ride, () => { ui.closeAll(); g.mount(c); });
        const off = h('button', { class: 'pbtn small flat' }, 'Sattel abnehmen');
        tap(off, () => { if (p.inv.add(saddleId, 1) === 0) { c.saddle = false; c.visual?.setSaddle?.(false); render(); } });
        acts.append(ride, off);
      } else if (p.inv.count(saddleId) > 0) {
        const on = h('button', { class: 'pbtn gold' }, icon('saddle', 18), 'Sattel anlegen');
        tap(on, () => { p.inv.remove(saddleId, 1); c.saddle = true; c.visual?.setSaddle?.(true); g.sound.play('sattel'); render(); });
        acts.append(on);
      } else acts.append(h('span', { class: 'sub' }, `Zum Reiten brauchst du einen ${ITEMS[saddleId].name}.`));
    } else acts.append(h('span', { class: 'sub' }, S.ride ? '' : 'Dieses Tier kann man nicht reiten.'));
    right.append(acts);
    const invBtn = h('button', { class: 'pbtn' }, icon('bag', 18), `Gepäck (${(c.inv?.slots.filter(Boolean).length) || 0})`);
    tap(invBtn, () => ui.openContainer(c));
    right.append(h('div', { class: 'row' }, invBtn));
    right.append(h('div', { class: 'sub', style: { fontSize: '12px' } }, `Frisst ${S.diet === 'fleisch' ? 'Fleisch' : S.diet === 'fisch' ? 'Fisch' : 'Beeren'} aus seinem Gepäck oder aus einem Futtertrog in der Nähe.`));
    const rel = h('button', { class: 'pbtn small red', style: { marginTop: 'auto', alignSelf: 'flex-start' } }, 'Freilassen');
    tap(rel, () => ui.confirm(`${c.name} wirklich freilassen? Es wird wieder wild.`, () => { c.tamed = false; c.owner = null; c.saddle = false; c.state = 'wander'; c.stance = 'neutral'; ui.closeAll(); }));
    right.append(rel);
    paper.appendChild(right);
  };
  render();
  box._tick = () => {
    if ([c.level, c.points, c.mode, c.stance, c.saddle, p.inv.version, c.inv?.version].join('|') !== key) render();
    if (c.dead || !c.tamed) ui.closeAll();
  };
  return box;
}

// ======================================================================
// Zähmen (betäubtes Tier)
// ======================================================================
export function tameScreen(ui, c) {
  const g = ui.game, p = g.player;
  const S = c.S;
  const box = h('div', { class: 'leather win wide', style: { height: 'min(540px,100%)' } });
  const close = h('button', { class: 'closex' }, icon('close', 22));
  tap(close, () => ui.closeAll());
  const paper = h('div', { class: 'paper', style: { flex: 1, padding: '12px 16px', display: 'flex', flexDirection: 'row', gap: '14px', minHeight: 0 } });
  box.append(close, paper);
  const left = h('div', { class: 'col', style: { flex: 1, gap: '8px' } });
  const right = h('div', { class: 'col scroll', style: { flex: 1.1, gap: '6px', paddingRight: '4px' } });
  paper.append(left, right);
  const bars = h('div', { class: 'col', style: { gap: '7px' } });
  const est = h('div', { class: 'sub' });
  const tinv = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(46px,1fr))' } });
  left.append(h('h2', {}, `${S.name}`), h('div', { class: 'sub' }, `Stufe ${c.level} · betäubt`), bars, est, h('div', { class: 'ctitle', style: { marginTop: '6px' } }, 'Futter des Tieres'), h('div', { class: 'scroll', style: { flex: 1 } }, tinv));
  let key = '';
  const renderFoods = () => {
    clear(right);
    right.appendChild(h('h3', {}, 'Füttern'));
    const foods = [...(S.tame?.foods || [])].sort((a, b) => g.creatures.foodValue(c, b) - g.creatures.foodValue(c, a));
    foods.forEach((id, i) => {
      const n = p.inv.count(id);
      const row = h('div', { class: 'food' }, itemIcon(g, id, ITEMS[id]), h('div', { class: 't' }, ITEMS[id].name, h('small', {}, `${i === 0 ? 'Lieblingsfutter · ' : ''}du hast ${n}`)));
      for (const [t, k] of [['+1', 1], ['+10', 10], ['Alle', 9999]]) {
        const b = h('button', { class: 'pbtn small' + (k === 9999 ? ' gold' : '') }, t);
        if (n <= 0) b.disabled = true;
        tap(b, () => { g.giveTameFood(c, id, Math.min(k, n)); renderFoods(); });
        row.appendChild(b);
      }
      right.appendChild(row);
    });
    right.appendChild(h('h3', { style: { marginTop: '8px' } }, 'Im Schlaf halten'));
    for (const id of ['schlafbeere', 'betaeubungstrank']) {
      const n = p.inv.count(id);
      const row = h('div', { class: 'food' }, itemIcon(g, id, ITEMS[id]), h('div', { class: 't' }, ITEMS[id].name, h('small', {}, `du hast ${n}`)));
      for (const k of [1, 5]) {
        const b = h('button', { class: 'pbtn small' }, `Geben ×${k}`);
        if (n <= 0) b.disabled = true;
        tap(b, () => { for (let i = 0; i < k; i++) if (!g.giveNarcotic(c, id)) break; renderFoods(); });
        row.appendChild(b);
      }
      right.appendChild(row);
    }
    right.appendChild(h('div', { class: 'sub', style: { fontSize: '12px', marginTop: '4px' } }, 'Ein betäubtes Tier frisst alle paar Sekunden aus seinem Futter. Wenn die Betäubung nachlässt, wacht es auf – dann gibt es nur noch die Hälfte des Fortschritts. Wer es weiter schlägt, verringert die Wirksamkeit.'));
  };
  const renderLive = () => {
    const T = c.tame || { progress: 0, eff: 1, inv: null };
    clear(bars);
    const torTime = c.torpor / Math.max(0.001, c.torporMax * 0.011);
    bars.append(
      kvbar('Zähmung', T.progress, '#5d8a3a', `${Math.floor(T.progress * 100)} %`),
      kvbar('Betäubung', c.torpor / c.torporMax, '#8a64c6', fmtTime(torTime)),
      kvbar('Wirksamkeit', T.eff, '#c8a14a', `${Math.round(T.eff * 100)} %`),
      kvbar('Leben', c.hp / c.hpMax, '#c8503a', `${Math.round(c.hp)}`));
    // Schätzung
    let best = 0, bestId = null;
    if (T.inv) for (const s of T.inv.slots) if (s) { const v = g.creatures.foodValue(c, s.id); if (v > best) { best = v; bestId = s.id; } }
    const foods = S.tame?.foods || [];
    const fav = foods.reduce((a, id) => Math.max(a, g.creatures.foodValue(c, id)), 0) || 1;
    const left = Math.ceil((1 - T.progress) * g.creatures.tameNeed(c) / (best || fav));
    est.textContent = T.inv && T.inv.slots.some(Boolean)
      ? `Noch etwa ${left} × ${ITEMS[bestId]?.name}. Dauer ca. ${fmtTime(left * 3.2)}.${left * 3.2 > torTime ? ' Achtung: Es wacht vorher auf – gib Schlafbeeren!' : ''}`
      : `Gib ihm Futter. Es braucht etwa ${left} × ${ITEMS[foods[0]]?.name || 'Futter'}.`;
    const k = (T.inv?.version || 0) + '|' + p.inv.version;
    if (k !== key) {
      key = k;
      clear(tinv);
      if (T.inv) T.inv.slots.forEach((s, i) => { if (!s) return; const el = slotEl(g, s); tap(el, () => { const st = T.inv.takeSlot(i); const r = p.inv.addStack(st); if (r) T.inv.slots[i] = r; renderLive(); renderFoods(); }); tinv.appendChild(el); });
      if (!T.inv || !T.inv.slots.some(Boolean)) tinv.appendChild(h('div', { class: 'sub', style: { gridColumn: '1/-1' } }, 'Noch leer.'));
      renderFoods();
    }
  };
  renderLive();
  box._tick = () => {
    if (g.frame % 10 === 0) renderLive();
    if (c.tamed) { ui.closeAll(); return; }
    if (c.dead || c.state !== 'ko') { ui.closeAll(); }
  };
  return box;
}

// ======================================================================
// Bauteil (Abreißen/Aufheben), Bett
// ======================================================================
export function pieceScreen(ui, s) {
  const g = ui.game;
  const def = ITEMS[s.id];
  const furn = def.cat === 'Einrichtung';
  const body = h('div', { class: 'col', style: { gap: '8px' } },
    kvbar('Zustand', s.hp / s.hpMax, '#5d8a3a', `${Math.round(s.hp)} / ${s.hpMax}`),
    def.desc ? h('div', { class: 'sub' }, def.desc) : null);
  const acts = h('div', { class: 'row' });
  if (furn) { const b = h('button', { class: 'pbtn gold' }, 'Aufheben'); tap(b, () => { g.pickUpStructure(s); ui.closeAll(); }); acts.appendChild(b); }
  const d = h('button', { class: 'pbtn red' }, icon('hammer', 16), 'Abreißen');
  tap(d, () => ui.confirm(`${def.name} abreißen? Du bekommst etwa die Hälfte des Materials zurück.`, () => { g.demolish(s); ui.closeAll(); }));
  acts.appendChild(d);
  if (STATION_NAMES[s.piece] && s.inv) { const o = h('button', { class: 'pbtn' }, 'Öffnen'); tap(o, () => ui.openContainer(s)); acts.prepend(o); }
  body.appendChild(acts);
  const w = win(def.name, body);
  tap(w._close, () => ui.closeAll());
  return w;
}

export function bedScreen(ui, s) {
  const g = ui.game;
  const isBag = s.piece === 'schlafsack';
  const body = h('div', { class: 'col', style: { gap: '8px' } },
    h('div', { class: 'sub' }, isBag ? 'Nach dem Tod kannst du hier einmal aufwachen. Danach ist der Schlafsack verbraucht.' : 'Nach dem Tod kannst du hier aufwachen. Schlafen geht ab dem Abend – dann vergeht die Nacht schneller.'));
  const acts = h('div', { class: 'row' });
  const sl = h('button', { class: 'pbtn gold' }, icon('moon', 16), 'Schlafen');
  tap(sl, () => { if (g.sleep()) ui.closeAll(); });
  const up = h('button', { class: 'pbtn' }, 'Aufheben');
  tap(up, () => { g.pickUpStructure(s); ui.closeAll(); });
  acts.append(sl, up);
  body.appendChild(acts);
  const w = win(ITEMS[s.id].name, body);
  tap(w._close, () => ui.closeAll());
  return w;
}

export function confirmScreen(ui, text, yes) {
  const acts = h('div', { class: 'row', style: { justifyContent: 'flex-end' } });
  const no = h('button', { class: 'pbtn flat' }, 'Abbrechen');
  const ok = h('button', { class: 'pbtn red' }, 'Ja');
  acts.append(no, ok);
  const w = win(null, h('div', { style: { font: '16px/1.45 var(--serif)', paddingRight: '30px' } }, text), acts);
  w.style.width = 'min(420px,100%)';
  tap(no, () => ui.popModal());
  tap(w._close, () => ui.popModal());
  tap(ok, () => { ui.popModal(); yes(); });
  return w;
}

// ======================================================================
// Tod
// ======================================================================
export function deathScreen(ui) {
  const g = ui.game;
  const el = h('div', { class: 'death' });
  const box = h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', maxHeight: '100%', padding: '14px' } });
  box.append(h('h1', { class: 'ts' }, 'Gestorben'), h('div', { class: 'sub2 ts' }, g.deathBag ? 'Deine Sachen liegen in einem Beutel. Er ist auf der Karte und im Kompass markiert.' : 'Wo möchtest du aufwachen?'));
  const opts = h('div', { class: 'opts scroll', style: { maxHeight: '60vh' } });
  const bag = g.deathBag;
  for (const o of g.respawnOptions()) {
    const d = bag ? Math.hypot(o.x - bag.x, o.z - bag.z) : null;
    const b = h('button', { class: 'o ts' }, h('b', {}, (o.type === 'strand' ? '⛱ ' : '▣ ') + o.name), h('small', {}, d != null ? `${(d / 1000).toFixed(1)} km bis zum Beutel` : o.type === 'strand' ? 'Zufälliger Strand' : 'Dein Lager'));
    tap(b, () => { g.respawn(o); ui.closeAll(); ui.hud.goal(g.currentGoal()); });
    opts.appendChild(b);
  }
  box.appendChild(opts);
  el.appendChild(box);
  el._full = true;
  return el;
}

// ======================================================================
// Tagebuchseite, Ende
// ======================================================================
export function noteScreen(ui, n) {
  const box = h('div', { class: 'leather win', style: { width: 'min(640px,100%)' } });
  const close = h('button', { class: 'closex' }, icon('close', 22));
  tap(close, () => ui.closeAll());
  const paper = h('div', { class: 'paper scroll', style: { maxHeight: 'calc(100vh - 60px)' } }, noteEl(n));
  box.append(close, paper);
  return box;
}

export function endingScreen(ui, E) {
  const g = ui.game;
  const el = h('div', { class: 'ending' });
  const bx = h('div', { class: 'box ts' }, h('h1', {}, E.title), h('p', {}, E.text));
  const go = h('button', { class: 'pbtn gold', style: { marginTop: '12px' } }, 'Durch den Riss gehen');
  const stay = h('button', { class: 'pbtn', style: { marginTop: '12px', marginLeft: '10px' } }, 'Noch bleiben');
  tap(stay, () => ui.closeAll());
  tap(go, () => {
    clear(bx);
    const S = g.player.stats;
    bx.append(h('h1', {}, 'Ende'), h('p', {}, E.after || 'Du bist zurück. Die Insel liegt jenseits der Zeit, und vielleicht wartet sie noch immer – mit allem, was du dort aufgebaut hast.'),
      h('p', { style: { fontSize: '14px', opacity: 0.8 } }, `${g.day} Tage · ${S.tames} gezähmte Tiere · ${S.kills} erlegt · ${g.player.notes.size} von 9 Tagebuchseiten · Stufe ${g.player.level}`),
      h('p', { style: { fontSize: '13px', opacity: 0.6 } }, 'Urzeit – ein Spiel über eine Insel, die es nicht geben dürfte.'));
    const back = h('button', { class: 'pbtn gold', style: { marginTop: '10px' } }, 'Auf der Insel weiterspielen');
    tap(back, () => ui.closeAll());
    bx.appendChild(back);
    g.flags.ending = true; g.save();
  });
  bx.append(go, stay);
  el.appendChild(bx);
  el._full = true;
  return el;
}

// ======================================================================
// Pause und Einstellungen
// ======================================================================
export function pauseScreen(ui) {
  const g = ui.game;
  const box = h('div', { class: 'leather win', style: { width: 'min(400px,100%)' } });
  const close = h('button', { class: 'closex' }, icon('close', 22));
  tap(close, () => ui.closeAll());
  const p = h('div', { class: 'paper', style: { gap: '8px' } });
  p.appendChild(h('h2', {}, 'Pause'));
  p.appendChild(h('div', { class: 'sub' }, `${g.worldName} · Tag ${g.day} · ${g.diff.name}`));
  const b = (t, f, cls = '') => { const x = h('button', { class: 'pbtn ' + cls, style: { width: '100%', minHeight: '44px', fontSize: '15px' } }, t); tap(x, f); p.appendChild(x); };
  b('Weiterspielen', () => ui.closeAll(), 'gold');
  b('Einstellungen', () => ui.pushModal(settingsScreen(ui, true)));
  b('Knöpfe anordnen', () => { ui.closeAll(); ui.hud.startEdit(); });
  b('Welt als Datei sichern', async () => { await g.save(); Saves.exportFile(g.serialize()); });
  b('Speichern & Hauptmenü', async () => { await g.save(); ui.toMenu(); }, 'flat');
  box.append(close, p);
  box._pause = true;
  return box;
}

export function settingsScreen(ui, inGame) {
  const S = ui.settings;
  const box = h('div', { class: 'leather win', style: { width: 'min(620px,100%)', height: 'min(560px,100%)' } });
  const close = h('button', { class: 'closex' }, icon('close', 22));
  tap(close, () => { saveSettings(S); ui.popModal(); });
  const paper = h('div', { class: 'paper', style: { flex: 1, minHeight: 0 } });
  const list = h('div', { class: 'scroll', style: { flex: 1, paddingRight: '6px' } });
  paper.append(h('h2', {}, 'Einstellungen'), list);
  box.append(close, paper);
  const sec = (t) => list.appendChild(h('h3', { style: { margin: '10px 0 2px', fontSize: '15px', color: '#8a6a2a', textTransform: 'uppercase', letterSpacing: '.08em' } }, t));
  const opt = (label, sub, ctrl) => list.appendChild(h('div', { class: 'opt' }, h('div', {}, label, sub ? h('small', {}, sub) : null), ctrl));
  const toggle = (k, fn) => { const t = h('button', { class: 'tgl' + (S[k] ? ' on' : '') }); tap(t, () => { S[k] = !S[k]; t.classList.toggle('on', S[k]); fn?.(S[k]); saveSettings(S); ui.applySettings(); }); return t; };
  const range = (get, set, min, max, step) => { const r = h('input', { type: 'range', class: 'rng', min, max, step, value: get() }); r.addEventListener('input', () => { set(+r.value); ui.applySettings(); }); r.addEventListener('change', () => saveSettings(S)); return r; };
  const choose = (k, opts, fn) => seg(opts, S[k], (v) => { S[k] = v; saveSettings(S); fn?.(v); ui.applySettings(); rerender(); });
  const rerender = () => { const y = list.scrollTop; clear(list); build(); list.scrollTop = y; };
  const build = () => {
    sec('Grafik');
    opt('Qualität', 'Hoch für iPhone Pro, Mittel spart Akku', choose('quality', [['niedrig', 'Niedrig'], ['mittel', 'Mittel'], ['hoch', 'Hoch']], (v) => ui.setQuality(v)));
    opt('Sichtfeld', `${S.fov}°`, range(() => S.fov, (v) => { S.fov = v; }, 50, 85, 1));
    opt('Bilder pro Sekunde anzeigen', null, toggle('showFps'));
    sec('Steuerung');
    opt('Ansicht', 'Auch mit dem Augen-Knopf umschaltbar', choose('view', [['third', '3. Person'], ['first', 'Ich-Sicht']], (v) => { if (ui.game) { ui.game.ctrl.view = v; } }));
    opt('Umschauen', 'Empfindlichkeit', range(() => S.sens, (v) => { S.sens = v; }, 0.3, 2.5, 0.05));
    opt('Blick umkehren', 'Hoch und runter vertauschen', toggle('invertY'));
    opt('Kamera folgt', 'Dreht sich beim Laufen sanft hinter deine Figur', toggle('camFollow', () => rerender()));
    if (S.camFollow !== false) opt('Kamera-Tempo', `${Math.round((S.camFollowSpeed ?? 1) * 100)} %`, range(() => S.camFollowSpeed ?? 1, (v) => { S.camFollowSpeed = v; }, 0.3, 2.5, 0.05));
    opt('Lauf-Knopf fest', 'Bleibt an seinem Platz; aus = erscheint unter dem Daumen', toggle('stickFixed'));
    opt('Zielhilfe', 'Schüsse lenken leicht zum nächsten Tier', toggle('aimAssist'));
    opt('Auto-Laufen', 'Stick ganz nach vorne ziehen und loslassen', toggle('autoRun'));
    opt('Gedrückt halten', 'Angriffsknopf halten = immer weiter sammeln', toggle('holdHarvest'));
    opt('Hinweise', 'Tipps beim Spielen', toggle('hints'));
    opt('Knopfgröße', `${Math.round((S.btnScale || 1) * 100)} %`, range(() => S.btnScale || 1, (v) => { S.btnScale = v; }, 0.7, 1.5, 0.05));
    if (inGame) { const b = h('button', { class: 'pbtn small' }, 'Anordnen …'); tap(b, () => { saveSettings(S); ui.closeAll(); ui.hud.startEdit(); }); opt('Knöpfe verschieben', 'Jeden Knopf an deinen Lieblingsplatz', b); }
    sec('Ton');
    for (const [k, t] of [['master', 'Gesamt'], ['music', 'Musik'], ['sfx', 'Geräusche'], ['ambience', 'Umgebung']]) opt(t, null, range(() => S.vol[k], (v) => { S.vol[k] = v; }, 0, 1, 0.05));
    sec('Sonstiges');
    const rs = h('button', { class: 'pbtn small flat' }, 'Zurücksetzen');
    tap(rs, () => ui.confirm('Alle Einstellungen zurücksetzen?', () => { Object.assign(S, JSON.parse(JSON.stringify(DEFAULT_SETTINGS))); saveSettings(S); ui.applySettings(); ui.hud.applyLayout(); rerender(); }));
    opt('Alle Einstellungen', null, rs);
    list.appendChild(h('div', { class: 'sub', style: { padding: '10px 0', fontSize: '12px' } }, 'Urzeit · Spielstände werden auf diesem Gerät gespeichert. Sichere wichtige Welten als Datei.'));
  };
  build();
  return box;
}

export { SPECIES };
