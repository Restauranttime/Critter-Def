// Alle Gegenstände, Rezepte und Baupläne von Urzeit.
// Zeiten in Sekunden (Echtzeit). Gewichte in kg.

export const CAT = { ROH: 'Rohstoffe', ESSEN: 'Nahrung', WERKZEUG: 'Werkzeuge', WAFFE: 'Waffen', MUNI: 'Munition', RUEST: 'Kleidung', SATTEL: 'Sättel', BAU: 'Bauen', MOEBEL: 'Einrichtung' };

export const ITEMS = {};
export const BLUEPRINTS = []; // {id, name, lvl, kp, items:[ids], known}

function item(id, name, cat, o = {}) {
  ITEMS[id] = { id, name, cat, w: 0.1, stack: 100, ...o };
  return ITEMS[id];
}

// ---------------- Rohstoffe ----------------
item('holz', 'Holz', CAT.ROH, { w: 0.4, stack: 150, desc: 'Grundstoff für fast alles. Brennt gut.', fuel: 30 });
item('stein', 'Stein', CAT.ROH, { w: 0.5, stack: 150, desc: 'Für Werkzeuge, Feuerstellen und Steinbauten.' });
item('faser', 'Faser', CAT.ROH, { w: 0.02, stack: 300, desc: 'Aus Pflanzen gezupft. Für Seile, Kleidung und Bögen.' });
item('stroh', 'Stroh', CAT.ROH, { w: 0.03, stack: 200, desc: 'Aus Bäumen und Büschen. Für Strohbauten und Fackeln.', fuel: 8 });
item('feuerstein', 'Feuerstein', CAT.ROH, { w: 0.05, stack: 150, desc: 'Scharfkantig. Für Klingen und Pfeilspitzen.' });
item('fell', 'Fell', CAT.ROH, { w: 0.1, stack: 150, desc: 'Von erlegten Tieren. Für Kleidung, Sättel und Schläuche.' });
item('wolle', 'Wolle', CAT.ROH, { w: 0.05, stack: 150, desc: 'Vom Mammut. Hält wunderbar warm.' });
item('metallerz', 'Metallerz', CAT.ROH, { w: 1.0, stack: 100, desc: 'Im Schmelzofen wird daraus Metall.' });
item('metall', 'Metallbarren', CAT.ROH, { w: 0.5, stack: 150, desc: 'Für Metallwerkzeuge, Waffen und Bauten.' });
item('obsidian', 'Obsidian', CAT.ROH, { w: 0.5, stack: 100, desc: 'Vulkanglas. Sehr scharf.' });
item('kristall', 'Kristall', CAT.ROH, { w: 0.3, stack: 100, desc: 'Klar und hart. Für Linsen.' });
item('schwefel', 'Schwefel', CAT.ROH, { w: 0.2, stack: 100, desc: 'Riecht nach faulen Eiern. Für Schwarzpulver.' });
item('holzkohle', 'Holzkohle', CAT.ROH, { w: 0.2, stack: 150, desc: 'Entsteht beim Verbrennen von Holz.', fuel: 60 });
item('schwarzpulver', 'Schwarzpulver', CAT.ROH, { w: 0.05, stack: 200, desc: 'Explosiv. Für Patronen.' });
item('knochen', 'Knochen', CAT.ROH, { w: 0.2, stack: 100, desc: 'Von großen Tieren.' });
item('ei', 'Dino-Ei', CAT.ROH, { w: 0.5, stack: 10, spoil: 1800, desc: 'Gelegt von gezähmten Tieren. Für Zähmfutter.' });

