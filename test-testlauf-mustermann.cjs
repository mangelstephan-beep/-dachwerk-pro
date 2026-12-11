const assert=require('node:assert/strict');
const {runScenario,protocol}=require('./scripts/testlauf-mustermann.cjs');
// Virtueller Testlauf 11.12.2026: Mustermann, Flachdach 100 m², Material 3.500 €, 150 h,
// AZ 2.000 €, TR 2.000 €, SR über Gesamtleistung 8.000 € netto zzgl. 19 % USt.
const r=runScenario(),{az,tr,sr}=r.invoices,c=r.controlling,e=r.evaluation;
const no=(type,n)=>new RegExp('^DWP-'+type+'-\\d{6}-'+String(n).padStart(4,'0')+'/1$');
assert.match(r.numbers.offer,no('A',100));assert.match(r.numbers.ab,no('AB',100));
assert.match(r.numbers.az,no('R',100));assert.match(r.numbers.tr,no('R',101));assert.match(r.numbers.sr,no('R',102));
// Angebot und Auftrag: 100 m² zum Zielpreis 80 €/m², Pauschalpreis 8.000 € netto.
assert.equal(r.db.get(r.ids.offer).data.net,8000);assert.equal(r.db.get(r.ids.offer).data.gross,9520);
assert.equal(r.db.get(r.ids.order).confirmation.lumpSumNet,8000);
// AZ / TR / SR: 2.000 + 2.000 + Rest 4.000 netto, jeweils 19 % USt.
assert.deepEqual([az.invoiceType,az.net,az.taxAmount,az.gross],['Abschlagsrechnung',2000,380,2380]);
assert.deepEqual([tr.invoiceType,tr.net,tr.taxAmount,tr.gross,tr.previouslyNet],['Teilrechnung',2000,380,2380,2000]);
assert.deepEqual([sr.invoiceType,sr.net,sr.taxAmount,sr.gross,sr.previouslyNet],['Schlussrechnung',4000,760,4760,4000]);
assert.equal(sr.previouslyNet+sr.net,8000,'Schlussrechnung weist die Gesamtleistung 8.000 € netto aus');
// § 14 Abs. 5 UStG: Vorrechnungen einzeln mit Nummer, Entgelt und Steuer auf TR und SR.
assert.equal(az.previousInvoices,undefined);
assert.deepEqual(tr.previousInvoices.map(p=>[p.number,p.net,p.taxAmount,p.gross]),[[r.numbers.az,2000,380,2380]]);
assert.deepEqual(sr.previousInvoices.map(p=>[p.number,p.invoiceType,p.net,p.taxAmount,p.gross]),[[r.numbers.az,'Abschlagsrechnung',2000,380,2380],[r.numbers.tr,'Teilrechnung',2000,380,2380]]);
assert.equal(sr.previouslyTax+sr.taxAmount,1520,'USt auf die Gesamtleistung 8.000 € = 1.520 €');
// Kunde und Objekt stehen unverändert auf jedem Beleg.
for(const d of [az,tr,sr]){assert.equal(d.customer.name,'Max Mustermann');assert.equal(d.customer.location,'Musterdorf');assert.equal(d.project.address,'Musterstraße 1, 12345 Musterdorf');assert.equal(d.dueDate>d.invoiceDate,true);}
// Zahlungen vollständig, nichts offen, Projekt abgeschlossen.
assert.deepEqual([c.revenue,c.gross,c.paid,c.outstanding],[8000,9520,9520,0]);
assert.deepEqual(r.openIssues,[]);assert.equal(r.db.project().data.phase,'Abgeschlossen');
// Nachkalkulation: 3.500 € Material + 150 h × 37,50 € = 9.125 € Ist-Kosten.
assert.deepEqual([c.incoming,c.times,c.actual,c.result],[3500,5625,9125,-1125]);
// Vollkosten mit Kalkulationslohn 37,50 × 1,85 = 69,38 €/h.
assert.equal(r.db.data.settings.wage,69.38);
assert.deepEqual([e.fullLabor,e.fullCosts,e.fullResult,e.breakEvenPerM2,e.calculatedOffer],[10407,13907,-5907,139.07,15298]);
assert.equal(r.position.contribution,-5907,'negativer Deckungsbeitrag wird in der Kalkulation ausgewiesen');
// Buchungsjournal (SKR03): je Rechnung 1400 an 8400, je Zahlung 1200 an 1400, Material 3400 an 1600.
const sum=(debit,credit)=>Math.round(r.journal.filter(j=>j.debit===debit && j.credit===credit).reduce((n,j)=>n+j.amount,0)*100)/100;
assert.equal(sum('1400','8400'),9520);assert.equal(sum('1200','1400'),9520);assert.equal(sum('3400','1600'),4165);
assert.match(protocol(r),/SR – Schlussrechnung: DWP-R-/);
console.log('Testlauf Mustermann: Kunde → Projekt → Termin → Bestandsaufnahme → Angebot → AB (Pauschal 8.000 €) → AZ 2.000 € → TR 2.000 € → Abnahme → SR 4.000 € Rest (8.000 € netto + 19 % = 9.520 €) → Zahlungen → Abschluss, Nachkalkulation und SKR03-Journal passed.');
