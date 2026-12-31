// Bankabgleich (Module 28/29): CSV- und CAMT.053-Kontoauszug, Zuordnung, Buchung, Doppelbuchungsschutz.
// Nur erfundene Testdaten.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fflate=require('fflate');
const B=require('./bank-import.js');
const {Store,berlinDay,addDays}=require('./project-core.js');
const Parser=new JSDOM('').window.DOMParser,opts={Parser,unzip:fflate.unzipSync};
const ok={status:'Freigegeben',owner:'Stephan'},date='2026-10-01',today=berlinDay();
function project() {
  let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
  const cu=db.save('customers',{name:'Hausverwaltung Nord',customerType:'Gewerbekunde'});db.save('projects',{name:'Flachdach',customerId:cu.id,phase:'Erfassung'});db.advancePhase('Kalkulation');
  const lv=db.save('lv',{number:'01',text:'Abdichtung',qty:100,unit:'m²',material:10},ok);
  const offer=db.issue('offers');const order=db.save('orders',{title:'Auftrag',offerId:offer.id,date},ok);
  db.advancePhase('Beauftragt');db.advancePhase('Ausführung');
  db.save('measurements',{title:'Dach',positionId:lv.id,length:10,width:10,factor:1,date},ok);db.advancePhase('Abnahme');
  const ac=db.save('acceptance',{title:'Abnahme',date,participants:'AG und AN',result:'Abgenommen'},ok);db.sign(ac.id,{signer:'AG',strokes:[[[0.1,0.1],[0.2,0.3]]]});
  return {db,order};
}
const enc=s=>new TextEncoder().encode(s);
// Einzelfunktionen
assert.equal(B.money('1.234,56'),1234.56);assert.equal(B.money('-1.234,56'),-1234.56);assert.equal(B.money('12,00-'),-12);assert.equal(B.money('1234.5'),1234.5);assert.equal(B.money('1.234'),1234);assert(Number.isNaN(B.money('abc')));
assert.equal(B.isoDate('03.12.26'),'2026-12-03');assert.equal(B.isoDate('3.1.2027'),'2027-01-03');assert.equal(B.isoDate('2026-12-03'),'2026-12-03');assert.equal(B.isoDate('x'),'');

const {db,order}=project();
const inv=db.issue('invoices',{orderId:order.id});
const gross=inv.data.gross,number=inv.data.number,core=/R-(\d{6})-(\d{4})/.exec(number);
assert(gross>0);
const er=db.save('incoming',{title:'Material',supplier:'Dachhandel Beispiel',invoiceNumber:'ER-55123',date:today,net:100,tax:19},ok);
const half=(Math.round(gross*50)/100);
const de=v=>v.toFixed(2).replace('.',',');

// CSV wie Sparkasse „CSV-CAMT“ (Windows-1252, Semikolon, Anführungszeichen)
const csv=['"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"',
  `"DE00999999990000000001";"${today.split('-').reverse().join('.').slice(0,6)+today.slice(2,4)}";"";"GUTSCHR. UEBERWEISUNG";"Rechnung R ${core[1]} ${core[2]} Teilzahlung";"Hausverwaltung Nord";"DE11111111111111111111";"";"${de(half)}";"EUR";"Umsatz gebucht"`,
  `"DE00999999990000000001";"${today.split('-').reverse().join('.')}";"";"FOLGELASTSCHRIFT";"ER-55123 Kd 4711";"Dachhandel Beispiel";"DE22";"";"-119,00";"EUR";"Umsatz gebucht"`,
  `"DE00999999990000000001";"${today.split('-').reverse().join('.')}";"";"GUTSCHR. UEBERWEISUNG";"Danke für alles – Müller";"Privat";"";"";"77,77";"EUR";"Umsatz gebucht"`,
  `"DE00999999990000000001";"${today.split('-').reverse().join('.')}";"";"GUTSCHR. UEBERWEISUNG";"Danke für alles – Müller";"Privat";"";"";"77,77";"EUR";"Umsatz gebucht"`,
  '"";"Summe";"";"";"";"";"";"";"";"";""'].join('\r\n');
