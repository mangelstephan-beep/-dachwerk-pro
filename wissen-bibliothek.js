/* Modul 33 · Regelwerksbibliothek: geprüfte DWP-Merkblätter (PDF im DWP-Briefpapier).
   Gilt projektübergreifend und ist ohne gewähltes Projekt lesbar. „Ins Projekt übernehmen“
   legt daraus einen normalen Eintrag im Technik- und Wissensregister des gewählten Projekts an.
   Neue Merkblätter: PDF unter assets/wissen/ ablegen und hier oben einen Eintrag ergänzen. */
(function (root) {
  'use strict';
  const entries = [
    {
      id: 'din-1986-100-2026-11',
      added: '2026-12-02',
      title: 'DIN 1986-100:2026-11 – Entwässerungsanlagen für Gebäude und Grundstücke (Neufassung)',
      source: 'DIN 1986-100:2026-11 (DIN Media, 146 Seiten) · DWP-Merkblatt vom 02.12.2026',
      edition: '2026-11 – ersetzt DIN 1986-100:2016-12 und DIN 1986-4:2019-08',
      scope: 'Dach-, Balkon- und Terrassenentwässerung, Notentwässerung, Retentionsdach, Rückstau, Regenwasserbemessung',
      conclusion: 'Bei Angeboten und LV Regelwerksstand „DIN 1986-100:2026-11 i. V. m. DIN EN 12056-3“ angeben. Haupt- und Notentwässerung zusammen mindestens r(5,100) mit örtlicher Regenspende (KOSTRA-DWD). Retentionsdach (Abschnitt 14.4): Anstauhöhe mit Statik abstimmen, Abdichtung für Anstau, Drosselabläufe, Notüberläufe oberhalb der Anstauhöhe. Schwellenlose Balkone/Terrassen: Notentwässerung allein für r(5,100).',
      notes: 'Wesentliche Änderungen: 5.9 Notentwässerung (auch auf öffentliche/benachbarte Flächen), 5.10 Balkone/Loggien/Terrassen, 6.2.2 Fallleitungen, 13 Rückstau, 14.2 Regenwasserbemessung und Abflussbeiwerte, 14.4 Retentionsdach, 14.11 Überflutungsnachweis, neue Anhänge Dichtheitsprüfung und Verwendbarkeit von Bauprodukten. Einzelheiten aus dem Entwurf 2025-06 im Normtext prüfen.',
      pdf: '/assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf'
    }
  ];
  const api = {entries: entries.map(e => Object.freeze({...e})), find: id => entries.find(e => e.id === id) || null,
    record: e => ({title: e.title, source: e.source, edition: e.edition, scope: e.scope, conclusion: e.conclusion, notes: e.notes + ' Merkblatt: ' + e.pdf})};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DWPWissen = api;
})(typeof window !== 'undefined' ? window : globalThis);
