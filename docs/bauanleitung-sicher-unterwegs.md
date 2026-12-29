# Bauanleitung: „Sicher unterwegs“

Vier freiwillige Lektionen und eine Hilfe beim Antippen. Es gelten [flugschule-bauanleitung.md](flugschule-bauanleitung.md) (Ton, Aufbau, Regeln für Texte) und [bauanleitung-ausbau-3.md](bauanleitung-ausbau-3.md) (Kern ohne Browser, Zeilenenden, Prüfen).

## Regeln für alle

- Eigener Arbeitsordner und Zweig. Zuerst `git merge --ff-only flugschule-4`, dann muss diese Datei da sein. Nie pushen, nie auf `main` oder `flugschule-4` wechseln, kein `git stash`.
- **Kein `npm ci`, nichts installieren.** Die Platte ist fast voll. Der Arbeitsordner liegt im Projekt, `npx` findet die Pakete dort von selbst.
- Nur die Dateien, die unten bei der Aufgabe stehen. Registriert ist schon alles. Braucht es mehr, steht es im Bericht.
- Texte in `src/school/script.ts`: höchstens den eigenen Eintrag ändern, wenn er nicht zum fertigen Flug passt.
- Muster: `src/school/weg.ts`, `src/ui/lessons/weg.ts`, `tests/lesson-weg.test.ts`, für Landungen `landing.ts`, für Wolken `cloud.ts`.
- Eigener Test je Lektion: `checkLesson`, dazu mindestens „gelingt nicht von allein“ und die Fehler, die ein Neuling hier macht. `tests/school.test.ts` prüft auch die Vorführung (8 s bis 70 % von `longest`).
- Selbst ansehen: höchstens sechs Bilder, in 1280×720 und 390×844 mit `--touch`: Erklärseite, ein angehaltener Schritt, der Flug allein. Bilder in einen eigenen Ordner außerhalb des Projekts, danach löschen. Den eigenen Server am Ende beenden, nur den.
- Nur die eigenen Tests, `tests/school.test.ts` und `npx tsc --noEmit` laufen lassen, mit `--maxWorkers 2`.
- Fertig: committet, Bericht mit Dateien, Prüfungen und allem, was unsicher ist. Eine Prüfung, die nicht lief, wird genannt.

## 1. Zu langsam (`langsam`)

Dateien: `src/school/langsam.ts`, `src/ui/lessons/langsam.ts` (`.css`), `tests/lesson-langsam.test.ts`.

Regel `stall` einschalten (`rules: { ...CALM, stall: true }`), ruhige Luft, viel Höhe. Tasten `up`, `down`. Logik in `src/flight/stall.ts`.
1. Es ist normal, dass das Flugzeug von allein ruhig fliegt.
2. {up} halten, bis es schüttelt (`buffet`, `glider.slow`). Dort hält es an: Das Schütteln ist die Warnung.
3. Loslassen oder {down}: Es fliegt wieder ruhig.
4. Einmal mit Absicht abreißen lassen: Die Nase fällt von selbst, man verliert Höhe, dann fängt es sich. Beruhigend, ohne Drama. Erst hier fällt das Wort „Strömungsabriss“.
5. Allein: dreimal bis zum Schütteln verlangsamen und rechtzeitig schneller werden, ohne Abriss. Ein Abriss zählt nicht, kostet aber nicht die Übung.

## 2. Außenlandung (`acker`)

Dateien: `src/school/acker.ts`, `src/ui/lessons/acker.ts` (`.css`), `tests/lesson-acker.test.ts`.

Der Flugplatz ist zu weit, die Höhe reicht nicht. Tasten `up`, `down`, `brakes`. `world.surfaceAt(x)` nennt den Boden, `judgeLanding` wertet: Feld ist eine Außenlandung, Wald, Wasser und Dorf sind Bruch. Eigenes `judge`.
1. Der Platz ist zu weit. Kein Problem, wir landen auf einem Feld.
2. Frage mit Pfeilen 1 bis 3 in der Landschaft (`marks`): Welches ist gut? Eines Wald, eines See oder Dorf, eines freies Feld. Der Boden muss im Spiel wirklich dort sein und so aussehen: Seed und Region danach suchen, nicht nur Pfeile malen.
3. Früh entscheiden, Klappen für den Gleitweg, am Boden {up}.
4. Allein auf dem Feld landen, auch zu hart zählt als Fehlversuch mit passendem Rat.
Ehrlich bleiben: In echt achtet man auch auf Wind, Hang, Leitungen und Bewuchs.

