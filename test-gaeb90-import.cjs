const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const g=require('./gaeb90-import.js');
const {execute,memoryRepository}=require('./lib/project-service.cjs');
const dir='docs/testdateien/modul05/';
const load=name=>{const bytes=fs.readFileSync(dir+name);return {bytes,...g.decode(bytes)};};

// Zeichensatz: DOS-Codepage (CP850) mit Umlauten, ß und m², Rückweg byte-genau.
const d83=load('Testdach_D83_GAEB90.d83'),d84=load('Testdach_D84_GAEB90_Preise.d84'),d81=load('Testdach_D81_GAEB90_ohne_Menge.d81');
assert.equal(d83.encoding,'CP850 (DOS)');
assert.match(d83.text,/Musterstraße/);assert.match(d84.text,/Dachüberarbeitung/);assert.match(d84.text,/11\.000 m²/);
for(const f of [d83,d84,d81])assert.equal(Buffer.compare(Buffer.from(g.encode(f.text)),f.bytes),0,'Download ist byte-gleich zum Original');
assert.equal(g.decode(Buffer.from('00 äöü','utf8')).encoding,'UTF-8');
assert.equal(g.decode(Buffer.from([0x30,0x30,0x20,0xE4,0xF6,0xFC,0xDF])).encoding,'Windows-1252');
assert.equal(g.decode(Buffer.from([0x30,0x30,0x20,0xE4,0xF6,0xFC,0xDF])).text,'00 äöüß');

// D83 (Maske 12233PPP0): Gliederung, Kurztext über volle Zeilen, Langtext, Einheiten, Bedarfsposition gesperrt.
const r83=g.report(d83.text,{fileName:'Testdach_D83_GAEB90.d83'});
assert.equal(r83.phase,'D83');assert.equal(r83.version,'GAEB 90');assert.equal(r83.meta.client,'Muster Bau GmbH');
assert.deepEqual(r83.rows.map(r=>r.number),['1.05.01.010','1.05.01.020','1.05.02.010']);
assert.equal(r83.rows[0].qty,170);assert.equal(r83.rows[0].unit,'m²');assert.equal(r83.rows[2].unit,'Stk');
assert.equal(r83.rows[0].groupPath,'1 Dachdeckungs- und Klempnerarbeiten / 05 Dacharbeiten / 01 Steildach');
assert.equal(r83.rows[1].text,'Glattkantbrett 21∕195 mm weiß grundiert als Stirnbrett für Traufe liefern und anbringen\nHolzart Fichte, gehobelt\nBefestigung verdeckt'.replace('∕','/'),'Kurztext über Zeilengrenze ohne Wortbruch');
assert(r83.rows.every(r=>!r.useTargetPrice && r.targetEp===undefined));
assert.equal(r83.findings.length,1);assert.equal(r83.findings[0].number,'1.05.01.030');
assert.equal(r83.findings[0].candidate.kind,'Bedarfsposition');assert.equal(r83.findings[0].candidate.qty,14);assert.match(r83.findings[0].suggestion,/Bedarfsposition/);
assert.throws(()=>g.parse(d83.text),/Bedarfsposition.*gesonderte Prüfung/,'Ohne Vorschau kein Teilimport');

