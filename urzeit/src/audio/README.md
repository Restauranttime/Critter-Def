# Urzeit – Ton

Alles wird im Code erzeugt (keine Aufnahmen, keine Dateien). Klänge werden einmal in reinem JavaScript
vorberechnet (`dsp.js`), als `AudioBuffer` gespeichert und dann mit Variation (Tonhöhe, Lautstärke, Variante)
abgespielt. Testseite: `node build.mjs --entry src/tests/ton.js --out dist/ton.html` (Knöpfe für alles).
Messprüfung: `node tools/ton-pruefen.mjs [nurMessung|nurBilder|offline|offline-kurz]`.

## Einbinden
```js
import { Sound } from './audio/audio.js';
const sound = new Sound();                       // optional { memoryMB: 56, maxVoices: 28, ignoreSilentSwitch: true }
// iOS: Ton erst nach einer Berührung. Einmal beim ersten Tippen (und schadet nicht, es öfter zu rufen):
addEventListener('pointerdown', () => sound.unlock(), { once: true });
sound.setMusic('menue');                         // darf schon vor unlock() gerufen werden
// jede Runde (auch im Menü – dort wird im Hintergrund vorberechnet):
sound.setListener(camera.position, yaw);         // Blick = (−sin yaw, 0, −cos yaw)
sound.setAmbience({ biome, time, underwater, rain, nearWater, wind, inCave });
sound.update(dt);
```
* `play(name, { pos, vol, rate, pan, loop })` → Handle `{ stop(fade), setPos(pos), setVol(v), setRate(r), playing }`.
  Ohne `pos` = 2D (Oberfläche/Spieler). Schleifen (unten mit ⟳) laufen, bis `stop()`.
  Für höhere (weibliche) Spielerstimme bei `schaden`, `schaden_schwer`, `tod`, `keuchen`, `sprung`: `rate: 1.2`.
* `creature(art, laut, { pos, scale, vol, boss })` – `scale` 0.3…1.8. Unter 0.5 werden `ruf`/`bruell` automatisch zu `baby`.
  Ab `scale ≥ 1.6` oder `boss: true` kommt eine Oktave tiefer eine zweite Schicht dazu (Narbenkönig, Frostriese).
* `prepare(art | name | [..])` – im Hintergrund vorberechnen, z. B. alle Laute einer Art, sobald sie in der Nähe auftaucht,
  oder teure Einzelklänge (`prepare('zeitriss')` ≈ 0,4 s Rechenzeit, `boss_auftritt` ≈ 0,2 s) vor ihrem ersten Einsatz.
* `setMusic(zustand, { immediate })` – `'menue'|'ruhe'|'erkunden'|'nacht'|'gefahr'|'kampf'|'boss'|'still'`. Überblendet weich.
  Ruhe/Erkunden/Nacht spielen einen Abschnitt (1–3 Min.) und machen dann 1–2½ Min. Pause; nach einem Kampf erst 15–35 s Stille.
* `setVolumes({ master, music, sfx, ambience })` (Alias `setVolume`) – 0..1 wie Schieberegler (intern quadratisch).
* `setPaused(bool)` – Geräusche aus, Umgebung leise, Musik leiser. `stopAll()`. `has(name)`.
* `preload(onProgress)` – optional alles in einem Ladebildschirm vorberechnen (Promise). Sonst passiert das nebenbei
  in `update()` mit 4 ms je Bild (`setBudget(ms)`), Reihenfolge: Oberfläche → Menümusik → Spieler → Umgebung → Tiere → Rest.
* Speicher: Zwischenspeicher mit Obergrenze (Standard 56 MB); am längsten nicht benutzte Klänge werden verworfen und bei Bedarf neu berechnet.

## Geräusche (`play`)
**Bewegung** · `schritt_gras` `schritt_sand` `schritt_stein` `schritt_schnee` `schritt_wasser` `schritt_holz` `schritt_matsch` (je 4 Varianten) ·
`sprung` (Schwung + kurzer Atemstoß) · `landen` (dumpfer Aufprall, Ausrüstung klappert) · `schwimmen` (Armzug, Blubbern) ·
`platsch` (ins Wasser fallen) · `auftauchen` (Wasser rauscht ab, Luftholen) · `ertrinken` (gedämpftes Gurgeln, viele Blasen)

**Abbauen** · `hieb_holz` (Axt in Holz) · `hieb_stein` (Spitzhacke auf Fels, Klirren + Bröckeln) · `hieb_busch` (Blätterrascheln, Zweig knackt) ·
`hieb_fleisch` (nasser Schlag) · `hieb_leer` (Luftschwung) · `baum_faellt` (Knarren, Knacken, Fallen, schwerer Aufschlag, ~4,5 s) · `aufheben`

**Kampf** · `faust` · `schwung` · `treffer` · `treffer_hart` · `biss` (Kiefer schnappt zu) · `schwanz_schlag` · `bogen_spannen` · `pfeil_los` ·
`pfeil_trifft` · `pfeil_vorbei` (Zischen) · `schleuder` (Kreisen + Loslassen) · `armbrust` · `revolver` · `gewehr` (Knall mit Echo von den Hängen) ·
`nachladen` (Kammerverschluss) · `klick_leer` · `schaden` · `schaden_schwer` · `tod` (Spieler: Stöhnen, Aufprall, dunkler Ton) · `ko` (Benommenheit)

