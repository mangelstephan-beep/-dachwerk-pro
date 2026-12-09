# Änderungsprotokoll (Logbuch) und Dropbox-Ablage – Stand 09.12.2026

Status: **ROT** bis zur Abnahme durch Stephan (HP und iPhone).

## Was neu ist
- **Logbuch → „Änderungsprotokoll“** (Schaltfläche „Logbuch“ in jedem Modul, Direktlink: https://www.dachwerkpro.de/?start=app&module=audit)
  - eine Zeile je Änderung: Datum, Uhrzeit, **Benutzer**, Aktion, Bereich, Projekt, Vorgang (Nummer/Titel), **Änderungen vorher → nachher** (Feldname: alt → neu), Schaltfläche „Öffnen“.
  - Filter: Zeitraum von/bis, Bereich, Benutzer, „Nur aktuelles Projekt“. Neueste Einträge oben, Anzeige bis 500 Zeilen.
  - **„Als Excel (CSV) herunterladen“**: alle gefilterten Einträge; Spalte „Link“ ist in Excel anklickbar (`=HYPERLINK(...)`). Freitext wird gegen Formelausführung geschützt.
  - Kunden, Material, Lieferanten, Preise und Personal sind betriebsweit und werden keinem Projekt zugeordnet.
- **Direktlinks mit Projekt**: `…/?start=app&module=<Bereich>&project=<Projekt-ID>` öffnet den Bereich im verlinkten Projekt (ungültige IDs werden ignoriert).
- **Täglich nach Dropbox** (Vercel-Cron + Make, wie Sicherung/DATEV): `/DWP/05_Protokoll/DachWerkPro_Protokoll_JJJJ-MM.csv` – der laufende Monat wird täglich überschrieben, am Monatsersten wird zusätzlich der abgeschlossene Vormonat abgelegt. Personaldaten erscheinen dort nur als „Werte geändert (Inhalt geschützt)“. Jeder Abruf durch Make wird im Zugriffsprotokoll als `make_export` vermerkt.

## Grundlage
Die Einträge stammen aus dem bestehenden zentralen Audit (jede Speicherung mit Benutzer, Revision und SHA-256-Kette in `dwp_project_audit`, nicht änderbar). Das Protokoll ist eine Auswertung davon; es ersetzt den Audit nicht.

## Tests
`test-protocol.cjs` (Kernlogik, CSV, Oberfläche, Direktlink), `test-make-sync.cjs` (Cron, Make-Meldung, Download-Endpunkt).

## Abnahme (Stephan, HP und iPhone)
1. Irgendeinen Vorgang ändern, z. B. Telefonnummer eines Kunden: https://www.dachwerkpro.de/?start=app&module=customers
2. Protokoll öffnen: https://www.dachwerkpro.de/?start=app&module=audit → Zeile mit „Telefon: alt → neu“ und deinem Namen sichtbar.
3. Filter „Nur aktuelles Projekt“ ab- und anschalten, Bereich wählen.
4. „Als Excel (CSV) herunterladen“ → in Excel öffnen → Link in der letzten Spalte anklicken → DWP öffnet den Bereich im richtigen Projekt.
5. Am nächsten Morgen: Datei in https://www.dropbox.com/home/DWP/05_Protokoll (nur wenn die Make-Verbindung eingerichtet ist).
