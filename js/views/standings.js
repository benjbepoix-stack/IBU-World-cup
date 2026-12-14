import { gageText } from '../core/defaults.js';
import { esc, fmtM, fmtPts, fmtDate, round1 } from '../core/utils.js';
import { countKey } from '../core/fx.js';
import { globesLiveHtml } from './globes-live.js';
import { swBadge, icon, gageFields, gageFromForm, rankBadge, picto, empty, demoBadge, lineChart, SERIES_COLORS, raceTitle, stageTitle, avatar, userAvatar, flag, fitName, fitNames, badgesHtml, stageHistoryHtml } from '../ui.js';

let tab = 'general';

const TABS = [
  ['general', 'Général'], ['pred', 'Pronostics', 'Pronos'],
];
// Libellé court sur téléphone pour que tous les onglets tiennent sur la largeur de l'écran
const tabLabel = (l, short) => short ? `<span class="t-full">${l}</span><span class="t-short">${short}</span>` : l;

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
const gageSubmit = (f, fd, btn, c) => c.run(() => c.store.saveGage(gageFromForm(fd)), 'Proposition de gage enregistrée.', btn).then(() => { if (!f.dataset.dirty && f.closest('.modal')) c.closeModal(); });
// Gage du dernier : une ligne sur la page, le détail (propositions, vote) dans une feuille
function gageLine(L) {
  const g = L.gage;
  const last = L.byGeneral.length > 1 ? L.byGeneral[L.byGeneral.length - 1] : null;
  const mine = gageText(L.me?.gage);
  const title = g.final ? esc(g.final) : mine ? esc(mine) : (L.me ? 'Proposer ou voter pour un gage' : 'Voir les propositions');
  const tag = g.final ? '<span class="badge gold">Choix final</span>' : mine ? '<span class="gl-tag">Mon vote</span>' : '';
  return `<button type="button" class="card gage-line" data-action="gage-open">
    <span class="gl-ico">${picto('aim', { size: 24 })}</span>
    <span class="grow"><small class="gl-eyebrow">Gage du dernier ${tag}</small><b class="gl-title">${title}</b>
      ${last ? `<span class="gl-last">${userAvatar(last, 20)}<span>Lanterne rouge : <b>${esc(last.name)}</b></span></span>` : ''}</span>${icon('chevron', 18)}</button>`;
}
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

// Classement général de la Coupe du monde (points IBU) : onglet « Coupe du monde », top 10, top 30 en dépliant.
let wcG = 'M', wcOpen = false;
function wcBody(L) {
  const st = L.wcStandings;
  const tabs = ['M', 'F'].filter(g => st?.[g]?.length);
  if (!tabs.length) return empty('Pas encore de classement', 'Le classement général de la Coupe du monde apparaît après la première course.');
  const cur = tabs.includes(wcG) ? wcG : tabs[0];
  const pts = st.pts || {};
  const panel = g => { const list = st[g], lead = pts[list[0]] || 0;
    return `<ol class="ls-list ls-panel" data-g="${g}" ${g === cur ? '' : 'hidden'}>${list.slice(0, 30).map((id, i) => { const a = L.athletes[id];
      return `<li class="ls-row${i >= 10 ? ' ls-x' : ''}${L.me?.roster?.some(x => x.id === id) ? ' mine' : ''}"><span class="ls-rank">${i + 1}</span><span class="ls-name">${a?.nation ? flag(a.nation) + ' ' : ''}${fitName(L, id)}</span>${pts[id] != null ? `<span class="ls-pts"><b>${fmtPts(pts[id])}<i> pts</i></b>${i && lead ? `<small>−${fmtPts(lead - pts[id])}</small>` : ''}</span>` : ''}</li>`; }).join('')}</ol>`; };
  const long = tabs.some(g => st[g].length > 10);
  return `<div class="ls wc-ls ${wcOpen ? 'open' : ''}">${tabs.length > 1 ? `<div class="ls-head"><div class="seg sm">${tabs.map(g => `<button type="button" class="${g === cur ? 'active' : ''}" data-action="wc-g" data-v="${g}">${g === 'M' ? 'Hommes' : 'Femmes'}</button>`).join('')}</div></div>` : ''}
    ${tabs.map(panel).join('')}
    ${long ? `<button type="button" class="ls-more" data-action="wc-more" aria-expanded="${wcOpen}"><span>${wcOpen ? 'Réduire' : 'Voir le top 30'}</span>${icon('down', 14)}</button>` : ''}</div>
    <p class="muted small">${st.final ? 'Classement final' : 'Classement provisoire'} de la Coupe du monde · mis à jour après chaque course.</p>`;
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

    const tabs = [...TABS, ...(L.championshipRaces.length ? [['worlds', 'Mondiaux']] : []), ['wc', 'Coupe du monde', 'CdM'], ...(L.summer.stages.length ? [['summer', 'Été ☀️']] : [])];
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
    if (tab === 'wc') body = wcBody(L);
    if (tab === 'pred') body = table(L.byPred, [['Gains', p => `<b class="pos">${fmtM(p.predMoney, true)}</b>`, 'rank_predMoney'], ['bons pronos', p => p.predHits], ['courses', p => p.predCount]]);


    return `
    <section class="page-head"><div><p class="eyebrow">Classements ${demoBadge(L)}</p><h1>${esc(L.settings.leagueName)}</h1></div></section>
    <div class="seg tabs fit">${tabs.map(([k, l, short]) => `<button class="${tab === k ? 'active' : ''}" data-action="tab" data-v="${k}">${tabLabel(l, short)}</button>`).join('')}</div>
    ${globesLiveHtml(L)}
    <div class="card">${body}</div>
    ${tab === 'general' ? `${gageLine(L)}
    <div class="card"><div class="card-head"><h2>${icon('bolt')} Progression du top 5</h2></div>${progressChart(L, L.byGeneral.slice(0, 5))}</div>` : ''}
`;
  },
  actions: {
    tab: (el, c) => { tab = el.dataset.v; c.rerender(); },
    'wc-g': el => { wcG = el.dataset.v; const box = el.closest('.ls');
      box.querySelectorAll('.seg button').forEach(b => b.classList.toggle('active', b === el));
      box.querySelectorAll('.ls-panel').forEach(p => { p.hidden = p.dataset.g !== wcG; }); fitNames(box); },
    'wc-more': el => { wcOpen = !wcOpen; el.closest('.ls').classList.toggle('open', wcOpen);
      el.setAttribute('aria-expanded', wcOpen); el.firstElementChild.textContent = wcOpen ? 'Réduire' : 'Voir le top 30'; fitNames(el.closest('.ls')); },
    'gage-open': (el, c) => c.openModal(gageCard(c.L).replace('class="card gage-card"', 'class="gage-card gage-sheet"'), { submits: { gage: gageSubmit } }, { sheet: true }),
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
  mount(root) { fitNames(root.querySelector('.wc-ls')); },
  submits: {
    gage: (...a) => gageSubmit(...a),
  },
};
