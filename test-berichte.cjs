// Prüft Berichte (Monatscheck, Freitagsübersicht, Mandatsmonitor): Daten, Rechte, API und sichere Darstellung.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {parse,collect,render}=require('./scripts/berichte.cjs');
const {berichte,allowed}=require('./lib/berichte.cjs');
const data=require('./lib/berichte-data.cjs');
const view=require('./berichte-view.js');
const {createHandler}=require('./api/berichte.js');

// Daten: aus berichte/**.md erzeugt und aktuell
assert.equal(render(collect()),fs.readFileSync(path.join(__dirname,'lib/berichte-data.cjs'),'utf8'),'lib/berichte-data.cjs neu erzeugen');
assert.ok(data.length>=14);
for(const art of ['monatscheck','freitag','mandat'])assert.ok(data.some(b=>b.art===art),art+' fehlt');
assert.ok(data.every(b=>b.quelle.startsWith('https://claude.ai/artifact/')));
assert.ok(data.every(b=>!/Upsalastr/i.test(b.markdown)),'private Anschrift darf nicht enthalten sein');
assert.deepEqual(data.map(b=>b.datum),[...data.map(b=>b.datum)].sort().reverse(),'neueste zuerst');
assert.throws(()=>parse('x.md','# Ohne Kopf\n\nText'),/Kopfdaten/);
assert.throws(()=>parse('x.md','---\nart: freitag\ndatum: 2026-12-18\ntitel: T\n---\n# T\n\nDec 18, 2026 · @Stephan\n'),/leer/);
assert.throws(()=>parse('x.md','---\nart: sonstiges\ndatum: 2026-12-18\ntitel: T\n---\n'),/unbekannte Art/);
assert.throws(()=>parse('x.md','---\nart: mandat\ndatum: 2026-12-18\ntitel: T\n---\n# T\n\nAb Upsalastr. 48 gerechnet, ausreichend langer Text für den Bericht.\n'),/private Anschrift/);

// Rechte: Mandatsmonitor nur Administrator
const store=berichte(data);
assert.ok(store.list('admin').some(b=>b.art==='mandat'));
assert.ok(!store.list('viewer').some(b=>b.art==='mandat'));
assert.ok(store.list('viewer').some(b=>b.art==='freitag') && store.list('manager').some(b=>b.art==='monatscheck'));
assert.ok(store.list('admin').every(b=>b.markdown===undefined),'Liste ohne Volltext');
const mandat=data.find(b=>b.art==='mandat');
assert.throws(()=>store.get(mandat.id,'viewer'),e=>e.status===404);
assert.equal(store.get(mandat.id,'admin').markdown,mandat.markdown);
assert.equal(allowed({art:'unbekannt'},'admin'),false);

