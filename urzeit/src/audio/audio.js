// Urzeit – Ton-Zentrale. Alle Geräusche, Tierstimmen, Umgebungsklänge und die Musik werden im Code erzeugt
// (siehe sfx.js, creatures.js, ambience.js, music.js) und einmal als AudioBuffer vorberechnet.
//
//   import { Sound } from './audio/audio.js';
//   const sound = new Sound();
//   addEventListener('pointerdown', () => sound.unlock(), { once: true });   // iOS: erst nach einer Berührung hörbar
//   sound.setListener({ x, y, z }, yaw); sound.play('hieb_holz', { pos }); sound.creature('rex', 'bruell', { pos, scale: 1 });
//   sound.setAmbience({ biome, time, underwater, rain, nearWater, wind, inCave }); sound.setMusic('erkunden'); sound.update(dt);
//
// Signalweg:  Stimmen → (Tiefpass für Entfernung/hinten) → Panorama → SFX-Bus ┐
//             Umgebung (Teppiche + Ereignisse) ────────────────────────────── Umgebungs-Bus ┼→ Unterwasser-Tiefpass → Master
//             Hall-Sends → Faltungshall (selbst erzeugte Impulsantwort) ───────────────────┘
//             Musik → Musik-Bus (+ eigener Saal-Hall) → Master → Kompressor/Limiter → Soft-Clip → Ausgang
import { SFX, renderSfx, renderEntry } from './sfx.js';
import { renderCreature, CREATURE_REF, CREATURE_KINDS, KIND_VARIANTS, KIND_LEVEL, CREATURE_SPECIES } from './creatures.js';
import { AMB, Ambience } from './ambience.js';
import { Music, INST, renderInst, samplesFor } from './music.js';
import { makeIR, Rand } from './dsp.js';

