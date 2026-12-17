// Urzeit – Geräusch-Rezepte. Jedes Rezept rechnet einen Klang einmal vor (Float32Array oder [L, R]).
// Eintrag: { fn(r, rate) → Puffer, rate, vars (Anzahl Varianten), level (0..1), ref (m, volle Lautstärke),
//           loop (Schleife), prio (Stimmen-Vorrang), max (gleichzeitige Instanzen), rv (Tonhöhen-Streuung) }
import {
  Rand, buf, mix, norm, finish, drive, gain, noiseBand, thud, struck, crackle, addBubble, whoosh, creak, pluck,
  fmBell, fdnReverb, vocal, curve, smoothRand, white, brown, pink, Biquad, SVF, OnePole, filt, makeLoop, makeLoopSt, mtof, TAU, clamp,
} from './dsp.js';

const S = {};
const def = (name, o, fn) => { S[name] = { rate: 32000, vars: 1, level: 0.8, ref: 5, prio: 2, max: 4, rv: 0.04, ...o, fn }; };

// ---------- kleine Bausteine ----------
const tick = (rate, r, f = 1800, d = 0.05) => struck(rate, d, [[f, d * 0.4, 1], [f * 1.72, d * 0.25, 0.4], [f * 2.9, d * 0.15, 0.2]], r, { exc: 0.0008 });
const wood = (rate, r, base = 200, len = 0.3, bright = 1) => struck(rate, len, [[base, len * 0.4, 1], [base * 2.3, len * 0.3, 0.7 * bright], [base * 4.1, len * 0.22, 0.45 * bright], [base * 6.8, len * 0.15, 0.25 * bright]], r, { exc: 0.003, lp: 4000 });
const metal = (rate, r, base = 520, len = 1.2, amp = 1) => struck(rate, len, [[base, len, amp], [base * 2.56, len * 0.75, 0.7 * amp], [base * 4.25, len * 0.55, 0.5 * amp], [base * 6.1, len * 0.42, 0.35 * amp], [base * 8.8, len * 0.3, 0.22 * amp]], r, { exc: 0.0015 });
const rustle = (rate, r, d, f = 3500, dens = 500) => { const x = crackle(rate, d, r, { density: dens, f, q: 0.7, env: [[0, 0], [d * 0.15, 1], [d, 0]] }); mix(x, noiseBand(rate, d, r, { type: 'hp', f: f * 0.6, env: [[0, 0], [d * 0.2, 1], [d, 0]] }), 0, rate, 0.25); return x; };
const env = (d, a = 0.005, s = 0.3) => [[0, 0], [a, 1], [d * s, 0.5], [d, 0]];
const breath = (rate, r, d, f, inh = false, q = 1.1) => noiseBand(rate, d, r, { color: 'pink', f, q, order: 2, env: inh ? [[0, 0], [d * 0.7, 1], [d, 0]] : [[0, 0], [d * 0.12, 1], [d, 0]], envMode: 'cos' });
// Menschliche Kurzlaute (Grunzen) – mit rate 1.15–1.25 abspielen für höhere Stimmen
const grunt = (rate, r, d, f0s, o = {}) => vocal({
  rate, r, dur: d, wave: 'saw', tilt: 2200, f0: f0s, amp: o.amp || [[0, 0], [0.02, 1], [d * 0.6, 0.7], [d, 0]],
  formA: o.form || [[640, 90, 0], [1190, 110, -3], [2390, 170, -9], [3300, 250, -14]], rough: [[0, o.rough ?? 0.2]], roughHz: 40,
  rasp: [[0, o.rasp ?? 0.25]], breath: [[0, o.breath ?? 0.35]], breathF: 1400, jitter: 0.02, drive: o.drive ?? 1.3, direct: 0.05,
});
function stereo(fnL, fnR) { return [fnL(), fnR()]; }

// ---------- Schritte (Spieler, 2D) ----------
function step(r, rate, kind) {
  const d = 0.34, out = buf(d, rate);
  const heel = { gras: 95, sand: 80, stein: 140, schnee: 100, wasser: 90, holz: 170, matsch: 70 }[kind];
  mix(out, thud(rate, { f0: heel * 1.7, f1: heel, dur: 0.14, decay: 0.022 }), 0, rate, kind === 'holz' ? 0.35 : 0.5);
  const t0 = r.range(0, 0.012);
  switch (kind) {
    case 'gras':
      mix(out, noiseBand(rate, 0.24, r, { f: r.range(2600, 4200), q: 0.6, env: [[0, 0], [0.012, 1], [0.06, 0.45], [0.24, 0]] }), t0, rate, 0.55);
      mix(out, crackle(rate, 0.22, r, { density: 260, f: 3600, q: 0.8, env: [[0, 1], [0.22, 0]] }), t0 + 0.01, rate, 0.7);
      break;
    case 'sand':
      mix(out, crackle(rate, 0.28, r, { density: 3200, f: 2200, q: 0.5, decay: 0.0006, env: [[0, 0], [0.02, 1], [0.1, 0.6], [0.28, 0]] }), t0, rate, 0.8);
      mix(out, noiseBand(rate, 0.25, r, { type: 'lp', f: 1600, env: [[0, 0], [0.02, 1], [0.25, 0]] }), t0, rate, 0.4);
      break;
    case 'stein':
      mix(out, tick(rate, r, r.range(1700, 2300), 0.06), t0, rate, 0.45);
      mix(out, crackle(rate, 0.16, r, { density: 700, f: 4200, q: 0.9, env: [[0, 1], [0.16, 0]] }), t0 + 0.01, rate, 0.6);
      mix(out, noiseBand(rate, 0.18, r, { f: 2500, q: 0.8, env: [[0, 0], [0.01, 1], [0.18, 0]] }), t0 + 0.02, rate, 0.25);
      break;
    case 'schnee': {
      const c = crackle(rate, 0.3, r, { density: 1800, f: 1700, q: 0.6, decay: 0.001, env: [[0, 0], [0.03, 1], [0.12, 0.9], [0.3, 0]] });
      mix(out, c, t0, rate, 0.9);
      mix(out, noiseBand(rate, 0.25, r, { f: 900, q: 0.7, env: [[0, 0], [0.04, 1], [0.25, 0]] }), t0, rate, 0.35);
      break;
    }
    case 'wasser':
      mix(out, noiseBand(rate, 0.28, r, { f: r.range(1200, 1800), q: 0.5, env: [[0, 0], [0.01, 1], [0.08, 0.5], [0.28, 0]] }), t0, rate, 0.7);
      for (let k = 0; k < 9; k++) addBubble(out, rate, t0 + r.range(0.01, 0.2), r.range(400, 1600), r.range(0.1, 0.35), r.range(0.006, 0.015));
      break;
    case 'holz':
      mix(out, wood(rate, r, r.range(190, 230), 0.25), t0, rate, 0.8);
      mix(out, noiseBand(rate, 0.08, r, { f: 3000, q: 0.8, env: [[0, 1], [0.08, 0]] }), t0, rate, 0.2);
      break;
    case 'matsch': {
      const x = noiseBand(rate, 0.3, r, { color: 'pink', fpts: [[0, 300], [0.08, 1300], [0.3, 450]], q: 3.5, env: [[0, 0], [0.02, 1], [0.15, 0.7], [0.3, 0]] });
      mix(out, x, t0, rate, 0.9);
      for (let k = 0; k < 4; k++) addBubble(out, rate, t0 + r.range(0.05, 0.22), r.range(180, 420), r.range(0.15, 0.35), 0.02);
      break;
    }
  }
  return out;
}
for (const k of ['gras', 'sand', 'stein', 'schnee', 'wasser', 'holz', 'matsch']) def('schritt_' + k, { vars: 4, level: 0.42, ref: 3, prio: 1, max: 3, rv: 0.06 }, (r, rate) => step(r, rate, k));

