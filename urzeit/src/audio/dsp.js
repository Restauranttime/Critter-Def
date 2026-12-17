// Urzeit – kleine Klangsynthese-Werkzeugkiste (reines JavaScript, rechnet in Float32Arrays).
// Alles hier ist deterministisch (eigener Zufallsgenerator) und ohne Web-Audio-Knoten, damit Klänge
// einmal vorberechnet, gemessen und dann als AudioBuffer beliebig oft abgespielt werden können.

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const db = (d) => Math.pow(10, d / 20);
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- Zufall ----------
export class Rand {
  constructor(seed) { this.s = (seed >>> 0) || 0x9e3779b9; }
  next() {
    let a = (this.s = (this.s + 0x6D2B79F5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
  bi() { return this.next() * 2 - 1; }
  vary(x, amt) { return x * (1 + amt * this.bi()); }
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------- Puffer-Helfer ----------
export const buf = (dur, rate) => new Float32Array(Math.max(1, Math.ceil(dur * rate)));
export function peakOf(x) { let m = 0; for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > m) m = a; } return m; }
export function norm(x, p = 1) { const m = peakOf(x); if (m > 1e-12) { const g = p / m; for (let i = 0; i < x.length; i++) x[i] *= g; } return x; }
export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
// src ab Zeitpunkt at (s) in dst mischen
export function mix(dst, src, at, rate, g = 1) {
  const o = Math.round(at * rate);
  const s0 = Math.max(0, -o), s1 = Math.min(src.length, dst.length - o);
  for (let i = s0; i < s1; i++) dst[o + i] += src[i] * g;
  return dst;
}
// Hüllkurve mit Ein-/Ausblende (Kosinus) – verhindert Knackser
export function fade(x, rate, fi = 0.002, fo = 0.01) {
  const a = Math.min(x.length >> 1, Math.round(fi * rate)), b = Math.min(x.length >> 1, Math.round(fo * rate));
  for (let i = 0; i < a; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / a);
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / b);
  if (x.length) x[x.length - 1] = 0;
  return x;
}
// Abschluss: Gleichanteil/Rumpeln weg, optional Tiefpass, Ein-/Ausblenden, Spitzenpegel normieren
export function finish(x, rate, o = {}) {
  const hp = o.hp ?? 25;
  if (hp) { new Biquad('hp', hp, 0.707, rate).run(x); }
  if (o.lp) new Biquad('lp', o.lp, 0.707, rate).run(x);
  fade(x, rate, o.fi ?? 0.002, o.fo ?? 0.012);
  return norm(x, o.peak ?? 0.9);
}
// Weiche Sättigung mit gleichbleibender Spitze
export function drive(x, d) {
  if (!d) return x; norm(x, 1); const k = 1 / Math.tanh(d);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * d) * k;
  return x;
}
// Nahtlose Schleife: Ende wird in den Anfang übergeblendet (gleiche Leistung). Länge = n − xf.
export function makeLoop(x, rate, xfSec = 0.5) {
  const xf = Math.min(Math.round(xfSec * rate), x.length >> 2), n = x.length - xf;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = x[i];
  for (let i = 0; i < xf; i++) {
    const u = i / xf, gi = Math.sin(u * Math.PI / 2), go = Math.cos(u * Math.PI / 2);
    out[i] = x[i] * gi + x[n + i] * go;
  }
  return out;
}
export const makeLoopSt = (st, rate, xf) => st.map((c) => makeLoop(c, rate, xf));

// Stützpunkt-Kurve [[t, v], ...] → Float32Array (lin, exp = logarithmisch für Frequenzen, cos = weich)
export function curve(pts, n, rate, mode = 'lin') {
  const out = new Float32Array(n);
  if (typeof pts === 'number') { out.fill(pts); return out; }
  if (pts.length === 1) { out.fill(pts[0][1]); return out; }
  let k = 0;
  const last = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    while (k < last - 1 && t >= pts[k + 1][0]) k++;
    const t0 = pts[k][0], v0 = pts[k][1], t1 = pts[k + 1][0], v1 = pts[k + 1][1];
    let u = t1 > t0 ? (t - t0) / (t1 - t0) : 1; u = u < 0 ? 0 : u > 1 ? 1 : u;
    if (mode === 'exp') out[i] = v0 > 0 && v1 > 0 ? v0 * Math.pow(v1 / v0, u) : v0 + (v1 - v0) * (v1 > v0 ? u * u : 1 - (1 - u) * (1 - u));
    else if (mode === 'cos') out[i] = v0 + (v1 - v0) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    else out[i] = v0 + (v1 - v0) * u;
  }
  return out;
}
// Kurve zeitlich strecken: alle t * s
export const stretch = (pts, s) => pts.map((p) => [p[0] * s, p[1]]);
export const scaleV = (pts, s) => pts.map((p) => [p[0], p[1] * s]);

