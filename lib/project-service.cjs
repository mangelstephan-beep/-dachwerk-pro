const {Store,empty}=require('../project-core.js');
const {createHash}=require('node:crypto');
const METHODS=new Set(['reviseOffer','save','settings','letterhead','applyOperatingCosts','issue','stornoInvoice','dunInvoice','payIncoming','quote','useQuote','withdrawQuote','schedule','cancelSchedule','respondSchedule','setUserAccess','sign','attach','createPurchase','importPositions','convertImportFinding','importMaterials','importServices','restore','advancePhase','reopenProject','deleteProject','markDunningSent']);
const APPROVERS=new Set(['admin','manager']);
const PERSONNEL=new Set(['admin','hr']);
function permission(actor, command) {
  if(!actor?.id || !/^[a-zA-Z0-9_-]{1,100}$/.test(actor.tenantId || ''))throw Object.assign(Error('Mandantenzuordnung fehlt.'),{status:403});
  if(!METHODS.has(command.method) || !Array.isArray(command.args))throw Object.assign(Error('Vorgang ungültig.'),{status:400});
  // Every signed-in user may answer their own assignment; ownership is checked against the stored personnel link in execute().
  if(command.method==='respondSchedule')return;
  if(actor.role==='viewer' || !['admin','manager','editor','hr'].includes(actor.role))throw Object.assign(Error('Für Änderungen fehlt die Berechtigung.'),{status:403});
  const module=command.method==='save'?command.args[0]:null;
  if((module==='personnel' || ['schedule','cancelSchedule'].includes(command.method)) && !PERSONNEL.has(actor.role) && !(actor.role==='manager' && ['schedule','cancelSchedule'].includes(command.method)))throw Object.assign(Error('Personalberechtigung erforderlich.'),{status:403});
  if(actor.role==='hr' && module!=='personnel' && !['schedule','cancelSchedule'].includes(command.method))throw Object.assign(Error('Berechtigung nur für Personal.'),{status:403});
  if(['restore','settings','letterhead','applyOperatingCosts','deleteProject','setUserAccess'].includes(command.method) && actor.role!=='admin')throw Object.assign(Error('Administratorberechtigung erforderlich.'),{status:403});
  if((['issue','stornoInvoice','dunInvoice','markDunningSent','payIncoming','useQuote','withdrawQuote','advancePhase','reopenProject','convertImportFinding','importServices'].includes(command.method) || module && ['Freigegeben','Erledigt'].includes(command.args[2]?.status)) && !APPROVERS.has(actor.role) && !(module==='personnel' && actor.role==='hr'))throw Object.assign(Error('Freigabeberechtigung erforderlich.'),{status:403});
}
// Kalender und Telefonnummern. Personaleinsätze gehen an Nicht-Administratoren
// nie innerhalb der Personalakten heraus: Ein verborgenes Projekt würde sonst
// Termine verraten und die Integritätsprüfung im Browser brechen. Stattdessen
// trägt calendarEntries die sichtbaren Einsätze mit Projektbezeichnung:
// - Personal (hr) und Benutzer mit „alle Kalender sehen“: alle Einsätze
// - alle anderen: eigene Einsätze und Einsätze in Projekten, in denen sie Mitglied sind
// Telefonnummern sieht man nur von Kollegen aus gemeinsamen Projekten, außer
// der Administrator hat die Nummer für diesen Benutzer ausgeblendet.
function scopeCalendar(copy, actor, labels, accessible, userAccess) {
  const hr=PERSONNEL.has(actor.role),all=hr || userAccess[actor.id]?.allCalendars===true;
  const members=new Set(copy.records.filter(r=>r.module==='projects' && accessible.has(r.id)).flatMap(r=>String(r.data.memberIds || '').split(',').map(s=>s.trim()).filter(Boolean)));
  copy.calendarScope=all?'all':'team';
  copy.calendarEntries=[];
  for(const r of copy.records.filter(r=>r.module==='personnel')) {
    const linked=String(r.data.userId || '').trim(),own=Boolean(linked) && linked===actor.id;
    for(const a of r.assignments || [])if(all || own || accessible.has(a.projectId))copy.calendarEntries.push({...a,employeeId:r.id,employeeName:r.data.name,own,projectLabel:labels.get(a.projectId) || 'Projekt'});
    const colleague=(r.assignments || []).some(a=>!a.cancelled && accessible.has(a.projectId)) || Boolean(linked) && members.has(linked);
    if(!hr && !own && (!colleague || userAccess[linked]?.hidePhone===true))delete r.data.mobile;
    r.assignments=[];
    if(!hr)delete r.data.userId;
  }
}
function visibleState(state, actor) {
  const copy=require('./access-security.cjs').cleanState(state);
  const labels=new Map(copy.records.filter(r=>r.module==='projects').map(r=>[r.id,[r.data.name,r.data.address].filter(Boolean).join(' · ')]));
  if(actor.role!=='admin') {
    const accessible=copy.records.filter(r=>r.module==='projects' && projectAccess(actor,r));
    const ids=new Set(accessible.map(r=>r.id)),customers=new Set(accessible.map(r=>r.data.customerId));
    copy.records=copy.records.filter(r=>r.module==='projects'?ids.has(r.id):r.module==='customers'?customers.has(r.id)||r.createdBy===actor.id:r.projectId?ids.has(r.projectId):true);
    const visibleIds=new Set(copy.records.map(r=>r.id));
    copy.audit=copy.audit.filter(e=>(!e.projectId || ids.has(e.projectId)) && (!['projects','customers'].includes(e.module)||visibleIds.has(e.recordId)));
    if(copy.selectedProject && !ids.has(copy.selectedProject))copy.selectedProject=null;
    const userAccess=copy.settings?.userAccess || {};
    if(copy.settings)delete copy.settings.userAccess;
    scopeCalendar(copy,actor,labels,ids,userAccess);
  }
  if(!PERSONNEL.has(actor.role)) {
    copy.records.filter(r=>r.module==='personnel').forEach(r=>{r.data.wage=0;});
    copy.audit=copy.audit.filter(e=>e.module!=='personnel');
  }
  return copy;
}
function ownerArgs(command, actor) {
  const args=JSON.parse(JSON.stringify(command.args));
  if(command.method==='save' && ['Freigegeben','Erledigt'].includes(args[2]?.status))args[2].owner=actor.name || actor.id;
  const ownerIndex={markDunningSent:2,reviseOffer:1,issue:1,stornoInvoice:1,dunInvoice:1,payIncoming:1,createPurchase:1,importMaterials:1,importServices:1,convertImportFinding:2}[command.method];
  if(ownerIndex!==undefined)args[ownerIndex]={...(args[ownerIndex] || {}),owner:actor.name || actor.id};
  if(command.method==='useQuote')args[2]=actor.name || actor.id;
  if(command.method==='withdrawQuote')args[2]={...(args[2] || {}),owner:actor.name || actor.id};
  return args;
}
function projectAccess(actor,record) {return record?.module==='projects' && (actor.role==='admin' || String(record.data.memberIds || '').split(',').map(s=>s.trim()).includes(actor.id));}
async function execute(repository, actor, command, options={}) {
  if(command.method==='attach' && command.args?.[1]?.storageId && !options.allowStoredFile)throw Object.assign(Error('Gespeicherte Dateien ausschließlich über den geprüften Dateiupload zuordnen.'),{status:403});
  permission(actor,command);
  if(command.method==='markDunningSent' && !options.mailSent)throw Object.assign(Error('Versandvermerk nur nach tatsächlichem Versand über den Server.'),{status:403});
  if(command.method==='deleteProject' && (command.args.length!==3 || typeof command.args[0]!=='string' || typeof command.args[1]!=='string' || !Array.isArray(command.args[2]) || command.args[2].length!==3 || command.args[2].some(v=>v!=='ja')))throw Object.assign(Error('Projekt-ID, unveränderter Name und dreimal Ja zum Löschen erforderlich.'),{status:400});
  const existing=await repository.read(actor.tenantId);
  if(command.projectId && !projectAccess(actor,existing.state.records.find(r=>r.id===command.projectId&&r.module==='projects')))throw Object.assign(Error('Projekt gehört nicht zum freigegebenen Bestand: Mitgliedschaft fehlt.'),{status:403});
  if(command.method==='save' && command.args[0]==='projects') {
    const prior=existing.state.records.find(r=>r.id===command.args[2]?.id);
    if(actor.role!=='admin' && (prior && !projectAccess(actor,prior) || String(command.args[1]?.memberIds || '')!==String(prior?.data.memberIds || '')))throw Object.assign(Error('Projektmitgliedschaften nur durch Administrator ändern.'),{status:403});
    if(!prior && actor.role!=='admin')command={...command,args:['projects',{...command.args[1],memberIds:actor.id},...(command.args.length>2?[command.args[2]]:[])]};
  }
  if(command.method==='respondSchedule' && actor.role!=='admin') {
    const employee=existing.state.records.find(r=>r.module==='personnel' && r.id===command.args?.[0]);
    if(!employee?.data.userId || String(employee.data.userId).trim()!==actor.id)throw Object.assign(Error('Nur der eingeplante Mitarbeiter kann diesen Einsatz zusagen oder absagen.'),{status:403});
  }
  if(command.revision!==existing.state.revision)throw Object.assign(Error('Der Bestand wurde geändert. Bitte neu laden und erneut prüfen.'),{status:409});
  // Module 37 document numbers are allocated against the entire tenant, not
  // just the projects visible to the client. A revision conflict triggers a
  // reload rather than allowing two users to reserve the same number.
  if(command.method==='save' && command.args[0]==='documents' && !command.args[2]?.id) {
    const data=command.args[1] || {};
    if(/^DWP-\d{4}-37-\d+$/.test(String(data.number || ''))) {
      const year=String(data.date || '').slice(0,4);
      if(!/^\d{4}$/.test(year))throw Object.assign(Error('Dokumentdatum für die Nummernvergabe fehlt.'),{status:422});
      const prefix='DWP-'+year+'-37-';
      const max=existing.state.records.filter(r=>r.module==='documents').reduce((n,r)=>{
        const value=String(r.data?.number || '');
        return value.startsWith(prefix) && /^\d+$/.test(value.slice(prefix.length))?Math.max(n,Number(value.slice(prefix.length))):n;
      },0);
      if(max>=999999)throw Object.assign(Error('Nummernkreis ist ausgeschöpft.'),{status:422});
      command={...command,args:['documents',{...data,number:prefix+String(max+1).padStart(4,'0')},...command.args.slice(2)]};
    }
  }
  if(command.method==='save') {
    const prior=existing.state.records.find(r=>r.id===command.args[2]?.id);
    if((['Freigegeben','Erledigt'].includes(prior?.status) || command.args[0]==='projects' && prior && prior.data.phase!==command.args[1]?.phase || prior?.data.blocking && (!command.args[1]?.blocking || command.args[2]?.status==='Erledigt')) && !APPROVERS.has(actor.role) && !(command.args[0]==='personnel' && actor.role==='hr'))throw Object.assign(Error('Freigabeberechtigung erforderlich.'),{status:403});
  }
  let raw=JSON.stringify(existing.state);
  const model=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
  if(command.projectId) {
    if(model.get(command.projectId)?.module!=='projects')throw Object.assign(Error('Projekt gehört nicht zum aktuellen Bestand.'),{status:403});
    model.data.selectedProject=command.projectId;
  }
  const count=model.data.audit.length;
  let result;
  try{result=model[command.method](...ownerArgs(command,actor));}catch(error){error.status=error.status || 422;throw error;}
  if(command.method==='reviseOffer'){
    const pdf=await require('./offer-pdf.cjs').createOfferPdf(result);
    result.pdf={mime:'application/pdf',name:result.data.number.replaceAll('/','-')+'.pdf',base64:Buffer.from(pdf).toString('base64'),createdAt:result.createdAt};
    delete result.pdfPending;
  }
  if(command.method==='save' && result?.id && !existing.state.records.some(r=>r.id===result.id))model.get(result.id).createdBy=actor.id;
  const events=model.data.audit.slice(count).map(e=>({...e,actor:actor.id,actorName:actor.name,tenantId:actor.tenantId}));
  model.data.audit.splice(count,model.data.audit.length-count,...events);
  const returned=visibleState(model.data,actor);
  const persisted=JSON.parse(JSON.stringify(model.data));persisted.selectedProject=null;
  const ledger={tenantId:actor.tenantId,revision:persisted.revision,actor:actor.id,method:command.method,events,previousHash:existing.hash || ''};
  if(command.method==='deleteProject')ledger.deletedProjectId=command.args[0];
  ledger.hash=createHash('sha256').update(JSON.stringify(ledger)).digest('hex');
  if(!await repository.compareAndSwap(actor.tenantId,command.revision,persisted,ledger))throw Object.assign(Error('Gleichzeitige Änderung erkannt. Der Vorgang wurde nicht gespeichert.'),{status:409});
  // Never return the unredacted model's mutation result to a less privileged role.
  return {state:returned,recordId:result?.id || null,user:{id:actor.id,name:actor.name,role:actor.role}};
}
function memoryRepository() {
  const rows=new Map(),ledger=[];
  return {ledger,async read(tenant){return rows.get(tenant) || {state:empty(),hash:''};},async compareAndSwap(tenant,revision,state,event){const prior=rows.get(tenant);if((prior?.state.revision || 0)!==revision)return false;rows.set(tenant,{state:JSON.parse(JSON.stringify(state)),hash:event.hash});ledger.push(JSON.parse(JSON.stringify(event)));return true;}};
}
module.exports={execute,permission,visibleState,memoryRepository,projectAccess};
