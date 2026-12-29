import type { LessonId } from './lesson';

/** Ein Fachwort. Es fällt erst, wenn man die Sache selbst erlebt hat. */
export interface Word {
  word: string;
  means: string;
}

export interface Script {
  name: string;
  /** Vergleich aus dem Alltag, höchstens zwei kurze Sätze, kein Fachwort */
  idea: string;
  goal: string;
  /** Merksatz am Ende */
  rule: string;
  words: readonly Word[];
}

/** So spricht der Fluglehrer. Alle Texte stehen an einem Ort, damit es überall derselbe ist. */
export const SCRIPT: Record<LessonId, Script> = {
  // --- Erste Schritte ---
  steer: {
    name: 'Steuern',
    idea: 'Bergab wird ein Fahrrad schneller, bergauf langsamer. Genauso steuerst du dein Flugzeug.',
    goal: 'Flieg durch die drei Ringe',
    rule: 'Nase runter macht schnell, Nase hoch macht langsam.',
    words: [{ word: 'Fahrt', means: 'So nennen Segelflieger ihr Tempo.' }],
  },
  sink: {
    name: 'Sinken und Steigen',
    idea: 'Geh auf einer Rolltreppe hinunter, die nach oben fährt. Ist sie schneller als du, kommst du trotzdem höher.',
    goal: 'Erkenne am Zeiger oder am Ton, wann es steigt',
    rule: 'Du sinkst immer ein wenig. Steigt die Luft schneller, steigst du mit.',
    words: [
      { word: 'Aufwind', means: 'Luft, die nach oben steigt.' },
      { word: 'Vario', means: 'Das runde Instrument. Ein Plus und ein heller Ton zeigen Steigen an.' },
    ],
  },
  circle: {
    name: 'Kreisen',
    idea: 'Im Fahrstuhl bleibst du stehen, bis du oben bist. In steigender Luft kreist du, damit du drinbleibst.',
    goal: 'Steig auf 1000 m',
    rule: 'Wenn es steigt, bleib da und kreise.',
    words: [{ word: 'Zentrieren', means: 'Den Kreis dorthin schieben, wo es am besten steigt.' }],
  },
  // --- Dein erster Alleinflug ---
  landing: {
    name: 'Landen',
    idea: 'Am Fahrrad bremst du dein Tempo. Im Segelflugzeug bremst du deine Höhe.',
    goal: 'Lande weich auf der Bahn',
    rule: 'Komm lieber etwas zu hoch an. Die Klappen machen den Rest.',
    words: [
      { word: 'Bremsklappen', means: 'Bretter, die aus den Flügeln fahren. Damit sinkst du steiler.' },
      { word: 'Abfangen', means: 'Kurz vor dem Boden die Nase heben, damit es weich wird.' },
    ],
  },
  solo: {
    name: 'Dein erster Alleinflug',
    idea: 'Dein Lehrer steigt aus und bleibt am Platz stehen. Alles, was du brauchst, kannst du schon.',
    goal: 'Hol dir Höhe und lande auf dem Platz',
    rule: 'Du kannst fliegen! Zur Feier des ersten Alleinflugs gibt es im Verein Disteln.',
    words: [],
  },
  // --- Aufwinde finden ---
  cloud: {
    name: 'Aufwind unter Wolken',
    idea: 'Die Sonne wärmt den Boden, und warme Luft steigt auf. Oben wird daraus eine Wolke.',
    goal: 'Finde die richtige Wolke und steig auf 1000 m',
    rule: 'Pralle Wolke mit glatter Unterseite: Darunter steigt es.',
    words: [
      { word: 'Thermik', means: 'Warme Luft, die vom Boden aufsteigt.' },
      { word: 'Bart', means: 'So nennen Segelflieger einen einzelnen Aufwind.' },
    ],
  },
  blue: {
    name: 'Aufwind ohne Wolken',
    idea: 'Im Sommer flimmert die Luft über heißem Asphalt. Dort steigt sie auf, auch ganz ohne Wolke.',
    goal: 'Such die Vögel und steig auf 1000 m',
    rule: 'Kreisen Vögel, ohne zu flattern, steigt dort die Luft.',
    words: [{ word: 'Blauthermik', means: 'Aufwinde an einem Tag ohne Wolken.' }],
  },
  street: {
    name: 'Straße am Himmel',
    idea: 'Auf einem Rollband kommst du fast von allein voran. Am Himmel gibt es so etwas auch.',
    goal: 'Flieg geradeaus bis ans Ende der Wolkenreihe',
    rule: 'Stehen die Wolken in einer Reihe, fliegst du geradeaus und musst nicht kreisen.',
    words: [{ word: 'Wolkenstraße', means: 'Viele Aufwinde hintereinander, mit Wolken darüber.' }],
  },
  slope: {
    name: 'Fliegen am Hang',
    idea: 'Wasser strömt über einen Stein, Wind über einen Berg. Beide müssen davor nach oben.',
    goal: 'Flieg am Hang entlang bis ans Ende',
    rule: 'Vor dem Hang steigt die Luft. Behalte dabei deine Höhe über dem Boden im Blick.',
    words: [{ word: 'Hangaufwind', means: 'Wind, den ein Berg nach oben lenkt.' }],
  },
  wave: {
    name: 'Die große Welle',
    idea: 'Hinter einem Stein im Bach schlägt das Wasser Wellen. Hinter einem Berg macht die Luft das auch.',
    goal: 'Steig bis über die Wolken',
    rule: 'Hinter dem Berg sinkt es erst. Danach steigt es höher als überall sonst.',
    words: [
      { word: 'Leewelle', means: 'Luft, die hinter einem Berg auf und ab schwingt.' },
      { word: 'Linsenwolke', means: 'Glatte Wolke über der Welle. Sie steht still, auch im Sturm.' },
    ],
  },
  // --- Weit kommen ---
  glide: {
    name: 'Wie weit kommst du?',
    idea: 'Lass zwei Papierflieger vom Balkon los. Der bessere landet weiter weg.',
    goal: 'Gleite bis zum Flugplatz',
    rule: 'Ruhig geradeaus kommst du am weitesten.',
    words: [{ word: 'Gleitzahl', means: 'So viele Meter kommst du mit einem Meter Höhe voran.' }],
  },
  speed: {
    name: 'Das richtige Tempo',
    idea: 'Wer mit dem Rad trödelt, kommt nicht weit. Wer rast, ist schnell aus der Puste.',
    goal: 'Finde das Tempo, mit dem du am weitesten kommst',
    rule: 'Nicht trödeln und nicht rasen: Dazwischen kommst du am weitesten.',
    words: [
      { word: 'Bestes Gleiten', means: 'Das Tempo, mit dem deine Höhe am weitesten reicht.' },
      { word: 'Polare', means: 'Deine Kurve: Sie zeigt für jedes Tempo, wie schnell du sinkst.' },
    ],
  },
  final: {
    name: 'Nach Hause',
    idea: 'Vor der Heimfahrt schaust du, ob der Tank reicht. Dein Tank ist die Höhe.',
    goal: 'Komm sicher zum Platz zurück',
    rule: 'Erst steigen, bis es reicht. Dann geradeaus nach Hause.',
    words: [{ word: 'Endanflug', means: 'Das letzte Stück nach Hause, ganz ohne Aufwind.' }],
  },
  // --- Für Neugierige ---
  loading: {
    name: 'Leicht oder schwer?',
    idea: 'Zwei rollen auf Rädern den Berg hinab, einer mit schwerem Rucksack. Er ist zuerst unten, aber bergauf plagt er sich.',
    goal: 'Pack das Flugzeug passend zum Tag',
    rule: 'Schwer ist schneller und gleitet nicht schlechter. Leicht steigt besser.',
    words: [{ word: 'Flächenbelastung', means: 'Wie viel Gewicht jedes Stück Flügel trägt.' }],
  },
  ballast: {
    name: 'Wasser im Flügel',
    idea: 'Stell dir einen Rucksack vor, den du unterwegs ausleeren kannst. Im Flügel geht das mit Wasser.',
    goal: 'Sei vor dem leichten Flugzeug oben',
    rule: 'Schwer durch die Strecke, leicht durch den Aufwind.',
    words: [{ word: 'Wasserballast', means: 'Wasser im Flügel, das man jederzeit ablassen kann.' }],
  },
  // --- Sicher unterwegs, freiwillig ---
  langsam: {
    name: 'Zu langsam',
    idea: 'Ein Fahrrad kippt, wenn du fast stehst. Auch dein Flugzeug braucht genug Tempo.',
    goal: 'Spür das Schütteln und werde rechtzeitig schneller',
    rule: 'Schüttelt es, bist du zu langsam. Lass los oder nimm die Nase runter.',
    words: [{ word: 'Strömungsabriss', means: 'Die Luft löst sich vom Flügel. Er trägt kaum noch, und du sinkst.' }],
  },
  acker: {
    name: 'Außenlandung',
    idea: 'Wird der Tank leer, suchst du früh einen Parkplatz. Beim Segelfliegen ist das ein Feld.',
    goal: 'Such dir ein gutes Feld und lande weich',
    rule: 'Such früh ein freies Feld. Wald, Wasser und Häuser meidest du.',
    words: [{ word: 'Außenlandung', means: 'Landen auf einem Feld statt auf einem Flugplatz. Das gehört dazu.' }],
  },
  lesen: {
    name: 'Wolken lesen',
    idea: 'Eine Seifenblase wächst, schillert und platzt. Auch Wolken leben nur eine Weile.',
    goal: 'Nimm die junge Wolke und steig auf 1000 m',
    rule: 'Junge Wolken wachsen noch. Zerrupfte Wolken sind vorbei.',
    words: [{ word: 'Zerfallen', means: 'Die Wolke franst aus. Darunter steigt dann nichts mehr.' }],
  },
  schauer: {
    name: 'Regen voraus',
    idea: 'Ein Schneeschieber drückt den Schnee vor sich hoch. Regen macht das mit der warmen Luft.',
    goal: 'Hol dir vor dem Regen Höhe und komm heil vorbei',
    rule: 'Vor dem Regen steigt es, darin geht es abwärts. Hol dir vorher Höhe.',
    words: [{ word: 'Gewitter', means: 'Regen mit Blitz und Sturm. Davon halten echte Piloten weiten Abstand.' }],
  },
  // --- Für Fortgeschrittene, zählt extra ---
  weite: {
    name: 'Kreis verstellen',
    idea: 'Auf dem Fahrrad fährst du Kurven eng oder weit. Auch dein Flugzeug kann beides.',
    goal: 'Stell den Kreis passend ein und steig auf 1000 m',
    rule: 'Kräftig und schmal: eng. Schwach und breit: weit.',
    words: [{ word: 'Enger Kreis', means: 'Du liegst steiler. Du bleibst innen, sinkst aber mehr.' }],
  },
  seite: {
    name: 'Drehrichtung',
    idea: 'Ein Schraubverschluss geht nur in eine Richtung auf. Beim Kreisen zählt die Seite auch.',
    goal: 'Dreh richtig herum und steig auf 1000 m',
    rule: 'Fallen Zeiger und Ton gleich nach dem Eindrehen? Dann dreh andersherum.',
    words: [{ word: 'Andersherum', means: 'Aus der Linkskurve in die Rechtskurve rollen, oder zurück.' }],
  },
  klappen: {
    name: 'Wölbklappen',
    idea: 'Beim Fahrrad wählst du den Gang passend zum Tempo. So ähnlich ist es hier.',
    goal: 'Stell die Wölbklappe passend und steig auf 1000 m',
    rule: 'Langsam und beim Kreisen: Kreisen. Schnell: Schnell. Dazwischen: Gleiten.',
    words: [{ word: 'Wölbklappe', means: 'Ein Teil hinten am Flügel. Er ändert die Flügelform etwas.' }],
  },
  weg: {
    name: 'Weg wählen',
    idea: 'An der Kasse stellst du dich in die schnellere Schlange. Am Himmel gibt es zwei Reihen Wolken.',
    goal: 'Wechsle die Reihe und steig auf 1000 m',
    rule: 'Schau früh, welche Reihe pralle Wolken hat. Wechsle rechtzeitig.',
    words: [{ word: 'Zweite Reihe', means: 'Wolken weiter hinten, kleiner und tiefer im Bild.' }],
  },
  // --- Zugabe, zählt nicht zum Fortschritt ---
  numbers: {
    name: 'Die Zahlen dahinter',
    idea: 'Hier kannst du selbst an Gewicht und Flügeln drehen. Für alle, die es genau wissen wollen.',
    goal: 'Schaff an beiden Tagen das Ziel',
    rule: 'Das beste Flugzeug gibt es nicht, nur das passende für den Tag.',
    words: [],
  },
};

