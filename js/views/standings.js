import { esc, fmtM, fmtPts, fmtDate } from '../core/utils.js';
import { swBadge, icon, gageFields, gageFromForm, rankBadge, empty, demoBadge, lineChart, SERIES_COLORS, athleteName, raceTitle, avatar, flag } from '../ui.js';

let tab = 'general';

const TABS = [
  ['general', 'Général'], ['fantasy', 'Fantasy'], ['pred', 'Pronostics'], ['races', 'Par course'],
];

const KEY = { general: 'general', fantasy: 'fantasy', pred: 'predMoney', budget: 'budget' };
const LISTS = { general: 'byGeneral', fantasy: 'byFantasy', pred: 'byPred', budget: 'byBudget' };
// Mini-compétition des Championnats du monde : points Fantasy + gains des courses des Mondiaux
function worlds(L) {
  const ids = new Set(L.championshipRaces.map(r => r.id));
  const list = L.participants.map(p => {
    let f = 0, m = 0;
    for (const x of p.raceScores) if (ids.has(x.raceId)) { f += x.fantasy; m += x.predMoney; }
    return { ...p, wch: Math.round((f + m * Number(L.settings.generalPredictionWeight || 0)) * 10) / 10, wchF: Math.round(f * 10) / 10, wchM: Math.round(m * 10) / 10 };
  }).sort((a, b) => b.wch - a.wch);
  list.forEach((p, i) => { p.rank_wch = i > 0 && list[i - 1].wch === p.wch ? list[i - 1].rank_wch : i + 1; });
  return list;
}
const list3 = (L, t) => t === 'races' ? [] : t === 'worlds' ? worlds(L).slice(0, 3).map(p => ({ p, fmt: fmtPts(p.wch) + ' pts' })) : L[LISTS[t]].slice(0, 3).map(p => ({ p, v: p[KEY[t]], fmt: t === 'pred' ? fmtM(p[KEY[t]], true) : fmtPts(p[KEY[t]]) + ' pts' }));
function podium(top, medals = false) {
  if (top.length < 2) return '';
  const step = (x, n) => x ? `<div class="podium-step p${n}"><span class="who">${medals ? ['', '🥇 ', '🥈 ', '🥉 '][n] : ''}${esc(x.p.name)}</span><span class="pts">${x.fmt}</span><div class="podium-block">${n}</div></div>` : '<div></div>';
  return `<div class="card"><div class="podium">${step(top[1], 2)}${step(top[0], 1)}${step(top[2], 3)}</div></div>`;
}

// Gage du dernier : propositions des joueurs puis choix final après le Grand-Bornand
function gageCard(L) {
  const g = L.gage;
  const last = L.byGeneral.length > 1 ? L.byGeneral[L.byGeneral.length - 1] : null;
  const mine = L.me?.gage;
  if (g.final) return `<div class="card gage-card"><div class="card-head"><h2>Gage du dernier</h2><span class="badge">Choix final</span></div>
    <p class="gage-final">${esc(g.final)}</p>
    ${last ? `<p class="muted small">Lanterne rouge actuelle : <b>${esc(last.name)}</b>. Le dernier du classement général en fin de saison relèvera ce gage.</p>` : ''}</div>`;
  return `<div class="card gage-card"><div class="card-head"><h2>Gage du dernier</h2><span class="muted small">choix final après le Grand-Bornand</span></div>
    ${g.proposals.length ? `<ol class="leader">${g.proposals.map(x => `<li><span class="grow">${esc(x.text)}<br><span class="muted small">${x.who.map(esc).join(', ')}</span></span><b>${x.votes} vote${x.votes > 1 ? 's' : ''}</b></li>`).join('')}</ol>` : '<p class="muted small">Aucune proposition pour l\'instant.</p>'}
    ${L.me ? `<details class="gage-edit" ${mine ? '' : 'open'}><summary>${mine ? 'Modifier ma proposition' : 'Proposer un gage'}</summary>
      <form data-submit="gage" class="stack">${gageFields(mine, g.proposals)}<button class="btn primary" type="submit">Enregistrer</button></form></details>` : ''}</div>`;
}

