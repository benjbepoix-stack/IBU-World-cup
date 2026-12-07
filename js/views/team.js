import { esc, fmtM, fmtPts, fmtDateTime, round1 } from '../core/utils.js';
import { countKey } from '../core/fx.js';
import { swBadge, stageTitle, countdownEl, icon, avatar, flag, stat, empty, demoBadge, picto, stageHistoryHtml, foldBtn } from '../ui.js';
import { tradeActions } from './athlete-modal.js';

// Stage winners : un homme et une femme de son équipe, points multipliés sur l'étape.
// Le choix reste valable pour les étapes suivantes tant qu'on ne le change pas (pré-rempli dans les listes).
export function stageWinnerCard(L) {
  const { current, next } = L.stageWinner || {};
  const k = L.scoring.stageWinnerCoef;
  const name = id => id ? esc(L.athletes[id]?.name || id) : '—';
  // Pendant une étape, comme le mercato : le choix est bloqué (on voit les stage winners en cours, sans pouvoir modifier)
  if (next && !next.locked) {
    const mine = new Set(L.me.roster.map(x => x.id));
    const val = g => (next.pick?.[g] && mine.has(next.pick[g]) ? next.pick[g] : '');
    const opts = g => L.me.roster.filter(x => x.athlete?.gender === g).map(x => `<option value="${esc(x.id)}" ${val(g) === x.id ? 'selected' : ''}>${esc(x.athlete.name)}</option>`).join('');
    const has = val('M') || val('F');
    return `<div class="card sw-card"><div class="card-head"><h2>${icon('bolt')} Stage winners</h2></div>
      <form data-submit="stage-winner" class="stack"><input type="hidden" name="stageId" value="${esc(next.stage.id)}">
      <p class="muted small keep"><b>${esc(stageTitle(next.stage))}</b> : points ×${esc(k)} sur toute l'étape, verrouillage dans ${countdownEl(next.stage.first, L.now)}.${next.pick?.carried && has ? ' Choix de l\'étape précédente reconduit.' : ''}</p>
      <div class="form-grid"><label>Stage winner homme<select name="M"><option value="">—</option>${opts('M')}</select></label>
      <label>Stage winner femme<select name="F"><option value="">—</option>${opts('F')}</select></label></div>
      <button class="btn primary" type="submit">${has && !next.pick?.carried ? 'Modifier' : 'Valider mes stage winners'}</button></form></div>`;
  }
  if (!current) return '';
  return `<div class="card sw-card"><div class="card-head"><h2>${icon('bolt')} Stage winners</h2></div>
    <p class="muted small keep"><b>${esc(stageTitle(current.stage))}</b> (en cours, points ×${esc(k)}) : ${current.pick ? `${name(current.pick.M)} · ${name(current.pick.F)}` : 'aucun stage winner'}</p>
    <p class="muted small keep">${icon('lock', 14)} Bloqué pendant l'étape. Le choix pour l'étape suivante rouvre avec le mercato.</p></div>`;
}

// Transactions repliées par défaut (chevron) ; l'historique par étape reste visible, étape la plus récente ouverte
let txOpen = false;

