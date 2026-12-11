(function(root){
  'use strict';
  // GAEB 90 (Satzformat mit 80 Zeichen je Satz), Austauschphasen D81–D86 (ohne D85 Nebenangebot).
  // Gleiche Regeln wie beim GAEB-XML-Import: Preise aus D82/D84/D86 nur als ungeprüfter Zielpreis,
  // Sonderpositionen, fehlende Mengen und Hinweistexte als gesperrte Prüfvorgänge, kein Teilimport.
  const PHASES={'81':'Leistungsbeschreibung','82':'Kostenanschlag','83':'Angebotsaufforderung','84':'Angebotsabgabe','86':'Auftragserteilung'};
  const PRICED=new Set(['82','84','86']);
  // Codepage 850 (DOS Westeuropa), obere Hälfte 0x80–0xFF. Deutsche Umlaute liegen wie in CP437.
  const CP850='ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';
  const REVERSE=new Map(Array.from(CP850,(c,i)=>[c,0x80+i]));
  const DOS_TYPICAL=[0x81,0x84,0x8E,0x94,0x99,0x9A,0xE1,0xFD],WIN_TYPICAL=[0xC4,0xD6,0xDC,0xDF,0xE4,0xF6,0xFC,0xB2];
  function decode(input) {
    const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
    if(bytes.length>1_000_000)throw Error('GAEB 90: Bitte eine Datei bis 1 MB wählen.');
    const body=bytes[0]===0xEF && bytes[1]===0xBB && bytes[2]===0xBF?bytes.subarray(3):bytes;
    if(!body.some(b=>b>=0x80))return {text:Array.from(body,b=>String.fromCharCode(b)).join(''),encoding:'ASCII'};
    if(typeof TextDecoder!=='undefined')try{return {text:new TextDecoder('utf-8',{fatal:true}).decode(body),encoding:'UTF-8'};}catch{}
    const count=list=>body.reduce((n,b)=>n+(list.includes(b)?1:0),0);
    if(count(WIN_TYPICAL)>count(DOS_TYPICAL) && typeof TextDecoder!=='undefined')return {text:new TextDecoder('windows-1252').decode(body),encoding:'Windows-1252'};
    let text='';for(const b of body)text+=b<0x80?String.fromCharCode(b):CP850[b-0x80];
    return {text,encoding:'CP850 (DOS)'};
  }
  // Für den Download der gespeicherten Textquelle wieder im DOS-Zeichensatz, damit AVA-Programme Umlaute richtig lesen.
  function encode(text) {
    const lines=String(text || '').split(/\r\n|\n|\r/);while(lines.length && lines.at(-1)==='')lines.pop();
    const out=[];
    for(const ch of lines.join('\r\n')+'\r\n'){const c=ch.charCodeAt(0);out.push(c<0x80?c:REVERSE.get(ch) ?? 0x3F);}
    return Uint8Array.from(out);
  }
  const collapse=s=>s.replace(/\s+/g,' ').trim();
  const unitOf=u=>u.replace(/^m2$/,'m²').replace(/^m3$/,'m³').replace(/^St[üu]c?k?$/i,'Stk').replace(/^Stck$/i,'Stk');
  function longText(lines) {
    // Volle Zeilen (70 Zeichen ohne Leerzeichen am Ende) sind mitten im Wort umbrochen und werden direkt verbunden.
    let out='';
    lines.forEach((line,i)=>{
      const full=line.length>=70 && line[69]!==' ';
      out+=line.trimEnd().replace(/^ {1,3}/,'');
      if(i<lines.length-1)out+=full?'':'\n';
    });
    return out.split('\n').map(l=>l.replace(/[\t ]+/g,' ').trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  }
  function maskOf(raw) {
    // Maske in Spalte 63–71, danach die Versionskennung „90“ (bei kurzen Masken teils direkt angehängt).
    const m=/^([1-5]*)(P{1,6})(0?)\s*(?:90)?\s*$/.exec(raw.trim());
    const mask=m?m[1]+m[2]+m[3]:raw.trim();
    if(!m)throw Error(`GAEB 90: OZ-Maske „${mask || 'leer'}“ wird nicht unterstützt.`);
    const levels=[];for(const ch of m[1]){if(levels.length && levels.at(-1).id===ch)levels.at(-1).len++;else{if(levels.length && Number(ch)!==Number(levels.at(-1).id)+1)throw Error(`GAEB 90: OZ-Maske „${mask}“ ist nicht fortlaufend.`);levels.push({id:ch,len:1});}}
    if(levels.length && levels[0].id!=='1')throw Error(`GAEB 90: OZ-Maske „${mask}“ beginnt nicht mit Stufe 1.`);
    if(levels.length>5)throw Error('GAEB 90: Höchstens fünf Gliederungsebenen unterstützt.');
    return {mask,levels:levels.map(l=>l.len),pos:m[2].length,index:m[3]?1:0,width:mask.length};
  }
  function parse(text,review=false,options={}) {
    if(typeof text!=='string' || !text.trim() || text.length>1_000_000)throw Error('GAEB 90: Bitte eine Datei bis 1 MB wählen.');
    if(text.includes('�'))throw Error('GAEB 90: Zeichencodierung fehlerhaft. Bitte die Originaldatei erneut wählen.');
    if(/^\s*</.test(text))throw Error('GAEB 90: Die Datei enthält XML. Bitte als „GAEB XML“ importieren.');
    const lines=text.replace(/^﻿/,'').split(/\r\n|\n|\r/).map(l=>l.replace(/[\x1A\s]+$/,'')).filter(Boolean);
    if(lines.some(l=>l.length>80))throw Error('GAEB 90: Ein Satz ist länger als 80 Zeichen. Die Datei ist kein GAEB-90-Satzformat.');
    if(lines.some(l=>/[\x00-\x08\x0B-\x1F]/.test(l)))throw Error('GAEB 90: Steuerzeichen in der Datei. Die Datei ist kein GAEB-90-Satzformat.');
    const records=lines.map(l=>l.padEnd(80,' '));
    // Satzzähler (Spalte 75–80) muss lückenlos sein, wenn er vorhanden ist.
    const counters=records.map(r=>/^\d{6}$/.test(r.slice(74,80))?Number(r.slice(74,80)):null);
    if(counters.some(c=>c!==null)) {
      if(counters.some(c=>c===null))throw Error('GAEB 90: Satzzähler fehlt in einzelnen Sätzen. Datei vermutlich beschädigt.');
      for(let i=1;i<counters.length;i++)if(counters[i]!==counters[i-1]+1)throw Error(`GAEB 90: Satzzähler springt nach Satz ${counters[i-1]}. Datei unvollständig oder beschädigt.`);
    }
    let i=0;const header=[];
    while(i<records.length && records[i][0]==='T'){header.push(records[i].slice(2,74).trim());i++;}
    const head=records[i];
    if(!head || head.slice(0,2)!=='00')throw Error('GAEB 90: Kopfsatz 00 fehlt. Die Datei ist kein GAEB-90-Leistungsverzeichnis.');
    const phase=head.slice(10,12);
    if(phase==='85')throw Error('GAEB 90: Nebenangebote (D85) werden nicht automatisch übernommen. Bitte gesondert prüfen.');
    if(!PHASES[phase])throw Error(`GAEB 90: Austauschphase „${head.slice(10,12).trim() || 'leer'}“ wird nicht unterstützt (D81, D82, D83, D84, D86).`);
    const fileExt=/\.d(8\d)$/i.exec(String(options.fileName || ''));
    if(fileExt && fileExt[1]!==phase)throw Error(`GAEB 90: Austauschphase stimmt nicht überein (Datei D${fileExt[1]}, Kopfsatz D${phase}).`);
    const mask=maskOf(head.slice(62,74));
    const priced=PRICED.has(phase),meta={project:'',lv:'',client:'',currency:''};
    const rows=[],findings=[],numbers=new Set(),stack=[];
    let current=null,ended=false;
    const groupPath=()=>stack.map(t=>`${t.label} ${t.title}`.trim()).join(' / ');
    const levelParts=oz=>{const parts=[];let at=0;for(const len of mask.levels){const p=oz.slice(at,at+len);at+=len;parts.push(p);}return {parts,rest:oz.slice(at)};};
    function suggestionFor(reasons) {
      if(reasons.includes('Menge fehlt'))return 'Position ohne Menge (z. B. D81 Leistungsbeschreibung): Menge durch Aufmaß oder Mengenermittlung bestimmen und Rechenweg dokumentieren. Keine Menge automatisch einsetzen.';
      if(reasons.some(r=>/Bedarfsposition/.test(r)))return 'Bedarfsposition prüfen: ohne Gesamtbetrag als Bedarfsposition; mit Gesamtbetrag nur nach ausdrücklich dokumentierter Einbeziehung in die Hauptsumme wandeln.';
      if(reasons.some(r=>/Grundposition|Wahlposition/.test(r)))return 'Grund-/Alternativposition zuordnen und Auftraggeberauswahl dokumentieren. Nur die gewählte Variante als Hauptleistung wandeln; andere Varianten separat erhalten.';
      if(reasons.some(r=>/Hinweistext/.test(r)))return 'Als Vertrags-/Ausführungshinweis übernehmen und betroffene Positionen zuordnen. Keine zusätzliche abrechenbare Menge ansetzen.';
      if(reasons.some(r=>/Preisangabe/.test(r)))return 'Preisangaben einer Angebotsaufforderung werden nicht übernommen. Position nach eigener Kalkulation prüfen und ohne fremden Preis wandeln.';
      if(reasons.some(r=>/Gesamtbetrag|Einheitspreis|Währung/.test(r)))return 'Menge, Einheitspreis und Gesamtbetrag am Original prüfen; erst nach geklärter Abweichung als Position mit Zielpreis wandeln.';
      return 'Leistungsart, Mengenbasis und Abrechnungsbezug anhand der Originalposition klären; anschließend eine eigene LV-Position mit dokumentierter Wandlung erfassen.';
    }
    function preserve(entry,reasons) {
      const msg=[...new Set(reasons)];
      if(!review)throw Error(`GAEB 90: ${entry.number?'Position '+entry.number+': ':''}${msg.join(', ')} – benötigt eine gesonderte Prüfung. Es werden keine Positionen übernommen.`);
      findings.push({number:entry.number || '',type:entry.type,groupPath:entry.groupPath,text:entry.fullText,reason:msg.join(', '),suggestion:suggestionFor(msg),
        candidate:{number:entry.number || '',text:entry.text || entry.fullText,qty:entry.qty ?? '',unit:entry.unit || '',groupPath:entry.groupPath,kind:msg.some(r=>/Bedarfsposition/.test(r))?'Bedarfsposition':'Hauptleistung'}});
      if(rows.length+findings.length>5000)throw Error('GAEB 90: Höchstens 5000 Positionen und Prüfvorgänge unterstützt.');
    }
    function finish() {
      if(!current)return;
      const c=current;current=null;
      if(c.type==='Hinweistext') {
        const note=longText(c.long);
        if(!note)return;
        preserve({number:stack.length?stack.at(-1).number:'LV',type:'Hinweistext (Satz 20)',groupPath:c.groupPath,fullText:note,text:note},['Hinweistext']);
        return;
      }
      const short=collapse(c.short.join('')),long=longText(c.long);
      const performance=long && short && long!==short?(long.startsWith(short)?long:short+'\n'+long):long || short;
      const reasons=[...c.reasons];
      if(!performance)reasons.push('Leistungstext fehlt');
      const entry={number:c.number,type:'Position',groupPath:c.groupPath,fullText:performance || c.number,text:performance,qty:c.qty,unit:c.unit};
      if(c.qty==='')reasons.push('Menge fehlt');
      if(!c.unit)reasons.push('Einheit fehlt');
      const row={number:c.number,text:performance,qty:c.qty,unit:c.unit,groupPath:c.groupPath,kind:'Hauptleistung'};
      if(c.price) {
        if(!priced)reasons.push(`Preisangabe in D${phase} (${PHASES[phase]})`);
        else if(meta.currency && meta.currency!=='EUR')reasons.push(`Währung ${meta.currency} statt EUR`);
        else if(c.qty!=='' && Math.abs(Math.round(c.qty*c.price.ep*100)/100-c.price.gp)>0.011)reasons.push(`Gesamtbetrag ${c.price.gp.toFixed(2)} passt nicht zu Menge × Einheitspreis`);
        else {row.targetEp=c.price.ep;row.useTargetPrice=true;}
      }
      if(reasons.length)return preserve(entry,reasons);
      rows.push(row);
      if(rows.length>5000)throw Error('GAEB 90: Höchstens 5000 Positionen unterstützt.');
    }
    for(i=i+1;i<records.length;i++) {
      const r=records[i],type=r.slice(0,2),content=r.slice(2,72);
      if(ended)throw Error('GAEB 90: Sätze nach dem Ende-Satz 99. Datei bitte prüfen.');
      if(type[0]==='T')throw Error('GAEB 90: Dateikopf-Text (T-Satz) innerhalb des LV.');
      switch(type) {
        case '01':meta.project=content.trim();break;
        case '02':meta.lv=content.trim();break;
        case '03':meta.client=content.trim();break;
        case '04':case '05':case '06':case '07':case '09':break;
        case '08':meta.currency=content.slice(0,3).trim().toUpperCase();break;
        case '11': {
          finish();
          const oz=r.slice(2,11).trim();
          let at=0,level=-1;for(let k=0;k<mask.levels.length;k++){at+=mask.levels[k];if(oz.length===at){level=k;break;}}
          if(level<0 || !/^[0-9A-Za-z ]+$/.test(oz))throw Error(`GAEB 90: Titel-OZ „${oz}“ passt nicht zur OZ-Maske ${mask.mask}.`);
          if(level>stack.length)throw Error(`GAEB 90: Titel ${oz} ohne übergeordneten Titel.`);
          if(level<stack.length)throw Error(`GAEB 90: Titel ${stack.at(-1).oz} ist nicht abgeschlossen (Satz 31 fehlt).`);
          const {parts}=levelParts(oz);
          if(stack.some((t,k)=>t.part!==parts[k]))throw Error(`GAEB 90: Titel ${oz} passt nicht zur Gliederung.`);
          const art=r[13]===' '?r[11]:r[13];
          stack.push({oz,part:parts[level],number:parts.slice(0,level+1).join('.'),label:parts[level],title:'',flag:art});
          break;
        }
        case '12': {
          if(!stack.length || current)throw Error('GAEB 90: Titeltext (Satz 12) ohne Titel.');
          const t=stack.at(-1);t.title=collapse(t.title+' '+content);
          if(t.title.length>119)t.title=t.title.slice(0,119);
          if(t.title.includes('/'))t.title=t.title.replaceAll('/','∕');
          break;
        }
        case '31': {
          finish();
          const oz=r.slice(2,11).trim();
          if(!stack.length || stack.at(-1).oz!==oz)throw Error(`GAEB 90: Titelende ${oz || '(leer)'} passt nicht zum offenen Titel.`);
          stack.pop();break;
        }
        case '20': {
          finish();
          current={type:'Hinweistext',long:[],groupPath:groupPath()};
          if(content.trim())current.long.push(content);
          break;
        }
        case '21': {
          finish();
          // Das OZ-Feld ist immer 9 Zeichen breit (Spalte 3–11), die Maske belegt davon die ersten Stellen.
          const field=r.slice(2,11),oz=field.slice(0,mask.width);
          if(field.slice(mask.width).trim())throw Error(`GAEB 90: Positionsnummer „${field.trim()}“ ist länger als die OZ-Maske ${mask.mask}.`);
          const {parts,rest}=levelParts(oz);
          const pos=rest.slice(0,mask.pos),index=mask.index?rest.slice(mask.pos,mask.pos+1).trim():'';
          if(!/^\d+$/.test(pos))throw Error(`GAEB 90: Positionsnummer „${oz.trim()}“ passt nicht zur OZ-Maske ${mask.mask}.`);
          const used=parts.filter(p=>p.trim());
          if(used.length!==stack.length || stack.some((t,k)=>t.part!==parts[k]))throw Error(`GAEB 90: Position ${oz.trim()} steht nicht unter dem passenden Titel.`);
          const number=[...used,pos].join('.')+index;
          if(numbers.has(number))throw Error(`GAEB 90: Positionsnummer ${number} doppelt.`);
          numbers.add(number);
          const reasons=[];
          const [art1,art2,art3]=[r[11],r[12],r[13]];
          if(art1==='G')reasons.push('Grundposition');else if(art1==='A')reasons.push('Wahlposition (Alternative)');else if(art1!=='N' && art1!==' ')reasons.push(`Positionsart ${art1}`);
          if(art2==='E')reasons.push('Bedarfsposition');else if(art2!=='N' && art2!==' ')reasons.push(`Positionskennzeichen ${art2}`);
          if(art3!=='N' && art3!==' ')reasons.push(`Positionskennzeichen ${art3}`);
          if(index)reasons.push(`Positionsindex ${index}`);
          if(r.slice(17,23).trim())reasons.push('Bezugsangabe in Satz 21');
          const qtyRaw=r.slice(23,34),unit=unitOf(r.slice(34,38).trim());
          let qty='';
          if(qtyRaw.trim()){
            if(!/^\d{11}$/.test(qtyRaw.replace(/ /g,'0')))reasons.push(`Menge „${qtyRaw.trim()}“ ungültig`);
            else qty=Number(qtyRaw.replace(/ /g,'0'))/1000;
          }
          current={type:'Position',number,oz:field,short:[],long:[],qty,unit,reasons,groupPath:groupPath(),price:null};
          break;
        }
        case '23': {
          if(!current || current.type!=='Position' || r.slice(2,11)!==current.oz)throw Error('GAEB 90: Preissatz 23 ohne passende Position.');
          const m=/^\s*([-+]?\d{1,11})\s+([-+]?\d{1,13})\s*$/.exec(r.slice(11,72));
          if(!m){current.reasons.push('Einheitspreis/Gesamtbetrag ungültig');break;}
          const ep=Number(m[1])/100,gp=Number(m[2])/100;
          if(ep<0 || gp<0)current.reasons.push('Negativer Einheitspreis oder Gesamtbetrag');
          else if(ep || gp)current.price={ep,gp};
          break;
        }
        case '25':
          if(!current || current.type!=='Position')throw Error('GAEB 90: Kurztext (Satz 25) ohne Position.');
          current.short.push(content.padEnd(70,' '));break;
        case '26':
          if(!current)throw Error('GAEB 90: Langtext (Satz 26) ohne Position oder Hinweis.');
          current.long.push(content.padEnd(70,' '));break;
        case '99':finish();ended=true;break;
        default:
          if(!review)throw Error(`GAEB 90: Satzart ${type} ist noch nicht unterstützt. Es werden keine Positionen übernommen.`);
          if(current && current.type==='Position'){current.reasons.push(`Satzart ${type}`);current.long.push(content.padEnd(70,' '));}
          else preserve({number:stack.length?stack.at(-1).number:'LV',type:`Satzart ${type}`,groupPath:groupPath(),fullText:content.trim(),text:content.trim()},[`Satzart ${type}`]);
      }
    }
    if(!ended)throw Error('GAEB 90: Ende-Satz 99 fehlt. Die Datei ist unvollständig.');
    if(stack.length)throw Error(`GAEB 90: Titel ${stack.at(-1).oz} ist nicht abgeschlossen (Satz 31 fehlt).`);
    if(!rows.length && !findings.length)throw Error('GAEB 90: Keine Leistungspositionen gefunden.');
    if(review)return {rows,findings,phase:'D'+phase,phaseName:PHASES[phase],version:'GAEB 90',priced:rows.filter(r=>r.useTargetPrice).length,meta:{...meta,header:header.filter(Boolean).join(' ')}};
    return rows;
  }
  function extension(text){const m=/^(?:T.*\r?\n)*00.{8}(8[1-6])/m.exec(String(text || ''));return m?'d'+m[1]:'d83';}
  const api={parse,report:(text,options)=>parse(text,true,options),decode,encode,extension,phases:PHASES};
  if(typeof module!=='undefined' && module.exports)module.exports=api;else root.DWPGaeb90Import=api;
})(typeof window!=='undefined'?window:globalThis);
