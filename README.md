# Endanflug

Segelflug-Minigame für den Browser: Bärte finden, auskurbeln, weiterfliegen und rechtzeitig landen.

```
npm install
npm run dev      # Spiel unter http://localhost:5173
npm test         # Physik, Spielregeln und Balance mit Testpiloten
npm run build    # fertiges Spiel als eine Datei: dist/index.html, läuft per Doppelklick
```

`?seed=123` an der Adresse ergibt immer dieselbe Strecke, `?weather=cumulus`, `blue`, `windy` oder `showers` die Wetterlage, `?region=kueste`, `seen`, `heide`, `teuto`, `sachsen`, `rhoen`, `alb`, `schwarzwald` oder `alpen` die Region.

- **Flugschule:** fünf Lektionen zu allen Aufwindarten (Thermik mit und ohne Wolken, Wolkenstraße, Hang, Leewelle), jeweils mit Erklärung, Vorführung und Übungsflug. Alles dazu steht in `src/school`.
- **Tagesstrecke:** jeden Tag für alle dieselbe Strecke in einer anderen Region mit demselben Wetter.
- **Freier Flug:** Region auf der Deutschlandkarte und Wetter selbst wählen. Wie sich eine Region fliegt, steht in `src/config/regions.ts`, wie sie aussieht, in `src/render/scenery.ts`.
- **Leewelle:** Bei starkem Wind steigt es hinter den Alpengipfeln bis weit über die Wolken.
- **Wahrzeichen:** Jede Region hat drei bekannte Orte, etwa Neuschwanstein, die Basteibrücke oder den Leuchtturm Westerheversand. Wer sie überfliegt, sammelt sie. Liste in `src/config/sights.ts`, Zeichnungen in `src/render/sights.ts`.
- **Geist:** Der beste Flug auf einer Strecke fliegt beim nächsten Mal mit.
- **Drei Stufen:** Flugschüler, Pilot und Nach Gehör. Strecke und Wetter sind gleich, aber Hilfen fallen weg (`src/config/levels.ts`), und die Luft wird anspruchsvoller (`src/config/rules.ts`): ab Pilot Strömungsabriss und hohe Wolken vor der Sonne, nach Gehör dazu Seitenwind, träges Vario und enge, böige Bärte. Bestwerte und Geister gelten je Stufe und Region.
- **Abzeichen:** 24 besondere Flüge.

Bestwerte, Abzeichen und Geister liegen nur im Browser (`localStorage`).

## Steuerung

| Taste | Wirkung |
|---|---|
| ↑ / ↓ | langsamer und höher / schneller und tiefer |
| Leertaste | ausklinken, einkreisen, im Kreis: zentrieren |
| → | Kreis verlassen |
| ← | Bremsklappen |
| P, M, R | Pause, Ton, Neustart |

## Aufbau

Der Spielkern (`core`, `flight`, `air`, `circling`, `world`, `scoring`, `school`) rechnet nur und kennt den Browser nicht.
`render`, `audio`, `ui` und `meta` lesen den Zustand aus `core/state.ts` und reagieren auf `core/events.ts`, ändern aber nichts daran.
Alle Werte zum Abstimmen stehen in `src/config/tuning.ts`.
