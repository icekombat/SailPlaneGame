# Flugschule: So baut man eine Lektion

Wer eine Lektion baut, liest das hier ganz, dazu [flugschule-plan.md](flugschule-plan.md) und als Muster [steer.ts](../src/school/steer.ts) mit [seinem Test](../tests/lesson-steer.test.ts).

## Für wen

Für jemanden, der noch nie ein Segelflugzeug von innen gesehen hat und seit fünf Minuten spielt. Testfrage bei jedem Satz: Versteht das meine Nachbarin beim ersten Lesen?

- Ein Gedanke je Lektion. Höchstens eine neue Taste.
- Erst erleben, dann benennen. Ein Fachwort fällt frühestens, wenn man die Sache gerade sieht oder hört.
- Ein Satz hat höchstens 14 Wörter, eine Ansage höchstens zwei Sätze, ein Text höchstens eine Zahl.
- Der Lehrer duzt, lobt konkret und kurz und schimpft nie. Bei Fehlern sagt er, was man als Nächstes tut.
- Nur sagen, was im Spiel wirklich passiert und in echt stimmt.

`checkLesson(lesson)` aus `tests/school-help.ts` prüft diese Regeln und fliegt die Übung mit dem Musterschüler durch. Es sperrt auch Fachwörter, die erst später dran sind (`JARGON` in `script.ts`).

## Aufbau

| Datei | Was drinsteht |
|---|---|
| `src/school/script.ts` | Name, Vergleich, Ziel, Merksatz und Fachwörter aller Lektionen. **Nicht ändern**, Vorschläge melden. |
| `src/school/<id>.ts` | Die Übung selbst: Schritte, Ziel, Rat, Vorführung. Kennt keinen Browser. |
| `src/ui/lessons/<id>.ts`, `.css` | Zeichnung für die Erklärseite (`art`), auf Wunsch eine Anzeige im Flug (`live`) oder eine ganze Seite (`workshop`). |
| `tests/lesson-<id>.test.ts` | Eigener Test, er beginnt mit `checkLesson`. |

Wichtige Felder einer Übung (`FlightLesson` in `lesson.ts`):

- `steps`: was der Lehrer ansagt, siehe `Step` in `steps.ts`. `wait: 'key'` hält das Spiel an, bis die Taste kommt. `wait: 'ok'` wartet auf „Verstanden“, `wait: 'answer'` auf die richtige Antwort. `when` lässt einen Schritt erst an seiner Stelle beginnen, `until` hält ihn, bis etwas erreicht ist.
- In Texten stehen Tasten als `{up}`, `{down}`, `{action}`, `{exit}`, `{brakes}`, `{dump}`. Die Oberfläche setzt Taste oder Knopf ein. Nie „Leertaste“ schreiben.
- `keys`: nur diese Tasten wirken in der Übung.
- `pace`: 0,6 bis 0,7 in den ersten Lektionen, später 0,8 bis 1.
- `marks`: Ringe, sichtbare Aufwindsäulen und Pfeile in der Landschaft.
- `aloneSince(game)`: Zeitpunkt, ab dem ohne Ansagen geflogen wird. Null, solange der Lehrer spricht. Die Uhr für `longest` läuft erst ab da.
- `coach`: ein Rat für jeden Augenblick allein, kurz und passend zur Lage.
- `failures`: was der Lehrer nach einem Fehlversuch sagt. Danach geht es am letzten Schritt weiter.
- `pilot`: wie der Lehrer es vormacht. Er sieht nur, was auch der Schüler sieht.

Anhalten sparsam: drei bis sieben Schritte, davon höchstens zwei hintereinander mit „Verstanden“. Wer mitmacht, ist in ein bis zwei Minuten fertig.

## Ansehen

- `npx vite --port <eigener Port> --strictPort`, dann
- `?lesson=circle` öffnet eine Lektion, auch wenn sie noch gesperrt ist.
- `?lesson=circle&at=6.5&hold` lässt den Musterschüler 6,5 Sekunden vorfliegen und hält dort an. Mit `&demo` fliegt der Lehrer.
- `node scripts/shot.mjs "http://localhost:<Port>/?lesson=circle&at=6.5&hold" bild.png --size 390x844 --touch` macht ein Bild.

## Drehbücher

Die Ansagen sind Vorschläge in der richtigen Tonlage. Der Ablauf gilt, einzelne Wörter dürfen sich ändern.

### 2. Sinken und Steigen (`sink`)

