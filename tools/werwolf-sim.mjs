// Spiel-Test für Werwolf: lädt den Logik-Teil aus werwolf.html und spielt viele Partien mit Zufalls-Spielern durch.
// Aufruf: node tools/werwolf-sim.mjs [Partien] [Datei]
// Prüft Regeln (Verliebte sterben zusammen, Sieger stimmt, keine Endlosschleifen), unterbricht Partien zufällig
// (wie ein neu geladenes iPad) und setzt sie fort, und zeigt, wie oft welche Seite gewinnt.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const GAMES = +(process.argv[2] || 3000);
const src = process.argv[3] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'werwolf.html');
let code = fs.readFileSync(src, 'utf8');
const a = code.indexOf('// ==LOGIK-ANFANG=='), b = code.indexOf('// ==LOGIK-ENDE==');
if (a < 0 || b < 0) { console.error('Logik-Markierungen nicht gefunden'); process.exit(1); }
code = code.slice(a, b);
const api = new Function(code + `;return { neuesSpiel, spielerDazu, rollenVorschlag, rollenVerteilen, mixPruefen, ablauf, siegPruefen, gewinner,
  botAntwort, antwortPruefen, reqKomplett, pubSicht, privSicht, nachtSchritte, ROLLEN, ROLLEN_REIHE, SONDER, TEXTE, P,
  setRnd: f => { RND = f; } };`)();