// Ton-Rechner als Text (von build.mjs eingesetzt; in Node/Tests ohne Build fehlt er → alles auf dem Haupt-Thread)
const WORKER_SRC = typeof URZEIT_AUDIO_WORKER !== 'undefined' ? URZEIT_AUDIO_WORKER : null;
const NOOP = { stop() {}, setPos() {}, setVol() {}, setRate() {}, playing: false };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class Sound {
  // opts: { context (eigener/Offline-Kontext, z. B. für Tests), maxVoices, ignoreSilentSwitch (iOS: auch bei Stummschalter hörbar) }
  constructor(opts = {}) {
    this.opts = opts;
    this.ctx = null;
    this.cache = new Map();      // Schlüssel → AudioBuffer (Reihenfolge = zuletzt benutzt zuletzt; älteste fliegen bei Speicherknappheit raus)
    this.sizes = new Map();      // Schlüssel → Bytes
    this.memBudget = (opts.memoryMB || 56) * 1048576;
    this.raw = new Map();        // Schlüssel → { data, rate } (falls noch kein AudioBuffer möglich war)
    this.queue = []; this.queued = new Set();
    this.voices = []; this.lastStart = new Map();
    this.maxVoices = opts.maxVoices || 28;
    this.vol = { master: 1, music: 0.7, sfx: 1, ambience: 0.85 };
    this.lis = { x: 0, y: 0, z: 0, yaw: 0 };
    this.amb = new Ambience(this);
    this.music = new Music(this);
    this.budgetMs = 4;
    this.stats = { rendered: 0, renderMs: 0, bytes: 0, evicted: 0 };
    this.paused = false;
    this.worker = null; this.workerOk = false; this.inflight = new Map(); this.failed = new Set();
    this._prewarmList();
    if (opts.context) this._init(opts.context);
    else if (!opts.noWorker) this._startWorker();
  }

  // ---------- Start / iOS ----------
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try {
        const sess = navigator.audioSession; // Safari 16.4+: 'playback' = auch bei Stummschalter hörbar
        if (sess && this.opts.ignoreSilentSwitch !== false) sess.type = 'playback';
      } catch (e) { /* nicht unterstützt */ }
      let ctx; try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
      this._init(ctx);
      const resume = () => { if (this.ctx && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {}); };
      for (const ev of ['touchend', 'pointerup', 'keydown', 'click']) window.addEventListener(ev, resume, { passive: true });
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else resume(); });
      window.addEventListener('pageshow', resume);
    }
    const ctx = this.ctx;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    // stiller Puffer im Berührungs-Ereignis (alter iOS-Trick, schadet nicht)
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { /* */ }
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  _init(ctx) {
    this.ctx = ctx;
    const master = this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 10; comp.attack.value = 0.002; comp.release.value = 0.22;
    const clip = ctx.createWaveShaper(); const N = 2048, curve = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); curve[i] = a < 0.75 ? x : Math.sign(x) * (0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25)); }
    clip.curve = curve;
    master.connect(comp); comp.connect(clip); clip.connect(ctx.destination);
    this.comp = comp;
    // Welt (SFX + Umgebung) → Unterwasser-Filter → Master
    this.world = ctx.createGain(); this.uw = ctx.createBiquadFilter(); this.uw.type = 'lowpass'; this.uw.frequency.value = 20000; this.uw.Q.value = 0.7;
    this.world.connect(this.uw); this.uw.connect(master);
    this.busSfx = ctx.createGain(); this.busAmb = ctx.createGain(); this.busMusic = ctx.createGain();
    this.busSfx.connect(this.world); this.busAmb.connect(this.world); this.busMusic.connect(master);
    // Hall der Welt (Wald/Ebene, in Höhlen stärker)
    const r = new Rand(1912);
    const sr = ctx.sampleRate; // Faltungshall verlangt die Abtastrate des Kontexts
    this.rev = ctx.createConvolver(); this.rev.buffer = this._toBuffer({ data: makeIR(sr, 2.6, r, { pre: 0.015, rtLo: 2.2, rtHi: 0.9, early: 14, erSpan: 0.09 }), rate: sr });
    this.revIn = ctx.createGain(); this.revOut = ctx.createGain(); this.revOut.gain.value = 0.55;
    this.revIn.connect(this.rev); this.rev.connect(this.revOut); this.revOut.connect(this.world);
    // Saal-Hall für die Musik
    this.mrev = ctx.createConvolver(); this.mrev.buffer = this._toBuffer({ data: makeIR(sr, 3.4, r, { pre: 0.025, rtLo: 3.0, rtHi: 1.4, early: 10, erSpan: 0.06 }), rate: sr });
    this.mrevIn = ctx.createGain(); this.mrevIn.gain.value = 0.32; this.busMusic.connect(this.mrevIn); this.mrevIn.connect(this.mrev);
    const mrevOut = ctx.createGain(); mrevOut.gain.value = 0.9; this.mrev.connect(mrevOut); mrevOut.connect(master);
    this.music.attach(this.busMusic);
    this._applyVolumes(0);
    // Rohdaten, die vor dem Kontext entstanden sind, umwandeln
    for (const [k, v] of [...this.raw]) { this.raw.delete(k); this.stats.bytes -= this.sizes.get(k) || 0; this._store(k, v); }
  }

  // ---------- Lautstärken ----------
  setVolumes(v = {}) { for (const k of ['master', 'music', 'sfx', 'ambience']) if (typeof v[k] === 'number') this.vol[k] = v[k]; this._applyVolumes(0.08); }
  setVolume(v) { this.setVolumes(v); }   // Alias
  has(name) { return !!(SFX[name] || AMB[name]); }
  _applyVolumes(tau) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, q = (x) => clamp(x, 0, 1) ** 2, s = (p, v) => (tau ? p.setTargetAtTime(v, t, tau) : (p.value = v));
    s(this.master.gain, q(this.vol.master));
    s(this.busMusic.gain, q(this.vol.music) * 0.55 * (this.paused ? 0.6 : 1));
    s(this.busSfx.gain, q(this.vol.sfx) * 0.9 * (this.paused ? 0 : 1));
    s(this.busAmb.gain, q(this.vol.ambience) * 0.85 * (this.paused ? 0.15 : 1));
  }
  // Pause: Geräusche aus, Umgebung leise, Musik etwas leiser
  setPaused(p) { this.paused = !!p; this._applyVolumes(0.15); }

  // ---------- Puffer ----------
  _key(table, name, v) { return table + ':' + name + ':' + v; }
  _render(table, name, v) {
    const t0 = performance.now();
    let o = null;
    if (table === 'sfx') o = renderSfx(name, v);
    else if (table === 'amb') o = AMB[name] ? renderEntry(AMB[name], name, v) : null;
    else if (table === 'cr') { const [sp, kind] = name.split(':'); o = renderCreature(sp, kind, v); }
    else if (table === 'mus') o = renderInst(name, v);
    this.stats.rendered++; this.stats.renderMs += performance.now() - t0;
    return o;
  }
  _store(k, o) {
    const b = this._toBuffer(o);
    const bytes = (Array.isArray(o.data) ? o.data.length * o.data[0].length : o.data.length) * 4;
    if (b) this.cache.set(k, b); else this.raw.set(k, o);
    this.sizes.set(k, bytes); this.stats.bytes += bytes;
    // Speicherbudget: am längsten nicht benutzte Klänge verwerfen (laufende Stimmen behalten ihren Puffer)
    for (const [ok] of this.cache) {
      if (this.stats.bytes <= this.memBudget) break;
      if (ok === k) continue;
      this.cache.delete(ok); this.stats.bytes -= this.sizes.get(ok) || 0; this.sizes.delete(ok); this.stats.evicted++;
    }
    return b;
  }
  _toBuffer(o) {
    const chs = Array.isArray(o.data) ? o.data : [o.data];
    let b = null;
    try { b = new AudioBuffer({ numberOfChannels: chs.length, length: chs[0].length, sampleRate: o.rate }); }
    catch (e) { if (this.ctx) b = this.ctx.createBuffer(chs.length, chs[0].length, o.rate); }
    if (!b) return null;
    chs.forEach((c, i) => { if (b.copyToChannel) b.copyToChannel(c, i); else b.getChannelData(i).set(c); });
    return b;
  }
  // ---------- Ton-Rechner im Hintergrund ----------
  // Die Klänge werden in einem Web Worker berechnet (einzelne Laute brauchen 10–500 ms). Klappt das nicht
  // (z. B. wegen Sicherheitsregeln der Seite), rechnet alles wie früher auf dem Haupt-Thread.
  _startWorker() {
    if (!WORKER_SRC || typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = (e) => this._fromWorker(e.data);
      w.onerror = (e) => { e?.preventDefault?.(); this._stopWorker('Fehler'); };
      this.worker = w; this.workerT0 = performance.now();
    } catch (e) { this.worker = null; }
  }
  _stopWorker(why) {
    try { this.worker?.terminate(); } catch (e) { /* */ }
    this.worker = null; this.workerOk = false; this.stats.workerOff = why || true;
    for (const it of this.inflight.values()) this._enqueue(it.table, it.name, it.v, it.prio);
    this.inflight.clear();
  }
  _fromWorker(m) {
    if (!m) return;
    if (m.ready) { this.workerOk = true; return; }
    this.workerOk = true;
    this.inflight.delete(m.k);
    if (m.err) { this.failed.add(m.k); this.stats.workerErr = (this.stats.workerErr || 0) + 1; return; }
    this.stats.rendered++; this.stats.renderMs += m.ms || 0;
    if (m.o && !this.cache.has(m.k) && !this.raw.has(m.k)) this._store(m.k, m.o);
  }

  // Liefert AudioBuffer; sync = sofort berechnen, sonst einreihen und null
  _buffer(table, name, v, sync, prio = 3) {
    const k = this._key(table, name, v);
    const b = this.cache.get(k); if (b) { this.cache.delete(k); this.cache.set(k, b); return b; }
    if (this.raw.has(k)) { if (!this.ctx) return null; const o = this.raw.get(k); this.raw.delete(k); this.stats.bytes -= this.sizes.get(k) || 0; return this._store(k, o); }
    // Mit Hintergrund-Rechner nie auf dem Haupt-Thread rechnen: dringend einreihen, diesmal still bleiben
    if (this.worker) { this._enqueue(table, name, v, Math.max(prio, sync ? 4 : prio)); return null; }
    if (!sync) { this._enqueue(table, name, v, prio); return null; }
    const o = this._render(table, name, v); if (!o) return null;
    return this._store(k, o);
  }
  _enqueue(table, name, v, prio = 1) {
    const k = this._key(table, name, v);
    if (this.cache.has(k) || this.raw.has(k) || this.inflight.has(k) || this.failed.has(k)) return;
    if (this.queued.has(k)) { if (prio > 1) { const it = this.queue.find((q) => q.k === k); if (it && it.prio < prio) { it.prio = prio; this.queue.sort((a, b) => b.prio - a.prio); } } return; }
    this.queued.add(k); this.queue.push({ k, table, name, v, prio });
    if (prio > 1) this.queue.sort((a, b) => b.prio - a.prio);
  }
  _work(budgetMs) {
    if (this.worker) {
      // meldet sich der Rechner nicht, doch lieber selbst rechnen
      if (!this.workerOk && performance.now() - this.workerT0 > 6000) this._stopWorker('keine Antwort');
      else {
        while (this.queue.length && this.inflight.size < 2) {
          const it = this.queue[0];
          if (it.prio <= 1 && this.stats.bytes > this.memBudget * 0.85) break;
          this.queue.shift(); this.queued.delete(it.k);
          if (this.cache.has(it.k) || this.raw.has(it.k) || this.inflight.has(it.k)) continue;
          this.inflight.set(it.k, it);
          try { this.worker.postMessage({ k: it.k, table: it.table, name: it.name, v: it.v }); } catch (e) { this._stopWorker('post'); break; }
        }
        return;
      }
    }
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const it = this.queue[0];
      // Vorrat nur bis 85 % des Budgets füllen – angeforderte Klänge (prio > 1) immer
      if (it.prio <= 1 && this.stats.bytes > this.memBudget * 0.85) break;
      this.queue.shift(); this.queued.delete(it.k);
      if (this.cache.has(it.k) || this.raw.has(it.k)) continue;
      const o = this._render(it.table, it.name, it.v); if (o) this._store(it.k, o);
    }
  }
  // Alle Laute einer Tierart im Hintergrund vorbereiten (z. B. wenn sie in der Nähe erscheint) – vermeidet Ruckler
  // Auch Geräuschnamen möglich: prepare('zeitriss') (teure Klänge rechtzeitig vorbereiten). Mehrere: prepare(['a','b']).
  prepare(x) {
    if (Array.isArray(x)) { for (const n of x) this.prepare(n); return; }
    if (CREATURE_REF[x]) { for (const k of CREATURE_KINDS) for (let v = 0; v < KIND_VARIANTS[k]; v++) this._enqueue('cr', x + ':' + k, v, 3); return; }
    const e = SFX[x] || AMB[x]; if (!e) return;
    for (let v = 0; v < (e.vars || 1); v++) this._enqueue(SFX[x] ? 'sfx' : 'amb', x, v, 3);
  }
  // Vorberechnungs-Reihenfolge: Oberfläche, Spieler, Menü-Musik, häufige Umgebung, Tiere, Rest
  _prewarmList() {
    const P = (t, n, v, p) => this._enqueue(t, n, v, p);
    for (const n of ['ui_tipp', 'ui_auf', 'ui_zu', 'ui_ziehen', 'ui_ablegen', 'fehler']) P('sfx', n, 0, 1);
    for (const [i, a] of samplesFor('menue')) P('mus', i, a, 1);
    for (const n of ['schritt_gras', 'schritt_sand', 'schritt_stein', 'hieb_holz', 'hieb_stein', 'hieb_busch', 'aufheben', 'schwung', 'faust', 'treffer', 'schaden', 'sprung', 'landen'])
      for (let v = 0; v < (SFX[n].vars || 1); v++) P('sfx', n, v, 1);
    for (const n of ['amb_wind', 'amb_blaetter', 'amb_zikaden', 'amb_grillen', 'amb_vogel_sing', 'amb_brandung', 'amb_welle']) P('amb', n, 0, 1);
    for (const [i, a] of samplesFor('erkunden')) P('mus', i, a, 1);
    for (const sp of CREATURE_SPECIES) for (const k of ['ruf', 'bruell', 'angriff']) P('cr', sp + ':' + k, 0, 1);
    for (const n in SFX) for (let v = 0; v < (SFX[n].vars || 1); v++) P('sfx', n, v, 1);
    for (const n in AMB) for (let v = 0; v < (AMB[n].vars || 1); v++) P('amb', n, v, 1);
    for (const st of ['nacht', 'gefahr', 'kampf', 'ruhe', 'boss']) for (const [i, a] of samplesFor(st)) P('mus', i, a, 1);
    for (const sp of CREATURE_SPECIES) for (const k of CREATURE_KINDS) for (let v = 0; v < KIND_VARIANTS[k]; v++) P('cr', sp + ':' + k, v, 1);
  }
  // Alles (oder eine Auswahl) vorberechnen, z. B. während eines Ladebildschirms. onProgress(0..1)
  async preload(onProgress, sliceMs = 30) {
    const total = this.queue.length || 1;
    while (this.queue.length || this.inflight.size) { this._work(sliceMs); onProgress?.(1 - this.queue.length / total); await new Promise((r) => setTimeout(r, 0)); }
    onProgress?.(1);
  }
  // Rechenbudget pro update() (ms) für die Vorberechnung im Hintergrund
  setBudget(ms) { this.budgetMs = ms; }

  // ---------- Hörer ----------
  setListener(pos, yaw = 0) { if (pos) { this.lis.x = pos.x; this.lis.y = pos.y ?? this.lis.y; this.lis.z = pos.z; } this.lis.yaw = yaw; }
  _spatial(pos, ref) {
    const L = this.lis, dx = pos.x - L.x, dy = (pos.y ?? L.y) - L.y, dz = pos.z - L.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), dxz = Math.sqrt(dx * dx + dz * dz);
    const att = d <= ref ? 1 : ref / (ref + (d - ref));
    const maxD = ref * 40, far = d > maxD * 0.6 ? clamp(1 - (d - maxD * 0.6) / (maxD * 0.4), 0, 1) : 1;
    const s = Math.sin(L.yaw), c = Math.cos(L.yaw);
    const right = dxz > 1e-3 ? (dx * c - dz * s) / dxz : 0, front = dxz > 1e-3 ? (-dx * s - dz * c) / dxz : 1;
    const behind = front < 0 ? -front : 0;
    const pan = right * Math.min(1, dxz / 2) * 0.92;
    const lp = clamp(19000 / (1 + d / 45), 500, 19000) * (1 - 0.5 * behind * Math.min(1, dxz / 3));
    return { gain: att * far * (1 - 0.18 * behind), pan, lp: Math.max(400, lp), send: clamp(0.06 + d / (ref * 22), 0.06, 0.55), d };
  }

  // ---------- Abspielen ----------
  // name: siehe README.md; o: { pos, vol, rate, pan (nur 2D), loop } → Handle { stop(fade), setPos(pos), setVol(v), setRate(r) }
  play(name, o = {}) {
    const e = SFX[name] || AMB[name]; if (!e || !this.ctx) return NOOP;
    const table = SFX[name] ? 'sfx' : 'amb';
    const v = (e.vars || 1) > 1 ? Math.floor(Math.random() * e.vars) : 0;
    const rv = e.rv ?? 0.04;
    return this._voice({
      table, name, v, level: e.level ?? 0.8, ref: e.ref || 5, prio: o.prio ?? e.prio ?? 2, max: e.max || 4, loop: o.loop ?? !!e.loop,
      pos: o.pos, vol: o.vol ?? 1, rate: (o.rate ?? 1) * (rv ? 1 + rv * (Math.random() * 2 - 1) : 1), pan: o.pan, send: e.cat === 'ui' ? 0 : 1,
      bus: e.cat === 'world' && !o.pos ? this.busAmb : this.busSfx, ui: e.cat === 'ui',
    });
  }
  // Tierlaut. kind: 'ruf'|'bruell'|'angriff'|'schmerz'|'tod'|'schlaf'|'baby'; o: { pos, scale (0.3..1.8), vol, boss }
  creature(species, kind, o = {}) {
    if (!this.ctx) return NOOP;
    if (!CREATURE_REF[species]) species = 'raptor';
    let scale = clamp(o.scale ?? 1, 0.25, 2.2);
    if (scale <= 0.5 && (kind === 'ruf' || kind === 'bruell')) kind = 'baby';
    if (!KIND_VARIANTS[kind]) kind = 'ruf';
    const v = Math.floor(Math.random() * KIND_VARIANTS[kind]);
    const base = kind === 'baby' ? Math.pow(scale / 0.35, -0.35) : Math.pow(scale, -0.55);
    const rate = clamp(base * (1 + 0.05 * (Math.random() * 2 - 1)), 0.45, 2.4);
    const boss = !!o.boss || scale >= 1.6;
    const ref = CREATURE_REF[species] * Math.sqrt(Math.max(0.3, scale)) * (boss ? 1.6 : 1);
    const vol = (o.vol ?? 1) * KIND_LEVEL[kind] * (0.85 + 0.15 * Math.random());
    const h = this._voice({ table: 'cr', name: species + ':' + kind, v, level: 1, ref, prio: boss ? 6 : kind === 'bruell' || kind === 'tod' ? 4 : 3, max: 6, pos: o.pos, vol, rate, send: boss ? 2 : 1.2, bus: this.busSfx });
    // Bosse: eine Oktave tiefere Schicht darunter → gewaltiger, "Infraschall"-Gefühl
    if (boss && kind !== 'baby' && kind !== 'schlaf') this._voice({ table: 'cr', name: species + ':' + kind, v, level: 1, ref, prio: 6, max: 6, pos: o.pos, vol: vol * 0.45, rate: rate * 0.5, send: 1.5, bus: this.busSfx });
    return h;
  }
  _voice(o) {
    const ctx = this.ctx, now = ctx.currentTime;
    // gleiche Stimme gerade eben gestartet? (verhindert Phasing/Doppelauslösung)
    const lk = o.table + o.name, last = this.lastStart.get(lk) || -1;
    if (!o.loop && now - last < 0.03) return NOOP;
    let sp = null;
    if (o.pos) { sp = this._spatial(o.pos, o.ref); if (!o.loop && sp.gain * o.vol < 0.004) return NOOP; }
    // Stimmen-Begrenzung
    this.voices = this.voices.filter((v) => !v.done);
    const same = this.voices.filter((v) => v.lk === lk && !v.loop);
    if (!o.loop && same.length >= o.max) this._kill(same[0], 0.04);
    if (this.voices.length >= this.maxVoices) {
      let victim = null;
      for (const v of this.voices) if (!v.loop && v.prio <= o.prio && (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.t0 < victim.t0))) victim = v;
      if (!victim) return NOOP;
      this._kill(victim, 0.04);
    }
    const buf = this._buffer(o.table, o.name, o.v, true); if (!buf) return NOOP;
    this.lastStart.set(lk, now);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = !!o.loop;
    src.playbackRate.value = o.rate;
    const g = ctx.createGain(); let head = g;
    src.connect(g);
    let lp = null, pan = null, send = null;
    if (o.pos) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.value = sp.lp; g.connect(lp); head = lp; }
    if (o.pos || o.pan) {
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.value = o.pos ? sp.pan : clamp(o.pan, -1, 1); }
      else { pan = ctx.createPanner(); pan.panningModel = 'equalpower'; const p = o.pos ? sp.pan : o.pan; pan.setPosition(p, 0, 1 - Math.abs(p)); }
      head.connect(pan); head = pan;
    }
    head.connect(o.bus);
    if (o.send) { send = ctx.createGain(); send.gain.value = (sp ? sp.send : 0.08) * o.send; head.connect(send); send.connect(this.revIn); }
    const level = o.level * o.vol;
    const gain0 = level * (sp ? sp.gain : 1);
    if (o.loop) { g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain0, now + 0.25); src.start(now, Math.random() * buf.duration); }
    else { g.gain.value = gain0; src.start(now); }
    const v = { src, g, lp, pan, send, pos: o.pos ? { x: o.pos.x, y: o.pos.y, z: o.pos.z } : null, ref: o.ref, level, vol: 1, prio: o.prio, lk, loop: !!o.loop, t0: now, done: false, sendMul: o.send || 0, rate: o.rate };
    src.onended = () => { v.done = true; try { src.disconnect(); g.disconnect(); lp?.disconnect(); pan?.disconnect(); send?.disconnect(); } catch (e) { /* */ } };
    this.voices.push(v);
    const self = this;
    return {
      get playing() { return !v.done; },
      stop(fade = 0.12) { self._kill(v, fade); },
      setPos(p) { if (v.pos && p) { v.pos.x = p.x; v.pos.y = p.y; v.pos.z = p.z; } },
      setVol(x) { v.vol = x; self._updVoice(v, 0.05); },
      setRate(r) { if (!v.done) src.playbackRate.setTargetAtTime(v.rate * r, ctx.currentTime, 0.05); },
    };
  }
  _kill(v, fade) {
    if (v.done) return; v.done = true;
    const t = this.ctx.currentTime;
    try { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + fade); v.src.stop(t + fade + 0.02); } catch (e) { /* */ }
  }
  _updVoice(v, tau = 0.06) {
    if (v.done) return;
    const t = this.ctx.currentTime;
    if (!v.pos) { v.g.gain.setTargetAtTime(v.level * v.vol, t, tau); return; }
    const sp = this._spatial(v.pos, v.ref);
    v.g.gain.setTargetAtTime(v.level * v.vol * sp.gain, t, tau);
    v.lp.frequency.setTargetAtTime(sp.lp, t, tau);
    if (v.pan.pan) v.pan.pan.setTargetAtTime(sp.pan, t, tau);
    if (v.send) v.send.gain.setTargetAtTime(sp.send * v.sendMul, t, tau);
  }
  stopAll(fade = 0.2) { for (const v of this.voices) this._kill(v, fade); this.voices = []; }

  // Umgebungs-Ereignis (2D, zufällige Richtung) – nur wenn schon vorberechnet
  _ambEvent(name, o) {
    const table = o.table || 'amb', e = (table === 'amb' ? AMB : SFX)[name]; if (!e) return;
    const v = Math.floor(Math.random() * (e.vars || 1)), b = this._buffer(table, name, v, false, 2); if (!b) return;
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = o.rate || 1;
    const g = ctx.createGain(); g.gain.value = (o.vol ?? 0.3) * (e.level ?? 0.7);
    let head = g; src.connect(g);
    if (o.lp && o.lp < 15000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; head.connect(f); head = f; }
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); head.connect(p); head = p; }
    head.connect(this.busAmb);
    const s = ctx.createGain(); s.gain.value = o.send ?? 0.25; head.connect(s); s.connect(this.revIn);
    src.start(); src.onended = () => { try { src.disconnect(); g.disconnect(); head.disconnect(); s.disconnect(); } catch (e) { /* */ } };
  }
  // ferner Tierruf (Umgebung): leise, dumpf, viel Hall
  _distantCreature(sp, kind) {
    const v = Math.floor(Math.random() * KIND_VARIANTS[kind]), b = this._buffer('cr', sp + ':' + kind, v, false, 2); if (!b) return;
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = 0.92 + Math.random() * 0.12;
    const g = ctx.createGain(); g.gain.value = 0.1 + Math.random() * 0.14;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700 + Math.random() * 1200;
    src.connect(g); g.connect(f); let head = f;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; head.connect(p); head = p; }
    head.connect(this.busAmb);
    const s = ctx.createGain(); s.gain.value = 0.7; head.connect(s); s.connect(this.revIn);
    src.start(); src.onended = () => { try { src.disconnect(); g.disconnect(); f.disconnect(); head.disconnect(); s.disconnect(); } catch (e) { /* */ } };
  }

  // ---------- Umgebung und Musik ----------
  setAmbience(p) { this.amb.set(p); }
  setMusic(state, opts) { this.music.set(state, opts); }

  // ---------- jede Runde ----------
  update(dt = 0.016) {
    this._work(this.budgetMs);
    const ctx = this.ctx; if (!ctx) return;
    const p = this.amb.p, t = ctx.currentTime;
    // Unterwasser: alles dumpf; Höhle: mehr Hall
    const uwF = p.underwater ? 520 : 20000, revG = p.inCave ? 1.6 : p.underwater ? 0.9 : 0.55;
    if (this._uwF !== uwF) { this.uw.frequency.setTargetAtTime(uwF, t, p.underwater ? 0.05 : 0.15); this._uwF = uwF; }
    if (this._revG !== revG) { this.revOut.gain.setTargetAtTime(revG, t, 0.5); this._revG = revG; }
    this.amb.update(dt);
    this.music.update(dt);
    this._spT = (this._spT || 0) + dt;
    if (this._spT > 0.033) { this._spT = 0; for (const v of this.voices) if (v.pos && !v.done) this._updVoice(v); }
  }
}

export { SFX, AMB, INST, CREATURE_SPECIES, CREATURE_KINDS };
