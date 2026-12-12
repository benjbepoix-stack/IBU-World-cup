// Calculs du jeu : analyse d'un résultat, points Fantasy, évaluation des pronostics,
// propriété des biathlètes à une date donnée, budgets. Fonctions pures, sans accès réseau.

import { FORMATS, DEFAULT_SCORING, DEFAULT_REWARDS, BEST_SKI_PREDICTION, PODIUM_ONLY, MERCATO_OPEN_STAGES, FULL_TEAM_RULE_FROM, COUP_DE_COEUR_EXCLUDED, COUP_DE_COEUR_TOP_PERF, COUP_DE_COEUR_RECHECK_FROM, BEST_SHOOTER_TIES_FROM, RELAY_LEGS_FROM, loserPredictionOpen } from './defaults.js';
import { num, parseTime, round1, values, clamp } from './utils.js';

export const isRelay = race => !!FORMATS[race?.format]?.relay;
export const legsOf = race => FORMATS[race?.format]?.legs || 4;

export function relayMembers(row) {
  if (!row?.athleteIds) return [];
  return (Array.isArray(row.athleteIds) ? row.athleteIds : String(row.athleteIds).split(',')).map(s => String(s || '').trim()).filter(Boolean);
}

export function normalizeRows(race, result) {
  const rows = values(result?.rows).map(r => ({ ...r }));
  rows.forEach(r => {
    r.rank = num(r.rank);
    r.misses = num(r.misses);
    r.penalties = num(r.penalties);
    r.startPos = num(r.startPos) ?? (race?.startRanks?.[r.athleteId] ?? null);
    r.timeSec = parseTime(r.time);
    r.skiSec = parseTime(r.skiTime);
    r.status = r.status || (r.rank ? 'OK' : 'DNF');
  });
  rows.sort((a, b) => (a.status === 'OK' ? 0 : 1) - (b.status === 'OK' ? 0 : 1) || (a.rank ?? 9999) - (b.rank ?? 9999));
  return rows;
}

// Relais : relais de chaque biathlète (temps du relais = temps de passage moins celui du relayeur précédent, tir du relais).
// Un biathlète qui fait plusieurs relais (relais mixte simple) les cumule. Rang = place parmi les biathlètes du même relais (1er, 2e…).
// Une équipe sans détail lisible garde le calcul par équipe pour ses relayeurs.
export function relayLegs(rows) {
  const per = {};
  for (const r of rows) {
    if (r.status !== 'OK' || !r.rank) continue;
    const legs = values(r.legs);
    if (!legs.length) continue;
    const splits = legs.map(l => parseTime(l?.split));
    if (legs.some((l, i) => !l?.id || splits[i] === null || splits[i] <= (i ? splits[i - 1] : 0))) continue;
    let prev = 0;
    for (const [i, l] of legs.entries()) {
      const a = per[l.id] ||= { key: i, time: 0, pen: 0, spare: 0, nation: r.nation };
      a.time += splits[i] - prev; a.pen += Number(l.pen) || 0; a.spare += Number(l.spare) || 0;
      prev = splits[i];
    }
  }
  const byKey = {};
  Object.entries(per).forEach(([id, a]) => (byKey[a.key] ||= []).push([id, a]));
  for (const list of Object.values(byKey)) {
    list.sort((x, y) => x[1].time - y[1].time);
    list.forEach(([, a], i) => { a.rank = i && list[i - 1][1].time === a.time ? list[i - 1][1].rank : i + 1; });
  }
  return per;
}

// Poursuite : position de départ = classement du sprint de la même étape (même sexe), si elle n'est pas saisie.
export function withPursuitStarts(races, results) {
  const out = { ...races };
  for (const [id, r] of Object.entries(races || {})) {
    if (r?.format !== 'pursuit') continue;
    const sp = Object.entries(races).find(([, s]) => s?.format === 'sprint' && s.stageId === r.stageId && s.gender === r.gender);
    if (!sp || !results?.[sp[0]]) continue;
    const startRanks = {}, startGaps = {};
    const rows = normalizeRows(sp[1], results[sp[0]]);
    // Retard de départ = écart sur le vainqueur du sprint (temps publié en absolu pour le 1er, en « +x » pour les suivants)
    const win = rows.find(x => x.status === 'OK' && x.rank === 1)?.timeSec ?? null;
    for (const row of rows) {
      if (row.status !== 'OK' || !row.rank || !row.athleteId) continue;
      startRanks[row.athleteId] = row.rank;
      const gap = row.rank === 1 ? 0 : /^\s*\+/.test(row.time || '') ? row.timeSec : win !== null && row.timeSec !== null ? row.timeSec - win : null;
      if (gap !== null && gap >= 0) startGaps[row.athleteId] = Math.round(gap * 10) / 10;
    }
    if (Object.keys(startRanks).length) out[id] = { ...r, startRanks, startGaps };
  }
  return out;
}

