#!/usr/bin/env node
// Synchronisation automatique depuis les pages publiques de biathlon.live
// (site indépendant qui publie les résultats officiels de la Coupe du monde IBU).
// Lancé par GitHub Actions (.github/workflows/ibu-sync.yml).
//
// Produit data/ibu/season.json, lu par l'application : biathlètes, calendrier (étapes et courses),
// résultats (classement, temps, fautes au tir) et valeurs marchandes calculées.
//
// Règles de politesse respectées :
//  - seules les pages publiques autorisées par robots.txt sont lues (jamais /api/ ni /fl_server/) ;
//  - une seconde d'attente entre deux requêtes ;
//  - les étapes terminées et les résultats officiels déjà récupérés ne sont plus relus.
// Usage privé et non commercial (ligue entre amis), conformément aux mentions légales du site.
// Aucune donnée n'est inventée : ce qui n'est pas publié reste vide.

import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, athletePoints, priceStep, isRelay } from '../js/core/scoring.js';
import { DEFAULT_SCORING, DEFAULT_SETTINGS, RELAY_LEGS_FROM, seasonAt, seasonShort, seasonYear } from '../js/core/defaults.js';
import { parseTime } from '../js/core/utils.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'data/ibu/season.json');
const SITE = 'https://biathlon.live';
// Saison suivie : déduite de la date (nouvelle saison au 1er mai), ou forcée par la variable BL_SEASON (ex. 2027-28).
// Au changement de saison, le fichier de la saison finie est d'abord rangé dans data/ibu/archive/<saison>.json.
const SEASON = process.env.BL_SEASON || seasonShort(seasonAt(Date.now()));
const PREV_SEASON = SEASON.replace(/^(\d{4})-(\d{2})$/, (_, a, b) => `${+a - 1}-${String(+b - 1).padStart(2, '0')}`);
// Changements de programme annoncés par l'IBU que le calendrier de biathlon.live n'a pas repris : [heure du site, heure réelle].
// La correction ne s'applique que tant que le site affiche l'ancienne heure ; s'il se met à jour, c'est lui qui fait foi.
// Pokljuka, chutes de neige : relais avancés au samedi 2 janvier, sprints repoussés au dimanche 3 (communiqué IBU).
const RESCHEDULED = {
  '2026-27-world-cup-pokljuka-mens-4x7-5km-relay': ['2027-01-03T11:35+01:00', '2027-01-02T11:25+01:00'],
  '2026-27-world-cup-pokljuka-womens-4x6km-relay': ['2027-01-03T14:15+01:00', '2027-01-02T14:10+01:00'],
  '2026-27-world-cup-pokljuka-mens-10km-sprint': ['2027-01-02T11:25+01:00', '2027-01-03T11:35+01:00'],
  '2026-27-world-cup-pokljuka-womens-7-5km-sprint': ['2027-01-02T14:10+01:00', '2027-01-03T14:15+01:00'],
};
const realStart = (raceId, start) => { const [from, to] = RESCHEDULED[raceId] || []; return from && start === Date.parse(from) ? Date.parse(to) : start; };
const DRY = process.argv.includes('--dry-run');
const FULL = process.argv.includes('--full'); // relit tout, sans cache
const UA = 'fantasy-biathlon-sync/1.0 (ligue privée, usage non commercial; 1 requête/s)';
const log = (...a) => console.log('[biathlon.live]', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ------------------------------------------------------------------ Accès aux pages */

let requests = 0;
async function page(path) {
  if (/^\/(api|fl_server)\//.test(path)) throw new Error(`Chemin interdit par robots.txt : ${path}`);
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (requests++) await sleep(1000);
    try {
      const res = await fetch(SITE + path, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) { lastErr = e; await sleep(2000 * attempt); }
  }
  throw new Error(`Échec de ${SITE + path} : ${lastErr.message}`);
}

/* ------------------------------------------------------------------ Outils d'analyse HTML */

const decode = s => String(s ?? '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
const text = html => decode(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const toMs = s => { const t = Date.parse(s || ''); return Number.isNaN(t) ? null : t; };
const int = v => { const n = parseInt(String(v ?? '').trim(), 10); return Number.isNaN(n) ? null : n; };
const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s'-])\p{L}/gu, m => m.toUpperCase());
// "Elvira OEBERG" -> "Elvira OEBERG" (prénom en casse normale, nom en majuscules : déjà le format du site)
const cleanName = s => text(s).replace(/^(\S.*?)\s+([\p{Lu}][\p{Lu}' -]+)$/u, (_, g, f) => `${titleCase(g)} ${f}`);
const athleteId = name => 'bl-' + slug(name);

function jsonLd(html, type) {
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try { const j = JSON.parse(m[1]); if (j['@type'] === type) return j; } catch { /* ignoré */ }
  }
  return null;
}

/* ------------------------------------------------------------------ Correspondances */

function raceFormat(title) {
  const d = title.toLowerCase();
  if (/single mixed/.test(d)) return 'singleMixed';
  if (/mixed/.test(d) && /relay/.test(d)) return 'mixedRelay';
  if (/relay/.test(d)) return 'relay';
  if (/mass start/.test(d)) return 'mass';
  if (/pursuit/.test(d)) return 'pursuit';
  if (/sprint/.test(d)) return 'sprint';
  if (/short individual/.test(d)) return 'shortIndividual';
  if (/individual/.test(d)) return 'individual';
  return null;
}
function raceGender(title, format) {
  if (format === 'mixedRelay' || format === 'singleMixed') return 'X';
  const d = title.toLowerCase();
  if (/^women|women's/.test(d)) return 'F';
  if (/^men|men's/.test(d)) return 'M';
  return null;
}
const STATUS = { DNF: 'DNF', DNS: 'DNS', DSQ: 'DSQ', DQ: 'DSQ', LAP: 'LAP', LPD: 'LAP', OTL: 'LAP' };

/* ------------------------------------------------------------------ Pages */

// Calendrier : liste des étapes de Coupe du monde avec leur pays (code CIO à 3 lettres)
function parseCalendar(html) {
  const out = [];
  const re = /href="\/en\/events\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    const id = m[1];
    if (!id.startsWith(`${SEASON}-world-cup-`) || out.some(e => e.id === id)) continue;
    const nat = (m[2].match(/<span class="text-slate-400">([A-Z]{3})<\/span>/) || m[2].match(/alt="([A-Z]{3})"/) || [])[1] || '';
    const name = text((m[2].match(/<span class="text-lg font-semibold[^"]*">([^<]+)<\/span>/) || [])[1] || '');
    out.push({ id, nat, name });
  }
  return out;
}

// Étape : dates (JSON-LD) et liste des courses
function parseEvent(html, id) {
  const ld = jsonLd(html, 'SportsEvent') || {};
  const races = [];
  const re = new RegExp(`<a class="group relative flex[^"]*"[^>]*href="/en/events/${id}/races/([a-z0-9-]+)">([\\s\\S]*?)</a>`, 'g');
  for (const m of html.matchAll(re)) {
    const start = toMs((m[2].match(/datetime="([^"]+)"/) || [])[1]);
    const title = text((m[2].match(/group-hover:text-brand-700">([^<]+)</) || [])[1] || '');
    if (!races.some(r => r.slug === m[1])) races.push({ slug: m[1], start, title });
  }
  return {
    name: decode(ld.name || ''),
    location: decode(ld.location?.address?.addressLocality || ''),
    startDate: toMs(ld.startDate), endDate: ld.endDate ? toMs(ld.endDate) + 86399e3 : null,
    races,
  };
}

// Statut affiché en tête de la page de course ("Official results", "Start list", "Live"…)
function raceBadge(html) {
  return text((html.match(/rounded-full px-3 py-1 text-xs font-semibold uppercase[^>]*>([^<]+)</) || [])[1] || '');
}

// Résultats individuels : tableau # | Dossard | Biathlète | Nation | Tir | Temps | Écart | Pts
function parseIndividual(html) {
  const rows = [];
  const tbody = (html.match(/<tbody[\s\S]*?<\/tbody>/) || [''])[0];
  for (const tr of tbody.match(/<tr[\s\S]*?<\/tr>/g) || []) {
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1]);
    if (td.length < 7) continue;
    const rankTxt = text(td[0]).toUpperCase();
    const name = cleanName(td[2]);
    const nation = text(td[3]) || (td[2].match(/alt="([A-Z]{3})"/) || [])[1] || '';
    if (!name) continue;
    const shoot = text(td[4]);
    const total = shoot.match(/\((\d+)\)/);
    const misses = total ? +total[1] : (shoot.match(/\d+/g) || []).reduce((s, n) => s + +n, 0);
    const status = STATUS[rankTxt] || (int(rankTxt) ? 'OK' : 'DNS');
    const time = text(td[5]), behind = text(td[6]);
    rows.push({ rank: status === 'OK' ? int(rankTxt) : null, name, nation, time: int(rankTxt) === 1 ? time : (behind || time), skiTime: '', misses: shoot ? misses : null, status });
  }
  return rows;
}

// Liste de départ d'une course individuelle : structure inconnue à l'avance, lecture tolérante.
// Chaque ligne de tableau qui porte un drapeau (code pays à 3 lettres) et un nom donne un partant.
export function parseStartList(html) {
  const out = [];
  for (const tbody of html.match(/<tbody[\s\S]*?<\/tbody>/g) || []) {
    for (const tr of tbody.match(/<tr[\s\S]*?<\/tr>/g) || []) {
      const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1]);
      const nation = (tr.match(/alt="([A-Z]{3})"/) || [])[1] || td.map(x => text(x)).find(x => /^[A-Z]{3}$/.test(x)) || '';
      // Nom : la cellule de texte la plus longue sans chiffre
      const name = td.map(x => cleanName(x)).filter(x => x && /[a-z]/i.test(x) && !/\d/.test(x) && !/^[A-Z]{3}$/.test(x)).sort((a, b) => b.length - a.length)[0];
      if (name && nation) out.push({ name, nation });
    }
  }
  return out;
}

// Liste de départ d'un relais : { NOR: [{ name }, …], … } dans l'ordre des dossards, ou null si illisible.
// Même page que les résultats : d'abord les blocs <article> par équipe (avec liens vers les relayeurs),
// sinon un tableau où chaque ligne porte un relayeur et sa nation (regroupés par nation, dans l'ordre).
export function relayStartList(html, legs) {
  let teams = parseRelay(html).filter(t => t.nation && t.members.length).map(t => [t.nation, t.members.map(m => m.name)]);
  if (!teams.length) {
    const by = new Map();
    for (const r of parseStartList(html)) { if (!by.has(r.nation)) by.set(r.nation, []); by.get(r.nation).push(r.name); }
    teams = [...by];
  }
  // Lecture acceptée si la plupart des équipes ont bien le bon nombre de relayeurs
  const ok = teams.filter(([, l]) => l.length === legs);
  if (ok.length < 5 || ok.length < teams.length * 0.8) return null;
  return Object.fromEntries(ok.map(([n, l]) => [n, l.map(name => ({ name }))]));
}

// Résultats des relais : un bloc <article> par équipe, avec ses relayeurs
export function parseRelay(html) {
  const teams = [];
  for (const art of html.match(/<article[\s\S]*?<\/article>/g) || []) {
    const header = (art.match(/<header[\s\S]*?<\/header>/) || [''])[0];
    if (!header) continue;
    const rankTxt = text((header.match(/<span[^>]*>\s*<span[^>]*>([^<]*)<\/span>/) || [])[1] || '').toUpperCase();
    const nation = (header.match(/alt="([A-Z]{3})"/) || [])[1] || '';
    const info = text((header.match(/<h3[\s\S]*?<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
    const ps = [...header.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => text(m[1]));
    const time = ps.reverse().find(p => /^\+?\d+:\d/.test(p)) || '';
    const spares = int((info.match(/(\d+)\s+spare/) || [])[1]) ?? 0;
    const penalties = int((info.match(/(\d+)\s+penalt/) || [])[1]) ?? 0;
    const links = [...art.matchAll(/<a[^>]*href="\/en\/athletes\/([a-z0-9-]+)"[^>]*>([^<]+)<\/a>/g)];
    const members = links.map(m => ({ slug: m[1], name: cleanName(m[2]) }));
    // Détail de chaque relais (entre le lien du relayeur et le suivant) : tir « tours + pioches » par tir, temps de passage
    links.forEach((m, i) => {
      const seg = art.slice(m.index + m[0].length, links[i + 1]?.index ?? art.length);
      const toks = seg.replace(/<[^>]+>/g, ' ').split(/\s+/).map(s => s.trim()).filter(Boolean);
      const shots = toks.filter(s => /^\d+\+\d+$/.test(s)).map(s => s.split('+').map(Number));
      const split = toks.find(s => /^(\d+:)?\d{1,2}:\d{2}\.\d$/.test(s)) || null;
      members[i].leg = shots.length && split ? { pen: shots.reduce((a, x) => a + x[0], 0), spare: shots.reduce((a, x) => a + x[1], 0), split } : null;
    });
    const status = STATUS[rankTxt] || (int(rankTxt) ? 'OK' : 'DNF');
    teams.push({ rank: status === 'OK' ? int(rankTxt) : null, nation, members, time, penalties, misses: spares, status });
  }
  return teams;
}

// Classement général (Total Score) : # | Biathlète | Nation | Points
function parseRanking(html) {
  const out = [];
  const tbody = (html.match(/<tbody[\s\S]*?<\/tbody>/) || [''])[0];
  for (const tr of tbody.match(/<tr[\s\S]*?<\/tr>/g) || []) {
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1]);
    const rank = int(text(td[0]));
    const name = cleanName((td[1]?.match(/<a[^>]*href="\/en\/athletes\/[^"]+"[^>]*>([^<]+)<\/a>/) || [])[1] || '');
    if (!rank || !name) continue;
    out.push({ rank, name, nation: text(td[2]) || (td[1].match(/alt="([A-Z]{3})"/) || [])[1] || '', points: int(text(td[3])) });
  }
  return out;
}

/* ------------------------------------------------------------------ Synchronisation */

async function main() {
  let previous = null;
  try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* premier passage */ }
  if (previous?.meta?.season && previous.meta.season !== SEASON) {
    const arch = join(ROOT, `data/ibu/archive/${previous.meta.season}.json`);
    let exists = false; try { await readFile(arch); exists = true; } catch { /* pas encore archivée */ }
    if (!exists && !DRY) { await mkdir(dirname(arch), { recursive: true }); await writeFile(arch, JSON.stringify(previous, null, 1) + '\n'); }
    log(`nouvelle saison ${SEASON} : ${previous.meta.season} ${exists ? 'déjà archivée' : 'archivée'} dans data/ibu/archive/`);
    previous = null;
  }
  const cache = !FULL && previous?.meta?.provider === 'biathlon.live' ? previous : null;
  const now = Date.now();

  const athletes = {};
  const seen = (name, nation, gender) => {
    if (!name) return null;
    const id = athleteId(name);
    const a = athletes[id] ||= { name, nation: nation || '', gender: gender || null, active: true };
    if (!a.gender && gender) a.gender = gender;
    if (!a.nation && nation) a.nation = nation;
    return id;
  };
  // Biathlètes déjà connus (genre déterminé par une course individuelle précédente)
  for (const [id, a] of Object.entries(cache?.athletes || {})) athletes[id] = { name: a.name, nation: a.nation, gender: a.gender, active: true };

  // 1. Calendrier de la Coupe du monde
  const cal = await page(`/en/calendar/${SEASON}/world-cup`);
  if (!cal) throw new Error('Calendrier introuvable');
  const events = parseCalendar(cal);
  log(`${events.length} étape(s) de Coupe du monde`);
  if (!events.length) throw new Error('Aucune étape lue : la structure du site a peut-être changé');

  const stages = {}, races = {}, results = {};
  let order = 0;
  for (const ev of events) {
    const cachedStage = cache?.stages?.[ev.id];
    const cachedRaces = Object.entries(cache?.races || {}).filter(([, r]) => r.stageId === ev.id);
    const stageDone = cachedStage?.endDate && cachedStage.endDate < now - 86400e3 &&
      cachedRaces.length && cachedRaces.every(([id]) => cache.results?.[id]?.official);
    const fromCache = () => ({ ...cachedStage, races: cachedRaces.map(([id, r]) => ({ slug: id.slice(ev.id.length + 1), start: r.start, title: r.label })) });
    let info;
    if (stageDone) info = fromCache();
    else {
      const html = await page(`/en/events/${ev.id}`);
      // Page momentanément introuvable : on garde l'étape déjà connue plutôt que de la faire disparaître
      if (!html) { if (cachedStage) info = fromCache(); else continue; }
      else info = parseEvent(html, ev.id);
      if (!info.races.length && cachedRaces.length) info = { ...fromCache(), ...Object.fromEntries(Object.entries(info).filter(([k, v]) => k !== 'races' && v)) };
    }
    stages[ev.id] = {
      name: info.name || `Coupe du monde ${ev.name}`,
      location: info.location || ev.name,
      country: ev.nat || cachedStage?.country || '',
      order: ++order,
      startDate: info.startDate ?? null, endDate: info.endDate ?? null,
      championship: /world championships/i.test(info.name || ''),
      source: 'ibu', provider: 'biathlon.live',
    };
    for (const r of info.races) {
      const format = raceFormat(r.title), gender = raceGender(r.title, format);
      if (!format || !gender) continue;
      races[`${ev.id}-${r.slug}`] = { stageId: ev.id, format, gender, start: realStart(`${ev.id}-${r.slug}`, r.start), status: 'scheduled', label: r.title, slug: r.slug, source: 'ibu', provider: 'biathlon.live' };
    }
  }
  log(`${Object.keys(races).length} course(s) au calendrier`);

  // 2. Résultats des courses commencées
  for (const [raceId, race] of Object.entries(races)) {
    if (!race.start || race.start > now) continue;
    const cached = cache?.results?.[raceId];
    // Relais déjà officiels mais sans le détail par relayeur : relus une fois pour le calcul individuel
    const needLegs = isRelay(race) && race.start >= RELAY_LEGS_FROM && now - race.start < 2 * 86400e3 && Object.values(cached?.rows || {}).some(r => r.status === 'OK' && !r.legs);
    if (cached?.official && !needLegs) { results[raceId] = cached; race.status = 'finished'; continue; }
    const html = await page(`/en/events/${race.stageId}/races/${race.slug}`);
    // Résultat déjà connu (provisoire) : conservé si la page est momentanément indisponible ou illisible
    const keepCached = () => { if (cached) { results[raceId] = cached; race.status = 'finished'; } };
    if (!html) { keepCached(); continue; }
    const badge = raceBadge(html);
    const official = /official/i.test(badge) && !/unofficial/i.test(badge);
    let rows = [];
    if (race.format === 'relay' || race.format === 'mixedRelay' || race.format === 'singleMixed') {
      const teams = parseRelay(html);
      const winSec = parseTime(teams.find(t => t.rank === 1)?.time);
      for (const t of teams) {
        // Relais mixtes : l'ordre des relais suit le nom de l'épreuve (w-m = femmes d'abord)
        const womenFirst = !/-m-w(-|$)/.test(race.slug);
        const legGender = i => race.gender !== 'X' ? race.gender
          : race.format === 'singleMixed' ? ((i % 2 === 0) === womenFirst ? 'F' : 'M')
          : ((i < t.members.length / 2) === womenFirst ? 'F' : 'M');
        const ids = [...new Set(t.members.map((m, i) => seen(m.name, t.nation, legGender(i))).filter(Boolean))];
        const legIds = t.members.map((m, i) => seen(m.name, t.nation, legGender(i)));
        // Contrôle : le dernier temps de passage doit retomber sur le temps de l'équipe (sinon on garde le calcul par équipe)
        // Temps affiché en absolu (équipes proches du vainqueur) ou en écart « +x » ; équipe doublée : pas de temps, passages croissants exigés
        const teamSec = !t.time ? null : /^\+/.test(t.time) ? (winSec !== null ? winSec + parseTime(t.time) : null) : parseTime(t.time);
        const splits = t.members.map(m => parseTime(m.leg?.split));
        const rising = splits.every((x, i) => x !== null && (i === 0 || x > splits[i - 1]));
        const lastSplit = splits[splits.length - 1];
        const legsOk = t.members.length && t.members.every((m, i) => m.leg && legIds[i]) && rising && (t.time ? teamSec !== null && Math.abs(lastSplit - teamSec) < 1.5 : true);
        const legs = legsOk ? t.members.map((m, i) => ({ id: legIds[i], ...m.leg })) : undefined;
        rows.push({ rank: t.rank, nation: t.nation, athleteIds: ids, time: t.time, penalties: t.penalties, misses: t.misses, status: t.status, ...(legs ? { legs } : {}) });
      }
    } else {
      for (const r of parseIndividual(html)) {
        const id = seen(r.name, r.nation, race.gender);
        rows.push({ rank: r.rank, athleteId: id, nation: r.nation, time: r.time, skiTime: r.skiTime, misses: r.misses, status: r.status });
      }
    }
    if (!rows.some(r => r.status === 'OK' && r.rank)) { keepCached(); continue; } // pas encore de classement
    results[raceId] = { rows, source: 'ibu', provider: 'biathlon.live', official, ibuStatus: badge };
    race.status = 'finished';
  }
  log(`${Object.keys(results).length} course(s) avec résultats`);

  // 2b. Listes de départ (alerte forfaits) : publiées peu avant la course. Lues pour les courses individuelles
  //     des 36 prochaines heures, au plus toutes les 30 min, jusqu'au départ. Seuls les biathlètes déjà connus sont
  //     reconnus (aucun nouveau biathlète n'est créé à partir d'une liste de départ).
  const startLists = {};
  // Même biathlète écrit « Prénom NOM » ou « NOM Prénom » : index par mots triés
  const tokens = n => slug(n).split('-').filter(Boolean).sort().join('-');
  const byTokens = new Map(Object.entries(athletes).map(([id, a]) => [tokens(a.name), id]));
  for (const [raceId, sl] of Object.entries(cache?.startLists || {})) if (races[raceId] && races[raceId].start > now - 86400e3) startLists[raceId] = sl;
  const known = name => athletes[athleteId(name)] ? athleteId(name) : byTokens.get(tokens(name)) || null;
  for (const [raceId, race] of Object.entries(races)) {
    if (!race.start || race.start <= now || race.start - now > 36 * 3600e3) continue;
    const prev = startLists[raceId];
    if (prev && now - prev.at < 30 * 60e3) continue;
    const html = await page(`/en/events/${race.stageId}/races/${race.slug}`);
    if (!html || /start list not published/i.test(text(html))) continue;
    if (isRelay(race)) {
      // Relais : composition de chaque équipe, dans l'ordre des relais (et des dossards)
      const teams = relayStartList(html, race.format === 'singleMixed' ? 2 : 4);
      if (!teams) { log(`liste de départ du relais illisible : ${raceId}`); continue; }
      for (const t of Object.values(teams)) t.forEach(m => { const id = known(m.name); if (id) m.id = id; });
      startLists[raceId] = { teams, at: now };
      continue;
    }
    const ids = parseStartList(html).map(r => known(r.name)).filter(id => id && athletes[id]);
    if (ids.length >= 20) startLists[raceId] = { ids: [...new Set(ids)], at: now };
    else log(`liste de départ illisible : ${raceId} (${ids.length} biathlète(s) reconnu(s))`);
  }
  if (Object.keys(startLists).length) log(`${Object.keys(startLists).length} liste(s) de départ`);

  log(`${Object.keys(athletes).length} biathlète(s)`);

  // 3. Classement général de la saison précédente (lu une fois, puis conservé dans le fichier)
  let prevRanking = cache?.prevRanking?.season === PREV_SEASON ? cache.prevRanking : null;
  if (!prevRanking) {
    prevRanking = { season: PREV_SEASON, ranks: {} };
    for (const [g, path] of [['M', 'total-men'], ['F', 'total-women']]) {
      const html = await page(`/en/rankings/${PREV_SEASON}/world-cup/${path}`);
      const rows = html ? parseRanking(html) : [];
      log(`classement général ${PREV_SEASON} ${g} : ${rows.length} biathlète(s)`);
      for (const r of rows) prevRanking.ranks[athleteId(r.name)] = { rank: r.rank, gender: g, name: r.name, nation: r.nation };
    }
    if (!Object.keys(prevRanking.ranks).length) prevRanking = null; // réessayé au prochain passage
  }
  // Les 60 premiers de chaque classement de l'an dernier sont sur le marché même sans course cette saison
  for (const [id, r] of Object.entries(prevRanking?.ranks || {})) {
    if (r.rank <= 60 && !athletes[id]) athletes[id] = { name: r.name, nation: r.nation, gender: r.gender, active: true };
    if (athletes[id] && !athletes[id].gender) athletes[id].gender = r.gender;
  }
  for (const [id, a] of Object.entries(athletes)) if (!a.gender) delete athletes[id];

  // 4. Valeurs marchandes : base selon le classement général de l'an dernier (22 M pour le 1er,
  //    -0,3 M par place, 4 M minimum ou pour les non classés), puis évolution après chaque course
  //    terminée de la saison en cours (même formule que l'application), bond de forme compris.
  const settings = { ...DEFAULT_SETTINGS };
  for (const [id, a] of Object.entries(athletes)) {
    const r = prevRanking?.ranks?.[id]?.rank;
    a.price = Math.round((r ? Math.max(4, 22 - (r - 1) * 0.3) : 4) * 10) / 10;
    a.basePrice = a.price;
    a.formBonus = 0;
    a.history = { [Date.UTC(seasonYear(SEASON), 10, 1)]: a.price };
  }
  const finished = Object.entries(races).filter(([id]) => results[id]).sort((a, b) => a[1].start - b[1].start);
  for (const [id, race] of finished) {
    if (isRelay(race)) continue;   // les relais ne changent pas la valeur marchande
    const pts = Object.entries(athletePoints(race, analyze(race, results[id], athletes), DEFAULT_SCORING));
    if (!pts.length) continue;
    const avg = pts.reduce((s, [, v]) => s + v.total, 0) / pts.length;
    const t = race.start + 3 * 3600e3;
    for (const [aid, v] of pts) {
      const a = athletes[aid]; if (!a) continue;
      ({ price: a.price, bonus: a.formBonus } = priceStep(a.price, a.formBonus, v.total, avg, settings, race, v.rank));
      a.history[t] = a.price;
    }
  }

  // 5. Classement général de la saison en cours (top 60 par sexe : globes + qualifiés de la mass start), relu quand un nouveau résultat
  //    arrive ; "final" une fois la saison terminée. Sert au pronostic des globes de cristal.
  const newResults = Object.keys(results).filter(id => JSON.stringify(results[id]) !== JSON.stringify(cache?.results?.[id]));
  //    Le site peut mettre à jour le classement après les résultats : on le relit aussi pendant les
  //    3 jours qui suivent une course, et après la dernière course jusqu'à la mention « final ».
  let standings = cache?.standings || null;
  const lastResultAt = Math.max(0, ...Object.keys(results).map(id => races[id]?.start || 0));
  const seasonDone = Object.values(races).every(r => !r.start || r.start <= now);
  if (!standings?.final && Object.keys(results).length && (newResults.length || !standings || !standings.pts || now - lastResultAt < 3 * 86400e3 || seasonDone)) {
    // pts : points Coupe du monde de chaque biathlète classé (affichage du classement provisoire)
    const st = { season: SEASON, final: true, M: [], F: [], pts: {} };
    for (const [g, path] of [['M', 'total-men'], ['F', 'total-women']]) {
      const html = await page(`/en/rankings/${SEASON}/world-cup/${path}`);
      const rows = html ? parseRanking(html).slice(0, 60) : [];
      const top = rows.map(r => seen(r.name, r.nation, g));
      rows.forEach((r, i) => { if (top[i] && r.points) st.pts[top[i]] = r.points; });
      if (!html || !/final standings/i.test(text(html))) st.final = false;
      // Page indisponible ou illisible : on garde le classement déjà connu pour ce sexe
      st[g] = top.length ? top : (standings?.[g] || []);
      if (!top.length) for (const id of st[g]) if (standings?.pts?.[id]) st.pts[id] = standings.pts[id];
      if (!top.length) st.final = false;
    }
    if (st.M.length || st.F.length) standings = st;
  }

  // Marché : seuls les biathlètes ayant pris part à une course de la saison sont proposés
  // (les nouveaux venus, par exemple montés de l'IBU Cup, apparaissent dès leur première course).
  const raced = new Set();
  for (const res of Object.values(results)) for (const row of Object.values(res.rows || {})) {
    if (row.athleteId) raced.add(row.athleteId);
    for (const id of row.athleteIds || []) raced.add(id);
  }
  for (const [id, a] of Object.entries(athletes)) a.active = raced.has(id);

  // 6. Écriture si changement
  const payload = { athletes, stages, races, results, prevRanking, standings, startLists };
  const body = JSON.stringify(payload);
  const prevBody = previous ? JSON.stringify({ athletes: previous.athletes, stages: previous.stages, races: previous.races, results: previous.results, prevRanking: previous.prevRanking, standings: previous.standings, startLists: previous.startLists || {} }) : null;
  log(`${requests} page(s) lue(s)`);
  if (prevBody === body) { log('aucun changement'); return; }
  const doc = { meta: { kind: 'official', provider: 'biathlon.live', source: 'Résultats officiels IBU, via biathlon.live', season: SEASON, generatedAt: new Date().toISOString() }, ...payload };
  if (DRY && !process.argv.includes('--write')) { log('mode test : fichier non écrit'); log(JSON.stringify(doc).slice(0, 2000)); return; }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(doc, null, 1) + '\n');
  log(`écrit : ${OUT}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error('[biathlon.live] ERREUR', e); process.exit(1); });
