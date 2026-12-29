# Spieltest zu Strecken, Fortschritt und Auswertung

## Urteil zu den beiden Spielweisen

**Als Einsteiger** würde ich zuerst die Tagesstrecke wiederholen. Wer gestern noch keinen Bart erkannt hat, kann auf derselben Strecke vergleichen, wo der eigene Geist eingekreist ist. In der Reise kommt zur Flugsteuerung gleich die Entscheidung über Landen, Weiterfliegen und Wetter hinzu. Besonders ärgerlich war hier ein verlorener Spielstand gerade nach einem guten Flug. In der Auswertung fehlte bei langem Kreisen mit Höhenverlust eine Antwort auf die Frage „Wann hätte ich weiterfliegen sollen?“.

**Aus Sicht eines erfahrenen Streckenfliegers** ist die Stärke der Reise die Abwägung zwischen Zeit und Risiko. Ein früher Überflug gibt Punkte und lässt mehr Flugzeit für die nächste Region. Die Vorhersage macht einen Wartetag zu einer überprüfbaren Entscheidung. Die Karte verbindet reale Ortsnamen, alle Alternativen umfassen im Spiel aber jeweils drei Platzabstände. Die Tabelle vergleicht Spielwege, keine geografischen Distanzen. Für das Debriefing ist die Berücksichtigung der in Fahrt gespeicherten Energie besonders gelungen. Die bisherige einheitliche Kreisweite in der Auswertung und der Rat zum Zeitpunkt des Zentrierens passten auf den höheren Stufen teilweise nicht zur geflogenen Technik.

## Deutschlandflug

Gemessen mit `travel` aus `tests/tour-bot.ts`, Seed 321, Stufe Flugschüler, `SKILLED`, Wetterstrategie `waitsForWeather`, 60 Simulationsschritte pro Sekunde. Alle acht Kombinationen erreichten Unterwössen in sieben Flügen. Für diesen Vergleich waren die Wege jeweils vorab gesetzt. Eigene Regeltests prüfen, wann sich die Auswahl ändern lässt.

| Hinter Waren | Danach | Danach | Tage | Punkte |
|---|---|---|---:|---:|
| Uelzen | Oerlinghausen | Pirna | 9 | 11.137 |
| Lüsse | Oerlinghausen | Pirna | 9 | 11.139 |
| Uelzen | Ballenstedt | Pirna | 10 | 11.042 |
| Lüsse | Ballenstedt | Pirna | 10 | 11.044 |
| Uelzen | Oerlinghausen | Daun | 9 | 11.107 |
| Lüsse | Oerlinghausen | Daun | 9 | 11.109 |
| Uelzen | Ballenstedt | Daun | 10 | 11.083 |
| Lüsse | Ballenstedt | Daun | 10 | 11.085 |

Auf diesem Seed machte der mittlere Abzweig einen Tag aus. Zwischen Lüsse und Uelzen lagen nur zwei Punkte. Mit einem Seed lässt sich kein allgemein schnellster Weg bestimmen. Der Testpilot kennt Höhe, Luftbewegung und Gelände direkt aus dem Spielzustand. Seine Flugzeiten sind kein Maß dafür, wie leicht ein Mensch diese Route findet.

**Hohe Priorität, behoben.** Bei zwei Zielen am selben Tag zählt das zweite Ziel null *zusätzliche* Tage. Der Ladevorgang verlangte mindestens einen Tag pro Ziel. Auf der Standardroute waren die Einträge `1, 1, 0, 2, 1, 1, 0, 1, 2`. Vor der Korrektur verwarf `parseSave` nach einer JSON-Rundreise alle acht abgeschlossenen Reisen. Danach ließen sich alle acht wieder laden. Die bisherige Wertung blieb erhalten.

Der kurze Reproduktionstest nimmt `pass(takeOff(newTrip(5, 'easy')), 7, 16)`. Nach sieben überflogenen Plätzen sind zwei Ziele erreicht. Sowohl im Flug als auch nach Abbruch muss die geladene Reise mit dem gespeicherten Stand übereinstimmen. Das erste Ziel und der Gesamtbestwert verlangen weiterhin mindestens einen Tag. Bereits überschriebene Daten kann die Änderung nicht wiederherstellen.

Die Regeltests decken außerdem Rückkehr zum Startplatz, spätesten Start, Übernachtung, Wartetag, Extra-Tage für Außenlandung, Bruch und Abbruch, alte Spielstände, ungültige Daten und den Erhalt der Aufkleber beim Neustart ab.

## Tagesstrecke, Geister und Abzeichen

Der Vergleichslauf vom **31. Mai 2026** nutzt `?seed=20260531&weather=cumulus&region=kueste`, Vereinsflugzeug und `createPilot(game)` bei 60 Schritten pro Sekunde. Das Datum wurde fest vorgegeben. Die folgende Tabelle hält die Messwerte vor Änderungen am Flugmodell fest.

