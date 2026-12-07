// Fonctions de vie de la ligue, calculées à partir des données existantes (rien de plus n'est enregistré) :
// historique de l'équipe par étape, badges, résumé de la semaine (affiché le lundi).
import { values, entries, round1 } from './utils.js';

// Historique par étape : points Fantasy de chaque biathlète détenu au départ des courses de l'étape.
export function stageHistory(p, validatedRaces, scores, stageList) {
  const byStage = new Map();
  for (const r of validatedRaces) {
    const u = scores[r.id]?.users?.[p.uid];
    if (!u) continue;
    let h = byStage.get(r.stageId);
    if (!h) { h = { stageId: r.stageId, stage: stageList.find(s => s.id === r.stageId) || null, pts: 0, races: 0, athletes: {}, incomplete: 0, first: r.start }; byStage.set(r.stageId, h); }
    h.pts = round1(h.pts + (u.fantasy || 0)); h.races++;
    if (u.incomplete) h.incomplete++;
    entries(u.owned).forEach(([aid, v]) => { h.athletes[aid] = round1((h.athletes[aid] || 0) + v); });
  }
  return [...byStage.values()].sort((a, b) => b.first - a.first);
}

// Catalogue des badges : picto, titre, explication. L'ordre est celui de l'affichage.
export const BADGES = [
  { id: 'leader', pk: 'bib1', label: 'Dossard jaune', desc: 'Être 1er du classement général' },
  { id: 'raceKing', pk: 'crown', label: 'Roi de la course', desc: 'Meilleur score Fantasy de la ligue sur une course' },
  { id: 'stageKing', pk: 'trophy', label: 'Patron de l\'étape', desc: 'Meilleur joueur de la ligue sur une étape' },
  { id: 'flair', pk: 'star', label: 'Flair', desc: 'Avoir le vainqueur d\'une course dans son équipe' },
  { id: 'swHit', pk: 'flag', label: 'Coup de maître', desc: 'Son stage winner gagne une course de l\'étape' },
  { id: 'tir5', pk: 'tir', label: 'Carton', desc: '5 fois 5/5 au tir du jour' },
  { id: 'tir20', pk: 'aim', label: 'Sniper', desc: '20 fois 5/5 au tir du jour' },
  { id: 'pred40', pk: 'medal1', label: 'Devin', desc: '40 pronostics justes' },
  { id: 'assidu', pk: 'globe', label: 'Assidu', desc: 'Des pronostics sur 25 courses' },
];

// Badges gagnés par chaque participant : { uid: { badgeId: { at, note } } }
export function computeBadges({ participants, validatedRaces, scores, stageList, predictions, minigame }) {
  const out = Object.fromEntries(participants.map(p => [p.uid, {}]));
  const give = (uid, id, at, note = '') => { if (out[uid] && !out[uid][id]) out[uid][id] = { at, note }; };
  const stageName = id => { const s = stageList.find(x => x.id === id); return s?.location || s?.name || ''; };
  const stagePts = {};
  for (const r of validatedRaces) {
    const sc = scores[r.id]; if (!sc) continue;
    // Roi de la course
    let best = 0, bestUids = [];
    for (const p of participants) {
      const f = sc.users?.[p.uid]?.fantasy || 0;
      if (f > best) { best = f; bestUids = [p.uid]; } else if (f === best && f > 0) bestUids.push(p.uid);
      (stagePts[r.stageId] ||= {})[p.uid] = (stagePts[r.stageId][p.uid] || 0) + f;
    }
    bestUids.forEach(uid => give(uid, 'raceKing', r.start, stageName(r.stageId)));
    // Flair : vainqueur de la course dans l'équipe ; coup de maître : c'était son stage winner
    const winner = sc.summary?.winnerId;
    const sw = predictions['sw-' + r.stageId] || {};
    for (const p of participants) {
      const owned = sc.users?.[p.uid]?.owned || {};
      if (winner && winner in owned) {
        give(p.uid, 'flair', r.start, stageName(r.stageId));
        const pick = sw[p.uid];
        if (pick && (pick.M === winner || pick.F === winner)) give(p.uid, 'swHit', r.start, stageName(r.stageId));
      }
    }
  }
  // Patron de l'étape (étapes dont toutes les courses connues sont validées)
  for (const [sid, pts] of Object.entries(stagePts)) {
    const best = Math.max(...Object.values(pts));
    if (best > 0) Object.entries(pts).filter(([, v]) => v === best).forEach(([uid]) => give(uid, 'stageKing', 0, stageName(sid)));
  }
  for (const p of participants) {
    if (p.rank_general === 1 && p.general > 0) give(p.uid, 'leader', 0);
    const wins = values(minigame?.[p.uid]).filter(x => x?.done && x.hits === 5).sort((a, b) => a.at - b.at);
    // Seuils pensés pour s'obtenir sur plusieurs étapes (une étape ≈ 11 pronostics justes, 6 courses)
    if (wins[4]) give(p.uid, 'tir5', wins[4].at);
    if (wins[19]) give(p.uid, 'tir20', wins[19].at);
    if (p.predHits >= 40) give(p.uid, 'pred40', 0);
    if (p.predCount >= 25) give(p.uid, 'assidu', 0);
  }
  return out;
}

