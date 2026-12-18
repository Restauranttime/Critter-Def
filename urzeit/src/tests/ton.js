// Testseite Ton: Knöpfe für alle Geräusche, Tierstimmen, Umgebung und Musik + Messwerkzeuge (window.__ton)
//   node build.mjs --entry src/tests/ton.js --out dist/ton.html
import { Sound, SFX, AMB, INST, CREATURE_SPECIES, CREATURE_KINDS } from '../audio/audio.js';
import { renderSfx, renderEntry } from '../audio/sfx.js';
import { renderCreature, KIND_VARIANTS } from '../audio/creatures.js';
import { renderInst, samplesFor, MUSIC_STATES } from '../audio/music.js';
import { AMB as AMBT } from '../audio/ambience.js';

document.getElementById('boot')?.remove();
const BIOMES = ['Meer', 'Strand', 'Grasland', 'Wald', 'Dschungel', 'Sumpf', 'Gebirge', 'Schneegebirge', 'Vulkan', 'Nadelwald'];
const SP_NAME = { hypsi: 'Hypsilophodon', raptor: 'Raptor', trike: 'Triceratops', stego: 'Stegosaurus', brachio: 'Brachiosaurus', parasaur: 'Parasaurolophus', rex: 'Tyrannosaurus', ptera: 'Pteranodon', spino: 'Spinosaurus', anky: 'Ankylosaurus', mammut: 'Mammut', smilodon: 'Säbelzahnkatze', fisch: 'Fisch' };

// ---------- Oberfläche ----------
const css = document.createElement('style');
css.textContent = `
body{overflow:auto!important;touch-action:auto!important;background:#1b1611;color:#efe3c8;font:14px -apple-system,system-ui,sans-serif;-webkit-user-select:none}
#ton{padding:calc(10px + var(--st)) calc(12px + var(--sr)) 40px calc(12px + var(--sl));max-width:1200px;margin:0 auto}
h1{font:700 26px Georgia,serif;letter-spacing:.15em;color:#f1d9a6;margin:4px 0 6px}
h2{font:600 17px Georgia,serif;color:#e6c98f;margin:18px 0 6px;border-bottom:1px solid #4b3b27;padding-bottom:3px}
.row{display:flex;flex-wrap:wrap;gap:6px}
button{background:linear-gradient(#efe2c4,#d9c79f);color:#2a1d0f;border:1px solid #8a6b3d;border-radius:7px;padding:7px 9px;font:13px -apple-system,system-ui,sans-serif;touch-action:manipulation}
button:active{background:#c9a868}
button.on{background:#a8783a;color:#fff}
label{display:inline-flex;align-items:center;gap:6px;margin:4px 10px 4px 0}
select,input[type=range]{accent-color:#c98a3a}
.sp{display:grid;grid-template-columns:130px 1fr;gap:4px;align-items:center;margin:3px 0}
.sp b{font:600 13px Georgia,serif;color:#e6c98f}
#hint{background:#3a2a16;border:1px solid #8a6b3d;padding:10px;border-radius:8px;margin:8px 0}
.small{font-size:12px;color:#b9a684}
`;
document.head.appendChild(css);
const root = document.createElement('div'); root.id = 'ton'; document.body.appendChild(root);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, attrs); for (const k of kids) e.append(k); return e; };
const sound = new Sound();
window.sound = sound;
let pos3d = null; // { az (Grad), d (m) }
const posOpt = () => { if (!pos3d) return {}; const a = pos3d.az * Math.PI / 180; return { pos: { x: Math.sin(a) * pos3d.d, y: 1.6, z: -Math.cos(a) * pos3d.d } }; };

root.append(el('h1', { textContent: 'URZEIT · TON' }));
root.append(el('div', { id: 'hint', innerHTML: 'Einmal irgendwo tippen, um den Ton zu starten (iPhone: Stummschalter egal). Alle Klänge werden im Code erzeugt.' }));
const status = el('div', { className: 'small' }); root.append(status);
setInterval(() => { const s = sound.stats; status.textContent = `Vorberechnet: ${s.rendered} Klänge, ${(s.bytes / 1048576).toFixed(1)} MB, ${s.renderMs.toFixed(0)} ms Rechenzeit · Warteschlange ${sound.queue.length} · Stimmen ${sound.voices.filter((v) => !v.done).length} · ${sound.ctx ? sound.ctx.state : 'gesperrt'}`; }, 500);
addEventListener('pointerdown', () => { sound.unlock(); document.getElementById('hint').style.display = 'none'; }, { once: true });