const rowKey = (race, r) => (isRelay(race) ? r.nation : r.athleteId);

// Synthèse d'un résultat : vainqueur, podium, top 5, meilleur skieur, meilleur tireur...
export function analyze(race, result, athletes = {}) {
  const rows = normalizeRows(race, result);
  const finished = rows.filter(r => r.status === 'OK' && r.rank);
  const at = n => { const r = finished.find(x => x.rank === n); return r ? rowKey(race, r) : null; };
  const winnerRow = finished.find(r => r.rank === 1) || null;
  const relay = isRelay(race);

  let bestSkiId = result?.bestSkiId || null;
  if (!bestSkiId && !relay) {
    const s = finished.filter(r => r.skiSec != null).sort((a, b) => a.skiSec - b.skiSec)[0];
    bestSkiId = s ? s.athleteId : null;
  }
  let bestShooterId = result?.bestShooterId || null;
  if (!bestShooterId && !relay) {
    const s = finished.filter(r => r.misses != null).sort((a, b) => a.misses - b.misses || a.rank - b.rank)[0];
    bestShooterId = s ? s.athleteId : null;
  }
  // Ex-aequo au meilleur tir : tous ceux qui ont le moins de fautes (sauf choix manuel de l'administrateur)
  let bestShooterIds = bestShooterId ? [bestShooterId] : [];
  if (!relay && !result?.bestShooterId && (race?.start || 0) >= BEST_SHOOTER_TIES_FROM) {
    const shot = finished.filter(r => r.misses != null && r.athleteId);
    const min = Math.min(...shot.map(r => r.misses));
    if (shot.length) bestShooterIds = shot.filter(r => r.misses === min).sort((a, b) => a.rank - b.rank).map(r => r.athleteId);
  }
  // Prono du perdant : tous les classés ex-aequo au plus grand nombre de fautes (au moins 1 faute)
  let worstShooterIds = [], worstMisses = null;
  if (!relay) {
    const shot = finished.filter(r => r.misses != null && r.misses !== '' && r.athleteId);
    const max = shot.length ? Math.max(...shot.map(r => Number(r.misses))) : 0;
    if (max > 0) { worstMisses = max; worstShooterIds = shot.filter(r => Number(r.misses) === max).sort((a, b) => a.rank - b.rank).map(r => r.athleteId); }
  }
  const nationOf = r => r.nation || athletes[r.athleteId]?.nation;
  return {
    rows,
    finished,
    relay,
    winnerId: winnerRow ? rowKey(race, winnerRow) : null,
    podium: [at(1), at(2), at(3)],
    top5: [at(1), at(2), at(3), at(4), at(5)],
    bestSkiId: relay ? null : bestSkiId,
    bestShooterId: relay ? null : bestShooterId,
    bestShooterIds: relay ? [] : bestShooterIds,
    winnerMisses: winnerRow?.misses ?? null,
    worstShooterIds,
    worstMisses,
    // Poursuite : plus grosse remontée (départ − arrivée), à égalité le mieux classé
    bestComebackId: race?.format === 'pursuit' ? (finished.filter(r => r.startPos && r.athleteId).map(r => ({ id: r.athleteId, g: r.startPos - r.rank, rank: r.rank })).sort((a, b) => b.g - a.g || a.rank - b.rank)[0]?.id || null) : null,
    top10Ids: relay ? [] : finished.filter(r => r.rank <= 10).map(r => r.athleteId),
    frenchTop10: relay ? null : finished.filter(r => r.rank <= 10 && nationOf(r) === 'FRA').length,
    hasData: rows.length > 0,
  };
}

