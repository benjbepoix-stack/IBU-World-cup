import { esc, fmtM, fmtPts, normName } from '../core/utils.js';
import { NATIONS } from '../core/defaults.js';
import { icon, avatar, flag, empty, trend, lastResultsMini, countdownEl, demoBadge } from '../ui.js';
import { tradeActions, tradeButton } from './athlete-modal.js';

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

function listHtml(L) {
  const list = filtered(L);
  const me = L.me;
  if (!L.athleteList.length) return empty('Aucun biathlète', 'L\'administrateur doit d\'abord saisir les biathlètes de la saison.');
  if (!list.length) return F.mine && !me?.roster.length ? empty('Aucun biathlète acheté', 'Votre équipe est encore vide.') : empty('Aucun résultat', 'Modifiez vos filtres de recherche.');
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

// Mercato fermé : on ne prépare plus de sélection, on attend la réouverture.
function selectionCard(L) {
  if (L.mercato.open || !L.me) return '';
  return `<p class="hint">${icon('info', 15)} Mercato fermé : les achats et les ventes reprendront à l'ouverture${L.mercato.nextOpen ? ` (dans ${countdownEl(L.mercato.nextOpen, L.now)})` : ''}.</p>`;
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

export default {
  render({ L }, params) {
    if (params.query?.g && !F._fromQuery) { F.gender = params.query.g; F._fromQuery = true; }
    const me = L.me;
    const nations = [...new Set(L.athleteList.map(a => a.nation))].sort();
    return `
    <section class="page-head"><div><p class="eyebrow">Mercato ${demoBadge(L)}</p><h1>Recrutement</h1></div></section>
    ${L.me && L.mercato.open && L.me.firstTeamAt === null ? `<div class="card first-team"><h2>Bienvenue ! Composez votre équipe</h2>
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
    'm-gender': (el, c) => { F.gender = el.dataset.v; c.rerender(); },
    'm-mine': (el, c) => {
      F.mine = !F.mine; c.rerender();
      const list = document.querySelector('#mlist');
      if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
    },
  },
};
