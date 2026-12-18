// Urzeit – Tierstimmen. Jede Art hat ein Stimmprofil (Grundton, Formanten bei geschlossenem/offenem Maul,
// Rauheit, Kehlsack-/Brustresonanz, Zischen …). Daraus entstehen die Laute 'ruf', 'bruell', 'angriff',
// 'schmerz', 'tod', 'schlaf' und 'baby'. Besondere Arten (Parasaurolophus-Röhre, Mammut-Trompete,
// Hypsilophodon-Zwitschern, Säbelzahn-Schnurren …) haben eigene Rezepte.
// Große Tiere: tiefes Grollen mit (fast) geschlossenem Maul, Grundton im Infraschall-Bereich, aber kräftige
// Obertöne bei 150–600 Hz, damit man sie auch über die iPhone-Lautsprecher hört.
import {
  Rand, hashStr, vocal, noiseBand, thud, struck, mix, finish, norm, buf, smoothRand, addBubble, drive,
  OnePole, Biquad, peakOf,
} from './dsp.js';

export const CREATURE_KINDS = ['ruf', 'bruell', 'angriff', 'schmerz', 'tod', 'schlaf', 'baby'];
// Anzahl vorberechneter Varianten je Laut (weitere Abwechslung über Tonhöhe/Lautstärke beim Abspielen)
export const KIND_VARIANTS = { ruf: 3, bruell: 2, angriff: 2, schmerz: 2, tod: 1, schlaf: 1, baby: 2 };
// relative Lautstärke je Laut
export const KIND_LEVEL = { ruf: 0.85, bruell: 1.0, angriff: 0.95, schmerz: 0.85, tod: 0.9, schlaf: 0.32, baby: 0.6 };

const F = (list, m) => list.map((f) => [f[0] * m, f[1] * m, f[2]]);

