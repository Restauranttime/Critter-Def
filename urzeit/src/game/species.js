// Spielwerte der Tierarten (Aussehen kommt aus src/creatures/models.js).
import { BIOME } from '../world/gen.js';
const B = BIOME;

// temper: 'flucht' (flieht immer), 'scheu' (flieht, wehrt sich wenn gestellt), 'passiv' (tut nichts, wehrt sich),
//         'revier' (greift an, wenn man zu nah kommt), 'jaeger' (jagt aktiv)
// diet: 'pflanzen' | 'fleisch' | 'fisch'
// spawn: [[Biom, Gewicht], …]; group: [min, max]
export const SPECIES = {
  hypsi: {
    name: 'Hypsilophodon', short: 'Hypsi', diet: 'pflanzen', temper: 'flucht', hp: 70, stamina: 120, dmg: 4, torpor: 40, weight: 60,
    walk: 2.2, run: 9.5, size: 1, aggro: 0, sight: 26, group: [2, 4], level: [1, 18],
    spawn: [[B.BEACH, 3], [B.GRASS, 3], [B.FOREST, 2], [B.JUNGLE, 1]],
    tame: { mode: 'passiv', feeds: 5, foods: ['beere', 'zaehmfutter'] }, eggs: true,
    drops: { fleisch_roh: 2, fell: 2 }, xp: 6, desc: 'Flinker kleiner Pflanzenfresser. Lässt sich vorsichtig von Hand füttern und legt dann Eier.',
  },
  dodo: {
    name: 'Dodo', short: 'Dodo', diet: 'pflanzen', temper: 'passiv', hp: 28, stamina: 60, dmg: 2, torpor: 20, weight: 30,
    walk: 1.0, run: 3.2, size: 1, aggro: 0, sight: 14, group: [2, 5], level: [1, 15],
    spawn: [[B.BEACH, 4], [B.GRASS, 3.5], [B.FOREST, 2.5], [B.JUNGLE, 1]],
    tame: { mode: 'passiv', feeds: 3, foods: ['beere', 'zaehmfutter'] }, eggs: true,
    drops: { fleisch_roh: 2, fell: 2 }, xp: 3, desc: 'Watschelnder Laufvogel. Langsam, arglos und leichte Beute: gibt Fleisch und Federhaut.',
  },
  proto: {
    name: 'Protoceratops', short: 'Proto', diet: 'pflanzen', temper: 'passiv', hp: 70, stamina: 120, dmg: 5, torpor: 60, weight: 90,
    walk: 1.8, run: 5.5, size: 1, aggro: 0, sight: 20, group: [1, 4], level: [1, 20],
    spawn: [[B.GRASS, 3], [B.FOREST, 2], [B.BEACH, 1.5], [B.TAIGA, 2]],
    tame: { mode: 'passiv', feeds: 4, foods: ['beere', 'zaehmfutter'] },
    drops: { fleisch_roh: 3, fell: 4 }, xp: 8, desc: 'Kleiner Horn-Dino. Gemächlich und friedlich, wehrt sich nur schwach. Liefert reichlich Fell.',
  },
  raptor: {
    name: 'Raptor', short: 'Raptor', diet: 'fleisch', temper: 'jaeger', hp: 200, stamina: 160, dmg: 16, torpor: 160, weight: 140,
    walk: 3.2, run: 12.5, size: 2, aggro: 30, sight: 45, group: [2, 4], level: [1, 30], packHunter: true,
    spawn: [[B.GRASS, 2], [B.FOREST, 2], [B.JUNGLE, 2], [B.BEACH, 0.4]],
    tame: { mode: 'ko', foods: ['fleisch_roh', 'edelfleisch_roh', 'zaehmfutter'], rate: 1 }, saddle: 'raptor', ride: { speedMul: 1.0, jump: 7 },
    drops: { fleisch_roh: 5, fell: 3 }, xp: 25, desc: 'Gefiederter Rudeljäger. Schnell, schlau, gefährlich. Ein großartiges erstes Reittier.',
  },
  parasaur: {
    name: 'Parasaurolophus', short: 'Parasaur', diet: 'pflanzen', temper: 'flucht', hp: 320, stamina: 260, dmg: 9, torpor: 300, weight: 260,
    walk: 3.0, run: 13, size: 3, aggro: 0, sight: 60, group: [2, 5], level: [1, 30], alarm: true,
    spawn: [[B.GRASS, 3], [B.BEACH, 1.5], [B.SWAMP, 2], [B.FOREST, 1]],
    tame: { mode: 'ko', foods: ['beere', 'zaehmfutter'], rate: 1.4 }, saddle: 'parasaur', ride: { speedMul: 1.0, jump: 6 },
    drops: { fleisch_roh: 8, fell: 4 }, xp: 20, desc: 'Ruft laut, wenn Raubtiere nahen. Schnelles, ausdauerndes Reittier.',
  },
  trike: {
    name: 'Triceratops', short: 'Trike', diet: 'pflanzen', temper: 'revier', hp: 520, stamina: 280, dmg: 32, torpor: 480, weight: 380,
    walk: 2.8, run: 8.6, size: 4, aggro: 12, sight: 30, group: [1, 3], level: [1, 30],
    spawn: [[B.GRASS, 3], [B.FOREST, 2], [B.BEACH, 0.5]],
    tame: { mode: 'ko', foods: ['beere', 'zaehmfutter'], rate: 1.2 }, saddle: 'trike', ride: { speedMul: 1.0, harvest: { bush: 4, fiber: 2 } },
    drops: { fleisch_roh: 14, fell: 8, edelfleisch_roh: 1, knochen: 2 }, xp: 45, desc: 'Verteidigt sich mit drei Hörnern. Sammelt reitend jede Menge Beeren.',
  },
  stego: {
    name: 'Stegosaurus', short: 'Stego', diet: 'pflanzen', temper: 'revier', hp: 680, stamina: 300, dmg: 38, torpor: 560, weight: 480,
    walk: 2.2, run: 6.2, size: 4, aggro: 9, sight: 26, group: [1, 3], level: [1, 30],
    spawn: [[B.FOREST, 3], [B.JUNGLE, 2], [B.GRASS, 1]],
    tame: { mode: 'ko', foods: ['beere', 'zaehmfutter'], rate: 1.1 }, saddle: 'stego', ride: { speedMul: 1.0, harvest: { bush: 5, fiber: 3, thatch: 3 } },
    drops: { fleisch_roh: 16, fell: 10, edelfleisch_roh: 2, knochen: 3 }, xp: 55, desc: 'Gepanzerter Riese mit Stachelschwanz. Sammelt Beeren und Stroh.',
  },
  brachio: {
    name: 'Brachiosaurus', short: 'Brachio', diet: 'pflanzen', temper: 'passiv', hp: 4200, stamina: 600, dmg: 90, torpor: 2600, weight: 2200,
    walk: 2.0, run: 4.2, size: 8, aggro: 0, sight: 40, group: [1, 3], level: [1, 30],
    spawn: [[B.GRASS, 1.5], [B.FOREST, 1], [B.SWAMP, 0.5]],
    tame: { mode: 'ko', foods: ['beere', 'zaehmfutter'], rate: 0.6 }, saddle: 'brachio', ride: { speedMul: 1.0, harvest: { tree: 10, thatch: 8 }, platform: true },
    drops: { fleisch_roh: 60, fell: 30, edelfleisch_roh: 8, knochen: 12 }, xp: 200, desc: 'Sanfter Riese. Trägt enorme Lasten. Wer ihn ärgert, wird zertrampelt.',
  },
  rex: {
    name: 'Tyrannosaurus', short: 'Rex', diet: 'fleisch', temper: 'jaeger', hp: 2200, stamina: 420, dmg: 75, torpor: 1700, weight: 700,
    walk: 3.4, run: 9.8, size: 6, aggro: 45, sight: 60, group: [1, 1], level: [5, 30],
    spawn: [[B.JUNGLE, 1], [B.VOLCANO, 1.5], [B.TAIGA, 0.4], [B.SWAMP, 0.4]],
    tame: { mode: 'ko', foods: ['fleisch_roh', 'edelfleisch_roh', 'zaehmfutter'], rate: 0.7 }, saddle: 'rex', ride: { speedMul: 1.0, harvest: { carcass: 5 } },
    drops: { fleisch_roh: 40, fell: 22, edelfleisch_roh: 8, knochen: 10 }, xp: 260, desc: 'Der König der Raubtiere. Wer einen Rex reitet, fürchtet nichts mehr.',
  },
  ptera: {
    name: 'Pteranodon', short: 'Ptera', diet: 'fisch', temper: 'scheu', hp: 220, stamina: 300, dmg: 12, torpor: 160, weight: 120,
    walk: 2.0, run: 4, fly: 22, size: 2, aggro: 0, sight: 50, group: [1, 3], level: [1, 30], flyer: true,
    spawn: [[B.BEACH, 2], [B.MOUNTAIN, 2], [B.SNOW, 0.5]],
    tame: { mode: 'ko', foods: ['fisch_roh', 'fleisch_roh', 'zaehmfutter'], rate: 1.2 }, saddle: 'ptera', ride: { speedMul: 1.0, fly: true },
    drops: { fleisch_roh: 4, fell: 3 }, xp: 30, desc: 'Gleitet über Küsten und Klippen. Das erste Flugtier der Insel.',
  },
  spino: {
    name: 'Spinosaurus', short: 'Spino', diet: 'fisch', temper: 'jaeger', hp: 1900, stamina: 400, dmg: 62, torpor: 1500, weight: 620,
    walk: 3.0, run: 9.0, swim: 10, size: 6, aggro: 38, sight: 50, group: [1, 1], level: [5, 30], swimmer: true,
    spawn: [[B.SWAMP, 2], [B.JUNGLE, 0.6]], riverSpawn: true,
    tame: { mode: 'ko', foods: ['fisch_roh', 'fleisch_roh', 'edelfleisch_roh', 'zaehmfutter'], rate: 0.75 }, saddle: 'spino', ride: { speedMul: 1.0, swim: true },
    drops: { fleisch_roh: 36, fell: 20, edelfleisch_roh: 7, knochen: 9 }, xp: 230, desc: 'Lauert in Sümpfen und Flüssen. Schwimmt schnell.',
  },
  anky: {
    name: 'Ankylosaurus', short: 'Anky', diet: 'pflanzen', temper: 'revier', hp: 780, stamina: 300, dmg: 40, torpor: 600, weight: 520,
    walk: 2.0, run: 5.6, size: 4, aggro: 8, sight: 24, group: [1, 2], level: [1, 30], armored: 0.55,
    spawn: [[B.MOUNTAIN, 2], [B.TAIGA, 1.5], [B.VOLCANO, 1.5]],
    tame: { mode: 'ko', foods: ['beere', 'zaehmfutter'], rate: 1.0 }, saddle: 'anky', ride: { speedMul: 1.0, harvest: { rock: 5, metal: 5, crystal: 3 } },
    drops: { fleisch_roh: 16, fell: 9, edelfleisch_roh: 2, knochen: 4 }, xp: 60, desc: 'Gepanzert wie eine Burg. Zertrümmert Felsen und Erz.',
  },
  mammut: {
    name: 'Mammut', short: 'Mammut', diet: 'pflanzen', temper: 'revier', hp: 1200, stamina: 380, dmg: 46, torpor: 900, weight: 650,
    walk: 2.6, run: 7.4, size: 5, aggro: 14, sight: 34, group: [2, 4], level: [1, 30], fur: true,
    spawn: [[B.SNOW, 3], [B.TAIGA, 1.5]],
    tame: { mode: 'ko', foods: ['beere', 'zaehmfutter'], rate: 0.9 }, saddle: 'mammut', ride: { speedMul: 1.0, harvest: { tree: 7, thatch: 4 } },
    drops: { fleisch_roh: 26, fell: 12, wolle: 14, edelfleisch_roh: 4, knochen: 6 }, xp: 120, desc: 'Lebt in Herden im Schnee. Fällt Bäume im Vorbeigehen. Gibt Wolle.',
  },
  smilodon: {
    name: 'Säbelzahnkatze', short: 'Säbelzahn', diet: 'fleisch', temper: 'jaeger', hp: 420, stamina: 240, dmg: 26, torpor: 320, weight: 220,
    walk: 2.6, run: 12.0, size: 2, aggro: 34, sight: 42, group: [1, 2], level: [1, 30], fur: true,
    spawn: [[B.SNOW, 2], [B.TAIGA, 2], [B.MOUNTAIN, 1]],
    tame: { mode: 'ko', foods: ['fleisch_roh', 'edelfleisch_roh', 'zaehmfutter'], rate: 1.0 }, saddle: 'smilodon', ride: { speedMul: 1.0, jump: 8, harvest: { carcass: 3, hide: 4 } },
    drops: { fleisch_roh: 9, fell: 7, wolle: 3 }, xp: 45, desc: 'Lautloser Jäger der Berge. Springt weit und häutet Beute geschickt.',
  },
  fisch: {
    name: 'Fisch', short: 'Fisch', diet: 'fisch', temper: 'flucht', hp: 12, stamina: 50, dmg: 0, torpor: 10, weight: 5,
    walk: 2.5, run: 6, swim: 6, size: 0, aggro: 0, sight: 10, group: [3, 7], level: [1, 5], swimmer: true, waterOnly: true,
    spawn: [[B.OCEAN, 3]], riverSpawn: true,
    drops: { fisch_roh: 1 }, xp: 2, desc: 'Schwärme im flachen Meer und in Flüssen.',
  },
};

