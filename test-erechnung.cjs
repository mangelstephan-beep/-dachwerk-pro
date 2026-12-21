// Modul 28: E-Rechnung empfangen (XRechnung UBL/CII, ZUGFeRD/Factur-X PDF). Nur erfundene Testdaten.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fflate=require('fflate');
const {PDFDocument}=require('pdf-lib');
const E=require('./erechnung.js');
const {Store}=require('./project-core.js');
const Parser=new JSDOM('').window.DOMParser;
const opts={Parser,inflate:fflate.unzlibSync};

const cii=({rate='19',net='1000.00',tax='190.00',gross='1190.00',type='380',extraTax=''}={})=>`<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
 <rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
 <rsm:ExchangedDocument><ram:ID>RE-2026-0815</ram:ID><ram:TypeCode>${type}</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20261203</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
 <rsm:SupplyChainTradeTransaction>
  <ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>1</ram:LineID></ram:AssociatedDocumentLineDocument></ram:IncludedSupplyChainTradeLineItem>
  <ram:ApplicableHeaderTradeAgreement><ram:BuyerReference>04011000-12345-67</ram:BuyerReference>
   <ram:SellerTradeParty><ram:Name>Dachbaustoffe Beispiel GmbH</ram:Name><ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE999999999</ram:ID></ram:SpecifiedTaxRegistration></ram:SellerTradeParty>
   <ram:BuyerTradeParty><ram:Name>Musterbetrieb</ram:Name></ram:BuyerTradeParty></ram:ApplicableHeaderTradeAgreement>
  <ram:ApplicableHeaderTradeDelivery/>
  <ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
   <ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>DE02120300000000202051</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>
   <ram:ApplicableTradeTax><ram:CalculatedAmount>${tax}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:BasisAmount>${net}</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>${rate}</ram:RateApplicablePercent></ram:ApplicableTradeTax>${extraTax}
   <ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString format="102">20261217</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>
   <ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${net}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${net}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">${tax}</ram:TaxTotalAmount><ram:GrandTotalAmount>${gross}</ram:GrandTotalAmount><ram:DuePayableAmount>${gross}</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>
  </ram:ApplicableHeaderTradeSettlement>
 </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;

const ubl=`<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
 <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
 <cbc:ID>4711-UBL</cbc:ID><cbc:IssueDate>2026-12-05</cbc:IssueDate><cbc:DueDate>2026-12-19</cbc:DueDate><cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:BuyerReference>n/a</cbc:BuyerReference>
 <cac:AccountingSupplierParty><cac:Party><cac:PartyName><cbc:Name>Gerüstbau Beispiel</cbc:Name></cac:PartyName><cac:PartyTaxScheme><cbc:CompanyID>DE888888888</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>Gerüstbau Beispiel GmbH &amp; Co. KG</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
 <cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Musterbetrieb</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
 <cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>DE75512108001245126199</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans>
 <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">47.50</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">250.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">47.50</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
 <cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="EUR">250.00</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="EUR">250.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">297.50</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">297.50</cbc:PayableAmount></cac:LegalMonetaryTotal>
 <cac:InvoiceLine><cbc:ID>1</cbc:ID></cac:InvoiceLine>