// ---------- Bewegung ----------
def('sprung', { vars: 2, level: 0.5, ref: 3 }, (r, rate) => {
  const out = buf(0.4, rate);
  mix(out, whoosh(rate, 0.28, r, { f0: 300, f1: 1000, f2: 400 }), 0, rate, 0.5);
  mix(out, breath(rate, r, 0.16, 1100, false, 1.3), 0.02, rate, 0.45);
  mix(out, grunt(rate, r, 0.1, [[0, 150], [0.1, 130]], { breath: 0.6, drive: 1 }), 0.02, rate, 0.2);
  return out;
});
def('landen', { vars: 2, level: 0.6, ref: 4 }, (r, rate) => {
  const out = buf(0.45, rate);
  mix(out, thud(rate, { f0: 120, f1: 50, dur: 0.35, decay: 0.06 }), 0, rate, 1);
  mix(out, crackle(rate, 0.15, r, { density: 350, f: 3000, env: [[0, 1], [0.15, 0]] }), 0.01, rate, 0.4);
  mix(out, noiseBand(rate, 0.25, r, { type: 'lp', f: 1500, env: [[0, 0], [0.01, 1], [0.25, 0]] }), 0, rate, 0.35);
  return out;
});
def('schwimmen', { vars: 3, level: 0.5, ref: 4, max: 2 }, (r, rate) => {
  const d = 0.6, out = buf(d, rate);
  mix(out, noiseBand(rate, d, r, { fpts: [[0, 500], [0.2, 1800], [d, 800]], q: 0.8, env: [[0, 0], [0.15, 1], [d, 0]], envMode: 'cos' }), 0, rate, 0.7);
  mix(out, noiseBand(rate, d, r, { type: 'lp', f: 350, env: [[0, 0], [0.2, 1], [d, 0]] }), 0, rate, 0.4);
  for (let k = 0; k < 12; k++) addBubble(out, rate, r.range(0.05, 0.45), r.range(500, 1800), r.range(0.05, 0.2), 0.008);
  return out;
});
def('platsch', { vars: 2, level: 0.85, ref: 6 }, (r, rate) => {
  const out = buf(1.4, rate);
  mix(out, noiseBand(rate, 0.04, r, { type: 'hp', f: 600, env: [[0, 1], [0.04, 0]] }), 0, rate, 0.6);
  mix(out, noiseBand(rate, 0.7, r, { type: 'lp', f: 3200, env: [[0, 0], [0.01, 1], [0.12, 0.6], [0.7, 0]] }), 0, rate, 0.8);
  mix(out, thud(rate, { f0: 140, f1: 60, dur: 0.3, decay: 0.07 }), 0, rate, 0.5);
  for (let k = 0; k < 28; k++) addBubble(out, rate, r.range(0.02, 0.8), r.range(250, 1300), r.range(0.1, 0.4), r.range(0.01, 0.03));
  for (let k = 0; k < 14; k++) addBubble(out, rate, r.range(0.4, 1.25), r.range(1800, 4200), r.range(0.04, 0.15), 0.006, 2);
  return out;
});
def('auftauchen', { vars: 2, level: 0.75, ref: 4 }, (r, rate) => {
  const out = buf(1.0, rate);
  mix(out, noiseBand(rate, 0.45, r, { fpts: [[0, 1800], [0.45, 700]], q: 0.6, env: [[0, 0], [0.02, 1], [0.45, 0]] }), 0, rate, 0.6);
  for (let k = 0; k < 10; k++) addBubble(out, rate, r.range(0.2, 0.9), r.range(1500, 3500), r.range(0.05, 0.15), 0.006, 2);
  mix(out, breath(rate, r, 0.4, 1500, true, 1.4), 0.15, rate, 0.75);
  mix(out, grunt(rate, r, 0.12, [[0, 170], [0.12, 210]], { breath: 1.2, drive: 1, rough: 0 }), 0.48, rate, 0.15);
  return out;
});
def('ertrinken', { vars: 1, level: 0.75, ref: 4 }, (r, rate) => {
  const d = 2.0, out = buf(d, rate);
  const v = grunt(rate, r, 1.3, [[0, 150], [0.5, 180], [1.3, 110]], { rough: 0.8, rasp: 0.5, breath: 0.4 });
  filt(v, rate, 'lp', 600); norm(v);
  mix(out, v, 0.1, rate, 0.6);
  for (let k = 0; k < 60; k++) addBubble(out, rate, r.range(0, 1.8), r.range(200, 900), r.range(0.2, 0.7), r.range(0.015, 0.04));
  filt(out, rate, 'lp', 1400);
  return out;
});

// ---------- Abbauen ----------
def('hieb_holz', { vars: 3, level: 0.8, ref: 6, rv: 0.05 }, (r, rate) => {
  const out = buf(0.5, rate), b = r.range(160, 210);
  mix(out, struck(rate, 0.45, [[b, 0.14, 1], [b * 2.25, 0.1, 0.8], [b * 4.1, 0.08, 0.55], [b * 6.9, 0.05, 0.35], [b * 11, 0.03, 0.2]], r, { exc: 0.004 }), 0, rate, 0.8);
  mix(out, noiseBand(rate, 0.06, r, { f: 2600, q: 0.6, env: [[0, 1], [0.06, 0]] }), 0, rate, 0.6);
  mix(out, thud(rate, { f0: 160, f1: 80, dur: 0.15, decay: 0.03 }), 0, rate, 0.5);
  mix(out, crackle(rate, 0.12, r, { density: 400, f: 2200 }), 0.01, rate, 0.25);
  return out;
});
def('hieb_stein', { vars: 3, level: 0.75, ref: 6 }, (r, rate) => {
  const out = buf(0.55, rate), b = r.range(1900, 2400);
  mix(out, struck(rate, 0.5, [[b, 0.22, 0.6], [b * 1.62, 0.16, 0.45], [b * 2.45, 0.11, 0.3], [b * 3.4, 0.07, 0.2]], r, { exc: 0.0008 }), 0, rate, 0.5);
  mix(out, crackle(rate, 0.25, r, { density: 2600, f: 3000, q: 0.6, env: [[0, 1], [0.25, 0]] }), 0.003, rate, 0.7);
  mix(out, thud(rate, { f0: 200, f1: 90, dur: 0.15, decay: 0.025 }), 0, rate, 0.5);
  return out;
});
def('hieb_busch', { vars: 3, level: 0.6, ref: 5 }, (r, rate) => {
  const out = buf(0.5, rate);
  mix(out, rustle(rate, r, 0.42, 3800, 900), 0, rate, 0.9);
  mix(out, tick(rate, r, r.range(1300, 1800), 0.03), r.range(0.02, 0.1), rate, 0.4);
  return out;
});
def('hieb_fleisch', { vars: 3, level: 0.75, ref: 5 }, (r, rate) => {
  const out = buf(0.4, rate);
  mix(out, thud(rate, { f0: 150, f1: 60, dur: 0.25, decay: 0.05 }), 0, rate, 0.9);
  mix(out, noiseBand(rate, 0.25, r, { color: 'pink', fpts: [[0, 1600], [0.25, 380]], q: 2, env: [[0, 0], [0.005, 1], [0.25, 0]] }), 0, rate, 0.8);
  mix(out, crackle(rate, 0.15, r, { density: 300, f: 1200, q: 0.6 }), 0.01, rate, 0.3);
  return out;
});
def('hieb_leer', { vars: 3, level: 0.5, ref: 4 }, (r, rate) => whoosh(rate, 0.3, r, { f0: 300, f1: r.range(1100, 1500), f2: 500 }));
def('baum_faellt', { vars: 2, level: 0.95, ref: 14, prio: 3, max: 2, rate: 32000 }, (r, rate) => {
  const out = buf(4.6, rate);
  const c = creak(rate, 1.5, r, { pulse: [[0, 22], [1.5, 75]], env: [[0, 0], [0.2, 0.4], [1.3, 1], [1.5, 0.3]], modes: [[210, 0.07, 1], [470, 0.05, 0.8], [910, 0.04, 0.5], [1750, 0.02, 0.3]] });
  mix(out, norm(c), 0, rate, 0.55);
  for (const t of [0.35, 0.9, 1.3, 1.45]) { mix(out, noiseBand(rate, 0.08, r, { f: r.range(1500, 2600), q: 0.6, env: [[0, 1], [0.08, 0]] }), t, rate, r.range(0.4, 0.7)); mix(out, wood(rate, r, r.range(150, 230), 0.2), t, rate, 0.4); }
  mix(out, noiseBand(rate, 1.6, r, { type: 'hp', f: 1500, env: [[0, 0], [1.2, 1], [1.6, 0]], envMode: 'cos' }), 1.1, rate, 0.45);
  mix(out, whoosh(rate, 1.3, r, { f0: 150, f1: 700, f2: 250, peak: 0.85 }), 1.3, rate, 0.45);
  const T = 2.55;
  mix(out, thud(rate, { f0: 75, f1: 30, dur: 1.4, decay: 0.32, fdec: 0.12 }), T, rate, 1.2);
  mix(out, crackle(rate, 0.8, r, { density: 2400, f: 1900, q: 0.5, env: [[0, 1], [0.8, 0]] }), T, rate, 0.8);
  mix(out, noiseBand(rate, 1.6, r, { type: 'hp', f: 2800, env: [[0, 0.8], [1.6, 0]] }), T + 0.05, rate, 0.35);
  for (const t of [0.35, 0.62]) mix(out, thud(rate, { f0: 110, f1: 45, dur: 0.4, decay: 0.08 }), T + t, rate, 0.45);
  return drive(out, 1.4);
});
def('aufheben', { vars: 2, level: 0.5, ref: 3, prio: 1 }, (r, rate) => {
  const out = buf(0.25, rate);
  mix(out, noiseBand(rate, 0.12, r, { f: 3000, q: 0.8, env: [[0, 0], [0.01, 1], [0.12, 0]] }), 0, rate, 0.5);
  mix(out, vocal({ rate, r, dur: 0.07, wave: 'sine', f0: [[0, 520], [0.07, 880]], amp: [[0, 0], [0.005, 1], [0.07, 0]] }), 0.06, rate, 0.45);
  return out;
});