// ---------- Rauschen ----------
export function white(n, r) { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r.next() * 2 - 1; return o; }
export function pink(n, r) {
  const o = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r.next() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return o;
}
export function brown(n, r) { const o = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y = (y + 0.02 * (r.next() * 2 - 1)) / 1.02; o[i] = y * 3.5; } return o; }
export const noise = (n, r, color = 'white') => (color === 'pink' ? pink(n, r) : color === 'brown' ? brown(n, r) : white(n, r));
// Weiches Zufallssignal −1..1 mit etwa hz Änderungen pro Sekunde
export function smoothRand(n, rate, hz, r) {
  const out = new Float32Array(n); const step = Math.max(1, rate / Math.max(0.01, hz));
  let a = r.bi(), b = r.bi(), p = 0;
  for (let i = 0; i < n; i++) {
    const u = p / step; out[i] = a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    if (++p >= step) { p -= step; a = b; b = r.bi(); }
  }
  return out;
}

// ---------- Oszillatoren ----------
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
export class Osc {
  constructor(rate, type = 'saw', phase = 0) { this.rate = rate; this.type = type; this.ph = phase; this.pw = 0.5; }
  next(f) {
    let dt = f / this.rate; if (dt > 0.45) dt = 0.45; else if (dt < 0) dt = 0;
    const t = this.ph; let v;
    switch (this.type) {
      case 'sine': v = Math.sin(TAU * t); break;
      case 'tri': v = 4 * Math.abs(t - 0.5) - 1; break;
      case 'square': { let t2 = t + this.pw; if (t2 >= 1) t2 -= 1; v = (2 * t - blep(t, dt)) - (2 * t2 - blep(t2, dt)); break; }
      default: v = 2 * t - 1 - blep(t, dt);
    }
    let p = t + dt; if (p >= 1) p -= 1; this.ph = p;
    return v;
  }
}

// ---------- Filter ----------
export class Biquad {
  constructor(type, f, q = 0.707, rate = 44100, gainDb = 0) {
    this.type = type; this.rate = rate; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f, q, gainDb);
  }
  set(f, q = this.q, gainDb = this.g) {
    this.f = f; this.q = q; this.g = gainDb;
    f = clamp(f, 5, this.rate * 0.49);
    const w = TAU * f / this.rate, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = Math.pow(10, gainDb / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (this.type) {
      case 'lp': b1 = 1 - cs; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
      case 'hp': b1 = -(1 + cs); b0 = b2 = (1 + cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
      case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
      case 'notch': b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
      case 'peak': b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; break;
      case 'ls': { const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * cs + s); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s); a0 = (A + 1) + (A - 1) * cs + s; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s; break; }
      case 'hs': { const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cs + s); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s); a0 = (A + 1) - (A - 1) * cs + s; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s; break; }
      default: b0 = 1; b1 = b2 = 0; a0 = 1; a1 = a2 = 0;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  p(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
  run(x) { for (let i = 0; i < x.length; i++) x[i] = this.p(x[i]); return x; }
}
// Zustandsvariablen-Filter (TPT) – stabil bei schnellen Frequenzfahrten. p() liefert Tiefpass, .bp (normiert), .hp
export class SVF {
  constructor(rate, f = 1000, q = 0.707) { this.rate = rate; this.ic1 = this.ic2 = 0; this.lp = this.bp = this.hp = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q; const g = Math.tan(Math.PI * clamp(f, 5, this.rate * 0.47) / this.rate), k = 1 / q;
    this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
  }
  p(x) {
    const v3 = x - this.ic2, v1 = this.a1 * this.ic1 + this.a2 * v3, v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2;
    this.lp = v2; this.bp = this.k * v1; this.hp = x - this.k * v1 - v2;
    return v2;
  }
}
export class OnePole {
  constructor(rate, f) { this.rate = rate; this.z = 0; this.set(f); }
  set(f) { this.a = Math.exp(-TAU * clamp(f, 1, this.rate * 0.49) / this.rate); }
  lp(x) { return (this.z = x + (this.z - x) * this.a); }
  hp(x) { return x - this.lp(x); }
}
// Formanten: parallele Bandpässe [[f, bw, gainDb], ...]
export class Formants {
  constructor(rate, list) { this.rate = rate; this.b = list.map((l) => new Biquad('bp', l[0], l[0] / l[1], rate)); this.g = list.map((l) => db(l[2] || 0)); }
  set(list) { for (let i = 0; i < this.b.length; i++) { const l = list[i]; this.b[i].set(l[0], l[0] / l[1]); this.g[i] = db(l[2] || 0); } }
  p(x) { let y = 0; for (let i = 0; i < this.b.length; i++) y += this.b[i].p(x) * this.g[i]; return y; }
}
export const lerpForm = (a, b, u) => a.map((f, i) => [lerp(f[0], b[i][0], u), lerp(f[1], b[i][1], u), lerp(f[2] || 0, b[i][2] || 0, u)]);
// Filterkette auf ganzen Puffer
export function filt(x, rate, type, f, q = 0.707, g = 0) { return new Biquad(type, f, q, rate, g).run(x); }