export const BOSSES = {
  narbenkoenig: { name: 'Narbenkönig', base: 'rex', hp: 32000, dmg: 170, scale: 1.7, level: 80, xp: 6000, title: 'Uralter Herrscher des Kraters' },
  frostriese: { name: 'Frostriese', base: 'mammut', hp: 26000, dmg: 130, scale: 1.8, level: 70, xp: 5000, title: 'Alpha der Eiswüste', summons: 'smilodon' },
};

// Wer jagt wen (Raubtiere greifen auch andere Tiere an)
export function isPrey(hunter, prey) {
  const H = SPECIES[hunter], P = SPECIES[prey];
  if (!H || !P || H.temper !== 'jaeger' || prey === hunter) return false;
  return P.size <= H.size + (hunter === 'rex' ? 2 : 0) && P.size > 0;
}

// Werte je Stufe (Wildtiere): +5 % Leben, +2,5 % Schaden pro Stufe
export function statsAt(sp, level, boss = null) {
  const S = SPECIES[sp];
  if (boss) {
    const Bo = BOSSES[boss];
    return { hp: Bo.hp, dmg: Bo.dmg, torpor: 1e9, stamina: 9999, weight: 9999, speed: 1.12 };
  }
  return {
    hp: Math.round(S.hp * (1 + 0.05 * (level - 1))),
    dmg: S.dmg * (1 + 0.025 * (level - 1)),
    torpor: Math.round(S.torpor * (1 + 0.06 * (level - 1))),
    stamina: Math.round(S.stamina * (1 + 0.03 * (level - 1))),
    weight: Math.round(S.weight * (1 + 0.02 * (level - 1))),
    speed: 1,
  };
}