// ---------- Kampf ----------
def('faust', { vars: 3, level: 0.75, ref: 5 }, (r, rate) => {
  const out = buf(0.28, rate);
  mix(out, thud(rate, { f0: 160, f1: 70, dur: 0.2, decay: 0.035 }), 0, rate, 1);
  mix(out, noiseBand(rate, 0.05, r, { f: 1800, q: 0.7, env: [[0, 1], [0.05, 0]] }), 0, rate, 0.5);
  return out;
});
def('schwung', { vars: 3, level: 0.55, ref: 4, rv: 0.08 }, (r, rate) => whoosh(rate, r.range(0.28, 0.36), r, { f0: 350, f1: r.range(1300, 1800), f2: 500, q: 1.6 }));
def('treffer', { vars: 3, level: 0.8, ref: 6, prio: 3 }, (r, rate) => {
  const out = buf(0.38, rate);
  mix(out, thud(rate, { f0: 130, f1: 55, dur: 0.3, decay: 0.05 }), 0, rate, 1);
  mix(out, crackle(rate, 0.1, r, { density: 1300, f: 2500, env: [[0, 1], [0.1, 0]] }), 0, rate, 0.5);
  mix(out, noiseBand(rate, 0.06, r, { f: 1400, q: 0.7, env: [[0, 1], [0.06, 0]] }), 0, rate, 0.5);
  return out;
});
def('treffer_hart', { vars: 2, level: 0.9, ref: 8, prio: 3 }, (r, rate) => {
  const out = buf(0.7, rate);
  mix(out, thud(rate, { f0: 95, f1: 38, dur: 0.6, decay: 0.12 }), 0, rate, 1.2);
  mix(out, crackle(rate, 0.2, r, { density: 2200, f: 2000, env: [[0, 1], [0.2, 0]] }), 0, rate, 0.7);
  mix(out, struck(rate, 0.4, [[1150, 0.15, 1], [2700, 0.1, 0.6]], r), 0, rate, 0.15);
  mix(out, noiseBand(rate, 0.1, r, { type: 'lp', f: 2500, env: [[0, 1], [0.1, 0]] }), 0, rate, 0.6);
  return drive(out, 1.5);
});
def('bogen_spannen', { vars: 2, level: 0.55, ref: 4 }, (r, rate) => {
  const out = buf(0.8, rate);
  mix(out, norm(creak(rate, 0.7, r, { pulse: [[0, 45], [0.7, 140]], env: [[0, 0], [0.05, 0.6], [0.6, 1], [0.7, 0]], modes: [[300, 0.04, 1], [650, 0.03, 0.8], [1400, 0.02, 0.5], [2600, 0.015, 0.3]] })), 0.02, rate, 0.8);
  mix(out, noiseBand(rate, 0.7, r, { f: 2200, q: 2, env: [[0, 0], [0.6, 1], [0.7, 0]] }), 0.02, rate, 0.12);
  return out;
});
def('pfeil_los', { vars: 2, level: 0.75, ref: 6 }, (r, rate) => {
  const out = buf(0.6, rate);
  mix(out, norm(pluck(rate, r.range(100, 125), 0.5, r, { t60: 0.3, bright: 0.95, pick: 0.08 })), 0, rate, 0.9);
  mix(out, thud(rate, { f0: 200, f1: 90, dur: 0.1, decay: 0.02 }), 0, rate, 0.4);
  mix(out, whoosh(rate, 0.25, r, { f0: 900, f1: 2800, f2: 1200, peak: 0.25 }), 0.01, rate, 0.4);
  return out;
});
def('pfeil_trifft', { vars: 3, level: 0.75, ref: 6 }, (r, rate) => {
  const out = buf(0.4, rate);
  mix(out, wood(rate, r, r.range(300, 360), 0.2), 0, rate, 0.7);
  mix(out, thud(rate, { f0: 180, f1: 80, dur: 0.15, decay: 0.03 }), 0, rate, 0.7);
  const v = norm(pluck(rate, 85, 0.35, r, { t60: 0.2, bright: 0.3 })); mix(out, v, 0.005, rate, 0.25);
  return out;
});
def('pfeil_vorbei', { vars: 2, level: 0.6, ref: 3 }, (r, rate) => noiseBand(rate, 0.32, r, { fpts: [[0, 3400], [0.32, 1100]], q: 3, order: 2, env: [[0, 0], [0.13, 1], [0.32, 0]], envMode: 'cos' }));
def('schleuder', { vars: 2, level: 0.65, ref: 5 }, (r, rate) => {
  const d = 0.55, out = buf(0.8, rate);
  const w = noiseBand(rate, d, r, { fpts: [[0, 600], [d, 1100]], q: 2.2, env: [[0, 0], [d * 0.9, 1], [d, 0.3]] });
  let ph = 0; for (let i = 0; i < w.length; i++) { const t = i / rate; ph += (5 + 6 * t / d) / rate; w[i] *= 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(TAU * ph), 2); }
  mix(out, w, 0, rate, 0.8);
  mix(out, struck(rate, 0.08, [[650, 0.02, 1], [1450, 0.015, 0.6]], r), d - 0.02, rate, 0.5);
  mix(out, whoosh(rate, 0.22, r, { f0: 1200, f1: 2400, f2: 900, peak: 0.2 }), d, rate, 0.4);
  return out;
});
def('armbrust', { vars: 2, level: 0.8, ref: 8 }, (r, rate) => {
  const out = buf(0.6, rate);
  mix(out, struck(rate, 0.06, [[2800, 0.03, 1], [4500, 0.02, 0.6]], r), 0, rate, 0.4);
  mix(out, norm(pluck(rate, r.range(70, 82), 0.4, r, { t60: 0.22, bright: 0.7, pick: 0.1 })), 0.025, rate, 1);
  mix(out, thud(rate, { f0: 150, f1: 70, dur: 0.18, decay: 0.035 }), 0.025, rate, 0.7);
  mix(out, whoosh(rate, 0.22, r, { f0: 700, f1: 2200, f2: 900, peak: 0.2 }), 0.03, rate, 0.35);
  return out;
});
function gun(r, rate, o) {
  const dry = buf(0.5, rate);
  mix(dry, noiseBand(rate, 0.004, r, { type: 'hp', f: 1200, env: [[0, 1], [0.004, 0.2]] }), 0, rate, 1.0);
  mix(dry, noiseBand(rate, o.body, r, { type: 'lp', f: o.lp, env: [[0, 1], [0.005, 0.9], [o.body * 0.3, 0.25], [o.body, 0]] }), 0, rate, 0.9);
  mix(dry, thud(rate, { f0: o.f0, f1: o.f0 * 0.4, dur: o.body * 1.2, decay: o.body * 0.25 }), 0, rate, 0.9);
  drive(dry, 2.2);
  const wet = fdnReverb(dry, rate, { time: o.tail, wet: 0.5, damp: 2200, size: 1.6, pre: 0.02 });
  const out = buf(o.len, rate);
  mix(out, wet, 0, rate, 1);
  const echo = filt(dry.slice(), rate, 'lp', 1100);
  o.echoes.forEach((t, k) => mix(out, echo, t, rate, 0.28 / (k + 1)));
  return out;
}
def('revolver', { vars: 2, level: 1.0, ref: 25, prio: 4, max: 3, rate: 44100 }, (r, rate) => gun(r, rate, { body: 0.12, lp: 2800, f0: 160, tail: 1.4, echoes: [0.33, 0.74], len: 1.9 }));
def('gewehr', { vars: 2, level: 1.0, ref: 35, prio: 4, max: 3, rate: 44100 }, (r, rate) => gun(r, rate, { body: 0.18, lp: 2200, f0: 120, tail: 2.0, echoes: [0.45, 1.05, 1.62], len: 2.6 }));
def('nachladen', { vars: 2, level: 0.6, ref: 4, rate: 44100 }, (r, rate) => {
  const out = buf(0.85, rate);
  const clack = (t, f, a) => { mix(out, metal(rate, r, f, 0.08, 1), t, rate, a); mix(out, noiseBand(rate, 0.03, r, { f: 3500, q: 1, env: [[0, 1], [0.03, 0]] }), t, rate, a * 0.6); };
  const slide = (t, f0, f1) => mix(out, noiseBand(rate, 0.11, r, { fpts: [[0, f0], [0.11, f1]], q: 1.5, env: [[0, 0], [0.02, 1], [0.11, 0]] }), t, rate, 0.4);
  clack(0.0, 1900, 0.6); slide(0.1, 2200, 3200); clack(0.22, 2300, 0.5);
  mix(out, metal(rate, r, 4800, 0.2, 0.5), 0.3, rate, 0.15);
  slide(0.45, 3200, 2200); clack(0.57, 1700, 0.8);
  return out;
});
def('klick_leer', { vars: 2, level: 0.5, ref: 3, rate: 44100 }, (r, rate) => { const out = buf(0.12, rate); mix(out, metal(rate, r, 2500, 0.04, 1), 0, rate, 1); mix(out, thud(rate, { f0: 300, f1: 200, dur: 0.05, decay: 0.01 }), 0, rate, 0.3); return out; });
def('schaden', { vars: 3, level: 0.75, ref: 4, prio: 3 }, (r, rate) => {
  const out = buf(0.4, rate);
  mix(out, thud(rate, { f0: 120, f1: 60, dur: 0.2, decay: 0.04 }), 0, rate, 0.6);
  const f = r.range(140, 160);
  mix(out, grunt(rate, r, 0.2, [[0, f], [0.06, f * 1.1], [0.2, f * 0.85]]), 0.01, rate, 0.8);
  return out;
});
def('schaden_schwer', { vars: 2, level: 0.85, ref: 5, prio: 4 }, (r, rate) => {
  const out = buf(0.75, rate);
  mix(out, thud(rate, { f0: 90, f1: 40, dur: 0.45, decay: 0.1 }), 0, rate, 1);
  mix(out, crackle(rate, 0.15, r, { density: 1500, f: 2000, env: [[0, 1], [0.15, 0]] }), 0, rate, 0.4);
  const f = r.range(165, 185);
  mix(out, grunt(rate, r, 0.38, [[0, f], [0.1, f * 1.25], [0.38, f * 0.8]], { rough: 0.4, rasp: 0.4, drive: 1.8 }), 0.03, rate, 0.9);
  return out;
});
def('tod', { vars: 1, level: 0.9, ref: 6, prio: 5 }, (r, rate) => {
  const out = buf(3.4, rate);
  mix(out, grunt(rate, r, 0.9, [[0, 175], [0.15, 190], [0.9, 95]], { rough: 0.5, rasp: 0.4, amp: [[0, 0], [0.03, 1], [0.5, 0.6], [0.9, 0]] }), 0, rate, 0.7);
  mix(out, thud(rate, { f0: 90, f1: 38, dur: 0.6, decay: 0.12 }), 0.55, rate, 0.8);
  mix(out, crackle(rate, 0.2, r, { density: 600, f: 2500, env: [[0, 1], [0.2, 0]] }), 0.56, rate, 0.3);
  // düsterer, tiefer Abschluss-Ton (offene Quinte auf D)
  const tone = buf(2.8, rate);
  for (const [m, a] of [[38, 0.5], [45, 0.35], [50, 0.25], [57, 0.12]]) {
    mix(tone, vocal({ rate, r, dur: 2.8, wave: 'saw', tilt: 700, f0: [[0, mtof(m)], [2.8, mtof(m) * 0.985]], amp: [[0, 0], [0.6, 1], [1.6, 0.7], [2.8, 0]], vib: [0.3, 0.003] }), 0, rate, a);
  }
  mix(out, norm(filt(tone, rate, 'lp', 900)), 0.5, rate, 0.55);
  return out;
});
def('ko', { vars: 1, level: 0.75, ref: 5, prio: 4 }, (r, rate) => {
  const out = buf(2.3, rate);
  mix(out, thud(rate, { f0: 90, f1: 40, dur: 0.45, decay: 0.1 }), 0, rate, 1);
  mix(out, vocal({ rate, r, dur: 1.1, wave: 'sine', f0: [[0, 950], [1.1, 280]], amp: [[0, 0], [0.05, 1], [1.1, 0]], vib: [6, 0.04] }), 0.08, rate, 0.35);
  mix(out, vocal({ rate, r, dur: 2.0, wave: 'sine', f0: [[0, 3300], [2, 3250]], amp: [[0, 0], [0.3, 1], [2, 0]] }), 0.2, rate, 0.08);
  return out;
});
def('biss', { vars: 3, level: 0.85, ref: 8, prio: 3 }, (r, rate) => {
  const out = buf(0.35, rate);
  mix(out, struck(rate, 0.25, [[r.range(380, 460), 0.05, 1], [1100, 0.04, 0.6], [2300, 0.03, 0.4]], r, { exc: 0.002 }), 0, rate, 0.8);
  mix(out, thud(rate, { f0: 170, f1: 70, dur: 0.25, decay: 0.05 }), 0, rate, 1);
  mix(out, noiseBand(rate, 0.08, r, { f: 2500, q: 0.8, env: [[0, 1], [0.08, 0]] }), 0, rate, 0.3);
  return out;
});
def('schwanz_schlag', { vars: 2, level: 0.85, ref: 10, prio: 3 }, (r, rate) => {
  const out = buf(0.8, rate);
  mix(out, whoosh(rate, 0.45, r, { f0: 150, f1: 600, f2: 250, peak: 0.75, q: 1.2 }), 0, rate, 0.7);
  mix(out, thud(rate, { f0: 100, f1: 40, dur: 0.4, decay: 0.09 }), 0.36, rate, 1);
  mix(out, crackle(rate, 0.15, r, { density: 1500, f: 1800 }), 0.36, rate, 0.4);
  return out;
});

