# We Need More Rockets

3D-Incremental-Game für PC. Du gründest in einer Garage die Raketenfirma **Himmelfahrt GmbH** (englische Fassung: **Thrust Issues Inc.**). Am Ende startet sie so viele Raketen, dass das Universum neu beginnen muss.

**Festgelegt:** nur PC · 3D · 5 bis 10 Stunden · langsamer Anfang, völlige Eskalation · Urknall als Finale · schwarzer Humor · Deutsch und Englisch · wird veröffentlicht
**Vorschlag, noch offen:** alles Übrige in diesem Dokument, vor allem Zahlen, Namen und Engine

## 1. Leitideen

1. **Die Rakete ist das Produkt, nicht das Ziel.** Erst eine, am Ende unzählbar viele.
2. **Der Maßstab wächst mit.** Jede Phase zoomt weiter heraus. Die alte Welt bleibt als kleines Detail sichtbar.
3. **Explosionen lohnen sich.** Ein Fehlstart kostet Geld und bringt Forschungsdaten.
4. **Jede Phase ändert das Spiel.** Neue Mechanik statt nur größerer Zahlen; Altes wird automatisiert.
5. **Feste Stationen statt freiem Bauen.** Das hält den Fokus auf Wachstum und Entscheidungen.

## 2. Spielschleife

Teile bauen → Rakete montieren → starten → Geld oder Daten erhalten → Engpass verbessern → schneller starten

**Stationen:** Tank, Triebwerk und Nutzlast liefern an die Montage, die Montage an die Rampe. Die langsamste Station bestimmt das Tempo und ist im Bild deutlich als Stau zu erkennen.

| Währung | Quelle | Zweck |
|---|---|---|
| Geld | erfolgreiche Starts | Stationen, Personal, Rampen |
| Daten | Fehlstarts, Testflüge | Forschung, neue Bauteile |
| Patente | Firmenverkauf (Prestige) | dauerhafte Boni, neue Regeln |

### Raketen-Entwurf
Der Spieler wählt Tank, Triebwerk und Nutzlast sowie eine Einstellung zwischen **„geprüft“** und **„wird schon“**. Mehr Risiko heißt: billiger, schneller gebaut, mehr Fehlstarts. Die Fabrik baut den Entwurf in Serie.

### Absturz-Album
Jede Fehlerart (Umkippen, falsche Richtung, Triebwerk fliegt allein weiter ...) ist ein Sammelstück. Neue Fehlerarten bringen viele Daten, wiederholte immer weniger. So lohnt sich Ausprobieren, aber nicht stures Abstürzenlassen.

## 3. Die sechs Phasen

Zieldauer insgesamt etwa 7 Stunden.

| Phase | Dauer | Starts am Ende der Phase | Neue Mechanik | Wird automatisch |
|---|---|---|---|---|
| 1 Garage | 25 min | 1 pro Minute | Bauen per Klick, Entwurf | nichts |
| 2 Werkhalle | 60 min | 10 pro Minute | Personal, Engpässe | Teilebau |
| 3 Raumhafen | 80 min | 10 pro Sekunde | Aufträge, mehrere Rampen | Montage und Start |
| 4 Planet | 90 min | 100.000 pro Sekunde | Kontinente mit Eigenheiten, Erde wird knapp | Aufträge |
| 5 Sonnensystem | 90 min | 10^12 pro Sekunde | Planeten zu Fabriken umbauen | Ausbau der Erde |
| 6 Galaxie | 75 min | 10^100 pro Sekunde | Raketen bauen Raketenfabriken, Sterne als Treibstoff | fast alles |

**Übergänge** sind die großen Momente: Alles bebt, die Kamera fährt heraus, die bisherige Anlage schrumpft zum Punkt und die Musik wechselt.

**Die ersten Minuten:** Der erste Start gelingt nach etwa 2 Minuten und explodiert garantiert. Er schaltet Daten und das Absturz-Album frei. Spätestens alle 60 Sekunden soll ein sinnvoller Kauf möglich sein.

## 4. Prestige und Finale

