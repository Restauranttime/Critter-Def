// Urzeit – Umgebungsklänge. Zwei Arten von Bausteinen:
//  * Teppiche (Schleifen, Stereo): Wind, Blätter, Brandung, Bach, Regen, Zikaden, Grillen, Dschungel, Frösche,
//    Vulkan, Unterwasser, Höhle. Laufen live, Lautstärke/Filter werden weich nachgeführt (Böen, Tageszeit, Biom).
//  * Ereignisse (einzelne Rufe/Geräusche): Vögel, Specht, Eule, Frosch, Wellen, Tropfen, Blasen, Eis, Donner,
//    ferne Dinos … zufällig (Poisson), mit zufälliger Richtung/Entfernung – nichts wiederholt sich starr.
import {
  buf, mix, norm, noiseBand, thud, struck, crackle, addBubble, creak, vocal, smoothRand, white, brown, pink,
  Biquad, SVF, OnePole, makeLoopSt, makeLoop, clamp, smoothstep, TAU, drive, curve,
} from './dsp.js';

const A = {};
const def = (name, o, fn) => { A[name] = { rate: 32000, vars: 1, level: 0.7, peak: 0.9, ...o, fn }; };
const st2 = (fn) => [fn(0), fn(1)];

// ---------- Teppiche (Schleifen) ----------
def('amb_wind', { loop: true, rate: 22050 }, (r, rate) => makeLoopSt(st2(() => pink(Math.ceil(7.4 * rate), r)), rate, 0.6));
def('amb_blaetter', { loop: true }, (r, rate) => {
  const d = 6.4, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const x = crackle(rate, d, r, { density: 1400, f: 4200, q: 0.5, decay: 0.0006 }), h = noiseBand(rate, d, r, { type: 'hp', f: 2500 }), am = smoothRand(n, rate, 1.3, r);
    for (let i = 0; i < n; i++) x[i] = (x[i] + h[i] * 0.35) * (0.45 + 0.55 * clamp(0.5 + am[i], 0, 1));
    return x;
  }), rate, 0.6);
});
def('amb_brandung', { loop: true, rate: 22050 }, (r, rate) => {
  const d = 8.6, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const b = brown(n, r), p = pink(n, r), l1 = new Biquad('lp', 450, 0.6, rate), l2 = new Biquad('bp', 1100, 0.5, rate), am = smoothRand(n, rate, 0.18, r);
    const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = l1.p(b[i]) * 1.3 + l2.p(p[i]) * 0.5 * (0.5 + 0.5 * am[i]);
    return x;
  }), rate, 1.0);
});
def('amb_bach', { loop: true }, (r, rate) => {
  const d = 6.2, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const x = noiseBand(rate, d, r, { f: 700, q: 0.6 }), am = smoothRand(n, rate, 3, r);
    for (let i = 0; i < n; i++) x[i] *= 0.25 * (0.6 + 0.4 * am[i]);
    mix(x, noiseBand(rate, d, r, { f: 2400, q: 0.8 }), 0, rate, 0.1);
    for (let k = 0; k < d * 70; k++) addBubble(x, rate, r.range(0, d - 0.1), r.range(350, 2600), r.range(0.05, 0.35), r.range(0.005, 0.02), r.range(0.5, 2));
    return x;
  }), rate, 0.5);
});
def('amb_regen', { loop: true }, (r, rate) => {
  const d = 5.6, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const x = noiseBand(rate, d, r, { color: 'pink', type: 'hp', f: 600 }); new Biquad('lp', 9000, 0.7, rate).run(x);
    for (let i = 0; i < n; i++) x[i] *= 0.5;
    mix(x, crackle(rate, d, r, { density: 3500, f: 5000, q: 0.4, decay: 0.0003 }), 0, rate, 0.6);
    mix(x, crackle(rate, d, r, { density: 45, f: 2200, q: 0.9, decay: 0.003, pow: 1.5 }), 0, rate, 0.7);
    return x;
  }), rate, 0.5);
});
def('amb_regen_blaetter', { loop: true }, (r, rate) => {
  const d = 6.0, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const x = new Float32Array(n);
    for (let k = 0; k < d * 260; k++) { const f = r.range(1400, 5200); mix(x, struck(rate, 0.03, [[f, 0.012, 1], [f * 1.7, 0.008, 0.5]], r, { exc: 0.0005 }), r.range(0, d - 0.04), rate, r.range(0.05, 0.4)); }
    mix(x, noiseBand(rate, d, r, { type: 'hp', f: 3000 }), 0, rate, 0.12);
    return x;
  }), rate, 0.5);
});
function insectBuzz(rate, d, r, f, pulseHz, swell, pan) {
  const n = Math.ceil(d * rate), c = noiseBand(rate, d, r, { f, q: 6, order: 2 }), sw = swell ? smoothRand(n, rate, swell, r) : null;
  let ph = r.next();
  for (let i = 0; i < n; i++) { ph += pulseHz / rate; if (ph >= 1) ph -= 1; const p = ph < 0.35 ? Math.sin(Math.PI * ph / 0.35) : 0; c[i] *= p * (sw ? clamp(0.3 + sw[i] * 1.2, 0, 1) : 1); }
  return c;
}
def('amb_zikaden', { loop: true }, (r, rate) => {
  const d = 6.6, n = Math.ceil(d * rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < 4; k++) {
    const x = insectBuzz(rate, d, r, r.range(4200, 7200), r.range(180, 380), r.range(0.3, 0.7)), p = r.bi() * 0.8, a = r.range(0.4, 1);
    for (let i = 0; i < n; i++) { L[i] += x[i] * a * (1 - p) * 0.5; R[i] += x[i] * a * (1 + p) * 0.5; }
  }
  return makeLoopSt([L, R], rate, 0.8);
});
def('amb_grillen', { loop: true }, (r, rate) => {
  const d = 6.3, n = Math.ceil(d * rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < 6; k++) {
    const f = r.range(3900, 5100), per = r.range(0.32, 0.65), pulses = r.int(2, 4), pr = r.range(0.022, 0.032), a = r.range(0.25, 1) / (1 + k * 0.2), p = r.bi() * 0.85;
    const lp = new OnePole(rate, r.range(4000, 9000));
    let t = r.range(0, per);
    while (t < d - 0.15) {
      for (let q = 0; q < pulses; q++) {
        const o = Math.round((t + q * pr) * rate), m = Math.round(pr * 0.55 * rate);
        for (let i = 0; i < m && o + i < n; i++) { const s = Math.sin(TAU * f * i / rate) * Math.sin(Math.PI * i / m) * a; L[o + i] += s * (1 - p) * 0.5; R[o + i] += s * (1 + p) * 0.5; }
      }
      t += per * r.range(0.95, 1.05);
    }
    void lp;
  }
  return makeLoopSt([L, R], rate, 0.4);
});
def('amb_dschungel', { loop: true }, (r, rate) => {
  const d = 7.2, n = Math.ceil(d * rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < 4; k++) {
    const x = insectBuzz(rate, d, r, r.range(2800, 6500), r.range(25, 70), r.range(0.15, 0.4)), p = r.bi() * 0.9, a = r.range(0.3, 0.8);
    for (let i = 0; i < n; i++) { L[i] += x[i] * a * (1 - p) * 0.5; R[i] += x[i] * a * (1 + p) * 0.5; }
  }
  for (let k = 0; k < 2; k++) { // tickende Insekten
    const f = r.range(2500, 4000), p = r.bi(); let t = r.range(0, 0.5);
    while (t < d - 0.1) { const c = struck(rate, 0.02, [[f, 0.006, 1]], r, { exc: 0.0004 }); mix(L, c, t, rate, 0.12 * (1 - p)); mix(R, c, t, rate, 0.12 * (1 + p)); t += r.range(0.09, 0.13); }
  }
  const h = noiseBand(rate, d, r, { color: 'pink', f: 900, q: 0.5 }); mix(L, h, 0, rate, 0.08); mix(R, h, 0.01, rate, 0.08);
  return makeLoopSt([L, R], rate, 0.8);
});
function frogCroak(rate, r, f, pr, d) {
  return vocal({ rate, r, dur: d, wave: 'saw', tilt: 3000, f0: [[0, pr], [d, pr * 0.9]], amp: [[0, 0], [0.01, 1], [d * 0.7, 0.8], [d, 0]], formA: [[f, f * 0.25, 0], [f * 2.4, f * 0.4, -6]], rasp: [[0, 0.3]], jitter: 0.03 });
}
def('amb_froesche', { loop: true, rate: 22050 }, (r, rate) => {
  const d = 7.4, n = Math.ceil(d * rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < 8; k++) {
    const f = r.range(350, 1300), pr = r.range(18, 45), per = r.range(0.7, 1.8), p = r.bi() * 0.9, a = r.range(0.2, 1) / (1 + k * 0.15), cd = r.range(0.12, 0.35);
    let t = r.range(0, per);
    while (t < d - cd) { const c = frogCroak(rate, r, f, pr, cd * r.range(0.85, 1.1)); mix(L, c, t, rate, a * (1 - p) * 0.5); mix(R, c, t, rate, a * (1 + p) * 0.5); t += per * r.range(0.8, 1.25); }
  }
  for (let k = 0; k < 3; k++) { // Baumfrösche (hohe Pieptöne)
    const f = r.range(2400, 3200), p = r.bi(); let t = r.range(0, 1);
    while (t < d - 0.1) { const c = vocal({ rate, r, dur: 0.06, wave: 'sine', f0: [[0, f], [0.06, f * 1.08]], amp: [[0, 0], [0.01, 1], [0.06, 0]] }); mix(L, c, t, rate, 0.12 * (1 - p)); mix(R, c, t, rate, 0.12 * (1 + p)); t += r.range(0.4, 1.1); }
  }
  return makeLoopSt([L, R], rate, 0.6);
});
def('amb_vulkan', { loop: true, rate: 22050 }, (r, rate) => {
  const d = 8.2, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const b = brown(n, r), l = new Biquad('lp', 110, 0.8, rate), l2 = new Biquad('lp', 380, 0.7, rate), am = smoothRand(n, rate, 0.35, r), x = new Float32Array(n);
    const b2 = brown(n, r);
    for (let i = 0; i < n; i++) x[i] = l.p(b[i]) * 2 * (0.6 + 0.4 * am[i]) + l2.p(b2[i]) * 0.4;
    return drive(x, 1.8);
  }), rate, 1.0);
});
def('amb_unterwasser', { loop: true, rate: 22050 }, (r, rate) => {
  const d = 7.0, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const b = brown(n, r), l = new Biquad('lp', 260, 0.7, rate), am = smoothRand(n, rate, 0.4, r), x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = l.p(b[i]) * (0.7 + 0.3 * am[i]);
    mix(x, noiseBand(rate, d, r, { f: 600, q: 2 }), 0, rate, 0.05);
    mix(x, crackle(rate, d, r, { density: 25, f: 1500, q: 0.8, decay: 0.002 }), 0, rate, 0.15);
    return x;
  }), rate, 0.8);
});
def('amb_hoehle', { loop: true, rate: 22050 }, (r, rate) => {
  const d = 7.0, n = Math.ceil(d * rate);
  return makeLoopSt(st2(() => {
    const p = pink(n, r), b1 = new Biquad('bp', 95, 9, rate), b2 = new Biquad('bp', 190, 10, rate), b3 = new Biquad('bp', 410, 6, rate), l = new Biquad('lp', 150, 0.7, rate), bb = brown(n, r), x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = b1.p(p[i]) * 1.2 + b2.p(p[i]) * 0.7 + b3.p(p[i]) * 0.35 + l.p(bb[i]) * 0.5;
    return x;
  }), rate, 0.8);
});

