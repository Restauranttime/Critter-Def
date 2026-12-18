# Urzeit – Bauplan und Schnittstellen

Urzeit ist ein **eigenes** Dino-Survival-Spiel in 3D fürs iPhone (Ziel: iPhone 17 Pro Max, Safari, Querformat, 60 fps).
Gespielt wird in der 3. Person oder in der Ich-Sicht auf einer großen, prozedural erzeugten Insel.
Es ist ein Original im Survival-Genre: **keine** Namen, Kreaturen-Designs, Karten, Begriffe, Oberflächen, Logos oder Musik
aus anderen Spielen nachbauen (insbesondere nichts aus ARK). Echte Tierarten (T-Rex, Triceratops, Mammut usw.) sind
erlaubt, ihr Aussehen orientiert sich an der echten Paläontologie und an unserem eigenen Stil.

## Geschichte und Stil
* Man ist 1912 (oder heute, das bleibt offen) durch einen **Zeitriss** auf eine urzeitliche Insel gefallen.
  Eine verschollene Forscher-Expedition von 1912 hat Lager und **Tagebuchseiten** hinterlassen.
  Am Ende findet man den Weg zurück durch den Riss (oder bleibt).
* Bosse: **Narbenkönig** (uralter, riesiger, vernarbter Tyrannosaurus im Vulkankrater, Endboss) und
  **Frostriese** (riesiges Alpha-Mammut auf dem Frostfeld im Schneegebirge, ruft Säbelzahnkatzen).
* Grafik: **möglichst realistisch**: natürliches Sonnenlicht mit Schatten, Dunst/Nebel in der Ferne,
  wogendes Gras, spiegelndes Wasser, Tag und Nacht, natürliche Farben. Gefühl: dicht, wild, groß, gefährlich.
* Oberfläche: eigener Stil „Expeditions-Feldbuch 1912“: dunkles Leder, gealtertes Papier, Messing, Tinte,
  klare moderne Lesbarkeit. Schrift: Georgia/serif für Überschriften, System-Sans für Werte.
* Sprache im Spiel: Deutsch (du-Form).

## Technik
* Ein Ordner `urzeit/`, Quellcode in `urzeit/src/`, gebündelt mit esbuild in **eine** Datei `../urzeit.html`.
  * `node build.mjs` → `../urzeit.html` (verkleinert)
  * `node build.mjs --dev` → `dist/urzeit-dev.html`
  * `node build.mjs --entry src/tests/xyz.js --out dist/xyz.html` → eigene Testseite
* Three.js 0.187 (`import * as THREE from 'three'`, Zusatzmodule über `three/addons/...`). WebGL2, `WebGLRenderer`.
* **Keine externen Dateien, kein Netz**: alle Modelle, Texturen, Geräusche und Musik werden im Code erzeugt
  (Geometrie, Canvas-Texturen, Shader, WebAudio).
* Screenshots zum Prüfen: `node tools/shot.mjs dist/xyz.html dist/xyz.png "query" 20000`
  (Chromium mit Software-Grafik: langsam, fps im Test sind nicht aussagekräftig).
* Koordinaten: x = Osten, z = Süden (Norden = −z), y = oben, Meter. Meeresspiegel y = 0. Welt von −2048 bis +2048.
* **Blickrichtung aller Modelle: lokal −Z** (wie die Kamera). `root.rotation.y = yaw` ergibt
  Vorwärts = (−sin yaw, 0, −cos yaw). Füße/Boden bei lokal y = 0.
* Leistungsbudget gesamt (iPhone 17 Pro Max): ≤ 1,5 Mio. Dreiecke, ≤ 350 Draw Calls pro Bild inkl. Schatten.
  Instancing für alles, was oft vorkommt. Detailstufen (LOD) nach Entfernung. Materialien und Texturen teilen.