// ---------------- Nahrung ----------------
item('beere', 'Waldbeeren', CAT.ESSEN, { w: 0.01, stack: 100, spoil: 900, food: { food: 5, water: 1.5 }, taming: 1, desc: 'Süß und saftig. Pflanzenfresser lieben sie.' });
item('schlafbeere', 'Schlafbeeren', CAT.ESSEN, { w: 0.01, stack: 100, spoil: 900, food: { food: 0, water: -1, torpor: 7 }, narcotic: 7, desc: 'Machen müde. Hält betäubte Tiere im Schlaf.' });
item('wachbeere', 'Wachbeeren', CAT.ESSEN, { w: 0.01, stack: 100, spoil: 900, food: { food: 1, water: -3, torpor: -12, stamina: 10 }, desc: 'Machen hellwach.' });
item('fleisch_roh', 'Rohes Fleisch', CAT.ESSEN, { w: 0.1, stack: 40, spoil: 600, spoilTo: 'fleisch_verdorben', food: { food: 10, hp: -2 }, taming: 1, desc: 'Am Lagerfeuer braten! Raubtiere fressen es gern.' });
item('fleisch_gebraten', 'Gebratenes Fleisch', CAT.ESSEN, { w: 0.1, stack: 40, spoil: 1800, spoilTo: 'fleisch_verdorben', food: { food: 25, hp: 5 }, desc: 'Macht satt und heilt ein wenig.' });
item('edelfleisch_roh', 'Rohes Edelfleisch', CAT.ESSEN, { w: 0.1, stack: 20, spoil: 450, spoilTo: 'fleisch_verdorben', food: { food: 15, hp: -2 }, taming: 2.2, desc: 'Bestes Stück großer Tiere. Raubtiere zähmen damit viel schneller.' });
item('edelfleisch_gebraten', 'Gebratenes Edelfleisch', CAT.ESSEN, { w: 0.1, stack: 20, spoil: 1800, spoilTo: 'fleisch_verdorben', food: { food: 50, hp: 10 }, desc: 'Ein Festessen.' });
item('fisch_roh', 'Roher Fisch', CAT.ESSEN, { w: 0.1, stack: 40, spoil: 600, spoilTo: 'fleisch_verdorben', food: { food: 8, hp: -1 }, taming: 1.2, desc: 'Fischfresser lieben ihn.' });
item('fisch_gebraten', 'Gebratener Fisch', CAT.ESSEN, { w: 0.1, stack: 40, spoil: 1800, spoilTo: 'fleisch_verdorben', food: { food: 20, hp: 4 }, desc: 'Leicht und lecker.' });
item('fleisch_verdorben', 'Verdorbenes Fleisch', CAT.ESSEN, { w: 0.1, stack: 50, spoil: 3600, food: { food: 6, hp: -8, sick: true }, desc: 'Lieber nicht essen. Für Betäubungstrank.' });
item('zeitsplitter_feuer', 'Zeitsplitter der Glut', CAT.ROH, { w: 1, stack: 1, quest: true, desc: 'Aus dem Herzen des Narbenkönigs. In ihm flimmert Licht aus einer anderen Zeit.' });
item('zeitsplitter_eis', 'Zeitsplitter des Frostes', CAT.ROH, { w: 1, stack: 1, quest: true, desc: 'Vom Frostriesen. Kalt wie die Ewigkeit, und doch warm im Inneren.' });
item('zaehmfutter', 'Zähmfutter', CAT.ESSEN, { w: 0.2, stack: 20, spoil: 3600, taming: 4, desc: 'Jedes Tier liebt es. Zähmt am schnellsten.' });
item('wasserschlauch', 'Wasserschlauch (leer)', CAT.ESSEN, { w: 0.3, stack: 1, desc: 'Am Wasser füllen.' });
item('wasserschlauch_voll', 'Wasserschlauch', CAT.ESSEN, { w: 1.3, stack: 1, drink: 45, empties: 'wasserschlauch', desc: 'Frisches Wasser für unterwegs.' });
item('betaeubungstrank', 'Betäubungstrank', CAT.ESSEN, { w: 0.1, stack: 50, food: { food: 0, torpor: 30 }, narcotic: 30, desc: 'Hält betäubte Tiere lange im Schlaf.' });

