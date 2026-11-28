#!/usr/bin/env node
// Synchronisation automatique avec les données publiques de l'IBU (biathlonresults.com).
// Lancé par GitHub Actions (.github/workflows/ibu-sync.yml) toutes les 15 minutes.
//
// Produit data/ibu/season.json : biathlètes engagés en Coupe du monde, calendrier (étapes et
// courses), résultats des courses terminées (classement, temps, temps de ski, fautes) et valeurs
// marchandes calculées à partir des résultats. Le fichier n'est réécrit que si les données changent.
//
// Aucune donnée n'est inventée : si l'IBU ne publie rien, les listes restent vides.

import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, athletePoints, adjustedPrice, isRelay } from '../js/core/scoring.js';
import { DEFAULT_SCORING, DEFAULT_SETTINGS } from '../js/core/defaults.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'data/ibu/season.json');
const API = process.env.IBU_API || 'https://biathlonresults.com/modules/sportapi/api';
const SEASON = process.env.IBU_SEASON || '2627';          // saison 2026-2027
const PREV_SEASON = String(Number(SEASON.slice(0, 2)) - 1).padStart(2, '0') + SEASON.slice(0, 2);
const DRY = process.argv.includes('--dry-run');
const log = (...a) => console.log('[ibu-sync]', ...a);

/* ------------------------------------------------------------------ Accès API */

async function get(path, { optional = false } = {}) {
  const url = `${API}/${path}`;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'fantasy-biathlon-sync' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } catch (e) {
      lastErr = e;
      await new Promise(r => setTimeout(r, 800 * attempt));
    }
  }
  if (optional) { log(`indisponible (ignoré) : ${path} — ${lastErr.message}`); return null; }
  throw new Error(`Échec de ${url} : ${lastErr.message}`);
}

const list = v => (Array.isArray(v) ? v : Array.isArray(v?.Rows) ? v.Rows : Array.isArray(v?.Results) ? v.Results : []);

/* ------------------------------------------------------------------ Correspondances */

function raceFormat(c) {
  const d = `${c.Description || ''} ${c.ShortDescription || ''}`.toLowerCase();
  const id = String(c.DisciplineId || '').toUpperCase();
  if (/single mixed/.test(d) || id === 'SR') return 'singleMixed';
  if (/mixed relay/.test(d)) return 'mixedRelay';
  if (/relay/.test(d) || id === 'RL') return String(c.catId || '').toUpperCase() === 'MX' ? 'mixedRelay' : 'relay';
  if (/mass start/.test(d) || id === 'MS') return 'mass';
  if (/pursuit/.test(d) || id === 'PU') return 'pursuit';
  if (/sprint/.test(d) || id === 'SP') return 'sprint';
  if (/short individual/.test(d) || id === 'SI') return 'shortIndividual';
  if (/individual/.test(d) || id === 'IN') return 'individual';
  return null; // entraînements, cérémonies… ignorés
}

function raceGender(c) {
  const cat = String(c.catId || '').toUpperCase();
  if (cat === 'SM' || cat === 'JM') return 'M';
  if (cat === 'SW' || cat === 'JW') return 'F';
  if (cat === 'MX') return 'X';
  const d = String(c.Description || '').toLowerCase();
  if (/mixed/.test(d)) return 'X';
  if (/women/.test(d)) return 'F';
  if (/men/.test(d)) return 'M';
  return null;
}

const toMs = s => { const t = Date.parse(s || ''); return Number.isNaN(t) ? null : t; };
const int = v => { const n = parseInt(String(v ?? '').trim(), 10); return Number.isNaN(n) ? null : n; };
const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s'-])\p{L}/gu, m => m.toUpperCase());

function athleteName(r) {
  if (r.GivenName || r.FamilyName) return `${titleCase(r.GivenName)} ${String(r.FamilyName || '').toUpperCase()}`.trim();
  return String(r.Name || r.ShortName || '').trim();
}

// "0+1+0+0" -> 1 ; "1" -> 1 ; "0+3" (relais : tours + pioches) -> [0, 3]
function sumShots(s) {
  if (s === null || s === undefined || s === '') return null;
  const parts = String(s).split(/[+\s]+/).map(int).filter(n => n !== null);
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
}
function relayShots(s) {
  // Format IBU des relais : "P+S" par tir ou au total (P = tours de pénalité, S = balles de pioche)
  const pairs = String(s || '').match(/\d+\+\d+/g) || [];
  if (!pairs.length) return { penalties: null, spares: null };
  return pairs.reduce((acc, p) => { const [a, b] = p.split('+').map(Number); return { penalties: acc.penalties + a, spares: acc.spares + b }; }, { penalties: 0, spares: 0 });
}

