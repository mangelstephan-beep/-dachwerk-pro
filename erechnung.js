(function(root){
  'use strict';
  // E-Rechnung empfangen (Pflicht seit 01.01.2025): XRechnung/EN 16931 als UBL (Invoice, CreditNote)
  // oder UN/CEFACT CII sowie ZUGFeRD/Factur-X (PDF mit eingebetteter CII-XML).
  // Ergebnis ist eine Vorlage für eine Eingangsrechnung zur Prüfung – keine automatische Freigabe.
  const MAX_BYTES=10*1024*1024;
  const round=v=>Math.round((Number(v)+Number.EPSILON)*100)/100;
  const kids=(node,name)=>Array.from(node?.children || []).filter(n=>n.localName===name);
  // Pfad aus lokalen Elementnamen, Namensraum-Präfixe spielen keine Rolle.
  function path(node,...names){let list=[node];for(const name of names)list=list.flatMap(n=>kids(n,name));return list;}
  const first=(node,...names)=>path(node,...names)[0];
  const text=(node,...names)=>(first(node,...names)?.textContent || '').replace(/\s+/g,' ').trim();
  function amount(value,label) {
    const s=String(value ?? '').trim();
    if(!s)return null;
    if(!/^-?\d+(\.\d+)?$/.test(s))throw Error('E-Rechnung: '+label+' ist keine gültige Zahl ('+s+').');
    return round(Number(s));
  }
  function isoDate(value,format) {
    const s=String(value || '').trim();
    if(/^\d{8}$/.test(s) && (!format || format==='102'))return s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8);
    if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);
    return '';
  }
  // Betrag in Rechnungswährung, wenn ein Element mehrfach mit unterschiedlicher Währung vorkommt (z. B. TaxTotalAmount).
  function inCurrency(nodes,currency) {
    const own=nodes.find(n=>!n.getAttribute('currencyID') || n.getAttribute('currencyID')===currency);
    return own?.textContent;
  }
  function cii(doc) {
    const rootNode=doc.documentElement;
    const header=first(rootNode,'ExchangedDocument'),trade=first(rootNode,'SupplyChainTradeTransaction');
    const agreement=first(trade,'ApplicableHeaderTradeAgreement'),settlement=first(trade,'ApplicableHeaderTradeSettlement');
    if(!header || !settlement)throw Error('E-Rechnung: CII-Struktur unvollständig (ExchangedDocument oder ApplicableHeaderTradeSettlement fehlt).');
    const currency=text(settlement,'InvoiceCurrencyCode') || 'EUR';
    const sum=first(settlement,'SpecifiedTradeSettlementHeaderMonetarySummation');
    const dateNode=first(header,'IssueDateTime','DateTimeString');
    const dueNode=first(settlement,'SpecifiedTradePaymentTerms','DueDateDateTime','DateTimeString');
    const taxes=path(settlement,'ApplicableTradeTax').map(t=>({rate:amount(text(t,'RateApplicablePercent'),'Steuersatz') ?? 0,net:amount(text(t,'BasisAmount'),'Steuerbasis') ?? 0,tax:amount(text(t,'CalculatedAmount'),'Steuerbetrag') ?? 0,category:text(t,'CategoryCode'),reason:text(t,'ExemptionReason')}));
    const seller=first(agreement,'SellerTradeParty');
    return {
      syntax:'CII',typeCode:text(header,'TypeCode'),number:text(header,'ID'),
      date:isoDate(dateNode?.textContent,dateNode?.getAttribute('format')),due:isoDate(dueNode?.textContent,dueNode?.getAttribute('format')),
      currency,supplier:text(seller,'Name'),supplierVatId:path(seller,'SpecifiedTaxRegistration','ID').find(n=>n.getAttribute('schemeID')==='VA')?.textContent.trim() || '',
      buyer:text(agreement,'BuyerTradeParty','Name'),buyerReference:text(agreement,'BuyerReference'),orderReference:text(agreement,'BuyerOrderReferencedDocument','IssuerAssignedID'),
      iban:path(settlement,'SpecifiedTradeSettlementPaymentMeans','PayeePartyCreditorFinancialAccount','IBANID').map(n=>n.textContent.trim()).find(Boolean) || '',
      net:amount(text(sum,'TaxBasisTotalAmount'),'Nettobetrag'),tax:amount(inCurrency(path(sum,'TaxTotalAmount'),currency),'Umsatzsteuer') ?? 0,
      gross:amount(text(sum,'GrandTotalAmount'),'Bruttobetrag'),payable:amount(text(sum,'DuePayableAmount'),'Zahlbetrag'),prepaid:amount(text(sum,'TotalPrepaidAmount'),'Anzahlung') ?? 0,
      taxes,lines:path(trade,'IncludedSupplyChainTradeLineItem').length
    };
  }
  function ubl(doc) {
    const r=doc.documentElement,credit=r.localName==='CreditNote';
    const sum=first(r,'LegalMonetaryTotal'),currency=text(r,'DocumentCurrencyCode') || 'EUR';
    if(!sum)throw Error('E-Rechnung: UBL-Struktur unvollständig (LegalMonetaryTotal fehlt).');
    const party=first(r,'AccountingSupplierParty','Party');
    const taxTotals=path(r,'TaxTotal').filter(t=>!first(t,'TaxAmount')?.getAttribute('currencyID') || first(t,'TaxAmount').getAttribute('currencyID')===currency);
    const taxes=taxTotals.flatMap(t=>path(t,'TaxSubtotal')).map(t=>({rate:amount(text(t,'TaxCategory','Percent'),'Steuersatz') ?? 0,net:amount(text(t,'TaxableAmount'),'Steuerbasis') ?? 0,tax:amount(text(t,'TaxAmount'),'Steuerbetrag') ?? 0,category:text(t,'TaxCategory','ID'),reason:text(t,'TaxCategory','TaxExemptionReason')}));
    return {
      syntax:'UBL',typeCode:text(r,credit?'CreditNoteTypeCode':'InvoiceTypeCode') || (credit?'381':'380'),number:text(r,'ID'),
      date:isoDate(text(r,'IssueDate')),due:isoDate(text(r,'DueDate') || text(r,'PaymentMeans','PaymentDueDate')),currency,
      supplier:text(party,'PartyLegalEntity','RegistrationName') || text(party,'PartyName','Name'),
      supplierVatId:path(party,'PartyTaxScheme').filter(p=>text(p,'TaxScheme','ID')==='VAT').map(p=>text(p,'CompanyID')).find(Boolean) || '',
      buyer:text(r,'AccountingCustomerParty','Party','PartyLegalEntity','RegistrationName') || text(r,'AccountingCustomerParty','Party','PartyName','Name'),
      buyerReference:text(r,'BuyerReference'),orderReference:text(r,'OrderReference','ID'),
      iban:path(r,'PaymentMeans','PayeeFinancialAccount','ID').map(n=>n.textContent.trim()).find(Boolean) || '',
      net:amount(text(sum,'TaxExclusiveAmount'),'Nettobetrag'),tax:round(taxTotals.reduce((n,t)=>n+(amount(text(t,'TaxAmount'),'Umsatzsteuer') || 0),0)),
      gross:amount(text(sum,'TaxInclusiveAmount'),'Bruttobetrag'),payable:amount(text(sum,'PayableAmount'),'Zahlbetrag'),prepaid:amount(text(sum,'PrepaidAmount'),'Anzahlung') ?? 0,
      taxes,lines:path(r,credit?'CreditNoteLine':'InvoiceLine').length
    };
  }
  const CREDIT_CODES=new Set(['381','261','262','296','308','532']);
  const TYPE_NAMES={'380':'Rechnung','381':'Gutschrift / Rechnungskorrektur','384':'Korrigierte Rechnung','389':'Gutschrift (Selbstfakturierung)','326':'Teilrechnung','875':'Teilrechnung Bauleistung','876':'Teilschlussrechnung Bauleistung','877':'Schlussrechnung Bauleistung','386':'Vorauszahlungsrechnung'};
  // XML einer E-Rechnung lesen und prüfen. Parser: DOMParser (Browser) bzw. jsdom in Tests.
  function parseXml(xml,Parser=root.DOMParser) {
    if(typeof xml!=='string' || !xml.trim())throw Error('E-Rechnung: Datei ist leer.');
    if(xml.length>MAX_BYTES)throw Error('E-Rechnung: Datei ist größer als 10 MB.');
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('E-Rechnung: DTD und externe Entitäten werden nicht unterstützt.');
    if(!Parser)throw Error('E-Rechnung: XML-Leser fehlt. Bitte die Anwendung neu laden.');
    const doc=new Parser().parseFromString(xml.replace(/^\uFEFF/,''),'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw Error('E-Rechnung: XML ist fehlerhaft und kann nicht gelesen werden.');
    const name=doc.documentElement.localName;
    const raw=name==='CrossIndustryInvoice'?cii(doc):['Invoice','CreditNote'].includes(name)?ubl(doc):null;
    if(!raw)throw Error('E-Rechnung: Unbekanntes Format „'+name+'“. Unterstützt: XRechnung (UBL oder CII), ZUGFeRD/Factur-X.');
    return check(raw);
  }
  function check(r) {
    const missing=[['number','Rechnungsnummer'],['date','Rechnungsdatum'],['supplier','Rechnungssteller'],['net','Nettobetrag'],['gross','Bruttobetrag']].filter(([k])=>r[k]===null || r[k]==='' || r[k]===undefined).map(([,l])=>l);
    if(missing.length)throw Error('E-Rechnung: Pflichtangaben fehlen: '+missing.join(', ')+'.');
    if(r.currency!=='EUR')throw Error('E-Rechnung: Währung '+r.currency+' – nur EUR wird übernommen. Bitte manuell erfassen.');
    const warnings=[];
    const credit=CREDIT_CODES.has(r.typeCode);
    if(round(r.net+r.tax)!==r.gross)warnings.push('Netto + USt ergibt nicht den Bruttobetrag der Rechnung. Bitte Beleg prüfen.');
    const rates=[...new Set(r.taxes.map(t=>t.rate))];
    if(rates.length>1)warnings.push('Mehrere Steuersätze ('+rates.join(' %, ')+' %). DWP führt je Eingangsrechnung einen Satz – bitte je Steuersatz aufteilen.');
    if(r.taxes.some(t=>t.category==='AE'))warnings.push('Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG): Umsatzsteuer selbst anmelden, mit dem Steuerberater klären.');
    if(r.prepaid)warnings.push('Bereits gezahlt laut Rechnung: '+String(r.prepaid.toFixed(2)).replace('.',',')+' EUR. Zahlbetrag '+String((r.payable ?? r.gross).toFixed(2)).replace('.',',')+' EUR.');
    if(credit)warnings.push('Beleg ist eine Gutschrift bzw. Rechnungskorrektur. Nicht als Eingangsrechnung übernehmen, sondern mit dem Steuerberater klären.');
    const rate=rates.length===1?rates[0]:null;
    const gross=rate===null?null:round(r.net*(1+rate/100));
    if(rate!==null && Math.abs(gross-r.gross)>0.05)warnings.push('Bruttobetrag nach DWP-Rechnung ('+gross.toFixed(2).replace('.',',')+' EUR) weicht vom Beleg ab. Bitte prüfen.');
    else if(rate!==null && gross!==r.gross)warnings.push('Rundungsdifferenz von '+Math.abs(round(gross-r.gross)).toFixed(2).replace('.',',')+' EUR zwischen Beleg und DWP-Bruttoberechnung (Positionsrundung).');
    return {...r,typeName:TYPE_NAMES[r.typeCode] || 'Rechnungstyp '+r.typeCode,credit,rate,warnings,importable:!credit && rate!==null && r.net>0};
  }
  // ZUGFeRD/Factur-X: eingebettete XML-Datei aus dem PDF lesen. Eingebettete Dateien sind eigene Stream-Objekte
  // mit /Type /EmbeddedFile, meist FlateDecode-komprimiert.
  function latin1(bytes) {let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));return s;}
  function xmlFromPdf(bytes,inflate=root.fflate?.unzlibSync) {
    if(!(bytes instanceof Uint8Array))bytes=new Uint8Array(bytes);
    if(bytes.length>MAX_BYTES)throw Error('E-Rechnung: Datei ist größer als 10 MB.');
    const s=latin1(bytes);
    if(!s.startsWith('%PDF'))throw Error('E-Rechnung: Datei ist kein PDF.');
    const found=[];
    const streams=/(\d+)\s+(\d+)\s+obj\s*<<([\s\S]*?)>>\s*stream\r?\n/g;
    let m;
    while((m=streams.exec(s))) {
      const dict=m[3],start=m.index+m[0].length;
      const end=s.indexOf('endstream',start);if(end<0)break;
      const length=/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
      let data=bytes.subarray(start,length && start+Number(length[1])<=end?start+Number(length[1]):end);
      if(!/\/EmbeddedFile\b/.test(dict) && !/\/Subtype\s*\/(text#2Fxml|application#2Fxml)/.test(dict))continue;
      try {
        if(/\/FlateDecode/.test(dict)) {
          if(!inflate)throw Error('E-Rechnung: Entpacker fehlt. Bitte die Anwendung neu laden.');
          data=inflate(trimEol(data));
        }
        else if(/\/Filter/.test(dict))continue;
        const xml=new TextDecoder('utf-8').decode(data);
        if(/CrossIndustryInvoice|<(\w+:)?Invoice[\s>]|<(\w+:)?CreditNote[\s>]/.test(xml))found.push(xml.slice(xml.indexOf('<')));
      }catch(error){if(/Entpacker/.test(error.message))throw error;}
      streams.lastIndex=end;
    }
    if(!found.length)throw Error('E-Rechnung: Im PDF ist keine ZUGFeRD-/Factur-X- oder XRechnung-Datei eingebettet. Ein reines PDF ist keine E-Rechnung – bitte manuell erfassen.');
    return found.find(x=>/CrossIndustryInvoice/.test(x)) || found[0];
  }
  function trimEol(data) {let end=data.length;while(end>0 && (data[end-1]===0x0a || data[end-1]===0x0d))end--;return data.subarray(0,end);}
  // Datei (Bytes und Name) lesen: XML direkt, PDF über die eingebettete XML.
  function read(bytes,name='',options={}) {
    if(!(bytes instanceof Uint8Array))bytes=new Uint8Array(bytes);
    const pdf=/\.pdf$/i.test(name) || latin1(bytes.subarray(0,5))==='%PDF-';
    const xml=pdf?xmlFromPdf(bytes,options.inflate):new TextDecoder('utf-8').decode(bytes);
    const result=parseXml(xml,options.Parser);
    return {...result,container:pdf?'ZUGFeRD/Factur-X (PDF)':'XRechnung ('+result.syntax+')',fileName:String(name || '')};
  }
  // Datensatz für Modul 28. Steuersatz bei Kleinunternehmer-/steuerfreien Belegen 0.
  function incomingRecord(r) {
    if(!r.importable)throw Error(r.credit?'E-Rechnung: Gutschriften und Rechnungskorrekturen bitte manuell erfassen.':r.rate===null?'E-Rechnung: Mehrere Steuersätze – bitte je Steuersatz manuell erfassen.':'E-Rechnung: Nettobetrag muss positiv sein.');
    const eur=v=>v.toFixed(2).replace('.',',')+' EUR';
    const notes=['E-Rechnung '+r.container+(r.fileName?' · Datei '+r.fileName:''),r.typeName+' · brutto '+eur(r.gross)+(r.due?' · fällig '+r.due.split('-').reverse().join('.'):''),r.iban?'IBAN '+r.iban:'',r.supplierVatId?'USt-IdNr. Lieferant '+r.supplierVatId:'',r.orderReference?'Bestellreferenz '+r.orderReference:'',...r.warnings].filter(Boolean).join('\n');
    return {title:'E-Rechnung '+r.supplier,supplier:r.supplier,invoiceNumber:r.number,date:r.date,net:r.net,tax:r.rate,notes:notes.slice(0,2000)};
  }
  const api={read,parseXml,xmlFromPdf,incomingRecord,TYPE_NAMES};
  if(typeof module!=='undefined' && module.exports)module.exports=api;else root.DWPERechnung=api;
})(typeof window!=='undefined'?window:globalThis);
