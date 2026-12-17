// Urzeit – generative, ruhige Abenteuer-Musik (eigene Komposition).
// Instrumente werden als Klangproben vorberechnet (alle 4 Halbtöne eine Probe, dazwischen per Abspielrate),
// Flächenklänge (Streicher, Chor, Blech, Flöte) als nahtlose Schleifen mit Hüllkurve beim Abspielen.
// Tonart: D-dorisch (D E F G A H C) mit geliehenem B-Dur (äolisch) – alt, offen, ein wenig geheimnisvoll.
// Leitmotiv "Urzeit": A–D–E–F … (aufsteigende Quarte + Schritte), taucht in Menü, Erkunden, Entdeckt und
// abgedunkelt (phrygisch A–D–Es–F) im Boss-Thema auf.
import { Rand, buf, mix, norm, vocal, pluck, fmBell, thud, struck, noiseBand, makeLoop, drive, filt, mtof, Biquad, OnePole, TAU, clamp } from './dsp.js';

// ---------- Instrumente ----------
// step: Abstand der Proben in Halbtönen; loop: Schleife (Fläche); atk/rel: Hüllkurve (s); gain: Grundlautstärke
export const INST = {
  streicher: { loop: true, rate: 24000, atk: 1.2, rel: 2.2, step: 4, gain: 0.42 },
  chor: { loop: true, rate: 24000, atk: 1.6, rel: 2.5, step: 4, gain: 0.36 },
  blech: { loop: true, rate: 24000, atk: 0.3, rel: 1.2, step: 4, gain: 0.4 },
  floete: { loop: true, rate: 32000, atk: 0.1, rel: 0.4, step: 4, gain: 0.32 },
  harfe: { rate: 32000, step: 4, gain: 0.42 },
  celesta: { rate: 32000, step: 4, gain: 0.2 },
  pizz: { rate: 24000, step: 4, gain: 0.55 },
  stoss: { rate: 24000, step: 4, gain: 0.42 },
  pauke: { rate: 22050, step: 4, gain: 0.7 },
  taiko: { rate: 22050, fixed: 40, gain: 0.75 },
  rahmen: { rate: 22050, fixed: 55, gain: 0.35 },
  holz: { rate: 32000, fixed: 80, gain: 0.25 },
  becken: { rate: 32000, fixed: 90, gain: 0.3 },
};
export const anchorOf = (inst, midi) => { const I = INST[inst]; return I.fixed ?? Math.round(midi / I.step) * I.step; };

