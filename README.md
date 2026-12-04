# EL → ED Umstieg

**Beckhoff-Stückliste auf EtherCAT-Klemmen der ED-Serie umstellen.**
Stückliste laden (Excel, CSV oder PDF), das Tool findet alle Beckhoff-Klemmen, schlägt die passende ED-Klemme vor, erklärt in der Spalte „Erklärung zum Umstieg“, worauf zu achten ist, und rechnet mit eigenen Preisen die Differenz aus. Ergebnis als Excel-Datei mit Summen- und Verwendungsstückliste.

Live: https://beckhoff-ed.drei-e.tech

> Kein offizielles Beckhoff-Tool. Vorschläge ohne Gewähr – vor dem Umstieg Datenblätter, Lieferstatus und Verdrahtung prüfen.
> Beckhoff®, TwinCAT® und EtherCAT® sind eingetragene Marken der Beckhoff Automation GmbH bzw. von ihr lizenziert.

## Wie es funktioniert

| Teil | Was es tut |
|---|---|
| `public/` | Statische Web-App (Vanilla JS). Alles läuft im Browser, der Server liefert nur Dateien aus. |
| `public/data/mapping.json` | Zuordnung EL → ED mit Art (direkt / Alternative / kein Pendant), Erklärung und Quelle |
| `public/data/ed-catalog.json` | Bekannte ED-Klemmen und EC-Koppler mit Kurzbeschreibung und Lieferstatus |
| `tools/build-data.py` | Erzeugt beide JSON-Dateien aus lesbaren Python-Tabellen. **Hier wird die Zuordnung gepflegt.** |
| `public/vendor/` | ExcelJS (Excel lesen/schreiben) und pdf.js (PDF-Text) – lokal, ohne CDN |
| `nginx/`, `Dockerfile`, `docker-compose.yml` | Auslieferung per nginx hinter Traefik |

### Eingaben

- **.xlsx / .csv** (z. B. EPLAN-Stücklistenexport): Kopfzeile wird erkannt (BMK, Menge/Anzahl, Typnummer, Bestellnummer, Artikelnummer, Hersteller, Bezeichnung). Ohne Kopfzeile werden Beckhoff-Typen in allen Zellen gesucht.
- **PDF mit Textebene** (z. B. Teileliste direkt aus EPLAN als PDF): Zeilen werden aus den Textpositionen rekonstruiert.
- **Scans, „gedruckte“ PDFs ohne Textebene (z. B. PDFCreator), Bilder, Stromlaufpläne**: nur über die optionale KI-Auswertung.

Gefiltert wird auf Beckhoff: Zeilen mit Hersteller „Beckhoff“, Artikelnummer `BEC.…` oder einer Beckhoff-Klemmentypnummer (EL, ES, ED, EK, ELM, EP …).

### Zuordnung

Reihenfolge der Regeln (`public/js/match.js`):

1. Eintrag in `mapping.json`
2. Ergebnis einer KI-Recherche in dieser Sitzung (als „ungeprüft“ markiert)
3. ED-/EF-/EC-Typ → „bereits neue Generation“
4. Gleiche Nummer in der ED-Serie (EL1234 → ED1234) bzw. bei Kopplern in der EC-Serie (EK1100 → EC1100) → „gleiche Typnummer – Datenblatt vergleichen“
5. ES-Typ → Regel des EL-Typs, Variante `-00xx` → Regel des Basistyps (jeweils mit Hinweis)
6. Sonst „nicht in der Zuordnung“ → Button „per KI recherchieren“

### KI-Auswertung (optional, eigener API-Key)

Die KI-Funktionen laufen **nicht** über den Betreiber dieser Seite. Nutzer tragen ihren eigenen Claude-API-Key ein ([platform.claude.com](https://platform.claude.com/)); der Browser ruft die Claude API direkt auf (`anthropic-dangerous-direct-browser-access`). Key und Dateien erreichen diesen Server nie. Der Key wird nur auf Wunsch bis zum Schließen des Tabs gespeichert (sessionStorage).

- **PDF/Bild auswerten**: Datei geht als Dokument an die API, Antwort als JSON-Schema (Structured Outputs).
- **Unbekannte Typen recherchieren**: Websuche, beschränkt auf `beckhoff.com`.
- Modelle: Claude Sonnet 5.5 (Standard), Haiku 5.5, Opus 5.5. Die Kosten werden nach jedem Aufruf grob angezeigt.

### Preise

Es gibt keine öffentlichen Listenpreise, darum sind die Preisfelder leer. Nutzer tragen eigene Preise ein oder laden eine Preisliste (.xlsx/.csv mit Spalten „Typ“ und „Preis“; ED-Typen landen automatisch in der ED-Spalte). Preise bleiben im localStorage des Browsers.

## Zuordnung pflegen

1. `tools/build-data.py` bearbeiten (Tabellen `CATALOG` und `MAPPING`), Stand-Datum `STAND` anpassen.
2. `python3 tools/build-data.py` – prüft u. a., dass jeder vorgeschlagene ED-Typ im Katalog steht und kein EL-Typ doppelt vorkommt.
3. Beide JSON-Dateien mit committen.

Fehler oder neue ED-Typen gern als Issue oder Pull Request – bitte mit Link auf die Beckhoff-Produktseite.

## Lokal starten

```bash
node dev/server.mjs        # http://localhost:8080 (gleiche Security-Header wie in Produktion)
# oder
docker compose up --build  # Traefik-Labels werden lokal ignoriert
```

## Deployment

Wie die anderen Apps auf dem VPS: Traefik (Let's Encrypt, Resolver `letsencrypt`, Entrypoint `websecure`) übernimmt TLS, `docker-compose.yml` setzt nur Labels.

Einmalig auf dem VPS (als root):

```bash
git clone https://github.com/CptCool/Beckhoff-to-ed-terminals.git /docker/beckhoff-ed/repo
sh /docker/beckhoff-ed/repo/deploy/setup-vps.sh
```

Danach liegt `/docker/beckhoff-ed/update.sh` bereit (`git pull --ff-only && docker compose up -d --build`).

**DNS:** A-Record `beckhoff-ed.drei-e.tech` → IP des VPS. Bei Cloudflare „nur DNS“ (graue Wolke), damit die HTTP-Challenge Traefik erreicht.

**Automatisch nach jedem Push auf `main`** (`.github/workflows/deploy.yml`): Repository-Secrets `VPS_HOST`, `VPS_SSH_KEY` (privater Schlüssel), optional `VPS_USER` (Standard `root`) und `VPS_KNOWN_HOSTS` (`ssh-keyscan -H <host>`). Ohne Secrets wird der Job übersprungen. Empfehlung: einen eigenen Schlüssel nur für dieses Repo und ihn in `authorized_keys` auf den Befehl beschränken:

```
command="/docker/beckhoff-ed/update.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA… github-beckhoff-ed
```

## Lizenzen

- Code und Zuordnungstabelle: MIT (siehe `LICENSE`)
- [ExcelJS](https://github.com/exceljs/exceljs): MIT (`public/vendor/exceljs.LICENSE.txt`)
- [pdf.js](https://github.com/mozilla/pdf.js): Apache-2.0 (`public/vendor/pdfjs/LICENSE.txt`)
- Schrift Open Sans: SIL Open Font License 1.1, selbst gehostet
- Produktdaten: eigene Zusammenfassung öffentlicher Angaben von beckhoff.com, mit Quellenlink je Eintrag
