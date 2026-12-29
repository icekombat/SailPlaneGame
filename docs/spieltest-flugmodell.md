# Flugmodell im Spieltest

## Urteil aus Sicht eines erfahrenen Streckenfliegers

**8 von 10 als taktisches Segelflugspiel.** Am meisten überzeugt die Frage, ob man einen schwachen Aufwind auskurbelt oder mit der vorhandenen Höhe weiterfliegt. Die Antwort hängt spürbar von der Gegend, der Tageszeit und dem Flugzeug ab. Besonders aufschlussreich ist derselbe Aufwind mit leeren und vollen Tanks. Die schnellere Fahrt auf Strecke muss das schlechtere Steigen im Kreis erst wieder einbringen.

Die beiden Schwächen im Ausgangsstand betreffen ausgerechnet die letzte Entscheidung vor dem Platz. Wenn ich langsam aus einem Aufwind komme, überschätzt der Rechner meine Reserve. Wenn ich in geringer Höhe einen Kreis verlasse, kann das Flugzeug im Boden verschwinden. Aus Anfängersicht ist das besonders irritierend, weil beides nach einer richtigen Eingabe passieren kann.

Dies ist eine Rollenbewertung mit dem Spielkern. Es gab weder einen realen Prüfungsflug noch eine Begutachtung durch einen lizenzierten Fluglehrer. Die folgenden Zahlen beschreiben ausschließlich das Spiel.

## 196 Vergleichsflüge vor der Änderung

Für die erste Serie flog das Vereinsflugzeug jede Kombination aus den 14 Regionen, vier Wetterkarten und drei Stufen bis zum Ende. Die Seeds 3800 bis 3813 entsprechen der Reihenfolge von `REGION_IDS`. Pro Kombination gab es einen Flug. Die Tabelle zeigt die mittlere Strecke in km je 14 Flüge und die Landungen je 56 Flüge.

| Stufe | Wolkenthermik | Blauthermik | Starker Wind | Schauer | Flugplatz | Außenlandung | Bruch |
|---|---:|---:|---:|---:|---:|---:|---:|
| Flugschüler | 74,6 | 68,9 | 72,9 | 71,0 | 46 | 4 | 6 |
| Pilot | 75,7 | 66,6 | 78,4 | 75,4 | 49 | 5 | 2 |
| Nach Gehör | 67,3 | 57,1 | 58,1 | 64,0 | 42 | 3 | 11 |

Die Testpiloten drehten insgesamt 1.432-mal ein. Auf „Pilot“ kamen sie bei starkem Wind am weitesten. Auf „Nach Gehör“ fielen dagegen die Flüge bei Blauthermik und starkem Wind besonders kurz aus. Das ist bei nur einem Seed je Region ein Hinweis, keine belastbare Rangfolge. Auch das scheinbar leichtere „Pilot“ täuscht. Der Testpilot nutzt die zweite Reihe und wertet für einige Entscheidungen die aktuelle Luftbewegung direkt aus. Er muss keine Wolken im Bild erkennen und keinen Ton selbst deuten. Aus diesen Zahlen lässt sich keine menschliche Erfolgsquote ableiten.

In der zweiten Serie flog derselbe Testpilot alle 17 Muster auf „Nach Gehör“ mit Wolkenthermik in der Rhön, Seed 3808, darunter zusätzlich alle elf wasserfähigen Muster mit vollen Tanks. **P** steht für Flugplatz, **A** für Außenlandung und **B** für Bruch. Alle Strecken in km.

| Muster | Trocken | Mit Wasser |
|---|---:|---:|
| Grunau Baby IIb | 65,7 P | – |
| K 8 B | 81,9 P | – |
| ASK 13 | 82,0 P | – |
| Ka 6 CR | 82,1 P | – |
| ASK 21 | 97,7 A | – |
| Standard Libelle 201 B | 97,9 A | 98,2 B |
| Astir CS | 98,3 B | 98,6 B |
| LS 4 | 113,6 P | 130,4 P |
| ASW 20 | 101,5 B | 114,4 A |
| Discus b | 99,7 B | 130,4 P |
| Duo Discus | 114,1 A | 130,4 P |
| LS 8 | 130,5 P | 130,6 A |
| ASW 27 B | 145,4 P | 131,2 A |
| ASG 29 | 145,5 P | 131,1 A |
| ASH 25 | 145,9 A | 145,5 P |
| ASW 22 B | 145,8 A | 145,6 A |
| eta | 162,1 A | – |