// ---------- Stimme (Tierlaute, Atem, Pfeifen) ----------
// o: { rate, dur, r, f0:[[t,Hz]], amp:[[t,a]], wave, tilt (Hz), tilt2, vib:[Hz, Tiefe], jitter, jitterHz, shimmer,
//      sub (Unterton f0/2), rough:[[t,Tiefe]] (Amplitudenmodulation), roughHz | roughRatio (× f0),
//      rasp:[[t,a]] (im Grundtakt gepulstes Rauschen), breath:[[t,a]] (Hauch), formA, formB, open:[[t,0..1]],
//      direct (trockener Anteil), drive, chest:[f,q,gainDb] }
export function vocal(o) {
  const rate = o.rate, n = Math.max(1, Math.ceil(o.dur * rate)), r = o.r;
  const out = new Float32Array(n);
  const f0 = curve(o.f0, n, rate, 'exp');
  const amp = curve(o.amp, n, rate, 'cos');
  const open = o.open ? curve(o.open, n, rate, 'cos') : null;
  const jit = o.jitter ? smoothRand(n, rate, o.jitterHz || 22, r) : null;
  const shim = o.shimmer ? smoothRand(n, rate, o.shimmerHz || 35, r) : null;
  const breath = o.breath ? curve(o.breath, n, rate) : null;
  const rasp = o.rasp ? curve(o.rasp, n, rate) : null;
  const rough = o.rough ? curve(o.rough, n, rate) : null;
  const osc = new Osc(rate, o.wave || 'saw', r.next());
  if (o.pw) osc.pw = o.pw;
  const sub = o.sub ? new Osc(rate, o.subWave || 'sine', r.next()) : null;
  const tilt = o.tilt ? new OnePole(rate, o.tilt) : null, tilt2 = o.tilt2 ? new OnePole(rate, o.tilt2) : null;
  const fa = o.formA, fb = o.formB || o.formA;
  const bank = fa ? new Formants(rate, fa) : null;
  const nf = o.breathF ? new Biquad('bp', o.breathF, o.breathQ || 0.8, rate) : null;
  const vibHz = o.vib ? o.vib[0] : 0, vibD = o.vib ? o.vib[1] : 0;
  const direct = o.direct ?? 0;
  let vibPh = r.next() * TAU, rPh = r.next() * TAU, lastOpen = -9;
  const roughHz = o.roughHz || 22, rr = o.roughRatio || 0;
  for (let i = 0; i < n; i++) {
    if (open && (i & 31) === 0) { const u = open[i]; if (Math.abs(u - lastOpen) > 0.004) { bank.set(lerpForm(fa, fb, u)); lastOpen = u; } }
    let f = f0[i];
    if (vibD) { f *= 1 + vibD * Math.sin(vibPh); vibPh += TAU * vibHz / rate; }
    if (jit) f *= 1 + o.jitter * jit[i];
    let s = osc.next(f);
    if (sub) s += o.sub * sub.next(f * 0.5);
    if (tilt) s = tilt.lp(s);
    if (tilt2) s = tilt2.lp(s);
    if (rasp) { const ph = osc.ph; const pulse = 0.5 + 0.5 * Math.cos(TAU * ph); s += rasp[i] * (r.next() * 2 - 1) * pulse * pulse; }
    if (breath) { let w = r.next() * 2 - 1; if (nf) w = nf.p(w); s += breath[i] * w; }
    if (rough) { const d = rough[i]; s *= 1 - d + d * (0.5 + 0.5 * Math.sin(rPh)); rPh += TAU * (rr ? f * rr : roughHz * (1 + 0.25 * (jit ? jit[i] : 0))) / rate; }
    if (shim) s *= 1 + o.shimmer * shim[i];
    s *= amp[i];
    out[i] = bank ? bank.p(s) + direct * s : s;
  }
  if (o.chest) { const c = new Biquad('peak', o.chest[0], o.chest[1], rate, o.chest[2]); c.run(out); }
  if (o.drive) drive(out, o.drive);
  if (o.lp) filt(out, rate, 'lp', o.lp, 0.6);
  // Hüllkurve nach Sättigung erneut anwenden, damit Ein-/Ausklang weich bleibt
  if (o.drive) { for (let i = 0; i < n; i++) out[i] *= Math.min(1, amp[i] * 4); }
  return norm(out, 1);
}