## Dateien und wer sie besitzt
| Bereich | Dateien | Besitzer |
|---|---|---|
| Kern | `src/core/engine.js`, `input.js`, `noise.js`, `src/main.js`, `src/shell.html`, `build.mjs` | Hauptentwickler |
| Inselerzeugung | `src/world/gen.js` | Hauptentwickler |
| Gelände-Kacheln | `src/world/terrain.js` | Hauptentwickler (Landschafts-Agent darf Attribute ergänzen) |
| Landschaftsgrafik | `src/world/sky.js`, `water.js`, `vegetation.js`, `terrainMaterial.js`, `src/core/post.js`, `src/world/tex/*` | Landschafts-Agent |
| Tiere | `src/creatures/models.js`, `src/creatures/anim.js`, `src/creatures/parts/*` | Tier-Agent |
| Spielfigur | `src/player/avatar.js`, `src/player/avatar/*` | Figur-Agent |
| Bauteile, Gegenstände, Icons | `src/game/models/*`, `src/ui/icons.js` | Objekt-Agent |
| Ton und Musik | `src/audio/*` | Ton-Agent |
| Spielsysteme, Oberfläche | `src/game/*` (außer `models/`), `src/ui/*` (außer `icons.js`), `src/player/controller.js` | Hauptentwickler |
| Testseiten | `src/tests/<bereich>.js` | jeweiliger Agent |

Agenten committen nicht; sie ändern nur ihre eigenen Dateien (und legen eigene Testseiten an).

## Kern-Schnittstellen (gibt es schon)
```js
// src/core/engine.js
engine.renderer, engine.scene, engine.camera (PerspectiveCamera, rotation.order 'YXZ'), engine.time
engine.q            // Qualitätsstufe: { dpr, shadow (Schattenkarten-Größe), view (Sichtweite m), grass (0..1 Dichte), post (bool), msaa }
engine.qualityName  // 'niedrig' | 'mittel' | 'hoch'
engine.add(fn)      // fn(dt, t) jede Runde (dt = 0 bei Pause)
engine.renderHook   // optional: (dt) => eigenes Rendern (Nachbearbeitung). Standard: renderer.render(scene, camera)
engine.onQuality    // Array von fn(q, name), wird bei Qualitätswechsel gerufen
engine.onResize     // Array von fn(w, h)

// src/world/gen.js
const world = await generateWorld(seed, onProgress)
world.heightAt(x,z), world.normalAt(x,z,out), world.slopeAt(x,z), world.biomeAt(x,z) // BIOME.*
world.waterAt(x,z)     // Höhe der Wasseroberfläche (Meer 0, Flüsse/Seen höher). Wasser ist da, wo waterAt > heightAt.
world.isWater(x,z), world.baseTemperature(x,z,y), world.lavaAt(x,z)
world.h / world.water / world.biome  // Float32Array/Uint8Array, Raster N=2049, Zelle world.cell = 2 m, Index j*N+i, x = -2048 + i*2
world.riverDist        // Float32Array, Abstand zur nächsten Flussmitte (für Uferbewuchs, Schilf)
world.rivers           // [{name, pts:[{x,z,y (Wasserhöhe), w (halbe Breite), d (Tiefe)}]}]
world.lakes            // [{name,x,z,r,level,depth}]
world.volcano          // {x,z,r,h,crater,floor,lavaLevel}  Lava: Scheibe mit Radius 46 m um die Mitte
world.swamp, world.plateau
world.nodes            // {count, kind:Uint8Array, x,y,z,rot,scale:Float32Array, variant:Uint8Array (0..3)}
world.nodeAlive        // Uint8Array (1 = steht, 0 = abgebaut) – wird vom Spiel gesetzt
world.forNodesNear(x,z,r, fn(i, d2))
world.pois             // {spawns:[{name,x,y,z}], notes:[{name,x,y,z}] (Expeditionslager), bosses:[{id,name,x,y,z}]}
NODE.*                 // Knotenarten, siehe gen.js: Bäume 1–9, Büsche 20–21, Felsen 30–35, Aufsammelbares 41–43
BIOME.*                // OCEAN, BEACH, GRASS, FOREST, JUNGLE, SWAMP, MOUNTAIN, SNOW, VOLCANO, TAIGA

// src/world/terrain.js
const terrain = new Terrain(world, scene); terrain.update(camera); terrain.setMaterial(mat)
// Ecken-Attribute: position, normal, color (Platzhalter), bioA (vec4: Gras, Wald, Dschungel, Sumpf), bioB (vec4: Sand, Fels, Schnee, Vulkanasche)
```

