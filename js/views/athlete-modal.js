// Fiche détaillée d'un biathlète (modale), partagée par Mercato et Mon équipe.
import { esc, fmtM, fmtPts, fmtDate } from '../core/utils.js';
import { NATIONS, FORMATS } from '../core/defaults.js';
import { avatar, flag, stat, lineChart, priceSeries, trend, genderTag, raceTitle } from '../ui.js';

// Bouton d'achat / de vente. Mercato fermé : on prépare une sélection, validée à l'ouverture.
export function tradeButton(L, a, sm = false) {
  const me = L.me; if (!me || !a) return '';
  const owned = me.roster.some(x => x.id === a.id);
  const cls = sm ? 'btn sm' : 'btn';
  if (!L.mercato.open) {
    const inBuy = L.draft.buy.includes(a.id), inSell = L.draft.sell.includes(a.id);
    if (owned) return `<button class="${cls} ${inSell ? 'danger' : 'ghost'}" data-action="draft-sell" data-id="${esc(a.id)}" aria-pressed="${inSell}">${inSell ? 'Vente prévue' : 'Prévoir la vente'}</button>`;
    return `<button class="${cls} ${inBuy ? 'primary' : 'ghost'}" data-action="draft-buy" data-id="${esc(a.id)}" aria-pressed="${inBuy}" ${a.active === false ? 'disabled' : ''}>${inBuy ? 'Sélectionné' : 'Sélectionner'}</button>`;
  }
  if (owned) return `<button class="${cls} danger" data-action="sell" data-id="${esc(a.id)}">Vendre${sm ? '' : ' ' + fmtM(a.price)}</button>`;
  const full = a.gender === 'M' ? me.men >= L.settings.maxMen : me.women >= L.settings.maxWomen;
  const tooExpensive = Number(a.price) > me.budget + 1e-9;
  return `<button class="${cls} primary" data-action="buy" data-id="${esc(a.id)}" ${full || tooExpensive || a.active === false ? 'disabled' : ''} title="${full ? 'Effectif complet' : tooExpensive ? 'Budget insuffisant' : ''}">Acheter${sm ? '' : ' ' + fmtM(a.price)}</button>`;
}

export function athleteModalHtml(L, id) {
  const a = L.athletes[id];
  if (!a) return '<p>Biathlète introuvable.</p>';
  const s = L.stats[id] || {};
  const me = L.me;
  const owned = me?.roster.some(x => x.id === id);
  const history = priceSeries(a.history);
  const rows = (s.last || []).map(x => {
    const r = L.races[x.raceId];
    return `<tr><td>${esc(fmtDate(x.start, { day: 'numeric', month: 'short' }))}</td><td>${esc(r ? raceTitle({ ...r }) : FORMATS[x.format]?.label || '')}</td><td class="num">${x.rank ? x.rank + 'e' : '—'}</td><td class="num"><b>${fmtPts(x.pts)}</b></td></tr>`;
  }).join('');
  return `
    <div class="ath-head">
      ${avatar(a, 64)}
      <div><h2>${esc(a.name)}</h2><p class="muted">${flag(a.nation)} ${esc(NATIONS[a.nation] || a.nation)} · ${genderTag(a.gender)} ${a.active === false ? '<span class="badge muted-b">Indisponible</span>' : ''}</p></div>
    </div>
    <div class="stats-grid sm">
      ${stat('Prix actuel', fmtM(a.price), trend(a.history), 'blue')}
      ${stat('Points saison', fmtPts(s.points || 0), `${s.races || 0} course(s)`)}
      ${stat('Victoires / podiums', `${s.wins || 0} / ${s.podiums || 0}`, `${s.top10 || 0} top 10`)}
      ${stat('Fautes moy.', s.avgMisses ?? '—', `Recruté par ${s.owners || 0} participant(s)`)}
    </div>
    <h3>Évolution de la valeur</h3>
    ${lineChart([{ name: 'Valeur', color: '#4c8dff', points: history }], { height: 150, yFormat: v => fmtM(v) })}
    <h3>Dernières performances</h3>
    ${rows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Course</th><th class="num">Rang</th><th class="num">Pts</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Aucune course validée pour le moment.</p>'}
    <div class="row end sticky-actions">
      ${tradeButton(L, { id, ...a })}
    </div>
    ${!L.mercato.open && me ? '<p class="muted small right">Mercato fermé : préparez votre sélection, vous la validerez à l\'ouverture.</p>' : ''}`;
}

export function tradeActions(ctx) {
  return {
    buy: async (el, c) => {
      const a = c.L.athletes[el.dataset.id];
      await c.run(() => c.store.buy(el.dataset.id), `${a?.name || 'Biathlète'} rejoint votre équipe.`, el);
      if (el.closest('.modal')) c.closeModal();
    },
    sell: async (el, c) => {
      const a = c.L.athletes[el.dataset.id];
      if (!(await c.confirmBox(`Vendre <b>${esc(a?.name)}</b> pour <b>${fmtM(a?.price)}</b> ?`, { ok: 'Vendre', danger: true }))) return;
      await c.run(() => c.store.sell(el.dataset.id), `${a?.name || 'Biathlète'} vendu.`);
      if (el.closest('.modal')) c.closeModal();
    },
    'draft-buy': (el, c) => { c.store.toggleDraft('buy', el.dataset.id); if (el.closest('.modal')) c.closeModal(); },
    'draft-sell': (el, c) => { c.store.toggleDraft('sell', el.dataset.id); if (el.closest('.modal')) c.closeModal(); },
    'open-athlete': (el, c) => c.openModal(athleteModalHtml(c.L, el.dataset.id), { actions: tradeActions() }),
  };
}
