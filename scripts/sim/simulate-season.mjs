// Simulation d'une saison complète pour équilibrer l'économie du jeu (budget, valeurs, pronostics, globes).
// Usage : node scripts/sim/simulate-season.mjs [nombreDeSaisons] [scénario]
// Utilise les vraies fonctions de l'application (points, pronostics, valeurs, globes) et le vrai calendrier.
import { readFileSync } from 'node:fs';
import { analyze, athletePoints, evaluatePrediction, priceStep, evaluateGlobes, isRelay } from '../../js/core/scoring.js';
import { DEFAULT_SETTINGS, DEFAULT_SCORING, DEFAULT_REWARDS } from '../../js/core/defaults.js';

const N = Number(process.argv[2]) || 200;
const SCEN = process.argv[3] || 'actuel';
const SURPRISES = Number(process.env.SURPRISES ?? 2);
const season = JSON.parse(readFileSync(new URL('../../data/ibu/season.json', import.meta.url)));

// Scénarios de réglages testés
const SCENARIOS = {
  actuel: { settings: {}, scoring: {}, rewards: {} },
  sansBond: { settings: { priceSurgeRank: 0 }, scoring: {}, rewards: {} }, // avant le bond de forme (04/12/2026)
  propose: { settings: { priceAutoMaxPct: 10, generalPredictionWeight: 10 }, scoring: { globeExact: 120, globePresence: 40, globePerfect: 250 }, rewards: { podiumExact: 0.8, podiumPresence: 0.3, perfectPodium: 1.5, coupDeCoeur: 1.5, bestComeback: 1.5 } },
};
const sc = SCENARIOS[SCEN] || JSON.parse(SCEN); // ou réglages en JSON : '{"settings":{...},"scoring":{...},"rewards":{...}}'
sc.settings ||= {}; sc.scoring ||= {}; sc.rewards ||= {};
const settings = { ...DEFAULT_SETTINGS, ...sc.settings };
const scoring = { ...DEFAULT_SCORING, ...sc.scoring };
const rewards = { ...DEFAULT_REWARDS, ...sc.rewards };

let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const poisson = l => { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= rnd(); } while (p > L); return k - 1; };

const stages = Object.entries(season.stages).map(([id, s]) => ({ id, ...s })).sort((a, b) => a.order - b.order);
const races = Object.entries(season.races).map(([id, r]) => ({ id, ...r })).filter(r => r.status !== 'cancelled').sort((a, b) => a.start - b.start);
const SHOTS = { sprint: 2, pursuit: 4, individual: 4, shortIndividual: 4, mass: 4 };

