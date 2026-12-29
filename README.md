# Endanflug

Segelflug-Minigame für den Browser: Bärte finden, auskurbeln, weiterfliegen und rechtzeitig landen.

```
npm install
npm run dev      # Spiel unter http://localhost:5173
npm test         # Physik, Spielregeln und Balance mit Testpiloten
npm run build    # fertiges Spiel als eine Datei: dist/index.html, läuft per Doppelklick
SITE_URL=https://… npm run build   # trägt zusätzlich die Adresse für die Link-Vorschau ein
```

`?seed=123` an der Adresse ergibt immer dieselbe Strecke, `?weather=cumulus`, `blue`, `windy` oder `showers` die Wetterlage, `?region=kueste`, `seen`, `heide`, `brandenburg`, `teuto`, `harz`, `sachsen`, `thueringen`, `rhoen`, `eifel`, `bayerwald`, `alb`, `schwarzwald` oder `alpen` die Region.

- **Flugschule:** 15 Lektionen in fünf Kapiteln: Gleitzahl, richtige Fahrt, Flächenbelastung, Wasserballast, alle fünf Aufwindarten, Landen und Endanflug. Jede hat eine Erklärung und etwas zum Selbermachen: einen Übungsflug mit Vorführung, einen Vergleich gegen ein zweites Flugzeug oder eine Werkstatt mit Reglern. Jedes Kapitel bringt ein Abzeichen. Eine Lektion ist je eine Datei in `src/school` (Ablauf und Texte) und `src/ui/lessons` (Zeichnung und Anzeige). Was noch kommen könnte, steht in [docs/lehrplan.md](docs/lehrplan.md).
- **Tagesstrecke:** jeden Tag für alle dieselbe Strecke in einer anderen Region mit demselben Wetter.
- **Flugplatz als Startbildschirm:** Statt eines Menüs klickt man die Orte am Platz an: Halle (Flugzeug), Vereinsheim (Flugschule), Kartentisch (freier Flug), Tafel (Tagesstrecke), Anhänger (Deutschlandflug), Mast (Abzeichen) und die Menschen am Flugzeug (Schwierigkeit). Dahinter liegt die Landschaft der nächsten Strecke, das Licht folgt der Uhrzeit. Wo alles steht, sagt `src/render/base/layout.ts`, gemalt wird in `src/render/base/`, die Schilder legt `src/ui/base.ts` darüber.
- **Freier Flug:** Eine von vierzehn Regionen auf der Deutschlandkarte und Wetter selbst wählen. Wie sich eine Region fliegt, steht in `src/config/regions.ts`, wie der Boden aussieht, in `src/render/scenery.ts`, die gemalte Ferne in `src/render/vista/regions.ts`, Licht und Luft in `src/render/atmosphere.ts`. Eine neue Region braucht dort je einen Eintrag, dazu drei Wahrzeichen, ein Abzeichen und einen Balancetest.
- **Deutschlandflug:** Eine durchgehende Reise durch neun Regionen von der Nordsee bis zu den Alpen, in möglichst wenigen Tagen. Am Etappenziel fliegt man einfach weiter, das Land verändert sich dabei allmählich. Wer auf einem Platz landet, startet am nächsten Morgen dort, eine Außenlandung kostet einen Tag extra, ein Bruch zwei. An drei Stellen wählt man den Weg (Heide oder Brandenburg, Teutoburger Wald oder Harz, Sächsische Schweiz oder Eifel), eine kleine Karte zeigt ihn im Flug. Die Vorhersage zeigt, ob sich Warten lohnt. Ein abgebrochener Flug zählt wie eine Außenlandung. Regeln in `src/tour/trip.ts`, Route in `src/tour/stages.ts`, Wetter in `src/tour/forecast.ts`, die Übergänge in `src/world/route.ts` und `src/render/horizon.ts`.
- **Flugzeuge:** Im freien Flug stehen 17 echte Muster bereit, vom Grunau Baby IIb bis zur eta, mit ihren echten Kennzahlen. Die Instrumente nutzen eine angenäherte Polare und die Zeit läuft im Spiel schneller. Elf davon nehmen Wasserballast mit: Voll gleitet man bei höherem Tempo besser, steigt aber schlechter. Jedes Muster hat eigene Bestwerte und Geister. Tagesstrecke und Deutschlandflug fliegen alle mit demselben erfundenen Vereinsflugzeug, damit sie vergleichbar bleiben. Daten in `src/config/planes.ts`, Umrechnung ins Spiel in `src/flight/polar.ts`.
- **Echter Flug:** Eine IGC-Datei aus Logger, Flugrechner oder Onlinewettbewerb wählen, und der Flug fliegt als Geist mit. Er wird dafür verdichtet: Eine Flugstunde dauert 26 Sekunden, acht Kilometer werden zu einem, viele Bärte zu wenigen. Reisetempo, Kreisanteil und die höchsten und tiefsten Stellen bleiben erkennbar, sehr schnelle Flüge werden etwas gebremst. Die Datei bleibt im Browser. Gemerkt wird nur der verdichtete Flug mit Datum und Muster, ohne Koordinaten und Namen. Solche Runden zählen nicht für die Bestwerte. Alles dazu steht in `src/igc`.
- **Gegen Testpiloten:** Drei verschieden starke Gegner fliegen gleichzeitig dieselbe Strecke, jeder in seinem eigenen Spiel (`src/race`). Ein Streckenbalken zeigt, wer wo und wie hoch fliegt. Nach der Landung schaut man den anderen zu oder lässt das Ergebnis sofort ausrechnen. Rennen zählen nicht für Bestwerte und Abzeichen.
- **Mit Freunden:** Bis zu acht Leute fliegen gleichzeitig dieselbe Strecke, verabredet über einen Link oder einen sechsstelligen Code. Beim Entwickeln läuft der nötige Lobbyserver von selbst mit. Aufbau: [docs/mehrspieler.md](docs/mehrspieler.md), kostenlos ins Netz bringen: [docs/server-einrichten.md](docs/server-einrichten.md).
- **Auswertung:** Nach jedem Flug zeigt ein Höhenprofil, wo man gekreist ist, wo Hang, Wolkenstraße oder Welle getragen haben und wo es abwärts ging, dazu Kennzahlen und höchstens zwei Sätze: was gut war und was beim nächsten Mal hilft. Die Rechnung steht in `src/analysis`.
- **Teilen:** Macht aus dem Flug ein Bild mit kurzem Text, über das Teilen-Menü des Geräts oder als Download. Das Spiel selbst lädt dabei nichts hoch.
- **Wolkenflug:** Ein Bart trägt in seiner Wolke weiter, bis er im oberen Teil nachlässt. Je tiefer man darin steckt, desto weniger sieht man, bis nur noch Flugzeug und Vario bleiben. Form und Dichte der Wolken stehen in `src/air/clouds.ts`, der Nebel in `src/render/fog.ts`. Wolkenstraßen tragen weiterhin nur bis an die Basis.
- **Leewelle:** Bei starkem Wind steigt es hinter den Alpengipfeln und dem Harz bis weit über die Wolken.
- **Wahrzeichen:** Jede Region hat drei bekannte Orte, etwa Neuschwanstein, die Basteibrücke oder den Leuchtturm Westerheversand. Wer sie überfliegt, sammelt sie. Liste in `src/config/sights.ts`, Zeichnungen in `src/render/sights.ts`.
- **Geist:** Der beste Flug auf einer Strecke fliegt beim nächsten Mal mit.
- **Drei Stufen:** Flugschüler, Pilot und Nach Gehör. Strecke und Wetter sind gleich, aber Hilfen fallen weg (`src/config/levels.ts`), und die Luft wird anspruchsvoller (`src/config/rules.ts`): ab Pilot Strömungsabriss, hohe Wolken vor der Sonne, eine zweite Wolkenreihe (Q oder E) und ein verstellbarer Kreis (↑ ↓), nach Gehör dazu Seitenwind, träges Vario, enge, böige Bärte, die Drehrichtung (Q oder E beim Kreisen) und Wölbklappen (F). Vier freiwillige Lektionen „Für Fortgeschrittene“ erklären das, vier weitere unter „Sicher unterwegs“ Strömungsabriss, Außenlandung, Wolken und Schauer. Bestwerte und Geister gelten je Stufe und Region.
- **Abzeichen:** 35 Abzeichen für Flüge, Entdeckungen und die Flugschule.

