// Die Tagebuchseiten der Expedition von 1912 (eigene Geschichte von Urzeit).
export const NOTES = [
  {
    id: 0, camp: 'Landungsplatz', title: 'Seite 1 · Die Landung', author: 'Dr. Konrad Hagen, Expeditionsleiter',
    text: '14. März 1912. Der Sturm hat die „Seeadler“ drei Tage vor sich hergetrieben. Dann wurde das Meer plötzlich spiegelglatt, und die Luft flimmerte wie über einem Ofen. Als das Flimmern verging, lag diese Insel vor uns, die auf keiner Karte verzeichnet ist. Wir sind an diesem Strand an Land gegangen. Der Kompass dreht sich im Kreis. Petersen sagt, so etwas habe er in vierzig Jahren auf See nicht erlebt.',
  },
  {
    id: 1, camp: 'Flusslager', title: 'Seite 2 · Lebendige Fossilien', author: 'Ida Lorenz, Zoologin und Zeichnerin',
    text: 'Ich habe heute ein Tier gezeichnet, das es nicht geben dürfte. Zweibeinig, flink, kaum größer als ein Reh, mit einem Hornschnabel. Es fraß Beeren am Flussufer und floh vor uns. Hagen hat es lange angesehen und dann leise gesagt: „Hypsilophodon.“ Wir kennen es nur als Knochen im Gestein. Ich habe meine Hände nicht ruhig halten können beim Zeichnen.',
  },
  {
    id: 2, camp: 'Grasland-Posten', title: 'Seite 3 · Die Jäger im Gras', author: 'Matthias Ebner, Bergführer',
    text: 'Wir haben Brandt verloren. Sie kamen zu dritt aus dem hohen Gras, gefiedert wie riesige Hühner, aber mit Krallen wie Sicheln. Sie jagen gemeinsam und sie sind klug. Einer lenkt ab, die anderen kommen von der Seite. Ab jetzt bleiben wir nachts am Feuer und halten Wache. Ida meint, man könnte sie vielleicht zähmen, wenn man sie betäubt und füttert. Sie ist verrückt. Oder mutiger als wir alle.',
  },
  {
    id: 3, camp: 'Dschungelhütte', title: 'Seite 4 · Ein Freund', author: 'Ida Lorenz',
    text: 'Es hat funktioniert! Schlafbeeren zerstoßen, einen jungen Raptor mit der Keule betäubt, und dann Fleisch, Stück für Stück. Als er aufwachte, sah er mich an und blieb. Ich nenne ihn Fritz. Er folgt mir wie ein Hund und hat uns heute vor einem Rudel seiner wilden Verwandten gewarnt. Die anderen trauen ihm noch nicht. Ich schon.',
  },
  {
    id: 4, camp: 'Sumpfsteg', title: 'Seite 5 · Das Flimmern', author: 'Dr. Konrad Hagen',
    text: 'Im Sumpf gibt es Stellen, an denen die Luft flimmert wie an dem Tag, als wir ankamen. Ein Stein, den ich hineinwarf, kam nicht auf. Er war einfach fort. Ich glaube inzwischen, dass diese Insel nicht in unserer Zeit liegt, sondern in einer Tasche der Zeit, einem Riss. Irgendwo muss die Quelle sein. Alle Spuren führen zum Vulkan im Nordosten.',
  },
  {
    id: 5, camp: 'Bergsee-Zelt', title: 'Seite 6 · Kälte', author: 'Matthias Ebner',
    text: 'Oben im Gebirge liegt Schnee, mitten im März und mitten in den Tropen. Dort leben Tiere aus einer ganz anderen Zeit: Mammuts, zottig wie Heuhaufen, und Katzen mit Zähnen wie Dolche. Die Zeiten liegen hier übereinander wie Schichten im Fels. Wir brauchen Pelze, sonst erfrieren wir. Ich habe einen Bergsee gefunden, klar wie Glas. Von hier sieht man den Vulkan rauchen.',
  },
  {
    id: 6, camp: 'Passhöhe', title: 'Seite 7 · Der Frostriese', author: 'Matthias Ebner',
    text: 'Auf dem Frostfeld hinter dem Pass steht ein Mammut, so groß wie ein Haus. Sein Fell ist weiß vor Eis, und wenn es trompetet, kommen die Säbelzahnkatzen. In seiner Stirn steckt etwas, das blau leuchtet, ein Splitter wie aus gefrorenem Licht. Hagen sagt, dieser Splitter gehöre zum Riss. Wir sind umgekehrt. Mit Gewehren von 1912 kommt man gegen so etwas nicht an.',
  },
  {
    id: 7, camp: 'Kraterrand', title: 'Seite 8 · Der Narbenkönig', author: 'Dr. Konrad Hagen',
    text: 'Im Krater lebt der König dieser Insel. Ein Tyrannosaurus, uralt, die Haut voller Narben aus tausend Kämpfen. In seiner Brust glüht ein zweiter Splitter wie Bernstein im Feuer. Ich bin mir jetzt sicher: Die beiden Splitter sind die Hälften des Schlüssels. Wer sie beide in den Krater bringt, öffnet den Riss, und vielleicht den Weg nach Hause.',
  },
  {
    id: 8, camp: 'Frostlager', title: 'Seite 9 · An den, der nach uns kommt', author: 'Ida Lorenz',
    text: 'Hagen ist zum Krater aufgebrochen und nicht zurückgekehrt. Petersen und Ebner bauen ein Floß. Ich bleibe. Fritz ist alt geworden, und ich habe hier mehr Wunder gesehen als ein Mensch in hundert Leben. Wer immer du bist, der diese Seiten findet: Hab keine Angst vor der Insel. Lerne von ihr. Und wenn du die beiden Splitter hast, dann entscheide selbst, ob du gehst oder bleibst. Beides ist ein Weg nach Hause.',
  },
];

