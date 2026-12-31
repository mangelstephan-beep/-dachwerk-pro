// Archivprojekte („ARCHIV – …“): nicht in Auswahl/Zählung, nie automatisch geöffnet, aber weiter erreichbar. Projektblock im Ausschreibungsmonitor eingeklappt.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test',runScripts:'outside-only'}),w=dom.window;
w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=()=>{};
for(const file of ['app.js','module-fixes.js','project-core.js','module-verification.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
const main=w.document.querySelector('#main-content'),q=s=>main.querySelector(s),W=w.DWPWorkspace;
w.DWPRemote={active:true,trackModule:async()=>{}};
const customer=W.store.save('customers',{name:'Testkunde'});
const add=name=>W.store.save('projects',{name,customerId:customer.id,phase:'Erfassung'});
const active=add('Laufendes Dach'),building=add('Archivgebäude Bremen'),archived=add('ARCHIV – ABNAHME 21.10.2026 – Testdach D');
const server=JSON.parse(JSON.stringify(W.store.data));server.selectedProject=null;
const user={id:'owner',name:'Owner'},key='dwp-selected-project:owner';
// Gemerktes Archivprojekt (Zustand vom Screenshot) wird nach dem Start nicht wieder geöffnet.
w.localStorage.setItem(key,archived.id);
W.acceptServerState(server,user);
assert.notEqual(W.store.project().id,archived.id,'Gemerktes Archivprojekt öffnet nicht automatisch');
W.open('offers');
assert(!q(`#dwp-project option[value="${archived.id}"]`),'Archiv fehlt in der Auswahl');
assert(q(`#dwp-project option[value="${building.id}"]`),'Projekt mit „Archiv“ im Namen bleibt aktuell');
assert.match(q('.dwp-current-projects summary').textContent,/Aktuelle Projekte \(2\)/);
assert.match(q('.dwp-archived-projects summary').textContent,/Archivierte Projekte \(1\)/);
assert.equal(w.document.querySelector('[data-view="projects"] .nav-count').textContent,'2');
// Suche findet Archivprojekte und klappt das Archiv auf.
const filter=q('#dwp-project-filter');filter.value='21.10';filter.dispatchEvent(new w.Event('input',{bubbles:true}));
assert.equal(q('.dwp-archived-projects').open,true);
// Bewusst geöffnetes Archivprojekt: Warnhinweis, bleibt nach einer Serverantwort gewählt.
q(`[data-dwp="project-select"][data-id="${archived.id}"]`).click();
assert.equal(W.store.project().id,archived.id);
W.acceptServerState(server,user);
assert.equal(W.store.project().id,archived.id,'Bewusste Auswahl springt beim Speichern nicht um');
W.open('tenders');
assert.equal(q('#dwp-project').value,archived.id);
assert.match(q('.dwp-project-context').textContent,/Archiviertes Projekt/);
assert.equal(q('.dwp-project-fold').open,true,'Warnung im Archiv ist sofort sichtbar');
q('#dwp-project').value=active.id;q('#dwp-project').dispatchEvent(new w.Event('change',{bubbles:true}));
W.open('tenders');
assert.equal(q('.dwp-project-fold').open,false,'Projektblock ist eingeklappt');
assert.match(q('.dwp-project-fold > summary').textContent,/Laufendes Dach/);
W.open('offers');
assert(!q('.dwp-project-fold') && q('.dwp-project-bar'),'Andere Module unverändert');
// Nur Archivprojekte vorhanden: nichts wird automatisch gewählt.
const onlyArchive={...server,records:server.records.filter(r=>r.module!=='projects' || r.id===archived.id)};
W.acceptServerState(onlyArchive,{id:'neu',name:'Neu'});
assert.equal(W.store.project(),undefined);
W.open('tenders');
assert.match(q('.dwp-project-fold > summary').textContent,/Kein Projekt gewählt/);
console.log('Archivprojekte: Auswahl, Zählung, Autostart, Suche, Warnhinweis und eingeklappter Projektblock im Ausschreibungsmonitor passed.');