// D84 (Maske 1122PPPP0, Dateikopf T-Sätze): Preise nur als Zielpreis, Summenfehler, Grundposition, Hinweistext.
const r84=g.report(d84.text,{fileName:'Testdach_D84_GAEB90_Preise.d84'});
assert.equal(r84.phase,'D84');assert.equal(r84.priced,2);assert.match(r84.meta.header,/Angebot Dachüberarbeitung/);
assert.deepEqual(r84.rows.map(r=>[r.number,r.qty,r.unit,r.targetEp,r.useTargetPrice]),[['01.01.0001',8,'Stk',603.93,true],['01.01.0002',600,'m',36.3,true]]);
assert.deepEqual(r84.findings.map(f=>[f.number,f.reason]),[['01.01.0003','Gesamtbetrag 250.00 passt nicht zu Menge × Einheitspreis'],['01.01.0004','Grundposition'],['01.01','Hinweistext']]);
assert.match(r84.findings[2].text,/keine Dichtigkeitsgewähr/);assert.equal(r84.findings[2].candidate.qty,'');
// Preise in einer Angebotsaufforderung (D83) werden nicht übernommen.
const asD83=g.report(d84.text.replace('00        84L','00        83L'));
assert.equal(asD83.rows.length,0);assert(asD83.findings.filter(f=>/Preisangabe in D83/.test(f.reason)).length===4);
// Fremdwährung (z. B. DM) wird nicht als Zielpreis übernommen.
assert(g.report(d84.text.replace(/^08EUR/m,'08DM ')).findings.some(f=>/Währung DM/.test(f.reason)));

// D81 ohne Menge: gesperrter Prüfvorgang, keine erfundene Menge.
const r81=g.report(d81.text,{fileName:'x.d81'});
assert.deepEqual(r81.rows.map(r=>[r.number,r.qty]),[['01.0010',120]]);
assert.equal(r81.findings[0].reason,'Menge fehlt');assert.equal(r81.findings[0].candidate.qty,'');assert.match(r81.findings[0].suggestion,/Keine Menge automatisch/);

// Schutzprüfungen: Phase, Satzzähler, Ende, Struktur, Dubletten, unbekannte Satzarten, XML.
const lines=d83.text.split('\r\n').filter(Boolean);
const renumber=ls=>ls.map((l,i)=>l.slice(0,74).padEnd(74)+String(i+1).padStart(6,'0')).join('\r\n')+'\r\n';
for(const [text,rx,options] of [
 [d83.text,/Datei D84, Kopfsatz D83/,{fileName:'falsch.d84'}],
 [d83.text.replace('00        83L','00        85L'),/D85/],
 [d83.text.replace('00        83L','00        87L'),/nicht unterstützt/],
 [renumber(lines.slice(0,-1)),/Ende-Satz 99 fehlt/],
 [lines.filter((_,i)=>i!==12).join('\r\n'),/Satzzähler springt/],
 [renumber(lines.filter(l=>!l.startsWith('3110501'))),/Titel|Titelende/],
 [renumber(lines.map(l=>l.startsWith('2110501020')?l.replace('10501020','10501010'):l)),/doppelt/],
 [renumber(lines.map(l=>l.startsWith('00')?l.slice(0,62)+'ABC'.padEnd(12)+l.slice(74):l)),/OZ-Maske/],
 ['<?xml version="1.0"?><GAEB/>',/XML/],
 [d83.text.replace('Musterstraße','Muster�'),/Zeichencodierung/],
])assert.throws(()=>g.report(text,options),rx);
// Unbekannte Satzarten: ohne Vorschau Abbruch, in der Vorschau gesperrter Prüfvorgang mit Originalinhalt.
const unknown=renumber([...lines.slice(0,-1),'22Sonderangabe'.padEnd(74),lines.at(-1)]);
assert.throws(()=>g.parse(unknown.replace('NEN','NNN')),/Satzart 22 ist noch nicht unterstützt/);
assert.equal(g.parse(d83.text.replace('NEN','NNN')).length,4,'Normale Positionen ohne Vorschau übernehmbar');
assert(g.report(unknown).findings.some(f=>f.reason==='Satzart 22' && f.text==='Sonderangabe'));
assert.equal(g.extension(d84.text),'d84');assert.equal(g.extension(d81.text),'d81');

