// Zeichnet die Bilder für Werwolf als Vektorgrafik (Scherenschnitt vor dem Vollmond) und speichert sie als JPG.
// Aufruf: node tools/werwolf-bilder.mjs [Zielordner] [name ...]
//   ohne Namen: alle Bilder; Zielordner Standard: werwolf/bilder (dann wird auch liste.json geschrieben)
// Braucht Playwright (Chromium) zum Rendern.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- Werkzeuge ---------- */
// Zufall mit Startwert, damit jedes Bild bei jedem Lauf gleich aussieht
function zufall(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Glatte Kurve durch Punkte (Catmull-Rom). Ein Punkt [x, y, 1] ist eine scharfe Ecke (Krallen, Ohren, Spitzen).
function glatt(pts, zu = true, t = 1) {
  const n = pts.length, P = i => pts[zu ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
  for (let i = 0; i < (zu ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6 * t, p1[1] + (p2[1] - p0[1]) / 6 * t];
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6 * t, p2[1] - (p3[1] - p1[1]) / 6 * t];
    d += 'C' + [c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]].map(v => v.toFixed(1)).join(' ');
  }
  return d + (zu ? 'Z' : '');
}
// Spiegelt eine rechte Hälfte (von oben Mitte im Uhrzeigersinn bis unten Mitte) an x = cx
function sym(rechts, cx = 200) {
  const links = rechts.slice(1, -1).reverse().map(p => [2 * cx - p[0], p[1], p[2]]);
  return rechts.concat(links);
}

