import { esc, fmtM, fmtPts, normName } from '../core/utils.js';
import { NATIONS } from '../core/defaults.js';
import { icon, avatar, flag, empty, trend, countdownEl, demoBadge } from '../ui.js';
import { tradeActions, tradeButton, buyPrice } from './athlete-modal.js';

const F = { q: '', gender: '', nation: '', maxPrice: '', sort: 'price-desc', mine: false };

function filtered(L) {
  const q = normName(F.q);
  let list = L.athleteList.filter(a =>
    (!q || normName(a.name).includes(q)) &&
    (!F.gender || a.gender === F.gender) &&
    (!F.nation || a.nation === F.nation) &&
    (!F.maxPrice || Number(a.price) <= Number(F.maxPrice)) &&
    (!F.mine || L.me?.roster.some(x => x.id === a.id)) &&
    (a.active !== false || L.me?.roster.some(x => x.id === a.id)));
  const s = L.stats;
  const sorters = {
    'price-desc': (a, b) => b.price - a.price,
    'price-asc': (a, b) => a.price - b.price,
    'points': (a, b) => (s[b.id]?.points || 0) - (s[a.id]?.points || 0),
    'name': (a, b) => a.name.localeCompare(b.name, 'fr'),
    'value': (a, b) => ((s[b.id]?.points || 0) / b.price) - ((s[a.id]?.points || 0) / a.price),
  };
  return list.sort(sorters[F.sort] || sorters['price-desc']);
}

// Prochaine étape : biathlètes du pays organisateur (×1,5, ou Français ×2 au Grand-Bornand)
function homeK(L, a) {
  const st = L.nextStage;
  if (!st || st.country !== a.nation) return null;
  return st.host || (st.home ? Number(L.settings.homeStageCoef) || null : null);
}

function listHtml(L) {
  const list = filtered(L);
  const me = L.me;
  if (!L.athleteList.length) return empty('Aucun biathlète', 'L\'administrateur doit d\'abord saisir les biathlètes de la saison.');
  if (!list.length) return F.mine && !me?.roster.length ? empty('Aucun biathlète acheté', 'Votre équipe est encore vide.') : empty('Aucun résultat', 'Modifiez vos filtres de recherche.');
  return `<div class="ath-compact">${list.map(a => {
    const st = L.stats[a.id] || {};
    const owned = me?.roster.some(x => x.id === a.id);
    const tr = trend(a.history);
    const k = homeK(L, a);
    return `<div class="ac-row ${owned ? 'owned' : ''} ${a.active === false ? 'inactive' : ''}">
      <button class="ac-main" data-action="open-athlete" data-id="${esc(a.id)}">
        ${avatar(a, 38)}
        <span class="grow"><b>${esc(a.name)}</b><span class="muted small">${flag(a.nation)} ${esc(a.nation)} · ${fmtPts(st.points || 0)} pts${k ? ` <span class="host-tag" title="À domicile sur la prochaine étape">×${fmtPts(k)} à domicile</span>` : ''}</span></span>
        <span class="right price"><b>${fmtM(buyPrice(L, a))}</b>${L.transfers?.undo?.[a.id] ? '<small class="muted">retour</small>' : tr.includes('flat') ? '' : tr}</span>
      </button>${quickTrade(L, a, owned)}
    </div>`;
  }).join('')}</div>`;
}

// Bouton rond « + » (acheter) ou « − » (vendre) ; rien quand l'achat est impossible (effectif complet, budget)
function quickTrade(L, a, owned) {
  const me = L.me;
  if (!me || !L.mercato.open) return '';
  if (owned) return `<button type="button" class="ac-btn sell" data-action="sell" data-id="${esc(a.id)}" aria-label="Vendre ${esc(a.name)}">−</button>`;
  const full = a.gender === 'M' ? me.men >= L.settings.maxMen : me.women >= L.settings.maxWomen;
  if (full || buyPrice(L, a) > me.budget + 1e-9 || (a.active === false && !L.transfers?.undo?.[a.id])) return '<span class="ac-btn-space"></span>';
  return `<button type="button" class="ac-btn buy" data-action="buy" data-id="${esc(a.id)}" aria-label="Acheter ${esc(a.name)}">+</button>`;
}

// Sous-titre du mercato sans répétition : fermeture ou réouverture, sinon le libellé de la période
export function mercatoSub(L) {
  const m = L.mercato;
  if (m.simulated) return 'Simulation : vous seul la voyez';
  if (m.open) return m.until ? `Fermeture dans ${countdownEl(m.until, L.now)}` : esc(m.label);
  if (m.nextOpen) return `Réouverture dans ${countdownEl(m.nextOpen, L.now)}`;
  return /ferm/i.test(m.label || '') ? '' : esc(m.label || '');
}

// Compteur toujours visible pendant le défilement de la liste : hommes, femmes et budget restant.
function squadDock(L) {
  const me = L.me, S = L.settings;
  const cell = (label, n, max) => `<span class="${n >= max ? 'done' : ''}"><small>${label}</small><b>${n}/${max}</b></span>`;
  return `<div class="squad-dock" role="status" aria-live="polite">
    ${cell('Hommes', me.men, S.maxMen)}${cell('Femmes', me.women, S.maxWomen)}
    <span class="budget ${me.budget < 0 ? 'neg' : ''}"><small>Budget</small><b>${fmtM(me.budget)}</b></span>
    <button type="button" class="mine-toggle ${F.mine ? 'on' : ''}" data-action="m-mine" aria-pressed="${F.mine}">${icon('team', 18)}<small>${F.mine ? 'Tous' : 'Mon équipe'}</small></button>
  </div>`;
}

