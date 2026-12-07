// Modul 33 · DWP-Merkblätter im Normenregister: PDF ausgeliefert, Register ohne Projekt lesbar,
// „Ins Projekt“ übernimmt den Merkblatt-Verweis in die Bemerkung des Wissensregisters.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {JSDOM}=require(process.env.DWP_TEST_JSDOM || 'jsdom');
const reg=require('./normenregister.js');
const withSheet=reg.rows.filter(r=>r.merkblatt);
assert(withSheet.length>0,'mindestens ein Merkblatt hinterlegt');
for(const r of withSheet){
  assert.match(r.merkblatt,/^\/assets\/wissen\/[\w.-]+\.pdf$/,'Merkblattpfad '+r.id);
  const file='.'+r.merkblatt;assert(fs.existsSync(file),'PDF fehlt: '+file);
  assert.equal(fs.readFileSync(file).subarray(0,5).toString(),'%PDF-','gültige PDF-Datei '+r.id);
}
const din=reg.rows.find(r=>r.id==='din-1986-100');
assert.equal(din.merkblatt,'/assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf');

const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test/?start=app',runScripts:'outside-only'});
const w=dom.window;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
for(const file of ['app.js','module-fixes.js','project-core.js','document-layout.js','normenregister.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
const main=()=>w.document.querySelector('#main-content'),q=s=>main().querySelector(s),db=()=>w.DWPWorkspace.store;
const link='a.dwp-norm-merkblatt[href="/assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf"]';

// Ohne Projekt: Register mit Merkblatt-Link sichtbar, Suche findet „Merkblatt“.
w.DWPWorkspace.open('knowledge');
assert(main().textContent.includes('Normen- und Regelwerksregister'),'Register ohne Projekt sichtbar');
assert(q(link),'Merkblatt-Link ohne Projekt');
const filter=q('#dwp-norm-filter');filter.value='merkblatt pdf';filter.dispatchEvent(new w.Event('input',{bubbles:true}));
const visible=[...main().querySelectorAll('[data-norm-row]')].filter(r=>!r.hidden);
assert.equal(visible.length,withSheet.length,'Suche nach Merkblatt');
assert(visible.some(r=>r.querySelector(link)));

// Mit Projekt: „Ins Projekt“ belegt das Formular vor; Bemerkung enthält den Merkblattpfad.
const c=db().save('customers',{name:'Kunde'});
const p=db().save('projects',{name:'Flachdach Lesum',customerId:c.id,phase:'Erfassung'});
db().data.selectedProject=p.id;
w.DWPWorkspace.open('knowledge');
[...main().querySelectorAll('[data-dwp="norm-project"]')].find(b=>b.dataset.id==='din-1986-100').click();
const form=q('#dwp-record');
assert.match(form.elements.title.value,/^DIN 1986-100/);
assert.equal(form.elements.edition.value,'2026-11');
assert(form.elements.notes.value.includes('DWP-Merkblatt: /assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf'),'Merkblatt in Bemerkung');
console.log('Modul 33 DWP-Merkblatt im Normenregister: ok');