export default {
  render({ L }) {
    const me = L.me;
    if (!me) return empty('Profil introuvable', 'Votre profil participant n\'est pas encore chargé.');
    const slot = (g, max) => {
      // Ordre du classement général actuel de la Coupe du monde (non classés à la fin, par prix)
      const wr = id => L.wcRank?.[id] || Infinity;
      const list = me.roster.filter(x => x.athlete?.gender === g).sort((a, b) => wr(a.id) - wr(b.id) || (b.athlete.price || 0) - (a.athlete.price || 0));
      const cards = list.map(x => {
        const a = x.athlete;
        const diff = (a.price || 0) - (x.boughtPrice || 0);
        return `<div class="roster-card" data-action="open-athlete" data-id="${esc(x.id)}">
          ${avatar(a, 38)}
          <div class="grow"><b>${esc(a.name)}</b>${swBadge(L, me.uid, x.id)}<span class="muted small">${flag(a.nation)} ${esc(a.nation)} · <span class="${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}" ${diff ? `title="${esc(fmtM(diff, true))} depuis l'achat"` : ''}>${fmtM(a.price)}</span></span></div>
          ${L.mercato.open ? `<button type="button" class="btn sm ghost rm-btn" data-action="sell" data-id="${esc(x.id)}" aria-label="Retirer ${esc(a.name)}">Retirer</button>` : ''}
        </div>`;
      });
      const missing = me.roster.filter(x => !x.athlete).map(x => `<div class="roster-card ghost"><span class="avatar" style="--s:46px">?</span><div class="grow"><b>Biathlète supprimé</b><span class="muted small">${esc(x.id)}</span></div></div>`);
      for (let i = list.length; i < max; i++) cards.push(`<a class="roster-card empty-slot" href="#/mercato?g=${g}"><span class="avatar dashed" style="--s:46px">${icon('plus', 18)}</span><div class="grow"><b>Place libre</b><span class="muted small">${L.mercato.open ? `Ajouter ${g === 'M' ? 'un biathlète' : 'une biathlète'}` : 'Mercato fermé'}</span></div>${icon('plus', 20)}</a>`);
      return cards.join('') + (g === 'M' ? missing.join('') : '');
    };
    const txs = (me.history || []).slice().reverse().slice(0, 15);   // hors constitution de l'équipe au premier mercato
    return `
    <section class="page-head"><div><p class="eyebrow">Mon équipe ${demoBadge(L)}</p><h1>${esc(me.name)}</h1></div></section>
    <div class="stats-grid three">
      ${stat('Points', `<span ${countKey('team-pts', round1(me.fantasy))}>${fmtPts(me.fantasy)}</span>`, `${me.rank_fantasy}e Fantasy`, 'red')}
      ${stat('Valeur', fmtM(me.teamValue), `${me.roster.length}/${L.settings.maxMen + L.settings.maxWomen} biathlètes`)}
      ${stat('Budget', `<span ${countKey('team-budget', round1(me.budget), 1, '\u00a0M')}>${fmtM(me.budget)}</span>`, '', 'blue')}
    </div>
    ${stageWinnerCard(L)}
    ${!L.mercato.open ? `<p class="hint">${icon('lock', 15)} Mercato fermé : votre effectif est figé jusqu'à la prochaine ouverture.</p>` : ''}
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Hommes <span class="muted">${me.men}/${L.settings.maxMen}</span></h2></div><div class="roster">${slot('M', L.settings.maxMen)}</div></div>
      <div class="card"><div class="card-head"><h2>Femmes <span class="muted">${me.women}/${L.settings.maxWomen}</span></h2></div><div class="roster">${slot('F', L.settings.maxWomen)}</div></div>
    </div>
    <div class="card"><div class="card-head"><h2>${picto('flag', { size: 22 })} Mon équipe étape par étape</h2></div>${stageHistoryHtml(L, me)}</div>
    <div class="card"><div class="card-head fold-head" data-action="tx-toggle"><h2>${icon('wallet')} Transactions${txs.length ? ` <span class="muted">${txs.length}</span>` : ''}</h2>${foldBtn(txOpen, 'tx-toggle', 'les transactions')}</div>
      ${txOpen ? `${txs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Opération</th><th>Biathlète</th><th class="num">Montant</th></tr></thead><tbody>
        ${txs.map(t => `<tr><td class="small">${esc(fmtDateTime(t.at))}</td><td>${t.type === 'buy' ? '<span class="badge">Achat</span>' : '<span class="badge ok">Vente</span>'}</td><td>${esc(L.athletes[t.athleteId]?.name || t.athleteId)}</td><td class="num ${t.type === 'buy' ? 'neg' : 'pos'}">${t.type === 'buy' ? '−' : '+'}${fmtM(t.price)}</td></tr>`).join('')}
      </tbody></table></div>` : empty('Aucun transfert', 'Les achats et ventes apparaîtront ici après la constitution de votre équipe.')}
      ${me.predMoney ? `<p class="muted small keep">Gains de pronostics cumulés : <b class="pos">${fmtM(me.predMoney, true)}</b></p>` : ''}` : ''}
    </div>`;
  },
  actions: {
    ...tradeActions(),
    'tx-toggle': (el, c) => { txOpen = !txOpen; c.rerender(); },
  },
  submits: {
    'stage-winner': (f, fd, btn, c) => c.run(() => c.store.saveStageWinner(fd.get('stageId'), { M: fd.get('M') || '', F: fd.get('F') || '' }), 'Stage winners enregistrés.', btn),
  },
};
