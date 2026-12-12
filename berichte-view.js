/* DachWerk Pro – Berichte aus den automatischen Prüfläufen in den Modulen anzeigen.
   Monatscheck Regelwerk & Preise → Modul 33 Technik und Wissensregister
   Freitagsübersicht und Mandatsmonitor → Modul 34 Ausschreibungsmonitor
   Daten kommen angemeldet von /api/berichte; der Mandatsmonitor nur für den Administrator. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DWPBerichteView = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const TITEL = {monatscheck: 'Monatscheck Regelwerk & Preise', freitag: 'Freitagsübersicht – Ausschreibungen und Fachwissen', mandat: 'Mandatsmonitor – externe Bauleitung und QS Dach'};
  const HINWEIS = {
    monatscheck: 'Monatlicher automatischer Lauf am 1. des Monats: neue Regelwerksänderungen, Stand des Normenregisters und Materialpreise. Übernahme ins Register oder in Preise erst nach eigener Prüfung.',
    freitag: 'Wöchentlicher automatischer Lauf freitags: neue Ausschreibungen bis 250 km um Bremen-Lesum (Priorität A/B/C) und neue Flachdach-Fachbeiträge. Interessante Vergaben unten als Vorgang erfassen.',
    mandat: 'Automatischer Lauf montags und donnerstags: freiberufliche Mandate für externe Bauleitung und QS Dach/Abdichtung, sortiert nach Entfernung ab 28719 Bremen. Nur für den Administrator sichtbar.'
  };
  const dateDe = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('.') : String(iso || '');

  // ---- Markdown → sicheres HTML (Überschriften, Listen, Aufgaben, Tabellen, Fett/Kursiv, Code, Links) ----
  const LINK = /\[((?:[^\][]|\[[^\]]*\])+)\]\((https?:\/\/[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)/g;
  function emphasis(text) {
    return esc(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
  }
  function inline(text) {
    let out = '', last = 0;
    for (const m of String(text).matchAll(LINK)) {
      out += emphasis(text.slice(last, m.index));
      out += `<a href="${esc(m[2])}" target="_blank" rel="noopener noreferrer">${emphasis(m[1])}</a>`;
      last = m.index + m[0].length;
    }
    return out + emphasis(text.slice(last));
  }
  function cells(line) {
    const parts = [];let cur = '';
    const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    for (let i = 0; i < body.length; i++) {
      if (body[i] === '\\' && body[i + 1] === '|') {cur += '|';i++;}
      else if (body[i] === '|') {parts.push(cur.trim());cur = '';}
      else cur += body[i];
    }
    parts.push(cur.trim());
    return parts;
  }
  function list(lines) {
    // lines: [{indent, ordered, text}] → verschachtelte Liste
    let html = '', stack = [];
    const open = (ordered, indent) => {stack.push({ordered, indent});html += ordered ? '<ol>' : '<ul>';};
    const close = () => {const s = stack.pop();html += '</li>' + (s.ordered ? '</ol>' : '</ul>');};
    for (const l of lines) {
      if (!stack.length) open(l.ordered, l.indent);
      else if (l.indent > stack[stack.length - 1].indent) open(l.ordered, l.indent);
      else {
        while (stack.length > 1 && l.indent < stack[stack.length - 1].indent) close();
        html += '</li>';
      }
      const task = /^\[([ xX])\]\s+(.*)$/.exec(l.text);
      html += task ? `<li class="dwp-bericht-task"><input type="checkbox" disabled ${task[1] === ' ' ? '' : 'checked'} aria-hidden="true"> ${inline(task[2])}` : `<li>${inline(l.text)}`;
    }
    while (stack.length) close();
    return html.replace(/^<\/li>/, '');
  }
  function markdown(source, {skipTitle = true} = {}) {
    const lines = String(source || '').replace(/\r\n/g, '\n').split('\n');
    let html = '', i = 0, titleSkipped = !skipTitle;
    while (i < lines.length) {
      const line = lines[i], trimmed = line.trim();
      if (!trimmed) {i++;continue;}
      const h = /^(#{1,6})\s+(.*)$/.exec(trimmed);
      if (h) {
        if (!titleSkipped && h[1].length === 1) {
          titleSkipped = true;i++;
          if (lines[i] !== undefined && !lines[i].trim()) i++;
          if (lines[i] && lines[i].length < 90 && lines[i].includes('·')) i++; // Datum · Autor
          continue;
        }
        const level = Math.min(6, h[1].length + 2);
        html += `<h${level}>${inline(h[2])}</h${level}>`;i++;continue;
      }
      if (/^(-{3,}|\*{3,})$/.test(trimmed)) {html += '<hr>';i++;continue;}
      if (trimmed.startsWith('|')) {
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++]);
        const sep = rows.length > 1 && /^\|?\s*:?-{2,}/.test(rows[1].trim());
        const head = sep ? cells(rows[0]) : null, body = (sep ? rows.slice(2) : rows).map(cells);
        html += `<div class="data-table-wrap"><table class="data-table dwp-bericht-table">${head ? `<thead><tr>${head.map(c => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        continue;
      }
      const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
      if (item.test(line)) {
        const items = [];
        while (i < lines.length && (item.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
          const m = item.exec(lines[i]);
          if (m) items.push({indent: m[1].replace(/\t/g, '    ').length, ordered: /\d/.test(m[2]), text: m[3]});
          else items[items.length - 1].text += ' ' + lines[i].trim();
          i++;
        }
        html += list(items);continue;
      }
      if (trimmed.startsWith('>')) {
        const quote = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) quote.push(lines[i++].trim().replace(/^>\s?/, ''));
        html += `<blockquote>${inline(quote.join(' '))}</blockquote>`;continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\||(\s*)([-*+]|\d+[.)])\s|>|-{3,}$)/.test(lines[i].trim())) para.push(lines[i++].trim());
      if (!para.length) {html += `<p>${inline(trimmed)}</p>`;i++;continue;}
      html += `<p>${inline(para.join(' '))}</p>`;
    }
    return html;
  }

  // ---- Platzhalter und Anzeige in den Modulen ----
  function placeholder(art, {compact = false} = {}) {
    return `<section class="panel panel-pad dwp-panel dwp-berichte" data-dwp-berichte="${esc(art)}"${compact ? ' data-compact="true"' : ''}><h2>${esc(compact ? 'Neueste Berichte' : TITEL[art] || 'Berichte')}</h2><p class="dwp-hint">Berichte werden geladen …</p></section>`;
  }
  let cache = null, loading = null;
  const opened = {};
  async function fetchJson(url, fetchImpl) {
    const response = await fetchImpl(url, {credentials: 'same-origin', cache: 'no-store'});
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(Error(body.error || 'Berichte konnten nicht geladen werden.'), {status: response.status});
    return body;
  }
  function load(fetchImpl) {
    if (cache) return Promise.resolve(cache);
    if (!loading) loading = fetchJson('/api/berichte', fetchImpl).then(r => (cache = r)).finally(() => {loading = null;});
    return loading;
  }
  function itemHtml(b, open) {
    const content = opened[b.id];
    return `<li class="dwp-bericht${open ? ' is-open' : ''}" data-bericht-id="${esc(b.id)}"><div class="dwp-bericht-head"><div><strong>${esc(b.titel)}</strong><small>${esc(dateDe(b.datum))}</small><p>${esc(b.kurz)}</p></div><div class="dwp-actions"><button type="button" class="button button-${open ? 'secondary' : 'primary'}" data-dwp-bericht="toggle" data-id="${esc(b.id)}" aria-expanded="${open}">${open ? 'Schließen' : 'Bericht öffnen'}</button>${b.quelle ? `<a class="button button-secondary" href="${esc(b.quelle)}" target="_blank" rel="noopener noreferrer">Original-Artefakt</a>` : ''}</div></div>${open ? `<div class="dwp-bericht-body">${content ? markdown(content.markdown) : '<p class="dwp-hint">Bericht wird geladen …</p>'}</div>` : ''}</li>`;
  }
  function fill(section, data, state) {
    const art = section.dataset.dwpBerichte, compact = section.dataset.compact === 'true';
    const all = (data?.berichte || []).filter(b => compact ? true : b.art === art);
    if (!all.length) {
      if (art === 'mandat' || compact && !data?.berichte?.length) {section.hidden = true;return;}
      section.innerHTML = `<h2>${esc(TITEL[art])}</h2><p>${esc(HINWEIS[art])}</p><p class="dwp-hint">Noch kein Bericht vorhanden.</p>`;return;
    }
    if (compact) {
      const latest = Object.keys(TITEL).map(a => all.find(b => b.art === a)).filter(Boolean);
      section.innerHTML = `<h2>Neueste Berichte</h2><ul class="dwp-bericht-list dwp-bericht-compact">${latest.map(b => `<li><strong>${esc(b.titel)}</strong><small>${esc(dateDe(b.datum))}</small><p>${esc(b.kurz)}</p><div class="dwp-actions"><button type="button" class="button button-secondary" data-dwp="open" data-id="${b.art === 'monatscheck' ? 'knowledge' : 'tenders'}">Im Modul öffnen</button></div></li>`).join('')}</ul>`;
      return;
    }
    const shown = state.all ? all : all.slice(0, 4), first = all[0];
    if (state.open === undefined) state.open = first.id;
    section.innerHTML = `<h2>${esc(TITEL[art])}</h2><p>${esc(HINWEIS[art])}</p><ul class="dwp-bericht-list">${shown.map(b => itemHtml(b, state.open === b.id)).join('')}</ul>${all.length > shown.length ? `<div class="dwp-actions"><button type="button" class="button button-secondary" data-dwp-bericht="all" data-id="${esc(art)}">Alle ${all.length} Berichte anzeigen</button></div>` : ''}`;
    if (state.open && !opened[state.open] && all.some(b => b.id === state.open)) openReport(state.open, section);
  }
  const sections = {};
  let fetchRef = (...a) => fetch(...a);
  async function openReport(id, section) {
    try {
      if (!opened[id]) opened[id] = await fetchJson('/api/berichte?id=' + encodeURIComponent(id), fetchRef);
    } catch (error) {opened[id] = {markdown: `Bericht konnte nicht geladen werden: ${error.message}`};}
    if (section.isConnected) fill(section, cache, sections[section.dataset.dwpBerichte]);
  }
  async function hydrate(root, {active = !!(typeof window !== 'undefined' && window.DWPRemote?.active), fetchImpl} = {}) {
    if (fetchImpl) fetchRef = fetchImpl;
    const list = [...(root?.querySelectorAll?.('[data-dwp-berichte]') || [])];
    if (!list.length) return;
    if (!active) {
      list.forEach(s => {
        const art = s.dataset.dwpBerichte;
        if (art === 'mandat' || s.dataset.compact === 'true') {s.hidden = true;return;}
        s.innerHTML = `<h2>${esc(TITEL[art])}</h2><p>${esc(HINWEIS[art])}</p><p class="dwp-hint">Die Berichte stehen nach der Anmeldung in der zentralen Projektakte bereit.</p>`;
      });
      return;
    }
    try {
      const data = await load(fetchRef);
      list.forEach(s => {if (s.isConnected) fill(s, data, sections[s.dataset.dwpBerichte] ||= {});});
    } catch (error) {
      list.forEach(s => {
        if (s.dataset.dwpBerichte === 'mandat' || s.dataset.compact === 'true') {s.hidden = true;return;}
        s.innerHTML = `<h2>${esc(TITEL[s.dataset.dwpBerichte])}</h2><p class="dwp-error">${esc(error.message)}</p>`;
      });
    }
  }
  if (typeof document !== 'undefined') document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-dwp-bericht]');
    if (!button) return;
    const section = button.closest('[data-dwp-berichte]'), state = sections[section?.dataset.dwpBerichte];
    if (!section || !state) return;
    if (button.dataset.dwpBericht === 'all') state.all = true;
    if (button.dataset.dwpBericht === 'toggle') state.open = state.open === button.dataset.id ? null : button.dataset.id;
    fill(section, cache, state);
  });
  return {markdown, inline, placeholder, hydrate, TITEL, _reset() {cache = null;loading = null;Object.keys(opened).forEach(k => delete opened[k]);Object.keys(sections).forEach(k => delete sections[k]);}};
});