// Stimmprofile. rate = Abtastrate der vorberechneten Puffer (tiefe Tiere brauchen weniger).
// ref = Entfernung (m), in der der Laut volle Lautstärke hat (laute Rufer weiter).
const P = {
  hypsi: {
    rate: 32000, ref: 4, f0: 1100, tilt: 7000, size: 0.45, breathF: 3000, babyMul: 2.2,
    fC: [[1800, 500, 0], [3200, 700, -6], [4600, 900, -12]], fO: [[2200, 500, 0], [3600, 700, -3], [5200, 900, -9]],
    rough: 0.15, roughHz: 60, rasp: 0.15, jitter: 0.02, snap: 'beak', drive: 1.2,
  },
  raptor: {
    rate: 32000, ref: 8, f0: 300, tilt: 2600, size: 0.8, breathF: 1500, babyMul: 7,
    fC: [[420, 150, 0], [1100, 250, -6], [2400, 400, -12]], fO: [[800, 200, 0], [1600, 300, -2], [2900, 400, -5], [4000, 600, -10]],
    rough: 0.4, roughHz: 35, rasp: 0.5, jitter: 0.05, sub: 0.3, hiss: [3200, 1.2], drive: 2.2, snap: 'jaw',
    roarMul: 2.1, barkMul: 2.0, painMul: 3.3, deathMul: 1.7,
  },
  trike: {
    rate: 22050, ref: 15, f0: 78, tilt: 900, size: 1.4, breathF: 600, babyMul: 3.4,
    fC: [[230, 90, 0], [650, 160, -4], [1500, 250, -10]], fO: [[380, 120, 0], [900, 200, -2], [2000, 300, -8], [3000, 400, -14]],
    rough: 0.35, roughHz: 13, rasp: 0.3, jitter: 0.03, sub: 0.25, chest: [110, 1.5, 6], drive: 1.8, snap: 'beakBig',
    snort: true, rufDur: 1.4, rufOpen: 0.25, inhale: true,
  },
  stego: {
    rate: 22050, ref: 15, f0: 92, tilt: 700, size: 1.3, breathF: 700, babyMul: 3.2,
    fC: [[300, 80, 0], [700, 150, -8], [1600, 250, -14]], fO: [[420, 120, 0], [950, 200, -4], [2100, 300, -10]],
    rough: 0.3, roughHz: 15, rasp: 0.25, jitter: 0.03, sub: 0.2, chest: [120, 1.5, 5], drive: 1.6, snap: null, hiss: [2000, 0.9],
  },
  brachio: {
    rate: 22050, ref: 40, f0: 30, tilt: 520, size: 2.3, breathF: 350, babyMul: 5.5,
    fC: [[160, 60, 0], [420, 90, -3], [780, 140, -8], [1300, 200, -14]], fO: [[240, 80, 0], [600, 120, -2], [1100, 180, -6], [1900, 250, -12]],
    rough: 0.25, roughHz: 8, rasp: 0.2, jitter: 0.02, sub: 0.35, chest: [70, 1.2, 8], drive: 1.5, biphon: 1.5, biphonAmt: 0.28,
    rufDur: 1.5, rufOpen: 0.15, inhale: true, snore: 0.6,
  },
  parasaur: {
    rate: 22050, ref: 25, f0: 52, tilt: 1800, size: 1.3, breathF: 500, babyMul: 2.5,
    fC: [[300, 120, 0], [800, 200, -4], [1800, 300, -10]], fO: [[420, 150, 0], [1000, 220, -2], [2200, 300, -8]],
    rough: 0.2, roughHz: 12, rasp: 0.2, jitter: 0.015, sub: 0, chest: [150, 1.2, 4], drive: 1.4, snap: 'beakBig',
  },
  rex: {
    rate: 22050, ref: 30, f0: 33, tilt: 650, size: 2.0, breathF: 500, babyMul: 11,
    fC: [[140, 60, 0], [380, 100, -2], [900, 160, -8], [1700, 250, -14]], fO: [[300, 100, 0], [750, 160, 0], [1600, 250, -5], [2600, 350, -10]],
    rough: 0.5, roughHz: 16, rasp: 0.6, jitter: 0.04, sub: 0.4, chest: [80, 1.3, 8], drive: 2.8, snap: 'bigjaw', hiss: [2200, 0.9],
    biphon: 1.49, biphonAmt: 0.3, roarMul: 1.45, rufDur: 1.3, rufOpen: 0.06, inhale: true, snore: 0.8,
  },
  ptera: {
    rate: 32000, ref: 10, f0: 430, tilt: 4000, size: 0.7, breathF: 2000, babyMul: 5,
    fC: [[900, 200, 0], [1700, 300, -3], [2900, 400, -8]], fO: [[1100, 250, 0], [2000, 300, 0], [3200, 400, -5]],
    rough: 0.6, roughHz: 70, rasp: 0.5, jitter: 0.05, sub: 0.4, drive: 2.2, snap: 'beak',
    rufSyl: 2, rufDur: 0.9, rufOpen: 0.7, roarMul: 1.5, barkMul: 1.6, painMul: 1.9,
  },
  spino: {
    rate: 22050, ref: 20, f0: 32, tilt: 620, size: 1.9, breathF: 450, babyMul: 15,
    fC: [[160, 60, 0], [420, 100, -3], [1000, 160, -9]], fO: [[280, 90, 0], [700, 150, 0], [1500, 220, -6], [2500, 300, -12]],
    rough: 0.6, roughHz: 11, rasp: 0.5, jitter: 0.06, sub: 0.35, chest: [75, 1.3, 7], drive: 2.4, snap: 'bigjaw', hiss: [2600, 1.0],
    gurgle: 0.55, biphon: 1.42, biphonAmt: 0.22, roarMul: 1.7, rufDur: 1.2, rufOpen: 0.08, snore: 0.4,
  },
  anky: {
    rate: 22050, ref: 12, f0: 88, tilt: 1300, size: 1.1, breathF: 900, babyMul: 3.2,
    fC: [[300, 70, 0], [1100, 150, -3], [2500, 250, -10]], fO: [[420, 100, 0], [1200, 180, 0], [2600, 300, -8]],
    rough: 0.35, roughHz: 18, rasp: 0.35, jitter: 0.03, sub: 0.2, chest: [130, 1.5, 4], drive: 1.8,
    snort: true, rufSyl: 3, rufShape: 'grunt', rufDur: 1.2, rufOpen: 0.3, snore: 0.7,
  },
  mammut: {
    rate: 32000, ref: 20, f0: 20, tilt: 480, size: 1.6, breathF: 500, babyMul: 1,
    fC: [[150, 60, 0], [420, 100, -3], [900, 150, -8]], fO: [[260, 90, 0], [650, 140, -2], [1300, 200, -8]],
    rough: 0.3, roughHz: 10, rasp: 0.25, jitter: 0.03, sub: 0.3, chest: [60, 1.2, 6], drive: 2, rufDur: 1.5, rufOpen: 0.12, snore: 0.4,
  },
  smilodon: {
    rate: 32000, ref: 8, f0: 125, tilt: 1600, size: 1.0, breathF: 1200, babyMul: 5.5,
    fC: [[350, 120, 0], [800, 180, -4], [2400, 300, -12]], fO: [[750, 150, 0], [1250, 200, -1], [2600, 300, -6], [3500, 400, -12]],
    rough: 0.45, roughHz: 30, rasp: 0.5, jitter: 0.04, sub: 0.3, chest: [160, 1.5, 4], drive: 2.0, snap: 'jaw', hiss: [3500, 0.8],
    roarMul: 1.5, painMul: 2.6, deathMul: 1.2,
  },
  dodo: {
    rate: 32000, ref: 5, f0: 260, tilt: 3200, size: 0.6, breathF: 1800, babyMul: 2.4,
    fC: [[600, 180, 0], [1400, 260, -6], [2600, 380, -12]], fO: [[800, 200, 0], [1700, 300, -3], [2900, 400, -9]],
    rough: 0.25, roughHz: 45, rasp: 0.15, jitter: 0.04, sub: 0.15, drive: 1.5, snap: 'beak',
    rufSyl: 2, rufDur: 0.7, rufOpen: 0.5, painMul: 1.6,
  },
  proto: {
    rate: 32000, ref: 7, f0: 150, tilt: 1800, size: 0.85, breathF: 1100, babyMul: 3,
    fC: [[380, 120, 0], [1000, 200, -5], [2200, 300, -11]], fO: [[520, 150, 0], [1250, 220, -2], [2500, 320, -8]],
    rough: 0.35, roughHz: 24, rasp: 0.3, jitter: 0.03, sub: 0.2, chest: [180, 1.5, 3], drive: 1.7, snap: 'beakBig',
    snort: true, rufSyl: 2, rufShape: 'grunt', rufDur: 0.9, rufOpen: 0.3,
  },
  fisch: { rate: 32000, ref: 3, f0: 400, tilt: 4000, size: 0.3, breathF: 2000, fC: [[800, 200, 0]], fO: [[800, 200, 0]] },
};
export const CREATURE_REF = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.ref]));
export const CREATURE_SPECIES = Object.keys(P);

