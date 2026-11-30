// Trophées de la saison : les titres de la ligue, provisoires pendant la saison, définitifs à la fin.
import { esc, fmtM, fmtPts } from '../core/utils.js';
import { picto, userAvatar, demoBadge, empty } from '../ui.js';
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

export default {
  render({ L, state }) {
    const final = !!L.seasonOver;
    const list = trophies(L);
    return `
    <section class="page-head"><div><p class="eyebrow">Saison ${demoBadge(L)}</p><h1>Trophées</h1></div></section>
    <p class="hint">${final ? 'Saison terminée : palmarès définitif. Bravo à tous !' : 'Classement provisoire : les trophées seront remis en fin de saison.'}</p>
    ${list.length ? `<div class="trophy-grid">${list.map(t => `<div class="card trophy ${t.last ? 'last' : ''} ${t.who?.uid === state.user?.uid ? 'me' : ''}">
      ${picto(t.pk, { size: 34, chip: true })}
      <span class="muted small">${t.title}</span>
      ${t.who ? `<div class="trophy-who">${userAvatar(t.who, 30)}<b>${esc(t.who.name)}</b></div><small>${t.value(t.who)}</small>` : '<b class="muted">À décerner</b>'}
    </div>`).join('')}</div>` : empty('Pas encore de joueur', '')}`;
  },
};