// ---------- Tier-Schritte, Flügel, Umfallen ----------
function footfall(r, rate, size) {
  const d = [0.25, 0.45, 0.8, 1.3][size], out = buf(d, rate);
  const f = [150, 95, 62, 44][size];
  mix(out, thud(rate, { f0: f * 1.6, f1: f * 0.55, dur: d, decay: d * 0.18, fdec: 0.03 + 0.02 * size }), 0, rate, 1);
  if (size >= 2) mix(out, noiseBand(rate, d, r, { color: 'brown', type: 'lp', f: 160, env: [[0, 0], [0.02, 1], [d, 0]] }), 0, rate, 0.7);
  mix(out, crackle(rate, d * 0.5, r, { density: 300 + 600 * size, f: 1600 - 200 * size, q: 0.6, env: [[0, 1], [d * 0.5, 0]] }), 0.005, rate, 0.25 + 0.1 * size);
  if (size === 0) mix(out, noiseBand(rate, 0.15, r, { f: 3000, q: 0.7, env: [[0, 0], [0.01, 1], [0.15, 0]] }), 0, rate, 0.4);
  return size >= 2 ? drive(out, 1.8 + size * 0.4) : out;
}
def('tritt_klein', { vars: 3, level: 0.45, ref: 4, prio: 1, max: 4 }, (r, rate) => footfall(r, rate, 0));
def('tritt_mittel', { vars: 3, level: 0.6, ref: 8, prio: 1, max: 4, rate: 24000 }, (r, rate) => footfall(r, rate, 1));
def('tritt_gross', { vars: 3, level: 0.8, ref: 15, prio: 2, max: 4, rate: 24000 }, (r, rate) => footfall(r, rate, 2));
def('tritt_riesig', { vars: 3, level: 1.0, ref: 25, prio: 3, max: 4, rate: 24000 }, (r, rate) => footfall(r, rate, 3));
def('fluegel', { vars: 3, level: 0.6, ref: 8, max: 3 }, (r, rate) => {
  const out = buf(0.4, rate);
  mix(out, noiseBand(rate, 0.32, r, { color: 'pink', fpts: [[0, 250], [0.1, 900], [0.32, 250]], q: 0.9, order: 2, env: [[0, 0], [0.08, 1], [0.32, 0]], envMode: 'cos' }), 0, rate, 1);
  mix(out, crackle(rate, 0.2, r, { density: 500, f: 2000, env: [[0, 0], [0.08, 1], [0.2, 0]] }), 0.02, rate, 0.2);
  return out;
});
def('umfallen', { vars: 2, level: 0.85, ref: 12, prio: 3, rate: 24000 }, (r, rate) => {
  const out = buf(1.4, rate);
  mix(out, thud(rate, { f0: 90, f1: 35, dur: 0.9, decay: 0.2 }), 0, rate, 1);
  mix(out, thud(rate, { f0: 70, f1: 30, dur: 0.6, decay: 0.14 }), 0.2, rate, 0.6);
  mix(out, crackle(rate, 0.6, r, { density: 1800, f: 1700, q: 0.6, env: [[0, 1], [0.6, 0]] }), 0, rate, 0.5);
  mix(out, breath(rate, r, 0.7, 500), 0.5, rate, 0.25);
  return drive(out, 1.8);
});
def('ei_schluepft', { vars: 1, level: 0.6, ref: 4 }, (r, rate) => {
  const out = buf(1.5, rate);
  for (const t of [0, 0.35, 0.55, 0.62, 0.9]) mix(out, crackle(rate, 0.08, r, { density: 900, f: 3200, q: 0.9, env: [[0, 1], [0.08, 0]] }), t, rate, 0.7);
  for (let k = 0; k < 3; k++) { const d = 0.08, f = r.range(3000, 3600); mix(out, vocal({ rate, r, dur: d, wave: 'tri', tilt: 8000, f0: [[0, f * 0.9], [d * 0.4, f * 1.1], [d, f * 0.85]], amp: [[0, 0], [0.01, 1], [d, 0]] }), 1.05 + k * 0.13, rate, 0.5); }
  return out;
});

