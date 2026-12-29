# Flugschule aus Einsteigersicht

## Wie sich der Einstieg anfühlt

Die erste Aufgabe ist gut gewählt. Wer das Bild vom Fahrrad versteht, kann schon die Nase des Flugzeugs senken und wieder heben. Die drei Ringe zeigen, ob das Wechselspiel aus Tempo und Höhe gelingt. Beim nächsten Flug zeigt die leuchtende Säule, wo die Luft steigt. Danach muss man das Steigen selbst erkennen. Besonders gut ist der Übergang vom geführten Landen zum Alleinflug. Dort muss man die drei Entscheidungen selbst treffen, wann man einkreist, wann man weiterfliegt und wann man die Klappen zieht.

Die größte Hürde im Ausgangsstand war eine einzige kurze Eingabe. Bei der ersten Aufforderung zum Drücken habe ich die richtige Taste nur angetippt. Die Simulation lief weiter, obwohl das Flugzeug das geforderte Tempo so nicht erreichen konnte. Nach gut dreieinhalb Minuten war der Flug am Boden zu Ende. Wer gerade erst herausfinden will, wie lange „halten“ bedeutet, braucht die Rückmeldung sofort.

**Bewertung vor den Änderungen** · 4 von 5 für den Aufbau, 2 von 5 für die Reaktion auf Bedienfehler, 3 von 5 für die Vorführungen. Die Skala reicht von 1 (blockiert das Lernen) bis 5 (ohne erkennbare Hürde im Test). Das ist eine Einschätzung anhand der Abläufe und Texte. Es wurden keine Menschen befragt. Der [Beobachtungsbogen](spieltest.md) bleibt für einen Test mit echten Neulingen frei.

## Testflüge vor den Änderungen

Im Schultest mit `npm test -- tests/school tests/lesson- --maxWorkers=2` bestanden alle 180 Tests in 23 Dateien. Zusätzlich liefen 72 Flüge direkt mit `LessonRun` im Spielkern. Jeder der 18 Übungsflüge lief in vier Varianten mit den festen Startwerten der Lektion. Bei der Vorführung flog der eingebaute Lehrer. Im zweiten Lauf wählte ich bei Fragen erst eine falsche Antwort und probierte bei Tastenstopps zuerst eine andere Eingabe. Danach übernahm der Musterschüler. Gesperrte Tasten blieben dabei wirkungslos. Im dritten Lauf folgte der Schüler allen Anweisungen und tat danach gar nichts mehr. Im vierten hielt er geforderte Tasten nur einen Rechenschritt lang und folgte sonst dem Lehrer.

Sekunden bedeuten hier simulierte Flugzeit geteilt durch das jeweilige Übungstempo, ohne Lesezeit und angehaltene Schritte. Alle Flüge der zweiten Variante gelangen. In den letzten beiden Spalten bedeutet ✓, dass das Ziel trotz der jeweiligen Einschränkung erreicht wurde.

| Übung | Lehrer in s | Schüler in s | Nach Ansagen inaktiv | Nur tippen |
|---|---:|---:|---|---|
| Steuern | 10,7 | 18,9 | Zeit abgelaufen | Boden nach 215,6 s |
| Sinken und Steigen | 34,8 | 34,8 | ✓ | ✓ |
| Kreisen | 13,5 | 17,1 | ✓ | ✓ |
| Landen | 25,6 | 24,8 | ✓ | Bahn verpasst |
| Dein erster Alleinflug | 68,6 | 68,6 | Höhe reicht nach 9,9 s nicht | ✓ |
| Aufwind unter Wolken | 13,0 | 13,0 | Vorbei | ✓ |
| Aufwind ohne Wolken | 10,4 | 10,4 | Vorbei | ✓ |
| Straße am Himmel | 21,6 | 21,6 | ✓ | ✓ |
| Fliegen am Hang | 22,4 | 24,6 | ✓ | Hang verpasst |
| Die große Welle | 22,8 | 27,8 | ✓ | ✓ |
| Wie weit kommst du? | 34,2 | 34,2 | ✓ | ✓ |
| Das richtige Tempo | 34,0 | 40,0 | ✓ | Höhe verbraucht nach 83,9 s |
| Nach Hause | 30,3 | 37,8 | ✓ | ✓ |
| Wasser im Flügel | 27,5 | 30,0 | ✓ | ✓ |
| Weg wählen | 17,1 | 20,7 | ✓ | ✓ |
| Kreis verstellen | Zeit abgelaufen nach 128,6 | 47,8 | ✓ | ✓ |
| Drehrichtung | 54,2 | 44,3 | Vorbei | ✓ |
| Wölbklappen | Zeit abgelaufen nach 142,9 | 21,5 | Vorbei | ✓ |

