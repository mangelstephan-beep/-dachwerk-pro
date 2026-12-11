// Virtueller Testlauf (11.12.2026, Vorgabe Stephan Mangel):
// Kunde Mustermann, Musterstraße, Musterdorf – Flachdachsanierung 100 m²,
// Material 3.500 € netto, 150 Arbeitsstunden, AZ 2.000 €, TR 2.000 €, SR über Gesamtleistung 8.000 € netto zzgl. 19 % USt.
// Lesart: AZ → TR → SR wie im DWP-Projektablauf; Auftrag als Pauschalpreis 8.000 € netto
// (Abrechnung ohne Aufmaß nur bei vereinbartem Pauschalpreis), AZ = 25 %, TR = kumulativ 50 %, SR = Rest.
// Läuft komplett lokal im Speicher, schreibt nichts in die Produktionsdatenbank.
const {Store}=require('../project-core.js');

const DATE='2026-12-11';
const LOHN=37.5,FAKTOR=1.85,STUNDEN=150,MATERIAL=3500,PAUSCHALE=8000,FLAECHE=100;
const ok={status:'Freigegeben',owner:'admin'};
const sign={signer:'Max Mustermann (AG)',strokes:[[[0.1,0.6],[0.25,0.3],[0.4,0.62],[0.55,0.28],[0.7,0.6]]]};
const cent=n=>Math.round(n*100)/100;