// Raumposition
const posBox = el('div');
const azR = el('input', { type: 'range', min: -180, max: 180, value: 0 }), dR = el('input', { type: 'range', min: 1, max: 600, value: 10 });
const posC = el('input', { type: 'checkbox' }), posL = el('span', { className: 'small' });
const updPos = () => { pos3d = posC.checked ? { az: +azR.value, d: +dR.value } : null; posL.textContent = pos3d ? `Richtung ${azR.value}° (0 = vorn, 90 = rechts), ${dR.value} m` : '2D (Oberfläche)'; };
for (const x of [azR, dR, posC]) x.oninput = updPos; updPos();
posBox.append(el('label', {}, posC, '3D-Position'), el('label', {}, 'Richtung', azR), el('label', {}, 'Entfernung', dR), posL);
root.append(el('h2', { textContent: 'Position der Klänge' }), posBox);

// Geräusche nach Gruppen
const groups = [
  ['Bewegung', /^(schritt_|sprung|landen|schwimmen|platsch|auftauchen|ertrinken)/],
  ['Abbauen', /^(hieb_|baum_faellt|aufheben)/],
  ['Kampf', /^(faust|schwung|treffer|bogen|pfeil|schleuder|armbrust|revolver|gewehr|nachladen|klick_leer|schaden|tod$|ko$|biss|schwanz)/],
  ['Tiere (Geräusche)', /^(tritt_|fluegel|umfallen|ei_)/],
  ['Leben', /^(essen|trinken|kotzen|zittern|keuchen|herzschlag|bauch_knurrt|wasser_fuellen)/],
  ['Herstellen und Bauen', /^(herstellen|bauen_|abreissen|tuer_|kiste_|feuer_|ofen|brutzeln|schmieden)/],
  ['Zähmen', /^(zaehmen_|pfiff|sattel)/],
  ['Oberfläche', /^(ui_|fehler|level_auf|erfolg|tagebuch|entdeckt|hinweis|lernen)/],
  ['Welt', /^(donner|zeitriss|lava_blubbern|wasserfall|boss_auftritt)/],
];
const loops = {};
const used = new Set();
for (const [title, re] of groups) {
  const row = el('div', { className: 'row' });
  for (const n of Object.keys(SFX)) {
    if (!re.test(n) || used.has(n)) continue; used.add(n);
    const b = el('button', { textContent: n });
    b.onclick = () => {
      if (SFX[n].loop) { if (loops[n]) { loops[n].stop(0.5); delete loops[n]; b.classList.remove('on'); } else { loops[n] = sound.play(n, posOpt()); b.classList.add('on'); } }
      else sound.play(n, posOpt());
    };
    row.append(b);
  }
  root.append(el('h2', { textContent: title }), row);
}
const rest = Object.keys(SFX).filter((n) => !used.has(n));
if (rest.length) { const row = el('div', { className: 'row' }); for (const n of rest) { const b = el('button', { textContent: n }); b.onclick = () => sound.play(n, posOpt()); row.append(b); } root.append(el('h2', { textContent: 'Weitere' }), row); }

