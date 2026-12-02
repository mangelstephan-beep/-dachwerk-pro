# Modul 33 · Regelwerksbibliothek (DWP-Merkblätter) · 02.12.2026

Status der Erweiterung: **ROT** bis zur Abnahme durch Stephan Mangel (HP und iPhone). Die bestehende Freigabe von Modul 33 vom 15.11.2026 bleibt unberührt.

## Umgesetzt

- Neue projektübergreifende Regelwerksbibliothek in `wissen-bibliothek.js`, angezeigt oben in Modul 33 „Technik und Wissensregister“.
- Erstes Merkblatt: **DIN 1986-100:2026-11** (Neufassung Entwässerungsanlagen, ersetzt 2016-12 und DIN 1986-4:2019-08) als PDF im DWP-Briefpapier: `assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf`.
- Ohne gewähltes Projekt: Merkblatt lesbar und als PDF zu öffnen.
- Mit gewähltem Projekt: „Ins Projekt übernehmen“ legt einen Eintrag im Wissensregister an (Bezeichnung, Quelle, Fassung, Geltungsbereich, projektbezogener Hinweis, Bemerkung mit PDF-Pfad). Doppelte Übernahme wird verhindert.
- Test: `test-wissen-bibliothek.cjs` (in `npm test`).

## Neues Merkblatt ergänzen

1. PDF im DWP-Briefpapier unter `assets/wissen/` ablegen.
2. In `wissen-bibliothek.js` oben einen Eintrag mit `id`, `title`, `source`, `edition`, `scope`, `conclusion`, `notes`, `pdf` ergänzen.

## Abnahme

1. https://www.dachwerkpro.de/?module=knowledge öffnen (HP und iPhone).
2. „Merkblatt PDF“ antippen: PDF mit Briefkopf, roter Kopf- und Fußlinie, zwei Seiten.
3. Projekt wählen, „Ins Projekt übernehmen“: Eintrag erscheint in der Liste, Knopf wechselt auf „Im Projekt“.

## Quellenhinweis

Merkblatt fasst Angaben von DIN Media (Normseite), Bauprofessor (10.11.2026) und Fachbeiträgen zum Entwurf E DIN 1986-100:2025-06 zusammen. Mit „lt. Entwurf 2025-06“ markierte Einzelheiten im Normtext prüfen.
