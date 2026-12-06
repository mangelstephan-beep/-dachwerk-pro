# Modul 33 – Normen- und Regelwerksregister

Stand: 06.12.2026 · Erweiterung von Modul 33 „Technik und Wissensregister“ · **Geräteabnahme offen**

## Inhalt
- `normenregister.js`: 75 Einträge in 10 Bereichen (Abdichtung und Flachdach, Dachdeckung, Klempner und Metall, VOB und Vergabe, Wärme/Feuchte/Energie, Brand und Lasten, Arbeitsschutz, Gefahrstoffe, Bau- und Planungsrecht, Sachverständigenwesen).
- Je Eintrag: Kennung, Titel, Ausgabe, Status, ersetzte Fassung, eigener Kurzhinweis, Fundstelle mit Link, Prüfdatum, Bezugsquelle des Volltexts.
- `belegt: true` (40 Einträge): Ausgabe am 06.12.2026 an der Fundstelle bestätigt. `belegt: false` (35 Einträge): erscheint als „Ausgabe prüfen“ und wird im Monatscheck bestätigt.
- **Keine Norm- oder Fachregeltexte.** Volltexte bleiben bei DIN Media, im ZVDH-Regelwerk oder bei den Herausgebern.

## Bedienung in Modul 33
- Register mit Suche (z. B. „18531“, „Asbest“, „Entwurf“) und Bereichsfilter.
- „Ins Projekt“ belegt das Formular mit Kennung, Fundstelle, Ausgabe, Bereich und Hinweis vor. Gespeichert wird erst mit „Speichern“.
- Projektverweise mit älterer Ausgabe als im Register werden gemeldet. Eine ältere Fassung kann vertraglich vereinbart sein; die Änderung bleibt eine fachliche Entscheidung.

## Aktualisierung
- Der Monatscheck „Regelwerk & Preise“ (1. des Monats) prüft alle Einträge gegen die Primärquellen und schlägt Änderungen an `normenregister.js` als Pull Request vor.
- Übernahme nur nach Freigabe durch Stephan Mangel. Bestätigte Ausgaben werden nicht durch unbestätigte Angaben überschrieben.

## Prüfung
`node test-normenregister.cjs`: Datenbestand, Anzeige, Filter, Übernahme ohne automatisches Speichern, Hinweis auf ältere Fassung.