// ---------- Bausteine ----------
function V(p, r, o) {
  return vocal({
    rate: p.rate, r, wave: 'saw', tilt: p.tilt, jitter: p.jitter, sub: p.sub, roughHz: p.roughHz, chest: p.chest,
    formA: p.fC, formB: p.fO, breathF: p.breathF, ...o,
  });
}
// mit Biphonation (zweite, unabhängige Stimmquelle – typisch für große Tiere, klingt unheimlich)
function VV(p, r, o) {
  const a = V(p, r, o);
  if (!p.biphon) return a;
  const b = V(p, r, { ...o, f0: o.f0.map((q) => [q[0], q[1] * p.biphon]), sub: 0, drive: o.drive ? o.drive * 0.8 : 0, rasp: null });
  for (let i = 0; i < a.length; i++) a[i] += b[i] * p.biphonAmt;
  return norm(a, 1);
}
function snap(p, r, kind) {
  const rate = p.rate;
  if (kind === 'beak') return norm(struck(rate, 0.12, [[1800, 0.03, 1], [3100, 0.02, 0.6], [4700, 0.015, 0.4]], r, { exc: 0.001 }));
  if (kind === 'beakBig') {
    const a = struck(rate, 0.2, [[700, 0.05, 1], [1500, 0.04, 0.7], [2800, 0.025, 0.4]], r, { exc: 0.002 });
    mix(a, thud(rate, { f0: 160, f1: 70, dur: 0.2, decay: 0.04 }), 0, rate, 1.5); return norm(a);
  }
  if (kind === 'jaw') {
    const a = struck(rate, 0.25, [[420, 0.05, 1], [1100, 0.04, 0.6], [2300, 0.03, 0.4]], r, { exc: 0.002 });
    mix(a, thud(rate, { f0: 180, f1: 70, dur: 0.25, decay: 0.05 }), 0, rate, 2); return norm(a);
  }
  const a = struck(rate, 0.5, [[160, 0.08, 1], [390, 0.07, 0.8], [900, 0.05, 0.5], [1700, 0.03, 0.3]], r, { exc: 0.004 });
  mix(a, thud(rate, { f0: 110, f1: 40, dur: 0.45, decay: 0.1 }), 0, rate, 3);
  mix(a, noiseBand(rate, 0.12, r, { f: 2500, q: 0.8, env: [[0, 1], [0.12, 0]] }), 0, rate, 0.4);
  return norm(a);
}
function breathe(p, r, dur, inhale, flutter = 0) {
  const x = noiseBand(p.rate, dur, r, {
    color: 'pink', f: p.breathF * (inhale ? 1.5 : 1), q: 0.9, order: 2,
    env: inhale ? [[0, 0], [dur * 0.6, 1], [dur, 0]] : [[0, 0], [dur * 0.15, 1], [dur, 0]], envMode: 'cos',
  });
  if (flutter) { // Schnarchen: Gaumensegel flattert
    const hz = 28 + 10 * r.next(); let ph = 0;
    for (let i = 0; i < x.length; i++) { ph += hz / p.rate; x[i] *= 1 - flutter + flutter * Math.pow(0.5 + 0.5 * Math.sin(6.2832 * ph), 3) * 2; }
  }
  return norm(x, 1);
}
function snort(p, r, dur) {
  const x = noiseBand(p.rate, dur, r, { color: 'white', fpts: [[0, p.breathF * 2.2], [dur, p.breathF * 1.2]], q: 1.3, order: 2, env: [[0, 0], [0.015, 1], [dur * 0.3, 0.6], [dur, 0]] });
  mix(x, thud(p.rate, { f0: p.f0 * 2.5, f1: p.f0 * 1.5, dur: dur * 0.6, decay: dur * 0.15 }), 0, p.rate, 0.4);
  return norm(x, 1);
}
// Gurgeln (nasser Rachen, Krokodil-artig): unregelmäßige Amplitude + Blasen
function gurgle(x, p, r, amt) {
  const g = smoothRand(x.length, p.rate, 26, r);
  for (let i = 0; i < x.length; i++) x[i] *= 1 - amt + amt * Math.min(1, Math.max(0, 0.55 + 0.9 * g[i]));
  const dur = x.length / p.rate, b = new Float32Array(x.length);
  for (let k = 0; k < dur * 14 * amt; k++) addBubble(b, p.rate, r.range(0, dur - 0.1), r.range(180, 520), r.range(0.3, 1), r.range(0.015, 0.035));
  const bf = new Biquad('lp', 900, 0.7, p.rate);
  const pk = Math.max(1e-9, peakOf(x));
  for (let i = 0; i < x.length; i++) x[i] += bf.p(b[i]) * 0.25 * pk * Math.min(1, Math.abs(x[i]) / pk * 3);
  return x;
}
// Röhren-Resonator (Parasaurolophus-Kamm): Kammfilter mit negativer Rückkopplung → Resonanzen bei
// ungeraden Vielfachen von fT (hohl, wie eine gedackte Pfeife)
function tube(x, rate, fT, fb = 0.86, damp = 2600) {
  const D = rate / (2 * fT), Di = Math.floor(D), fr = D - Di, L = Di + 4, line = new Float32Array(L), lp = new OnePole(rate, damp);
  let w = 0;
  for (let i = 0; i < x.length; i++) {
    const r0 = (w - Di + L) % L, r1 = (r0 - 1 + L) % L;
    const d = line[r0] * (1 - fr) + line[r1] * fr;
    const y = x[i] - fb * lp.lp(d);
    line[w] = y; w = (w + 1) % L; x[i] = y;
  }
  return x;
}
const babyOf = (p) => {
  const m = Math.sqrt(p.babyMul || 3);
  return { ...p, f0: p.f0 * (p.babyMul || 3), fC: F(p.fC, m), fO: F(p.fO, m), tilt: p.tilt * m * 1.5, chest: null, sub: (p.sub || 0) * 0.5, biphon: 0, drive: (p.drive || 1) * 0.7 };
};

