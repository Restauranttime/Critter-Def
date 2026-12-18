// Automatischer Spieltest: startet ein neues Spiel und spielt viele Systeme durch.
//   node tools/spieltest.mjs [html] [ausgabeordner]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const [file = 'dist/urzeit-dev.html', outDir = 'dist/test'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!/GPU stall|GL Driver/.test(t)) errors.push(m.type() + ': ' + t); } });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')));
await page.goto('file://' + path.resolve(file) + '?q=niedrig&spiel=neu&t=9');
await page.waitForFunction(() => window.__urzeit?.game?.player, null, { timeout: 90000 });
await page.waitForTimeout(2500);
const shot = (n) => page.screenshot({ path: path.join(outDir, n + '.png') });
const ev = async (label, code, wait = 600) => {
  try { const r = await page.evaluate(`(() => { ${code} })()`); console.log('✓', label, r !== undefined ? JSON.stringify(r).slice(0, 200) : ''); }
  catch (e) { console.log('✗', label, e.message.split('\n')[0]); errors.push(label + ': ' + e.message); }
  await page.waitForTimeout(wait);
};
const G = 'const U = window.__urzeit, g = U.game, ui = U.ui, p = g.player;';

await shot('01-start');
await ev('Aufsammeln in der Nähe', `${G} const t = g.findUseTarget(); g.use(); return t?.label || 'kein Ziel'`);
await ev('Rohstoffe geben', `${G} for (const [k,n] of [['holz',80],['stein',80],['faser',120],['feuerstein',30],['stroh',90],['fell',40],['fleisch_roh',10],['beere',40],['schlafbeere',30],['metall',60]]) p.inv.add(k,n); p.addXP(4000); return p.level`);
await ev('Steinaxt herstellen', `${G} return g.craft('steinaxt', 1)`, 4000);
await ev('Axt in Hand', `${G} g.autoHotbar('steinaxt'); const i = p.hotbar.indexOf('steinaxt'); g.selectSlot(i); return [p.inv.count('steinaxt'), g.activeTool()?.id]`);
await ev('Zum Baum gehen', `${G} const w = g.world; let best=-1, bd=1e9; w.forNodesNear(g.ppos.x, g.ppos.z, 200, (i) => { const k=w.nodes.kind[i]; if (k>=1&&k<=9 && w.nodeAlive[i]) { const d=Math.hypot(w.nodes.x[i]-g.ppos.x, w.nodes.z[i]-g.ppos.z); if (d<bd){bd=d;best=i;} } }); if (best<0) return 'kein Baum'; const x=w.nodes.x[best], z=w.nodes.z[best]; g.ctrl.spawnAt(x+1.9, z); g.ctrl.yaw = g.ctrl.camYaw = Math.atan2(1.9, 0) ; return [best, bd|0]`, 1500);
await ev('Baum schlagen', `${G} const before = p.inv.count('holz'); for (let k=0;k<6;k++) { g.swing=null; g.startSwing(); g.updateSwing(5); } return [before, p.inv.count('holz'), p.inv.count('stroh')]`, 1000);
await shot('02-axt');
await ev('Lagerfeuer bauen', `${G} p.inv.add('lagerfeuer',1); p.hotbar[3]='lagerfeuer'; g.selectSlot(3); return g.buildMode`, 1500);
await shot('03-bauen');
await ev('Lagerfeuer setzen', `${G} const pl = g.building.place; g.placeBuild(); return [pl?.ok, pl?.why, g.building.list.length]`, 800);
await ev('Holzhaus bauen', `${G} g.exitBuild(); const x=g.ppos.x+6, z=g.ppos.z; const y=g.world.heightAt(x,z); const B=g.building; const f=B.add('holz_fundament', x, y+0.3, z, 0); const w1=B.add('holz_wand', x, f.y, z-1.5, 0); const w2=B.add('holz_tuerrahmen', x, f.y, z+1.5, 0); B.add('holz_tuer', x, f.y, z+1.5, 0); B.add('holz_wand', x-1.5, f.y, z, Math.PI/2); B.add('holz_fensterwand', x+1.5, f.y, z, Math.PI/2); B.add('holz_decke', x, f.y+3, z, 0); const k=B.add('kiste_klein', x+0.6, f.y, z-0.6, 0); k.inv.add('beere', 10); return B.list.length`, 1500);
await ev('Kamera aufs Haus', `${G} g.ctrl.camYaw = Math.PI/2+0.3; g.ctrl.camPitch=-0.25; g.ctrl.camDistTarget=9; return 1`, 2500);
await shot('04-haus');
await ev('Feldbuch Inventar', `${G} ui.openBook('inventar'); ui.book.sel = p.inv.firstIndex('steinaxt'); ui.book.render(); return 1`, 1200);
await shot('05-inventar');
for (const t of ['herstellen', 'bauplaene', 'werte', 'tagebuch', 'karte']) {
  await ev('Feldbuch ' + t, `${G} ui.openBook('${t}'); return 1`, t === 'karte' ? 4000 : 1000);
  await shot('06-' + t);
}
await ev('Feldbuch zu', `${G} ui.closeAll(); return ui.isModal()`);
await ev('Raptor erzeugen und betäuben', `${G} const c = g.creatures.create('raptor', g.ppos.x + 4, g.ppos.z + 2, { level: 8 }); c.torpor = c.torporMax; g.creatures.knockOut(c); window.__c = c; return [c.state, c.hpMax|0]`, 1200);
await ev('Zähmfenster', `${G} ui.openTame(window.__c); return 1`, 600);
await ev('Fleisch geben', `${G} g.giveTameFood(window.__c, 'fleisch_roh', 10); return window.__c.tame.inv.count('fleisch_roh')`, 1500);
await shot('07-zaehmen');
await ev('Zähmen abschließen', `${G} const c = window.__c; c.tame.progress = 0.999; c.tame.eat = 0; g.creatures.koUpdate(c, 0.1); return [c.tamed, c.level, c.name]`, 2200);
await ev('Tierfenster', `${G} ui.closeAll(); ui.openCreature(window.__c); return 1`, 1000);
await shot('08-tier');
await ev('Sattel + Reiten', `${G} const c = window.__c; ui.closeAll(); p.inv.add('sattel_raptor',1); p.inv.remove('sattel_raptor',1); c.saddle = true; c.visual?.setSaddle?.(true); c.x = g.ppos.x - 10; c.z = g.ppos.z + 2; c.yaw = 0; g.mount(c); g.ctrl.camYaw = 0.9; g.ctrl.camPitch = -0.15; g.ctrl.camDistTarget = 6; return [g.riding, ui.hud.mode]`, 3000);
await shot('09-reiten');
await ev('Absteigen', `${G} g.dismount(); return g.riding`, 800);
await ev('Kiste öffnen', `${G} const k = g.building.list.find(s=>s.piece==='kiste_klein'); ui.openContainer(k); return k.inv.count('beere')`, 1200);
await shot('10-kiste');
await ev('Lagerfeuer öffnen', `${G} ui.closeAll(); const f = g.building.list.find(s=>s.piece==='lagerfeuer'); f.inv.add('holz', 5); f.inv.add('fleisch_roh', 3); g.building.ignite(f); ui.openContainer(f); return f.lit`, 1200);
await shot('11-feuer');
await ev('Pause', `${G} ui.closeAll(); ui.togglePause(); return ui.isPaused()`, 900);
await shot('12-pause');
await ev('Einstellungen', `${G} ui.pushModal((ui.modals[0].el, window.__settingsScreen ? null : null) || document.createElement('div')); ui.popModal(); return 1`, 300);
await ev('Pause zu', `${G} ui.closeAll(); return ui.isPaused()`, 500);
await ev('Hinweis + Meldung', `${G} g.hint('ko'); g.msg('Testmeldung'); g.msg('Stufe 9!', 'gross'); ui.pickup('holz', 12); return 1`, 1200);
await shot('13-hinweis');
await ev('Speichern (Serialisieren)', `${G} const s = JSON.stringify(g.serialize()); return s.length`, 300);
await ev('Speichern (IndexedDB)', `${G} return g.save().then(() => U.Saves.list()).then(l => l.length)`, 800);
await ev('Tod', `${G} g.damagePlayer(99999, null); return [g.dead, !!g.deathBag]`, 4500);
await shot('14-tod');
await ev('Wiederbeleben', `${G} const o = g.respawnOptions(); g.respawn(o[0]); ui.closeAll(); return [g.dead, p.hp|0]`, 1500);
await ev('Nacht', `${G} g.time = 22.5; return 1`, 2500);
await shot('15-nacht');
await ev('Laden-Test', `${G} const d = JSON.parse(JSON.stringify(g.serialize())); return Object.keys(d).length`, 300);
await ev('Kennzahlen', `${G} const r = U.engine.renderer.info.render; return { fps: ui.fps, calls: r.calls, tris: r.triangles, tiere: g.creatures.list.length, bauten: g.building.list.length }`, 200);
console.log('\nFehler (' + errors.length + '):\n' + [...new Set(errors)].slice(0, 30).join('\n'));
await browser.close();
