/* DachWerk Pro – Eingangsliste Kalkulationspreisliste V9 (Stand 28.11.2026) als Referenzpreise für Modul 09.
   Quelle: Dropbox /DWP/00_Verwaltung/An Claude/DWP_Preisliste_V9_Eingangsliste_2026-11-28.xlsx.
   Referenz-EP sind Prüfwerte (Marktvergleich), keine eigenen Kalkulationswerte: Die Bausteine kommen mit Status „Prüfung“
   an, ohne Zeitwert und Material. Eigene bestätigte Werte haben Vorrang und werden nie überschrieben. */
(function (root, factory) {
  const data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.DWPPreislisteV9 = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const REF_A = 'Ref. A – Angebot Norddeutschland (Fremdangebot früherer Arbeitgeber), Angebots-EP 08/2026';
  const SOCKEL = 'Ausschreibungsbericht Sockelabdichtung 2025/2026, Richtwert';
  const row = (n, group, title, unit, refEp, source, hint, qty) => ({
    number: 'V9-' + String(n).padStart(3, '0'),
    group: group,
    title: title,
    text: [title, qty ? `Referenzmenge ${qty} ${unit}.` : '', hint || ''].filter(Boolean).join(' '),
    unit: unit,
    minutes: 0,
    material: 0,
    equipment: 0,
    refEp: refEp,
    source: source,
    notes: refEp === null ? 'EP aus Ausschreibungsbericht (PDF) eintragen; Material und Lohn getrennt erfassen.' : 'Referenz-EP prüfen; Zeitwert und Material-EK eigenständig ermitteln.'
  });
  return Object.freeze({
    version: 'V9',
    title: 'Kalkulationspreisliste V9 – Referenzpreise (Eingangsliste)',
    source: 'Preisliste V9 Eingangsliste – Referenzpreise (Stand 28.11.2026)',
    priceDate: '2026-11-28',
    wageBase: 37.5,
    wageFactor: 1.85,
    wage: 69.38,
    agk: 0,
    profit: 10,
    note: 'Referenzpreise zur Prüfung. Eigene bestätigte Werte haben Vorrang. Kalkulationslohn 37,50 € × Faktor 1,85 = 69,38 €/h (bestätigt durch Stephan Mangel am 09.12.2026).',
    rows: Object.freeze([
      row(1, 'V9 Flachdach', 'FPO-Klebedach, PUR 023, i. M. 190 mm', 'm²', 112.81, REF_A, 'Verwendung des Fremdangebots klären.', '883,10'),
      row(2, 'V9 Flachdach', 'Zulage Aufzugsüberfahrt', 'm²', 118.06, REF_A, '', '12,40'),
      row(3, 'V9 Flachdach', 'Attikaanschluss inkl. Dämmung', 'm', 73.83, REF_A, '', '132,60'),
      row(4, 'V9 Flachdach', 'Notüberlauf', 'St.', 137.96, REF_A, '', '4'),
      row(5, 'V9 Flachdach', 'Anschluss Dachablauf', 'St.', 162.97, REF_A, '', '5'),
      row(6, 'V9 Flachdach', 'FLK-Anschluss Schachtentlüftung', 'St.', 123.45, REF_A, '', '1'),
      row(7, 'V9 Flachdach', 'TGA-Kombidachdurchführung', 'St.', 370.35, REF_A, '', '1'),
      row(8, 'V9 Flachdach', 'Durchdringung DN 100', 'St.', 99.25, REF_A, '', '4'),
      row(9, 'V9 Absturzsicherung', 'Seilsicherungssystem', 'm', 39.82, REF_A, '', '108,90'),
      row(10, 'V9 Absturzsicherung', 'Sicherheitsgeschirr', 'St.', 206.93, REF_A, '', '2'),
      row(11, 'V9 Absturzsicherung', 'Aufbewahrungsbehälter', 'St.', 283.16, REF_A, '', '1'),
      row(12, 'V9 Klempner', 'Aluminium-Attikaabdeckung, Zuschnitt 1.000 mm', 'm', 139.78, REF_A, 'Blechdicke 2,0–2,5 mm Alu prüfen.', '136,50'),
      row(13, 'V9 Bauwerksabdichtung', 'Bodenplattenabdichtung G200 S4', 'm²', null, SOCKEL, '', '4.180'),
      row(14, 'V9 Bauwerksabdichtung', 'Risse und Fugen schließen', 'm', null, SOCKEL, '', '550'),
      row(15, 'V9 Bauwerksabdichtung', 'PMBC-Abdichtung', 'm²', null, SOCKEL, '', '640'),
      row(16, 'V9 Bauwerksabdichtung', 'Perimeterdämmung XPS', 'm²', null, SOCKEL, '', '323'),
      row(17, 'V9 Bauwerksabdichtung', 'Noppenbahn', 'm²', null, SOCKEL, '', '530'),
      row(18, 'V9 Bauwerksabdichtung', 'Sockelunterputz', 'm²', null, SOCKEL, '', '145'),
      row(19, 'V9 Bauwerksabdichtung', 'Silikonharzputz', 'm²', null, SOCKEL, 'Klären: silikonhaltige Produkte auf dem Gelände unzulässig (z. B. Silikatputz anbieten).', '145'),
      row(20, 'V9 Bauwerksabdichtung', 'Bewegungsfugen', 'm', null, SOCKEL, '', '203'),
      row(21, 'V9 Bauwerksabdichtung', 'Rohrdurchführungen', 'St.', null, SOCKEL, '', '42')
    ])
  });
});
