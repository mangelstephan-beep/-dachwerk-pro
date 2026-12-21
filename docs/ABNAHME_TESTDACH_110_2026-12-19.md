# Issue #110 – Testdach-110 / Aufmaßkorrektur (Entwurf)

Stand 19.12.2026 · Basis `main` / `1d188f57c3755ab6cb1e194d2afdbea5e615f97c` (14.12.2026, #115). Separater Entwicklungsbranch, keine Produktivfreigabe. Bestehende Modulfarben unverändert. **Neue Funktion ROT/offen** bis Gesamtprüfungen und dokumentierter Geräteabnahme.

## Befund im bisherigen Kern

Freigegebene Messungen waren bereits gegen Bearbeitung gesperrt. `measured(positionId)` addierte jedoch alle freigegebenen Messungen. Ein Minderaufmaß konnte somit weder als negative Zusatzmessung angelegt (Zahlen nicht negativ / Abzug höchstens geometrische Menge) noch als Ersatz einer alten freigegebenen Messzeile freigegeben werden. Ein neu erfasster Ersatz ohne Verknüpfung würde addiert statt ersetzt. Das ist eine Lücke, keine Aussage über bereits ausgestellte reale Rechnungen.

## Entwurf: berichtigtes Aufmaß statt Überschreiben

- Neue Messzeile mit **Ersetzt Aufmaß**, gleicher Projekt-/LV-Position, Korrekturgrund und Planstand/Messnachweis. Ein Vorgänger ist ein freigegebener, noch nicht anderweitig korrigierter Messvorgang. Original und Historie bleiben bestehen.
- Im Status Prüfung bleibt das bisherige Aufmaß wirksam; Rechnungen für die betroffene mengenbasierte Position sind während der offenen Korrektur gesperrt. Erst Freigabe durch berechtigte Person ersetzt den Vorgänger. Mehrstufige lineare Korrekturketten zulässig; doppelte Nachfolger, fremde Positionen/Projekte und zyklische Sicherungen abweisen.
- Die aufmaßbezogene Rechnungsposition speichert den zum Erstellungszeitpunkt verwendeten Messstand (IDs, Mengen, Faktoren/Abzug, Planstand, Korrekturbezug, Verantwortlicher), ohne alte Rechnungen umzuschreiben. Auf der Rechnungsübersicht werden Bezüge neuer Rechnungen separat angezeigt; alte Rechnungen ohne Messnachweise werden nicht künstlich ergänzt.
- Bestehende EP-Auftrags-/Abschlagslogik, Pauschalpreis und Regie beibehalten; eine korrigierte Gesamtmenge unter der bereits berechneten Menge erzwingt weiterhin fachliche Rechnungskorrektur/Storno statt negativen Fortschritts.

## Synthetischer automatisierter Test

`node test-testdach-110.cjs` (Node 24.24.0, Modell im Speicher, kein Netz / keine Produktivdatenbank; Serverrollen mit `memoryRepository`). Der Test ist zusätzlich in `npm test` registriert.

| LV | Ausgangsmessung | Korrigiert | Test-EP | Korrigierter GP netto |
|---|---:|---:|---:|---:|
| 01.01.0010 Abdichtung | 115 m² (12 × 10 − 5) | 114 m² (12 × 10 − 6) | 50,00 €/m² | 5.700,00 € |
| 01.01.0020 Attika | 44 m | 44 m | 25,00 €/m | 1.100,00 € |
| 01.01.0030 Dachabläufe | 3 Stk | 3 Stk | 100,00 €/Stk | 300,00 € |
| Hauptangebot / korrigierte Hauptleistung | 7.150,00 € | 7.100,00 € | | 7.100,00 € |

DWP rechnet EP-Aufträge über den kumulativen Leistungsanteil je Position ab und verrechnet beauftragte Nachträge/Regie als eigene Positionen in der Rechnung des Hauptauftrags. Daher wird die im ersten Vergleich vorgeschlagene pauschale AZ/TR-Summe von je 2.000 € hier **nicht** fingiert; die prüfbare Sollrechnung folgt der bestehenden realen DWP-Logik. Die separate Pauschalpreis-Regression Mustermann (8.000 € / 2.000 € / 2.000 € / 4.000 €) bleibt unverändert.

| Beleg | Grundlage | Netto | USt | Brutto |
|---|---|---:|---:|---:|
| AZ | 25 % des Ausgangsaufmaßes | 1.787,50 € | 339,63 € | 2.127,13 € |
| TR | kumulativ 50 % des korrigierten Hauptaufmaßes, abzgl. AZ | 1.762,50 € | 334,87 € | 2.097,37 € |
| SR | 7.100 € Hauptleistung + 80 € Nachtrag + 120 € Regie − 3.550 € Vorrechnungen | 3.750,00 € | 712,50 € | 4.462,50 € |
| **Gesamt** | | **7.300,00 €** | **1.387,00 €** | **8.687,00 €** |

Alle Werte rein synthetisch, keine Marktpreise, keine Vorgabe für reale Abzugsregeln. Der Test prüft: Kunde/Projekt, Einsatz zweier Personen mit Terminänderung, Planverknüpfung als Dokumentversion, Angebot/AB, AZ, Korrektur, TR, Nachtrag, Regie, Unterschrift/Abnahme, SR mit Einzelabzug der Vorbelege, Zahlung, Abschluss; Wiederladen; unveränderte Originale/AZ; zweiter Korrekturschritt; Serien-/Zyklus-/Zuordnungsfehler; serverseitige Ablehnung fremder Projektzugriffe und unzulässiger Freigabe.

## Tatsächlich ausgeführte Prüfungen

| Test | Ergebnis |
|---|---|
| `node test-testdach-110.cjs` | bestanden |
| `node test-billing.cjs` | bestanden |
| `node test-testlauf-mustermann.cjs` | bestanden |
| `node test-ablauf-termin-abnahme.cjs` | bestanden |
| `node test-project-core.cjs` | bestanden |
| `node test-regie-reverse-charge.cjs` | bestanden |
| `node --check project-core.js`, `node --check project-workflows.js` | bestanden |
| Vollständiges `npm test` / `npm run check` / Build | offen – kein kompletter Checkout/keine installierten npm-Abhängigkeiten; `test-testprojekt-mustermann.cjs` konnte wegen fehlendem jsdom nicht starten |

## Geräte- und Freigabeprüfung (offen)

Auf gesonderter Testumgebung (synthetische Daten, kein Versand / keine echte Rechnung) auf HP und echtem iPhone:

1. Projekt wählen. Modul 25 öffnen, drei Messungen anlegen/freigeben; Soll 115,00 m² / 44,00 m / 3 Stk. Angebotsfassung 7.150 € netto erstellen.
2. Nach EP-Auftrag und AZ einen neuen Vorgang mit Korrekturbezug zum Flächenaufmaß speichern, 6 m² Abzug, Plan B, Grund, Status Prüfung. Anzeige weiterhin 115 m²; Rechnungsversuch blockiert. Freigabe: 114 m², Vorgänger als Ersetzt (Historie), Korrekturkette sichtbar; ursprüngliche Angebots-/Rechnungsfassung unverändert.
3. Teilrechnung kumulativ 50 %, separate beauftragte Nachtragsposition 80 € und Regieposition 120 € im Ablauf erfassen, Abnahme bestätigen; Schlussrechnung mit obigen Werten. Einzelabzüge und Dokumentnummern auch im erzeugten PDF prüfen; in der Rechnungsübersicht drei Hauptpositionen zu Mess-ID, Planstand und Freigabe zurückverfolgen. Rechnung erneut ausgeben: blockiert. Unberechtigten Benutzer testen, Projekt wechseln, neu laden.
4. Dokumentieren: Gerät, Version, Testdatum, Ergebnis je Schritt, Abweichung, Screenshots/Testbelege nur geschützt. Keine GRÜN-Setzung ohne separate ausdrückliche fachliche Produktionsabnahme. #115 stellt bereits das isolierte Mustermann-Testprojekt für die Modul-27–30-Abnahme bereit; kein neues produktives Testprojekt anlegen.

## Abgrenzung / nächste P0-Schritte

- Noch keine kalibrierte grafische PDF-Planmessung. Planstand hier textlicher Nachweis; kein automatisch kalibriertes Messobjekt oder Dateihash. Die grafische Planmessung mit zwei Referenzmaßen, PDF-Seite, Skalierung/Touch und Nachweisexport wird separat entwickelt.
- Kein Import von X31/DA11, keine geprüfte automatische Zuordnung oder Import-Deduplizierung. Der Test verhindert doppelte Korrekturen desselben Vorgängers, nicht alle möglichen doppelt manuell erfassten Teilmessungen.
- Offene Korrektur kann fertig bearbeitet/freigegeben werden; eigener Verwerfungsablauf und komplett auf null korrigierte ganze LV-Position sind noch gesondert zu definieren. Keine Änderung der bestehenden Pflichtprüfung positiver freigegebener Mengen bei Schlussrechnung.
- UI-Render-/PDF- und physische Geräteprüfung stehen aus; keine Behauptung vollständiger Fach-/Rechtskonformität. Kein Merge/Produktivdeployment ohne Freigabe und vollständige Prüfungen.