export function renderInst(name, m) {
  const I = INST[name], rate = I.rate, f = mtof(m), r = new Rand((m * 131 + name.length * 977 + name.charCodeAt(0)) >>> 0);
  let x;
  switch (name) {
    case 'streicher': {
      const d = 4.4; x = buf(d, rate);
      for (const c of [-11, -4, 0, 5, 12]) mix(x, vocal({ rate, r, dur: d, wave: 'saw', f0: [[0, f * Math.pow(2, c / 1200)]], amp: 1, vib: [4.6 + r.next(), 0.0018], jitter: 0.0015 }), 0, rate, 0.2);
      filt(x, rate, 'lp', Math.min(3200, f * 5 + 500), 0.5); filt(x, rate, 'peak', 1100, 0.8, 2); filt(x, rate, 'hp', Math.min(f * 0.7, 80));
      x = makeLoop(x, rate, 1.2); break;
    }
    case 'chor': {
      const d = 4.4; x = buf(d, rate);
      const form = [[720, 110, 0], [1100, 130, -5], [2600, 180, -16], [3400, 250, -22]];
      for (const c of [-8, 0, 7]) mix(x, vocal({ rate, r, dur: d, wave: 'saw', tilt: 3000, f0: [[0, f * Math.pow(2, c / 1200)]], amp: 1, vib: [5 + r.next() * 0.6, 0.0045], jitter: 0.003, formA: form, direct: 0.04, breath: [[0, 0.06]], breathF: 2000 }), 0, rate, 0.33);
      filt(x, rate, 'hp', 70); x = makeLoop(x, rate, 1.2); break;
    }
    case 'blech': {
      const d = 3.6; x = buf(d, rate);
      for (const c of [-6, 0, 6]) mix(x, vocal({ rate, r, dur: d, wave: 'saw', f0: [[0, f * Math.pow(2, c / 1200)]], amp: 1, vib: [4.8, 0.002], jitter: 0.002 }), 0, rate, 0.33);
      filt(x, rate, 'lp', Math.min(2600, f * 3.5 + 200), 0.9); drive(x, 1.6); filt(x, rate, 'hp', 40);
      x = makeLoop(x, rate, 1.0); break;
    }
    case 'floete': {
      const d = 3.4, n = Math.ceil(d * rate); x = new Float32Array(n);
      let ph = r.next(), vp = 0;
      for (let i = 0; i < n; i++) { vp += 5.1 / rate; const ff = f * (1 + 0.004 * Math.sin(TAU * vp)); ph += ff / rate; const p = TAU * ph; x[i] = Math.sin(p) + 0.3 * Math.sin(2 * p) + 0.1 * Math.sin(3 * p) + 0.04 * Math.sin(4 * p); }
      norm(x, 1); mix(x, noiseBand(rate, d, r, { f: Math.min(f * 2, 8000), q: 1.5 }), 0, rate, 0.12);
      x = makeLoop(x, rate, 0.9); break;
    }
    case 'harfe': x = pluck(rate, f, 3.6, r, { t60: clamp(3.4 - f / 700, 0.8, 3.2), bright: 0.5, pick: 0.13, body: [[220, 1, 2], [560, 1.4, 2]] }); filt(x, rate, 'hp', 50); break;
    case 'celesta': { x = fmBell(rate, f, 2.6, { ratio: 4, index: 1.1, decay: 0.9 }); const y = fmBell(rate, f * 2, 1.4, { ratio: 3.5, index: 0.6, decay: 0.4 }); mix(x, y, 0, rate, 0.25); break; }
    case 'pizz': x = pluck(rate, f, 0.7, r, { t60: 0.45, bright: 0.35, pick: 0.2, body: [[140, 1.2, 4], [400, 1.4, 2]] }); filt(x, rate, 'lp', 2500); break;
    case 'stoss': {
      const d = 1.4, n = Math.ceil(d * rate); x = buf(d, rate);
      for (const c of [-7, 0, 7]) mix(x, vocal({ rate, r, dur: d, wave: 'saw', f0: [[0, f * Math.pow(2, c / 1200) * 0.985], [0.05, f * Math.pow(2, c / 1200)]], amp: [[0, 0], [0.02, 1], [0.25, 0.6], [1.1, 0.4], [d, 0]], jitter: 0.003 }), 0, rate, 0.33);
      const sv = new Biquad('lp', f * 8, 0.9, rate);
      for (let i = 0; i < n; i++) { if ((i & 31) === 0) sv.set(f * (2.5 + 6 * Math.exp(-i / rate / 0.18)) + 150); x[i] = sv.p(x[i]); }
      drive(x, 1.8); break;
    }
    case 'pauke': {
      const d = 2.6; x = buf(d, rate);
      mix(x, thud(rate, { f0: f * 1.08, f1: f, dur: d, decay: 0.7, fdec: 0.03, atk: 0.003 }), 0, rate, 1);
      mix(x, struck(rate, d, [[f * 1.5, 0.9, 0.5], [f * 1.98, 0.7, 0.35], [f * 2.44, 0.5, 0.2]], r, { exc: 0.004 }), 0, rate, 0.4);
      mix(x, noiseBand(rate, 0.06, r, { type: 'lp', f: 1500, env: [[0, 1], [0.06, 0]] }), 0, rate, 0.3); break;
    }
    case 'taiko': {
      const d = 1.6; x = buf(d, rate);
      mix(x, thud(rate, { f0: 105, f1: 58, dur: d, decay: 0.38, fdec: 0.05 }), 0, rate, 1);
      mix(x, noiseBand(rate, 0.12, r, { type: 'lp', f: 1200, env: [[0, 1], [0.12, 0]] }), 0, rate, 0.4);
      drive(x, 1.6); break;
    }
    case 'rahmen': {
      const d = 0.5; x = buf(d, rate);
      mix(x, thud(rate, { f0: 200, f1: 125, dur: d, decay: 0.09, fdec: 0.02 }), 0, rate, 1);
      mix(x, noiseBand(rate, 0.08, r, { f: 900, q: 0.8, env: [[0, 1], [0.08, 0]] }), 0, rate, 0.35); break;
    }
    case 'holz': x = struck(rate, 0.25, [[880, 0.08, 1], [2150, 0.05, 0.5], [3600, 0.03, 0.2]], r, { exc: 0.001 }); break;
    case 'becken': { x = noiseBand(rate, 3.2, r, { type: 'hp', f: 4500, env: [[0, 0], [2.9, 1], [3.2, 0]], envMode: 'exp' }); filt(x, rate, 'hs', 8000, 0.7, -6); break; }
  }
  if (!I.loop) { const a = Math.round(0.002 * rate), b = Math.round(0.03 * rate); for (let i = 0; i < a; i++) x[i] *= i / a; for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b; }
  norm(x, 0.9);
  return { data: x, rate };
}