## Landschaftsgrafik (Landschafts-Agent)
```js
// src/world/sky.js
const sky = new Sky(engine)            // legt Himmel, Sonne (DirectionalLight mit Schatten, folgt der Kamera), Mond, Sterne, Wolken, Hemisphärenlicht, scene.fog an
sky.update(dt, { time /* Tageszeit 0..24 */, camera, weather: { cloud: 0..1, rain: 0..1, fog: 0..1 }, underwater: bool, inCave: bool })
sky.sunDir (Vector3, zur Sonne), sky.dayFactor (0 Nacht .. 1 Tag), sky.sun (DirectionalLight), sky.lightLevel (0..1, für KI/Gameplay)

// src/world/terrainMaterial.js
terrain.setMaterial(createTerrainMaterial(engine, world))  // Splatting aus bioA/bioB + Steigung + Höhe, Detailtexturen, Triplanar an Klippen

// src/world/vegetation.js
const veg = new Vegetation(engine, world)  // rendert ALLE world.nodes (Bäume, Büsche, Felsen, Erze, Aufsammelbares) + Gras/Bodenbewuchs/Schilf
veg.update(dt, camera)
veg.setNodeVisible(i, bool)  // abgebaut / nachgewachsen
veg.hit(i, strength)         // kurzes Wackeln/Splittern beim Schlagen
veg.fell(i)                  // Baum fällt um (Animation), danach unsichtbar
veg.pick(ray, maxDist) → i | -1   // optional: welcher Knoten wird angeschaut (sonst macht das Spiel es selbst)

// src/world/water.js
const water = new Water(engine, world, sky) // Meer mit Wellen + Brandung, Flüsse/Seen aus world.water, Wasserfälle, Lava im Krater, Unterwasser-Effekt
water.update(dt, camera, { underwater })

// src/core/post.js
const post = new Post(engine, sky)  // engine.renderHook = (dt) => post.render(dt). Bloom, Farbabstimmung, leichte Vignette, Lichtstrahlen; je nach engine.q.post
```

## Tiere (Tier-Agent)
Arten (ID → Name, ungefähre Länge/Höhe als Erwachsener):
`hypsi` Hypsilophodon (2 m, kleiner flinker Pflanzenfresser, Startfutter) ·
`raptor` Raptor (Utahraptor, 5 m, gefiedert, Rudeljäger, Reittier) ·
`trike` Triceratops (8 m) · `stego` Stegosaurus (8 m) · `brachio` Brachiosaurus (22 m lang, 12 m hoch) ·
`parasaur` Parasaurolophus (9 m, Kamm, schnell) · `rex` Tyrannosaurus (12 m) ·
`ptera` Pteranodon (Spannweite 6 m, fliegt, Reittier) · `spino` Spinosaurus (14 m, Segel, halb im Wasser) ·
`anky` Ankylosaurus (7 m, Panzer, Keulenschwanz) · `mammut` Wollhaarmammut (4 m Schulterhöhe) ·
`smilodon` Säbelzahnkatze (2,5 m) · dazu `fisch` (kleine Fische im Meer/Fluss, Schwarm).
Bosse als Variante: `rex` mit `{boss:'narbenkoenig'}` (×1,7, Narben, dunkel, zerfetzte Haut), `mammut` mit `{boss:'frostriese'}` (×1,8, weißes Frostfell, riesige Stoßzähne, Eis).
```js
// src/creatures/models.js
const c = createCreature(speciesId, { seed, scale /* 1 = erwachsen, 0.3 Baby */, saddle: false, boss: null })
c.root                  // Object3D, Füße bei y=0, schaut nach −Z
c.update(dt, state)     // state siehe unten
c.setSaddle(bool)
c.info = { length, height, radius /* Kollision */, mountOffset: Vector3 /* Sitzpunkt lokal */, head: Object3D, biteOffset: Vector3 (lokal), eyeHeight,
           attack: { duration, hitAt /* Anteil 0..1 */ }, attack2?: {...}, canFly, canSwim, quadruped }
c.dispose()
// state:
{ speed /* m/s über Grund */, turn /* rad/s */, action: 'idle'|'move'|'attack'|'attack2'|'eat'|'drink'|'roar'|'sleep'|'ko'|'dead'|'swim'|'fly'|'takeoff'|'land',
  actionTime /* s seit Beginn */, look: Vector3|null /* Kopf schaut dorthin */, ground: (x,z)=>y /* für Fuß-IK */, pitch, hurt: 0..1, wet: bool }
```
Alles prozedural: Körper aus Querschnitten entlang der Wirbelsäule, Skinning mit Knochen, Laufzyklen
(Schritt, Trab, Rennen), Fuß-IK auf dem Gelände, Schwanz mit Nachschwingen, Atmen, Blinzeln, Kopfdrehen.
Haut als Canvas-Textur (Schuppen, Streifen, Flecken, Federn) mit Farbvarianten über `seed`.
LOD: nah ≤ 12 000 Dreiecke (Brachio/Rex/Bosse ≤ 20 000), fern ≤ 3 000.

