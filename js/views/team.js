import { esc, fmtM, fmtPts, fmtDateTime } from '../core/utils.js';
import { swBadge, stageTitle, countdownEl, icon, avatar, flag, stat, empty, demoBadge, picto, stageHistoryHtml, foldBtn } from '../ui.js';
import { tradeActions } from './athlete-modal.js';

// Stage winners : un homme et une femme de son équipe, points multipliés sur l'étape.
// Le choix reste valable pour les étapes suivantes tant qu'on ne le change pas (pré-rempli dans les listes).
export function stageWinnerCard(L) {
  const { current, next } = L.stageWinner || {};
  const k = L.scoring.stageWinnerCoef;
  const name = id => id ? esc(L.athletes[id]?.name || id) : '—';
  if (next) {
    const mine = new Set(L.me.roster.map(x => x.id));
    const val = g => (next.pick?.[g] && mine.has(next.pick[g]) ? next.pick[g] : '');
    const opts = g => L.me.roster.filter(x => x.athlete?.gender === g).map(x => `<option value="${esc(x.id)}" ${val(g) === x.id ? 'selected' : ''}>${esc(x.athlete.name)}</option>`).join('');
    const has = val('M') || val('F');
    const when = `${esc(stageTitle(next.stage))} · points ×${esc(k)} · verrouillé dans ${countdownEl(next.stage.first, L.now)}`;
    // Choix fait : une ligne compacte, le formulaire ne s'ouvre qu'avec « Modifier »
    if (has && !swEdit) return `<div class="card sw-card sw-done"><div class="sw-line"><span class="sw-ico">${icon('bolt', 18)}</span><span class="grow"><b>Stage winners</b><small>${when}${next.pick?.carried ? ' · reconduits' : ''}</small></span><button type="button" class="btn sm ghost" data-action="sw-edit">Modifier</button></div>
      <div class="sw-chips">${['M', 'F'].map(g => `<span class="sw-chip">${val(g) ? esc(L.athletes[val(g)]?.name || val(g)) : '—'}</span>`).join('')}</div></div>`;
    return `<div class="card sw-card${has ? '' : ' sw-todo'}"><div class="sw-line"><span class="sw-ico">${icon('bolt', 18)}</span><span class="grow"><b>${has ? 'Stage winners' : 'Choisis tes stage winners'}</b><small>${when}</small></span></div>
      <form data-submit="stage-winner" class="sw-form"><input type="hidden" name="stageId" value="${esc(next.stage.id)}">
      <div class="sw-selects"><label>Homme<select name="M"><option value="">—</option>${opts('M')}</select></label>
      <label>Femme<select name="F"><option value="">—</option>${opts('F')}</select></label></div>
      <button class="btn primary block" type="submit">Valider</button></form></div>`;
  }
  if (!current) return '';
  return `<div class="card sw-card"><div class="card-head"><h2>${icon('bolt')} Stage winners</h2></div>
    <p class="muted small keep"><b>${esc(stageTitle(current.stage))}</b> (en cours, points ×${esc(k)}) : ${current.pick ? `${name(current.pick.M)} · ${name(current.pick.F)}` : 'aucun stage winner'}</p></div>`;
}

// Transactions repliées par défaut (chevron) ; l'historique par étape reste visible, étape la plus récente ouverte
let txOpen = false;
let swEdit = false;      // formulaire des stage winners rouvert avec « Modifier »
let rosterEdit = false; // boutons « Retirer » visibles seulement en mode modification

export default {
  render({ L }) {
    const me = L.me;
    if (!me) return empty('Profil introuvable', 'Votre profil participant n\'est pas encore chargé.');
    const slot = (g, max) => {
      const list = me.roster.filter(x => x.athlete?.gender === g);
      const cards = list.map(x => {
        const a = x.athlete;
        const diff = (a.price || 0) - (x.boughtPrice || 0);
        return `<div class="roster-card" data-action="open-athlete" data-id="${esc(x.id)}">
          ${avatar(a, 38)}
          <div class="grow"><b>${esc(a.name)}</b>${swBadge(L, me.uid, x.id)}<span class="muted small">${flag(a.nation)} ${esc(a.nation)} · ${fmtM(a.price)}${diff ? ` <span class="rc-diff ${diff > 0 ? 'pos' : 'neg'}" title="depuis l'achat">${diff > 0 ? '▲' : '▼'} ${fmtM(Math.abs(diff))}</span>` : ''}</span></div>
          ${L.mercato.open && rosterEdit ? `<button type="button" class="btn sm ghost rm-btn" data-action="sell" data-id="${esc(x.id)}" aria-label="Retirer ${esc(a.name)}">Retirer</button>` : ''}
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
      ${stat('Points', fmtPts(me.fantasy), `${me.rank_fantasy}e Fantasy`, 'red')}
      ${stat('Valeur', fmtM(me.teamValue), `${me.roster.length}/${L.settings.maxMen + L.settings.maxWomen} biathlètes`)}
      ${stat('Budget', fmtM(me.budget), '', 'blue')}
    </div>
    ${stageWinnerCard(L)}
    <div class="roster-bar">${L.mercato.open ? `<span class="muted small">Mercato ouvert</span><button type="button" class="btn sm ${rosterEdit ? 'primary' : 'ghost'}" data-action="roster-edit">${rosterEdit ? 'Terminé' : `${icon('edit', 15)} Modifier l'équipe`}</button>` : `<span class="muted small">${icon('lock', 14)} Mercato fermé : effectif figé</span>`}</div>
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Hommes <span class="muted">${me.men}/${L.settings.maxMen}</span></h2></div><div class="roster">${slot('M', L.settings.maxMen)}</div></div>
      <div class="card"><div class="card-head"><h2>Femmes <span class="muted">${me.women}/${L.settings.maxWomen}</span></h2></div><div class="roster">${slot('F', L.settings.maxWomen)}</div></div>
    </div>
    <div class="card"><div class="card-head"><h2>${picto('flag', { size: 22 })} Points par étape</h2></div>${stageHistoryHtml(L, me, { openFirst: false })}</div>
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
    'sw-edit': (el, c) => { swEdit = true; c.rerender(); },
    'roster-edit': (el, c) => { rosterEdit = !rosterEdit; c.rerender(); },
  },
  submits: {
    'stage-winner': (f, fd, btn, c) => { swEdit = false; return c.run(() => c.store.saveStageWinner(fd.get('stageId'), { M: fd.get('M') || '', F: fd.get('F') || '' }), 'Stage winners enregistrés.', btn); },
  },
};
