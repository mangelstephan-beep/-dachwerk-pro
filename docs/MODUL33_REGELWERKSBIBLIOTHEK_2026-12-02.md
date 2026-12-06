# Modul 33 · DWP-Merkblätter im Normenregister · 02.12.2026 (angepasst 06.12.2026)

Status der Erweiterung: **ROT** bis zur Abnahme durch Stephan Mangel (HP und iPhone). Die bestehende Freigabe von Modul 33 bleibt unberührt.

## Umgesetzt

- Merkblatt **DIN 1986-100:2026-11** (Neufassung Entwässerungsanlagen, ersetzt 2016-12 und DIN 1986-4:2019-08) als PDF im DWP-Briefpapier: `assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf`.
- Seit 06.12.2026 im Normen- und Regelwerksregister (`normenregister.js`, PR #104) eingebunden: Eintrag `din-1986-100` hat das Feld `merkblatt`; in der Spalte Fundstelle erscheint „DWP-Merkblatt (PDF)“. Die separate Bibliothek aus der ersten Fassung dieser Änderung entfällt, damit es nur eine Liste gibt.
- Register und Merkblätter sind auch ohne gewähltes Projekt lesbar.
- „Ins Projekt“ belegt das Formular vor; die Bemerkung enthält den Merkblattpfad. Dabei korrigiert: die Vorbelegung schrieb bisher in ein nicht vorhandenes Feld `note` statt `notes`, die Bemerkung blieb deshalb leer.
- Test: `test-wissen-bibliothek.cjs` (in `npm test`).

## Neues Merkblatt ergänzen

1. PDF im DWP-Briefpapier unter `assets/wissen/` ablegen.
2. Im passenden Eintrag in `normenregister.js` `merkblatt:'/assets/wissen/<Datei>.pdf'` ergänzen.

## Abnahme

1. https://www.dachwerkpro.de/?module=knowledge öffnen (HP und iPhone).
2. Bei DIN 1986-100 „DWP-Merkblatt (PDF)“ antippen: PDF mit Briefkopf, roter Kopf- und Fußlinie, zwei Seiten.
3. Projekt wählen, „Ins Projekt“ bei DIN 1986-100: Bemerkung enthält den Merkblattpfad, speichern.

## Quellenhinweis

Merkblatt fasst Angaben von DIN Media (Normseite), Bauprofessor (10.11.2026) und Fachbeiträgen zum Entwurf E DIN 1986-100:2025-06 zusammen. Mit „lt. Entwurf 2025-06“ markierte Einzelheiten im Normtext prüfen.
