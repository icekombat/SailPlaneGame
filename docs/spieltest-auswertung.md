# Endanflug im Spieltest

Ausgangsstand war `aa3584a`, beim Abgleich auch der Stand von `main` auf GitHub. Die Einschätzung verbindet eigene Eingaben im Browser mit wiederholbaren Flügen im Spielkern. Beide Perspektiven sind simuliert. Es gab weder eine Befragung echter Neulinge noch eine Abnahme durch einen Berufspiloten.

## Wie gut spielt es sich?

| Blickwinkel | Urteil zum Ausgangsstand | Was den Ausschlag gibt |
|---|---|---|
| Erster Kontakt ohne Flugwissen | **7/10** | Am Flugplatz sind Schule und Start sofort zu finden. Die ersten fünf Übungen bauen gut aufeinander auf. Beim Direktstart konkurrieren Ansagen mit falschen Tastenbeschriftungen. Ein kurzes Antippen kann die erste Übung minutenlang festfahren. |
| Erfahrener Streckenflieger | **8/10** | Die Entscheidungen über Steigen, Reisegeschwindigkeit, Wasser, Tageszeit und Landeplatz greifen ineinander. Die stärkste Herausforderung ist der Übergang vom gut zentrierten Kreis zum rechtzeitigen Abflug. Fehler bei Ankunftshöhe, Eingaben und Spielständen schwächen das Vertrauen in diese Entscheidungen. |

Die Noten sind subjektive Gesamturteile zur Spielbarkeit. Die Simulation verkürzt Zeit und Strecke, steuert die Kurve weitgehend selbst und erlaubt Wolkenflug als Spielregel. Die Ergebnisse eignen sich zur Beurteilung des Spiels. Für reale Flugentscheidungen sind sie ungeeignet.

## Was im Browser passiert ist

1. **Direktstart auf der Tagesstrecke Rhön mit Wolkenthermik.** An der Winde sagte der Hinweis „ausklinken“, die Leertaste war mit „kreisen“ beschriftet. Zu früh eingekreist, trotz Sinken geblieben und im Wald aufgesetzt. Das Ergebnis lautete 3,2 km und 16 Punkte. In der Auswertung zeigte der angetippte Profilpunkt bei km 1,8 den Kreis in 343 m über Grund. 63 % Kreisanteil und 310 m Verlust im Kreis waren der entscheidende Fehler. Der damalige Rat ging darauf kaum ein.
2. **Wiederholen.** Nochmal, R, Pause, Ton aus und an sowie Radio in der Pause ausprobiert. Alle Senderoptionen angewählt und beide Pegel von 100 auf 95 % verstellt. Beim erneuten Windenstart manuell ausgeklinkt. Die Trennung von Geräuschen und Vario wird im Radio erklärt.
3. **Flugschule mit Tastatur und Maus.** Lektionen 1 bis 5 nach der ersten Korrekturrunde selbst bestanden. Erst absichtlich falsch gesteuert, dann ↓ nur 200 ms gedrückt. Der Lehrer hielt wieder an. Längeres Halten brachte die Fahrt auf 170 km/h. Drei Ringe geschafft. Bei der Variofrage eine falsche Antwort mit der Zifferntaste gegeben und per Klick korrigiert. Im Kreis bei „Perfekt!“ zentriert und bei 1.010 m ausgeleitet. Das brachte „Ohne Motor“.
4. **Landen und Alleinflug.** In der Landeschule mit ← gebremst und beim Halt auf 100 m Spielhöhe ↑ dazu genommen. Ergebnis „Butterweich!“. Im Alleinflug den Aufwind zunächst verpasst. Nach Neustart bei angezeigten +4,0 m/s eingekreist, zentriert, bei rund 310 m angezeigter Reserve weitergeflogen und weich gelandet. Abzeichen „Platzreife“. Die Kombination aus Pflichtübung und freier Entscheidung funktioniert besonders gut.
5. **Weg wählen.** Nach der Freischaltung mit Q die Reihe gewechselt. Die Anzeige bestätigte den laufenden Wechsel, danach war die neue Wolke erreichbar. Bei +5,2 m/s zentriert und das 1.000-m-Ziel erreicht. „Nächste Lektion“ führte überraschend aus den freiwilligen Übungen zur Hauptlektion 6.