ASK 21, ruhige Luft, davor zwei Aufwinde. Tasten: `up`, `down`.
1. „Schau auf die Höhe: Du sinkst langsam. Das ist beim Segelfliegen ganz normal.“ (zeigt auf Höhe, wartet auf ok)
2. Die erste steigende Luft ist als leuchtende Säule zu sehen: „Siehst du die leuchtende Luft? Dort steigt sie nach oben. Flieg einfach hindurch.“
3. In der Säule hält das Spiel an, Zeiger auf das Instrument: „Hörst du den hellen Ton? Der Zeiger geht hoch, du steigst.“
4. Dahinter, im Sinken: „Und jetzt? Schau auf den Zeiger.“ Antworten: „Ich steige“ / „Ich sinke“.
5. Allein: Weitere Aufwinde ohne sichtbare Säule. Mitten in jedem und dazwischen fragt der Lehrer „Steigst du gerade?“, zusammen drei Mal. Ziel ist, das am Ton zu hören.

### 3. Kreisen (`circle`)

ASK 21. Tasten: `up`, `down`, `action`, `exit`. Der Aufwind ist anfangs als Säule zu sehen.
1. „Gleich steigt die Luft. Fliegst du geradeaus, bist du gleich wieder draußen.“ (ok)
2. In der Säule hält das Spiel an: „Es steigt! Drück {action}, dann kreist du hier.“ (wartet auf die Taste)
3. Nach einer Runde: „Hör zu: Der Ton wird im Kreis mal höher, mal tiefer.“ (Zeiger aufs Instrument, läuft weiter)
4. Beim höchsten Ton hält es an: „Jetzt ist der Ton am höchsten. Drück noch einmal {action}, dann rückt der Kreis dorthin.“
5. „Super, jetzt steigst du schneller. Mach das ruhig noch einmal beim höchsten Ton.“
6. Allein steigen bis 1000 m. Dort: „Hoch genug! Mit {exit} fliegst du weiter.“ (wartet auf die Taste), danach ist die Lektion geschafft.

### 4. Landen (`landing`)

ASK 21, Platz voraus. Tasten: `up`, `down`, `brakes`.
1. „Da vorn ist der Flugplatz. Wir sind noch viel zu hoch.“ (ok, Zeiger auf die kleine Seitenansicht oder Pfeil auf den Platz)
2. „Halte {brakes}: Klappen fahren aus den Flügeln, und du sinkst steiler.“ (Taste)
3. „Loslassen. Schon gleitest du wieder flach weiter.“
4. „Der Punkt zeigt, wo du aufsetzt. Liegt er auf der Bahn, hältst du {brakes}.“
5. Kurz vor dem Boden: „Jetzt {up}! Nase hoch, damit es weich wird.“ Hier wird die Zeit langsam oder hält an.
6. Danach dieselbe Landung noch einmal allein, von etwas anderer Höhe.

### 5. Dein erster Alleinflug (`solo`)

Einsitzer (K 8). Alle Tasten bis auf Wasser. Keine Ansagen außer der ersten: „Ich bleibe hier unten stehen. Du schaffst das!“ (ok). Danach ein sicherer Aufwind mit Wolke, dann der Platz. Der Lehrer steht sichtbar am Platz (Pfeil „Dein Lehrer“). Rat gibt es nur in Not: zu tief, vorbeigeflogen, zu schnell. Kein Mindestergebnis an Höhe: Wer nach dem Aufwind heil auf dem Platz landet, hat es geschafft. Der Satz nach dem Flug beschreibt genau diesen Flug.

### 6. Aufwind unter Wolken (`cloud`)

1. Drei Wolken sind im Bild, zwei zerfallen: „Welche Wolke trägt? Such die pralle mit glatter Unterseite.“ Pfeile „1“, „2“, „3“ an den Wolken, Antworten 1 bis 3.
2. „Genau, flieg darunter. Diesmal ohne leuchtende Säule.“
3. Allein: einkreisen, Kreis verschieben, auf 1000 m steigen. Kein Anhalten mehr.

### 7. Aufwind ohne Wolken (`blue`)

1. „Heute ist keine Wolke da. Welcher Boden wird in der Sonne am heißesten?“ Antworten: „See“ / „Wald“ / „trockenes Feld“.
2. „Und schau, dort kreisen Vögel. Sie sparen Kraft und lassen sich hochtragen.“ Pfeil „Vögel“.
3. Allein hinfliegen und steigen.

### 8. Straße am Himmel (`street`)