// Tiere
root.append(el('h2', { textContent: 'Tierstimmen' }));
const scaleR = el('input', { type: 'range', min: 0.3, max: 1.8, step: 0.1, value: 1 }), scaleL = el('span', { textContent: 'Größe 1.0' });
scaleR.oninput = () => { scaleL.textContent = 'Größe ' + (+scaleR.value).toFixed(1); };
root.append(el('label', {}, scaleR, scaleL));
for (const sp of CREATURE_SPECIES) {
  const row = el('div', { className: 'row' });
  for (const k of CREATURE_KINDS) { const b = el('button', { textContent: k }); b.onclick = () => sound.creature(sp, k, { ...posOpt(), scale: +scaleR.value }); row.append(b); }
  root.append(el('div', { className: 'sp' }, el('b', { textContent: SP_NAME[sp] || sp }), row));
}
{ const row = el('div', { className: 'row' }); const b1 = el('button', { textContent: 'Narbenkönig brüllt' }); b1.onclick = () => sound.creature('rex', 'bruell', { ...posOpt(), scale: 1.7, boss: true }); const b2 = el('button', { textContent: 'Frostriese trompetet' }); b2.onclick = () => sound.creature('mammut', 'bruell', { ...posOpt(), scale: 1.8, boss: true }); row.append(b1, b2); root.append(el('div', { className: 'sp' }, el('b', { textContent: 'Bosse' }), row)); }

// Umgebung
root.append(el('h2', { textContent: 'Umgebung' }));
const amb = { biome: 2, time: 9, underwater: false, rain: 0, nearWater: 0, wind: 0.3, inCave: false };
const ambOn = el('input', { type: 'checkbox' });
const bSel = el('select'); BIOMES.forEach((n, i) => bSel.append(el('option', { value: i, textContent: n }))); bSel.value = 2;
const tR = el('input', { type: 'range', min: 0, max: 24, step: 0.25, value: 9 }), tL = el('span', { textContent: '9:00' });
const rR = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: 0 }), wR = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: 0.3 }), nR = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: 0 });
const uC = el('input', { type: 'checkbox' }), cC = el('input', { type: 'checkbox' });
const updAmb = () => {
  Object.assign(amb, { biome: +bSel.value, time: +tR.value, rain: +rR.value, wind: +wR.value, nearWater: +nR.value, underwater: uC.checked, inCave: cC.checked });
  tL.textContent = `${Math.floor(amb.time)}:${String(Math.round((amb.time % 1) * 60)).padStart(2, '0')}`;
  sound.setAmbience(ambOn.checked ? amb : { ...amb, biome: amb.biome, wind: 0, rain: 0, nearWater: 0, underwater: false, inCave: false, time: amb.time, _off: true });
  if (!ambOn.checked) sound.amb.stopAll();
};
for (const x of [bSel, tR, rR, wR, nR, uC, cC, ambOn]) x.oninput = updAmb;
root.append(el('div', {}, el('label', {}, ambOn, 'an'), el('label', {}, 'Biom', bSel), el('label', {}, 'Uhrzeit', tR, tL), el('label', {}, 'Regen', rR), el('label', {}, 'Wind', wR), el('label', {}, 'Wassernähe', nR), el('label', {}, uC, 'unter Wasser'), el('label', {}, cC, 'Höhle')));
{ const row = el('div', { className: 'row' }); for (const n of Object.keys(AMBT).filter((k) => !AMBT[k].loop)) { const b = el('button', { textContent: n.replace('amb_', '') }); b.onclick = () => sound._ambEvent(n, { vol: 0.6, pan: Math.random() * 1.6 - 0.8 }); row.append(b); } root.append(el('div', { className: 'small', textContent: 'Einzelne Umgebungs-Ereignisse:' }), row); }

// Musik
root.append(el('h2', { textContent: 'Musik' }));
{
  const row = el('div', { className: 'row' }), btns = [];
  for (const st of MUSIC_STATES) { const b = el('button', { textContent: st }); b.onclick = () => { sound.setMusic(st, { immediate: true }); btns.forEach((x) => x.classList.toggle('on', x === b)); }; btns.push(b); row.append(b); }
  root.append(row, el('div', { className: 'small', textContent: '„immediate“: ohne die übliche Pause am Anfang. Erkunden/Ruhe/Nacht machen nach jedem Abschnitt 1–2½ Minuten Pause.' }));
}
// Lautstärken
root.append(el('h2', { textContent: 'Lautstärken' }));
for (const k of ['master', 'music', 'sfx', 'ambience']) { const r = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: sound.vol[k] }); r.oninput = () => sound.setVolumes({ [k]: +r.value }); root.append(el('label', {}, k, r)); }

