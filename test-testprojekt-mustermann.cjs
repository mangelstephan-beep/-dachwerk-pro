// Testprojekt Mustermann per Knopf (nur Modultest): stimmige Datumsfolge, offene SR für das Mahnwesen,
// offene ER-4711 für den Zahlungsausgang, Knopf in den Echtdaten (zentrale Anmeldung) nicht sichtbar.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {JSDOM}=require(process.env.DWP_TEST_JSDOM || 'jsdom');
const {Store}=require('./project-core.js');

// 1) Kernlogik mit festem Stichtag.
let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
const r=db.seedTestProject('2026-12-14');
assert.match(r.az,/^DWP-R-202612-0100\/1$/);assert.match(r.sr,/^DWP-R-202612-0102\/1$/);assert.equal(r.srDue,'2026-12-12');
const inv=db.list('invoices'),[az,tr,sr]=inv.map(x=>x.data);
assert.deepEqual(inv.map(x=>[x.data.invoiceType,x.data.invoiceDate,x.data.net,x.data.gross]),[['Abschlagsrechnung','2026-12-04',2000,2380],['Teilrechnung','2026-12-08',2000,2380],['Schlussrechnung','2026-12-09',4000,4760]]);
assert.deepEqual(sr.previousInvoices.map(p=>[p.number,p.invoiceDate]),[[az.number,'2026-12-04'],[tr.number,'2026-12-08']]);
// Datumsfolge: Angebot vor Auftrag vor AZ; jede Zahlung nach ihrer Rechnung; Stunden vor TR; Abnahme vor SR.
const offer=db.list('offers')[0],order=db.list('orders')[0];
assert.equal(offer.createdAt.slice(0,10),'2026-12-02');assert.equal(order.confirmation.date,'2026-12-03');
const pays=db.list('payments');assert.deepEqual(pays.map(p=>p.data.date),['2026-12-06','2026-12-10']);
for(const p of pays)assert(p.data.date>db.get(p.data.invoiceId).data.invoiceDate,'Zahlung nach Rechnung');
assert(db.list('times').every(t=>t.data.date<tr.invoiceDate),'Stunden vor Teilrechnung');
assert(db.list('acceptance')[0].data.date<=sr.invoiceDate,'Abnahme vor Schlussrechnung');
// Absichtlich offen: SR überfällig → Zahlungserinnerung möglich; ER-4711 unbezahlt.
const open=db.openItems('2026-12-14');
assert.deepEqual(open.map(i=>[i.number,i.open,i.daysOverdue,i.nextLevel]),[[sr.number,4760,2,'Zahlungserinnerung']]);
assert.deepEqual(db.openPayables().map(p=>[p.invoiceNumber || p.number,p.open]),[['ER-4711',4165]]);
assert.equal(db.data.settings.wage,69.38);
assert.throws(()=>db.seedTestProject('2026-12-14'),/bereits angelegt/);

// 2) Oberfläche: Knopf nur im Modultest (ohne zentrale Anmeldung), legt an und öffnet Ausgangsrechnungen.
function app(remote) {
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test',runScripts:'outside-only'});
  const w=dom.window;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
  if(remote)w.DWPRemote={active:false};
  for(const file of ['app.js','module-fixes.js','project-core.js','material-price-import.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
  return w;
}
const w=app(false),q=s=>w.document.querySelector('#main-content').querySelector(s);
w.DWPWorkspace.open('dashboard');
const button=q('[data-dwp="seed-mustermann"]');assert(button,'Knopf im Modultest sichtbar');
button.click();
assert.equal(w.DWPWorkspace.store.project().data.name,'Flachdachsanierung Mustermann (Testprojekt)');
assert.equal(w.DWPWorkspace.store.list('invoices').length,3);
assert.match(w.document.querySelector('#main-content h1').textContent,/Ausgangsrechnungen/);
const live=app(true);live.DWPWorkspace.open('dashboard');
assert(!live.document.querySelector('#main-content [data-dwp="seed-mustermann"]'),'kein Knopf bei zentraler Anmeldung (Echtdaten)');
console.log('Testprojekt Mustermann: OK');
