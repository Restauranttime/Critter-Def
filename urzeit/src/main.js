// Urzeit – Einstieg: Insel erzeugen, Landschaft aufbauen, Hauptmenü mit Kameraflug, dann das Spiel.
import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { generateWorld } from './world/gen.js';
import { Game, createStage } from './game/game.js';
import { UI } from './ui/ui.js';
import { Menu, DEFAULT_LOOK_FALLBACK } from './ui/menu.js';
import { Saves, loadSettings } from './game/save.js';
import { placeholderAvatar } from './game/placeholders.js';
import { loadMods } from './mods.js';

const START_KEY = 'urzeit-start', LAST_SEED = 'urzeit-letzte-insel';
const $ = (id) => document.getElementById(id);
function bootProgress(f, msg) { const b = $('bootBar'); if (b) b.style.width = Math.round(f * 100) + '%'; if (msg && $('bootMsg')) $('bootMsg').textContent = msg; }
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

async function main() {
  const params = new URLSearchParams(location.search);
  const settings = loadSettings();
  if (params.get('q')) settings.quality = params.get('q');
  let start = null;
  try { start = JSON.parse(sessionStorage.getItem(START_KEY) || 'null'); } catch { start = null; }
  sessionStorage.removeItem(START_KEY);
  if (params.get('spiel') === 'neu') start = { action: 'new', seed: +(params.get('seed') || 1912), name: 'Testinsel', diff: params.get('diff') || 'normal', spawnIndex: +(params.get('spawn') || 0), playerName: 'Test' };
  let saveData = null;
  if (start?.action === 'load') { saveData = await Saves.load(start.id).catch(() => null); if (!saveData) start = null; }
  const seed = saveData?.seed ?? start?.seed ?? (+localStorage.getItem(LAST_SEED) || 1912);

  bootProgress(0.02, 'Lade …');
  const mods = await loadMods();
  const world = await generateWorld(seed, (f, m) => bootProgress(0.04 + f * 0.76, m));
  bootProgress(0.82, 'Baue die Landschaft …');
  await new Promise((r) => setTimeout(r, 0));
  const engine = new Engine($('app'), settings.quality);
  const stage = createStage(engine, world, mods);
  const input = new Input(engine.renderer.domElement);
  const app = { world, engine, stage, mods, settings, input, sound: mods.sound || null, camMode: { type: 'fly' }, game: null };
  const ui = new UI({ input, settings, app });
  app.ui = ui;
  if (mods.buildIcons) { bootProgress(0.9, 'Zeichne Symbole …'); try { await mods.buildIcons(engine.renderer, (f) => bootProgress(0.9 + 0.1 * (typeof f === 'number' ? f : 0), 'Zeichne Symbole …')); } catch (e) { console.warn('Symbole', e); } }

  // Ton erst nach dem ersten Antippen (iOS)
  let unlocked = false;
  app.unlockSound = () => {
    if (unlocked || !app.sound) return;
    unlocked = true;
    try { app.sound.unlock?.(); app.sound.setVolume?.(settings.vol); if (!app.game) app.sound.setMusic?.('menue'); } catch (e) { console.warn(e); }
  };
  window.addEventListener('pointerdown', () => app.unlockSound(), { capture: true });
  window.addEventListener('keydown', () => app.unlockSound(), { capture: true });

  // ---------------- Vorschau-Figur ----------------
  const sp0 = world.pois.spawns[0];
  app.showPreviewAvatar = (look) => {
    if (!app.preview) {
      app.preview = mods.createAvatar ? mods.createAvatar(look || mods.DEFAULT_LOOK || DEFAULT_LOOK_FALLBACK) : placeholderAvatar();
      app.preview.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    }
    const a = app.preview;
    a.setLook?.(look);
    a.root.position.set(sp0.x, world.heightAt(sp0.x, sp0.z), sp0.z);
    a.root.rotation.y = Math.PI;
    engine.scene.add(a.root);
  };
  app.updatePreviewAvatar = (look) => app.preview?.setLook?.(look);
  app.hidePreviewAvatar = () => { if (app.preview) engine.scene.remove(app.preview.root); };

  // ---------------- Spiel starten ----------------
  app.startNew = (o) => {
    try { localStorage.setItem(LAST_SEED, String(o.seed)); } catch {}
    if (o.seed !== world.seed) { sessionStorage.setItem(START_KEY, JSON.stringify({ action: 'new', ...o })); location.reload(); return; }
    startGame(null, o);
  };
  app.startSave = async (id) => {
    const d = await Saves.load(id);
    if (!d) return;
    try { localStorage.setItem(LAST_SEED, String(d.seed)); } catch {}
    if (d.seed !== world.seed) { sessionStorage.setItem(START_KEY, JSON.stringify({ action: 'load', id })); location.reload(); return; }
    startGame(d, {});
  };
  app.toMenu = async () => { try { await app.game?.save(); } catch {} location.reload(); };

  let menu = null;
  async function startGame(save, o) {
    menu?.hide();
    const ld = document.createElement('div');
    ld.className = 'loading'; ld.textContent = save ? 'Lade deine Welt …' : 'Du strandest …';
    ui.root.appendChild(ld);
    await new Promise((r) => setTimeout(r, 30));
    // Tiermodelle vorab erzeugen (sonst ruckelt es, wenn eine Art zum ersten Mal auftaucht)
    if (mods.prewarmCreatures) {
      const base = ld.textContent;
      try { await mods.prewarmCreatures(undefined, (f) => { ld.textContent = `${base}  ${Math.round(f * 85)} %`; }); } catch (e) { console.warn('Tiere vorbereiten', e); }
      // Bosse gleich mit vorbereiten (im Spiel würde das Bild sonst für einen Moment einfrieren)
      if (mods.prepareSpecies) {
        const bs = [['rex', 'narbenkoenig'], ['mammut', 'frostriese']];
        for (let k = 0; k < bs.length; k++) {
          try { mods.prepareSpecies(bs[k][0], bs[k][1]); } catch (e) { /* */ }
          ld.textContent = `${base}  ${85 + Math.round((k + 1) / bs.length * 15)} %`;
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      ld.textContent = base;
    }
    const game = new Game({ engine, world, input, mods, settings, ui });
    let avatar = null;
    if (app.preview && !save) { avatar = app.preview; app.hidePreviewAvatar(); }
    await game.init(save, { stage, avatar, name: o.name, diff: o.diff, look: o.look || mods.DEFAULT_LOOK || DEFAULT_LOOK_FALLBACK, playerName: o.playerName, spawn: world.pois.spawns[o.spawnIndex || 0] });
    if (params.get('x')) game.ctrl.spawnAt(+params.get('x'), +params.get('z'));
    if (params.get('t')) game.time = +params.get('t');
    if (params.get('yaw')) game.ctrl.camYaw = game.ctrl.yaw = +params.get('yaw');
    app.game = game;
    ui.setGame(game);
    app.sound?.setBudget?.(4);
    app.sound?.setMusic?.('ruhe', { immediate: true });
    if (!save) game.save();
    // Shader schon jetzt übersetzen (sonst stockt das Bild, wenn etwas zum ersten Mal ins Bild kommt)
    try {
      const r = engine.renderer;
      if (r.compileAsync && r.extensions?.has?.('KHR_parallel_shader_compile')) await Promise.race([r.compileAsync(engine.scene, engine.camera), new Promise((res) => setTimeout(res, 4000))]);
      else r.compile?.(engine.scene, engine.camera);
    } catch (e) { /* */ }
    // Im Hintergrund: häufige Kleidung vorbereiten
    setTimeout(() => {
      try { game.avatar.wardrobe?.prewarm?.(['stoff_kopf', 'stoff_brust', 'stoff_haende', 'stoff_beine', 'stoff_fuesse', 'fell_kopf', 'fell_brust', 'fell_haende', 'fell_beine', 'fell_fuesse']); } catch { /* */ }
    }, 3000);
    ld.style.transition = 'opacity .8s'; ld.style.opacity = 0; setTimeout(() => ld.remove(), 900);
    window.__urzeit.game = game;
  }

  // Speichern, wenn die App in den Hintergrund geht
  document.addEventListener('visibilitychange', () => { if (document.hidden) app.game?.save(); });
  window.addEventListener('pagehide', () => app.game?.save());

  // ---------------- Schleife ----------------
  let menuT = 0;
  const camTarget = new THREE.Vector3(), lookTarget = new THREE.Vector3(), lookCur = new THREE.Vector3(0, 0, 0);
  let fpsAcc = 0, fpsN = 0;
  engine.add((dt, t, rawDt) => {
    fpsAcc += rawDt; fpsN++;
    if (fpsAcc > 0.5) { ui.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    const g = app.game;
    if (g) {
      const inp = input.poll();
      const paused = ui.isPaused();
      if (paused !== app._paused) { app._paused = paused; app.sound?.setPaused?.(paused); }
      if (paused) { if (inp.taps.has('menu')) ui.closeAll(); }
      else g.update(dt, inp);
      ui.update(rawDt);
      return;
    }
    // Hauptmenü: Kameraflug über die Insel
    input.poll();
    menuT += dt;
    const cam = engine.camera, m = app.camMode;
    let time = 17.4;
    if (m.type === 'avatar' && app.preview) {
      const p = app.preview.root.position;
      camTarget.set(p.x + 0.7, p.y + 1.35, p.z + 3.1);
      lookTarget.set(p.x + 0.35, p.y + 1.05, p.z);
      app.preview.update?.(dt, { speed: 0, onGround: true, action: 'idle', actionTime: menuT, aimPitch: 0 });
      time = 16.2;
    } else if (m.type === 'spawn') {
      const out = _v.set(m.x, 0, m.z).normalize();
      camTarget.set(m.x + out.x * 70 - out.z * 30, Math.max(0, world.heightAt(m.x, m.z)) + 34, m.z + out.z * 70 + out.x * 30);
      lookTarget.set(m.x - out.x * 40, world.heightAt(m.x, m.z) + 4, m.z - out.z * 40);
      time = 16.8;
    } else {
      const a = menuT * 0.016 + 0.4, R = 1420;
      const x = Math.sin(a) * R, z = Math.cos(a) * R;
      camTarget.set(x, Math.max(0, world.heightAt(x, z)) + 115, z);
      lookTarget.set(Math.sin(a + 0.35) * R * 0.42, 70, Math.cos(a + 0.35) * R * 0.42);
    }
    const k = 1 - Math.exp(-dt * (m.type === 'fly' ? 0.8 : 2.2));
    if (cam.position.lengthSq() < 1) { cam.position.copy(camTarget); lookCur.copy(lookTarget); }
    cam.position.lerp(camTarget, k);
    const minY = world.heightAt(cam.position.x, cam.position.z) + 2;
    if (cam.position.y < minY) cam.position.y = minY;
    lookCur.lerp(lookTarget, k);
    cam.lookAt(lookCur);
    stage.update(dt, { time, camera: cam, weather: { cloud: 0.3, rain: 0, fog: 0 }, underwater: false, inCave: false });
    if (app.sound) {
      cam.getWorldDirection(_v);
      app.sound.setListener(cam.position, Math.atan2(-_v.x, -_v.z));
      if (engine.frame % 30 === 0) app.sound.setAmbience({ biome: world.biomeAt(cam.position.x, cam.position.z), time, underwater: false, rain: 0, nearWater: 1, wind: 0.6, inCave: false });
      app.sound.update(dt);
    }
    ui.update(rawDt);
  });
  engine.start();
  window.__urzeit = { world, engine, stage, ui, app, THREE, Saves };

  // Boot-Schirm weg
  bootProgress(1, '');
  $('boot').style.opacity = 0;
  setTimeout(() => $('boot')?.remove(), 900);

  if (start?.action === 'new') startGame(null, start);
  else if (saveData) startGame(saveData, {});
  else { menu = new Menu(ui, app); await menu.show(); }
}

main().catch((e) => { console.error(e); const m = $('bootMsg'); if (m) m.textContent = 'Fehler: ' + e.message; });