// ---------- Leben ----------
def('essen', { vars: 2, level: 0.6, ref: 3, max: 2 }, (r, rate) => {
  const out = buf(1.3, rate);
  for (let k = 0; k < 4; k++) {
    const t = 0.02 + k * r.range(0.26, 0.32);
    mix(out, crackle(rate, 0.12, r, { density: 2600, f: 2400, q: 0.6, env: [[0, 1], [0.12, 0]] }), t, rate, 0.7 - k * 0.1);
    mix(out, noiseBand(rate, 0.16, r, { type: 'lp', f: 900, env: [[0, 0], [0.02, 1], [0.16, 0]] }), t, rate, 0.4);
    mix(out, thud(rate, { f0: 120, f1: 90, dur: 0.08, decay: 0.02 }), t, rate, 0.3);
  }
  return out;
});
def('trinken', { vars: 2, level: 0.6, ref: 3, max: 2 }, (r, rate) => {
  const out = buf(1.5, rate);
  for (let k = 0; k < 3; k++) {
    const t = 0.02 + k * 0.36;
    mix(out, thud(rate, { f0: 280, f1: 140, dur: 0.14, decay: 0.035 }), t, rate, 0.6);
    addBubble(out, rate, t + 0.03, r.range(300, 450), 0.4, 0.03, 0.8);
    mix(out, noiseBand(rate, 0.15, r, { f: 900, q: 2, env: [[0, 0], [0.02, 1], [0.15, 0]] }), t, rate, 0.25);
  }
  mix(out, breath(rate, r, 0.35, 1200), 1.1, rate, 0.3);
  return out;
});
def('kotzen', { vars: 1, level: 0.7, ref: 4 }, (r, rate) => {
  const out = buf(1.5, rate);
  mix(out, grunt(rate, r, 0.55, [[0, 115], [0.2, 130], [0.55, 90]], { form: [[700, 150, 0], [1200, 200, -2], [2600, 300, -8]], rough: 0.8, rasp: 0.8, drive: 2.5 }), 0, rate, 0.8);
  mix(out, noiseBand(rate, 0.45, r, { type: 'lp', f: 2400, env: [[0, 0], [0.01, 1], [0.45, 0]] }), 0.5, rate, 0.6);
  for (let k = 0; k < 18; k++) addBubble(out, rate, r.range(0.5, 1.1), r.range(200, 700), r.range(0.1, 0.4), 0.02);
  mix(out, crackle(rate, 0.4, r, { density: 500, f: 1500 }), 0.52, rate, 0.3);
  return out;
});
def('zittern', { vars: 2, level: 0.45, ref: 3 }, (r, rate) => {
  const out = buf(1.4, rate);
  let t = 0.02; while (t < 1.2) { mix(out, tick(rate, r, r.range(2000, 2600), 0.02), t, rate, r.range(0.2, 0.5)); t += 1 / r.range(12, 16); }
  const b = breath(rate, r, 1.2, 900);
  for (let i = 0; i < b.length; i++) b[i] *= 0.5 + 0.5 * Math.sin(TAU * 9 * i / rate);
  mix(out, b, 0.05, rate, 0.5);
  return out;
});
def('keuchen', { vars: 2, level: 0.55, ref: 3, max: 1 }, (r, rate) => {
  const out = buf(2.1, rate); let t = 0.02;
  for (let k = 0; k < 4; k++) {
    mix(out, breath(rate, r, 0.2, 1700, true, 1.4), t, rate, 0.45); t += 0.2;
    mix(out, breath(rate, r, 0.28, 1100, false, 1.1), t, rate, 0.75);
    mix(out, grunt(rate, r, 0.15, [[0, 140], [0.15, 120]], { breath: 1.5, rough: 0, rasp: 0, drive: 0 }), t, rate, 0.08);
    t += 0.28 + r.range(0.0, 0.05);
  }
  return out;
});
def('herzschlag', { vars: 1, level: 0.7, ref: 2, prio: 3, max: 1, rv: 0 }, (r, rate) => {
  const out = buf(0.75, rate);
  mix(out, thud(rate, { f0: 85, f1: 50, dur: 0.18, decay: 0.045, atk: 0.008 }), 0, rate, 1);
  mix(out, thud(rate, { f0: 100, f1: 62, dur: 0.15, decay: 0.035, atk: 0.008 }), 0.17, rate, 0.7);
  drive(out, 3); filt(out, rate, 'lp', 420);
  return out;
});
def('bauch_knurrt', { vars: 2, level: 0.55, ref: 2 }, (r, rate) => {
  const d = 1.7, n = Math.ceil(d * rate), x = brown(n, r), f = curve([[0, 120], [d * 0.4, 380], [d * 0.7, 200], [d, 150]], n, rate, 'exp'), am = smoothRand(n, rate, 14, r), sv = new SVF(rate, 150, 7);
  for (let i = 0; i < n; i++) { if ((i & 15) === 0) sv.set(f[i]); sv.p(x[i]); x[i] = sv.bp * clamp(0.4 + am[i], 0, 1.4) * Math.sin(Math.PI * i / n); }
  for (let k = 0; k < 4; k++) addBubble(x, rate, r.range(0.2, 1.4), r.range(140, 260), 0.05, 0.04, 0.5);
  return x;
});

// ---------- Herstellen und Bauen ----------
def('herstellen', { vars: 2, level: 0.55, ref: 3 }, (r, rate) => {
  const out = buf(1.15, rate);
  mix(out, rustle(rate, r, 0.25, 3000, 600), 0, rate, 0.6);
  mix(out, rustle(rate, r, 0.25, 2600, 500), 0.45, rate, 0.5);
  for (const t of [0.22, 0.36, 0.68]) mix(out, wood(rate, r, r.range(550, 700), 0.12), t, rate, 0.6);
  mix(out, struck(rate, 0.1, [[1800, 0.04, 1], [3100, 0.03, 0.5]], r), 0.85, rate, 0.5);
  return out;
});
def('herstellen_fertig', { vars: 1, level: 0.55, ref: 3, cat: 'ui' }, (r, rate) => {
  const out = buf(1.4, rate);
  [62, 69, 74].forEach((m, k) => mix(out, norm(pluck(rate, mtof(m), 1.3, r, { t60: 1.1, bright: 0.5 })), 0.03 + k * 0.035, rate, 0.45));
  mix(out, wood(rate, r, 700, 0.1), 0, rate, 0.4);
  return out;
});
def('bauen_holz', { vars: 2, level: 0.75, ref: 8 }, (r, rate) => {
  const out = buf(1.05, rate);
  for (const t of [0, 0.24, 0.5]) { mix(out, struck(rate, 0.35, [[170, 0.12, 1], [390, 0.1, 0.8], [820, 0.07, 0.6], [1500, 0.05, 0.4]], r, { exc: 0.002 }), t, rate, 0.8); mix(out, thud(rate, { f0: 160, f1: 90, dur: 0.1, decay: 0.02 }), t, rate, 0.5); }
  mix(out, norm(creak(rate, 0.25, r, { pulse: [[0, 40], [0.25, 70]] })), 0.75, rate, 0.2);
  return out;
});
def('bauen_stein', { vars: 2, level: 0.8, ref: 8, rate: 24000 }, (r, rate) => {
  const out = buf(0.95, rate);
  mix(out, thud(rate, { f0: 75, f1: 35, dur: 0.5, decay: 0.1 }), 0, rate, 1);
  mix(out, crackle(rate, 0.3, r, { density: 2000, f: 1800, env: [[0, 1], [0.3, 0]] }), 0, rate, 0.6);
  mix(out, noiseBand(rate, 0.35, r, { f: 1400, q: 1, env: [[0, 0], [0.05, 1], [0.35, 0]] }), 0.18, rate, 0.35);
  for (const t of [0.4, 0.55]) mix(out, tick(rate, r, r.range(2200, 3000), 0.04), t, rate, 0.2);
  return drive(out, 1.5);
});
def('bauen_stroh', { vars: 2, level: 0.6, ref: 6 }, (r, rate) => {
  const out = buf(0.75, rate);
  mix(out, rustle(rate, r, 0.6, 4500, 2000), 0, rate, 0.8);
  mix(out, thud(rate, { f0: 160, f1: 90, dur: 0.15, decay: 0.03 }), 0.05, rate, 0.4);
  return out;
});
def('bauen_metall', { vars: 2, level: 0.75, ref: 10, rate: 44100 }, (r, rate) => {
  const out = buf(1.7, rate);
  for (const [t, a] of [[0, 1], [0.3, 0.7]]) { mix(out, metal(rate, r, r.range(480, 560), 1.1, 1), t, rate, 0.45 * a); mix(out, thud(rate, { f0: 180, f1: 90, dur: 0.12, decay: 0.02 }), t, rate, 0.4 * a); }
  return out;
});
def('abreissen', { vars: 2, level: 0.8, ref: 8 }, (r, rate) => {
  const out = buf(1.35, rate);
  mix(out, norm(creak(rate, 0.35, r, { pulse: [[0, 30], [0.35, 90]] })), 0, rate, 0.4);
  for (const t of [0.3, 0.42, 0.6, 0.8, 0.95]) { mix(out, crackle(rate, 0.15, r, { density: 1800, f: r.range(1500, 2600), env: [[0, 1], [0.15, 0]] }), t, rate, 0.5); mix(out, wood(rate, r, r.range(160, 320), 0.2), t, rate, 0.35); }
  mix(out, thud(rate, { f0: 100, f1: 45, dur: 0.4, decay: 0.08 }), 0.32, rate, 0.8);
  return out;
});
def('tuer_auf', { vars: 2, level: 0.6, ref: 6 }, (r, rate) => {
  const out = buf(0.85, rate);
  mix(out, metal(rate, r, 2100, 0.06, 1), 0, rate, 0.25);
  mix(out, norm(creak(rate, 0.6, r, { pulse: [[0, 35], [0.3, 110], [0.6, 60]], modes: [[350, 0.05, 1], [800, 0.04, 0.8], [1600, 0.03, 0.5], [2800, 0.02, 0.3]] })), 0.08, rate, 0.7);
  return out;
});
def('tuer_zu', { vars: 2, level: 0.7, ref: 6 }, (r, rate) => {
  const out = buf(0.7, rate);
  mix(out, whoosh(rate, 0.15, r, { f0: 200, f1: 600, f2: 300 }), 0, rate, 0.25);
  mix(out, struck(rate, 0.5, [[120, 0.15, 1], [260, 0.12, 0.8], [540, 0.08, 0.5], [1100, 0.05, 0.3]], r, { exc: 0.003 }), 0.13, rate, 0.8);
  mix(out, thud(rate, { f0: 110, f1: 50, dur: 0.25, decay: 0.05 }), 0.13, rate, 0.7);
  mix(out, metal(rate, r, 2400, 0.05, 1), 0.2, rate, 0.2);
  return out;
});
def('kiste_auf', { vars: 2, level: 0.55, ref: 4 }, (r, rate) => {
  const out = buf(0.6, rate);
  mix(out, norm(creak(rate, 0.35, r, { pulse: [[0, 50], [0.35, 90]], modes: [[420, 0.04, 1], [950, 0.03, 0.6], [1900, 0.02, 0.4]] })), 0, rate, 0.5);
  mix(out, wood(rate, r, 260, 0.2), 0.38, rate, 0.5);
  return out;
});
def('kiste_zu', { vars: 2, level: 0.6, ref: 4 }, (r, rate) => {
  const out = buf(0.4, rate);
  mix(out, wood(rate, r, 180, 0.3), 0, rate, 0.8); mix(out, thud(rate, { f0: 140, f1: 70, dur: 0.15, decay: 0.03 }), 0, rate, 0.6);
  return out;
});
def('feuer_an', { vars: 2, level: 0.7, ref: 6 }, (r, rate) => {
  const out = buf(1.3, rate);
  mix(out, noiseBand(rate, 0.6, r, { color: 'pink', type: 'lp', fpts: [[0, 250], [0.35, 2600], [0.6, 900]], env: [[0, 0], [0.3, 1], [0.6, 0.3]] }), 0, rate, 0.8);
  mix(out, noiseBand(rate, 0.9, r, { color: 'brown', type: 'lp', f: 600, env: [[0, 0], [0.3, 1], [0.9, 0]] }), 0.3, rate, 0.5);
  mix(out, crackle(rate, 1.0, r, { density: [[0, 10], [0.4, 60], [1, 20]], f: 3200, q: 0.7, decay: 0.002, env: [[0, 0], [0.3, 1], [1, 0]] }), 0.25, rate, 0.6);
  return out;
});
def('feuer_aus', { vars: 1, level: 0.6, ref: 6 }, (r, rate) => {
  const out = buf(1.35, rate);
  mix(out, noiseBand(rate, 1.3, r, { type: 'hp', f: 2800, env: [[0, 0], [0.04, 1], [0.3, 0.6], [1.3, 0]] }), 0, rate, 0.7);
  mix(out, crackle(rate, 1.0, r, { density: [[0, 500], [1, 40]], f: 5000, q: 0.6, env: [[0, 1], [1, 0]] }), 0.02, rate, 0.5);
  mix(out, whoosh(rate, 0.8, r, { f0: 600, f1: 1500, f2: 700, peak: 0.3 }), 0.05, rate, 0.3);
  return out;
});
function fireLoop(r, rate, d, big) {
  const n = Math.ceil(d * rate), out = new Float32Array(n);
  const roar = brown(n, r), am = smoothRand(n, rate, big ? 0.7 : 1.1, r), lp = new Biquad('lp', big ? 500 : 340, 0.6, rate);
  for (let i = 0; i < n; i++) out[i] = lp.p(roar[i]) * (0.65 + 0.35 * am[i]) * (big ? 1.3 : 0.8);
  const hiss = noiseBand(rate, d, r, { color: 'pink', f: big ? 400 : 1300, q: 0.5 }), am2 = smoothRand(n, rate, big ? 0.5 : 3, r);
  for (let i = 0; i < n; i++) out[i] += hiss[i] * (0.5 + 0.5 * am2[i]) * (big ? 0.6 : 0.25);
  const cr = crackle(rate, d, r, { density: big ? 8 : 24, f: 3600, q: 0.6, decay: 0.0012, pow: 3 });
  for (let i = 0; i < n; i++) out[i] += cr[i] * 2.2;
  for (let k = 0; k < d * (big ? 0.5 : 1.6); k++) mix(out, crackle(rate, 0.03, r, { density: 400, f: r.range(800, 1600), q: 0.8, decay: 0.004 }), r.range(0, d - 0.05), rate, r.range(0.5, 1.2));
  return makeLoop(out, rate, 0.6);
}
def('feuer_knistern', { loop: true, level: 0.6, ref: 4, prio: 2, max: 6, rv: 0 }, (r, rate) => fireLoop(r, rate, 6.6, false));
def('ofen', { loop: true, level: 0.65, ref: 5, prio: 2, max: 4, rv: 0, rate: 24000 }, (r, rate) => fireLoop(r, rate, 5.6, true));
def('brutzeln', { loop: true, level: 0.45, ref: 3, prio: 1, max: 4, rv: 0 }, (r, rate) => {
  const d = 4.5, x = crackle(rate, d, r, { density: 900, f: 4200, q: 0.5, decay: 0.0005 });
  mix(x, noiseBand(rate, d, r, { type: 'hp', f: 3500 }), 0, rate, 0.08);
  return makeLoop(x, rate, 0.4);
});
def('schmieden', { vars: 2, level: 0.75, ref: 10, rate: 44100 }, (r, rate) => {
  const out = buf(1.5, rate), b = r.range(1100, 1200);
  mix(out, struck(rate, 1.4, [[b, 1.1, 1], [b * 2.4, 0.8, 0.7], [b * 3.9, 0.6, 0.5], [b * 5.5, 0.45, 0.35], [b * 7.2, 0.3, 0.25]], r, { exc: 0.001 }), 0, rate, 0.4);
  mix(out, thud(rate, { f0: 200, f1: 100, dur: 0.15, decay: 0.03 }), 0, rate, 0.5);
  mix(out, noiseBand(rate, 0.03, r, { type: 'hp', f: 2000, env: [[0, 1], [0.03, 0]] }), 0, rate, 0.4);
  return out;
});
def('wasser_fuellen', { vars: 1, level: 0.55, ref: 3 }, (r, rate) => {
  const d = 1.2, out = buf(d + 0.1, rate);
  mix(out, noiseBand(rate, d, r, { f: 1200, q: 0.8, env: [[0, 0], [0.1, 1], [d - 0.1, 0.8], [d, 0]] }), 0, rate, 0.3);
  for (let k = 0; k < 26; k++) { const t = r.range(0.05, d - 0.1); addBubble(out, rate, t, 250 + 500 * t / d + r.range(-40, 40), r.range(0.2, 0.5), 0.02, 0.6); }
  return out;
});

