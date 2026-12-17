// Hauptmenü, Weltenliste, neue Welt, Figurengestaltung, Startstrand.
import { h, icon, tap, clear } from './dom.js';
import { Saves } from '../game/save.js';
import { DIFFICULTY } from '../game/game.js';
import { settingsScreen } from './screens.js';

const HAIR_COLORS = ['#1c1410', '#3b2414', '#6b4423', '#9a6a3a', '#c9a064', '#e6d0a0', '#8e3a22', '#7a7a78'];
const EYE_COLORS = ['#3b2a1a', '#5c4024', '#4a6a3a', '#3a6a8a', '#6a7a8a', '#2a2a2a'];
const SPAWN_INFO = {
  'Südstrand': 'Ruhig, viel Nahrung. Empfohlen für den Anfang.',
  'Möwenbucht': 'Geschützte Bucht im Südwesten, Wald in der Nähe.',
  'Westküste': 'Am Westfluss. Grasland mit großen Herden.',
  'Palmenküste': 'Dschungel und Sumpf in der Nähe – schön, aber gefährlich.',
  'Ostküste': 'Weite Strände, der Feuerberg ist nicht weit.',
};
export const DEFAULT_LOOK_FALLBACK = { sex: 'w', skin: 0.3, hair: 2, hairColor: '#6b4423', beard: 0, height: 1, build: 0.45, face: 1, eyes: '#4a6a3a' };

const fmtPlayed = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const fmtDate = (t) => { if (!t) return ''; const d = new Date(t); return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };

export class Menu {
  constructor(ui, app) {
    this.ui = ui; this.app = app;
    this.el = h('div', { class: 'menu' });
    this.side = h('div', { class: 'side' });
    this.el.appendChild(this.side);
    this.panel = null;
  }

  async show() {
    this.ui.layer.appendChild(this.el);
    this.app.camMode = { type: 'fly' };
    this.worlds = await Saves.list();
    this.renderSide();
  }
  hide() { this.el.remove(); this.closePanel(); }

  renderSide() {
    const s = clear(this.side);
    s.append(h('h1', { class: 'logo' }, 'URZEIT'), h('div', { class: 'logo2' }, 'Die Insel jenseits der Zeit'));
    const last = this.worlds[0];
    const btn = (ic, t, sub, f, cls = '') => { const b = h('button', { class: 'mbtn ' + cls }, icon(ic, 22), h('span', {}, t, sub ? h('small', {}, sub) : null)); tap(b, () => { this.app.unlockSound?.(); f(); }); s.appendChild(b); return b; };
    if (last) btn('jump', 'Weiterspielen', `${last.name} · Tag ${last.day} · Stufe ${last.level}`, () => this.app.startSave(last.id), 'main');
    btn('star', 'Neue Welt', 'Eigene Insel, eigene Figur', () => this.newWorld(), last ? '' : 'main');
    if (this.worlds.length) btn('book', 'Welten', `${this.worlds.length} gespeichert`, () => this.worldList());
    btn('gear', 'Einstellungen', null, () => this.ui.pushModal(settingsScreen(this.ui, false)));
    const standalone = window.navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches;
    s.appendChild(h('div', { class: 'foot' }, standalone ? '' : 'Tipp für das iPhone: Teilen → „Zum Home-Bildschirm“ – dann läuft Urzeit im Vollbild. ',
      'Alle Bilder und Klänge entstehen auf deinem Gerät.'));
  }

  openPanel(title, ...kids) {
    this.closePanel();
    const close = h('button', { class: 'closex' }, icon('close', 22));
    tap(close, () => this.closePanel());
    const p = h('div', { class: 'leather panel' }, close, h('div', { class: 'paper' }, h('h2', { style: { paddingRight: '40px' } }, title), ...kids));
    this.panel = p;
    this.el.appendChild(p);
    return p;
  }
  closePanel() { this.panel?.remove(); this.panel = null; this.app.camMode = { type: 'fly' }; }