**Firmenverkauf:** ab Phase 3 möglich, geplant sind 3 bis 4 Verkäufe pro Durchlauf. Frühere Phasen dauern danach nur noch Minuten. Die Zeit dafür ist in der Zieldauer enthalten. Beispiele für Patente:
- Raketen dürfen rückwärts starten; Starts vom Nachbargrundstück zählen doppelt.
- Trümmer werden sofort neue Raketen.
- Praktikanten bilden Praktikanten aus.

**Urknall:** Die Firma hat alle Materie zu Raketen verarbeitet. Übrig bleiben eine letzte Rakete und die Werkbank aus der Garage. Der Spieler baut sie wieder **von Hand** wie am Anfang. Dann der Start, Stille, weißes Licht, Urknall, Abspann mit der persönlichen Statistik.

Danach optional: ein neues Universum mit einer veränderten Naturregel. Das Spiel ist auch ohne diesen Teil vollständig.

## 5. Humor

Trockene Firmensprache trifft auf völligen Kontrollverlust. Zielscheibe sind Konzern, Werbung und Bürokratie. Es gibt keine Gewaltdarstellung; Praktikanten überstehen alles, leicht angekokelt.

- „Der Start war ein voller Erfolg. Die Landung erfolgte überall.“
- „Sicherheitsabteilung aufgelöst. Seitdem keine Beanstandungen.“
- „Der Mond wurde aus betrieblichen Gründen abgeschafft.“
- „Ihr Kündigungsschutz endet am Ereignishorizont.“

Erzählt wird über Firmenmails, Nachrichtenticker und Beschreibungstexte. Nichts davon hält das Spiel an.

**Running Gag:** Auf jedes Problem antwortet die Firma mit dem Spieltitel. „Uns geht die Erde aus.“ – „We need more rockets.“ Der Satz bleibt auch in der deutschen Fassung englisch.

**Zwei Sprachen:** Witze werden nicht wörtlich übersetzt, sondern in jeder Sprache neu geschrieben. So heißt die Firma auf Deutsch „Himmelfahrt GmbH“ und auf Englisch „Thrust Issues Inc.“ (trust issues + thrust). Englische Firmenmails enden immer mit „Blast regards“.

## 6. Startwerte fürs Balancing

Ungetestet; der Balancing-Agent muss sie mit Simulationen prüfen.

- Stufenkosten: `Grundkosten × 1,15^Stufe`
- Leistung: `Stufe × Grundleistung × Multiplikatoren`, Verdopplung bei Stufe 10, 25, 50, 100
- Durchsatz: Minimum aller Stationen
- Ertrag je Start: `Erfolgschance × Nutzlastwert`
- Daten je Fehlstart: `Raketengröße × 0,8^(bisherige Fehlstarts dieser Art)`
- Offline-Ertrag: 50 %, höchstens 8 Stunden
- Phase 6 wächst stärker als exponentiell, weil Fabriken Fabriken bauen.

Alle Werte bleiben unter 10^300. Damit reichen normale 64-Bit-Kommazahlen, eine Bibliothek für Riesenzahlen ist unnötig. Raketen werden ab Phase 3 nur noch als Rate berechnet, nie einzeln.

## 7. Technik und Look

- **Engine:** Godot 4 mit GDScript. Szenen und Code sind Textdateien und damit gut für Agenten.
- **Modelle:** Blender, per Python-Skript erzeugt, Export als `.glb`
- **Stil:** Low-Poly, wenige kräftige Farben, starkes Licht, viel Rauch und Feuer
- **Masse:** einzelne Raketen bis Phase 3, danach MultiMesh-Schwärme, dann Shader-Lichtspuren
- **Leistungsziel:** 60 Bilder pro Sekunde in 1080p auf einem Mittelklasse-PC
- **Bedienung:** Maus und Tastatur, Mausrad-Zoom, Tooltips mit genauen Zahlen, Kaufmenge 1/10/Max
- **Sprachen:** Deutsch und Englisch ab dem ersten Tag über Godots Übersetzungssystem. Kein sichtbarer Text steht direkt im Code; Zahlenformate richten sich nach der Sprache.
- **Barrierearm:** Kamerawackeln und Blitze abschaltbar

