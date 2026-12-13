// Live-Deckungsbeitrag: in LV, Kalkulation und EFB immer sichtbar, rechnet ungespeicherte LV-Eingaben mit.
// Zahlen wie im Musterdurchlauf: 100 m² zum Zielpreis 80 €/m², Material 35 €/m², 90 min/m², 69,38 €/h.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {JSDOM}=require(process.env.DWP_TEST_JSDOM || 'jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://dachwerk.test',runScripts:'outside-only'});
const w=dom.window;
w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;
for(const file of ['app.js','module-fixes.js','project-core.js','material-price-import.js','project-workflows.js'])vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext(),{filename:file});
const open=id=>w.DWPWorkspace.open(id);
const query=s=>w.document.querySelector('#main-content').querySelector(s);
const bar=()=>query('#dwp-db-live');
const fill=(form,values)=>{for(const [key,value] of Object.entries(values)){const el=form.elements.namedItem(key);assert(el,`${key} exists`);if(el.type==='checkbox')el.checked=value;else el.value=value;}};
const submit=form=>{form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(query('#dwp-error').textContent,'');};
function save(id,values){open(id);const form=query('#dwp-record');fill(form,values);submit(form);return w.DWPWorkspace.store.list(id).at(-1);}

const customer=save('customers',{name:'Max Mustermann'});
save('projects',{name:'Flachdachsanierung Mustermann',customerId:customer.id,phase:'Erfassung'});
open('calculation');
const settings=query('#dwp-settings');fill(settings,{wageBase:'37,5',wageFactor:'1,85',wage:'69,38',agk:'0',profit:'10',tax:'19'});submit(settings);
assert.equal(w.DWPWorkspace.store.data.settings.wage,69.38);

// Ohne Positionen: Leiste sichtbar mit Hinweis, nur in den Kalkulationsmodulen.
open('lv');assert(bar(),'Leiste im LV');assert.match(bar().textContent,/sobald eine Grundposition/);
assert(bar().closest('.dwp-module-navigation'),'Leiste sitzt in der klebenden Modulnavigation');
open('offers');assert(!bar(),'keine Leiste im Angebot');
open('customers');assert(!bar(),'keine Leiste bei Kunden');

// Eingabe tippen: Leiste rechnet sofort mit, ohne zu speichern.
open('lv');
const form=query('#dwp-record');
fill(form,{number:'01.01.0010',text:'Flachdachsanierung',qty:'100',unit:'m²',material:'35',minutes:'90',useTargetPrice:true,targetEp:'80'});
form.elements.targetEp.dispatchEvent(new w.Event('input',{bubbles:true}));
let text=bar().textContent;
assert.match(text,/8\.000,00/,'Angebot netto');
assert.match(text,/56,3 %/,'Rohertrag in Prozent (4.500 / 8.000)');
assert.match(text,/4\.500,00/,'Rohertrag in Euro');
assert.match(text,/-5\.907,00/,'Deckungsbeitrag in Euro');
assert.match(text,/-73,8 %/,'Deckungsbeitrag in Prozent');
assert.match(text,/ungespeicherter Eingabe/);
assert(bar().querySelectorAll('.is-negative').length===1,'negativer DB rot markiert');
assert.equal(w.DWPWorkspace.store.list('lv').length,0,'Vorschau speichert nichts');

// Zielpreis ändern → neuer Wert sofort sichtbar.
form.elements.targetEp.value='160';form.elements.targetEp.dispatchEvent(new w.Event('input',{bubbles:true}));
assert.match(bar().textContent,/16\.000,00/);assert.match(bar().textContent,/78,1 %/);

// Halbe Eingabe („1,“) hält die Vorschau an, statt Fehler zu werfen.
form.elements.qty.value='1,x';form.elements.qty.dispatchEvent(new w.Event('input',{bubbles:true}));
assert.match(bar().textContent,/Vorschau angehalten/);assert.equal(query('#dwp-error').textContent,'');
form.elements.qty.value='100';form.elements.targetEp.value='80';form.elements.qty.dispatchEvent(new w.Event('input',{bubbles:true}));

// Speichern → Leiste zeigt gespeicherten Stand, auch in Kalkulation und EFB.
submit(form);
for(const id of ['lv','calculation','efb']) {
  open(id);text=bar().textContent;
  assert.match(text,/8\.000,00/,id);assert.match(text,/56,3 %/,id);assert.match(text,/-5\.907,00/,id);
  assert.doesNotMatch(text,/ungespeicherter Eingabe/,id);
}
const d=w.DWPWorkspace.store.contributionSummary();
assert.equal(d.grossPercent,56.25);assert.equal(d.contribution,-5907);assert.equal(d.percent,-73.84);

// Bestehende Position bearbeiten: Vorschau ersetzt die Position, statt sie doppelt zu zählen.
open('lv');query(`[data-dwp="edit"][data-id="${w.DWPWorkspace.store.list('lv')[0].id}"]`).click();
const edit=query('#dwp-record');edit.elements.targetEp.value='152,98';edit.elements.targetEp.dispatchEvent(new w.Event('input',{bubbles:true}));
text=bar().textContent;
assert.match(text,/15\.298,00/,'nur eine Position gezählt');
assert.match(text,/1\.391,00/,'DB bei 152,98 €/m²: 15.298 − 3.500 − 10.407');
assert.equal(bar().querySelectorAll('.is-negative').length,0,'positiver DB nicht rot');
console.log('Live-Deckungsbeitrag: OK');
