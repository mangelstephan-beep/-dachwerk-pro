(function(root){
  'use strict';
  // Bankabgleich: Kontoauszug (CAMT.053 XML, ZIP mit CAMT-Dateien oder CSV-Export der Bank) einlesen und
  // Umsätze den offenen Ausgangsrechnungen (Modul 29) bzw. offenen Eingangsrechnungen (Modul 28) zuordnen.
  // Gebucht wird erst nach Auswahl durch den Anwender; jede Bankzeile trägt eine Kennung gegen Doppelbuchung.
  const MAX_BYTES=10*1024*1024;
  const round=v=>Math.round((Number(v)+Number.EPSILON)*100)/100;
  const clean=v=>String(v ?? '').replace(/\s+/g,' ').trim();
  const compact=v=>String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g,'');
  function fnv(text,seed) {let h=seed>>>0;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');}
  const hash=text=>fnv(text,2166136261)+fnv(text,374761393);
  function decode(bytes) {
    const utf=new TextDecoder('utf-8').decode(bytes);
    return utf.includes('\uFFFD')?new TextDecoder('windows-1252').decode(bytes):utf;
  }
  function isoDate(value) {
    const s=clean(value);let m;
    if((m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s)))return m[1]+'-'+m[2]+'-'+m[3];
    if((m=/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(s)))return (m[3].length===2?'20'+m[3]:m[3])+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
    return '';
  }
  function money(value) {
    let s=clean(value).replace(/\s|EUR|€/gi,'');
    if(!s)return NaN;
    let sign=1;
    if(/-$/.test(s)){sign=-1;s=s.slice(0,-1);}
    if(/^\+/.test(s))s=s.slice(1);
    if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
    else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
    if(!/^-?\d+(\.\d+)?$/.test(s))return NaN;
    return round(sign*Number(s));
  }
  // ---- CSV ----
  function rows(text,delimiter) {
    const out=[];let row=[],cell='',quoted=false;
    for(let i=0;i<text.length;i++) {
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;continue;}
      if(c==='"' && cell==='')quoted=true;
      else if(c===delimiter){row.push(cell);cell='';}
      else if(c==='\n' || c==='\r'){if(c==='\r' && text[i+1]==='\n')i++;row.push(cell);out.push(row);row=[];cell='';}
      else cell+=c;
    }
    if(cell!=='' || row.length){row.push(cell);out.push(row);}
    return out.map(r=>r.map(clean)).filter(r=>r.some(Boolean));
  }
  const pick=(header,tests,exclude=/$^/)=>{for(const t of tests){const i=header.findIndex(h=>t.test(h) && !exclude.test(h));if(i>=0)return i;}return -1;};
  function csv(text) {
    const sample=text.split(/\r?\n/).slice(0,40).join('\n');
    const delimiter=[';','\t',','].map(d=>[d,(sample.match(new RegExp(d==='\t'?'\\t':d,'g')) || []).length]).sort((a,b)=>b[1]-a[1])[0][0];
    const table=rows(text,delimiter);
    const headerIndex=table.slice(0,40).findIndex(r=>{const h=r.map(x=>x.toLowerCase());return h.some(x=>/^(buchungstag|buchungsdatum|buchung|datum|wertstellung|valutadatum|valuta)$/.test(x)) && h.some(x=>/^(betrag|umsatz)/.test(x));});
    if(headerIndex<0)throw Error('Kontoauszug: Kopfzeile mit „Buchungstag“ und „Betrag“ nicht gefunden. Bitte den CSV-Export (z. B. „CSV-CAMT“) der Bank verwenden.');
    const header=table[headerIndex].map(h=>h.toLowerCase());
    const col={
      date:pick(header,[/^(buchungstag|buchungsdatum|buchung|datum)$/,/^(wertstellung|valutadatum|valuta)$/]),
      amount:pick(header,[/^betrag( \((€|eur)\))?$/,/^umsatz( in eur)?$/,/^betrag/],/saldo/),
      sign:pick(header,[/^(soll\/haben|s\/h|soll-haben|soll \/ haben)$/]),
      purpose:pick(header,[/verwendungszweck/,/^beschreibung$/,/^buchungstext$/]),
      text:pick(header,[/^buchungstext$/,/^umsatzart$/,/^vorgang$/]),
      name:pick(header,[/beg(ü|ue)nstigter|zahlungspflichtiger/,/zahlungsbeteiligter/,/auftraggeber|empf(ä|ae)nger/,/^(name|gegenpartei|partner)$/],/auftragskonto|iban|konto/),
      iban:pick(header,[/^(kontonummer\/iban|iban zahlungsbeteiligter|iban gegenkonto)$/,/^iban$/],/auftragskonto/),
      account:pick(header,[/^(auftragskonto|iban auftragskonto)$/])
    };
    if(col.date<0 || col.amount<0)throw Error('Kontoauszug: Spalten für Datum und Betrag fehlen.');
    const lines=[];let skipped=0;
    for(const r of table.slice(headerIndex+1)) {
      const date=isoDate(r[col.date]);let amount=money(r[col.amount]);
      if(!date || !Number.isFinite(amount)){skipped++;continue;}
      if(col.sign>=0 && /^s/i.test(r[col.sign] || '') && amount>0)amount=-amount;
      const purpose=col.purpose>=0?r[col.purpose]:'',text=col.text>=0 && col.text!==col.purpose?r[col.text]:'';
      lines.push({date,amount,name:col.name>=0?r[col.name]:'',iban:col.iban>=0?compact(r[col.iban]):'',purpose:[purpose,text && !purpose.includes(text)?'('+text+')':''].filter(Boolean).join(' '),bankRef:''});
    }
    return {format:'CSV',account:col.account>=0?compact(table[headerIndex+1]?.[col.account]):'',lines,skipped};
  }
  // ---- CAMT.053 (ISO 20022) ----
  const kids=(n,name)=>Array.from(n?.children || []).filter(c=>c.localName===name);
  function find(n,...names){let list=[n];for(const name of names)list=list.flatMap(x=>kids(x,name));return list;}
  const txt=(n,...names)=>clean(find(n,...names)[0]?.textContent);
  function camt(xml,Parser) {
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Kontoauszug: DTD und externe Entitäten werden nicht unterstützt.');
    const doc=new Parser().parseFromString(xml.replace(/^\uFEFF/,''),'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw Error('Kontoauszug: XML ist fehlerhaft.');
    const statements=find(doc.documentElement,'BkToCstmrStmt','Stmt').concat(find(doc.documentElement,'BkToCstmrAcctRpt','Rpt'));
    if(!statements.length)throw Error('Kontoauszug: Keine CAMT.053/052-Umsätze gefunden.');
    const lines=[];let skipped=0,account='';
    for(const st of statements) {
      account=account || compact(txt(st,'Acct','Id','IBAN'));
      for(const e of kids(st,'Ntry')) {
        const status=txt(e,'Sts','Cd') || txt(e,'Sts');
        if(status && status!=='BOOK'){skipped++;continue;}
        const debit=txt(e,'CdtDbtInd')==='DBIT',date=isoDate(txt(e,'BookgDt','Dt') || txt(e,'BookgDt','DtTm') || txt(e,'ValDt','Dt'));
        const details=find(e,'NtryDtls','TxDtls'),ref=txt(e,'AcctSvcrRef') || txt(e,'NtryRef');
        const parts=details.length?details:[null];
        parts.forEach((d,i)=>{
          const raw=d && (txt(d,'Amt') || txt(d,'AmtDtls','TxAmt','Amt'));
          const value=money(parts.length>1 && raw?raw:txt(e,'Amt'));
          if(!date || !Number.isFinite(value)){skipped++;return;}
          const party=debit?'Cdtr':'Dbtr';
          const name=d?(txt(d,'RltdPties',party,'Nm') || txt(d,'RltdPties',party,'Pty','Nm') || txt(d,'RltdPties','Ultmt'+party,'Nm')):'';
          const purpose=d?find(d,'RmtInf','Ustrd').map(n=>clean(n.textContent)).join(' ') || txt(d,'RmtInf','Strd','CdtrRefInf','Ref'):'';
          lines.push({date,amount:debit?-value:value,name,iban:d?compact(txt(d,'RltdPties',party+'Acct','Id','IBAN')):'',purpose:purpose || txt(e,'AddtlNtryInf'),bankRef:ref?ref+(parts.length>1?'#'+(i+1):''):''});
        });
      }
    }
    return {format:'CAMT',account,lines,skipped};
  }
  // Datei lesen: XML (CAMT), ZIP mit CAMT-Dateien oder CSV.
  function read(bytes,name='',options={}) {
    if(!(bytes instanceof Uint8Array))bytes=new Uint8Array(bytes);
    if(!bytes.length)throw Error('Kontoauszug: Datei ist leer.');
    if(bytes.length>MAX_BYTES)throw Error('Kontoauszug: Datei ist größer als 10 MB.');
    const Parser=options.Parser || root.DOMParser,unzip=options.unzip || root.fflate?.unzipSync;
    let result;
    if(bytes[0]===0x50 && bytes[1]===0x4b) {
      if(!unzip)throw Error('Kontoauszug: Entpacker fehlt. Bitte die Anwendung neu laden.');
      const files=Object.entries(unzip(bytes)).filter(([n])=>/\.xml$/i.test(n)).sort(([a],[b])=>a.localeCompare(b));
      if(!files.length)throw Error('Kontoauszug: Im ZIP ist keine CAMT-XML-Datei.');
      const parts=files.map(([,b])=>camt(decode(b),Parser));
      result={format:'CAMT (ZIP, '+files.length+' Dateien)',account:parts.find(p=>p.account)?.account || '',lines:parts.flatMap(p=>p.lines),skipped:parts.reduce((n,p)=>n+p.skipped,0)};
    } else {
      const text=decode(bytes);
      result=/^\s*(<\?xml|<Document)/.test(text)?camt(text,Parser):csv(text);
    }
    if(!result.lines.length)throw Error('Kontoauszug: Keine gebuchten Umsätze gefunden.');
    // Kennung je Umsatz: Bankreferenz, sonst Inhalt; gleiche Zeilen in derselben Datei werden durchgezählt.
    const seen=new Map();
    result.lines=result.lines.map(l=>{
      const base=l.bankRef?'R|'+result.account+'|'+l.bankRef:'C|'+[l.date,l.amount.toFixed(2),compact(l.name),compact(l.purpose)].join('|');
      const n=(seen.get(base) || 0)+1;seen.set(base,n);
      return {...l,ref:'BA-'+hash(base+'|'+n).slice(0,12).toUpperCase()};
    });
    return {...result,fileName:String(name || '')};
  }
  // ---- Zuordnung ----
  // Rechnungsnummer DWP-R-JJJJMM-NNNN/Version: im Verwendungszweck reicht „R-JJJJMM-NNNN“ bzw. „JJJJMMNNNN“ (ohne Version).
  function invoiceKeys(number) {
    const m=/R-?(\d{6})-?(\d{4})/i.exec(String(number || ''));
    return m?[m[1]+m[2]]:[compact(String(number || '').split('/')[0])].filter(k=>k.length>=5);
  }
  const mentions=(purpose,keys)=>{const p=compact(purpose);return keys.some(k=>p.includes(k));};
  // openItems: aus Store.openItems(), payables: aus Store.openPayables(), booked: bereits verbuchte Kennungen.
  function match(statement,{openItems=[],payables=[],booked=new Set()}={}) {
    const remaining=new Map([...openItems.map(i=>['in:'+i.invoiceId,i.open]),...payables.map(p=>['out:'+p.id,p.open])]);
    return statement.lines.map(line=>{
      const base={...line,kind:line.amount>=0?'in':'out',value:Math.abs(line.amount),target:null,targetLabel:'',reason:'',confidence:'',bookable:false,checked:false};
      if(booked.has(line.ref))return {...base,reason:'Bereits gebucht'};
      if(!line.amount)return {...base,reason:'Betrag 0'};
      const incoming=line.amount>0;
      const candidates=incoming
        ?openItems.filter(i=>i.open>0).map(i=>({key:'in:'+i.invoiceId,id:i.invoiceId,projectId:i.projectId,label:i.number+' · '+i.customer,keys:invoiceKeys(i.number),name:i.customer}))
        :payables.map(p=>({key:'out:'+p.id,id:p.id,projectId:p.projectId,label:p.supplier+' · '+p.number,keys:[compact(p.number)].filter(k=>k.length>=4),name:p.supplier}));
      const byNumber=candidates.filter(c=>mentions(line.purpose,c.keys));
      let target=null,confidence='';
      if(byNumber.length===1){target=byNumber[0];confidence='Belegnummer im Verwendungszweck';}
      else if(byNumber.length>1)return {...base,reason:'Mehrere Belegnummern im Verwendungszweck – bitte manuell buchen'};
      else {
        const byAmount=candidates.filter(c=>remaining.get(c.key)===base.value);
        if(byAmount.length===1){target=byAmount[0];confidence='Nur Betrag passt – Zahler prüfen';}
        else return {...base,reason:byAmount.length>1?'Betrag passt zu mehreren offenen Belegen':incoming?'Keine offene Ausgangsrechnung erkannt':'Keine offene Eingangsrechnung erkannt'};
      }
      const open=remaining.get(target.key);
      const result={...base,target:target.id,projectId:target.projectId,targetLabel:target.label,confidence,open};
      if(!(open>0))return {...result,reason:'Beleg ist bereits ausgeglichen'};
      if(base.value>open+0.004)return {...result,reason:'Betrag höher als offen ('+open.toFixed(2).replace('.',',')+' EUR) – bitte manuell prüfen'};
      remaining.set(target.key,round(open-base.value));
      return {...result,bookable:true,checked:confidence.startsWith('Belegnummer'),reason:base.value<open?'Teilzahlung':'Ausgleich'};
    });
  }
  // Buchungsauftrag je ausgewählter Zeile: [Methode, Argumente] für Store (save bzw. payIncoming).
  function command(m,owner) {
    if(!m.bookable)throw Error('Umsatz kann nicht automatisch gebucht werden.');
    const notes=('Bankabgleich '+m.ref+' · '+[m.name,m.purpose].filter(Boolean).join(' · ')).slice(0,500);
    if(m.kind==='in')return ['save',['payments',{title:'Zahlungseingang '+(m.name || m.targetLabel).slice(0,80),invoiceId:m.target,direction:'Zahlungseingang',date:m.date,amount:m.value,account:'',notes},{status:'Freigegeben',owner}]];
    return ['payIncoming',[m.target,{kind:'Zahlungsausgang',date:m.date,amount:m.value,account:'',notes,owner}]];
  }
  // Bereits verbuchte Kennungen aus Zahlungen (Modul 29) und Zahlungsausgängen (Modul 28).
  function bookedRefs(records) {
    const refs=new Set(),grab=t=>{for(const m of String(t || '').matchAll(/Bankabgleich (BA-[0-9A-F]{12})/g))refs.add(m[1]);};
    for(const r of records || []){if(r.module==='payments')grab(r.data?.notes);for(const p of r.payouts || [])grab(p.notes);}
    return refs;
  }
  const api={read,match,command,bookedRefs,money,isoDate};
  if(typeof module!=='undefined' && module.exports)module.exports=api;else root.DWPBankImport=api;
})(typeof window!=='undefined'?window:globalThis);
