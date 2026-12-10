import { gageText } from '../core/defaults.js';
import { esc, fmtM, fmtPts, fmtDate, round1 } from '../core/utils.js';
import { countKey } from '../core/fx.js';
import { globesLiveHtml } from './globes-live.js';
import { swBadge, icon, gageFields, gageFromForm, rankBadge, picto, empty, demoBadge, lineChart, SERIES_COLORS, raceTitle, stageTitle, avatar, userAvatar, flag, badgesHtml, stageHistoryHtml } from '../ui.js';

let tab = 'general';

const TABS = [
  ['general', 'Général'], ['fantasy', 'Fantasy'], ['pred', 'Pronostics'],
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
// Évolution depuis l'étape précédente : rang au général sans la dernière étape terminée
function moves(L) {
  const order = [...new Set(L.validatedRaces.map(r => r.stageId || r.id))];
  if (order.length < 2) return {};
  const last = order[order.length - 1], w = Number(L.settings.generalPredictionWeight || 0);
  const ids = new Set(L.validatedRaces.filter(r => (r.stageId || r.id) === last).map(r => r.id));
  const prev = L.participants.map(p => { let g = p.general; for (const x of p.raceScores || []) if (ids.has(x.raceId)) g -= (x.fantasy || 0) + (x.predMoney || 0) * w; return { uid: p.uid, g }; }).sort((a, b) => b.g - a.g);
  const out = {}; prev.forEach((x, i) => { const now = L.participants.find(p => p.uid === x.uid)?.rank_general; if (now) out[x.uid] = (i + 1) - now; });
  return out;
}
const moveHtml = (d, uid) => !d ? '' : `<span class="st-mv ${d > 0 ? 'up' : d < 0 ? 'down' : 'eq'}" data-pop="mv-${esc(uid)}" data-v="${d}">${d > 0 ? '▲' + d : d < 0 ? '▼' + (-d) : ''}</span>`;

// Gage du dernier : propositions des joueurs (classées par votes) puis choix final après le Grand-Bornand
function gageCard(L) {
  const g = L.gage;
  const last = L.byGeneral.length > 1 ? L.byGeneral[L.byGeneral.length - 1] : null;
  const mineText = gageText(L.me?.gage).toLowerCase();
  const lantern = last ? `<div class="gage-lantern">${userAvatar(last, 34)}<span class="grow"><small>Lanterne rouge actuelle</small><b>${esc(last.name)}</b></span><span class="gage-rank">${last.rank_general}<sup>e</sup></span></div>` : '';
  const head = sub => `<div class="card-head"><h2>${picto('aim', { size: 22 })} Gage du dernier</h2>${sub}</div>`;
  if (g.final) return `<div class="card gage-card">${head('<span class="badge gold">Choix final</span>')}
    <div class="gage-final-box"><small>Le dernier du classement général en fin de saison devra</small><p class="gage-final">${esc(g.final)}</p></div>
    ${lantern}</div>`;
  const total = g.proposals.reduce((n, x) => n + x.votes, 0) || 1;
  const stack = vs => `<span class="gage-voters">${vs.slice(0, 5).map(p => userAvatar(p, 22)).join('')}${vs.length > 5 ? `<span class="more">+${vs.length - 5}</span>` : ''}</span>`;
  const props = g.proposals.length ? `<ol class="gage-list">${g.proposals.map((x, i) => {
    const mine = x.text.toLowerCase() === mineText;
    return `<li class="${mine ? 'mine' : ''} ${i === 0 ? 'lead' : ''}">
      <span class="gage-pos">${i + 1}</span>
      <span class="grow"><span class="gage-title"><b>${esc(x.text)}</b>${mine ? ' <span class="badge ok">Mon choix</span>' : ''}</span>
        <span class="gage-bar"><span style="width:${Math.round(x.votes / total * 100)}%"></span></span>
        <span class="gage-meta">${stack(x.voters || [])}<span class="muted small" title="${esc(x.who.join(', '))}">${x.votes} vote${x.votes > 1 ? 's' : ''}</span></span></span>
    </li>`;
  }).join('')}</ol>` : '<p class="muted small keep">Aucune proposition pour l\'instant. Lancez la première !</p>';
  return `<div class="card gage-card">${head('<span class="muted small">choix final après le Grand-Bornand</span>')}
    ${lantern}
    ${props}
    ${L.me ? `<details class="gage-edit"><summary>${icon(mineText ? 'edit' : 'plus', 16)} ${mineText ? 'Changer mon vote' : 'Proposer ou voter pour un gage'}</summary>
      <form data-submit="gage" class="stack">${gageFields(L.me?.gage, g.proposals)}<button class="btn primary" type="submit">Enregistrer</button></form></details>` : ''}</div>`;
}

// Progression du top 5 : total général cumulé à la fin de chaque étape (un point par étape, départ à 0).
function progressChart(L, top) {
  const stageOf = new Map(L.validatedRaces.map(r => [r.id, r.stageId || r.id]));
  const order = [...new Set(L.validatedRaces.map(r => r.stageId || r.id))];
  if (order.length < 1 || !top.length) return '<div class="chart-empty">La courbe apparaîtra après la première étape terminée.</div>';
  const w = Number(L.settings.generalPredictionWeight || 0);
  const names = order.map(id => { const s = L.stageList.find(x => x.id === id); return s ? stageTitle(s) : 'Étape'; });
  const short = n => order.length > 5 && n.length > 7 ? n.slice(0, 6) + '.' : n;
  const xTicks = [{ x: 0, label: 'Début' }, ...names.map((n, i) => ({ x: i + 1, label: short(n) }))];
  const series = top.map((p, i) => {
    const per = new Map();
    for (const x of p.raceScores || []) { const k = stageOf.get(x.raceId); per.set(k, (per.get(k) || 0) + (x.fantasy || 0) + (x.predMoney || 0) * w); }
    let cum = 0;
    return { name: p.name, color: SERIES_COLORS[i % SERIES_COLORS.length], points: [{ x: 0, y: 0 }, ...order.map((k, j) => ({ x: j + 1, y: Math.round((cum += per.get(k) || 0) * 10) / 10 }))] };
  });
  return lineChart(series, { xTicks, dots: true, ...(window.matchMedia?.('(min-width: 960px)').matches ? { width: 720, height: 220 } : { width: 360, height: 200 }), yFormat: v => fmtPts(Math.round(v)) });
}

export default {
  render({ L }) {
    const meId = L.me?.uid;
    const W = L.settings.generalPredictionWeight;
    // Classement en liste compacte (pas de défilement horizontal) : valeur principale à droite, détail sous le nom
    const mv = tab === 'general' ? moves(L) : {};
    const table = (list, cols, gapOf) => list.length ? `<ol class="st-list">
      ${list.map((p, i) => `<li class="${p.uid === meId ? 'me' : ''}"><button class="st-row" data-action="see-team" data-uid="${esc(p.uid)}">
        <span class="st-rank">${rankBadge(p[cols[0][2]], tab === 'worlds' ? 'worlds' : 'season')}${moveHtml(mv[p.uid], p.uid)}</span>${userAvatar(p, 30)}
        <span class="st-who"><b>${esc(p.name)}${p.isBot ? ' <span class="badge demo">DÉMO</span>' : ''}</b>${cols.length > 1 ? `<small>${cols.slice(1).map(c => { const v = c[1](p); return v === '' ? '' : v + (c[0] ? ' ' + c[0] : ''); }).filter(Boolean).join(' · ')}</small>` : ''}</span>
        <span class="st-val">${cols[0][1](p)}${gapOf && i ? `<small class="st-gap">${gapOf(list[0], p)}</small>` : ''}</span></button></li>`).join('')}
    </ol>` : empty('Aucun participant');
    const gap = k => (a, p) => '−' + fmtPts(Math.round((a[k] - p[k]) * 10) / 10);

    const tabs = [...TABS, ...(L.championshipRaces.length ? [['worlds', 'Mondiaux']] : []), ...(L.summer.stages.length ? [['summer', 'Été ☀️']] : [])];
    if (!tabs.some(([k]) => k === tab)) tab = 'general';
    let body = '';
    if (tab === 'worlds') {
      const stage = L.stageList.find(st => st.championship);
      body = `<div class="worlds-head"><span class="medal-row">${picto('trophy', { size: 30, chip: true })}</span><div><b>Championnats du monde${stage ? ` · ${esc(stage.location || '')}` : ''}</b><p class="muted small">Points Fantasy ×${esc(L.settings.championshipCoef)} et gains de pronostics ×${esc(L.settings.championshipPredCoef)} sur les courses des Mondiaux. Le premier est sacré champion du monde de la ligue.</p></div></div>`
        + table(worlds(L), [['Total', p => `<b>${fmtPts(p.wch)}</b>`, 'rank_wch'], ['pts', p => fmtPts(p.wchF)], ['', p => fmtM(p.wchM, true)]], gap('wch'));
    }
    if (tab === 'summer') {
      const S = L.summer, B = S.bonus && Object.keys(S.bonus).length ? S.bonus : S.bonusPreview;
      body = `<div class="worlds-head"><span class="medal-row">☀️</span><div><b>Classement d'été · ski-roues</b><p class="muted small">Gains des pronostics × ${W} + tir du jour pendant l'été. Le classement donne un bonus de budget pour l'hiver suivant : +${fmtM(L.settings.summerBonusFirst)} pour le 1er, puis ${fmtM(L.settings.summerBonusStep)} de moins par place (au moins ${fmtM(L.settings.summerBonusMin)} pour ceux qui ont joué).</p></div></div>`
        + table(S.ranking, [['Total', p => `<b>${fmtPts(p.pts)}</b>`, 'rank'], ['', p => p.played ? `pronos ${fmtM(p.money, true)}` : 'pas encore joué'], ['', p => p.played ? `bonus ${fmtM(B[p.uid] || 0, true)}` : '']]);
    }
    if (tab === 'general') body = table(L.byGeneral, [['Total', p => `<b ${countKey('g-' + p.uid, round1(p.general))}>${fmtPts(p.general)}</b>`, 'rank_general'], ['pts', p => fmtPts(p.fantasy)], ['', p => fmtM(p.predMoney, true)]], gap('general'))
      + `<p class="muted small">Total = points Fantasy + gains de pronostics × ${W} (coefficient réglable par l'administrateur).</p>`;
    if (tab === 'fantasy') body = table(L.byFantasy, [['Points', p => `<b ${countKey('f-' + p.uid, round1(p.fantasy))}>${fmtPts(p.fantasy)}</b>`, 'rank_fantasy'], ['d\'équipe', p => fmtM(p.teamValue)]], gap('fantasy'));
    if (tab === 'pred') body = table(L.byPred, [['Gains', p => `<b class="pos">${fmtM(p.predMoney, true)}</b>`, 'rank_predMoney'], ['bons pronos', p => p.predHits], ['courses', p => p.predCount]]);

    const top = L.byGeneral.slice(0, 5);
    const chart = progressChart(L, top);

    // Meilleures équipes (valeur) et meilleures performances individuelles
    // Meilleurs scores d'une course et biathlètes les plus rentables
    const userPerfs = [];
    for (const r of L.validatedRaces) for (const p of L.participants) { const u = L.scores[r.id]?.users?.[p.uid]; if (u) userPerfs.push({ p, v: u.fantasy, r }); }
    userPerfs.sort((a, b) => b.v - a.v);
    const topAth = L.athleteList.map(a => ({ a, s: L.stats[a.id] })).filter(x => x.s?.points).sort((x, y) => y.s.points - x.s.points).slice(0, 5);

    return `
    <section class="page-head"><div><p class="eyebrow">Classements ${demoBadge(L)}</p><h1>${esc(L.settings.leagueName)}</h1></div></section>
    <div class="seg tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" data-action="tab" data-v="${k}">${l}</button>`).join('')}</div>
    ${globesLiveHtml(L)}
    <div class="card">${body}</div>
    ${gageCard(L)}
    <div class="card"><div class="card-head"><h2>${icon('bolt')} Progression du top 5</h2></div>${chart}</div>
    <div class="grid-2">
      <div class="card"><div class="card-head"><h2>Biathlètes les plus rentables</h2><span class="muted small">points saison</span></div>
        ${topAth.length ? `<ol class="leader">${topAth.map((x, i) => `<li>${rankBadge(i + 1)}${avatar(x.a, 28)}<span class="grow">${esc(x.a.name)} ${flag(x.a.nation)}</span><b>${fmtPts(x.s.points)}</b></li>`).join('')}</ol>` : empty('Aucune course validée')}</div>
      <div class="card"><div class="card-head"><h2>Meilleurs scores d'une course</h2><span class="muted small">participants</span></div>
        ${userPerfs.length ? `<ol class="leader">${userPerfs.slice(0, 5).map((x, i) => `<li>${rankBadge(i + 1)}${userAvatar(x.p, 28)}<span class="grow">${esc(x.p.name)}<br><span class="muted small">${esc(raceTitle(x.r))} · ${esc(fmtDate(x.r.start, { day: 'numeric', month: 'short' }))}</span></span><b>${fmtPts(x.v)}</b></li>`).join('')}</ol>` : empty('Aucune course validée')}</div>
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
      c.openModal(`<h2 class="who-av">${userAvatar(p, 40)}<span>Équipe de ${esc(p.name)}</span></h2>
        <div class="pred-summary"><div><span class="muted small">Classement</span><b>${p.rank_general}e · ${fmtPts(p.general)} pts</b></div><div><span class="muted small">Valeur de l'équipe</span><b>${fmtM(p.teamValue)}</b></div></div>
        ${Object.keys(p.badges || {}).length ? `<h3>Badges</h3>${badgesHtml(p, { all: false })}` : ''}
        ${sec('M', 'Hommes')}${sec('F', 'Femmes')}
        <h3>Étape par étape</h3>${stageHistoryHtml(L, p)}`);
    },
  },
  submits: {
    gage: (f, fd, btn, c) => c.run(() => c.store.saveGage(gageFromForm(fd)), 'Proposition de gage enregistrée.', btn),
  },
};
