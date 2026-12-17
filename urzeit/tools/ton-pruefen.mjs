// Prüft alle Klänge von Urzeit messbar (ohne Hören): baut dist/ton.html, rendert jeden Klang,
// misst Spitze/RMS/Länge/Schwerpunkt/Clipping/Knackser und speichert Spektrogramme als PNG.
//   node tools/ton-pruefen.mjs [nurBilder|nurMessung|offline]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..'), dist = path.join(root, 'dist');
const mode = process.argv[2] || 'alles';
execSync('node build.mjs --dev --entry src/tests/ton.js --out dist/ton.html', { cwd: root, stdio: 'inherit' });

const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await page.goto('file://' + path.join(dist, 'ton.html'));
await page.waitForFunction(() => !!window.__ton, null, { timeout: 30000 });
const savePng = (file, dataUrl) => fs.writeFileSync(path.join(dist, file), Buffer.from(dataUrl.split(',')[1], 'base64'));
const report = {};

if (mode === 'alles' || mode === 'nurMessung') {
  const res = await page.evaluate(() => window.__ton.analyzeAll());
  report.items = res.items; report.bytes = res.bytes; report.totalMs = res.totalMs;
  const f1 = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-');
  console.log('Tabelle  Name                        Var  Dauer  Spitze  RMSakt  Schwerp.  85%     <250Hz  ms  Auffällig');
  for (const it of res.items) {
    console.log(`${it.table.padEnd(4)} ${it.name.padEnd(28)} ${String(it.v).padStart(3)} ${f1(it.dur, 2).padStart(6)}s ${f1(it.peakDb).padStart(6)} ${f1(it.activeRmsDb).padStart(6)} ${String(Math.round(it.centroid)).padStart(7)}Hz ${String(Math.round(it.rolloff85)).padStart(6)}Hz ${f1(it.lowShare * 100, 0).padStart(4)}% ${f1(it.ms, 0).padStart(4)} ${it.flags.join(', ')}`);
  }
  const bad = res.items.filter((i) => i.flags.length);
  console.log(`\n${res.items.length} Klänge, ${(res.bytes / 1048576).toFixed(1)} MB als Float32, Rechenzeit ${(res.totalMs / 1000).toFixed(1)} s, auffällig: ${bad.length}`);
  for (const b of bad) console.log('  !', b.table, b.name, b.v, b.flags.join(', '));
}

if (mode === 'alles' || mode === 'nurBilder') {
  const items = await page.evaluate(() => window.__ton.allItems());
  const groups = {};
  for (const it of items) {
    const [t, n] = it; let g;
    if (t === 'cr') g = 'tier-' + n.split(':')[0];
    else if (t === 'mus') g = 'musik-instrumente';
    else if (t === 'amb') g = items.find((x) => x[1] === n)[3] ? 'umgebung-teppiche' : 'umgebung-ereignisse';
    else if (/^schritt_|^tritt_/.test(n)) g = 'sfx-schritte';
    else if (/^ui_|fehler|level_auf|erfolg|tagebuch|entdeckt|zaehmen|pfiff|sattel/.test(n)) g = 'sfx-oberflaeche';
    else if (/^(faust|schwung|treffer|bogen|pfeil|schleuder|armbrust|revolver|gewehr|nachladen|klick|schaden|tod$|ko$|biss|schwanz)/.test(n)) g = 'sfx-kampf';
    else if (/^(donner|zeitriss|lava|wasserfall|boss|feuer_knistern|ofen|brutzeln)/.test(n)) g = 'sfx-welt-schleifen';
    else g = 'sfx-sonstiges';
    // nur erste Variante zeigen (außer Tiere/Schritte)
    if (it[2] > 0 && !g.startsWith('tier') && g !== 'sfx-schritte') continue;
    if (t === 'cr' && it[2] > 0) continue;
    (groups[g] ||= []).push(it);
  }
  for (const [g, list] of Object.entries(groups)) {
    for (let k = 0; k < list.length; k += 28) {
      const part = list.slice(k, k + 28), file = `ton-spec-${g}${list.length > 28 ? '-' + (k / 28 + 1) : ''}.png`;
      const url = await page.evaluate(([l, t]) => window.__ton.sheet(l, t), [part, g]);
      savePng(file, url); console.log('Bild:', 'dist/' + file);
    }
  }
}