function runSeason() {
  // Biathlètes : force tirée autour de la valeur de départ (le niveau réel n'est pas parfaitement connu)
  const ath = {};
  for (const [id, a] of Object.entries(season.athletes)) {
    if (!a.gender) continue;
    const base = a.basePrice ?? a.price ?? 4;
    ath[id] = { id, name: a.name, nation: a.nation, gender: a.gender, price: base, base,
      ski: base + gauss() * 2.2, shoot: 0.11 + rnd() * 0.1 - (base - 4) * 0.002, pts: 0, form: [] };
  }
  // Révélations : quelques biathlètes à 4-6 M ont en réalité le niveau des meilleurs (cas Hedegart)
  for (const g of ['M', 'F']) Object.values(ath).filter(a => a.gender === g && a.base <= 6).sort(() => rnd() - 0.5).slice(0, SURPRISES).forEach(a => { a.ski = 18 + rnd() * 4; });
  const list = g => Object.values(ath).filter(a => a.gender === g);
  const players = [
    { name: 'Le collectionneur de stars', style: 'stars', skill: 0.8, trades: 3 },
    { name: 'Le chasseur de bonnes affaires', style: 'value', skill: 1.0, trades: 3 },
    { name: 'Le pronostiqueur', style: 'balanced', skill: 0.45, trades: 1 },
    { name: 'Le passif', style: 'balanced', skill: 1.2, trades: 0 },
    { name: 'Le joueur moyen', style: 'balanced', skill: 1.0, trades: 2 },
    { name: 'Le débutant', style: 'random', skill: 2.0, trades: 1 },
  ].map(p => ({ ...p, cash: settings.initialBudget, roster: new Set(), fantasy: 0, pred: 0, mini: 0, log: [] }));

  const form = a => a.form.length ? a.form.slice(-5).reduce((s, x) => s + x, 0) / Math.min(5, a.form.length) : (a.base - 4) * 3;
  const value = p => [...p.roster].reduce((s, id) => s + ath[id].price, 0);
  // Constitution / ajustement d'équipe : remplit les places libres au mieux selon la stratégie
  function fill(p) {
    for (const g of ['M', 'F']) {
      while ([...p.roster].filter(id => ath[id].gender === g).length < 5) {
        const need = 10 - p.roster.size; // places restantes
        const reserve = (need - 1) * 4.2;  // garder de quoi compléter avec des biathlètes à ~4 M
        const pool = list(g).filter(a => !p.roster.has(a.id) && a.price <= p.cash - reserve);
        if (!pool.length) break;
        const score = a => p.style === 'stars' ? a.price + rnd() : p.style === 'value' ? form(a) / a.price + rnd() * 0.3
          : p.style === 'random' ? rnd() * 10 + a.price * 0.3 : form(a) + rnd() * 8;
        const pick = pool.sort((x, y) => score(y) - score(x))[0];
        p.roster.add(pick.id); p.cash -= pick.price;
      }
    }
  }
  function mercato(p) {
    for (let k = 0; k < p.trades; k++) {
      // vend le biathlète le moins rentable (forme récente), rachète le meilleur abordable
      const worst = [...p.roster].sort((x, y) => form(ath[x]) - form(ath[y]))[0];
      const a = ath[worst]; p.roster.delete(worst); p.cash += a.price; fill(p);
    }
  }
  players.forEach(fill);

  // Pronostic des globes (à l'inscription, définitif) : top 10 selon la valeur de départ, bruité selon le niveau
  const globePred = p => Object.fromEntries(['M', 'F'].map(g => [g, list(g).map(a => ({ id: a.id, s: a.base + gauss() * 2.5 * p.skill })).sort((x, y) => y.s - x.s).slice(0, 10).map(x => x.id)]));
  players.forEach(p => { p.globes = globePred(p); });

  const results = {};
  const wcPts = {}; // classement général IBU simulé
  const timeline = [];
  let lastStage = null;
  const dream = g => list(g).sort((x, y) => form(y) - form(x)).slice(0, 5).reduce((s, a) => s + a.price, 0);

  for (const race of races) {
    if (race.stageId !== lastStage) { if (lastStage) players.forEach(mercato); lastStage = race.stageId; }
    const champ = stages.find(s => s.id === race.stageId)?.championship;
    const kF = champ ? settings.championshipCoef : 1, kP = champ ? settings.championshipPredCoef : 1;
    let rows;
    if (isRelay(race)) {
      const gs = race.gender === 'X' ? ['M', 'F'] : [race.gender];
      const nations = {};
      for (const g of gs) for (const a of list(g)) (nations[a.nation] ||= []).push(a);
      const legs = race.format === 'singleMixed' ? 1 : (race.gender === 'X' ? 2 : 4);
      rows = Object.entries(nations).map(([n, as]) => {
        const team = gs.flatMap(g => as.filter(a => a.gender === g).sort((x, y) => y.ski - x.ski).slice(0, legs));
        if (team.length < legs * gs.length) return null;
        const pen = team.reduce((s, a) => s + poisson(a.shoot * 2), 0);
        return { nation: n, athleteIds: team.map(a => a.id), s: team.reduce((s, a) => s + a.ski, 0) / team.length + gauss() * 1.5 - pen * 0.8, penalties: Math.max(0, pen - 3), misses: pen };
      }).filter(Boolean).sort((a, b) => b.s - a.s).map((r, i) => ({ ...r, rank: i + 1, status: 'OK' }));
    } else {
      let field = list(race.gender);
      if (race.format === 'mass') field = field.sort((x, y) => (wcPts[y.id] || y.base) - (wcPts[x.id] || x.base)).slice(0, 30);
      if (race.format === 'pursuit') {
        const sp = races.find(s => s.format === 'sprint' && s.stageId === race.stageId && s.gender === race.gender);
        const spr = sp && results[sp.id];
        if (spr) field = spr.rows.filter(r => r.rank <= 60).map(r => ({ ...ath[r.athleteId], startPos: r.rank }));
      }
      const shots = SHOTS[race.format] || 2;
      rows = field.map(a => {
        const misses = Array.from({ length: shots }, () => poisson(a.shoot * 5)).reduce((s, x) => s + Math.min(5, x), 0);
        const head = a.startPos ? -a.startPos * 0.12 : 0;
        return { athleteId: a.id, nation: a.nation, startPos: a.startPos || null, misses, s: a.ski + gauss() * 2 - misses * (race.format === 'individual' ? 2.2 : 1.1) + head, status: rnd() < 0.02 ? 'DNF' : 'OK' };
      }).sort((a, b) => (a.status === 'OK' ? 0 : 1) - (b.status === 'OK' ? 0 : 1) || b.s - a.s).map((r, i) => ({ ...r, rank: r.status === 'OK' ? i + 1 : null }));
    }
    const result = { rows };
    results[race.id] = result;
    const r2 = race.format === 'pursuit' ? { ...race, startRanks: Object.fromEntries(rows.filter(x => x.startPos).map(x => [x.athleteId, x.startPos])) } : race;
    const an = analyze(r2, result, ath);
    const ap = athletePoints(r2, an, scoring);
    // Classement IBU simulé (pour la mass-start et les globes)
    if (!isRelay(race)) rows.forEach(r => { if (r.rank && r.rank <= 40) wcPts[r.athleteId] = (wcPts[r.athleteId] || 0) + [90, 75, 60, 50, 45, 40, 36, 34, 32, 31][r.rank - 1] || (wcPts[r.athleteId] || 0) + Math.max(1, 41 - r.rank); });
    // Joueurs : points des biathlètes possédés + stage winner (×2 sur le mieux noté de chaque sexe) + pronostic
    for (const p of players) {
      let f = 0;
      for (const id of p.roster) f += (ap[id]?.total || 0);
      // Stage winner : le biathlète choisi (meilleure forme de l'équipe par sexe) compte double
      for (const g of ['M', 'F']) { const best = [...p.roster].filter(id => ath[id].gender === g).sort((x, y) => form(ath[y]) - form(ath[x]))[0]; if (best && ap[best]) f += ap[best].total * (scoring.stageWinnerCoef - 1) * 0.6; }
      p.fantasy += f * kF;
      // Pronostic : podium tiré des favoris, bruité selon le niveau du joueur ; coup de cœur hors 15 plus chers
      let pred = null;
      if (isRelay(race)) {
        const ns = rows.map(r => ({ n: r.nation, s: r.s + gauss() * 3 * p.skill })).sort((a, b) => b.s - a.s);
        pred = { podium: ns.slice(0, 3).map(x => x.n) };
      } else {
        const fav = rows.map(r => ({ id: r.athleteId, s: ath[r.athleteId].ski + form(ath[r.athleteId]) * 0.03 + gauss() * 2.4 * p.skill })).sort((a, b) => b.s - a.s);
        const top15 = new Set(list(race.gender).sort((x, y) => y.price - x.price).slice(0, 15).map(a => a.id));
        const cdc = fav.find(x => !top15.has(x.id));
        pred = { podium: fav.slice(0, 3).map(x => x.id), coupDeCoeur: cdc?.id };
        if (race.format === 'pursuit') pred.bestComeback = rows.filter(r => r.startPos > 25).sort(() => rnd() - 0.5)[0]?.athleteId;
      }
      const ev = evaluatePrediction(r2, an, pred, rewards);
      p.pred += ev.money * kP; p.cash += ev.money * kP;
    }
    // Valeurs marchandes (hors relais)
    if (!isRelay(race)) {
      const vals = Object.entries(ap); const avg = vals.reduce((s, [, v]) => s + v.total, 0) / vals.length;
      for (const [id, v] of vals) { ({ price: ath[id].price, bonus: ath[id].bonus } = priceStep(ath[id].price, ath[id].bonus, v.total, avg, settings, race, v.rank)); ath[id].form.push(v.total); }
    }
    timeline.push({ race: race.id, stage: race.stageId, players: players.map(p => ({ wealth: p.cash + value(p), cash: p.cash, value: value(p), fantasy: p.fantasy, pred: p.pred })), dream: dream('M') + dream('F') });
  }
  // Tir du jour : ~120 jours de saison, réussite 25 à 40 %
  // de 5/5, soit q par balle (une faute arrête le tir) : espérance = points par cible × (q + q² + … + q⁵) + bonus × q⁵
  players.forEach(p => { const win = 0.25 + rnd() * 0.15, q = win ** (1 / 5);
    p.mini = Math.round(120 * (scoring.minigameHit * [1, 2, 3, 4, 5].reduce((s, k) => s + q ** k, 0) + scoring.minigameBonus * win)); p.fantasy += p.mini; });
  // Globes : classement final simulé
  const standings = Object.fromEntries(['M', 'F'].map(g => [g, list(g).sort((x, y) => (wcPts[y.id] || 0) - (wcPts[x.id] || 0)).slice(0, 10).map(a => a.id)]));
  players.forEach(p => { p.globePts = evaluateGlobes(p.globes, standings, scoring).pts; p.fantasy += p.globePts; p.general = p.fantasy + p.pred * settings.generalPredictionWeight; });
  return { players, timeline };
}

