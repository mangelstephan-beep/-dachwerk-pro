// Mahnversand per E-Mail (Modul 29). Der Server baut das Schreiben aus dem gespeicherten Bestand, versendet es über das
// eigene Postfach (lib/mailer.cjs) und trägt erst danach den Versandvermerk an der Mahnung ein.
const {Store}=require('../project-core.js');
const {sendMail}=require('./mailer.cjs');
const {execute,permission,projectAccess}=require('./project-service.cjs');
const esc=v=>String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const de=day=>String(day || '').split('-').reverse().join('.');

function dunningMail(state, invoiceId, dunningId) {
  let raw=JSON.stringify(state);
  const store=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
  const invoice=store.get(invoiceId),l=store.dunningLetter(invoiceId,dunningId),s=state.settings || {};
  const company=[s.company,s.proprietor && s.proprietor!==s.company?s.proprietor:'',...String(s.address || '').split(/\r?\n|·/).map(x=>x.trim()),s.phone?'Telefon '+s.phone:'',s.email,s.website].filter(Boolean);
  const bank=[s.iban?'IBAN '+s.iban:'',s.bic?'BIC '+s.bic:'',s.bankName || ''].filter(Boolean).join(' · ');
  const subject=`${l.level} ${l.number} zu Rechnung ${invoice.data.number}`;
  const text=[l.salutation,'',l.intro,'',...l.lines.map(([a,b])=>`${a}: ${b}`),'',`Gesamtbetrag: ${l.total}, zahlbar bis ${de(l.deadline)}`,l.reference,bank?'Bankverbindung: '+bank:'','',l.closing,...company].filter((x,i,a)=>x!=='' || a[i-1]!=='').join('\n');
  const html=`<p>${esc(l.salutation)}</p><p>${esc(l.intro)}</p><table cellpadding="6" style="border-collapse:collapse">${l.lines.map(([a,b])=>`<tr><td style="border-bottom:1px solid #ccc">${esc(a)}</td><td style="border-bottom:1px solid #ccc;text-align:right;white-space:nowrap">${esc(b)}</td></tr>`).join('')}<tr><td><strong>Gesamtbetrag, zahlbar bis ${esc(de(l.deadline))}</strong></td><td style="text-align:right;white-space:nowrap"><strong>${esc(l.total)}</strong></td></tr></table><p>${esc(l.reference)}${bank?'<br>Bankverbindung: '+esc(bank):''}</p><p>${esc(l.closing)}<br>${company.map(esc).join('<br>')}</p>`;
  return {subject,text,html,invoice};
}

// Ablauf für api/projects.js: Rechte, Projektzugriff und Bestandsstand prüfen, senden, Vermerk speichern.
async function sendDunningMail(repository, actor, body, deps={}) {
  const [invoiceId,dunningId,options={}]=Array.isArray(body.args)?body.args:[];
  permission(actor,{method:'markDunningSent',args:[]});
  const current=await repository.read(actor.tenantId);
  if(body.revision!==current.state.revision)throw Object.assign(Error('Der Bestand wurde geändert. Bitte neu laden und erneut prüfen.'),{status:409});
  const invoice=current.state.records.find(r=>r.id===invoiceId && r.module==='invoices');
  const project=current.state.records.find(r=>r.id===invoice?.projectId && r.module==='projects');
  if(!invoice || !projectAccess(actor,project))throw Object.assign(Error('Rechnung gehört nicht zum freigegebenen Bestand.'),{status:403});
  if(!(invoice.dunnings || []).some(d=>d.id===dunningId))throw Object.assign(Error('Mahnung nicht gefunden.'),{status:404});
  const to=String(options.to || '').trim();
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || to.length>254)throw Object.assign(Error('E-Mail-Adresse ungültig.'),{status:422});
  const mail=dunningMail(current.state,invoiceId,dunningId);
  try{await (deps.sendMail || sendMail)({to,subject:mail.subject,text:mail.text,html:mail.html});}
  catch(error){throw Object.assign(Error(/^DWP E-Mail/.test(error.message)?error.message:'E-Mail konnte nicht gesendet werden.'),{status:502});}
  try{return await execute(repository,actor,{method:'markDunningSent',args:[invoiceId,dunningId,{to}],projectId:invoice.projectId,revision:current.state.revision},{mailSent:true});}
  catch(error){throw Object.assign(Error('Die E-Mail an '+to+' wurde gesendet, der Versandvermerk konnte aber nicht gespeichert werden ('+error.message+'). Bitte neu laden und nicht erneut senden.'),{status:error.status || 409,mailSent:true});}
}
module.exports={dunningMail,sendDunningMail};