Die LS 4 schaffte mit Ballast einen Platz mehr, die ASW 27 B sogar weniger Strecke. Der Testpilot lässt unterwegs kein Wasser ab. Wer das selbst nachspielt, kann an derselben Stelle einen dritten Versuch mit geöffnetem Ventil machen. Das Anhalten und Wiederaufnehmen des Ablassens wurde separat im bestehenden Ballasttest geprüft.

Für beide Serien kam `flyBot` aus [tests/bot.ts](../tests/bot.ts) mit 60 Schritten pro Sekunde zum Einsatz. Die Aufrufe lassen sich in einem temporären Vitest-Test mit folgenden Parametern wiederholen. Die Bot-Entscheidungen nutzen den Ankunftsrechner, daher können die neuen Ergebnisse abweichen.

```ts
const opts = { ...SKILLED, clouds: true, widens: true, chooses: true, turns: true, flaps: true };
for (const level of LEVEL_IDS) for (const { kind } of Object.values(WEATHER)) {
  const runs = REGION_IDS.map((id, i) => flyBot(3800 + i, opts, kind, 1 / 60, LEVELS[level].rules, REGIONS[id]));
  console.log(level, kind, runs.map(({ result, circles }) => [result?.km, result?.kind, circles]));
}
for (const plane of Object.values(PLANES)) {
  for (const wet of waterFor(plane) ? [false, true] : [false]) {
    console.log(plane.id, wet, flyBot(3808, opts, 'cumulus', 1 / 60, LEVELS.pro.rules, REGIONS.rhoen, plane, wet).result);
  }
}
```

Separat deckten die Projekttests in [custom.test.ts](../tests/custom.test.ts) 126 weitere Flüge ab. Drei Seeds je Region trafen auf schwache Luft, schwache Luft mit Wind und Regen sowie üppiges Wetter. Alle endeten innerhalb der vorgegebenen **Spielzeit**. Beim ersten parallelen Durchlauf überschritt eine Gruppe das 30-Sekunden-Zeitlimit des Testwerkzeugs. Beim isolierteren Nachlauf bestand sie in rund 19 Sekunden.

Die Prüfungen in [game.test.ts](../tests/game.test.ts), [clouds.test.ts](../tests/clouds.test.ts) und [lesson-wave.test.ts](../tests/lesson-wave.test.ts) ergänzten die Vergleichsflüge um gezielte Durchflüge und Messungen. Dazu gehörten Thermik mit und ohne Wolken, Wolkeninneres, Hang, Wolkenstraße, Schauerfront, Regenschacht und Leewelle. Getrennte Tests prüften unter anderem automatisches Ausklinken, Warnung und Abriss, Wölbklappen, Kreisweite, Drehrichtung, Reihenwechsel und die Varioverzögerung.

## Zwei reproduzierbare Grenzfälle

### 1. Der Ankunftsrechner übersieht fehlende Fahrt

Start bei 1.000 m, 4 km bis zum Ziel auf Höhe null, ruhende Luft, Fahrt bei 68 % der Geschwindigkeit des besten Gleitens. Dann Knüppel neutral. Gemessen wurde mit 120 Schritten pro Sekunde bis zum ersten Überschreiten der Ziellinie. So lässt sich der Effekt von Wetter und Gelände trennen.

| Flugzeug | Anzeige vorher | Tatsächliche Höhe | Abweichung der Anzeige |
|---|---:|---:|---:|
| Vereinsflugzeug | 722 m | 716 m | +6 m |
| ASK 21 | 805 m | 811 m | −6 m |
| Discus b mit Wasser | 848 m | 789 m | +59 m |
| ASW 27 B mit Wasser | 861 m | 806 m | +55 m |
| eta | 885 m | 859 m | +26 m |

