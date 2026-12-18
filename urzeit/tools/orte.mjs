// Bildschirmfotos an mehreren Orten im laufenden Spiel (für Grafikprüfung).
//   node tools/orte.mjs [html] [ausgabeordner] [q]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const [file = 'dist/urzeit-dev.html', outDir = 'dist/orte', q = 'hoch'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const ORTE = JSON.parse(process.env.ORTE || '[["wald",332,-616,0.4],["wiese",-734,-542,1.2],["taiga",-816,-1430,0.3],["dschungel",578,-431,2.0]]');
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto('file://' + path.resolve(file) + `?q=${q}&spiel=neu&t=10.5`);
await page.waitForFunction(() => window.__urzeit?.game?.player, null, { timeout: 120000 });
await page.waitForTimeout(1500);
for (const [name, x, z, yaw, pitch = 0.05, dist = 6] of ORTE) {
  await page.evaluate(`(() => { const g = window.__urzeit.game; g.ui?.closeAll?.(); g.ctrl.spawnAt(${x}, ${z}); g.ctrl.yaw = g.ctrl.camYaw = ${yaw}; g.ctrl.camPitch = ${pitch}; g.ctrl.camDistTarget = ${dist}; g.time = 10.5; document.querySelectorAll('.hint,.msgs').forEach(e => e.style.display='none'); })()`);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(outDir, name + '.png') });
  console.log('Bild', name);
}
console.log('Fehler:', errors.join('\n') || 'keine');
await browser.close();