export function mergeScoring(s) {
  const out = { ...DEFAULT_SCORING, ...(s || {}) };
  out.coef = { ...DEFAULT_SCORING.coef, ...(s?.coef || {}) };
  out.rankPoints = values(out.rankPoints).map(Number);
  out.relayRankPoints = values(out.relayRankPoints).map(Number);
  return out;
}
export const mergeRewards = r => ({ ...DEFAULT_REWARDS, ...(r || {}) });

// Points Fantasy de chaque biathlète pour une course.
export function athletePoints(race, analysis, scoringIn) {
  const S = mergeScoring(scoringIn);
  const coef = Number(S.coef[race.format] ?? 1);
  const out = {};
  const tier = rank => (rank === 1 ? ['Victoire', S.bonusWin] : rank <= 3 ? ['Podium', S.bonusPodium]
    : rank <= 10 ? ['Top 10', S.bonusTop10] : rank <= 20 ? ['Top 20', S.bonusTop20] : null);

  const legs = analysis.relay && (race.start || 0) >= RELAY_LEGS_FROM ? relayLegs(analysis.rows) : {};
  for (const r of analysis.rows) {
    const lines = [];
    const add = (label, v) => { v = Number(v) || 0; if (v) lines.push({ l: label, v }); };
    const ok = r.status === 'OK' && r.rank;
    if (analysis.relay) {
      if (ok) {
        add(`Place ${r.rank}`, S.relayRankPoints[r.rank - 1] || 0);
        const t = tier(r.rank); if (t) add(t[0], t[1]);
        if (r.penalties === 0) add('Aucun tour de pénalité', S.relayBonusClean);
        if (r.penalties > 0) add(`${r.penalties} tour(s) de pénalité`, r.penalties * S.relayPenaltyLoop);
        if (r.misses > 0) add(`${r.misses} balle(s) de pioche`, r.misses * S.relayPenaltySpare);
      } else add(r.status === 'DNS' ? 'Non partant' : 'Non classé', r.status === 'DNS' ? S.penaltyDNS : S.penaltyDNF);
      const total = round1(lines.reduce((a, b) => a + b.v, 0) * coef);
      for (const id of relayMembers(r)) {
        const g = ok && legs[id];
        if (!g) { out[id] = { total, lines, coef, rank: r.rank, team: r.nation }; continue; }
        // Moitié équipe, moitié son propre relais (même barème appliqué à son relais)
        const own = [];
        const add2 = (label, v) => { v = Number(v) || 0; if (v) own.push({ l: label, v }); };
        add2(`Son relais : ${g.rank}${g.rank === 1 ? 'er' : 'e'} temps`, S.relayRankPoints[g.rank - 1] || 0);
        const t2 = tier(g.rank); if (t2) add2(`Son relais : ${g.rank === 1 ? 'meilleur temps' : g.rank <= 3 ? 'top 3' : t2[0].toLowerCase()}`, t2[1]);
        if (g.pen === 0) add2('Son tir : aucun tour de pénalité', S.relayBonusClean);
        if (g.pen > 0) add2(`Son tir : ${g.pen} tour(s) de pénalité`, g.pen * S.relayPenaltyLoop);
        if (g.spare > 0) add2(`Son tir : ${g.spare} balle(s) de pioche`, g.spare * S.relayPenaltySpare);
        const half = list => list.map(x => ({ l: x.l, v: round1(x.v / 2) })).filter(x => x.v);
        const mixed = [...half(lines.map(x => ({ l: `Équipe : ${x.l.charAt(0).toLowerCase()}${x.l.slice(1)}`, v: x.v }))), ...half(own)];
        out[id] = { total: round1(mixed.reduce((a, b) => a + b.v, 0) * coef), lines: mixed, coef, rank: r.rank, team: r.nation, legRank: g.rank };
      }
      continue;
    }
    if (!r.athleteId) continue;
    if (ok) {
      add(`Place ${r.rank}`, S.rankPoints[r.rank - 1] || 0);
      const t = tier(r.rank); if (t) add(t[0], t[1]);
      if (r.misses === 0) add('0 faute au tir', S.bonusClean);
      if (r.misses > 0) add(`${r.misses} faute(s) au tir`, r.misses * S.penaltyMiss);
      const ski = analysis.bestSkiId === r.athleteId, shoot = analysis.bestShooterId === r.athleteId;
      if (ski) add('Meilleur temps de ski', S.bonusBestSki);
      if (shoot) add('Meilleur tireur', S.bonusBestShooter);
      if (r.rank === 1 && r.misses === 0) add('Exceptionnel : victoire sans faute', S.bonusWinClean);
      if (ski && shoot) add('Exceptionnel : meilleur skieur et tireur', S.bonusSkiAndShoot);
      if (race.format === 'pursuit' && r.startPos && r.startPos - r.rank >= S.pursuitGainThreshold)
        add(`Exceptionnel : remontée de ${r.startPos - r.rank} places`, S.bonusPursuitGain);
    } else {
      add(r.status === 'DNS' ? 'Non partant' : 'Non classé', r.status === 'DNS' ? S.penaltyDNS : S.penaltyDNF);
    }
    out[r.athleteId] = { total: round1(lines.reduce((a, b) => a + b.v, 0) * coef), lines, coef, rank: r.rank };
  }
  return out;
}