// ---------- Harmonik ----------
const DOR = [0, 2, 3, 5, 7, 9, 10], AEO = [0, 2, 3, 5, 7, 8, 10];
const deg = (d, sc) => { const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return 62 + 12 * o + sc[i]; };
// b = Bass, p = Flächen-Lage, r = Stufe des Grundtons (für Melodie-Bausteine), sc = Tonleiter dazu
const CH = {
  Dm: { b: 38, p: [50, 57, 62, 65], r: 0, sc: DOR }, Bb: { b: 34, p: [46, 53, 58, 62], r: 5, sc: AEO },
  C: { b: 36, p: [48, 55, 60, 64], r: 6, sc: DOR }, F: { b: 41, p: [53, 57, 60, 65], r: 2, sc: DOR },
  G: { b: 43, p: [50, 55, 59, 62], r: 3, sc: DOR }, A: { b: 33, p: [49, 52, 57, 61], r: 4, sc: null },
  Am: { b: 45, p: [48, 52, 57, 60], r: 4, sc: DOR }, Gm: { b: 43, p: [50, 55, 58, 62], r: 3, sc: AEO },
  Eb: { b: 39, p: [51, 55, 58, 63], r: 0, sc: null }, Bbm: { b: 34, p: [49, 53, 58, 61], r: 0, sc: null },
};
// Leitmotiv (3/4, Viertel = 1): A – A' – B – B'
const THEME = [
  [['Dm', 'Bb', 'C', 'Dm'], [[57, 1], [62, 1], [64, 1], [65, 1.5], [64, 0.5], [62, 1], [60, 1.5], [57, 1.5], [62, 3]]],
  [['Dm', 'F', 'G', 'A'], [[57, 1], [62, 1], [64, 1], [65, 1.5], [67, 0.5], [69, 1], [71, 1.5], [69, 0.5], [67, 1], [69, 3]]],
  [['Bb', 'F', 'Dm', 'Am'], [[74, 2], [72, 1], [69, 2], [67, 1], [65, 1], [67, 1], [69, 1], [64, 3]]],
  [['F', 'Gm', 'C', 'Dm'], [[65, 2], [64, 1], [62, 2], [60, 1], [62, 1], [64, 1], [60, 1], [62, 3]]],
];
// Melodie-Bausteine aus dem Motiv (Stufen relativ zum Akkordgrundton, Dauer in Schlägen)
const CELLS = [
  [[-3, 1], [0, 1], [1, 1], [2, 3]],
  [[2, 1.5], [1, 0.5], [0, 2]],
  [[4, 1], [5, 1], [4, 1], [2, 1], [0, 2]],
  [[0, 1], [1, 1], [2, 1], [4, 3]],
  [[7, 2], [6, 1], [4, 3]],
  [[4, 1.5], [2, 0.5], [1, 1], [0, 3]],
  [[-1, 1], [0, 1], [2, 2], [1, 2]],
];

