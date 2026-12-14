import { esc, fmtM, round1 } from '../core/utils.js';
import { countKey } from '../core/fx.js';
import { swBadge, stageTitle, countdownEl, icon, avatar, flag, stat, empty, demoBadge, picto, stageHistoryHtml } from '../ui.js';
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
    // Choix modifiable (mercato ouvert, entre deux étapes) : le bouton n'existe que dans ce cas
    return `<form class="card sw-card" data-submit="stage-winner"><input type="hidden" name="stageId" value="${esc(next.stage.id)}">
      <div class="card-head"><h2>${icon('bolt')} Stage winners</h2><button class="btn sm primary" type="submit">${has ? 'Modifier' : 'Valider'}</button></div>
      <p class="muted small keep"><b>${esc(stageTitle(next.stage))}</b> · points ×${esc(k)} · verrouillage dans ${countdownEl(next.stage.first, L.now)}</p>
      <div class="sw-picks"><label><span>Homme</span><select name="M"><option value="">—</option>${opts('M')}</select></label>
      <label><span>Femme</span><select name="F"><option value="">—</option>${opts('F')}</select></label></div></form>`;
  }
  if (!current) return '';
  // Étape en cours : choix verrouillé, pas de bouton
  return `<div class="card sw-card locked"><div class="card-head"><h2>${icon('bolt')} Stage winners</h2><span class="sw-lock">${icon('lock', 14)} Verrouillé</span></div>
    <p class="muted small keep"><b>${esc(stageTitle(current.stage))}</b> · points ×${esc(k)}</p>
    <div class="sw-picks"><div><span>Homme</span><b>${current.pick?.M ? name(current.pick.M) : '—'}</b></div><div><span>Femme</span><b>${current.pick?.F ? name(current.pick.F) : '—'}</b></div></div></div>`;
}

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
    return `
    <section class="page-head"><div><p class="eyebrow">Mon équipe ${demoBadge(L)}</p><h1>${esc(me.name)}</h1></div></section>
    <div class="stats-grid team-duo">
      ${stat('Valeur', fmtM(me.teamValue), `${me.roster.length}/${L.settings.maxMen + L.settings.maxWomen} biathlètes`)}
      ${stat('Budget', `<span ${countKey('team-budget', round1(me.budget), 1, '\u00a0M')}>${fmtM(me.budget)}</span>`, 'disponible', 'blue')}
    </div>
    ${stageWinnerCard(L)}
    ${!L.mercato.open ? `<p class="hint">${icon('lock', 15)} Mercato fermé : votre effectif est figé jusqu'à la prochaine ouverture.</p>` : ''}
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Hommes <span class="muted">${me.men}/${L.settings.maxMen}</span></h2></div><div class="roster">${slot('M', L.settings.maxMen)}</div></div>
      <div class="card"><div class="card-head"><h2>Femmes <span class="muted">${me.women}/${L.settings.maxWomen}</span></h2></div><div class="roster">${slot('F', L.settings.maxWomen)}</div></div>
    </div>
    <div class="card"><div class="card-head"><h2>${picto('flag', { size: 22 })} Mon équipe étape par étape</h2></div>${stageHistoryHtml(L, me)}</div>`;
  },
  actions: {
    ...tradeActions(),
  },
  submits: {
    'stage-winner': (f, fd, btn, c) => c.run(() => c.store.saveStageWinner(fd.get('stageId'), { M: fd.get('M') || '', F: fd.get('F') || '' }), 'Stage winners enregistrés.', btn),
  },
};