## 3. Wolken lesen (`lesen`)

Dateien: `src/school/lesen.ts`, `src/ui/lessons/lesen.ts` (`.css`), `tests/lesson-lesen.test.ts`.

Neu gegenüber Lektion 6 (`cloud`, dort sucht man nur die pralle): Wolken **altern**. Bis man dort ist, kann sie vorbei sein. Lebenslauf in `air.stage`, Aussehen über `growth` und `fray` in `src/air/clouds.ts`. Tasten `up`, `down`, `action`, `exit`.
1. Drei Wolken: eine kleine wachsende, eine große, die schon ausfranst, eine zerrupfte.
2. Zusehen, wie die große zerfällt, während die kleine wächst. Das muss im Bild wirklich zu sehen sein.
3. Frage: Welche trägt noch, wenn du da bist?
4. Allein zur jungen Wolke, einkreisen, auf 1000 m. Wer unter der alten kreist, merkt, dass nichts steigt, und kommt nicht ans Ziel, kann aber noch weiterfliegen.

## 4. Regen voraus (`schauer`)

Dateien: `src/school/schauer.ts`, `src/ui/lessons/schauer.ts` (`.css`), `tests/lesson-schauer.test.ts`.

Wetter `showers`, sonst ruhige Luft. Kräfte in `showerLift` (`src/air/weather.ts`): davor Steigen, darin kräftiges Sinken, der Schauer vergeht nach einer Weile. Tasten `up`, `down`, `action`, `exit`.
1. Die dunkle Wolke mit dem Regen zeigen. Davor ist ein Streifen mit Aufwind.
2. Dort anhalten: Es steigt, einkreisen und Höhe holen.
3. Danach darf man abwarten, bis der Regen nachlässt, oder mit genug Höhe zügig hindurch. Was im Spiel besser ist, bitte messen.
4. Allein bis hinter den Schauer.
Wer ohne Höhe hineinfliegt, schafft es nicht. Ehrlich bleiben: In echt fliegt man nicht durch Schauer und hält von Gewittern weiten Abstand. Das sagt ein Schritt ausdrücklich.

## 5. Hilfe beim Antippen

Dateien: `src/school/steps.ts`, bei Bedarf `src/school/run.ts`, `src/ui/guide.ts`, `src/ui/guide.css`, `src/school/speed.ts`, `src/school/steer.ts`, `tests/school-steps.test.ts`, `tests/lesson-steer.test.ts`, `tests/lesson-speed.test.ts`.

Bei Schritten mit `keepPressed` hält das Spiel wieder an, wenn man zu früh loslässt. Wer immer nur kurz tippt, bekommt jedes Mal gut eine halbe Sekunde Flug und verliert so trotzdem seine Höhe.
- Ab dem zweiten Anhalten läuft das Spiel erst weiter, wenn die Taste ein kurzes Stück **gehalten** wird (rund 0,4 s). Beim Halten füllt sich am Tastenbild ein Ring oder Balken, beim Loslassen leert er sich.
- Die Ansage wird dann deutlicher: nicht tippen, sondern gedrückt lassen.
- Wer schon beim ersten Mal hält, merkt von alldem nichts. Andere Schritte mit `wait: 'key'` bleiben, wie sie sind.
- Rückspulen spielt die Eingaben noch einmal ab, das muss weiter dieselbe Stelle ergeben.
- Test: endloses Antippen (kurz an, länger aus) kostet auch nach zwei Minuten kaum Höhe. Vor der Änderung muss dieser Test scheitern.
- Handyknopf und Tastatur im Browser mit echten Eingaben prüfen, auch `prefers-reduced-motion`.