// Ereignis-Helfer
const ev = (t, inst, midi, dur, vel, pan = 0) => ({ t, inst, midi, dur, vel, pan });
function arp(E, t0, ch, beats, beat, vel, pat = 0, inst = 'harfe', oct = 0) {
  const p = ch.p.map((m) => m + oct);
  const P = [[0, 1, 2, 1, 3, 1, 2, 1], [0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 2, 3, 2, 1, 2]][pat % 3];
  for (let k = 0; k < beats * 2; k++) E.push(ev(t0 + k * beat / 2, inst, p[P[k % 8]], 2, vel * (k % 4 === 0 ? 1 : 0.72), (k % 2 ? 0.25 : -0.2)));
}
function cell(E, t0, ch, c, beat, inst, vel) {
  if (!ch.sc) return 0; let t = t0;
  for (const [d, b] of c) { E.push(ev(t, inst, deg(d + ch.r, ch.sc), b * beat * 0.95, vel, 0.1)); t += b * beat; }
  return t - t0;
}

// ---------- Komponisten (Generatoren liefern Abschnitte { events, len }) ----------
function* menue(R) {
  const beat = 60 / 66; let round = 0;
  while (true) {
    const E = []; let t = 0.2; const bar = 3 * beat;
    const pad = (ch, d, v = 0.3, inst = 'streicher') => { for (const m of CH[ch].p) E.push(ev(t, inst, m, d, v, (m % 3 - 1) * 0.3)); E.push(ev(t, 'streicher', CH[ch].b, d, v * 0.9)); };
    // Einleitung
    for (const ch of ['Dm', 'Dm', 'Bb', 'C']) { pad(ch, bar, 0.22); arp(E, t, CH[ch], 3, beat, 0.5, 0); t += bar; }
    // Thema
    THEME.forEach(([chords, mel], k) => {
      let mt = t;
      const lead = k >= 2 ? (round % 2 ? 'floete' : 'streicher') : 'floete';
      for (const [m, b] of mel) { E.push(ev(mt, lead, lead === 'streicher' ? m + 12 : m, b * beat * 0.97, lead === 'streicher' ? 0.42 : 0.55, 0.1)); mt += b * beat; }
      if (k >= 2 && lead === 'streicher') { let qt = t; for (const [m, b] of mel) { E.push(ev(qt, 'floete', m, b * beat * 0.97, 0.28, -0.1)); qt += b * beat; } }
      for (const ch of chords) { pad(ch, bar, 0.26, k === 2 && round % 2 ? 'chor' : 'streicher'); arp(E, t, CH[ch], 3, beat, 0.42, k % 2); t += bar; }
    });
    // Ausklang mit Motiv auf der Celesta
    for (const ch of ['Dm', 'Dm']) { pad(ch, bar * 1.2, 0.22); arp(E, t, CH[ch], 3, beat * 1.1, 0.35, 0); t += bar * 1.1; }
    [[69, 0], [74, 1], [76, 2]].forEach(([m, b]) => E.push(ev(t - bar * 2.2 + b * beat * 1.1, 'celesta', m + 12, 2, 0.5, 0.3)));
    E.push(ev(t, 'harfe', 50, 3, 0.4)); E.push(ev(t, 'harfe', 62, 3, 0.35));
    yield { events: E, len: t + 4 };
    yield { events: [], len: R.range(6, 12) };
    round++;
  }
}
const PROG_DOR = [['Dm', 'C', 'Bb', 'C'], ['Dm', 'F', 'C', 'G'], ['F', 'C', 'Dm', 'Bb'], ['Dm', 'Bb', 'F', 'C'], ['Bb', 'F', 'G', 'Dm'], ['Dm', 'Am', 'Bb', 'C']];
function* erkunden(R, o) {
  if (o.delay) yield { events: [], len: o.delay };
  while (true) {
    const reps = R.int(2, 3), beat = 60 / R.range(70, 78), bar = 4 * beat, E = []; let t = 0.1;
    const useArp = R.chance(0.75), useMel = R.chance(0.7), useCel = R.chance(0.35), useBass = R.chance(0.8), useDrum = R.chance(0.25), pat = R.int(0, 2);
    const padInst = R.chance(0.3) ? 'chor' : 'streicher';
    for (let rep = 0; rep < reps; rep++) {
      const prog = R.pick(PROG_DOR);
      prog.forEach((name, k) => {
        const ch = CH[name];
        for (const m of ch.p) E.push(ev(t, padInst, m, bar * 2, 0.2 + 0.05 * rep, (m % 3 - 1) * 0.35));
        if (useBass) E.push(ev(t, 'streicher', ch.b, bar * 2, 0.22));
        if (useArp && (rep > 0 || k > 0)) arp(E, t, ch, 8, beat, 0.32 + 0.06 * rep, pat);
        if (useMel && rep > 0 && (k % 2 === 0 || R.chance(0.3))) cell(E, t + beat * R.pick([0, 1, 2]), ch, R.pick(CELLS), beat, 'floete', 0.42);
        if (useCel && R.chance(0.5)) E.push(ev(t + beat * R.int(0, 6), 'celesta', ch.p[R.int(1, 3)] + 24, 2, 0.35, R.bi() * 0.6));
        if (useDrum) for (let b = 0; b < 2; b++) E.push(ev(t + b * bar, 'rahmen', 55, 0.5, 0.35));
        t += bar * 2;
      });
    }
    E.push(ev(t, 'harfe', 50, 3, 0.3));
    yield { events: E, len: t + 5 };
    yield { events: [], len: R.range(55, 140) };
  }
}
function* ruhe(R, o) {
  if (o.delay) yield { events: [], len: o.delay };
  while (true) {
    const beat = 60 / 58, bar = 4 * beat, E = []; let t = 0.1;
    const prog = R.pick([['Dm', 'Bb', 'F', 'C'], ['F', 'C', 'Dm', 'Bb'], ['Dm', 'G', 'Dm', 'C']]);
    for (let rep = 0; rep < 2; rep++) for (const name of prog) {
      const ch = CH[name];
      for (const m of ch.p) E.push(ev(t, 'streicher', m, bar * 4, 0.18, (m % 3 - 1) * 0.35));
      E.push(ev(t, 'chor', ch.p[2], bar * 4, 0.12));
      for (let k = 0; k < 4; k++) E.push(ev(t + k * beat * 1.5 + bar, 'harfe', ch.p[[0, 1, 2, 3][k]], 3, 0.25, R.bi() * 0.4));
      if (R.chance(0.4)) cell(E, t + bar * 2, ch, R.pick(CELLS), beat * 1.2, 'floete', 0.3);
      t += bar * 4;
    }
    yield { events: E, len: t + 5 };
    yield { events: [], len: R.range(60, 150) };
  }
}
function* nacht(R, o) {
  if (o.delay) yield { events: [], len: o.delay };
  const PENT = [62, 65, 67, 69, 72, 74, 77, 79, 81];
  while (true) {
    const beat = 60 / 52, bar = 4 * beat, E = []; let t = 0.1;
    const prog = R.pick([['Dm', 'Bb', 'Gm', 'Dm'], ['Dm', 'Am', 'Bb', 'Dm'], ['Gm', 'Dm', 'Bb', 'A']]);
    for (const name of prog) {
      const ch = CH[name];
      for (const m of ch.p) E.push(ev(t, 'chor', m, bar * 3, 0.16, (m % 3 - 1) * 0.4));
      E.push(ev(t, 'streicher', 38, bar * 3, 0.16));
      for (let k = 0; k < R.int(2, 5); k++) { const m = R.pick(PENT) + 12; if (name !== 'A' || m % 12 !== 0) E.push(ev(t + R.range(0, bar * 2.6), 'celesta', m, 2.5, R.range(0.18, 0.32), R.bi() * 0.7)); }
      t += bar * 3;
    }
    yield { events: E, len: t + 5 };
    yield { events: [], len: R.range(70, 160) };
  }
}
function* gefahr(R) {
  const beat = 60 / 92, bar = 4 * beat, OST = [[38, 38, 39, 38, 38, 38, 36, 38], [38, 38, 39, 38, 41, 39, 38, 36]];
  let loop = 0;
  while (true) {
    const E = []; let t = 0.05;
    for (const [name, nb] of [['Dm', 2], ['Eb', 2], ['Dm', 2], ['Bb', 1], ['A', 1]]) {
      const ch = CH[name];
      for (const m of ch.p) E.push(ev(t, 'streicher', m, bar * nb, 0.2, (m % 3 - 1) * 0.4));
      E.push(ev(t, 'chor', ch.p[3] + 12, bar * nb, 0.1));
      for (let b = 0; b < nb; b++) {
        const tb = t + b * bar, ost = OST[(loop + b) % 2];
        for (let k = 0; k < 8; k++) E.push(ev(tb + k * beat / 2, 'pizz', name === 'Eb' && ost[k] === 38 ? 39 : name === 'A' && ost[k] === 38 ? 33 + 12 : ost[k], 0.5, k % 4 === 0 ? 0.7 : 0.48, -0.15));
        E.push(ev(tb, 'taiko', 40, 1, 0.42)); E.push(ev(tb + beat * 0.5, 'taiko', 40, 1, 0.25));
        if (loop % 2 && b === 0) E.push(ev(tb + beat * 2, 'rahmen', 55, 0.5, 0.3));
      }
      t += bar * nb;
    }
    if (loop % 2) E.push(ev(t - 3.2, 'becken', 90, 3.2, 0.5));
    loop++;
    yield { events: E, len: t };
  }
}
function* kampf(R) {
  const beat = 60 / 132, bar = 4 * beat, OST = [38, 38, 50, 38, 39, 38, 48, 38];
  let loop = 0;
  while (true) {
    const E = []; let t = 0.05;
    for (const [name, nb] of [['Dm', 2], ['Bb', 2], ['Gm', 1], ['A', 1], ['Dm', 1], ['A', 1]]) {
      const ch = CH[name], tr = ch.b - 38 + (ch.b < 36 ? 12 : 0);
      for (const m of ch.p) E.push(ev(t, 'stoss', m, 1.2, 0.5, (m % 3 - 1) * 0.4));
      E.push(ev(t, 'streicher', ch.p[3] + 12, bar * nb, 0.2));
      for (let b = 0; b < nb; b++) {
        const tb = t + b * bar;
        for (let k = 0; k < 8; k++) E.push(ev(tb + k * beat / 2, 'pizz', OST[k] + (OST[k] === 38 ? tr : 0), 0.4, k % 2 ? 0.5 : 0.72, -0.1));
        for (const s of [0, 1.5, 2]) E.push(ev(tb + s * beat, 'taiko', 40, 1, s === 0 ? 0.75 : 0.55, 0));
        for (let k = 0; k < 8; k++) E.push(ev(tb + k * beat / 2, 'rahmen', 55, 0.3, k % 2 ? 0.22 : 0.32, 0.3));
        for (const s of [1, 3]) E.push(ev(tb + s * beat, 'holz', 80, 0.2, 0.45, -0.3));
      }
      t += bar * nb;
    }
    if (loop % 2 === 1) { // Motiv heroisch im Blech über Takt 1–2 der nächsten Runde
      let mt = 0.05; for (const [m, b] of [[57, 1], [62, 1], [64, 1], [65, 3], [64, 1], [62, 1]]) { E.push(ev(t + mt, 'blech', m, b * beat * 0.95, 0.42, 0.1)); mt += b * beat; }
    }
    loop++;
    yield { events: E, len: t };
  }
}
function* boss(R) {
  const beat = 60 / 84, bar = 4 * beat;
  let loop = 0;
  while (true) {
    const E = []; let t = 0.05;
    for (const [name, nb] of [['Dm', 2], ['Eb', 2], ['Bbm', 2], ['A', 2]]) {
      const ch = CH[name];
      for (const m of ch.p) { E.push(ev(t, 'blech', m - 12, bar * nb, 0.36, (m % 3 - 1) * 0.3)); E.push(ev(t, 'chor', m, bar * nb, 0.22, -(m % 3 - 1) * 0.3)); }
      E.push(ev(t, 'streicher', ch.b - 12 < 26 ? ch.b : ch.b - 12, bar * nb, 0.3));
      for (let b = 0; b < nb; b++) {
        const tb = t + b * bar;
        E.push(ev(tb, 'pauke', 38, 2.5, 0.8)); E.push(ev(tb + beat * 2, 'pauke', 33, 2.5, 0.65));
        E.push(ev(tb, 'taiko', 40, 1.5, 0.8));
        for (let k = 0; k < 4; k++) E.push(ev(tb + k * beat, 'pizz', ch.b, 0.4, 0.6));
      }
      t += bar * nb;
    }
    // dunkle Fassung des Leitmotivs (phrygisch) im tiefen Blech
    let mt = 0.05; for (const [m, b] of [[45, 2], [50, 2], [51, 2], [53, 6], [51, 2], [50, 2]]) { E.push(ev(mt, 'blech', m, b * beat * 0.95, 0.5)); mt += b * beat; }
    for (let k = 0; k < 8; k++) E.push(ev(t - beat * 2 + k * beat / 4, 'taiko', 40, 1, 0.3 + k * 0.06));
    E.push(ev(t - 3.2, 'becken', 90, 3.2, 0.55));
    loop++;
    yield { events: E, len: t };
  }
}
const COMPOSERS = { menue, erkunden, ruhe, nacht, gefahr, kampf, boss };
export const MUSIC_STATES = ['menue', 'ruhe', 'erkunden', 'nacht', 'gefahr', 'kampf', 'boss', 'still'];
const STATE_VOL = { menue: 1, ruhe: 0.8, erkunden: 0.85, nacht: 0.75, gefahr: 0.85, kampf: 0.95, boss: 1 };
const TENSE = { gefahr: 1, kampf: 1, boss: 1 };