// Prix d'un biathlète à l'instant t (historique des prix), sinon son prix actuel
export function priceAt(ath, t) {
  let best = null;
  for (const [k, v] of Object.entries(ath?.history || {})) { const ts = Number(k); if (ts <= t && (!best || ts > best[0])) best = [ts, Number(v)]; }
  return best ? best[1] : Number(ath?.price) || 0;
}
// Coup de cœur : biathlètes exclus au départ de la course (15 plus chers et 10 meilleurs de la saison, même sexe).
// pointsBefore : points Fantasy de la saison avant cette course, par biathlète.
export function coupExcludedAt(race, athletes, pointsBefore) {
  if (!race || (race.start || 0) < COUP_DE_COEUR_RECHECK_FROM || !['M', 'F'].includes(race.gender)) return null;
  const same = Object.entries(athletes || {}).filter(([, a]) => a.gender === race.gender && a.active !== false).map(([id, a]) => ({ id, price: priceAt(a, race.start), pts: Number(pointsBefore?.[id]) || 0 }));
  const out = new Set(same.slice().sort((x, y) => y.price - x.price).slice(0, COUP_DE_COEUR_EXCLUDED).map(x => x.id));
  same.filter(x => x.pts > 0).sort((x, y) => y.pts - x.pts).slice(0, COUP_DE_COEUR_TOP_PERF).forEach(x => out.add(x.id));
  return out;
}

// Évaluation d'un pronostic -> gains de budget (millions).
export function evaluatePrediction(race, a, pred, rewardsIn, coupExcluded = null) {
  const R = mergeRewards(rewardsIn);
  const lines = [];
  const add = (label, ok, m) => lines.push({ l: label, ok, m: ok ? Number(m) || 0 : 0 });
  if (!pred) return { money: 0, lines, hits: 0 };
  if (pred.winner && !PODIUM_ONLY) add('Vainqueur', pred.winner === a.winnerId, R.winner);
  const toArr = (v, n) => Array.from({ length: n }, (_, i) => v?.[i] || null);
  const podArr = toArr(pred.podium, 3), top5Arr = toArr(pred.top5, 5);
  if (podArr.some(Boolean)) {
    let exact = 0;
    podArr.forEach((id, i) => {
      if (!id) return;
      if (a.podium[i] === id) { exact++; add(`Podium ${i + 1}e place`, true, R.podiumExact); }
      else add(`Podium ${i + 1}e place`, a.podium.includes(id), R.podiumPresence);
    });
    if (exact === 3) add('Podium parfait', true, R.perfectPodium);
  }
  if (!PODIUM_ONLY) top5Arr.forEach((id, i) => {
    if (!id) return;
    if (a.top5[i] === id) add(`Top 5 : ${i + 1}e place`, true, R.top5Exact);
    else add(`Top 5 : ${i + 1}e place`, a.top5.includes(id), R.top5Presence);
  });
  if (!a.relay) {
    if (pred.bestSki && BEST_SKI_PREDICTION) add('Meilleur temps de ski', pred.bestSki === a.bestSkiId, R.bestSki);
    if (pred.bestShooter) add('Meilleur tireur', pred.bestShooter === a.bestShooterId || (a.bestShooterIds || []).includes(pred.bestShooter), R.bestShooter);
    if (pred.frenchTop10 !== undefined && pred.frenchTop10 !== null && pred.frenchTop10 !== '')
      add('Français dans le top 10', Number(pred.frenchTop10) === a.frenchTop10, R.frenchTop10);
    if (pred.bestComeback && a.bestComebackId) add('Plus grosse remontée', pred.bestComeback === a.bestComebackId, R.bestComeback);
    if (pred.coupDeCoeur) {
      if (coupExcluded?.has(pred.coupDeCoeur)) lines.push({ l: 'Coup de cœur : plus éligible au départ (15 plus chers ou 10 meilleurs), pas de gain', ok: false, m: 0, void: true });
      else add('Coup de cœur dans le top 10', a.top10Ids.includes(pred.coupDeCoeur), R.coupDeCoeur);
    }
    if (pred.worstShooter && loserPredictionOpen(race) && a.worstShooterIds?.length) add('Prono du perdant', a.worstShooterIds.includes(pred.worstShooter), R.worstShooter);
  }
  if (!a.relay && pred.winnerMisses !== undefined && pred.winnerMisses !== null && pred.winnerMisses !== '')   // pas en relais
    add('Fautes du vainqueur', a.winnerMisses !== null && Number(pred.winnerMisses) === a.winnerMisses, R.winnerMisses);
  return { money: round1(lines.reduce((s, x) => s + x.m, 0)), lines, hits: lines.filter(x => x.ok).length };
}