// ---------- Ereignisse ----------
const E = { rate: 32000, level: 0.6 };
const sweep = (rate, r, d, pts, o = {}) => vocal({ rate, r, dur: d, wave: o.wave || 'sine', tilt: o.tilt, f0: pts, amp: o.amp || [[0, 0], [Math.min(0.02, d * 0.2), 1], [d * 0.7, 0.8], [d, 0]], vib: o.vib, rough: o.rough, roughHz: o.roughHz, formA: o.form, jitter: o.jitter, direct: o.direct });
def('amb_vogel_sing', { ...E, vars: 5 }, (r, rate) => {
  // Singvogel: Strophe aus Pfiffen, Trillern und Zirplauten (jede Variante eine andere "Art")
  const out = buf(3, rate), base = r.range(2400, 4200), n = r.int(5, 11); let t = 0.02;
  const motif = [];
  for (let k = 0; k < 3; k++) motif.push(r.int(0, 3));
  for (let k = 0; k < n && t < 2.5; k++) {
    const type = k < 3 ? motif[k] : r.chance(0.6) ? motif[k % 3] : r.int(0, 3);
    if (type === 0) { const d = r.range(0.08, 0.16), a = base * r.range(0.8, 1.3); mix(out, sweep(rate, r, d, [[0, a], [d, a * r.range(0.7, 1.4)]]), t, rate, 0.8); t += d + r.range(0.03, 0.08); }
    else if (type === 1) { const d = r.range(0.2, 0.45), a = base * r.range(0.9, 1.4); mix(out, sweep(rate, r, d, [[0, a], [d, a * 0.9]], { vib: [r.range(25, 45), r.range(0.06, 0.12)] }), t, rate, 0.7); t += d + r.range(0.04, 0.1); }
    else if (type === 2) { for (let q = 0; q < r.int(2, 4); q++) { const d = 0.035, a = base * r.range(1.1, 1.6); mix(out, sweep(rate, r, d, [[0, a], [d, a * 0.6]]), t, rate, 0.7); t += d + 0.03; } t += 0.05; }
    else { const d = r.range(0.12, 0.25), a = base * r.range(0.7, 1); mix(out, sweep(rate, r, d, [[0, a * 0.8], [d * 0.5, a * 1.25], [d, a]]), t, rate, 0.8); t += d + r.range(0.05, 0.1); }
  }
  return out.slice(0, Math.ceil((t + 0.05) * rate));
});
def('amb_lerche', { ...E, vars: 2 }, (r, rate) => {
  const d = r.range(2.2, 3.2), out = buf(d + 0.1, rate); let t = 0.02;
  while (t < d) { const nd = r.range(0.035, 0.09), a = r.range(2500, 5200); mix(out, sweep(rate, r, nd, [[0, a], [nd, a * r.range(0.8, 1.25)]], { vib: r.chance(0.3) ? [38, 0.08] : null }), t, rate, r.range(0.5, 0.9)); t += nd + r.range(0.005, 0.03); }
  return out;
});
def('amb_taube', { ...E, rate: 32000, vars: 2 }, (r, rate) => {
  const out = buf(2.6, rate), f = r.range(420, 560); let t = 0.02;
  const pat = [[0.3, 1, 0.9], [0.55, 1.08, 1], [0.28, 1, 0.75], [0.28, 0.98, 0.7]];
  for (const [d, m, a] of pat) { mix(out, sweep(rate, r, d, [[0, f * m * 0.96], [d * 0.3, f * m], [d, f * m * 0.93]], { wave: 'tri', tilt: 900, amp: [[0, 0], [d * 0.3, 1], [d, 0]] }), t, rate, a); t += d + r.range(0.08, 0.14); }
  return out.slice(0, Math.ceil((t + 0.05) * rate));
});
def('amb_specht', { ...E, rate: 32000, vars: 2 }, (r, rate) => {
  const out = buf(1.4, rate), f = r.range(800, 1100), hz = r.range(15, 20), n = r.int(12, 20);
  for (let k = 0; k < n; k++) mix(out, struck(rate, 0.05, [[f, 0.02, 1], [f * 1.9, 0.015, 0.6], [f * 3.1, 0.01, 0.3]], r, { exc: 0.001 }), k / hz * (1 + k * 0.008), rate, 1 - k / n * 0.6);
  return out;
});
def('amb_vogel_dschungel', { ...E, vars: 4 }, (r, rate) => {
  const type = r.int(0, 2), out = buf(2.2, rate);
  if (type === 0) { for (let k = 0; k < 2; k++) mix(out, sweep(rate, r, 0.4, [[0, 600], [0.3, 1450], [0.4, 1300]], { wave: 'tri', tilt: 3000 }), k * 0.55, rate, 0.9); }
  else if (type === 1) { for (let k = 0; k < r.int(2, 3); k++) { const d = 0.22, f = r.range(800, 1000); mix(out, sweep(rate, r, d, [[0, f], [d, f * 0.85]], { wave: 'saw', tilt: 5000, form: [[1500, 400, 0], [2800, 500, -3]], rough: [[0, 0.5]], roughHz: 60 }), k * 0.32, rate, 0.9); } }
  else { let t = 0; for (let k = 0; k < 7; k++) { const d = 0.1, f = 1800 - k * 120; mix(out, sweep(rate, r, d, [[0, f * 1.1], [d, f]], { vib: [30, 0.05] }), t, rate, 0.8); t += 0.15; } }
  return out;
});
def('amb_moewe', { ...E, vars: 2 }, (r, rate) => {
  const out = buf(2, rate), n = r.int(2, 4); let t = 0.02;
  for (let k = 0; k < n; k++) { const d = r.range(0.25, 0.4), f = r.range(1400, 1700); mix(out, sweep(rate, r, d, [[0, f * 0.9], [d * 0.2, f * 1.05], [d, f * 0.6]], { wave: 'saw', tilt: 6000, form: [[2000, 500, 0], [3300, 600, -4]], direct: 0.1 }), t, rate, 1); t += d + r.range(0.08, 0.15); }
  return out.slice(0, Math.ceil((t + 0.05) * rate));
});
def('amb_eule', { ...E, rate: 32000, vars: 2 }, (r, rate) => {
  const out = buf(2.6, rate), f = r.range(360, 420);
  mix(out, sweep(rate, r, 0.5, [[0, f * 0.97], [0.15, f], [0.5, f * 0.95]], { wave: 'tri', tilt: 800, amp: [[0, 0], [0.1, 1], [0.5, 0]] }), 0.02, rate, 1);
  mix(out, sweep(rate, r, 0.18, [[0, f * 0.95], [0.18, f]], { wave: 'tri', tilt: 800, amp: [[0, 0], [0.04, 1], [0.18, 0]] }), 1.0, rate, 0.7);
  mix(out, sweep(rate, r, 0.75, [[0, f], [0.2, f * 1.02], [0.75, f * 0.93]], { wave: 'tri', tilt: 800, vib: [9, 0.012], amp: [[0, 0], [0.1, 1], [0.75, 0]] }), 1.25, rate, 0.9);
  mix(out, noiseBand(rate, 2.0, r, { f: 600, q: 1.5, env: [[0, 0], [0.2, 1], [2, 0]] }), 0.02, rate, 0.03);
  return out;
});
def('amb_ziegenmelker', { ...E, rate: 32000, vars: 1 }, (r, rate) => {
  const d = 2.6, x = sweep(rate, r, d, [[0, 1150], [1.3, 1180], [1.35, 950], [d, 960]], { amp: [[0, 0], [0.2, 1], [d - 0.2, 1], [d, 0]], rough: [[0, 0.95]], roughHz: 36 });
  return x;
});
def('amb_rabe', { ...E, rate: 32000, vars: 2 }, (r, rate) => {
  const out = buf(1.8, rate), n = r.int(2, 3); let t = 0.02;
  for (let k = 0; k < n; k++) { const d = r.range(0.22, 0.32), f = r.range(330, 420); mix(out, sweep(rate, r, d, [[0, f], [d * 0.3, f * 1.1], [d, f * 0.8]], { wave: 'saw', tilt: 3500, form: [[800, 200, 0], [1500, 300, -2], [2600, 400, -8]], rough: [[0, 0.75]], roughHz: 48 }), t, rate, 1); t += d + r.range(0.2, 0.35); }
  return out.slice(0, Math.ceil((t + 0.05) * rate));
});
def('amb_adler', { ...E, vars: 2 }, (r, rate) => {
  const out = buf(1.8, rate), d = r.range(0.7, 1.0), f = r.range(2300, 2700);
  mix(out, sweep(rate, r, d, [[0, f * 0.9], [0.08, f * 1.05], [d * 0.4, f], [d, f * 0.7]], { wave: 'saw', tilt: 7000, form: [[2600, 600, 0], [4200, 800, -6]], vib: [7, 0.01], direct: 0.15 }), 0.02, rate, 1);
  if (r.chance(0.6)) mix(out, sweep(rate, r, 0.35, [[0, f], [0.35, f * 0.75]], { wave: 'saw', tilt: 7000, form: [[2600, 600, 0]], direct: 0.15 }), d + 0.2, rate, 0.7);
  return out;
});
def('amb_frosch', { ...E, rate: 22050, vars: 3 }, (r, rate) => {
  const out = buf(1.2, rate), f = r.range(300, 700), pr = r.range(16, 30), n = r.int(1, 3); let t = 0.02;
  for (let k = 0; k < n; k++) { const d = r.range(0.15, 0.3); mix(out, frogCroak(rate, r, f, pr, d), t, rate, 1); t += d + r.range(0.06, 0.15); }
  return out.slice(0, Math.ceil((t + 0.05) * rate));
});
def('amb_tropfen', { ...E, rate: 32000, vars: 4 }, (r, rate) => {
  const out = buf(0.5, rate), f = r.range(900, 2600);
  addBubble(out, rate, 0.005, f, 1, r.range(0.012, 0.03), r.range(1, 3));
  mix(out, struck(rate, 0.02, [[f * 2.2, 0.005, 1]], r, { exc: 0.0003 }), 0, rate, 0.3);
  return out;
});
def('amb_blasen', { ...E, rate: 32000, vars: 3 }, (r, rate) => {
  const out = buf(1.0, rate); for (let k = 0; k < r.int(6, 14); k++) addBubble(out, rate, r.range(0, 0.7), r.range(250, 1100), r.range(0.3, 1), r.range(0.01, 0.03), 1.5);
  return out;
});
def('amb_eis', { ...E, vars: 2 }, (r, rate) => {
  const out = buf(1.2, rate);
  mix(out, noiseBand(rate, 0.05, r, { type: 'hp', f: 1500, env: [[0, 1], [0.05, 0]] }), 0, rate, 0.7);
  mix(out, sweep(rate, r, 0.5, [[0, r.range(3500, 5000)], [0.5, r.range(700, 1000)]], { amp: [[0, 1], [0.5, 0]] }), 0.003, rate, 0.4);
  mix(out, thud(rate, { f0: 120, f1: 60, dur: 0.5, decay: 0.12 }), 0, rate, 0.4);
  return out;
});
def('amb_vulkan_grollen', { ...E, rate: 22050, vars: 2 }, (r, rate) => {
  const d = r.range(2.2, 3.2), x = noiseBand(rate, d, r, { color: 'brown', type: 'lp', f: 140, env: [[0, 0], [0.4, 1], [d * 0.5, 0.7], [d, 0]], envMode: 'cos' });
  mix(x, crackle(rate, d * 0.6, r, { density: 60, f: 800, decay: 0.01 }), 0.3, rate, 0.15);
  return drive(x, 2.2);
});
def('amb_aeste', { ...E, rate: 32000, vars: 2 }, (r, rate) => norm(creak(rate, r.range(0.6, 1.1), r, { pulse: [[0, r.range(18, 30)], [1, r.range(35, 60)]], modes: [[180, 0.06, 1], [420, 0.05, 0.8], [880, 0.03, 0.5], [1600, 0.02, 0.25]] })));
def('amb_summen', { ...E, rate: 32000, vars: 2 }, (r, rate) => {
  const d = r.range(1.2, 1.8), f = r.range(170, 240);
  return sweep(rate, r, d, [[0, f * 1.06], [d * 0.5, f], [d, f * 0.93]], { wave: 'saw', tilt: 2500, amp: [[0, 0], [d * 0.45, 1], [d, 0]], vib: [r.range(10, 16), 0.02] });
});
def('amb_welle', { rate: 22050, vars: 3, level: 0.7 }, (r, rate) => {
  // Welle (mono, wird beim Abspielen zufällig verteilt): Anschwellen → Brechen → Auslaufen mit Schaum-Zischen
  const d = r.range(5.5, 7.5), n = Math.ceil(d * rate), tc = r.range(1.4, 2.2);
  const x = new Float32Array(n), p = pink(n, r), w = white(n, r), sv = new SVF(rate, 300, 0.7), hp = new SVF(rate, 2500, 0.6);
  const fc = curve([[0, 250], [tc, 1300], [tc + 0.3, 3500], [d, 700]], n, rate, 'exp');
  const e = curve([[0, 0], [tc * 0.8, 0.35], [tc, 1], [tc + 0.5, 0.7], [d * 0.7, 0.25], [d, 0]], n, rate, 'cos');
  const fizz = curve([[0, 0], [tc, 0], [tc + 0.3, 1], [d * 0.8, 0.3], [d, 0]], n, rate, 'cos');
  for (let i = 0; i < n; i++) { if ((i & 31) === 0) sv.set(fc[i]); hp.p(w[i]); x[i] = sv.p(p[i]) * e[i] * 1.6 + hp.hp * fizz[i] * 0.25; }
  return x;
});
export const AMB = A;

