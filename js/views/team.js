import { esc, fmtM, fmtPts, fmtDateTime } from '../core/utils.js';
import { stageTitle, countdownEl, icon, avatar, flag, stat, empty, demoBadge, picto, stageHistoryHtml, foldBtn } from '../ui.js';
import { tradeActions } from './athlete-modal.js';

// Stage winners : un homme et une femme de son équipe, points multipliés sur l'étape.
// Le choix se fait en touchant l'étoile d'un biathlète ; il reste valable pour les étapes suivantes tant qu'on ne le change pas.
export function stageWinnerCard(L) {
  const { current, next } = L.stageWinner || {};
  const k = L.scoring.stageWinnerCoef;
  const name = id => id ? esc(L.athletes[id]?.name || id) : '<span class="muted">—</span>';
  const pair = p => `${picto('star', { size: 14 })} ${name(p?.M)} <span class="muted">·</span> ${picto('star', { size: 14 })} ${name(p?.F)}`;
  if (!current && !next) return '';
  const cur = current ? `<div class="sw-line"><small>${esc(stageTitle(current.stage))} · en cours</small><b>${current.pick ? pair(current.pick) : 'Aucun stage winner'}</b></div>` : '';
  const mine = new Set(L.me?.roster.map(x => x.id));
  const owned = p => p && { M: mine.has(p.M) ? p.M : '', F: mine.has(p.F) ? p.F : '', carried: p.carried };
  const np = next && owned(next.pick);
  const nx = next ? `<div class="sw-line next"><small>${esc(stageTitle(next.stage))} · verrouillage dans ${countdownEl(next.stage.first, L.now)}${np?.carried && (np.M || np.F) ? ' · reconduit' : ''}</small><b>${np && (np.M || np.F) ? pair(np) : 'À choisir'}</b></div>` : '';
  return `<div class="card sw-card"><div class="card-head"><h2>${icon('bolt')} Stage winners</h2><span class="badge">Points ×${esc(k)}</span></div>
    ${cur}${nx}
    ${next ? `<p class="muted small keep">Touchez l'étoile d'un homme et d'une femme ci-dessous. Votre choix reste valable pour les étapes suivantes tant que vous ne le changez pas.</p>` : ''}</div>`;
}

// Transactions repliées par défaut (chevron) ; l'historique par étape reste visible, étape la plus récente ouverte
let txOpen = false;

export default {
  render({ L }) {
    const me = L.me;
    if (!me) return empty('Profil introuvable', 'Votre profil participant n\'est pas encore chargé.');
    const nx = L.stageWinner?.next;
    const pick = nx && !nx.locked ? nx.pick : null;
    const swStar = (id, g) => nx && !nx.locked
      ? `<button type="button" class="sw-star ${pick?.[g] === id ? 'on' : ''}" data-action="sw-pick" data-id="${esc(id)}" data-g="${g}" aria-pressed="${pick?.[g] === id}" aria-label="Stage winner ${g === 'M' ? 'homme' : 'femme'}">${picto('star', { size: 22 })}</button>`
      : (L.stageWinner?.current?.pick?.[g] === id ? `<span class="sw-star on static">${picto('star', { size: 22 })}</span>` : '');
    const slot = (g, max) => {
      const list = me.roster.filter(x => x.athlete?.gender === g);
      const cards = list.map(x => {
        const a = x.athlete;
        const diff = (a.price || 0) - (x.boughtPrice || 0);
        return `<div class="roster-card" data-action="open-athlete" data-id="${esc(x.id)}">
          ${avatar(a, 38)}
          <div class="grow"><b>${esc(a.name)}</b><span class="muted small">${flag(a.nation)} ${esc(a.nation)} · <span class="${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}" ${diff ? `title="${esc(fmtM(diff, true))} depuis l'achat"` : ''}>${fmtM(a.price)}</span></span></div>
          ${swStar(x.id, g)}
        </div>`;
      });
      const missing = me.roster.filter(x => !x.athlete).map(x => `<div class="roster-card ghost"><span class="avatar" style="--s:46px">?</span><div class="grow"><b>Biathlète supprimé</b><span class="muted small">${esc(x.id)}</span></div></div>`);
      for (let i = list.length; i < max; i++) cards.push(`<a class="roster-card empty-slot" href="#/mercato?g=${g}"><span class="avatar dashed" style="--s:46px">${icon('plus', 18)}</span><div class="grow"><b>Place libre</b><span class="muted small">Recruter ${g === 'M' ? 'un biathlète' : 'une biathlète'}</span></div>${icon('chevron')}</a>`);
      return cards.join('') + (g === 'M' ? missing.join('') : '');
    };
    const txs = (me.history || []).slice().reverse().slice(0, 15);   // hors constitution de l'équipe au premier mercato
    return `
    <section class="page-head"><div><p class="eyebrow">Mon équipe ${demoBadge(L)}</p><h1>${esc(me.name)}</h1></div></section>
    <div class="stats-grid three">
      ${stat('Points', fmtPts(me.fantasy), `${me.rank_fantasy}e Fantasy`, 'red')}
      ${stat('Valeur', fmtM(me.teamValue), `${me.roster.length}/${L.settings.maxMen + L.settings.maxWomen} biathlètes`)}
      ${stat('Budget', fmtM(me.budget), '', 'blue')}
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
    'sw-pick': (el, c) => {
      const nx = c.L.stageWinner?.next;
      if (!nx || nx.locked) return;
      const g = el.dataset.g, id = el.dataset.id;
      const cur = nx.pick || {};
      if (cur[g] === id) return;
      const mine = new Set(c.L.me?.roster.map(x => x.id));
      const keep = x => (x && mine.has(x) ? x : '');
      const pick = { M: keep(cur.M), F: keep(cur.F), [g]: id };
      const who = c.L.athletes[id]?.name || id;
      c.run(() => c.store.saveStageWinner(nx.stage.id, pick), `${who} : stage winner ${g === 'M' ? 'homme' : 'femme'}.`, el);
    },
  },
};
