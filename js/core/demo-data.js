// Données de DÉMONSTRATION — entièrement fictives.
// Biathlètes, sites, dates et résultats sont inventés pour tester le jeu. Ils sont écrits
// uniquement dans l'espace de données "demo" (datasets/demo) et ne sont jamais mélangés
// avec l'espace "official".

import { DEFAULT_SETTINGS, DEFAULT_SCORING, DEFAULT_REWARDS } from './defaults.js';
import { computeRaceScores, priceStep, ownershipAt } from './scoring.js';
import { round1, fmtSeconds } from './utils.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const MEN_FIRST = ['Lucas', 'Émile', 'Hugo', 'Anders', 'Jonas', 'Matteo', 'Felix', 'Oskar', 'Mikkel', 'Tobias', 'Nils', 'Paul', 'Léo', 'Erik', 'Simon'];
const WOMEN_FIRST = ['Léa', 'Clara', 'Ingrid', 'Sofia', 'Maja', 'Elin', 'Chiara', 'Lena', 'Anna', 'Julie', 'Nora', 'Emma', 'Tilda', 'Inès', 'Hanna'];
const LAST = ['Vasseur', 'Morel', 'Brekke', 'Halvorsen', 'Lindqvist', 'Rossetti', 'Wendler', 'Kofler', 'Aaltonen', 'Marchetti', 'Dufresne', 'Solheim',
  'Berglund', 'Steiner', 'Novak', 'Kowal', 'Fournel', 'Eklund', 'Huber', 'Valtonen', 'Rinaldi', 'Moser', 'Lefort', 'Tveit', 'Sandvik', 'Graf', 'Hollet', 'Ruud', 'Bianchi', 'Kask'];
// 4 nations au moins par catégorie pour pouvoir composer des relais fictifs
const NATIONS = [...Array(4)].flatMap(() => ['FRA', 'NOR', 'GER', 'SWE', 'ITA', 'AUT']).concat(['FRA', 'NOR', 'SUI', 'FIN', 'CZE', 'USA']);

