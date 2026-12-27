# Bauanleitung für den Ausbau 3

Für alle, die ein Paket aus [plan-eigene-ideen.md](plan-eigene-ideen.md) bauen. Sprache im Spiel, in Kommentaren und in Commits: Deutsch. Texte im Spiel duzen, sind kurz und erklären jedes Fachwort.

## Regeln

- **Eigener Arbeitsordner, eigener Zweig.** Stand prüfen: Diese Datei muss vorhanden sein, sonst `git merge --ff-only ausbau-3`. Nie auf `main` oder `ausbau-3` wechseln, nie pushen, kein `git stash`.
- **Fehlt `node_modules`:** `npm ci`. Danach nichts Neues installieren, das Spiel hat keine Laufzeit-Abhängigkeiten.
- **Kern ohne Browser:** In `core, flight, air, circling, world, scoring, config, school, tour, analysis, igc` kommen `window`, `document`, `performance`, `localStorage` und `Math.random` nicht vor, auch nicht als Name. Zufall nur über `hash` aus `core/random.ts`, mit einem noch freien Kanal.
- **Gleicher Seed, gleicher Tag.** Alles in der Luft hängt nur von Seed, Ort und Zeit ab.
- **Region nie direkt fragen:** `world.regionAt(x)` oder `regionOnLeg(world, abschnitt)`. Auf der Reise wechselt die Region unterwegs, `world.region` ist nur die Gegend am Start.
- **Nur eigene Dateien.** Jedes Paket nennt seine Dateien. Muss etwas in eine fremde, dann so klein wie möglich, und es steht im Bericht. Neues kommt in neue Dateien. In `src/main.ts` und `index.html` nur wenige Zeilen.
- **Zeilenenden** der Datei beibehalten (viele haben CRLF).
- **Handy zuerst mitdenken:** 390×844, 844×390 und 1280×720. Finger brauchen mindestens 44 px, auch Tastatur und Vorlesen müssen gehen.
- **Flüssig bleiben:** Aufwendiges einmal auf eine eigene Leinwand malen und wiederverwenden, nichts Teures in jedem Bild.

## Prüfen

- `npx tsc --noEmit` und nur die betroffenen Tests: `npx vitest run --dir tests --maxWorkers 2 --testTimeout 120000 <dateien>`. Den ganzen Testlauf macht die Leitung, mehrere arbeiten gleichzeitig auf diesem Rechner.
- Nur `tests/balance-*.test.ts` starten, die das Paket wirklich betreffen.
- Jedes Paket bringt eigene Tests mit. Bestehende Tests nicht aufweichen. Muss eine Grenze anders sein, steht der Grund im Bericht.
- **Selbst ansehen:** `npx vite --port <eigener Port> --strictPort`, dann `node scripts/shot.mjs <url> <bild.png> [--size BxH] [--touch] [--wait ms] [--click sel] [--eval js] [--key code]`. Mindestens 2500 ms warten, höchstens zwei Bilder gleichzeitig. Bilder wirklich öffnen und kritisch ansehen, nicht nur erzeugen. Am Ende den eigenen Server beenden, und nur den.
- Nützliche Adressen: `?seed=5&region=heide&weather=cumulus`, `?lesson=<id>&at=<s>&hold`.

## Fertig heißt

Alles committet, in kleinen Schritten, letzte Zeile der Nachricht: `Co-Authored-By: Claude <noreply@anthropic.com>`. Bericht: was gebaut ist, welche Dateien, was geprüft wurde, was offen oder unsicher ist. Ehrlich, keine Vermutungen als Tatsachen.