// Spielschleife
let last = performance.now();
function loop() { const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; if (ambOn.checked) sound.setAmbience(amb); sound.update(dt); requestAnimationFrame(loop); }
requestAnimationFrame(loop);

// ---------- Messwerkzeuge ----------
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
const N = 2048, WIN = new Float64Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
function stft(x, cols) {
  const frames = [], hop = Math.max(1, (x.length - N) / Math.max(1, cols - 1));
  for (let c = 0; c < cols; c++) {
    const o = Math.round(c * hop), re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[o + i] || 0) * WIN[i];
    fft(re, im); const p = new Float32Array(N / 2); for (let k = 0; k < N / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    frames.push(p);
  }
  return frames;
}
function analyze(x, rate, loop = false) {
  const n = x.length; let pk = 0, ss = 0, sum = 0, clips = 0, nan = 0;
  for (let i = 0; i < n; i++) { const v = x[i]; if (!Number.isFinite(v)) { nan++; continue; } const a = Math.abs(v); if (a > pk) pk = a; if (a >= 0.999) clips++; ss += v * v; sum += v; }
  const frames = stft(x, Math.min(400, Math.max(8, Math.floor(n / 512))));
  const mean = new Float64Array(N / 2); for (const f of frames) for (let k = 0; k < N / 2; k++) mean[k] += f[k];
  let tot = 0, cen = 0, low = 0; for (let k = 1; k < N / 2; k++) { const fr = k * rate / N; tot += mean[k]; cen += mean[k] * fr; if (fr < 250) low += mean[k]; }
  let acc = 0, roll = 0; for (let k = 1; k < N / 2; k++) { acc += mean[k]; if (acc >= tot * 0.85) { roll = k * rate / N; break; } }
  // aktive Lautheit: RMS über 50-ms-Fenster, die nicht fast still sind
  const w = Math.round(0.05 * rate); let act = 0, an = 0; for (let o = 0; o + w <= n; o += w) { let s = 0; for (let i = o; i < o + w; i++) s += x[i] * x[i]; const r = Math.sqrt(s / w); if (r > pk * 0.05) { act += s; an += w; } }
  // Knackser: Abstand erstes/letztes Sample, bei Schleifen Sprung an der Naht relativ zur typischen Änderung
  let md = 0; for (let i = 1; i < Math.min(n, 20000); i++) md += Math.abs(x[i] - x[i - 1]); md /= Math.min(n, 20000);
  const seam = loop ? Math.abs(x[n - 1] - x[0]) / (md + 1e-9) : 0;
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -999);
  return { dur: n / rate, rate, peakDb: db(pk), rmsDb: db(Math.sqrt(ss / n)), activeRmsDb: db(Math.sqrt(act / Math.max(1, an))), centroid: cen / (tot || 1), rolloff85: roll, lowShare: low / (tot || 1), clips, nan, dc: sum / n, first: Math.abs(x[0]), last: Math.abs(x[n - 1]), seam, frames };
}
// Farbskala (dunkel → violett → orange → hell)
const CMAP = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
const cmap = (u) => { u = Math.max(0, Math.min(1, u)) * (CMAP.length - 1); const i = Math.floor(u), f = u - i, a = CMAP[i], b = CMAP[Math.min(i + 1, CMAP.length - 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
function drawTile(g, X, Y, W, H, x, rate, an, label, warn) {
  const WH = 26, SH = H - WH - 16;
  g.fillStyle = '#111'; g.fillRect(X, Y, W, H);
  // Wellenform
  const per = x.length / W; g.fillStyle = '#7fb0d8';
  for (let c = 0; c < W; c++) { let mn = 0, mx = 0; const s = Math.floor(c * per), e = Math.min(x.length, Math.floor((c + 1) * per) + 1); for (let i = s; i < e; i++) { if (x[i] < mn) mn = x[i]; if (x[i] > mx) mx = x[i]; } g.fillStyle = mx >= 0.999 || mn <= -0.999 ? '#ff3030' : '#7fb0d8'; g.fillRect(X + c, Y + 16 + WH / 2 - mx * WH / 2, 1, Math.max(1, (mx - mn) * WH / 2)); }
  // Spektrogramm (log. Frequenz 30 Hz … min(16 kHz, Nyquist))
  const frames = stft(x, W), fmin = 30, fmax = Math.min(16000, rate / 2), img = g.createImageData(W, SH);
  let mxp = 1e-20; for (const f of frames) for (let k = 0; k < f.length; k++) if (f[k] > mxp) mxp = f[k];
  for (let c = 0; c < W; c++) {
    const f = frames[c];
    for (let yy = 0; yy < SH; yy++) {
      const fr = fmin * Math.pow(fmax / fmin, 1 - yy / (SH - 1)), k = Math.min(f.length - 1, Math.max(1, Math.round(fr * N / rate)));
      const dbv = 10 * Math.log10(f[k] / mxp + 1e-12), [r, gg, b] = cmap((dbv + 85) / 85), o = (yy * W + c) * 4;
      img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, X, Y + 16 + WH);
  // Hilfslinien 100 Hz, 1 kHz, 10 kHz
  g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '9px sans-serif';
  for (const fr of [100, 250, 1000, 4000, 10000]) { if (fr > fmax) continue; const yy = (1 - Math.log(fr / fmin) / Math.log(fmax / fmin)) * (SH - 1); g.fillRect(X, Y + 16 + WH + yy, 6, 1); g.fillText(fr >= 1000 ? fr / 1000 + 'k' : String(fr), X + 8, Y + 16 + WH + yy + 3); }
  g.fillStyle = warn ? '#ff8080' : '#f1d9a6'; g.font = '11px sans-serif';
  g.fillText(`${label}  ${an.dur.toFixed(2)}s  ${an.peakDb.toFixed(1)}dB  c${Math.round(an.centroid)}Hz`, X + 3, Y + 11);
}
function flags(an, opts = {}) {
  const f = [];
  if (an.nan) f.push('NaN');
  if (an.peakDb < -30) f.push('fast still');
  if (an.clips > 0) f.push('Clipping×' + an.clips);
  if (!opts.loop && an.first > 0.02) f.push('Knacks Anfang ' + an.first.toFixed(3));
  if (!opts.loop && an.last > 0.01) f.push('Knacks Ende ' + an.last.toFixed(3));
  if (opts.loop && an.seam > 8) f.push('Naht ' + an.seam.toFixed(1));
  if (Math.abs(an.dc) > 0.01) f.push('DC ' + an.dc.toFixed(3));
  return f;
}
function item(table, name, v) {
  if (table === 'sfx') return renderSfx(name, v);
  if (table === 'amb') return renderEntry(AMBT[name], name, v);
  if (table === 'cr') { const [sp, k] = name.split(':'); return renderCreature(sp, k, v); }
  if (table === 'mus') return renderInst(name, v);
}
const mono = (d) => (Array.isArray(d) ? d[0].map((v, i) => 0.5 * (v + d[1][i])) : d);
function allItems() {
  const L = [];
  for (const n of Object.keys(SFX)) for (let v = 0; v < (SFX[n].vars || 1); v++) L.push(['sfx', n, v, !!SFX[n].loop]);
  for (const n of Object.keys(AMBT)) for (let v = 0; v < (AMBT[n].vars || 1); v++) L.push(['amb', n, v, !!AMBT[n].loop]);
  for (const sp of CREATURE_SPECIES) for (const k of CREATURE_KINDS) for (let v = 0; v < KIND_VARIANTS[k]; v++) L.push(['cr', sp + ':' + k, v, false]);
  const mus = new Set(); for (const st of MUSIC_STATES) for (const [i, a] of samplesFor(st)) mus.add(i + ':' + a);
  for (const k of [...mus].sort()) { const [i, a] = k.split(':'); L.push(['mus', i, +a, !!INST[i].loop]); }
  return L;
}
window.__ton = {
  allItems,
  // Misst alle Klänge (Rohpuffer) → Liste mit Messwerten und Auffälligkeiten
  analyzeAll(filter) {
    const out = []; let bytes = 0; const t0 = performance.now();
    for (const [table, name, v, loop] of allItems()) {
      if (filter && !filter.includes(table)) continue;
      const t1 = performance.now(), o = item(table, name, v), ms = performance.now() - t1;
      const chs = Array.isArray(o.data) ? o.data : [o.data]; bytes += chs.length * chs[0].length * 4;
      const an = analyze(mono(o.data), o.rate, loop); delete an.frames;
      if (chs.length === 2) { const b = analyze(chs[1], o.rate, loop); an.peakDb = Math.max(an.peakDb, b.peakDb); an.clips += b.clips; an.nan += b.nan; delete b.frames; }
      out.push({ table, name, v, loop, ch: chs.length, ms: +ms.toFixed(1), ...an, flags: flags(an, { loop }) });
    }
    return { items: out, bytes, totalMs: performance.now() - t0 };
  },
  // Spektrogramm-Bogen für eine Liste [table, name, v, loop] → PNG-Daten-URL
  sheet(list, title, cols = 4, W = 300, H = 170) {
    const rows = Math.ceil(list.length / cols), cv = document.createElement('canvas');
    cv.width = cols * (W + 6) + 6; cv.height = rows * (H + 6) + 30;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#f1d9a6'; g.font = 'bold 15px Georgia'; g.fillText(title, 8, 20);
    list.forEach(([table, name, v, loop], i) => {
      const o = item(table, name, v), x = mono(o.data), an = analyze(x, o.rate, loop);
      drawTile(g, 6 + (i % cols) * (W + 6), 30 + Math.floor(i / cols) * (H + 6), W, H, x, o.rate, an, name.replace('amb_', '') + (v ? '#' + v : ''), flags(an, { loop }).length > 0);
    });
    return cv.toDataURL('image/png');
  },
  // Ganze Klang-Maschine im OfflineAudioContext rendern (inkl. Umgebung, Musik, 3D) → Messwerte + Bild
  async offline(sc) {
    const rate = 44100, dur = sc.dur || 10, ctx = new OfflineAudioContext(2, Math.ceil(dur * rate), rate);
    const s = new Sound({ context: ctx }); s.setBudget(sc.budget ?? 60);
    if (sc.prewarm) for (const [t, n, v] of sc.prewarm) s._buffer(t, n, v, true);
    if (sc.listener) s.setListener(sc.listener.pos, sc.listener.yaw);
    if (sc.ambience) s.setAmbience(sc.ambience);
    if (sc.music) s.setMusic(sc.music, { immediate: true });
    const step = 0.05, acts = (sc.actions || []).slice().sort((a, b) => a.t - b.t);
    const doActs = (t) => { while (acts.length && acts[0].t <= t + 1e-6) { const a = acts.shift(); if (a.play) s.play(a.play, a.o || {}); if (a.creature) s.creature(a.creature, a.kind, a.o || {}); if (a.music) s.setMusic(a.music, a.mo); if (a.amb) s.setAmbience(a.amb); } };
    doActs(0); s.update(step);
    for (let t = step; t < dur - 0.06; t += step) { const tt = t; ctx.suspend(tt).then(() => { doActs(tt); s.update(step); ctx.resume(); }); }
    const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), M = new Float32Array(L.length);
    for (let i = 0; i < M.length; i++) M[i] = 0.5 * (L[i] + R[i]);
    const an = analyze(M, rate), aL = analyze(L, rate), aR = analyze(R, rate); delete an.frames; delete aL.frames; delete aR.frames;
    let img = null;
    if (sc.image) { const cv = document.createElement('canvas'); cv.width = 900; cv.height = 220; drawTile(cv.getContext('2d'), 0, 0, 900, 220, M, rate, an, sc.name || 'offline', false); img = cv.toDataURL('image/png'); }
    return { name: sc.name, ...an, peakL: aL.peakDb, peakR: aR.peakDb, rmsL: aL.rmsDb, rmsR: aR.rmsDb, centL: aL.centroid, centR: aR.centroid, img, voices: s.voices.length, rendered: s.stats.rendered, mb: s.stats.bytes / 1048576 };
  },
};