// Agrégation sur N saisons
const agg = {}; const dreamAt = {}; let stageIdx = {};
stages.forEach((s, i) => stageIdx[s.id] = i);
const champWin = {}; const swing = []; const ratio = {};
const beforeGlobes = []; const gdiff = []; const gmax = [];
for (let k = 0; k < N; k++) {
  seed = 1000 + k * 7919;
  const { players, timeline } = runSeason();
  for (const p of players) {
    const a = agg[p.name] ||= { fantasy: 0, pred: 0, globe: 0, mini: 0, general: 0, wealthMid: 0, wealthEnd: 0, rank: 0 };
    a.fantasy += p.fantasy / N; a.pred += p.pred / N; a.globe += p.globePts / N; a.mini += p.mini / N; a.general += p.general / N;
  }
  const midIdx = timeline.findIndex(t => stageIdx[t.stage] >= 4);
  players.forEach((p, i) => { agg[p.name].wealthMid += timeline[midIdx].players[i].wealth / N; agg[p.name].wealthEnd += timeline.at(-1).players[i].wealth / N; });
  // À quelle étape la richesse du meilleur joueur dépasse-t-elle le coût de la « dream team » (5+5 meilleurs en forme) ?
  const idx = timeline.findIndex(t => Math.max(...t.players.map(x => x.wealth)) >= t.dream);
  const st = idx < 0 ? 'jamais' : stages[stageIdx[timeline[idx].stage]].location;
  dreamAt[st] = (dreamAt[st] || 0) + 1;
  // Effet des globes : le classement change-t-il à cause d'eux ?
  const order = players.slice().sort((a, b) => b.general - a.general).map(p => p.name);
  const before = players.slice().sort((a, b) => (b.general - b.globePts) - (a.general - a.globePts)).map(p => p.name);
  champWin[order[0]] = (champWin[order[0]] || 0) + 1;
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) gdiff.push(Math.abs(players[i].globePts - players[j].globePts));
  gmax.push(Math.max(...players.map(p => p.globePts)) - Math.min(...players.map(p => p.globePts)));
  if (order[0] !== before[0]) swing.push(1); else swing.push(0);
  const sorted = players.slice().sort((a, b) => b.general - a.general);
  beforeGlobes.push(sorted[0].general - sorted[1].general);
  for (const t of timeline) { const loc = stages[stageIdx[t.stage]].location; const best = Math.max(...t.players.map(x => x.wealth)); const med = t.players.map(x => x.wealth).sort((a, b) => a - b)[2]; (ratio[loc] ||= { best: 0, med: 0, n: 0 }); ratio[loc].best += best / t.dream; ratio[loc].med += med / t.dream; ratio[loc].n++; }
  if (k === 0) { globalThis.sample = timeline.filter((t, i) => i === timeline.length - 1 || timeline[i + 1].stage !== t.stage).map(t => ({ stage: stages[stageIdx[t.stage]].location, dream: Math.round(t.dream), wealth: t.players.map(x => Math.round(x.wealth)), cash: t.players.map(x => Math.round(x.cash)) })); }
}
const r = v => Math.round(v);
console.log(`Scénario « ${SCEN} » · ${N} saisons simulées · ${races.length} courses\n`);
console.log('Joueur | Fantasy (dont globes, tir) | Gains pronos (M) | Général | Richesse mi-saison → fin (M) | Titres');
for (const [n, a] of Object.entries(agg)) console.log(`${n} | ${r(a.fantasy)} (globes ${r(a.globe)}, tir ${r(a.mini)}) | ${r(a.pred)} | ${r(a.general)} | ${r(a.wealthMid)} → ${r(a.wealthEnd)} | ${r(100 * (champWin[n] || 0) / N)} %`);
console.log('\nDream team (5 H + 5 F les plus en forme) atteignable par le plus riche à partir de :', Object.entries(dreamAt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${r(100 * v / N)} %`).join(', '));
console.log(`Les globes changent le vainqueur final dans ${r(100 * swing.reduce((s, x) => s + x, 0) / N)} % des saisons ; écart moyen 1er-2e : ${r(beforeGlobes.reduce((s, x) => s + x, 0) / N)} pts`);
console.log('\nSaison type (fin de chaque étape) : coût dream team vs richesse des joueurs');
for (const s of globalThis.sample) console.log(`${s.stage.padEnd(22)} dream ${s.dream} M | richesse ${s.wealth.join(' / ')}`);
console.log('\nRichesse / coût dream team (moyenne) : meilleur joueur · joueur médian');
for (const [k, v] of Object.entries(ratio)) console.log(`${k.padEnd(22)} ${Math.round(100 * v.best / v.n)} % · ${Math.round(100 * v.med / v.n)} %`);
gdiff.sort((a, b) => a - b);
console.log(`\nGlobes : écart entre deux joueurs, médiane ${r(gdiff[gdiff.length >> 1])} pts, 1 fois sur 4 plus de ${r(gdiff[Math.floor(gdiff.length * 0.75)])} pts ; écart max-min moyen dans la ligue ${r(gmax.reduce((s, x) => s + x, 0) / gmax.length)} pts`);