// ---------- Zähmen ----------
def('zaehmen_fortschritt', { vars: 1, level: 0.45, ref: 3, cat: 'ui', rv: 0 }, (r, rate) => {
  const out = buf(1.0, rate);
  mix(out, norm(pluck(rate, mtof(69), 0.9, r, { t60: 0.8, bright: 0.5 })), 0, rate, 0.6);
  mix(out, norm(pluck(rate, mtof(74), 0.9, r, { t60: 0.8, bright: 0.5 })), 0.12, rate, 0.6);
  mix(out, norm(fmBell(rate, mtof(86), 0.8, { ratio: 3.01, index: 1.2, decay: 0.3 })), 0.12, rate, 0.15);
  return out;
});
def('zaehmen_fertig', { vars: 1, level: 0.7, ref: 3, cat: 'ui', rv: 0, prio: 4 }, (r, rate) => {
  const out = buf(2.8, rate);
  [62, 66, 69, 74, 78].forEach((m, k) => mix(out, norm(pluck(rate, mtof(m), 1.8, r, { t60: 1.5, bright: 0.55 })), k * 0.09, rate, 0.45));
  const pad = buf(2.6, rate);
  for (const m of [50, 57, 62, 66]) for (const dt of [-0.004, 0.004]) mix(pad, vocal({ rate, r, dur: 2.6, wave: 'saw', tilt: 1400, f0: [[0, mtof(m) * (1 + dt)]], amp: [[0, 0], [0.9, 1], [1.6, 0.8], [2.6, 0]] }), 0, rate, 0.25);
  mix(out, norm(pad), 0.25, rate, 0.4);
  mix(out, norm(fmBell(rate, mtof(86), 2.0, { ratio: 3.5, index: 1.5, decay: 0.8 })), 0.45, rate, 0.2);
  return out;
});
def('pfiff', { vars: 2, level: 0.6, ref: 15, rv: 0.02 }, (r, rate) => {
  const out = buf(0.9, rate), up = r.chance(0.5);
  const w1 = vocal({ rate, r, dur: 0.34, wave: 'sine', f0: [[0, 1650], [0.1, 2300], [0.26, 2250], [0.34, 1900]], amp: [[0, 0], [0.03, 1], [0.28, 0.9], [0.34, 0]], vib: [6, 0.006] });
  const w2 = vocal({ rate, r, dur: 0.3, wave: 'sine', f0: up ? [[0, 1800], [0.3, 2700]] : [[0, 2500], [0.3, 1750]], amp: [[0, 0], [0.03, 1], [0.25, 0.9], [0.3, 0]], vib: [6, 0.006] });
  mix(out, w1, 0.02, rate, 0.9); mix(out, w2, 0.48, rate, 0.9);
  mix(out, noiseBand(rate, 0.85, r, { f: 2300, q: 3, env: [[0, 0], [0.05, 1], [0.8, 1], [0.85, 0]] }), 0.01, rate, 0.04);
  return out;
});
def('sattel', { vars: 1, level: 0.6, ref: 4 }, (r, rate) => {
  const out = buf(0.95, rate);
  mix(out, norm(creak(rate, 0.45, r, { pulse: [[0, 40], [0.45, 80]], modes: [[250, 0.03, 1], [600, 0.025, 0.7], [1300, 0.02, 0.4]] })), 0, rate, 0.6);
  mix(out, thud(rate, { f0: 130, f1: 70, dur: 0.2, decay: 0.04 }), 0.42, rate, 0.6);
  for (const t of [0.5, 0.62]) mix(out, metal(rate, r, r.range(3000, 3400), 0.12, 1), t, rate, 0.15);
  return out;
});