export default {
  render({ L }) {
    const meId = L.me?.uid;
    const W = L.settings.generalPredictionWeight;
    const table = (list, cols) => list.length ? `<div class="table-wrap"><table class="table standings"><thead><tr><th>#</th><th>Participant</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead><tbody>
      ${list.map(p => `<tr class="${p.uid === meId ? 'me' : ''}"><td>${rankBadge(p[cols[0][2]])}</td><td><button class="link-row" data-action="see-team" data-uid="${esc(p.uid)}"><b>${esc(p.name)}</b>${p.isBot ? ' <span class="badge demo">DÉMO</span>' : ''}<span class="muted small see-team">Voir l'équipe ›</span></button></td>${cols.map(c => `<td class="num">${c[1](p)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>` : empty('Aucun participant');

    const tabs = L.championshipRaces.length ? [...TABS, ['worlds', 'Mondiaux']] : TABS;
    if (!tabs.some(([k]) => k === tab)) tab = 'general';
    let body = '';
    if (tab === 'worlds') {
      const stage = L.stageList.find(st => st.championship);
      body = `<div class="worlds-head"><span class="medal-row">🥇🥈🥉</span><div><b>Championnats du monde${stage ? ` · ${esc(stage.location || '')}` : ''}</b><p class="muted small">Points Fantasy ×${esc(L.settings.championshipCoef)} et gains de pronostics ×${esc(L.settings.championshipPredCoef)} sur les courses des Mondiaux. Le premier est sacré champion du monde de la ligue.</p></div></div>`
        + table(worlds(L), [['Total', p => `<b>${fmtPts(p.wch)}</b>`, 'rank_wch'], ['Fantasy', p => fmtPts(p.wchF)], ['Pronos', p => fmtM(p.wchM, true)]]);
    }
    if (tab === 'general') body = table(L.byGeneral, [['Total', p => `<b>${fmtPts(p.general)}</b>`, 'rank_general'], ['Fantasy', p => fmtPts(p.fantasy)], ['Pronos', p => fmtM(p.predMoney, true)]])
      + `<p class="muted small">Total = points Fantasy + gains de pronostics × ${W} (coefficient réglable par l'administrateur).</p>`;
    if (tab === 'fantasy') body = table(L.byFantasy, [['Points', p => `<b>${fmtPts(p.fantasy)}</b>`, 'rank_fantasy'], ['Valeur équipe', p => fmtM(p.teamValue)]]);
    if (tab === 'pred') body = table(L.byPred, [['Gains', p => `<b class="pos">${fmtM(p.predMoney, true)}</b>`, 'rank_predMoney'], ['Bons pronos', p => p.predHits], ['Courses', p => p.predCount]]);
    if (tab === 'races') {
      // Points de chaque joueur à chaque course (de la plus récente à la plus ancienne)
      const races = L.validatedRaces.slice().reverse();
      body = races.length ? races.map(r => {
        const rows = L.participants.map(p => ({ p, u: L.scores[r.id]?.users?.[p.uid] })).sort((a, b) => (b.u?.fantasy || 0) - (a.u?.fantasy || 0));
        return `<div class="race-pts"><div class="race-pts-head"><b>${esc(raceTitle(r))}</b><span class="muted small">${esc(fmtDate(r.start))}</span></div>
          <ol class="leader">${rows.map(({ p, u }, i) => `<li class="${p.uid === meId ? 'me' : ''}">${rankBadge(i + 1)}<span class="grow">${esc(p.name)}</span>${u?.predMoney ? `<span class="muted small">+${fmtM(u.predMoney)} pronos</span>` : ''}<b>${fmtPts(u?.fantasy || 0)} pts</b></li>`).join('')}</ol></div>`;
      }).join('') : empty('Aucune course validée', 'Les points de chaque joueur apparaîtront après chaque course.');
    }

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
    <div class="seg tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" data-action="tab" data-v="${k}">${l}</button>`).join('')}</div>
    ${podium(list3(L, tab), tab === 'worlds')}
    <div class="card">${body}</div>
    ${gageCard(L)}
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
    'see-team': (el, c) => {
      const L = c.L, p = L.participants.find(x => x.uid === el.dataset.uid);
      if (!p) return;
      const row = x => { const a = L.athletes[x.id] ? { id: x.id, ...L.athletes[x.id] } : null; return `<li class="tm-row">${avatar(a, 34)}<span class="grow"><b>${esc(a?.name || x.id)}</b>${swBadge(L, p.uid, x.id)}<br><span class="muted small">${flag(a?.nation)} ${esc(a?.nation || '')} · ${fmtPts(p.athletePts[x.id] || 0)} pts pour ${esc(p.name)}</span></span><b>${fmtM(a?.price)}</b></li>`; };
      const by = g => p.roster.filter(x => L.athletes[x.id]?.gender === g);
      const sec = (g, l) => `<h3>${l} <span class="muted small">${by(g).length}/${g === 'M' ? L.settings.maxMen : L.settings.maxWomen}</span></h3>${by(g).length ? `<ol class="leader">${by(g).map(row).join('')}</ol>` : '<p class="muted">Aucun biathlète.</p>'}`;
      c.openModal(`<h2>Équipe de ${esc(p.name)}</h2>
        <div class="pred-summary"><div><span class="muted small">Classement</span><b>${p.rank_general}e · ${fmtPts(p.general)} pts</b></div><div><span class="muted small">Valeur de l'équipe</span><b>${fmtM(p.teamValue)}</b></div></div>
        ${sec('M', 'Hommes')}${sec('F', 'Femmes')}`);
    },
  },
  submits: {
    gage: (f, fd, btn, c) => c.run(() => c.store.saveGage(gageFromForm(fd)), 'Proposition de gage enregistrée.', btn),
  },
};
