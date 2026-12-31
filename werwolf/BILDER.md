# Werwolf: Bilder

**Stand:** Alle Bilder sind gezeichnet und im Spiel: Scherenschnitt-Silhouetten vor dem Vollmond, erzeugt mit `node tools/werwolf-bilder.mjs` (schreibt `werwolf/bilder/*.jpg` und `liste.json`). Einzelne Bilder lassen sich neu zeichnen mit `node tools/werwolf-bilder.mjs werwolf/bilder hexe seherin`.

Wer ein Bild lieber durch ein KI-Bild ersetzen will: das Bild unter demselben Namen nach `werwolf/bilder/` legen (jpg, Hochformat 2:3) und dieses eine Bild danach nicht mehr mit dem Werkzeug neu zeichnen, sonst wird es überschrieben. Die Prompts unten passen weiterhin.

Alle Bilder sollen gleich aussehen: **düster, gruselig, gemalt, Mondlicht und Nebel**. Benutze deshalb bei jedem Bild denselben Stil-Text und hänge nur das Motiv an. Die Prompts sind auf Englisch, damit kommen die meisten KI-Bild-Apps am besten zurecht. Du kannst sie direkt einfügen.

## So geht's

- **Dateiname:** wie in der Liste, z. B. `seherin.jpg`. Ob jpg oder png ist egal, ich wandle um und verkleinere.
- **Abgeben:** hier im Chat hochladen oder auf GitHub in den Ordner `werwolf/bilder/`.
- **Nach und nach:** Fehlt ein Bild, zeigt die App ein Platzhalter-Symbol.
- **Kein Text im Bild.** Den Rollennamen schreibt die App selbst darüber.

## Stil-Text (vor jedes Motiv setzen)

> Dark gothic fairy-tale illustration, painterly digital oil painting, moonlit night, drifting mist, desaturated blue and grey tones with warm lantern-light accents, medieval half-timbered Black Forest village, cinematic lighting, highly detailed, eerie atmosphere, no text, no letters, no watermark,

## Rollenkarten (Hochformat 2:3, mindestens 800 × 1200)

Hänge an jeden Prompt noch an: `portrait format 2:3, single character centered, dark vignette background`

| Datei | Rolle | Motiv (an den Stil-Text anhängen) |
|---|---|---|
| `werwolf.jpg` | Werwolf | a hulking werewolf with glowing yellow eyes and bared fangs, standing upright between crooked village houses, torn shirt, full moon behind |
| `dorfbewohner.jpg` | Dorfbewohner | a worried villager in simple peasant clothes holding a lantern and a pitchfork, looking over the shoulder into the dark |
| `seherin.jpg` | Seherin | a mysterious seer woman with a hood, her face lit from below by a glowing crystal ball, eyes shining pale blue |
| `hexe.jpg` | Hexe | a witch in a dark cottage holding two potion bottles, one glowing green (healing), one glowing deep red (poison), herbs and candles around |
| `jaeger.jpg` | Jäger | a grim hunter with a long old-fashioned rifle, fur coat and hat, standing at the edge of the forest, breath visible in the cold |
| `amor.jpg` | Amor | a pale ghostly cupid child with small feathered wings drawing a bow with a glowing heart-tipped arrow, among gravestones and roses |
| `beschuetzer.jpg` | Beschützer | a protective guardian in a worn cloak holding up a round wooden shield and a torch, standing in front of a house door |
| `maedchen.jpg` | Kleines Mädchen | a little girl in a nightgown peeking through her fingers from behind a curtain, frightened wide eyes, wolf shadows outside the window |
| `fuchs.jpg` | Fuchs | a cunning red fox with sharp eyes sniffing the air on a misty village path, tail curled, moonlight on its fur |
| `aeltester.jpg` | Dorfältester | a very old village elder with a long white beard and a gnarled walking stick, deep wrinkles, stern wise eyes, sitting by a fire |
| `dorfdepp.jpg` | Dorfdepp | a goofy village fool with a crooked grin, patched clothes and a jester-like cap, holding a turnip, slightly cross-eyed |
| `ritter.jpg` | Ritter mit rostigem Schwert | an old knight in battered armour leaning on a rusty, notched sword, tired but proud, dried blood on the blade |
| `weisser.jpg` | Weißer Werwolf | a lone werewolf with snow-white fur and ice-blue eyes, standing on a rooftop above the village, apart from a pack of dark wolves below |
| `urwolf.jpg` | Urwolf | an ancient grey werewolf, huge and scarred, with glowing red eyes, ritual markings, dark mist pouring from its jaws |
| `boeser.jpg` | Großer böser Wolf | an enormous black wolf with a hungry grin and huge drooling jaws, bones at its feet, looming over the village |
| `wolfshund.jpg` | Wolfshund | a large shaggy wolfdog sitting between a lit house door and the dark forest, one eye calm brown, one eye wild yellow |
| `saeufer.jpg` | Dorfsäufer | a staggering drunk villager with a crooked hat raising a glowing bottle, hiccup bubbles floating |
| `wirtin.jpg` | Wirtin | a stout innkeeper woman with an apron and hair bun raising two foaming beer steins, warm tavern light |
| `pfarrer.jpg` | Pfarrer | a village priest in a long cassock and round hat sprinkling glowing holy water, small golden cross |
| `tratsche.jpg` | Dorftratsche | a nosy old woman in a headscarf pressing her ear against a wooden door, warm light from the crack |
| `totengraeber.jpg` | Totengräber | a gravedigger leaning on a shovel beside a fresh grave with a wooden cross, a lantern on the ground |
| `rueckseite.jpg` | Kartenrückseite | an ornate dark card back design with a full moon and a howling wolf silhouette in the center, symmetrical, silver and deep blue |

## Hintergründe (Querformat 4:3, mindestens 2048 × 1536)

Hänge hier an: `landscape format 4:3, wide establishing shot, no characters in the foreground`

| Datei | Wofür | Motiv (an den Stil-Text anhängen) |
|---|---|---|
| `titel.jpg` | Startbildschirm | the village of Sankt Georgen seen from a hill at night, church tower in the center, huge full moon, a dark forest around, glowing windows |
| `nacht.jpg` | Nacht am iPad | an empty village square at deep night, fog between the houses, all windows dark, a single howling wolf silhouette on a distant hill |
| `tag.jpg` | Tag am iPad | the same village square at a grey dawn, pale cold sunlight through fog, villagers' footprints in the wet ground, gallows tree at the edge |

## App-Symbol (quadratisch, 1024 × 1024)

| Datei | Motiv |
|---|---|
| `icon.png` | a simple bold silhouette of a howling wolf's head in front of a big pale full moon, dark blue night sky, very simple shapes, readable at small size, no text, square app icon |

---

Zusammen sind das **26 Bilder**. Am wichtigsten sind die 21 Rollenkarten, danach Rückseite, Hintergründe und App-Symbol.