/** Fachwörter und die Lektion, die sie einführt. Vorher darf sie kein Text benutzen, tests/school-help.ts passt auf. */
export const JARGON: ReadonlyArray<readonly [RegExp, LessonId | null]> = [
  [/\bFahrt\b/, 'steer'],
  [/Aufwind|\bVario\b/, 'sink'],
  [/[Zz]entrier/, 'circle'],
  [/[Kk]lappen|[Aa]bfangen|\bfang(st)? ab\b/, 'landing'],
  [/Thermik|\bB[aä]rt(e|en|s)?\b/, 'cloud'],
  [/Blauthermik/, 'blue'],
  [/Wolkenstraße/, 'street'],
  [/Hangaufwind/, 'slope'],
  [/Leewelle|Linsenwolke/, 'wave'],
  [/Gleitzahl/, 'glide'],
  [/[Bb]este[sn]? Gleiten/, 'speed'],
  [/Endanflug/, 'final'],
  [/Flächenbelastung/, 'loading'],
  [/Polare/, 'speed'],
  [/[Bb]allast/, 'ballast'],
  [/Strömung/, 'langsam'],
  [/Außenlandung/, 'acker'],
  // Das braucht in der Flugschule niemand.
  [/MacCready|kg\/m²|\bm\/s\b|auskurbel|\bLee\b|\bLuv\b|Abwind/, null],
];
