// Prüft Modul 06: Materialverträglichkeit und Regelwerks-Checkliste aus den LV-Texten.
const assert=require('node:assert/strict');
const hilfe=require('./lv-pruefhilfe.js'),norm=require('./normenregister.js');
const {Store}=require('./project-core.js');
assert.deepEqual(hilfe.materials('Polymerbitumen-Schweißbahn PYE PV 200 S5'),['bitumen']);
assert.deepEqual(hilfe.materials('Dachrinne Titanzink 333 mm'),['zink']);
assert.deepEqual(hilfe.materials('Anschluss an vorhandenes Kupferdach'),['kupfer']);
const pos=(number,text,extra={})=>({id:number,number,text,...extra});
const pvcBit=hilfe.compatibility([pos('01.01.0010','Dampfsperre Bitumen-Alu-Schweißbahn'),pos('01.01.0020','Dachabdichtung PVC-P-Bahn 1,5 mm mechanisch befestigt')]);
assert.equal(pvcBit.length,1);assert.equal(pvcBit[0].code,'material-compat-pvc-bitumen');assert.match(pvcBit[0].finding,/nicht bitumenverträglich/);assert.equal(pvcBit[0].number,'01.01.0020, 01.01.0010');
const cuZn=hilfe.compatibility([pos('02.01.0010','Anschluss an vorhandene Kupferdeckung herstellen'),pos('02.01.0020','Hängedachrinne Titanzink, Rinnenhalter verzinkt')]);
assert.deepEqual(cuZn.map(c=>c.code),['material-compat-kupfer-zink']);assert.match(cuZn[0].question,/Fließrichtung/);
assert.deepEqual(hilfe.compatibility([pos('1','PVC-P-Bahn'),pos('2','EPS-Gefälledämmung WLS 035')]).map(c=>c.code),['material-compat-pvc-polystyrol']);
assert.deepEqual(hilfe.compatibility([pos('1','Altabdichtung teerhaltig entfernen'),pos('2','Bitumenbahn zweilagig')]).map(c=>c.code),['material-compat-teer-bitumen']);
assert.deepEqual(hilfe.compatibility([pos('1','Bitumenbahn zweilagig'),pos('2','EPS-Dämmung'),pos('3','Rinne Titanzink')]),[],'verträgliche Kombination ohne Hinweis');
assert.deepEqual(hilfe.compatibility([pos('1','Bitumenbahn',{materialName:'PVC-P Bahn Sika'})]).map(c=>c.code),['material-compat-pvc-bitumen'],'verknüpfter Artikel zählt mit');

// Regelwerks-Checkliste: alle IDs existieren im Normenregister.
const ids=new Set(norm.rows.map(r=>r.id));
for(const t of hilfe.TOPICS)for(const id of t.ids)assert.ok(ids.has(id),'Registereintrag fehlt: '+id);
const groups=hilfe.regelwerk([pos('01.01.0010','Flachdachsanierung: Altabdichtung entfernen, EPS-Gefälledämmung, zweilagige Bitumenabdichtung, Attikaanschluss'),pos('01.02.0010','Notüberlauf und Dachablauf DN 100'),pos('01.03.0010','Attikaabdeckung Titanzink')],norm.rows);
const topics=groups.map(g=>g.topic);
for(const t of ['Bauvertrag','Abdichtung / Flachdach','Wärmedämmung','Entwässerung','Klempner / Metall','Arbeitsschutz am Dach','Gefahrstoffe'])assert.ok(topics.includes(t),t);
const kennungen=groups.flatMap(g=>g.entries.map(e=>e.kennung)).join(' | ');
for(const k of ['VOB/B','DIN 18531','Flachdachrichtlinie','DIN 1986-100','ATV DIN 18339','DGUV Vorschrift 38','ASR A2.1','BGB'])assert.ok(kennungen.includes(k),k);
assert.deepEqual(groups.find(g=>g.topic==='Entwässerung').positions,['01.02.0010']);
assert.deepEqual(hilfe.regelwerk([],norm.rows),[]);

// Einbindung in die LV-Prüfung (Modul 06) mit dokumentierbarer Rückfrage.
let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
const c=db.save('customers',{name:'AG'});db.save('projects',{name:'Dach',customerId:c.id,phase:'Erfassung'});db.advancePhase('Kalkulation');
db.save('lv',{number:'01',text:'Anschluss an vorhandene Kupferdeckung',qty:10,unit:'m',material:20,minutes:30},{status:'Freigegeben',owner:'admin'});
db.save('lv',{number:'02',text:'Rinne Titanzink',qty:10,unit:'m',material:20,minutes:30},{status:'Freigegeben',owner:'admin'});
const f=db.contractChecks().filter(x=>x.code==='material-compat-kupfer-zink');
assert.equal(f.length,1);assert.match(f[0].finding,/Betroffene Positionen: 01, 02/);
assert.ok(db.contractReview().some(x=>x.code==='material-compat-kupfer-zink' && x.reviewState==='Ungeprüft'));
const ui=require('node:fs').readFileSync(require('node:path').join(__dirname,'project-workflows.js'),'utf8'),index=require('node:fs').readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
assert.match(ui,/\)\+regelwerkPanel\(\);/);assert.ok(index.indexOf('/lv-pruefhilfe.js')<index.indexOf('/project-core.js'));
console.log('LV-Prüfhilfe: Materialverträglichkeit (PVC/Bitumen, PVC/EPS, Teer/Bitumen, Cu/Zn, Cu/Al) und Regelwerks-Checkliste aus dem Normenregister geprüft.');