// ---------- Steuerung ----------
// Biome: 0 Meer, 1 Strand, 2 Grasland, 3 Wald, 4 Dschungel, 5 Sumpf, 6 Gebirge, 7 Schneegebirge, 8 Vulkan, 9 Nadelwald
// Spalten: wind, heulen (Wind-Pfeifen), blätter, zikaden (Tag), grillen (Nacht), dschungel, frösche, vulkan, meer (Brandung bei nearWater)
const BIO = [
  /* Meer */[0.75, 0.25, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0],
  /* Strand */[0.55, 0.12, 0.1, 0.25, 0.35, 0.0, 0.0, 0.0, 1.0],
  /* Gras */[0.55, 0.12, 0.25, 0.75, 1.0, 0.0, 0.1, 0.0, 0.3],
  /* Wald */[0.4, 0.05, 0.9, 0.35, 0.65, 0.0, 0.15, 0.0, 0.2],
  /* Dschungel */[0.22, 0.0, 0.6, 0.55, 0.45, 1.0, 0.35, 0.0, 0.2],
  /* Sumpf */[0.25, 0.0, 0.3, 0.3, 0.55, 0.35, 1.0, 0.0, 0.1],
  /* Gebirge */[0.8, 0.55, 0.0, 0.05, 0.12, 0.0, 0.0, 0.0, 0.1],
  /* Schnee */[0.9, 0.9, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.1],
  /* Vulkan */[0.5, 0.3, 0.0, 0.0, 0.05, 0.0, 0.0, 1.0, 0.1],
  /* Taiga */[0.6, 0.3, 0.6, 0.1, 0.3, 0.0, 0.05, 0.0, 0.2],
];
// Ereignisse: [Name, Biom-Gewichte (wie oben, 10 Werte), Tageszeit ('tag'|'nacht'|'dämmerung'|'immer'), pro Minute, Lautstärke]
const EV = [
  ['amb_vogel_sing', [0, 0.3, 0.7, 1, 0.5, 0.3, 0.1, 0, 0, 0.6], 'tag', 7, [0.08, 0.35]],
  ['amb_lerche', [0, 0.1, 1, 0.1, 0, 0, 0.2, 0, 0, 0], 'tag', 1.5, [0.06, 0.2]],
  ['amb_taube', [0, 0, 0.3, 0.8, 0.3, 0.2, 0, 0, 0, 0.4], 'tag', 2, [0.1, 0.3]],
  ['amb_specht', [0, 0, 0, 1, 0.2, 0, 0, 0, 0, 0.9], 'tag', 1.2, [0.08, 0.25]],
  ['amb_vogel_dschungel', [0, 0, 0, 0.1, 1, 0.4, 0, 0, 0, 0], 'tag', 6, [0.08, 0.3]],
  ['amb_moewe', [0.8, 1, 0.1, 0, 0, 0, 0, 0, 0, 0], 'tag', 3, [0.08, 0.3]],
  ['amb_eule', [0, 0, 0.3, 1, 0.4, 0.3, 0.1, 0, 0, 0.9], 'nacht', 1.6, [0.08, 0.25]],
  ['amb_ziegenmelker', [0, 0.2, 1, 0.3, 0, 0.2, 0, 0, 0, 0.2], 'nacht', 0.8, [0.05, 0.15]],
  ['amb_rabe', [0, 0, 0.1, 0.2, 0, 0, 0.8, 0.5, 0.5, 1], 'tag', 1.5, [0.06, 0.22]],
  ['amb_adler', [0, 0.1, 0.1, 0, 0, 0, 1, 0.6, 0.3, 0.2], 'tag', 1, [0.05, 0.18]],
  ['amb_frosch', [0, 0, 0.1, 0.1, 0.4, 1, 0, 0, 0, 0], 'immer', 6, [0.1, 0.3]],
  ['amb_eis', [0, 0, 0, 0, 0, 0, 0.1, 1, 0, 0], 'immer', 1.2, [0.06, 0.18]],
  ['amb_vulkan_grollen', [0, 0, 0, 0, 0, 0, 0.1, 0, 1, 0], 'immer', 2, [0.2, 0.5]],
  ['amb_aeste', [0, 0, 0, 0.6, 0.3, 0.2, 0, 0, 0, 0.8], 'immer', 1.5, [0.05, 0.18]],
  ['amb_summen', [0, 0.2, 0.6, 0.5, 1, 1, 0, 0, 0, 0.2], 'tag', 1.5, [0.04, 0.12]],
];
// ferne Tierrufe je Biom
const FAR = [
  ['spino', 'ptera'], ['ptera', 'spino'], ['trike', 'parasaur', 'brachio', 'rex'], ['stego', 'raptor', 'parasaur', 'anky'],
  ['raptor', 'rex', 'brachio', 'spino'], ['spino', 'parasaur'], ['ptera', 'mammut'], ['mammut', 'smilodon'], ['rex', 'ptera'], ['smilodon', 'mammut', 'stego'],
];