// ---------- Bausteine für Geräusche ----------
// Gefiltertes Rauschen mit Hüllkurve und optionaler Frequenzfahrt (f → f1 → f2)
export function noiseBand(rate, dur, r, o = {}) {
  const n = Math.max(1, Math.ceil(dur * rate)), x = noise(n, r, o.color || 'white');
  const fc = o.fpts ? curve(o.fpts, n, rate, 'exp') : null;
  const f = new SVF(rate, o.f || 1000, o.q || 0.7);
  const f2 = o.order === 2 ? new SVF(rate, o.f || 1000, o.q || 0.7) : null;
  const type = o.type || 'bp';
  const env = o.env ? curve(o.env, n, rate, o.envMode || 'lin') : null;
  for (let i = 0; i < n; i++) {
    if (fc && (i & 15) === 0) { f.set(fc[i]); if (f2) f2.set(fc[i]); }
    f.p(x[i]); let y = type === 'lp' ? f.lp : type === 'hp' ? f.hp : f.bp;
    if (f2) { f2.p(y); y = type === 'lp' ? f2.lp : type === 'hp' ? f2.hp : f2.bp; }
    x[i] = env ? y * env[i] : y;
  }
  return x;
}
// Schlag/Pochen: Sinus mit Tonhöhenabfall + exponentiellem Ausklang (Bauch, Trommel, Aufprall)
export function thud(rate, o = {}) {
  const dur = o.dur || 0.4, n = Math.ceil(dur * rate), x = new Float32Array(n);
  const f0 = o.f0 || 120, f1 = o.f1 || 45, fdec = o.fdec || 0.04, dec = o.decay || 0.12, atk = o.atk || 0.002;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = f1 + (f0 - f1) * Math.exp(-t / fdec);
    ph += TAU * f / rate;
    const e = Math.min(1, t / atk) * Math.exp(-t / dec);
    x[i] = Math.sin(ph) * e;
  }
  return x;
}
// Resonatorbank (Modalsynthese): modes [[f, t60, amp]], angeregt durch exc (Float32Array)
export function resonate(rate, exc, modes, outLen) {
  const n = outLen || exc.length, out = new Float32Array(n);
  for (const m of modes) {
    const f = m[0]; if (f >= rate * 0.47 || f <= 0) continue;
    const w = TAU * f / rate, R = Math.exp(-6.9078 / (m[1] * rate)), c1 = 2 * R * Math.cos(w), c2 = -R * R, g = (m[2] ?? 1) * Math.sin(w);
    let y1 = 0, y2 = 0;
    const el = Math.min(exc.length, n);
    for (let i = 0; i < n; i++) { const y = c1 * y1 + c2 * y2 + (i < el ? g * exc[i] : 0); out[i] += y; y2 = y1; y1 = y; }
  }
  return out;
}
// Anregung: kurzer Rauschstoß (dur s) oder Impuls
export function excite(rate, dur, r, len, o = {}) {
  const n = Math.ceil(len * rate), x = new Float32Array(n), m = Math.max(1, Math.round(dur * rate));
  if (o.lp) { const f = new OnePole(rate, o.lp); for (let i = 0; i < m && i < n; i++) x[i] = f.lp(r.bi()) * Math.exp(-4 * i / m); }
  else for (let i = 0; i < m && i < n; i++) x[i] = r.bi() * Math.exp(-4 * i / m);
  if (o.impulse !== false) x[0] += o.impulse || 1;
  return x;
}
// Angeschlagener Körper (Holz, Stein, Metall): modes [[f, t60, amp]]
export function struck(rate, dur, modes, r, o = {}) {
  const exc = excite(rate, o.exc || 0.003, r, dur, o);
  const y = resonate(rate, exc, modes.map((m) => [m[0] * (1 + (o.detune || 0.01) * r.bi()), m[1], m[2]]), Math.ceil(dur * rate));
  return y;
}
// Knistern / Knirschen: viele kleine, zufällige Impulse durch Bandpass
export function crackle(rate, dur, r, o = {}) {
  const n = Math.ceil(dur * rate), x = new Float32Array(n);
  const dens = typeof o.density === 'number' || !o.density ? curve(o.density || 200, n, rate) : curve(o.density, n, rate);
  const dec = Math.max(1, (o.decay || 0.0015) * rate);
  const env = o.env ? curve(o.env, n, rate) : null;
  let cur = 0, amp = 0;
  for (let i = 0; i < n; i++) {
    if (r.next() < dens[i] / rate) { amp = Math.pow(r.next(), o.pow || 2) * (r.chance(0.5) ? 1 : -1); cur = 0; }
    x[i] = amp * Math.exp(-cur / dec) * (r.next() * 2 - 1 + 0.5 * Math.sign(amp)); cur++;
    if (env) x[i] *= env[i];
  }
  if (o.f) { const b = new Biquad('bp', o.f, o.q || 0.8, rate); b.run(x); }
  if (o.hp) filt(x, rate, 'hp', o.hp);
  return x;
}
// Wasserblase (Minnaert): Sinus mit steigender Tonhöhe und schnellem Ausklang
export function addBubble(out, rate, at, f, a, tau = 0.025, rise = 1.2) {
  const o = Math.round(at * rate), m = Math.min(out.length - o, Math.ceil(tau * 6 * rate));
  let ph = 0;
  for (let i = 0; i < m; i++) {
    const t = i / rate; ph += TAU * f * (1 + rise * t / (tau * 4)) / rate;
    out[o + i] += a * Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, t * rate / 8);
  }
}
// Rauschen, das sich durch einen Bandpass bewegt (Schwung, Wind, Wischen)
export function whoosh(rate, dur, r, o = {}) {
  const pk = o.peak ?? 0.5;
  return noiseBand(rate, dur, r, {
    color: o.color || 'pink', q: o.q || 1.4, order: 2,
    fpts: [[0, o.f0 || 350], [dur * pk, o.f1 || 1600], [dur, o.f2 || 500]],
    env: [[0, 0], [dur * pk * 0.9, 1], [dur, 0]], envMode: 'cos',
  });
}
// Knarzen (Haften-Gleiten): Impulsfolge mit schwankender Rate durch Holz-/Leder-Resonanzen
export function creak(rate, dur, r, o = {}) {
  const n = Math.ceil(dur * rate), exc = new Float32Array(n);
  const pr = curve(o.pulse || [[0, 60], [dur, 90]], n, rate, 'exp'), env = curve(o.env || [[0, 0], [0.05, 1], [dur - 0.05, 1], [dur, 0]], n, rate);
  const jit = smoothRand(n, rate, 12, r);
  let p = 0;
  for (let i = 0; i < n; i++) {
    p += pr[i] * (1 + (o.jitter ?? 0.35) * jit[i]) / rate;
    if (p >= 1) { p -= 1; exc[i] = env[i] * (0.6 + 0.4 * r.next()); }
  }
  return resonate(rate, exc, o.modes || [[380, 0.03, 1], [720, 0.025, 0.8], [1250, 0.02, 0.6], [2300, 0.012, 0.35]], n);
}
// Karplus-Strong-Saite (Harfe, Zupfen, Sehne)
export function pluck(rate, f, dur, r, o = {}) {
  const n = Math.ceil(dur * rate), out = new Float32Array(n);
  const period = rate / f - 0.5, N = Math.max(2, Math.floor(period)), frac = period - N;
  const L = N + 2, line = new Float32Array(L);
  const t60 = o.t60 || 2.5, rho = Math.exp(-6.9078 / (t60 * f));
  const bright = o.bright ?? 0.6;
  // Anregung: gefiltertes Rauschen mit Anschlagposition (Kammfilter)
  const lpE = new OnePole(rate, 400 + bright * 9000);
  const e = new Float32Array(L);
  for (let i = 0; i < L; i++) e[i] = lpE.lp(r.bi());
  const pk = Math.max(1, Math.round((o.pick ?? 0.18) * N));
  for (let i = 0; i < L; i++) line[i] = e[i] - (i >= pk ? e[i - pk] : 0) * 0.9;
  let w = 0, prev = 0;
  const S = o.stretch ?? 0.5;
  for (let i = 0; i < n; i++) {
    const r0 = (w - N + L * 4) % L, r1 = (r0 - 1 + L) % L;
    const d = line[r0] * (1 - frac) + line[r1] * frac;
    const y = rho * ((1 - S) * d + S * prev); prev = d;
    out[i] = y; line[w] = y; w = (w + 1) % L;
  }
  if (o.body) for (const b of o.body) { const bq = new Biquad('peak', b[0], b[1], rate, b[2]); bq.run(out); }
  return out;
}
// FM-Glocke / Celesta
export function fmBell(rate, f, dur, o = {}) {
  const n = Math.ceil(dur * rate), out = new Float32Array(n), ratio = o.ratio || 3.5, idx = o.index || 2.5, dec = o.decay || 1.2;
  let pc = 0, pm = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, e = Math.exp(-t / dec), ie = idx * Math.exp(-t / (dec * 0.35));
    pm += TAU * f * ratio / rate; pc += TAU * f / rate;
    out[i] = Math.sin(pc + ie * Math.sin(pm)) * e * Math.min(1, t * rate / 30);
  }
  return out;
}

