// Pronos de fin d'année (choisis par Benjamin le 16/12/2026) : faits pendant la trêve de Noël, dans la pop-up,
// verrouillés au premier départ de l'année. Les gains (budget, en millions) sont tous distribués fin janvier.
//  1. Leaders du général IBU (homme et femme) après l'étape d'Antholz-Anterselva
//  2. Premier Français ou première Française à gagner une course individuelle en 2027 (personne en janvier : rien)
//  3. Nombre de podiums français en janvier (courses individuelles : un podium par biathlète)
//  4. Nation qui gagne le plus de courses en janvier (relais compris ; ex-aequo : toutes gagnantes)
//  5. Joueur de la ligue en tête du Petit Globe à la fin janvier (courses de janvier comprises)
// Fonctions pures : la fenêtre, les faits de janvier et l'évaluation d'un pronostic.
import { FORMATS, DEFAULT_SCORING } from './defaults.js';
import { normalizeRows } from './scoring.js';

export const YEAR_ID = 'fin-annee';   // pseudo-course : verrouillage des pronos par la base au premier départ de l'année
export const YEAR_END_FROM = Date.parse('2027-01-01T00:00:00+01:00');   // première année concernée (aucun score passé ne change)
const parisJan1 = y => Date.parse(`${y}-01-01T00:00:00+01:00`);
const parisFeb1 = y => Date.parse(`${y}-02-01T00:00:00+01:00`);
const parisMidnightAfter = t => { const d = new Date(t + 3600e3); return Date.parse(`${d.toISOString().slice(0, 10)}T00:00:00+01:00`) + 86400e3; };
const isRelay = r => !!FORMATS[r.format]?.relay;
const ANTHOLZ = /antholz|anterselva/i;

// Fenêtre : de minuit après la dernière course de l'année jusqu'au premier départ de la nouvelle année
export function yearEndWindow(races, t) {
  const list = races.filter(r => r.start && r.status !== 'cancelled');
  const y = new Date(t).getUTCFullYear() + (new Date(t).getUTCMonth() >= 6 ? 1 : 0);   // année de janvier visée
  const jan = parisJan1(y);
  if (jan < YEAR_END_FROM) return null;
  const before = list.filter(r => r.start < jan), after = list.filter(r => r.start >= jan).sort((a, b) => a.start - b.start);
  if (!after.length) return null;
  const last = before.length ? Math.max(...before.map(r => r.start)) : jan - 7 * 86400e3;
  return { year: y, opens: parisMidnightAfter(last), lock: after[0].start, from: jan, to: parisFeb1(y) };
}

// Classement général IBU (points de la Coupe du monde, courses individuelles) avec les courses jusqu'à `until`
function wcStandings(races, results, athletes, until) {
  const P = DEFAULT_SCORING.rankPoints, tot = {};
  for (const r of races) {
    if (isRelay(r) || r.start > until || !results[r.id]) continue;
    for (const x of normalizeRows(r, results[r.id])) if (x.status === 'OK' && x.rank && P[x.rank - 1]) tot[x.athleteId] = (tot[x.athleteId] || 0) + P[x.rank - 1];
  }
  const top = g => { const l = Object.keys(tot).filter(id => athletes[id]?.gender === g).sort((a, b) => tot[b] - tot[a]); return l.length ? l.filter(id => tot[id] === tot[l[0]]) : []; };
  return { M: top('M'), F: top('F'), pts: tot };
}

