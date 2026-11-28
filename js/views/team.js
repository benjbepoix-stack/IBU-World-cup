import { esc, fmtM, fmtPts, fmtDateTime } from '../core/utils.js';
import { icon, avatar, flag, stat, lineChart, SERIES_COLORS, empty, trend, lastResultsMini, demoBadge } from '../ui.js';
import { tradeActions } from './athlete-modal.js';

export default {
  render({ L }) {
    const me = L.me;
    if (!me) return empty('Profil introuvable', 'Votre profil participant n\'est pas encore chargé.');
    const slot = (g, max) => {
      const list = me.roster.filter(x => x.athlete?.gender === g);
      const cards = list.map(x => {
        const a = x.athlete;
        const pts = me.athletePts[x.id] || 0;
        const diff = (a.price || 0) - (x.boughtPrice || 0);
        return `<div class="roster-card" data-action="open-athlete" data-id="${esc(x.id)}">
          ${avatar(a, 46)}
          <div class="grow"><b>${esc(a.name)}</b><span class="muted small">${flag(a.nation)} ${esc(a.nation)} · ${lastResultsMini(L.stats[x.id])}</span></div>
          <div class="right"><b>${fmtPts(pts)} pts</b><span class="small ${diff > 0 ? 'pos' : diff < 0 ? 'neg' : 'muted'}">${fmtM(a.price)} ${diff ? `(${fmtM(diff, true)})` : ''}</span></div>
        </div>`;
      });
      const missing = me.roster.filter(x => !x.athlete).map(x => `<div class="roster-card ghost"><span class="avatar" style="--s:46px">?</span><div class="grow"><b>Biathlète supprimé</b><span class="muted small">${esc(x.id)}</span></div></div>`);
      for (let i = list.length; i < max; i++) cards.push(`<a class="roster-card empty-slot" href="#/mercato?g=${g}"><span class="avatar dashed" style="--s:46px">${icon('plus', 18)}</span><div class="grow"><b>Place libre</b><span class="muted small">Recruter ${g === 'M' ? 'un biathlète' : 'une biathlète'}</span></div>${icon('chevron')}</a>`);
      return cards.join('') + (g === 'M' ? missing.join('') : '');
    };
    const best = Object.entries(me.athletePts).sort((a, b) => b[1] - a[1])[0];
    const txs = me.transactions.slice().reverse().slice(0, 15);
    return `
    <section class="page-head"><div><p class="eyebrow">Mon équipe ${demoBadge(L)}</p><h1>${esc(me.name)}</h1></div>
      <a class="btn primary" href="#/mercato">${icon('market', 18)} Mercato</a></section>
    <div class="stats-grid">
      ${stat('Points Fantasy', fmtPts(me.fantasy), `${me.rank_fantasy}e au classement Fantasy`, 'red')}
      ${stat('Valeur de l\'équipe', fmtM(me.teamValue), `${me.roster.length}/${L.settings.maxMen + L.settings.maxWomen} biathlètes`)}
      ${stat('Budget disponible', fmtM(me.budget), `Initial ${fmtM(L.settings.initialBudget)}`, 'blue')}
      ${stat('Meilleur atout', best && L.athletes[best[0]] ? esc(L.athletes[best[0]].name) : '—', best ? `${fmtPts(best[1])} pts rapportés` : 'Aucun point pour l\'instant')}
    </div>
    ${!L.mercato.open ? `<p class="hint">${icon('lock', 15)} Mercato fermé : votre effectif est figé jusqu'à la prochaine ouverture.</p>` : ''}
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Hommes <span class="muted">${me.men}/${L.settings.maxMen}</span></h2></div><div class="roster">${slot('M', L.settings.maxMen)}</div></div>
      <div class="card"><div class="card-head"><h2>Femmes <span class="muted">${me.women}/${L.settings.maxWomen}</span></h2></div><div class="roster">${slot('F', L.settings.maxWomen)}</div></div>
    </div>
    <div class="card"><div class="card-head"><h2>${icon('bolt')} Progression des points</h2></div>
      ${lineChart([{ name: 'Points cumulés', color: SERIES_COLORS[0], points: [{ x: (me.series[0]?.x || L.now) - 1, y: 0 }, ...me.series] }])}
    </div>
    <div class="card"><div class="card-head"><h2>${icon('wallet')} Historique des transactions</h2></div>
      ${txs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Opération</th><th>Biathlète</th><th class="num">Montant</th></tr></thead><tbody>
        ${txs.map(t => `<tr><td class="small">${esc(fmtDateTime(t.at))}</td><td>${t.type === 'buy' ? '<span class="badge">Achat</span>' : '<span class="badge ok">Vente</span>'}</td><td>${esc(L.athletes[t.athleteId]?.name || t.athleteId)}</td><td class="num ${t.type === 'buy' ? 'neg' : 'pos'}">${t.type === 'buy' ? '−' : '+'}${fmtM(t.price)}</td></tr>`).join('')}
      </tbody></table></div>` : empty('Aucune transaction', 'Recrutez vos premiers biathlètes dans le mercato.')}
      ${me.predMoney ? `<p class="muted small">Gains de pronostics cumulés : <b class="pos">${fmtM(me.predMoney, true)}</b></p>` : ''}
    </div>`;
  },
  actions: tradeActions(),
};