// Retour en arrière au mercato : un achat marqué undoOf annule la vente qu'il désigne (même biathlète).
// La vente et ce rachat disparaissent tous les deux : le biathlète reste détenu à son prix et sa date d'achat d'origine.
export function sortedTransactions(team) {
  const all = Object.entries(team?.transactions || {}).filter(([, x]) => x && typeof x === 'object');
  const byId = Object.fromEntries(all);
  const undone = new Set();
  for (const [id, x] of all) if (x.type === 'buy' && x.undoOf && byId[x.undoOf]?.type === 'sell' && byId[x.undoOf].athleteId === x.athleteId && !undone.has(x.undoOf)) { undone.add(id); undone.add(x.undoOf); }
  return all.filter(([id]) => !undone.has(id)).map(([id, x]) => ({ ...x, id: x.id ?? id })).sort((a, b) => (a.at || 0) - (b.at || 0));
}

// Effectif détenu à l'instant t (rejoue l'historique des achats et ventes).
export function ownershipAt(team, t = Infinity) {
  const owned = new Map();
  for (const tx of sortedTransactions(team)) {
    if ((tx.at || 0) > t) break;
    if (tx.type === 'buy') owned.set(tx.athleteId, tx);
    else if (tx.type === 'sell') owned.delete(tx.athleteId);
  }
  return owned;
}

// Calcul complet d'une course : points de chaque biathlète, points Fantasy et gains de chaque participant.
// Championnats du monde : étape repérée par son nom (ou cochée par l'administrateur).
export const isChampionship = stage => !!(stage && (stage.championship || /world championships|championnats? du monde|mondiaux/i.test(stage.name || '')));

// Étape à domicile : étape organisée dans le pays de la ligue (Le Grand-Bornand pour la France).
export const isHomeStage = (stage, nation) => !!(stage && nation && (stage.home || stage.country === nation));

// Pronostic des globes de cristal : top 3 final du classement général, par sexe.
// Globes de cristal : comparé au classement général (mi-saison ou final). Rapporte des points Fantasy.
export function evaluateGlobes(pred, standings, scoringIn, tag = '') {
  const S = mergeScoring(scoringIn);
  const lines = [];
  if (!pred || !standings) return { pts: 0, lines, hits: 0 };
  for (const g of ['M', 'F']) {
    const real = (standings[g] || []).slice(0, 10);
    const mine = Array.from({ length: 10 }, (_, i) => pred[g]?.[i] || null);
    let exact = 0;
    mine.forEach((id, i) => {
      if (!id) return;
      const ok = real[i] === id; if (ok && i < 3) exact++;
      const label = `${tag}${g === 'M' ? 'Hommes' : 'Femmes'} : ${i + 1}${i ? 'e' : 'er'} au général`;
      lines.push(ok ? { l: label, ok: true, v: Number(S.globeExact) || 0 } : { l: label, ok: real.includes(id), v: real.includes(id) ? Number(S.globePresence) || 0 : 0 });
    });
    if (exact === 3) lines.push({ l: `${tag}${g === 'M' ? 'Hommes' : 'Femmes'} : top 3 exact`, ok: true, v: Number(S.globePerfect) || 0 });
  }
  return { pts: round1(lines.reduce((s, x) => s + x.v, 0)), lines, hits: lines.filter(x => x.ok).length };
}

