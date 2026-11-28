import { esc, fmtM, fmtPts, normName } from '../core/utils.js';
import { NATIONS } from '../core/defaults.js';
import { icon, avatar, flag, empty, trend, lastResultsMini, countdownEl, demoBadge } from '../ui.js';
import { tradeActions } from './athlete-modal.js';

const F = { q: '', gender: '', nation: '', maxPrice: '', sort: 'price-desc', onlyAvailable: false };

function filtered(L) {
  const q = normName(F.q);
  let list = L.athleteList.filter(a =>
    (!q || normName(a.name).includes(q)) &&
    (!F.gender || a.gender === F.gender) &&
    (!F.nation || a.nation === F.nation) &&
    (!F.maxPrice || Number(a.price) <= Number(F.maxPrice)) &&
    (!F.onlyAvailable || a.active !== false));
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

function listHtml(L) {
  const list = filtered(L);
  const me = L.me;
  if (!L.athleteList.length) return empty('Aucun biathlète', 'L\'administrateur doit d\'abord saisir les biathlètes de la saison.');
  if (!list.length) return empty('Aucun résultat', 'Modifiez vos filtres de recherche.');
  return `<p class="muted small">${list.length} biathlète(s)</p><div class="ath-list">${list.map(a => {
    const st = L.stats[a.id] || {};
    const owned = me?.roster.some(x => x.id === a.id);
    const full = me && (a.gender === 'M' ? me.men >= L.settings.maxMen : me.women >= L.settings.maxWomen);
    const tooExpensive = me && Number(a.price) > me.budget + 1e-9;
    let btn;
    if (owned) btn = `<button class="btn sm danger" data-action="sell" data-id="${esc(a.id)}" ${L.mercato.open ? '' : 'disabled'}>Vendre</button>`;
    else btn = `<button class="btn sm primary" data-action="buy" data-id="${esc(a.id)}" ${!L.mercato.open || full || tooExpensive || a.active === false ? 'disabled' : ''} title="${full ? 'Effectif complet' : tooExpensive ? 'Budget insuffisant' : ''}">Acheter</button>`;
    return `<div class="ath-row ${owned ? 'owned' : ''} ${a.active === false ? 'inactive' : ''}">
      <button class="ath-main" data-action="open-athlete" data-id="${esc(a.id)}">
        ${avatar(a, 44)}
        <span class="grow"><b>${esc(a.name)}</b><span class="muted small">${flag(a.nation)} ${esc(a.nation)} · ${a.gender === 'M' ? 'H' : 'F'} · ${fmtPts(st.points || 0)} pts · ${lastResultsMini(st)}</span></span>
        <span class="right price"><b>${fmtM(a.price)}</b>${trend(a.history)}</span>
      </button>
      <div class="ath-btn">${owned ? '<span class="badge ok">Dans mon équipe</span>' : ''}${btn}</div>
    </div>`;
  }).join('')}</div>`;
}

export default {
  render({ L }, params) {
    if (params.query?.g && !F._fromQuery) { F.gender = params.query.g; F._fromQuery = true; }
    const me = L.me;
    const nations = [...new Set(L.athleteList.map(a => a.nation))].sort();
    return `
    <section class="page-head"><div><p class="eyebrow">Mercato ${demoBadge(L)}</p><h1>Recrutement</h1></div></section>
    <div class="mercato-bar card">
      <div class="mercato-state ${L.mercato.open ? 'open' : 'closed'}"><span class="dot"></span><b>${L.mercato.open ? 'Mercato ouvert' : 'Mercato fermé'}</b>
        <span class="muted small">${esc(L.mercato.label)}${L.mercato.open && L.mercato.until ? ` · fermeture dans ${countdownEl(L.mercato.until, L.now)}` : ''}${!L.mercato.open && L.mercato.nextOpen ? ` · réouverture dans ${countdownEl(L.mercato.nextOpen, L.now)}` : ''}</span></div>
      ${me ? `<div class="mini-stats"><span>Budget <b>${fmtM(me.budget)}</b></span><span>Hommes <b>${me.men}/${L.settings.maxMen}</b></span><span>Femmes <b>${me.women}/${L.settings.maxWomen}</b></span></div>` : ''}
    </div>
    <form class="filters card" data-live id="mercato-filters" onsubmit="return false">
      <label class="search">${icon('search', 18)}<input name="q" type="search" placeholder="Rechercher un biathlète" value="${esc(F.q)}" autocomplete="off"></label>
      <div class="seg sm" role="group">
        ${[['', 'Tous'], ['M', 'Hommes'], ['F', 'Femmes']].map(([v, l]) => `<button type="button" class="${F.gender === v ? 'active' : ''}" data-action="m-gender" data-v="${v}">${l}</button>`).join('')}
      </div>
      <div class="filter-row">
        <select name="nation" aria-label="Nationalité"><option value="">Toutes nationalités</option>${nations.map(n => `<option value="${n}" ${F.nation === n ? 'selected' : ''}>${esc(NATIONS[n] || n)}</option>`).join('')}</select>
        <select name="maxPrice" aria-label="Valeur maximale"><option value="">Toutes valeurs</option>${[5, 8, 10, 12, 15, 20].map(v => `<option value="${v}" ${String(F.maxPrice) === String(v) ? 'selected' : ''}>≤ ${v} M</option>`).join('')}</select>
        <select name="sort" aria-label="Tri">
          ${[['price-desc', 'Prix décroissant'], ['price-asc', 'Prix croissant'], ['points', 'Points saison'], ['value', 'Rapport points/prix'], ['name', 'Nom']].map(([v, l]) => `<option value="${v}" ${F.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
    </form>
    <div id="mlist">${listHtml(L)}</div>`;
  },
  mount(root, ctx) {
    const form = root.querySelector('#mercato-filters');
    const refresh = () => { root.querySelector('#mlist').innerHTML = listHtml(ctx.store.league()); };
    form.addEventListener('input', e => { const t = e.target; if (t.name) F[t.name] = t.value; refresh(); });
  },
  actions: {
    ...tradeActions(),
    'm-gender': (el, c) => { F.gender = el.dataset.v; c.rerender(); },
  },
};