| Stufe | Distanz | Punkte | Ende | Zeit im Kreis | Aufwinde mit Höhengewinn im Kreis |
|---|---:|---:|---|---:|---:|
| Flugschüler | 80,3 km | 1.857 | Platz | 26,5 % | 5 |
| Pilot | 65,5 km | 1.360 | Platz | 38,9 % | 6 |
| Nach Gehör | 30,3 km | 152 | Bruch | 24,4 % | 2 |

In den ersten beiden Läufen meldete der Beobachter Feines Gehör, Streckenflieger, Samtpfote, Heimgebracht und Seewind. Beim Bruch blieb nur Feines Gehör. Der Standardpilot nutzt hier keine aktive Wahl der Wolkenreihe oder der Drehrichtung. Dieser Einzelversuch bewertet die Folgen derselben Strategie auf drei Stufen.

Die Tages- und Regionalwerte ließen sich je Stufe getrennt zurücklesen. Getestet wurden außerdem Tagesfolgen über den Monatswechsel, bessere und schlechtere Folgeflüge, beschädigter und gesperrter Speicher, Platzmangel bei Geistern, Wiedergabe über den Winkelwechsel und Wahrzeichen aller Regionen. Ein Teil der Abzeichen wurde über gezielte Flugzustände und Landeereignisse geprüft. Es gab keinen vollständigen manuellen Sammeldurchlauf.

**Teilen, behoben.** Der Link einer Tagesstrecke führte nur zur Startseite. Wer ihn am Folgetag öffnete, bekam eine andere Aufgabe. Der Link und die Bildunterschrift enthalten jetzt Seed, Wetter und Region, auch offline steht die Abfrage im Text. Das Nachfliegen erfolgt als freier Flug. Stufe und Vereinsflugzeug wählt der Empfänger selbst. Eine vergangene Tageswertung lässt sich dadurch nicht nachtragen.

## IGC

Für den zusätzlichen Lauf erzeugte `fakeIgc({ start: 23 * 3600 })` einen erfundenen Flug über Mitternacht. Aus 2.550 Punkten wurden 202,1 km in 9.548 Sekunden und sieben im Spiel nachgeflogene Aufwindabschnitte. Der daraus erzeugte Geist wurde in allen drei Vergleichsläufen zeitgleich abgetastet. Der Versuch prüft die Wiedergabe unabhängig von der Wertungslogik des Importmenüs.

Die IGC-Tests prüfen unter anderem ungültige Datumsangaben, GPS-Ausfälle, Höhenfehler, Lücken, große Dateien, abweichende Aufzeichnungstakte, fehlende Druckhöhe, die Verdichtung und das Löschen eines gespeicherten Flugs. In der gespeicherten Testaufzeichnung blieben Name, Kennzeichen und Koordinaten außen vor. Die Verdichtung eignet sich für einen spielerischen Vergleich von Tempo und Kreisanteil. Die tatsächliche Flugspur lässt sich aus diesem Geist nicht rekonstruieren.

## Auswertung

| Befund | Umgesetzte Änderung und Prüffall |
|---|---|
| Lang im Kreis gesunken, aber der Rat bezog sich auf den Geradeausflug | Ab einer vollen Runde und mindestens 80 m Verlust nennt der Rat die Stelle und den Verlust des schlechtesten Kreisabschnitts. Bei durchgehendem Sinken über eine Runde regt er zum Verlassen des Kreises an. Der Regressionstest trennt 310 m Verlust im Kreis bei km 1,0 von 80 m geradeaus. |
| Eine negative Zahl unter „Thermik“ konnte auch beim Kreisen ohne erkannten Aufwind erscheinen | Der Bericht benennt in diesem Fall den fehlenden Aufwind und kennzeichnet die Bilanz im Kreis. Die Verlustkachel benennt ausdrücklich den Geradeausflug. |
| Auch bei verstellter Kreisweite wurde mit 110 m Radius und 2,1 Sekunden pro Umlauf gerechnet | Der Vergleich für das mögliche Steigen nutzt den aktuellen Radius. Die Rundenzahl berücksichtigt die Umlaufzeit jedes Messpunkts einschließlich eines Wechsels im Kreis. Bei älteren oder externen Daten ohne diese Angabe gilt weiterhin die im Protokoll hinterlegte Standardzeit. |
| Auf „Nach Gehör“ kam Zentrieren beim höchsten Ton zu spät | Bei verzögertem Vario empfiehlt der Bericht, in der nächsten Runde dem Ton vorzugreifen. Auf den anderen Stufen bleibt das Tonmaximum die Orientierung. |

## Nachprüfen

```sh
npm test -- --maxWorkers=2 --testTimeout=180000 tests/tour.test.ts tests/tour-reise.test.ts tests/meta.test.ts tests/ghost.test.ts tests/igc.test.ts tests/sights.test.ts tests/report.test.ts tests/share.test.ts
```

Diese Prüfung läuft direkt im Spielkern und mit simuliertem Browserspeicher. Teilen wurde hier als Text und URL geprüft. Weder ein Versand an Dritte noch ein Test des nativen Teilen-Menüs war Teil dieses Durchlaufs.