(async()=>{
 // Übernahme über den Server: atomar, Prüfvorgänge sperren Angebote, Original bleibt im Journal.
 const repo=memoryRepository(),actor={id:'gaeb90-admin',name:'Prüfer',role:'admin',tenantId:'gaeb90-tests'};
 let state=(await repo.read(actor.tenantId)).state,projectId=null;
 const run=async(method,args)=>{const result=await execute(repo,actor,{method,args,revision:state.revision,projectId});state=result.state;return state.records.find(r=>r.id===result.recordId);};
 const customer=await run('save',['customers',{name:'GAEB 90 Muster AG'}]);
 const project=await run('save',['projects',{name:'GAEB 90 Dach',customerId:customer.id,phase:'Erfassung'}]);projectId=project.id;
 await run('importPositions',[r84.rows,{title:'D84 LV',source:'Testdach_D84_GAEB90_Preise.d84',format:'GAEB 90',findings:r84.findings,originalText:d84.text}]);
 assert.equal(state.records.filter(r=>r.module==='lv' && r.projectId===project.id).length,2);
 assert.equal(state.records.filter(r=>r.importFinding && r.projectId===project.id).length,3);
 assert.equal(state.records.find(r=>r.module==='imports' && r.data.format==='GAEB 90').originalText,d84.text);
 await assert.rejects(run('issue',['offers']),/Sperren/);

 // Oberfläche: Format GAEB 90, Vorschau, Übernahme und Download im DOS-Zeichensatz.
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test',runScripts:'outside-only'}),w=dom.window;
 w.localStorage.setItem('dwp-project-core-v1',JSON.stringify({...state,selectedProject:project.id}));w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
 const blobs=[];w.URL.createObjectURL=b=>{blobs.push(b);return 'blob:test';};w.URL.revokeObjectURL=()=>{};
 for(const file of ['app.js','module-fixes.js','project-core.js','module-verification.js','gaeb-import.js','gaeb90-import.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
 const q=s=>w.document.querySelector(s),submit=()=>q('#dwp-import').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 w.DWPWorkspace.open('imports');
 assert(q('#dwp-import-format option[value="GAEB 90"]'),'Format GAEB 90 wählbar');
 assert.match(q('#dwp-import-file').getAttribute('accept'),/\.d83/);
 const second=w.DWPWorkspace.store.save('projects',{name:'GAEB 90 zweites Dach',customerId:customer.id,phase:'Erfassung'});
 w.DWPWorkspace.store.data.selectedProject=second.id;w.DWPWorkspace.open('imports');
 q('#dwp-import-format').value='GAEB 90';q('#dwp-csv').value=d81.text;q('#dwp-import-source').value='Testdach_D81_GAEB90_ohne_Menge.d81';
 submit();assert.match(q('#dwp-error').textContent,/Vorschau/);
 q('[data-dwp="preview-import"]').click();assert(q('#dwp-import-preview').textContent.includes('01 Abdichtung'),q('#dwp-import-preview').textContent);
 submit();
 const imported=w.DWPWorkspace.store.list('imports').find(r=>r.data.source==='Testdach_D81_GAEB90_ohne_Menge.d81');
 assert(imported,'Import im Journal');assert.equal(imported.data.format,'GAEB 90');
 w.DWPWorkspace.open('imports');
 q(`[data-dwp="import-text-download"][data-id="${imported.id}"]`).click();
 const blob=blobs.at(-1),bytes=Buffer.from(await blob.arrayBuffer());
 assert.equal(Buffer.compare(bytes,d81.bytes),0,'Download wieder als D81 im DOS-Zeichensatz');
 const hosted=require('./api/workspace-page.cjs');assert(hosted.includes('/gaeb90-import.js'));assert(fs.readFileSync('index.html','utf8').includes('/gaeb90-import.js'));
 dom.window.close();
 console.log('GAEB 90 (D81/D82/D83/D84/D86): CP850/Windows-1252/UTF-8, byte-gleicher Download, OZ-Masken, Gliederung, Kurz-/Langtext, Preise nur als Zielpreis (Summen- und Währungsprüfung), D83-Preise gesperrt, Bedarfs-/Grundpositionen, Hinweistexte und fehlende Mengen als Prüfvorgang, Satzzähler/Ende/Struktur/Dubletten, Server-Übernahme und Oberfläche bestanden.');
})().catch(error=>{console.error(error);process.exitCode=1;});
