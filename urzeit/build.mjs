// Baut Urzeit: bündelt src/main.js (mit Three.js) und setzt alles in eine einzige HTML-Datei.
//   node build.mjs         → ../urzeit.html (verkleinert)
//   node build.mjs --dev   → dist/urzeit-dev.html (lesbar, für Tests)
//   node build.mjs --entry src/tests/xyz.js --out dist/xyz.html   → Testseite für einzelne Teile
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dev = args.includes('--dev');
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const entry = path.resolve(here, arg('--entry', 'src/main.js'));
const out = path.resolve(here, arg('--out', dev ? 'dist/urzeit-dev.html' : '../urzeit.html'));
const shellFile = path.resolve(here, arg('--shell', 'src/shell.html'));

// Ton-Rechner (Web Worker) extra bündeln und als Text ins Spiel geben
const wres = await esbuild.build({
  entryPoints: [path.resolve(here, 'src/audio/worker.js')],
  bundle: true, format: 'iife', target: ['safari17', 'chrome120'], minify: true, write: false, legalComments: 'none', logLevel: 'warning',
});
const workerSrc = wres.outputFiles[0].text;

const res = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  format: 'iife',
  target: ['safari17', 'chrome120'],
  minify: !dev,
  write: false,
  legalComments: 'none',
  define: { 'URZEIT_DEV': dev ? 'true' : 'false', 'URZEIT_AUDIO_WORKER': JSON.stringify(workerSrc) },
  logLevel: 'warning',
});
let js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const shell = fs.readFileSync(shellFile, 'utf8');
const html = shell.replace('/*__URZEIT_JS__*/', () => js);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${path.relative(process.cwd(), out)}  ${(html.length / 1024).toFixed(0)} KB`);
