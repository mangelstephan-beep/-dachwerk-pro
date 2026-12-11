# Testlauf Mustermann – virtueller Gesamtablauf (11.12.2026)

Vorgabe Stephan Mangel: Kunde Mustermann, Musterstraße, Musterdorf – Flachdachsanierung 100 m², Materialkosten 3.500 €, 150 Stunden, Abschlagsrechnung (AZ) 2.000 €, Teilrechnung (TR) 2.000 €, Schlussrechnung (SR) 8.000 € zzgl. 19 % MwSt.

Der Lauf ist **virtuell**: Er nutzt den echten DWP-Kern (`project-core.js`) im Speicher und schreibt nichts in die Produktionsdatenbank. Alle Daten sind erfunden.

- Ablauf: `node scripts/testlauf-mustermann.cjs`
- Automatischer Test (Teil von `npm test`): `test-testlauf-mustermann.cjs`

## Lesart der Vorgabe

- AZ → TR → SR wie im DWP-Projektablauf; alle Beträge netto zzgl. 19 % USt.
- SR 8.000 € = **Gesamtleistung**; AZ und TR werden darauf angerechnet → Restforderung 4.000 € netto.
- Auftrag als **Pauschalpreis 8.000 € netto** (Abschlag vor Aufmaß nur bei Pauschalpreis): AZ = 25 %, TR = kumulativ 50 %, SR = Rest.
- Angebot mit Zielpreis 80,00 €/m², damit Angebot, Auftragsbestätigung und Rechnungen dieselbe Summe tragen.
- Ist-Kosten: Eingangsrechnung Material 3.500 € netto; 150 h zum Lohn 37,50 €/h. Vollkosten zusätzlich mit Kalkulationslohn 37,50 € × 1,85 = 69,38 €/h.
- Alle Zahlungen vollständig eingegangen.

## Protokoll

    Testlauf Mustermann – virtueller Ablauf
    00 Einstellungen: Kalkulationslohn 37.50 € × Faktor 1.85 = 69.38 €/h, Gewinn 10 %, USt 19 %, Zahlungsziel 14 Tage
    01 Kundenanlage: 10001 · Max Mustermann, Musterstraße 1, 12345 Musterdorf
    02 Projekt: „Flachdachsanierung Mustermann“, Kostenstelle KST-MUSTER-01
    03 Termin / Besuchstermin: im Kalender eingeplant und zugesagt
    04 Bestandsaufnahme: Befund erfasst und entschieden
    05 Angebot: DWP-A-202612-0100/1 · 100 m² × 80.00 € = 8000.00 € netto / 9520.00 € brutto (kalkulierter EP ohne Zielpreis 152.98 €/m²)
    06 Auftragsbestätigung: DWP-AB-202612-0100/1 · Pauschalpreis 8000.00 € netto
    07 AZ – Abschlagsrechnung: DWP-R-202612-0100/1 · 25 % = 2000.00 € netto + 380.00 € USt = 2380.00 € brutto
    08 Zahlungseingang AZ: 2380.00 €
    09 Eingangsrechnung Material: ER-4711 · 3500.00 € netto als Ist-Kosten
    10 Zeiten: 3 Stundenzettel = 150 h × 37.50 €/h Lohn
    11 TR – Teilrechnung: DWP-R-202612-0101/1 · kumulativ 50 %, abzgl. AZ = 2000.00 € netto / 2380.00 € brutto
    12 Zahlungseingang TR: 2380.00 €
    13 Abnahme: abgenommen und auf dem Display unterschrieben
    14 SR – Schlussrechnung: DWP-R-202612-0102/1 · Gesamtleistung 8000.00 € netto, zuvor berechnet 4000.00 €, Rest 4000.00 € netto + 760.00 € USt = 4760.00 € brutto
    15 Zahlungseingang SR: 4760.00 €
    16 Abschluss: Projektphase Abgeschlossen, offene Punkte: 0
    Summe Rechnungen netto 8.000,00 €, brutto 9.520,00 €, bezahlt 9.520,00 €, offen 0,00 €
    Nachkalkulation (Lohn 37,50 €/h): Ist-Kosten 9.125,00 € → Ergebnis -1.125,00 €
    Vollkosten (Kalkulationslohn 69,38 €/h): 13.907,00 € → Ergebnis -5.907,00 €; kostendeckend erst ab 139,07 €/m²
    Kalkuliertes Angebot ohne Zielpreis: 15.298,00 € netto

## Ergebnis

Der Ablauf läuft ohne Fehler und ohne offene Punkte bis „Abgeschlossen“. Belegnummern, Kundendaten, Steuer, Zahlungen, Nachkalkulation und SKR03-Journal (1400 an 8400, 1200 an 1400, 3400 an 1600) stimmen.

**Wirtschaftlich:** Mit 3.500 € Material und 150 Stunden ist der Pauschalpreis 8.000 € nicht kostendeckend. Schon mit dem reinen Lohn (37,50 €/h) bleiben −1.125 €, mit Kalkulationslohn (69,38 €/h) −5.907 €. DWP kalkuliert ohne Zielpreis 152,98 €/m² (15.298 € netto); kostendeckend wären 139,07 €/m². Den negativen Deckungsbeitrag zeigt Modul 07 an.

## Im Testlauf gefunden und behoben

1. **Schlussrechnung nach § 14 Abs. 5 UStG:** Bisher stand nur „zuvor berechnet netto“. Neu weisen Teil- und Schlussrechnung die Gesamtleistung netto, USt und brutto aus (SR: 8.000 € + 1.520 € = 9.520 €) und setzen jede Vorrechnung einzeln mit Nummer, Datum, Netto und USt ab. Danach folgen Restforderung netto, USt und „RESTFORDERUNG BRUTTO“. Bereits ausgestellte Rechnungen bleiben unverändert.
2. **Positionsnummern** im Format 01.01.0010 brachen im Ausdruck über drei Zeilen um. Die Spalte ist jetzt breit genug.

## Weiter offen (nicht Teil dieses Laufs)

- Bankverbindung und Steuernummer erscheinen im Briefpapier nur, wenn sie unter Einstellungen eingetragen sind (Pflichtangabe auf Rechnungen): https://www.dachwerkpro.de/?start=app&module=settings
- Abschlagsrechnungen buchen vereinfacht auf das Erlöskonto 8400. Ob Anzahlungskonten nötig sind, klärt der Steuerberater.
- Modul 27 bleibt ROT bis zur Abnahme auf HP und iPhone.

## Abnahme auf HP und iPhone

1. Ausgangsrechnungen öffnen: https://www.dachwerkpro.de/?start=app&module=invoices
2. Bei einem Testprojekt mit Pauschalauftrag AZ 25 %, TR 50 % und SR ausgeben.
3. SR „Drucken / PDF“: Gesamtleistung, USt, beide Vorrechnungen mit Nummer und Restforderung prüfen.
4. Bei Freigabe Modul 27 auf GRÜN setzen lassen.