// Welche Klangproben braucht ein Zustand? (für Vorberechnung)
export function samplesFor(state) {
  const C = COMPOSERS[state]; if (!C) return [];
  const g = C(new Rand(7), {}), set = new Set();
  for (let i = 0; i < 8; i++) { const s = g.next().value; if (!s) break; for (const e of s.events) set.add(e.inst + ':' + anchorOf(e.inst, e.midi)); }
  if (state === 'erkunden' || state === 'ruhe') for (const name of Object.keys(CH)) for (const m of CH[name].p) { set.add('harfe:' + anchorOf('harfe', m)); set.add('streicher:' + anchorOf('streicher', m)); set.add('chor:' + anchorOf('chor', m)); }
  return [...set].map((k) => { const [i, a] = k.split(':'); return [i, +a]; });
}

// ---------- Abspieler ----------
class Player {
  constructor(m, state, opts) {
    const ctx = m.h.ctx;
    this.m = m; this.state = state; this.q = []; this.cursor = 0; this.voices = [];
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(m.bus);
    this.t0 = ctx.currentTime + (opts.startIn || 0.05);
    this.gen = COMPOSERS[state](new Rand((Math.random() * 1e9) >>> 0), opts);
    const fi = opts.fadeIn ?? 1.5, v = STATE_VOL[state] || 1;
    this.out.gain.setValueAtTime(0, ctx.currentTime); this.out.gain.linearRampToValueAtTime(v, this.t0 + fi);
  }
  pump(now, ahead) {
    while (this.cursor < now - this.t0 + ahead) {
      const s = this.gen.next().value; if (!s) break;
      s.events.sort((a, b) => a.t - b.t);
      for (const e of s.events) this.q.push({ ...e, t: e.t + this.cursor });
      this.cursor += s.len;
    }
    while (this.q.length && this.q[0].t + this.t0 < now + ahead) { const e = this.q.shift(); const when = this.t0 + e.t; if (when > now - 0.05) this.m.note(e, Math.max(when, now), this); }
    if (this.voices.length > 64) this.voices = this.voices.filter((v) => v.end > now);
  }
  fadeOut(sec) {
    const ctx = this.m.h.ctx, now = ctx.currentTime, g = this.out.gain;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + sec);
    this.dead = now + sec + 0.1;
    for (const v of this.voices) if (v.start > now) { try { v.src.stop(); } catch (e) { /* */ } }
  }
  dispose() { this.out.disconnect(); }
}

