// Verbindet die Grafik- und Ton-Module mit dem Spiel. Fehlt ein Modul, nimmt das Spiel einfache Platzhalter.
// Aufbau des Rückgabewerts: siehe ARCHITEKTUR.md
import { Sound } from './audio/audio.js';

export async function loadMods() {
  const mods = {};
  try { mods.sound = new Sound({ memoryMB: 56 }); mods.sound.setBudget?.(10); } catch (e) { console.warn('Ton', e); }
  return mods;
}
