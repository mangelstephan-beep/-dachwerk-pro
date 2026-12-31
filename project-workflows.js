(function () {
  'use strict';
  const core=window.DWPProject, main=document.querySelector('#main-content');
  let db, current='dashboard', editing=null, search='', signatureStrokes=[], importPreview=null, excelSource=null, selectionKey=null, importRead=null;
  let priceSource=null, pricePreview=null, priceReadToken=0, lvPrefill=null, knowledgePrefill=null;
  let moduleTrail=[], renderingModule=false, subpage=false, autoSelectedProject=null;
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const money=v=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(v||0);
  const verified=id=>window.DWPRemote?.active===true&&window.DWPVerification?.isVerified(id)===true;
  const verificationBadge=id=>verified(id)?'<strong class="dwp-module-verified">GRÜN · Fertig und geprüft</strong>':'<strong class="dwp-module-unverified">ROT · Nicht freigegeben</strong>';
  const btn=(label,action,id='',primary=false)=>`<button type="button" class="button button-${primary?'primary':'secondary'}" data-dwp="${action}" data-id="${esc(id)}" ${action==='open'&&verified(id)?'data-dwp-verified="true"':''}>${esc(label)}</button>`;
  const berichte=(art,options)=>window.DWPBerichteView?window.DWPBerichteView.placeholder(art,options):'';
  const field=(label,control)=>`<div><label>${esc(label)}${control}</label></div>`;
  const panel=(title,body)=>`<section class="panel panel-pad dwp-panel"><h2>${esc(title)}</h2>${body}</section>`;
  const names=id=>{const r=db.get(id);const number=r?.module==='customers'?r.data.customerNumber:r?.data.number;return r ? (number?`${number} · `:'')+(r.data.name || r.data.title || r.data.text || '') : '';};
  const viewsToModule={customers:'customers',projects:'projects',services:'services',prices:'materials',calculation:'calculation',gaeb:'imports',measurements:'measurements',safety:'safety','site-docs':'diary',defects:'defects',documents:'documents',invoices:'invoices',communication:'correspondence','ai-check':'technical',expert:'expert',energy:'energy',rules:'knowledge',help:'help',users:'personnel',settings:'settings'};
  const special=new Set(['calculation','efb','offers','invoices','closing','controlling','imports']);
  try {db=new core.Store(localStorage);} catch(error) {
    main.innerHTML=panel('Bestand kann nicht geöffnet werden',`<p>${esc(error.message)}</p><p>Der vorhandene Speicher wird nicht überschrieben.</p>`);return;
  }
  const validModule=id=>Object.hasOwn(core.definitions,id) || ['dashboard','workflow','access','audit','help','settings','register','users','backup'].includes(id);
  const moduleUrl=(id,withProject=false)=>{const url=new URL(window.location.href);url.searchParams.set('start','app');url.searchParams.set('module',validModule(id)?id:'dashboard');
    // Der Direktlink trägt das aktuelle Projekt mit, damit ein geteilter oder gespeicherter Link im richtigen Projekt öffnet.
    if(withProject){if(db?.project())url.searchParams.set('project',db.data.selectedProject);else url.searchParams.delete('project');}
    url.hash='';return url;};
  window.DWPWorkspace={get store(){return db;},open:openModule,start(){
    const requested=new URLSearchParams(window.location.search).get('module'),linkedProject=new URLSearchParams(window.location.search).get('project');
    if(linkedProject && !window.DWPRemote?.active && db.get(linkedProject)?.module==='projects' && db.data.selectedProject!==linkedProject){try{selectProject(linkedProject);}catch(_error){/* Ungültiger Link: Auswahl bleibt unverändert. */}}
    moduleTrail=[];
    openModule(requested?(validModule(requested)?requested:'dashboard'):(viewsToModule[state.currentView] || 'dashboard'));
  },acceptServerState(data,user){
    const key='dwp-selected-project:'+user.id;
    const remembered=readRemembered(key);
    // Direktlinks (…&project=<id>) gelten nur beim ersten Laden der Seite, nicht bei einem Kontowechsel im selben Fenster.
    const linked=selectionKey===null?new URLSearchParams(window.location.search).get('project'):null;
    const isProject=id=>Boolean(id) && data.records?.some(r=>r.id===id && r.module==='projects');
    // Reihenfolge: Direktlink → Serverauswahl → bisherige Auswahl in diesem Fenster → gemerkte Auswahl → zuletzt bearbeitetes Projekt.
    const chosen=[linked,data.selectedProject,selectionKey===key?db.data.selectedProject:null,remembered].find(isProject) || null;
    const selected=chosen || latestProjectId(data.records);
    let raw=JSON.stringify(data);
    db=new core.Store({getItem:()=>raw,setItem:(_key,value)=>{raw=value;}});
    db.data.selectedProject=selected && db.get(selected)?.module==='projects'?selected:null;
    autoSelectedProject=!chosen && db.data.selectedProject?db.data.selectedProject:null;
    if(selectionKey!==key){feedInfo=null;feedUrl='';}
    selectionKey=key;rememberProject();
    state.currentUser=user.name || user.id;
  }};
  // Zuletzt bearbeitetes Projekt: jüngste Änderung am Projekt selbst oder an einem seiner Vorgänge.
  function latestProjectId(records=[]){
    const projects=new Set(records.filter(r=>r.module==='projects').map(r=>r.id));
    let best=null;
    records.forEach((r,index)=>{
      const id=r.module==='projects'?r.id:r.projectId;
      if(!projects.has(id))return;
      const time=Date.parse(r.updatedAt || r.createdAt || '') || 0;
      if(!best || time>best.time || (time===best.time && index>=best.index))best={id,time,index};
    });
    return best?.id || null;
  }
  // Auswahl je Benutzer merken: im Fenster (sessionStorage) und dauerhaft auf dem Gerät (localStorage), damit sie nach Neustart der App erhalten bleibt.
  function readRemembered(key){
    for(const storage of [()=>window.sessionStorage,()=>window.localStorage]){
      try{const value=storage().getItem(key);if(value)return value;}catch(_error){/* Speicher nicht verfügbar: Auswahl bleibt trotzdem nutzbar. */}
    }
    return null;
  }
  function rememberProject(){
    if(!selectionKey)return;
    for(const storage of [()=>window.sessionStorage,()=>window.localStorage]){
      try{
        if(db.project())storage().setItem(selectionKey,db.data.selectedProject);
        else storage().removeItem(selectionKey);
      }catch(_error){/* Remembering a selection must never prevent server work. */}
    }
  }
  function updateNavigationCounts(){
    const counts={projects:db.list('projects').length,invoices:db.data.records.filter(r=>r.module==='incoming' && r.status!=='Erledigt').length};
    for(const [view,count] of Object.entries(counts)){
      const badge=document.querySelector(`.nav-item[data-view="${view}"] .nav-count, .nav-item[data-view="${view}"] .nav-alert`);
      if(badge){badge.textContent=String(count);badge.hidden=count===0;}
    }
  }
  function mutate(method,args,after=()=>{}) {
    if(window.DWPRemote?.active)return window.DWPRemote.run(method,args).then(after).catch(showError);
    if(window.DWPRemote)throw Error('Bitte zuerst zentral anmelden.');
    const result=db[method](...args);after(result);return result;
  }
  function selectProject(id) {
    if(window.DWPRemote?.active){if(db.get(id)?.module!=='projects')throw Error('Projekt fehlt.');db.data.selectedProject=id;}
    else db.select(id);
    autoSelectedProject=null;
    rememberProject();
  }
  function projectGestureRows() {
    const projects=core.sortRecords('projects',db.list('projects'));
    if(!projects.length)return '<p>Keine Projekte vorhanden.</p>';
    const canDelete=!window.DWPRemote?.active || state.currentRole==='admin';
    return `<div class="dwp-project-gesture-list" id="dwp-project-gesture-list">${projects.map(r=>`<div class="dwp-project-gesture" data-project-gesture="${esc(r.id)}" data-project-search="${esc([r.data.name,r.data.number,r.data.costCenter,r.data.address].filter(Boolean).join(' ').toLocaleLowerCase('de'))}" tabindex="0" role="group" aria-label="${esc(r.data.name)}"><div class="dwp-project-gesture-info"><strong>${esc(r.data.name)}</strong><small>${esc(r.data.costCenter || r.data.address || '')} · ${db.data.records.filter(x=>x.projectId===r.id).length} Vorgänge</small></div><div class="dwp-project-gesture-actions">${btn('Öffnen','project-select',r.id)}${canDelete?btn('⋯','project-actions',r.id):''}<button type="button" class="button button-danger" data-dwp="delete-project-row" data-id="${esc(r.id)}" hidden>Löschen</button></div></div>`).join('')}</div>`;
  }
  function revealProjectDelete(id) {
    main.querySelectorAll('[data-project-gesture]').forEach(row=>{
      const revealed=row.dataset.projectGesture===id;
      row.classList.toggle('is-delete-revealed',revealed);
      const button=row.querySelector('[data-dwp="delete-project-row"]');if(button)button.hidden=!revealed;
    });
  }
  function projectBar() {
    const projects=core.sortRecords('projects',db.list('projects')),central=window.DWPRemote?.active;
    const hint=db.project()?[names(db.project().data.customerId),autoSelectedProject===db.data.selectedProject?'Zuletzt bearbeitet – automatisch geöffnet':''].filter(Boolean).join(' · '):projects.length?'Bitte ein vorhandenes Projekt auswählen.':central?'In diesem Benutzerbestand sind noch keine Projekte gespeichert.':'Zuerst Kunde und Projekt anlegen';
    return `<div class="dwp-project-bar${db.project()?' has-project':' needs-project'}"><label title="Projekt lange drücken, um es zu löschen">Aktuelles Projekt<select id="dwp-project" ${projects.length?'':'disabled'}><option value="">${projects.length?'Projekt auswählen':'Noch kein Projekt vorhanden'}</option>${projects.map(r=>`<option value="${esc(r.id)}" ${db.data.selectedProject===r.id?'selected':''}>${esc(r.data.name)}</option>`).join('')}</select></label><p class="dwp-project-context">${esc(hint)}</p><div class="dwp-project-actions">${central?btn('Projekte neu laden','server-reload'):''}${btn('+ Kunde','open','customers')}${btn('+ Projekt','open','projects')}${db.project() && (!central || state.currentRole==='admin')?btn('Projekt löschen','delete-project'):''}</div><details class="dwp-current-projects"><summary>Aktuelle Projekte (${projects.length})<small class="dwp-summary-hint"><span class="dwp-hint-touch">Zum Löschen lang drücken oder nach links wischen</span><span class="dwp-hint-mouse">Zum Löschen „⋯“ neben dem Projekt wählen</span></small></summary><div class="dwp-project-finder"><label>Projekt suchen (Name, Nummer oder Kostenstelle)<input id="dwp-project-filter" type="search" autocomplete="off" placeholder="z. B. HIT 80008" aria-controls="dwp-project-gesture-list"></label><p id="dwp-project-filter-feedback" role="status" aria-live="polite"></p></div>${projectGestureRows()}</details></div>`;
  }

  function promptProjectDeletion(projectId=db.data.selectedProject) {
    const project=db.get(projectId);
    if(!project || project.module!=='projects')return;
    if(window.DWPRemote?.active && state.currentRole!=='admin'){notice('Nur Administratoren dürfen ein Projekt löschen.');return;}
    if(state.unsavedChanges){showError(Error('Ungespeicherte Eingaben erst speichern oder verwerfen.'));return;}
    const dialog=document.createElement('dialog');
    dialog.className='dwp-project-delete-dialog';
    dialog.setAttribute('aria-label','Projekt löschen – drei Bestätigungen');
    let step=1;
    const related=db.data.records.filter(r=>r.projectId===project.id).length;
    const draw=()=>{
      dialog.innerHTML=`<h2>Projekt endgültig löschen?</h2><p><strong>${esc(project.data.name)}</strong></p><p>Bestätigung <strong>${step} von 3</strong>: ${related} Vorgänge, LV, Kalkulation, Angebote, Rechnungen und Dateien werden aus allen DachWerkPro-Modulen entfernt. Das Löschereignis bleibt dokumentiert; eine Wiederherstellung ist nicht möglich.</p><div class="dwp-delete-choices"><button class="button button-secondary" type="button" data-choice="no">Nein, behalten</button><button class="button button-danger" type="button" data-choice="yes">Ja, ${step===3?'endgültig löschen':'weiter'}</button></div>`;
      dialog.querySelector('[data-choice="no"]').focus();
    };
    const dismiss=()=>{if(dialog.open&&typeof dialog.close==='function')dialog.close();dialog.remove();};
    dialog.addEventListener('click',event=>{
      const button=event.target.closest('[data-choice]');if(!button)return;
      if(button.dataset.choice==='no'){dismiss();return;}
      if(step<3){step++;draw();return;}
      dismiss();
      mutate('deleteProject',[project.id,project.data.name,['ja','ja','ja']],()=>{state.unsavedChanges=false;rememberProject();openModule('dashboard');notice('Projekt und zugeordnete Vorgänge entfernt.');});
    });
    dialog.addEventListener('cancel',()=>{dialog.remove();});
    document.body.append(dialog);
    draw();
    if(typeof dialog.showModal==='function')dialog.showModal();
    else dialog.setAttribute('open','');
  }
  let projectDeleteHold=null;
  function cancelProjectDeleteHold(){if(projectDeleteHold!==null){clearTimeout(projectDeleteHold);projectDeleteHold=null;}}
  main.addEventListener('pointerdown',event=>{
    if(!event.target.closest('.dwp-project-bar > label') || !db.project() || (event.pointerType==='mouse' && event.button!==0))return;
    cancelProjectDeleteHold();
    projectDeleteHold=setTimeout(()=>{projectDeleteHold=null;promptProjectDeletion();},750);
  });
  for(const eventType of ['pointerup','pointercancel','pointerleave'])main.addEventListener(eventType,cancelProjectDeleteHold);
  main.addEventListener('contextmenu',event=>{
    if(!event.target.closest('.dwp-project-bar > label') || !db.project())return;
    event.preventDefault();cancelProjectDeleteHold();promptProjectDeletion();
  });
  let projectGesture=null;
  const cancelProjectGesture=()=>{if(projectGesture?.timer)clearTimeout(projectGesture.timer);projectGesture=null;};
  main.addEventListener('pointerdown',event=>{
    const row=event.target.closest('[data-project-gesture]');if(!row || event.target.closest('button,a,input,select'))return;
    cancelProjectGesture();const id=row.dataset.projectGesture;
    const hold={id,x:event.clientX,y:event.clientY,timer:setTimeout(()=>{revealProjectDelete(id);projectGesture=null;},600)};
    projectGesture=hold;
  });
  main.addEventListener('pointermove',event=>{
    const g=projectGesture;if(!g)return;
    if(Math.abs(event.clientX-g.x)>12||Math.abs(event.clientY-g.y)>12){clearTimeout(g.timer);g.timer=null;}
  });
  main.addEventListener('pointerup',event=>{
    const g=projectGesture;if(!g)return;
    if(event.clientX-g.x < -65 && Math.abs(event.clientY-g.y)<40)revealProjectDelete(g.id);
    cancelProjectGesture();
  });
  main.addEventListener('pointercancel',cancelProjectGesture);
  main.addEventListener('contextmenu',event=>{if(event.target.closest('[data-project-gesture]')&&!event.target.closest('button'))event.preventDefault();});
  const moduleSubtitles={
    services:'Betriebsweiter Katalog für Leistungstexte, Einheiten, Zeitwerte und Materialansätze. Gilt für alle Projekte und wird in Kalkulation und Angeboten verwendet.',
    materials:'Betriebsweite Stammdaten für Artikel, Systeme und Einkaufspreise mit Preisstand und Quelle.',
    suppliers:'Betriebsweites Lieferantenverzeichnis mit Ansprechpartnern für Einkauf und Preisvergleich.',
    pricelists:'Betriebsweite Preislisten und DATANORM-Bestände mit Preisstand und Quelle.',
    personnel:'Betriebsweite Personalstammdaten mit Kostensätzen und Qualifikationen.'
  };
  // Live-Deckungsbeitrag: bleibt in LV, Kalkulation und EFB oben sichtbar und rechnet
  // ungespeicherte Eingaben der geöffneten LV-Position mit (Vorschau, nichts wird gespeichert).
  const LIVE_DB_MODULES=['lv','calculation','efb'];
  const percentText=n=>Number(n || 0).toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
  function liveContribution(preview=null,note='') {
    const d=db.contributionSummary(preview);
    if(!d.revenue)return `<div id="dwp-db-live" class="dwp-db-live" role="status" aria-live="polite"><span class="dwp-db-live-empty">Deckungsbeitrag erscheint, sobald eine Grundposition mit Menge und Preis kalkuliert ist.</span><em id="dwp-db-live-note">${esc(note)}</em></div>`;
    const item=(label,value,sub,cls='')=>`<span class="dwp-db-live-item${cls}"><small>${esc(label)}</small><strong>${value}</strong><small>${sub}</small></span>`;
    return `<div id="dwp-db-live" class="dwp-db-live" role="status" aria-live="polite">${item('Angebot netto',money(d.revenue),esc(String(d.hours).replace('.',','))+' h')}${item('Rohertrag',percentText(d.grossPercent),money(d.gross),d.gross<0?' is-negative':'')}${item('Deckungsbeitrag',money(d.contribution),percentText(d.percent)+' · '+money(d.perHour)+'/h',d.contribution<0?' is-negative':'')}<em id="dwp-db-live-note">${esc(note)}</em></div>`;
  }
  function updateLiveContribution() {
    const bar=main.querySelector('#dwp-db-live');if(!bar)return;
    const form=main.querySelector('#dwp-record'),isLv=form?.elements.module?.value==='lv';
    try {
      let preview=null;
      if(isLv) {
        const values=Object.fromEntries(new FormData(form));
        core.definitions.lv.fields.filter(f=>f.type==='checkbox').forEach(f=>values[f.key]=Boolean(form.elements.namedItem(f.key)?.checked));
        preview={id:editing,data:db.previewPositionData(values)};
      }
      bar.outerHTML=liveContribution(preview,isLv && state.unsavedChanges?'inkl. ungespeicherter Eingabe':'');
    }catch(e) {
      const note=bar.querySelector('#dwp-db-live-note');if(note)note.textContent='Vorschau angehalten: '+(e.message || e);
    }
  }
  function header(name) {
    const mod=core.definitions[current], isGlobal=mod?.scope==='global' && !['customers','projects'].includes(current);
    const subtitle=moduleSubtitles[current] || (isGlobal?'Betriebsweite Stammdaten für alle Projekte.':'Gemeinsame Projektakte mit nachvollziehbaren Freigaben und Dokumentfassungen.');
    const context=isGlobal?`<p class="dwp-global-note"><strong>Betriebsweite Stammdaten</strong> · Kein Projekt erforderlich. Einträge stehen in allen Projekten zur Verfügung.</p>`:projectBar();
    return `<nav class="dwp-module-navigation" aria-label="Modulnavigation">${btn('← Zurück','module-back')}${btn('Alle Module','open','dashboard')}<a class="button button-secondary" data-dwp="direct-link" href="${esc(moduleUrl(current,true).href)}">Direktlink</a>${LIVE_DB_MODULES.includes(current) && db.project()?liveContribution():''}</nav><header class="page-header"><div><span class="eyebrow">DachWerk Pro · Verbundene Arbeitsmodule</span><h1 tabindex="-1">${esc(name)}</h1><p>${esc(subtitle)}</p></div><div class="header-actions">${btn('Workflow','open','workflow')}${btn('Zugriff und Nutzung','open','access')}${btn('Logbuch','open','audit')}${btn('Sicherung','open','backup')}</div></header><p class="dwp-local-note">Lokaler Testbetrieb · Daten bleiben in diesem Browser. Produktive Benutzerrechte, Cloud-Ablage und Schnittstellen sind noch nicht freigegeben.</p>${context}`;
  }
  function shell(name,body) {
    subpage=!renderingModule;
    cancelImportRead();
    updateNavigationCounts();
    main.innerHTML=`<section class="page dwp-workspace">${header(name)}<p id="dwp-error" role="alert" class="dwp-error"></p>${body}</section>`;
    window.DWPBerichteView?.hydrate(main);
    if(window.DWPRemote?.active)main.querySelector('.dwp-local-note').textContent='Zentrale Projektakte · Änderungen nach Serverspeicherung. Anmeldungen und Modulaufrufe werden protokolliert.';
    state.unsavedChanges=false;
    updateLiveContribution();
    main.querySelector('h1')?.focus({preventScroll:true});
  }
  function showError(e) {const el=main.querySelector('#dwp-error');if(el){el.textContent=e.message || String(e);el.scrollIntoView({block:'nearest'});}}
  function notice(text) {showToast('DachWerk Pro',text);}
  function table(headers,rows,options={}) {
    return `<div class="data-table-wrap${options.stack?' dwp-stack-wrap':''}"><table class="data-table${options.stack?' dwp-stack-table':''}"><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(cells=>`<tr>${cells.map((c,i)=>`<td data-label="${esc(headers[i])}"${/^(Menge|Einheit|EP|GP|Netto|Brutto|Betrag|USt)( |$)/.test(headers[i])?' class="dwp-numeric"':''}>${c}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">Noch keine Einträge im aktuellen Bestand.</td></tr>`}</tbody></table></div>`;
  }
  function workflowPanel() {
    const flow=db.workflow();
    const phases=core.definitions.projects.fields.find(f=>f.key==='phase').options;
    const next=phases[phases.indexOf(flow.phase)+1];
    return panel('Projektübergaben',`<p>Aktuelle Phase: <strong>${esc(flow.phase || 'Kein Projekt')}</strong>. Jeder Bereich arbeitet mit derselben Projektakte.</p>${table(['Schritt','Module','Bestand'],core.stages.map(stage=>[esc(stage.name),stage.modules.map(id=>btn(core.definitions[id].name,'open',id)).join(' '),esc(flow.modules.filter(m=>stage.modules.includes(m.id)).reduce((n,m)=>n+m.count,0)+' Vorgänge')]),{stack:true})}${next?btn('An nächste Phase übergeben: '+next,'advance-phase',next,true):flow.phase==='Abgeschlossen'?'<form id="dwp-reopen" class="quick-form"><label>Grund für Wiederöffnung<input name="reason" required></label><button class="button" type="submit">Projekt wieder öffnen</button></form>':''}`)+panel('Offene Übergaben und Abschlussprüfungen',`${btn('Nächsten offenen Bereich öffnen','open',flow.next,true)}${table(['Bereich','Prüfpunkt'],flow.issues.map(i=>[btn(core.definitions[i.module].name,'open',i.module),esc(i.message)]),{stack:true})}`);
  }
  // Änderungsprotokoll (Logbuch): wer hat wann was geändert, vorher → nachher, mit Direktlink und Excel-Export.
  let auditFilter=null;
  function auditOptions() {
    const day=core.berlinDay?core.berlinDay(new Date()):new Date().toISOString().slice(0,10);
    if(!auditFilter)auditFilter={from:'',to:day,module:'',actor:'',onlyProject:Boolean(db.data.selectedProject)};
    return {from:auditFilter.from || undefined,to:auditFilter.to || undefined,module:auditFilter.module || undefined,actor:auditFilter.actor || undefined,projectId:auditFilter.onlyProject && db.data.selectedProject?db.data.selectedProject:undefined,base:window.location.origin};
  }
  function auditPanel() {
    const all=core.protocolRows(db.data,{base:window.location.origin}),rows=core.protocolRows(db.data,auditOptions()),f=auditFilter;
    const modules=[...new Map(all.map(r=>[r.module,r.moduleName])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'de'));
    const actors=[...new Set(all.map(r=>r.actor))].sort((a,b)=>a.localeCompare(b,'de'));
    const opt=(value,label,selected)=>`<option value="${esc(value)}" ${selected?'selected':''}>${esc(label)}</option>`;
    const central=Boolean(window.DWPRemote?.active),shown=rows.slice(-500).reverse();
    const intro=central?'<p>Jede Änderung wird zentral mit Benutzer, Zeit und Prüfsumme gespeichert und kann nicht gelöscht oder überschrieben werden. Korrekturen erscheinen als neuer Eintrag. Das Protokoll wird zusätzlich täglich in deiner Dropbox unter /DWP/05_Protokoll abgelegt, sobald die Make-Verbindung eingerichtet ist.</p>':'<p>Im normalen Arbeitsbereich werden keine Einträge gelöscht. Der lokale Testbestand ist technisch veränderbar und daher noch kein revisionssicherer Audit-Trail.</p>';
    const form=`<form id="dwp-audit-filter" class="quick-form"><label>Von<input type="date" name="from" value="${esc(f.from)}"></label><label>Bis<input type="date" name="to" value="${esc(f.to)}"></label><label>Bereich<select name="module">${opt('','Alle Bereiche',!f.module)}${modules.map(([id,name])=>opt(id,name,f.module===id)).join('')}</select></label><label>Benutzer<select name="actor">${opt('','Alle Benutzer',!f.actor)}${actors.map(a=>opt(a,a,f.actor===a)).join('')}</select></label><label><input type="checkbox" name="onlyProject" ${f.onlyProject?'checked':''} ${db.data.selectedProject?'':'disabled'}> Nur aktuelles Projekt${db.project()?' ('+esc(db.project().data.name)+')':''}</label><div class="dwp-actions"><button class="button" type="submit">Filtern</button>${btn('Alle Einträge','audit-reset')}${btn('Als Excel (CSV) herunterladen','audit-csv','',true)}</div></form>`;
    const body=table(['Zeit','Benutzer','Aktion','Bereich','Projekt','Vorgang','Änderungen',''],shown.map(r=>[esc((r.day?r.day.slice(8,10)+'.'+r.day.slice(5,7)+'.'+r.day.slice(0,4):'')+' '+r.time),esc(r.actor),esc(r.action),esc(r.moduleName),esc(r.projectName),esc(r.record || ''),esc(r.changes),`<a class="button button-secondary" href="${esc(r.link)}">Öffnen</a>`]));
    return panel('Änderungsprotokoll',intro+form+`<p><strong>${rows.length}</strong> von ${all.length} Einträgen${rows.length>500?' · angezeigt werden die neuesten 500, der Excel-Export enthält alle':''}.</p>`+body);
  }
  function accessPanel() {
    if(!window.DWPRemote?.active)return panel('Zugriffsschutz','<p>Anmelde- und Modulprotokoll sowie Gerätefreigaben sind ausschließlich in der zentralen Betriebsfassung verfügbar. Im lokalen Modultest werden keine produktiven Anmeldungen protokolliert.</p>');
    window.DWPRemote.accessReport().then(report=>{
      const node=main.querySelector('#dwp-access-report');if(!node)return;
      node.innerHTML=panel('Modulnutzung der letzten 30 Tage',table(['Benutzer','Modul','Aufrufe','Zuletzt'],report.usage.map(r=>[esc(r.actor_name || r.actor),esc(core.definitions[r.module_id]?.name || r.module_id),esc(r.opens),esc(new Date(r.last_used).toLocaleString('de-DE'))])))+panel('Anmeldungen und Zugriffsvorgänge',table(['Wann','Wer','Vorgang','Ergebnis','Browser'],report.events.map(r=>[esc(new Date(r.created_at).toLocaleString('de-DE')),esc(r.actor_name || r.actor),esc(({login:'Anmeldung',password_reset:'Passwort per Mail-Link zurückgesetzt',module_open:'Modul geöffnet',export_denied:'Export gesperrt',export:'Export',backup_created:'Sicherung angelegt',backup_download:'Sicherung heruntergeladen',backup_restored:'Sicherung eingespielt',user_create:'Benutzer angelegt',user_update:'Benutzer geändert',user_block:'Benutzer gesperrt',user_unblock:'Benutzer entsperrt',user_set_password:'Neues Passwort gesetzt',password_changed:'Eigenes Passwort geändert'})[r.event_type] || r.event_type),esc(r.outcome),esc(r.user_agent)])))+panel('Freigegebene Exportgeräte',table(['Gerät','Freigabe'],report.devices.map(d=>[esc(d.slot),esc(new Date(d.paired_at).toLocaleString('de-DE'))])));
    }).catch(showError);
    return panel('Eigentümer-Zugriff',`<p>Nur Stephan kann dieses Protokoll lesen. Modulaufrufe werden gezählt, nicht die aktive Arbeitszeit. Direkte API-Schreibvorgänge stehen zusätzlich im Projektlogbuch.</p><div id="dwp-access-report">Protokoll wird geladen …</div><form id="dwp-pair" class="quick-form">${field('Einmaliger Gerätefreigabecode', '<input name="token" type="password" autocomplete="off" required>')}<button class="button button-primary" type="submit">Dieses Gerät freigeben</button></form><p>Die kurz gültigen Codes werden außerhalb der App für iPhone oder HP-Laptop ausgestellt. Auf anderen Geräten bleiben Exporte gesperrt.</p>`);
  }
  function dashboard() {
    const p=db.project(), stats=p?db.controlling():null;
    shell('Alle Arbeitsmodule',`<div id="dwp-expiry-alerts"></div>${panel('Modul 37 · Schriftverkehr-Sammelpool',btn('Dokumentenregister öffnen','open','register',true))}${berichte('alle',{compact:true})}${window.DWPRemote?'':panel('Testumgebung · Testprojekt Mustermann','<p>Nur im Modultest: legt Kunde, Projekt, LV, Angebot, Auftrag, Abschlags-, Teil- und Schlussrechnung, Zahlungen, Stunden, Abnahme und die Material-Eingangsrechnung ER-4711 mit stimmiger Datumsfolge an. Offen bleiben absichtlich die überfällige Schlussrechnung (Mahnwesen) und ER-4711 (Zahlungsausgang). Deine echten Daten auf dachwerkpro.de berührt das nicht.</p>'+btn('Testprojekt Mustermann anlegen','seed-mustermann','',true))}${upcomingPanel()}${p?panel('Aktuelles Projekt',`<h3>${esc(p.data.name)}</h3><p>${esc(names(p.data.customerId))} · ${esc(p.data.phase)}</p><div class="dwp-metrics"><span>LV: ${db.list('lv').length} Positionen</span><span>Kalkulation: ${money(db.calculation().net)}</span><span>Ist-Kosten: ${money(stats.actual)}</span><span>Offener Zahlungsbetrag: ${money(stats.outstanding)}</span></div>`):panel('Projekt starten',`<p>Lege zuerst einen Kunden und danach ein Projekt an. Wähle das Projekt oben aus; alle Fachvorgänge folgen dieser Zuordnung.</p>`)}${p?panel('Nächster Arbeitsschritt',`${btn(core.definitions[db.workflow().next].name,'open',db.workflow().next,true)}${btn('Übergaben prüfen','open','workflow')}`):''}<p class="dwp-acceptance-summary">Produktionsabnahme: ${core.modules.filter(m=>verified(m.id)).length} von ${core.modules.length} Modulen GRÜN. ${window.DWPRemote?.active?'Offene Prüfungen stehen am jeweiligen Modul.':'Im lokalen Testbetrieb werden keine Produktionsfreigaben angezeigt.'}</p><label>Modul suchen<input id="dwp-module-search" type="search" placeholder="z. B. Aufmaß, Rechnung, Gutachten" value="${esc(search)}"></label><div class="module-grid dwp-module-grid">${core.modules.map((m,i)=>`<article class="module-card" data-dwp-card data-name="${esc(m.name.toLocaleLowerCase('de'))}"><span class="eyebrow">${String(i+1).padStart(2,'0')} · ${m.scope==='global'?'Stammdaten':'Projektakte'}</span><h3>${esc(m.name)}</h3><p>${verificationBadge(m.id)}</p><p class="dwp-module-reason">${esc(verified(m.id)?'Produktiv abgenommen am '+window.DWPVerification.modules[m.id].checkedAt:window.DWPVerification?.modules[m.id]?.remaining || 'Dokumentierte Produktions- und Geräteabnahme ausstehend.')}</p><p>${db.list(m.id).length} gespeicherte Vorgänge${['imports','pricelists','correspondence','documents','tenders','acceptance','efb'].includes(m.id)?' · Spezialfunktionen in Entwicklung':''}</p>${btn('Öffnen','open',m.id)}</article>`).join('')}</div>`);
    filterModules();
    setTimeout(dashboardAlerts,0);
  }
  function searchRecords(query) {
    if(state.unsavedChanges && !confirm('Ungespeicherte Eingaben verwerfen und Suche öffnen?'))return;
    const value=query.trim().toLocaleLowerCase('de');if(!value)return;
    const matches=db.data.records.filter(r=>JSON.stringify(r.data).toLocaleLowerCase('de').includes(value));
    current='search';state.currentView='search';
    shell('Suche im gemeinsamen Bestand',panel(`Ergebnisse für „${query.trim()}“`,table(['Vorgang','Bereich','Projekt','Status','Aktion'],matches.map(r=>[esc(names(r.id)),esc(core.definitions[r.module].name),esc(db.get(r.projectId)?.data.name || 'Stammdaten'),esc(r.status),btn('Öffnen','search-open',r.id)]))));
  }
  function filterModules() {main.querySelectorAll('[data-dwp-card]').forEach(c=>{c.hidden=!c.dataset.name.includes(search.toLocaleLowerCase('de'));});}
  function optionsFor(type) {
    const mod={customer:'customers',position:'lv',material:'materials',employee:'personnel',offer:'offers',purchase:'purchase',invoice:'invoices',subcontract:'subcontracts'}[type];
    if(type==='record')return db.data.records.filter(r=>r.projectId===db.data.selectedProject || !r.projectId);
    return core.sortRecords(mod,db.list(mod)).filter(r=>!['material','offer'].includes(type)||r.status==='Freigegeben');
  }
  function input(f,value) {
    const attr=`name="${f.key}" ${f.required?'required':''}`;
    if(f.type==='contacts')return `<textarea ${attr} rows="4" placeholder="Max Muster | Bauleitung | max@example.de | 0421 123456">${esc(Array.isArray(value)?value.map(c=>[c.name,c.role,c.email,c.phone].join(' | ')).join('\n'):value || '')}</textarea>`;
    if(f.key==='recipient') {
      const customer=db.get(db.project()?.data.customerId)?.data;
      const contacts=[...(customer?.email?[{name:customer.contact || customer.name,role:customer.contactRole,email:customer.email}]:[]),...(customer?.contacts || [])].filter(c=>c.email);
      return `<input ${attr} type="email" list="dwp-contact-emails" value="${esc(value || '')}"><datalist id="dwp-contact-emails">${contacts.map(c=>`<option value="${esc(c.email)}">${esc(c.name)} · ${esc(c.role)}</option>`).join('')}</datalist>`;
    }
    if(f.type==='checkbox') return `<input ${attr} type="checkbox" ${value?'checked':''}>`;
    if(f.type==='textarea') return `<textarea ${attr} rows="3">${esc(value)}</textarea>`;
    if(f.type==='select') return `<select ${attr}>${f.blank?`<option value="" ${value?'':'selected'}>Nicht angegeben</option>`:''}${f.options.map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
    if(['customer','position','material','employee','offer','purchase','invoice','subcontract','record'].includes(f.type)) return `<select ${attr}><option value="">Bitte auswählen</option>${optionsFor(f.type).map(r=>`<option value="${esc(r.id)}" ${r.id===value?'selected':''}>${esc(names(r.id))}</option>`).join('')}</select>`;
    return `<input ${attr} type="${f.type==='number'?'text':f.type}" ${f.type==='number'?'inputmode="decimal"':''} value="${esc(value ?? '')}">`;
  }
  function defaults(module) {
    return {date:core.berlinDay(),unit:'m²',qty:1,length:1,width:1,factor:1,consumption:1,tax:19,rate:db.data.settings.wage,phase:'Erfassung',...(module==='customers'?{country:'DE'}:{}),productiveHours:db.data.settings.capacity?.productiveHours || 1,...(module==='lv'?{useNuMarkup:true,subcontractMarkup:15}:{})};
  }

  function recordForm(mod) {
    const r=editing?db.get(editing):null, values=r?.pendingPrice?.data || r?.data || (mod.id==='lv' && lvPrefill?{...defaults('lv'),...lvPrefill}:mod.id==='knowledge' && knowledgePrefill?{...defaults('knowledge'),...knowledgePrefill}:defaults(mod.id));
    if(mod.id==='lv')lvPrefill=null;
    if(mod.id==='knowledge')knowledgePrefill=null;
    const priceReview=mod.id==='materials' && r?.pendingPrice?`<div class="field-span dwp-panel"><p>Bisheriger Preis: <strong>${money(r.data.price)} / ${esc(r.data.unit)}</strong>. Importvorschlag: <strong>${money(values.price)} / ${esc(values.unit)}</strong>.</p><label><input type="checkbox" name="approveImportedPrice"> Ich habe den Importpreis und meine Änderungen geprüft und bestätige die Übernahme bei Status „Freigegeben“.</label></div>`:'';
    const fields=mod.fields.map(f=>{
      const material=f.key.match(/^materialName([1-4])$/);
      if(mod.id==='lv' && material){const i=material[1];return `<fieldset class="field-span dwp-blanko-material"><legend>Material ${i}</legend>${mod.fields.filter(item=>new RegExp('^material(Name|Price|Cut|Waste|Minutes)'+i+'$').test(item.key)).map(item=>field(item.label,input(item,values[item.key]))).join('')}</fieldset>`;}
      if(mod.id==='lv' && /^material(Price|Cut|Waste|Minutes)[1-4]$/.test(f.key))return '';
      return field(f.label,input(f,values[f.key]));
    }).join('');
    return panel(r?'Vorgang bearbeiten':'Vorgang anlegen',`${mod.id==='lv'?`<p>${btn('Vorlage 03/25 · vier Materialien · 62 €/h','blanko-prepare')} · Eingaben werden erst mit „Speichern“ übernommen. Zuschläge separat prüfen.</p>${catalogPicker()}`:''}<form id="dwp-record" class="quick-form"><input type="hidden" name="module" value="${esc(mod.id)}">${priceReview}${fields}${field('Status',`<select name="status">${core.statuses.map(s=>`<option ${s===(r?.status || 'Neu')?'selected':''}>${esc(s)}</option>`).join('')}</select>`)}${field('Verantwortlich',`<input name="owner" value="${esc(r?.owner || '')}" placeholder="Name / Rolle">`)}${field('Rückmeldefrist',`<input name="due" type="date" value="${esc(r?.due)}">`)}<div class="field-span dwp-actions"><button class="button button-primary" type="submit">Speichern</button>${r?btn('Bearbeitung abbrechen','cancel'):''}</div></form>`);
  }
  function prepareBlanko() {
    const form=main.querySelector('#dwp-record');
    if(!form || form.elements.module.value!=='lv')throw Error('Bitte eine LV-Position öffnen.');
    if(form.elements.materialId.value || core.num(form.elements.material.value))throw Error('Der pauschale Materialansatz oder Materialartikel ist noch belegt. Bitte zuerst prüfen und durch die vier Einzelansätze ersetzen.');
    form.elements.useDetailedMaterials.checked=true;
    form.elements.useEfbRates.checked=true;
    form.elements.efbWage.value='62';
    state.unsavedChanges=true;updateLiveContribution();
    form.querySelector('.dwp-blanko-material').scrollIntoView({block:'start'});
    form.elements.materialName1.focus({preventScroll:true});
    notice('Vier Materialansätze und 62 €/h vorbereitet. Zuschläge prüfen und speichern.');
  }
  // ---- Modul 09: Leistungskatalog mit Preisliste V8 ----
  const v8Data=()=>window.DWPPreislisteV8;
  function loadV8() {
    if(v8Data())return Promise.resolve(v8Data());
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='/preisliste-v8.js?v=1';
      script.onload=()=>v8Data()?resolve(v8Data()):reject(Error('Preisliste V8 konnte nicht gelesen werden.'));
      script.onerror=()=>reject(Error('Preisliste V8 konnte nicht geladen werden. Bitte Verbindung prüfen und erneut versuchen.'));
      document.head.append(script);
    });
  }
  const isV8=r=>/preisliste V8/i.test(r.data.source || '');
  const v9Data=()=>window.DWPPreislisteV9;
  function loadV9() {
    if(v9Data())return Promise.resolve(v9Data());
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='/preisliste-v9.js?v=1';
      script.onload=()=>v9Data()?resolve(v9Data()):reject(Error('Preisliste V9 konnte nicht gelesen werden.'));
      script.onerror=()=>reject(Error('Preisliste V9 konnte nicht geladen werden. Bitte Verbindung prüfen und erneut versuchen.'));
      document.head.append(script);
    });
  }
  const DWP_BASIS={wageBase:37.5,wageFactor:1.85,wage:69.38,agk:0,profit:10};
  function servicesImportPanel(list) {
    const present=list.filter(isV8).length,s=db.data.settings;
    const sameBasis=Number(s.wage)===DWP_BASIS.wage && Number(s.agk)===DWP_BASIS.agk && Number(s.profit)===DWP_BASIS.profit,v9present=list.filter(r=>/^V9-/.test(r.data.number || '')).length;
    return panel('Dach-Kalkulationspreisliste V8',`<p>93 Positionen aus 18 Leistungsbereichen (Stand 11.09.2026): Katalognummer, Kurz- und Langtext, Einheit, Zeitwert, Material-EK und Zusatzkosten. Erneutes Einspielen ergänzt nur fehlende Katalognummern; vorhandene Werte, eigene Bausteine und Freigaben bleiben unverändert.</p><p>${present?`<strong>${present} V8-Bausteine im Katalog.</strong>`:'<strong>Noch nicht eingespielt.</strong>'} Kalkulationsbasis aktuell: ${money(s.wage)}/h · AGK ${esc(s.agk)} % · W+G ${esc(s.profit)} %. ${s.wageBase?`(Lohn ${money(s.wageBase)} × Faktor ${esc(String(s.wageFactor).replace('.',','))}) `:''}${sameBasis?'Entspricht der DWP-Kalkulationsbasis.':'DWP-Kalkulationsbasis (bestätigt 09.12.2026): Lohn 37,50 € × Faktor 1,85 = 69,38 €/h, AGK 0 %, W+G 10 %. Die V8-Referenz-EP der Preisliste beruhen auf 57,53 €/h.'}</p><p>Richtwerte: Zeitwerte gegen ZVDH-Zeitwerte (5. Auflage) abgleichen, Material-EK je Projekt auf Rabatt, Fracht, Mindermengen und Verschnitt prüfen.</p><div class="dwp-actions">${btn(present?'Preisliste V8 erneut einspielen':'Preisliste V8 einspielen','services-v8','',true)}${sameBasis?'':btn('Kalkulationsbasis 69,38 €/h übernehmen','services-v8-basis')}${btn(v9present?'Referenzpreise V9 erneut einspielen':'Referenzpreise V9 einspielen','services-v9')}</div><p>Referenzpreise V9 (21 Positionen, Stand 28.11.2026): Flachdach, Absturzsicherung und Klempner als Angebots-EP mit offener Quelle „Ref. A – Fremdangebot früherer Arbeitgeber“, Sockelabdichtung als Vorlage ohne EP. Sie kommen auf <strong>Prüfung</strong> und ohne Zeitwert/Material an; der Referenz-EP ist nur Vergleichswert. ${v9present?`<strong>${v9present} V9-Bausteine im Katalog.</strong>`:''}</p>`);
  }
  function servicesCatalogPanel(list) {
    if(!list.length)return panel('Leistungskatalog','<p>Noch keine Leistungsbausteine. Preisliste V8 einspielen oder oben eigene Bausteine anlegen.</p>');
    const rows=list.map(r=>{const d=r.data,e=db.serviceEp(r),v8=isV8(r)?v8Data()?.rows.find(x=>x.number===d.number):null;
      return `<tr data-catalog-row data-catalog-search="${esc([d.number,d.group,d.title,d.text].join(' ').toLocaleLowerCase('de'))}"><td><strong>${esc(d.number || '–')}</strong><small>${esc(d.group || '')}</small></td><td><strong>${esc(d.title)}</strong><small>${esc(d.text)}</small></td><td>${esc(d.unit)}</td><td>${esc(String(d.minutes || 0).replace('.',','))}</td><td>${money(d.material)}</td><td>${money(d.equipment)}</td><td><strong>${money(e.ep)}</strong>${v8?`<small>V8: ${money(v8.ep)}</small>`:''}${d.refEp?`<small>Referenz: ${money(d.refEp)}</small>`:''}${r.status!=='Freigegeben'?`<small>${esc(r.status)}</small>`:''}</td><td>${btn('Ins LV','service-lv',r.id,true)}${btn('Bearbeiten','edit',r.id)}</td></tr>`;}).join('');
    return panel('Leistungskatalog',`<p>EP aktuell = (Minuten / 60 × Kalkulationslohn + Material + Zusatz) × (1 + AGK) × (1 + W+G). „Ins LV“ legt im gewählten Projekt eine neue LV-Position mit diesen Werten an; Menge und Positionsnummer dort eintragen.</p><label>Katalog durchsuchen<input id="dwp-catalog-filter" type="search" placeholder="z. B. FPO, Attika, 0140, Fallrohr" autocomplete="off"></label><p id="dwp-catalog-feedback" aria-live="polite"></p><div class="table-wrap"><table><thead><tr><th>Nr. / Bereich</th><th>Leistung</th><th>Einheit</th><th>Min.</th><th>Material</th><th>Zusatz</th><th>EP netto</th><th>Aktion</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  }
  function catalogPicker() {
    const list=core.sortRecords('services',db.list('services'));
    if(!list.length)return `<p>Leistungskatalog leer. ${btn('Preisliste V8 einspielen','open','services')}</p>`;
    const groups=new Map();for(const r of list){const g=r.data.group || 'Eigene Bausteine';if(!groups.has(g))groups.set(g,[]);groups.get(g).push(r);}
    return `<div class="dwp-panel dwp-catalog-pick"><label>Aus Leistungskatalog übernehmen<select id="dwp-catalog-pick"><option value="">Baustein wählen …</option>${[...groups].map(([g,rs])=>`<optgroup label="${esc(g)}">${rs.map(r=>`<option value="${esc(r.id)}">${esc((r.data.number?r.data.number+' · ':'')+r.data.title+' ('+r.data.unit+')')}</option>`).join('')}</optgroup>`).join('')}</select></label>${btn('Zeitwert, Material und Zusatz eintragen','catalog-apply')}<p>Übernimmt Minuten, Material und Zusatzkosten in diese Position. Leere Felder Leistungstext, Einheit und Gliederung werden mit befüllt; Positionsnummer und Menge bleiben unverändert.</p></div>`;
  }
  function nextLvNumber() {
    const used=new Set(db.list('lv').map(r=>r.data.number));let n=db.list('lv').length+1,number;
    do{number=String(n++).padStart(3,'0');}while(used.has(number));
    return number;
  }
  function applyCatalog() {
    const form=main.querySelector('#dwp-record'),id=main.querySelector('#dwp-catalog-pick')?.value;
    if(!form || form.elements.module.value!=='lv')throw Error('Bitte eine LV-Position öffnen.');
    if(!id)throw Error('Bitte zuerst einen Baustein aus dem Leistungskatalog wählen.');
    const v=db.serviceLvValues(id),e=form.elements,hints=[];
    for(const k of ['minutes','material','equipment'])e[k].value=String(v[k]).replace('.',',');
    if(!e.text.value.trim())e.text.value=v.text;
    if(!e.groupPath.value.trim())e.groupPath.value=v.groupPath;
    if(!e.unit.value.trim())e.unit.value=v.unit;
    else if(e.unit.value.trim()!==v.unit)hints.push(`Einheit abweichend: Position ${e.unit.value.trim()}, Katalog ${v.unit}. Werte umrechnen.`);
    if(e.materialId?.value)hints.push('Ein Materialartikel ist gewählt; dessen Preis hat Vorrang vor dem Materialansatz.');
    if(e.useDetailedMaterials?.checked)hints.push('Vier Materialansätze sind aktiv; der pauschale Materialansatz wird dann nicht verwendet.');
    state.unsavedChanges=true;updateLiveContribution();
    notice(`Katalogwerte ${v.catalogRef} eingetragen. ${hints.join(' ')} Mit „Speichern“ übernehmen.`);
  }
  function lvTreePanel() {
    const tree=db.lvTree();
    const renderNode=node=>{
      const positionRows=node.positions.map(p=>`<li class="dwp-lv-position" data-lv-position="${esc(p.id)}"><span><strong>${esc(p.number)}</strong> · ${esc(p.text)}</span><span>${esc(p.qty)} ${esc(p.unit)} · ${esc(p.kind || 'Hauptleistung')} · ${money(p.gp)}</span></li>`).join('');
      return `<li class="dwp-lv-node" data-lv-level="${node.level}" data-lv-path="${esc(node.path)}"><details open><summary><strong>${esc(node.label)}</strong> <span>Ebene ${node.level} · Zwischensumme netto ${money(node.net)}</span></summary>${positionRows?`<ul class="dwp-lv-positions">${positionRows}</ul>`:''}${node.children.length?`<ul class="dwp-lv-branches">${node.children.map(renderNode).join('')}</ul>`:''}</details></li>`;
    };
    return panel('Hierarchischer LV-Baum',`<p>Bis zu fünf aufklappbare Titelstufen. Die Zwischensumme einer Gruppe enthält ihre Untergruppen bereits; sie wird nicht erneut zum Gesamtbetrag addiert. Bedarfs- und Alternativpositionen erscheinen zur Prüfung, jedoch nicht in den Grundsummen.</p>${tree.length?`<ul class="dwp-lv-branches" aria-label="LV-Titelhierarchie">${tree.map(renderNode).join('')}</ul>`:'<p>Für dieses Projekt sind noch keine LV-Positionen vorhanden.</p>'}`);
  }
  // ---- Modul 33: Normen- und Regelwerksregister (nur Metadaten, keine Normtexte) ----
  const normData=()=>window.DWPNormenregister;
  // Modul 06: Regelwerks-Checkliste aus den LV-Texten (lv-pruefhilfe.js + Normenregister Modul 33).
  function regelwerkPanel() {
    const hilfe=window.DWPLvPruefhilfe,rows=normData()?.rows || [];
    if(!hilfe || !db.project())return '';
    const groups=hilfe.regelwerk(db.list('lv').map(r=>({number:r.data.number,text:r.data.text,section:r.data.section,groupPath:r.data.groupPath,materialName:db.get(r.data.materialId)?.data.name})),rows);
    const intro='<p>Aus den Leistungstexten erkennt DWP die betroffenen Themen und stellt vorab die passenden Regeln aus dem Normen- und Regelwerksregister (Modul 33) zusammen: VOB, BGB, DIN-Normen, ZVDH-Fachregeln mit Flachdachrichtlinie sowie DGUV-Vorschriften und Arbeitsschutzregeln. So weiß der Bearbeiter vor der Kalkulation, worauf es ankommt. Volltexte bleiben beim Herausgeber; die Checkliste ersetzt keine fachliche Einzelprüfung.</p>';
    if(!groups.length)return panel('Regelwerks-Checkliste zum LV',intro+'<p>Noch keine LV-Positionen mit Leistungstext im Projekt.</p>');
    const entry=e=>`${e.quelle?`<a href="${esc(e.quelle)}" target="_blank" rel="noopener noreferrer">${esc(e.kennung)}</a>`:esc(e.kennung)}<br><small>${esc([e.titel,e.ausgabe || 'Ausgabe prüfen',e.status].filter((v,i,a)=>v && a.indexOf(v)===i).join(' · '))}</small>`;
    return panel('Regelwerks-Checkliste zum LV',intro+table(['Thema','Positionen','Zu beachten'],groups.map(g=>[esc(g.topic),esc(g.positions.filter(Boolean).join(', ')),g.entries.map(entry).join('<br>')]))+`<div class="dwp-actions">${btn('Normenregister öffnen','open','knowledge')}</div>`);
  }
  const normStatusClass=n=>!n.belegt?'status-amber':/Entwurf|Überarbeitung|Novelle|Neufassung|abgleichen|Abgleich/i.test(n.status)?'status-amber':'status-green';
  const normDate=v=>{const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?`${m[3]}.${m[2]}.${m[1]}`:String(v||'');};
  function normOutdated(list) {
    const data=normData();if(!data)return [];
    const hits=[];
    for(const r of list){
      const text=[r.data.title,r.data.source,r.data.edition].join(' ');
      for(const n of data.rows){
        if(!n.belegt || !/^\d{4}-\d{2}$/.test(n.ausgabe))continue;
        const key=n.kennung.split(' ').slice(0,2).join(' ');
        if(!new RegExp('(^|[^0-9A-Za-z])'+key.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&')+'(?![0-9])').test(text))continue;
        const edition=String(r.data.edition || '');
        const old=(edition.match(/\b(19|20)\d{2}-\d{2}\b/g) || []).filter(e=>e!==n.ausgabe);
        if(old.length && !edition.includes(n.ausgabe))hits.push({record:r,norm:n,found:old.join(', ')});
      }
    }
    return hits;
  }
  function knowledgeRegisterPanel(list) {
    const data=normData();
    if(!data)return panel('Normen- und Regelwerksregister','<p>Register konnte nicht geladen werden. Seite neu laden.</p>');
    const open=data.rows.filter(n=>!n.belegt).length,changing=data.rows.filter(n=>n.belegt && normStatusClass(n)==='status-amber').length;
    const groups=data.gruppen.map(g=>`<option value="${esc(g)}">${esc(g)}</option>`).join('');
    const rows=data.rows.map(n=>`<tr data-norm-row data-norm-group="${esc(n.gruppe)}" data-norm-search="${esc([n.kennung,n.titel,n.gruppe,n.status,n.hinweis,n.merkblatt?'Merkblatt PDF':''].join(' ').toLocaleLowerCase('de'))}"><td><strong>${esc(n.kennung)}</strong><small>${esc(n.titel)}</small></td><td>${esc(n.ausgabe || '–')}${n.ersetzt?`<small>ersetzt ${esc(n.ersetzt)}</small>`:''}</td><td><span class="status-pill ${normStatusClass(n)}">${esc(n.belegt?n.status:'Ausgabe prüfen')}</span>${n.hinweis?`<small>${esc(n.hinweis)}</small>`:''}</td><td>${n.quelle?`<a href="${esc(n.quelle)}" target="_blank" rel="noopener">${esc(n.quelleName || 'Quelle')}</a>`:'–'}${n.merkblatt?`<a class="dwp-norm-merkblatt" href="${esc(n.merkblatt)}" target="_blank" rel="noopener">DWP-Merkblatt (PDF)</a>`:''}<small>geprüft ${esc(normDate(n.geprueft))} · ${esc(n.bezug)}</small></td><td>${btn('Ins Projekt','norm-project',n.id)}</td></tr>`).join('');
    const outdated=normOutdated(list);
    const warn=outdated.length?`<div class="dwp-panel"><p><strong>${outdated.length} Projektverweis${outdated.length===1?'':'e'} mit älterer Fassung:</strong></p><ul>${outdated.map(h=>`<li>${esc(h.record.data.title || h.norm.kennung)}: erfasst ${esc(h.found)}, aktuell ${esc(h.norm.kennung)} Ausgabe ${esc(h.norm.ausgabe)} ${btn('Bearbeiten','edit',h.record.id)}</li>`).join('')}</ul><p>Ältere Fassung kann vertraglich vereinbart sein – fachlich entscheiden, nicht automatisch ändern.</p></div>`:'';
    return panel('Normen- und Regelwerksregister',`<p>${data.rows.length} Normen, Fachregeln und Vorschriften für Dach, Abdichtung, Klempner, VOB, Energie, Arbeitsschutz und Baurecht · Registerstand ${esc(normDate(data.geprueft))} · ${data.rows.length-open} Ausgaben belegt · ${open} noch zu bestätigen · ${changing} mit laufender Änderung.</p><p>Nur Kennung, Ausgabe, Status und eigene Kurzhinweise – keine Normtexte. Volltexte über DIN Media, ZVDH-Regelwerk oder Herausgeber. Der Monatscheck schlägt Aktualisierungen vor; übernommen wird erst nach Freigabe.</p>${warn}<div class="quick-form"><div><label>Register durchsuchen<input id="dwp-norm-filter" type="search" placeholder="z. B. 18531, Asbest, VOB, Entwurf" autocomplete="off"></label></div><div><label>Bereich<select id="dwp-norm-group"><option value="">Alle Bereiche</option>${groups}</select></label></div></div><p id="dwp-norm-feedback" aria-live="polite"></p><div class="table-wrap"><table><thead><tr><th>Regel</th><th>Ausgabe</th><th>Status / Hinweis</th><th>Fundstelle</th><th>Aktion</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  }
  function filterNorms() {
    const term=(main.querySelector('#dwp-norm-filter')?.value || '').trim().toLocaleLowerCase('de'),group=main.querySelector('#dwp-norm-group')?.value || '';
    const rows=[...main.querySelectorAll('[data-norm-row]')],words=term.split(/\s+/).filter(Boolean);let matches=0;
    rows.forEach(row=>{const visible=(!group || row.dataset.normGroup===group) && words.every(w=>row.dataset.normSearch.includes(w));row.hidden=!visible;if(visible)matches++;});
    const feedback=main.querySelector('#dwp-norm-feedback');if(feedback)feedback.textContent=term || group?`${matches} von ${rows.length} Einträgen.`:'';
  }
  function records(mod) {
    const list=core.sortRecords(mod.id,db.list(mod.id));
    const rows=list.map(r=>[
      `<strong>${esc(names(r.id))}</strong><small>${esc(r.id.slice(0,8))}</small>`,
      `<span class="status-pill ${r.status==='Freigegeben'?'status-green':'status-grey'}">${esc(r.status)}</span>`,
      esc(r.owner),esc(r.due),`${btn(r.pendingPrice?'Importpreis prüfen':'Bearbeiten','edit',r.id)}${btn('Drucken / PDF','print',r.id)}${['documents','defects','expert','acceptance','diary'].includes(mod.id)?btn('Datei / Foto','attach',r.id):mod.id==='incoming'?btn('Beleg-PDF / Foto','attach',r.id):''}${['acceptance','times'].includes(mod.id)?btn(`Unterschrift${r.signatures?.length?' ('+r.signatures.length+')':''}`,'signature',r.id):''}${mod.id==='services'?btn('Ins LV','service-lv',r.id):''}${r.importFinding && r.status!=='Erledigt'?btn('Wandlung prüfen','convert-import',r.id):''}`
    ]);
    let summary='';
    if(mod.id==='customers')summary=panel('Kundenübersicht und Projektbezug',`<p>Je Kunde: Anschrift, verknüpfte Projekte sowie freigegebene Angebote, Rechnungen und Zahlungen aus den sichtbaren Projekten. Offene Beträge stammen ausschließlich aus freigegebenen Rechnungen und Zahlungen.</p>${list.length?table(['Kundennr.','Kunde / Anschrift','Projekte','Angebote','Rechnungen brutto','Bezahlt','Offen'],list.map(r=>{const o=db.customerOverview(r.id);return [esc(o.customerNumber || 'Wird beim nächsten Speichern vergeben'),`<strong>${esc(o.name)}</strong>${o.address.length?'<br>'+o.address.map(esc).join('<br>'):''}`,o.projects.length?o.projects.map(p=>`${esc(p.name)} (${esc(p.phase)})`).join('<br>'):'Kein Projekt',`${o.offers} · ${money(o.offerNet)} netto`,`${o.invoices} · ${money(o.gross)}`,money(o.paid),money(o.outstanding)];})):'<p>Noch keine Kunden erfasst.</p>'}`);
    if(mod.id==='projects')summary=panel('Aktuelle Projekte',`<p>Projekt gedrückt halten oder nach links wischen, dann „Löschen“ wählen. Danach dreimal Ja bestätigen.</p>${projectGestureRows()}`);
    if(mod.id==='contract')summary=panel('Automatische LV-Datenprüfung',`<p>Prüft Mengen, Einheiten (Pauschale, Stück), Gliederung, Nachtragsnummern, Kostenansätze, Deckung, doppelte Leistungstexte, Wahlgruppen und Bedarfspositionen. Im Leistungstext werden bauseitige Leistungen, Leitfabrikat/Gleichwertigkeit, Abrechnung nach Aufwand und pauschale Einschlussformulierungen erkannt. Dazu prüft DWP die Werkstoffe aller Positionen auf Verträglichkeit, z. B. PVC-P-Bahn und Bitumen, PVC-P auf EPS/XPS, Teer und Bitumen sowie Kupfer mit Zink oder Aluminium. Befunde sind Hinweise zur Rückfrage, keine rechtliche Bewertung, und können einzeln als Rückfrage gespeichert werden. Ändert sich die Position oder die Kalkulationsbasis, erscheint „Prüfung erneuern“. Vertragstexte und Fachregeln werden anhand der angegebenen Quelle separat geprüft.</p>${table(['Position','Befund','Rückfrage','Aktion'],db.contractReview().map(f=>[esc(f.number),esc(f.finding),esc(f.question),esc(f.reviewState)+' '+btn('Rückfrage anlegen','contract-finding',f.positionId+'/'+f.code)]))}`)+regelwerkPanel();
    if(mod.id==='lv') summary=lvTreePanel()+panel('LV-Gliederung und Zwischensummen',`<p>Gliederung je Position als Gewerk / Titel / Abschnitt erfassen. Übergeordnete Summen enthalten ihre Unterabschnitte; sie werden nicht zusätzlich zur Kalkulationssumme addiert.</p>${table(['Gliederung','Ebene','Positionen','Netto'],db.lvGroups().map(g=>[esc(g.path),esc(g.level),esc(g.positions),money(g.net)]))}`);
    if(mod.id==='measurements') summary=panel('Freigegebenes Aufmaß und Abweichung',table(['Position','LV-Menge','Aufmaß','Differenz'],db.list('lv').map(r=>[esc(r.data.number),`${r.data.qty} ${esc(r.data.unit)}`,`${db.measured(r.id)} ${esc(r.data.unit)}`,esc(core.round(db.measured(r.id)-r.data.qty))])));
    if(mod.id==='operating') summary=panel('Kosten je produktiver Stunde',table(['Kostenansatz','€/h'],list.map(r=>[esc(r.data.title),money(r.data.annualCost/r.data.productiveHours)])));
    if(mod.id==='operating') {
      const c=db.data.settings.capacity || {year:new Date().getFullYear(),headcount:1,weeklyHours:40,leaveDays:30,sickDays:0,trainingDays:0,nonproductivePercent:0,holidayDates:''};
      summary+=panel('Jährliche Produktivstunden',`<p>Fünftagewoche Montag–Freitag. Urlaub, Krankheit und Schulung je Vollzeitkraft; Personalanzahl als Vollzeitäquivalente. Feiertage des jeweiligen Standorts ausdrücklich eintragen. Wochenenden und doppelte Feiertage werden nicht mehrfach abgezogen.</p><form id="dwp-capacity" class="quick-form">${[['year','Jahr'],['headcount','Vollzeitäquivalente'],['weeklyHours','Wochenstunden'],['leaveDays','Urlaubstage'],['sickDays','Krankheitstage'],['trainingDays','Schulungstage'],['nonproductivePercent','Sonstiger unproduktiver Anteil %']].map(([key,label])=>field(label,`<input name="${key}" inputmode="decimal" value="${esc(c[key])}" required>`)).join('')}${field('Feiertage YYYY-MM-DD (eine Zeile je Datum)',`<textarea name="holidayDates" rows="5">${esc(c.holidayDates)}</textarea>`)}<button class="button button-primary" type="submit">Produktivstundenmodell speichern</button></form>${c.productiveHours?`<p>Kalenderwerktage ${c.weekdays} · Feiertage an Werktagen ${c.holidayDays} · verfügbare Arbeitstage je Kraft ${c.availableDays} · <strong>${c.productiveHours} produktive Stunden gesamt</strong></p>`:''}`);
    }
    if(mod.id==='operating')summary+=panel('Kalkulationsbasis übernehmen',`<p>Freigegebene Kosten je produktiver Stunde werden addiert und als Vollkostensatz übernommen. Der AGK-Zuschlag wird dabei auf 0 gesetzt. Dieselben Kosten nicht mehrfach erfassen.</p>${btn('Vollkostensatz übernehmen','operating-rate')}`);
    if(mod.id==='materials') {
      const o=db.materialOverview(),records=Object.fromEntries(list.map(r=>[r.id,r]));
      const usage=m=>m.usage.length?m.usage.map(u=>`${esc(u.number)} · ${esc(u.text)} (${esc(String(u.qty).replace('.',','))} ${esc(u.unit)})`).join('<br>'):(db.data.selectedProject?'Im Projekt nicht verwendet':'Kein Projekt gewählt');
      summary=panel('Preisbindung und Systemprüfung',`<p>Preisbindung gilt einschließlich des angegebenen Tages. Ohne Enddatum ist keine Preisbindung dokumentiert. Eine Systemzuordnung benötigt einen Eignungsnachweis zum konkreten Aufbau. <strong>Sperrende Prüfungen</strong> blockieren neue Angebotsfassungen mit diesem Artikel; <strong>Hinweise</strong> (Bindung endet in 14 Tagen, Preissprung ab 10 %, fehlende Bindung oder Unterlage) sperren nicht.</p><p>Stand ${esc(o.asOf)}: ${o.counts.blocking} Artikel mit sperrender Prüfung · ${o.counts.expiring} Preisbindungen enden in 14 Tagen · ${o.counts.jumps} Preissprünge.</p><div class="dwp-actions">${btn('Prüfliste als CSV','material-csv')}</div>${table(['Artikel / Nummer','Lieferant / Quelle','Preis / Preisstand','Preisbindung','System','Herstellerunterlage','Sperrende Prüfung','Hinweise','Verwendung im Projekt'],o.rows.filter(m=>records[m.id]).map(m=>{const r=records[m.id];return [`${esc(m.name)}<br>${esc(m.article)}`,`${esc(m.supplier)}<br>${esc(r?.data.source || '')}`,`${money(m.price)} / ${esc(m.unit)}<br>${esc(m.priceDate)}${m.change===null?'':`<br>${m.change>0?'+':''}${esc(String(m.change).replace('.',','))} % zum Vorpreis`}`,esc(m.validUntil || 'Keine Preisbindung dokumentiert'),`${esc(m.system)}<br>${esc(m.compatibility || 'Keine Systemprüfung dokumentiert')}`,r?.data.documentUrl?`<a href="${esc(r.data.documentUrl)}" target="_blank" rel="noopener noreferrer">Herstellerunterlage</a><br>${esc(r.data.documentEdition)}`:'Keine Unterlage hinterlegt',esc(m.blocking.join('; ') || 'Keine'),esc(m.hints.join('; ') || '—'),usage(m)];}))}`)+(o.systems.length?panel('Systemübersicht',`<p>Ein System gilt erst als nachgewiesen, wenn jeder zugeordnete Artikel einzeln „Geeignet laut Nachweis“ ist. Die fachliche Prüfung des Aufbaus bleibt beim Verantwortlichen.</p>${table(['System','Artikel','Nachgewiesen','Offen','Nicht geeignet','Stand'],o.systems.map(g=>[esc(g.system),esc(g.materials.join(', ')),esc(g.suitable),esc(g.open),esc(g.unsuitable),esc(g.state)]))}`):'')+panel('Preishistorie',table(['Artikel','Aktuell','Vorherige Preisstände'],list.map(r=>[esc(r.data.name),money(r.data.price),esc((r.history || []).slice(-2).map(p=>`${p.priceDate}: ${money(p.price)}; Bindung: ${p.validUntil || 'nicht dokumentiert'}; ${p.source}`).join(' · '))])));
    }
    if(mod.id==='energy') summary=panel('Variantenvergleich',table(['Bauteil','ΔU × Fläche (W/K)'],list.map(r=>[esc(r.data.component),esc(core.round((r.data.uBefore-r.data.uAfter)*r.data.area))]))+'<p>Dies ist ein Bauteilvergleich, kein Energieausweis und kein Förderfähigkeitsnachweis.</p>');
    if(['purchase','logistics'].includes(mod.id))summary+=panel('Materialbedarf und Lieferstand',table(['Artikel','Bedarf','Bestellt','Geliefert','Noch zu bestellen','Aktion'],db.materialDemand().map(d=>[esc(d.name),`${d.quantity} ${esc(d.unit)}`,esc(d.ordered),esc(d.delivered),esc(d.remaining),d.remaining>0?btn('Bestellentwurf anlegen','demand-purchase',d.materialId):'Bedarf gedeckt'])));
    if(['purchase','logistics'].includes(mod.id))summary+=deliveryPanel();
    if(mod.id==='suppliers')summary+=supplierOverviewPanels();
    if(['materials','suppliers'].includes(mod.id))summary+=quotePanel();
    if(mod.id==='personnel')summary+=schedulePanel();
    if(mod.id==='pricelists')summary+=priceImportPanel();
    if(mod.id==='payments')summary=bankPanel()+dunningPanels()+summary;
    if(mod.id==='incoming')summary=eInvoicePanel()+summary+payablesPanel();
    let integration='';
    const missing={pricelists:'CSV, XLSX, XLS (Excel 2.0 bis 2003) und DATANORM 4 werden mit Spaltenzuordnung, Preisberechnung und verbindlicher Vorschau übernommen. Importierte Preise müssen einzeln freigegeben werden. DATANORM 5 und Geräteabnahme sind noch offen.',correspondence:'Nachrichten werden als Entwurf geführt. Ein Versand- oder Zustellnachweis entsteht erst mit einer eingerichteten Mailanbindung.',documents:'Fotos und PDF können zugeordnet werden. Scannersteuerung und automatische OCR sind noch nicht angeschlossen.',tenders:'Vergaben mit Fundstelle und Frist können erfasst werden. Der automatische Quellenscan läuft jeden Freitag (Freitagsübersicht), freiberufliche Mandate montags und donnerstags (Mandatsmonitor, nur Administrator); die Berichte stehen unten. Passende Vergaben als Vorgang übernehmen.',acceptance:'Handschriftliche Unterschriften werden mit dem angezeigten Protokollstand gespeichert. Zentrale Originalablage und qualifizierte elektronische Signatur sind nicht angeschlossen.',personnel:'Einsatzzeiträume werden auf Doppelbelegung geprüft. Jeder Benutzer sieht im Kalender nur seine eigenen Einsätze; Administrator und Personal sehen alle. WhatsApp öffnet nur eine vorbereitete Nachricht, einen Zustellnachweis gibt es nicht. Outlook-Kalender, Feiertage und Teilzeitschichten sind noch nicht angebunden. Sensible Lohn-, Steuer- und SV-Stammdaten benötigen geschützte serverseitige Rollen.'};
    if(missing[mod.id]) integration=panel('Funktionsstand',`<p>${esc(missing[mod.id])}</p>`);
    if(mod.id==='services'){integration=servicesImportPanel(list);summary=servicesCatalogPanel(list);}
    if(mod.id==='knowledge')summary=knowledgeRegisterPanel(list)+berichte('monatscheck')+summary;
    if(mod.id==='tenders')integration+=berichte('freitag')+berichte('mandat');
    const attachments=list.flatMap(r=>(r.attachments || []).map(a=>`<li>${esc(names(r.id))} · ${esc(a.name)} ${btn('Öffnen','file',`${r.id}/${a.id}`)}</li>`));
    shell(mod.name,`${integration}${mod.id==='personnel'?calendarPanel()+feedPanel():''}${recordForm(mod)}${mod.id==='services'?'':panel('Gespeicherte Vorgänge',table(['Vorgang','Status','Verantwortlich','Frist','Aktionen'],rows))}${summary}${attachments.length?panel('Zugeordnete Dateien',`<ul>${attachments.join('')}</ul>`):''}`);
  }
  // ---- Buchhaltung: Offene Posten, Mahnwesen (Modul 29), Zahlungsausgang (Modul 28), SKR03-Journal (Modul 30) ----
  let journalRange={};
  const projectName=id=>db.get(id)?.data.name || '';
  function dunningPanels() {
    const items=db.openItems(),today=core.berlinDay(),due=items.filter(i=>i.canDun);
    const rows=items.map(i=>[`<strong>${esc(i.number)}</strong>`,`${esc(i.customer)}<small>${esc(projectName(i.projectId))}</small>`,esc(deDate(i.due)),i.daysOverdue?`<strong>${esc(i.daysOverdue)}</strong>`:'–',money(i.open),i.retentionDue?money(i.retentionDue):'–',i.costsOpen?money(i.costsOpen):'–',esc(i.level || '–')+(i.deadline?`<small>Frist ${esc(deDate(i.deadline))}</small>`:''),esc(i.canDun?i.nextLevel:i.nextLevel?'nach Fristablauf':i.open>0?'–':i.retentionDue>0?'Einbehalt anfordern':'Mahnkosten verbuchen')]);
    const options=due.map(i=>`<option value="${esc(i.invoiceId)}">${esc(i.number+' · '+i.customer+' · offen '+money(i.open)+' → '+i.nextLevel)}</option>`).join('');
    const form=due.length?`<form id="dwp-dunning" class="quick-form">${field('Rechnung',`<select name="invoiceId" required>${options}</select>`)}${field('Mahndatum',`<input type="date" name="date" value="${esc(today)}" max="${esc(today)}" required>`)}${field('Zahlungsfrist in Tagen',`<input name="days" inputmode="numeric" value="${esc(db.dunningDays())}">`)}${field('Mahngebühr EUR (nicht bei Zahlungserinnerung)',`<input name="fee" inputmode="decimal" value="${esc(String(db.data.settings.dunningFee ?? 0).replace('.',','))}">`)}<div><label><input type="checkbox" name="interest"> Verzugszinsen berechnen (§ 288 BGB: Privat Basiszins + 5, Gewerbe + 9 Prozentpunkte)</label></div><div><label><input type="checkbox" name="flatFee"> Verzugspauschale 40 EUR (nur Gewerbekunden, einmal je Rechnung)</label></div><div class="dwp-actions"><button class="button button-primary" type="submit">Mahnstufe erstellen</button></div></form><p>Stufen: Zahlungserinnerung (ohne Kosten) → 1. Mahnung → 2. Mahnung → Letzte Mahnung. Die nächste Stufe ist erst nach Ablauf der Frist möglich. Verzugszinsen laufen bei Privatkunden ab Zugang der 1. Mahnung, bei Gewerbekunden spätestens 30 Tage nach Fälligkeit. Kein Rechtsrat – im Zweifel Anwalt fragen.</p>`:'<p>Aktuell ist keine Rechnung mahnfähig.</p>';
    const history=db.data.records.filter(r=>r.module==='invoices' && r.dunnings?.length).flatMap(r=>r.dunnings.map(m=>({r,m}))).sort((a,b)=>b.m.date.localeCompare(a.m.date) || b.m.number.localeCompare(a.m.number));
    return panel('Offene Posten und Mahnwesen',`<p>Alle offenen Ausgangsrechnungen der sichtbaren Projekte. Fälligkeit = Rechnungsdatum + Zahlungsziel. Sicherheitseinbehalte werden nicht angemahnt, sondern nach Fristablauf als „Einbehalt fällig“ gemeldet.</p>${table(['Rechnung','Kunde / Projekt','Fällig','Tage überfällig','Offen','Einbehalt fällig','Mahnkosten offen','Mahnstufe','Nächster Schritt'],rows)}${form}<p>Gezahlte Mahngebühren, Verzugspauschale und Verzugszinsen unten unter „Zahlung und Kontierung“ mit der Buchungsart „Mahngebühr erhalten“ bzw. „Verzugszinsen erhalten“ buchen (höchstens der angemahnte Betrag; SKR03 ${esc(db.accounts().dunningIncome)} bzw. ${esc(db.accounts().interestIncome)}).</p>`)
      +panel('Erstellte Mahnungen',`<p>„Per E-Mail senden“ verschickt das Schreiben über das DWP-Postfach (nur nach zentraler Anmeldung, Freigabeberechtigung nötig). Der Versand wird an der Mahnung vermerkt. Für den Nachweis des Zugangs bei Letzter Mahnung zusätzlich per Post oder Einwurf-Einschreiben senden.</p>${table(['Nummer','Stufe','Rechnung','Datum','Frist','Gesamt','Versand','Aktion'],history.map(({r,m})=>[esc(m.number),esc(m.level),esc(r.data.number),esc(deDate(m.date)),esc(deDate(m.deadline)),money(m.total),(m.sent || []).map(x=>esc(x.to)+'<small>'+esc(new Date(x.at).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'}))+'</small>').join('') || '–',btn('Drucken / PDF','dunning-print',r.id+'/'+m.id)+btn('Per E-Mail senden','dunning-mail',r.id+'/'+m.id)]))}`);
  }
  // ---- E-Rechnung empfangen (Modul 28) ----
  let eInvoice=null;
  function eInvoicePanel() {
    const intro='<p>Seit 1. Januar 2025 müssen Betriebe E-Rechnungen empfangen können. Hier eine XRechnung (.xml) oder eine ZUGFeRD-/Factur-X-Rechnung (.pdf mit eingebetteter XML) einlesen. DWP prüft Pflichtangaben und Beträge und legt die Eingangsrechnung im aktuellen Projekt mit Status „Prüfung“ an; freigegeben wird wie gewohnt über „Bearbeiten“. Ein reines PDF ohne eingebettete XML ist keine E-Rechnung und wird wie bisher von Hand erfasst.</p><p>Aufbewahrung: Das Original (XML bzw. ZUGFeRD-PDF) ist der Buchungsbeleg. PDF über „Beleg-PDF / Foto“ an die Eingangsrechnung hängen, XML-Dateien in Dropbox unter /DWP/03_Buchhaltung ablegen.</p>';
    if(!db.project())return panel('E-Rechnung einlesen (XRechnung, ZUGFeRD)',intro+'<p><strong>Zuerst oben ein Projekt wählen.</strong> Die Eingangsrechnung wird dem gewählten Projekt zugeordnet.</p>');
    const form=`<form id="dwp-erechnung-read" class="quick-form">${field('E-Rechnung (.xml oder .pdf)','<input type="file" name="file" accept=".xml,.pdf,application/xml,text/xml,application/pdf" required>')}<div class="dwp-actions"><button class="button button-secondary" type="submit">Einlesen und prüfen</button></div></form>`;
    if(!eInvoice)return panel('E-Rechnung einlesen (XRechnung, ZUGFeRD)',intro+form);
    const e=eInvoice,eur=v=>v===null || v===undefined?'–':money(v);
    const rows=[['Format',esc(e.container)+(e.fileName?'<small>'+esc(e.fileName)+'</small>':'')],['Belegart',esc(e.typeName)],['Rechnungssteller',esc(e.supplier)+(e.supplierVatId?'<small>USt-IdNr. '+esc(e.supplierVatId)+'</small>':'')],['Rechnungsnummer',esc(e.number)],['Rechnungsdatum',esc(deDate(e.date))],['Fällig',esc(e.due?deDate(e.due):'–')],['Netto',eur(e.net)],['Umsatzsteuer',eur(e.tax)+(e.rate!==null?' ('+esc(String(e.rate).replace('.',','))+' %)':'')],['Brutto',`<strong>${eur(e.gross)}</strong>`],['Zahlbetrag',eur(e.payable ?? e.gross)],['IBAN',esc(e.iban || '–')],['Bestellreferenz',esc(e.orderReference || '–')]];
    const warn=e.warnings.length?`<div class="dwp-panel"><p><strong>Bitte prüfen:</strong></p><ul>${e.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>`:'<p>Pflichtangaben vorhanden, Beträge stimmen überein.</p>';
    const save=e.importable?`<form id="dwp-erechnung-save" class="quick-form"><div class="field-span"><label><input type="checkbox" name="includeInCosts" checked> Als Ist-Kosten im Projekt „${esc(db.project().data.name)}“ erfassen</label></div><div class="dwp-actions"><button class="button button-primary" type="submit">Als Eingangsrechnung zur Prüfung anlegen</button>${btn('Verwerfen','erechnung-clear')}</div></form>`:`<p><strong>Nicht automatisch übernehmbar.</strong> Bitte unten von Hand erfassen.</p><div class="dwp-actions">${btn('Verwerfen','erechnung-clear')}</div>`;
    return panel('E-Rechnung einlesen (XRechnung, ZUGFeRD)',intro+table(['Angabe','Inhalt'],rows)+warn+save);
  }
  // ---- Bankabgleich (Module 28/29) ----
  let bankStatement=null;
  function bankMatches() {
    return window.DWPBankImport.match(bankStatement,{openItems:db.openItems(),payables:db.openPayables(),booked:window.DWPBankImport.bookedRefs(db.data.records)});
  }
  function bankPanel() {
    const intro='<p>Kontoauszug der Bank einlesen: CAMT.053 als .xml oder .zip (z. B. Sparkasse/Volksbank „CAMT“) oder CSV-Export (z. B. „CSV-CAMT“). DWP ordnet Zahlungseingänge den offenen Ausgangsrechnungen und Abbuchungen den offenen Eingangsrechnungen zu. Vorausgewählt sind nur Umsätze mit Belegnummer im Verwendungszweck; bei „Nur Betrag passt“ bitte Zahler prüfen und selbst anhaken. Jeder Umsatz wird nur einmal gebucht. Die Datei bleibt auf diesem Gerät und wird nicht gespeichert.</p>';
    const form=`<form id="dwp-bank-read" class="quick-form">${field('Kontoauszug (.xml, .zip oder .csv)','<input type="file" name="file" accept=".xml,.zip,.csv,.txt,text/csv,application/xml,text/xml,application/zip" required>')}<div class="dwp-actions"><button class="button button-secondary" type="submit">Einlesen und zuordnen</button></div></form>`;
    if(!bankStatement || !window.DWPBankImport)return panel('Bankabgleich (Kontoauszug)',intro+form);
    const list=bankMatches(),count=list.filter(m=>m.bookable).length;
    const rows=list.map((m,i)=>[`<input type="checkbox" name="pick" value="${i}" aria-label="Umsatz ${i+1} buchen" ${m.bookable?(m.checked?'checked':''):'disabled'}>`,esc(deDate(m.date)),`${esc(m.name || '–')}<small>${esc(m.purpose || '')}</small>`,money(m.amount),m.target?`${esc(m.targetLabel)}<small>${esc(projectName(m.projectId))}${m.open!==undefined?' · offen '+money(m.open):''}</small>`:'–',`${esc(m.reason)}${m.confidence?'<small>'+esc(m.confidence)+'</small>':''}`]);
    return panel('Bankabgleich (Kontoauszug)',`${intro}<p>${esc(bankStatement.fileName)} · ${esc(bankStatement.format)}${bankStatement.account?' · Konto '+esc(bankStatement.account):''} · ${list.length} Umsätze${bankStatement.skipped?' · '+bankStatement.skipped+' Zeilen ohne gebuchten Umsatz übersprungen':''} · ${count} buchbar.</p><form id="dwp-bank-book">${table(['Buchen','Datum','Zahler / Empfänger, Verwendungszweck','Betrag','Zuordnung','Ergebnis'],rows)}<div class="dwp-actions"><button class="button button-primary" type="submit" ${count?'':'disabled'}>Ausgewählte Umsätze buchen</button>${btn('Anderen Auszug einlesen','bank-clear')}</div></form><p>Gebucht wird als „Zahlungseingang“ (Modul 29) bzw. „Zahlungsausgang“ (Modul 28) mit Buchungstag und Kennung im Bemerkungsfeld. Skonto, Einbehalt oder Mahnkosten danach wie gewohnt einzeln buchen.</p>`);
  }
  // Schreibvorgang lokal oder zentral; zentral nacheinander, weil der Server je Vorgang den Bestandsstand prüft.
  async function runCommand(method,args) {
    if(window.DWPRemote?.active)return window.DWPRemote.run(method,args);
    if(window.DWPRemote)throw Error('Bitte zuerst zentral anmelden.');
    return db[method](...args);
  }
  async function bookBank(indices) {
    const list=bankMatches(),before=db.data.selectedProject,errors=[];let booked=0;
    for(const i of indices) {
      const m=list[i];if(!m?.bookable)continue;
      try{selectProject(m.projectId);const [method,args]=window.DWPBankImport.command(m,state.currentUser);await runCommand(method,args);booked++;}
      catch(e){errors.push(deDate(m.date)+' '+money(m.amount)+': '+(e.message || e));}
    }
    if(before && db.get(before))selectProject(before);
    openModule('payments');
    if(booked)notice(booked+(booked===1?' Umsatz':' Umsätze')+' gebucht.');
    if(errors.length)showError(Error('Nicht gebucht: '+errors.join(' · ')));
  }
  async function mailDunning(id) {
    if(!window.DWPRemote?.active)throw Error('E-Mail-Versand nur nach zentraler Anmeldung auf www.dachwerkpro.de. Im Modultest bitte „Drucken / PDF“ verwenden.');
    const [invoiceId,dunningId]=String(id).split('/'),inv=db.get(invoiceId),m=(inv?.dunnings || []).find(d=>d.id===dunningId);
    if(!m)throw Error('Mahnung nicht gefunden.');
    const customer=db.get(db.get(inv.projectId)?.data.customerId)?.data || {};
    const suggested=inv.data.customer?.email || customer.email || '';
    if(m.sent?.length && !window.confirm(m.level+' '+m.number+' wurde bereits an '+m.sent.map(x=>x.to).join(', ')+' gesendet. Erneut senden?'))return;
    const to=window.prompt(m.level+' '+m.number+' (Gesamt '+money(m.total)+') per E-Mail senden an:',suggested);
    if(!to || !to.trim())return;
    selectProject(inv.projectId);
    notice('E-Mail wird gesendet …');
    await window.DWPRemote.run('sendDunningMail',[invoiceId,dunningId,{to:to.trim()}]);
    notice(m.level+' an '+to.trim()+' gesendet und vermerkt.');
    openModule('payments');
  }
  function payablesPanel() {
    const open=db.openPayables(),today=core.berlinDay();
    const form=open.length?`<form id="dwp-payout" class="quick-form">${field('Eingangsrechnung',`<select name="incomingId" required>${open.map(r=>`<option value="${esc(r.id)}">${esc(r.supplier+' · '+r.number+' · offen '+money(r.open))}</option>`).join('')}</select>`)}${field('Buchungsart',`<select name="kind">${core.OUTGOING_KINDS.map(k=>`<option>${esc(k)}</option>`).join('')}</select>`)}${field('Datum',`<input type="date" name="date" value="${esc(today)}" required>`)}${field('Betrag brutto EUR',`<input name="amount" inputmode="decimal" required>`)}${field('Konto (leer = Bank '+db.accounts().bank+' bzw. Skontokonto)',`<input name="account" inputmode="numeric">`)}${field('Bemerkung',`<input name="notes">`)}<div class="dwp-actions"><button class="button button-primary" type="submit">Zahlung buchen</button></div></form>`:'<p>Keine offenen Eingangsrechnungen.</p>';
    const paid=db.data.records.filter(r=>r.module==='incoming' && r.payouts?.length).flatMap(r=>r.payouts.map(p=>[esc(deDate(p.date)),esc(r.data.supplier+' · '+r.data.invoiceNumber),esc(p.kind),money(p.amount),esc(p.account || '')]));
    return panel('Offene Verbindlichkeiten und Zahlungsausgang',`<p>Freigegebene Eingangsrechnungen aller sichtbaren Projekte (brutto). Gebucht wird SKR03 ${esc(db.accounts().payables)} an Bank bzw. an „Erhaltene Skonti“.</p>${table(['Datum','Rechnungssteller / Beleg','Brutto','Offen'],open.map(r=>[esc(deDate(r.date)),esc(r.supplier+' · '+r.number)+`<small>${esc(projectName(r.projectId))}</small>`,money(r.gross),money(r.open)]))}${form}${paid.length?'<h3>Gebuchte Zahlungsausgänge</h3>'+table(['Datum','Beleg','Art','Betrag','Konto'],paid):''}`);
  }
  function journalPanel() {
    const rows=db.journal(journalRange),balances=db.balances(journalRange),labels=Object.fromEntries(Object.entries(db.accounts()).map(([k,v])=>[v,core.ACCOUNT_LABELS[k]]));
    const shown=rows.slice(-200);
    return panel('Buchungsjournal SKR03',`<p>Ausgangsrechnungen, Zahlungen, Skonti, Eingangsrechnungen und Zahlungsausgänge aller sichtbaren Projekte als Buchungssätze „Soll an Haben“ (brutto). Erlös-, Skonto- und Wareneingangskonten sind DATEV-Automatikkonten; die Umsatz- bzw. Vorsteuer rechnet DATEV heraus. Konten sind Vorschläge – vor dem ersten Export mit dem Steuerberater abstimmen und unter Einstellungen anpassen.</p><form id="dwp-journal" class="quick-form">${field('Von',`<input type="date" name="from" value="${esc(journalRange.from || '')}">`)}${field('Bis',`<input type="date" name="to" value="${esc(journalRange.to || '')}">`)}<div class="dwp-actions"><button class="button button-secondary" type="submit">Zeitraum anzeigen</button>${btn('Journal CSV','journal-csv')}${btn('DATEV-Buchungen CSV','datev-csv','',true)}${btn('DATEV-Buchungsstapel (EXTF)','datev-extf','',true)}</div></form><p>DATEV-Buchungsstapel: Zeitraum innerhalb eines Wirtschaftsjahres wählen; Berater- und Mandantennummer unter Einstellungen → Buchhaltung. Vor dem ersten produktiven Import vom Steuerberater testen lassen.</p>${lockForm()}${table(['Konto','Bezeichnung','Saldo (Soll − Haben)'],balances.map(b=>[esc(b.account),esc(labels[b.account] || ''),money(b.balance)]))}<h3>Buchungen${rows.length>200?' (letzte 200 von '+rows.length+')':''}</h3>${table(['Datum','Beleg','Buchungstext','Soll','Haben','Betrag','USt %'],shown.map(r=>[esc(deDate(r.date)),esc(r.document),esc(r.text)+(r.project?`<small>${esc(r.project)}</small>`:''),esc(r.debit),esc(r.credit),money(r.amount),esc(r.tax)]))}`);
  }
  function lockForm() {
    const lock=db.lockedUntil(),today=core.berlinDay(),yesterday=core.addDays(today,-1);
    const [y,m]=today.split('-').map(Number),lastMonthEnd=new Date(Date.UTC(y,m-1,0)).toISOString().slice(0,10);
    return `<h3>Monatsabschluss / Festschreibung</h3><p>${lock?'Festgeschrieben bis <strong>'+esc(deDate(lock))+'</strong>. Zahlungen, Zahlungsausgänge und Eingangsrechnungen mit Datum bis dahin werden abgelehnt.':'Noch kein Zeitraum festgeschrieben.'} Die Festschreibung kann nicht zurückgenommen werden; erst nach Abstimmung mit dem Steuerberater festschreiben.</p><form id="dwp-lock" class="quick-form">${field('Festschreiben bis einschließlich',`<input type="date" name="lockedUntil" value="${esc(lock && lock>lastMonthEnd?lock:lastMonthEnd)}" min="${esc(lock || '')}" max="${esc(yesterday)}" required>`)}<div class="dwp-actions"><button class="button button-secondary" type="submit">Zeitraum festschreiben</button></div></form>`;
  }
  function journalExtf() {
    if(!journalRange.from || !journalRange.to)throw Error('DATEV: Zuerst Zeitraum mit „Von“ und „Bis“ wählen und „Zeitraum anzeigen“ tippen.');
    const file=db.datevExport(journalRange);
    download(file.fileName,core.cp1252(file.text),'text/csv;charset=windows-1252');
  }
  function journalFile(kind) {
    const rows=db.journal(journalRange),span=(journalRange.from || 'Beginn')+'_'+(journalRange.to || core.berlinDay()),de=n=>n.toFixed(2).replace('.',',');
    if(kind==='journal')return csvExport('DachWerkPro_Buchungsjournal_'+span+'.csv',[['Datum','Beleg','Buchungstext','Soll','Haben','Betrag','USt %','Quelle','Projekt'],...rows.map(r=>[deDate(r.date),r.document,r.text,r.debit,r.credit,de(r.amount),r.tax,r.source,r.project])]);
    csvExport('DachWerkPro_DATEV_Buchungen_'+span+'.csv',[['Umsatz (ohne Soll/Haben-Kz)','Soll/Haben-Kennzeichen','WKZ Umsatz','Konto','Gegenkonto (ohne BU-Schlüssel)','BU-Schlüssel','Belegdatum','Belegfeld 1','Buchungstext'],...rows.map(r=>[de(r.amount),'S','EUR',r.debit,r.credit,'',r.date.slice(8,10)+r.date.slice(5,7),r.document.slice(0,36),r.text.slice(0,60)])]);
  }
  function printHtml(title,body,company,recordId,createdAt) {
    const frame=document.createElement('iframe');frame.className='dwp-print-frame';frame.title='Druckansicht';document.body.append(frame);
    const doc=frame.contentDocument;
    if(!window.DWPDocument)throw Error('Original-Briefpapier konnte nicht geladen werden. Bitte Anwendung neu laden.');
    frame.onload=()=>window.DWPDocument.ready(doc).then(()=>{frame.contentWindow.focus();frame.contentWindow.print();}).catch(showError);
    doc.open();doc.write(window.DWPDocument.render({title,body,company,recordId,createdAt}));doc.close();
    setTimeout(()=>frame.remove(),60000);
  }
  function printDunning(invoiceId,dunningId) {
    const inv=db.get(invoiceId),l=db.dunningLetter(invoiceId,dunningId),m=inv.dunnings.find(d=>d.id===dunningId),company=db.data.settings;
    const body=`<p>${l.recipient.map(esc).join('<br>')}</p><h1>${esc(l.level)} ${esc(l.number)}</h1><p>Datum: ${esc(deDate(l.date))}${inv.data.project?.name?' · Projekt: '+esc(inv.data.project.name):''}</p><p>${esc(l.salutation)}</p><p>${esc(l.intro)}</p>${table(['Forderung','Betrag'],l.lines.map(([a,b])=>[esc(a),esc(b)]))}<p><strong>Gesamtbetrag: ${esc(l.total)} · zahlbar bis ${esc(deDate(l.deadline))}</strong></p><p>${esc(l.reference)}</p><p>${esc(l.closing)}<br>${esc(company.proprietor || company.company || '')}</p>`;
    printHtml(l.title,body,company,m.id,m.createdAt);
  }
  function accountingSettings() {
    const s=db.data.settings,acc=db.accounts(),own=s.accounts || {};
    const rates=(s.baseRates || []).map(r=>r.from+' = '+String(r.rate).replace('.',',')).join('\n');
    const known=core.BASE_RATES.map(([from,rate])=>deDate(from)+': '+String(rate).replace('.',',')+' %').join(' · ');
    return panel('Buchhaltung, Zahlungsziel und Mahnwesen',`<form id="dwp-accounting" class="quick-form">${field('Zahlungsziel Rechnungen (Tage)',`<input name="paymentDays" inputmode="numeric" value="${esc(db.paymentDays())}">`)}${field('Zahlungsfrist je Mahnstufe (Tage)',`<input name="dunningDays" inputmode="numeric" value="${esc(db.dunningDays())}">`)}${field('Mahngebühr ab 1. Mahnung (EUR)',`<input name="dunningFee" inputmode="decimal" value="${esc(String(s.dunningFee ?? 0).replace('.',','))}">`)}${field('Weitere Basiszinssätze (je Zeile JJJJ-MM-TT = Satz)',`<textarea name="baseRates" rows="3" placeholder="2027-01-01 = 1,52">${esc(rates)}</textarea>`)}<p>Hinterlegt (Bundesbank): ${esc(known)}. Neue Werte gibt die Bundesbank zum 1. Januar und 1. Juli bekannt.</p><h3>DATEV</h3>${field('Beraternummer (vom Steuerberater)',`<input name="datevConsultant" inputmode="numeric" value="${esc(s.datevConsultant || '')}">`)}${field('Mandantennummer (vom Steuerberater)',`<input name="datevClient" inputmode="numeric" value="${esc(s.datevClient || '')}">`)}${field('Beginn Wirtschaftsjahr (Monat 1–12)',`<input name="fiscalYearStart" inputmode="numeric" value="${esc(s.fiscalYearStart || '')}" placeholder="1">`)}<div class="field-span"><label><input type="checkbox" name="datevCostCenter" ${s.datevCostCenter===true?'checked':''}> Kostenstelle des Projekts als KOST1 an DATEV übergeben (nur einschalten, wenn die Kostenstellen in DATEV angelegt sind – sonst lehnt DATEV den Import ab)</label></div><p class="field-span">Der Projektname geht immer als Beleginfo „Projekt“ mit.</p><h3>SKR03-Konten (Vorschlag, mit Steuerberater abstimmen)</h3>${Object.keys(core.ACCOUNTS).map(k=>field(core.ACCOUNT_LABELS[k],`<input name="acc_${esc(k)}" inputmode="numeric" value="${esc(own[k] || '')}" placeholder="${esc(core.ACCOUNTS[k])}">`)).join('')}<p>Leer = Standardkonto (grau). Aktuell verwendet: ${esc(Object.values(acc).join(', '))}.</p><div class="dwp-actions"><button class="button button-primary" type="submit">Buchhaltung speichern</button></div></form>`);
  }
  function deliveryPanel() {
    const rows=db.deliverySchedule();
    return panel('Liefertermine und Warnungen',`<p>Auswertung beim Öffnen mit dem aktuellen Tagesdatum. Nur freigegebene Lieferungen zählen. Eine vereinbarte Minderlieferung kann den Vorgang innerhalb der Toleranz abschließen; die Differenz zur Bestellmenge bleibt sichtbar. Ohne Vereinbarung gilt die genaue Bestellmenge. Hintergrundbenachrichtigungen sind nicht eingerichtet.</p>${table(['Bestellung / Lieferant','Termin','Status','Bestellt / Geliefert','Offen zur Bestellmenge','Vereinbarter Mengenbereich'],rows.map(d=>[esc(d.title)+'<br>'+esc(d.supplier),esc(d.due || 'Kein Termin'),`<strong>${esc(d.state)}</strong>`,`${esc(d.ordered)} / ${esc(d.delivered)} ${esc(d.unit)}`,esc(d.remaining),`${esc(d.minimum)} – ${esc(d.maximum)} ${esc(d.unit)}`]))}`);
  }
  function quotePanel() {
    const materials=db.list('materials'),suppliers=db.list('suppliers');
    const options=records=>`<option value="">Bitte auswählen</option>${records.map(r=>`<option value="${esc(r.id)}">${esc(names(r.id))}</option>`).join('')}`;
    return panel('Lieferantenpreise vergleichbar erfassen',`<p>Preis und Fracht beziehen sich auf ein Preisgebinde, z. B. eine Rolle oder 100 Stück. Gebindeinhalt in der Einheit des Artikels angeben. EK je Artikeleinheit = (Preis nach Rabatt + Fracht) / Gebindeinhalt.</p><form id="dwp-quote" class="quick-form">${field('Artikel',`<select name="materialId" required>${options(materials)}</select>`)}${field('Lieferant',`<select name="supplierId" required>${options(suppliers)}</select>`)}${field('Listenpreis je Preisgebinde netto',`<input name="price" inputmode="decimal" required>`)}${field('Rabatt %',`<input name="discount" inputmode="decimal" value="0" required>`)}${field('Fracht je Preisgebinde netto',`<input name="freight" inputmode="decimal" value="0" required>`)}${field('Bezeichnung Preisgebinde',`<input name="packageUnit" placeholder="z. B. Rolle, Sack, 100 Stück">`)}${field('Artikeleinheiten je Preisgebinde',`<input name="baseQuantity" inputmode="decimal" value="1" required>`)}${field('Preisbindung bis einschließlich',`<input name="validUntil" type="date">`)}${field('Preisstand',`<input name="date" type="date" required value="${core.berlinDay()}">`)}${field('Quelle / Angebotsnummer',`<input name="source" required>`)}<output id="dwp-quote-preview" class="field-span" aria-live="polite">Artikel und Gebindepreis eingeben, um den Einkaufspreis zu prüfen.</output><button class="button button-primary" type="submit">Preisvergleich speichern</button></form>`)+panel('Vergleich nach effektivem Einkaufspreis',`<p>Je Lieferant zählt nur sein neuester Preis; ältere Preise bleiben als „ersetzt“ sichtbar. Falsch erfasste oder ungültige Preise werden mit Grund zurückgezogen und nicht gelöscht.</p>${table(['Artikel','Lieferant / Quelle','Preisgebinde','Preisstand / Bindung','EK je Artikeleinheit','Übernahme'],materials.flatMap(m=>{const q0=db.quotes(m.id),best=q0.find(q=>!q.withdrawn && !q.superseded && !q.unitMismatch && !q.expired && !q.future);return q0.map(q=>[esc(m.data.name),`${esc(q.supplier)}<br>${esc(q.source)}`,`${esc(q.packageUnit || q.unit)} = ${esc(q.baseQuantity ?? 1)} ${esc(q.unit)}`,`${esc(q.date)}<br>${esc(q.validUntil || 'Keine Preisbindung dokumentiert')}`,`${money(q.effectivePrice)} / ${esc(q.unit)}${q===best?'<br><strong>Bestpreis</strong>':''}`,q.withdrawn?`Zurückgezogen ${esc(q.withdrawnAt)}: ${esc(q.withdrawnReason)}`:q.superseded?'Ersetzt durch neueren Preis dieses Lieferanten':q.unitMismatch?'Artikeleinheit geändert – neuen Preisvergleich erfassen':q.expired?'Preisbindung abgelaufen':q.future?'Zukünftiger Preisstand':btn('Artikelpreis freigeben','use-quote',`${q.supplierId}/${q.id}`)]);}))}`)+withdrawQuotePanel(materials);
  }
  function withdrawQuotePanel(materials) {
    const open=materials.flatMap(m=>db.quotes(m.id).filter(q=>!q.withdrawn).map(q=>({q,m})));
    if(!open.length)return '';
    return panel('Lieferantenpreis zurückziehen',`<p>Für Tippfehler oder ungültige Angebote. Der Preis bleibt mit Datum, Grund und Bearbeiter sichtbar und kann nicht mehr übernommen werden. Bereits übernommene Artikelpreise ändern sich dadurch nicht.</p><form id="dwp-quote-withdraw" class="quick-form">${field('Preis',`<select name="quote" required><option value="">Bitte auswählen</option>${open.map(({q,m})=>`<option value="${esc(q.supplierId)}/${esc(q.id)}">${esc(m.data.name)} · ${esc(q.supplier)} · ${esc(money(q.effectivePrice))} / ${esc(q.unit)} · ${esc(q.date)} · ${esc(q.source)}</option>`).join('')}</select>`)}${field('Grund',`<input name="reason" maxlength="300" required placeholder="z. B. Tippfehler im Rabatt, Angebot vom Händler zurückgenommen">`)}<button class="button" type="submit">Preis zurückziehen</button></form>`);
  }
  function supplierOverviewPanels() {
    const o=db.supplierOverview(),shown=o.articles.filter(a=>a.offers || a.rank<3);
    const best=a=>a.best?`${money(a.best.price)} / ${esc(a.unit)}<br>${esc(a.best.supplier)} · ${esc(a.best.source)}${a.best.validUntil?`<br>Bindung bis ${esc(a.best.validUntil)}`:''}`:'–';
    const take=a=>a.best && a.rank===0?btn('Bestpreis übernehmen','use-quote',`${a.best.supplierId}/${a.best.quoteId}`):'';
    return panel('Preisvergleich je Artikel',`<p>Stand ${esc(o.asOf)}: ${o.counts.savings} Artikel mit günstigerem gültigen Angebot (ab 3 % unter aktuellem EK, zusammen ${money(o.counts.potential)} je Einheit) · ${o.counts.expiring} Bestpreise enden in 14 Tagen · ${o.counts.noValid} Artikel ohne gültigen Lieferantenpreis.</p><p>Hinweise sperren nichts. Ein günstigerer Preis wird erst nach ausdrücklicher Übernahme zum Artikelpreis. Lieferzeit, Mindestmenge und Zahlungsbedingungen bitte selbst mit abwägen.</p><div class="dwp-actions">${btn('Preisvergleich als CSV','supplier-csv')}</div>${shown.length?table(['Artikel / Nummer','Aktueller EK / Lieferant','Bestpreis gültig','Angebote','Hinweise','Aktion'],shown.map(a=>[`${esc(a.name)}<br>${esc(a.article)}`,`${money(a.currentPrice)} / ${esc(a.unit)}<br>${esc(a.currentSupplier || 'kein Lieferant')}`,best(a),`${a.valid} gültig / ${a.offers} Lieferant${a.offers===1?'':'en'}`,esc(a.hints.join('; ') || 'Kein Hinweis'),take(a)])):'<p>Noch keine Artikel mit Lieferantenpreisen.</p>'}`)+panel('Lieferantenübersicht',table(['Lieferant / Kontakt','Artikel mit Preis','Gültig / abgelaufen','Bestpreis bei','Letzter Preisstand','Hinweise'],o.suppliers.map(s=>[`${esc(s.name)}${s.contact?`<br>${esc(s.contact)}`:''}${s.email?`<br><a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`:''}${s.phone?`<br><a href="tel:${esc(s.phone.replace(/[^+\d]/g,''))}">${esc(s.phone)}</a>`:''}`,esc(s.articles),`${esc(s.valid)} / ${esc(s.expired)}${s.withdrawn?`<br>${esc(s.withdrawn)} zurückgezogen`:''}`,`${esc(s.bestCount)} Artikel`,esc(s.lastDate || '–'),esc(s.hints.join('; ') || 'Kein Hinweis')])));
  }
  function updateQuotePreview(form) {
    const output=form.querySelector('#dwp-quote-preview'),values=Object.fromEntries(new FormData(form));
    const material=db.get(values.materialId);
    if(!material || !values.price.trim()){output.textContent='Artikel und Gebindepreis eingeben, um den Einkaufspreis zu prüfen.';return;}
    try {
      const price=core.supplierQuotePrice(values),quantity=core.num(values.baseQuantity);
      output.textContent=`Einkaufspreis netto: ${money(price)} / ${material.data.unit} · ${values.packageUnit.trim() || 'Preisgebinde'} = ${quantity} ${material.data.unit}. Fracht gilt je Preisgebinde. Vorschau – noch nicht gespeichert.`;
    } catch(error){output.textContent=error.message;}
  }
  // ---- Kalender (Modul 18): Wochenansicht, Rückmeldung, WhatsApp-Versand ----
  let calendarWeek=null;
  const calendarRole=()=>window.DWPRemote?.active?state.currentRole:'admin';
  const canPlan=()=>['admin','hr','manager'].includes(calendarRole());
  const isoAdd=(iso,days)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
  const mondayOf=iso=>{const d=new Date(iso+'T00:00:00Z');return isoAdd(iso,-((d.getUTCDay()+6)%7));};
  const dayLabel=(iso,year=false)=>{const d=new Date(iso+'T00:00:00Z');return ['So','Mo','Di','Mi','Do','Fr','Sa'][d.getUTCDay()]+' '+iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+(year?iso.slice(0,4):'');};
  // Sonntags zeigt der Kalender schon die kommende Woche.
  const defaultMonday=()=>{const t=core.berlinDay();return new Date(t+'T00:00:00Z').getUTCDay()===0?isoAdd(t,1):mondayOf(t);};
  const isoWeek=iso=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+3-(d.getUTCDay()+6)%7);const y=new Date(Date.UTC(d.getUTCFullYear(),0,4));return 1+Math.round(((d-y)/864e5-3+(y.getUTCDay()+6)%7)/7);};
  function calendarEntries() {
    // Server mode for non-admins: the server sends only the entries this user may see.
    if(Array.isArray(db.data.calendarEntries))return db.data.calendarEntries;
    return db.list('personnel').flatMap(e=>(e.assignments || []).map(a=>{const p=db.get(a.projectId);return {...a,employeeId:e.id,employeeName:e.data.name,own:false,projectLabel:p?[p.data.name,p.data.address].filter(Boolean).join(' · '):'Projekt'};}));
  }
  const responseLabel=a=>a.cancelled?'Storniert':a.response || 'Offen';
  const responseClass=a=>a.cancelled?'is-cancelled':a.response==='Zugesagt'?'is-accepted':a.response==='Abgesagt'?'is-declined':'is-open';
  const range=a=>a.start===a.end?dayLabel(a.start,true):`${dayLabel(a.start)} bis ${dayLabel(a.end,true)}`;
  // Feiertage nach dem Bundesland aus den Einstellungen (Standard Bremen); Sonntage zählen nicht.
  const holidayState=()=>db.data.settings?.holidayState || 'HB';
  const holidaysIn=(from,to)=>core.holidaysBetween(from,to,holidayState()).filter(h=>new Date(h.date+'T00:00:00Z').getUTCDay()!==0);
  const holidayNote=a=>holidaysIn(a.start,a.end).map(h=>`${dayLabel(h.date)} ${h.name}`).join(', ');
  function whatsappLink(a) {
    let digits=String(db.get(a.employeeId)?.data.mobile || '').replace(/\D/g,'');
    if(!digits)return '';
    if(digits.startsWith('00'))digits=digits.slice(2);else if(digits.startsWith('0'))digits='49'+digits.slice(1);
    const url=new URL(window.location.href);url.search='';url.hash='';url.searchParams.set('start','app');url.searchParams.set('module','personnel');
    const free=holidayNote(a),text=`Hallo ${a.employeeName}, dein Einsatz: ${range(a)}, ${a.projectLabel}${a.task?` (${a.task})`:''}.${free?` Achtung Feiertag: ${free}.`:''} Bitte in DachwerkPro zusagen oder absagen: ${url}`;
    return `<a class="button button-secondary" href="https://wa.me/${digits}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Per WhatsApp senden</a>`;
  }
  function calendarPanel() {
    const today=core.berlinDay(),monday=calendarWeek || defaultMonday(),days=[0,1,2,3,4,5].map(n=>isoAdd(monday,n)),saturday=days[5];
    const active=calendarEntries().filter(a=>!a.cancelled && a.start<=saturday && a.end>=monday);
    const free=new Map(holidaysIn(monday,saturday).map(h=>[h.date,h.name]));
    const people=new Map();
    if(calendarRole()==='admin' || db.data.calendarScope==='all')db.list('personnel').forEach(e=>people.set(e.id,e.data.name));
    calendarEntries().forEach(a=>{if(!people.has(a.employeeId))people.set(a.employeeId,a.employeeName);});
    const tones=['blue','purple','green','amber'],tone=id=>tones[[...String(id)].reduce((n,c)=>n+c.charCodeAt(0),0)%tones.length];
    const rows=[...people].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'de')).map(([id,name])=>{
      const bars=active.filter(a=>a.employeeId===id).map(a=>{
        const from=days.indexOf(a.start<monday?monday:a.start),to=days.indexOf(a.end>saturday?saturday:a.end);
        const mark={'Zugesagt':'✓ ','Abgesagt':'✗ '}[a.response] || '';
        return `<button type="button" class="dwp-cal-bar tone-${tone(a.projectId)} ${responseClass(a)}" style="grid-column:${from+2}/${to+3}" data-dwp="calendar-focus" data-id="${esc(a.id)}" title="${esc(`${a.projectLabel} · ${responseLabel(a)}`)}">${esc(mark+a.projectLabel)}</button>`;
      }).join('');
      return `<div class="dwp-cal-row"><span class="dwp-cal-name">${esc(name)}</span>${days.map((d,i)=>`<span class="dwp-cal-cell${d===today?' is-today':''}${free.has(d)?' is-holiday':''}" style="grid-column:${i+2}"></span>`).join('')}${bars}</div>`;
    }).join('');
    const scope=calendarRole()==='admin' || db.data.calendarScope==='all'?'Du siehst die Einsätze aller Mitarbeiter.':'Du siehst deine Einsätze und die deiner Kollegen aus gemeinsamen Projekten.';
    return `<section class="panel panel-pad dwp-panel" id="dwp-calendar"><h2>Kalender · Wochenansicht</h2><p>${esc(scope)}</p><div class="dwp-cal-nav">${btn('‹','calendar-week','-7')}<strong>KW ${isoWeek(monday)} · ${esc(dayLabel(monday))} bis ${esc(dayLabel(saturday,true))}</strong>${btn('›','calendar-week','7')}${monday!==defaultMonday()?btn('Heute','calendar-week','0'):''}</div>${free.size?`<p class="dwp-cal-holidays">Feiertag ${esc(core.holidayStates[holidayState()])}: ${[...free].map(([d,n])=>`${esc(dayLabel(d))} ${esc(n)}`).join(', ')}</p>`:''}<div class="dwp-cal"><div class="dwp-cal-row dwp-cal-head"><span></span>${days.map(d=>`<span class="${[d===today?'is-today':'',free.has(d)?'is-holiday':''].filter(Boolean).join(' ')}"${free.has(d)?` title="${esc(free.get(d))}"`:''}>${esc(dayLabel(d)).replace(' ','<br>')}${free.has(d)?`<small>${esc(free.get(d))}</small>`:''}</span>`).join('')}</div>${rows || '<p class="dwp-cal-empty">Noch keine Einsätze geplant.</p>'}</div><p class="dwp-cal-legend">✓ zugesagt · ✗ abgesagt · ohne Zeichen: Rückmeldung offen · grau: Feiertag. Tippen auf einen Balken zeigt den Einsatz in der Liste.</p></section>`;
  }
  // Kalender-Abo: persönlicher Link für Outlook, iPhone und Google (nur angemeldet).
  let feedInfo=null,feedUrl='',feedLoading=false;
  const feedRemote=()=>window.DWPRemote?.active && typeof window.DWPRemote.calendarFeed==='function';
  function loadFeed() {
    if(!feedRemote() || feedInfo || feedLoading)return;
    feedLoading=true;
    window.DWPRemote.calendarFeed().then(data=>{feedInfo=data;refreshFeed();}).catch(error=>{feedInfo={error:error.message};refreshFeed();}).finally(()=>{feedLoading=false;});
  }
  function refreshFeed(){const el=main.querySelector('#dwp-feed');if(el)el.outerHTML=feedPanel();}
  function feedPanel() {
    const head='<section class="panel panel-pad dwp-panel" id="dwp-feed"><h2>Outlook und iPhone · Kalender abonnieren</h2>';
    if(!feedRemote())return `${head}<p>Nach der Anmeldung in DachwerkPro kannst du hier einen persönlichen Kalender-Link erstellen. Outlook, iPhone und Google zeigen dann deine Einsätze und die Feiertage automatisch an.</p></section>`;
    loadFeed();
    if(!feedInfo)return `${head}<p>Wird geladen …</p></section>`;
    if(feedInfo.error)return `${head}<p>${esc(feedInfo.error)}</p></section>`;
    const scope=calendarRole()==='admin' || db.data.calendarScope==='all'?'alle Einsätze':'dieselben Einsätze wie hier in DachwerkPro';
    const intro=`<p>Dein persönlicher Link zeigt ${scope} sowie die Feiertage (${esc(core.holidayStates[holidayState()])}) in Outlook, auf dem iPhone oder in Google Kalender. Outlook holt Änderungen selbst ab, je nach Programm alle paar Stunden. Zusagen und Absagen bleiben in DachwerkPro. Den Link nicht weitergeben: Wer ihn hat, sieht diese Termine.</p>`;
    if(feedUrl) {
      const enc=encodeURIComponent(feedUrl),name=encodeURIComponent('DachwerkPro');
      return `${head}${intro}<p><strong>Dein Link (nur jetzt sichtbar):</strong></p><input class="dwp-feed-url" readonly value="${esc(feedUrl)}" aria-label="Kalender-Link"><div class="dwp-feed-actions">${btn('Link kopieren','feed-copy')}<a class="button button-primary" href="https://outlook.office.com/calendar/0/addfromweb?url=${enc}&name=${name}" target="_blank" rel="noopener">In Outlook (Microsoft 365) hinzufügen</a><a class="button button-secondary" href="https://outlook.live.com/calendar/0/addfromweb?url=${enc}&name=${name}" target="_blank" rel="noopener">In Outlook.com hinzufügen</a><a class="button button-secondary" href="${esc(feedUrl.replace(/^https:/,'webcal:'))}">iPhone / Outlook am PC</a></div><p class="dwp-cal-legend">Outlook am PC (Windows): falls sich nichts öffnet, Kalender → Kalender hinzufügen → Aus dem Internet, Link einfügen.</p></section>`;
    }
    if(feedInfo.active)return `${head}${intro}<p>Ein Link ist aktiv seit ${esc(new Date(feedInfo.createdAt).toLocaleDateString('de-DE'))}${feedInfo.lastUsedAt?`, zuletzt abgerufen am ${esc(new Date(feedInfo.lastUsedAt).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}))}`:', noch nicht abgerufen'}. Aus Sicherheitsgründen wird er nur beim Erstellen angezeigt.</p><div class="dwp-feed-actions">${btn('Neuen Link erstellen','feed-create')}${btn('Link sperren','feed-revoke')}</div></section>`;
    return `${head}${intro}<div class="dwp-feed-actions">${btn('Kalender-Link erstellen','feed-create')}</div></section>`;
  }
  function scheduleListPanel() {
    const today=core.berlinDay();
    const list=[...calendarEntries()].sort((a,b)=>(a.end<today)-(b.end<today) || (a.end<today?b.start.localeCompare(a.start):a.start.localeCompare(b.start)));
    const rows=list.map(a=>{
      const actions=[];
      if(!a.cancelled && (a.own || calendarRole()==='admin')){if(a.response!=='Zugesagt')actions.push(btn(a.own?'Zusagen':'Zusage eintragen','respond-schedule',`${a.employeeId}/${a.id}/Zugesagt`));if(a.response!=='Abgesagt')actions.push(btn(a.own?'Absagen':'Absage eintragen','respond-schedule',`${a.employeeId}/${a.id}/Abgesagt`));}
      const phone=String(db.get(a.employeeId)?.data.mobile || '').replace(/[^\d+]/g,'');
      if(!a.cancelled && !a.own && phone)actions.push(`<a class="button button-secondary" href="tel:${esc(phone)}">Anrufen</a>`);
      if(!a.cancelled && canPlan()){const wa=whatsappLink(a);if(wa)actions.push(wa);actions.push(btn('Einsatz stornieren','cancel-schedule',`${a.employeeId}/${a.id}`));}
      return [`<span id="dwp-einsatz-${esc(a.id)}">${esc(a.employeeName)}</span>`,esc(a.projectLabel),esc(range(a))+(!a.cancelled && holidayNote(a)?`<br><small class="dwp-cal-holiday-note">Feiertag: ${esc(holidayNote(a))}</small>`:''),esc(a.task),`<span class="dwp-cal-status ${responseClass(a)}">${esc(responseLabel(a))}</span>`,actions.join(' ') || '–'];
    });
    return panel(calendarRole()==='admin' || db.data.calendarScope==='all'?'Einsätze aller Projekte':'Einsätze in meinen Projekten',table(['Mitarbeiter','Projekt','Zeitraum','Aufgabe','Rückmeldung','Aktion'],rows));
  }
  function schedulePanel() {
    const options=records=>`<option value="">Bitte auswählen</option>${records.map(r=>`<option value="${esc(r.id)}" ${r.id===db.data.selectedProject?'selected':''}>${esc(names(r.id))}</option>`).join('')}`;
    const plan=canPlan()?panel('Einsatz planen',`<p>Zeiträume werden einschließlich Anfangs- und Endtag reserviert. Doppelbelegungen werden projektübergreifend verhindert. Feiertage (Bundesland in den Einstellungen) sind in der Wochenansicht grau markiert; liegt ein Feiertag im Einsatz, steht das in der Liste und in der WhatsApp-Nachricht. Teilzeitschichten sind noch nicht berücksichtigt. Damit ein Mitarbeiter seine Einsätze sieht und zusagen kann, trag in seinem Personalsatz die DWP-Benutzer-ID ein; für den WhatsApp-Versand die Mobilnummer.</p><form id="dwp-schedule" class="quick-form">${field('Mitarbeiter',`<select name="employeeId" required>${options(db.list('personnel'))}</select>`)}${field('Projekt',`<select name="projectId" required>${options(db.list('projects'))}</select>`)}${field('Von',`<input name="start" type="date" required>`)}${field('Bis',`<input name="end" type="date" required>`)}${field('Aufgabe',`<input name="task">`)}<button class="button button-primary" type="submit">Einsatz speichern</button></form>`):'';
    return plan+scheduleListPanel();
  }
  // ---- Modul Sicherung: Verlauf nach Datum/Uhrzeit, Ablage in Dropbox/Drive/Cloud, Wiederherstellung ----
  let backupList=null,readyFile=null,restoreCandidate=null;
  const sizeLabel=n=>n>=1048576?`${(n/1048576).toLocaleString('de-DE',{maximumFractionDigits:1})} MB`:`${Math.max(1,Math.round((n || 0)/1024))} KB`;
  function loadBackups() {
    window.DWPRemote.backups().then(data=>{backupList=data.backups;if(current==='backup')renderBackup();}).catch(showError);
  }
  function offerFile(file){readyFile=file;if(current==='backup')renderBackup();else openModule('backup');main.querySelector('#dwp-backup-ready')?.scrollIntoView({block:'nearest'});}
  function readyPanel() {
    if(!readyFile)return '';
    const share=typeof navigator.share==='function' && typeof File==='function' && navigator.canShare?.({files:[new File(['x'],'x.json',{type:'application/json'})]});
    return `<section class="panel panel-pad dwp-panel dwp-credentials" id="dwp-backup-ready"><h2>Sicherungsdatei bereit</h2><p><strong>${esc(readyFile.name)}</strong> · ${esc(sizeLabel(new Blob([readyFile.text]).size))}</p><p>Datum und Uhrzeit stehen im Dateinamen. Jetzt in Dropbox, Google Drive, iCloud oder deiner eigenen Cloud ablegen:</p><ul><li>iPhone/iPad: „Teilen“ → Dropbox, oder „In Dateien sichern“ → Ordner in Dropbox/Drive wählen.</li><li>Laptop: „Herunterladen“ und die Datei in den Dropbox-/Drive-Ordner verschieben.</li></ul><div class="dwp-actions">${share?btn('Teilen (Dropbox, Drive …)','backup-share','',true):''}${btn('Herunterladen','backup-save','',!share)}${btn('Ausblenden','backup-ready-close')}</div></section>`;
  }
  function restorePanel() {
    const c=restoreCandidate,m=c?.meta;
    const preview=c?`<div class="dwp-restore-preview" id="dwp-restore-preview"><p><strong>${esc(c.name)}</strong></p><p>Sicherung vom <strong>${m.createdAt?esc(core.backupFormat.label(m.createdAt)):'unbekannten Datum (ältere Sicherung ohne Zeitangabe)'}</strong>${m.createdBy?' · erstellt von '+esc(m.createdBy):''}<br>${esc(m.summary.projects)} Projekte · ${esc(m.summary.customers)} Kunden · ${esc(m.summary.records)} Vorgänge</p><div class="dwp-actions">${btn('Diese Sicherung einspielen','backup-file-restore','',true)}${btn('Abbrechen','backup-file-cancel')}</div></div>`:'';
    return panel('Aus Datei wiederherstellen (Dropbox, Drive, eigene Cloud)',`<p>Sicherungsdatei auswählen – auf dem iPhone über „Durchsuchen“ direkt aus Dropbox, Google Drive oder iCloud. Vor dem Einspielen siehst du, von wann die Sicherung ist.</p><label>Sicherungsdatei wählen<input id="dwp-restore" type="file" accept=".json,application/json"></label>${preview}`);
  }
  function renderBackup() {
    const title='Sicherung und Wiederherstellung',remote=window.DWPRemote?.active;
    if(remote && calendarRole()!=='admin')return shell(title,panel('Sicherung','<p>Nur der Administrator sichert und stellt wieder her.</p>'));
    const steps=remote
      ?`<ol><li><strong>Sichern:</strong> „Jetzt sichern“ legt eine Sicherung mit Datum und Uhrzeit im Verlauf unten ab. Zusätzlich sichert DachWerkPro jeden Morgen automatisch.</li><li><strong>Extern ablegen:</strong> „Herunterladen“ erzeugt die Datei <b>DWP_Sicherung_JJJJ-MM-TT_HH-MM.json</b> – diese in Dropbox, Google Drive oder eigener Cloud speichern.</li><li><strong>Wiederherstellen:</strong> im Verlauf „Wiederherstellen“ wählen oder unten die Datei aus der Cloud auswählen. Der aktuelle Stand wird vorher automatisch gesichert.</li></ol>`
      :`<ol><li><strong>Sichern:</strong> „Sicherung herunterladen“ erzeugt <b>DWP_Sicherung_JJJJ-MM-TT_HH-MM.json</b> – in Dropbox, Drive oder eigener Cloud ablegen.</li><li><strong>Wiederherstellen:</strong> unten die Datei auswählen, Datum prüfen, einspielen.</li></ol><p class="dwp-hint">Lokaler Testbetrieb: Der Verlauf und die automatische Tagessicherung gibt es nur auf www.dachwerkpro.de.</p>`;
    const intro=panel('So funktioniert die Sicherung',steps);
    if(!remote)return shell(title,readyPanel()+intro+panel('Neue Sicherung',`<div class="dwp-actions">${btn('Sicherung herunterladen','backup','',true)}</div>`)+restorePanel());
    const rows=(backupList || []).map(b=>[`<strong>${esc(core.backupFormat.label(b.createdAt))}</strong>`,esc(b.kind)+(b.sourceCreatedAt?`<br><small>Datei vom ${esc(core.backupFormat.label(b.sourceCreatedAt))}</small>`:''),esc(b.createdBy || '—'),esc(b.projects),esc(b.records),esc(sizeLabel(b.bytes)),`<div class="dwp-actions">${btn('Herunterladen','backup-download',b.id)}${btn('Wiederherstellen','backup-restore',b.id)}</div>`]);
    shell(title,readyPanel()+intro+panel('Neue Sicherung',`<div class="dwp-actions">${btn('Jetzt sichern','backup-create','',true)}${btn('Aktuellen Stand herunterladen','backup')}</div><p class="dwp-hint">Herunterladen geht nur auf dem freigegebenen iPhone oder HP-Laptop (Gerätefreigabe unter „Zugriff und Nutzung“). Sichern und Wiederherstellen aus dem Verlauf geht überall.</p>`)
      +panel('Sicherungsverlauf nach Datum und Uhrzeit',backupList?`${table(['Datum / Uhrzeit','Art','Erstellt von','Projekte','Vorgänge','Größe','Aktion'],rows)}<p class="dwp-hint">Automatische Tagessicherungen bleiben 35 Tage, insgesamt werden die letzten 80 Sicherungen aufbewahrt.</p>`:'<p>Verlauf wird geladen …</p>')+restorePanel());
    if(!backupList)loadBackups();
  }
  // ---- Benutzerverwaltung (nur Administrator, nur im angemeldeten Betrieb) ----
  let usersData=null,editingUser=null,passwordUser=null,lastCredentials=null;
  const roleLabel=r=>usersData?.roles?.[r] || r;
  const deDate=v=>v?String(v).split('-').reverse().join('.'):'';
  const validityText=u=>!u.validUntil?'unbefristet':u.daysLeft<0?`abgelaufen am ${deDate(u.validUntil)}`:u.daysLeft===0?`läuft heute ab (${deDate(u.validUntil)})`:`bis ${deDate(u.validUntil)} (noch ${u.daysLeft} ${u.daysLeft===1?'Tag':'Tage'})`;
  function expiryPanel(alerts) {
    if(!alerts?.length)return '';
    return `<section class="panel panel-pad dwp-panel dwp-expiry-alerts" id="dwp-expiry-alerts-panel"><h2>Zugänge laufen ab</h2><ul class="dwp-user-list">${alerts.map(a=>`<li class="dwp-user-card${a.daysLeft<0?' is-blocked':''}"><div class="dwp-user-head"><strong>${esc(a.text)}</strong></div><div class="dwp-actions">${btn('Verlängern oder beenden','user-extend',a.userId,true)}</div></li>`).join('')}</ul><p class="dwp-hint">Zusätzlich bekommst du eine E-Mail 7, 3 und 1 Tag vorher, am Ablauftag und nach Ablauf. Nach Ablauf ist keine Anmeldung mehr möglich.</p></section>`;
  }
  let expiryToastShown=false;
  // Startseite: Administrator sieht ablaufende Zugänge sofort (einmal pro Sitzung zusätzlich als Meldung).
  function dashboardAlerts() {
    if(!window.DWPRemote?.active || calendarRole()!=='admin' || typeof window.DWPRemote.users!=='function')return;
    window.DWPRemote.users().then(data=>{
      usersData=data;const node=main.querySelector('#dwp-expiry-alerts');
      if(node && current==='dashboard')node.innerHTML=expiryPanel(data.alerts);
      if(data.alerts?.length && !expiryToastShown){expiryToastShown=true;notice(data.alerts.map(a=>a.text).join(' · '));}
    }).catch(()=>{});
  }
  function suggestPassword() {
    const words=['Ziegel','Rinne','Sparren','Traufe','Kehle','Lattung','Pfette','Schiefer','Gaube','Firstziegel','Kappe','Bitumen','Blech','Dachhaken'];
    const n=new Uint32Array(4);(window.crypto || {getRandomValues:a=>a.map(()=>Math.floor(Math.random()*1e9))}).getRandomValues(n);
    return `${words[n[0]%words.length]}-${words[n[1]%words.length]}-${String(1000+n[2]%9000)}${'!?#+'[n[3]%4]}`;
  }
  function loadUsers() {
    if(!window.DWPRemote?.active || typeof window.DWPRemote.users!=='function')return;
    window.DWPRemote.users().then(data=>{usersData=data;if(current==='users')renderUsers();}).catch(showError);
  }
  function userAction(body,after) {
    return window.DWPRemote.userAction(body).then(data=>{usersData={domain:data.domain,roles:data.roles,users:data.users};after?.(data);renderUsers();}).catch(showError);
  }
  function credentialsPanel() {
    if(!lastCredentials)return '';
    const c=lastCredentials,text=`DachWerk Pro Zugang\nAdresse: ${location.origin}/?start=app\nBenutzername: ${c.username}\nStartpasswort: ${c.password}\nBeim ersten Anmelden ein eigenes Passwort festlegen.`;
    return `<section class="panel panel-pad dwp-panel dwp-credentials"><h2>Zugangsdaten für ${esc(c.name)}</h2><p>Nur jetzt sichtbar. DachWerk Pro speichert Passwörter nicht lesbar. Beim ersten Anmelden muss ${esc(c.name)} ein eigenes Passwort festlegen.</p><dl><dt>Benutzername</dt><dd><strong>${esc(c.username)}</strong></dd><dt>Startpasswort</dt><dd><strong class="dwp-secret">${esc(c.password)}</strong></dd></dl><div class="dwp-actions"><button type="button" class="button button-secondary" data-dwp="user-copy" data-id="" data-text="${esc(text)}">Kopieren</button><a class="button button-secondary" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Per WhatsApp senden</a>${btn('Ausblenden','user-credentials-close')}</div></section>`;
  }
  function userEditPanel(u) {
    const access=db.data.settings.userAccess?.[u.id] || {};
    const projects=core.sortRecords('projects',db.list('projects'));
    const memberOf=p=>String(p.data.memberIds || '').split(',').map(s=>s.trim()).includes(u.id);
    const linked=db.list('personnel').find(e=>String(e.data.userId || '').trim()===u.id);
    const roles=Object.entries(usersData.roles).map(([k,v])=>`<option value="${esc(k)}" ${k===u.role?'selected':''}>${esc(v)}</option>`).join('');
    const rights=u.role==='admin'?'<p>Administratoren sehen und bearbeiten alles. Projekt-Häkchen sind hier nicht nötig.</p>':`<fieldset class="dwp-user-rights"><legend>Projekte, die ${esc(u.name)} sehen darf</legend>${projects.length?projects.map(p=>`<label class="dwp-check"><input type="checkbox" name="projectIds" value="${esc(p.id)}" ${memberOf(p)?'checked':''}> ${esc(names(p.id))}</label>`).join(''):'<p>Noch keine Projekte angelegt.</p>'}<p class="dwp-hint">Wer zusammen in einem Projekt ist, sieht dort die Termine der anderen und deren Telefonnummer.</p></fieldset><fieldset class="dwp-user-rights"><legend>Sonderrechte</legend><label class="dwp-check"><input type="checkbox" name="allCalendars" ${access.allCalendars?'checked':''}> darf alle Kalender sehen (z. B. Vorarbeiter)</label><label class="dwp-check"><input type="checkbox" name="hidePhone" ${access.hidePhone?'checked':''}> eigene Telefonnummer vor anderen ausblenden</label></fieldset>`;
    return `<section class="panel panel-pad dwp-panel" id="dwp-user-edit"><h2>${esc(u.name)} bearbeiten</h2><form id="dwpu-edit" class="quick-form" data-user="${esc(u.id)}">${field('Name',`<input name="name" required value="${esc(u.name)}">`)}${field('Benutzername',`<input name="username" required autocapitalize="none" autocomplete="off" value="${esc(u.username || '')}" placeholder="z. B. meier">`)}${field('E-Mail für „Passwort vergessen“',`<input name="contactEmail" type="email" value="${esc(u.contactEmail || '')}" placeholder="private oder Firmenadresse">`)}${field('Rolle',`<select name="role" ${u.self?'disabled':''}>${roles}</select>`)}${u.self?field('Zugang gültig bis','<input value="unbefristet (eigener Administratorzugang)" disabled>'):field('Zugang gültig bis (leer = unbefristet)',`<input name="validUntil" type="date" value="${esc(u.validUntil || '')}">`)}${field('Mitarbeiter im Personal (Modul 18)',`<select name="personnelId"><option value="">Kein Personalsatz</option>${db.list('personnel').map(e=>`<option value="${esc(e.id)}" ${linked?.id===e.id?'selected':''}>${esc(e.data.name)}</option>`).join('')}</select>`)}<div class="field-span">${rights}</div><div class="dwp-actions field-span"><button class="button button-primary" type="submit">Speichern</button>${btn('Abbrechen','user-edit-close')}</div></form></section>`;
  }
  function passwordPanel(u) {
    return `<section class="panel panel-pad dwp-panel" id="dwp-user-password"><h2>Neues Passwort für ${esc(u.name)}</h2><p>${u.self?'Dein neues Passwort gilt sofort. Alle anderen Sitzungen werden abgemeldet.':`${esc(u.name)} wird abgemeldet und muss beim nächsten Anmelden ein eigenes Passwort festlegen.`}</p><form id="dwpu-password" class="quick-form" data-user="${esc(u.id)}">${field('Neues Passwort (mind. 12 Zeichen)',`<input name="password" required minlength="12" autocomplete="new-password" value="${u.self?'':esc(suggestPassword())}">`)}<div class="dwp-actions field-span"><button class="button button-primary" type="submit">Passwort setzen</button>${btn('Abbrechen','user-password-close')}</div></form></section>`;
  }
  function renderUsers() {
    if(!window.DWPRemote?.active)return shell('Benutzerverwaltung',panel('Benutzerverwaltung','<p>Benutzer anlegen, sperren und Rechte vergeben geht nur im angemeldeten Betrieb auf www.dachwerkpro.de.</p>'));
    if(calendarRole()!=='admin')return shell('Benutzerverwaltung',panel('Benutzerverwaltung','<p>Nur der Administrator verwaltet Benutzer.</p>'));
    if(!usersData){shell('Benutzerverwaltung',panel('Benutzer','<p>Benutzer werden geladen …</p>'));loadUsers();return;}
    const status=u=>u.blocked?'<span class="dwp-cal-status is-declined">Gesperrt</span>':u.expired?'<span class="dwp-cal-status is-declined">Abgelaufen</span>':u.mustChangePassword?'<span class="dwp-cal-status is-open">Wartet auf eigenes Passwort</span>':u.daysLeft!==null && u.daysLeft!==undefined && u.daysLeft<=7?`<span class="dwp-cal-status is-open">Läuft ${u.daysLeft===0?'heute':`in ${u.daysLeft} ${u.daysLeft===1?'Tag':'Tagen'}`} ab</span>`:'<span class="dwp-cal-status is-accepted">Aktiv</span>';
    const when=v=>v?new Date(v).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):'noch nie';
    const use=u=>u.usage || {logins30:0,loginsTotal:0,moduleOpens30:0,lastActive:u.lastLogin || null};
    const overview=panel('Nutzerübersicht – wer nutzt DachWerkPro wie oft',`${table(['Benutzer','Status','Zugang','Anmeldungen 30 Tage','Anmeldungen gesamt','Modulaufrufe 30 Tage','Zuletzt aktiv'],usersData.users.map(u=>[`<strong>${esc(u.name)}</strong><br><small>${esc(u.username || u.login)} · ${esc(roleLabel(u.role))}</small>`,status(u),esc(validityText(u)),esc(use(u).logins30),esc(use(u).loginsTotal),esc(use(u).moduleOpens30),esc(when(use(u).lastActive))]))}<p class="dwp-hint">Gezählt werden Anmeldungen und geöffnete Module (nicht die Arbeitszeit). Einzelne Vorgänge mit Uhrzeit: ${btn('Zugriffsprotokoll öffnen','open','access')}</p>`);
    const cards=usersData.users.map(u=>`<li class="dwp-user-card${u.blocked?' is-blocked':''}"><div class="dwp-user-head"><strong>${esc(u.name)}${u.self?' (du)':''}</strong>${status(u)}</div><small>Anmeldung: <b>${esc(u.username || u.login)}</b> · ${esc(roleLabel(u.role))} · Zugang ${esc(validityText(u))} · zuletzt angemeldet: ${esc(when(u.lastLogin))}</small><div class="dwp-actions">${btn('Rechte und Daten','user-edit',u.id,true)}${u.self?'':u.blocked?btn('Entsperren','user-unblock',u.id):btn('Sperren','user-block',u.id)}${btn(u.self?'Mein Passwort ändern':'Neues Passwort','user-password',u.id)}</div></li>`).join('');
    const roles=Object.entries(usersData.roles).map(([k,v])=>`<option value="${esc(k)}" ${k==='viewer'?'selected':''}>${esc(v)}</option>`).join('');
    const editing=usersData.users.find(u=>u.id===editingUser),pw=usersData.users.find(u=>u.id===passwordUser);
    shell('Benutzerverwaltung',`${credentialsPanel()}${editing?userEditPanel(editing):''}${pw?passwordPanel(pw):''}${expiryPanel(usersData.alerts)}${overview}${panel('Benutzer',`<p>Anmelden mit dem Benutzernamen, z. B. <b>meier</b>. Gesperrte Benutzer werden sofort abgemeldet.</p><ul class="dwp-user-list">${cards}</ul>`)}${panel('Neuen Benutzer anlegen',`<form id="dwpu-create" class="quick-form">${field('Name',`<input name="name" required placeholder="z. B. Peter Meier">`)}${field('Benutzername',`<input name="username" required autocapitalize="none" autocomplete="off" placeholder="z. B. meier">`)}${field('E-Mail für „Passwort vergessen“',`<input name="contactEmail" type="email" placeholder="optional">`)}${field('Rolle',`<select name="role">${roles}</select>`)}${field('Startpasswort (mind. 12 Zeichen)',`<input name="password" required minlength="12" autocomplete="off" value="${esc(suggestPassword())}">`)}${field('Zugang gültig bis (leer = unbefristet)',`<input name="validUntil" type="date">`)}<div class="dwp-actions field-span"><button class="button button-primary" type="submit">Benutzer anlegen</button></div></form><p class="dwp-hint">Rollen: Bauleitung plant Einsätze, „bearbeiten“ darf in seinen Projekten erfassen, „nur lesen“ sieht nur. Projekte und Sonderrechte vergibst du danach mit „Rechte und Daten“.</p>`)}`);
  }
  main.addEventListener('submit',event=>{
    const form=event.target;if(!form.id?.startsWith('dwpu-'))return;
    event.preventDefault();event.stopImmediatePropagation();
    const values=Object.fromEntries(new FormData(form));
    const button=form.querySelector('[type="submit"]');if(button)button.disabled=true;
    const done=()=>{if(button)button.disabled=false;};
    if(form.id==='dwpu-create') {
      userAction({action:'create',name:values.name,username:values.username,contactEmail:values.contactEmail,role:values.role,password:values.password,validUntil:values.validUntil || ''},data=>{lastCredentials={name:values.name,username:data.username,password:values.password};editingUser=data.id;notice('Benutzer angelegt. Jetzt Projekte und Rechte festlegen.');}).finally(done);
    }
    if(form.id==='dwpu-password') {
      const u=usersData.users.find(x=>x.id===form.dataset.user);
      userAction({action:'set-password',userId:u.id,password:values.password},()=>{passwordUser=null;if(!u.self)lastCredentials={name:u.name,username:u.username || u.login,password:values.password};notice(u.self?'Passwort geändert.':'Neues Startpasswort gesetzt.');}).finally(done);
    }
    if(form.id==='dwpu-edit') {
      const u=usersData.users.find(x=>x.id===form.dataset.user);
      const rights={projectIds:new FormData(form).getAll('projectIds'),personnelId:values.personnelId || '',allCalendars:values.allCalendars==='on',hidePhone:values.hidePhone==='on'};
      window.DWPRemote.userAction({action:'update',userId:u.id,name:values.name,username:values.username,contactEmail:values.contactEmail,...(u.self?{}:{role:values.role,validUntil:values.validUntil || ''})})
        .then(data=>{usersData={domain:data.domain,roles:data.roles,users:data.users};return mutate('setUserAccess',[u.id,rights]);})
        .then(()=>{editingUser=null;notice('Benutzer und Rechte gespeichert.');renderUsers();})
        .catch(showError).finally(done);
    }
  },true);
  function upcomingPanel() {
    const today=core.berlinDay(),until=isoAdd(today,6),all=calendarRole()==='admin' || db.data.calendarScope==='all';
    const next=calendarEntries().filter(a=>!a.cancelled && a.end>=today && a.start<=until).sort((a,b)=>a.start.localeCompare(b.start)).slice(0,8);
    const free=holidaysIn(today,until).map(h=>`<li class="dwp-upcoming-item is-holiday" data-date="${esc(h.date)}"><span class="dwp-upcoming-date">${esc(h.date===today?'Heute':dayLabel(h.date))}</span><span class="dwp-upcoming-copy"><strong>${esc(h.name)}</strong><small>Gesetzlicher Feiertag · ${esc(core.holidayStates[holidayState()])}</small></span><span class="dwp-cal-status is-holiday">Feiertag</span></li>`);
    const items=[...free,...next.map(a=>`<li class="dwp-upcoming-item" data-date="${esc(a.start<=today?today:a.start)}"><span class="dwp-upcoming-date">${esc(a.start<=today?'Heute':dayLabel(a.start))}</span><span class="dwp-upcoming-copy"><strong>${esc(a.projectLabel)}</strong><small>${esc([all?a.employeeName:'',a.task,a.end>a.start?`bis ${dayLabel(a.end)}`:''].filter(Boolean).join(' · '))}</small></span><span class="dwp-cal-status ${responseClass(a)}">${esc(responseLabel(a))}</span></li>`)].sort((x,y)=>x.match(/data-date="([^"]+)"/)[1].localeCompare(y.match(/data-date="([^"]+)"/)[1])).join('');
    return panel(all?'Anstehend · nächste 7 Tage':'Deine Einsätze · nächste 7 Tage',`${items?`<ul class="dwp-upcoming">${items}</ul>`:'<p>Keine Einsätze und keine Feiertage in den nächsten 7 Tagen.</p>'}${btn('Wochenansicht öffnen','calendar-open')}`);
  }
  function priceImportPanel() {
    priceSource=null;pricePreview=null;priceReadToken++;
    return panel('Preislisten prüfen: Excel, CSV und DATANORM',`<p>CSV, XLSX und XLS (Excel 2.0 bis 2003), jeweils bis 1 MB. Blatt, Überschriften und Spalten vor der Übernahme prüfen. Alle Datenzeilen unterhalb der Überschrift müssen fehlerfrei sein. Formeln werden nicht ausgeführt.</p><p>Preis und Fracht gelten je Preisgebinde; der Gebindeinhalt wird in Artikeleinheiten angegeben. Der Import berechnet daraus den Einkaufspreis je Artikeleinheit. Bestehende freigegebene Preise bleiben bis zur Einzelpreisfreigabe erhalten.</p><div id="dwp-price-drop" class="dwp-panel"><p>Preisliste hier ablegen oder Datei auswählen.</p><label>Datei auswählen<input id="dwp-price-file" type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label></div><div id="dwp-datanorm" class="dwp-panel"><p><strong>DATANORM 4 vom Händler:</strong> DATANORM.001 auswählen, dazu wenn vorhanden DATPREIS.001 (aktuelle Preise) und DATANORM.RAB (Rabattgruppen) – alle zusammen markieren. Bis 5 Dateien, je 30 MB. Preiseinheit (je 1, 10, 100, 1000), Listen- oder Nettopreis und Rabatt werden umgerechnet und in der Vorschau offen angezeigt. DATANORM 5 wird noch nicht gelesen.</p><label>DATANORM-Dateien auswählen<input id="dwp-datanorm-file" type="file" multiple></label><div id="dwp-datanorm-options" class="quick-form" hidden>${field('Artikel eingrenzen (Suchbegriff, Artikelnummer oder Warengruppe)',`<input id="dwp-datanorm-filter" type="search" placeholder="z. B. Bitumen, 4711 oder Warengruppe">`)}<label class="field-span"><input id="dwp-datanorm-known" type="checkbox"> Nur Artikel, die schon im Materialstamm stehen (gleiche Artikelnummer)</label><label class="field-span"><input id="dwp-datanorm-listprice" type="checkbox"> Listenpreise ohne Rabatt bewusst als Einkaufspreis übernehmen (nur wenn der Händler keinen Rabatt gewährt)</label><div class="field-span dwp-actions">${btn('Auswahl anwenden','datanorm-apply')}</div></div></div><p id="dwp-price-progress" role="status" aria-live="polite"></p><form id="dwp-price-import" class="quick-form">${field('Quelle / Dateiname',`<input name="source" required>`)}${field('Preisstand',`<input name="priceDate" type="date" required value="${core.berlinDay()}">`)}${field('Preisbindung bis einschließlich',`<input name="validUntil" type="date">`)}${field('Lieferant für leere Lieferantenspalten',`<input name="supplier">`)}<div class="field-span"><label>CSV-Inhalt (alternativ zur Datei)<textarea name="csv" id="dwp-price-csv" rows="5" placeholder="name;unit;price;article;manufacturer&#10;Abdichtungsbahn;m²;9,20;ART001;Hersteller"></textarea></label>${btn('CSV-Spalten zuordnen','price-csv')}</div><div class="field-span" id="dwp-price-controls"></div><div class="field-span dwp-actions">${btn('Preisvorschau prüfen','price-preview')}<button class="button button-primary" type="submit">Preisliste zur Prüfung übernehmen</button></div></form><div id="dwp-price-preview"></div>`);
  }
  function priceControls(sheetIndex=0,headerRow) {
    const sheet=priceSource.book.sheets[sheetIndex];if(!sheet)throw Error('Preisliste: Blatt fehlt.');
    headerRow=headerRow ?? sheet.rows.find(r=>r.values.some(c=>c && String(c.value).trim()))?.index;
    const header=sheet.rows.find(r=>r.index===headerRow);if(!header)throw Error('Preisliste: Überschriftenzeile fehlt.');
    const suggested=window.DWPMaterialPriceImport.suggest(header.values);
    const columns=header.values.map((c,i)=>c?{i,label:c.address+' · '+String(c.value)}:null).filter(Boolean);
    document.querySelector('#dwp-price-controls').innerHTML=`${field('Arbeitsblatt',`<select id="dwp-price-sheet">${priceSource.book.sheets.map((sheet,i)=>`<option value="${i}" ${sheetIndex===i?'selected':''}>${esc(sheet.name)}${sheet.hidden?' (ausgeblendet)':''}</option>`).join('')}</select>`)}${field('Zeile mit Spaltenüberschriften',`<input id="dwp-price-header" type="number" min="1" max="10000" value="${headerRow}">`)}<div class="quick-form">${Object.entries(window.DWPMaterialPriceImport.fields).map(([key,label])=>field(label+(['name','unit','price'].includes(key)?' *':''),`<select data-price-map="${key}"><option value="-1">Nicht zugeordnet</option>${columns.map(c=>`<option value="${c.i}" ${suggested[key]===c.i?'selected':''}>${esc(c.label)}</option>`).join('')}</select>`)).join('')}</div>`;
    pricePreview=null;
  }
  function priceInput() {
    const form=document.querySelector('#dwp-price-import');
    const values=Object.fromEntries(new FormData(form));delete values.csv;
    if(!priceSource || priceSource.csv!==undefined && priceSource.csv!==document.querySelector('#dwp-price-csv').value)throw Error('CSV-Spalten zuerst neu zuordnen.');
    if(priceSource.loading)throw Error('Bitte das Einlesen der Datei abwarten.');
    if(!priceSource.book || !document.querySelector('#dwp-price-sheet'))throw Error(priceSource.datanorm?'DATANORM-Auswahl eingrenzen und „Auswahl anwenden“ wählen.':'Preisliste zuerst einlesen.');
    return {values,sheet:Number(document.querySelector('#dwp-price-sheet').value),header:Number(document.querySelector('#dwp-price-header').value),mapping:Object.fromEntries([...form.querySelectorAll('[data-price-map]')].map(s=>[s.dataset.priceMap,Number(s.value)])),token:priceReadToken,revision:db.data.revision};
  }
  function priceReport(input) {
    const report=window.DWPMaterialPriceImport.report(priceSource.book,input.sheet,input.header,input.mapping);
    if(report.findings.length)throw Error('Preisliste korrigieren: '+report.findings.map(f=>`Zeile ${f.row}: ${f.reason}`).join(' · '));
    let raw=db.backup();const staged=new core.Store({getItem:()=>raw,setItem:(_key,value)=>{raw=value;}});
    staged.importMaterials(report.rows,input.values);
    return report;
  }
  async function readPriceFile(file) {
    if(!file)return;
    const token=++priceReadToken,form=document.querySelector('#dwp-price-import');
    priceSource={loading:true};pricePreview=null;
    document.querySelector('#dwp-price-controls').textContent='';document.querySelector('#dwp-price-preview').textContent='';
    document.querySelector('#dwp-price-csv').readOnly=false;
    const progress=document.querySelector('#dwp-price-progress');progress.textContent='Datei wird gelesen …';
    const isCurrent=()=>token===priceReadToken && document.querySelector('#dwp-price-import')===form;
    try {
      if(window.DWPDatanormImport?.looksLike(file.name))return readDatanormFiles([file]);
      if(file.size>1_000_000)throw Error('Preisliste: Datei bis 1 MB erforderlich.');
      let book,csv;
      if(/\.xlsx$/i.test(file.name))book=window.DWPSpreadsheetImport.parse(await file.arrayBuffer());
      else if(/\.xls$/i.test(file.name))book=await window.DWPXlsImport.read(await file.arrayBuffer());
      else if(/\.csv$/i.test(file.name)){csv=await file.text();book=window.DWPMaterialPriceImport.csv(csv);}
      else throw Error('Bitte CSV, XLSX, XLS oder DATANORM auswählen.');
      if(!isCurrent())return;
      priceSource={book,csv};form.elements.source.value=file.name;
      document.querySelector('#dwp-price-csv').value=csv ?? '';document.querySelector('#dwp-price-csv').readOnly=csv===undefined;
      priceControls();progress.textContent='Datei gelesen. Spaltenzuordnung und Preisvorschau prüfen.';state.unsavedChanges=true;
    }catch(error){if(isCurrent()){priceSource=null;progress.textContent=error.message;showError(error);}}
  }
  async function readDatanormFiles(fileList) {
    const files=[...(fileList || [])];if(!files.length)return;
    const token=++priceReadToken,form=document.querySelector('#dwp-price-import');
    priceSource={loading:true};pricePreview=null;
    document.querySelector('#dwp-price-controls').textContent='';document.querySelector('#dwp-price-preview').textContent='';
    document.querySelector('#dwp-datanorm-options').hidden=true;
    const progress=document.querySelector('#dwp-price-progress');progress.textContent='DATANORM wird gelesen …';
    const isCurrent=()=>token===priceReadToken && document.querySelector('#dwp-price-import')===form;
    try {
      const limit=window.DWPDatanormImport.LIMITS;
      if(files.length>limit.files)throw Error(`DATANORM: Höchstens ${limit.files} Dateien zusammen auswählen.`);
      if(files.some(f=>f.size>limit.fileBytes))throw Error('DATANORM: Eine Datei ist größer als 30 MB.');
      const parsed=window.DWPDatanormImport.read(await Promise.all(files.map(async f=>({name:f.name,bytes:new Uint8Array(await f.arrayBuffer())}))));
      if(!isCurrent())return;
      priceSource={datanorm:parsed};
      form.elements.source.value=parsed.sources.map(s=>s.name).join(' + ')+(parsed.info[0]?' · '+parsed.info[0]:'');
      if(parsed.date)form.elements.priceDate.value=parsed.date;
      const text=document.querySelector('#dwp-price-csv');text.value='';text.readOnly=true;
      document.querySelector('#dwp-datanorm-filter').value='';document.querySelector('#dwp-datanorm-known').checked=false;document.querySelector('#dwp-datanorm-listprice').checked=false;
      document.querySelector('#dwp-datanorm-options').hidden=false;state.unsavedChanges=true;
      datanormBook();
    }catch(error){if(isCurrent()){priceSource=null;progress.textContent=error.message;showError(error);}}
  }
  function datanormBook() {
    if(!priceSource?.datanorm)throw Error('DATANORM-Dateien zuerst auswählen.');
    priceReadToken++;pricePreview=null;priceSource.book=null;
    document.querySelector('#dwp-price-controls').textContent='';document.querySelector('#dwp-price-preview').textContent='';
    const progress=document.querySelector('#dwp-price-progress');
    const known=document.querySelector('#dwp-datanorm-known').checked?new Set(db.list('materials').map(m=>String(m.data.article ?? '').trim()).filter(Boolean)):null;
    try {
      const result=window.DWPDatanormImport.book(priceSource.datanorm,{filter:document.querySelector('#dwp-datanorm-filter').value,known,allowListPrice:document.querySelector('#dwp-datanorm-listprice').checked});
      priceSource.book=result.book;priceControls(0,1);
      progress.textContent=result.summary+' Spaltenzuordnung ist vorbelegt. Jetzt „Preisvorschau prüfen“.';
    }catch(error){progress.textContent=error.message;throw error;}
  }
  function signatureSvg(signature) {
    return `<svg class="dwp-signature-image" viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Handschriftliche Unterschrift">${signature.strokes.map(stroke=>`<polyline points="${stroke.map(p=>`${p[0]*640},${p[1]*240}`).join(' ')}" fill="none" stroke="#17241d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
  }
  function signatureView(id) {
    if(state.unsavedChanges && !confirm('Ungespeicherte Eingaben verwerfen und gespeicherten Vorgang unterschreiben?'))return;
    const r=db.get(id);signatureStrokes=[], importPreview=null;
    shell('Vorgang unterschreiben',panel('Diesen gespeicherten Stand bestätigen',`<h3>${esc(names(id))}</h3><p>${esc(db.project()?.data.name)} · ${esc(core.definitions[r.module].name)} · ${esc(r.status)}</p>${table(['Feld','Angabe'],core.definitions[r.module].fields.map(f=>[esc(f.label),esc(['employee','position'].includes(f.type)?names(r.data[f.key]):r.data[f.key])]))}`)+panel('Unterschrift erfassen',`<form id="dwp-sign" class="quick-form"><input name="recordId" type="hidden" value="${esc(id)}">${field('Name des Unterzeichners',`<input name="signer" required>`)}${field('Funktion',`<select name="role"><option>Auftraggeber</option><option>Auftragnehmer</option><option>Vertreter</option></select>`)}<div class="field-span"><p>Mit Finger, Stift oder Maus im Feld unterschreiben. Die Unterschrift wird mit genau dem oben angezeigten Stand gespeichert; spätere Änderungen erfordern einen neuen Vorgang.</p><canvas id="dwp-signature" width="640" height="240" aria-label="Unterschriftsfläche"></canvas><div class="dwp-actions">${btn('Unterschrift löschen','clear-signature')}<button class="button button-primary" type="submit">Unterschrift und Protokoll speichern</button>${btn('Zurück','open',r.module)}</div></div></form>`)+(r.signatures?.length?panel('Bereits gespeicherte Unterschriften',r.signatures.map(s=>`<p>${esc(s.signer)} · ${esc(s.role)} · ${esc(new Date(s.signedAt).toLocaleString('de-DE'))}</p>${signatureSvg(s)}`).join('')):''));
    const canvas=main.querySelector('#dwp-signature'),context=canvas.getContext('2d');
    if(!context){showError(Error('Unterschriftsfläche ist in diesem Browser nicht verfügbar.'));return;}
    let drawing=false,stroke=null;
    const point=e=>{const rect=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))];};
    canvas.addEventListener('pointerdown',e=>{e.preventDefault();drawing=true;canvas.setPointerCapture(e.pointerId);stroke=[point(e)];signatureStrokes.push(stroke);state.unsavedChanges=true;});
    canvas.addEventListener('pointermove',e=>{if(!drawing)return;e.preventDefault();const p=point(e),last=stroke.at(-1);if(stroke.length>=10000)return;stroke.push(p);context.beginPath();context.lineWidth=2.5;context.lineCap='round';context.moveTo(last[0]*640,last[1]*240);context.lineTo(p[0]*640,p[1]*240);context.stroke();});
    for(const type of ['pointerup','pointercancel'])canvas.addEventListener(type,e=>{drawing=false;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);});
  }
  function calculation() {
    const c=db.calculation(),s=db.data.settings;
    return panel('Kalkulationsbasis',`<form id="dwp-settings" class="quick-form">${[['wage','Stundenkostensatz'],['agk','AGK %'],['profit','Wagnis / Gewinn %'],['tax','USt %']].map(([k,l])=>field(l,`<input name="${k}" inputmode="decimal" value="${s[k]}" required>`)).join('')}${field('Lohn €/h (optional)',`<input name="wageBase" inputmode="decimal" value="${esc(s.wageBase ?? '')}">`)}${field('Kalkulationsfaktor (optional)',`<input name="wageFactor" inputmode="decimal" value="${esc(s.wageFactor ?? '')}">`)}<p class="field-span">Sind Lohn und Kalkulationsfaktor gefüllt, gilt Stundenkostensatz = Lohn × Faktor (z. B. 37,50 € × 1,85 = 69,38 €/h). Beide leeren, um den Stundenkostensatz direkt einzugeben.</p><p class="field-span">Bei einem Vollkostensatz inklusive Gemeinkosten AGK auf 0 setzen, um doppelte Zuschläge zu vermeiden.</p><button class="button button-primary" type="submit">Basis speichern</button></form>`)+panel('LV und Preisermittlung',`${btn('LV bearbeiten','open','lv')}${btn('LV importieren','open','imports')}${btn('CSV exportieren','calc-csv')}${table(['Position','Leistung','Menge','Material / E','Lohn / E','Gerät / E','NU / E','Kalkulierter EP','Rabatt %','Ziel-/Angebots-EP','GP netto','Deckungsbeitrag'],c.positions.map(p=>[esc(p.number),esc(p.text),`${p.qty} ${esc(p.unit)}`,money(p.material),money(p.labor),money(p.equipment),money(p.subcontract),money(p.calculatedEp),esc(p.discountPercent || 0),money(p.ep),money(p.gp),money(p.contribution)]))}<h3>Summe netto ohne Bedarfspositionen ${money(c.net)}</h3><p>Alternativpositionen werden separat ohne Addition kalkuliert. Variantenwahl im Angebot.</p><p>Bedarfspositionen separat: ${money(c.optionalNet)}</p><p>Material ${money(c.material)} · Lohn ${money(c.labor)} · Geräte ${money(c.equipment)} · NU ${money(c.subcontract)}</p>`);
  }
  function contributionPanel() {
    const d=db.contributionSummary();
    if(!d.revenue)return '';
    const row=(label,value,strong=false)=>[strong?`<strong>${esc(label)}</strong>`:esc(label),strong?`<strong>${value}</strong>`:value];
    return panel('Deckungsbeitrag (Kurzform)',`<p>Grundpositionen ohne Bedarfs- und Alternativpositionen. Lohn = kalkulierte Stunden × Stundenkostensatz; AGK sowie Wagnis und Gewinn sind im Deckungsbeitrag enthalten. Prozent und Wert je Stunde beziehen sich immer auf denselben Deckungsbeitrag.</p>${table(['Kostenstufe','Betrag'],[
      row('Angebotssumme netto',money(d.revenue),true),row('− Material-EK',money(d.material)),row('− Fremdleistungen (NU)',money(d.subcontract)),row('− Geräte und Sonstiges',money(d.other)),
      row('Roherlös',money(d.gross),true),row('− Lohnkosten',money(d.labor)),row('Deckungsbeitrag',money(d.contribution),true),
      row('Deckungsbeitrag in Prozent',esc(String(d.percent).replace('.',','))+' %'),row('Projektzeit',esc(String(d.hours).replace('.',','))+' h'),row('Deckungsbeitrag je Stunde',money(d.perHour)+' / h'),row('Roherlös je Stunde',money(d.grossPerHour)+' / h')])}`);
  }
  function nuMarkupPanel() {
    const rows=db.calculation().positions.filter(p=>p.subcontract>0);
    if(!rows.length)return '';
    return panel('NU-Leistung: Einkauf, Zuschlag und Verkauf',`<p>Neue LV-Positionen starten mit 15 % NU-Zuschlag; der Wert ist je Position änderbar. Bei eigenem NU-Zuschlag gelten die globalen AGK-/Gewinnsätze nur für die übrigen Kostenarten. Zielpreis und Positionsrabatt wirken anschließend auf den Gesamt-EP. Der NU-Verkaufspreis hier zeigt den Ansatz vor Zielpreis/Rabatt.</p>${table(['Position','NU-EK je Einheit','Zuschlag','Zuschlag je Einheit','NU-VK je Einheit','Bearbeiten'],rows.map(p=>[esc(p.number),money(p.subcontract),p.nuMarkupPercent===null?'Globale AGK/W&G':esc(p.nuMarkupPercent)+' %',money(core.round(p.nuSalePrice-p.subcontract)),money(p.nuSalePrice),btn('NU-Zuschlag ändern','edit',p.id)]))}`);
  }
  function efbBreakdown() {
    const positions=db.calculation().positions;
    const original='https://www.dropbox.com/scl/fi/zk5anrkx5jxgkjk555i0u/Blanko-Kalkulation-ab-03-25.xlsm?rlkey=ls5y0j6cxuyqd6unza1x2fonv&dl=0';
    const bfw='https://www.dropbox.com/scl/fi/jj8pm6y24t2swklxq0gu7/000-BFW-bergabedatei.xls?rlkey=6rpx1efy64no854jhho0vfge1&dl=0';
    const reference=panel('Blanko-Kalkulation ab 03/2025 – Referenz',`<p>Aus der bereitgestellten Excel-Arbeitsmappe werden die vier Materialansätze je LV-Position, Zuschnitt, Verschnitt, Minuten, Befestigungsmittel, Container/Entsorgung, Sonstiges und Fremdleistungen als getrennte Eingaben angeboten. Die Originalmappe hat 19 Arbeitsblätter und VBA-Makros. Sie wird <strong>nicht</strong> in der Anwendung ausgeführt; umfangreiche Altformeln und EFB-Feldbezüge sind noch nicht vollständig geprüft.</p><p><a href="${esc(original)}" target="_blank" rel="noopener noreferrer">Excel-Original bei Dropbox ansehen / herunterladen</a></p><p><a href="${esc(bfw)}" target="_blank" rel="noopener noreferrer">BFW-Übergabedatei (.xls) öffnen</a> · BFW über Modul 05 importieren, dann die Positionen in Modul 08 kalkulieren. PA wird nicht zugeordnet. ${btn('LV-Importmanager öffnen','open','imports')}</p><p>Zur Nutzung eine LV-Position über „Ansätze bearbeiten“ öffnen, „Vier Materialansätze“ aktivieren. Vorhandene Angebotsfassungen werden nicht rückwirkend neu berechnet.</p>`);
    const blanko=panel('Kalkulation nach Vorlage 03/25',`<p>Vier Materialansätze mit Zuschnitt, Verschnitt und Zeitwerten. Neue Vorlagenpositionen starten mit <strong>62 €/h</strong>; Zuschläge bleiben einzeln einstellbar. Änderungen im Formular speichern, um EP, GP und Projektsummen neu zu berechnen.</p>${btn('Neue Position · vier Materialien · 62 €/h','blanko-open','',true)}<div class="dwp-blanko-values">${table(['Position','Material 1–4 mit EK je LE','Minuten / LE','Lohn / LE','Befestiger / LE','Entsorgung + Sonstiges / LE','EP netto','GP netto','Kalkulation'],positions.map(p=>[esc(p.number)+' · '+esc(p.text),p.useDetailedMaterials?p.materialBreakdown.map(m=>`<div>${m.number}: ${esc(m.name || 'Ohne Bezeichnung')} · ${money(m.cost)}</div>`).join(''):'Pauschaler Materialansatz',esc(p.totalMinutes),money(p.labor),money(p.fasteners),money(p.other),money(p.ep),money(p.gp),btn(p.useDetailedMaterials?'Vier Materialien bearbeiten':'Mit Vorlage kalkulieren','blanko-open',p.id)]))}</div>`);
    return blanko+reference+panel('Kalkulationsnachweis mit Kostenartenzuschlägen',`<p>Grundlage: Kalkulationsnachweis und Blankokalkulation 03/2025. Optional vier Materialien, Zuschnitt und Verschnitt (in Prozent), vier zusätzliche Minutenansätze, Befestiger, Entsorgung und Sonstiges je LV-Position. In der LV-Position „Kostenartenzuschläge“ aktivieren und Kalkulationslohn sowie Zuschläge erfassen. Lohn = Minuten / 60 × Kalkulationslohn. Jeder Preisbestandteil wird auf Cent gerundet, danach zum Einheitspreis addiert. Gesamtpreis = Menge × Einheitspreis.</p><p>Bei Kostenartenzuschlägen werden die globalen AGK-/Gewinnsätze durch die vier Zuschläge ersetzt. Zielpreis und Rabatt werden anschließend angewendet. Die enthaltenen Gemeinkosten deshalb vor Übernahme prüfen.</p>${table(['Position','Modus','Lohn EK / Zuschlag / Preis','Stoffe EK / Zuschlag / Preis','Geräte EK / Zuschlag / Preis','Fremd EK / Zuschlag / Preis','Sonstige EK / Zuschlag / Preis','Kalkulierter EP','Ziel-/Angebots-EP','GP netto','Bearbeiten'],positions.map(p=>[esc(p.number),p.useEfbRates?'Kostenartenzuschläge':'Globale Kalkulationsbasis',...['labor','material','equipment','subcontract'].map(key=>`${money(p[key])} / ${p.useEfbRates?esc(p[key+'Markup'] || 0)+' % / '+money(p.priceComponents[key]):key==='subcontract' && p.useNuMarkup?esc(p.nuMarkupPercent)+' % / '+money(p.nuSalePrice):'global'}`),`${money(p.other)} / ${p.useEfbRates?esc(p.otherMarkup || 0)+' % / '+money(p.priceComponents.other || 0):'global'}`,money(p.calculatedEp),money(p.ep),money(p.gp),btn('Ansätze bearbeiten','edit',p.id)]))}`)+efbFormsPanel();
  }
  // Modul 08: EFB-Preis 221/222/223 als Übertragungshilfe aus der aktuellen Kalkulation.
  function efbSheets() {
    const f=db.efbForms(),pct=v=>v===null || v===undefined?'—':String(v).replace('.',',')+' %',cur=v=>v===null || v===undefined?'—':money(v);
    const cols=[['labor','Lohn'],['material','Stoffkosten'],['equipment','Gerätekosten'],['other','Sonstige Kosten'],['subcontract','Nachunternehmerleistungen']];
    const project=db.project(),customer=db.get(project?.data.customerId);
    const head=`<p>Bieter: ${esc(db.data.settings.company || '')} · Baumaßnahme: ${esc(project?.data.name || '')}${customer?' · Auftraggeber: '+esc(customer.data.name):''} · Stand: ${esc(new Date().toLocaleDateString('de-DE'))}</p>`;
    const warn=f.warnings.length?`<div class="dwp-efb-warning" style="border:1px solid #c0392b;border-radius:8px;padding:8px 12px;margin:8px 0"><strong>Vor dem Übertragen klären:</strong><ul>${f.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>`:'';
    const h221=head+warn+'<h3>1. Angaben zum Verrechnungslohn</h3>'+table(['Zeile','Angabe','€/h bzw. %'],[['1.1–1.3','Mittellohn, lohngebundene Kosten, Lohnnebenkosten','in DachWerkPro nicht getrennt erfasst – aus Lohnkalkulation (Modul 03) übertragen'],['1.4','Kalkulationslohn (KL)',cur(f.f221.wage)],['1.5','Zuschlag auf den Kalkulationslohn (aus 2.4 Lohn)',pct(f.f221.laborMarkup)],['1.6','Verrechnungslohn (VL)',cur(f.f221.billingWage)]])+'<h3>2. Zuschläge auf die Einzelkosten der Teilleistungen</h3>'+table(['Zeile','Zuschlag',...cols.map(c=>c[1])],[['2.1','Baustellengemeinkosten',...cols.map(([k])=>pct(f.f221.columns[k].bgk))],['2.2','Allgemeine Geschäftskosten',...cols.map(([k])=>pct(f.f221.columns[k].agk))],['2.3','Wagnis und Gewinn',...cols.map(([k])=>pct(f.f221.columns[k].wg))],['2.4','Gesamtzuschläge',...cols.map(([k])=>pct(f.f221.columns[k].total))]])+'<p>Wagnis und Gewinn sind auf die Einzelkosten bezogen (Gewinnsatz × (1 + AGK)), damit 2.2 + 2.3 = 2.4. Bei Kostenartenzuschlägen ist nur der Gesamtzuschlag erfasst; die Aufteilung in 2.1–2.3 bitte selbst vornehmen.</p>';
    const d=f.f222.direct;
    const h222=head+warn+'<h3>Einzelkosten der Teilleistungen (ohne Bedarfs- und Alternativpositionen)</h3>'+table(['Kostenart','Betrag netto'],[[`Lohn (${String(d.hours).replace('.',',')} Std.)`,money(d.labor)],['Stoffkosten',money(d.material)],['Gerätekosten',money(d.equipment)],['Sonstige Kosten',money(d.other)],['Nachunternehmerleistungen',money(d.subcontract)],['<strong>Summe Einzelkosten</strong>',`<strong>${money(d.total)}</strong>`]])+'<h3>Ermittlung der Angebotssumme</h3>'+table(['Angabe','Betrag netto'],[['Baustellengemeinkosten, Allgemeine Geschäftskosten, Wagnis und Gewinn (Umlage gesamt)',money(f.f222.markup)+(f.f222.markupPercent===null?'':' · '+pct(f.f222.markupPercent)+' der Einzelkosten')],['<strong>Angebotssumme ohne Umsatzsteuer</strong>',`<strong>${money(f.f222.net)}</strong>`],['Bedarfspositionen (nicht in der Angebotssumme)',money(f.f222.optionalNet)]])+'<p>Die Umlage ergibt sich aus Angebotssumme minus Einzelkosten. Die Aufteilung auf BGK, AGK und Wagnis/Gewinn bitte nach der eigenen Kalkulation eintragen.</p>';
    const h223=head+warn+table(['OZ','Kurzbezeichnung','Menge','ME','Zeitansatz Std./ME','Lohn','Stoffe','Geräte','Sonstiges','davon NU','Angebotener EP','Hinweis'],f.f223.map(r=>[esc(r.number),esc(r.text)+(r.kind!=='Hauptleistung'?' ('+esc(r.kind)+')':''),esc(String(r.qty).replace('.',',')),esc(r.unit),esc(String(r.hours).replace('.',',')),money(r.labor),money(r.material),money(r.equipment),money(core.round(r.other+r.subcontract)),money(r.subcontract),`<strong>${money(r.ep)}</strong>`,esc(r.notes.join('; '))]))+'<p>Teilkosten je Mengeneinheit einschließlich Zuschlägen. Nachunternehmerleistungen sind unter „Sonstiges“ enthalten und zusätzlich ausgewiesen. Die Summe der Teilkosten ergibt exakt den angebotenen EP.</p>';
    return {f,h221,h222,h223};
  }
  function efbFormsPanel() {
    const {h221,h222,h223}=efbSheets();
    return panel('EFB-Preis 221 / 222 / 223 – Übertragungshilfe',`<p>Die Werte stammen aus der aktuellen Kalkulation dieses Projekts. Sie dienen zum Ausfüllen der Formblätter aus den Vergabeunterlagen des Auftraggebers; maßgeblich bleibt das dort vorgegebene Formular. Vor dem Übertragen Hinweise klären.</p><div class="dwp-actions">${btn('EFB 221 drucken','efb-print','221')}${btn('EFB 222 drucken','efb-print','222')}${btn('EFB 223 drucken','efb-print','223')}${btn('EFB 223 als CSV','efb-csv')}</div><h3>EFB 221 – Preisermittlung bei Zuschlagskalkulation</h3>${h221}<h3>EFB 222 – Preisermittlung bei Kalkulation über die Endsumme</h3>${h222}<h3>EFB 223 – Aufgliederung der Einheitspreise</h3>${h223}`);
  }
  function printEfb(form) {
    const titles={'221':'EFB-Preis 221 – Preisermittlung bei Zuschlagskalkulation','222':'EFB-Preis 222 – Preisermittlung bei Kalkulation über die Endsumme','223':'EFB-Preis 223 – Aufgliederung der Einheitspreise'};
    if(!titles[form])throw Error('Formblatt unbekannt.');
    const sheets=efbSheets(),body=`<h1>${esc(titles[form])}</h1><p>Übertragungshilfe aus DachWerkPro – maßgeblich ist das Formblatt aus den Vergabeunterlagen.</p>${sheets['h'+form]}`;
    const frame=document.createElement('iframe');frame.className='dwp-print-frame';frame.title='Druckansicht';document.body.append(frame);
    const doc=frame.contentDocument;
    if(!window.DWPDocument)throw Error('Original-Briefpapier konnte nicht geladen werden. Bitte Anwendung neu laden.');
    frame.onload=()=>window.DWPDocument.ready(doc).then(()=>{frame.contentWindow.focus();frame.contentWindow.print();}).catch(showError);
    doc.open();doc.write(window.DWPDocument.render({title:'EFB '+form+' '+(db.project()?.data.name || ''),body,company:db.data.settings}));doc.close();
    setTimeout(()=>frame.remove(),60000);
  }
  function offerChoices() {
    const assigned=db.list('orders').filter(r=>r.status==='Freigegeben').flatMap(o=>db.get(o.data.offerId).data.positions);
    const ids=new Set(assigned.map(p=>p.id)),groups=new Set(assigned.map(p=>p.choiceGroup).filter(Boolean));
    return db.calculation().positions.filter(p=>p.kind!=='Nachtrag' && !ids.has(p.id) && !groups.has(p.choiceGroup));
  }
  function specialOfferFields() {
    const rows=offerChoices(),groups=[...new Set(rows.map(p=>p.choiceGroup).filter(Boolean))];
    return `<div id="dwp-offer-options">${groups.map((g,i)=>`<fieldset><legend>Wahlgruppe ${esc(g)}</legend>${rows.filter(p=>p.choiceGroup===g).map(p=>`<label><input type="radio" name="choice-${i}" data-offer-position value="${esc(p.id)}" ${p.kind==='Grundposition'?'checked':''}>${esc(p.number)} · ${esc(p.text)} · ${money(p.gp)} (${esc(p.kind)})</label>`).join('')}</fieldset>`).join('')}${rows.filter(p=>p.kind==='Bedarfsposition').map(p=>`<label><input type="checkbox" data-offer-position value="${esc(p.id)}">Bedarfsposition aufnehmen: ${esc(p.number)} · ${esc(p.text)} · ${money(p.gp)}</label>`).join('')}<p>Je Wahlgruppe eine Ausführung wählen. Nicht gewählte Bedarfs- und Alternativpositionen werden im Angebot separat ohne Addition ausgewiesen. Zur späteren Beauftragung vor Auftragserteilung eine neue Angebotsfassung mit der gewünschten Auswahl freigeben.</p><strong id="dwp-choice-total"></strong></div>`;
  }
  function updateChoiceTotal() {
    const target=main.querySelector('#dwp-choice-total');if(!target)return;
    const selected=new Set([...main.querySelectorAll('[data-offer-position]:checked')].map(el=>el.value));
    const rows=offerChoices(),total=core.round(rows.filter(p=>!['Grundposition','Alternativposition','Bedarfsposition'].includes(p.kind) || selected.has(p.id)).reduce((sum,p)=>sum+p.gp,0));
    target.textContent='Gewählte Angebotsvariante netto: '+money(total);
  }
  function offerTermFields() {
    return `<div id="dwp-offer-terms" class="quick-form">${field('Angebot gültig bis einschließlich','<input name="validUntil" type="date">')}${field('Zahlungsbedingungen','<textarea name="paymentTerms" maxlength="10000"></textarea>')}${field('Ausführungsbedingungen / Termine','<textarea name="executionTerms" maxlength="10000"></textarea>')}${field('Angebotshinweise','<textarea name="offerNotes" maxlength="10000"></textarea>')}</div><p>Diese Angaben werden mit der Angebotsfassung gespeichert und in die Auftragsbestätigung übernommen. Geänderte Vereinbarungen vor der Beauftragung in einer neuen Angebotsfassung festhalten.</p>`;
  }
  function snapshots(kind) {
    const originals=db.list('offers').filter(r=>!r.data.baseOfferId);
    const orders=db.list('orders').filter(r=>r.status==='Freigegeben' && !db.get(r.data.offerId)?.data.baseOfferId);
    const originalInvoices=db.list('invoices').filter(r=>!r.data.stornoOf && !db.list('invoices').some(s=>s.data.stornoOf===r.id));
    const options=rows=>rows.map(r=>`<option value="${esc(r.id)}">${esc(names(r.id))}</option>`).join('');
    const invoiceFields=kind==='invoices'?`<div id="dwp-invoice-options" class="quick-form">${field('Hauptauftrag',`<select name="orderId"><option value="">Letzter freigegebener Hauptauftrag</option>${options(orders)}</select>`)}${field('Rechnungsart',`<select name="invoiceType"><option>Schlussrechnung</option><option>Abschlagsrechnung</option><option>Teilrechnung</option></select>`)}${field('Kumulativer Leistungsanteil % (Aufmaß bzw. Pauschalsumme)',`<input name="percentage" inputmode="decimal" value="100">`)}${field('Zahlungsziel in Tagen (Fälligkeit = Rechnungsdatum + Tage)',`<input name="paymentDays" inputmode="numeric" value="${esc(db.paymentDays())}">`)}</div><p>Bei Abschlägen/Teilrechnungen den kumulativen Leistungsanteil angeben. Bereits berechnete Mengen werden abgezogen. Schlussrechnungen rechnen den verbleibenden freigegebenen Leistungsstand ab. Bei Pauschalpreis (im Auftrag angehakt) wird ohne Aufmaß in % der Pauschalsumme abgerechnet, z. B. 30 % Abschlag vor Baubeginn. XRechnung und ZUGFeRD sind noch nicht freigegeben.</p>`:'';
    const extra=kind==='offers'?panel('Nachtragsangebot zum Hauptauftrag',`<p>Nachtragspositionen im LV als Nachtrag kennzeichnen, technisch prüfen und freigeben. Ein Nachtragsangebot wird nach seiner Beauftragung in die Abrechnung des Hauptauftrags übernommen.</p><form id="dwp-change-offer" class="quick-form">${field('Hauptangebot',`<select name="baseOfferId" required><option value="">Bitte auswählen</option>${options(originals)}</select>`)}${field('Nachtragsnummer',`<select name="changeNumber">${[...new Set(db.list('lv').filter(r=>r.data.kind==='Nachtrag').map(r=>r.data.changeNumber || ''))].map(n=>`<option value="${esc(n)}">${esc(n || 'Ohne Nachtragsnummer')}</option>`).join('')}</select>`)}${offerTermFields().replace('id="dwp-offer-terms"','id="dwp-change-terms"')}<button class="button button-primary" type="submit">Nachtragsangebot freigeben</button></form>`):panel('Rechnung stornieren',`<p>Das Original bleibt erhalten. Die Stornorechnung führt die Gegenbuchung mit eigenem Beleg und Begründung. Bereits erhaltene Zahlungen bleiben bestehen; Rückzahlungen werden separat auf den Stornobeleg gebucht.</p><form id="dwp-storno" class="quick-form">${field('Rechnung',`<select name="invoiceId" required><option value="">Bitte auswählen</option>${options(originalInvoices)}</select>`)}${field('Stornogrund',`<input name="reason" required>`)}<button class="button button-primary" type="submit">Stornorechnung erzeugen</button></form>`);
    return panel(kind==='offers'?'Angebotsfassungen':'Rechnungsfassungen',`<p>Jede Ausgabe speichert Kunde, Projekt, Leistungspositionen, Preise und Steuer als feste Fassung. Rechnungen übernehmen beauftragte Preise und freigegebene Aufmaßmengen.</p>${invoiceFields}${kind==='offers'?specialOfferFields()+offerTermFields():''}${btn(kind==='offers'?'Angebot freigeben':'Rechnung freigeben','issue',kind,true)}${table(['Nummer','Art','Netto','USt','Brutto','Ausgabe'],db.list(kind).map(r=>[esc(r.data.number),esc(r.data.title)+(r.module==='offers'?` · ${esc(r.data.changeNumber || 'Hauptangebot')} · Version ${esc(r.data.version || 1)}${db.list('offers').some(next=>next.data.supersedesOfferId===r.id)?' · Ersetzt':''}`:''),money(r.data.net),money(r.data.taxAmount),money(r.data.gross),`${kind==='offers'?btn('Öffnen','offer-open',r.id):''}${btn('Drucken / PDF','print',r.id)}${btn('CSV','snapshot-csv',r.id)}`]))}`)+extra;
  }
  function offerQuestion(message) {
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='dwp-offer-question';
      dialog.innerHTML=`<h2>${esc(message)}</h2><div class="dwp-actions"><button type="button" class="button button-primary" data-answer="yes">Ja</button><button type="button" class="button button-secondary" data-answer="no">Nein</button></div>`;
      const done=value=>{dialog.close();dialog.remove();resolve(value);};
      dialog.addEventListener('click',e=>{const b=e.target.closest('[data-answer]');if(b)done(b.dataset.answer==='yes');});
      dialog.addEventListener('cancel',e=>{e.preventDefault();done(false);});document.body.append(dialog);dialog.showModal();
    });
  }
  function offerEditor(record,editable) {
    const groups=[['positions','Hauptpositionen'],['optionalPositions','Bedarfspositionen - separat'],['alternativePositions','Alternativen - separat']];
    const control=(p,key,label)=>{const value=window.DWPOfferEdit.defaults(p,record.data.company)[key];return field(label,`<input name="${esc(key)}" data-offer-input="${esc(key)}" ${editable?'':'disabled'} ${key==='product'?'maxlength="500"':'inputmode="decimal" required'} value="${esc(value)}">`);};
    shell('Angebot '+record.data.number,panel(editable?'Angebot bearbeiten':'Angebot ansehen',`<p>Die gespeicherte Fassung bleibt erhalten. Änderungen werden als neuer Entwurf gespeichert. Feste Zielpreise werden bei Kostenänderungen neu berechnet.</p><form id="dwp-offer-edit" data-source="${esc(record.id)}">${groups.filter(([key])=>record.data[key]?.length).map(([key,title])=>`<h3>${esc(title)}</h3>${record.data[key].map(p=>`<fieldset data-offer-row="${esc(p.id)}"><legend>${esc(p.number)} ${esc(p.text)}</legend><p>${esc(p.qty)} ${esc(p.unit)}</p><div class="quick-form dwp-offer-costs">${control(p,'material','Material EUR je Einheit')}${control(p,'minutes','Minuten je Einheit')}${control(p,'wage','Stundenlohn EUR')}${control(p,'product','Kalkuliert mit')}</div><p data-offer-result>EP ${money(p.ep)} · GP ${money(p.gp)}</p></fieldset>`).join('')}`).join('')}<p id="dwp-offer-total">Netto ${money(record.data.net)} · USt ${money(record.data.taxAmount)} · Brutto ${money(record.data.gross)}</p><p>Vor dem Speichern muss die PDF erneuert werden. „Nein“ lässt die Änderungen offen und speichert nichts.</p>${editable?'<button class="button button-primary" type="submit">Speichern</button>':btn('Bearbeiten','offer-edit',record.id)}${btn('Zurück zu Angeboten','open','offers')}</form>`));
  }
  function offerInputs(form){return [...form.querySelectorAll('[data-offer-row]')].map(row=>({id:row.dataset.offerRow,...Object.fromEntries([...row.querySelectorAll('[data-offer-input]')].map(el=>[el.dataset.offerInput,el.value]))}));}
  function updateOfferPreview(form) {
    const record=db.get(form.dataset.source),inputs=new Map(offerInputs(form).map(p=>[p.id,p]));let net=0;
    for(const key of ['positions','optionalPositions','alternativePositions'])for(const p of record.data[key] || []){
      const input=inputs.get(p.id),defaults=window.DWPOfferEdit.defaults(p,record.data.company);
      const calculated=window.DWPOfferEdit.calculate(p,input,record.data.company);
      const same=['material','minutes','wage'].every(k=>Number(String(input[k]).replace(',','.'))===Number(defaults[k])) && input.product.trim()===defaults.product;
      const next=same?p:calculated;
      const row=[...form.querySelectorAll('[data-offer-row]')].find(row=>row.dataset.offerRow===p.id);
      row.querySelector('[data-offer-result]').textContent='EP '+money(next.ep)+' · GP '+money(next.gp);if(key==='positions')net+=next.gp;
    }
    net=core.round(net);const tax=core.round(net*record.data.tax/100);form.querySelector('#dwp-offer-total').textContent='Netto '+money(net)+' · USt '+money(tax)+' · Brutto '+money(core.round(net+tax));
  }
  function controlling() {
    const c=db.controlling();
    return panel('Projektwirtschaftlichkeit',table(['Kennzahl','Betrag'],[['Kalkulierte Einzelkosten',money(c.planned)],['Zusätzliche geplante Gemeinkosten',money(c.plannedOverhead)],['Geplante Gesamtkosten',money(c.plannedTotal)],['Erfasste Stundenkosten',money(c.times)],['Kostenrelevante Eingangsrechnungen',money(c.incoming)],['NU-Kostenansätze ohne zugeordnete Eingangsrechnung',money(c.subcontracts)],['NU-Auftrags-/Kostenansätze gesamt (nicht zusätzlich addiert)',money(c.commitments)],['Erfasste Einzelkosten und NU-Kostenansätze',money(c.directActual)],['Zusätzlich erfasste Ist-Gemeinkosten',money(c.actualOverhead)],['Ist-Kosten gesamt',money(c.actual)],['Abgerechneter Umsatz netto',money(c.revenue)],['Skonto und Ausbuchungen netto (mindern das Ergebnis)',money(c.discountNet || 0)],['Vorläufiges Ergebnis nach erfassten Gemeinkosten',money(c.result)],['Ausgangsrechnungen brutto',money(c.gross)],['Zahlungen brutto',money(c.paid)],['Skonto / Abzüge brutto',money(c.discount || 0)],['Restbeträge ausgebucht brutto',money(c.writeOff || 0)],['Restbeträge auf Zwischenkonto brutto',money(c.suspense || 0)],['Sicherheitseinbehalt offen brutto (blockiert den Abschluss nicht)',money(c.retained || 0)],['Offener Zahlungsbetrag',money(c.outstanding)]]))+((c.retention || []).length?panel('Offene Sicherheitseinbehalte',`<p>Nach Ablauf der Gewährleistung beim Kunden anfordern und als „Einbehalt ausgezahlt“ buchen – auch im abgeschlossenen Projekt möglich.</p>${table(['Rechnung','Offen brutto','Einbehalt bis'],c.retention.map(r=>[esc(db.get(r.invoiceId)?.data.number || ''),money(r.open),esc(r.until || '')]))}`):'')+panel('Vollständigkeitskontrolle der erfassten Kosten',`<p>Prüft offene Freigaben, Bestellungen ohne zugeordneten Kostenbeleg, vorläufige NU-Ansätze und fehlende Stunden-/Materialbelege. Nicht erfasste Geschäftsvorfälle und die materielle Vollständigkeit einzelner Rechnungen müssen zusätzlich anhand der Buchhaltung geprüft werden.</p>${db.costChecks().length?table(['Prüfhinweis','Bereich'],db.costChecks().map(f=>[esc(f.message),btn(core.definitions[f.module].name,'open',f.module)])):'<p>Keine offenen Prüfhinweise im erfassten Bestand.</p>'}`)+panel('Kosten vollständig erfassen',`<p>NU-Eingangsrechnungen mit dem NU-Kostenvorgang verknüpfen. Freigegebene, kostenrelevante Rechnungen ersetzen dessen vorläufigen Kostenansatz automatisch. Material und sonstige Kosten nicht zusätzlich als NU-Kosten erfassen. Zusätzliche Gemeinkosten im Projektstamm mit Abgrenzung und Nachweis erfassen. Bereits im Stundenkostensatz oder in Eingangsrechnungen enthaltene Kosten nicht nochmals ansetzen. Das Ergebnis bildet ausschließlich erfasste Kosten und freigegebene Vorgänge ab.</p>${btn('Zeiten','open','times')}${btn('Eingangsrechnungen','open','incoming')}${btn('Fremdleistungen','open','subcontracts')}${btn('Zahlungen','open','payments')}`);
  }
  function importView() {
    let legacy=[];try{legacy=JSON.parse(localStorage.getItem('dwp-lv-import-v1') || '{}').workingCopies || [];}catch{}
    return panel('LV in das aktuelle Projekt übernehmen',`<p>CSV: Pflichtspalten number;text;qty;unit. Optional: material;minutes;equipment;subcontract;groupPath;kind;changeNumber;discountPercent. GAEB DA XML 3.2/3.3: X81 Leistungsbeschreibung, X82 Kostenanschlag, X83 Angebotsaufforderung, X84 Angebotsabgabe und X86 Auftragserteilung mit normalen Mengenpositionen und bis fünf Titelstufen. GAEB 90 (D81, D82, D83, D84, D86) im DOS-Zeichensatz nach denselben Regeln. Einheitspreise aus X82/X84/X86 bzw. D82/D84/D86 werden nur als ungeprüfter Zielpreis übernommen; Positionen ohne Menge werden gesperrte Prüfvorgänge. Sonderpositionen und Vorbemerkungen werden mit Originalinhalt und Wandlungsvorschlag in die LV-/Vertragsprüfung übernommen. Offene Prüfungen sperren Angebote und Aufträge.</p><p>PDF bis 10 MB; CSV, GAEB XML, GAEB 90, XLSX und XLS (Excel 2.0 bis 2003) bis 1 MB.</p><label>LV-Datei<input id="dwp-import-file" type="file" accept=".csv,.xml,.x81,.x82,.x83,.x84,.x86,.d81,.d82,.d83,.d84,.d86,.xlsx,.xls,.pdf,application/pdf,text/csv,application/xml,text/xml,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><label><input id="dwp-import-ocr" type="checkbox"> Scan-Texterkennung bei der nächsten PDF-Dateiauswahl (Deutsch)</label><p>Seiten mit weniger als 35 Textzeichen werden als Scan geprüft. Höchstens 20 Scanseiten; erkannte Texte immer am Original kontrollieren.</p><p id="dwp-import-progress" role="status" aria-live="polite"></p><button type="button" class="button button-secondary" data-dwp="cancel-import-read" hidden>Einlesen abbrechen</button><form id="dwp-import"><label>Format<select name="format" id="dwp-import-format"><option value="CSV">CSV</option><option value="GAEB XML">GAEB XML 3.2/3.3 (X81–X86)</option><option value="GAEB 90">GAEB 90 (D81–D86)</option><option value="Excel Prüfquelle">Excel XLSX / XLS</option><option value="PDF Prüfquelle">PDF-Text zur Prüfung</option></select></label><label>Quelle / Dateiname<input name="source" id="dwp-import-source" placeholder="Dateiname oder Herkunft"></label><div id="dwp-excel-controls"></div><label>Dateiinhalt<textarea name="csv" id="dwp-csv" rows="8" required placeholder="number;text;qty;unit;material;minutes&#10;010;Abdichtung;100;m²;15,50;10"></textarea></label><div class="dwp-actions">${btn('Vorschau prüfen','preview-import')}<button class="button button-primary" type="submit">In Projekt übernehmen</button></div></form><div id="dwp-import-preview"></div><p>GAEB-Texte werden als Klartext übernommen. Briefkopf, Textformatierung und PDF-Originale bleiben außerhalb dieser Positionsübernahme. Das eingelesene GAEB-XML bleibt im Importjournal erhalten. Alle Positionen bleiben ungeprüft; Preise und Zeitansätze anschließend ergänzen. Excel XLSX / XLS (BIFF8 sowie Excel 5.0/95 und älter): Blatt und Spalten zuordnen, Formeln und unklare Zeilen gesondert prüfen. PDF mit Textschicht: seitenweise Textprüfung ohne automatische Mengenübernahme. Im Importjournal wird der ausgelesene Text gespeichert; das Original-PDF bitte zusätzlich im DMS ablegen. Scan-Texterkennung Deutsch ist optional verfügbar; Scantexte bleiben gesperrte Prüfvorgänge. Noch offen: iPhone-Abnahme, GAEB 2000 (P8x, bitte als XML 3.3 oder GAEB 90 exportieren), GAEB XML 3.0/3.1 und Nebenangebote X85/D85.</p>${btn('Bisherigen Importmanager öffnen','legacy-import')}`)+panel('Vorhandene Arbeitskopien übernehmen',`<p>Alte Browserbestände werden erhalten. Eine Übernahme kopiert ausdrücklich gewählte Positionen in das aktuell ausgewählte Projekt. Anschließend neu prüfen und freigeben.</p>${table(['Arbeitskopie','Positionen','Übernahme'],legacy.map(w=>[esc(w.name),esc(w.positions?.length || 0),btn('In aktuelles Projekt kopieren','legacy-copy',w.id)]))}`);
  }
  function importJournal() {
    return panel('Importjournal',table(['Quelle','Format','Übernahme','Original'],db.list('imports').map(r=>[esc(r.data.source),esc(r.data.format),esc(r.data.notes),(r.originalText?btn('Originaldaten anzeigen','import-original',r.id):'')+(r.originalText && ['CSV','GAEB XML','GAEB 90'].includes(r.data.format)?btn('Übernommene Textquelle herunterladen','import-text-download',r.id):'')+(r.hasOriginalWorkbook?btn('Excel-Original herunterladen','workbook-download',r.id):'')])));
  }
  function importInput() {
    if(importRead)throw Error('Datei wird noch eingelesen. Bitte warten oder das Einlesen abbrechen.');
    const format=document.querySelector('#dwp-import-format').value;
    const input={text:document.querySelector('#dwp-csv').value,format,source:document.querySelector('#dwp-import-source').value,projectId:db.data.selectedProject,revision:db.data.revision};
    if(format==='Excel Prüfquelle'){
      if(!excelSource)throw Error('Bitte zuerst eine XLSX- oder XLS-Datei auswählen.');
      input.sheet=Number(document.querySelector('#dwp-excel-sheet').value);input.header=Number(document.querySelector('#dwp-excel-header').value);
      input.mapping=Object.fromEntries([...document.querySelectorAll('[data-excel-map]')].map(el=>[el.dataset.excelMap,Number(el.value)]));
      input.workbook=excelSource.base64;
    }
    return input;
  }
  function cancelImportRead() {
    const job=importRead;if(!job)return;
    importRead=null;job.controller.abort();
    for(const control of job.form.elements)control.disabled=false;
    job.form.removeAttribute('aria-busy');
    if(job.ocrToggle)job.ocrToggle.disabled=false;
    const cancel=main.querySelector('[data-dwp="cancel-import-read"]');if(cancel)cancel.hidden=true;
  }
  async function readImportFile(fileInput) {
    const file=fileInput.files[0];if(!file)return;
    cancelImportRead();
    const form=main.querySelector('#dwp-import'),projectId=db.data.selectedProject;
    const progress=main.querySelector('#dwp-import-progress'),preview=main.querySelector('#dwp-import-preview');
    const cancel=main.querySelector('[data-dwp="cancel-import-read"]');
    const ocrToggle=main.querySelector('#dwp-import-ocr'),useOcr=ocrToggle.checked;
    const job={form,ocrToggle,controller:new AbortController()};importRead=job;ocrToggle.disabled=true;
    const active=()=>importRead===job && form.isConnected && db.data.selectedProject===projectId && fileInput.files[0]===file;
    importPreview=null;excelSource=null;
    form.querySelector('#dwp-csv').value='';form.querySelector('#dwp-csv').readOnly=false;
    form.querySelector('#dwp-import-source').value='';form.querySelector('#dwp-import-format').value='CSV';
    preview.textContent='';main.querySelector('#dwp-excel-controls').textContent='';main.querySelector('#dwp-error').textContent='';
    state.unsavedChanges=true;
    for(const control of form.elements)control.disabled=true;
    form.setAttribute('aria-busy','true');cancel.hidden=false;progress.textContent='Datei wird eingelesen …';
    try {
      const isXls=/\.xls$/i.test(file.name),isExcel=/\.xlsx?$/i.test(file.name),isPdf=/\.pdf$/i.test(file.name);
      if(!file.size)throw Error('Die gewählte Datei ist leer.');
      if(file.size>(isPdf?10_000_000:1_000_000))throw Error(isPdf?'PDF-Datei höchstens 10 MB.':'LV-Datei höchstens 1 MB.');
      if(/\.p8\d$/i.test(file.name))throw Error('GAEB 2000 (P81–P86) wird nicht direkt gelesen. Bitte im AVA-Programm als GAEB XML 3.3 oder GAEB 90 (D8x) exportieren.');
      if(!/\.(csv|xml|x8[1-6]|d8[1-6]|xlsx|xls|pdf)$/i.test(file.name))throw Error('Bitte PDF, CSV, XLSX, XLS, GAEB XML (X81–X86) oder GAEB 90 (D81–D86) wählen.');
      const isGaeb90=/\.d8[1-6]$/i.test(file.name);
      let text='',excel,encoding='';
      if(isExcel){
        const bytes=new Uint8Array(await file.arrayBuffer());if(!active())return;
        const book=isXls?await window.DWPXlsImport.read(bytes,{signal:job.controller.signal}):window.DWPSpreadsheetImport.parse(bytes);
        if(!active())return;
        let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        excel={book,base64:btoa(binary),name:file.name};text=JSON.stringify(book,null,2);
      }else if(isPdf){
        text=JSON.stringify(await window.DWPPdfImport.extract(file,(page,total)=>{
          if(active())progress.textContent=`PDF: Seite ${page} von ${total} eingelesen …`;
        },undefined,{signal:job.controller.signal,ocr:useOcr,ocrProgress:(page,total,value)=>{
          if(active())progress.textContent=`Texterkennung: Seite ${page} von ${total} · ${Math.round(value*100)} % …`;
        }}));
      }else if(isGaeb90){
        if(!window.DWPGaeb90Import)throw Error('GAEB-90-Leser fehlt. Bitte die Anwendung neu laden.');
        ({text,encoding}=window.DWPGaeb90Import.decode(new Uint8Array(await file.arrayBuffer())));
      }else text=await file.text();
      if(!active())return;
      excelSource=excel || null;
      form.querySelector('#dwp-csv').value=text;form.querySelector('#dwp-csv').readOnly=isExcel || isPdf;
      form.querySelector('#dwp-import-format').value=isExcel?'Excel Prüfquelle':isPdf?'PDF Prüfquelle':isGaeb90?'GAEB 90':/\.(xml|x8[1-6])$/i.test(file.name)?'GAEB XML':'CSV';
      form.querySelector('#dwp-import-source').value=file.name;
      if(isExcel)excelControls();
      progress.textContent=useOcr&&isPdf?'PDF eingelesen. Erkannte Texte am Original prüfen; anschließend Vorschau prüfen.':isGaeb90?`GAEB 90 eingelesen (Zeichensatz ${encoding}). Umlaute in der Vorschau kontrollieren.`:'Datei eingelesen. Bitte Vorschau prüfen.';
    }catch(error){
      if(active()){progress.textContent='Datei konnte nicht eingelesen werden. Bitte erneut auswählen.';fileInput.value='';showError(error);}
    }finally{
      if(importRead===job)cancelImportRead();
    }
  }
  function downloadWorkbook(record) {
    if(!record?.originalWorkbook)throw Error('Excel-Original nicht verfügbar.');
    const bytes=Uint8Array.from(atob(record.originalWorkbook),c=>c.charCodeAt(0));
    download(record.workbookName || 'LV.xlsx',bytes,/\.xls$/i.test(record.workbookName || '')?'application/vnd.ms-excel':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  function importSource(input,report) {
    return {source:input.source || input.format,format:input.format,title:'LV-Import '+(input.source || input.format),findings:report.findings,originalText:['CSV','GAEB XML','GAEB 90','PDF Prüfquelle'].includes(input.format)?input.text:input.format==='Excel Prüfquelle'?JSON.stringify(excelSource.book):'',originalWorkbook:input.workbook,workbookName:excelSource?.name,mapping:input.format==='Excel Prüfquelle'?{sheet:input.sheet,header:input.header,columns:input.mapping}:undefined};
  }
  function downloadImportText(record) {
    if(record?.module!=='imports' || record.projectId!==db.data.selectedProject || !record.originalText || !['CSV','GAEB XML','GAEB 90'].includes(record.data.format))throw Error('Import-Textquelle nicht verfügbar.');
    const csv=record.data.format==='CSV',extension=csv?'csv':record.data.format==='GAEB 90'?(window.DWPGaeb90Import?.extension?.(record.originalText) || 'd83'):(window.DWPGaebImport?.extension?.(record.originalText) || 'x83');
    // The saved, reviewed text is exported as UTF-8; it is not a byte copy of the selected file.
    const name=String(record.data.source || 'LV').split(/[\\/]/).pop().replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{N}_.-]/gu,'_').slice(0,120) || 'LV';
    // GAEB 90 wird wieder im DOS-Zeichensatz (CP850) mit CR/LF ausgegeben, damit AVA-Programme die Datei lesen können.
    if(record.data.format==='GAEB 90')return download(name+'.'+extension,window.DWPGaeb90Import.encode(record.originalText),'application/octet-stream');
    download(name+'.'+extension,record.originalText,csv?'text/csv;charset=utf-8':'application/xml;charset=utf-8');
  }
  function excelControls(sheetIndex=0,headerRow) {
    const sheet=excelSource.book.sheets[sheetIndex];
    const header=headerRow || sheet.rows.find(r=>r.values.some(c=>c && c.value!==''))?.index || 1;
    const columns=sheet.rows.find(r=>r.index===header)?.values || [];
    const aliases={number:['number','pos','position','oz','positionsnummer'],text:['text','leistung','leistungstext','leistungsbeschreibung','kurztext'],longText:['langtext'],qty:['qty','menge'],unit:['unit','einheit','meh'],groupPath:['grouppath','titel','gliederung'],kind:['kind','leistungsart'],choiceGroup:['choicegroup','wahlgruppe'],changeNumber:['changenumber','nachtragsnummer'],material:['material'],minutes:['minutes','minuten'],equipment:['equipment','geraete','geräte'],subcontract:['subcontract','nu'],targetEp:['targetep','zielpreis','ep','einheitspreis'],discountPercent:['discountpercent','rabatt']};
    const fields=[...core.definitions.lv.fields.filter(f=>Object.hasOwn(aliases,f.key)),{key:'longText',label:'Zusätzlicher Langtext zur Leistungsbeschreibung'}];
    const options=columns.map((c,i)=>c?{i,label:c.address+' · '+String(c.value || 'Spalte '+(i+1))}:null).filter(Boolean);
    const bfw=window.DWPSpreadsheetImport.bfwProfile(columns);
    const bfwHint=bfw?'<p><strong>BFW-Übergabeschema erkannt.</strong> Pos, Menge, MEH, Kurztext, Langtext und EP sind vorausgewählt. Beide Texte werden kombiniert; EP wird als Zielpreis importiert und muss vor der Angebotsfreigabe geprüft werden. PA wird wegen ungeklärter Bedeutung nicht automatisch übernommen. Leere Vorlagen enthalten keine importierbaren Positionen.</p>':'';
    document.querySelector('#dwp-excel-controls').innerHTML=`<p>Excel-Original bleibt erhalten. Ein Blatt pro Übernahme; Formeln werden als Prüfvorgang übernommen und nicht ausgeführt.</p>${bfwHint}${field('Arbeitsblatt',`<select id="dwp-excel-sheet">${excelSource.book.sheets.map((b,i)=>`<option value="${i}" ${i===sheetIndex?'selected':''}>${esc(b.name)}${b.hidden?' (ausgeblendet)':''}</option>`).join('')}</select>`)}${field('Zeile mit Spaltenüberschriften',`<input id="dwp-excel-header" type="number" min="1" max="10000" value="${header}">`)}<div class="quick-form">${fields.map(f=>{const suggested=bfw&&bfw.mapping[f.key]>=0?options.find(o=>o.i===bfw.mapping[f.key]):options.find(o=>aliases[f.key].includes(String(columns[o.i].value).trim().toLowerCase().replace(/[.:%]/g,'')));return field(f.label+(['number','text','qty','unit'].includes(f.key)?' *':''),`<select data-excel-map="${f.key}"><option value="-1">Nicht zugeordnet</option>${options.map(o=>`<option value="${o.i}" ${suggested?.i===o.i?'selected':''}>${esc(o.label)}</option>`).join('')}</select>`);}).join('')}</div>`;
  }
  function parsedImport(input) {
    if(input.format==='PDF Prüfquelle')return window.DWPPdfImport.report(input.text);
    if(input.format==='CSV')return {rows:csvRows(input.text),findings:[]};
    if(input.format==='Excel Prüfquelle')return window.DWPSpreadsheetImport.report(excelSource.book,input.sheet,input.header,input.mapping);
    if(input.format==='GAEB 90'){
      if(!window.DWPGaeb90Import)throw Error('GAEB-90-Leser fehlt. Bitte die Anwendung neu laden.');
      return window.DWPGaeb90Import.report(input.text,{fileName:input.source});
    }
    if(!window.DWPGaebImport)throw Error('GAEB-Parser fehlt. Bitte die Anwendung neu laden.');
    return window.DWPGaebImport.report(input.text);
  }
  function csvRows(text,required=['number','text','qty','unit']) {
    const delimiter=text.split(/\r?\n/)[0].includes(';')?';':',';
    const rows=[];let row=[],cell='',quoted=false;
    text=text.replace(/^\uFEFF/,'');
    for(let i=0;i<text.length;i++) {
      const ch=text[i];
      if(ch==='"'){if(quoted && text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
      else if(ch===delimiter && !quoted){row.push(cell);cell='';}
      else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}
      else cell+=ch;
    }
    if(quoted)throw Error('CSV: Anführungszeichen nicht geschlossen.');
    row.push(cell);if(row.some(v=>v.trim()))rows.push(row);
    const headers=rows.shift()?.map(v=>v.trim());
    if(!headers || !required.every(k=>headers.includes(k)))throw Error(`CSV-Pflichtspalten fehlen: ${required.join(', ')}.`);
    if(new Set(headers).size!==headers.length)throw Error('CSV enthält doppelte Spaltennamen.');
    return rows.map((values,i)=>{if(values.length!==headers.length)throw Error(`CSV-Zeile ${i+2}: falsche Spaltenzahl.`);return Object.fromEntries(headers.map((h,j)=>[h,values[j]]));});
  }
  function letterheadImagesPanel() {
    const imgs=db.data.letterhead || {};
    const row=(key,label,hint)=>`<div class="field-span"><strong>${esc(label)}</strong><p>${esc(hint)}</p>${imgs[key]?`<img src="${imgs[key]}" alt="${esc(label)}" style="max-height:70px;max-width:220px;display:block;margin:6px 0;background:#fff;border:1px solid #ddd">${btn('Entfernen','letterhead-remove',key)}`:'<p><em>Noch nicht hinterlegt.</em></p>'}<label>Datei auswählen (PNG oder JPG)<input type="file" accept="image/png,image/jpeg" data-letterhead-upload="${key}"></label></div>`;
    return panel('Unterschrift und Siegel für das Briefpapier',`<p>Werden nur in deinem DachWerkPro gespeichert, nicht im Programmcode.</p>${row('signature','Unterschrift','Erscheint über der Unterschriftszeile von Angeboten, Auftragsbestätigungen und Rechnungen.')}${row('seal','DGuSV-Siegel','Erscheint unten rechts in der Fußzeile jeder Seite.')}`);
  }
  async function letterheadImage(file,key) {
    if(!/^image\/(png|jpeg)$/.test(file.type))throw Error('Bitte eine PNG- oder JPG-Datei wählen.');
    if(file.size>8*1024*1024)throw Error('Bild höchstens 8 MB.');
    const url=URL.createObjectURL(file);
    try{
      const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Bild konnte nicht gelesen werden.'));i.src=url;});
      const max=key==='seal'?300:600,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL(key==='seal' && file.type==='image/jpeg'?'image/jpeg':'image/png',.9);
    } finally {URL.revokeObjectURL(url);}
  }
  function settings() {
    const s=db.data.settings;
    return panel('Betriebsdaten',`<form id="dwp-company" class="quick-form">${field('Betrieb / Briefkopf',`<input name="company" value="${esc(s.company)}" required>`)}${field('Anschrift',`<textarea name="address">${esc(s.address || 'Upsalastraße 48 · 28719 Bremen')}</textarea>`)}${field('Inhaber',`<input name="proprietor" value="${esc(s.proprietor || 'Stephan Mangel')}">`)}${field('E-Mail',`<input name="email" type="email" value="${esc(s.email || 'info@dachwerkpro.de')}">`)}${field('Telefon',`<input name="phone" value="${esc(s.phone || '')}">`)}${field('Internetseite',`<input name="website" value="${esc(s.website || 'dachwerkpro.de')}">`)}${field('Umsatzsteuer',`<select name="smallBusiness"><option value="false" ${s.smallBusiness===true?'':'selected'}>Regelbesteuerung (USt laut Kalkulationsbasis)</option><option value="true" ${s.smallBusiness===true?'selected':''}>Kleinunternehmer – § 19 UStG, keine USt</option></select>`)}${field('Bundesland für Feiertage',`<select name="holidayState">${Object.entries(core.holidayStates).map(([k,v])=>`<option value="${k}" ${(s.holidayState || 'HB')===k?'selected':''}>${esc(v)}</option>`).join('')}</select>`)}${field('Belegnummern fortlaufend ab',`<input name="documentNumberStart" inputmode="numeric" pattern="[0-9]{1,4}" value="${esc(s.documentNumberStart ?? '')}" placeholder="0100">`)}<p class="field-span">Format: DWP-A-JJJJMM-NNNN/Version (A Angebot, AB Auftragsbestätigung, R Rechnung). Jede Belegart zählt fortlaufend weiter; ist bereits eine höhere Nummer vergeben, wird dort weitergezählt. Vor dem ersten neuen Beleg den letzten außerhalb der App vergebenen Zähler + 1 eintragen.</p><h3 class="field-span">Briefpapier (wie Schlussrechnung Rottmann/Tittmoning)</h3>${field('Kopf rechts – Zeilen unter dem Namen',`<textarea name="letterheadLines" rows="3">${esc(s.letterheadLines ?? (window.DWPDocument?.DEFAULTS.letterheadLines || ''))}</textarea>`)}${field('Absenderzeile – Bezeichnung vor dem Namen',`<input name="senderTitle" value="${esc(s.senderTitle ?? 'Dachdeckermeister')}">`)}${field('Fußzeile links – Zeilen',`<textarea name="footerQualifications" rows="5">${esc(s.footerQualifications ?? (window.DWPDocument?.DEFAULTS.footerQualifications || ''))}</textarea>`)}${field('Zeile unter der Unterschrift',`<input name="signatureLine" value="${esc(s.signatureLine ?? (window.DWPDocument?.DEFAULTS.signatureLine || ''))}">`)}${field('IBAN',`<input name="iban" value="${esc(s.iban || '')}" placeholder="DE.. .... .... .... .... ..">`)}${field('BIC (optional)',`<input name="bic" value="${esc(s.bic || '')}">`)}${field('Bank (optional)',`<input name="bankName" value="${esc(s.bankName || '')}">`)}${field('Steuernummer',`<input name="taxNumber" value="${esc(s.taxNumber || '')}">`)}${field('USt-IdNr. (optional)',`<input name="vatId" value="${esc(s.vatId || '')}">`)}${field('Zahlungshinweis auf Rechnungen',`<input name="paymentNote" value="${esc(s.paymentNote || 'Bitte zahlen Sie nach Rechnungserhalt ohne Abzug.')}">`)}<p class="field-span">Logo, rote Linien, Barcode mit Belegnummer, QR-Dokumentcode, Fußzeile und Seitenzahl kommen automatisch. Neue Belegfassungen übernehmen diese Angaben; bestehende freigegebene Fassungen behalten ihren gespeicherten Firmenstand.</p><button class="button button-primary" type="submit">Speichern</button></form>`)+letterheadImagesPanel()+panel('Sicherung und Wiederherstellung',`<p>Sichern, Sicherungsverlauf nach Datum und Uhrzeit, Ablage in Dropbox, Drive oder eigener Cloud und Wiederherstellung findest du im Modul „Sicherung“.</p>${btn('Modul Sicherung öffnen','open','backup',true)}`);
  }
  function openModule(id) {
    if(state.unsavedChanges && !window.confirm('Ungespeicherte Eingaben verwerfen und Bereich wechseln?')) return;
    id=validModule(id)?id:'dashboard';
    if(id!=='personnel')feedUrl='';
    if(moduleTrail.at(-1)!==id)moduleTrail.push(id);
    if(moduleTrail.length>100)moduleTrail.shift();
    window.history.replaceState(window.history.state,'',moduleUrl(id));
    renderingModule=true;
    try{return renderModule(id);}finally{renderingModule=false;}
  }
  function backModule() {
    if(state.unsavedChanges && !window.confirm('Ungespeicherte Eingaben verwerfen und zurückgehen?'))return;
    state.unsavedChanges=false;
    if(subpage){openModule(validModule(current)?current:(moduleTrail.at(-1)||'dashboard'));return;}
    if(moduleTrail.length>1)moduleTrail.pop();
    else moduleTrail=[];
    openModule(moduleTrail.at(-1)||'dashboard');
  }
  function renderModule(id) {
    current=id;editing=null;search='';importPreview=null;excelSource=null;
    const section=id==='register'?'documents':core.definitions[id]?.view || (['help','settings','users','backup'].includes(id)?id:'dashboard');
    state.currentView=section;localStorage.setItem('dwp-current-view',section);
    document.querySelectorAll('.nav-item[data-view]').forEach(item=>item.classList.toggle('is-active',item.dataset.view===section));
    if(window.DWPRemote?.active && core.definitions[id])window.DWPRemote.trackModule(id,db.data.selectedProject).catch(e=>showError(Error('Nutzungsprotokoll konnte nicht gespeichert werden: '+e.message)));
    if(id==='dashboard')return dashboard();
    if(id==='register') {
      shell('Modul 37 · Schriftverkehr-Sammelpool', '<div id="dwp-register"></div>');
      if(window.DWPRemote?.active)window.DWPRemote.trackModule('documents',db.data.selectedProject).catch(showError);
      if(!window.DWPRegister?.mount)return showError(Error('Dokumentenregister konnte nicht geladen werden.'));
      window.DWPRegister.mount({store:db,root:main.querySelector('#dwp-register'),notify:notice,showError,onSaved:()=>openModule('register')});
      return;
    }
    if(id==='workflow')return shell('Gemeinsamer Projektworkflow',workflowPanel());
    if(id==='access')return shell('Zugriff und Modulnutzung',accessPanel());
    if(id==='users')return renderUsers();
    if(id==='backup')return renderBackup();
    if(id==='audit')return shell('Änderungsprotokoll',auditPanel());
    if(id==='help')return shell('DachWerk Hilfe',panel('Durchgängiger Ablauf',`<ol><li>Kunde und Projekt anlegen.</li><li>LV erfassen oder CSV importieren, Material und Zeitansätze ergänzen.</li><li>Fachlich prüfen, Verantwortlichen nennen und LV freigeben.</li><li>Angebotsfassung erzeugen; Auftrag mit Angebotsbezug freigeben.</li><li>Aufmaß, Bautagebuch, Mängel, Zeiten und Kosten im gleichen Projekt erfassen.</li><li>Aufmaß freigeben, Rechnung erzeugen und Zahlungen zuordnen.</li><li>Nachkalkulation und Export prüfen.</li></ol><p>Der freie KI-Assistent ist noch nicht angeschlossen. Die Hilfe erläutert den tatsächlichen Funktionsstand.</p>`));
    if(id==='settings')return shell('Einstellungen',settings()+accountingSettings());
    const mod=core.definitions[id];if(!mod)return;
    if(id==='tenders' && !db.project())return shell(mod.name,berichte('freitag')+berichte('mandat')+panel('Projektbezug für eigene Vergaben',`<p>Die Berichte sind ohne Projekt lesbar. Um eine Vergabe als Vorgang zu erfassen, oben ein Projekt auswählen.</p>`));
    if(id==='knowledge' && !db.project())return shell(mod.name,knowledgeRegisterPanel([])+berichte('monatscheck')+panel('Projektbezug für eigene Einträge',`<p>Register und Merkblätter sind ohne Projekt lesbar. Für eigene Einträge oder „Ins Projekt“ oben ein Projekt auswählen.</p>`));
    if(mod.scope==='project' && !db.project())return shell(mod.name,panel('Projektbezug erforderlich',`<p>Bitte zuerst einen Kunden und ein Projekt anlegen. Danach das Projekt oben auswählen.</p>`));
    if(!special.has(id))return records(mod);
    let body='';
    if(['calculation','efb'].includes(id))body=calculation()+contributionPanel()+nuMarkupPanel()+(id==='efb'?efbBreakdown()+panel('BFW-Übergabe',`<p>Die separate XLS-Übergabedatei enthält Pos, Menge, MEH, Kurztext, Langtext, EP und PA. Hier werden die aktuellen LV-Positionen als Excel-kompatible CSV ausgegeben. PA bleibt leer, bis die Bedeutung der Zielsystem-Schnittstelle fachlich bestätigt ist. Vor der Übernahme Bedarfs-/Alternativpositionen prüfen.</p>${btn('BFW-Übergabe CSV herunterladen','bfw-csv')}`):'');
    if(['offers','invoices'].includes(id))body=snapshots(id);
    if(id==='controlling')body=controlling();
    if(id==='closing')body=journalPanel()+panel('Projektbezogenes Belegpaket',`<p>JSON enthält die Projektakte, CSV die Rechnungen und Kostenbelege. Das SKR03-Buchungsjournal oben umfasst alle sichtbaren Projekte.</p>${btn('Projektakte JSON','project-json')}${btn('Belegübersicht CSV','closing-csv')}`);
    if(id==='imports')body=importView()+importJournal();
    shell(mod.name,body);
    if(id==='offers')updateChoiceTotal();
  }
  function download(name,text,type='application/json') {
    const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function csvExport(name,rows) {
    // Protect spreadsheet consumers against formula execution from imported text.
    const cell=v=>`"${String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')}"`;
    download(name,'\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n'),'text/csv;charset=utf-8');
  }
  function printRecord(r) {
    if(r.pdf?.base64){const bytes=Uint8Array.from(atob(r.pdf.base64),c=>c.charCodeAt(0));download(r.pdf.name,bytes,'application/pdf');return;}

    const mod=core.definitions[r.module];
    const signed=r.signatures?.[0]?.snapshot;
    let body='';
    let printDoc=null;
    if(!window.DWPDocument)throw Error('Original-Briefpapier konnte nicht geladen werden. Bitte Anwendung neu laden.');
    if(['offers','invoices'].includes(r.module) || r.module==='orders' && r.confirmation) {
      const d=r.confirmation || r.data,L=window.DWPDocument,isOffer=r.module==='offers',isInvoice=r.module==='invoices';
      const cust=d.customer || {},projectName=String(d.project?.name || '');
      const sourceOffer=isInvoice && d.sourceOfferId?db.get(d.sourceOfferId):null;
      const created=r.confirmation?.date || (r.createdAt?new Date(r.createdAt).toLocaleDateString('de-DE'):'');
      printDoc={heading:d.title || mod.name,number:d.number || '',project:projectName?(/^BV\b/i.test(projectName)?projectName:'BV '+projectName):'',
        numberLabel:isOffer?'Angebots-Nr.':isInvoice?'Rechnung-Nr.':'AB-Nr.',dateLabel:isOffer?'Angebotsdatum':isInvoice?'Rechnungsdatum':'Datum',date:created,
        refs:[...(r.confirmation?[['Angebot',d.offerNumber],['AG-Auftrag',d.orderNumber || 'ohne Nummer']]:[]),...(isOffer?[['Version',d.version || 1],['Nachtrag',d.baseOfferId?(d.changeNumber || 'ohne Nummer'):''],['Gültig bis',d.validUntil]]:[]),...(isInvoice?[['Angebot',sourceOffer?.data.number || '']]:[]),['Kundennr.',cust.customerNumber],['USt-IdNr. Kunde',cust.vatId],['Käuferreferenz',d.buyerReference]],
        recipient:[cust.name,...core.customerAddressLines(d.customer)].filter(Boolean)};
      const eur=L.eur,sum=isOffer?'ANGEBOTSSUMME':isInvoice?'RECHNUNGSBETRAG':'AUFTRAGSSUMME';
      body=d.project?.address?`<div class="dwp-doc-summary"><strong>Objekt</strong><span>${esc(d.project.address)}</span></div>`:'';
      body+=L.itemsTable(d.positions || []);
      if(isOffer)body+=[['Bedarfspositionen – nicht in Summe',d.optionalPositions || []],['Nicht gewählte Ausführungen – nicht in Summe',d.alternativePositions || []]].filter(([,rows])=>rows.length).map(([label,rows])=>L.itemsTable(rows.map(p=>({...p,note:p.choiceGroup?'Wahlgruppe '+p.choiceGroup:''})),{caption:label})).join('');
      const rows=[];
      const taxed=!d.reverseCharge && !d.smallBusiness;
      if(d.previousInvoices?.length && !d.stornoOf) {
        // § 14 Abs. 5 UStG: Gesamtleistung ausweisen und jede zuvor berechnete Rechnung mit Nummer, Entgelt und Steuer absetzen.
        const totalNet=core.round(d.previouslyNet+d.net),totalTax=core.round((d.previouslyTax || 0)+(d.taxAmount || 0));
        rows.push([(d.invoiceType==='Schlussrechnung'?'Gesamtleistung':'Leistungsstand kumuliert')+' netto',eur(totalNet),'strong']);
        if(taxed)rows.push([`zzgl. USt ${d.tax} %`,eur(totalTax)],['Gesamt brutto',eur(core.round(totalNet+totalTax)),'strong']);
        for(const p of d.previousInvoices){
          rows.push([`abzgl. ${p.invoiceType || 'Rechnung'} ${p.number} vom ${deDate(p.invoiceDate)}`,'− '+eur(taxed?p.gross:p.net)]);
          if(taxed)rows.push([`darin netto ${eur(p.net)} · USt ${d.tax} % ${eur(p.taxAmount)}`,null,'sub']);
        }
      } else if(d.previouslyNet && !d.stornoOf)rows.push(['Zuvor berechnet netto',eur(d.previouslyNet)],['Kumuliert einschließlich dieser Rechnung netto',eur(core.round(d.previouslyNet+d.net))]);
      let bar;
      if(d.reverseCharge)bar=[sum+' NETTO',eur(d.net)];
      else if(d.smallBusiness)bar=[sum,eur(d.gross)];
      else {const rest=d.previousInvoices?.length && !d.stornoOf;rows.push([rest?'Restforderung netto':'Netto',eur(d.net),'strong'],[`USt ${d.tax} %`,eur(d.taxAmount)]);bar=[(rest?'RESTFORDERUNG':sum)+' BRUTTO',eur(d.gross)];}
      body+=L.totalsBlock(rows,bar);
      const notes=[];
      if(d.reverseCharge || d.smallBusiness)notes.push({text:d.taxNote || (d.smallBusiness?'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.':''),tax:true});
      if(d.stornoOf)notes.push({heading:'Storno',text:`Storno zu ${d.originalNumber || ''} · Grund: ${d.reason || ''}`});
      if(isOffer || r.confirmation)notes.push(...[['Gültig bis einschließlich',d.validUntil],['Zahlungsbedingungen',d.paymentTerms],['Ausführungsbedingungen / Termine',d.executionTerms],['Angebotshinweise',d.offerNotes],...(r.confirmation?[['Auftragshinweise',d.notes]]:[])].filter(([,value])=>value).map(([heading,text])=>({heading,text})));
      body+=L.notesBlock(notes);
      if(isInvoice && !d.stornoOf)body+=L.paymentBlock({company:d.company || db.data.settings,number:d.number});
      if(r.module==='invoices' && d.dueDate && !d.stornoOf && d.gross>0)body+=`<p>Rechnungsdatum ${esc(deDate(d.invoiceDate))} · zahlbar ohne Abzug bis <strong>${esc(deDate(d.dueDate))}</strong>.</p>`;
    } else {
      body=`<h1>${esc(mod.name)}</h1><h2>${esc(names(r.id))}</h2><p>Projekt: ${esc(signed?.project?.name || db.get(r.projectId)?.data.name || 'Stammdaten')} · Status ${esc(r.status)}</p>${table(['Feld','Angabe'],mod.fields.map(f=>[esc(f.label),esc(signed?.labels?.[f.key] ?? (['customer','position','material','employee','offer','purchase','invoice','subcontract','record'].includes(f.type)?names(r.data[f.key]):f.type==='contacts'?(r.data[f.key] || []).map(c=>[c.name,c.role,c.email,c.phone].filter(Boolean).join(' · ')).join('\n'):r.data[f.key]))]))}<p>Verantwortlich: ${esc(r.owner)} · Frist ${esc(r.due)}</p>`;
      if(r.signatures?.length)body+=r.signatures.map(s=>`<p>${esc(s.role)}: ${esc(s.signer)} · ${esc(new Date(s.signedAt).toLocaleString('de-DE'))}</p>${signatureSvg(s)}`).join('');
      else if(r.module==='acceptance')body+='<p>Ort / Datum: __________________</p><p>Auftraggeber / Unterschrift: __________________</p><p>Auftragnehmer / Unterschrift: __________________</p>';
    }
    const company=signed?.company || r.confirmation?.company || r.data.company || db.data.settings;
    const frame=document.createElement('iframe');frame.className='dwp-print-frame';frame.title='Druckansicht';document.body.append(frame);
    const doc=frame.contentDocument;
    if(!window.DWPDocument)throw Error('Original-Briefpapier konnte nicht geladen werden. Bitte Anwendung neu laden.');
    frame.onload=()=>window.DWPDocument.ready(doc).then(()=>{frame.contentWindow.focus();frame.contentWindow.print();}).catch(showError);
    doc.open();doc.write(window.DWPDocument.render({title:r.data.number || mod.name,body,company,recordId:r.id,createdAt:r.createdAt,doc:printDoc,images:db.data.letterhead || {}}));doc.close();
    setTimeout(()=>frame.remove(),60000);
  }
  main.addEventListener('submit',async event=>{
    const form=event.target;if(form.id!=='dwp-offer-edit')return;
    event.preventDefault();event.stopImmediatePropagation();
    const button=form.querySelector('[type="submit"]');if(button.disabled)return;button.disabled=true;
    try{
      const positions=offerInputs(form);updateOfferPreview(form);
      if(!await offerQuestion('PDF ebenfalls aktualisieren und mit nächster Dokumentnummer speichern?'))return;
      if(!window.DWPRemote?.active)throw Error('PDF-Erneuerung benötigt die zentrale Anmeldung. Die Eingaben bleiben erhalten.');
      await window.DWPRemote.run('reviseOffer',[form.dataset.source,{positions,refreshPdf:true}]);
      state.unsavedChanges=false;notice('Neue Dokumentnummer und erneuerte PDF gemeinsam gespeichert.');openModule('offers');
    }catch(error){showError(error);}finally{button.disabled=false;}
  },true);
  // Formulare mit Dateien bzw. mehreren Schreibvorgängen (E-Rechnung, Bankabgleich) laufen asynchron.
  main.addEventListener('submit',async event=>{
    const form=event.target;
    if(!['dwp-erechnung-read','dwp-erechnung-save','dwp-bank-read','dwp-bank-book'].includes(form.id))return;
    event.preventDefault();event.stopImmediatePropagation();
    const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
    try {
      if(form.id==='dwp-erechnung-read' || form.id==='dwp-bank-read') {
        const file=form.elements.namedItem('file').files[0];if(!file)throw Error('Datei auswählen.');
        if(file.size>10*1024*1024)throw Error('Datei ist größer als 10 MB.');
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(form.id==='dwp-erechnung-read'){if(!window.DWPERechnung)throw Error('E-Rechnungs-Leser fehlt. Bitte die Anwendung neu laden.');eInvoice=window.DWPERechnung.read(bytes,file.name);openModule('incoming');}
        else{if(!window.DWPBankImport)throw Error('Kontoauszug-Leser fehlt. Bitte die Anwendung neu laden.');bankStatement=window.DWPBankImport.read(bytes,file.name);openModule('payments');}
        return;
      }
      if(form.id==='dwp-erechnung-save') {
        if(!eInvoice)throw Error('Zuerst eine E-Rechnung einlesen.');
        const values={...window.DWPERechnung.incomingRecord(eInvoice),includeInCosts:form.elements.namedItem('includeInCosts').checked};
        await runCommand('save',['incoming',values,{status:'Prüfung',owner:state.currentUser}]);
        notice('E-Rechnung '+eInvoice.number+' als Eingangsrechnung zur Prüfung angelegt.');eInvoice=null;openModule('incoming');return;
      }
      if(form.id==='dwp-bank-book') {
        const picks=[...form.querySelectorAll('input[name="pick"]:checked')].map(i=>Number(i.value));
        if(!picks.length)throw Error('Mindestens einen Umsatz anhaken.');
        if(!window.confirm(picks.length+(picks.length===1?' Umsatz':' Umsätze')+' jetzt buchen? Gebuchte Zahlungen sind freigegeben und werden nur über eine Korrekturbuchung geändert.'))return;
        await bookBank(picks);
      }
    }catch(e){showError(e);}
    finally{if(button?.isConnected)button.disabled=false;}
  },true);
  main.addEventListener('submit',event=>{
    if(!event.target.id.startsWith('dwp-'))return;
    event.preventDefault();event.stopImmediatePropagation();
    const form=event.target,values=Object.fromEntries(new FormData(form));
    if(form.id==='dwp-audit-filter'){auditFilter={from:values.from || '',to:values.to || '',module:values.module || '',actor:values.actor || '',onlyProject:values.onlyProject==='on'};openModule('audit');return;}
    try {
      let command,afterModule=current;
      if(form.id==='dwp-reopen')command=['reopenProject',values.reason];
      if(form.id==='dwp-record') {
        const mod=values.module;core.definitions[mod].fields.filter(f=>f.type==='checkbox').forEach(f=>values[f.key]=form.elements.namedItem(f.key).checked);
        if(mod==='materials' && db.get(editing)?.pendingPrice && values.status==='Freigegeben' && !form.elements.namedItem('approveImportedPrice')?.checked)throw Error('Bitte den Importpreis prüfen und die Freigabe ausdrücklich bestätigen.');
        command=['save',mod,values,{id:editing,status:values.status,owner:values.owner,due:values.due}];
      }
      if(['dwp-settings','dwp-company'].includes(form.id))command=['settings',values];
      if(form.id==='dwp-capacity')command=['settings',{capacity:core.capacity(values)}];
      if(form.id==='dwp-convert-import'){command=['convertImportFinding',values.findingId,values,{reason:values.reason,owner:state.currentUser}];afterModule='contract';}
      if(form.id==='dwp-import') {
        const input=importInput();
        if(!importPreview || JSON.stringify(input)!==JSON.stringify(importPreview))throw Error('Bitte die aktuelle Vorschau prüfen. Inhalt, Quelle, Format oder Projektbestand haben sich geändert.');
        const report=parsedImport(input);
        command=['importPositions',report.rows,importSource(input,report)];
      }
      if(form.id==='dwp-quote')command=['quote',values.supplierId,values];
      if(form.id==='dwp-quote-withdraw'){const [supplierId,quoteId]=String(values.quote || '').split('/');command=['withdrawQuote',supplierId,quoteId,{reason:values.reason,owner:state.currentUser}];}
      if(form.id==='dwp-schedule')command=['schedule',values.employeeId,values];
      if(form.id==='dwp-sign'){command=['sign',values.recordId,{...values,strokes:signatureStrokes}];afterModule=db.get(values.recordId).module;}
      if(form.id==='dwp-price-import'){
        const input=priceInput();
        if(!pricePreview || JSON.stringify(input)!==JSON.stringify(pricePreview))throw Error('Bitte die aktuelle Preisvorschau prüfen. Quelle, Zuordnung oder Bestand haben sich geändert.');
        command=['importMaterials',priceReport(input).rows,{...input.values,owner:state.currentUser}];
      }
      if(form.id==='dwp-change-offer')command=['issue','offers',{offerType:'Nachtragsangebot',baseOfferId:values.baseOfferId,changeNumber:values.changeNumber,validUntil:values.validUntil,paymentTerms:values.paymentTerms,executionTerms:values.executionTerms,offerNotes:values.offerNotes,owner:state.currentUser}];
      if(form.id==='dwp-journal'){journalRange=Object.fromEntries(['from','to'].filter(k=>values[k]).map(k=>[k,values[k]]));db.journal(journalRange);openModule('closing');return;}
      if(form.id==='dwp-lock'){if(!window.confirm('Zeitraum bis '+deDate(values.lockedUntil)+' festschreiben? Das kann nicht zurückgenommen werden.'))return;command=['settings',{lockedUntil:values.lockedUntil}];}
      if(form.id==='dwp-dunning'){const inv=db.get(values.invoiceId);if(!inv)throw Error('Rechnung auswählen.');selectProject(inv.projectId);command=['dunInvoice',values.invoiceId,{date:values.date,days:values.days,fee:values.fee,interest:form.elements.namedItem('interest').checked,flatFee:form.elements.namedItem('flatFee').checked,owner:state.currentUser}];}
      if(form.id==='dwp-payout'){const r=db.get(values.incomingId);if(!r)throw Error('Eingangsrechnung auswählen.');selectProject(r.projectId);command=['payIncoming',values.incomingId,{kind:values.kind,date:values.date,amount:values.amount,account:values.account,notes:values.notes,owner:state.currentUser}];}
      if(form.id==='dwp-accounting')command=['settings',{paymentDays:values.paymentDays,dunningDays:values.dunningDays,dunningFee:values.dunningFee,baseRates:values.baseRates || '',datevConsultant:values.datevConsultant || '',datevClient:values.datevClient || '',fiscalYearStart:values.fiscalYearStart || '',datevCostCenter:form.elements.namedItem('datevCostCenter')?.checked===true,accounts:Object.fromEntries(Object.keys(core.ACCOUNTS).map(k=>[k,values['acc_'+k] || '']))}];
      if(form.id==='dwp-storno')command=['stornoInvoice',values.invoiceId,{reason:values.reason,owner:state.currentUser}];
      if(form.id==='dwp-pair'){window.DWPRemote.pair(values.token).then(()=>{notice('Gerät freigegeben.');openModule('access');}).catch(showError);return;}
      if(!command)return;
      mutate(command[0],command.slice(1),()=>{state.unsavedChanges=false;notice('Gespeichert und der Projektakte zugeordnet.');openModule(afterModule);});
    }catch(e){showError(e);}
  },true);
  main.addEventListener('click',async event=>{
    const target=event.target.closest('[data-dwp]');if(!target)return;
    event.preventDefault();event.stopImmediatePropagation();
    const action=target.dataset.dwp,id=target.dataset.id;
    if(action==='offer-open' || action==='offer-edit'){
      if(!confirmPageChange())return;const editable=await offerQuestion('Angebot bearbeiten?');offerEditor(db.get(id),editable);return;
    }
    try {
      if(action==='seed-mustermann'){
        if(window.DWPRemote)throw Error('Das Testprojekt gibt es nur im Modultest, nicht in den Echtdaten.');
        if(!window.confirm('Testprojekt Mustermann im Modultest anlegen?'))return;
        const r=db.seedTestProject();rememberProject();
        notice(`Testprojekt Mustermann angelegt: AZ ${r.az}, TR ${r.tr}, SR ${r.sr} (fällig ${r.srDue.split('-').reverse().join('.')}, offen).`);
        openModule('invoices');return;
      }
      if(action==='module-back'){backModule();return;}
      if(action==='dunning-print'){const [invoiceId,dunningId]=String(id).split('/');printDunning(invoiceId,dunningId);return;}
      if(action==='dunning-mail'){await mailDunning(id);return;}
      if(action==='bank-clear'){bankStatement=null;openModule('payments');return;}
      if(action==='erechnung-clear'){eInvoice=null;openModule('incoming');return;}
      if(action==='journal-csv' || action==='datev-csv'){journalFile(action==='journal-csv'?'journal':'datev');return;}
      if(action==='datev-extf'){journalExtf();return;}
      if(action==='project-actions'){const row=target.closest('[data-project-gesture]');if(row)revealProjectDelete(row.classList.contains('is-delete-revealed')?'':id);return;}
      if(action==='project-select'){if(state.unsavedChanges&&!window.confirm('Ungespeicherte Eingaben verwerfen und Projekt wechseln?'))return;selectProject(id);state.unsavedChanges=false;openModule(current);return;}
      if(action==='delete-project-row'){promptProjectDeletion(id);return;}
      if(action==='delete-project'){promptProjectDeletion();return;}
      if(action==='direct-link'){
        if(!confirmPageChange())return;
        window.location.assign(moduleUrl(current,true).href);return;
      }
      if(window.DWPRemote?.active && ['backup','project-json','calc-csv','snapshot-csv','bfw-csv','closing-csv','print','workbook-download','import-text-download'].includes(action)) {
        const kind={backup:'backup','project-json':'project','calc-csv':'calculation','snapshot-csv':'positions','bfw-csv':'calculation','closing-csv':'closing',print:'record','workbook-download':'record','import-text-download':'record'}[action];
        const output=await window.DWPRemote.export({kind,projectId:db.data.selectedProject,recordId:id});
        if(action==='import-text-download')downloadImportText(output.record);
        else if(action==='workbook-download')downloadWorkbook(output.record);
        else if(action==='print')printRecord(output.record);
        else if(action==='bfw-csv')csvExport('DachWerkPro_BFW_Uebergabe.csv',core.bfwTransferRows(output.positions || output.record?.data.positions || []));
        else if(['calc-csv','snapshot-csv'].includes(action)){const rows=output.positions || output.record.data.positions;csvExport('DachWerkPro_Positionen.csv',[['Position','Gliederung','Leistung','Menge','Einheit','EP netto','GP netto','Leistungsart','Wahlgruppe','In Summe'],...[...rows,...(output.record?.module==='offers'?[...(output.record.data.optionalPositions || []),...(output.record.data.alternativePositions || [])]:[])].map(p=>[p.number,p.groupPath || '',p.text,p.qty,p.unit,p.ep,p.gp,p.kind || 'Hauptleistung',p.choiceGroup || '',output.positions?(!['Bedarfsposition','Alternativposition'].includes(p.kind)?'Ja':'Nein'):(rows.includes(p)?'Ja':'Nein')])]);}
        else if(action==='backup')offerFile(output);
        else download(output.name,output.text,output.type);
        return;
      }
      if(action==='advance-phase')mutate('advancePhase',[id],()=>{notice('Projektübergabe geprüft und gespeichert.');openModule('workflow');});
      if(action==='open'){
        openModule(id);
        // The dashboard button is already on the dashboard; reveal the module cards instead.
        if(id==='dashboard')main.querySelector('#dwp-module-search')?.scrollIntoView({behavior:'smooth',block:'start'});
        if(['customers','projects'].includes(id) && current===id){
          // Put the opened form on screen without raising the mobile keyboard.
          const form=main.querySelector('#dwp-record');
          if(form){form.setAttribute('tabindex','-1');form.focus({preventScroll:true});form.scrollIntoView({block:'start'});}
        }
      }
      if(action==='workbook-download')downloadWorkbook(db.get(id));
      if(action==='import-text-download')downloadImportText(db.get(id));
      if(action==='import-original') {
        const r=db.get(id);if(r?.module!=='imports' || r.projectId!==db.data.selectedProject)throw Error('Importquelle nicht gefunden.');
        shell('Import-Originaldaten',panel(r.data.source,`<label>Unveränderter eingelesener Dateiinhalt<textarea rows="20" readonly>${esc(r.originalText)}</textarea></label>${btn('Zurück zum Importjournal','open','imports')}`));
      }
      if(action==='convert-import') {
        const r=db.get(id);if(!r?.importFinding || r.projectId!==db.data.selectedProject)throw Error('Prüfvorgang nicht gefunden.');
        const candidate=r.importFinding.candidate;
        shell('Sonderposition wandeln',panel(r.data.title,`<p>${esc(r.data.finding)}</p><p><strong>Vorschlag:</strong> ${esc(r.data.question)}</p><form id="dwp-convert-import" class="quick-form"><input type="hidden" name="findingId" value="${esc(id)}">${core.definitions.lv.fields.filter(f=>['number','text','groupPath','kind','choiceGroup','changeNumber','qty','unit'].includes(f.key)).map(f=>field(f.label,input(f,candidate[f.key] ?? ''))).join('')}${field('Begründung / Mengen- und Preisbasis', '<textarea name="reason" required></textarea>')}<p class="field-span">Menge, Leistungsart und Text anhand des Originals prüfen. Preis- und Zeitansätze anschließend im LV ergänzen. Die neue Position bleibt auf Prüfung.</p><button class="button button-primary" type="submit">Geprüfte Wandlung speichern</button></form>`));
      }
      if(action==='contract-finding'){
        const f=db.contractChecks().find(f=>f.positionId+'/'+f.code===id);
        if(!f)throw Error('Befund nicht mehr vorhanden. Bitte neu prüfen.');
        const title='LV-Prüfung '+f.number+' · '+f.code;
        if(db.list('contract').some(r=>r.data.title===title && r.data.positionId===f.positionId && r.status!=='Erledigt' && (!r.autoCheck || r.autoCheck.basis===f.basis)))throw Error('Für diesen Befund besteht bereits eine offene Rückfrage.');
        mutate('save',['contract',{title,positionId:f.positionId,finding:f.finding,question:f.question,source:'DachWerkPro LV-Datenprüfung v3',checkCode:f.code,blocking:false},{status:'Prüfung',owner:state.currentUser}],()=>{notice('Rückfrage projektbezogen gespeichert.');openModule('contract');});
      }
      if(action==='blanko-prepare')prepareBlanko();
      if(action==='blanko-open') {if(state.unsavedChanges&&!confirm('Ungespeicherte Eingaben verwerfen?'))return;openModule('lv');editing=id || null;records(core.definitions.lv);if(!db.get(id)?.data.useDetailedMaterials)prepareBlanko();}
      if(action==='edit') {if(state.unsavedChanges&&!confirm('Ungespeicherte Eingaben verwerfen?'))return;if(['efb','calculation'].includes(current)){openModule('lv');}editing=id;records(core.definitions[current]);}
      if(action==='cancel'){state.unsavedChanges=false;openModule(current);}
      if(action==='issue'){const fields=main.querySelector(id==='offers'?'#dwp-offer-terms':'#dwp-invoice-options');const selectedPositionIds=id==='offers'?[...main.querySelectorAll('[data-offer-position]:checked')].map(el=>el.value):undefined;mutate('issue',[id,{owner:state.currentUser,...(selectedPositionIds?{selectedPositionIds}:{}),...(fields?Object.fromEntries([...fields.querySelectorAll('[name]')].map(el=>[el.name,el.value])):{})}],()=>{state.unsavedChanges=false;notice('Dokumentfassung gespeichert.');openModule(id);});}
      if(action==='print')printRecord(db.get(id));
      if(action==='demand-purchase'){mutate('createPurchase',[id,{owner:state.currentUser}],()=>{notice('Bestellentwurf aus dem offenen Bedarf angelegt.');openModule('purchase');});}
      if(action==='use-quote'){const [supplierId,quoteId]=id.split('/');mutate('useQuote',[supplierId,quoteId,state.currentUser],()=>{notice('Preisquelle freigegeben und Artikelhistorie aktualisiert.');openModule(current);});}
      if(action==='backup-create'){target.disabled=true;const r=await window.DWPRemote.backups({action:'create'});backupList=r.backups;renderBackup();notice(`Sicherung vom ${core.backupFormat.label(r.created.createdAt)} angelegt.`);return;}
      if(action==='backup-download'){offerFile(await window.DWPRemote.backups({action:'download',id}));return;}
      if(action==='backup-restore'){
        const b=backupList?.find(x=>x.id===id);if(!b)return;
        if(!window.confirm(`Gesamten Arbeitsbestand durch die Sicherung vom ${core.backupFormat.label(b.sourceCreatedAt || b.createdAt)} ersetzen?\n\nDer aktuelle Stand wird vorher automatisch gesichert und bleibt im Verlauf.`))return;
        const r=await window.DWPRemote.backups({action:'restore',id});backupList=r.backups;renderBackup();notice('Sicherung eingespielt. Der vorherige Stand steht im Verlauf als „vor Wiederherstellung“.');return;
      }
      if(action==='backup-file-restore'){
        const c=restoreCandidate;if(!c)return;
        const when=c.meta.createdAt?core.backupFormat.label(c.meta.createdAt):'unbekanntem Datum';
        const remote=window.DWPRemote?.active;
        if(!window.confirm(`Gesamten Arbeitsbestand durch die Sicherung vom ${when} ersetzen?\n\n${remote?'Der aktuelle Stand wird vorher automatisch gesichert und bleibt im Verlauf.':'Lokaler Testbetrieb: Lade vorher eine Sicherung des aktuellen Stands herunter.'}`))return;
        if(remote){target.disabled=true;const r=await window.DWPRemote.uploadBackup(c.text);backupList=r.backups;restoreCandidate=null;renderBackup();notice('Sicherung eingespielt. Der vorherige Stand steht im Verlauf als „vor Wiederherstellung“.');}
        else mutate('restore',[c.text],()=>{restoreCandidate=null;state.unsavedChanges=false;openModule('backup');notice('Sicherung eingespielt.');});
        return;
      }
      if(action==='backup-file-cancel'){restoreCandidate=null;renderBackup();return;}
      if(action==='backup-ready-close'){readyFile=null;renderBackup();return;}
      if(action==='backup-save'){if(readyFile)download(readyFile.name,readyFile.text,readyFile.type || 'application/json');return;}
      if(action==='backup-share'){
        if(!readyFile)return;
        const file=new File([readyFile.text],readyFile.name,{type:'application/json'});
        try{await navigator.share({files:[file],title:readyFile.name});}
        catch(e){if(e?.name!=='AbortError')download(readyFile.name,readyFile.text,'application/json');}
        return;
      }
      if(action==='user-extend'){editingUser=id;passwordUser=null;if(current!=='users')openModule('users');else renderUsers();const input=main.querySelector('#dwpu-edit [name="validUntil"]');input?.scrollIntoView({block:'center'});input?.focus();return;}
      if(action==='user-edit'){editingUser=id;passwordUser=null;renderUsers();main.querySelector('#dwp-user-edit')?.scrollIntoView({block:'start'});return;}
      if(action==='user-edit-close'){editingUser=null;renderUsers();return;}
      if(action==='user-password'){passwordUser=id;editingUser=null;renderUsers();main.querySelector('#dwp-user-password')?.scrollIntoView({block:'start'});return;}
      if(action==='user-password-close'){passwordUser=null;renderUsers();return;}
      if(action==='user-credentials-close'){lastCredentials=null;renderUsers();return;}
      if(action==='user-copy'){navigator.clipboard?.writeText(target.dataset.text).then(()=>notice('Zugangsdaten kopiert.')).catch(()=>notice('Kopieren nicht möglich. Bitte markieren und kopieren.'));return;}
      if(action==='user-block' || action==='user-unblock'){const u=usersData.users.find(x=>x.id===id);if(action==='user-block' && !window.confirm(`${u.name} sperren? Er wird sofort abgemeldet.`))return;userAction({action:action.slice(5),userId:id},()=>notice(action==='user-block'?`${u.name} ist gesperrt.`:`${u.name} ist wieder freigegeben.`));return;}
      if(action==='calendar-week'){calendarWeek=id==='0'?null:isoAdd(calendarWeek || defaultMonday(),Number(id));const panelEl=main.querySelector('#dwp-calendar');if(panelEl)panelEl.outerHTML=calendarPanel();return;}
      if(action==='calendar-focus'){const row=main.querySelector(`#dwp-einsatz-${CSS.escape(id)}`)?.closest('tr');if(row){row.scrollIntoView({behavior:'smooth',block:'center'});row.classList.add('dwp-row-flash');setTimeout(()=>row.classList.remove('dwp-row-flash'),1600);}return;}
      if(action==='feed-create' || action==='feed-revoke'){
        if(action==='feed-create' && feedInfo?.active && !window.confirm('Neuen Link erstellen? Der bisherige Link funktioniert danach nicht mehr; Outlook muss neu abonniert werden.'))return;
        if(action==='feed-revoke' && !window.confirm('Link sperren? Outlook und iPhone zeigen die Termine danach nicht mehr an.'))return;
        target.disabled=true;
        window.DWPRemote.calendarFeed({action:action==='feed-create'?'create':'revoke'}).then(data=>{feedUrl=data.url || '';feedInfo=data;refreshFeed();notice(action==='feed-create'?'Kalender-Link erstellt.':'Kalender-Link gesperrt.');}).catch(showError).finally(()=>{target.disabled=false;});
        return;
      }
      if(action==='feed-copy'){navigator.clipboard?.writeText(feedUrl).then(()=>notice('Kalender-Link kopiert.')).catch(()=>notice('Kopieren nicht möglich. Bitte Link markieren und kopieren.'));return;}
      if(action==='calendar-open'){openModule('personnel');setTimeout(()=>main.querySelector('#dwp-calendar')?.scrollIntoView({block:'start'}),0);return;}
      if(action==='respond-schedule'){const [employeeId,assignmentId,answer]=id.split('/');mutate('respondSchedule',[employeeId,assignmentId,{answer}],()=>{notice(answer==='Zugesagt'?'Zusage gespeichert.':'Absage gespeichert.');openModule(current);});return;}
      if(action==='cancel-schedule'){const [employeeId,assignmentId]=id.split('/');mutate('cancelSchedule',[employeeId,assignmentId],()=>{notice('Einsatz storniert und im Logbuch erhalten.');openModule(current);});}
      if(action==='signature')signatureView(id);
      if(action==='clear-signature'){const canvas=main.querySelector('#dwp-signature');canvas.getContext('2d').clearRect(0,0,640,240);signatureStrokes=[], importPreview=null;}
      if(action==='search-open'){const r=db.get(id);if(r.projectId)selectProject(r.projectId);openModule(r.module);if(core.definitions[r.module].fields.length && r.module!=='imports'){editing=r.id;records(core.definitions[r.module]);}}
      if(action==='server-reload'){
        if(!confirmPageChange())return;
        target.disabled=true;target.textContent='Projekte werden geladen …';
        try{await window.DWPRemote.reload();}
        finally{target.disabled=false;target.textContent='Projekte neu laden';}
      }
      if(action==='operating-rate')mutate('applyOperatingCosts',[],()=>{notice('Vollkostensatz übernommen; AGK auf 0 gesetzt.');openModule('calculation');});
      if(action==='backup')offerFile({name:core.backupFormat.fileName(),type:'application/json',text:JSON.stringify(core.backupFormat.wrap(db.data,{createdBy:state.currentUser}),null,2)});
      if(action==='project-json')download('DachWerkPro_Projektakte.json',JSON.stringify({project:db.project(),customer:db.get(db.project().data.customerId),records:db.data.records.filter(r=>r.projectId===db.data.selectedProject)},null,2));
      if(action==='bfw-csv')csvExport('DachWerkPro_BFW_Uebergabe.csv',core.bfwTransferRows(db.calculation().positions));
      if(action==='audit-reset'){auditFilter={from:'',to:'',module:'',actor:'',onlyProject:false};openModule('audit');return;}
      if(action==='audit-csv'){const rows=core.protocolRows(db.data,auditOptions());download('DachWerkPro_Protokoll_'+(auditFilter.from || 'Beginn')+'_bis_'+(auditFilter.to || 'heute')+'.csv',core.protocolCsv(rows),'text/csv;charset=utf-8');notice(rows.length+' Einträge exportiert. In Excel ist die Spalte „Link“ anklickbar.');return;}
      if(action==='calc-csv' || action==='snapshot-csv') {
        const positions=action==='calc-csv'?db.calculation().positions:db.get(id).data.positions;
        csvExport('DachWerkPro_Positionen.csv',[['Position','Gliederung','Leistung','Menge','Einheit','EP netto','GP netto','Leistungsart','Wahlgruppe','In Summe'],...[...positions,...(action==='snapshot-csv'&&db.get(id).module==='offers'?[...(db.get(id).data.optionalPositions || []),...(db.get(id).data.alternativePositions || [])]:[])].map(p=>[p.number,p.groupPath || '',p.text,p.qty,p.unit,p.ep,p.gp,p.kind || 'Hauptleistung',p.choiceGroup || '',action==='calc-csv'?(!['Bedarfsposition','Alternativposition'].includes(p.kind)?'Ja':'Nein'):(positions.includes(p)?'Ja':'Nein')])]);
      }
      if(action==='supplier-csv'){const n=v=>v===null || v===undefined?'':String(v).replace('.',',');const o=db.supplierOverview();csvExport('DachWerkPro_Preisvergleich.csv',[['Artikel','Artikelnummer','Einheit','Aktueller EK netto','Aktueller Lieferant','Bestpreis netto','Bestpreis-Lieferant','Quelle','Preisstand','Preisbindung bis','Ersparnis je Einheit','Ersparnis %','Gültige Preise','Lieferanten mit Preis','Hinweise'],...o.articles.map(a=>[a.name,a.article,a.unit,n(a.currentPrice),a.currentSupplier,n(a.best?.price),a.best?.supplier || '',a.best?.source || '',a.best?.date || '',a.best?.validUntil || '',n(a.saving),n(a.savingPct),a.valid,a.offers,a.hints.join('; ')])]);}
      if(action==='letterhead-remove'){mutate('letterhead',[{[id]:''}],()=>openModule(current));return;}
      if(action==='material-csv'){const n=v=>v===null || v===undefined?'':String(v).replace('.',',');csvExport('DachWerkPro_Materialpruefung.csv',[['Artikel','Artikelnummer','Hersteller','Lieferant','Einheit','Preis netto','Preisstand','Änderung zum Vorpreis %','Preisbindung bis','Tage bis Ende','System','Systemverträglichkeit','Sperrende Prüfung','Hinweise','Verwendung im Projekt'],...db.materialOverview().rows.map(m=>[m.name,m.article,m.manufacturer,m.supplier,m.unit,n(m.price),m.priceDate,n(m.change),m.validUntil,n(m.daysLeft),m.system,m.compatibility,m.blocking.join('; '),m.hints.join('; '),m.usage.map(u=>u.number).join(', ')])]);}
      if(action==='efb-print')printEfb(id);
      if(action==='efb-csv'){const n=v=>String(v).replace('.',',');csvExport('EFB223_'+String(db.project()?.data.name || 'Projekt').replace(/[^\p{L}\p{N}_-]/gu,'_')+'.csv',[['OZ','Kurzbezeichnung','Menge','ME','Zeitansatz Std/ME','Lohn','Stoffe','Geräte','Sonstiges','davon NU','EP','Hinweis'],...db.efbForms().f223.map(r=>[r.number,r.text,n(r.qty),r.unit,n(r.hours),n(r.labor),n(r.material),n(r.equipment),n(core.round(r.other+r.subcontract)),n(r.subcontract),n(r.ep),r.notes.join('; ')])]);}
      if(action==='closing-csv')csvExport('DachWerkPro_Belege.csv',[['Modul','Nummer','Datum','Netto','Brutto','Status'],...db.data.records.filter(r=>r.projectId===db.data.selectedProject && ['incoming','invoices','payments','times','subcontracts'].includes(r.module)).map(r=>[core.definitions[r.module].name,r.data.number || r.data.invoiceNumber || r.data.title,r.data.date || r.createdAt,r.data.net ?? r.data.cost ?? '',r.data.gross ?? r.data.amount ?? '',r.status])]);
      if(action==='cancel-import-read') {
        cancelImportRead();
        main.querySelector('#dwp-import-file').value='';
        main.querySelector('#dwp-import-progress').textContent='Einlesen abgebrochen. Bitte eine Datei auswählen.';
      }
      if(action==='preview-import') {
        importPreview=null;
        document.querySelector('#dwp-import-preview').textContent='';
        const input=importInput(),report=parsedImport(input),rows=report.rows;
        let raw=db.backup();
        const staging=new core.Store({getItem:()=>raw,setItem:(_key,value)=>{raw=value;}});
        staging.importPositions(rows,importSource(input,report));
        document.querySelector('#dwp-import-preview').innerHTML=`<p>${rows.length} LV-Positionen und ${report.findings.length} gesperrte Prüfvorgänge für ${esc(db.project().data.name)} geprüft. Übernahme setzt keine Fachfreigabe.</p>`+table(['Position','Gliederung','Leistung','Menge','Einheit','Leistungsart','Wahlgruppe'],rows.map(r=>[esc(r.number),esc(r.groupPath || ''),esc(r.text),esc(r.qty),esc(r.unit),esc(r.kind || 'Hauptleistung'),esc(r.choiceGroup)]))+table(['Sonderposition / Hinweis','Originalinhalt','Wandlungsvorschlag'],report.findings.map(f=>[esc(f.number),esc(f.text),esc(f.suggestion)]));
        importPreview=input;
      }
      if(action==='price-csv') {
        priceReadToken++;pricePreview=null;
        const csv=document.querySelector('#dwp-price-csv').value;
        priceSource=null;document.querySelector('#dwp-price-controls').textContent='';document.querySelector('#dwp-price-preview').textContent='';
        priceSource={book:window.DWPMaterialPriceImport.csv(csv),csv};priceControls();
      }
      if(action==='datanorm-apply')datanormBook();
      if(action==='price-preview') {
        pricePreview=null;document.querySelector('#dwp-price-preview').textContent='';
        const input=priceInput(),report=priceReport(input);
        document.querySelector('#dwp-price-preview').innerHTML=`<p>${report.rows.length} Artikel geprüft. EK = (Preis × (1 − Rabatt / 100) + Fracht) / Gebindeinhalt. Übernahme erfolgt zur Einzelpreisprüfung.</p>`+table(['Artikel','Artikelnummer','Hersteller','Lieferant','Einheit','EK je Artikeleinheit'],report.rows.map(r=>[esc(r.name),esc(r.article),esc(r.manufacturer),esc(r.supplier || input.values.supplier),esc(r.unit),money(r.price)]))+table(['Originalzeile','Preisgebinde netto','Rabatt %','Fracht','Gebindeinhalt','Berechneter EK'],report.calculations.map(c=>[esc(c.row),money(c.price),esc(c.discount),money(c.freight),esc(c.baseQuantity),money(c.effective)]));
        pricePreview=input;
      }
      if(action==='service-lv') {
        if(!db.project())throw Error('Bitte zuerst oben ein Projekt wählen, dann den Baustein ins LV übernehmen.');
        if(state.unsavedChanges&&!confirm('Ungespeicherte Eingaben verwerfen?'))return;
        const values=db.serviceLvValues(id);delete values.catalogRef;
        state.unsavedChanges=false;openModule('lv');lvPrefill={...values,number:nextLvNumber(),qty:''};records(core.definitions.lv);
        const form=main.querySelector('#dwp-record');state.unsavedChanges=true;updateLiveContribution();
        form?.scrollIntoView({block:'start'});form?.elements.qty.focus({preventScroll:true});
        notice('Baustein vorbelegt. Menge und Positionsnummer prüfen, dann speichern.');
      }
      if(action==='catalog-apply')applyCatalog();
      if(action==='norm-project') {
        const n=normData()?.rows.find(x=>x.id===id);
        if(!n)throw Error('Registereintrag nicht gefunden.');
        if(!db.project())throw Error('Bitte zuerst oben ein Projekt auswählen.');
        if(state.unsavedChanges&&!confirm('Ungespeicherte Eingaben verwerfen?'))return;
        knowledgePrefill={title:`${n.kennung} – ${n.titel}`,source:n.kennung+(n.quelle?` · ${n.quelleName}: ${n.quelle}`:''),edition:n.ausgabe || 'Ausgabe prüfen',scope:n.gruppe,notes:[n.belegt?n.status:'Ausgabe vor Verwendung bestätigen',n.hinweis,n.merkblatt?`DWP-Merkblatt: ${n.merkblatt}`:'',`Register ${normDate(n.geprueft)}`].filter(Boolean).join(' · ')};
        editing=null;state.unsavedChanges=false;openModule('knowledge');
        const form=main.querySelector('#dwp-record');state.unsavedChanges=true;
        form?.scrollIntoView({block:'start'});form?.elements.conclusion?.focus({preventScroll:true});
        notice('Regel vorbelegt. Projektbezogenen Hinweis ergänzen, dann speichern.');
      }
      if(action==='services-v8') {
        const data=await loadV8();
        const present=db.list('services').filter(isV8).length;
        if(present && !window.confirm(`${present} V8-Bausteine sind schon vorhanden. Fehlende Katalognummern ergänzen? Vorhandene Werte und Freigaben bleiben unverändert.`))return;
        target.disabled=true;
        const known=new Set(db.list('services').map(r=>r.data.number)),skipped=data.rows.filter(r=>known.has(r.number)).length;
        mutate('importServices',[data.rows.map(({ep,...row})=>row),{source:data.source,note:data.note,owner:state.currentUser}],()=>{openModule('services');notice(`Preisliste V8 eingespielt: ${data.rows.length-skipped} neu, ${skipped} unverändert.`);});
      }
      if(action==='services-v8-basis') {
        if(!window.confirm('Kalkulationslohn 37,50 € × Faktor 1,85 = 69,38 €/h, AGK 0 % und W+G 10 % als Kalkulationsbasis übernehmen? Das ändert die EP aller nicht freigegebenen LV-Positionen.'))return;
        const {wage,...basis}=DWP_BASIS;
        mutate('settings',[basis],()=>{openModule('services');notice('Kalkulationsbasis 69,38 €/h übernommen (37,50 € × 1,85).');});
      }
      if(action==='services-v9') {
        const data=await loadV9();
        const known=new Set(db.list('services').map(r=>r.data.number)),skipped=data.rows.filter(r=>known.has(r.number)).length;
        if(skipped && !window.confirm(`${skipped} V9-Bausteine sind schon vorhanden. Fehlende ergänzen? Vorhandene Werte und Freigaben bleiben unverändert.`))return;
        target.disabled=true;
        mutate('importServices',[data.rows,{source:data.source,note:data.note,owner:state.currentUser,status:'Prüfung'}],()=>{openModule('services');notice(`Referenzpreise V9 eingespielt: ${data.rows.length-skipped} neu (auf Prüfung), ${skipped} unverändert.`);});
      }
      if(action==='attach') {
        const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,application/pdf';
        input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(window.DWPRemote?.active){notice('Originaldatei wird zentral gespeichert …');await window.DWPRemote.uploadFile(id,file);openModule(current);notice('Originaldatei gespeichert und geprüft.');return;}if(file.size>2_000_000)throw Error('Datei maximal 2 MB für lokalen Testbetrieb.');const reader=new FileReader();reader.onload=()=>{try{mutate('attach',[id,{name:file.name,dataUrl:reader.result}],()=>openModule(current));}catch(e){showError(e);}};reader.readAsDataURL(file);}catch(e){showError(e);}};input.click();
      }
      if(action==='file' && window.DWPRemote?.active) {
        const [recordId,fileId]=id.split('/');
        const metadata=db.get(recordId)?.attachments?.find(a=>a.id===fileId);
        if(metadata?.storageId){
          const file=await window.DWPRemote.originalFile(recordId,metadata.storageId);
          const url=URL.createObjectURL(file.blob),dialog=document.createElement('dialog');dialog.className='dwp-file-dialog';
          dialog.innerHTML=`<h2>${esc(file.name)}</h2><p>Geprüfte Originaldatei · Eigentümer auf freigegebenem Gerät</p>${file.blob.type==='application/pdf'?'<iframe title="Originaldokument" style="width:100%;height:70vh;border:0"></iframe>':'<img alt="Originalbild" style="max-width:100%">'}<button type="button" class="button">Schließen</button>`;
          document.body.append(dialog);dialog.querySelector('iframe,img').src=url;dialog.showModal();
          const close=()=>{dialog.remove();URL.revokeObjectURL(url);};dialog.querySelector('button').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});return;
        }
        const file=await window.DWPRemote.file({recordId,fileId,projectId:db.data.selectedProject});
        const dialog=document.createElement('dialog');dialog.className='dwp-file-dialog';
        dialog.innerHTML=`<h2>${esc(file.name)}</h2><p>Einmalige Anzeige · schließt nach ${file.displaySeconds} Sekunden</p><div class="dwp-protected-image"><img alt="${esc(file.name)}" draggable="false"><span>${esc(file.watermark)}</span></div><button type="button" class="button">Schließen</button><p>Screenshots und externe Fotos können im Browser nicht sicher verhindert werden.</p>`;
        document.body.append(dialog);dialog.querySelector('img').src=file.dataUrl;dialog.showModal();
        const close=()=>{dialog.querySelector('img').removeAttribute('src');dialog.close();dialog.remove();clearTimeout(timer);document.removeEventListener('visibilitychange',hide);};
        const hide=()=>{if(document.hidden)close();};
        const timer=setTimeout(close,file.displaySeconds*1000);
        document.addEventListener('visibilitychange',hide);dialog.querySelector('button').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('contextmenu',e=>e.preventDefault());return;
      }
      if(action==='file') {
        const [rid,aid]=id.split('/'),file=db.get(rid)?.attachments.find(a=>a.id===aid);
        if(file) {const [prefix,base64]=file.dataUrl.split(',');const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:prefix.match(/data:([^;]+)/)[1]}));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000);}
      }
      if(action==='legacy-copy') {
        const work=JSON.parse(localStorage.getItem('dwp-lv-import-v1') || '{}').workingCopies?.find(w=>w.id===id);
        if(!work)throw Error('Arbeitskopie nicht gefunden.');
        mutate('importPositions',[work.positions.map(p=>({...p,kind:p.kind || p.positionType || 'Hauptleistung',choiceGroup:p.choiceGroup || '',number:p.nr || p.number || p.id,text:p.text || p.title,qty:p.qty,unit:p.unit || 'm²',material:p.material || 0,minutes:p.minutes ?? p.time ?? 0,equipment:p.equipment || 0,subcontract:p.subcontract || 0}))],()=>{notice('Arbeitskopie übernommen. Originalbestand bleibt erhalten.');openModule('lv');});
      }
      if(action==='legacy-import'){if(window.DWPRemote?.active)throw Error('Der alte lokale Importmanager ist ausschließlich im Modultest verfügbar. Für zentrale Daten den geprüften CSV-Import verwenden.');current='legacy';main.innerHTML=calculationView();bindDynamicInteractions();}
    }catch(e){showError(e);}
  },true);
  for(const eventName of ['input','change'])main.addEventListener(eventName,event=>{
    const form=event.target.form,confirmation=form?.elements.namedItem('approveImportedPrice');
    if(form?.id==='dwp-record' && confirmation && event.target!==confirmation)confirmation.checked=false;
    if(form?.id==='dwp-record' && form.elements.module?.value==='lv'){state.unsavedChanges=true;updateLiveContribution();}
  });
  main.addEventListener('input',event=>{
    if(event.target.id==='dwp-project-filter'){
      const term=event.target.value.trim().toLocaleLowerCase('de');
      const rows=Array.from(main.querySelectorAll('[data-project-gesture]'));
      let matches=0;
      rows.forEach(row=>{
        const visible=!term || (row.dataset.projectSearch || '').includes(term);
        row.hidden=!visible;
        if(visible)matches++;
      });
      const message=main.querySelector('#dwp-project-filter-feedback');
      if(message)message.textContent=matches?term?`${matches} von ${rows.length} Projekten gefunden.`:'':window.DWPRemote?.active?'Kein Projekt gefunden. Bitte „Projekte neu laden“ wählen. Wenn es weiter fehlt, Mandant und Projektfreigabe prüfen.':'Kein Projekt in diesem Bestand gefunden.';
      return;
    }
    if(event.target.id==='dwp-norm-filter'){filterNorms();return;}
    if(event.target.id==='dwp-catalog-filter'){
      const term=event.target.value.trim().toLocaleLowerCase('de'),rows=[...main.querySelectorAll('[data-catalog-row]')];
      const words=term.split(/\s+/).filter(Boolean);let matches=0;
      rows.forEach(row=>{const visible=words.every(w=>row.dataset.catalogSearch.includes(w));row.hidden=!visible;if(visible)matches++;});
      const feedback=main.querySelector('#dwp-catalog-feedback');if(feedback)feedback.textContent=term?`${matches} von ${rows.length} Bausteinen.`:'';
      return;
    }
    if(event.target.id==='dwp-module-search'){search=event.target.value;filterModules();return;}
    if(event.target.closest('.dwp-workspace form'))state.unsavedChanges=true;
    const quoteForm=event.target.closest('#dwp-quote');if(quoteForm)updateQuotePreview(quoteForm);
    const offerForm=event.target.closest('#dwp-offer-edit');if(offerForm){try{updateOfferPreview(offerForm);main.querySelector('#dwp-error').textContent='';}catch(e){showError(e);}}
  });
  main.addEventListener('dragover',event=>{if(event.target.closest('#dwp-price-drop'))event.preventDefault();});
  main.addEventListener('drop',event=>{
    if(!event.target.closest('#dwp-price-drop'))return;
    event.preventDefault();event.stopPropagation();
    const dropped=[...event.dataTransfer.files];
    if(!dropped.length)return;
    const datanorm=name=>Boolean(window.DWPDatanormImport?.looksLike(name));
    if(dropped.length===1 && !datanorm(dropped[0].name)){readPriceFile(dropped[0]);return;}
    if(dropped.some(f=>!datanorm(f.name))){showError(Error('Bitte eine Excel-/CSV-Preisliste einzeln ablegen oder nur DATANORM-Dateien zusammen.'));return;}
    readDatanormFiles(dropped);
  });
  main.addEventListener('change',async event=>{
    if(event.target.id==='dwp-norm-group'){filterNorms();return;}
    try {
      const upload=event.target.closest('[data-letterhead-upload]');
      if(upload?.files?.[0]){const key=upload.dataset.letterheadUpload,dataUrl=await letterheadImage(upload.files[0],key);mutate('letterhead',[{[key]:dataUrl}],()=>{notice(key==='seal'?'Siegel gespeichert.':'Unterschrift gespeichert.');openModule(current);});return;}
      const quoteForm=event.target.closest('#dwp-quote');if(quoteForm){state.unsavedChanges=true;updateQuotePreview(quoteForm);}
      const recordForm=event.target.closest('#dwp-record');
      if(recordForm?.elements.module.value==='projects' && event.target.name==='customerId' && event.target.value) {
        const taken=Object.entries(core.projectDefaultsFromCustomer(db.get(event.target.value)?.data)).filter(([key,value])=>value && recordForm.elements[key] && !recordForm.elements[key].value.trim());
        taken.forEach(([key,value])=>{recordForm.elements[key].value=value;});
        state.unsavedChanges=true;
        if(taken.length)notice(`Vom Kunden übernommen: ${taken.map(([key])=>key==='address'?'Objektanschrift':'Leitweg-ID / Käuferreferenz').join(', ')}. Bitte prüfen und speichern.`);
      }
      if(event.target.matches('[data-offer-position]')){updateChoiceTotal();state.unsavedChanges=true;}
      if(event.target.id==='dwp-project') {
        if(!event.target.value){event.target.value=db.data.selectedProject || '';return;}
        if(state.unsavedChanges&&!confirm('Ungespeicherte Eingaben verwerfen und Projekt wechseln?')){event.target.value=db.data.selectedProject;return;}
        selectProject(event.target.value);state.unsavedChanges=false;openModule(current);
      }
      if(event.target.id==='dwp-excel-sheet' || event.target.id==='dwp-excel-header') {
        excelControls(Number(document.querySelector('#dwp-excel-sheet').value),event.target.id==='dwp-excel-header'?Number(event.target.value):undefined);importPreview=null;state.unsavedChanges=true;
      }
      if(event.target.id==='dwp-import-format') {
        if(event.target.value==='Excel Prüfquelle' && excelSource)excelControls();
        else document.querySelector('#dwp-excel-controls').textContent='';
        document.querySelector('#dwp-csv').readOnly=['Excel Prüfquelle','PDF Prüfquelle'].includes(event.target.value);importPreview=null;
      }
      if(event.target.id==='dwp-import-file')await readImportFile(event.target);
      if(event.target.id==='dwp-price-file')await readPriceFile(event.target.files[0]);
      if(event.target.id==='dwp-datanorm-file')await readDatanormFiles(event.target.files);
      if(['dwp-datanorm-known','dwp-datanorm-listprice','dwp-datanorm-filter'].includes(event.target.id) && priceSource?.datanorm)datanormBook();
      if(event.target.id==='dwp-price-sheet' || event.target.id==='dwp-price-header')priceControls(Number(document.querySelector('#dwp-price-sheet').value),event.target.id==='dwp-price-header'?Number(event.target.value):undefined);
      if(event.target.id==='dwp-restore') {
        // Erst prüfen und anzeigen, von wann die Sicherung ist; eingespielt wird erst nach Bestätigung.
        const file=event.target.files[0];if(!file)return;
        const text=await file.text();let parsed;
        try{parsed=JSON.parse(text);}catch{restoreCandidate=null;throw Error('Diese Datei ist keine DachWerkPro-Sicherung.');}
        const {state:content,meta}=core.backupFormat.unwrap(parsed);
        try{new core.Store({getItem:()=>JSON.stringify(content),setItem(){}});}catch(e){restoreCandidate=null;throw Error('Sicherung ist unvollständig: '+e.message);}
        restoreCandidate={name:file.name,text,meta};renderBackup();
        main.querySelector('#dwp-restore-preview')?.scrollIntoView({block:'nearest'});
      }
      if(event.target.closest('#dwp-record, #dwp-import'))state.unsavedChanges=true;
    }catch(e){showError(e);}
  });
  // Keep the established navigation while routing each section to the shared model.
  document.querySelector('#quick-form').addEventListener('submit',event=>{event.preventDefault();event.stopImmediatePropagation();const kind=document.querySelector('#record-type').value;closeQuickModal();openModule(kind==='Kunde'?'customers':kind==='Dokument'?'documents':'projects');notice('Bitte im gemeinsamen Fachformular erfassen und speichern.');},true);
  const legacyConfirm=confirmPageChange;
  confirmPageChange=()=>{
    if(current==='legacy')return legacyConfirm();
    if(!state.unsavedChanges)return true;
    if(!confirm('Ungespeicherte Eingaben verwerfen und Bereich wechseln?'))return false;
    state.unsavedChanges=false;return true;
  };
  for(const [view,module] of Object.entries(viewsToModule))views[view]=()=>{setTimeout(()=>openModule(module),0);return '';};
  views.dashboard=()=>{setTimeout(()=>openModule('dashboard'),0);return '';};
  views.users=()=>{setTimeout(()=>openModule('users'),0);return '';};
  views.backup=()=>{setTimeout(()=>openModule('backup'),0);return '';};
  document.querySelector('#f3-button')?.addEventListener('click',event=>{event.stopImmediatePropagation();closeQuickModal();openModule(state.currentView==='customers'?'customers':'projects');},true);
  document.addEventListener('keydown',event=>{if(event.key==='F3' && !document.querySelector('#app-shell').classList.contains('is-hidden')){event.preventDefault();event.stopImmediatePropagation();openModule(state.currentView==='customers'?'customers':'projects');}},true);
  const globalSearch=document.querySelector('#global-search');
  {const longHint=globalSearch.getAttribute('placeholder')||'',narrow=window.matchMedia?.('(max-width:650px)');const setHint=()=>globalSearch.setAttribute('placeholder',narrow?.matches?'Suchen …':longHint);setHint();narrow?.addEventListener?.('change',setHint);}
  globalSearch.addEventListener('input',event=>event.stopImmediatePropagation(),true);
  globalSearch.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();try{searchRecords(globalSearch.value);}catch(e){showError(e);}}});
  document.querySelector('#notification-button').addEventListener('click',event=>{
    event.stopImmediatePropagation();
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const due=db.data.records.filter(r=>r.due && r.due<=today && !['Freigegeben','Erledigt'].includes(r.status));
    if(state.unsavedChanges && !confirm('Ungespeicherte Eingaben verwerfen und fällige Vorgänge anzeigen?'))return;
    current='notifications';state.currentView='notifications';
    shell('Fällige Vorgänge',panel('Heute fällig oder überfällig',table(['Vorgang','Projekt','Verantwortlich','Frist','Aktion'],due.map(r=>[esc(names(r.id)),esc(db.get(r.projectId)?.data.name || 'Stammdaten'),esc(r.owner),esc(r.due),btn('Öffnen','search-open',r.id)]))));
  },true);
  window.addEventListener('storage',event=>{if(!window.DWPRemote?.active && event.key===db.key){try{db=new core.Store(localStorage);if(state.unsavedChanges)showError(Error('Änderung aus einem anderen Fenster. Eingaben vor dem Speichern prüfen.'));else openModule(current);}catch(e){showError(e);}}});
  if(!document.querySelector('#app-shell').classList.contains('is-hidden'))openModule(viewsToModule[state.currentView] || 'dashboard');
})();