// API: Anmeldung erforderlich, Rollen werden beachtet
(async()=>{
  const call=async(handler,query={},method='GET')=>{const res={code:0,headers:{},body:null,status(c){this.code=c;return this;},setHeader(k,v){this.headers[k]=v;return this;},json(b){this.body=b;return this;},end(){return this;}};await handler({method,query,headers:{}},res);return res;};
  const as=role=>createHandler({sessionFromRequest:async()=>({id:'u',role,mustChangePassword:false}),data:()=>data});
  const none=createHandler({sessionFromRequest:async()=>{throw Object.assign(Error('Bitte anmelden.'),{status:401});},data:()=>data});
  assert.equal((await call(none)).code,401);
  assert.equal((await call(as('admin'),{},'POST')).code,405);
  const adminList=await call(as('admin'));
  assert.equal(adminList.code,200);assert.equal(adminList.headers['Cache-Control'],'private, no-store, max-age=0');
  assert.equal(adminList.body.berichte.length,data.length);
  const viewerList=await call(as('viewer'));
  assert.equal(viewerList.body.berichte.length,data.filter(b=>b.art!=='mandat').length);
  assert.equal((await call(as('viewer'),{id:mandat.id})).code,404);
  const one=await call(as('admin'),{id:mandat.id});
  assert.equal(one.code,200);assert.equal(one.body.id,mandat.id);
  const change=createHandler({sessionFromRequest:async()=>({id:'u',role:'admin',mustChangePassword:true}),data:()=>data});
  assert.equal((await call(change)).code,428);

  // Darstellung: Markdown sicher und vollständig
  const html=view.markdown('# Titel\n\nDec 11, 2026 · @Stephan\n\n## Teil 1\n\nText mit **fett**, *kursiv* und [Link](https://example.org/a_(b)).\n\n| A | B \\| C |\n| --- | --- |\n| <script>alert(1)</script> | [x](javascript:alert(1)) |\n\n- eins\n  - zwei\n- [ ] Aufgabe\n- [x] erledigt\n\n1. erster\n2. zweiter\n');
  assert.ok(!html.includes('Titel') && !html.includes('@Stephan'),'Titel und Byline werden nicht doppelt gezeigt');
  assert.match(html,/<h4>Teil 1<\/h4>/);
  assert.match(html,/<strong>fett<\/strong>/);assert.match(html,/<em>kursiv<\/em>/);
  assert.match(html,/<a href="https:\/\/example.org\/a_\(b\)" target="_blank" rel="noopener noreferrer">Link<\/a>/);
  assert.ok(!html.includes('<script>') && html.includes('&lt;script&gt;'),'HTML wird maskiert');
  assert.ok(!html.includes('href="javascript'),'nur http(s)-Links');
  assert.match(html,/<th scope="col">B \| C<\/th>/);
  assert.match(html,/<ul><li>eins<ul><li>zwei<\/li><\/ul><\/li><li class="dwp-bericht-task"><input type="checkbox" disabled  aria-hidden="true"> Aufgabe<\/li><li class="dwp-bericht-task"><input type="checkbox" disabled checked aria-hidden="true"> erledigt<\/li><\/ul>/);
  assert.match(html,/<ol><li>erster<\/li><li>zweiter<\/li><\/ol>/);
  for(const b of data){const out=view.markdown(b.markdown);assert.ok(out.length>500,b.id);assert.ok(!/<script/i.test(out),b.id);assert.equal((out.match(/<table/g) || []).length,(out.match(/<\/table>/g) || []).length,b.id);}

  // Anzeige in den Modulen (jsdom)
  const {JSDOM}=require('jsdom');
  const dom=new JSDOM('<main id="m"></main>');global.document=dom.window.document;
  const freshView=()=>{delete require.cache[require.resolve('./berichte-view.js')];return require('./berichte-view.js');};
  const v=freshView();
  const main=dom.window.document.querySelector('#m');
  main.innerHTML=v.placeholder('freitag')+v.placeholder('mandat')+v.placeholder('alle',{compact:true});
  await v.hydrate(main,{active:false});
  assert.match(main.textContent,/nach der Anmeldung/);
  assert.ok(main.querySelector('[data-dwp-berichte="mandat"]').hidden,'Mandatsmonitor im lokalen Testbetrieb ausgeblendet');
  const requests=[];
  const fakeFetch=role=>async url=>{requests.push(url);const id=new URL(url,'https://x').searchParams.get('id');const r=await call(as(role),id?{id}:{});return {ok:r.code<300,status:r.code,json:async()=>r.body};};
  main.innerHTML=v.placeholder('freitag')+v.placeholder('mandat')+v.placeholder('alle',{compact:true});
  await v.hydrate(main,{active:true,fetchImpl:fakeFetch('viewer')});
  await new Promise(r=>setTimeout(r,20));
  const freitag=main.querySelector('[data-dwp-berichte="freitag"]');
  assert.match(freitag.textContent,/Freitagsübersicht – 2026-12-11/);
  assert.ok(freitag.querySelector('.dwp-bericht.is-open .dwp-bericht-body table'),'neuester Bericht geöffnet');
  assert.ok(freitag.querySelector('a[href^="https://claude.ai/artifact/"]'));
  assert.ok(main.querySelector('[data-dwp-berichte="mandat"]').hidden,'Mandatsmonitor für Nicht-Administratoren ausgeblendet');
  assert.equal(main.querySelectorAll('.dwp-bericht-compact li').length,2);
  const toggle=freitag.querySelector('[data-dwp-bericht="toggle"]');toggle.click();
  assert.ok(!freitag.querySelector('.dwp-bericht.is-open'),'Bericht schließt');
  freitag.querySelector('[data-dwp-bericht="all"]')?.click();
  assert.equal(freitag.querySelectorAll('.dwp-bericht').length,data.filter(b=>b.art==='freitag').length);

  const v2=freshView();
  main.innerHTML=v2.placeholder('mandat');
  await v2.hydrate(main,{active:true,fetchImpl:fakeFetch('admin')});
  await new Promise(r=>setTimeout(r,20));
  assert.ok(!main.querySelector('[data-dwp-berichte="mandat"]').hidden);
  assert.match(main.textContent,/Mandatsmonitor – 2026-12-10/);
  assert.match(main.textContent,/ab 28719 Bremen/);

  // Einbindung in Modul 33, 34 und Übersicht
  const wf=fs.readFileSync(path.join(__dirname,'project-workflows.js'),'utf8'),index=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
  assert.match(wf,/knowledgeRegisterPanel\(list\)\+berichte\('monatscheck'\)/);
  assert.match(wf,/integration=berichte\('freitag'\)\+berichte\('mandat'\)\+integration/);
  assert.match(wf,/berichte\('alle',\{compact:true\}\)/);
  assert.match(wf,/window\.DWPBerichteView\?\.hydrate\(main\)/);
  assert.ok(index.indexOf('/berichte-view.js')>0 && index.indexOf('/berichte-view.js')<index.indexOf('/project-workflows.js'));
  console.log(`Berichte: ${data.length} Berichte, Rechte, API und Darstellung geprüft.`);
})().catch(e=>{console.error(e);process.exit(1);});
