// Verbindet die Grafik- und Ton-Module mit dem Spiel. Fehlt ein Modul, nimmt das Spiel einfache Platzhalter.
// Aufbau des Rückgabewerts: siehe ARCHITEKTUR.md
import { Sound } from './audio/audio.js';
import { Sky } from './world/sky.js';
import { Water } from './world/water.js';
import { Vegetation } from './world/vegetation.js';
import { createTerrainMaterial } from './world/terrainMaterial.js';
import { Post } from './core/post.js';
import { createCreature, prewarmCreatures, prepareSpecies } from './creatures/models.js';
import { createAvatar, DEFAULT_LOOK } from './player/avatar.js';
import { createStructureModel, STRUCTURE_INFO } from './game/models/structures.js';
import { createItemModel } from './game/models/items.js';
import { createProp } from './game/models/props.js';
import { setModelEnvIntensity } from './game/models/materials.js';
import { buildIcons, iconURL } from './ui/icons.js';
import { setCreatureFactory } from './game/creatures.js';
import { setStructureFactory } from './game/building.js';

// Leere Platzhalter-Klassen der Agenten (eine Zeile, tun nichts) nicht benutzen
const isStub = (C) => !C || C.toString().length < 200;

export async function loadMods() {
  const mods = {};
  try { mods.sound = new Sound({ memoryMB: 56 }); mods.sound.setBudget?.(10); } catch (e) { console.warn('Ton', e); }
  mods.Sky = Sky;
  mods.Water = Water;
  if (!isStub(Vegetation)) mods.Vegetation = Vegetation;
  if (!isStub(Post)) mods.Post = Post;
  mods.createTerrainMaterial = createTerrainMaterial;
  mods.createAvatar = createAvatar;
  mods.DEFAULT_LOOK = DEFAULT_LOOK;
  mods.createItemModel = createItemModel;
  mods.createProp = createProp;
  mods.buildIcons = buildIcons;
  mods.iconURL = iconURL;
  mods.setModelEnvIntensity = setModelEnvIntensity;
  mods.prewarmCreatures = prewarmCreatures;
  mods.prepareSpecies = prepareSpecies;
  setCreatureFactory(createCreature);
  setStructureFactory(createStructureModel, STRUCTURE_INFO);
  return mods;
}