const win=Uint8Array.from([...csv].map(c=>c==='ü'?0xfc:c==='–'?0x96:c.charCodeAt(0)));
const st=B.read(win,'umsaetze.csv',opts);
assert.equal(st.format,'CSV');assert.equal(st.account,'DE00999999990000000001');assert.equal(st.lines.length,4);assert.equal(st.skipped,1);
assert.equal(st.lines[0].amount,half);assert.equal(st.lines[1].amount,-119);assert.match(st.lines[2].purpose,/Danke für alles – Müller/,'Windows-1252 erkannt');
assert.notEqual(st.lines[2].ref,st.lines[3].ref,'gleiche Zeilen erhalten unterschiedliche Kennungen');
assert.deepEqual(B.read(win,'umsaetze.csv',opts).lines.map(l=>l.ref),st.lines.map(l=>l.ref),'Kennung ist stabil');

let m=B.match(st,{openItems:db.openItems(),payables:db.openPayables(),booked:B.bookedRefs(db.data.records)});
assert.deepEqual(m.map(x=>[x.kind,x.bookable,x.checked]),[['in',true,true],['out',true,true],['in',false,false],['in',false,false]]);
assert.equal(m[0].target,inv.id);assert.equal(m[0].reason,'Teilzahlung');assert.equal(m[0].confidence,'Belegnummer im Verwendungszweck');
assert.equal(m[1].target,er.id);assert.equal(m[1].reason,'Ausgleich');assert.equal(m[2].reason,'Keine offene Ausgangsrechnung erkannt');

// Buchen über den Store: Zahlung (Modul 29) und Zahlungsausgang (Modul 28)
for(const x of m.filter(x=>x.checked)){const [method,args]=B.command(x,'Stephan');db.select(x.projectId);db[method](...args);}
const pay=db.list('payments')[0];
assert.equal(pay.status,'Freigegeben');assert.equal(pay.data.amount,half);assert.equal(pay.data.date,today);assert.match(pay.data.notes,/^Bankabgleich BA-[0-9A-F]{12} · Hausverwaltung Nord/);
assert.equal(db.get(er.id).payouts[0].amount,119);assert.equal(db.openPayables().length,0);
assert.equal(db.openItems()[0].open,Math.round((gross-half)*100)/100);
// Erneut einlesen: alles bereits gebucht
m=B.match(st,{openItems:db.openItems(),payables:db.openPayables(),booked:B.bookedRefs(db.data.records)});
assert.deepEqual(m.slice(0,2).map(x=>x.reason),['Bereits gebucht','Bereits gebucht']);
assert.throws(()=>B.command(m[0],'x'),/nicht automatisch/);

