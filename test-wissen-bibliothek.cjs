// Modul 33 · Regelwerksbibliothek: Merkblatt ohne Projekt lesbar, PDF ausgeliefert,
// „Ins Projekt übernehmen“ legt genau einen Eintrag im Wissensregister an.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {JSDOM}=require(process.env.DWP_TEST_JSDOM || 'jsdom');
const lib=require('./wissen-bibliothek.js');
assert(lib.entries.length>0,'Bibliothek enthält Merkblätter');
for(const e of lib.entries){
  for(const k of ['id','title','source','edition','scope','conclusion','pdf'])assert(e[k],'Pflichtangabe '+k+' fehlt bei '+e.id);
  assert.match(e.pdf,/^\/assets\/wissen\/[\w.-]+\.pdf$/);
  const file='.'+e.pdf;assert(fs.existsSync(file),'PDF fehlt: '+file);
  assert.equal(fs.readFileSync(file).subarray(0,5).toString(),'%PDF-','gültige PDF-Datei');
}
assert.equal(new Set(lib.entries.map(e=>e.id)).size,lib.entries.length,'eindeutige IDs');
assert(fs.readFileSync('index.html','utf8').includes('<script src="/wissen-bibliothek.js"></script>'),'Bibliothek wird geladen');

const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test/?start=app',runScripts:'outside-only'});
const w=dom.window;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
for(const file of ['app.js','module-fixes.js','project-core.js','material-price-import.js','wissen-bibliothek.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
const main=()=>w.document.querySelector('#main-content'),q=s=>main().querySelector(s),db=()=>w.DWPWorkspace.store;

// Ohne Projekt: Merkblatt lesbar, keine Übernahme möglich.
w.DWPWorkspace.open('knowledge');
assert(main().textContent.includes('Regelwerksbibliothek'),'Bibliothek ohne Projekt sichtbar');
assert(q('a[href="/assets/wissen/DWP_Merkblatt_DIN_1986-100_2026-11.pdf"]'),'PDF-Link vorhanden');
assert(!q('[data-dwp="knowledge-adopt"]'),'ohne Projekt keine Übernahme');

// Mit Projekt: einmal übernehmen, danach als „Im Projekt“ markiert.
const c=db().save('customers',{name:'Kunde'});
const p=db().save('projects',{name:'Flachdach Lesum',customerId:c.id,phase:'Erfassung'});
db().selectProject?.(p.id);if(db().data.selectedProject!==p.id)db().data.selectedProject=p.id;
w.DWPWorkspace.open('knowledge');
q('[data-dwp="knowledge-adopt"][data-id="din-1986-100-2026-11"]').click();
const rows=db().list('knowledge');
assert.equal(rows.length,1,'ein Eintrag im Wissensregister');
assert.equal(rows[0].data.title,lib.find('din-1986-100-2026-11').title);
assert.match(rows[0].data.edition,/2026-11/);
assert(rows[0].data.notes.includes('/assets/wissen/'),'Bemerkung verweist auf das Merkblatt');
w.DWPWorkspace.open('knowledge');
assert(!q('[data-dwp="knowledge-adopt"]'),'keine doppelte Übernahme');
assert(main().textContent.includes('Im Projekt'));
console.log('Regelwerksbibliothek Modul 33: ok');