// ---------- Oberfläche (2D, leise, kurz) ----------
const UI = { cat: 'ui', ref: 1, prio: 5, max: 3, rv: 0.02 };
def('ui_tipp', { ...UI, vars: 1, level: 0.32, rate: 44100 }, (r, rate) => { const x = struck(rate, 0.06, [[1750, 0.025, 1], [3050, 0.014, 0.35], [5200, 0.008, 0.15]], r, { exc: 0.0006, lp: 6000 }); mix(x, thud(rate, { f0: 400, f1: 250, dur: 0.03, decay: 0.006 }), 0, rate, 0.3); return x; });
def('ui_auf', { ...UI, level: 0.38, rate: 44100 }, (r, rate) => { const out = buf(0.3, rate); mix(out, noiseBand(rate, 0.22, r, { color: 'pink', fpts: [[0, 700], [0.22, 3200]], q: 1.2, env: [[0, 0], [0.12, 1], [0.22, 0]], envMode: 'cos' }), 0, rate, 0.7); mix(out, crackle(rate, 0.12, r, { density: 300, f: 4200 }), 0.08, rate, 0.25); mix(out, tick(rate, r, 2400, 0.04), 0.2, rate, 0.2); return out; });
def('ui_zu', { ...UI, level: 0.38, rate: 44100 }, (r, rate) => { const out = buf(0.3, rate); mix(out, noiseBand(rate, 0.18, r, { color: 'pink', fpts: [[0, 3000], [0.18, 800]], q: 1.2, env: [[0, 0], [0.06, 1], [0.18, 0]], envMode: 'cos' }), 0, rate, 0.6); mix(out, thud(rate, { f0: 220, f1: 130, dur: 0.1, decay: 0.02 }), 0.15, rate, 0.5); return out; });
def('ui_ziehen', { ...UI, level: 0.3, rate: 44100 }, (r, rate) => { const out = buf(0.14, rate); mix(out, tick(rate, r, 2600, 0.03), 0, rate, 0.6); mix(out, noiseBand(rate, 0.1, r, { f: 3500, q: 1, env: [[0, 0], [0.02, 1], [0.1, 0]] }), 0.01, rate, 0.25); return out; });
def('ui_ablegen', { ...UI, level: 0.35, rate: 44100 }, (r, rate) => { const out = buf(0.18, rate); mix(out, thud(rate, { f0: 320, f1: 180, dur: 0.12, decay: 0.025 }), 0, rate, 0.7); mix(out, wood(rate, r, 700, 0.08), 0, rate, 0.4); return out; });
def('ui_blaettern', { ...UI, vars: 3, level: 0.4, rate: 44100, rv: 0.06 }, (r, rate) => {
  // Seite umblättern: Papier-Wischen mit leichtem Knistern und weichem Aufschlag
  const out = buf(0.4, rate);
  mix(out, noiseBand(rate, 0.3, r, { color: 'pink', fpts: [[0, 1200], [0.15, 4200], [0.3, 1600]], q: 0.9, env: [[0, 0], [0.1, 1], [0.3, 0]], envMode: 'cos' }), 0, rate, 0.7);
  mix(out, crackle(rate, 0.25, r, { density: 500, f: 5000, q: 0.7, env: [[0, 0], [0.08, 1], [0.25, 0]] }), 0.02, rate, 0.3);
  mix(out, thud(rate, { f0: 260, f1: 160, dur: 0.08, decay: 0.015 }), 0.27, rate, 0.25);
  return out;
});
def('hinweis', { ...UI, level: 0.4, rv: 0 }, (r, rate) => {
  // sanfter Hinweis-Ton (zwei Glöckchen, Quinte aufwärts)
  const out = buf(1.3, rate);
  mix(out, norm(fmBell(rate, mtof(74), 1.1, { ratio: 3.01, index: 0.9, decay: 0.45 })), 0, rate, 0.5);
  mix(out, norm(fmBell(rate, mtof(81), 1.1, { ratio: 3.01, index: 0.9, decay: 0.5 })), 0.12, rate, 0.45);
  mix(out, norm(pluck(rate, mtof(81), 1.0, r, { t60: 0.8, bright: 0.4 })), 0.12, rate, 0.25);
  return out;
});
def('lernen', { ...UI, level: 0.55, rv: 0 }, (r, rate) => {
  // Neues gelernt: kurzes Harfen-Motiv (A–D–E, aus dem Leitmotiv) mit Glanz
  const out = buf(1.8, rate);
  [[69, 0], [74, 0.1], [76, 0.2]].forEach(([m, t]) => mix(out, norm(pluck(rate, mtof(m), 1.4, r, { t60: 1.1, bright: 0.6 })), t, rate, 0.45));
  mix(out, norm(fmBell(rate, mtof(88), 1.3, { ratio: 3.5, index: 1.1, decay: 0.5 })), 0.2, rate, 0.18);
  mix(out, rustle(rate, r, 0.2, 3500, 400), 0, rate, 0.2);
  return out;
});
def('fehler', { ...UI, level: 0.42, rv: 0 }, (r, rate) => {
  const out = buf(0.4, rate);
  for (const [t, m] of [[0, 50], [0.16, 49]]) { const v = vocal({ rate, r, dur: 0.13, wave: 'square', tilt: 900, f0: [[0, mtof(m)]], amp: [[0, 0], [0.01, 1], [0.1, 0.6], [0.13, 0]] }); mix(out, v, t, rate, 0.8); }
  return filt(out, rate, 'lp', 1100);
});
def('level_auf', { ...UI, level: 0.65, rv: 0 }, (r, rate) => {
  const out = buf(2.2, rate);
  [62, 64, 66, 69, 71, 74, 78].forEach((m, k) => mix(out, norm(pluck(rate, mtof(m), 1.6, r, { t60: 1.3, bright: 0.6 })), k * 0.07, rate, 0.4));
  mix(out, norm(fmBell(rate, mtof(86), 1.6, { ratio: 3.5, index: 1.2, decay: 0.6 })), 0.5, rate, 0.25);
  mix(out, norm(fmBell(rate, mtof(93), 1.4, { ratio: 3.5, index: 1, decay: 0.5 })), 0.58, rate, 0.15);
  return out;
});
def('erfolg', { ...UI, level: 0.5, rv: 0 }, (r, rate) => {
  const out = buf(1.2, rate);
  mix(out, norm(fmBell(rate, mtof(69), 1.0, { ratio: 2, index: 1, decay: 0.4 })), 0, rate, 0.4);
  mix(out, norm(pluck(rate, mtof(69), 1.0, r, { t60: 0.9, bright: 0.5 })), 0, rate, 0.4);
  mix(out, norm(fmBell(rate, mtof(74), 1.0, { ratio: 2, index: 1, decay: 0.5 })), 0.13, rate, 0.4);
  mix(out, norm(pluck(rate, mtof(74), 1.0, r, { t60: 1, bright: 0.5 })), 0.13, rate, 0.4);
  return out;
});
function padChord(rate, r, midis, d, lp = 1200, wave = 'tri') {
  const pad = buf(d, rate);
  for (const m of midis) for (const dt of [-0.003, 0.003]) mix(pad, vocal({ rate, r, dur: d, wave, tilt: lp, f0: [[0, mtof(m) * (1 + dt)]], amp: [[0, 0], [d * 0.35, 1], [d * 0.6, 0.7], [d, 0]], vib: [0.2 + r.next() * 0.3, 0.002] }), 0, rate, 0.25);
  return norm(pad);
}
def('tagebuch', { ...UI, level: 0.6, rv: 0, prio: 4 }, (r, rate) => {
  const out = buf(3.0, rate);
  mix(out, rustle(rate, r, 0.45, 3000, 700), 0, rate, 0.5);
  mix(out, padChord(rate, r, [50, 57, 64, 65], 2.6, 1100, 'saw'), 0.2, rate, 0.45);
  mix(out, norm(fmBell(rate, mtof(81), 1.8, { ratio: 3.5, index: 1.4, decay: 0.7 })), 0.9, rate, 0.12);
  return out;
});
def('entdeckt', { ...UI, level: 0.6, rv: 0, prio: 4 }, (r, rate) => {
  const out = buf(3.0, rate);
  mix(out, padChord(rate, r, [50, 57, 64, 69], 2.8, 1300, 'saw'), 0, rate, 0.4);
  [[69, 0.15], [74, 0.5], [76, 0.85]].forEach(([m, t]) => { mix(out, norm(pluck(rate, mtof(m), 1.6, r, { t60: 1.4, bright: 0.55 })), t, rate, 0.4); mix(out, norm(fmBell(rate, mtof(m + 12), 1.2, { ratio: 3.5, index: 1, decay: 0.5 })), t, rate, 0.12); });
  return out;
});