## Spielfigur (Figur-Agent)
```js
// src/player/avatar.js
const av = createAvatar(look)  // look: { sex:'m'|'w', skin:0..1 (hell→dunkel), hair:0..5, hairColor:'#hex', beard:0..4, height:0.9..1.1, build:0..1, face:0..3, eyes:'#hex' }
av.root, av.setLook(look)
av.setEquipment({ head, chest, hands, legs, feet })  // Rüstungs-IDs (siehe Gegenstände) oder null; sichtbar am Körper
av.setHeld(object3D | null)    // Gegenstand in die rechte Hand (Modell vom Objekt-Agent: createItemModel)
av.update(dt, state)  // { speed, onGround, swimming, underwater, crouch, sprint, action, actionTime, aimPitch, riding: bool, dead: bool }
// action: 'idle'|'attack'|'harvest'|'aim'|'shoot'|'throw'|'eat'|'drink'|'build'|'jump'|'fall'|'sleep'|'ko'
av.handR, av.handL, av.head    // Anbringpunkte
av.createFirstPersonRig()      // Arme + gehaltener Gegenstand für die Ich-Sicht (an die Kamera gehängt), gleiche Animationen
```

## Gegenstände (IDs)
Rohstoffe: `holz` Holz, `stein` Stein, `faser` Faser, `stroh` Stroh, `feuerstein` Feuerstein, `fell` Fell, `wolle` Wolle,
`metallerz` Metallerz, `metall` Metallbarren, `obsidian` Obsidian, `kristall` Kristall, `schwefel` Schwefel, `holzkohle` Holzkohle,
`schwarzpulver` Schwarzpulver, `knochen` Knochen, `ei` Dino-Ei, `zaehmfutter` Zähmfutter.
Nahrung: `beere` Waldbeeren, `schlafbeere` Schlafbeeren (betäubend), `wachbeere` Wachbeeren (macht munter),
`fleisch_roh`, `fleisch_gebraten`, `edelfleisch_roh`, `edelfleisch_gebraten`, `fisch_roh`, `fisch_gebraten`, `fleisch_verdorben`,
`wasserschlauch` (leer), `wasserschlauch_voll`.
Betäubung/Munition: `betaeubungstrank`, `steinpfeil`, `betaeubungspfeil`, `bolzen`, `patrone`.
Werkzeuge/Waffen: `steinaxt`, `steinpicke`, `speer`, `keule`, `schleuder`, `bogen`, `fackel`, `sichel`,
`metallaxt`, `metallpicke`, `machete`, `armbrust`, `revolver`, `gewehr`, `fernglas`, `holzschild`.
Rüstung je Satz (`kopf`, `brust`, `haende`, `beine`, `fuesse`): `stoff_*` (Faserkleidung), `fell_*` (Fellrüstung),
`pelz_*` (Pelz, warm), `metall_*` (Metallrüstung) – z. B. `fell_brust`.
Sättel: `sattel_raptor`, `sattel_trike`, `sattel_stego`, `sattel_brachio`, `sattel_parasaur`, `sattel_rex`, `sattel_ptera`,
`sattel_spino`, `sattel_anky`, `sattel_mammut`, `sattel_smilodon`.
Bauteile: `<material>_<teil>` mit Material `stroh`, `holz`, `stein`, `metall` und Teil
`fundament`, `wand`, `tuerrahmen`, `tuer`, `fensterwand`, `decke`, `saeule`, `rampe`, `dach`, `torrahmen`, `tor`.
Möbel/Stationen: `lagerfeuer`, `schlafsack`, `bett`, `kiste_klein`, `kiste_gross`, `werkbank`, `schmelzofen`, `moerser`,
`kochtopf`, `wandfackel`, `futtertrog`, `regentonne`, `beet`.
Sonstiges im Spiel: `beutel` (abgelegte Sachen / Leiche), Expeditions-Kiste 1912, Zelt-Ruine, Tagebuchseite, Zeitriss.