// Lundi 0 h (heure de Paris) de la semaine de t
function parisMonday(t) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hour12: false });
  const parts = Object.fromEntries(fmt.formatToParts(new Date(t)).map(x => [x.type, x.value]));
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday);
  const offset = new Date(new Date(t).toLocaleString('en-US', { timeZone: 'Europe/Paris' })).getTime() - new Date(new Date(t).toLocaleString('en-US', { timeZone: 'UTC' })).getTime();
  const midnight = Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset;
  return { start: midnight - dow * 86400e3, dow };
}

// Résumé de la semaine écoulée (lundi → dimanche), affiché le lundi. null s'il n'y a rien à raconter.
export function weeklySummary({ t, participants, validatedRaces, scores, minigame, athletes, force = false }) {
  const { start: thisMonday, dow } = parisMonday(t);
  if (dow !== 0 && !force) return null;
  const from = thisMonday - 7 * 86400e3, to = thisMonday;
  const races = validatedRaces.filter(r => r.start >= from && r.start < to);
  const name = uid => participants.find(p => p.uid === uid)?.name || '—';
  const top = (list, key) => list.filter(x => x[key] > 0).sort((a, b) => b[key] - a[key])[0] || null;

  const totals = participants.map(p => ({ uid: p.uid, name: p.name, pts: round1(races.reduce((s, r) => s + (scores[r.id]?.users?.[p.uid]?.fantasy || 0), 0)) }));
  const player = top(totals, 'pts');
  const preds = [];
  for (const r of races) for (const p of participants) { const m = scores[r.id]?.users?.[p.uid]?.predMoney || 0; if (m > 0) preds.push({ uid: p.uid, name: p.name, money: m, race: r }); }
  const pred = top(preds, 'money');
  const buys = [];
  for (const p of participants) for (const x of p.history || []) if (x.type === 'buy' && x.at >= from && x.at < to) buys.push({ uid: p.uid, name: p.name, price: Number(x.price) || 0, athlete: athletes[x.athleteId]?.name || x.athleteId });
  const transfer = top(buys, 'price');
  let tir = null;
  for (const p of participants) entries(minigame?.[p.uid]).forEach(([, x]) => {
    if (x?.done && x.hits === 5 && x.at >= from && x.at < to && Number(x.ms) >= 1000 && (!tir || x.ms < tir.ms)) tir = { uid: p.uid, name: name(p.uid), ms: Number(x.ms) };
  });
  if (!player && !pred && !transfer && !tir) return null;
  return { from, to, races: races.length, player, podium: totals.filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 3), pred, transfer, tir };
}

// Tableau des médailles d'une étape (Championnats du monde) : nations classées au total, puis à l'or, puis à l'argent.
export function medalTable(races, results, athletes) {
  const t = {};
  for (const r of races) for (const row of values(results[r.id]?.rows)) {
    const rk = Number(row.rank);
    if (!(rk >= 1 && rk <= 3)) continue;
    const n = row.nation || athletes[row.athleteId]?.nation;
    if (!n) continue;
    const x = (t[n] ||= { nation: n, g: 0, s: 0, b: 0, total: 0 });
    x[['g', 's', 'b'][rk - 1]]++; x.total++;
  }
  return Object.values(t).sort((a, b) => b.total - a.total || b.g - a.g || b.s - a.s);
}

// Pronostic du tableau des médailles : 3 nations dans l'ordre
export function evaluateWorlds(pred, table, scoring) {
  const lines = [];
  const top = table.slice(0, 3).map(x => x.nation);
  (pred?.N || []).slice(0, 3).forEach((n, i) => {
    if (!n) return;
    const exact = top[i] === n, inTop = top.includes(n);
    lines.push({ l: `${i + 1}${i ? 'e' : 're'} nation : ${n}`, ok: inTop, v: exact ? Number(scoring.worldsMedalExact) || 0 : inTop ? Number(scoring.worldsMedalPresence) || 0 : 0 });
  });
  return { pts: round1(lines.reduce((s, x) => s + x.v, 0)), lines };
}

// Gain réalisé au mercato : plus-values sur les ventes + plus-values latentes de l'effectif actuel
export function marketGain(txs, athletes) {
  const bought = {};
  let gain = 0;
  for (const x of txs) {
    if (x.type === 'buy') bought[x.athleteId] = Number(x.price) || 0;
    else if (x.type === 'sell' && x.athleteId in bought) { gain += (Number(x.price) || 0) - bought[x.athleteId]; delete bought[x.athleteId]; }
  }
  for (const [id, pr] of Object.entries(bought)) gain += (Number(athletes[id]?.price) || pr) - pr;
  return round1(gain);
}

// Alerte forfaits : biathlètes de l'équipe absents de la liste de départ publiée d'une course à venir (36 h).
// startLists = { raceId: { ids: [biathlètes au départ], at } } (lu par le robot sur biathlon.live).
// Renvoie [{ race, missing: [{ id, name }] }] pour le joueur p (participant de league()).
export function forfaitsFor(p, upcoming, startLists, now) {
  const out = [];
  if (!p?.roster?.length || !startLists) return out;
  for (const race of upcoming || []) {
    if (!race.start || race.start <= now || race.start - now > 36 * 3600e3 || race.gender === 'X') continue;
    const sl = startLists[race.id];
    if (!sl?.ids?.length) continue;
    const on = new Set(sl.ids);
    const missing = p.roster.filter(x => x.athlete && x.athlete.gender === race.gender && !on.has(x.id)).map(x => ({ id: x.id, name: x.athlete.name }));
    if (missing.length) out.push({ race, missing });
  }
  return out;
}
