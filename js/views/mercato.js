import { esc, fmtM, fmtPts, normName } from '../core/utils.js';
import { NATIONS } from '../core/defaults.js';
import { icon, avatar, flag, empty, trend, lastResultsMini, countdownEl, demoBadge } from '../ui.js';
import { tradeActions, tradeButton } from './athlete-modal.js';

const F = { q: '', gender: '', nation: '', maxPrice: '', sort: 'price-desc', onlyAvailable: false };

function filtered(L) {
  const q = normName(F.q);
  let list = L.athleteList.filter(a =>
    (!q || normName(a.name).includes(q)) &&
    (!F.gender || a.gender === F.gender) &&
    (!F.nation || a.nation === F.nation) &&
    (!F.maxPrice || Number(a.price) <= Number(F.maxPrice)) &&
    (!F.onlyAvailable || a.active !== false) &&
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

function listHtml(L) {
  const list = filtered(L);
  const me = L.me;
  if (!L.athleteList.length) return empty('Aucun biathlète', 'L\'administrateur doit d\'abord saisir les biathlètes de la saison.');
  if (!list.length) return empty('Aucun résultat', 'Modifiez vos filtres de recherche.');
  return `<p class="muted small">${list.length} biathlète(s)</p><div class="ath-list">${list.map(a => {
    const st = L.stats[a.id] || {};
    const owned = me?.roster.some(x => x.id === a.id);
    const btn = tradeButton(L, a, true);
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

// Sélection préparée pendant la fermeture du mercato
function selectionCard(L) {
  const me = L.me, d = L.draft;
  if (!me || (!d.buy.length && !d.sell.length)) return L.mercato.open || !me ? '' : `<p class="hint">${icon('info', 15)} Mercato fermé : sélectionnez dès maintenant les biathlètes à recruter ou à vendre. Vous validerez votre sélection à l'ouverture du mercato.</p>`;
  const A = id => L.athletes[id] ? { id, ...L.athletes[id] } : null;
  const buys = d.buy.map(A).filter(Boolean), sells = d.sell.map(A).filter(Boolean);
  const budget = me.budget + sells.reduce((s, a) => s + Number(a.price), 0) - buys.reduce((s, a) => s + Number(a.price), 0);
  const count = g => me.roster.filter(x => x.athlete?.gender === g && !d.sell.includes(x.id)).length + buys.filter(a => a.gender === g).length;
  const men = count('M'), women = count('F');
  const problems = [budget < -1e-9 && 'budget dépassé', men > L.settings.maxMen && `${men} hommes`, women > L.settings.maxWomen && `${women} femmes`].filter(Boolean);
  const line = (a, kind) => `<li><span class="grow">${kind === 'buy' ? '<span class="pos">+</span>' : '<span class="neg">−</span>'} ${esc(a.name)} <span class="muted small">${flag(a.nation)}</span></span><b>${fmtM(a.price)}</b><button class="icon-btn sm" data-action="${kind === 'buy' ? 'draft-buy' : 'draft-sell'}" data-id="${esc(a.id)}" aria-label="Retirer">${icon('close', 16)}</button></li>`;
  return `<div class="card selection-card">
    <div class="card-head"><h2>Ma sélection</h2><button class="link" data-action="draft-clear">Tout effacer</button></div>
    <ul class="sel-list">${sells.map(a => line(a, 'sell')).join('')}${buys.map(a => line(a, 'buy')).join('')}</ul>
    <div class="mini-stats"><span>Budget après <b class="${budget < 0 ? 'neg' : ''}">${fmtM(budget)}</b></span><span>Hommes <b>${men}/${L.settings.maxMen}</b></span><span>Femmes <b>${women}/${L.settings.maxWomen}</b></span></div>
    ${problems.length ? `<p class="hint warn">${icon('info', 15)} À ajuster : ${problems.join(', ')}.</p>` : ''}
    <button class="btn primary block" data-action="draft-commit" ${L.mercato.open ? '' : 'disabled'}>${L.mercato.open ? 'Valider ma sélection' : `Validation à l'ouverture du mercato${L.mercato.nextOpen ? ` · ${countdownEl(L.mercato.nextOpen, L.now)}` : ''}`}</button>
    <p class="muted small">Prix indicatifs : la validation se fait aux prix du moment.</p>
  </div>`;
}

export default {
  render({ L }, params) {
    if (params.query?.g && !F._fromQuery) { F.gender = params.query.g; F._fromQuery = true; }
    const me = L.me;
    const nations = [...new Set(L.athleteList.map(a => a.nation))].sort();
    return `
    <section class="page-head"><div><p class="eyebrow">Mercato ${demoBadge(L)}</p><h1>Recrutement</h1></div></section>
    ${L.me && L.mercato.open && L.me.firstTeamAt === null && !L.me.hasSold ? `<div class="card first-team"><h2>Bienvenue ! Composez votre équipe</h2>
      <p>Recrutez <b>${L.settings.maxMen} hommes et ${L.settings.maxWomen} femmes</b> avec votre budget pour accéder au reste de l'application.</p>
      <div class="ft-bar"><span style="width:${Math.round((L.me.men + L.me.women) / (L.settings.maxMen + L.settings.maxWomen) * 100)}%"></span></div>
      <p class="muted small keep">${L.me.men}/${L.settings.maxMen} hommes · ${L.me.women}/${L.settings.maxWomen} femmes · budget restant ${fmtM(L.me.budget)}</p></div>` : ''}
    <div class="mercato-bar card">
      <div class="mercato-state ${L.mercato.open ? 'open' : 'closed'}"><span class="dot"></span><b>${L.mercato.open ? 'Mercato ouvert' : 'Mercato fermé'}</b>
        <span class="muted small">${esc(L.mercato.label)}${L.mercato.open && L.mercato.until ? ` · fermeture dans ${countdownEl(L.mercato.until, L.now)}` : ''}${!L.mercato.open && L.mercato.nextOpen ? ` · réouverture dans ${countdownEl(L.mercato.nextOpen, L.now)}` : ''}</span>
        ${L.mercato.open && L.transfers.limit ? `<span class="transfers-left ${L.transfers.left === 0 ? 'none' : ''}">${L.transfers.unlimited ? 'Transferts illimités pendant cette ouverture' : `${L.transfers.left} transfert${L.transfers.left > 1 ? 's' : ''} restant${L.transfers.left > 1 ? 's' : ''} sur ${L.transfers.limit}`}</span>` : ''}</div>
      ${me ? `<div class="mini-stats"><span>Budget <b>${fmtM(me.budget)}</b></span><span>Hommes <b>${me.men}/${L.settings.maxMen}</b></span><span>Femmes <b>${me.women}/${L.settings.maxWomen}</b></span></div>` : ''}
    </div>
    ${selectionCard(L)}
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
    'draft-clear': (el, c) => c.store.clearDraft(),
    'draft-commit': async (el, c) => {
      el.disabled = true;
      const { done, failed } = await c.store.commitDraft();
      if (failed.length) c.toast(`${done.length} opération(s) validée(s). Refusé : ${failed.map(f => `${c.L.athletes[f.id]?.name || f.id} (${f.msg})`).join(', ')}`, 'error');
      else c.toast(`Sélection validée : ${done.length} opération(s).`);
    },
  },
};