// Kleiner Zufallsgenerator mit Startwert, damit Fehler sich nachstellen lassen
function mulberry(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const fehler = [];
const sieg = {};
let naechte = 0, partien = 0, unterbrochen = 0, ohneWolfRunden = 0, ansagen = new Set();
class Abbruch extends Error {}

function makeIo(G, rnd, opt) {
  let schritte = 0;
  const pruefe = () => {
    for (const p of G.players) if (p.lover) {
      const l = api.P(G, p.lover);
      if (l.alive !== p.alive) throw new Error('Verliebte nicht zusammen gestorben: ' + p.name + '/' + l.name);
    }
    // Sichten dürfen nie abstürzen und müssen JSON sein
    JSON.stringify(api.pubSicht(G));
    for (const p of G.players) JSON.stringify(api.privSicht(G, p));
    if (G.nacht > 60) throw new Error('Spiel endet nicht (Nacht ' + G.nacht + ')');
    for (const id of G.jaegerWarte || []) if (G.phase !== 'ende' && api.privSicht(G, api.P(G, id)).geist) throw new Error('Jäger sieht vor dem Schuss alle Rollen');
  };
  const tick = () => { schritte++; if (opt.abbruchBei && schritte === opt.abbruchBei) throw new Abbruch(); };
  return {
    async say(k, ids) {
      tick();
      if (!api.TEXTE[k]) throw new Error('Ansage fehlt: ' + k);
      // Überraschungsrunde: nie mehr Angriffe, als die Wölfe der Rollenliste schaffen könnten
      if (k === 'morgen' && G.ohneWolf && G.N && G.N.raetsel) {
        const max = 1 + (G.mix.boeser ? 1 : 0) + (G.mix.weisser && G.nacht % 2 === 0 ? 1 : 0);
        if (G.N.raetsel.length > max) throw new Error('Unplausibel viele Angriffe ohne Wölfe: ' + G.N.raetsel.length + ' > ' + max);
        const lebendVorher = G.players.filter(p => p.alive || (p.tod && p.tod.wann === 'Morgen ' + G.nacht)).length;
        if (!G.N.raetsel.length && !G.mix.urwolf && lebendVorher >= 2) throw new Error('Nacht ohne Angriff, obwohl das Rudel immer angreift');
      }
      ansagen.add(k);
      for (const i of ids || []) if (!api.P(G, i)) throw new Error('Name ohne Spieler bei ' + k);
      pruefe();
    },
    async wait() { tick(); },
    async halt() { tick(); },
    async diskussion() { tick(); },
    jetzt: () => 0,
    update() { pruefe(); },
    sichern() {},
    stimmung() {},
    async ask(r) {
      tick();
      if (!r.ids.length) throw new Error('Anfrage ohne Spieler: ' + r.type);
      for (const id of r.ids) if (!api.P(G, id)) throw new Error('Anfrage an unbekannten Spieler');
      if (r.ziele && r.ziele.some(z => !api.P(G, z) || !api.P(G, z).alive)) throw new Error('Totes Ziel in Anfrage ' + r.titel);
      for (const id of r.ids) if (!api.P(G, id).alive && G.phase !== 'ende' && api.privSicht(G, api.P(G, id)).geist) throw new Error('Toter sieht vor seiner Entscheidung alle Rollen: ' + r.titel);
      if (r.type === 'stimme' && G.verkatert && r.ids.includes(G.verkatert)) throw new Error('Verkaterter Gast darf abstimmen');
      JSON.stringify(G);
      for (let runde = 0; runde < 6; runde++) {
        for (const id of r.ids) {
          if (rnd() < 0.06) continue; // Spieler antwortet nicht (Zeit läuft ab)
          const roh = api.botAntwort(G, r, id);
          const ok = api.antwortPruefen(r, id, roh);
          if (ok === undefined) throw new Error('Bot-Antwort ungültig bei ' + r.type + ': ' + JSON.stringify(roh));
          r.ans[id] = ok;
        }
        if (api.reqKomplett(r)) break;
        if (r.type !== 'woelfe') break;
      }
      return r.ans;
    }
  };
}

async function partie(n, seed) {
  const rnd = mulberry(seed);
  api.setRnd(rnd);
  const G = api.neuesSpiel();
  for (let i = 0; i < n; i++) api.spielerDazu(G, { uid: 'u' + i, name: 'S' + (i + 1), bot: true });
  // Rollen: Vorschlag, manchmal zufällig verändert
  G.mix = api.rollenVorschlag(n);
  if (rnd() < 0.5) {
    for (const r of api.SONDER) if (rnd() < 0.3) G.mix[r] = G.mix[r] ? 0 : 1;
    const sum = api.ROLLEN_REIHE.reduce((s, r) => s + (r === 'dorfbewohner' ? 0 : (G.mix[r] || 0)), 0);
    G.mix.dorfbewohner = n - sum;
    if (G.mix.dorfbewohner < 0) G.mix = api.rollenVorschlag(n);
  }
  if (!api.mixPruefen(G).ok) G.mix = api.rollenVorschlag(n);
  G.opts = { hauptmann: rnd() < 0.5, diskMin: 3, anfaenger: rnd() < 0.5, ohneWolf: rnd() < 0.5 };
  if (rnd() < 0.15) { G.testOhneWolf = true; }
  G.order = G.order.slice().sort(() => rnd() - 0.5);
  // Manchmal feste Rollen wie im Testspiel
  if (rnd() < 0.3) { const rs = api.ROLLEN_REIHE.filter(r => G.mix[r]); G.feste = { [G.players[0].id]: rs[Math.floor(rnd() * rs.length)] }; }
  api.rollenVerteilen(G);
  if (G.ohneWolf && G.players.some(p => p.faction !== 'dorf')) throw new Error('Überraschungsrunde mit Wölfen');
  if (G.ohneWolf) ohneWolfRunden++;
  const wolfsRolle = r => ['werwolf', 'urwolf', 'boeser', 'weisser', 'wolfshund'].includes(r);
  if (G.feste && G.players[0].role !== G.feste[G.players[0].id] && !(G.ohneWolf && wolfsRolle(G.feste[G.players[0].id]))) throw new Error('Feste Rolle nicht vergeben');
  // Bis zu zweimal mitten im Spiel abbrechen und aus einer JSON-Kopie fortsetzen
  let state = G;
  for (let versuch = 0; ; versuch++) {
    const abbruchBei = versuch < 2 && rnd() < 0.5 ? 5 + Math.floor(rnd() * 120) : 0;
    const io = makeIo(state, rnd, { abbruchBei });
    try {
      await api.ablauf(state, io);
      break;
    } catch (e) {
      if (!(e instanceof Abbruch)) throw e;
      unterbrochen++;
      state = JSON.parse(JSON.stringify(state));
      state.req = null;
    }
  }
  const W = state;
  if (W.phase !== 'ende' || !W.winner) throw new Error('Kein Sieger');
  const check = api.siegPruefen(W);
  if (check !== W.winner) throw new Error('Sieger passt nicht: ' + W.winner + ' / ' + check);
  const gw = api.gewinner(W);
  if (W.winner !== 'niemand' && !gw.length) throw new Error('Sieger ohne Gewinner-Spieler: ' + W.winner);
  sieg[n] = sieg[n] || {};
  sieg[n][W.winner] = (sieg[n][W.winner] || 0) + 1;
  naechte += W.nacht; partien++;
}

const t0 = Date.now();
for (let g = 0; g < GAMES; g++) {
  const n = 3 + (g % 18);
  try { await partie(n, 1000 + g); }
  catch (e) { fehler.push('Partie ' + g + ' (' + n + ' Spieler, Startwert ' + (1000 + g) + '): ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); }
}
console.log(ohneWolfRunden + ' davon ohne Werwölfe. ' + partien + ' Partien in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, im Schnitt ' + (naechte / Math.max(1, partien)).toFixed(1) + ' Nächte, ' + unterbrochen + ' Unterbrechungen fortgesetzt.');
console.log('Siege je Spielerzahl (Zufalls-Spieler, nur grober Anhaltspunkt):');
for (const n of Object.keys(sieg).sort((x, y) => x - y)) {
  const s = sieg[n], sum = Object.values(s).reduce((x, y) => x + y, 0);
  console.log('  ' + String(n).padStart(2) + ' Spieler: ' + Object.keys(s).map(k => k + ' ' + Math.round(100 * s[k] / sum) + '%').join(', '));
}
const nie = Object.keys(api.TEXTE).filter(k => !ansagen.has(k) && k !== 'und' && k !== 'zeit_fast_um'); // diese zwei setzt erst die Oberfläche ein
if (nie.length) console.log('Nie benutzte Ansagen: ' + nie.join(', '));
if (fehler.length) { console.log('\n' + fehler.length + ' FEHLER:'); fehler.slice(0, 15).forEach(f => console.log('  ' + f)); process.exit(1); }
console.log('Keine Fehler.');