1. „Siehst du die Wolken? Sie stehen hintereinander wie an einer Schnur.“ (ok)
2. In der ersten Steigzone: „Es steigt, aber diesmal kreist du nicht. Bleib einfach geradeaus.“
3. „Steigt es, nimm {up} und nutze es länger aus. Dazwischen {down}.“ Nur, wenn man das im Spiel wirklich merkt.
4. Allein bis ans Ende.

### 9. Fliegen am Hang (`slope`)

1. „Der Wind bläst gegen den Berg. Er muss nach oben, und du darfst mit.“ (ok)
2. Am Hang: „Es steigt! Bleib dicht am Berg und folge ihm mit {up} und {down}.“
3. Zu hoch: „Hier oben trägt es kaum noch. Geh wieder etwas tiefer.“
4. Allein bis ans Ende.

### 10. Die große Welle (`wave`)

1. „Es stürmt, aber die glatte Wolke steht ganz still. Darunter liegt die Welle.“ Pfeil auf die Wolke. (ok)
2. „Hinter dem Berg geht es erst hinunter. Keine Angst, flieg zügig hindurch.“
3. Im Steigen hält es an: „Merkst du, wie ruhig das ist? Kreise mit {action}.“
4. Allein bis über die Wolken.

### 11. Wie weit kommst du? (`glide`)

1. Frage vor dem Flug: „Links ein altes Flugzeug, rechts dein neues. Welches kommt weiter?“ Antworten: „Das alte“ / „Meins“ / „Beide gleich“. Auch bei falscher Antwort freundlich: „Schauen wir es uns an.“ Beide fliegen los.
2. „Die gelbe Linie zeigt, wie weit deine Höhe noch reicht.“ (Zeiger auf die Anzeige)
3. „Zieh kurz {up}. Was macht die Linie?“ Sie wird kürzer: „Siehst du? Ruhig geradeaus kommst du am weitesten.“
4. Allein bis zum Platz.

### 12. Das richtige Tempo (`speed`)

Keine Kurve, keine Tabelle. Eine Seitenansicht mit einer Linie bis zum Boden und drei Fähnchen für langsam, schnell und mittel.
1. „Flieg langsam: Halte {up}. Wo landet die Linie?“ Das Fähnchen bleibt stehen.
2. „Jetzt schnell: Halte {down}.“
3. „Und jetzt lass los.“
4. Frage: „Womit kommst du am weitesten?“ Antworten: „langsam“ / „schnell“ / „dazwischen“.
5. Allein: mit diesem Tempo über ein Ziel gleiten, das nur so zu erreichen ist.

### 13. Nach Hause (`final`)

1. „Dort liegt dein Platz. Diese Karte sagt, ob deine Höhe bis dahin reicht.“ (Zeiger auf die Karte)
2. „Noch fehlt etwas. Hol es dir unter der Wolke.“
3. Sobald es mit Polster reicht: „Jetzt reicht es, sogar mit Polster. Flieg mit {exit} nach Hause!“ (Taste)
4. Allein heim, die Nase in Ruhe lassen.

### 14. Leicht oder schwer? (`loading`)

Eine Seite, kein Flug. Zwei gleiche Flugzeuge, eines leicht (nur ein Mensch), eines schwer (mit Gepäck oder Wasser, sichtbar beladen).
1. „Rennen 1: Beide gleiten los. Wer ist zuerst da?“ Tippen, dann läuft das Rennen als kleiner Film. Auflösung in einem Satz.
2. „Rennen 2: Beide kreisen im Aufwind. Wer ist zuerst oben?“ Ebenso.
3. „Jetzt packst du.“ Zwei Tage als Bilder: wenige schwache Aufwinde, viele starke Aufwinde. Je Tag „leicht“ oder „schwer“ wählen, danach ein kleiner Film, was passiert.
Keine Zahlen, keine Formel, kein Regler. Die Filme beruhen auf den echten Werten aus dem Spiel, nicht auf ausgedachten.

### 15. Wasser im Flügel (`ballast`)

1. „Deine Flügel sind voll Wasser. Das andere Flugzeug ist leer.“ (ok, Zeiger aufs Wasser)
2. Unterwegs: „Schau zurück: Schwer bist du schneller.“
3. Im Aufwind: Kreisen ohne Hilfe. Dann hält es an: „Jetzt stört das Gewicht beim Steigen. Lass das Wasser mit {dump} ab.“ (Taste)
4. Allein zuerst oben sein. Keine Tabelle, nur zwei Höhenbalken nebeneinander.