// ---------- Allgemeine Vorlagen ----------
const T = {
  ruf(p, r) {
    const sz = p.size, syl = p.rufSyl || 1, rate = p.rate;
    const total = (p.rufDur || 1.5) * sz * r.range(0.85, 1.15);
    const pre = p.inhale ? 0.35 * Math.sqrt(sz) : p.snort ? 0.3 * Math.sqrt(sz) : 0;
    const out = buf(pre + total * 1.3 + 0.3, rate);
    if (p.inhale) mix(out, breathe(p, r, pre + 0.1, true), 0, rate, 0.18);
    else if (p.snort) mix(out, snort(p, r, pre), 0, rate, 0.45);
    let t = pre;
    for (let k = 0; k < syl; k++) {
      const d = total / syl * r.range(0.65, 0.8) * (k === syl - 1 && syl > 1 ? 1.25 : 1);
      const f = p.f0 * r.range(0.92, 1.08);
      const c = p.rufShape === 'grunt' ? [[0, f * 1.15], [d * 0.3, f], [d, f * 0.8]] : [[0, f * 0.9], [d * 0.3, f * r.range(1.05, 1.15)], [d * 0.7, f], [d, f * 0.8]];
      const v = VV(p, r, {
        dur: d, f0: c, amp: [[0, 0], [d * (p.rufShape === 'grunt' ? 0.06 : 0.15), 1], [d * 0.7, 0.85], [d, 0]],
        open: [[0, 0.05], [d * 0.4, p.rufOpen ?? 0.3], [d, 0.05]], rough: [[0, p.rough * 0.6], [d, p.rough]],
        rasp: [[0, p.rasp * 0.15], [d, p.rasp * 0.3]], breath: [[0, 0.06], [d, 0.03]], drive: (p.drive || 1) * 0.8,
      });
      mix(out, v, t, rate, 1);
      t += d + total / syl * r.range(0.12, 0.25);
    }
    return out;
  },
  bruell(p, r) {
    const sz = p.size, rate = p.rate, d = 1.6 * Math.pow(sz, 0.8) * r.range(0.9, 1.12);
    const pre = p.inhale ? 0.4 * Math.sqrt(sz) : 0.05;
    const out = buf(pre + d + 0.25, rate);
    if (p.inhale) mix(out, breathe(p, r, pre + 0.1, true), 0, rate, 0.22);
    const f = p.f0 * (p.roarMul || 1.35) * r.range(0.92, 1.08);
    const v = VV(p, r, {
      dur: d, f0: [[0, f * 0.75], [d * 0.18, f * 1.1], [d * 0.5, f * r.range(0.95, 1.05)], [d * 0.8, f * 0.88], [d, f * 0.6]],
      amp: [[0, 0], [d * 0.07, 0.8], [d * 0.2, 1], [d * 0.75, 0.9], [d, 0]], open: [[0, 0.2], [d * 0.2, 1], [d * 0.75, 0.85], [d, 0.3]],
      rough: [[0, p.rough * 0.5], [d * 0.5, p.rough * 0.8], [d, Math.min(0.95, p.rough * 1.2)]],
      rasp: [[0, p.rasp * 0.5], [d * 0.3, p.rasp], [d, p.rasp * 1.2]], jitter: p.jitter * 1.6,
      drive: (p.drive || 1.5) * 1.25, breath: [[0, 0.1], [d, 0.2]],
    });
    mix(out, v, pre, rate, 1);
    if (p.hiss) { const hd = 0.55 * Math.sqrt(sz); mix(out, noiseBand(rate, hd, r, { f: p.hiss[0], q: p.hiss[1], order: 2, env: [[0, 0], [0.08, 1], [hd, 0]] }), Math.max(0, pre - 0.15), rate, 0.22); }
    return out;
  },
  angriff(p, r) {
    const sz = Math.sqrt(p.size), rate = p.rate, d = 0.42 * sz * r.range(0.85, 1.15), f = p.f0 * (p.barkMul || 1.5) * r.range(0.9, 1.1);
    const out = buf(d + 0.5 * sz + 0.1, rate);
    const v = VV(p, r, {
      dur: d, f0: [[0, f * 1.05], [d * 0.3, f * 1.2], [d, f * 0.8]], amp: [[0, 0], [0.015, 1], [d * 0.5, 0.8], [d, 0]],
      open: [[0, 0.6], [d * 0.2, 1], [d, 0.5]], rough: [[0, p.rough]], rasp: [[0, Math.min(1, p.rasp * 1.2)]], drive: (p.drive || 1.5) * 1.4, jitter: p.jitter * 1.3,
    });
    mix(out, v, 0, rate, 1);
    if (p.snap) mix(out, snap(p, r, p.snap), d * 0.85, rate, 0.85);
    else if (p.hiss) mix(out, noiseBand(rate, 0.3, r, { f: p.hiss[0], q: p.hiss[1], env: [[0, 0], [0.03, 1], [0.3, 0]] }), d * 0.7, rate, 0.5);
    return out;
  },
  schmerz(p, r) {
    const sz = Math.sqrt(p.size), d = 0.55 * sz * r.range(0.85, 1.2), f = p.f0 * (p.painMul || 1.9) * r.range(0.9, 1.1);
    return VV(p, r, {
      dur: d, f0: [[0, f * 0.85], [d * 0.25, f * 1.15], [d, f * 0.7]], amp: [[0, 0], [0.02, 1], [d * 0.4, 0.9], [d, 0]],
      open: [[0, 0.7], [d * 0.3, 1], [d, 0.4]], rough: [[0, p.rough * 0.8], [d, p.rough]], rasp: [[0, p.rasp * 0.6]],
      jitter: p.jitter * 2, drive: p.drive || 1.3,
    });
  },
  tod(p, r) {
    const sz = p.size, rate = p.rate, d = 1.9 * Math.pow(sz, 0.7) * r.range(0.9, 1.1), f = p.f0 * (p.deathMul || 1.2);
    const bd = 0.9 * Math.sqrt(sz);
    const out = buf(d + bd + 0.1, rate);
    const v = VV(p, r, {
      dur: d, f0: [[0, f * 1.1], [d * 0.15, f * 1.2], [d * 0.6, f * 0.8], [d, f * 0.45]],
      amp: [[0, 0], [d * 0.06, 1], [d * 0.4, 0.8], [d * 0.8, 0.4], [d, 0]], open: [[0, 0.8], [d * 0.5, 0.5], [d, 0.1]],
      rough: [[0, p.rough * 0.6], [d * 0.6, 0.8], [d, 0.95]], roughHz: p.roughHz * 0.7, rasp: [[0, p.rasp * 0.5], [d, p.rasp]],
      jitter: p.jitter * 2.5, drive: p.drive || 1.3,
    });
    mix(out, v, 0, rate, 1);
    mix(out, breathe(p, r, bd, false), d * 0.9, rate, 0.3);
    return out;
  },
  schlaf(p, r) {
    const sz = Math.sqrt(p.size), rate = p.rate, inh = 1.1 * sz, exh = 1.4 * sz, gap = 0.35 * sz;
    const out = buf(inh + exh + gap + 0.2, rate);
    let t = 0.05;
    for (let k = 0; k < 1; k++) {
      mix(out, breathe(p, r, inh, true, p.snore || 0), t, rate, 0.5); t += inh * 0.95;
      mix(out, breathe(p, r, exh, false), t, rate, 0.55);
      const f = p.f0 * 0.85;
      mix(out, V(p, r, { dur: exh, f0: [[0, f], [exh, f * 0.9]], amp: [[0, 0], [exh * 0.25, 1], [exh, 0]], open: [[0, 0]], formB: null, rough: [[0, 0.5]], sub: 0 }), t, rate, 0.3);
      t += exh + gap;
    }
    return out;
  },
  baby(p, r) {
    const b = babyOf(p), rate = p.rate, n = r.int(2, 3), out = buf(1.4, rate);
    let t = 0.02;
    for (let k = 0; k < n; k++) {
      const d = r.range(0.13, 0.24) * (k === n - 1 ? 1.4 : 1), f = b.f0 * r.range(0.9, 1.12);
      const v = V(b, r, {
        dur: d, f0: [[0, f * 0.9], [d * 0.3, f * 1.12], [d, f * 0.8]], amp: [[0, 0], [0.015, 1], [d * 0.6, 0.8], [d, 0]],
        open: [[0, 0.5], [d * 0.3, 0.9], [d, 0.4]], rough: [[0, (p.rough || 0) * 0.4]], rasp: [[0, (p.rasp || 0) * 0.3]], drive: b.drive,
      });
      mix(out, v, t, rate, 1); t += d + r.range(0.06, 0.14);
    }
    return out.subarray(0, Math.min(out.length, Math.ceil((t + 0.05) * rate))).slice();
  },
};

