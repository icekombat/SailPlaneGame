# Entwurf für Welle 2: Steuerung und Reise

Gehört zu [plan-eigene-ideen.md](plan-eigene-ideen.md), Pakete 2 und 5. Regeln zum Bauen: [bauanleitung-ausbau-3.md](bauanleitung-ausbau-3.md).

## Weg wählen

**Gedanke:** Neben der gewohnten Flugbahn liegt eine zweite, weiter hinten im Bild. Beide haben eigene Aufwinde. Wer vorausschaut, wechselt rechtzeitig.

- **Zwei Bahnen:** `vorn` (0) und `hinten` (1). Seitlicher Abstand 900 m. Boden, Plätze, Hänge und Wolkenstraßen gelten für beide, nur die einzelnen Bärte unterscheiden sich.
- **Luft:** Bärte der hinteren Bahn haben eigene Kennungen und eigene Zufallskanäle. Die vordere Bahn bleibt genau, wie sie ist. In der Stufe Flugschüler gibt es nur sie.
- **Fairness über beide Bahnen:** In höheren Stufen darf eine Bahn eine längere Flaute haben, solange die andere dort trägt. So lohnt sich das Schauen.
- **Wechsel:** Taste antippen, das Flugzeug legt sich in die Kurve und ist nach etwa 2,5 s drüben. Es fliegt dabei weiter vorwärts, kommt aber langsamer voran und sinkt etwas mehr. Beim Kreisen und unter 150 m über Grund geht es nicht.
- **Bild:** Die Wolken der anderen Bahn sind kleiner, etwas blasser und stehen höher im Bild. Beim Wechsel wachsen sie heran, während die alten zurückweichen. Ihr Zustand (prall oder zerrupft) muss klar zu erkennen sein. Eine kleine Anzeige zeigt beide Bahnen mit den nächsten Wolken.
- **Tasten:** Q und E oder Umschalt am Rechner, am Handy ein Knopf „Andere Reihe“, nur wenn ein Wechsel möglich ist.
- **Zustand:** `glider.lane` (0 bis 1, dazwischen beim Wechsel) und `glider.laneTarget`. Steigen beim Wechsel wird nach Abstand zu beiden Bahnen gewichtet.

## Kreis verstellen (ab Stufe Pilot)

- ▲ und ▼ stellen beim Kreisen drei Weiten ein: eng, normal, weit. Weiterfliegen geht dort nur noch mit → oder „Weiter“. In der Stufe Flugschüler und in der Flugschule bleibt alles wie bisher.
- Eng: kleinerer Radius, schnellere Runde, mehr Eigensinken. Weit: umgekehrt. Normal ist genau der heutige Kreis.
- Es muss Lagen geben, in denen jede Weite die beste ist: enge zerrissene Bärte, breite ruhige am Abend.

## Drehrichtung (nur Nach Gehör)

- Wer beim Einkreisen ← oder → hält, dreht links oder rechts herum, sonst wie bisher. Der Kern liegt mal davor, mal dahinter (`thermal.z`). Der Ton steigt oder fällt schon beim ersten Viertelkreis und verrät, ob die Seite stimmt. Umdrehen geht jederzeit mit derselben Taste und kostet einen Augenblick.

## Wölbklappen (nur Nach Gehör, nur Muster, die sie in echt haben)

- Drei Stellungen: Kreisen, Gleiten, Schnell. Passt die Stellung zum Tempo, sinkt man etwas weniger, passt sie nicht, etwas mehr. Welche Muster Wölbklappen haben, wird an Quellen geprüft.
- Vergessen darf nie den Flug kosten: höchstens rund 8 % Unterschied.

## Lektionen und Hilfe

- Je Fähigkeit eine kurze Lektion im neuen Kapitel „Für Fortgeschrittene“, freiwillig, nach dem Alleinflug freigeschaltet. Beim ersten Flug in einer neuen Stufe bietet das Spiel die passende Lektion an.
- Tastenhilfe, Übersicht der Stufen und Testpilot lernen die neuen Fähigkeiten mit.

**Bewährt ist es, wenn** ein Testpilot, der die Bahn klug wählt, mindestens 10 % weiter kommt als einer, der nie wechselt, und wenn die Falle aus der Fairness-Messung in höheren Stufen seltener wird.

## Reise ohne Schnitt

- **Strecke statt Region:** `World` nimmt eine Region oder eine `Strecke`: eine Liste von Regionen, jede mit ihrem Anfang in ganzen Abschnitten. `regionAt(x)` liefert dazwischen über rund 6 km gemischte Werte (Hügel, Höhe, Basis, Thermik, Bodenarten), Kennung und Aussehen wechseln an einer Stelle, die nicht auffällt.
- **Ganze Abschnitte:** Hänge, Straßen und Gipfel gehören immer genau zu einer Region (`regionOnLeg`), damit kein Berg zerschnitten wird.
- **Gemalte Ferne:** Zwei Kulissen werden beim Übergang überblendet, ebenso Himmel und Farben.
- **Ablauf:** Am Etappenziel geht der Flug weiter. Man landet, wo man will: Der Tag endet am Platz, am nächsten Morgen startet man dort. Das Wetter gehört zum Tag, nicht zur Region.
- **Wertung:** Wie bisher zählen Tage und Punkte. Ein Etappenziel gilt als erreicht, wenn man es überfliegt oder dort landet.
- **Abzweigungen:** An drei Stellen wählt man die Strecke, zum Beispiel über Brandenburg, Harz oder Eifel. Die Karte zeigt beide Wege mit einem Satz.
- **Karte im Flug:** klein, mit dem eigenen Weg, einklappbar.
- **Alte Reisen:** Eine laufende Reise aus der alten Fassung geht an derselben Stelle weiter.

## Jahreszeiten

Freie Wahl am Kartentisch: Frühling (Raps, frisches Grün), Sommer (wie heute), Spätsommer (Stoppeln, Heideblüte) und Herbst (buntes Laub, tiefere Sonne). Nur das Bild ändert sich, nicht die Luft.