// ---------------- Munition ----------------
item('steinpfeil', 'Steinpfeil', CAT.MUNI, { w: 0.05, stack: 100, ammo: { dmg: 22, ko: 0 } });
item('betaeubungspfeil', 'Betäubungspfeil', CAT.MUNI, { w: 0.06, stack: 100, ammo: { dmg: 9, ko: 70 }, desc: 'Betäubt Tiere, statt sie zu töten.' });
item('bolzen', 'Armbrustbolzen', CAT.MUNI, { w: 0.08, stack: 100, ammo: { dmg: 48, ko: 0 } });
item('betaeubungsbolzen', 'Betäubungsbolzen', CAT.MUNI, { w: 0.09, stack: 100, ammo: { dmg: 16, ko: 150 } });
item('patrone', 'Patrone', CAT.MUNI, { w: 0.03, stack: 100, ammo: { dmg: 60, ko: 0 } });
item('betaeubungspatrone', 'Betäubungspatrone', CAT.MUNI, { w: 0.03, stack: 100, ammo: { dmg: 20, ko: 260 } });

// ---------------- Werkzeuge und Waffen ----------------
// tool.kind: axe | pick | sickle | melee | spear | club | sling | bow | crossbow | gun | torch | shield | glass
// harvest: Ausbeute-Faktoren je Knotengruppe (tree, rock, metal, bush, fiber, crystal, carcass)
const T = (o) => ({ dur: 100, ...o });
item('steinaxt', 'Steinaxt', CAT.WERKZEUG, { w: 1.2, stack: 1, tool: T({ kind: 'axe', dmg: 12, ko: 0, range: 2.4, speed: 0.75, dur: 60, harvest: { tree: 3, rock: 1.2, carcass: 2, bush: 0.5, fiber: 0.5, metal: 0 } }), hold: 'einhand', desc: 'Fällt Bäume für Holz. Zerlegt Tiere für Fell.' });
item('steinpicke', 'Steinpicke', CAT.WERKZEUG, { w: 1.4, stack: 1, tool: T({ kind: 'pick', dmg: 10, ko: 0, range: 2.4, speed: 0.8, dur: 60, harvest: { tree: 1, thatch: 3, rock: 2.5, metal: 1, crystal: 1, carcass: 1.5, bush: 0.5, fiber: 0.5 } }), hold: 'einhand', desc: 'Bricht Stein, Feuerstein und Erz. Holt Stroh aus Bäumen.' });
item('metallaxt', 'Metallaxt', CAT.WERKZEUG, { w: 2.0, stack: 1, tool: T({ kind: 'axe', dmg: 24, range: 2.5, speed: 0.75, dur: 200, harvest: { tree: 7, rock: 2.2, carcass: 4, bush: 0.5, fiber: 0.5 } }), hold: 'einhand' });
item('metallpicke', 'Metallpicke', CAT.WERKZEUG, { w: 2.2, stack: 1, tool: T({ kind: 'pick', dmg: 20, range: 2.5, speed: 0.8, dur: 200, harvest: { tree: 2, thatch: 6, rock: 5, metal: 4, crystal: 3, carcass: 3, bush: 0.5, fiber: 0.5 } }), hold: 'einhand' });
item('sichel', 'Sichel', CAT.WERKZEUG, { w: 0.8, stack: 1, tool: T({ kind: 'sickle', dmg: 10, range: 2.2, speed: 0.6, dur: 80, harvest: { fiber: 3, bush: 2, carcass: 2.5, hide: 3, tree: 0.3 } }), hold: 'einhand', desc: 'Schneidet viel Faser und Beeren. Häutet besonders gut.' });
item('machete', 'Machete', CAT.WAFFE, { w: 1.2, stack: 1, tool: T({ kind: 'melee', dmg: 34, range: 2.6, speed: 0.55, dur: 200, harvest: { fiber: 2, bush: 1.5, carcass: 3, hide: 2 } }), hold: 'einhand' });
item('speer', 'Speer', CAT.WAFFE, { w: 1.5, stack: 1, tool: T({ kind: 'spear', dmg: 22, range: 3.2, speed: 0.85, dur: 40, throwDmg: 40, harvest: { carcass: 1, fiber: 0.2 } }), hold: 'zweihand', desc: 'Stechen oder werfen (Zielen gedrückt halten).' });
item('keule', 'Holzkeule', CAT.WAFFE, { w: 1.3, stack: 1, tool: T({ kind: 'club', dmg: 6, ko: 24, range: 2.4, speed: 0.8, dur: 70 }), hold: 'einhand', desc: 'Betäubt kleine Tiere und Menschen.' });
item('schleuder', 'Schleuder', CAT.WAFFE, { w: 0.3, stack: 1, tool: T({ kind: 'sling', dmg: 5, ko: 22, range: 40, speed: 0.9, dur: 80, ammo: ['stein'] }), hold: 'wurf', desc: 'Verschießt Steine. Betäubt aus der Ferne.' });
item('bogen', 'Bogen', CAT.WAFFE, { w: 1.0, stack: 1, tool: T({ kind: 'bow', dmg: 1, range: 70, speed: 1.1, dur: 90, ammo: ['steinpfeil', 'betaeubungspfeil'] }), hold: 'bogen', desc: 'Mit Betäubungspfeilen das wichtigste Zähm-Werkzeug.' });
item('armbrust', 'Armbrust', CAT.WAFFE, { w: 3.5, stack: 1, tool: T({ kind: 'crossbow', dmg: 1, range: 100, speed: 1.7, dur: 140, ammo: ['bolzen', 'betaeubungsbolzen'] }), hold: 'schusswaffe' });
item('revolver', 'Revolver', CAT.WAFFE, { w: 1.6, stack: 1, tool: T({ kind: 'gun', dmg: 1, range: 90, speed: 0.45, mag: 6, reload: 2.4, dur: 180, ammo: ['patrone', 'betaeubungspatrone'] }), hold: 'schusswaffe' });
item('gewehr', 'Jagdgewehr', CAT.WAFFE, { w: 4.2, stack: 1, tool: T({ kind: 'gun', dmg: 2.4, range: 180, speed: 1.2, mag: 5, reload: 3.2, dur: 220, scope: true, ammo: ['patrone', 'betaeubungspatrone'] }), hold: 'schusswaffe' });
item('fackel', 'Fackel', CAT.WERKZEUG, { w: 0.5, stack: 1, tool: T({ kind: 'torch', dmg: 8, range: 2.2, speed: 0.8, dur: 240, light: true, warmth: 6 }), hold: 'fackel', desc: 'Licht und Wärme in der Nacht.' });
item('holzschild', 'Holzschild', CAT.WAFFE, { w: 3.0, stack: 1, tool: T({ kind: 'shield', block: 0.65, dur: 150 }), hold: 'einhand' });
item('fernglas', 'Fernglas', CAT.WERKZEUG, { w: 0.6, stack: 1, tool: T({ kind: 'glass', zoom: 4 }), hold: 'einhand', desc: 'Zeigt Art und Stufe weit entfernter Tiere.' });

