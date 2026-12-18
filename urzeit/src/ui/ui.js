// Die Oberfläche: verbindet HUD, Feldbuch, Fenster und Menü mit dem Spiel.
import { h } from './dom.js';
import { closeItemMenu } from './itemmenu.js';
import { injectCSS } from './style.js';
import { HUD } from './hud.js';
import { Book } from './book.js';
import { containerScreen, creatureScreen, tameScreen, pieceScreen, bedScreen, deathScreen, noteScreen, endingScreen, pauseScreen, confirmScreen } from './screens.js';
import { BLUEPRINTS } from '../game/items.js';
import { saveSettings } from '../game/save.js';

export class UI {
  constructor({ input, settings, app }) {
    injectCSS();
    this.input = input; this.settings = settings; this.app = app;
    this.root = h('div', { id: 'ui' });
    document.body.appendChild(this.root);
    this.hud = new HUD(this);
    this.layer = h('div', { class: 'layer' });
    this.root.appendChild(this.layer);
    this.modals = [];
    this.book = new Book(this);
    this.game = null;
    this.fps = 0;
    // Hochkant-Hinweis
    this.portrait = h('div', { class: 'loading', style: { display: 'none', zIndex: 50, flexDirection: 'column', textAlign: 'center', padding: '30px' } }, h('div', { style: { fontSize: '44px', marginBottom: '10px' } }, '⟲'), 'Bitte das iPhone quer halten.');
    this.root.appendChild(this.portrait);
    const chk = () => { this.portrait.style.display = window.innerHeight > window.innerWidth * 1.05 && matchMedia('(pointer:coarse)').matches ? 'grid' : 'none'; };
    window.addEventListener('resize', chk); chk();
  }
  get sound() { return this.game?.sound || this.app?.sound; }

  setGame(g) { this.game = g; this.hud.setGame(g); this.applySettings(); this.hud.goal(g.currentGoal()); }

  // ---------------- Modale Fenster ----------------
  pushModal(el) {
    const wrap = el._full ? el : h('div', { class: 'modal' }, el);
    if (!el._full) wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap && !el._noBackdropClose) this.popModal(); });
    this.layer.appendChild(wrap);
    this.modals.push({ el, wrap });
    this.input.btn = {}; this.input.stick = null; this.input.onStick?.(null);
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.sound?.play?.('ui_auf', { vol: 0.5 });
    return el;
  }
  popModal() {
    closeItemMenu();
    const m = this.modals.pop();
    if (!m) return;
    m.wrap.remove();
    m.el._onClose?.();
    if (m.el === this.bookEl) this.bookEl = null;
  }
  closeAll() { while (this.modals.length) this.popModal(); }
  isModal() { return this.modals.length > 0; }
  isPaused() { return this.modals.some((m) => m.el._pause); }
  confirm(text, yes) { this.pushModal(confirmScreen(this, text, yes)); }

  // ---------------- Schnittstelle für das Spiel ----------------
  message(t, k) { this.hud.message(t, k); }
  hint(t) { this.hud.hint(t); }
  pickup(id, n) { this.hud.pickup(id, n); }
  hitMarker(ko) { this.hud.hitMarker(ko); }
  torporPeek(c) { this.hud.torporPeek(c); }
  bossBar(c) { this.hud.bossBar(c); }
  hurt(k) { this.hud.hurt(k); }
  goal(t, n) { this.hud.goal(t, n); }
  saved() { this.hud.saved(); }
  setSleeping(v) { this.hud.setSleeping(v); }
  setMode(m) { this.hud.setMode(m); }
  shake(a) { this._shake = Math.max(this._shake || 0, a); }
  recoil(k) { if (this.game) this.game.ctrl.camPitch = Math.min(1.2, this.game.ctrl.camPitch + 0.03 * k); }
  tamed(c) { setTimeout(() => { if (this.game && !this.isModal() && c.tamed && !c.dead) this.openCreature(c); }, 1600); }

  openContainer(t) { this.pushModal(containerScreen(this, t)); }
  openCreature(c) { this.closeAll(); this.pushModal(creatureScreen(this, c)); }
  openTame(c) { this.closeAll(); this.pushModal(tameScreen(this, c)); this.game?.hint('tranq'); }
  openPiece(s) { this.pushModal(pieceScreen(this, s)); }
  openBed(s) { this.pushModal(bedScreen(this, s)); }
  openDeath() { this.closeAll(); this.pushModal(deathScreen(this)); }
  openNote(n) { this.pushModal(noteScreen(this, n)); }
  openEnding(E) { this.closeAll(); this.pushModal(endingScreen(this, E)); }
  openBook(tab) {
    if (!this.game || this.game.dead) return;
    if (this.bookEl) { this.book.tab = tab || this.book.tab; this.book.renderTabs(); this.book.render(); return; }
    this.closeAll();
    this.bookEl = this.pushModal(this.book.open(tab));
    this.bookEl._tick = () => this.book.tick();
    this.sound?.play?.('ui_blaettern');
  }
  toggleBook() { if (this.bookEl) this.closeAll(); else if (!this.isModal()) this.openBook(); }
  openMap() { if (this.bookEl && this.book.tab === 'karte') this.closeAll(); else this.openBook('karte'); }
  togglePause() {
    if (this.hud.editing) return;
    if (this.isModal()) { this.closeAll(); return; }
    if (this.game && !this.game.dead) this.pushModal(pauseScreen(this));
  }

  learnableCount() {
    const p = this.game?.player; if (!p) return 0;
    if (this._lcF === this.game.frame) return this._lc;
    this._lcF = this.game.frame;
    return (this._lc = BLUEPRINTS.filter((b) => p.canLearn(b)).length);
  }

  // ---------------- Einstellungen ----------------
  applySettings() {
    const S = this.settings, g = this.game;
    this.input.autoRunEnabled = S.autoRun;
    this.input.fixedStick = S.stickFixed !== false;
    this.input.lookSens = 1;
    this.hud.applyLayout();
    if (g) {
      g.ctrl.sens = 0.0052 * S.sens;
      g.ctrl.invertY = !!S.invertY;
      g.ctrl.camFollow = S.camFollow !== false;
      g.ctrl.camFollowSpeed = S.camFollowSpeed ?? 1;
      g.sound?.setVolume?.(S.vol);
    }
    this.app?.sound?.setVolume?.(S.vol);
  }
  setQuality(v) { this.settings.quality = v; saveSettings(this.settings); this.app?.engine.setQuality(v); }
  toMenu() { this.app?.toMenu(); }

  // ---------------- jede Runde ----------------
  update(dt) {
    if (this.game) this.hud.update(dt);
    const top = this.modals[this.modals.length - 1];
    if (top?.el._tick) top.el._tick();
    if (this._shake > 0) {
      this._shake = Math.max(0, this._shake - dt * 1.6);
      const a = this._shake * 9;
      const gl = this.app?.engine.renderer.domElement;
      if (gl) gl.style.transform = this._shake > 0 ? `translate(${((Math.random() - 0.5) * a).toFixed(1)}px,${((Math.random() - 0.5) * a).toFixed(1)}px)` : '';
    }
  }
}
