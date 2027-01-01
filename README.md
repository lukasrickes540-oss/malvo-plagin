# MalvoCord

MalvoCord ist eine Desktop-App für [MALVO](https://malvo.eu/) mit einem kleinen Plugin-Menü für praktische Anpassungen.

## Funktionen

- **Verschiebbares Plugin-Fenster und MC-Knopf:** Zieh beides an eine passende Stelle. Die Positionen werden gespeichert.
- **Plugin-Suche und Schnellschalter:** Filtere Einstellungen und schalte alle Plugins mit einem Klick aus.
- **VexoraHost Radio:** Hör den Stream direkt im Menü und regel die Lautstärke.
- **Sofort-Update:** Tippe `!update` im Chat und drücke Enter. MalvoCord sucht nach einer neuen Version und installiert sie direkt. Bei verfügbarem Update erscheint außerdem im Menü der Button **Jetzt installieren**.
- **Eigene Kürzel:** Lege Chat-Kürzel als `Kürzel=Text` an, zum Beispiel `/brb=Bin gleich wieder da!`. Tippe das Kürzel und ein Leerzeichen im Chat.
- **Kanäle aufklappen:** Öffnet erkannte eingeklappte Kategorien und „Mehr anzeigen“-Listen.
- **Anzeigeoptionen:** Größere Schrift, eigener Hintergrund, mehr Kontrast, Medien ausblenden und Bewegungen reduzieren.
- **Sichtschutz:** Verschleiert den Inhalt, wenn das App-Fenster den Fokus verliert.
- **Eigenes CSS:** Ergänze eigene Stilregeln für MALVO.
- **Automatische Updates:** Die App sucht beim Start nach GitHub-Releases und installiert geladene Updates nach dem Beenden.

Öffne das Plugin-Menü über den MC-Knopf oder mit **Alt+M**. Einstellungen werden lokal gespeichert.

> Die Kanaloption kann nur Kategorien und Listen öffnen, die MALVO auf der Seite bereitstellt und für dein Konto freigibt.

## Windows installieren

Lade den aktuellen **MalvoCord Setup**-Installer aus dem [Releases-Bereich](https://github.com/lukasrickes540-oss/malvo-plagin/releases) herunter und starte ihn. Installierte Versionen prüfen beim App-Start auf neue Releases.

## Lokal starten

Voraussetzung: Node.js und npm.

```powershell
npm ci
npm start
```

## Windows-Build erstellen

```powershell
npm ci
npm run build:win
```

Der Installer und die Update-Metadaten liegen anschließend im Ordner `dist/`.

## Release veröffentlichen

1. Erhöhe `version` in `package.json`.
2. Committe und pushe die Änderung.
3. Erstelle einen passenden Tag, zum Beispiel `v0.1.1`, und pushe ihn:

   ```powershell
   git tag v0.1.1
   git push origin v0.1.1
   ```

4. GitHub Actions baut den Windows-Installer und veröffentlicht ihn samt Update-Metadaten als GitHub Release.

Die Action verwendet das eingebaute `GITHUB_TOKEN`. Ein persönlicher Token ist dafür nicht nötig. Bis das erste Release veröffentlicht ist, gibt es noch keine Version, von der installierte Apps aktualisieren können.

## Projektstruktur

- `main.js` – Electron-Fenster und Updateprüfung
- `malvocord/` – Browser-Erweiterung mit Plugin-Menü
- `.github/workflows/release.yml` – Windows-Build und Veröffentlichung bei Versions-Tags