// ---------------- Kleidung ----------------
const SLOT_NAME = { kopf: 'Kopf', brust: 'Oberteil', haende: 'Handschuhe', beine: 'Hose', fuesse: 'Schuhe' };
const SLOT_SHARE = { kopf: 0.15, brust: 0.35, haende: 0.1, beine: 0.28, fuesse: 0.12 };
const SETS = {
  stoff: { name: 'Faser', def: 10, cold: 4, heat: 2, w: 0.6, cost: (s) => ({ faser: Math.round(80 * SLOT_SHARE[s]) + 6 }) },
  fell: { name: 'Fell', def: 40, cold: 10, heat: 3, w: 1.4, cost: (s) => ({ fell: Math.round(36 * SLOT_SHARE[s]) + 4, faser: Math.round(30 * SLOT_SHARE[s]) + 4 }) },
  pelz: { name: 'Pelz', def: 50, cold: 30, heat: -6, w: 2.2, cost: (s) => ({ wolle: Math.round(40 * SLOT_SHARE[s]) + 5, fell: Math.round(30 * SLOT_SHARE[s]) + 4, faser: 8 }) },
  metall: { name: 'Metall', def: 110, cold: 4, heat: -4, w: 5.5, cost: (s) => ({ metall: Math.round(70 * SLOT_SHARE[s]) + 6, fell: Math.round(20 * SLOT_SHARE[s]) + 3 }) },
};
const SET_WORD = { kopf: ['mütze', 'kappe', 'mütze', 'helm'], brust: ['hemd', 'weste', 'mantel', 'harnisch'], haende: ['handschuhe', 'handschuhe', 'fäustlinge', 'handschuhe'], beine: ['hose', 'hose', 'hose', 'beinschienen'], fuesse: ['schuhe', 'stiefel', 'stiefel', 'stiefel'] };
Object.entries(SETS).forEach(([set, S], si) => {
  for (const slot of Object.keys(SLOT_NAME)) {
    const word = SET_WORD[slot][si];
    item(`${set}_${slot}`, `${S.name}${word}`, CAT.RUEST, {
      w: +(S.w * SLOT_SHARE[slot] * 2.5).toFixed(2), stack: 1,
      armor: { slot, set, def: Math.round(S.def * SLOT_SHARE[slot] * 2.5), cold: S.cold * SLOT_SHARE[slot] * 2.5, heat: S.heat * SLOT_SHARE[slot] * 2.5, dur: 60 + S.def },
      recipe: { in: S.cost(slot), time: 3 },
    });
  }
});

