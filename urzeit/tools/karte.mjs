// Erzeugt die Insel in Node und speichert eine Übersichtskarte als PNG (zum Prüfen des Generators).
//   node tools/karte.mjs [seed] [ausgabe.png]
import zlib from 'node:zlib';
import fs from 'node:fs';
import { generateWorld, BIOME } from '../src/world/gen.js';

const seed = +(process.argv[2] || 1912);
const out = process.argv[3] || 'dist/karte.png';
const t0 = Date.now();
const w = await generateWorld(seed, () => {});
console.log('Erzeugt in', Date.now() - t0, 'ms, Knoten:', w.nodes.count);
const S = 1024, px = new Uint8Array(S * S * 3);
const col = {
  [BIOME.OCEAN]: [40, 90, 140], [BIOME.BEACH]: [226, 210, 160], [BIOME.GRASS]: [140, 175, 80], [BIOME.FOREST]: [70, 120, 55],
  [BIOME.JUNGLE]: [40, 110, 50], [BIOME.SWAMP]: [90, 105, 60], [BIOME.MOUNTAIN]: [130, 125, 118], [BIOME.SNOW]: [240, 244, 250],
  [BIOME.VOLCANO]: [70, 60, 58], [BIOME.TAIGA]: [55, 95, 70],
};
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
  const x = -2048 + (i + 0.5) * 4, z = -2048 + (j + 0.5) * 4;
  const y = w.heightAt(x, z);
  const n = w.normalAt(x, z);
  const shade = Math.max(0.25, Math.min(1.3, 0.55 + 0.9 * (n.x * -0.55 + n.y * 0.6 + n.z * -0.55)));
  let c = col[w.biomeAt(x, z)] || [255, 0, 255];
  const wat = w.waterAt(x, z);
  if (wat > y + 0.05) {
    const dep = Math.min(1, (wat - y) / 30);
    c = wat > 0.5 ? [60, 130, 170] : [Math.round(70 - 40 * dep), Math.round(150 - 70 * dep), Math.round(185 - 50 * dep)];
    px.set([c[0], c[1], c[2]], (j * S + i) * 3);
    continue;
  }
  px.set([Math.min(255, c[0] * shade), Math.min(255, c[1] * shade), Math.min(255, c[2] * shade)], (j * S + i) * 3);
}
// Punkte: Bäume dunkel, Spawns rot, Lager gelb
const dot = (x, z, c, r = 1) => { const i = Math.round((x + 2048) / 4), j = Math.round((z + 2048) / 4); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < S && jj < S) px.set(c, (jj * S + ii) * 3); } };
for (const s of w.pois.spawns) dot(s.x, s.z, [255, 40, 40], 4);
for (const s of w.pois.notes) dot(s.x, s.z, [255, 220, 0], 3);
for (const s of w.pois.bosses) dot(s.x, s.z, [200, 0, 200], 5);
let max = -1e9; for (let i = 0; i < w.h.length; i++) if (w.h[i] > max) max = w.h[i];
console.log('Höchster Punkt', max.toFixed(1), 'm; Spawns', w.pois.spawns.map(s => s.name + '@' + s.x.toFixed(0) + ',' + s.z.toFixed(0)).join(' '));
const counts = {}; for (let i = 0; i < w.nodes.count; i++) counts[w.nodes.kind[i]] = (counts[w.nodes.kind[i]] || 0) + 1;
console.log('Knotenarten', JSON.stringify(counts));
// PNG schreiben
const raw = Buffer.alloc((S * 3 + 1) * S);
for (let j = 0; j < S; j++) { raw[j * (S * 3 + 1)] = 0; Buffer.from(px.buffer, j * S * 3, S * 3).copy(raw, j * (S * 3 + 1) + 1); }
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('Karte:', out);