Der Fehler ist relativ zur Resthöhe am Ziel entscheidend. Beim Discus könnte ein scheinbares Polster von 30 m in ruhiger Luft bereits fehlen. Die bisherige Rechnung berücksichtigt überschüssige Fahrt, setzt aber ein Defizit auf null.

**Umgesetzt, hohe Priorität.** Der [Rechner](../src/flight/flight.ts) zieht die zum Beschleunigen nötige Höhe ab. Für die letzten ungefähr zwei Flugsekunden geht die Korrektur allmählich auf null zurück. Direkt am Ziel zählt die vorhandene Höhe. Beim erneuten Versuch zeigte der Discus **750 m** an und erreichte **789 m**. Die Differenz ist die bewusst eingeplante Reserve für sinkende Luft. Unvorhergesehene Abwinde können sie weiterhin aufbrauchen.

### 2. Beim Verlassen des Kreises geht es unter die Bahn

Seed 3808, Rhön, Blauthermik, „Nach Gehör“, Vereinsflugzeug. Im Test mit `startInAir(0, 100, 300)` ist die Luft nach Tagesende ruhig. Direkt eindrehen, bis auf 10 m über der Bahn kreisen, dann weiterfliegen. Das Spiel meldete noch Geradeausflug, obwohl die Höhe bereits 15,7 m unter der Bahn lag. Im nächsten Schritt gab es 50 Punkte für weiches Aufsetzen.

**Umgesetzt, hohe Priorität.** Beim [Ausleiten](../src/circling/circling.ts) darf der sofortige Fahrtaufbau höchstens die halbe verbleibende Höhe kosten. Die übrige Beschleunigung geschieht im regulären Flug. Die Grenze ist eine spielerische Abstimmung. Beim Nachflug blieben **4,9 m über der Bahn** und der nächste Schritt war weiterhin Flug. Bei ausreichender Höhe bleibt die bisherige Ausleitfahrt erhalten. Auch beim Eindrehen misst die [Wertung im Spielkern](../src/core/game.ts) nun den tatsächlichen Höhenverlust, denn der energiekompensierte Variowert blendet die Umwandlung von Höhe in Fahrt aus.

Drei kurze [Regressionstests](../tests/physics.test.ts) prüfen die Ankunftshöhe, die Energieerhaltung beim Ausleiten und einen harten Bodenkontakt beim Eindrehen. Die Lektionen „Nach Hause“, „Alleinflug“ und „Landen“ wurden nach der Änderung ebenfalls durchgespielt.

## Einordnung des Modells

- Die Seitensicht vereinfacht das räumliche Zentrieren. Der Wechsel zwischen den Reihen, das Versetzen des Kreises und die Drehrichtung lassen trotzdem mehrere sinnvolle Entscheidungen zu. Besonders hilfreich zum Üben ist der Vergleich zwischen den Messpunkten auf „Pilot“ und dem verzögerten Signal auf „Nach Gehör“.
- Die Polare hat Messpunkte für bestes Gleiten und geringstes Sinken. Dazwischen und im Schnellflug wird sie angenähert. Horizontale Strecke und Höhe verwenden unterschiedliche Maßstäbe. Aus Gleitzahl 40 werden im Spiel rechnerisch rund 34,6 km pro 1.000 m vor zusätzlichem Sinken und Reserve. Die Ankunftsanzeige ist eine Schätzung.
- Der Wind wirkt auf Hang, Welle und die Schräglage der Thermik. Eine eigene Gegen- oder Rückenwindkomponente für die Geschwindigkeit über Grund fehlt. Das Spiel automatisiert große Teile der Flugführung, etwa den Radius für jede Kreisstufe und das Abfangen eines Strömungsabrisses. Auch die Möglichkeit, in Wolken Höhe zu sammeln, ist eine Spielregel. Aus den Manövern lassen sich keine Handlungsanweisungen für echte Flüge ableiten.