// ---------------- Sättel ----------------
const SADDLES = {
  raptor: ['Raptor', { fell: 15, faser: 20 }, null],
  parasaur: ['Parasaurolophus', { fell: 15, faser: 20 }, null],
  trike: ['Triceratops', { fell: 25, faser: 25, holz: 10 }, null],
  ptera: ['Pteranodon', { fell: 25, faser: 30 }, null],
  stego: ['Stegosaurus', { fell: 35, faser: 30, holz: 15 }, null],
  smilodon: ['Säbelzahnkatze', { fell: 30, faser: 25 }, null],
  anky: ['Ankylosaurus', { fell: 35, faser: 25, metall: 10 }, 'werkbank'],
  mammut: ['Mammut', { fell: 45, faser: 40, holz: 20 }, null],
  rex: ['Tyrannosaurus', { fell: 80, faser: 60, metall: 30 }, 'werkbank'],
  spino: ['Spinosaurus', { fell: 70, faser: 50, metall: 30 }, 'werkbank'],
  brachio: ['Brachiosaurus', { holz: 250, fell: 80, faser: 120, metall: 40 }, 'werkbank'],
};
for (const [sp, [nm, cost, st]] of Object.entries(SADDLES)) {
  item(`sattel_${sp}`, `${nm}-Sattel`, CAT.SATTEL, { w: Math.round(Object.values(cost).reduce((a, b) => a + b, 0) * 0.04 * 10) / 10, stack: 1, saddle: sp, recipe: { in: cost, time: 6, station: st } });
}

// ---------------- Bauteile ----------------
export const MATERIALS = {
  stroh: { name: 'Stroh', hp: 180, base: { holz: 5, stroh: 10, faser: 5 } },
  holz: { name: 'Holz', hp: 1400, base: { holz: 28, stroh: 5, faser: 6 } },
  stein: { name: 'Stein', hp: 4500, base: { stein: 32, holz: 8, stroh: 4 } },
  metall: { name: 'Metall', hp: 13000, base: { metall: 18, stein: 8 } },
};
export const PIECES = {
  fundament: { name: 'Fundament', m: 1.0 },
  wand: { name: 'Wand', m: 0.7 },
  tuerrahmen: { name: 'Türrahmen', m: 0.6 },
  tuer: { name: 'Tür', m: 0.35 },
  fensterwand: { name: 'Fensterwand', m: 0.6 },
  decke: { name: 'Decke', m: 0.7 },
  saeule: { name: 'Säule', m: 0.3 },
  rampe: { name: 'Treppe', m: 0.7 },
  dach: { name: 'Dachschräge', m: 0.6 },
  torrahmen: { name: 'Torrahmen', m: 1.6 },
  tor: { name: 'Tor', m: 1.3 },
};
for (const [mat, M] of Object.entries(MATERIALS)) {
  for (const [pc, P] of Object.entries(PIECES)) {
    const cost = {};
    for (const [k, v] of Object.entries(M.base)) cost[k] = Math.max(1, Math.ceil(v * P.m));
    item(`${mat}_${pc}`, `${M.name}-${P.name}`.replace('Stroh-', 'Stroh').replace('Holz-', 'Holz').replace('Stein-', 'Stein').replace('Metall-', 'Metall').replace(/^(Stroh|Holz|Stein|Metall)(.)/, (a, m, c) => m + c.toLowerCase()),
      CAT.BAU, { w: 2, stack: 50, build: { mat, piece: pc, hp: Math.round(M.hp * Math.max(0.4, P.m)) }, recipe: { in: cost, time: 1.2 } });
  }
}