if (mode === 'alles' || mode.startsWith('offline')) {
  const B = (biome, time, extra = {}) => ({ biome, time, rain: 0, wind: 0.4, nearWater: 0, underwater: false, inCave: false, ...extra });
  const scen = [];
  const names = ['Meer', 'Strand', 'Grasland', 'Wald', 'Dschungel', 'Sumpf', 'Gebirge', 'Schnee', 'Vulkan', 'Nadelwald'];
  for (let b = 0; b < 10; b++) for (const time of [9, 23]) scen.push({ name: `umgebung-${names[b]}-${time}h`, dur: 16, ambience: B(b, time, { nearWater: b <= 1 ? 1 : 0 }), image: true, budget: 400 });
  scen.push({ name: 'umgebung-regen-gewitter', dur: 20, ambience: B(3, 15, { rain: 1, wind: 0.9 }), image: true, budget: 400, actions: [{ t: 3, play: 'donner' }] });
  scen.push({ name: 'umgebung-unterwasser', dur: 12, ambience: B(1, 12, { underwater: true }), image: true, budget: 400, actions: [{ t: 2, play: 'schwimmen' }] });
  scen.push({ name: 'umgebung-hoehle', dur: 14, ambience: B(6, 12, { inCave: true }), image: true, budget: 400, actions: [{ t: 2, play: 'schritt_stein' }, { t: 2.5, play: 'schritt_stein' }] });
  scen.push({ name: 'umgebung-fluss-grasland', dur: 12, ambience: B(2, 12, { nearWater: 1 }), image: true, budget: 400 });
  for (const m of ['menue', 'erkunden', 'ruhe', 'nacht', 'gefahr', 'kampf', 'boss']) scen.push({ name: 'musik-' + m, dur: m === 'menue' ? 70 : 45, music: m, image: true, budget: 400 });
  // 3D: Holzhieb 10 m rechts, links, hinten, weit weg
  const L = { pos: { x: 0, y: 1.6, z: 0 }, yaw: 0 };
  for (const [nm, p] of [['rechts', { x: 10, y: 1.6, z: 0 }], ['links', { x: -10, y: 1.6, z: 0 }], ['vorn', { x: 0, y: 1.6, z: -10 }], ['hinten', { x: 0, y: 1.6, z: 10 }], ['weit-200m', { x: 0, y: 1.6, z: -200 }]])
    scen.push({ name: '3d-' + nm, dur: 1.2, listener: L, prewarm: [['sfx', 'hieb_holz', 0], ['sfx', 'hieb_holz', 1], ['sfx', 'hieb_holz', 2]], actions: [{ t: 0.1, play: 'hieb_holz', o: { pos: p } }] });
  // Blick nach Osten (yaw = −π/2 → vorwärts = +x): Quelle im Norden muss jetzt LINKS sein
  scen.push({ name: '3d-blick-ost-quelle-nord', dur: 1.2, listener: { pos: { x: 0, y: 1.6, z: 0 }, yaw: -Math.PI / 2 }, prewarm: [['sfx', 'hieb_holz', 0], ['sfx', 'hieb_holz', 1], ['sfx', 'hieb_holz', 2]], actions: [{ t: 0.1, play: 'hieb_holz', o: { pos: { x: 0, y: 1.6, z: -10 } } }] });
  // Belastung: viele Klänge gleichzeitig + Musik + Umgebung → darf nicht übersteuern
  const acts = []; const all = ['revolver', 'gewehr', 'treffer_hart', 'baum_faellt', 'schwanz_schlag', 'biss', 'donner', 'platsch', 'bauen_metall', 'schmieden'];
  for (let k = 0; k < 60; k++) acts.push({ t: 0.2 + k * 0.08, play: all[k % all.length], o: k % 2 ? { pos: { x: (k % 7) - 3, y: 1, z: -2 } } : {} });
  for (let k = 0; k < 8; k++) acts.push({ t: 0.5 + k * 0.4, creature: ['rex', 'mammut', 'spino', 'brachio'][k % 4], kind: 'bruell', o: { pos: { x: 3, y: 2, z: -4 }, scale: 1.7, boss: true } });
  scen.push({ name: 'belastung', dur: 9, music: 'kampf', ambience: B(4, 12, { rain: 1 }), actions: acts, image: true, budget: 400 });
  report.offline = [];
  const kurz = ['umgebung-Grasland-9h', 'umgebung-Wald-23h', 'umgebung-Strand-9h', 'umgebung-unterwasser', 'umgebung-hoehle', 'umgebung-regen-gewitter', 'musik-menue', 'musik-kampf', 'musik-boss', 'belastung'];
  for (const sc of scen) {
    if (mode === 'offline-kurz' && !kurz.includes(sc.name) && !sc.name.startsWith('3d-')) continue;
    if (mode === 'offline-kurz' && sc.music) sc.dur = Math.min(sc.dur, 30);
    const t0 = Date.now();
    const r = await page.evaluate((s) => window.__ton.offline(s), sc);
    if (r.img) { savePng(`ton-off-${sc.name}.png`, r.img); delete r.img; }
    report.offline.push(r);
    console.log(`${sc.name.padEnd(30)} Spitze ${r.peakDb.toFixed(1).padStart(6)} dB  RMS ${r.rmsDb.toFixed(1).padStart(6)}  L/R-Spitze ${r.peakL.toFixed(1)}/${r.peakR.toFixed(1)}  L/R-RMS ${r.rmsL.toFixed(1)}/${r.rmsR.toFixed(1)}  Schwerp. ${Math.round(r.centroid)} Hz (L ${Math.round(r.centL)} / R ${Math.round(r.centR)})  NaN ${r.nan}  Clip ${r.clips}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}
fs.writeFileSync(path.join(dist, 'ton-bericht.json'), JSON.stringify(report, null, 1));
const errs = logs.filter((l) => /error|PAGEERROR/i.test(l));
if (errs.length) console.log('Konsole:\n' + errs.slice(0, 20).join('\n'));
await browser.close();
