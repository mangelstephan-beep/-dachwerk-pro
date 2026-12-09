// Modul 09: Kalkulationslohn (Lohn × Faktor) und Referenzpreise V9 als Prüfbausteine.
const assert=require('node:assert/strict');
const {Store}=require('./project-core.js');
const {execute,memoryRepository}=require('./lib/project-service.cjs');
const v8=require('./preisliste-v8.js');
const v9=require('./preisliste-v9.js');
(async()=>{
  // Datenbestand V9: 21 eindeutige Positionen, Referenz-EP nur bei Ref. A, Quelle je Zeile offen.
  assert.equal(v9.rows.length,21);
  assert.equal(new Set(v9.rows.map(r=>r.number)).size,21);
  assert(v9.rows.every(r=>/^V9-\d{3}$/.test(r.number) && r.title && r.text && r.unit && r.source));
  assert.equal(v9.rows.filter(r=>r.refEp!==null).length,12);
  assert(v9.rows.slice(0,12).every(r=>/Ref\. A/.test(r.source) && /früherer Arbeitgeber/.test(r.source)));
  assert(v9.rows.slice(12).every(r=>r.refEp===null && /Sockelabdichtung/.test(r.source)));
  assert.match(v9.rows.find(r=>r.number==='V9-019').text,/silikonhaltige Produkte/);
  assert.equal(v9.wage,Math.round(v9.wageBase*v9.wageFactor*100)/100);
  assert.equal(v9.wage,69.38);

  const repo=memoryRepository(),admin={id:'stephan',name:'Stephan Mangel',role:'admin',tenantId:'v9'};
  let state=(await repo.read(admin.tenantId)).state;
  const run=async(actor,method,args)=>{const out=await execute(repo,actor,{method,args,revision:state.revision,projectId:null});state=out.state;return out;};
  const model=()=>{let raw=JSON.stringify(state);return new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});};

  // Kalkulationslohn getrennt: 37,50 € × 1,85 = 69,38 €/h; deutsche Dezimalschreibweise erlaubt.
  await run(admin,'settings',[{wageBase:'37,50',wageFactor:'1,85',agk:0,profit:10}]);
  let s=model().data.settings;
  assert.equal(s.wageBase,37.5);assert.equal(s.wageFactor,1.85);assert.equal(s.wage,69.38);
  // Formular sendet Stundenkostensatz mit: Lohn × Faktor hat Vorrang.
  await run(admin,'settings',[{wage:'50',wageBase:'37,50',wageFactor:'1,85',agk:'0',profit:'10',tax:'19'}]);
  assert.equal(model().data.settings.wage,69.38);
  // Ungültiger Faktor oder fehlender Lohn wird abgelehnt, Bestand bleibt.
  await assert.rejects(run(admin,'settings',[{wageBase:'37,50',wageFactor:'0,5'}]),/Kalkulationsfaktor/);
  await assert.rejects(run(admin,'settings',[{wageBase:'',wageFactor:'1,85'}]),/Kalkulationsfaktor/);
  assert.equal(model().data.settings.wage,69.38);
  // Direkte Eingabe nach Leeren beider Felder; abweichender Satz ohne Lohn/Faktor entfernt die Aufteilung.
  await run(admin,'settings',[{wage:'60',wageBase:'',wageFactor:''}]);
  s=model().data.settings;assert.equal(s.wage,60);assert.equal(s.wageBase,undefined);assert.equal(s.wageFactor,undefined);
  await run(admin,'settings',[{wageBase:37.5,wageFactor:1.85}]);
  await run(admin,'settings',[{wage:65,agk:0}]);
  s=model().data.settings;assert.equal(s.wage,65);assert.equal(s.wageBase,undefined);
  // Unveränderter Satz behält die Aufteilung.
  await run(admin,'settings',[{wageBase:37.5,wageFactor:1.85}]);
  await run(admin,'settings',[{wage:69.38,agk:0,profit:10,tax:19}]);
  assert.equal(model().data.settings.wageBase,37.5);

  // Katalog-EP mit neuer Basis: (Minuten / 60 × 69,38 + Material + Zusatz) × 1,1.
  const v8rows=v8.rows.map(({ep,...row})=>row);
  await run(admin,'importServices',[v8rows,{source:v8.source,note:v8.note}]);
  let db=model();
  const pye=db.list('services').find(r=>r.data.number==='0020.0010');
  assert.equal(db.serviceEp(pye).ep,Math.round((8/60*69.38+10.5)*1.1*100)/100);

  // V9: nur Freigabeberechtigte, Status Prüfung, Referenz-EP und Quelle je Zeile erhalten, ohne Zeitwert/Material.
  await assert.rejects(run({...admin,id:'k',name:'Kolonne',role:'editor'},'importServices',[v9.rows,{source:v9.source,status:'Prüfung'}]),/Freigabeberechtigung/);
  await run(admin,'importServices',[v9.rows,{source:v9.source,note:v9.note,status:'Prüfung'}]);
  db=model();
  const list=db.list('services').filter(r=>/^V9-/.test(r.data.number));
  assert.equal(list.length,21);
  assert(list.every(r=>r.status==='Prüfung' && r.owner==='Stephan Mangel' && r.data.minutes===0 && r.data.material===0));
  const fpo=list.find(r=>r.data.number==='V9-001');
  assert.equal(fpo.data.refEp,112.81);assert.match(fpo.data.source,/Ref\. A/);assert.equal(db.serviceEp(fpo).ep,0);
  const sockel=list.find(r=>r.data.number==='V9-013');
  assert(!sockel.data.refEp);assert.match(sockel.data.source,/Sockelabdichtung/);
  // V8 bleibt freigegeben und unverändert.
  assert.equal(db.list('services').filter(r=>!/^V9-/.test(r.data.number) && r.status==='Freigegeben').length,93);
  // Erneutes Einspielen überschreibt keine bearbeiteten V9-Werte.
  const edited=db.save('services',{...fpo.data,minutes:9,material:48.5,source:'Eigener bestätigter Wert'},{id:fpo.id,status:'Freigegeben',owner:'Stephan Mangel'});
  assert.deepEqual(db.importServices(v9.rows,{source:v9.source,status:'Prüfung'}),{created:0,updated:0,skipped:21,total:21});
  assert.deepEqual(db.get(fpo.id),edited);
  console.log('Modul 09: Kalkulationslohn 37,50 € × 1,85 = 69,38 €/h und Referenzpreise V9 (Prüfung, Quelle offen) geprüft');
})().catch(e=>{console.error(e);process.exit(1);});
