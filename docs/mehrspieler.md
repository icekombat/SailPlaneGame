# Mit Freunden fliegen

Bis zu acht Leute fliegen gleichzeitig dieselbe Strecke. Eine Person macht die Lobby auf und schickt den Link oder den Code weiter. Sie bestimmt Region, Wetter, Stufe und Flugzeug und startet die Runden.

## So funktioniert es

- Jeder Browser rechnet nur den eigenen Flug. Alle bekommen dieselbe Startzahl (Seed) und damit dieselbe Landschaft und dieselben Aufwinde.
- Sechsmal je Sekunde schickt jeder seine Lage an den Lobbyserver, der sie weiterreicht. Mitflieger erscheinen knapp eine halbe Sekunde verzögert, dafür ruckeln sie nicht.
- Der Start ist für alle derselbe Zeitpunkt auf der Uhr des Servers. Wer hängen bleibt, holt die Zeit ohne Steuereingaben auf. Deshalb gibt es weder Pause noch Neustart.
- Reißt die Verbindung ab, verbindet das Spiel neu. Der Platz bleibt 20 Sekunden frei. Wer mitten im Flug neu lädt, ist erst in der nächsten Runde wieder dabei.
- Eine Runde dauert höchstens sieben Minuten. Rennen zählen nicht für Bestwerte und Abzeichen.

| Was | Wo |
|---|---|
| Nachrichten und ihre Prüfung | `src/net/protocol.ts` |
| Mitflieger aus empfangenen Lagen | `src/net/remote.ts` |
| Verbindung und gemeinsame Uhr | `src/online/connection.ts` |
| Ablauf einer Runde | `src/online/session.ts` |
| Oberfläche | `src/ui/lobby.ts` |
| Regeln der Lobby | `server/room.ts` |
| Hülle für Cloudflare | `server/worker.ts`, `server/wrangler.toml` |
| Hülle für den eigenen Rechner | `server/local.ts` |

## Am eigenen Rechner ausprobieren

`npm run dev` starten, das Spiel in zwei Fenstern öffnen, im Freien Flug „Mit Freunden“ wählen. Für Handys im selben WLAN: `npm run dev -- --host`, dann die angezeigte Netzwerkadresse öffnen.

## Ins Netz bringen

Ohne Server bleibt der Knopf „Mit Freunden“ auf der öffentlichen Seite verborgen. Wie man ihn kostenlos freischaltet, steht Schritt für Schritt in [server-einrichten.md](server-einrichten.md).

## Datenschutz

Der Server sieht Namen, Lagen und Wertungen und wie jeder Server die IP-Adressen. Das Spiel speichert dort nichts, mit der letzten Person verschwindet auch die Lobby. Cloudflare verarbeitet die Verbindungen als Anbieter. Darauf weist das Spiel vor dem Beitreten hin.

## Grenzen

- Der Server prüft nur, ob Werte möglich sind. Wer schummeln will, kann das. Unter Freunden ist das in Ordnung, für eine öffentliche Rangliste nicht.
- Eine öffentliche Spielersuche gibt es nicht, nur Lobbys mit Code.
