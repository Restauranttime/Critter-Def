// Tier-KI im Zeitraffer prüfen
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 300 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file://' + path.resolve('dist/urzeit-dev.html') + '?q=niedrig&spiel=neu&t=10');
await page.waitForFunction(() => window.__urzeit?.game?.player, null, { timeout: 90000 });
const run = (code) => page.evaluate(`(() => { const U = window.__urzeit, g = U.game, p = g.player; const inp = () => ({ move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, btn: {}, taps: new Set(), wheel: 0 }); const step = (s) => { for (let t = 0; t < s; t += 0.05) g.update(0.05, inp()); }; ${code} })()`);
console.log('Raptor-Rudel:', await run(`
  g.engine.paused = true;
  const x = g.ppos.x, z = g.ppos.z;
  for (const c of [...g.creatures.list]) g.creatures.remove(c);
  const a = g.creatures.create('raptor', x + 30, z, { level: 6, pack: 7 }); const b = g.creatures.create('raptor', x + 32, z + 3, { level: 6, pack: 7 });
  const hp0 = p.hp; const log = [];
  for (let i = 0; i < 8; i++) { step(1); log.push(a.state + ':' + Math.hypot(a.x - g.ppos.x, a.z - g.ppos.z).toFixed(1)); }
  return { hp0, hp: Math.round(p.hp), dead: g.dead, log };
`));
console.log('Fluchttier:', await run(`
  if (g.dead) g.respawn(g.respawnOptions()[0]);
  for (const c of [...g.creatures.list]) g.creatures.remove(c);
  p.hp = p.hpMax;
  const c = g.creatures.create('hypsi', g.ppos.x + 12, g.ppos.z, { level: 3 });
  const d0 = Math.hypot(c.x - g.ppos.x, c.z - g.ppos.z);
  g.creatures.damage(c, 5, 0, 'player'); step(4);
  return { state: c.state, d0: d0.toFixed(0), d: Math.hypot(c.x - g.ppos.x, c.z - g.ppos.z).toFixed(0) };
`));
console.log('Trike verteidigt sich:', await run(`
  for (const c of [...g.creatures.list]) g.creatures.remove(c);
  p.hp = p.hpMax;
  // Auf „Brutal“: Revier verteidigen (erst Drohung, dann Angriff wenn man nah bleibt)
  const d0 = g.diff; g.diff = { ...d0, territorial: true };
  const c2 = g.creatures.create('stego', g.ppos.x - 4, g.ppos.z, { level: 10 });
  step(1); const b1 = c2.action; step(5); const b2 = c2.state; g.diff = d0;
  g.creatures.remove(c2); p.hp = p.hpMax;
  const c = g.creatures.create('trike', g.ppos.x + 8, g.ppos.z, { level: 10 });
  step(4); const s1 = c.state, hp1 = Math.round(p.hp);
  g.creatures.damage(c, 10, 0, 'player'); step(1);
  return { brutalErst: b1, brutalDann: b2, normalNah: s1, hpOhneAngriff: hp1, nachAngriff: c.state };
`));
console.log('Betäuben mit Keule:', await run(`
  for (const c of [...g.creatures.list]) g.creatures.remove(c);
  p.hp = p.hpMax;
  const c = g.creatures.create('raptor', g.ppos.x + 3, g.ppos.z, { level: 2 });
  let n = 0; while (c.state !== 'ko' && !c.dead && n < 60) { g.creatures.damage(c, 6, 24, 'player', { blunt: true }); n++; }
  const ko = c.state; step(20);
  return { schlaege: n, ko, torpor: Math.round(c.torpor) + '/' + Math.round(c.torporMax), nach20s: c.state, hp: Math.round(c.hp) };
`));
console.log('Boss:', await run(`
  for (const c of [...g.creatures.list]) g.creatures.remove(c);
  const b = g.world.pois.bosses[0]; g.ctrl.spawnAt(b.x + 120, b.z); p.hp = p.hpMax;
  step(3);
  const boss = g.creatures.list.find((c) => c.boss);
  return { boss: boss && boss.name, lvl: boss && boss.level, hp: boss && Math.round(boss.hpMax), y: boss && boss.y.toFixed(1), anzahl: g.creatures.list.length };
`));
console.log('Spawns rund um Insel:', await run(`
  const out = {};
  for (const [nm, x, z] of [['Strand', 0, 1560], ['Wald', -300, 600], ['Dschungel', 560, 450], ['Sumpf', 820, 780], ['Berge', -300, -1100], ['Vulkan', 900, -400]]) {
    for (const c of [...g.creatures.list]) g.creatures.remove(c);
    g.ctrl.spawnAt(x, z); step(1.5);
    const m = {}; for (const c of g.creatures.list) m[c.sp] = (m[c.sp] || 0) + 1;
    out[nm] = m;
  }
  g.engine.paused = false;
  return out;
`));
console.log('Fehler:', errors.length ? errors.slice(0, 10) : 'keine');
await browser.close();
