# MalvoCord Bot

Offizieller MALVO-Server-Bot für **MalvoCord** (`@malvocord_bot`).
Der Bot läuft mit Node.js 24, nutzt die MALVO-REST-API und das Socket.IO-Gateway und benötigt außer `socket.io-client` keine weiteren Abhängigkeiten.

## Befehle

| Befehl | Beschreibung |
| --- | --- |
| `/hilfe` | Zeigt alle Befehle (nur für dich sichtbar) |
| `/malvocord` | Infos, Download und aktuelle Version von MalvoCord |
| `/release` | Neueste Version von GitHub |
| `/wuerfel [seiten]` | Würfelt eine Zahl (Standard: W6, 2–1000 Seiten) |
| `/muenze` | Kopf oder Zahl |
| `/umfrage frage antwort1 antwort2 [antwort3–5] [dauer] [mehrfach]` | Startet eine native MALVO-Umfrage |
| `/erinnere dauer text` | Erinnerung per privater Nachricht (10 Sekunden bis 30 Tage) |
| `/ping` | Prüft, ob der Bot online ist |

Zusätzlich kann der Bot neue GitHub-Releases automatisch in einem Kanal ankündigen und neue Servermitglieder begrüßen (beides optional in `config.json`).

## Konfiguration

`config.json` liegt neben `index.js` und wird **nicht** eingecheckt (siehe `.gitignore`).

```json
{
  "token": "DEIN_BOT_TOKEN",
  "githubRepo": "lukasrickes540-oss/malvo-plagin",
  "releaseCheckMinutes": 10,
  "announceChannelId": "",
  "announceOnFirstRun": false,
  "timezone": "Europe/Berlin",
  "welcome": {
    "enabled": false,
    "channelId": ""
  }
}
```

| Feld | Bedeutung |
| --- | --- |
| `token` | Bot-Token aus dem MALVO Developer Portal (alternativ `MALVO_TOKEN` als Umgebungsvariable) |
| `githubRepo` | Repository für Release-Abfragen im Format `besitzer/repo` |
| `releaseCheckMinutes` | Abstand der Release-Prüfung in Minuten (Standard: 10) |
| `announceChannelId` | Kanal-ID für Release-Ankündigungen (leer = aus) |
| `announceOnFirstRun` | `true` = aktuelles Release beim ersten Start ankündigen, `false` = nur Ausgangsstand speichern |
| `timezone` | Zeitzone für Datumsangaben (Standard: `Europe/Berlin`) |
| `welcome.enabled` / `welcome.channelId` | Begrüßung neuer Mitglieder im angegebenen Kanal |
| `githubToken` | Optional: GitHub-Token für höhere API-Limits |
| `dataDir` | Optional: Ordner für `state.json` (Standard: `data`) |

Der gespeicherte Zustand (`data/state.json`) enthält die zuletzt angekündigte Release-Version und offene Erinnerungen.

## Lokal starten

Voraussetzung: Node.js 24 (mindestens 20).

```powershell
npm install
Copy-Item config.example.json config.json
# Token in config.json eintragen
npm start
```

Beim Start werden die Slash-Befehle automatisch über `PUT /applications/@me/commands` registriert und die Gateway-Verbindung zu `https://malvo.eu/bot` aufgebaut.

## Tests

```powershell
npm test
```

## Hosting auf FPS.ms

Für den Server `malvo` (FPS.ms Panel) werden folgende Dateien hochgeladen:

```text
index.js
package.json
config.json          (mit Token, nur auf dem Server)
lib/api.js
lib/commands.js
lib/config.js
lib/format.js
lib/github.js
lib/release-watcher.js
lib/reminders.js
lib/store.js
```

Der Startbefehl des Panels installiert die Abhängigkeiten automatisch (`package.json` vorhanden) und startet `node index.js`. Die Datei `data/state.json` wird zur Laufzeit angelegt.

## Rechte des Bots

- `send_messages` – Nachrichten und Embeds senden
- `use_commands` – Slash-Befehle verwenden
- `create_polls` – native Umfragen erstellen

Private Nachrichten (`/channels/{channel}/private-messages`) benötigen zusätzlich Sicht- und Senderechte im Kanal; falls die Zustellung fehlschlägt, schreibt der Bot die Erinnerung ersatzweise in den Kanal.