// ---------------- Einrichtung ----------------
const M = (id, name, cost, o = {}) => item(id, name, CAT.MOEBEL, { w: 4, stack: 10, build: { piece: id, hp: o.hp || 600, ...o.build }, recipe: { in: cost, time: o.time || 3, station: o.station || null }, desc: o.desc });
M('lagerfeuer', 'Lagerfeuer', { stein: 12, holz: 4, stroh: 10, feuerstein: 1 }, { desc: 'Brät Fleisch, spendet Licht und Wärme. Mit Holz oder Stroh füttern. Aus Holz wird Holzkohle.' });
M('schlafsack', 'Schlafsack', { faser: 30, fell: 6, stroh: 15 }, { desc: 'Einmal darin aufwachen, dann ist er verbraucht.' });
M('bett', 'Bett', { holz: 30, faser: 50, fell: 20, stroh: 40 }, { desc: 'Hier wachst du nach dem Tod wieder auf.' });
M('kiste_klein', 'Holzkiste', { holz: 25, faser: 10 }, { desc: 'Lager für 30 Gegenstände.' });
M('kiste_gross', 'Große Kiste', { holz: 70, faser: 30, stein: 20 }, { desc: 'Lager für 80 Gegenstände.' });
M('moerser', 'Mörser', { stein: 60, holz: 10 }, { desc: 'Zerstößt Beeren zu Betäubungstrank und mischt Schwarzpulver.' });
M('kochtopf', 'Kochtopf', { stein: 60, holz: 20, feuerstein: 10, fell: 4 }, { desc: 'Über dem Feuer: Zähmfutter kochen.' });
M('schmelzofen', 'Schmelzofen', { stein: 120, holz: 40, fell: 6, feuerstein: 12 }, { desc: 'Schmilzt Metallerz zu Metall. Braucht Holz oder Holzkohle.' });
M('werkbank', 'Werkbank', { metall: 40, holz: 80, stein: 60, fell: 20 }, { desc: 'Für Metallwerkzeuge, Feuerwaffen und große Sättel.', time: 6 });
M('wandfackel', 'Wandfackel', { holz: 4, stroh: 4, feuerstein: 2 }, { desc: 'Licht für dein Lager.' });
M('futtertrog', 'Futtertrog', { holz: 60, stroh: 30 }, { desc: 'Gezähmte Tiere in der Nähe fressen daraus.' });
M('regentonne', 'Regentonne', { holz: 40, fell: 4, faser: 10 }, { desc: 'Sammelt Regenwasser. Zum Trinken und Schläuche füllen.' });
M('beet', 'Beet', { holz: 20, stein: 20, faser: 20 }, { desc: 'Pflanze Beeren an, sie wachsen nach.' });