## Verbesserungen auf dem Branch

| Priorität | Beobachtung und Umsetzung |
|---|---|
| Hoch | Bei 120 Physikschritten je Sekunde konnte Q bei 60 Bildern zweimal auslösen. F konnte zwei Stellungen überspringen. Jetzt bleiben nur Knüppel und Bremsklappen gehalten. Tests mit 1, 2, 4 und 12 Schritten je Bild prüfen Reihenwechsel, Drehrichtung, Klappen, Wasser und Kreisweite. Auch kurze Pfeilimpulse zwischen zwei Bildern zählen in der Kreisübung. |
| Hoch | Mehrere Etappenziele an einem Tag verhinderten das Laden der Reise. Alle acht Routen ließen sich nach der Korrektur wieder laden. Die Ankunftsrechnung berücksichtigt nun fehlende Fahrt. Beim Ausleiten in Bodennähe bleibt das Flugzeug über der Bahn. |
| Hoch | Der Lehrer fängt zu kurze Eingaben in den Tempoübungen auf, räumt falsche Hinweise ab und beendet alle 18 Vorführungen erfolgreich. |
| Mittel | Die Tastenleiste folgt der Flugphase. Die Reihenanzeige erklärt Q im Kreis. Ohne Ton verweist der Hinweis auf die Nadel. Das Instrument nennt m/s und die Höhe über Grund ist gekennzeichnet. Nach Bodenkontakt verschwindet „Jetzt landen?“. |
| Mittel | Der Flugbericht trennt Verluste im Kreis und geradeaus, berücksichtigt veränderliche Kreisweiten und das verzögerte Vario. Tagesstrecken lassen sich über den geteilten Link später frei nachfliegen. |
| Mittel | Nach einer freiwilligen Übung geht es mit einer offenen Übung derselben Gruppe weiter. Die Tastatur aktiviert beim ersten Stufenwechsel den fokussierten Knopf. In schmalen Fenstern mit Tastatur bekommt die Tastenleiste über dem Instrument Platz. |
| Balance | In der südlichen Testgruppe auf „Nach Gehör“ blieben vier von 160 Flügen trotz alternativer Strategien früh hängen, alle im Bayerischen Wald. Der Abschlag auf die Thermik um 11 Uhr sank dort von 35 auf 30 %. Ab 14 Uhr ist die Stärke unverändert. Die Tests mit und ohne Reihenwechsel sowie die regionale Balance bestanden anschließend bei unveränderten Grenzwerten. |

## Nachweise und Grenzen

- [Flugschule](spieltest-flugschule.md) mit 72 Vergleichsflügen, Vorführungen, Werkstätten und Fehlversuchen.
- [Flugmodell](spieltest-flugmodell.md) mit 196 Vergleichsflügen und 126 Wetterproben, allen 14 Regionen, drei Stufen und allen Mustern.
- [Strecken und Auswertung](spieltest-strecken.md) mit acht Reisevarianten, Tageswertung, Geistern, synthetischem IGC-Flug und Abzeichen.

Im Browser wurden 1280 × 720, 390 × 844, 844 × 390 und 800 × 600 geprüft. Ein schmales Fenster simuliert keine Fingerbedienung. Die letzte CSS-Anpassung wurde gebaut, aber nicht erneut visuell abgenommen. Die übrigen Lektionen, Varianten und Sammelziele wurden über Tests und Testpiloten geprüft, nicht alle von Hand durchgespielt. Eigene Musikdateien, Klangqualität, native Freigabe, vollständige Abzeichensammlung, Offline-Installation und echte Mobilgeräte bleiben unbestätigt. Es wurde nichts extern geteilt. Für menschliche Tests bleibt der [Beobachtungsbogen](spieltest.md) frei.

Der vollständige Testlauf lieferte vor der Balancekorrektur einen Fehler und keinen abrufbaren Abschlussbericht. Der gezielte Nachlauf bestand mit 34 Tests in sieben Dateien. Nach der letzten Eingabekorrektur bestanden 19 Tests in drei Dateien, teils überlappend. Der Produktionsbuild einschließlich Typprüfung gelang.

Für einen kurzen erneuten Steuerungstest genügt `npm test -- tests/flight-input.test.ts tests/school-steps.test.ts tests/lesson-weite.test.ts`.
