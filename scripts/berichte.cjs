#!/usr/bin/env node
/* DachWerk Pro – Berichte aus den Claude-Artefakten (Monatscheck, Freitagsübersicht, Mandatsmonitor).
   Quelle: berichte/<art>/<JJJJ-MM-TT>.md mit Kopfdaten (art, datum, titel, quelle).
   Erzeugt lib/berichte-data.cjs, das die geschützte API /api/berichte ausliefert.
   Aufruf: node scripts/berichte.cjs          → Daten neu schreiben
           node scripts/berichte.cjs --check  → nur prüfen, ob die Daten aktuell sind (für npm test) */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), dir = path.join(root, 'berichte'), target = path.join(root, 'lib', 'berichte-data.cjs');
const ARTEN = ['monatscheck', 'freitag', 'mandat'];

function parse(file, text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) throw Error(`${file}: Kopfdaten (---) fehlen.`);
  const head = Object.fromEntries(m[1].split('\n').filter(Boolean).map(line => {
    const i = line.indexOf(':');
    if (i < 1) throw Error(`${file}: Kopfzeile ungültig: ${line}`);
    return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  }));
  for (const key of ['art', 'datum', 'titel']) if (!head[key]) throw Error(`${file}: „${key}“ fehlt.`);
  if (!ARTEN.includes(head.art)) throw Error(`${file}: unbekannte Art „${head.art}“.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head.datum)) throw Error(`${file}: Datum muss JJJJ-MM-TT sein.`);
  if (head.quelle && !/^https:\/\//.test(head.quelle)) throw Error(`${file}: Quelle muss mit https:// beginnen.`);
  const markdown = text.replace(/\r\n/g, '\n').slice(m[0].length).trim() + '\n';
  if (markdown.replace(/^#.*\n/, '').replace(/^.*·\s*@.*\n/m, '').trim().length < 40) throw Error(`${file}: Bericht ist leer.`);
  if (/Upsalastr/i.test(markdown)) throw Error(`${file}: enthält die private Anschrift – nur „ab 28719 Bremen“ verwenden.`);
  return {id: `${head.art}-${head.datum}`, art: head.art, datum: head.datum, titel: head.titel, quelle: head.quelle || '', kurz: summary(markdown), markdown};
}

// Erster inhaltlicher Absatz als Kurzfassung für die Liste (ohne Markdown-Zeichen, max. 320 Zeichen).
function summary(markdown) {
  const para = markdown.split('\n').map(l => l.trim()).find(l => l && !/^(#|\||[-*]\s|\d+\.\s|---)/.test(l) && !(l.length < 90 && l.includes('·'))) || '';
  const plain = para.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '');
  return plain.length > 320 ? plain.slice(0, 317).replace(/\s+\S*$/, '') + ' …' : plain;
}

function collect() {
  const list = [];
  for (const art of ARTEN) {
    const folder = path.join(dir, art);
    if (!fs.existsSync(folder)) continue;
    for (const name of fs.readdirSync(folder).filter(n => n.endsWith('.md')).sort()) {
      const item = parse(`berichte/${art}/${name}`, fs.readFileSync(path.join(folder, name), 'utf8'));
      if (`${item.datum}.md` !== name) throw Error(`berichte/${art}/${name}: Dateiname muss dem Datum ${item.datum} entsprechen.`);
      if (item.art !== art) throw Error(`berichte/${art}/${name}: Ordner und Art passen nicht zusammen.`);
      list.push(item);
    }
  }
  return list.sort((a, b) => b.datum.localeCompare(a.datum) || a.art.localeCompare(b.art));
}

function render(list) {
  return `/* Automatisch erzeugt aus berichte/**.md mit „node scripts/berichte.cjs“ – nicht von Hand ändern. */\n'use strict';\nmodule.exports = Object.freeze(${JSON.stringify(list, null, 1)}.map(Object.freeze));\n`;
}

if (require.main === module) {
  const out = render(collect());
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    if (now !== out) { console.error('lib/berichte-data.cjs ist nicht aktuell. Bitte „node scripts/berichte.cjs“ ausführen.'); process.exit(1); }
    console.log('Berichte aktuell.');
  } else {
    fs.writeFileSync(target, out);
    console.log(`lib/berichte-data.cjs geschrieben (${collect().length} Berichte).`);
  }
}
module.exports = {parse, summary, collect, render, ARTEN};