// ---------------- Rezepte für Werkzeuge usw. ----------------
const R = (id, inp, o = {}) => { ITEMS[id].recipe = { in: inp, time: o.time || 2, station: o.station || null, out: o.out || 1 }; };
R('steinaxt', { holz: 2, feuerstein: 1, faser: 8 });
R('steinpicke', { holz: 2, stein: 2, faser: 8 });
R('fackel', { holz: 1, stroh: 3, feuerstein: 1 });
R('speer', { holz: 3, feuerstein: 2, faser: 12 });
R('keule', { holz: 6, faser: 8 });
R('schleuder', { holz: 2, faser: 20, fell: 2 });
R('bogen', { holz: 3, faser: 35, feuerstein: 1 }, { time: 4 });
R('steinpfeil', { holz: 1, feuerstein: 1, stroh: 2 }, { out: 2, time: 1 });
R('betaeubungspfeil', { steinpfeil: 1, betaeubungstrank: 1 }, { time: 1 });
R('sichel', { holz: 2, feuerstein: 3, faser: 5 });
R('wasserschlauch', { fell: 4, faser: 10 });
R('holzschild', { holz: 20, fell: 6, faser: 10 }, { time: 3 });
R('betaeubungstrank', { schlafbeere: 6 }, { station: 'moerser', time: 3 });
R('schwarzpulver', { holzkohle: 1, schwefel: 1 }, { station: 'moerser', out: 2, time: 2 });
R('zaehmfutter', { ei: 1, beere: 10, fleisch_roh: 2, faser: 5 }, { station: 'kochtopf', time: 20 });
R('metallaxt', { metall: 4, holz: 4, fell: 2 }, { station: 'werkbank', time: 4 });
R('metallpicke', { metall: 5, holz: 4, fell: 2 }, { station: 'werkbank', time: 4 });
R('machete', { metall: 6, fell: 2, holz: 2 }, { station: 'werkbank', time: 4 });
R('armbrust', { metall: 8, holz: 15, faser: 30 }, { station: 'werkbank', time: 6 });
R('bolzen', { metall: 1, holz: 2, feuerstein: 1 }, { station: 'werkbank', out: 2, time: 1 });
R('betaeubungsbolzen', { bolzen: 1, betaeubungstrank: 2 }, { station: 'werkbank', time: 1 });
R('fernglas', { kristall: 4, metall: 3, fell: 2 }, { station: 'werkbank', time: 4 });
R('revolver', { metall: 25, holz: 6, fell: 3 }, { station: 'werkbank', time: 8 });
R('gewehr', { metall: 50, holz: 15, fell: 6, kristall: 2 }, { station: 'werkbank', time: 10 });
R('patrone', { metall: 1, schwarzpulver: 3 }, { station: 'werkbank', out: 5, time: 1 });
R('betaeubungspatrone', { patrone: 1, betaeubungstrank: 3 }, { station: 'werkbank', time: 1 });

// Ofen-, Feuer- und Kochrezepte (laufen über Zeit in der Station, solange Brennstoff da ist)
export const COOKING = {
  lagerfeuer: [
    { in: 'fleisch_roh', out: 'fleisch_gebraten', time: 12 },
    { in: 'edelfleisch_roh', out: 'edelfleisch_gebraten', time: 16 },
    { in: 'fisch_roh', out: 'fisch_gebraten', time: 10 },
  ],
  schmelzofen: [
    { in: 'metallerz', n: 2, out: 'metall', time: 6 },
  ],
};
// Brennstoff: Holz im Lagerfeuer/Ofen ergibt nebenbei Holzkohle
export const CHARCOAL_FROM_WOOD = 0.5;

