// Berichte (Monatscheck Regelwerk & Preise, Freitagsübersicht, Mandatsmonitor) – Auswahl nach Rolle.
'use strict';
const ARTEN = Object.freeze({
  monatscheck: {name: 'Monatscheck Regelwerk & Preise', module: 'knowledge', nurAdmin: false},
  freitag: {name: 'Freitagsübersicht (Ausschreibungen & Fachwissen)', module: 'tenders', nurAdmin: false},
  mandat: {name: 'Mandatsmonitor (externe Bauleitung)', module: 'tenders', nurAdmin: true}
});
const allowed = (item, role) => !!ARTEN[item.art] && (!ARTEN[item.art].nurAdmin || role === 'admin');

function berichte(data) {
  return {
    list(role) {
      return data.filter(b => allowed(b, role)).map(({markdown, ...rest}) => rest);
    },
    get(id, role) {
      const item = data.find(b => b.id === id);
      if (!item || !allowed(item, role)) throw Object.assign(Error('Bericht nicht gefunden.'), {status: 404});
      return item;
    }
  };
}
module.exports = {ARTEN, allowed, berichte};
