// Trophées de la saison : les titres de la ligue, provisoires pendant la saison, définitifs à la fin.
import { esc, fmtM, fmtPts, fmtDate } from '../core/utils.js';
import { picto, userAvatar, demoBadge, empty, rankBadge, avatar, flag, raceTitle } from '../ui.js';
import { fmtChrono } from './minigame.js';

const best = (list, score, min = 0) => {
  const top = list.filter(p => score(p) > min).sort((a, b) => score(b) - score(a))[0];
  return top || null;
};

export function trophies(L) {
  const P = L.participants;
  if (!P.length) return [];
  const general = L.byGeneral;
  // Roi des étapes : nombre d'étapes gagnées (meilleur total Fantasy de la ligue sur l'étape)
  const stageWins = {};
  const stageIds = new Set(P.flatMap(p => (p.stageHistory || []).map(s => s.stageId)));
  for (const sid of stageIds) {
    const pts = P.map(p => ({ uid: p.uid, pts: p.stageHistory.find(s => s.stageId === sid)?.pts || 0 }));
    const max = Math.max(...pts.map(x => x.pts));
    if (max > 0) pts.filter(x => x.pts === max).forEach(x => { stageWins[x.uid] = (stageWins[x.uid] || 0) + 1; });
  }
  const tir = P.filter(p => p.minigameWins).sort((a, b) => b.minigameWins - a.minigameWins || (a.minigameBest || 9e9) - (b.minigameBest || 9e9))[0] || null;
  const list = [
    { pk: 'globe', title: 'Champion de la ligue', who: general[0]?.general > 0 ? general[0] : null, value: p => `${fmtPts(p.general)} pts au général` },
    { pk: 'flag', title: 'Roi des étapes', who: best(P, p => stageWins[p.uid] || 0), value: p => `${stageWins[p.uid]} étape${stageWins[p.uid] > 1 ? 's' : ''} gagnée${stageWins[p.uid] > 1 ? 's' : ''}` },
    { pk: 'aim', title: 'Meilleur pronostiqueur', who: best(P, p => p.predMoney), value: p => `${fmtM(p.predMoney, true)} de gains · ${p.predHits} bons pronostics` },
    { pk: 'swap', title: 'Meilleur mercato', who: best(P, p => p.marketGain), value: p => `${fmtM(p.marketGain, true)} de plus-values` },
    { pk: 'tir', title: 'Roi du tir du jour', who: tir, value: p => `${p.minigameWins} fois 5/5${p.minigameBest ? ` · record ${fmtChrono(p.minigameBest)}` : ''}` },
    { pk: 'star', title: 'Collectionneur de badges', who: best(P, p => Object.keys(p.badges || {}).length), value: p => `${Object.keys(p.badges).length} badges` },
    { pk: 'fleurs', title: 'Lanterne rouge', who: general.length > 1 && general[0]?.general > 0 ? general[general.length - 1] : null, value: p => `${fmtPts(p.general)} pts · ${L.gage?.final ? `gage : ${esc(L.gage.final)}` : 'gage du dernier à venir'}`, last: true },
  ];
  return list;
}

// Palmarès des saisons archivées (Admin › Outils › Saisons › Clôturer)
function palmares(L, state) {
  const ids = Object.keys(L.settings.pastSeasons || {}).sort().reverse();
  if (!ids.length) return '';
  const me = state.user?.uid;
  const cards = ids.map(id => {
    const s = state.archives?.[`${L.ds}/${id}`];
    const season = L.settings.pastSeasons[id]?.season || id;
    if (s === undefined) return `<div class="card"><div class="card-head"><h2>Saison ${esc(season)}</h2></div><p class="muted small">Chargement…</p></div>`;
    if (!s) return `<div class="card"><div class="card-head"><h2>Saison ${esc(season)}</h2></div><p class="muted small">Palmarès indisponible.</p></div>`;
    const rk = s.ranking || [];
    const mine = rk.find(x => x.uid === me), last = rk.length > 1 ? rk[rk.length - 1] : null;
    const row = x => `<li class="${x.uid === me ? 'me' : ''}">${rankBadge(x.rank)}<span class="rec-who"><b>${esc(x.name)}</b><small><span class="rec-what">${fmtPts(x.fantasy)} Fantasy · ${fmtM(x.pred, true)} pronos</span></small></span><span class="rec-pts"><b>${fmtPts(x.general)}</b></span></li>`;
    return `<div class="card rec-card palmares"><div class="card-head"><h2>Saison ${esc(season)}</h2><span class="muted small">${s.races || 0} courses</span></div>
      ${mine ? `<p class="small">Toi : <b>${mine.rank}<sup>${mine.rank === 1 ? 'er' : 'e'}</sup></b> sur ${rk.length} · ${fmtPts(mine.general)} pts</p>` : ''}
      <ol class="rec-list">${rk.slice(0, 3).map(row).join('')}</ol>
      ${(s.titles || []).some(t => t.pk !== 'globe') ? `<ul class="plain small palm-titles">${s.titles.filter(t => t.pk !== 'globe').map(t => `<li>${picto(t.pk, { size: 20 })}<span><small class="muted">${esc(t.title)}</small><b>${esc(t.name)}</b> <span class="muted">· ${esc(t.value)}</span></span></li>`).join('')}</ul>` : ''}
      ${last ? `<p class="small">${picto('fleurs', { size: 18 })} Lanterne rouge : <b>${esc(last.name)}</b>${s.gage ? ` · gage : ${esc(s.gage)}` : ''}</p>` : ''}
      ${s.wc?.M?.[0] || s.wc?.F?.[0] ? `<p class="muted small">Gros globes IBU : ${esc(s.wc.M?.[0] || '?')} et ${esc(s.wc.F?.[0] || '?')}</p>` : ''}
      ${rk.length > 3 ? `<details class="palm-all"><summary class="small">Classement complet</summary><ol class="rec-list">${rk.slice(3).map(row).join('')}</ol></details>` : ''}
    </div>`;
  }).join('');
  return `<h2 class="section-title">Palmarès des saisons</h2>${cards}`;
}