  // ---------------- Weltenliste ----------------
  worldList() {
    const list = h('div', { class: 'scroll', style: { flex: 1 } });
    const render = () => {
      clear(list);
      for (const w of this.worlds) {
        const play = h('button', { class: 'pbtn gold small' }, 'Spielen');
        tap(play, () => this.app.startSave(w.id));
        const exp = h('button', { class: 'pbtn small flat' }, 'Sichern');
        tap(exp, async () => { const d = await Saves.load(w.id); if (d) Saves.exportFile(d); });
        const del = h('button', { class: 'pbtn small red' }, '✕');
        tap(del, () => this.ui.confirm(`„${w.name}“ endgültig löschen?`, async () => { await Saves.remove(w.id); this.worlds = await Saves.list(); render(); this.renderSide(); }));
        list.appendChild(h('div', { class: 'wcard' }, h('div', { class: 't' }, h('b', {}, w.name), h('small', {}, `Tag ${w.day} · Stufe ${w.level} · ${DIFFICULTY[w.diff]?.name || ''} · ${fmtPlayed(w.played)} gespielt`), h('small', {}, `Zuletzt ${fmtDate(w.saved)}${w.seed !== 1912 ? ` · Insel #${w.seed}` : ''}`)), play, exp, del));
      }
    };
    render();
    const imp = h('button', { class: 'pbtn flat small' }, 'Welt aus Datei laden …');
    tap(imp, async () => { const d = await Saves.importFile(); if (d) { this.worlds = await Saves.list(); render(); this.renderSide(); } });
    this.openPanel('Deine Welten', list, h('div', { class: 'row' }, imp));
  }

  // ---------------- Neue Welt ----------------
  newWorld() {
    const o = this.newOpts = { name: `Insel ${this.worlds.length + 1}`, diff: 'normal', seed: 1912 };
    const name = h('input', { class: 'txt', value: o.name, maxlength: 24 });
    name.addEventListener('input', () => { o.name = name.value; });
    const diffs = h('div', { class: 'row', style: { alignItems: 'stretch', flexWrap: 'nowrap' } });
    const renderD = () => {
      clear(diffs);
      for (const [k, D] of Object.entries(DIFFICULTY)) {
        const c = h('button', { class: 'dcard' + (o.diff === k ? ' on' : '') }, h('b', {}, D.name), h('small', {}, D.desc));
        tap(c, () => { o.diff = k; renderD(); });
        diffs.appendChild(c);
      }
    };
    renderD();
    const seedRow = h('div', { class: 'row' });
    const renderS = () => {
      clear(seedRow);
      const a = h('button', { class: 'pbtn small ' + (o.seed === 1912 ? 'gold' : 'flat') }, 'Die Insel (Standard)');
      const b = h('button', { class: 'pbtn small ' + (o.seed !== 1912 ? 'gold' : 'flat') }, o.seed !== 1912 ? `Zufällige Insel #${o.seed}` : 'Zufällige Insel');
      tap(a, () => { o.seed = 1912; renderS(); });
      tap(b, () => { o.seed = 1000 + Math.floor(Math.random() * 98000); renderS(); });
      seedRow.append(a, b);
      if (o.seed !== 1912) seedRow.appendChild(h('div', { class: 'sub', style: { width: '100%', fontSize: '12px' } }, 'Eine neue Insel wird beim Start erzeugt. Das dauert ein paar Sekunden.'));
    };
    renderS();
    const next = h('button', { class: 'pbtn gold', style: { alignSelf: 'flex-end', marginTop: 'auto' } }, 'Weiter: Figur gestalten', icon('jump', 16));
    tap(next, () => { o.name = (o.name || '').trim() || 'Meine Insel'; this.creator(); });
    this.openPanel('Neue Welt',
      h('div', { class: 'sub' }, 'Name der Welt'), name,
      h('div', { class: 'sub', style: { marginTop: '6px' } }, 'Schwierigkeit'), diffs,
      h('div', { class: 'sub', style: { marginTop: '6px' } }, 'Insel'), seedRow, next);
  }

  // ---------------- Figur ----------------
  creator() {
    const app = this.app;
    const look = this.look = { ...(app.mods.DEFAULT_LOOK || DEFAULT_LOOK_FALLBACK), ...(this.look || {}) };
    let pname = this.pname || 'Ida';
    app.showPreviewAvatar(look);
    app.camMode = { type: 'avatar' };
    const body = h('div', { class: 'scroll', style: { flex: 1, paddingRight: '6px' } });
    const update = () => app.updatePreviewAvatar(look);
    const opt = (label, ctrl) => body.appendChild(h('div', { class: 'opt' }, h('div', {}, label), ctrl));
    const render = () => {
      clear(body);
      const nm = h('input', { class: 'txt', value: pname, maxlength: 18, style: { width: '170px' } });
      nm.addEventListener('input', () => { pname = this.pname = nm.value; });
      opt('Name', nm);
      const sx = h('div', { class: 'seg' });
      for (const [v, t] of [['w', 'Frau'], ['m', 'Mann']]) { const b = h('button', { class: look.sex === v ? 'on' : '' }, t); tap(b, () => { look.sex = v; if (v === 'w') look.beard = 0; update(); render(); }); sx.appendChild(b); }
      opt('Körper', sx);
      const rng = (k, min, max, step) => { const r = h('input', { type: 'range', class: 'rng', min, max, step, value: look[k] }); r.addEventListener('input', () => { look[k] = +r.value; update(); }); return r; };
      opt('Hautton', rng('skin', 0, 1, 0.01));
      opt('Größe', rng('height', 0.9, 1.1, 0.005));
      opt('Statur', rng('build', 0, 1, 0.01));
      const steps = (k, n, names) => { const s = h('div', { class: 'seg' }); for (let i = 0; i < n; i++) { const b = h('button', { class: look[k] === i ? 'on' : '' }, names ? names[i] : String(i + 1)); tap(b, () => { look[k] = i; update(); render(); }); s.appendChild(b); } return s; };
      opt('Gesicht', steps('face', 4));
      opt('Frisur', steps('hair', 6, ['Kurz', 'Zopf', 'Lang', 'Dutt', 'Wild', 'Glatze']));
      const sw = (k, cols) => { const r = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '230px' } }); for (const c of cols) { const b = h('button', { class: 'sw' + (look[k] === c ? ' on' : ''), style: { background: c } }); tap(b, () => { look[k] = c; update(); render(); }); r.appendChild(b); } return r; };
      opt('Haarfarbe', sw('hairColor', HAIR_COLORS));
      if (look.sex === 'm') opt('Bart', steps('beard', 5, ['Ohne', 'Stoppeln', 'Kinn', 'Voll', 'Lang']));
      opt('Augen', sw('eyes', EYE_COLORS));
    };
    render();
    const rnd = h('button', { class: 'pbtn flat small' }, 'Zufällig');
    tap(rnd, () => {
      const R = Math.random;
      look.sex = R() < 0.5 ? 'w' : 'm'; look.skin = +R().toFixed(2); look.height = +(0.92 + R() * 0.16).toFixed(3); look.build = +R().toFixed(2);
      look.face = Math.floor(R() * 4); look.hair = Math.floor(R() * 6); look.hairColor = HAIR_COLORS[Math.floor(R() * HAIR_COLORS.length)];
      look.beard = look.sex === 'm' ? Math.floor(R() * 5) : 0; look.eyes = EYE_COLORS[Math.floor(R() * EYE_COLORS.length)];
      update(); render();
    });
    const back = h('button', { class: 'pbtn flat small' }, 'Zurück');
    tap(back, () => { app.hidePreviewAvatar(); this.newWorld(); });
    const next = h('button', { class: 'pbtn gold' }, 'Weiter: Startstrand', icon('jump', 16));
    tap(next, () => { this.pname = (pname || '').trim() || 'Gestrandete'; app.hidePreviewAvatar(); this.spawnSelect(); });
    // eigenes, schmales Fenster rechts
    this.closePanel();
    app.camMode = { type: 'avatar' };
    const close = h('button', { class: 'closex' }, icon('close', 22));
    tap(close, () => { app.hidePreviewAvatar(); this.closePanel(); });
    const p = h('div', { class: 'leather panel', style: { width: 'min(400px,46vw)' } }, close, h('div', { class: 'paper' }, h('h2', { style: { paddingRight: '40px' } }, 'Deine Figur'), body, h('div', { class: 'row sb' }, h('div', { class: 'row' }, back, rnd), next)));
    this.panel = p;
    this.el.appendChild(p);
    // Seitenleiste ausblenden, damit die Figur Platz hat
    this.side.style.visibility = 'hidden';
    const restore = () => { this.side.style.visibility = ''; };
    p._restore = restore;
    const oldClose = this.closePanel.bind(this);
    this.closePanel = () => { restore(); this.closePanel = oldClose; oldClose(); };
  }

  // ---------------- Startstrand ----------------
  spawnSelect() {
    const app = this.app;
    const o = this.newOpts;
    const list = h('div', { class: 'scroll', style: { flex: 1 } });
    const spawns = o.seed === app.world.seed ? app.world.pois.spawns : null;
    let sel = 0;
    const render = () => {
      clear(list);
      if (!spawns) {
        list.appendChild(h('div', { class: 'sub' }, 'Die neue Insel wird gleich erzeugt. Du startest an ihrem ruhigsten Strand.'));
        return;
      }
      spawns.forEach((sp, i) => {
        const c = h('button', { class: 'dcard' + (sel === i ? ' on' : ''), style: { width: '100%', marginBottom: '6px' } }, h('b', {}, sp.name), h('small', {}, SPAWN_INFO[sp.name] || ''));
        tap(c, () => { sel = i; app.camMode = { type: 'spawn', x: sp.x, z: sp.z }; render(); });
        list.appendChild(c);
      });
      app.camMode = { type: 'spawn', x: spawns[sel].x, z: spawns[sel].z };
    };
    render();
    const back = h('button', { class: 'pbtn flat small' }, 'Zurück');
    tap(back, () => this.creator());
    const go = h('button', { class: 'pbtn gold' }, 'Spiel starten', icon('jump', 16));
    tap(go, () => {
      this.app.startNew({ name: o.name, diff: o.diff, seed: o.seed, look: this.look, playerName: this.pname, spawnIndex: spawns ? sel : 0 });
    });
    this.openPanel('Wo strandest du?', list, h('div', { class: 'row sb' }, back, go));
    if (spawns) app.camMode = { type: 'spawn', x: spawns[sel].x, z: spawns[sel].z };
  }
}
