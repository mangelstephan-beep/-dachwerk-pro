# Module 27–30 · Abschluss Buchhaltung – Abnahme
Stand: 21.12.2026 · Status: **ROT bis Abnahme durch Stephan Mangel auf HP und iPhone**

Diese Fassung schließt die offenen Punkte aus `MODUL27-30_BUCHHALTUNG_2026-11-24.md`
(„Bewusst noch offen“): Bankabgleich, Mahnversand per E-Mail und erweiterter DATEV-Stapel.
Dazu kommt der Empfang von E-Rechnungen (Pflicht seit 01.01.2025).

Lokale Tests: `test-erechnung.cjs`, `test-bank-import.cjs`, `test-dunning-mail.cjs`,
`test-accounting-import-ui.cjs`, erweiterte `test-accounting-close.cjs` und alle bestehenden Tests.
Das ist keine Produktionsabnahme. Die Abnahme der Punkte aus der Liste vom 24.11.2026 ist weiterhin offen
und kann im selben Durchgang erfolgen.

## 1. Modul 28 · E-Rechnung einlesen
Link: https://www.dachwerkpro.de/?start=app&module=incoming
- [ ] Projekt wählen. Oben erscheint „E-Rechnung einlesen (XRechnung, ZUGFeRD)“.
- [ ] Eine echte XRechnung (.xml) eines Lieferanten einlesen → Rechnungssteller, Nummer, Datum, Netto, USt, Brutto, IBAN stimmen mit dem Beleg überein.
- [ ] Eine ZUGFeRD-/Factur-X-Rechnung (.pdf) einlesen → gleiche Angaben.
- [ ] Ein normales PDF ohne XML → Meldung „keine E-Rechnung, bitte manuell erfassen“.
- [ ] „Als Eingangsrechnung zur Prüfung anlegen“ → Vorgang mit Status „Prüfung“; dieselbe Rechnung erneut → „bereits vorhanden“.
- [ ] Über „Bearbeiten“ freigeben; „Beleg-PDF / Foto“ hängt das Original-PDF an (HP und iPhone).
- [ ] Rechnung mit 7 % und 19 % → Hinweis „Mehrere Steuersätze“, keine automatische Übernahme.

## 2. Modul 29 · Bankabgleich
Link: https://www.dachwerkpro.de/?start=app&module=payments
- [ ] Im Online-Banking den Kontoauszug als CAMT (.xml oder .zip) **oder** CSV (z. B. „CSV-CAMT“) herunterladen.
- [ ] „Einlesen und zuordnen“ → Anzahl Umsätze und Konto werden angezeigt.
- [ ] Zahlung mit DWP-Rechnungsnummer im Verwendungszweck ist vorausgewählt, Zuordnung und „offen“-Betrag stimmen.
- [ ] Zahlung ohne Nummer, aber mit passendem Betrag → „Nur Betrag passt – Zahler prüfen“, nicht vorausgewählt.
- [ ] Abbuchung an Lieferanten mit dessen Rechnungsnummer → Zuordnung zur Eingangsrechnung (Zahlungsausgang).
- [ ] „Ausgewählte Umsätze buchen“ → Offene Posten und Offene Verbindlichkeiten sinken entsprechend.
- [ ] Denselben Auszug erneut einlesen → „Bereits gebucht“, nichts doppelt.
- [ ] Buchung mit Datum im festgeschriebenen Zeitraum wird abgelehnt.

## 3. Modul 29 · Mahnung per E-Mail
Link: https://www.dachwerkpro.de/?start=app&module=payments
- [ ] Unter „Erstellte Mahnungen“ → „Per E-Mail senden“; die E-Mail-Adresse des Kunden ist vorgeschlagen.
- [ ] Zuerst an die **eigene** Adresse senden und das Schreiben prüfen (Beträge, IBAN, Frist, Absender).
- [ ] Spalte „Versand“ zeigt Empfänger, Datum und Uhrzeit; erneuter Versand fragt nach.
- [ ] Im Modultest (ohne zentrale Anmeldung) kommt der Hinweis „nur nach zentraler Anmeldung“.
- Hinweis: Für den Zugangsnachweis der Letzten Mahnung zusätzlich per Post bzw. Einwurf-Einschreiben senden.

## 4. Modul 30 · DATEV-Buchungsstapel erweitert
Link: https://www.dachwerkpro.de/?start=app&module=closing · Einstellungen: https://www.dachwerkpro.de/?start=app&module=settings
- [ ] EXTF-Stapel enthält jetzt die Felder 1–37; der Projektname steht als Beleginfo „Projekt“ in jeder Buchung.
- [ ] Unter Einstellungen → Buchhaltung → DATEV „Kostenstelle des Projekts als KOST1“ nur einschalten, wenn der Steuerberater die Kostenstellen in DATEV angelegt hat.
- [ ] Stapel dem Steuerberater zum Testimport geben.

## Bewusst nicht umgesetzt
- **XRechnung-Ausgang (Modul 27):** Kleinunternehmer nach § 19 UStG müssen dauerhaft keine E-Rechnungen ausstellen.
  Bei Regelbesteuerung gilt die Ausstellungspflicht ab 2027 (Vorjahresumsatz über 800.000 €) bzw. ab 2028 – dann nachrüsten.
- **Leistungsdatum und Beleglink im DATEV-Stapel:** erst nach Rücksprache mit dem Steuerberater (DMS-Kürzel erforderlich).
- **Kontoabruf direkt bei der Bank (FinTS/PSD2):** nicht vorgesehen; der Auszug wird als Datei eingelesen.