const STATUS = { DNF: 'DNF', DNS: 'DNS', DSQ: 'DSQ', DQ: 'DSQ', LAP: 'LAP', LPD: 'LAP', OTL: 'LAP' };

/* ------------------------------------------------------------------ Synchronisation */

async function main() {
  log(`saison ${SEASON} (précédente ${PREV_SEASON})`);
  const athletes = {};       // IBUId -> { name, gender, nation }
  const seen = (id, name, nation, gender) => {
    if (!id || !name) return;
    const a = athletes[id] ||= { name, nation: nation || '', gender: gender || null, active: true };
    if (!a.gender && gender) a.gender = gender;
    if (!a.nation && nation) a.nation = nation;
  };

  // 1. Étapes de Coupe du monde (Level 1)
  const events = list(await get(`Events?SeasonId=${SEASON}&Level=1`)).filter(e => !e.Level || Number(e.Level) === 1);
  log(`${events.length} étape(s) de Coupe du monde`);
  const stages = {}, races = {}, results = {};
  let order = 0;
  for (const e of events.sort((a, b) => (toMs(a.StartDate) || 0) - (toMs(b.StartDate) || 0))) {
    stages[e.EventId] = {
      name: e.ShortDescription || e.Description || e.Organizer || 'Étape',
      location: e.Organizer || e.ShortDescription || '',
      country: e.Nat || '',
      order: ++order,
      startDate: toMs(e.StartDate), endDate: toMs(e.EndDate),
      source: 'ibu',
    };
    const comps = list(await get(`Competitions?EventId=${encodeURIComponent(e.EventId)}`));
    for (const c of comps) {
      const format = raceFormat(c), gender = raceGender(c);
      const start = toMs(c.StartTime);
      if (!format || !gender || !c.RaceId) continue;
      races[c.RaceId] = { stageId: e.EventId, format, gender: (format === 'mixedRelay' || format === 'singleMixed') ? 'X' : gender, start, status: 'scheduled', ibuStatus: c.StatusText || '', label: c.ShortDescription || c.Description || '', source: 'ibu' };
    }
  }
  log(`${Object.keys(races).length} course(s) au calendrier`);

  // 2. Résultats des courses commencées
  const now = Date.now();
  for (const [raceId, race] of Object.entries(races)) {
    if (!race.start || race.start > now) continue;
    const data = await get(`Results?RaceId=${encodeURIComponent(raceId)}`, { optional: true });
    const rows = list(data?.Results ? data.Results : data);
    if (!rows.length) continue;
    const comp = data?.Competition || {};
    const official = /official|final/i.test(`${comp.StatusText || ''} ${race.ibuStatus}`) && !/unofficial/i.test(`${comp.StatusText || ''}`);
    const out = [];
    if (isRelay(race)) {
      const teams = rows.filter(r => r.IsTeam);
      for (const t of teams) {
        const members = rows.filter(r => !r.IsTeam && r.Nat === t.Nat && (r.Bib === t.Bib || String(r.Bib || '').split('-')[0] === String(t.Bib)))
          .sort((a, b) => (int(a.Leg) || 0) - (int(b.Leg) || 0));
        members.forEach(m => seen(m.IBUId, athleteName(m), m.Nat, race.gender === 'X' ? null : race.gender));
        const shots = relayShots(t.ShootingTotal || t.Shootings);
        const irm = STATUS[String(t.IRM || '').toUpperCase()];
        out.push({ rank: irm ? null : int(t.Rank), nation: t.Nat, athleteIds: members.map(m => m.IBUId).filter(Boolean), time: t.Rank === '1' || int(t.Rank) === 1 ? (t.TotalTime || t.Result || '') : (t.Behind || t.TotalTime || ''), penalties: shots.penalties, misses: shots.spares, status: irm || 'OK' });
      }
    } else {
      for (const r of rows) {
        if (r.IsTeam || !r.IBUId) continue;
        seen(r.IBUId, athleteName(r), r.Nat, race.gender);
        const irm = STATUS[String(r.IRM || '').toUpperCase()];
        const misses = r.ShootingTotal !== undefined && r.ShootingTotal !== null && r.ShootingTotal !== '' ? sumShots(r.ShootingTotal) : sumShots(r.Shootings);
        const row = { rank: irm ? null : int(r.Rank), athleteId: r.IBUId, nation: r.Nat || '', time: int(r.Rank) === 1 ? (r.TotalTime || r.Result || '') : (r.Behind || r.TotalTime || ''), skiTime: '', misses, status: irm || (int(r.Rank) ? 'OK' : 'DNS') };
        if (race.format === 'pursuit' || race.format === 'mass') { const sp = int(r.StartOrder) || int(r.StartRow); if (sp) row.startPos = sp; }
        out.push(row);
      }
      // Temps de ski (temps de parcours total) : analyse "CRST"
      const ski = list(await get(`AnalyticResults?RaceId=${encodeURIComponent(raceId)}&TypeId=CRST`, { optional: true }));
      const byId = Object.fromEntries(ski.filter(s => s.IBUId).map(s => [s.IBUId, s.TotalTime || s.Result || '']));
      out.forEach(row => { if (byId[row.athleteId]) row.skiTime = String(byId[row.athleteId]).replace(/^\+/, ''); });
    }
    if (!out.some(r => r.status === 'OK' && r.rank)) continue; // course en cours sans classement
    results[raceId] = { rows: out, source: 'ibu', official, ibuStatus: comp.StatusText || '' };
    race.status = 'finished';
  }
  log(`${Object.keys(results).length} course(s) avec résultats`);

  // 3. Biathlètes engagés : classements de la Coupe du monde (saison en cours et précédente)
  const prevRank = {};
  for (const season of [SEASON, PREV_SEASON]) {
    const cups = list(await get(`Cups?SeasonId=${season}`, { optional: true }));
    for (const cup of cups) {
      const id = String(cup.CupId || '');
      const g = /SMTS$/.test(id) ? 'M' : /SWTS$/.test(id) ? 'F' : null; // classement général (Total Score)
      if (!g || !/WRLCP/.test(id)) continue;
      const rows = list(await get(`CupResults?CupId=${encodeURIComponent(id)}`, { optional: true }));
      for (const r of rows) {
        if (!r.IBUId) continue;
        if (season === SEASON) seen(r.IBUId, athleteName(r), r.Nat, g);
        else {
          prevRank[r.IBUId] = int(r.Rank);
          if (int(r.Rank) && int(r.Rank) <= 60) seen(r.IBUId, athleteName(r), r.Nat, g); // titulaires probables
        }
      }
    }
  }
  for (const [id, a] of Object.entries(athletes)) if (!a.gender) delete athletes[id];
  log(`${Object.keys(athletes).length} biathlète(s) engagé(s)`);

  // 4. Valeurs marchandes : base selon le classement général de la saison précédente,
  //    puis évolution après chaque course terminée (même formule que l'application).
  const settings = { ...DEFAULT_SETTINGS };
  for (const [id, a] of Object.entries(athletes)) {
    const r = prevRank[id];
    a.price = Math.round((r ? Math.max(4, 22 - (r - 1) * 0.3) : 4) * 10) / 10;
    a.basePrice = a.price;
    a.history = { [Date.UTC(2026, 10, 1)]: a.price };
  }
  const finished = Object.entries(races).filter(([id]) => results[id]).sort((a, b) => a[1].start - b[1].start);
  for (const [id, race] of finished) {
    const pts = Object.entries(athletePoints(race, analyze(race, results[id], athletes), DEFAULT_SCORING));
    if (!pts.length) continue;
    const avg = pts.reduce((s, [, v]) => s + v.total, 0) / pts.length;
    const t = race.start + 3 * 3600e3;
    for (const [aid, v] of pts) {
      const a = athletes[aid]; if (!a) continue;
      a.price = adjustedPrice(a.price, v.total, avg, settings);
      a.history[t] = a.price;
    }
  }

  // 5. Écriture si changement
  const payload = { athletes, stages, races, results };
  const body = JSON.stringify(payload);
  let previous = null;
  try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* premier passage */ }
  const prevBody = previous ? JSON.stringify({ athletes: previous.athletes, stages: previous.stages, races: previous.races, results: previous.results }) : null;
  if (prevBody === body) { log('aucun changement'); return; }
  const doc = { meta: { kind: 'official', source: 'IBU — biathlonresults.com', season: SEASON, generatedAt: new Date().toISOString() }, ...payload };
  if (DRY) { log('mode test : fichier non écrit'); log(JSON.stringify(doc).slice(0, 1500)); return; }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(doc, null, 1) + '\n');
  log(`écrit : ${OUT}`);
}

main().catch(e => { console.error('[ibu-sync] ERREUR', e); process.exit(1); });
