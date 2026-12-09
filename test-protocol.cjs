// Änderungsprotokoll: Zeilen mit Benutzer, vorher → nachher, Projektbezug und Direktlink; Excel-CSV mit
// anklickbarem Link und Schutz gegen Formeln; Logbuch-Oberfläche mit Filtern, Export und Projekt-Direktlink (jsdom).
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const {JSDOM}=require(process.env.DWP_TEST_JSDOM || 'jsdom');
const core=require('./project-core.js');
const tick=()=>new Promise(r=>setTimeout(r,0));

// 1) Kernlogik
{
  let raw=null;const s=new core.Store({getItem:()=>raw,setItem:(_k,v)=>{raw=v;}});
  const customer=s.save('customers',{name:'=HYPERLINK("http://boese.example")'});
  const project=s.save('projects',{name:'Altona WE 5026',customerId:customer.id,phase:'Erfassung'});
  s.save('customers',{name:'Hausservice Wanke',phone:'040 123'},{id:customer.id});
  const other=s.save('projects',{name:'Tittmoning',customerId:customer.id,phase:'Erfassung'});
  s.select(project.id);
  s.save('lv',{number:'01.01.0010',text:'Dampfsperre',qty:100,unit:'m²'});
  s.save('personnel',{name:'Max Muster',number:'P1',employment:'Arbeiter',wage:42});
  const p=s.data.records.find(r=>r.module==='personnel');s.save('personnel',{name:'Max Muster',number:'P1',employment:'Arbeiter',wage:45},{id:p.id});
  // Server ergänzt Benutzer; Protokoll übernimmt den Namen.
  s.data.audit.forEach(e=>{e.actorName='Stephan Mangel';});

  const rows=core.protocolRows(s.data,{base:'https://www.dachwerkpro.de'});
  assert(!rows.some(r=>r.action==='Projekt ausgewählt'),'Projektauswahl ist keine Änderung');
  assert(!rows.some(r=>r.action==='Werte'),'vorher/nachher wird mit der Aktion zu einer Zeile zusammengefasst');
  assert.deepEqual(rows.map(r=>r.action),['Angelegt','Angelegt','Geändert','Angelegt','Angelegt','Angelegt','Geändert']);
  const changed=rows[2];
  assert.equal(changed.actor,'Stephan Mangel');assert.equal(changed.moduleName,'Kunden und Kontakte');
  assert.equal(changed.projectId,'','Kunden sind global und gehören zu keinem Projekt');
  assert.match(changed.changes,/Firma \/ Name: =HYPERLINK\("http:\/\/boese\.example"\) → Hausservice Wanke/);
  assert.match(changed.changes,/Telefon: leer → 040 123/);
  assert.equal(rows[1].link,'https://www.dachwerkpro.de/?start=app&module=projects&project='+project.id);
  const lv=rows.find(r=>r.module==='lv');
  assert.equal(lv.projectName,'Altona WE 5026');assert.equal(lv.record,'01.01.0010');assert.equal(lv.changes,'Neu angelegt');
  assert.equal(lv.link,'https://www.dachwerkpro.de/?start=app&module=lv&project='+project.id);
  // Filter: Projekt, Bereich, Benutzer, Zeitraum.
  assert.deepEqual(core.protocolRows(s.data,{projectId:project.id}).map(r=>r.module),['projects','lv']);
  assert.deepEqual(core.protocolRows(s.data,{projectId:other.id}).map(r=>r.record),['Tittmoning']);
  assert.equal(core.protocolRows(s.data,{module:'customers'}).length,2);
  assert.equal(core.protocolRows(s.data,{actor:'Jemand anders'}).length,0);
  assert.equal(core.protocolRows(s.data,{from:'2099-01-01'}).length,0);
  assert.equal(core.protocolRows(s.data,{to:'2000-01-01'}).length,0);
  // Personal: in der Dropbox-Ablage ohne Inhalte.
  const personnel=core.protocolRows(s.data,{module:'personnel',redactModules:['personnel']});
  assert.equal(personnel[1].changes,'Werte geändert (Inhalt geschützt)');
  assert.match(core.protocolRows(s.data,{module:'personnel'})[1].changes,/42 → 45/);
  // Fremde Basisadresse wird nicht in Links übernommen.
  assert.match(core.protocolRows(s.data,{base:'javascript:alert(1)'})[0].link,/^https:\/\/www\.dachwerkpro\.de\//);

  const csv=core.protocolCsv(rows),lines=csv.split('\r\n').filter(Boolean);
  assert(csv.startsWith('﻿"Datum";"Uhrzeit";"Benutzer";"Aktion";"Bereich";"Projekt";"Vorgang";"Änderungen";"Link"'));
  assert.equal(lines.length,rows.length+1);
  assert.match(lines[1],/^"\d{2}\.\d{2}\.\d{4}";"\d{2}:\d{2}:\d{2}";"Stephan Mangel";"Angelegt";"Kunden und Kontakte";"";"'=HYPERLINK\(""http:\/\/boese\.example""\)";"Neu angelegt";"=HYPERLINK\(""https:\/\/www\.dachwerkpro\.de\/\?start=app&module=customers""\)"$/,'Freitext entschärft, nur der eigene Link ist eine Formel');
  assert.equal((csv.match(/;"=HYPERLINK/g) || []).length,rows.length,'jede Zeile hat genau einen anklickbaren Link');
  // Lange Änderungslisten werden gekürzt.
  const many={};for(let i=0;i<20;i++)many['f'+i]=i;
  const long=core.protocolRows({records:[],audit:[{id:'w',action:'Werte',module:'materials',recordId:'m',at:'2026-12-01T10:00:00Z',before:{data:{}},after:{data:many}},{id:'a',action:'Geändert',module:'materials',recordId:'m',at:'2026-12-01T10:00:00Z'}]});
  assert.match(long[0].changes,/… und 8 weitere$/);
  assert.equal(long[0].day,'2026-12-01');assert.equal(long[0].time,'11:00:00','Uhrzeit in deutscher Zeit');
}

// 2) Oberfläche Logbuch
function boot(url='https://dachwerk.test/?start=app',stored=null) {
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url,runScripts:'outside-only'});
  const w=dom.window;if(stored)w.localStorage.setItem('dwp-project-core-v1',stored);w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
  for(const f of ['app.js','password-reset.js','module-fixes.js','project-core.js','material-price-import.js','project-workflows.js'])vm.runInContext(fs.readFileSync(f,'utf8'),dom.getInternalVMContext(),{filename:f});
  return w;
}
(async()=>{
  const w=boot(),q=s=>w.document.querySelector('#main-content').querySelector(s),db=()=>w.DWPWorkspace.store;
  const downloads=[];w.URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:x';};w.URL.revokeObjectURL=()=>{};
  const names=[];w.HTMLAnchorElement.prototype.click=function(){names.push(this.download);};
  const c=db().save('customers',{name:'Hausservice Wanke'});
  const a=db().save('projects',{name:'Altona',customerId:c.id,phase:'Erfassung'});
  db().save('lv',{number:'01.01.0010',text:'Dampfsperre',qty:100,unit:'m²'});
  const b=db().save('projects',{name:'Fuhlendorfweg',customerId:c.id,phase:'Erfassung'});
  db().save('lv',{number:'02.01.0010',text:'Rinne',qty:12,unit:'m'});
  db().save('customers',{name:'Hausservice Wanke GmbH'},{id:c.id});
  w.DWPWorkspace.open('audit');await tick();
  assert.equal(q('h1').textContent,'Änderungsprotokoll');
  assert(w.location.search.includes('module=audit'),'Direktlink zum Protokoll');
  const form=q('#dwp-audit-filter');assert(form,'Filterformular');
  assert(form.elements.onlyProject.checked,'standardmäßig nur aktuelles Projekt');
  let text=q('table').textContent;
  assert(text.includes('Fuhlendorfweg') && !text.includes('Altona'),text);
  // Neueste zuerst, mit Öffnen-Link ins Projekt.
  const first=q('tbody tr');assert(first.textContent.includes('02.01.0010'),first.textContent);
  assert.equal(first.querySelector('a').getAttribute('href'),'https://dachwerk.test/?start=app&module=lv&project='+b.id);
  // Alle Projekte, nur Kunden.
  form.elements.onlyProject.checked=false;form.elements.module.value='customers';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await tick();
  text=q('table').textContent;
  assert(text.includes('Firma / Name: Hausservice Wanke → Hausservice Wanke GmbH'),text);
  assert.equal(q('tbody').querySelectorAll('tr').length,2);
  assert.equal(q('#dwp-audit-filter').elements.module.value,'customers','Filter bleibt sichtbar gesetzt');
  // Export: alle gefilterten Zeilen als CSV mit Links.
  q('[data-dwp="audit-csv"]').click();await tick();
  assert.match(names.at(-1),/^DachWerkPro_Protokoll_Beginn_bis_\d{4}-\d{2}-\d{2}\.csv$/);
  const exported=await downloads.at(-1).text();
  assert.equal(exported.split('\r\n').filter(Boolean).length,3);assert(exported.includes('=HYPERLINK(""https://dachwerk.test/?start=app&module=customers"")'));
  q('[data-dwp="audit-reset"]').click();await tick();
  assert.equal(q('tbody').querySelectorAll('tr').length,6,'alle Einträge');
  const stored=w.localStorage.getItem('dwp-project-core-v1');
  assert.equal(db().data.selectedProject,b.id);
  w.close();

  // Direktlink aus dem Protokoll: öffnet den Bereich im verlinkten Projekt, nicht im zuletzt gewählten.
  const w2=boot('https://dachwerk.test/?start=app&module=lv&project='+a.id,stored);
  w2.DWPWorkspace.start();await tick();
  assert.equal(w2.DWPWorkspace.store.data.selectedProject,a.id);
  const lvText=w2.document.querySelector('#main-content').textContent;
  assert(lvText.includes('01.01.0010') && !lvText.includes('02.01.0010'),'LV des verlinkten Projekts');
  w2.close();
  // Ungültige Projekt-ID ändert nichts.
  const w3=boot('https://dachwerk.test/?start=app&module=lv&project=gibt-es-nicht',stored);
  w3.DWPWorkspace.start();await tick();
  assert.equal(w3.DWPWorkspace.store.data.selectedProject,b.id);
  w3.close();
  console.log('protocol ok');
})().catch(e=>{console.error(e);process.exit(1);});
