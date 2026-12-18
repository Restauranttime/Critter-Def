// Anzeige während des Spielens: Werte, Kompass, Knöpfe (verschiebbar), Schnellleiste, Meldungen.
import { h, icon, itemIcon, tap, press, longPress, clear } from './dom.js';
import { ITEMS } from '../game/items.js';
import { saveSettings } from '../game/save.js';

// Standard-Lage der Knöpfe: Abstand von rechts (r) und unten (b) in px, Größe, Symbol, Eingabe, Modi
export const BUTTONS = {
  attack: { r: 28, b: 30, size: 'big', icon: 'attack', input: 'attack', label: '', modes: ['walk', 'ride'] },
  place: { r: 28, b: 30, size: 'big', icon: 'check', input: 'place', label: 'Setzen', modes: ['build'] },
  jump: { r: 124, b: 20, size: 'mid', icon: 'jump', input: 'jump', label: 'Springen', modes: ['walk', 'ride'] },
  rotate: { r: 124, b: 20, size: 'mid', icon: 'rotate', input: 'rotate', label: 'Drehen', modes: ['build'] },
  use: { r: 38, b: 130, size: 'mid', icon: 'hand', input: 'use', label: 'Benutzen', modes: ['walk', 'ride'] },
  cancel: { r: 38, b: 130, size: 'mid', icon: 'close', input: 'cancel', label: 'Fertig', modes: ['build'] },
  crouch: { r: 202, b: 22, size: 'sm', icon: 'crouch', input: 'crouch', label: 'Ducken', modes: ['walk', 'ride'] },
  aim: { r: 126, b: 104, size: 'sm', icon: 'aim', input: 'aim', label: 'Zielen', modes: ['walk'] },
  reload: { r: 196, b: 92, size: 'xs', icon: 'reload', input: 'reload', label: 'Laden', modes: ['walk'] },
  ammo: { r: 196, b: 146, size: 'xs', icon: 'ammo', input: 'ammo', label: 'Munition', modes: ['walk'] },
  mount: { r: 112, b: 168, size: 'sm', icon: 'saddle', input: 'mount', label: 'Reiten', modes: ['walk'] },
  whistle: { r: 22, b: 222, size: 'xs', icon: 'whistle', input: null, label: 'Pfeifen', modes: ['walk', 'ride'] },
  camera: { r: 72, b: 222, size: 'xs', icon: 'eye', input: 'camera', label: 'Ansicht', modes: ['walk', 'ride'] },
};

const COMPASS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
const PX_DEG = 2.1;

export class HUD {
  constructor(ui) {
    this.ui = ui;
    this.game = null;
    this.input = ui.input;
    this.settings = ui.settings;
    this.mode = 'walk';
    this.frame = 0;
    this.btns = {};
    this.root = h('div', { class: 'hud off' });
    ui.root.appendChild(this.root);
    this.build();
  }

