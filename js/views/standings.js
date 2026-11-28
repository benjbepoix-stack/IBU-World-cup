import { esc, fmtM, fmtPts, fmtDate } from '../core/utils.js';
import { icon, rankBadge, empty, demoBadge, lineChart, SERIES_COLORS, athleteName, raceTitle, avatar, flag } from '../ui.js';

let tab = 'general';

const TABS = [
  ['general', 'Général'], ['fantasy', 'Fantasy'], ['pred', 'Pronostics'], ['budget', 'Budgets'],
];

const KEY = { general: 'general', fantasy: 'fantasy', pred: 'predMoney', budget: 'budget' };
const LISTS = { general: 'byGeneral', fantasy: 'byFantasy', pred: 'byPred', budget: 'byBudget' };
const list3 = (L, t) => L[LISTS[t]].slice(0, 3).map(p => ({ p, v: p[KEY[t]], fmt: t === 'pred' || t === 'budget' ? fmtM(p[KEY[t]], t === 'pred') : fmtPts(p[KEY[t]]) + ' pts' }));
function podium(top) {
  if (top.length < 2) return '';
  const step = (x, n) => x ? `<div class="podium-step p${n}"><span class="who">${esc(x.p.name)}</span><span class="pts">${x.fmt}</span><div class="podium-block">${n}</div></div>` : '<div></div>';
  return `<div class="card"><div class="podium">${step(top[1], 2)}${step(top[0], 1)}${step(top[2], 3)}</div></div>`;
}

export default {
  render({ L }) {
    const meId = L.me?.uid;
    const W = L.settings.generalPredictionWeight;
    const table = (list, cols) => list.length ? `<div class="table-wrap"><table class="table standings"><thead><tr><th>#</th><th>Participant</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead><tbody>
      ${list.map(p => `<tr class="${p.uid === meId ? 'me' : ''}"><td>${rankBadge(p[cols[0][2]])}</td><td><b>${esc(p.name)}</b>${p.isBot ? ' <span class="badge demo">DÉMO</span>' : ''}</td>${cols.map(c => `<td class="num">${c[1](p)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>` : empty('Aucun participant');

    let body = '';
    if (tab === 'general') body = table(L.byGeneral, [['Total', p => `<b>${fmtPts(p.general)}</b>`, 'rank_general'], ['Fantasy', p => fmtPts(p.fantasy)], ['Pronos', p => fmtM(p.predMoney, true)]])
      + `<p class="muted small">Total = points Fantasy + gains de pronostics × ${W} (coefficient réglable par l'administrateur).</p>`;
    if (tab === 'fantasy') body = table(L.byFantasy, [['Points', p => `<b>${fmtPts(p.fantasy)}</b>`, 'rank_fantasy'], ['Valeur équipe', p => fmtM(p.teamValue)]]);
    if (tab === 'pred') body = table(L.byPred, [['Gains', p => `<b class="pos">${fmtM(p.predMoney, true)}</b>`, 'rank_predMoney'], ['Bons pronos', p => p.predHits], ['Courses', p => p.predCount]]);
    if (tab === 'budget') body = table(L.byBudget, [['Budget', p => `<b>${fmtM(p.budget)}</b>`, 'rank_budget'], ['Valeur équipe', p => fmtM(p.teamValue)], ['Patrimoine', p => fmtM(p.budget + p.teamValue)]]);

    const top = L.byGeneral.slice(0, 5);
    const chart = L.validatedRaces.length > 1 ? lineChart(top.map((p, i) => ({ name: p.name, color: SERIES_COLORS[i % SERIES_COLORS.length], points: p.series })), {}) : '<div class="chart-empty">La courbe apparaîtra après au moins deux courses validées.</div>';

    // Meilleures équipes (valeur) et meilleures performances individuelles
    const bestTeams = L.byValue.slice(0, 5);
    const perfs = [];
    for (const r of L.validatedRaces) for (const [id, v] of Object.entries(L.scores[r.id]?.athletes || {})) perfs.push({ id, v: v.total, r });
    perfs.sort((a, b) => b.v - a.v);
    const userPerfs = [];
    for (const r of L.validatedRaces) for (const p of L.participants) { const u = L.scores[r.id]?.users?.[p.uid]; if (u) userPerfs.push({ p, v: u.fantasy, r }); }
    userPerfs.sort((a, b) => b.v - a.v);
    const topAth = L.athleteList.map(a => ({ a, s: L.stats[a.id] })).filter(x => x.s?.points).sort((x, y) => y.s.points - x.s.points).slice(0, 5);

    return `
    <section class="page-head"><div><p class="eyebrow">Classements ${demoBadge(L)}</p><h1>${esc(L.settings.leagueName)}</h1></div></section>
    <div class="seg tabs">${TABS.map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" data-action="tab" data-v="${k}">${l}</button>`).join('')}</div>
    ${podium(list3(L, tab))}
    <div class="card">${body}</div>
    <div class="card"><div class="card-head"><h2>${icon('bolt')} Progression du top 5</h2></div>${chart}</div>
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Meilleures équipes</h2><span class="muted small">par valeur marchande</span></div>
        ${bestTeams.length ? `<ol class="leader">${bestTeams.map((p, i) => `<li>${rankBadge(i + 1)}<span class="grow">${esc(p.name)}</span><b>${fmtM(p.teamValue)}</b></li>`).join('')}</ol>` : empty('Aucune équipe')}</div>
      <div class="card"><div class="card-head"><h2>Biathlètes les plus rentables</h2><span class="muted small">points saison</span></div>
        ${topAth.length ? `<ol class="leader">${topAth.map((x, i) => `<li>${rankBadge(i + 1)}${avatar(x.a, 28)}<span class="grow">${esc(x.a.name)} ${flag(x.a.nation)}</span><b>${fmtPts(x.s.points)}</b></li>`).join('')}</ol>` : empty('Aucune course validée')}</div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Meilleures performances individuelles</h2></div>
        ${perfs.length ? `<ol class="leader">${perfs.slice(0, 5).map((x, i) => `<li>${rankBadge(i + 1)}<span class="grow">${athleteName(L, x.id)}<br><span class="muted small">${esc(raceTitle(x.r))} · ${esc(fmtDate(x.r.start, { day: 'numeric', month: 'short' }))}</span></span><b>${fmtPts(x.v)}</b></li>`).join('')}</ol>` : empty('Aucune course validée')}</div>
      <div class="card"><div class="card-head"><h2>Meilleurs scores d'une course</h2><span class="muted small">participants</span></div>
        ${userPerfs.length ? `<ol class="leader">${userPerfs.slice(0, 5).map((x, i) => `<li>${rankBadge(i + 1)}<span class="grow">${esc(x.p.name)}<br><span class="muted small">${esc(raceTitle(x.r))} · ${esc(fmtDate(x.r.start, { day: 'numeric', month: 'short' }))}</span></span><b>${fmtPts(x.v)}</b></li>`).join('')}</ol>` : empty('Aucune course validée')}</div>
    </div>`;
  },
  actions: {
    tab: (el, c) => { tab = el.dataset.v; c.rerender(); },
  },
};