export class Music {
  constructor(host) {
    this.h = host; this.state = 'still'; this.cur = null; this.old = []; this.bus = null;
  }
  attach(bus) { this.bus = bus; }
  set(state, opts = {}) {
    if (!COMPOSERS[state] && state !== 'still') return;
    if (state === this.state && !opts.force) return;
    const prev = this.state; this.state = state;
    this.pending = { state, prev, opts };
    // gebrauchte Proben vorziehen
    for (const [i, a] of samplesFor(state)) this.h._buffer('mus', i, a, false, 5);
  }
  start(p) {
    const { state, prev, opts } = p;
    const tense = TENSE[state], wasTense = TENSE[prev];
    if (this.cur) { this.cur.fadeOut(tense ? (wasTense ? 2 : 1.5) : wasTense ? 5 : 6); this.old.push(this.cur); this.cur = null; }
    if (state === 'still') return;
    let delay = 0, fadeIn = 2;
    if (!opts.immediate) {
      if (state === 'menue') { delay = 0; fadeIn = 2.5; }
      else if (tense) { fadeIn = state === 'gefahr' ? 2.5 : 0.6; }
      else delay = prev === 'menue' || prev === 'still' ? 4 + Math.random() * 8 : wasTense ? 15 + Math.random() * 20 : 8 + Math.random() * 15;
    }
    this.cur = new Player(this, state, { delay, fadeIn, startIn: 0.1 });
  }
  update() {
    const ctx = this.h.ctx; if (!ctx || !this.bus) return;
    if (this.pending) { this.start(this.pending); this.pending = null; }
    const now = ctx.currentTime;
    if (this.cur) this.cur.pump(now, 0.6);
    this.old = this.old.filter((p) => { if (now > p.dead) { p.dispose(); return false; } return true; });
  }
  note(e, when, player) {
    const h = this.h, ctx = h.ctx, I = INST[e.inst]; if (!I) return;
    const a = anchorOf(e.inst, e.midi), b = h._buffer('mus', e.inst, a, true); if (!b) return;
    const src = ctx.createBufferSource(); src.buffer = b;
    if (!I.fixed) src.playbackRate.value = Math.pow(2, (e.midi - a) / 12);
    const g = ctx.createGain(), vel = e.vel * I.gain;
    let end;
    if (I.loop) {
      src.loop = true;
      const atk = Math.min(I.atk, e.dur * 0.5), rel = I.rel;
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + atk);
      g.gain.setValueAtTime(vel, when + Math.max(atk, e.dur)); g.gain.setTargetAtTime(0, when + Math.max(atk, e.dur), rel / 3);
      end = when + Math.max(atk, e.dur) + rel * 1.6;
      src.start(when, Math.random() * b.duration * 0.9);
    } else {
      g.gain.value = vel; end = when + b.duration / src.playbackRate.value;
      src.start(when);
    }
    src.stop(end + 0.05);
    let head = g;
    src.connect(g);
    if (e.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(e.pan, -1, 1); g.connect(p); head = p; }
    head.connect(player.out);
    player.voices.push({ src, start: when, end });
    src.onended = () => { src.disconnect(); g.disconnect(); if (head !== g) head.disconnect(); };
  }
  stopAll() { if (this.cur) { this.cur.fadeOut(0.3); this.old.push(this.cur); this.cur = null; } this.state = 'still'; }
}
