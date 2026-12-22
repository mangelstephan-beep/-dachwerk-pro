// Vorauswahl: Archiv-/Testprojekte öffnen nie von selbst; Suchlinks (…&suche=) öffnen nur einen eindeutigen Treffer.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const files=['app.js','module-fixes.js','project-core.js','module-verification.js','project-workflows.js'];
function boot(query='',session={},local={}){
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test/?start=app&module=documents'+query,runScripts:'outside-only'}),w=dom.window;
  w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=()=>{};
  Object.entries(session).forEach(([k,v])=>w.sessionStorage.setItem(k,v));Object.entries(local).forEach(([k,v])=>w.localStorage.setItem(k,v));
  for(const file of files)vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
  w.DWPRemote={active:true,trackModule:async()=>{}};
  return w;
}
const p=(id,name,customerId,day)=>({id,module:'projects',projectId:null,status:'Entwurf',createdAt:`2026-12-${day}T08:00:00.000Z`,updatedAt:`2026-12-${day}T08:00:00.000Z`,data:{name,customerId,phase:'Erfassung'}});
const c=(id,name)=>({id,module:'customers',projectId:null,status:'Entwurf',createdAt:'2026-10-01T08:00:00.000Z',data:{name}});
const ARCHIV='ARCHIV – ABNAHME 21.10.2026 – Testdach D';
const records=[c('k1','ABNAHME 19.10.2026 – Testkunde'),c('k2','Hausservice Wanke'),c('k3','Jantz'),
  p('real','Dachfenster Am Dobben','k3','10'),p('zink','Zink-Sonderteile','k2','05'),p('gauben','Gauben','k2','04'),p('arch','ARCHIV Wanke alt','k2','20'),p('test',ARCHIV,'k1','22')];
const base={schema:1,revision:0,selectedProject:null,settings:{wage:55,agk:0,profit:10,tax:19,company:'DachWerk Pro',address:''},records,audit:[]};
const user={id:'sm',name:'SM'},key='dwp-selected-project:sm';
const load=(w,data=base)=>{w.DWPWorkspace.acceptServerState(JSON.parse(JSON.stringify(data)),user);w.DWPWorkspace.start();return w.DWPWorkspace.store.data.selectedProject;};
const q=(w,s)=>w.document.querySelector('#main-content').querySelector(s);
let w=boot();
assert.equal(load(w),'real','Das zuletzt bearbeitete echte Projekt öffnet, nicht das jüngere Archivprojekt');
w=boot('',{[key]:'test'},{[key]:'test'});
assert.equal(load(w),'real','Ein früher automatisch gemerktes Archivprojekt wird nicht wieder geöffnet');
q(w,'#dwp-project').value='test';q(w,'#dwp-project').dispatchEvent(new w.Event('change',{bubbles:true}));
assert.equal(w.DWPWorkspace.store.data.selectedProject,'test','Von Hand bleibt ein Archivprojekt wählbar');
assert.equal(load(w),'test','Speichern wechselt das bewusst gewählte Projekt nicht');
w=boot('',{[key]:'test',[key+':bewusst']:'test'});
assert.equal(load(w),'test','Neu laden im selben Fenster behält die bewusste Wahl');
w=boot('&project=test');assert.equal(load(w),'test','Ein Direktlink öffnet auch ein Archivprojekt');
w=boot('',{},{[key]:'zink'});assert.equal(load(w),'zink','Echte gemerkte Projekte bleiben');
w=boot('&suche=Wanke%20zink',{},{[key]:'real'});
assert.equal(load(w),'zink','Eindeutiger Suchlink öffnet das Projekt, auch über den Kundennamen');
assert(!new URL(q(w,'[data-dwp="direct-link"]').href).searchParams.has('suche'));
w=boot('&suche=wanke',{},{[key]:'real'});
assert.equal(load(w),null,'Mehrere Treffer: nichts wird ersatzweise geöffnet');
assert(q(w,'.dwp-current-projects').open);assert.equal(q(w,'#dwp-project-filter').value,'wanke');
assert.deepEqual([...w.document.querySelectorAll('[data-project-gesture]:not([hidden])')].map(r=>r.dataset.projectGesture).sort(),['arch','gauben','zink']);
assert.match(q(w,'.dwp-project-context').textContent,/Gesucht: „wanke“/);
assert.equal(load(w),null,'Nach erneutem Laden bleibt die Auswahl offen');
q(w,'[data-dwp="project-select"][data-id="gauben"]').click();
assert.equal(w.DWPWorkspace.store.data.selectedProject,'gauben');
assert.equal(load(w),'gauben');
w=boot('&suche=gibtesnicht');assert.equal(load(w),null);assert.match(q(w,'#dwp-project-filter-feedback').textContent,/^0 von 5/);
w=boot('&suche='+encodeURIComponent('"><img src=x>'));load(w);assert(!q(w,'img[src="x"]'),'Suchtext wird maskiert');
w=boot();assert.equal(load(w,{...base,records:records.filter(r=>r.module!=='projects' || r.id==='test')}),'test','Gibt es nur Testprojekte, bleibt das bisherige Verhalten');
console.log('Vorauswahl: Archiv/Test ausgeschlossen, bewusste Wahl erhalten, Suchlinks sicher – bestanden.');
