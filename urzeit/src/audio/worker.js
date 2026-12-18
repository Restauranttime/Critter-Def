// Urzeit – Ton-Rechner im Hintergrund (Web Worker).
// Berechnet Geräusche, Tierlaute, Umgebungs- und Musikklänge abseits des Haupt-Threads,
// damit das Bild beim Vorberechnen nicht ruckelt. build.mjs bündelt diese Datei extra
// und gibt sie dem Spiel als Text (URZEIT_AUDIO_WORKER) mit; audio.js startet sie als Blob-Worker.
import { renderSfx, renderEntry } from './sfx.js';
import { renderCreature } from './creatures.js';
import { AMB } from './ambience.js';
import { renderInst } from './music.js';

function render(table, name, v) {
  if (table === 'sfx') return renderSfx(name, v);
  if (table === 'amb') return AMB[name] ? renderEntry(AMB[name], name, v) : null;
  if (table === 'cr') { const [sp, kind] = name.split(':'); return renderCreature(sp, kind, v); }
  if (table === 'mus') return renderInst(name, v);
  return null;
}

self.onmessage = (e) => {
  const { k, table, name, v } = e.data || {};
  const t0 = performance.now();
  let o = null, err = null;
  try { o = render(table, name, v); } catch (x) { err = String(x && x.message || x); }
  const ms = performance.now() - t0;
  const tr = [];
  if (o && o.data) {
    const chs = Array.isArray(o.data) ? o.data : [o.data];
    const seen = new Set();
    for (const c of chs) if (c && c.buffer && !seen.has(c.buffer)) { seen.add(c.buffer); tr.push(c.buffer); }
  }
  try { self.postMessage({ k, o, ms, err }, tr); }
  catch (x) { self.postMessage({ k, o: null, ms, err: 'post: ' + String(x && x.message || x) }); }
};
self.postMessage({ ready: true });