**Tiere (Geräusche)** · `tritt_klein` `tritt_mittel` `tritt_gross` `tritt_riesig` (Fußtritte nach Größe; riesig mit Bodengrollen) ·
`fluegel` (Flügelschlag) · `umfallen` (großes Tier bricht zusammen) · `ei_schluepft`

**Leben** · `essen` · `trinken` · `kotzen` · `zittern` (Kälte, Zähneklappern) · `keuchen` (Ausdauer leer) · `herzschlag` (einzelner Doppelschlag,
im Takt wiederholen) · `bauch_knurrt` · `wasser_fuellen` (Wasserschlauch)

**Herstellen und Bauen** · `herstellen` · `herstellen_fertig` · `bauen_stroh` `bauen_holz` `bauen_stein` `bauen_metall` · `abreissen` ·
`tuer_auf` `tuer_zu` · `kiste_auf` `kiste_zu` · `feuer_an` `feuer_aus` · ⟳`feuer_knistern` · ⟳`ofen` (Schmelzofen) · ⟳`brutzeln` (Fleisch am Feuer) · `schmieden`

**Zähmen** · `zaehmen_fortschritt` · `zaehmen_fertig` (Harfe in D-Dur + Fläche) · `pfiff` (Befehl, zwei Varianten) · `sattel`

**Oberfläche** (2D, leise) · `ui_tipp` · `ui_auf` · `ui_zu` · `ui_blaettern` · `ui_ziehen` · `ui_ablegen` · `fehler` · `hinweis` · `lernen` ·
`level_auf` · `erfolg` · `tagebuch` (Papier + geheimnisvoller Akkord) · `entdeckt` (Leitmotiv A–D–E)

**Welt** · `donner` (3 Varianten, nah/fern) · ⟳`zeitriss` (schwebend, unheimlich-schön, Stereo) · ⟳`lava_blubbern` · ⟳`wasserfall` (mit `pos`) ·
`boss_auftritt` (Paukenwirbel → tiefer Blechschlag)

Umgebungs-Bausteine (laufen automatisch über `setAmbience`, einzeln auch mit `play` abspielbar): Teppiche ⟳`amb_wind` `amb_blaetter`
`amb_brandung` `amb_bach` `amb_regen` `amb_regen_blaetter` `amb_zikaden` `amb_grillen` `amb_dschungel` `amb_froesche` `amb_vulkan`
`amb_unterwasser` `amb_hoehle`; Ereignisse `amb_vogel_sing` `amb_lerche` `amb_taube` `amb_specht` `amb_vogel_dschungel` `amb_moewe`
`amb_eule` `amb_ziegenmelker` `amb_rabe` `amb_adler` `amb_frosch` `amb_tropfen` `amb_blasen` `amb_eis` `amb_vulkan_grollen` `amb_aeste`
`amb_summen` `amb_welle`. Dazu selten ferne Dino-Rufe passend zum Biom.

## Tierstimmen (`creature`)
Arten: `hypsi` `raptor` `trike` `stego` `brachio` `parasaur` `rex` `ptera` `spino` `anky` `mammut` `smilodon` `fisch`.
Laute: `ruf` (3 Varianten) `bruell` (2) `angriff` (2) `schmerz` (2) `tod` `schlaf` `baby` (2).
* Hypsilophodon zwitschert/trillert, Raptor gurrt rollend mit Zungenklicken und kreischt mit Zischen,
  Triceratops/Stegosaurus/Ankylosaurus tiefes nasales Brummen, Hupen und Schnauben,
  Brachiosaurus sehr tiefes, langes Grollen (Grundton ~30 Hz, zweite Stimmquelle),
  Parasaurolophus hohler Röhrenruf durch den Kamm (Resonator, ungerade Obertöne), Alarm im höheren Register,
  T. rex geschlossenes Grollen mit Brustresonanz / gewaltiges raues Brüllen, Pteranodon krächzend,
  Spinosaurus gurgelnd-nass (Krokodil-artig), Mammut Grollen + chaotische Trompete, Säbelzahnkatze Stöhnen,
  Grunzen, Fauchen, Brüllen und Schnurren.
* Große Tiere haben ihre Grundtöne im Infraschall-Bereich, aber zusätzliche Präsenz um 600 Hz, damit man sie
  auch aus dem iPhone-Lautsprecher hört.

## Musik
Eigene Komposition in D-dorisch (mit geliehenem B-Dur), Leitmotiv „Urzeit“ A–D–E–F. Instrumente: Streicher- und Chorflächen,
Holzflöte, Harfe (Karplus-Strong), Celesta, Pizzicato, Blech, Pauke, Taiko, Rahmentrommel, Holzblock, Becken.
`menue` Thema (3/4, 66 bpm) · `erkunden` Harfe + Flächen + Flöten-Motive (generativ, mit Pausen) · `ruhe` sehr ruhig ·
`nacht` Chor + Celesta (äolisch) · `gefahr` Pizzicato-Ostinato (phrygisch) + leises Taiko · `kampf` 132 bpm, Trommeln, Blechstöße,
Motiv heroisch · `boss` 84 bpm, Pauken, tiefes Blech + Chor, Motiv abgedunkelt (A–D–Es–F).