Der inaktive Schüler hat zuvor jeden geführten Schritt selbst ausgeführt. Beim Geradeausgleiten oder beim Bleiben im Aufwind ist Loslassen oft genau das Lernziel. Der Alleinflug trennt besonders deutlich zwischen Nachmachen und eigenem Fliegen. Ohne eigenes Einkreisen reicht die Höhe nicht.

## Werkstätten und Fortschritt

- **Leicht oder schwer?** Die beiden Discus erreichen beim Gleiten dieselbe Höhe am Ziel. Der schwere kommt früher an. Im schwachen Aufwind braucht der schwere mehr als doppelt so lange bis zur Zielhöhe. Beim Streckenvergleich gewinnt leicht am schwachen und schwer am starken Tag. Die Tests variieren zusätzlich die Stärke der Aufwinde.
- **Die Zahlen dahinter** · Für beide Tage habe ich alle 402 ganzzahligen Zuladungen auf drei Mustern berechnet. Am schwachen Tag löst die K 8 mit 70 bis 90 kg die Aufgabe, am starken Tag die ASW 27 mit 194 bis 265 kg. Mit der LS 4 bleibt es bei beiden Zielen beim Versuch. Die Grenzen gelten für die Aufgaben im Spiel.
- **Fortschritt** · 15 Hauptlektionen in fünf Kapiteln, vier freiwillige Übungen nach dem Alleinflug und eine Zusatzwerkstatt nach „Leicht oder schwer?“. Die Tests prüfen die Reihenfolge, die Freigabe nach drei Fehlversuchen, den nachgeholten Abschluss und die Abkürzung durch die bestandene Prüfung. Vorführungen und Wiederholungen sind im Test getrennt. Testumfang hier sind Spielkern und Texte. Touchgefühl, tatsächliche Tonausgabe und visuelle Bedienung der Werkstätten lassen sich daraus nicht beurteilen.

## Änderungen mit hoher Priorität

1. **Vorführung zu Ende fliegen.** Nach dem Verlassen des ersten Aufwinds erkennt der Lehrer denselben Aufwind erneut als Ziel. Die Vorführung bleibt dort hängen, während der Schüler längst zum zweiten Aufwind fliegt. Das Ziel muss nach dem ersten Ausflug feststehen. Alle Vorführungen einschließlich der freiwilligen gehören in die Tests.
2. **Nach zu kurzem Drücken helfen.** Bei den Tempoübungen soll der Lehrer bei vorzeitigem Loslassen anhalten und die Taste noch einmal zeigen. Die gewonnene Höhe und der bisherige Fortschritt sollen erhalten bleiben.
3. **Korrektur anerkennen.** Nach einer Fehlbedienung blieb in einem laufenden Halteschritt „Fast!“ stehen, obwohl die richtige Taste bereits wirkte. Die richtige Eingabe soll wieder die Anweisung zeigen.
4. **Ohne Ton mitlernen.** „Hör heraus, wann es steigt“ setzt eingeschalteten Ton voraus. Beim Einstieg sollen Zeiger und Ton gemeinsam erklärt werden. Beim Zentrieren hilft die größte positive Zahl am Vario auch ohne Ton.

## Nachtest auf dem neuen Branch

- Der Lehrer merkt sich beim Ausleiten das zweite Ziel. Alle 18 Vorführungen gelangen. „Kreis verstellen“ dauerte 47,8 s und „Wölbklappen“ 21,4 s. Auch „Drehrichtung“ gelang jetzt ohne Wiedereinkreisen unter der ersten Wolke in 44,3 s. Ein eigener Test zählt je zwei Kreisbeginne und prüft ihren Abstand.
- „Steuern“ und „Das richtige Tempo“ halten nach 0,6 simulierten Sekunden ohne die geforderte Taste an. Ein neuer Versuch ist an Ort und Stelle möglich. Sobald die Taste stimmt, verschwindet „Fast!“. Ein einzelnes Antippen mit anschließender Untätigkeit kostet jetzt weniger als eine Sekunde Flugzeit. Wer trotz des Hinweises immer wieder nur kurz antippt, kann weiterhin Höhe verbrauchen.
- Bei „Sinken und Steigen“, „Kreisen“ und „Drehrichtung“ erklären die Ansagen die Werte und die Bewegung des Zeigers. Die Hangübung erinnert im Merksatz an die Höhe über Grund.
- `npm test -- tests/school tests/lesson- --maxWorkers=2 --no-isolate` bestand mit 188 Tests in 23 Dateien. `npm run check` lief fehlerfrei. Die Tests für den neuen Haltehinweis und den weiteren Flug liegen in `tests/school-steps.test.ts` und `tests/lesson-speed.test.ts`. Die Vorführungen prüft `tests/school.test.ts`.
