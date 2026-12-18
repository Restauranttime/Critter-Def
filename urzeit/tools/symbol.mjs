// Erzeugt das App-Symbol (Dino-Fußspur im Messing auf Leder, dahinter der leuchtende Zeitriss) in 180/192/512 px.
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
 <radialGradient id="bg" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#5a3d22"/><stop offset=".6" stop-color="#2a1b0f"/><stop offset="1" stop-color="#140d07"/></radialGradient>
 <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd79a" stop-opacity=".95"/><stop offset=".35" stop-color="#ff9a3a" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a20" stop-opacity="0"/></radialGradient>
 <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6e2a2"/><stop offset=".5" stop-color="#d2a650"/><stop offset="1" stop-color="#8a6326"/></linearGradient>
 <filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/></filter>
 <filter id="sh"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity=".6"/></filter>
</defs>
<rect width="512" height="512" fill="url(#bg)"/>
<rect width="512" height="512" filter="url(#n)"/>
<ellipse cx="256" cy="260" rx="190" ry="210" fill="url(#glow)" opacity=".8"/>
<path d="M256 70 C 262 150 236 190 258 250 C 278 310 246 360 256 442" stroke="#fff3d2" stroke-width="5" fill="none" opacity=".75" stroke-linecap="round"/>
<g filter="url(#sh)" fill="url(#brass)" stroke="#4a300e" stroke-width="5" stroke-linejoin="round">
 <path d="M224 300 C 220 220 234 150 256 96 C 278 150 292 220 288 300 Z"/>
 <path d="M212 322 C 180 270 154 214 120 150 C 166 168 210 218 250 292 Z"/>
 <path d="M300 322 C 332 270 358 214 392 150 C 346 168 302 218 262 292 Z"/>
 <path d="M200 314 C 200 280 232 264 256 264 C 280 264 312 280 312 314 C 312 360 284 400 256 410 C 228 400 200 360 200 314 Z"/>
</g>
<rect x="18" y="18" width="476" height="476" rx="70" fill="none" stroke="#c8a14a" stroke-opacity=".35" stroke-width="4" stroke-dasharray="14 10"/>
</svg>`;
const browser = await pw.chromium.launch();
for (const s of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: s, height: s } });
  await page.setContent(`<html><body style="margin:0;background:#140d07">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
  await page.screenshot({ path: path.resolve(`../urzeit-icon-${s}.png`) });
  await page.close();
}
await browser.close();
console.log('ok');