// ---------------- Baupläne (Freischaltung mit Stufe + Wissenspunkten) ----------------
function bp(id, name, lvl, kp, items, known = false) { BLUEPRINTS.push({ id, name, lvl, kp, items, known }); }
const pieces = (mat) => Object.keys(PIECES).map((p) => `${mat}_${p}`);
const armor = (set) => ['kopf', 'brust', 'haende', 'beine', 'fuesse'].map((s) => `${set}_${s}`);
bp('steinaxt', 'Steinaxt', 1, 0, ['steinaxt'], true);
bp('steinpicke', 'Steinpicke', 1, 0, ['steinpicke'], true);
bp('fackel', 'Fackel', 1, 0, ['fackel'], true);
bp('lagerfeuer', 'Lagerfeuer', 1, 0, ['lagerfeuer'], true);
bp('speer', 'Speer', 2, 2, ['speer']);
bp('stoff', 'Faserkleidung', 2, 3, armor('stoff'));
bp('strohbau', 'Strohbau', 3, 4, pieces('stroh'));
bp('schlafsack', 'Schlafsack', 3, 2, ['schlafsack']);
bp('kiste_klein', 'Holzkiste', 4, 3, ['kiste_klein']);
bp('keule', 'Holzkeule', 4, 3, ['keule']);
bp('wasserschlauch', 'Wasserschlauch', 4, 3, ['wasserschlauch']);
bp('schleuder', 'Schleuder', 5, 4, ['schleuder']);
bp('moerser', 'Mörser & Betäubungstrank', 5, 5, ['moerser', 'betaeubungstrank']);
bp('sichel', 'Sichel', 6, 4, ['sichel']);
bp('holzbau', 'Holzbau', 7, 8, pieces('holz'));
bp('bogen', 'Bogen & Steinpfeile', 8, 6, ['bogen', 'steinpfeil']);
bp('fell', 'Fellrüstung', 8, 6, armor('fell'));
bp('regentonne', 'Regentonne', 9, 3, ['regentonne']);
bp('betaeubungspfeil', 'Betäubungspfeil', 10, 6, ['betaeubungspfeil']);
bp('kochtopf', 'Kochtopf & Zähmfutter', 10, 6, ['kochtopf', 'zaehmfutter']);
bp('sattel_parasaur', 'Parasaurolophus-Sattel', 10, 5, ['sattel_parasaur']);
bp('sattel_raptor', 'Raptor-Sattel', 12, 7, ['sattel_raptor']);
bp('futtertrog', 'Futtertrog', 12, 5, ['futtertrog']);
bp('holzschild', 'Holzschild', 13, 4, ['holzschild']);
bp('bett', 'Bett', 14, 6, ['bett']);
bp('wandfackel', 'Wandfackel', 14, 3, ['wandfackel']);
bp('kiste_gross', 'Große Kiste', 15, 6, ['kiste_gross']);
bp('beet', 'Beet', 15, 5, ['beet']);
bp('sattel_trike', 'Triceratops-Sattel', 16, 8, ['sattel_trike']);
bp('schmelzofen', 'Schmelzofen', 16, 8, ['schmelzofen']);
bp('werkbank', 'Werkbank', 18, 10, ['werkbank']);
bp('metallwerkzeug', 'Metallaxt & Metallpicke', 18, 8, ['metallaxt', 'metallpicke']);
bp('machete', 'Machete', 19, 5, ['machete']);
bp('steinbau', 'Steinbau', 20, 12, pieces('stein'));
bp('pelz', 'Pelzkleidung', 20, 8, armor('pelz'));
bp('sattel_ptera', 'Pteranodon-Sattel', 22, 10, ['sattel_ptera']);
bp('armbrust', 'Armbrust & Bolzen', 22, 10, ['armbrust', 'bolzen', 'betaeubungsbolzen']);
bp('sattel_stego', 'Stegosaurus-Sattel', 24, 10, ['sattel_stego']);
bp('fernglas', 'Fernglas', 24, 4, ['fernglas']);
bp('schwarzpulver', 'Schwarzpulver', 26, 6, ['schwarzpulver']);
bp('revolver', 'Revolver & Patronen', 27, 12, ['revolver', 'patrone', 'betaeubungspatrone']);
bp('sattel_smilodon', 'Säbelzahn-Sattel', 28, 10, ['sattel_smilodon']);
bp('sattel_anky', 'Ankylosaurus-Sattel', 30, 12, ['sattel_anky']);
bp('metall', 'Metallrüstung', 30, 14, armor('metall'));
bp('sattel_mammut', 'Mammut-Sattel', 32, 12, ['sattel_mammut']);
bp('metallbau', 'Metallbau', 35, 16, pieces('metall'));
bp('gewehr', 'Jagdgewehr', 35, 16, ['gewehr']);
bp('sattel_rex', 'Tyrannosaurus-Sattel', 45, 16, ['sattel_rex']);
bp('sattel_brachio', 'Brachiosaurus-Plattform', 45, 16, ['sattel_brachio']);
bp('sattel_spino', 'Spinosaurus-Sattel', 50, 18, ['sattel_spino']);

// Gegenstand → Bauplan
export const ITEM_BP = {};
for (const b of BLUEPRINTS) for (const id of b.items) ITEM_BP[id] = b;

// Stufen
export const MAX_LEVEL = 60;
export function xpForLevel(l) { return Math.round(30 * Math.pow(l, 1.75)); } // nötige Gesamt-EP für Stufe l+1
export function kpForLevel(l) { return 6 + Math.floor(l / 6) * 2; }           // Wissenspunkte beim Erreichen von Stufe l

export const isFood = (id) => !!ITEMS[id]?.food;
export const itemName = (id) => ITEMS[id]?.name || id;