/* ---------- Gemeinsame Szene ---------- */
const SCHWARZ = '#05060b';
function defs() {
  return `<defs>
  <radialGradient id="sky" cx="50%" cy="32%" r="85%"><stop offset="0" stop-color="#22305a"/><stop offset=".45" stop-color="#0e1530"/><stop offset="1" stop-color="#03040a"/></radialGradient>
  <radialGradient id="mond" cx="44%" cy="38%" r="62%"><stop offset="0" stop-color="#fffbe9"/><stop offset=".7" stop-color="#ece1bd"/><stop offset="1" stop-color="#c2b388"/></radialGradient>
  <radialGradient id="mondschein" r="50%"><stop offset=".45" stop-color="#f3ecd2" stop-opacity=".4"/><stop offset="1" stop-color="#f3ecd2" stop-opacity="0"/></radialGradient>
  <radialGradient id="vign" r="72%"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>
  <filter id="weich" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
  <filter id="sehrweich" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>
  <filter id="leucht" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>`;
}
function himmel(seed, o = {}) {
  const r = zufall(seed);
  let sterne = '';
  for (let i = 0; i < 70; i++) {
    const x = r() * 400, y = r() * (o.sternTief || 330), g = r();
    sterne += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.5 + g * 1.1).toFixed(2)}" fill="#fff" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`;
  }
  const mx = o.mx ?? 200, my = o.my ?? 225, mr = o.mr ?? 128;
  return `<rect width="400" height="600" fill="url(#sky)"/>${sterne}
  <circle cx="${mx}" cy="${my}" r="${mr * 1.9}" fill="url(#mondschein)"/>
  <circle cx="${mx}" cy="${my}" r="${mr}" fill="url(#mond)"/>
  <g fill="#a39672" opacity=".28"><circle cx="${mx - mr * .35}" cy="${my - mr * .22}" r="${mr * .16}"/><circle cx="${mx + mr * .3}" cy="${my - mr * .4}" r="${mr * .09}"/>
  <circle cx="${mx + mr * .22}" cy="${my + mr * .3}" r="${mr * .2}"/><circle cx="${mx - mr * .45}" cy="${my + mr * .38}" r="${mr * .08}"/></g>`;
}
// Dachlinie von Sankt Georgen mit Kirchturm und ein paar erleuchteten Fenstern
function dorf(seed, y0 = 478, o = {}) {
  const r = zufall(seed);
  let d = `M0 600 L0 ${y0 + 20}`, fenster = '', x = 0;
  const kirche = o.kirche ?? 300;
  while (x < 400) {
    if (Math.abs(x - kirche) < 30 && !o.ohneKirche) {
      const b = 34, h = 118;
      d += ` L${x} ${y0 - 8} L${x} ${y0 - h + 40} L${x + b / 2} ${y0 - h - 30} L${x + b} ${y0 - h + 40} L${x + b} ${y0 - 8}`;
      fenster += `<rect x="${x + b / 2 - 3}" y="${y0 - h + 52}" width="6" height="11" rx="3" fill="#f2c46b" opacity=".75"/>`;
      x += b; continue;
    }
    const b = 34 + r() * 30, h = 18 + r() * 34, dach = 16 + r() * 18;
    d += ` L${x.toFixed(1)} ${(y0 - h).toFixed(1)} L${(x + b / 2).toFixed(1)} ${(y0 - h - dach).toFixed(1)} L${(x + b).toFixed(1)} ${(y0 - h).toFixed(1)}`;
    if (r() < 0.5) d += ` L${(x + b * .72).toFixed(1)} ${(y0 - h - dach * .55).toFixed(1)} L${(x + b * .72).toFixed(1)} ${(y0 - h - dach * .9).toFixed(1)} L${(x + b * .8).toFixed(1)} ${(y0 - h - dach * .9).toFixed(1)} L${(x + b * .8).toFixed(1)} ${(y0 - h - dach * .4).toFixed(1)}`;
    if (r() < 0.45) fenster += `<rect x="${(x + b * .3).toFixed(1)}" y="${(y0 - h + 8).toFixed(1)}" width="7" height="8" fill="#f2c46b" opacity="${(0.45 + r() * .4).toFixed(2)}"/>`;
    x += b;
  }
  d += ` L400 ${y0 + 20} L400 600 Z`;
  return `<path d="${d}" fill="#0a0d18"/>${fenster}`;
}
function nebel(y = 500, staerke = 0.35) {
  return `<g filter="url(#sehrweich)" opacity="${staerke}"><ellipse cx="90" cy="${y}" rx="170" ry="38" fill="#aab6d8"/><ellipse cx="320" cy="${y + 22}" rx="190" ry="40" fill="#aab6d8"/><ellipse cx="200" cy="${y + 70}" rx="260" ry="50" fill="#aab6d8"/></g>`;
}
function boden(y = 556) { return `<path d="M0 600 L0 ${y + 8} Q100 ${y - 6} 200 ${y} T400 ${y - 2} L400 600 Z" fill="${SCHWARZ}"/>`; }
function karte(inhalt, seed, o = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">${defs()}${himmel(seed, o)}${o.ohneDorf ? '' : dorf(seed + 7, o.dorfY, o)}${nebel(o.nebelY, o.nebel)}${inhalt}${o.ohneBoden ? '' : boden()}<rect width="400" height="600" fill="url(#vign)"/></svg>`;
}
// Silhouette mit leichtem Mondlicht-Saum. Mehrere Teile werden erst alle umrandet, dann alle gefüllt,
// damit innen keine Linien zu sehen sind, wo sich Teile überlappen.
const figur = (...teile) => {
  const farbe = typeof teile[teile.length - 1] === 'object' ? teile.pop().farbe : SCHWARZ;
  return `<g fill="none" stroke="#d9d2b8" stroke-opacity=".24" stroke-width="3.2" stroke-linejoin="round">${teile.map(d => `<path d="${d}"/>`).join('')}</g>` +
    `<g fill="${farbe}">${teile.map(d => `<path d="${d}"/>`).join('')}</g>`;
};
const glimmen = (cx, cy, r, farbe, staerke = 0.8) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${farbe}" opacity="${staerke}" filter="url(#sehrweich)"/>`;

/* ---------- Rollen ---------- */
function werwolfKoerper() {
  return glatt(sym([
    [200, 170], [214, 170], [222, 166], [246, 110, 1], [251, 176], [257, 190], [264, 200, 1], [255, 205], [264, 216, 1], [251, 220], [247, 234],
    [264, 241], [279, 237, 1], [286, 247], [303, 243, 1], [307, 254], [324, 258, 1], [325, 272], [333, 290], [337, 322], [339, 358], [349, 370, 1], [340, 378], [341, 400], [346, 430],
    [352, 446], [363, 480, 1], [350, 462], [349, 489, 1], [339, 464], [333, 491, 1], [327, 463], [318, 481, 1], [316, 452],
    [318, 420], [314, 372], [306, 332], [296, 318], [292, 350], [286, 392], [282, 420], [291, 442],
    [301, 470], [305, 500], [296, 522], [301, 548], [318, 558], [329, 566, 1], [300, 566], [282, 564],
    [272, 540], [270, 510], [258, 480], [240, 462], [200, 456]
  ]));
}
const augen = (farbe, y = 197) => `<g filter="url(#leucht)"><ellipse cx="185" cy="${y}" rx="8" ry="3.6" fill="${farbe}" transform="rotate(14 185 ${y})"/><ellipse cx="215" cy="${y}" rx="8" ry="3.6" fill="${farbe}" transform="rotate(-14 215 ${y})"/></g>`;

const BILDER = {
  werwolf: () => karte(figur(werwolfKoerper()) + augen('#ffd24a'), 11),

  hexe: () => {
    const koerper = glatt(sym([
      [200, 252], [214, 256], [236, 266], [258, 282], [272, 304], [281, 346], [287, 396], [292, 446], [300, 500], [306, 556], [262, 562], [200, 564]
    ]));
    const hut = 'M114 240 C150 224 250 222 286 238 C262 252 138 254 114 240 Z M166 232 L183 176 L195 146 Q212 112 248 102 Q226 126 220 152 L232 232 Z';
    const haare = glatt([[170, 238], [160, 272], [156, 310], [150, 340, 1], [170, 318], [178, 278], [186, 246]]) + glatt([[230, 238], [240, 272], [244, 310], [252, 342, 1], [230, 318], [222, 278], [214, 246]]);
    const arme = glatt([[262, 300], [284, 352], [276, 400], [262, 426], [248, 432], [244, 420], [256, 402], [262, 360], [248, 322]]) +
      glatt([[138, 300], [116, 352], [124, 400], [138, 426], [152, 432], [156, 420], [144, 402], [138, 360], [152, 322]]);
    const kessel = 'M112 436 Q200 460 288 436 Q306 470 286 512 Q262 544 200 548 Q138 544 114 512 Q94 470 112 436 Z M134 536 L126 556 L142 556 L148 540 Z M266 536 L274 556 L258 556 L252 540 Z';
    const flasche = (x, farbe) => `<path d="M${x - 5} 520 L${x - 5} 532 Q${x - 18} 540 ${x - 18} 552 Q${x - 18} 566 ${x} 566 Q${x + 18} 566 ${x + 18} 552 Q${x + 18} 540 ${x + 5} 532 L${x + 5} 520 Z" fill="${SCHWARZ}"/>` +
      `<ellipse cx="${x}" cy="553" rx="13" ry="9" fill="${farbe}" filter="url(#leucht)"/>` + glimmen(x, 550, 26, farbe, .55);
    const dampf = [0, 1, 2].map(i => `<path d="M${170 + i * 30} 440 q-14 -30 4 -58 q16 -26 -2 -60" fill="none" stroke="#7dff9a" stroke-width="${6 - i}" opacity=".35" filter="url(#weich)"/>`).join('');
    return karte(glimmen(200, 430, 135, '#3dff7a', .55) + figur(koerper, haare, arme, hut) +
      glimmen(200, 428, 46, '#3dff7a', .35) + dampf + figur(kessel) +
      `<ellipse cx="200" cy="440" rx="80" ry="11" fill="#6dff94" filter="url(#leucht)"/>` +
      `<g fill="#c8ffd6" opacity=".85"><circle cx="176" cy="436" r="4"/><circle cx="214" cy="432" r="3"/><circle cx="236" cy="438" r="2.5"/></g>` +
      flasche(70, '#4dff88') + flasche(330, '#ff3b4f'), 23);
  },

  seherin: () => {
    const umhang = glatt(sym([
      [200, 168], [216, 172], [232, 186], [242, 210], [246, 240], [252, 262], [276, 280], [292, 312], [300, 380], [308, 460], [318, 530], [324, 558], [262, 562], [200, 564]
    ]));
    const haende = 'M164 392 Q200 428 236 392 Q240 404 230 414 Q200 436 170 414 Q160 404 164 392 Z';
    return karte(glimmen(200, 372, 150, '#59b8ff', .5) + figur(umhang) +
      `<ellipse cx="200" cy="230" rx="30" ry="40" fill="#0b1630"/>` +
      `<g filter="url(#leucht)"><ellipse cx="190" cy="228" rx="5" ry="2.4" fill="#bfe6ff"/><ellipse cx="210" cy="228" rx="5" ry="2.4" fill="#bfe6ff"/></g>` +
      glimmen(200, 372, 58, '#59b8ff', .45) +
      `<circle cx="200" cy="372" r="34" fill="url(#kugel)" filter="url(#leucht)"/>` +
      `<radialGradient id="kugel" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#f2fbff"/><stop offset=".5" stop-color="#7cc8ff"/><stop offset="1" stop-color="#1d5fb0"/></radialGradient>` +
      figur(haende), 37);
  }
};

/* ---------- Rendern ---------- */
const args = process.argv.slice(2);
const ziel = path.resolve(args[0] || path.join(ROOT, 'werwolf', 'bilder'));
const namen = args.length > 1 ? args.slice(1) : Object.keys(BILDER);
fs.mkdirSync(ziel, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 600 }, deviceScaleFactor: 2 });
for (const n of namen) {
  if (!BILDER[n]) { console.log('unbekannt:', n); continue; }
  const svg = BILDER[n]();
  await page.setContent('<html><body style="margin:0;background:#000">' + svg + '</body></html>');
  await page.screenshot({ path: path.join(ziel, n + '.jpg'), type: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: 400, height: 600 } });
  console.log('  ' + n + '.jpg');
}
await browser.close();
if (ziel === path.join(ROOT, 'werwolf', 'bilder')) {
  const liste = fs.readdirSync(ziel).filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)).sort();
  fs.writeFileSync(path.join(ziel, 'liste.json'), JSON.stringify({ v: Date.now().toString(36), dateien: liste }, null, 1) + '\n');
  console.log(liste.length + ' Bilder in werwolf/bilder/liste.json');
}