// Faits de janvier (provisoires tant que janvier n'est pas fini). races : courses d'hiver réelles, avec stage.
export function januaryFacts(W, { races, results, athletes, stageList, t }) {
  const has = r => !!results[r.id] && normalizeRows(r, results[r.id]).some(x => x.rank);
  const live = races.filter(r => r.status !== 'cancelled' && r.start);
  const jan = live.filter(r => r.start >= W.from && r.start < W.to).sort((a, b) => a.start - b.start);
  const janDone = jan.filter(has);
  const done = t >= W.to && jan.every(has);
  // 1. Leaders après Antholz (ou, à défaut, après la dernière étape commencée en janvier)
  const janStages = stageList.filter(s => s.first && s.first >= W.from && s.first < W.to && !s.summer);
  const antholz = janStages.find(s => ANTHOLZ.test(`${s.location || ''} ${s.name || ''} ${s.id}`)) || janStages[janStages.length - 1] || null;
  const cut = antholz ? Math.max(...live.filter(r => r.stageId === antholz.id).map(r => r.start)) : W.to;
  const leadersFinal = live.filter(r => !isRelay(r) && r.start <= cut).every(has) && t > cut;
  const leaders = wcStandings(live, results, athletes, cut);
  // 2. Premier Français vainqueur d'une course individuelle dans l'année (janvier)
  let firstFr = null, firstFrRace = null, firstFrFinal = false;
  for (const r of jan.filter(r => !isRelay(r))) {
    if (!has(r)) break;                                  // une course plus tôt sans résultat : pas encore connu
    const w = normalizeRows(r, results[r.id]).filter(x => x.rank === 1 && athletes[x.athleteId]?.nation === 'FRA');
    if (w.length) { firstFr = w.map(x => x.athleteId); firstFrRace = r; firstFrFinal = true; break; }
  }
  if (!firstFr && done) firstFrFinal = true;             // aucun Français vainqueur en janvier : personne ne gagne
  // 3. Podiums français en janvier (courses individuelles)
  let podiums = 0;
  for (const r of janDone) if (!isRelay(r)) podiums += normalizeRows(r, results[r.id]).filter(x => x.rank && x.rank <= 3 && (athletes[x.athleteId]?.nation || x.nation) === 'FRA').length;
  // 4. Victoires par nation en janvier (toutes les courses)
  const wins = {};
  for (const r of janDone) { const w = normalizeRows(r, results[r.id]).find(x => x.rank === 1); const n = w ? (isRelay(r) ? w.nation || w.athleteId : athletes[w.athleteId]?.nation || w.nation) : null; if (n) wins[n] = (wins[n] || 0) + 1; }
  const best = Math.max(0, ...Object.values(wins));
  const nations = best ? Object.keys(wins).filter(n => wins[n] === best) : [];
  return { done, races: jan.length, played: janDone.length, antholz, leaders, leadersFinal, firstFr, firstFrRace, firstFrFinal, podiums, wins, nations };
}

export const YEAR_KEYS = ['leaderM', 'leaderF', 'firstFr', 'podiums', 'nation', 'player'];
export const yearEndComplete = p => !!p && YEAR_KEYS.every(k => p[k] !== undefined && p[k] !== null && p[k] !== '');

// Évaluation d'un pronostic. F = faits de janvier, top = joueurs en tête de la ligue fin janvier (uids).
// Les gains ne comptent qu'une fois janvier terminé (F.done) ; avant, `ok` est provisoire.
export function evaluateYearEnd(pred, F, top, R) {
  if (!pred) return { lines: [], money: 0, hits: 0 };
  const n = Number(pred.podiums);
  const near = Number.isFinite(n) && Math.abs(n - F.podiums) === 1;
  const lines = [
    { k: 'leaderM', label: 'Leader du général après Antholz · hommes', ok: F.leaders.M.includes(pred.leaderM), m: Number(R.yeLeader) || 0 },
    { k: 'leaderF', label: 'Leader du général après Antholz · femmes', ok: F.leaders.F.includes(pred.leaderF), m: Number(R.yeLeader) || 0 },
    { k: 'firstFr', label: 'Premier Français vainqueur en 2027', ok: !!F.firstFr?.includes(pred.firstFr), m: Number(R.yeFirstFr) || 0 },
    { k: 'podiums', label: 'Podiums français en janvier', ok: n === F.podiums, near, m: n === F.podiums ? Number(R.yePodiums) || 0 : near ? Number(R.yePodiumsNear) || 0 : 0 },
    { k: 'nation', label: 'Nation qui gagne le plus en janvier', ok: F.nations.includes(pred.nation), m: Number(R.yeNation) || 0 },
    { k: 'player', label: 'En tête du Petit Globe fin janvier', ok: (top || []).includes(pred.player), m: Number(R.yePlayer) || 0 },
  ].map(l => ({ ...l, gain: l.ok || l.near ? l.m : 0 }));
  const money = F.done ? Math.round(lines.reduce((a, l) => a + l.gain, 0) * 10) / 10 : 0;
  return { lines, money, hits: F.done ? lines.filter(l => l.ok).length : 0 };
}