function runScenario(){
  let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
  const steps=[];const step=(nr,label,detail)=>steps.push({nr,label,detail});

  db.settings({wageBase:LOHN,wageFactor:FAKTOR,agk:0,profit:10,tax:19,paymentDays:14,company:'DachWerk Pro',proprietor:'Stephan Mangel',email:'info@dachwerkpro.de'});
  step(0,'Einstellungen','Kalkulationslohn '+LOHN.toFixed(2)+' € × Faktor '+FAKTOR+' = '+db.data.settings.wage.toFixed(2)+' €/h, Gewinn 10 %, USt 19 %, Zahlungsziel 14 Tage');

  const customer=db.save('customers',{name:'Max Mustermann',customerType:'Privatkunde',contact:'Max Mustermann',contactRole:'Auftraggeber',address:'Musterstraße 1',postalCode:'12345',location:'Musterdorf',country:'DE',phone:'0421 000000',email:'max@mustermann.example'});
  step(1,'Kundenanlage',customer.data.customerNumber+' · Max Mustermann, Musterstraße 1, 12345 Musterdorf');
  const project=db.save('projects',{name:'Flachdachsanierung Mustermann',customerId:customer.id,address:'Musterstraße 1, 12345 Musterdorf',costCenter:'KST-MUSTER-01',phase:'Erfassung'});
  step(2,'Projekt','„'+project.data.name+'“, Kostenstelle KST-MUSTER-01');

  const employee=db.save('personnel',{name:'Dachdecker Kolonne Muster',number:'P-MUSTER',employment:'Arbeiter',wage:LOHN,role:'Dachdecker'});
  const visit=db.schedule(employee.id,{projectId:project.id,start:DATE,end:DATE,task:'Besuchstermin Flachdach Mustermann'});
  db.respondSchedule(employee.id,visit.id,{answer:'Zugesagt',note:'Vor Ort 9 Uhr'});
  step(3,'Termin / Besuchstermin','im Kalender eingeplant und zugesagt');
  const finding=db.save('technical',{title:'Bestandsaufnahme Flachdach',finding:'Bitumenabdichtung 100 m² versprödet, Blasenbildung, Anschlüsse undicht',blocking:true});
  db.save('technical',{...finding.data,decision:'Sanierung: neue zweilagige Abdichtung 100 m² inkl. Anschlüsse'},{id:finding.id,status:'Erledigt',owner:'admin'});
  step(4,'Bestandsaufnahme','Befund erfasst und entschieden');

  db.advancePhase('Kalkulation');
  const lv=db.save('lv',{number:'01.01.0010',section:'01 Flachdach',text:'Flachdachsanierung: Altabdichtung vorbereiten, Dampfsperre, Dämmung und zweilagige Bitumenabdichtung inkl. Anschlüsse',qty:FLAECHE,unit:'m²',material:MATERIAL/FLAECHE,minutes:STUNDEN*60/FLAECHE,useTargetPrice:true,targetEp:PAUSCHALE/FLAECHE},ok);
  const position=db.position(lv);
  const offer=db.issue('offers');
  step(5,'Angebot',offer.data.number+' · '+FLAECHE+' m² × '+(PAUSCHALE/FLAECHE).toFixed(2)+' € = '+offer.data.net.toFixed(2)+' € netto / '+offer.data.gross.toFixed(2)+' € brutto (kalkulierter EP ohne Zielpreis '+position.calculatedEp.toFixed(2)+' €/m²)');

  const order=db.save('orders',{title:'Auftrag Flachdach Mustermann',offerId:offer.id,date:DATE,lumpSum:true,orderNumber:'Mündlich 11.12.2026'},ok);
  const ab=db.get(order.id).confirmation;
  step(6,'Auftragsbestätigung',ab.number+' · Pauschalpreis '+ab.lumpSumNet.toFixed(2)+' € netto');
  db.advancePhase('Beauftragt');

  const az=db.issue('invoices',{orderId:order.id,invoiceType:'Abschlagsrechnung',percentage:25});
  step(7,'AZ – Abschlagsrechnung',az.data.number+' · 25 % = '+az.data.net.toFixed(2)+' € netto + '+az.data.taxAmount.toFixed(2)+' € USt = '+az.data.gross.toFixed(2)+' € brutto');
  db.save('payments',{title:'Zahlung AZ',invoiceId:az.id,direction:'Zahlungseingang',date:DATE,amount:az.data.gross},ok);
  step(8,'Zahlungseingang AZ',az.data.gross.toFixed(2)+' €');

  db.save('safety',{title:'Absturzsicherung',hazard:'Dachkante Flachdach',measure:'Seitenschutz / Attikageländer',blocking:true,date:DATE},{status:'Erledigt',owner:'admin'});
  db.advancePhase('Ausführung');
  const supplierInvoice=db.save('incoming',{title:'Material Flachdach',supplier:'Dachbaustoffhandel Muster GmbH',invoiceNumber:'ER-4711',date:DATE,net:MATERIAL,tax:19,includeInCosts:true},ok);
  step(9,'Eingangsrechnung Material',supplierInvoice.data.invoiceNumber+' · '+MATERIAL.toFixed(2)+' € netto als Ist-Kosten');
  for(const [day,hours] of [['2026-12-14',60],['2026-12-15',50],['2026-12-16',40]])db.save('times',{title:'Flachdach '+day,date:day,employeeId:employee.id,hours,rate:LOHN,work:'Flachdachsanierung Mustermann'},ok);
  step(10,'Zeiten','3 Stundenzettel = '+STUNDEN+' h × '+LOHN.toFixed(2)+' €/h Lohn');

  const tr=db.issue('invoices',{orderId:order.id,invoiceType:'Teilrechnung',percentage:50});
  step(11,'TR – Teilrechnung',tr.data.number+' · kumulativ 50 %, abzgl. AZ = '+tr.data.net.toFixed(2)+' € netto / '+tr.data.gross.toFixed(2)+' € brutto');
  db.save('payments',{title:'Zahlung TR',invoiceId:tr.id,direction:'Zahlungseingang',date:DATE,amount:tr.data.gross},ok);
  step(12,'Zahlungseingang TR',tr.data.gross.toFixed(2)+' €');

  db.advancePhase('Abnahme');
  const acceptance=db.save('acceptance',{title:'Abnahme Flachdach Mustermann',date:DATE,participants:'AG Max Mustermann, AN Stephan Mangel',result:'Abgenommen',signer:'Max Mustermann'},ok);
  db.sign(acceptance.id,sign);
  step(13,'Abnahme','abgenommen und auf dem Display unterschrieben');

  const sr=db.issue('invoices',{orderId:order.id});
  step(14,'SR – Schlussrechnung',sr.data.number+' · Gesamtleistung '+PAUSCHALE.toFixed(2)+' € netto, zuvor berechnet '+sr.data.previouslyNet.toFixed(2)+' €, Rest '+sr.data.net.toFixed(2)+' € netto + '+sr.data.taxAmount.toFixed(2)+' € USt = '+sr.data.gross.toFixed(2)+' € brutto');
  db.save('payments',{title:'Zahlung SR',invoiceId:sr.id,direction:'Zahlungseingang',date:DATE,amount:sr.data.gross},ok);
  step(15,'Zahlungseingang SR',sr.data.gross.toFixed(2)+' €');

  db.save('documents',{title:'Abnahmeprotokoll Mustermann',category:'Nachweis',description:'Abnahme unterschrieben',relatedRecordId:acceptance.id});
  const openIssues=db.workflow().issues.map(i=>i.message);
  db.advancePhase('Abgeschlossen');
  const c=db.controlling();
  const fullLabor=cent(STUNDEN*db.data.settings.wage);
  step(16,'Abschluss','Projektphase '+db.project().data.phase+', offene Punkte: '+openIssues.length);

  const journal=db.journal({from:'2026-12-01',to:'2026-12-31'});
  return {db,raw:()=>raw,steps,ids:{customer:customer.id,project:project.id,offer:offer.id,order:order.id,az:az.id,tr:tr.id,sr:sr.id,acceptance:acceptance.id},
    numbers:{offer:offer.data.number,ab:ab.number,az:az.data.number,tr:tr.data.number,sr:sr.data.number},
    invoices:{az:az.data,tr:tr.data,sr:sr.data},position,controlling:c,journal,openIssues,
    evaluation:{revenue:c.revenue,directCosts:c.actual,directResult:c.result,fullLabor,fullCosts:cent(MATERIAL+fullLabor),fullResult:cent(c.revenue-MATERIAL-fullLabor),
      breakEvenPerM2:cent((MATERIAL+fullLabor)/FLAECHE),calculatedOffer:cent(position.calculatedEp*FLAECHE)}};
}

function protocol(result){
  const e=result.evaluation,c=result.controlling,de=n=>n.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
  return ['Testlauf Mustermann – virtueller Ablauf',...result.steps.map(s=>String(s.nr).padStart(2,'0')+' '+s.label+': '+s.detail),
    'Summe Rechnungen netto '+de(c.revenue)+', brutto '+de(c.gross)+', bezahlt '+de(c.paid)+', offen '+de(c.outstanding),
    'Nachkalkulation (Lohn '+de(37.5)+'/h): Ist-Kosten '+de(e.directCosts)+' → Ergebnis '+de(e.directResult),
    'Vollkosten (Kalkulationslohn '+de(69.38)+'/h): '+de(e.fullCosts)+' → Ergebnis '+de(e.fullResult)+'; kostendeckend erst ab '+de(e.breakEvenPerM2)+'/m²',
    'Kalkuliertes Angebot ohne Zielpreis: '+de(e.calculatedOffer)+' netto'].join('\n');
}

module.exports={runScenario,protocol,constants:{DATE,LOHN,FAKTOR,STUNDEN,MATERIAL,PAUSCHALE,FLAECHE}};
if(require.main===module){
  const result=runScenario();console.log(protocol(result));
  const out=process.argv[2];if(out){require('node:fs').writeFileSync(out,result.raw());console.log('Projektbestand geschrieben: '+out);}
}