export const ENDING = {
  title: 'Der Riss',
  text: 'Die beiden Splitter erheben sich aus deinen Händen und fügen sich zusammen. Über dem Lavasee reißt die Luft auf wie ein Vorhang, und dahinter liegt ein Strand, den du kennst. Möwen. Ein Leuchtturm. Deine Zeit. Hinter dir ruft ein Tier, das dich begleitet hat. Der Riss wird sich nicht ewig offen halten.',
};

export const HINTS = {
  start: 'Willkommen auf der Insel! Hebe Steine, Äste und Feuerstein am Boden auf (Benutzen-Knopf) und reiße Faser von Pflanzen.',
  axe: 'Im Feldbuch unter „Herstellen“ kannst du jetzt eine Steinaxt bauen.',
  thirst: 'Du hast Durst. Geh ins Wasser oder ans Ufer und drück „Trinken“. Meerwasser geht zur Not auch.',
  hunger: 'Du hast Hunger. Iss Beeren von Büschen oder brate Fleisch am Lagerfeuer.',
  night: 'Die Nacht bricht an. Eine Fackel oder ein Lagerfeuer spendet Licht und Wärme.',
  cold: 'Dir ist kalt. Kleidung, Pelz oder ein Feuer helfen.',
  hot: 'Dir ist heiß. Trink viel und such Schatten oder Wasser.',
  level: 'Neue Stufe! Im Feldbuch kannst du Werte steigern und neue Baupläne lernen.',
  ko: 'Das Tier ist betäubt! Öffne „Zähmen“ und gib ihm sein Lieblingsfutter. Schlafbeeren halten es im Schlaf.',
  tamed: 'Gezähmt! Tippe das Tier an, um ihm Befehle zu geben. Mit Sattel kannst du es reiten.',
  weight: 'Du trägst zu viel und wirst langsamer. Lege etwas ab oder lagere es in einer Kiste.',
  build: 'Bauen: Ziel anvisieren, mit „Drehen“ ausrichten, mit „Setzen“ bauen. Teile rasten von selbst ein.',
  death: 'Deine Sachen liegen in einem Beutel an der Stelle, an der du gestorben bist. Er ist auf der Karte markiert.',
  boss: 'Ein Gegner von gewaltiger Kraft. Ohne starke gezähmte Tiere und gute Waffen hast du kaum eine Chance.',
  note: 'Eine Tagebuchseite! Alle gefundenen Seiten stehen im Feldbuch unter „Tagebuch“.',
  tranq: 'Betäuben geht mit Faust, Keule und Schleuder. Größere Tiere brauchen Betäubungspfeile.',
};

// Erste Ziele (in Reihenfolge)
export const GOALS = [
  { id: 'sammeln', text: 'Sammle 3 Feuerstein und 10 Faser', check: (g) => g.player.inv.count('feuerstein') >= 3 && g.player.inv.count('faser') >= 10 },
  { id: 'axt', text: 'Stelle eine Steinaxt her', check: (g) => g.player.inv.count('steinaxt') > 0 || g.player.stats.crafted > 0 && g.flags.craftedAxe },
  { id: 'holz', text: 'Sammle 30 Holz', check: (g) => g.player.inv.count('holz') >= 30 },
  { id: 'feuer', text: 'Baue ein Lagerfeuer', check: (g) => g.building.list.some((s) => s.piece === 'lagerfeuer') },
  { id: 'braten', text: 'Brate Fleisch und iss es', check: (g) => g.flags.ateCooked },
  { id: 'lernen', text: 'Lerne einen neuen Bauplan', check: (g) => g.player.known.size > 4 },
  { id: 'haus', text: 'Baue einen Unterschlupf (4 Wände und ein Dach)', check: (g) => g.building.list.filter((s) => ['wand', 'tuerrahmen', 'fensterwand'].includes(s.piece)).length >= 4 && g.building.list.some((s) => s.piece === 'decke' || s.piece === 'dach') },
  { id: 'zaehmen', text: 'Betäube und zähme ein Tier', check: (g) => g.player.stats.tames > 0 },
  { id: 'seite', text: 'Finde eine Tagebuchseite der Expedition', check: (g) => g.player.notes.size > 0 },
  { id: 'reiten', text: 'Reite auf einem gezähmten Tier', check: (g) => g.flags.rode },
  { id: 'seiten', text: 'Finde alle 9 Tagebuchseiten', check: (g) => g.player.notes.size >= 9 },
  { id: 'frost', text: 'Besiege den Frostriesen', check: (g) => g.creatures.bossDead.has('frostriese') },
  { id: 'narbe', text: 'Besiege den Narbenkönig', check: (g) => g.creatures.bossDead.has('narbenkoenig') },
  { id: 'riss', text: 'Bring beide Zeitsplitter zum Krater', check: (g) => g.flags.ending },
];