let fromTeam = false;
let fOpen = false;   // filtres Nation / Prix / Tri repliés
const nActive = () => [F.nation, F.maxPrice, F.sort !== 'price-desc' ? 1 : ''].filter(Boolean).length;   // arrivé depuis une place libre de Mon équipe : retour à l'équipe après l'achat

export default {
  enter(c, params) {
    const g = params.query?.g;
    fromTeam = !!g;
    if (g) { F.gender = g; F.mine = false; F.q = ''; }
  },
  render({ L }, params) {
    const me = L.me;
    const nations = [...new Set(L.athleteList.map(a => a.nation))].sort();
    return `
    <section class="page-head"><div>${L.me && L.me.firstTeamAt !== null ? `<a class="back-link" href="#/equipe">${icon('back', 16)} Mon équipe</a>` : ''}<p class="eyebrow">Mercato ${demoBadge(L)}</p><h1>Recrutement</h1>
      <p class="m-state ${L.mercato.open ? 'open' : 'closed'}"><span class="dot"></span><b>${L.mercato.open ? 'Ouvert' : 'Fermé'}</b>${mercatoSub(L) ? ` · ${mercatoSub(L)}` : ''}${L.mercato.open && L.transfers.limit && !L.transfers.unlimited ? ` · <span class="${L.transfers.left === 0 ? 'none' : ''}">${L.transfers.left} transfert${L.transfers.left > 1 ? 's' : ''} restant${L.transfers.left > 1 ? 's' : ''} sur ${L.transfers.limit}</span>` : ''}</p></div></section>
    ${L.me && L.mercato.open && L.me.firstTeamAt === null ? `<div class="card first-team"><h2>Bienvenue ! Composez votre équipe</h2>
      <p>Recrutez <b>${L.settings.maxMen} hommes et ${L.settings.maxWomen} femmes</b> avec votre budget pour accéder au reste de l'application.</p>
      <div class="ft-bar"><span style="width:${Math.round((L.me.men + L.me.women) / (L.settings.maxMen + L.settings.maxWomen) * 100)}%"></span></div>
      <p class="muted small keep">${L.me.men}/${L.settings.maxMen} hommes · ${L.me.women}/${L.settings.maxWomen} femmes · budget restant ${fmtM(L.me.budget)}</p></div>` : ''}
    ${L.mercato.simulated ? `<div class="card sim-note"><p><b>🧪 Mercato simulé</b> · Visible par vous seul, sur cet appareil. Vos achats et ventes ne sont pas enregistrés et disparaissent à l'arrêt. En vrai, le mercato est ${L.mercato.real.open ? 'ouvert' : 'fermé'}.</p><button class="btn sm" data-action="mercato-sim">Arrêter la simulation</button></div>` : ''}
    <form class="filters m-filters" data-live id="mercato-filters" onsubmit="return false">
      <div class="mf-top"><label class="search">${icon('search', 18)}<input name="q" type="search" placeholder="Rechercher" value="${esc(F.q)}" autocomplete="off"></label>
        <button type="button" class="mf-toggle ${fOpen ? 'on' : ''}" data-action="m-filters">${icon('filter', 16)} Filtres${nActive() ? ` <span class="mf-n">${nActive()}</span>` : ''}</button></div>
      <div class="mf-chips" role="group">
        ${[['', 'Tous'], ['M', 'Hommes'], ['F', 'Femmes']].map(([v, l]) => `<button type="button" class="${F.gender === v ? 'active' : ''}" data-action="m-gender" data-v="${v}">${l}</button>`).join('')}
      </div>
      <div class="f-grid" ${fOpen ? '' : 'hidden'}>
        <label>Nation<select name="nation"><option value="">Toutes</option>${nations.map(n => `<option value="${n}" ${F.nation === n ? 'selected' : ''}>${esc(NATIONS[n] || n)}</option>`).join('')}</select></label>
        <label>Prix max<select name="maxPrice"><option value="">Tous</option>${[5, 8, 10, 12, 15, 20].map(v => `<option value="${v}" ${String(F.maxPrice) === String(v) ? 'selected' : ''}>${v} M</option>`).join('')}</select></label>
        <label>Trier par<select name="sort">
          ${[['price-desc', 'Prix ↓'], ['price-asc', 'Prix ↑'], ['points', 'Points'], ['value', 'Points/prix'], ['name', 'Nom']].map(([v, l]) => `<option value="${v}" ${F.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label>
      </div>
    </form>
    <div id="mlist">${listHtml(L)}</div>
    ${me ? squadDock(L) : ''}`;
  },
  mount(root, ctx) {
    const form = root.querySelector('#mercato-filters');
    const refresh = () => { root.querySelector('#mlist').innerHTML = listHtml(ctx.store.league()); };
    form.addEventListener('input', e => { const t = e.target; if (t.name) F[t.name] = t.value; refresh(); });
  },
  actions: {
    ...tradeActions(),
    buy: async (el, c) => {
      await tradeActions().buy(el, c);
      if (fromTeam && c.store.league().me?.roster.some(x => x.id === el.dataset.id)) { fromTeam = false; location.hash = '#/equipe'; }
    },
    'mercato-sim': (el, c) => c.run(() => c.store.toggleMercatoSim(), 'Simulation arrêtée : retour au vrai mercato.', el),
    'm-gender': (el, c) => { F.gender = el.dataset.v; c.rerender(); },
    'm-filters': (el, c) => { fOpen = !fOpen; c.rerender(); },
    'm-mine': (el, c) => {
      F.mine = !F.mine; c.rerender();
      const list = document.querySelector('#mlist');
      if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
    },
  },
};
