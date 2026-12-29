# Lobbyserver kostenlos einrichten

„Mit Freunden“ braucht einen kleinen Server, der Lagen und Wertungen weiterreicht. Er ist für den kostenlosen Tarif von Cloudflare gebaut. Solange er nicht eingerichtet ist, bleibt der Knopf auf der öffentlichen Seite verborgen. Wie der Mehrspieler aufgebaut ist, steht in [mehrspieler.md](mehrspieler.md).

## Einrichten

### 1. Konto anlegen

Ein kostenloses Konto bei [Cloudflare](https://dash.cloudflare.com/sign-up) anlegen und die E-Mail-Adresse bestätigen. Der Tarif „Workers Free“ genügt.

### 2. Anmelden

```powershell
cd C:\Users\Danny\SailPlaneGame\server; npx wrangler login
```

`npx` fragt beim ersten Mal, ob es `wrangler` herunterladen darf, das Werkzeug von Cloudflare. Danach öffnet sich der Browser, dort den Zugriff bestätigen.

### 3. Server hochladen

```powershell
cd C:\Users\Danny\SailPlaneGame\server; npx wrangler deploy
```

Falls `wrangler` nach einem Namen für die `workers.dev`-Adresse fragt, einen aussuchen. Er ist öffentlich sichtbar, also besser nicht den eigenen Namen nehmen. Am Ende steht die Adresse des Servers:

```
https://endanflug-lobby.NAME.workers.dev
```

**Prüfen:** Die Adresse im Browser öffnen. Dort muss „Hier läuft der Lobbyserver von Endanflug.“ stehen.

### 4. Adresse bei GitHub eintragen

Im Repository unter Settings → Secrets and variables → Actions → Reiter „Variables“ → „New repository variable“:

| Feld | Wert |
|---|---|
| Name | `LOBBY_SERVER` |
| Value | `wss://endanflug-lobby.NAME.workers.dev` |

Vorn steht `wss://` statt `https://`, und am Ende kein Schrägstrich.

### 5. Neu veröffentlichen

Die Adresse kommt erst beim nächsten Bauen in das Spiel. Bei GitHub unter Actions links „Spiel veröffentlichen“ wählen, dann „Run workflow“ auf `main`. Der nächste Push auf `main` tut dasselbe. Nach dem Testlauf ist die Seite aktuell.

**Prüfen:** Auf der öffentlichen Seite am Kartentisch „Mit Freunden“ wählen, eine Lobby aufmachen und den Link auf einem zweiten Gerät öffnen, am besten über Mobilfunk statt im selben WLAN.

## Wie weit der kostenlose Tarif reicht

Stand Dezember 2026, Quelle: [Preise der Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).

| Grenze am Tag | Reicht etwa für |
|---|---|
| 100.000 Anfragen, wobei 20 empfangene Spielnachrichten als eine zählen | 11 Stunden Dauerflug mit acht Leuten |
| 13.000 GB-Sekunden Laufzeit | 29 Stunden offene Lobby, mehrere Lobbys zusammengezählt |

Die rechte Spalte ist ausgerechnet, nicht gemessen: Jeder Browser schickt rund sechs Nachrichten je Sekunde, und eine Lobby belegt 128 MB, solange jemand verbunden ist, auch im Warteraum.

Ist eine Grenze erreicht, geht „Mit Freunden“ nicht mehr, bis sie sich um Mitternacht UTC zurücksetzt (1 Uhr im Winter, 2 Uhr im Sommer). Alles andere im Spiel läuft weiter. Kosten könnten erst entstehen, wenn man selbst in den bezahlten Tarif wechselt.

## Wenn etwas nicht klappt

| Was man sieht | Woran es liegt |
|---|---|
| Der Knopf „Mit Freunden“ fehlt | `LOBBY_SERVER` fehlt, steht unter „Secrets“ statt „Variables“, oder die Seite wurde danach nicht neu veröffentlicht |
| „Der Spielserver ist nicht zu erreichen“ | Tippfehler in der Adresse, `https://` statt `wss://`, Tageskontingent verbraucht, oder das Spiel liegt unter einer Adresse, die nicht erlaubt ist (nächster Abschnitt) |
| „Ihr habt verschiedene Fassungen des Spiels“ | Jemand hat noch eine alte Seite offen, neu laden hilft |

Was der Server gerade meldet, zeigt:

```powershell
cd C:\Users\Danny\SailPlaneGame\server; npx wrangler tail
```

## Später

- **Server aktualisieren:** Nach Änderungen in `server/` oder an `src/net/protocol.ts` Schritt 3 wiederholen. Die Seite auf GitHub aktualisiert den Server nicht mit. Laufende Lobbys enden dabei.
- **Andere Adresse des Spiels:** Der Server nimmt nur Verbindungen von `https://icekombat.github.io` an. Weitere Adressen kommen mit Komma getrennt in `server/wrangler.toml` bei `ALLOWED_ORIGINS`, danach Schritt 3.
- **Knopf abschalten:** Die Variable `LOBBY_SERVER` löschen und neu veröffentlichen.
- **Server löschen:** `npx wrangler delete` im Ordner `server`.

## Andere Möglichkeiten

- **Im eigenen WLAN, ganz ohne Konto:** Einen schon laufenden Entwicklungsserver beenden, dann `npm run dev -- --host` starten. Alle öffnen die angezeigte Netzwerkadresse. Der PC muss dabei laufen, und die Windows-Firewall fragt eventuell nach einer Freigabe.
- **Render:** Der kostenlose Server schläft nach 15 Minuten ein und braucht etwa eine Minute zum Aufwachen. Außerdem fehlt dafür noch eine eigene Hülle, `server/local.ts` läuft nur zusammen mit Vite.