**Wichtigste Regel:** Die Simulation läuft ohne Grafik. Die 3D-Welt zeigt nur ihren Zustand an. So kann ein Skript den ganzen Durchlauf in Sekunden testen.

## 8. Agenten

Jeder Agent hat eine Aufgabe und schreibt nur in seinen Ordnern.

| Agent | Aufgabe | Ordner |
|---|---|---|
| Leitung | Aufträge, Schnittstellen, Zusammenführen | `docs/`, `project.godot` |
| Spiellogik | Produktion, Forschung, Prestige, Speichern | `sim/` |
| Balancing | Werte, simulierte Durchläufe | `data/`, `tools/balance/` |
| 3D-Modelle | Blender-Skripte, Export | `blender/`, `assets/models/` |
| Welt und Effekte | Szenen, Kamera, Partikel, Shader | `world/`, `vfx/` |
| Oberfläche | Menüs, Tooltips, Statistiken | `ui/` |
| Texte | Mails, Ticker, Beschreibungen, jeweils Deutsch und Englisch | `texts/` |
| Sound | freie Klänge auswählen, einbauen, Lizenzen notieren | `audio/` |
| Tester | Tests, Leistung, Fehlerberichte; behebt nichts selbst | `tests/` |

**Regeln:** Schnittstellen zuerst in `docs/schnittstellen.md` festlegen. Jeder Agent arbeitet auf einem eigenen Git-Branch. Die Leitung führt erst zusammen, wenn die Tests laufen.

## 9. Fahrplan

| Schritt | Inhalt | Fertig, wenn |
|---|---|---|
| 1 | Simulation und Balancing für Phase 1 und 2, ohne Grafik | simulierter Durchlauf trifft die Zieldauer |
| 2 | Spielbar mit grauen Klötzen | man will freiwillig weiterspielen |
| 3 | Phase 1 in Endqualität: Modelle, Effekte, Ton | ein Start fühlt sich großartig an |
| 4 | Phase 3 mit Übergang und erstem Prestige | der Zoom-Moment sitzt |
| 5 | Phase 4 bis 6 | ganzer Durchlauf dauert 5 bis 10 Stunden |
| 6 | Finale, Feinschliff, Veröffentlichung | Fremde spielen ohne Hilfe bis zum Ende |

Für Schritt 1 reichen Leitung, Spiellogik, Balancing und Tester. Nach Schritt 2 wird entschieden, ob der Kern Spaß macht. Erst dann kommen die übrigen Agenten dazu.

## 10. Start am PC

Benötigt: Godot 4, Blender, Git, Claude Code. Das Spiel bekommt ein eigenes, neues Repository; dieses Dokument kommt dort nach `docs/konzept.md`.

Erster Auftrag:

> Lies `docs/konzept.md`. Richte ein Godot-4-Projekt mit der Ordnerstruktur aus Abschnitt 8 ein und lege die Schnittstellen in `docs/schnittstellen.md` fest. Setze dann nur Schritt 1 des Fahrplans um: die Simulation für Phase 1 und 2 ohne Grafik, mit einem Skript, das einen Durchlauf simuliert und die Dauer jeder Phase ausgibt.

## 11. Veröffentlichung

1. **Demo:** Phase 1 und 2 auf itch.io, um früh Rückmeldungen zu bekommen
2. **Steam-Seite:** sobald Phase 1 in Endqualität steht (Schritt 3), damit sich Wunschlisten sammeln
3. **Vollversion:** Steam, eventuell zusätzlich itch.io

Von Anfang an beachten: Lizenzen aller Klänge, Schriften und Modelle notieren. Steam fragt Angaben zu KI-erzeugten Inhalten ab; die aktuellen Regeln und Gebühren vor dem Einreichen nachlesen.

## 12. Noch offen

- Titel vor der Steam-Seite gründlich prüfen, auch im Markenregister (bisher nur eine kurze Websuche)
- Prüfen, ob die Firmennamen „Himmelfahrt GmbH“ und „Thrust Issues Inc.“ schon vergeben sind
- Preis