</ubl:Invoice>`;

(async()=>{
  const enc=s=>new TextEncoder().encode(s);
  // CII (XRechnung)
  const a=E.read(enc(cii()),'rechnung.xml',opts);
  assert.equal(a.container,'XRechnung (CII)');
  assert.equal(a.number,'RE-2026-0815');assert.equal(a.date,'2026-12-03');assert.equal(a.due,'2026-12-17');
  assert.equal(a.supplier,'Dachbaustoffe Beispiel GmbH');assert.equal(a.supplierVatId,'DE999999999');
  assert.equal(a.net,1000);assert.equal(a.tax,190);assert.equal(a.gross,1190);assert.equal(a.rate,19);
  assert.equal(a.iban,'DE02120300000000202051');assert.equal(a.importable,true);assert.deepEqual(a.warnings,[]);
  const rec=E.incomingRecord(a);
  assert.deepEqual({supplier:rec.supplier,invoiceNumber:rec.invoiceNumber,date:rec.date,net:rec.net,tax:rec.tax},{supplier:'Dachbaustoffe Beispiel GmbH',invoiceNumber:'RE-2026-0815',date:'2026-12-03',net:1000,tax:19});
  assert.match(rec.notes,/brutto 1190,00 EUR · fällig 17\.12\.2026/);assert.match(rec.notes,/IBAN DE02/);

  // UBL (XRechnung) mit Namensraum-Präfix und Sonderzeichen
  const b=E.read(enc(ubl),'x.xml',opts);
  assert.equal(b.container,'XRechnung (UBL)');
  assert.equal(b.supplier,'Gerüstbau Beispiel GmbH & Co. KG');assert.equal(b.number,'4711-UBL');
  assert.equal(b.net,250);assert.equal(b.tax,47.5);assert.equal(b.gross,297.5);assert.equal(b.due,'2026-12-19');assert.equal(b.supplierVatId,'DE888888888');

  // ZUGFeRD/Factur-X: XML als eingebettete Datei in einem echten PDF (pdf-lib, FlateDecode)
  const pdf=await PDFDocument.create();pdf.addPage();
  await pdf.attach(enc(cii()),'factur-x.xml',{mimeType:'text/xml',description:'Factur-X'});
  const pdfBytes=await pdf.save();
  const c=E.read(pdfBytes,'beleg.pdf',opts);
  assert.equal(c.container,'ZUGFeRD/Factur-X (PDF)');assert.equal(c.number,'RE-2026-0815');assert.equal(c.gross,1190);
  // Unkomprimiert eingebettet und mit Object Streams gespeichert
  const pdf2=await PDFDocument.create();pdf2.addPage();
  await pdf2.attach(enc(cii()),'zugferd-invoice.xml',{mimeType:'text/xml'});
  assert.equal(E.read(await pdf2.save({useObjectStreams:true}),'b.pdf',opts).net,1000);
  // PDF ohne E-Rechnung
  const plain=await PDFDocument.create();plain.addPage();
  const plainBytes=await plain.save();
  assert.throws(()=>E.read(plainBytes,'scan.pdf',opts),/keine ZUGFeRD/);

  // Prüfungen
  assert.throws(()=>E.read(enc('<!DOCTYPE x [<!ENTITY e "x">]><Invoice/>'),'a.xml',opts),/DTD/);
  assert.throws(()=>E.read(enc('<Foo/>'),'a.xml',opts),/Unbekanntes Format/);
  assert.throws(()=>E.read(enc('<Invoice'),'a.xml',opts),/fehlerhaft/);
  assert.throws(()=>E.read(enc(cii().replace('<ram:ID>RE-2026-0815</ram:ID>','<ram:ID></ram:ID>')),'a.xml',opts),/Rechnungsnummer/);
  assert.throws(()=>E.read(enc(cii().replace('<ram:InvoiceCurrencyCode>EUR','<ram:InvoiceCurrencyCode>USD')),'a.xml',opts),/USD/);
  assert.throws(()=>E.read(enc(cii({net:'10,00'})),'a.xml',opts),/keine gültige Zahl/);
  const mixed=E.read(enc(cii({net:'1100.00',tax:'197.00',gross:'1297.00',extraTax:'<ram:ApplicableTradeTax><ram:CalculatedAmount>7.00</ram:CalculatedAmount><ram:BasisAmount>100.00</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>7</ram:RateApplicablePercent></ram:ApplicableTradeTax>'})),'m.xml',opts);
  assert.equal(mixed.importable,false);assert.match(mixed.warnings.join(),/Mehrere Steuersätze/);
  assert.throws(()=>E.incomingRecord(mixed),/je Steuersatz/);
  const credit=E.read(enc(cii({type:'381'})),'g.xml',opts);
  assert.equal(credit.credit,true);assert.equal(credit.importable,false);assert.throws(()=>E.incomingRecord(credit),/Gutschriften/);
  const wrong=E.read(enc(cii({gross:'1200.00'})),'w.xml',opts);
  assert.match(wrong.warnings.join(),/Netto \+ USt/);
  const rc=E.read(enc(cii({rate:'0',tax:'0.00',gross:'1000.00'}).replace('<ram:CategoryCode>S','<ram:CategoryCode>AE')),'rc.xml',opts);
  assert.equal(rc.rate,0);assert.match(rc.warnings.join(),/§ 13b/);assert.equal(E.incomingRecord(rc).tax,0);

  // Übernahme in Modul 28: Datensatz wird zur Prüfung angelegt, Doppelerfassung gesperrt
  let raw=null;const db=new Store({getItem:()=>raw,setItem:(_k,v)=>raw=v});
  const customer=db.save('customers',{name:'Testkunde',email:'kunde@example.org'});
  db.save('projects',{name:'Testdach',customerId:customer.id,phase:'Erfassung'});
  const saved=db.save('incoming',rec,{status:'Prüfung'});
  assert.equal(saved.status,'Prüfung');assert.equal(db.incomingGross(saved),1190);
  assert.throws(()=>db.save('incoming',rec,{status:'Prüfung'}),/bereits vorhanden/);
  console.log('E-Rechnung: XRechnung CII/UBL, ZUGFeRD-PDF, Prüfungen und Übernahme bestanden.');
})().catch(e=>{console.error(e);process.exit(1);});