// ---------- Hall ----------
// Kleiner Rückkopplungs-Hall (FDN, 4 Leitungen) für vorberechnete Hallfahnen; Ausgabe wird länger
export function fdnReverb(x, rate, o = {}) {
  const time = o.time || 1.5, wet = o.wet ?? 0.35, size = o.size || 1, damp = o.damp || 5000, pre = Math.round((o.pre || 0.012) * rate);
  const extra = Math.ceil(time * 1.1 * rate), n = x.length + extra, out = new Float32Array(n);
  const lens = [1433, 1601, 1867, 2053].map((l) => Math.max(8, Math.round(l * size * rate / 44100)));
  const lines = lens.map((l) => new Float32Array(l)), idx = [0, 0, 0, 0];
  const g = lens.map((l) => Math.pow(10, -3 * (l / rate) / time));
  const lp = lens.map(() => new OnePole(rate, damp));
  for (let i = 0; i < n; i++) {
    const inp = i - pre >= 0 && i - pre < x.length ? x[i - pre] : 0;
    const o0 = lines[0][idx[0]], o1 = lines[1][idx[1]], o2 = lines[2][idx[2]], o3 = lines[3][idx[3]];
    const s = (o0 + o1 + o2 + o3) * 0.5;
    const v = [o0 - s, o1 - s, o2 - s, o3 - s];
    for (let k = 0; k < 4; k++) { lines[k][idx[k]] = lp[k].lp(v[k] * g[k] + inp * (k & 1 ? -0.5 : 0.5)); idx[k] = (idx[k] + 1) % lens[k]; }
    out[i] = (i < x.length ? x[i] * (1 - wet * 0.5) : 0) + (o0 - o1 + o2 - o3) * wet * 0.5;
  }
  return out;
}
// Impulsantwort für ConvolverNode (Stereo): frequenzabhängiger Ausklang + frühe Reflexionen
export function makeIR(rate, dur, r, o = {}) {
  const n = Math.ceil(dur * rate), pre = Math.round((o.pre || 0.01) * rate);
  const rtLo = o.rtLo || dur * 0.7, rtHi = o.rtHi || dur * 0.3, xo = o.xover || 1800;
  const out = [];
  for (let c = 0; c < 2; c++) {
    const x = new Float32Array(n), lp = new OnePole(rate, xo);
    const kLo = 6.9078 / (rtLo * rate), kHi = 6.9078 / (rtHi * rate);
    for (let i = pre; i < n; i++) {
      const t = i - pre, w = r.bi(), lo = lp.lp(w), hi = w - lo;
      const fadeIn = Math.min(1, t / (0.004 * rate + (o.diffuse || 0) * rate));
      x[i] = (lo * Math.exp(-kLo * t) * (o.loGain ?? 1.4) + hi * Math.exp(-kHi * t) * (o.hiGain ?? 0.7)) * fadeIn;
    }
    // frühe Reflexionen
    const er = o.early ?? 10;
    for (let k = 0; k < er; k++) {
      const t = pre + Math.round(r.range(0.004, o.erSpan || 0.07) * rate);
      if (t < n) x[t] += r.bi() * 1.6 * Math.exp(-k / er * 1.5);
    }
    fade(x, rate, 0, 0.05);
    out.push(x);
  }
  return out;
}
