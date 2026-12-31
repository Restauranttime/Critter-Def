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
// Der heulende Wolf aus dem Spiel (Startseite), damit Rückseite und Hintergrund dazu passen
const WOLF = fs.readFileSync(path.join(ROOT, 'werwolf.html'), 'utf8').match(/const WOLF_PFAD = '([^']*)'/)[1];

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
const spiegel = (d, cx = 200) => `<g transform="translate(${2 * cx} 0) scale(-1 1)"><path d="${d}"/></g>`;

/* ---------- Gemeinsame Szene ---------- */
const SCHWARZ = '#05060b';
function defs() {
  return `<defs>
  <radialGradient id="sky" cx="50%" cy="32%" r="85%"><stop offset="0" stop-color="#22305a"/><stop offset=".45" stop-color="#0e1530"/><stop offset="1" stop-color="#03040a"/></radialGradient>
  <radialGradient id="skyrot" cx="50%" cy="32%" r="85%"><stop offset="0" stop-color="#4a1720"/><stop offset=".45" stop-color="#1c0a12"/><stop offset="1" stop-color="#050206"/></radialGradient>
  <linearGradient id="skytag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4259"/><stop offset=".55" stop-color="#7b7f8f"/><stop offset=".8" stop-color="#c7a98e"/><stop offset="1" stop-color="#e0c3a1"/></linearGradient>
  <radialGradient id="mond" cx="44%" cy="38%" r="62%"><stop offset="0" stop-color="#fffbe9"/><stop offset=".7" stop-color="#ece1bd"/><stop offset="1" stop-color="#c2b388"/></radialGradient>
  <radialGradient id="mondrot" cx="44%" cy="38%" r="62%"><stop offset="0" stop-color="#ffb199"/><stop offset=".6" stop-color="#d0473a"/><stop offset="1" stop-color="#6e1518"/></radialGradient>
  <radialGradient id="mondschein" r="50%"><stop offset=".45" stop-color="#f3ecd2" stop-opacity=".4"/><stop offset="1" stop-color="#f3ecd2" stop-opacity="0"/></radialGradient>
  <radialGradient id="mondscheinrot" r="50%"><stop offset=".4" stop-color="#ff5a46" stop-opacity=".4"/><stop offset="1" stop-color="#ff5a46" stop-opacity="0"/></radialGradient>
  <radialGradient id="vign" r="72%"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>
  <radialGradient id="kugel" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#f2fbff"/><stop offset=".5" stop-color="#7cc8ff"/><stop offset="1" stop-color="#1d5fb0"/></radialGradient>
  <linearGradient id="weissfell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".6" stop-color="#c9d2e0"/><stop offset="1" stop-color="#7d889e"/></linearGradient>
  <linearGradient id="rost" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4793f"/><stop offset=".5" stop-color="#8a4421"/><stop offset="1" stop-color="#5a2a14"/></linearGradient>
  <linearGradient id="bart" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9e4d6"/><stop offset="1" stop-color="#9f9a8c"/></linearGradient>
  <linearGradient id="feuer" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff6a1a"/><stop offset=".6" stop-color="#ffb23e"/><stop offset="1" stop-color="#fff1b0"/></linearGradient>
  <filter id="weich" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
  <filter id="sehrweich" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>
  <filter id="leucht" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>`;
}
function sterne(seed, W, tief, n = 70) {
  const r = zufall(seed); let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * tief).toFixed(1)}" r="${(0.5 + r() * 1.1).toFixed(2)}" fill="#fff" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`;
  return s;
}
function mond(mx, my, mr, rot) {
  return `<circle cx="${mx}" cy="${my}" r="${mr * 1.9}" fill="url(#${rot ? 'mondscheinrot' : 'mondschein'})"/><circle cx="${mx}" cy="${my}" r="${mr}" fill="url(#${rot ? 'mondrot' : 'mond'})"/>
  <g fill="${rot ? '#5a1416' : '#a39672'}" opacity=".28"><circle cx="${mx - mr * .35}" cy="${my - mr * .22}" r="${mr * .16}"/><circle cx="${mx + mr * .3}" cy="${my - mr * .4}" r="${mr * .09}"/>
  <circle cx="${mx + mr * .22}" cy="${my + mr * .3}" r="${mr * .2}"/><circle cx="${mx - mr * .45}" cy="${my + mr * .38}" r="${mr * .08}"/></g>`;
}
// Dachlinie von Sankt Georgen mit Kirchturm und ein paar erleuchteten Fenstern
function dorf(seed, y0 = 478, o = {}) {
  const r = zufall(seed), W = o.W || 400, k = o.k || 1, farbe = o.farbe || '#0a0d18', licht = o.licht ?? 0.45;
  let d = `M0 ${o.H || 600} L0 ${y0 + 20}`, fenster = '', x = 0;
  const kirche = o.kirche ?? W * 0.75;
  let kircheDa = false;
  while (x < W) {
    if (!kircheDa && x >= kirche - 30 * k && !o.ohneKirche) {
      kircheDa = true;
      const b = 34 * k, h = 118 * k;
      d += ` L${x} ${y0 - 8} L${x} ${y0 - h + 40 * k} L${x + b / 2} ${y0 - h - 30 * k} L${x + b} ${y0 - h + 40 * k} L${x + b} ${y0 - 8}`;
      if (licht) fenster += `<rect x="${x + b / 2 - 3 * k}" y="${y0 - h + 52 * k}" width="${6 * k}" height="${11 * k}" rx="${3 * k}" fill="#f2c46b" opacity=".75"/>`;
      x += b; continue;
    }
    const b = (34 + r() * 30) * k, h = (18 + r() * 34) * k, dach = (16 + r() * 18) * k;
    d += ` L${x.toFixed(1)} ${(y0 - h).toFixed(1)} L${(x + b / 2).toFixed(1)} ${(y0 - h - dach).toFixed(1)} L${(x + b).toFixed(1)} ${(y0 - h).toFixed(1)}`;
    if (r() < 0.5) d += ` L${(x + b * .72).toFixed(1)} ${(y0 - h - dach * .55).toFixed(1)} L${(x + b * .72).toFixed(1)} ${(y0 - h - dach * .9).toFixed(1)} L${(x + b * .8).toFixed(1)} ${(y0 - h - dach * .9).toFixed(1)} L${(x + b * .8).toFixed(1)} ${(y0 - h - dach * .4).toFixed(1)}`;
    if (r() < licht) fenster += `<rect x="${(x + b * .3).toFixed(1)}" y="${(y0 - h + 8 * k).toFixed(1)}" width="${7 * k}" height="${8 * k}" fill="#f2c46b" opacity="${(0.45 + r() * .4).toFixed(2)}"/>`;
    x += b;
  }
  d += ` L${W} ${y0 + 20} L${W} ${o.H || 600} Z`;
  return `<path d="${d}" fill="${farbe}"/>${fenster}`;
}
function nebel(y = 500, staerke = 0.35, farbe = '#aab6d8', W = 400) {
  const f = W / 400;
  return `<g filter="url(#sehrweich)" opacity="${staerke}"><ellipse cx="${90 * f}" cy="${y}" rx="${170 * f}" ry="38" fill="${farbe}"/><ellipse cx="${320 * f}" cy="${y + 22}" rx="${190 * f}" ry="40" fill="${farbe}"/><ellipse cx="${200 * f}" cy="${y + 70}" rx="${260 * f}" ry="50" fill="${farbe}"/></g>`;
}
function boden(y = 556, W = 400) { return `<path d="M0 600 L0 ${y + 8} Q${W / 4} ${y - 6} ${W / 2} ${y} T${W} ${y - 2} L${W} 600 Z" fill="${SCHWARZ}"/>`; }
function karte(inhalt, seed, o = {}) {
  const rot = !!o.rot;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">${defs()}<rect width="400" height="600" fill="url(#${rot ? 'skyrot' : 'sky'})"/>${sterne(seed, 400, 330)}` +
    (o.ohneMond ? '' : mond(o.mx ?? 200, o.my ?? 225, o.mr ?? 128, rot)) + (o.hinter || '') +
    (o.ohneDorf ? '' : dorf(seed + 7, o.dorfY, o)) + nebel(o.nebelY, o.nebel, rot ? '#c05050' : '#aab6d8') + inhalt + (o.ohneBoden ? '' : boden()) +
    `<rect width="400" height="600" fill="url(#vign)"/></svg>`;
}
// Silhouette mit leichtem Mondlicht-Saum. Mehrere Teile werden erst alle umrandet, dann alle gefüllt,
// damit innen keine Linien zu sehen sind, wo sich Teile überlappen.
const figur = (...teile) => {
  const farbe = typeof teile[teile.length - 1] === 'object' ? teile.pop().farbe : SCHWARZ;
  return `<g fill="none" stroke="#d9d2b8" stroke-opacity=".24" stroke-width="3.2" stroke-linejoin="round">${teile.map(d => `<path d="${d}"/>`).join('')}</g>` +
    `<g fill="${farbe}">${teile.map(d => `<path d="${d}"/>`).join('')}</g>`;
};
const glimmen = (cx, cy, r, farbe, staerke = 0.8) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${farbe}" opacity="${staerke}" filter="url(#sehrweich)"/>`;
const augen = (farbe, y = 197, x1 = 185, x2 = 215, farbe2) => `<g filter="url(#leucht)"><ellipse cx="${x1}" cy="${y}" rx="8" ry="3.6" fill="${farbe}" transform="rotate(14 ${x1} ${y})"/><ellipse cx="${x2}" cy="${y}" rx="8" ry="3.6" fill="${farbe2 || farbe}" transform="rotate(-14 ${x2} ${y})"/></g>`;
// Ein einfacher Kopf mit Hals, Schultern, hängenden Armen und Beinen (rechte Hälfte, wird gespiegelt)
function mensch(o = {}) {
  const k = o.kopf ?? 228, s = o.schulter ?? 0;
  return glatt(sym([
    [200, k - 24], [213, k - 21], [221, k - 9], [222, k + 6], [216, k + 19], [208, k + 27], [212, k + 34],
    [236 + s, k + 40], [256 + s, k + 52], [266 + s, k + 74], [270 + s, k + 122], [273 + s, k + 172], [270 + s, k + 196], [258 + s, k + 196], [255 + s, k + 148], [252 + s, k + 102],
    [250, k + 152], [252, k + 212], [256, k + 272], [258, 548], [270, 560], [232, 562], [226, 512], [220, k + 242], [200, k + 234]
  ]));
}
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
function ellipse(cx, cy, rx, ry, grad, spiegeln) {
  const a = grad * Math.PI / 180, pts = [];
  for (let i = 0; i < 16; i++) {
    const t = i / 16 * Math.PI * 2, x = rx * Math.cos(t), y = ry * Math.sin(t);
    const px = cx + x * Math.cos(a) - y * Math.sin(a), py = cy + x * Math.sin(a) + y * Math.cos(a);
    pts.push([spiegeln ? 400 - px : px, py]);
  }
  return glatt(pts);
}
// Federflügel: längliche, abgerundete Federn fächerförmig von der Schulter aus
function fluegel(ax, ay, spiegeln) {
  const f = [];
  for (let i = 0; i < 8; i++) {
    const grad = -72 + i * 11, l = 74 + i * 8, a = grad * Math.PI / 180;
    f.push(ellipse(ax + Math.cos(a) * l * .55, ay + Math.sin(a) * l * .55, l / 2, 10 + i * .7, grad, spiegeln));
  }
  f.push(ellipse(ax + 24, ay - 14, 34, 20, -34, spiegeln), ellipse(ax + 30, ay + 4, 30, 15, -8, spiegeln));
  return f;
}
const herz = (x, y, g) => `M${x} ${y + g * .9} C${x - g * 1.4} ${y} ${x - g * .9} ${y - g * .9} ${x} ${y - g * .25} C${x + g * .9} ${y - g * .9} ${x + g * 1.4} ${y} ${x} ${y + g * .9} Z`;

/* ---------- Rollenkarten ---------- */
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
      `<circle cx="200" cy="372" r="34" fill="url(#kugel)" filter="url(#leucht)"/>` + figur(haende), 37);
  },

  dorfbewohner: () => {
    const hut = 'M148 214 Q200 200 252 214 Q200 226 148 214 Z M172 212 Q173 182 200 179 Q227 182 228 212 Z';
    const gabel = 'M277 566 L277 176 L283 176 L283 566 Z M260 178 L262 118 L266 118 L266 170 L278 170 L278 106 L282 106 L282 170 L294 170 L294 118 L298 118 L300 178 Z';
    const laterne = 'M124 432 L148 432 L152 442 L148 474 L124 474 L120 442 Z M128 424 L144 424 L148 432 L124 432 Z';
    return karte(glimmen(136, 452, 70, '#ffb347', .6) + figur(mensch(), hut, gabel, laterne) +
      `<path d="M128 424 Q136 404 144 424" fill="none" stroke="${SCHWARZ}" stroke-width="3"/>` +
      `<rect x="125" y="442" width="22" height="26" rx="2" fill="#ffcf6b" filter="url(#leucht)"/>`, 51);
  },

  jaeger: () => {
    const koerper = glatt(sym([
      [200, 204], [213, 207], [221, 219], [222, 234], [216, 247], [208, 255], [212, 262],
      [240, 266], [262, 280], [270, 304], [276, 360], [278, 410], [272, 428], [262, 424], [260, 370], [256, 332],
      [262, 400], [276, 470], [290, 540], [294, 558], [214, 560], [206, 524], [200, 520]
    ]));
    const hut = 'M156 216 Q200 204 244 216 Q200 228 156 216 Z M174 214 Q172 186 186 178 Q200 186 214 178 Q228 186 226 214 Z';
    const flinte = 'M300 150 L306 153 L240 300 L170 446 L178 452 L150 506 L118 492 L142 446 L160 438 L232 296 Z';
    return karte(figur(koerper, hut, flinte) +
      `<path d="M220 196 Q250 168 264 136 Q248 176 228 202 Z" fill="#b3313a"/>` +
      `<path d="M304 146 q8 -16 -2 -30 q-8 -14 4 -28" fill="none" stroke="#c8ccd8" stroke-width="3" opacity=".35" filter="url(#weich)"/>`, 63);
  },

  amor: () => {
    const koerper = glatt(sym([
      [200, 232], [216, 236], [226, 252], [224, 270], [214, 282], [208, 290], [222, 298], [238, 312], [242, 352], [236, 392], [242, 412], [240, 452], [232, 482],
      [240, 494], [214, 498], [210, 462], [200, 444]
    ]));
    const bogen = 'M262 296 Q318 366 262 444';
    return karte(glimmen(330, 368, 70, '#ff3b5c', .5) + figur(...fluegel(224, 312), ...fluegel(224, 312, true), koerper) +
      `<path d="${bogen}" fill="none" stroke="${SCHWARZ}" stroke-width="7" stroke-linecap="round"/><line x1="262" y1="296" x2="262" y2="444" stroke="#d9d2b8" stroke-opacity=".5" stroke-width="1.2"/>` +
      `<line x1="196" y1="368" x2="322" y2="368" stroke="${SCHWARZ}" stroke-width="4"/><path d="M196 368 l-12 -8 l4 8 l-4 8 Z" fill="${SCHWARZ}"/>` +
      `<path d="${herz(332, 368, 14)}" fill="#ff4d6d" filter="url(#leucht)"/>`, 71, { dorfY: 500 });
  },

  beschuetzer: () => {
    const koerper = glatt(sym([
      [200, 196], [216, 200], [230, 214], [236, 236], [233, 256], [248, 266], [270, 280], [280, 306], [282, 360], [280, 410], [272, 428], [262, 424], [262, 370], [258, 334],
      [264, 400], [276, 470], [288, 540], [292, 558], [200, 562]
    ]));
    const schild = `<circle cx="138" cy="384" r="64" fill="${SCHWARZ}" stroke="#2c3247" stroke-width="6"/><circle cx="138" cy="384" r="48" fill="none" stroke="#1a1f30" stroke-width="3"/>` +
      `<path d="M138 324 L138 444 M78 384 L198 384" stroke="#1a1f30" stroke-width="5"/><circle cx="138" cy="384" r="12" fill="#2c3247"/>`;
    const fackel = 'M262 426 L270 426 L286 250 L278 250 Z M272 244 L292 244 L290 256 L274 256 Z';
    return karte(glimmen(284, 226, 100, '#ff9a3c', .6) + figur(koerper, fackel) + schild +
      `<path d="M282 246 Q262 222 276 196 Q278 214 286 210 Q284 186 298 168 Q296 196 306 212 Q312 232 296 246 Z" fill="url(#feuer)" filter="url(#leucht)"/>`, 83);
  },

  maedchen: () => {
    const kopf = glatt([[200, 302], [218, 306], [228, 322], [226, 342], [214, 356], [200, 360], [186, 356], [174, 342], [172, 322], [182, 306]]);
    const zoepfe = glatt([[172, 326], [156, 330], [146, 352], [150, 378, 1], [164, 360], [174, 344]]) + glatt([[228, 326], [244, 330], [254, 352], [250, 378, 1], [236, 360], [226, 344]]);
    const koerper = glatt(sym([
      [200, 356], [212, 358], [226, 368], [252, 386], [256, 372], [238, 340], [222, 322], [214, 330], [226, 352], [240, 380], [232, 394],
      [240, 432], [252, 490], [264, 546], [238, 552], [226, 562], [208, 562], [200, 552]
    ]));
    const woelfe = (x, y) => `<g filter="url(#leucht)"><ellipse cx="${x}" cy="${y}" rx="5" ry="2.2" fill="#ffd24a" transform="rotate(12 ${x} ${y})"/><ellipse cx="${x + 16}" cy="${y}" rx="5" ry="2.2" fill="#ffd24a" transform="rotate(-12 ${x + 16} ${y})"/></g>`;
    return karte(figur(kopf, zoepfe, koerper) +
      `<path d="M150 330 l-8 -8 l2 12 Z M250 330 l8 -8 l-2 12 Z" fill="#7a2638"/>` +
      `<g fill="#f4f1e6" filter="url(#leucht)"><ellipse cx="192" cy="330" rx="3" ry="2"/><ellipse cx="208" cy="330" rx="3" ry="2"/></g>` +
      woelfe(54, 478) + woelfe(326, 494), 97, { mr: 120, my: 250 });
  },

  fuchs: () => {
    const fuchs = glatt([
      [96, 304, 1], [116, 294], [140, 286], [160, 272], [168, 262], [172, 210, 1], [188, 254], [196, 250], [204, 214, 1], [214, 258], [222, 278], [230, 306], [242, 346],
      [260, 396], [278, 446], [290, 494], [296, 516], [322, 514], [350, 498], [374, 470], [388, 440], [396, 408, 1], [402, 446], [396, 490], [378, 528], [346, 556], [298, 568],
      [262, 566], [244, 560], [234, 540], [226, 520], [218, 528], [214, 560], [200, 566], [180, 566, 1], [188, 556], [194, 544], [196, 480], [194, 430],
      [184, 390], [172, 356], [158, 330], [140, 316], [122, 310], [106, 308]
    ]);
    return karte(figur(fuchs) + `<path d="M396 408 Q403 432 400 450 Q392 436 386 434 Q392 422 396 408 Z" fill="#e8e0c8"/>` +
      `<ellipse cx="150" cy="284" rx="7" ry="3.4" fill="#ffa53a" filter="url(#leucht)" transform="rotate(-12 150 284)"/>`, 109);
  },

  aeltester: () => {
    const robe = glatt(sym([[200, 196], [216, 200], [230, 214], [236, 236], [234, 258], [250, 270], [268, 290], [276, 330], [280, 380], [284, 440], [290, 500], [296, 556], [200, 560]]));
    const arm = 'M262 330 Q286 380 278 424 L266 432 Q262 384 250 346 Z';
    const stock = 'M272 566 L278 566 L284 306 Q284 286 300 284 Q314 286 312 300 L306 300 Q306 292 298 292 Q290 294 290 306 L284 566 Z';
    return karte(figur(robe, arm, stock) +
      `<ellipse cx="200" cy="236" rx="22" ry="26" fill="#121829"/>` +
      `<path d="M182 244 Q200 256 218 244 Q220 290 206 340 L200 356 L194 340 Q180 290 182 244 Z" fill="url(#bart)"/>` +
      `<path d="M186 236 Q192 232 198 236 M202 236 Q208 232 214 236" stroke="#e9e4d6" stroke-width="2.4" fill="none" opacity=".8"/>`, 127);
  },

  dorfdepp: () => {
    const kappe = 'M174 222 Q200 210 226 222 Q250 206 262 230 L276 248 Q254 226 238 232 Q220 200 210 168 L206 138 Q196 176 190 200 Q172 214 160 236 L134 252 Q148 222 174 222 Z';
    const arm = 'M256 290 L268 284 Q290 260 286 236 L276 236 Q276 260 258 276 Z';
    return karte(`<g transform="rotate(-4 200 560)">` + figur(mensch(), kappe, arm) +
      `<g fill="#f2c46b" filter="url(#leucht)"><circle cx="206" cy="136" r="6"/><circle cx="134" cy="252" r="6"/><circle cx="276" cy="248" r="6"/></g>` +
      `<path d="M188 236 Q200 250 214 236 Q200 244 188 236 Z" fill="#f4f1e6"/><g fill="#f4f1e6"><circle cx="192" cy="222" r="2.4"/><circle cx="210" cy="224" r="2.4"/></g>` +
      `<path d="M281 236 Q266 226 270 210 Q276 196 290 202 Q304 210 298 226 Q294 238 281 236 Z" fill="#e6dcc6"/><path d="M282 202 Q276 184 284 176 M286 202 Q292 182 302 180 M284 200 Q286 186 292 172" stroke="#3a7a44" stroke-width="3" fill="none"/>` +
      `</g>`, 139);
  },

  ritter: () => {
    const koerper = glatt(sym([[200, 180], [222, 181], [230, 190, 1], [231, 246, 1], [222, 258], [244, 264], [270, 272], [288, 290], [292, 316], [282, 330], [286, 380], [290, 440], [296, 500], [302, 556], [200, 560]]));
    return karte(figur(koerper) +
      `<rect x="174" y="214" width="52" height="5" rx="2" fill="#39415a"/><rect x="198" y="219" width="4" height="22" fill="#262c40"/>` +
      `<rect x="156" y="416" width="88" height="10" rx="4" fill="#2b3142"/><circle cx="200" cy="404" r="9" fill="#2b3142"/>` +
      `<path d="M192 426 L208 426 L207 532 L200 552 L193 532 Z" fill="url(#rost)"/>` +
      `<g fill="#3a1d10" opacity=".7"><circle cx="198" cy="452" r="2.5"/><circle cx="203" cy="478" r="2"/><circle cx="197" cy="505" r="3"/></g>` +
      `<path d="M208 470 l-5 3 l5 3 Z M192 494 l5 3 l-5 3 Z" fill="#05060b"/>`, 151);
  },

  weisser: () => karte(figur(werwolfKoerper(), { farbe: 'url(#weissfell)' }) + augen('#6fd0ff'), 163, { mx: 316, my: 120, mr: 52 }),

  urwolf: () => {
    const k = `<g transform="translate(200 560) scale(1.08) translate(-200 -560)">` + figur(werwolfKoerper()) + augen('#ff3030') +
      `<g stroke="#ff3a3a" stroke-width="3" stroke-linecap="round" filter="url(#leucht)" opacity=".9"><path d="M180 300 L196 344"/><path d="M196 296 L210 342"/><path d="M212 298 L224 338"/></g></g>`;
    return karte(glimmen(200, 360, 160, '#ff2a2a', .25) + k, 177, { rot: true, nebel: .45 });
  },

  boeser: () => {
    const kopf = glatt(sym([
      [200, 150], [222, 152], [240, 140], [278, 58, 1], [300, 172], [318, 200], [338, 236, 1], [322, 246], [342, 282, 1], [320, 292], [334, 332, 1], [306, 334],
      [292, 372], [270, 420], [242, 466], [214, 498], [200, 504]
    ]));
    const maul = 'M138 362 Q200 342 262 362 Q254 444 200 474 Q146 444 138 362 Z';
    let zaehne = '';
    for (let i = 0; i < 7; i++) { const x = 150 + i * 16.7, l = (i === 0 || i === 6) ? 30 : 14; zaehne += `M${x - 6} ${358 - Math.abs(3 - i) * 1.5} L${x + 6} ${358 - Math.abs(3 - i) * 1.5} L${x} ${358 + l} Z`; }
    for (let i = 0; i < 5; i++) { const x = 166 + i * 17, l = (i === 0 || i === 4) ? 26 : 12; zaehne += `M${x - 6} ${446 + Math.abs(2 - i) * -6} L${x + 6} ${446 + Math.abs(2 - i) * -6} L${x} ${446 - l + Math.abs(2 - i) * -6} Z`; }
    return karte(figur(kopf) + `<path d="${maul}" fill="#2a0508"/><path d="M170 420 Q200 446 230 420 Q214 462 200 464 Q186 462 170 420 Z" fill="#7a1622"/>` +
      `<path d="${zaehne}" fill="#efe9dc"/>` + `<ellipse cx="200" cy="312" rx="20" ry="12" fill="#12151f"/>` +
      augen('#ff5a1f', 250, 156, 244) + `<path d="M188 474 q-2 20 2 34" stroke="#cfd6e6" stroke-width="2" opacity=".5" fill="none"/>`, 189, { mr: 150, my: 230 });
  },

  wolfshund: () => {
    const hund = glatt([
      [104, 296, 1], [116, 282], [140, 274], [160, 268], [172, 256], [178, 244], [184, 206, 1], [198, 240], [206, 238], [216, 212, 1], [222, 248], [230, 268],
      [240, 298], [252, 338], [270, 386], [288, 434], [300, 482], [306, 522], [302, 548], [320, 556], [350, 556], [370, 544, 1], [356, 566], [302, 568],
      [266, 566], [248, 558], [238, 536], [230, 520], [224, 528], [220, 560], [206, 566], [182, 566, 1], [188, 556], [196, 546], [200, 480], [198, 430],
      [190, 392], [178, 358], [164, 334], [148, 318], [130, 306], [114, 302]
    ]);
    return karte(glimmen(40, 470, 120, '#ffb347', .45) + glimmen(360, 470, 120, '#5aa8ff', .35) + figur(hund) +
      `<path d="M164 322 Q200 318 238 296 L242 306 Q204 330 166 334 Z" fill="#7a2e1e"/><circle cx="176" cy="342" r="6" fill="#f2c46b" filter="url(#leucht)"/>` +
      `<ellipse cx="158" cy="268" rx="6.5" ry="3.2" fill="#ffc83a" filter="url(#leucht)" transform="rotate(-10 158 268)"/>`, 201);
  },

  saeufer: () => {
    const hut = 'M152 210 Q196 190 244 196 Q202 218 152 210 Z M174 206 Q172 178 196 172 Q220 172 226 200 Z';
    const arm = 'M254 288 L266 278 Q292 258 290 232 L278 232 Q280 254 258 272 Z';
    const flasche = 'M276 238 L276 214 Q276 206 282 204 L282 186 L290 186 L290 204 Q296 206 296 214 L296 238 Z';
    return karte(glimmen(286, 222, 60, '#e8a33c', .45) + `<g transform="rotate(-13 200 560)">` + figur(mensch(), hut, arm, flasche) +
      `<path d="M279 236 L279 220 Q286 214 293 220 L293 236 Z" fill="#e8a33c" opacity=".85" filter="url(#leucht)"/>` + `</g>` +
      `<g fill="none" stroke="#f3ecd2" stroke-width="2" opacity=".85"><circle cx="300" cy="150" r="7"/><circle cx="318" cy="128" r="5"/><circle cx="330" cy="110" r="3.6"/></g>`, 221);
  },

  wirtin: () => {
    const kopf = ellipse(200, 228, 22, 25, 0) + ellipse(200, 198, 13, 12, 0);
    const kleid = glatt(sym([[200, 250], [214, 254], [236, 266], [254, 282], [260, 304], [252, 332], [248, 372], [272, 422], [292, 482], [304, 540], [308, 558], [200, 562]]));
    const armR = 'M250 286 Q284 282 300 254 L310 262 Q298 298 256 308 Z', armL = 'M150 286 Q116 282 100 254 L90 262 Q102 298 144 308 Z';
    const krug = x => `<path d="M${x - 16} 214 L${x + 16} 214 L${x + 14} 252 L${x - 14} 252 Z" fill="#c98a2e" filter="url(#leucht)"/>` +
      `<path d="M${x + 15} 222 Q${x + 28} 224 ${x + 27} 236 Q${x + 26} 246 ${x + 14} 246" fill="none" stroke="#c98a2e" stroke-width="4"/>` +
      `<ellipse cx="${x}" cy="212" rx="19" ry="7" fill="#f4efe2"/><circle cx="${x - 8}" cy="207" r="5" fill="#f4efe2"/><circle cx="${x + 6}" cy="206" r="6" fill="#f4efe2"/>`;
    return karte(glimmen(60, 420, 110, '#ffb347', .4) + glimmen(200, 230, 120, '#ffb347', .25) + figur(kleid, kopf, armR, armL) +
      `<path d="M178 330 L222 330 L232 460 L168 460 Z" fill="#1a1d29"/>` + krug(306) + krug(94), 233);
  },

  pfarrer: () => {
    const koerper = glatt(sym([[200, 204], [213, 207], [221, 219], [222, 234], [216, 247], [208, 255], [212, 262], [238, 268], [256, 280], [264, 300], [268, 350], [272, 420], [278, 500], [282, 556], [200, 560]]));
    const hut = 'M144 212 Q200 196 256 212 Q200 226 144 212 Z M176 210 Q178 184 200 182 Q222 184 224 210 Z';
    const arm = 'M262 290 Q290 270 300 236 L310 240 Q300 282 266 304 Z';
    const wedel = 'M302 240 L326 196 L330 198 L306 242 Z';
    let tropfen = '';
    for (const [x, y, r] of [[334, 184, 5], [346, 170, 4], [326, 166, 3.5], [356, 188, 3.5], [342, 152, 3], [362, 166, 2.6], [320, 148, 2.6]])
      tropfen += `<ellipse cx="${x}" cy="${y}" rx="${r * .7}" ry="${r}" fill="#9fdcff"/>`;
    return karte(glimmen(336, 176, 60, '#59b8ff', .5) + figur(koerper, hut, arm, wedel) + `<circle cx="330" cy="194" r="7" fill="${SCHWARZ}"/>` +
      `<g filter="url(#leucht)">${tropfen}</g>` + `<g fill="#e6cf86"><rect x="198" y="284" width="4" height="30" rx="1"/><rect x="190" y="292" width="20" height="4" rx="1"/></g>`, 247);
  },

  tratsche: () => {
    const kopf = glatt([[200, 198], [220, 204], [230, 222], [228, 244], [216, 258], [204, 270, 1], [196, 258], [182, 250], [172, 232], [178, 208]]);
    const zipfel = 'M204 266 L196 296 L206 294 L210 268 Z';
    const kleid = glatt(sym([[200, 252], [214, 256], [236, 268], [254, 284], [260, 306], [252, 334], [248, 372], [270, 422], [288, 482], [298, 540], [302, 558], [200, 562]]));
    const arm = 'M246 286 Q272 270 252 230 L240 230 Q254 264 238 280 Z';
    const tuer = `<rect x="300" y="300" width="84" height="260" fill="#0b0e18" stroke="#2a2f45" stroke-width="4"/><rect x="314" y="320" width="56" height="70" fill="none" stroke="#1c2133" stroke-width="3"/>` +
      `<rect x="314" y="410" width="56" height="120" fill="none" stroke="#1c2133" stroke-width="3"/><rect x="298" y="306" width="4" height="252" fill="#f2c46b" filter="url(#leucht)" opacity=".9"/>` +
      `<circle cx="374" cy="440" r="3" fill="#f2c46b" filter="url(#leucht)"/>`;
    return karte(glimmen(300, 440, 90, '#ffb347', .4) + tuer + `<g transform="translate(-28 0) rotate(7 200 560)">` + figur(kleid, kopf, zipfel, arm) + `</g>`, 259);
  },

  totengraeber: () => {
    const koerper = `<g transform="translate(-26 0)">` + figur(mensch(), 'M150 216 Q196 202 242 216 Q196 228 150 216 Z M172 214 Q172 188 196 184 Q220 188 222 214 Z', 'M262 300 L292 300 L292 312 L262 316 Z') + `</g>`;
    const schaufel = 'M263 196 L287 196 L287 204 L279 204 L279 522 L271 522 L271 204 L263 204 Z M258 520 L292 520 L296 562 L254 562 Z';
    const grab = `<ellipse cx="108" cy="560" rx="78" ry="20" fill="${SCHWARZ}"/>`;
    const kreuz = 'M102 466 L114 466 L114 556 L102 556 Z M84 486 L132 486 L132 497 L84 497 Z';
    const laterne = 'M328 520 L352 520 L356 530 L352 560 L328 560 L324 530 Z M332 512 L348 512 L352 520 L328 520 Z';
    return karte(glimmen(340, 538, 70, '#ffb347', .55) + figur(schaufel, kreuz, laterne) + koerper + grab +
      `<rect x="329" y="529" width="22" height="25" rx="2" fill="#ffcf6b" filter="url(#leucht)"/>`, 271);
  },

  /* ---------- Kartenrückseite ---------- */
  rueckseite: () => {
    const ecke = (x, y, sx, sy) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" fill="none" stroke="#c9b98a" stroke-width="1.6"><path d="M0 40 Q0 0 40 0"/><path d="M8 40 Q8 8 40 8"/><circle cx="18" cy="18" r="4" fill="#c9b98a"/><path d="M40 0 l6 -4 l6 4 l-6 4 Z" fill="#c9b98a" stroke="none"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">${defs()}
      <radialGradient id="rueck" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#1e2b55"/><stop offset=".6" stop-color="#0c1230"/><stop offset="1" stop-color="#04050d"/></radialGradient>
      <rect width="400" height="600" fill="url(#rueck)"/>${sterne(211, 400, 600, 90)}
      <rect x="18" y="18" width="364" height="564" rx="18" fill="none" stroke="#c9b98a" stroke-width="2.4"/>
      <rect x="30" y="30" width="340" height="540" rx="12" fill="none" stroke="#c9b98a" stroke-width="1" opacity=".6"/>
      ${ecke(30, 30, 1, 1)}${ecke(370, 30, -1, 1)}${ecke(30, 570, 1, -1)}${ecke(370, 570, -1, -1)}
      <circle cx="200" cy="290" r="118" fill="none" stroke="#c9b98a" stroke-width="1.4" opacity=".7"/>
      <circle cx="200" cy="290" r="128" fill="none" stroke="#c9b98a" stroke-width=".8" opacity=".45" stroke-dasharray="3 6"/>
      ${mond(200, 270, 88, false)}
      <g transform="translate(108 194) scale(1.84)"><path d="M0 100V92C14 88 26 91 40 94 60 98 80 91 100 89V100Z" fill="${SCHWARZ}"/><g transform="translate(4 2)"><path d="${WOLF}" fill="${SCHWARZ}"/></g></g>
      <rect x="82" y="378" width="236" height="10" fill="url(#rueck)"/>
      <g fill="#c9b98a"><path d="M200 452 l10 10 l-10 10 l-10 -10 Z"/><path d="M200 108 l8 8 l-8 8 l-8 -8 Z"/><circle cx="160" cy="462" r="2.5"/><circle cx="240" cy="462" r="2.5"/><circle cx="168" cy="116" r="2"/><circle cx="232" cy="116" r="2"/></g>
      <path d="M120 462 L176 462 M224 462 L280 462 M130 116 L180 116 M220 116 L270 116" stroke="#c9b98a" stroke-width="1.2" opacity=".8"/>
      <rect width="400" height="600" fill="url(#vign)" opacity=".6"/></svg>`;
  },

  /* ---------- Hintergründe (Querformat 4:3) ---------- */
  titel: () => szene('titel'),
  nacht: () => szene('nacht'),
  tag: () => szene('tag')
};
function tannen(seed, x0, x1, y, h, farbe) {
  const r = zufall(seed); let d = '';
  for (let x = x0; x < x1; x += 22 + r() * 16) {
    const hh = h * (0.7 + r() * 0.5), b = hh * 0.36, yy = y + r() * 10;
    d += `M${x} ${yy} L${x + b / 2} ${yy - hh} L${x + b} ${yy} Z M${x + b * .1} ${yy - hh * .35} L${x + b / 2} ${yy - hh * 1.02} L${x + b * .9} ${yy - hh * .35} Z`;
  }
  return `<path d="${d}" fill="${farbe}"/>`;
}
// Kahler, knorriger Baum: Äste verzweigen sich zufällig
function baum(x, y, l, grad, dicke, tiefe, r, farbe) {
  if (tiefe === 0 || l < 8) return '';
  const a = grad * Math.PI / 180, x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
  const kx = (x + x2) / 2 + (r() - .5) * l * .25, ky = (y + y2) / 2 + (r() - .5) * l * .25;
  let s = `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${kx.toFixed(1)} ${ky.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${farbe}" stroke-width="${dicke.toFixed(1)}" fill="none" stroke-linecap="round"/>`;
  const n = tiefe > 4 ? 2 : 2 + (r() < .4 ? 1 : 0);
  for (let i = 0; i < n; i++) s += baum(x2, y2, l * (0.6 + r() * 0.2), grad + (i - (n - 1) / 2) * (28 + r() * 18) + (r() - .5) * 14, dicke * 0.68, tiefe - 1, r, farbe);
  return s;
}
function szene(art) {
  const W = 800, tag = art === 'tag';
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 600" width="${W}" height="600">${defs()}`;
  s += tag ? `<rect width="${W}" height="600" fill="url(#skytag)"/><circle cx="560" cy="470" r="220" fill="#ffd9a8" opacity=".35" filter="url(#sehrweich)"/>`
    : `<radialGradient id="skyb" cx="50%" cy="20%" r="90%"><stop offset="0" stop-color="#24325e"/><stop offset=".5" stop-color="#0e1530"/><stop offset="1" stop-color="#03040a"/></radialGradient><rect width="${W}" height="600" fill="url(#skyb)"/>` +
      sterne(art === 'titel' ? 301 : 313, W, 380, 140) + `<circle cx="400" cy="40" r="260" fill="#f3ecd2" opacity=".12" filter="url(#sehrweich)"/>`;
  const hinten = tag ? '#5a5f70' : '#121730', mitte = tag ? '#3a3f50' : '#0a0d1a', vorne = tag ? '#22262f' : SCHWARZ;
  s += tannen(art === 'titel' ? 5 : 9, -20, 260, 430, 120, hinten) + (art === 'nacht' ? '' : tannen(art === 'titel' ? 6 : 10, 560, 830, 430, 120, hinten));
  if (art === 'nacht') s += `<circle cx="660" cy="250" r="90" fill="#f3ecd2" opacity=".18" filter="url(#sehrweich)"/><path d="M440 600 L440 440 Q540 340 650 322 Q740 324 800 352 L800 600 Z" fill="#0d1226"/>` +
    `<g transform="translate(598 230)"><path d="${WOLF}" fill="#0d1226" transform="scale(0.95)"/></g>`;
  s += dorf(art === 'titel' ? 41 : 43, art === 'nacht' ? 470 : 440, { W, k: art === 'nacht' ? 1.9 : 1.5, kirche: art === 'titel' ? 610 : 400, farbe: mitte, licht: tag ? 0 : art === 'nacht' ? 0.15 : 0.5 });
  if (tag) s += baum(56, 600, 96, -92, 10, 6, zufall(77), vorne);
  s += nebel(470, tag ? 0.5 : 0.4, tag ? '#d8d6dc' : '#aab6d8', W);
  s += `<path d="M0 600 L0 560 Q200 530 400 548 T${W} 540 L${W} 600 Z" fill="${vorne}"/>`;
  s += `<radialGradient id="vg" r="75%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${tag ? .45 : .7}"/></radialGradient><rect width="${W}" height="600" fill="url(#vg)"/></svg>`;
  return s;
}

/* ---------- Rendern ---------- */
const args = process.argv.slice(2);
const ziel = path.resolve(args[0] || path.join(ROOT, 'werwolf', 'bilder'));
const namen = args.length > 1 ? args.slice(1) : Object.keys(BILDER);
fs.mkdirSync(ziel, { recursive: true });
const browser = await chromium.launch();
for (const n of namen) {
  if (!BILDER[n]) { console.log('unbekannt:', n); continue; }
  const quer = ['titel', 'nacht', 'tag'].includes(n), W = quer ? 800 : 400, H = 600;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: quer ? 2 : 2 });
  await page.setContent('<html><body style="margin:0;background:#000">' + BILDER[n]() + '</body></html>');
  await page.screenshot({ path: path.join(ziel, n + '.jpg'), type: 'jpeg', quality: quer ? 82 : 86, clip: { x: 0, y: 0, width: W, height: H } });
  await page.close();
  console.log('  ' + n + '.jpg');
}
await browser.close();
if (ziel === path.join(ROOT, 'werwolf', 'bilder')) {
  const liste = fs.readdirSync(ziel).filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)).sort();
  fs.writeFileSync(path.join(ziel, 'liste.json'), JSON.stringify({ v: Date.now().toString(36), dateien: liste }, null, 1) + '\n');
  console.log(liste.length + ' Bilder in werwolf/bilder/liste.json');
}