// ---------- Besondere Arten ----------
const chirp = (rate, r, d, pts, o = {}) => vocal({ rate, r, dur: d, wave: o.wave || 'tri', tilt: o.tilt || 9000, f0: pts, amp: o.amp || [[0, 0], [d * 0.15, 1], [d * 0.6, 0.8], [d, 0]], rough: o.rough, roughHz: o.roughHz || 80, jitter: o.jitter || 0.01 });

const CUSTOM = {
  hypsi: {
    ruf(p, r) {
      const rate = p.rate, n = r.int(3, 5), out = buf(1.2, rate); let t = 0.02;
      for (let k = 0; k < n; k++) {
        const last = k === n - 1, d = last ? r.range(0.14, 0.2) : r.range(0.05, 0.085);
        const a = r.range(2200, 2700), b = r.range(3100, 3600);
        const pts = last ? [[0, b], [d * 0.3, b * 1.04], [d, a * 0.8]] : [[0, a], [d * 0.45, b], [d, a * 0.9]];
        mix(out, chirp(rate, r, d, pts, { rough: last ? [[0, 0.35]] : null }), t, rate, last ? 0.9 : 0.75);
        t += d + r.range(0.05, 0.09);
      }
      return out.slice(0, Math.ceil((t + 0.05) * rate));
    },
    bruell(p, r) {
      const rate = p.rate, out = buf(1.1, rate); let t = 0.02; const n = r.int(4, 6);
      for (let k = 0; k < n; k++) {
        const d = r.range(0.045, 0.06), f = r.range(1050, 1250);
        mix(out, V(p, r, { dur: d, f0: [[0, f * 1.1], [d, f * 0.85]], amp: [[0, 0], [0.006, 1], [d, 0]], open: [[0, 1]], rough: [[0, 0.3]], rasp: [[0, 0.3]], drive: 2 }), t, rate, 0.8);
        t += d + r.range(0.04, 0.06);
      }
      const d = 0.28;
      mix(out, V(p, r, { dur: d, f0: [[0, 1500], [d * 0.3, 1950], [d, 1150]], amp: [[0, 0], [0.01, 1], [d, 0]], open: [[0, 1]], rough: [[0, 0.35]], rasp: [[0, 0.25]], drive: 2.2 }), t + 0.03, rate, 1);
      return out;
    },
    angriff(p, r) {
      const rate = p.rate, out = buf(0.55, rate);
      mix(out, noiseBand(rate, 0.22, r, { f: 4500, q: 1, order: 2, env: [[0, 0], [0.02, 1], [0.22, 0]] }), 0, rate, 0.5);
      const d = 0.09; mix(out, V(p, r, { dur: d, f0: [[0, 1900], [d, 1400]], amp: [[0, 0], [0.006, 1], [d, 0]], open: [[0, 1]], rough: [[0, 0.3]], drive: 2 }), 0.2, rate, 0.9);
      mix(out, snap(p, r, 'beak'), 0.33, rate, 0.7);
      return out;
    },
    schmerz(p, r) { const d = r.range(0.3, 0.4); return V(p, r, { dur: d, f0: [[0, 1500], [d * 0.25, 2000], [d, 1000]], amp: [[0, 0], [0.01, 1], [d, 0]], open: [[0, 1]], rough: [[0, 0.3]], roughHz: 60, rasp: [[0, 0.2]], drive: 1.8 }); },
    tod(p, r) {
      const rate = p.rate, d = 0.9, out = buf(1.4, rate);
      mix(out, V(p, r, { dur: d, f0: [[0, 1600], [0.15, 1700], [d, 480]], amp: [[0, 0], [0.02, 1], [0.5, 0.6], [d, 0]], open: [[0, 1], [d, 0.3]], rough: [[0, 0.2], [d, 0.8]], roughHz: 40, rasp: [[0, 0.2], [d, 0.4]], drive: 1.6 }), 0, rate, 1);
      mix(out, breathe(p, r, 0.45, false), 0.85, rate, 0.2);
      return out;
    },
    schlaf(p, r) {
      const rate = p.rate, out = buf(2.4, rate);
      for (let k = 0; k < 2; k++) {
        mix(out, breathe(p, r, 0.5, true), k * 1.15, rate, 0.25);
        mix(out, vocal({ rate, r, dur: 0.6, wave: 'sine', f0: [[0, 640], [0.6, 560]], amp: [[0, 0], [0.15, 1], [0.6, 0]], rough: [[0, 0.85]], roughHz: 18 }), k * 1.15 + 0.5, rate, 0.5);
      }
      return out;
    },
    baby(p, r) {
      const rate = p.rate, n = r.int(2, 4), out = buf(0.8, rate); let t = 0.02;
      for (let k = 0; k < n; k++) { const d = r.range(0.06, 0.1), f = r.range(3700, 4300); mix(out, chirp(rate, r, d, [[0, f * 0.92], [d * 0.4, f * 1.1], [d, f * 0.88]]), t, rate, 0.8); t += d + r.range(0.06, 0.1); }
      return out.slice(0, Math.ceil((t + 0.04) * rate));
    },
  },
  raptor: {
    ruf(p, r) {
      // rollendes Gurren mit Zungenklicken, manchmal ein kurzes Bellen am Ende
      const rate = p.rate, out = buf(2.0, rate), n = r.int(2, 3); let t = 0.03;
      for (let k = 0; k < n; k++) {
        const d = r.range(0.3, 0.45), f = r.range(150, 190);
        mix(out, V(p, r, { dur: d, f0: [[0, f * 0.95], [d * 0.4, f * 1.15], [d, f * 0.85]], amp: [[0, 0], [d * 0.2, 1], [d * 0.7, 0.8], [d, 0]], open: [[0, 0.05], [d * 0.5, 0.25], [d, 0]], rough: [[0, 0.85]], roughHz: r.range(24, 30), rasp: [[0, 0.2]], breath: [[0, 0.05]], drive: 1.4 }), t, rate, 0.9);
        t += d + r.range(0.08, 0.16);
        if (r.chance(0.7)) { for (let c = 0; c < r.int(1, 3); c++) { mix(out, struck(rate, 0.04, [[2600, 0.01, 1], [4100, 0.008, 0.5]], r, { exc: 0.0005 }), t - 0.05 + c * 0.05, rate, 0.25); } }
      }
      if (r.chance(0.5)) {
        const d = 0.16, f = r.range(560, 680);
        mix(out, V(p, r, { dur: d, f0: [[0, f], [d * 0.3, f * 1.15], [d, f * 0.8]], amp: [[0, 0], [0.01, 1], [d, 0]], open: [[0, 1]], rough: [[0, 0.4]], rasp: [[0, 0.5]], drive: 2.4 }), t + 0.02, rate, 0.8);
        t += 0.2;
      }
      return out.slice(0, Math.ceil((t + 0.08) * rate));
    },
    schlaf(p, r) {
      const rate = p.rate, out = buf(3.0, rate);
      for (let k = 0; k < 2; k++) {
        mix(out, breathe(p, r, 0.7, true), k * 1.45, rate, 0.35);
        mix(out, V(p, r, { dur: 0.7, f0: [[0, 120], [0.7, 105]], amp: [[0, 0], [0.2, 1], [0.7, 0]], open: [[0, 0]], rough: [[0, 0.9]], roughHz: 24, drive: 0, sub: 0 }), k * 1.45 + 0.65, rate, 0.45);
      }
      return out;
    },
  },
  stego: {
    ruf(p, r) {
      // hohle Huplaute "hu-huum"
      const rate = p.rate, out = buf(2.2, rate), n = 2; let t = 0.03;
      for (let k = 0; k < n; k++) {
        const d = k === 0 ? r.range(0.35, 0.45) : r.range(0.6, 0.8), f = p.f0 * (k === 0 ? 1.15 : 1) * r.range(0.95, 1.05);
        mix(out, V(p, r, { dur: d, f0: [[0, f * 0.92], [d * 0.3, f * 1.06], [d, f * 0.85]], tilt: 380, formA: [[300, 50, 0], [620, 90, -10], [1100, 150, -16]], formB: null, open: null, amp: [[0, 0], [d * 0.25, 1], [d * 0.7, 0.8], [d, 0]], rough: [[0, 0.15]], breath: [[0, 0.08]], drive: 1.2 }), t, rate, 1);
        t += d + r.range(0.12, 0.2);
      }
      return out.slice(0, Math.ceil((t + 0.1) * rate));
    },
  },
  parasaur: {
    ruf(p, r) {
      const rate = p.rate, d = r.range(2.3, 2.9), out = buf(d + 0.4, rate), fT = 52 * r.range(0.97, 1.03), f = fT * r.range(0.99, 1.01);
      const src = vocal({ rate, r, dur: d, wave: 'saw', tilt: 1400, f0: [[0, f * 0.96], [0.35, f * 1.03], [d * 0.7, f], [d, f * 0.9]], amp: [[0, 0], [0.4, 0.9], [d * 0.55, 1], [d * 0.85, 0.7], [d, 0]], vib: [4.5, 0.006], jitter: 0.006, breath: [[0, 0.25], [d, 0.15]], breathF: 400 });
      tube(src, rate, fT, 0.88, 2200);
      new Biquad('hp', 125, 0.7, rate).run(src); new Biquad('hp', 125, 0.7, rate).run(src);
      const fo = new Biquad('peak', 420, 1.2, rate, 6), fo2 = new Biquad('peak', 950, 1.5, rate, 3);
      for (let i = 0; i < src.length; i++) src[i] = fo2.p(fo.p(src[i]));
      drive(src, 1.4);
      mix(out, src, 0.03, rate, 1);
      return out;
    },
    bruell(p, r) {
      const rate = p.rate, n = 3, out = buf(2.4, rate), fT = 52 * r.range(0.97, 1.03); let t = 0.03;
      for (let k = 0; k < n; k++) {
        const d = r.range(0.45, 0.6) * (k === n - 1 ? 1.3 : 1), f = fT * 3 * r.range(0.995, 1.01);
        const s = vocal({ rate, r, dur: d, wave: 'saw', tilt: 2600, f0: [[0, f * 0.94], [0.08, f * 1.02], [d, f * 0.93]], amp: [[0, 0], [0.05, 1], [d * 0.7, 0.9], [d, 0]], vib: [5, 0.008], jitter: 0.01, breath: [[0, 0.2]], breathF: 700, rough: [[0, 0.15]], roughHz: 30 });
        tube(s, rate, fT, 0.85, 3000);
        drive(s, 2.2);
        mix(out, s, t, rate, 1); t += d + r.range(0.12, 0.2);
      }
      return out.slice(0, Math.ceil((t + 0.1) * rate));
    },
    angriff(p, r) {
      const rate = p.rate, out = buf(1.0, rate), fT = 52;
      mix(out, snort(p, r, 0.3), 0, rate, 0.6);
      const d = 0.45, s = vocal({ rate, r, dur: d, wave: 'saw', tilt: 2400, f0: [[0, fT * 3.1], [d, fT * 2.6]], amp: [[0, 0], [0.03, 1], [d, 0]], jitter: 0.02, rough: [[0, 0.3]], roughHz: 25, breath: [[0, 0.2]], breathF: 700 });
      tube(s, rate, fT, 0.82, 3000); drive(s, 2.4);
      mix(out, s, 0.25, rate, 1);
      mix(out, snap(p, r, 'beakBig'), 0.68, rate, 0.5);
      return out;
    },
    schmerz(p, r) {
      const rate = p.rate, d = r.range(0.6, 0.8), fT = 52, s = vocal({ rate, r, dur: d, wave: 'saw', tilt: 2600, f0: [[0, fT * 2], [d * 0.3, fT * 3.2], [d, fT * 2.2]], amp: [[0, 0], [0.02, 1], [d * 0.5, 0.8], [d, 0]], jitter: 0.04, rough: [[0, 0.4]], roughHz: 22, breath: [[0, 0.3]], breathF: 800 });
      tube(s, rate, fT, 0.8, 3000); return drive(s, 2);
    },
    tod(p, r) {
      const rate = p.rate, d = 2.6, fT = 52, out = buf(d + 0.8, rate);
      const s = vocal({ rate, r, dur: d, wave: 'saw', tilt: 1500, f0: [[0, fT * 1.05], [0.3, fT * 1.08], [d, fT * 0.72]], amp: [[0, 0], [0.2, 1], [d * 0.6, 0.6], [d, 0]], jitter: 0.03, rough: [[0, 0.2], [d, 0.85]], roughHz: 9, breath: [[0, 0.2], [d, 0.4]], breathF: 400 });
      tube(s, rate, fT, 0.86, 2000); new Biquad('hp', 120, 0.7, rate).run(s); new Biquad('hp', 120, 0.7, rate).run(s); drive(s, 1.4);
      mix(out, s, 0, rate, 1); mix(out, breathe(p, r, 0.8, false), d * 0.92, rate, 0.25);
      return out;
    },
    schlaf(p, r) {
      const rate = p.rate, out = buf(4.2, rate);
      for (let k = 0; k < 2; k++) {
        for (const inh of [true, false]) {
          const d = inh ? 0.9 : 1.1, x = breathe(p, r, d, inh); tube(x, rate, 52, 0.9, 1800); norm(x, 1);
          mix(out, x, k * 2.05 + (inh ? 0 : 0.85), rate, inh ? 0.4 : 0.55);
        }
      }
      return out;
    },
    baby(p, r) {
      const rate = p.rate, out = buf(1.2, rate), n = r.int(2, 3), fT = 130 * r.range(0.95, 1.05); let t = 0.02;
      for (let k = 0; k < n; k++) {
        const d = r.range(0.16, 0.26), s = vocal({ rate, r, dur: d, wave: 'saw', tilt: 3500, f0: [[0, fT * 0.96], [d * 0.3, fT * 1.03], [d, fT * 0.92]], amp: [[0, 0], [0.03, 1], [d, 0]], breath: [[0, 0.2]], breathF: 1000 });
        tube(s, rate, fT, 0.82, 4000); new Biquad('hp', 230, 0.7, rate).run(s); norm(s, 1); mix(out, s, t, rate, 1); t += d + r.range(0.08, 0.14);
      }
      return out.slice(0, Math.ceil((t + 0.05) * rate));
    },
  },
  mammut: {
    ruf(p, r) {
      const x = T.ruf(p, r);
      if (r.chance(0.5)) { const tr = trumpet(p, r, 0.7, 420, 0.8); const out = buf(x.length / p.rate + 0.75, p.rate); mix(out, x, 0, p.rate, 1); mix(out, tr, x.length / p.rate - 0.25, p.rate, 0.55); return out; }
      return x;
    },
    bruell(p, r) {
      const rate = p.rate, d = r.range(1.3, 1.7), out = buf(d + 0.5, rate);
      mix(out, V(p, r, { dur: 0.9, f0: [[0, 19], [0.9, 23]], amp: [[0, 0], [0.4, 1], [0.9, 0]], open: [[0, 0.1]], rough: [[0, 0.3]], drive: 1.5 }), 0, rate, 0.35);
      mix(out, trumpet(p, r, d, r.range(440, 520), 1), 0.35, rate, 1);
      return out;
    },
    angriff(p, r) {
      const rate = p.rate, out = buf(1.3, rate);
      mix(out, trumpet(p, r, 0.55, 560, 1.2), 0, rate, 1);
      mix(out, V(p, r, { dur: 0.7, f0: [[0, 26], [0.7, 20]], amp: [[0, 0], [0.08, 1], [0.7, 0]], open: [[0, 0.5]], rough: [[0, 0.6]], rasp: [[0, 0.4]], drive: 2.2 }), 0.45, rate, 0.6);
      return out;
    },
    schmerz(p, r) { return trumpet(p, r, r.range(0.6, 0.8), r.range(650, 750), 1.35); },
    tod(p, r) {
      const rate = p.rate, out = buf(3.6, rate);
      const d = 1.4, tr = trumpet(p, r, d, 520, 0.9, [[0, 470], [0.15, 540], [d, 210]]);
      mix(out, tr, 0, rate, 0.9);
      mix(out, V(p, r, { dur: 1.9, f0: [[0, 22], [1.9, 14]], amp: [[0, 0], [0.3, 1], [1.9, 0]], open: [[0, 0.2], [1.9, 0]], rough: [[0, 0.4], [1.9, 0.9]], roughHz: 7, rasp: [[0, 0.3]], drive: 1.6 }), 1.15, rate, 0.8);
      mix(out, breathe(p, r, 0.8, false), 2.8, rate, 0.25);
      return out;
    },
    baby(p, r) {
      const rate = p.rate, out = buf(1.1, rate);
      mix(out, trumpet(p, r, r.range(0.35, 0.5), r.range(850, 1000), 1.3), 0.02, rate, 1);
      if (r.chance(0.6)) mix(out, trumpet(p, r, 0.25, r.range(800, 950), 1.3), 0.6, rate, 0.7);
      return out;
    },
  },
  smilodon: {
    ruf(p, r) {
      // Stöhnen "aauuh" und danach eine Reihe kurzer Grunzer
      const rate = p.rate, out = buf(2.6, rate), d = r.range(0.7, 0.9), f = r.range(120, 140);
      mix(out, V(p, r, { dur: d, f0: [[0, f], [d * 0.3, f * 1.12], [d, f * 0.78]], amp: [[0, 0], [d * 0.2, 1], [d * 0.7, 0.8], [d, 0]], open: [[0, 0.9], [d, 0.05]], rough: [[0, 0.3], [d, 0.6]], rasp: [[0, 0.3]], drive: 1.6 }), 0.02, rate, 1);
      let t = d + 0.12; const n = r.int(3, 5);
      for (let k = 0; k < n; k++) {
        const g = 0.17 * r.range(0.9, 1.1), gf = f * 0.85 * (1 - k * 0.04);
        mix(out, V(p, r, { dur: g, f0: [[0, gf * 1.1], [g, gf * 0.85]], amp: [[0, 0], [0.02, 1], [g, 0]], open: [[0, 0.5], [g, 0.1]], rough: [[0, 0.5]], rasp: [[0, 0.4]], drive: 1.6 }), t, rate, 0.85 * (1 - k * 0.12));
        t += g + r.range(0.1, 0.16);
      }
      return out.slice(0, Math.ceil((t + 0.08) * rate));
    },
    schlaf(p, r) {
      // Schnurren: Kehlkopf-Pulse ~25 Hz, abwechselnd Ein- und Ausatmen
      const rate = p.rate, out = buf(3.4, rate); let t = 0.02;
      for (let k = 0; k < 4; k++) {
        const inh = k % 2 === 0, d = inh ? 0.7 : 0.85, f = inh ? 23 : 26;
        mix(out, vocal({ rate, r, dur: d, wave: 'saw', tilt: 2200, f0: [[0, f], [d, f * 0.95]], amp: [[0, 0], [0.12, 1], [d - 0.12, 1], [d, 0]], formA: p.fC, rasp: [[0, 1.2]], jitter: 0.04, direct: 0.3 }), t, rate, inh ? 0.6 : 0.9);
        t += d + 0.06;
      }
      return out;
    },
  },
  fisch: {
    ruf(p, r) { const out = buf(0.4, p.rate); for (let k = 0; k < 5; k++) addBubble(out, p.rate, r.range(0, 0.25), r.range(600, 1400), r.range(0.4, 1), 0.012); return out; },
    _(p, r) {
      const rate = p.rate, out = buf(0.6, rate);
      mix(out, noiseBand(rate, 0.25, r, { f: 2200, q: 0.6, env: [[0, 0], [0.01, 1], [0.25, 0]] }), 0, rate, 0.6);
      for (let k = 0; k < 8; k++) addBubble(out, rate, r.range(0.02, 0.4), r.range(700, 2000), r.range(0.2, 0.7), 0.01);
      return out;
    },
  },
};
// Elefanten-Trompete: chaotisch, rau, obertonreich (Rüssel-Resonanzen)
function trumpet(p, r, d, f, bright = 1, pts) {
  const o = {
    rate: p.rate, r, dur: d, wave: 'saw', tilt: 4500 * bright,
    f0: pts || [[0, f * 0.72], [Math.min(0.12, d * 0.25), f * 1.02], [d * 0.6, f * r.range(0.98, 1.06)], [d, f * 0.85]],
    amp: [[0, 0], [0.04, 1], [d * 0.8, 0.9], [d, 0]], jitter: 0.06, jitterHz: 45, sub: 0.5, subWave: 'saw',
    rough: [[0, 0.3], [d * 0.5, 0.5], [d, 0.6]], roughRatio: 0.5, rasp: [[0, 0.6]], breath: [[0, 0.3]], breathF: 2500,
    formA: [[650, 220, 0], [1350, 260, 0], [2400, 350, -3], [3600, 450, -7]], direct: 0.15, drive: 3.2,
  };
  const a = vocal(o);
  // zweite, leicht verstimmte Schwingung im Rüssel → Schwebungen, chaotisch-rau wie beim echten Elefanten
  const b = vocal({ ...o, f0: o.f0.map((q) => [q[0], q[1] * 1.035]), sub: 0, rasp: [[0, 0.3]], drive: 2.5 });
  for (let i = 0; i < a.length; i++) a[i] += 0.45 * b[i];
  return norm(a, 1);
}
// Stille am Ende abschneiden (spart Speicher)
function trim(x, rate) {
  const pk = peakOf(x), th = pk * 0.0015; let e = x.length - 1;
  while (e > 0 && Math.abs(x[e]) < th) e--;
  const n = Math.min(x.length, e + Math.round(0.06 * rate));
  return n < x.length - rate * 0.05 ? x.slice(0, n) : x;
}

// Einen Laut vorberechnen → { data: Float32Array, rate }
export function renderCreature(species, kind, variant = 0) {
  const p = P[species] || P.raptor;
  const r = new Rand(hashStr(species + ':' + kind + ':' + variant));
  const c = CUSTOM[species];
  const fn = (c && (c[kind] || c._)) || T[kind] || T.ruf;
  let x = fn(p, r);
  if (p.gurgle && kind !== 'baby' && kind !== 'schlaf') gurgle(x, p, r, p.gurgle);
  // große Tiere: etwas "Präsenz" um 600 Hz, damit das Grollen auch aus kleinen Handy-Lautsprechern trägt
  if (p.f0 < 60 && kind !== 'baby') { new Biquad('ls', 95, 0.7, p.rate, -7).run(x); new Biquad('peak', 600, 0.7, p.rate, kind === 'ruf' || kind === 'schlaf' ? 8 : 5).run(x); }
  x = trim(x, p.rate);
  finish(x, p.rate, { hp: p.f0 < 60 ? 16 : 35, fo: 0.04, peak: 0.95 });
  return { data: x, rate: p.rate };
}
