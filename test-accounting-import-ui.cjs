// Oberfläche: E-Rechnung einlesen (Modul 28), Bankabgleich (Modul 29), Mahnversand-Knopf und KOST1-Schalter.
// Nur erfundene Testdaten.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {JSDOM}=require(process.env.DWP_TEST_JSDOM || 'jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test',runScripts:'outside-only'});
const w=dom.window;
w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
if(!w.TextDecoder){w.TextDecoder=TextDecoder;w.TextEncoder=TextEncoder;}
for(const file of ['app.js','module-fixes.js','project-core.js','vendor/fflate-0.8.2.js','erechnung.js','bank-import.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
for(const file of ['erechnung.js','bank-import.js'])assert(new RegExp(`<script src="/${file}"></script>`).test(fs.readFileSync('index.html','utf8')),file+' in index.html');
const open=id=>w.DWPWorkspace.open(id),db=()=>w.DWPWorkspace.store,core=w.DWPProject;
const query=s=>w.document.querySelector('#main-content').querySelector(s);
const error=()=>query('#dwp-error')?.textContent || '';
const submit=form=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
const settle=()=>new Promise(r=>setTimeout(r,30));
const setFile=(form,name,text)=>{const bytes=typeof text==='string'?new TextEncoder().encode(text):text;Object.defineProperty(form.elements.namedItem('file'),'files',{value:[{name,size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)}]});};
function save(id,values,approved=false) {
  open(id);const form=query('#dwp-record');
  for(const [key,value] of Object.entries(values)){const el=form.elements.namedItem(key);if(el.type==='checkbox')el.checked=value;else el.value=value;}
  if(approved){form.elements.status.value='Freigegeben';form.elements.owner.value='Prüfer';}
  submit(form);assert.equal(error(),'');return db().list(id).at(-1);
}
const cii=(number,net,tax,gross)=>`<?xml version="1.0" encoding="UTF-8"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"><rsm:ExchangedDocument><ram:ID>${number}</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">${core.berlinDay().replace(/-/g,'')}</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument><rsm:SupplyChainTradeTransaction><ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>Dachhandel Beispiel</ram:Name></ram:SellerTradeParty></ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:ApplicableTradeTax><ram:CalculatedAmount>${tax}</ram:CalculatedAmount><ram:BasisAmount>${net}</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:TaxBasisTotalAmount>${net}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">${tax}</ram:TaxTotalAmount><ram:GrandTotalAmount>${gross}</ram:GrandTotalAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;

(async()=>{
  // Einstellungen: KOST1-Schalter
  open('settings');let f=query('#dwp-accounting');assert(f.elements.datevCostCenter,'KOST1-Schalter');
  f.elements.datevCostCenter.checked=true;submit(f);assert.equal(error(),'');assert.equal(db().data.settings.datevCostCenter,true);
  open('settings');f=query('#dwp-accounting');assert.equal(f.elements.datevCostCenter.checked,true);f.elements.datevCostCenter.checked=false;submit(f);assert.equal(db().data.settings.datevCostCenter,false);
  const customer=save('customers',{name:'Hausverwaltung Nord',customerType:'Gewerbekunde',email:'buchhaltung@example.org'});
  save('projects',{name:'Dach A',customerId:customer.id,phase:'Erfassung'});
  // E-Rechnung einlesen, prüfen, anlegen
  open('incoming');f=query('#dwp-erechnung-read');assert(f,'Formular E-Rechnung');
  setFile(f,'rechnung.xml',cii('ER-2026-1','100.00','19.00','119.00'));submit(f);await settle();assert.equal(error(),'');
  assert(query('#dwp-erechnung-save'),'Übernahme-Formular');assert(w.document.body.textContent.includes('Dachhandel Beispiel'));assert(w.document.body.textContent.includes('Beträge stimmen überein'));
  submit(query('#dwp-erechnung-save'));await settle();assert.equal(error(),'');
  const er=db().list('incoming').at(-1);
  assert.deepEqual([er.status,er.data.supplier,er.data.invoiceNumber,er.data.net,er.data.tax,er.data.includeInCosts],['Prüfung','Dachhandel Beispiel','ER-2026-1',100,19,true]);
  assert(!query('#dwp-erechnung-save'),'Vorschau nach Übernahme geschlossen');
  assert(w.document.body.textContent.includes('Beleg-PDF / Foto'),'Beleg kann angehängt werden');
  // Doppelt eingelesen: verständlicher Fehler
  f=query('#dwp-erechnung-read');setFile(f,'rechnung.xml',cii('ER-2026-1','100.00','19.00','119.00'));submit(f);await settle();
  submit(query('#dwp-erechnung-save'));await settle();assert.match(error(),/bereits vorhanden/);
  query('[data-dwp="erechnung-clear"]').click();assert(!query('#dwp-erechnung-save'));
  // Fehlerhafte Datei
  f=query('#dwp-erechnung-read');setFile(f,'x.xml','<Foo/>');submit(f);await settle();assert.match(error(),/Unbekanntes Format/);
  // Eingangsrechnung freigeben (über Bearbeiten), damit sie als offene Verbindlichkeit zählt
  open('incoming');query(`[data-dwp="edit"][data-id="${er.id}"]`).click();f=query('#dwp-record');f.elements.status.value='Freigegeben';f.elements.owner.value='Prüfer';submit(f);assert.equal(error(),'');
  assert.equal(db().openPayables().length,1);
  // Ausgangsrechnung
  const lv=save('lv',{number:'010',text:'Abdichtung',qty:'10',unit:'m²',material:'10',minutes:'0'},true);
  open('offers');query('[data-dwp="issue"]').click();
  save('orders',{title:'Auftrag',offerId:db().list('offers')[0].id,date:'2026-10-12'},true);
  save('measurements',{title:'Dach',positionId:lv.id,length:'10',width:'1',factor:'1',deduction:'0',date:'2026-10-12'},true);
  open('invoices');query('[data-dwp="issue"]').click();assert.equal(error(),'');
  const inv=db().list('invoices')[0],gross=inv.data.gross.toFixed(2).replace('.',','),day=core.berlinDay().split('-').reverse().join('.');
  // Bankabgleich
  open('payments');f=query('#dwp-bank-read');assert(f,'Formular Kontoauszug');
  const csv=`Buchungstag;Verwendungszweck;Beguenstigter/Zahlungspflichtiger;Betrag\n${day};Rechnung ${inv.data.number};Hausverwaltung Nord;${gross}\n${day};ER-2026-1;Dachhandel Beispiel;-119,00\n${day};Unbekannt;Jemand;5,00\n`;
  setFile(f,'umsaetze.csv',csv);submit(f);await settle();assert.equal(error(),'');
  assert(w.document.body.textContent.includes('3 Umsätze') && w.document.body.textContent.includes('2 buchbar'));
  const picks=[...query('#dwp-bank-book').querySelectorAll('input[name="pick"]')];
  assert.deepEqual(picks.map(p=>[p.checked,p.disabled]),[[true,false],[true,false],[false,true]]);
  submit(query('#dwp-bank-book'));await settle();await settle();assert.equal(error(),'');
  assert.equal(db().openItems().length,0,'Rechnung ausgeglichen');assert.equal(db().openPayables().length,0,'Eingangsrechnung bezahlt');
  assert.equal(db().list('payments')[0].data.direction,'Zahlungseingang');
  assert(w.document.body.textContent.includes('Bereits gebucht'),'erneute Anzeige erkennt Buchungen');
  // Journal enthält beide Bankbuchungen
  const j=db().journal();assert(j.some(r=>r.debit==='1200' && r.credit==='1400'));assert(j.some(r=>r.debit==='1600' && r.credit==='1200'));
  query('[data-dwp="bank-clear"]').click();assert(query('#dwp-bank-read'));
  // Mahnversand nur mit zentraler Anmeldung
  Object.assign(db().data.records.find(r=>r.id===inv.id).data,{invoiceDate:core.addDays(core.berlinDay(),-40),dueDate:core.addDays(core.berlinDay(),-30)});
  db().data.records.filter(r=>r.module==='payments').forEach(r=>{r.status='Neu';});
  open('payments');submit(query('#dwp-dunning'));assert.equal(error(),'');
  const mail=query('[data-dwp="dunning-mail"]');assert(mail,'Knopf Per E-Mail senden');
  mail.click();await settle();assert.match(error(),/zentraler Anmeldung/);
  console.log('Oberfläche E-Rechnung, Bankabgleich, Mahnversand und KOST1-Schalter bestanden.');
})().catch(e=>{console.error(e);process.exit(1);});