// ---------- Welt ----------
def('donner', { vars: 3, level: 0.95, ref: 1, cat: 'world', prio: 3, max: 2, rv: 0.08, rate: 24000 }, (r, rate) => {
  const near = r.chance(0.45), d = r.range(5, 7.5), n = Math.ceil(d * rate);
  const bursts = []; let t = near ? 0.05 : r.range(0.1, 0.4);
  while (t < d * 0.7) { bursts.push([t, r.range(0.3, 1), r.range(0.15, 0.6)]); t += r.range(0.12, 0.7); }
  const envA = new Float32Array(n);
  for (let i = 0; i < n; i++) { const s = i / rate; let e = 0; for (const b of bursts) if (s >= b[0]) e += b[1] * Math.exp(-(s - b[0]) / b[2]) * Math.min(1, (s - b[0]) / 0.03); envA[i] = e * (1 - s / d); }
  const ch = [0, 1].map(() => {
    const x = brown(n, r), f = curve([[0, near ? 1400 : 600], [d * 0.3, 380], [d, 200]], n, rate, 'exp'), sv = new SVF(rate, 600, 0.6);
    for (let i = 0; i < n; i++) { if ((i & 31) === 0) sv.set(f[i]); x[i] = sv.p(x[i]) * envA[i]; }
    if (near) mix(x, noiseBand(rate, 0.35, r, { type: 'hp', f: 700, env: [[0, 1], [0.05, 0.6], [0.35, 0]] }), 0.02, rate, peakOfQuick(x) * 1.2);
    return x;
  });
  norm(ch[0]); norm(ch[1]);
  return ch.map((x) => drive(x, 1.6));
});
function peakOfQuick(x) { let m = 0; for (let i = 0; i < x.length; i += 7) m = Math.max(m, Math.abs(x[i])); return m; }
def('zeitriss', { loop: true, level: 0.6, ref: 12, cat: 'world', prio: 4, max: 2, rv: 0 }, (r, rate) => {
  // Unheimlich-schön: schwebende Ganzton-/Quintklänge, Glitzer-Körner, rückwärts anschwellende Klänge, tiefes Summen
  const d = 14, n = Math.ceil(d * rate), L = new Float32Array(n), R = new Float32Array(n);
  const parts = [[38, 0.5], [45, 0.35], [62, 0.18], [64, 0.12], [66, 0.12], [68, 0.1], [70, 0.08], [74, 0.07], [81, 0.04]];
  for (const [m, a] of parts) {
    const f = mtof(m), am = smoothRand(n, rate, 0.25, r), pm = smoothRand(n, rate, 0.15, r), pan = r.bi() * 0.8;
    let ph = r.next() * TAU;
    for (let i = 0; i < n; i++) { ph += TAU * f * (1 + 0.004 * pm[i]) / rate; const s = Math.sin(ph) * a * (0.55 + 0.45 * am[i]); L[i] += s * (1 - pan) * 0.5; R[i] += s * (1 + pan) * 0.5; }
  }
  const pent = [74, 76, 78, 81, 83, 86, 88, 90, 93];
  for (let k = 0; k < 34; k++) {
    const g = fmBell(rate, mtof(r.pick(pent)), 1.6, { ratio: r.pick([2.76, 3.5, 4.2]), index: 0.8, decay: 0.5 }), t = r.range(0, d - 1.7), p = r.bi();
    mix(L, g, t, rate, 0.06 * (1 - p)); mix(R, g, t, rate, 0.06 * (1 + p));
  }
  for (let k = 0; k < 3; k++) {
    const sd = 2.4, sw = noiseBand(rate, sd, r, { color: 'pink', fpts: [[0, 300], [sd, 3000]], q: 2, order: 2, env: [[0, 0], [sd * 0.9, 1], [sd, 0]], envMode: 'exp' });
    const t = k * d / 3 + r.range(0, 1.5); mix(L, sw, t, rate, 0.18); mix(R, sw, t + 0.013, rate, 0.18);
  }
  const hum = vocal({ rate, r, dur: d, wave: 'saw', tilt: 260, f0: [[0, 55], [d, 55]], amp: [[0, 1], [d, 1]], vib: [0.17, 0.01], rough: [[0, 0.4]], roughHz: 3.3 });
  mix(L, hum, 0, rate, 0.22); mix(R, hum, 0, rate, 0.22);
  const out = [fdnReverb(L, rate, { time: 3, wet: 0.45, size: 1.4, damp: 6000 }).subarray(0, n), fdnReverb(R, rate, { time: 3, wet: 0.45, size: 1.5, damp: 6000 }).subarray(0, n)];
  const nn = norm(out[0].slice()), mm = norm(out[1].slice());
  return makeLoopSt([nn, mm], rate, 2.5);
});
def('lava_blubbern', { loop: true, level: 0.65, ref: 10, cat: 'world', prio: 2, max: 3, rv: 0, rate: 24000 }, (r, rate) => {
  const d = 6.5, n = Math.ceil(d * rate), out = new Float32Array(n);
  const rum = brown(n, r), lp = new Biquad('lp', 160, 0.7, rate), am = smoothRand(n, rate, 0.6, r);
  for (let i = 0; i < n; i++) out[i] = lp.p(rum[i]) * (0.7 + 0.3 * am[i]) * 1.6;
  for (let k = 0; k < d * 4; k++) {
    const t = r.range(0, d - 0.3), f = r.range(70, 220), b = buf(0.25, rate);
    addBubble(b, rate, 0, f, 1, r.range(0.03, 0.07), 1.6);
    mix(b, noiseBand(rate, 0.08, r, { f: f * 4, q: 1, env: [[0, 0], [0.03, 1], [0.08, 0]] }), 0.02, rate, 0.15);
    mix(out, b, t, rate, r.range(0.3, 1));
  }
  mix(out, crackle(rate, d, r, { density: 6, f: 2500, q: 0.6, decay: 0.002 }), 0, rate, 0.4);
  return makeLoop(out, rate, 0.6);
});
def('wasserfall', { loop: true, level: 0.75, ref: 15, cat: 'world', prio: 2, max: 3, rv: 0 }, (r, rate) => {
  const d = 5.5, n = Math.ceil(d * rate), out = new Float32Array(n);
  const p = pink(n, r), b = brown(n, r), bp = new Biquad('bp', 1800, 0.5, rate), lp = new Biquad('lp', 220, 0.7, rate), am = smoothRand(n, rate, 2.5, r);
  for (let i = 0; i < n; i++) out[i] = bp.p(p[i]) * (0.8 + 0.2 * am[i]) * 1.4 + lp.p(b[i]) * 1.2;
  mix(out, crackle(rate, d, r, { density: 700, f: 3500, q: 0.5, decay: 0.0008 }), 0, rate, 0.35);
  for (let k = 0; k < d * 30; k++) addBubble(out, rate, r.range(0, d - 0.1), r.range(500, 2500), r.range(0.02, 0.08), 0.008);
  return makeLoop(out, rate, 0.5);
});
def('boss_auftritt', { vars: 1, level: 1.0, ref: 1, cat: 'world', prio: 6, max: 1, rv: 0 }, (r, rate) => {
  // Paukenwirbel → gewaltiger tiefer Blechbläser-Schlag ("Braam") mit Basstrommel und langem Nachhall
  const d = 6.5, n = Math.ceil(d * rate), M = new Float32Array(n);
  const T0 = 1.6;
  // Pauken-Crescendo (D)
  for (let t = 0; t < T0; t += 0.055) { const a = Math.pow(t / T0, 2); mix(M, thud(rate, { f0: 82, f1: 73, dur: 0.5, decay: 0.25, fdec: 0.01 }), t, rate, 0.12 + 0.5 * a); }
  // rückwärts anschwellendes Becken
  const sw = noiseBand(rate, T0, r, { type: 'hp', f: 3000, env: [[0, 0], [T0, 1]], envMode: 'exp' }); mix(M, sw, 0, rate, 0.25);
  // Braam: tiefe Sägezähne D1/D2/A2/D3 + Es3 (Reibung), Filter öffnet
  const br = new Float32Array(n - Math.ceil(T0 * rate));
  for (const [m, a] of [[26, 0.7], [38, 0.9], [45, 0.6], [50, 0.45], [51, 0.18]]) for (const dt of [-0.006, 0, 0.006]) {
    const v = vocal({ rate, r, dur: 4.6, wave: 'saw', f0: [[0, mtof(m) * (1 + dt)]], amp: [[0, 0], [0.03, 1], [1.5, 0.7], [4.6, 0]], vib: [4.5, 0.003], jitter: 0.004 }); mix(br, v, 0, rate, a * 0.2);
  }
  const sv = new SVF(rate, 200, 1.3), fc = curve([[0, 200], [0.12, 2400], [1.5, 900], [4.6, 300]], br.length, rate, 'exp');
  for (let i = 0; i < br.length; i++) { if ((i & 15) === 0) sv.set(fc[i]); br[i] = sv.p(br[i]); }
  drive(br, 2.2);
  mix(M, br, T0, rate, 0.9);
  mix(M, thud(rate, { f0: 70, f1: 28, dur: 3, decay: 0.7, fdec: 0.15 }), T0, rate, 1.0);
  mix(M, noiseBand(rate, 0.25, r, { type: 'lp', f: 3000, env: [[0, 1], [0.25, 0]] }), T0, rate, 0.4);
  norm(M);
  const L = fdnReverb(M, rate, { time: 3.5, wet: 0.4, size: 1.6, damp: 3500 }).subarray(0, n), R = fdnReverb(M, rate, { time: 3.5, wet: 0.4, size: 1.75, damp: 3500 }).subarray(0, n);
  return [L.slice(), R.slice()];
});

export const SFX = S;
export const SFX_NAMES = Object.keys(S);

// Ein Geräusch vorberechnen → { data: Float32Array | [L,R], rate }
export function renderSfx(name, variant = 0) { const e = S[name]; return e ? renderEntry(e, name, variant) : null; }
export function renderEntry(e, name, variant = 0) {
  const r = new Rand((hashName(name) + variant * 7919) >>> 0);
  const x = e.fn(r, e.rate);
  const fo = e.loop ? 0 : 0.015, pk0 = e.peak ?? 0.92;
  // Schleifen: Filter erst "einschwingen" (ein Durchlauf), damit sein Zustand nahtlos vom Ende in den Anfang übergeht
  const hp = (c) => { const b = new Biquad('hp', e.hp ?? 25, 0.707, e.rate); if (e.loop) b.run(c.slice()); b.run(c); };
  if (Array.isArray(x)) { for (const c of x) { hp(c); if (!e.loop) fadeEdges(c, e.rate, fo); } const pk = Math.max(...x.map((c) => peak(c))) || 1; for (const c of x) gain(c, pk0 / pk); }
  else if (e.loop) { hp(x); norm(x, pk0); }
  else finish(x, e.rate, { hp: e.hp ?? 25, fo, peak: pk0 });
  return { data: x, rate: e.rate };
}
function peak(x) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return m; }
function fadeEdges(x, rate, fo) { const b = Math.min(x.length >> 1, Math.round(fo * rate)), a = Math.round(0.002 * rate); for (let i = 0; i < a; i++) x[i] *= i / a; for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b; }
function hashName(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