  build() {
    const R = this.root;
    // Stimmungs-Ebenen
    this.el = {};
    for (const k of ['water', 'cold', 'heat', 'hurt', 'dark']) R.appendChild(this.el[k] = h('div', { class: k }));
    this.el.scope = R.appendChild(h('div', { class: 'scope' }));
    // Werte
    const bar = (k, ico, cls) => {
      const fi = h('i', { class: 'fi ' + cls }), gh = h('i', { class: 'gh' });
      const el = h('div', { class: 'bar ts' }, icon(ico, 14), h('div', { class: 'tr' }, gh, fi));
      this.el['b_' + k] = { el, fi, gh, last: -1 };
      return el;
    };
    this.el.lvlRing = h('circle', {});
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 48 48');
    ring.innerHTML = '<circle cx="24" cy="24" r="21.5" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="3"/><circle class="xp" cx="24" cy="24" r="21.5" fill="none" stroke="#e9cf86" stroke-width="3" stroke-linecap="round" stroke-dasharray="135.1" stroke-dashoffset="135.1"/>';
    this.el.xp = ring.querySelector('.xp');
    this.el.lvlNum = h('span', {}, '1');
    this.el.pts = h('span', { class: 'pts', style: { display: 'none' } }, '0');
    const lvl = h('div', { class: 'lvl', style: { pointerEvents: 'auto' } }, ring, this.el.lvlNum, this.el.pts);
    tap(lvl, () => this.ui.openBook('werte'));
    this.el.chips = h('div', { class: 'chips ts' });
    const stats = h('div', { class: 'stats' }, lvl, h('div', { class: 'bars' },
      bar('hp', 'heart', 'f-hp'), bar('stamina', 'bolt', 'f-st'), bar('food', 'food', 'f-fo'), bar('water', 'drop', 'f-wa'), bar('oxygen', 'lungs', 'f-ox'), bar('torpor', 'moon', 'f-to'), this.el.chips));
    // Ziel
    this.el.goal = h('div', { class: 'goal ts', style: { pointerEvents: 'auto' } }, h('span', { class: 'box' }), h('div', {}, h('small', {}, 'Ziel'), this.el.goalText = h('span', {}, '')));
    tap(this.el.goal, () => this.ui.openBook('tagebuch'));
    R.appendChild(h('div', { class: 'leftcol' }, stats, this.el.goal));
    // Kompass
    const strip = h('div', { class: 'strip' });
    for (let d = -360; d <= 720; d += 15) {
      const x = (d + 360) * PX_DEG;
      if (d % 45 === 0) { const n = COMPASS[((d / 45) % 8 + 8) % 8]; strip.appendChild(h('span', { class: n.length === 1 ? 'big' : '', style: { left: x + 'px' } }, n)); }
      else strip.appendChild(h('i', { style: { left: x + 'px' } }));
    }
    this.el.strip = strip;
    this.el.marks = h('div', {});
    strip.appendChild(this.el.marks);
    R.appendChild(h('div', { class: 'compass ts' }, strip));
    this.el.clockIco = h('span', {});
    this.el.clockTxt = h('span', {});
    this.el.temp = h('span', {});
    R.appendChild(h('div', { class: 'clock ts' }, this.el.clockIco, this.el.clockTxt, this.el.temp));
    // Ziel-/Bossinfo
    this.el.tName = h('div', { class: 'nm' });
    this.el.tHp = h('i', { style: { background: '#d0503f' } });
    this.el.tTo = h('i', { style: { background: '#9a74d6' } });
    this.el.tToBar = h('div', { class: 'tb' }, this.el.tTo);
    this.el.tinfo = h('div', { class: 'tinfo ts' }, this.el.tName, h('div', { class: 'tb' }, this.el.tHp), this.el.tToBar);
    R.appendChild(this.el.tinfo);
    this.el.bossName = h('div', { class: 'nm ts' });
    this.el.bossHp = h('i', {});
    this.el.boss = h('div', { class: 'boss' }, this.el.bossName, h('div', { class: 'tb' }, this.el.bossHp));
    R.appendChild(this.el.boss);
    // Knöpfe oben rechts
    const tb = (ico, fn, badge) => { const b = h('button', { class: 'rbtn' }, icon(ico, 22)); if (badge) b.appendChild(this.el[badge] = h('span', { class: 'badge', style: { display: 'none' } })); tap(b, fn); return b; };
    R.appendChild(h('div', { class: 'topbtns' }, tb('map', () => this.ui.openMap()), tb('book', () => this.ui.toggleBook(), 'bookBadge'), tb('menu', () => this.ui.togglePause())));
    this.el.saved = R.appendChild(h('div', { class: 'saved ts' }, icon('check', 13), 'Gespeichert'));
    this.el.fps = R.appendChild(h('div', { class: 'fps ts' }));
    // Fadenkreuz
    this.el.cross = R.appendChild(h('div', { class: 'cross' }));
    this.el.hitm = R.appendChild(h('div', { class: 'hitm' }));
    // Benutzen-Hinweis (antippbar)
    this.el.useIco = h('span', {});
    this.el.useTxt = h('span', {});
    this.el.usep = h('div', { class: 'usep ts' }, this.el.useIco, this.el.useTxt);
    tap(this.el.usep, () => this.input.taps.add('use'));
    R.appendChild(this.el.usep);
    // Meldungen
    this.el.msgs = R.appendChild(h('div', { class: 'msgs' }));
    this.el.big = R.appendChild(h('div', { class: 'bigmsg ts' }));
    this.el.picks = R.appendChild(h('div', { class: 'picks' }));
    this.el.hintTxt = h('span', {});
    this.el.hint = h('div', { class: 'hint' }, this.el.hintTxt, h('span', { class: 'x' }, icon('close', 16)));
    tap(this.el.hint, () => this.closeHint());
    R.appendChild(this.el.hint);
    // Schlaf
    this.el.sleep = h('div', { class: 'sleep' }, h('div', { class: 't ts' }, 'Du schläfst …', h('small', {}, 'Die Zeit vergeht schneller. Bei Gefahr wachst du auf.'), h('div', { style: { marginTop: '16px' } }, h('button', { class: 'pbtn gold', onclick: () => this.game?.wake() }, 'Aufwachen'))));
    R.appendChild(this.el.sleep);
    // Stick
    this.el.knob = h('div', { class: 'knob' });
    this.el.stick = R.appendChild(h('div', { class: 'stick idle' }, this.el.knob));
    this.el.autorun = R.appendChild(h('div', { class: 'autorun' }, 'Auto-Laufen'));
    this.input.onStick = (s) => this.drawStick(s);
    this.input.stickHome = () => { const r = this.el.stick.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
    this.drawStick(null);
    // Aktionsknöpfe
    this.el.btnLayer = R.appendChild(h('div', {}));
    for (const [id, B] of Object.entries(BUTTONS)) this.makeButton(id, B);
    this.applyLayout();
    // Schnellleiste
    this.el.hotbar = R.appendChild(h('div', { class: 'hotbar' }));
    this.hotSlots = [];
    for (let i = 0; i < 8; i++) {
      const s = h('div', { class: 'hs empty' });
      // antippen: auswählen (Name kurz einblenden) · lang drücken: Name zeigen, leeres Feld öffnet das Inventar
      press(s, () => { this.input.taps.add('slot' + i); this.showHotName(i, 1100); },
        () => { if (this.game?.player?.hotbar[i]) this.showHotName(i, 2400); else this.ui.openBook('inventar'); });
      this.el.hotbar.appendChild(s);
      this.hotSlots.push(s);
    }
    this._hotKey = '';
    // Pfeif-Menü
    this.el.whistle = h('div', { class: 'leather', style: { position: 'absolute', display: 'none', pointerEvents: 'auto', padding: '10px', gap: '6px', flexWrap: 'wrap', width: '230px', zIndex: 4 } });
    for (const [cmd, label] of [['folgen', 'Folgen'], ['bleiben', 'Bleiben'], ['angriff', 'Angriff (Ziel)'], ['aggressiv', 'Aggressiv'], ['neutral', 'Neutral'], ['passiv', 'Passiv']]) {
      const b = h('button', { class: 'pbtn small', style: { flex: '1 1 45%' } }, label);
      tap(b, () => { this.game?.whistle(cmd); this.el.whistle.style.display = 'none'; });
      this.el.whistle.appendChild(b);
    }
    R.appendChild(this.el.whistle);
  }

  makeButton(id, B) {
    const b = h('button', { class: `act ${B.size}`, 'data-id': id }, h('span', { class: 'ii' }, icon(B.icon)), B.label ? h('span', { class: 'lbl' }, B.label) : null);
    b._ico = B.icon;
    const press = (e) => {
      e.preventDefault();
      if (this.editing) return this.editStart(e, id, b);
      b.setPointerCapture?.(e.pointerId);
      b.classList.add('dn');
      if (id === 'whistle') { this.toggleWhistle(b); return; }
      if (B.input) this.input.press(B.input);
      this.ui.sound?.play?.('ui_tipp', { vol: 0.25 });
    };
    const up = () => { b.classList.remove('dn'); if (B.input && !this.editing) this.input.release(B.input); };
    b.addEventListener('pointerdown', press);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    this.el.btnLayer.appendChild(b);
    this.btns[id] = b;
  }

  setIcon(id, name) {
    const b = this.btns[id];
    if (!b || b._ico === name) return;
    b._ico = name;
    const ii = b.querySelector('.ii');
    clear(ii).appendChild(icon(name));
  }
  setLabel(id, txt) {
    const l = this.btns[id]?.querySelector('.lbl');
    if (l && l.textContent !== txt) l.textContent = txt;
  }

  applyLayout() {
    const L = this.settings.layout || {};
    document.documentElement.style.setProperty('--bs', this.settings.btnScale || 1);
    for (const [id, b] of Object.entries(this.btns)) {
      const p = L[id] || BUTTONS[id];
      b.style.right = `calc(${p.r}px + var(--sr))`;
      b.style.bottom = `calc(${p.b}px + var(--sb))`;
    }
  }

  // ---------- Knöpfe verschieben ----------
  startEdit(onDone) {
    this.editing = true;
    this.root.classList.add('edit');
    this.root.classList.remove('off');
    const bar = h('div', { class: 'editbar' },
      h('span', { style: { fontSize: '13px', marginRight: '6px' } }, 'Knöpfe ziehen zum Verschieben'),
      h('button', { class: 'pbtn small', onclick: () => this.scaleBtns(-0.1) }, 'Kleiner'),
      h('button', { class: 'pbtn small', onclick: () => this.scaleBtns(0.1) }, 'Größer'),
      h('button', { class: 'pbtn small', onclick: () => { this.settings.layout = {}; this.settings.btnScale = 1; this.applyLayout(); } }, 'Zurücksetzen'),
      h('button', { class: 'pbtn small gold', onclick: () => { this.stopEdit(); onDone?.(); } }, 'Fertig'));
    this.el.editbar = bar;
    this.root.appendChild(bar);
    // Im Bearbeiten alle Knöpfe zeigen (doppelte Plätze leicht versetzen)
    for (const b of Object.values(this.btns)) b.classList.remove('hide');
  }
  stopEdit() {
    this.editing = false;
    this.root.classList.remove('edit');
    this.el.editbar?.remove();
    saveSettings(this.settings);
    this.setMode(this.mode);
  }
  scaleBtns(d) { this.settings.btnScale = Math.max(0.7, Math.min(1.5, +((this.settings.btnScale || 1) + d).toFixed(2))); this.applyLayout(); }
  editStart(e, id, b) {
    const sx = e.clientX, sy = e.clientY;
    const p0 = { ...(this.settings.layout[id] || BUTTONS[id]) };
    b.setPointerCapture?.(e.pointerId);
    const mv = (ev) => {
      const r = Math.max(0, Math.min(window.innerWidth - 60, p0.r - (ev.clientX - sx)));
      const bb = Math.max(0, Math.min(window.innerHeight - 60, p0.b - (ev.clientY - sy)));
      this.settings.layout[id] = { r: Math.round(r), b: Math.round(bb) };
      // Knöpfe mit gleichem Platz in anderen Modi mitnehmen
      for (const [k, B] of Object.entries(BUTTONS)) if (k !== id && B.r === BUTTONS[id].r && B.b === BUTTONS[id].b && !this.settings.layout[k + '_own']) this.settings.layout[k] = this.settings.layout[id];
      this.applyLayout();
    };
    const end = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', end); b.removeEventListener('pointercancel', end); b.classList.remove('dn'); };
    b.addEventListener('pointermove', mv);
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
  }

  toggleWhistle(btn) {
    const w = this.el.whistle;
    if (w.style.display !== 'none') { w.style.display = 'none'; return; }
    const r = btn.getBoundingClientRect();
    w.style.display = 'flex';
    w.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
    w.style.bottom = (window.innerHeight - r.top + 10) + 'px';
  }

  drawStick(s) {
    const st = this.el.stick;
    if (s) {
      st.className = 'stick on' + (Math.hypot(s.x - s.ox, s.y - s.oy) > this.input.stickRadius * 0.92 ? ' run' : '');
      st.style.left = s.ox + 'px'; st.style.top = s.oy + 'px';
      let dx = s.x - s.ox, dy = s.y - s.oy; const d = Math.hypot(dx, dy), R = this.input.stickRadius;
      if (d > R) { dx *= R / d; dy *= R / d; }
      this.el.knob.style.transform = `translate(${dx}px,${dy}px)`;
    } else {
      st.className = 'stick idle';
      st.style.left = `calc(${110}px + var(--sl))`; st.style.top = `calc(100% - ${118}px - var(--sb))`;
      this.el.knob.style.transform = '';
    }
  }

  setGame(g) { this.game = g; this.root.classList.remove('off'); this._hotKey = ''; this.setMode('walk'); }
  hide(v) { this.root.classList.toggle('off', !!v); }

  setMode(m) {
    this.mode = m;
    for (const [id, B] of Object.entries(BUTTONS)) this.btns[id].classList.toggle('hide', !B.modes.includes(m));
    this.el.whistle.style.display = 'none';
  }

  // ---------- Meldungen ----------
  message(text, kind) {
    if (kind === 'gross') {
      const b = this.el.big;
      b.textContent = text; b.classList.add('on');
      clearTimeout(this._bigT); this._bigT = setTimeout(() => b.classList.remove('on'), 2600);
      return;
    }
    const box = this.el.msgs;
    // gleiche Meldung nicht stapeln
    for (const m of box.children) if (m.textContent === text && !m.classList.contains('out')) { clearTimeout(m._t); m._t = setTimeout(() => this.fadeOut(m), 3500); return; }
    const m = h('div', { class: 'msg ts' + (kind === 'warn' ? ' warn' : '') }, text);
    box.appendChild(m);
    while (box.children.length > 5) box.firstChild.remove();
    m._t = setTimeout(() => this.fadeOut(m), 4200);
  }
  fadeOut(m) { m.classList.add('out'); setTimeout(() => m.remove(), 650); }

  pickup(id, n) {
    if (!n) return;
    const box = this.el.picks;
    for (const p of box.children) if (p.dataset.id === id && !p.classList.contains('out')) {
      p._n += n; p.querySelector('b').textContent = '+' + p._n;
      clearTimeout(p._t); p._t = setTimeout(() => this.fadeOut(p), 2600);
      box.appendChild(p);
      return;
    }
    const def = ITEMS[id];
    const p = h('div', { class: 'pick ts', 'data-id': id }, itemIcon(this.game, id, def), h('b', {}, '+' + n), h('span', {}, def?.name || id));
    p._n = n;
    box.appendChild(p);
    while (box.children.length > 6) box.firstChild.remove();
    p._t = setTimeout(() => this.fadeOut(p), 2600);
  }

  hint(text) {
    (this._hintQ ||= []).push(text);
    if (!this._hintOn) this.nextHint();
  }
  nextHint() {
    const t = this._hintQ.shift();
    if (!t) { this._hintOn = false; return; }
    this._hintOn = true;
    this.el.hintTxt.textContent = t;
    this.el.hint.classList.add('on');
    this.ui.sound?.play?.('hinweis', { vol: 0.5 });
    clearTimeout(this._hintT);
    this._hintT = setTimeout(() => this.closeHint(), 6000 + t.length * 45);
  }
  closeHint() {
    this.el.hint.classList.remove('on');
    clearTimeout(this._hintT);
    setTimeout(() => this.nextHint(), 450);
  }

  goal(text, newOne) {
    const g = this.el.goal;
    if (newOne) {
      g.classList.add('done');
      setTimeout(() => { g.classList.remove('done'); this.el.goalText.textContent = text || ''; g.style.display = text ? '' : 'none'; }, 1400);
    } else { this.el.goalText.textContent = text || ''; g.style.display = text ? '' : 'none'; }
  }

  hitMarker(ko) {
    const m = this.el.hitm;
    m.classList.remove('on'); m.classList.toggle('ko', !!ko);
    void m.offsetWidth; m.classList.add('on');
  }
  hurt(k) { this._hurt = Math.min(1, (this._hurt || 0) + 0.35 + k); }
  saved() { const s = this.el.saved; s.classList.add('on'); clearTimeout(this._savT); this._savT = setTimeout(() => s.classList.remove('on'), 1600); }
  setSleeping(v) { this.el.sleep.classList.toggle('on', v); }
  bossBar(c) { this.boss = c; this.el.boss.classList.toggle('on', !!c); if (c) this.el.bossName.textContent = c.name; }
  torporPeek(c) { this._peek = c; this._peekT = 3; }

  // ---------- jede Runde ----------
  update(dt) {
    const g = this.game;
    if (!g) return;
    this.frame++;
    const p = g.player, ctrl = g.ctrl, F = this.frame;
    // Werte
    if (F % 3 === 0) {
      this.setBar('hp', p.hp / p.hpMax, true);
      this.setBar('stamina', p.stamina / p.staminaMax, true);
      this.setBar('food', p.food / p.foodMax, true);
      this.setBar('water', p.water / p.waterMax, true);
      this.setBar('oxygen', p.oxygen / p.oxygenMax, p.oxygen < p.oxygenMax - 0.5);
      this.setBar('torpor', p.torpor / 100, p.torpor > 0.5);
      const xpPrev = p.level > 1 ? xpAt(p.level - 1) : 0, xpNext = p.xpNext();
      const f = Math.max(0, Math.min(1, (p.xp - xpPrev) / Math.max(1, xpNext - xpPrev)));
      this.el.xp.setAttribute('stroke-dashoffset', (135.1 * (1 - f)).toFixed(1));
      if (this.el.lvlNum.textContent !== String(p.level)) this.el.lvlNum.textContent = p.level;
      this.el.pts.style.display = p.points > 0 ? '' : 'none';
      this.el.pts.textContent = p.points;
    }
    if (F % 15 === 0) this.updateChips();
    if (F % 30 === 0) {
      const n = this.ui.learnableCount?.() || 0;
      this.el.bookBadge.style.display = n ? '' : 'none';
      this.el.bookBadge.textContent = n;
    }
    // Kompass
    const yawDeg = ((-ctrl.camYaw * 180 / Math.PI) % 360 + 360) % 360;
    const x = -(yawDeg + 360) * PX_DEG + 125;
    if (Math.abs(x - (this._cx || 0)) > 0.3) { this.el.strip.style.transform = `translateX(${x.toFixed(1)}px)`; this._cx = x; }
    if (F % 20 === 0) this.updateCompassMarks(g);
    // Uhr
    if (F % 30 === 0) {
      const hh = Math.floor(g.time), mm = Math.floor((g.time - hh) * 60 / 10) * 10;
      const night = g.isNight();
      if (this._night !== night) { this._night = night; clear(this.el.clockIco).appendChild(icon(night ? 'moon' : 'sun', 14)); }
      this.el.clockTxt.textContent = `Tag ${g.day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const t = Math.round(g.player.ambient ?? 20);
      this.el.temp.textContent = `${t} °C`;
      this.el.temp.style.color = t < 5 ? '#a8d4ff' : t > 34 ? '#ffb070' : '';
      if (this.settings.showFps) this.el.fps.textContent = `${this.ui.fps || 0} fps`;
      this.el.fps.style.display = this.settings.showFps ? '' : 'none';
      if (F % 90 === 0) this.goal(g.currentGoal());
    }
    // Stimmungs-Ebenen
    this._hurt = Math.max(0, (this._hurt || 0) - dt * 1.4);
    const lowHp = p.hp / p.hpMax < 0.25 ? 0.35 + 0.15 * Math.sin(g.engine.time * 5) : 0;
    setOp(this.el.hurt, Math.max(this._hurt, lowHp));
    setOp(this.el.cold, Math.max(0, Math.min(0.9, (6 - p.temp) / 12)));
    setOp(this.el.heat, Math.max(0, Math.min(0.8, (p.temp - 34) / 12)));
    const camUnder = g.world.waterAt(g.camera.position.x, g.camera.position.z) > g.camera.position.y;
    setOp(this.el.water, camUnder ? 1 : 0);
    setOp(this.el.dark, g.dead ? 0.45 : p.koTime > 0 ? 0.85 : 0);
    // Zielfernrohr
    const tool = g.activeTool();
    const scoped = g.aiming && (tool?.def.tool.scope || tool?.def.tool.kind === 'glass');
    this.el.scope.classList.toggle('on', !!scoped);
    // Fadenkreuz
    const ranged = tool && ['bow', 'crossbow', 'gun', 'sling', 'spear'].includes(tool.def.tool.kind);
    this.el.cross.className = 'cross' + (g.aiming || ranged ? ' aim' : '') + (g.lookTarget ? ' tgt' : '') + (scoped ? ' hide' : '');
    // Ziel-Info
    if (this._peekT > 0) this._peekT -= dt;
    const tc = this._peekT > 0 && this._peek && !this._peek.dead ? this._peek : g.lookTarget?.type === 'creature' ? g.lookTarget.c : null;
    this.showTarget(tc, g);
    // Boss
    if (this.boss) {
      if (this.boss.dead) this.bossBar(null);
      else this.el.bossHp.style.width = (100 * this.boss.hp / this.boss.hpMax).toFixed(1) + '%';
    }
    // Benutzen
    if (F % 4 === 0) this.updateUse(g, tool);
    // Schnellleiste
    if (F % 6 === 0) this.updateHotbar(g);
    this.el.autorun.classList.toggle('on', !!this.input.autoRun);
  }

  setBar(k, f, show) {
    const B = this.el['b_' + k];
    f = Math.max(0, Math.min(1, f || 0));
    B.el.classList.toggle('hide', !show);
    if (Math.abs(f - B.last) < 0.002) return;
    B.fi.style.transform = `scaleX(${f.toFixed(3)})`;
    if (f < B.last) B.gh.style.transform = `scaleX(${f.toFixed(3)})`; else B.gh.style.transform = `scaleX(${f.toFixed(3)})`;
    B.el.classList.toggle('low', f < 0.2 && k !== 'oxygen' && k !== 'torpor' || (k === 'oxygen' && f < 0.3));
    B.last = f;
  }

  updateChips() {
    const g = this.game, p = g.player;
    const out = [];
    const w = p.weight(), wm = p.weightMax;
    if (w / wm > 0.75) out.push(['weight', `${Math.round(w)}/${wm}`, w > wm ? 'bad' : 'warn']);
    if (p.temp < 8) out.push(['temp', 'Kalt', p.temp < 0 ? 'bad' : 'warn']);
    else if (p.temp > 32) out.push(['temp', 'Heiß', p.temp > 42 ? 'bad' : 'warn']);
    if (p.sick > 0) out.push(['drop', 'Übel', 'warn']);
    if (g.craftQueue.length) out.push(['hammer', `${g.craftQueue.length}`, '']);
    const key = out.map((o) => o.join()).join('|');
    if (key === this._chipKey) return;
    this._chipKey = key;
    clear(this.el.chips);
    for (const [ic, t, c] of out) this.el.chips.appendChild(h('span', { class: 'chip ' + c }, icon(ic, 13), t));
  }

  updateCompassMarks(g) {
    const marks = [];
    const p = g.ppos;
    const add = (x, z, col) => {
      const ang = Math.atan2(x - p.x, -(z - p.z)) * 180 / Math.PI; // 0 = Norden, 90 = Osten
      const d = ((ang % 360) + 360) % 360;
      for (const k of [-360, 0, 360]) marks.push([d + k, col]);
    };
    if (g.deathBag && g.drops.includes(g.deathBag)) add(g.deathBag.x, g.deathBag.z, '#e0503a');
    if (g.waypoint) add(g.waypoint.x, g.waypoint.z, '#e9cf86');
    if (g.rift) add(g.rift.x, g.rift.z, '#ffd28a');
    const key = marks.map((m) => m[0].toFixed(0)).join();
    if (key === this._markKey) return;
    this._markKey = key;
    clear(this.el.marks);
    for (const [d, col] of marks) this.el.marks.appendChild(h('b', { style: { left: ((d + 360) * PX_DEG) + 'px', background: col } }));
  }

  showTarget(c, g) {
    const el = this.el.tinfo;
    if (!c || c.boss && this.boss === c) { if (this._tc) { el.classList.remove('on'); this._tc = null; } return; }
    if (this._tc !== c) { this._tc = c; el.classList.add('on'); }
    const nm = c.tamed ? `${c.name}` : c.S.name;
    const lab = c.dead ? 'tot' : c.tamed ? `Stufe ${c.level} · gezähmt` : c.state === 'ko' ? `Stufe ${c.level} · betäubt` : `Stufe ${c.level}`;
    const key = nm + lab;
    if (this._tkey !== key) { this._tkey = key; clear(this.el.tName).append(nm, h('em', {}, lab)); }
    this.el.tHp.style.width = (100 * Math.max(0, c.hp) / c.hpMax).toFixed(1) + '%';
    const tf = c.torpor / c.torporMax;
    this.el.tToBar.style.display = tf > 0.005 && !c.tamed && !c.dead ? '' : 'none';
    this.el.tTo.style.width = (100 * Math.min(1, tf)).toFixed(1) + '%';
  }

  updateUse(g, tool) {
    const t = g.useTarget;
    const label = g.dead ? '' : t?.label || '';
    const u = this.el.usep;
    const showChip = !!label && this.mode !== 'build';
    u.classList.toggle('on', showChip);
    if (label !== this._useLabel) {
      this._useLabel = label;
      this.el.useTxt.textContent = label;
      const ic = !t ? 'hand' : t.type === 'drink' ? 'drop' : t.type === 'tame' || t.type === 'feed' || t.type === 'tamed' ? 'paw' : t.type === 'note' ? 'book' : t.type === 'dismount' ? 'saddle' : t.type === 'piece' ? 'hammer' : 'hand';
      clear(this.el.useIco).appendChild(icon(ic, 18));
      this.setIcon('use', ic);
    }
    this.btns.use.classList.toggle('dim', !t && this.mode === 'walk');
    if (this.mode === 'ride') this.setLabel('use', 'Absteigen');
    else this.setLabel('use', 'Benutzen');
    // Reiten-Knopf
    const canMount = t?.type === 'tamed' && t.c.saddle && this.mode === 'walk';
    if (!this.editing) this.btns.mount.classList.toggle('hide', !canMount);
    // Waffen-Knöpfe
    const T = tool?.def.tool;
    if (!this.editing && this.mode === 'walk') {
      this.btns.aim.classList.toggle('hide', !(T && ['bow', 'crossbow', 'gun', 'sling', 'spear', 'glass'].includes(T.kind)));
      this.btns.aim.classList.toggle('on', !!g.aiming);
      this.btns.reload.classList.toggle('hide', !T?.mag);
      const ammoTypes = T?.ammo ? T.ammo.filter((a) => g.player.inv.count(a) > 0).length : 0;
      this.btns.ammo.classList.toggle('hide', !(ammoTypes > 1 || (T?.mag && ammoTypes >= 1 && tool.slot.magType && g.player.inv.count(tool.slot.magType) === 0)));
      this.btns.crouch.classList.toggle('on', !!g.ctrl.crouch);
      const anyTamed = g.creatures.list.some((c) => c.tamed && !c.dead);
      this.btns.whistle.classList.toggle('hide', !anyTamed);
    }
    // Symbol des Angriffsknopfs
    let atk = 'fist', atkLbl = '';
    if (this.mode === 'ride') { atk = 'attack'; atkLbl = 'Angriff'; }
    else if (T) {
      if (['bow', 'crossbow', 'gun', 'sling'].includes(T.kind)) { atk = 'aim'; atkLbl = 'Schießen'; }
      else if (T.kind === 'spear' && g.aiming) { atk = 'attack'; atkLbl = 'Werfen'; }
      else if (T.kind === 'glass') { atk = 'eye'; atkLbl = 'Schauen'; }
      else if (T.kind === 'shield') { atk = 'attack'; atkLbl = 'Blocken'; }
      else { atk = 'attack'; atkLbl = ''; }
    }
    this.setIcon('attack', atk);
    if (T?.mag) atkLbl = `${tool.slot.mag || 0}/${T.mag}`;
    else if (T?.ammo) { const a = g.ammoFor(tool); atkLbl = a ? `${g.player.inv.count(a)} ${ITEMS[a].name}` : 'Keine Munition'; }
    this.setLabel('attack', atkLbl);
    if (!this.btns.attack.querySelector('.lbl')) this.btns.attack.appendChild(h('span', { class: 'lbl' }, atkLbl));
    // Reittier fliegt: Springen = Steigen, Ducken = Sinken
    if (this.mode === 'ride') {
      const fl = g.rideTarget?.S.flyer;
      this.setLabel('jump', fl ? 'Steigen' : 'Springen');
      this.setLabel('crouch', fl ? 'Sinken' : 'Ducken');
    }
  }

  // Name des Gegenstands über dem Schnellleisten-Feld einblenden
  showHotName(i, ms = 1500) {
    const p = this.game?.player, id = p?.hotbar[i];
    if (!id) return;
    const def = ITEMS[id], n = p.inv.count(id);
    this._hname?.remove(); clearTimeout(this._hnameT);
    const slot = this.hotSlots[i];
    const b = h('div', { class: 'hname', style: { left: (slot.offsetLeft + slot.offsetWidth / 2) + 'px' } }, (def?.name || id) + (n > 1 ? ` · ${n}` : n <= 0 ? ' · leer' : ''));
    this.el.hotbar.appendChild(b);
    this._hname = b;
    this._hnameT = setTimeout(() => { b.remove(); if (this._hname === b) this._hname = null; }, ms);
  }

  updateHotbar(g) {
    const p = g.player;
    const key = p.hotbar.join(',') + '|' + p.active + '|' + p.inv.version + '|' + (g.activeItem()?.slot?.mag ?? '');
    if (key === this._hotKey) return;
    this._hotKey = key;
    for (let i = 0; i < 8; i++) {
      const s = this.hotSlots[i], id = p.hotbar[i];
      clear(s);
      s.className = 'hs' + (i === p.active ? ' on' : '') + (id ? '' : ' empty');
      s.appendChild(h('span', { class: 'k' }, String(i + 1)));
      if (!id) continue;
      const def = ITEMS[id];
      const n = p.inv.count(id);
      s.appendChild(itemIcon(g, id, def));
      if (n <= 0) s.classList.add('empty');
      if ((def.stack || 1) > 1) s.appendChild(h('span', { class: 'n' }, String(n)));
      else if (def.tool || def.armor) {
        const sl = p.inv.slots[p.inv.firstIndex(id)];
        if (sl && sl.dur != null) { const mx = def.tool?.dur ?? def.armor?.dur ?? 100; s.appendChild(h('span', { class: 'du' }, h('i', { style: { width: (100 * Math.max(0, sl.dur) / mx).toFixed(0) + '%', background: sl.dur / mx < 0.25 ? '#c8503a' : '' } }))); }
        if (n > 1) s.appendChild(h('span', { class: 'n' }, String(n)));
      }
    }
  }
}

function setOp(el, v) { v = Math.round(v * 100) / 100; if (el._op !== v) { el._op = v; el.style.opacity = v; } }
function xpAt(l) { return Math.round(30 * Math.pow(l, 1.75)); }
