// Zeigt alle Arten nebeneinander im Spiel (Bildschirmfoto je Gruppe).
//   node tools/zoo.mjs [html] [ausgabeordner]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const [file = 'dist/urzeit-dev.html', outDir = 'dist/zoo'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto('file://' + path.resolve(file) + '?q=mittel&spiel=neu&t=10');
await page.waitForFunction(() => window.__urzeit?.game?.player, null, { timeout: 90000 });
await page.waitForTimeout(2000);
const groups = [['hypsi', 'raptor', 'smilodon'], ['trike', 'stego', 'anky'], ['parasaur', 'mammut', 'ptera'], ['rex', 'spino'], ['brachio']];
for (const [gi, grp] of groups.entries()) {
  const r = await page.evaluate(`(() => {
    const g = window.__urzeit.game, C = g.creatures;
    for (const c of [...C.list]) C.remove ? C.remove(c) : null;
    const grp = ${JSON.stringify(grp)};
    const x0 = g.ppos.x, z0 = g.ppos.z, out = [];
    const spread = grp.includes('brachio') ? 0 : grp.includes('rex') ? 16 : 9;
    const dist = grp.includes('brachio') ? 34 : grp.includes('rex') ? 26 : 14;
    grp.forEach((sp, i) => {
      const x = x0 + (i - (grp.length - 1) / 2) * spread, z = z0 - dist;
      const c = C.create(sp, x, z, { level: 10 });
      if (c) { c.state = 'graze'; c.action = 'idle'; c.goal = null; c.yaw = Math.PI / 2; c.timer = 1e9; out.push(sp + ':' + (c.visual?.root ? 'modell' : 'platzhalter')); }
    });
    g.ctrl.yaw = g.ctrl.camYaw = 0; g.ctrl.camPitch = ${gi === 4 ? 0.05 : -0.05}; g.ctrl.camDistTarget = 5;
    return out;
  })()`).catch((e) => 'FEHLER ' + e.message);
  console.log(grp.join(','), '→', r);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(outDir, `zoo-${gi + 1}.png`) });
}
console.log('Fehler:', errors.slice(0, 10).join('\n') || 'keine');
await browser.close();