export default {
  enter({ store }) { store.loadArchives(); },
  render({ L, state, store }) {
    store.loadArchives();
    const final = !!L.seasonOver;
    const list = trophies(L);
    return `
    <section class="page-head"><div><p class="eyebrow">Saison ${demoBadge(L)}</p><h1>Trophées</h1></div></section>
    <p class="hint">${final ? 'Saison terminée : palmarès définitif. Bravo à tous !' : 'Classement provisoire : les trophées seront remis en fin de saison.'}</p>
    ${list.length ? `<div class="trophy-grid">${list.map(t => `<div class="card trophy ${t.last ? 'last' : ''} ${t.who?.uid === state.user?.uid ? 'me' : ''}">
      ${picto(t.pk, { size: 34, chip: true })}
      <span class="muted small">${t.title}</span>
      ${t.who ? `<div class="trophy-who">${userAvatar(t.who, 30)}<b>${esc(t.who.name)}</b></div><small>${t.value(t.who)}</small>` : '<b class="muted">À décerner</b>'}
    </div>`).join('')}</div>` : empty('Pas encore de joueur', '')}
    ${palmares(L, state)}`;
  },
};

// Records de la saison : biathlètes les plus rentables (en bas de Mon équipe)
// et meilleurs scores d'une course (en bas de Résultats).
const nOf = (k, w) => `${k} ${w}${k > 1 ? 's' : ''}`;

export function topAthletesCard(L) {
  const topAth = L.athleteList.map(a => ({ a, s: L.stats[a.id] })).filter(x => x.s?.points).sort((x, y) => y.s.points - x.s.points).slice(0, 5);
  if (!topAth.length) return '';
  return `<div class="card rec-card"><div class="card-head"><h2>Biathlètes les plus rentables</h2><span class="muted small">points saison</span></div>
        <ol class="rec-list">${topAth.map((x, i) => `<li>${rankBadge(i + 1)}${avatar(x.a, 32)}
          <span class="rec-who"><b>${esc(x.a.name)}</b><small><span class="rec-what">${flag(x.a.nation)} ${esc(x.a.nation || '')} · ${nOf(x.s.races, 'course')}</span></small></span>
          <span class="rec-pts"><b>${fmtPts(x.s.points)}</b></span></li>`).join('')}</ol></div>`;
}

export function bestRaceScoresCard(L) {
  const userPerfs = [];
  for (const r of L.validatedRaces) for (const p of L.participants) { const u = L.scores[r.id]?.users?.[p.uid]; if (u) userPerfs.push({ p, v: u.fantasy, r }); }
  userPerfs.sort((a, b) => b.v - a.v || a.r.start - b.r.start);
  if (!userPerfs.length) return '';
  return `<div class="card rec-card"><div class="card-head"><h2>Meilleurs scores d'une course</h2><span class="muted small">points Fantasy</span></div>
        <ol class="rec-list">${userPerfs.slice(0, 5).map((x, i) => `<li class="${x.p.uid === L.me?.uid ? 'me' : ''}">${rankBadge(i + 1)}${userAvatar(x.p, 32)}
          <span class="rec-who"><b>${esc(x.p.name)}</b><small><span class="rec-what">${esc(raceTitle(x.r))}</span><span class="rec-date">· ${esc(fmtDate(x.r.start, { day: 'numeric', month: 'short' }))}</span></small></span>
          <span class="rec-pts"><b>${fmtPts(x.v)}</b></span></li>`).join('')}</ol></div>`;
}