export class Ambience {
  constructor(host) {
    this.h = host;
    this.p = { biome: 2, time: 12, underwater: false, rain: 0, nearWater: 0, wind: 0.3, inCave: false };
    this.bw = new Float32Array(10); this.bw[2] = 1;
    this.layers = {};
    this.gust = 0.6; this.gustT = 0.6; this.gustTimer = 0;
    this.acc = 0; this.waveTimer = 2; this.farTimer = 25 + Math.random() * 30; this.thunderTimer = 20;
    this.dripTimer = 1; this.bubbleTimer = 1;
    this.time = 0;
  }
  set(p) { Object.assign(this.p, p); }
  // Tageszeit-Gewichte
  tod() {
    const t = ((this.p.time % 24) + 24) % 24;
    const day = smoothstep(4.8, 6.6, t) * (1 - smoothstep(18.6, 20.4, t));
    const dawn = Math.exp(-(((t - 6.3) / 1.1) ** 2)), dusk = Math.exp(-(((t - 19.3) / 1.1) ** 2));
    const noon = Math.exp(-(((t - 13.5) / 3) ** 2));
    return { day, night: 1 - day, dawn, dusk, noon };
  }
  layer(name, key, filterType) {
    let L = this.layers[name];
    if (!L) L = this.layers[name] = { key, filterType, src: null, gain: null, filt: null, filt2: null, target: 0, cur: 0, idle: 0 };
    return L;
  }
  update(dt) {
    const h = this.h, ctx = h.ctx; if (!ctx || dt <= 0) return;
    this.time += dt;
    const p = this.p, b = clamp(p.biome | 0, 0, 9);
    // Biom-Gewichte weich überblenden (~3 s)
    const k = 1 - Math.exp(-dt / 2.5);
    for (let i = 0; i < 10; i++) this.bw[i] += ((i === b ? 1 : 0) - this.bw[i]) * k;
    // Böen
    this.gustTimer -= dt; if (this.gustTimer <= 0) { this.gustT = 0.25 + Math.random() * 1.0; this.gustTimer = 1.5 + Math.random() * 4; }
    this.gust += (this.gustT - this.gust) * (1 - Math.exp(-dt / 1.6));
    this.acc += dt;
    if (this.acc >= 0.12) { this.applyLayers(this.acc); this.acc = 0; }
    this.events(dt);
  }
  mixBio(col) { let s = 0; for (let i = 0; i < 10; i++) s += this.bw[i] * BIO[i][col]; return s; }
  applyLayers() {
    const p = this.p, td = this.tod(), uw = p.underwater ? 1 : 0, cave = p.inCave ? 1 : 0, out = (1 - uw) * (1 - 0.85 * cave);
    const rain = clamp(p.rain || 0, 0, 1), windP = clamp(p.wind ?? 0.3, 0, 1), near = clamp(p.nearWater || 0, 0, 1);
    const sea = this.bw[0] + this.bw[1];
    const windAmt = clamp(this.mixBio(0) * (0.55 + 0.7 * windP) + rain * 0.25, 0, 1.3);
    const g = this.gust;
    const set = (name, key, target, f) => { const L = this.layer(name, key); L.target = target; if (f) L.fset = f; };
    set('windTief', 'amb_wind', 0.55 * windAmt * (0.6 + 0.5 * g) * (1 - uw) * (1 - 0.8 * cave), { type: 'lowpass', f: 180 + 650 * g * windAmt, q: 0.5 });
    const howl = this.mixBio(1) * (0.5 + windP);
    set('windHoch', 'amb_wind', 0.22 * windAmt * (0.3 + howl) * g * (1 - uw) * (1 - cave), { type: 'bandpass', f: 450 + 1300 * g, q: 1 + 6 * clamp(howl, 0, 1) });
    set('blaetter', 'amb_blaetter', 0.35 * this.mixBio(2) * (0.3 + 0.9 * g * (0.4 + windP)) * out);
    set('zikaden', 'amb_zikaden', 0.16 * this.mixBio(3) * td.day * (0.4 + 0.6 * td.noon) * (1 - rain * 0.8) * out);
    set('grillen', 'amb_grillen', 0.2 * this.mixBio(4) * Math.max(td.night, td.dusk * 0.7) * (1 - rain * 0.7) * out);
    set('dschungel', 'amb_dschungel', 0.22 * this.mixBio(5) * (0.55 + 0.45 * td.night) * (1 - rain * 0.4) * out);
    set('froesche', 'amb_froesche', 0.3 * this.mixBio(6) * (0.3 + 0.7 * Math.max(td.night, td.dusk)) * out);
    set('vulkan', 'amb_vulkan', 0.5 * this.mixBio(7) * (1 - uw) * (1 - 0.5 * cave));
    const surf = near * clamp(sea + 0.15, 0, 1);
    set('brandung', 'amb_brandung', 0.45 * surf * out);
    set('bach', 'amb_bach', 0.3 * near * (1 - clamp(sea * 1.5, 0, 1)) * out);
    set('regen', 'amb_regen', 0.4 * rain * (1 - uw) * (1 - 0.85 * cave));
    set('regenBlatt', 'amb_regen_blaetter', 0.3 * rain * clamp(this.mixBio(2) + this.bw[4], 0, 1) * out);
    set('unterwasser', 'amb_unterwasser', 0.6 * uw);
    set('hoehle', 'amb_hoehle', 0.5 * cave * (1 - uw));
    this.surf = surf;
    const now = this.h.ctx.currentTime;
    for (const name in this.layers) {
      const L = this.layers[name], tgt = L.target;
      if (tgt > 0.002 && !L.src) this.startLayer(L);
      if (L.src) {
        L.gain.gain.setTargetAtTime(tgt, now, 0.9);
        if (L.fset && L.filt) { L.filt.frequency.setTargetAtTime(L.fset.f, now, 0.4); L.filt.Q.setTargetAtTime(L.fset.q, now, 0.6); }
        L.idle = tgt < 0.002 ? L.idle + 0.12 : 0;
        if (L.idle > 6) this.stopLayer(L);
      }
    }
  }
  startLayer(L) {
    const h = this.h, ab = h._buffer('amb', L.key, 0, false); if (!ab) return;
    const ctx = h.ctx, src = ctx.createBufferSource(); src.buffer = ab; src.loop = true;
    const g = ctx.createGain(); g.gain.value = 0;
    let head = src;
    if (L.fset) { const f = ctx.createBiquadFilter(); f.type = L.fset.type; f.frequency.value = L.fset.f; f.Q.value = L.fset.q; src.connect(f); head = f; L.filt = f; }
    head.connect(g); g.connect(h.busAmb);
    src.start(ctx.currentTime, Math.random() * ab.duration);
    L.src = src; L.gain = g; L.idle = 0;
  }
  stopLayer(L) {
    try { L.src.stop(); } catch (e) { /* schon gestoppt */ }
    L.src.disconnect(); L.gain.disconnect(); if (L.filt) L.filt.disconnect();
    L.src = L.gain = L.filt = null;
  }
  stopAll() { for (const n in this.layers) if (this.layers[n].src) this.stopLayer(this.layers[n]); }
  events(dt) {
    const p = this.p, h = this.h, td = this.tod(), rain = clamp(p.rain || 0, 0, 1);
    if (p.underwater) {
      this.bubbleTimer -= dt; if (this.bubbleTimer <= 0) { this.bubbleTimer = 1.5 + Math.random() * 4; h._ambEvent('amb_blasen', { vol: 0.15 + Math.random() * 0.25, pan: Math.random() * 1.6 - 0.8, lp: 1600 }); }
      return;
    }
    if (p.inCave) {
      this.dripTimer -= dt; if (this.dripTimer <= 0) { this.dripTimer = 0.6 + Math.random() * 3.5; h._ambEvent('amb_tropfen', { vol: 0.12 + Math.random() * 0.35, pan: Math.random() * 1.8 - 0.9, send: 0.9, rate: 0.85 + Math.random() * 0.3 }); }
      return;
    }
    for (const [name, bios, when, perMin, vol] of EV) {
      let w = 0; for (let i = 0; i < 10; i++) w += this.bw[i] * bios[i];
      if (w < 0.01) continue;
      const tw = when === 'tag' ? td.day * (1 + 1.5 * td.dawn) * (1 - 0.6 * td.noon * (name === 'amb_vogel_sing' ? 1 : 0)) : when === 'nacht' ? td.night : 1;
      const rate = perMin / 60 * w * tw * (1 - 0.8 * rain);
      if (Math.random() < rate * dt) {
        const d = Math.random();
        h._ambEvent(name, { vol: vol[0] + (vol[1] - vol[0]) * (1 - d), pan: Math.random() * 1.8 - 0.9, lp: 14000 - 11000 * d, send: 0.15 + 0.4 * d, rate: 0.93 + Math.random() * 0.14 });
      }
    }
    // Wellen
    if (this.surf > 0.15) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) { this.waveTimer = 4.5 + Math.random() * 4.5; h._ambEvent('amb_welle', { vol: 0.35 * this.surf * (0.7 + 0.6 * Math.random()), pan: Math.random() * 0.8 - 0.4, rate: 0.9 + Math.random() * 0.2 }); }
    }
    // Donner bei starkem Regen
    if (rain > 0.55) {
      this.thunderTimer -= dt * rain;
      if (this.thunderTimer <= 0) { this.thunderTimer = 18 + Math.random() * 40; h._ambEvent('donner', { vol: 0.5 + 0.5 * Math.random(), pan: Math.random() * 1.4 - 0.7, table: 'sfx' }); }
    }
    // ferne Tierrufe (selten, stimmungsvoll)
    this.farTimer -= dt;
    if (this.farTimer <= 0) {
      this.farTimer = 45 + Math.random() * 90;
      const list = FAR[clamp(p.biome | 0, 0, 9)], sp = list[Math.floor(Math.random() * list.length)];
      if (Math.random() > rain * 0.6) h._distantCreature(sp, Math.random() < 0.75 ? 'ruf' : 'bruell');
    }
  }
}