Bestwerte, Abzeichen und Geister liegen nur im Browser (`localStorage`).

## Steuerung

| Taste | Wirkung |
|---|---|
| ↑ / ↓ | langsamer und höher / schneller und tiefer |
| Leertaste | ausklinken, einkreisen, im Kreis: zentrieren |
| → | Kreis verlassen |
| ← | Bremsklappen |
| L | Wasserballast ablassen, nochmal: Ventile schließen |
| Q oder E | ab Pilot die Reihe wechseln, bei Nach Gehör im Kreis die Drehrichtung wechseln |
| F | bei Nach Gehör die Wölbklappe verstellen, sofern vorhanden |
| P, M, R | Pause, Ton, Neustart |

Ab Pilot verstellen ↑ und ↓ im Kreis die Kreisweite. Mit → fliegst du weiter.

## Aufbau

Der Spielkern (`core`, `flight`, `air`, `circling`, `world`, `scoring`, `school`, `tour`, `igc`, `analysis`) rechnet nur und kennt den Browser nicht.
`render`, `audio`, `ui` und `meta` lesen den Zustand aus `core/state.ts` und reagieren auf `core/events.ts`, ändern aber nichts daran.
Alle Werte zum Abstimmen stehen in `src/config/tuning.ts`.
Die Anzeige auf Handy und Tablet steht in `src/handy.css`, Offline-Betrieb und wacher Bildschirm in `src/webapp`.

## Als App und im Netz

Alles Nötige steckt in `dist/index.html`. Liegt der ganze Ordner `dist` auf einer https-Seite, lässt sich das Spiel auf dem Startbildschirm ablegen und läuft nach dem ersten Besuch auch ohne Netz (`public/sw.js`). Neue Fassungen kommen beim nächsten Öffnen mit Netz an.

Jeder Push auf `main` veröffentlicht das Spiel, sofern alle Tests durchlaufen (`.github/workflows/pages.yml`). Von Hand geht es unter Actions mit „Spiel veröffentlichen“. Vorher einmal unter Settings > Pages als Quelle „GitHub Actions“ wählen. Bei einem privaten Repo braucht das GitHub Pro oder Team, und die Seite selbst ist immer öffentlich.

Wie man Anfänger beim ersten Spielen beobachtet, steht in `docs/spieltest.md`.

[Spieltest aus Einsteiger- und Streckenflugsicht](docs/spieltest-auswertung.md)