export function buildDemoDataset(nowMs = Date.now()) {
  const R = rng(20262027);
  const day = 86400e3;
  const at = (d, h, m = 0) => { const x = new Date(nowMs + d * day); x.setHours(h, m, 0, 0); return x.getTime(); };

  // Biathlètes fictifs
  const athletes = {};
  const level = {};
  const makeGroup = (gender, firsts, offset) => {
    for (let i = 0; i < 30; i++) {
      const id = `demo-${gender.toLowerCase()}${String(i + 1).padStart(2, '0')}`;
      const name = `${firsts[i % firsts.length]} ${LAST[(i * 7 + offset) % LAST.length]}`;
      const lv = 1 - i / 30 + (R() - 0.5) * 0.15;
      level[id] = lv;
      const price = round1(Math.max(3, Math.min(22, 4 + lv * 17 + (R() - 0.5) * 2)));
      athletes[id] = { name, gender, nation: NATIONS[(i * 7 + offset) % NATIONS.length], price, active: true, photoUrl: '', history: { [at(-30, 8)]: price } };
    }
  };
  makeGroup('M', MEN_FIRST, 0);
  makeGroup('F', WOMEN_FIRST, 11);

  // Étapes et courses fictives (dates relatives à la date de chargement)
  const stages = {
    'demo-s1': { name: 'Étape démo 1', location: 'Valnordic', country: 'SWE', order: 1 },
    'demo-s2': { name: 'Étape démo 2', location: 'Hochalm', country: 'AUT', order: 2 },
    'demo-s3': { name: 'Étape démo 3', location: 'Lysvik', country: 'NOR', order: 3 },
    'demo-s4': { name: 'Étape démo 4', location: 'Col des Neiges', country: 'FRA', order: 4 },
  };
  const races = {};
  const addRace = (id, stageId, format, gender, start) => { races[id] = { stageId, format, gender, start, status: 'scheduled' }; };
  addRace('demo-r01', 'demo-s1', 'singleMixed', 'X', at(-12, 14, 15));
  addRace('demo-r02', 'demo-s1', 'mixedRelay', 'X', at(-12, 17, 10));
  addRace('demo-r03', 'demo-s1', 'sprint', 'F', at(-11, 14, 15));
  addRace('demo-r04', 'demo-s1', 'sprint', 'M', at(-11, 17, 15));
  addRace('demo-r05', 'demo-s1', 'pursuit', 'F', at(-10, 12, 30));
  addRace('demo-r06', 'demo-s1', 'pursuit', 'M', at(-10, 15, 0));
  addRace('demo-r07', 'demo-s2', 'individual', 'F', at(-5, 14, 15));
  addRace('demo-r08', 'demo-s2', 'individual', 'M', at(-5, 17, 15));
  addRace('demo-r09', 'demo-s2', 'relay', 'F', at(-4, 12, 30));
  addRace('demo-r10', 'demo-s2', 'relay', 'M', at(-4, 15, 0));
  addRace('demo-r11', 'demo-s3', 'sprint', 'F', at(3, 14, 15));
  addRace('demo-r12', 'demo-s3', 'sprint', 'M', at(3, 17, 15));
  addRace('demo-r13', 'demo-s3', 'pursuit', 'F', at(4, 12, 30));
  addRace('demo-r14', 'demo-s3', 'pursuit', 'M', at(4, 15, 0));
  addRace('demo-r15', 'demo-s3', 'mass', 'F', at(5, 12, 30));
  addRace('demo-r16', 'demo-s3', 'mass', 'M', at(5, 15, 15));
  addRace('demo-r17', 'demo-s4', 'shortIndividual', 'F', at(17, 14, 15));
  addRace('demo-r18', 'demo-s4', 'shortIndividual', 'M', at(17, 17, 15));
  addRace('demo-r19', 'demo-s4', 'relay', 'F', at(18, 12, 30));
  addRace('demo-r20', 'demo-s4', 'relay', 'M', at(18, 15, 0));
  addRace('demo-r21', 'demo-s4', 'mass', 'F', at(19, 12, 30));
  addRace('demo-r22', 'demo-s4', 'mass', 'M', at(19, 15, 15));

  // Résultats fictifs pour les courses passées
  const results = {};
  const ids = g => Object.keys(athletes).filter(id => athletes[id].gender === g);
  const shootings = { sprint: 2, pursuit: 4, individual: 4, shortIndividual: 4, mass: 4 };
  const sprintOrder = {};
  const indivResult = (raceId, race) => {
    const n = shootings[race.format];
    const perf = ids(race.gender).map(id => {
      const ski = 1 - level[id] * 0.06 + R() * 0.035;
      let misses = 0; for (let i = 0; i < n * 5; i++) if (R() > 0.86 + level[id] * 0.08) misses++;
      const base = race.format === 'sprint' ? 1380 : race.format === 'pursuit' ? 1850 : 2650;
      const skiSec = base * ski * (race.gender === 'F' ? 1.1 : 1);
      const total = skiSec + 62 + misses * (race.format === 'individual' ? 60 : 24) + R() * 15;
      return { id, skiSec, misses, total };
    });
    if (race.format === 'pursuit') {
      const so = sprintOrder[race.gender] || [];
      perf.forEach(p => { p.startPos = so.indexOf(p.id) + 1 || null; if (p.startPos) p.total += p.startPos * 4; });
    }
    perf.sort((a, b) => a.total - b.total);
    if (race.format === 'sprint') sprintOrder[race.gender] = perf.map(p => p.id);
    const win = perf[0].total;
    const rows = perf.slice(0, 40).map((p, i) => ({
      rank: i + 1, athleteId: p.id, nation: athletes[p.id].nation,
      time: i === 0 ? fmtSeconds(p.total) : '+' + fmtSeconds(p.total - win),
      skiTime: fmtSeconds(p.skiSec), misses: p.misses, status: 'OK', ...(p.startPos ? { startPos: p.startPos } : {}),
    }));
    rows.push({ rank: null, athleteId: perf[perf.length - 1].id, nation: athletes[perf[perf.length - 1].id].nation, status: 'DNF', misses: null });
    results[raceId] = { rows, source: 'demo', updatedAt: race.start + 3 * 3600e3 };
  };
  const relayResult = (raceId, race) => {
    const legs = race.format === 'singleMixed' ? 2 : 4;
    const nations = [...new Set(Object.values(athletes).map(a => a.nation))];
    const teams = nations.map(nat => {
      const pick = g => Object.keys(athletes).filter(id => athletes[id].nation === nat && athletes[id].gender === g);
      let members;
      if (race.gender === 'X') {
        const m = pick('M'), f = pick('F');
        const need = legs / 2;
        if (m.length < need || f.length < need) return null;
        members = [...f.slice(0, need), ...m.slice(0, need)];
      } else {
        members = pick(race.gender).slice(0, legs);
        if (members.length < legs) return null;
      }
      const lv = members.reduce((s, id) => s + level[id], 0) / members.length;
      const penalties = R() > 0.75 ? Math.floor(R() * 3) + 1 : 0;
      const spare = Math.floor(R() * 8);
      return { nat, members, penalties, spare, total: 4100 * (1 - lv * 0.05 + R() * 0.03) + penalties * 25 + spare * 8 };
    }).filter(Boolean).sort((a, b) => a.total - b.total);
    const win = teams[0].total;
    results[raceId] = {
      rows: teams.map((t, i) => ({ rank: i + 1, nation: t.nat, athleteIds: t.members, time: i === 0 ? fmtSeconds(t.total) : '+' + fmtSeconds(t.total - win), penalties: t.penalties, misses: t.spare, status: 'OK' })),
      source: 'demo', updatedAt: race.start + 3 * 3600e3,
    };
  };
  Object.entries(races).sort((a, b) => a[1].start - b[1].start).forEach(([id, race]) => {
    if (race.start > nowMs) return;
    race.status = 'finished';
    (race.format in shootings ? indivResult : relayResult)(id, race);
  });

  // Participants fictifs (bots) avec équipes et pronostics
  const bots = {
    'demo-bot-1': { name: 'Camille (démo)' },
    'demo-bot-2': { name: 'Thomas (démo)' },
    'demo-bot-3': { name: 'Sarah (démo)' },
  };
  const teams = {};
  const predictions = {};
  const buyTime = at(-20, 20);
  Object.keys(bots).forEach((uid, bi) => {
    const tx = {};
    let budget = DEFAULT_SETTINGS.initialBudget;
    ['M', 'F'].forEach(g => {
      const pool = ids(g).slice().sort(() => R() - 0.5);
      let count = 0;
      for (const id of pool) {
        if (count >= 5) break;
        const remainingSlots = (g === 'M' ? 10 : 5) - count - 1;
        if (athletes[id].price <= budget - remainingSlots * 4) {
          budget -= athletes[id].price; count++;
          tx[`t${bi}${g}${count}`] = { type: 'buy', athleteId: id, price: athletes[id].price, at: buyTime + count * 1000 + (g === 'F' ? 10000 : 0) };
        }
      }
    });
    teams[uid] = { transactions: tx };
    Object.entries(races).forEach(([rid, race]) => {
      if (race.start > nowMs) return;
      const res = results[rid];
      const top = res.rows.filter(r => r.status === 'OK').slice(0, 12);
      const key = r => (r.athleteId || r.nation);
      const pick = () => key(top[Math.floor(R() * top.length)]);
      const uniq = n => { const s = new Set(); while (s.size < n) s.add(pick()); return [...s]; };
      const relay = !race.format || ['relay', 'mixedRelay', 'singleMixed'].includes(race.format);
      const p = { winner: pick(), podium: uniq(3), top5: uniq(5), winnerMisses: Math.floor(R() * 3), updatedAt: race.start - 3600e3 };
      if (!relay) { p.bestSki = pick(); p.bestShooter = pick(); p.frenchTop10 = Math.floor(R() * 4); }
      (predictions[rid] ||= {})[uid] = p;
    });
  });

  // Calcul des points et ajustement des valeurs pour les courses passées
  const scores = {};
  const settings = { ...DEFAULT_SETTINGS, leagueName: 'Ligue de démonstration' };
  Object.entries(races).sort((a, b) => a[1].start - b[1].start).forEach(([rid, race]) => {
    if (!results[rid]) return;
    const sc = computeRaceScores({ race, result: results[rid], athletes, teams, predictions: predictions[rid], scoring: DEFAULT_SCORING, rewards: DEFAULT_REWARDS, participantIds: Object.keys(bots), now: race.start + 4 * 3600e3 });
    const pts = Object.entries(sc.athletes);
    const avg = pts.reduce((s, [, v]) => s + v.total, 0) / (pts.length || 1);
    const t = race.start + 4 * 3600e3;
    pts.forEach(([id, v]) => {
      const a = athletes[id]; if (!a) return;
      ({ price: a.price, bonus: a.formBonus } = priceStep(a.price, a.formBonus, v.total, avg, settings, race, v.rank));
      a.history[t] = a.price;
    });
    sc.priceAdjusted = true;
    scores[rid] = sc;
  });

  // Vérification : chaque bot doit posséder ses athlètes (sécurité)
  Object.keys(bots).forEach(uid => { if (!ownershipAt(teams[uid]).size) delete teams[uid]; });

  const news = {
    'demo-n1': { title: 'Bienvenue dans la ligue de démonstration', body: 'Toutes les données de cet espace (biathlètes, calendrier, résultats) sont fictives. Elles servent uniquement à tester le jeu.', at: at(-21, 9) },
    'demo-n2': { title: 'Mercato ouvert', body: 'Le mercato est ouvert jusqu\'au départ de la prochaine étape. Complétez votre équipe de 5 hommes et 5 femmes.', at: at(-3, 10) },
  };

  return { meta: { kind: 'demo', createdAt: nowMs, label: 'Données de démonstration fictives' }, settings, scoring: DEFAULT_SCORING, rewards: DEFAULT_REWARDS, athletes, stages, races, results, scores, teams, predictions, bots, news };
}
