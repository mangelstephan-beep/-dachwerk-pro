/* DachWerk Pro – Prüfhilfe für Leistungsverzeichnisse (Modul 06 LV- und Vertragsprüfung).
   1. Materialverträglichkeit: erkennt Werkstoffe in LV-Texten und verknüpften Artikeln und meldet
      bekannte Unverträglichkeiten (z. B. PVC-P und Bitumen, Kupfer und Zink) als Hinweis zur Prüfung.
   2. Regelwerks-Checkliste: ordnet die Leistungen den passenden Einträgen des Normen- und
      Regelwerksregisters (Modul 33) zu, damit der Bearbeiter vorab weiß, welche Regeln betroffen sind.
   Hinweise ersetzen keine Herstellerfreigabe und keine rechtliche oder fachliche Einzelprüfung. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DWPLvPruefhilfe = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MATERIALS = [
    {key: 'pvc', name: 'PVC-P-Bahn', re: /\bpvc\b|pvc-p|weich-?pvc/i},
    {key: 'bitumen', name: 'Bitumen', re: /bitum|schwei(ß|ss)bahn|\bpyb\b|\bpye\b|\bv\s?13\b|\bg\s?200\s?s4\b/i},
    {key: 'polystyrol', name: 'EPS/XPS (Polystyrol)', re: /\beps\b|\bxps\b|polystyrol|styropor|styrodur/i},
    {key: 'teer', name: 'teer- bzw. PAK-haltiger Altbestand', re: /\bteer|pak-haltig|steinkohlenteer/i},
    {key: 'kupfer', name: 'Kupfer', re: /kupfer|\bcu-|\bcu\s?(blech|rinne|dach)/i},
    {key: 'zink', name: 'Zink / verzinkter Stahl', re: /\bzink|titanzink|verzinkt|\bzn-/i},
    {key: 'aluminium', name: 'Aluminium', re: /alumin|\bprefa\b|\balu\b|\balu-/i}
  ];
  const RULES = [
    {a: 'pvc', b: 'bitumen', finding: 'PVC-P-Bahn und Bitumen in diesem LV: Weich-PVC ist nicht bitumenverträglich (Weichmacherwanderung).',
      question: 'Trennlage oder bitumenverträgliches Bahnensystem vorsehen und Systemfreigabe des Herstellers einholen (Flachdachrichtlinie, DIN 18531).'},
    {a: 'pvc', b: 'polystyrol', finding: 'PVC-P-Bahn und EPS/XPS-Dämmung: direkter Kontakt führt zu Weichmacherwanderung.',
      question: 'Trennlage (z. B. Glasvlies) nach Herstellerangabe vorsehen oder kaschierte Dämmung wählen.'},
    {a: 'teer', b: 'bitumen', finding: 'Teer- bzw. PAK-haltiger Altbestand und Bitumen: nicht verträglich, zudem Gefahrstoff.',
      question: 'Altbestand beproben, Rückbau bzw. Trennung festlegen und Schutzmaßnahmen nach TRGS 551 planen.'},
    {a: 'kupfer', b: 'zink', finding: 'Kupfer und Zink bzw. verzinkter Stahl: Kontaktkorrosion; Kupfer darf in Fließrichtung nicht oberhalb von Zink liegen.',
      question: 'Fließrichtung und Anschlüsse prüfen, Werkstoffe trennen oder einheitlich ausführen (Fachregel Metallarbeiten, Klempnerfachregeln).'},
    {a: 'kupfer', b: 'aluminium', finding: 'Kupfer und Aluminium: Kontaktkorrosion; Kupfer darf in Fließrichtung nicht oberhalb von Aluminium liegen.',
      question: 'Fließrichtung und Anschlüsse prüfen, Werkstoffe trennen oder einheitlich ausführen (Fachregel Metallarbeiten).'}
  ];
  const text = p => [p.text, p.section, p.groupPath, p.materialName].filter(Boolean).join(' ');
  function materials(value) {
    const t = String(value || '');
    return MATERIALS.filter(m => m.re.test(t)).map(m => m.key);
  }
  // positions: [{id, number, text, section, groupPath, materialName}]
  function compatibility(positions) {
    const found = new Map();
    for (const p of positions || []) for (const key of materials(text(p))) found.set(key, [...(found.get(key) || []), p]);
    return RULES.filter(r => found.has(r.a) && found.has(r.b)).map(r => {
      const a = found.get(r.a), b = found.get(r.b), list = [...new Set([...a, ...b])];
      return {code: 'material-compat-' + r.a + '-' + r.b, materials: [name(r.a), name(r.b)], positions: list.map(p => p.number || ''),
        positionId: (b[0] || a[0]).id, number: list.map(p => p.number).filter(Boolean).join(', '), finding: r.finding, question: r.question};
    });
  }
  const name = key => MATERIALS.find(m => m.key === key).name;

  // Themen der Leistung → Registereinträge (IDs aus normenregister.js). Reihenfolge = Anzeige.
  const TOPICS = [
    {topic: 'Bauvertrag', re: /./, ids: ['vob-b', 'atv-din-18299', 'bgb-werkvertrag']},
    {topic: 'Abdichtung / Flachdach', re: /abdicht|bitum|schwei(ß|ss)bahn|kunststoffbahn|dachbahn|\bpvc|\bfpo\b|\btpo\b|epdm|flachdach|dampfsperre|flüssigkunststoff|attika/i,
      ids: ['din-18531', 'zvdh-flachdachrichtlinie', 'atv-din-18336', 'din-ts-20000-201']},
    {topic: 'Wärmedämmung', re: /dämm|\beps\b|\bxps\b|\bpir\b|\bpur\b|mineralwolle|gefälle/i, ids: ['din-4108-10', 'din-4108-2', 'zvdh-mb-waermeschutz', 'gmodg']},
    {topic: 'Entwässerung', re: /entwässer|gully|dachablauf|\bablauf|notüberlauf|notablauf|speier|rinne|fallrohr|regenrohr/i,
      ids: ['din-1986-100', 'din-en-12056-3', 'zvdh-mb-entwaesserung']},
    {topic: 'Dachdeckung', re: /dachziegel|dachstein|\bziegel|pfanne|eindeck|lattung|unterdeck|unterspann/i, ids: ['zvdh-fr-ziegel', 'atv-din-18338', 'zvdh-mb-unterdach']},
    {topic: 'Schiefer', re: /schiefer/i, ids: ['zvdh-fr-schiefer', 'atv-din-18338']},
    {topic: 'Faserzement', re: /faserzement|wellplatte|eternit/i, ids: ['zvdh-fr-faserzement', 'atv-din-18338']},
    {topic: 'Klempner / Metall', re: /zink|kupfer|alumin|prefa|edelstahl|blech|klempner|verwahrung|kehle|stehfalz|abdeckung|traufe|ortgang/i,
      ids: ['zvdh-fr-metall', 'atv-din-18339', 'zvshk-klempner', 'din-en-14783']},
    {topic: 'Gerüst', re: /gerüst/i, ids: ['atv-din-18451']},
    {topic: 'Arbeitsschutz am Dach', re: /dach|attika|absturz|seitenschutz|anschlag|gerüst/i, ids: ['dguv-v38', 'asr-a2-1', 'trbs-2121', 'baustellv', 'din-en-13374']},
    {topic: 'Gefahrstoffe', re: /asbest|teer|\bpak\b|faserzement|altabdichtung|rückbau|abbruch/i, ids: ['gefstoffv', 'trgs-519', 'trgs-551']},
    {topic: 'Solar', re: /solar|photovoltaik|\bpv\b/i, ids: ['zvdh-mb-solar', 'din-18234']},
    {topic: 'Dachbegrünung', re: /begrün|substrat|extensiv|intensiv/i, ids: ['fll-dachbegruenung']},
    {topic: 'Blitzschutz', re: /blitzschutz|fangleitung/i, ids: ['zvdh-mb-blitzschutz']}
  ];
  // Liefert je Thema die Registereinträge mit den auslösenden Positionen.
  function regelwerk(positions, rows) {
    const byId = new Map((rows || []).map(r => [r.id, r]));
    const list = (positions || []).filter(p => String(p.text || '').trim());
    if (!list.length) return [];
    return TOPICS.map(t => {
      const hits = list.filter(p => t.re.test(text(p)));
      return hits.length ? {topic: t.topic, positions: hits.map(p => p.number || ''), entries: t.ids.map(id => byId.get(id)).filter(Boolean)} : null;
    }).filter(t => t && t.entries.length);
  }
  return {materials, compatibility, regelwerk, MATERIALS, RULES, TOPICS};
});