// Équipe complète au départ de la course (5 hommes et 5 femmes par défaut) ?
export function teamComplete(owned, athletes, full = { M: 5, F: 5 }) {
  let m = 0, f = 0;
  for (const id of owned.keys()) { const g = athletes?.[id]?.gender; if (g === 'M') m++; else if (g === 'F') f++; }
  return m >= (Number(full.M) || 0) && f >= (Number(full.F) || 0);
}

export function computeRaceScores({ race, result, athletes, teams, predictions, scoring, rewards, participantIds, now, boost, stageWinners, fullTeam, coupExcluded }) {
  const kF = Number(boost?.fantasy) || 1, kP = Number(boost?.pred) || 1, home = boost?.home || null;
  const a = analyze(race, result, athletes);
  const ap = athletePoints(race, a, scoring);
  const uids = new Set([...(participantIds || []), ...Object.keys(teams || {}), ...Object.keys(predictions || {})]);
  const users = {};
  for (const uid of uids) {
    const owned = ownershipAt(teams?.[uid], race.start);
    const ownedPts = {};
    let fantasy = 0;
    // Stage winner : points du biathlète choisi pour l'étape multipliés (s'il est dans l'équipe au départ)
    const sw = stageWinners?.[uid], kSW = Number(mergeScoring(scoring).stageWinnerCoef) || 1;
    // Étape à domicile : points des biathlètes de la nation hôte multipliés
    const kHome = id => home && athletes?.[id]?.nation === home.nation ? Number(home.coef) || 1 : 1;
    for (const id of owned.keys()) { const p = (ap[id]?.total || 0) * (sw && (sw.M === id || sw.F === id) ? kSW : 1) * kHome(id); ownedPts[id] = round1(p * kF); fantasy += p; }
    // Équipe incomplète au départ : aucun point Fantasy sur la course (règle en vigueur depuis FULL_TEAM_RULE_FROM)
    const incomplete = (race.start || 0) >= FULL_TEAM_RULE_FROM && owned.size > 0 && !teamComplete(owned, athletes, fullTeam);
    if (incomplete) { fantasy = 0; for (const id in ownedPts) ownedPts[id] = 0; }
    const pred = predictions?.[uid];
    const ev = pred ? evaluatePrediction(race, a, pred, rewards, coupExcluded) : null;
    users[uid] = {
      fantasy: round1(fantasy * kF),
      owned: Object.keys(ownedPts).length ? ownedPts : null,
      incomplete: incomplete || null,
      predMoney: ev ? round1(ev.money * kP) : 0,
      predHits: ev ? ev.hits : 0,
      predLines: ev ? ev.lines : null,
      predicted: !!pred,
    };
  }
  return {
    computedAt: now || Date.now(),
    athletes: ap,
    users,
    boost: kF !== 1 || kP !== 1 || home ? { fantasy: kF, pred: kP, ...(home ? { home } : {}) } : null,
    summary: { winnerId: a.winnerId, podium: a.podium, bestSkiId: a.bestSkiId, bestShooterId: a.bestShooterId, bestShooterIds: a.bestShooterIds, winnerMisses: a.winnerMisses, frenchTop10: a.frenchTop10, worstShooterIds: a.worstShooterIds, worstMisses: a.worstMisses },
  };
}

