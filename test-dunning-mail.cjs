// Mahnversand per E-Mail (Modul 29): Rechte, Bestandsstand, Versand, Versandvermerk. Nur erfundene Testdaten.
const assert=require('node:assert/strict');
const {Store,berlinDay,addDays}=require('./project-core.js');
const {execute,memoryRepository}=require('./lib/project-service.cjs');
const {sendDunningMail,dunningMail}=require('./lib/dunning-mail.cjs');
const {createHandler}=require('./api/projects.js');
const ok={status:'Freigegeben',owner:'Stephan'},date='2026-10-01',today=berlinDay();
let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
db.settings({company:'Musterdach',proprietor:'Max Muster',address:'Musterweg 1 · 12345 Musterstadt',iban:'DE02120300000000202051',email:'info@example.org'});
const cu=db.save('customers',{name:'Hausverwaltung Nord',customerType:'Gewerbekunde',email:'buchhaltung@example.org'});
const project=db.save('projects',{name:'Flachdach',customerId:cu.id,phase:'Erfassung'});db.advancePhase('Kalkulation');
const lv=db.save('lv',{number:'01',text:'Abdichtung',qty:100,unit:'m²',material:10},ok);
const offer=db.issue('offers');const order=db.save('orders',{title:'Auftrag',offerId:offer.id,date},ok);
db.advancePhase('Beauftragt');db.advancePhase('Ausführung');
db.save('measurements',{title:'Dach',positionId:lv.id,length:10,width:10,factor:1,date},ok);db.advancePhase('Abnahme');
const ac=db.save('acceptance',{title:'Abnahme',date,participants:'AG und AN',result:'Abgenommen'},ok);db.sign(ac.id,{signer:'AG',strokes:[[[0.1,0.1],[0.2,0.3]]]});
const inv=db.issue('invoices',{orderId:order.id});Object.assign(db.get(inv.id).data,{invoiceDate:addDays(today,-40),dueDate:addDays(today,-26)});
db.dunInvoice(inv.id,{date:addDays(today,-20)});
const m=db.dunInvoice(inv.id,{date:addDays(today,-5),fee:'5'});
assert.throws(()=>db.markDunningSent(inv.id,m.id,{to:'kein-mail'}),/ungültig/);

(async()=>{
  const state=JSON.parse(JSON.stringify(db.data));state.selectedProject=null;
  const repo=memoryRepository();await repo.compareAndSwap('t1',0,state,{hash:'h0'});
  const revision=(await repo.read('t1')).state.revision;
  const admin={id:'u1',name:'Stephan',role:'admin',tenantId:'t1'},editor={...admin,id:'u2',role:'editor'},viewer={...admin,id:'u3',role:'viewer'};
  const sent=[],sendMail=async msg=>{sent.push(msg);return true;};
  const body=(to='buchhaltung@example.org',rev=revision)=>({method:'sendDunningMail',args:[inv.id,m.id,{to}],revision:rev});
  // Inhalt des Schreibens
  const mail=dunningMail(state,inv.id,m.id);
  assert.equal(mail.subject,`1. Mahnung ${m.number} zu Rechnung ${inv.data.number}`);
  assert.match(mail.text,/Mahngebühr: 5,00/);assert.match(mail.text,/IBAN DE02120300000000202051/);assert.match(mail.text,/Musterdach\nMax Muster\nMusterweg 1\n12345 Musterstadt/);
  assert.match(mail.html,/<strong>Gesamtbetrag, zahlbar bis/);assert(!/<script/i.test(mail.html));
  // Rechte und Prüfungen vor dem Versand
  await assert.rejects(sendDunningMail(repo,viewer,body(),{sendMail}),e=>e.status===403);
  await assert.rejects(sendDunningMail(repo,editor,body(),{sendMail}),/Freigabeberechtigung/);
  await assert.rejects(sendDunningMail(repo,admin,body('x@y.de',revision-1),{sendMail}),e=>e.status===409);
  await assert.rejects(sendDunningMail(repo,admin,body('keine adresse'),{sendMail}),e=>e.status===422);
  await assert.rejects(sendDunningMail(repo,admin,{...body(),args:[inv.id,'falsch',{to:'a@b.de'}]},{sendMail}),e=>e.status===404);
  await assert.rejects(sendDunningMail(repo,admin,body(),{sendMail:async()=>{throw Error('DWP E-Mail-Versand: Anmeldung am Postfach fehlgeschlagen (Adresse/Passwort prüfen).');}}),e=>e.status===502 && /Postfach/.test(e.message));
  assert.equal(sent.length,0);
  // Versandvermerk kann nicht direkt vom Browser gesetzt werden
  await assert.rejects(execute(repo,admin,{method:'markDunningSent',args:[inv.id,m.id,{to:'a@b.de'}],projectId:project.id,revision}),e=>e.status===403);
  // Erfolgreicher Versand über den API-Handler
  const handler=createHandler({sessionFromRequest:async()=>admin,repository:()=>repo,sendDunningMail:(r,a,b)=>sendDunningMail(r,a,b,{sendMail})});
  let status,json;const res={setHeader(){return res;},status(s){status=s;return res;},json(j){json=j;return res;},end(){return res;}};
  await handler({method:'POST',headers:{origin:'https://www.dachwerkpro.de',host:'www.dachwerkpro.de','content-type':'application/json'},body:body()},res);
  assert.equal(status,200,JSON.stringify(json));
  assert.equal(sent.length,1);assert.equal(sent[0].to,'buchhaltung@example.org');
  const stored=(await repo.read('t1')).state.records.find(r=>r.id===inv.id).dunnings[1];
  assert.equal(stored.sent.length,1);assert.equal(stored.sent[0].to,'buchhaltung@example.org');assert.equal(stored.sent[0].owner,'Stephan');
  assert.equal(json.state.records.find(r=>r.id===inv.id).dunnings[1].sent[0].to,'buchhaltung@example.org');
  const audit=(await repo.read('t1')).state.audit.at(-1);assert.match(audit.action || JSON.stringify(audit),/per E-Mail gesendet/);
  // Sicherung mit Versandvermerk bleibt gültig
  const after=(await repo.read('t1')).state;assert.doesNotThrow(()=>new Store({getItem:()=>JSON.stringify(after),setItem:()=>{}}));
  console.log('Mahnversand per E-Mail: Rechte, Bestandsstand, Versandfehler, Versand und Versandvermerk bestanden.');
})().catch(e=>{console.error(e);process.exit(1);});