// CAMT.053: Restzahlung nur über Betrag (nicht vorausgewählt), Überzahlung, vorgemerkte Umsätze, Sammelbuchung
const rest=Math.round((gross-half)*100)/100;
const ntry=(amt,ind,purpose,name,ref,extra='')=>`<Ntry><NtryRef>${ref}</NtryRef><Amt Ccy="EUR">${amt}</Amt><CdtDbtInd>${ind}</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>${today}</Dt></BookgDt><ValDt><Dt>${today}</Dt></ValDt><AcctSvcrRef>${ref}</AcctSvcrRef>${extra || `<NtryDtls><TxDtls><RltdPties><Dbtr><Pty><Nm>${name}</Nm></Pty></Dbtr><DbtrAcct><Id><IBAN>DE11111111111111111111</IBAN></Id></DbtrAcct></RltdPties><RmtInf><Ustrd>${purpose}</Ustrd></RmtInf></TxDtls></NtryDtls>`}</Ntry>`;
const camt=`<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><GrpHdr><MsgId>1</MsgId></GrpHdr><Stmt><Id>1</Id><Acct><Id><IBAN>DE00999999990000000001</IBAN></Id></Acct>
${ntry(rest.toFixed(2),'CRDT','Restbetrag Dach','Hausverwaltung Nord','REF-1')}
${ntry('5000.00','CRDT','DWP-R-'+core[1]+'-'+core[2]+'/1','Hausverwaltung Nord','REF-2')}
${ntry('10.00','CRDT','vorgemerkt','X','REF-3').replace('<Cd>BOOK</Cd>','<Cd>PDNG</Cd>')}
${ntry('30.00','DBIT','','','REF-4','<NtryDtls><TxDtls><Amt Ccy="EUR">10.00</Amt><RltdPties><Cdtr><Nm>A</Nm></Cdtr></RltdPties></TxDtls><TxDtls><Amt Ccy="EUR">20.00</Amt><RltdPties><Cdtr><Nm>B</Nm></Cdtr></RltdPties></TxDtls></NtryDtls>')}
</Stmt></BkToCstmrStmt></Document>`;
const c=B.read(enc(camt),'auszug.xml',opts);
assert.equal(c.format,'CAMT');assert.equal(c.account,'DE00999999990000000001');assert.equal(c.skipped,1);
assert.deepEqual(c.lines.map(l=>[l.amount,l.name]),[[rest,'Hausverwaltung Nord'],[5000,'Hausverwaltung Nord'],[-10,'A'],[-20,'B']]);
m=B.match(c,{openItems:db.openItems(),payables:db.openPayables(),booked:B.bookedRefs(db.data.records)});
assert.deepEqual([m[0].bookable,m[0].checked,m[0].confidence],[true,false,'Nur Betrag passt – Zahler prüfen']);
assert.equal(m[1].bookable,false,'zweite Zahlung derselben Rechnung übersteigt den Rest');assert.match(m[1].reason,/Beleg ist bereits ausgeglichen|höher als offen/);
// ZIP mit zwei CAMT-Dateien
const zip=fflate.zipSync({'a.xml':enc(camt),'b.xml':enc(camt.replace(/REF-/g,'X-')),'readme.txt':enc('x')});
const z=B.read(zip,'camt.zip',opts);assert.equal(z.lines.length,8);assert.match(z.format,/ZIP, 2 Dateien/);
// Fehler
assert.throws(()=>B.read(enc('a;b\n1;2'),'x.csv',opts),/Kopfzeile/);
assert.throws(()=>B.read(new Uint8Array(),'x.csv',opts),/leer/);
assert.throws(()=>B.read(enc('<?xml version="1.0"?><!DOCTYPE a><Document/>'),'x.xml',opts),/DTD/);
assert.throws(()=>B.read(fflate.zipSync({'a.txt':enc('x')}),'x.zip',opts),/keine CAMT/);
// Volksbank-Format mit Soll/Haben-Spalte
const vb=B.read(enc('Buchungstag;Valuta;Auftraggeber/Zahlungsempfänger;Empfänger/Zahlungspflichtiger;Konto-Nr.;IBAN;BLZ;BIC;Vorgang/Verwendungszweck;Kundenreferenz;Währung;Umsatz;Soll/Haben\n01.12.2026;01.12.2026;Ich;Lieferant;;;;;Rechnung 4711;;EUR;50,00;S\n'),'vb.csv',opts);
assert.equal(vb.lines[0].amount,-50);assert.equal(vb.lines[0].purpose,'Rechnung 4711');
// Festgeschriebener Zeitraum: Buchung wird vom Store abgelehnt
const p2=project();const inv2=p2.db.issue('invoices',{orderId:p2.order.id});
p2.db.settings({lockedUntil:addDays(today,-1)});
const old=B.match({lines:[{date:addDays(today,-3),amount:10,name:'X',purpose:inv2.data.number,ref:'BA-000000000001'}]},{openItems:p2.db.openItems()});
assert.throws(()=>{const [method,args]=B.command(old[0],'S');p2.db[method](...args);},/festgeschrieben/);
console.log('Bankabgleich: CSV (Sparkasse, Volksbank), CAMT.053, ZIP, Zuordnung, Buchung und Doppelbuchungsschutz bestanden.');