// Nouvelle valeur marchande proposée après une course.
// Les relais ne comptent pas : le résultat dépend aussi des coéquipiers, la valeur ne bouge pas.
// Nouvelle valeur marchande après une course, avec le « bond de forme » (règle validée le 04/12/2026).
// - Règle de base : variation selon l'écart aux points moyens de la course, bornée à priceAutoMaxPct.
// - Bond de forme : sur un podium (rang ≤ priceSurgeRank), valeur visée = points × priceSurgeFactor (plafonnée
//   au prix max) ; si le biathlète vaut moins, il fait priceSurgePull (50 %) du chemin d'un coup.
// - La partie gagnée par ces bonds (bonus) reste entière tant qu'il finit dans le top priceSurgeKeepRank (15),
//   et perd priceSurgeFade (25 %) à chaque course finie au-delà (ou non classé).
// Renvoie { price, bonus } ; bonus = part de la valeur venant des bonds de forme.
export function priceStep(price, bonus, pts, avg, settings, race, rank) {
  price = Number(price) || 0; bonus = Math.max(0, Number(bonus) || 0);
  if (isRelay(race)) return { price, bonus };
  const min = Number(settings.priceMin) || 0.5, max = Number(settings.priceMax) || 999;
  const f = Number(settings.priceAutoFactor) || 0;
  const maxPct = (Number(settings.priceAutoMaxPct) || 0) / 100;
  const pct = clamp(f * (pts - avg) / 100, -maxPct, maxPct);
  const base = Math.max(0, price - bonus) * (1 + pct);
  const keep = Number(settings.priceSurgeKeepRank) || 15;
  if (!(rank && rank <= keep)) bonus *= 1 - (Number(settings.priceSurgeFade) || 0);
  let np = base + bonus;
  const surgeRank = Number(settings.priceSurgeRank) || 0;
  if (surgeRank && rank && rank <= surgeRank) {
    const target = Math.min(max, pts * (Number(settings.priceSurgeFactor) || 0));
    if (target > price) np = Math.max(np, price + (target - price) * (Number(settings.priceSurgePull) || 0));
  }
  const out = round1(clamp(np, min, max));
  return { price: out, bonus: round1(clamp(out - base, 0, out)) };
}
export function adjustedPrice(price, pts, avg, settings, race, rank) {
  return priceStep(price, 0, pts, avg, settings, race, rank).price;
}

// Statut du mercato à l'instant "now".
export function mercatoStatus({ settings, stages, races, periods, now }) {
  const mode = settings.mercatoMode || 'auto';
  // Ouverture exceptionnelle décidée par l'admin (bouton Admin › Mercato) : prime sur tous les modes, transferts illimités.
  if (settings.mercatoForceOpen) return { open: true, label: 'Ouvert exceptionnellement', until: null, unlimited: true, forced: true, since: Number(settings.mercatoForceOpen) || 0 };
  if (mode === 'open') return { open: true, label: 'Ouvert (manuel)', until: null, unlimited: true };
  if (mode === 'closed') return { open: false, label: 'Fermé (manuel)', until: null };
  if (mode === 'periods') {
    const list = values(periods).sort((a, b) => a.start - b.start);
    const cur = list.find(p => p.start <= now && now < p.end);
    if (cur) return { open: true, label: cur.label || 'Période de mercato', until: cur.end, since: cur.start };
    const next = list.find(p => p.start > now);
    return { open: false, label: 'Fermé', until: null, nextOpen: next?.start || null };
  }
  // Mode auto : fermé pendant chaque étape (de la 1re course à la dernière + délai), ouvert entre les étapes.
  const buffer = (Number(settings.mercatoBufferHours) || 0) * 3600e3;
  const windows = [];
  const byStage = {};
  for (const r of races) {
    if (r.status === 'cancelled' || !r.start) continue;
    const k = r.stageId || 'none';
    (byStage[k] ||= []).push(r.start);
  }
  Object.entries(byStage).forEach(([k, list]) => windows.push({ start: Math.min(...list), end: Math.max(...list) + buffer, open: MERCATO_OPEN_STAGES.includes(k) || !!stages?.[k]?.mercatoOpen }));
  windows.sort((a, b) => a.start - b.start);
  const exc = windows.find(w => w.open && w.start <= now && now < w.end);
  if (exc) return { open: true, label: 'Ouvert exceptionnellement pendant l\'étape', until: windows.find(w => !w.open && w.start > now)?.start || null, unlimited: true };
  const cur = windows.find(w => !w.open && w.start <= now && now < w.end);
  if (cur) return { open: false, label: 'Fermé pendant l\'étape', until: null, nextOpen: cur.end };
  const next = windows.find(w => !w.open && w.start > now);
  // Début de la fenêtre : fin de la dernière étape close (ou fin d'une ouverture exceptionnelle)
  const prev = windows.filter(w => w.end <= now).sort((a, b) => b.end - a.end)[0];
  if (prev?.open) return { open: true, label: 'Ouvert entre les étapes', until: next ? next.start : null, unlimited: true };
  return { open: true, label: 'Ouvert entre les étapes', until: next ? next.start : null, since: prev ? prev.end : 0 };
}