## Bauteile – Maße (Objekt-Agent baut die Modelle, das Spiel macht das Einrasten)
Raster **3 m**. Lokaler Ursprung jeweils wie folgt, alle Teile schauen nach −Z:
* `fundament`: 3 × 3 m, Oberkante y = 0, reicht bis y = −1,5 (Pfeiler/Sockel, damit es an Hängen gut aussieht).
* `wand`, `tuerrahmen`, `fensterwand`: 3 m breit (x −1,5..1,5), 3 m hoch (y 0..3), 0,25 m dick (z −0,125..0,125). Tür-Öffnung 1,1 × 2,2 m mittig.
* `tuer`: passt in den Türrahmen, Scharnier links bei x = −0,55. `tor`/`torrahmen`: 6 m breit, 6 m hoch.
* `decke`: 3 × 3 m, y 0..0,2 (wird auf Wandhöhe 3 gesetzt). `dach`: schräge Decke 3 × 3 m, steigt von z=+1,5 (y 0) nach z=−1,5 (y 1,5).
* `saeule`: 0,4 × 0,4 × 3 m. `rampe`: 3 × 3 m, steigt von z=+1,5 (y 0) nach z=−1,5 (y 3).
* Materialien sichtbar verschieden: Stroh (Bündel, Holzrahmen), Holz (Bohlen), Stein (Mauerwerk), Metall (Bleche, Nieten).
* `createStructureModel(id, { damage: 0..1 })` → Object3D (geteilte Geometrien/Materialien, Instancing-freundlich).
* `createItemModel(id)` → Object3D für gehaltene/abgelegte Gegenstände. Griffpunkt im Ursprung, Stiel entlang +Y, Klinge/Spitze zeigt nach −Z.
* `src/ui/icons.js`: `await buildIcons(renderer)` und `iconURL(id)` → Bild-URL (96 px, transparenter Hintergrund) für jeden Gegenstand.

## Ton (Ton-Agent)
```js
// src/audio/audio.js
const sound = new Sound()
sound.unlock()                          // beim ersten Tippen aufrufen (iOS)
sound.setListener(pos, yaw)
sound.play(name, { pos, vol, rate })    // Namen siehe src/audio/README.md (vom Ton-Agent gepflegt)
sound.creature(speciesId, kind, { pos, scale })  // kind: 'ruf'|'bruell'|'angriff'|'schmerz'|'tod'|'schlaf'|'baby'
sound.setAmbience({ biome, time, underwater, rain, nearWater, wind, inCave })
sound.setMusic(state)                   // 'menue'|'ruhe'|'erkunden'|'nacht'|'gefahr'|'kampf'|'boss'|'still'
sound.setVolumes({ master, music, sfx, ambience })
sound.update(dt)
```
