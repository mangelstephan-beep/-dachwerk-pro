// Modul 33: Normen- und Regelwerksregister – Datenbestand, Anzeige, Filter, Übernahme ins Projekt, Hinweis auf ältere Fassung.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const {Store}=require('./project-core.js');
const reg=require('./normenregister.js');
(async()=>{
  // Datenbestand: eindeutige IDs, bekannte Bereiche, Pflichtfelder, belegte Einträge mit Fundstelle.
  assert(reg.rows.length>=60,'mindestens 60 Einträge');
  assert.equal(new Set(reg.rows.map(r=>r.id)).size,reg.rows.length,'IDs eindeutig');
  assert.match(reg.geprueft,/^\d{4}-\d{2}-\d{2}$/);
  for(const g of reg.gruppen)assert(reg.rows.some(r=>r.gruppe===g),'Bereich ohne Eintrag: '+g);
  for(const r of reg.rows){
    assert(reg.gruppen.includes(r.gruppe),'Bereich '+r.id);
    assert(r.kennung && r.titel && r.status && r.bezug,'Pflichtfelder '+r.id);
    assert(Array.isArray(r.module) && r.module.includes('knowledge'),'Modulbezug '+r.id);
    assert.match(r.geprueft,/^\d{4}-\d{2}-\d{2}$/,'Prüfdatum '+r.id);
    if(r.quelle)assert.match(r.quelle,/^https:\/\//,'https-Fundstelle '+r.id);
    if(r.belegt){assert(r.quelle,'Belegter Eintrag ohne Fundstelle: '+r.id);assert(r.ausgabe,'Belegter Eintrag ohne Ausgabe: '+r.id);}
    // Nur Kurzhinweise, keine Normtextauszüge.
    assert(r.hinweis.length<=260,'Hinweis zu lang '+r.id);
  }
  const by=id=>reg.rows.find(r=>r.id===id);
  assert.equal(by('din-18531').ausgabe,'2025-08');
  assert.equal(by('din-1986-100').ausgabe,'2026-11');
  assert.equal(by('zvdh-flachdachrichtlinie').ausgabe,'2026-01');
  assert.equal(by('atv-din-18338').ausgabe,'2019-09');
  assert(Object.isFrozen(reg.rows) && Object.isFrozen(reg.rows[0]));

  // Oberfläche: Modul 33 mit Projekt, Register, Filter, Übernahme und Warnung bei älterer Fassung.
  let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
  const customer=db.save('customers',{name:'Bauherr Norm'});
  const project=db.save('projects',{name:'Flachdach Normtest',customerId:customer.id,phase:'Erfassung'});
  db.data.selectedProject=project.id;
  db.save('knowledge',{title:'Abdichtung nach DIN 18531',source:'DIN 18531-1',edition:'2017-07',scope:'Dach'});
  db.save('knowledge',{title:'DIN 18531 aktuell',source:'DIN 18531-3',edition:'2025-08',scope:'Dach'});
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test',runScripts:'outside-only'}),w=dom.window;
  w.localStorage.setItem('dwp-project-core-v1',db.backup());w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
  for(const file of ['app.js','module-fixes.js','project-core.js','module-verification.js','document-layout.js','normenregister.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
  const main=w.document.querySelector('#main-content');
  const click=(action,id='')=>{const b=[...main.querySelectorAll(`[data-dwp="${action}"]`)].find(x=>x.dataset.id===id);assert(b,'Schaltfläche '+action+' '+id);b.click();};
  w.DWPWorkspace.open('knowledge');
  assert.equal(main.querySelectorAll('[data-norm-row]').length,reg.rows.length);
  assert(main.textContent.includes('Normen- und Regelwerksregister'));
  assert(main.textContent.includes('keine Normtexte'));
  // Nur der Verweis mit 2017-07 wird gemeldet, der aktuelle nicht.
  assert(main.textContent.includes('1 Projektverweis mit älterer Fassung'),'Warnung ältere Fassung');
  assert(main.textContent.includes('erfasst 2017-07, aktuell DIN 18531-1 bis -5 Ausgabe 2025-08'));
  const filter=main.querySelector('#dwp-norm-filter');filter.value='asbest';filter.dispatchEvent(new w.Event('input',{bubbles:true}));
  const visible=[...main.querySelectorAll('[data-norm-row]:not([hidden])')];
  assert(visible.length>=2 && visible.every(r=>r.dataset.normSearch.includes('asbest')));
  filter.value='';filter.dispatchEvent(new w.Event('input',{bubbles:true}));
  const group=main.querySelector('#dwp-norm-group');group.value='VOB und Vergabe';group.dispatchEvent(new w.Event('change',{bubbles:true}));
  const vob=[...main.querySelectorAll('[data-norm-row]:not([hidden])')];
  assert.equal(vob.length,reg.rows.filter(r=>r.gruppe==='VOB und Vergabe').length);
  assert(main.querySelector('#dwp-norm-feedback').textContent.includes(`${vob.length} von ${reg.rows.length}`));
  // Übernahme ins Projekt belegt das Formular vor, gespeichert wird erst durch den Nutzer.
  const before=w.DWPWorkspace.store.list('knowledge').length;
  click('norm-project','din-1986-100');
  const form=main.querySelector('#dwp-record');
  assert.equal(form.elements.module.value,'knowledge');
  assert(form.elements.title.value.startsWith('DIN 1986-100 – Entwässerungsanlagen'));
  assert.equal(form.elements.edition.value,'2026-11');
  assert(form.elements.source.value.includes('https://www.dinmedia.de/'));
  assert.equal(form.elements.scope.value,'Abdichtung und Flachdach');
  assert.equal(w.DWPWorkspace.store.list('knowledge').length,before,'nicht automatisch gespeichert');
  // Unbestätigte Ausgabe wird als solche vorbelegt.
  w.DWPWorkspace.open('knowledge');click('norm-project','din-18234');
  assert.equal(main.querySelector('#dwp-record').elements.edition.value,'Ausgabe prüfen');
  console.log(`Normenregister geprüft: ${reg.rows.length} Einträge, ${reg.rows.filter(r=>r.belegt).length} belegt, Filter, Übernahme und Fassungswarnung.`);
})().catch(error=>{console.error(error);process.exit(1);});
