// État global de l'application, abonnements temps réel et actions (écritures).
// Chemins de la base :
//   admins/{uid}                  -> true
//   private/inviteCode            -> code d'invitation (lisible par les admins)
//   members/{uid}                 -> profil participant
//   config/activeDataset          -> "official" | "demo"
//   datasets/{official|demo}/...  -> settings, scoring, rewards, mercatoPeriods, stages, races,
//                                    athletes, results, scores, teams, predictions, news, bots

import { createBackend } from './backend.js';
import { DEFAULT_SETTINGS, seasonShort, nextSeason, GAGE_OPTIONS, gageText, SEASON_EVENTS_FROM, HOST_NATION_FROM, HOME_NATION, TIR_SPECIAL_FIXED, TIR_SPECIAL_COEF } from './defaults.js';
import { quizDay, isQuizDay, quizKey, QUIZ_QUESTIONS } from './quiz.js';
import { YEAR_ID, YEAR_END_PUBLIC, yearEndWindow, januaryFacts, evaluateYearEnd } from './yearend.js';
import { withPursuitStarts, computeRaceScores, mergeScoring, mergeRewards, ownershipAt, sortedTransactions, mercatoStatus, priceStep, tirPoints, isRelay, isChampionship, isHomeStage, evaluateGlobes, coupExcludedAt } from './scoring.js';
import { buildDemoDataset } from './demo-data.js';
import { stageHistory, computeBadges, weeklySummary, medalTable, evaluateWorlds, marketGain, forfaitsFor } from './league-extras.js';
import { values, entries, round1, homeStage, venueKey, stageVenue } from './utils.js';

export const DATASETS = { official: 'Officiel', demo: 'Démonstration' };
// Données propres à une saison, remises à zéro à l'ouverture de la suivante (le reste est gardé : réglages, barèmes,
// photos des stades, bots, discussion).
const SEASON_KEYS = ['mercatoPeriods', 'stages', 'races', 'athletes', 'results', 'scores', 'teams', 'predictions', 'minigame', 'quiz', 'reactions', 'news', 'startLists', 'standings', 'standingsMid'];
const PUBLIC_KEYS = ['meta', 'settings', 'scoring', 'rewards', 'mercatoPeriods', 'stages', 'races', 'athletes', 'results', 'scores', 'teams', 'news', 'bots', 'minigame', 'chat'];

export const state = {
  booted: false, bootError: null, mode: null, online: true,
  authReady: false, user: null,
  adminsLoaded: false, admins: {}, isAdmin: false,
  memberLoaded: false, member: null, memberError: null,
  config: {}, members: {}, ds: null, data: {}, predictions: {}, inviteCode: null,
  dataLoaded: false, errors: [], ibu: null, ibuError: null, stagePhotosReady: false,
};

export let backend = null;
const listeners = new Set();
const subs = new Map();
let version = 0, cache = null, cacheVersion = -1;
let emitQueued = false;

export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
function emit() {
  version++;
  checkFeedSeason();
  queueSnapshot();
  queueFlush();
  if (emitQueued) return;
  emitQueued = true;
  queueMicrotask(() => { emitQueued = false; listeners.forEach(f => f()); });
}
export const now = () => (backend ? backend.now() : Date.now());
// Robot des notifications (Node) : force le recalcul de league() après avoir modifié state à la main
export function invalidate() { version++; }

function reportError(where, e) {
  console.error(where, e);
  state.errors = [...state.errors.slice(-4), { where, message: e?.message || String(e), at: Date.now() }];
  emit();
}
function sub(key, path, cb) {
  if (subs.has(key)) return;
  subs.set(key, { path, off: backend.db.on(path, v => { try { cb(v); } catch (e) { reportError(path, e); } }, e => reportError(path, e)) });
}
function unsub(predicate) {
  for (const [k, s] of subs) if (predicate(k)) { try { s.off(); } catch { /* ignore */ } subs.delete(k); }
}

export async function boot() {
  try {
    backend = await createBackend();
  } catch (e) {
    state.bootError = 'Impossible de charger Firebase : ' + (e.message || e) + '. Vérifiez votre connexion et la configuration.';
    state.booted = true; emit(); return;
  }
  state.mode = backend.type;
  state.booted = true;
  backend.onConnection(on => { state.online = on; emit(); });
  // Photo de la page de connexion : lisible sans être connecté (public/loginPhoto), gardée en cache pour un affichage immédiat.
  try { state.loginPhoto = JSON.parse(localStorage.getItem('lpg-login-photo')) || null; } catch { state.loginPhoto = null; }
  backend.db.on('public/loginPhoto', v => {
    state.loginPhoto = v || null;
    try { if (v) localStorage.setItem('lpg-login-photo', JSON.stringify(v)); else localStorage.removeItem('lpg-login-photo'); } catch { /* stockage plein ou indisponible */ }
    emit();
  }, e => console.warn('public/loginPhoto', e));
  backend.auth.onChange(user => {
    unsub(() => true);
    Object.assign(state, { user, authReady: true, adminsLoaded: false, admins: {}, isAdmin: false, memberLoaded: false, member: null, memberError: null, config: {}, members: {}, ds: null, data: {}, predictions: {}, dataLoaded: false, inviteCode: null });
    if (user) { startUser(); setTimeout(() => offlineFallback(user.uid), 3500); setTimeout(() => offlineFallback(user.uid, true), 12000); }
    emit();
  });
  loadFeed();
  setInterval(loadFeed, 5 * 60e3);
  // Re-vérifie régulièrement le verrouillage des pronostics.
  setInterval(() => { if (state.dataLoaded) { syncPredictionSubs(); emit(); } }, 30000);
}

function startUser() {
  const uid = state.user.uid;
  sub('admins', 'admins', v => {
    state.admins = v || {}; state.adminsLoaded = true;
    const was = state.isAdmin;
    state.isAdmin = !!state.admins[uid];
    if (was !== state.isAdmin && state.ds) { const ds = state.ds; state.ds = null; subscribeDataset(ds); }
    maybeCreateAdminMember();
    if (state.isAdmin) sub('invite', 'private/inviteCode', c => { state.inviteCode = c; emit(); });
    emit();
  });
  sub('me', `members/${uid}`, v => {
    state.member = v; state.memberLoaded = true;
    // Dernière visite (tableau de bord de l'administrateur) : notée au plus toutes les 3 h
    if (v && !v.disabled && !state.offlineAt && (!v.lastSeen || now() - v.lastSeen > 3 * 3600e3)) backend.db.set(`members/${uid}/lastSeen`, now()).catch(() => {});
    if (v && !v.disabled) startData(); else maybeCreateAdminMember();
    emit();
  });
}

// Diagnostic / secours : relit admins/{uid} sur le serveur et crée le profil administrateur.
export async function retryAdminProfile() {
  const uid = state.user.uid;
  let v;
  try { v = await backend.db.get(`admins/${uid}`); }
  catch (e) { throw new Error(`Lecture de admins/${uid} refusée : ${String(e.code || e.message).replace(/permission[_ ]denied/i, "accès refusé par les règles")}. Vérifiez que les règles sont publiées.`); }
  if (v !== true) throw new Error(v == null ? `Aucune entrée admins/${uid} dans la base (vérifiez le nom « admins » et l'UID).` : `admins/${uid} vaut ${JSON.stringify(v)} au lieu de true (booléen).`);
  state.isAdmin = true;
  try { await backend.db.set(`members/${uid}`, { name: (state.user.email || 'Admin').split('@')[0], email: state.user.email || '', joinedAt: now() }); }
  catch (e) { throw new Error(`Création du profil refusée : ${String(e.code || e.message).replace(/permission[_ ]denied/i, "accès refusé par les règles")}.`); }
}

async function maybeCreateAdminMember() {
  if (!state.isAdmin || !state.memberLoaded || state.member) return;
  try {
    await backend.db.set(`members/${state.user.uid}`, { name: (state.user.email || 'Admin').split('@')[0], email: state.user.email || '', joinedAt: now() });
  } catch (e) { state.memberError = e; emit(); }
}

function startData() {
  sub('config', 'config', v => {
    state.config = v || {};
    const ds = DATASETS[state.config.activeDataset] ? state.config.activeDataset : 'official';
    subscribeDataset(ds);
    emit();
  });
  sub('members', 'members', v => { state.members = v || {}; emit(); });
}

function subscribeDataset(ds) {
  if (state.ds === ds && [...subs.keys()].some(k => k.startsWith('ds:'))) return;
  unsub(k => k.startsWith('ds:') || k.startsWith('pred:') || k.startsWith('stagePhoto:'));
  // Copie hors connexion affichée : on la garde à l'écran jusqu'à l'arrivée des données fraîches
  const keep = !!state.offlineAt && state.ds === ds;
  state.ds = ds;
  if (!keep) { state.data = {}; state.predictions = {}; state.dataLoaded = false; }
  if (state.isAdmin) {
    sub('ds:all', `datasets/${ds}`, v => {
      const d = v || {};
      state.data = d; state.predictions = d.predictions || {}; state.dataLoaded = true; state.offlineAt = null; emit(); mirrorRaces(); syncGlobesLive();
    });
    return;
  }
  // Le fil de discussion ne bloque pas le chargement (si les règles Firebase ne sont pas encore à jour, il reste vide)
  let pending = new Set(PUBLIC_KEYS.filter(k => k !== 'chat'));
  // Réactions emoji sur les résultats : même principe que la discussion, ne bloquent jamais le chargement
  if (!subs.has('ds:reactions')) subs.set('ds:reactions', { off: backend.db.on(`datasets/${ds}/reactions`, v => { state.data = { ...state.data, reactions: v }; emit(); }, e => console.warn('reactions', e)) });
  // Quiz de Noël : même principe, ne bloque jamais le chargement (règles Firebase à recoller)
  if (!subs.has('ds:quiz')) subs.set('ds:quiz', { off: backend.db.on(`datasets/${ds}/quiz`, v => { state.data = { ...state.data, quiz: v }; emit(); }, e => console.warn('quiz', e)) });
  if (!subs.has('ds:chat')) subs.set('ds:chat', { off: backend.db.on(`datasets/${ds}/chat`, v => { state.data = { ...state.data, chat: v }; state.chatError = null; emit(); }, e => { state.chatError = e; emit(); }) });
  for (const k of PUBLIC_KEYS) {
    if (k === 'chat') continue;
    sub('ds:' + k, `datasets/${ds}/${k}`, v => {
      state.data = { ...state.data, [k]: v };
      pending.delete(k);
      if (!pending.size) { state.dataLoaded = true; state.offlineAt = null; }
      if (k === 'races') syncPredictionSubs();
      emit();
    });
  }
}

// Non-admin : seules les photos (accueil, pop-up) du stade de la semaine et de la prochaine course sont lues (les autres restent sur le serveur).
// Si les règles Firebase ne l'autorisent pas encore, l'accueil garde simplement sa photo habituelle.
function syncStagePhotoSub(keys) {
  if (!backend || state.isAdmin || !state.ds || !state.user) { state.stagePhotosReady = true; return; }   // administrateur : photos lues avec le reste
  const list = [...new Set(keys.filter(Boolean))];
  const id = 'stagePhoto:' + list.join('|');
  if (subs.has(id)) return;
  unsub(k => k.startsWith('stagePhoto:'));
  if (!list.length) { state.stagePhotosReady = true; return; }
  const ds = state.ds, got = {};
  // Au lancement, l'écran de chargement attend ces photos (sinon l'accueil s'affiche d'abord avec la photo habituelle)
  const all = list.flatMap(key => [key, key + '--popup']), waiting = new Set(all);
  state.stagePhotosReady = false;
  const arrived = k => { if (waiting.delete(k) && !waiting.size && state.ds === ds) { state.stagePhotosReady = true; emit(); } };
  const offs = all.map(k => backend.db.on(`datasets/${ds}/stagePhotos/${k}`, v => {
    if (state.ds !== ds) return;
    if (v) got[k] = v; else delete got[k];
    state.data = { ...state.data, stagePhotos: { ...got } };
    if (waiting.has(k)) arrived(k); else emit();
  }, () => arrived(k)));
  subs.set(id, { off: () => offs.forEach(f => f()) });
}

// Non-admin : on lit son propre pronostic avant le départ, et tous les pronostics après le départ.
function syncPredictionSubs() {
  if (state.isAdmin || !state.ds || !state.user) return;
  const uid = state.user.uid, t = now();
  const races = state.data.races || {};
  for (const [rid, r] of Object.entries(races)) {
    const started = r.start && r.start <= t;
    const key = `pred:${rid}`;
    const want = started ? 'all' : 'own';
    const cur = subs.get(key);
    if (cur && cur.mode === want) continue;
    if (cur) unsub(k => k === key);
    const path = started ? `datasets/${state.ds}/predictions/${rid}` : `datasets/${state.ds}/predictions/${rid}/${uid}`;
    sub(key, path, v => {
      // Pronostic fait hors connexion et pas encore envoyé : il reste affiché à la place de l'ancien
      const p = !started && readPending()[rid];
      state.predictions = { ...state.predictions, [rid]: started ? (v || {}) : { ...(state.predictions[rid] || {}), [uid]: p || v } };
      emit();
    });
    subs.get(key).mode = want;
  }
}

/* ------------------------------------------------- Copie hors connexion */
// La dernière version des données de la ligue est gardée sur l'appareil (stockage Cache du navigateur).
// Sans réseau au lancement, l'app l'affiche (lecture seule, bandeau « Hors ligne ») au lieu de rester bloquée.
const SNAP_CACHE = 'lpg-data', snapKey = uid => `/__lpg-snapshot/${uid}`;
let snapTimer = null;
function queueSnapshot() {
  if (snapTimer || !state.dataLoaded || state.offlineAt || !state.user || !state.member || !state.online || typeof caches === 'undefined') return;
  snapTimer = setTimeout(async () => {
    snapTimer = null;
    if (!state.dataLoaded || state.offlineAt || !state.user || !state.member) return;
    const { user, member, admins, isAdmin, config, members, ds, data, predictions } = state;
    try {
      const c = await caches.open(SNAP_CACHE);
      await c.put(snapKey(user.uid), new Response(JSON.stringify({ at: Date.now(), member, admins, isAdmin, config, members, ds, data, predictions }), { headers: { 'content-type': 'application/json' } }));
    } catch { /* stockage indisponible ou plein */ }
  }, 8000);
}
async function offlineFallback(uid, anyway = false) {
  if (state.user?.uid !== uid || (state.dataLoaded && state.memberLoaded)) return;
  if (!anyway && navigator.onLine !== false && state.online) return;
  if (typeof caches === 'undefined') return;
  let snap = null;
  try { const r = await (await caches.open(SNAP_CACHE)).match(snapKey(uid)); snap = r ? await r.json() : null; } catch { snap = null; }
  if (!snap || state.user?.uid !== uid || (state.dataLoaded && state.memberLoaded)) return;
  Object.assign(state, {
    offlineAt: snap.at, member: state.member || snap.member, memberLoaded: true, admins: snap.admins || {}, adminsLoaded: true, isAdmin: !!snap.isAdmin,
    config: snap.config || {}, members: snap.members || {}, ds: snap.ds, data: snap.data || {}, predictions: snap.predictions || {}, dataLoaded: true,
  });
  for (const [rid, p] of Object.entries(readPending())) state.predictions = { ...state.predictions, [rid]: { ...(state.predictions[rid] || {}), [uid]: p } };
  emit();
}

/* ------------------------------------------------- Pronostics en attente d'envoi */
// Sans réseau, un pronostic est gardé sur l'appareil (localStorage) et affiché tout de suite ; il part tout seul
// dès que la connexion revient (la base refuse s'il arrive après le départ de la course).
const pendingKey = () => `lpg-pending-preds:${state.ds}:${state.user?.uid}`;
function readPending() { if (!state.user || !state.ds) return {}; try { return JSON.parse(localStorage.getItem(pendingKey())) || {}; } catch { return {}; } }
function writePending(p) { try { if (Object.keys(p).length) localStorage.setItem(pendingKey(), JSON.stringify(p)); else localStorage.removeItem(pendingKey()); } catch { /* stockage indisponible */ } }
function dropPending(rid, at) { const p = readPending(); if (p[rid] && (!at || p[rid].updatedAt === at)) { delete p[rid]; writePending(p); } }
export const pendingPredictions = () => readPending();
const isOffline = () => !!state.offlineAt || !state.online || (typeof navigator !== 'undefined' && navigator.onLine === false);

async function writePrediction(raceId, pred) {
  const uid = state.user.uid, path = dsPath(`predictions/${raceId}/${uid}`);
  const keepLocal = () => {
    writePending({ ...readPending(), [raceId]: pred });
    state.predictions = { ...state.predictions, [raceId]: { ...(state.predictions[raceId] || {}), [uid]: pred } };
    emit();
    return 'pending';
  };
  if (isOffline()) return keepLocal();
  const w = Promise.resolve(db().set(path, pred));
  // Réseau qui tombe pendant l'envoi : Firebase ne répond pas, on n'attend pas indéfiniment
  const r = await Promise.race([w.then(() => 'sent'), new Promise(res => setTimeout(() => res('slow'), 6000))]);
  if (r === 'slow') { w.then(() => dropPending(raceId, pred.updatedAt), () => {}); return keepLocal(); }
  dropPending(raceId);
  return 'sent';
}

let flushing = false, flushTimer = null;
function queueFlush() {
  if (flushing || flushTimer || isOffline() || !state.dataLoaded || !state.user || !state.member || typeof localStorage === 'undefined') return;
  if (!localStorage.getItem(pendingKey())) return;
  flushTimer = setTimeout(flushPending, 1500);
}
async function flushPending() {
  flushTimer = null;
  if (flushing || isOffline() || !state.user) return;
  flushing = true;
  const sent = [], late = [];
  try {
    for (const [rid, pred] of Object.entries(readPending())) {
      const r = rid === GLOBES_ID ? null : state.data.races?.[rid];
      if (rid !== GLOBES_ID && (!r || (r.start && r.start <= now()))) { dropPending(rid); late.push(rid); continue; }
      try { await db().set(dsPath(`predictions/${rid}/${state.user.uid}`), pred); dropPending(rid, pred.updatedAt); sent.push(rid); }
      catch (e) { console.warn('prono en attente refusé', rid, e); dropPending(rid); late.push(rid); }
    }
  } finally { flushing = false; }
  if (sent.length || late.length) { state.pendingNotice = { sent, late, at: Date.now() }; emit(); }
}

/* ------------------------------------------------- Flux automatique IBU */

// Fichier produit par le robot GitHub Actions (scripts/biathlonlive-sync.mjs). On essaie d'abord la copie
// la plus fraîche sur raw.githubusercontent.com, puis la copie publiée avec le site.
// Le robot suit la saison du calendrier (nouvelle saison au 1er mai) et range les saisons finies dans
// data/ibu/archive/<saison>.json : si la ligue est encore (ou déjà) sur une autre saison, on lit son archive.
function feedUrls(file = 'season.json') {
  const urls = [];
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
  const repo = location.pathname.split('/').filter(Boolean)[0];
  if (m && repo) urls.push(`https://raw.githubusercontent.com/${m[1]}/${repo}/main/data/ibu/${file}`);
  urls.push(new URL(`data/ibu/${file}`, document.baseURI).href);
  return urls;
}
// Saison de la ligue (format court des fichiers du robot, ex. 2026-27)
export const leagueSeason = () => seasonShort({ ...DEFAULT_SETTINGS, ...(state.data.settings || {}) }.season);
const emptyFeed = season => ({ meta: { kind: 'official', provider: 'biathlon.live', season, generatedAt: `vide-${season}`, empty: true }, athletes: {}, stages: {}, races: {}, results: {}, prevRanking: null, standings: null, startLists: {} });

async function fetchFeed(file) {
  let best = null, lastErr = null;
  // Les deux copies sont demandées en même temps (et non l'une après l'autre) : on garde la plus récente
  await Promise.all(feedUrls(file).map(async url => {
    try {
      const res = await fetch(`${url}?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const doc = await res.json();
      if (doc?.meta?.kind !== 'official') throw new Error('fichier inattendu');
      if (!best || String(doc.meta.generatedAt) > String(best.meta.generatedAt)) best = doc;
    } catch (e) { lastErr = e; }
  }));
  return { best, lastErr };
}

let feedLoading = false;
async function loadFeed() {
  if (feedLoading) return;
  feedLoading = true;
  try {
    let { best, lastErr } = await fetchFeed('season.json');
    // Saison de la ligue connue (données chargées) et différente de celle du robot : archive, sinon calendrier vide
    const want = state.dataLoaded && state.ds === 'official' ? leagueSeason() : null;
    if (best && want && best.meta.season && best.meta.season !== want) best = (await fetchFeed(`archive/${want}.json`)).best || emptyFeed(want);
    if (best) {
      const changed = best.meta.generatedAt !== state.ibu?.meta?.generatedAt;
      state.ibu = best; state.ibuError = null;
      if (changed) { emit(); mirrorRaces(); syncGlobesLive(); }
    } else if (!state.ibu) { state.ibuError = lastErr?.message || 'indisponible'; emit(); }
  } finally { feedLoading = false; }
}
// Appelé à chaque changement : recharge le flux quand la saison de la ligue change (ouverture d'une nouvelle saison)
function checkFeedSeason() {
  if (feedLoading || !state.ibu || !state.dataLoaded || state.ds !== 'official' || typeof location === 'undefined') return;
  if (state.ibu.meta?.season && state.ibu.meta.season !== leagueSeason()) loadFeed();
}

// Fusion : les données IBU servent de base, les saisies manuelles de l'administrateur (Firebase) priment.
function mergeFeed(d) {
  const f = state.ds === 'official' ? state.ibu : null;
  if (!f) return d;
  const merge = (base = {}, over = {}, preferBase = () => false) => {
    const out = { ...base };
    for (const [id, v] of Object.entries(over || {})) {
      if (!v) continue;
      out[id] = preferBase(v) && base[id] ? { ...v, ...base[id] } : { ...(base[id] || {}), ...v };
      if (base[id]?.history || v.history) out[id].history = { ...(base[id]?.history || {}), ...(v.history || {}) };
    }
    return out;
  };
  return {
    ...d,
    athletes: merge(f.athletes, d.athletes),
    stages: merge(f.stages, d.stages, v => v.source === 'ibu'),
    races: merge(f.races, d.races, v => v.source === 'ibu'),
    results: { ...(f.results || {}), ...(d.results || {}) },
    startLists: { ...(f.startLists || {}), ...(d.startLists || {}) },
  };
}

// Recopie l'heure de départ des courses IBU dans Firebase (nécessaire au verrouillage des pronostics
// par le serveur). Fait automatiquement par le navigateur d'un administrateur.
let mirroring = false;
async function mirrorRaces() {
  if (!state.isAdmin || state.ds !== 'official' || !state.ibu || !state.dataLoaded || mirroring) return;
  const db = state.data.races || {};
  const updates = {};
  for (const [id, r] of Object.entries(state.ibu.races || {})) {
    const cur = db[id];
    if (cur && cur.source !== 'ibu') continue; // modifiée à la main : on n'y touche pas
    if (!cur || cur.start !== r.start || cur.stageId !== r.stageId || cur.format !== r.format || cur.gender !== r.gender || cur.status !== r.status) {
      updates[`datasets/official/races/${id}`] = { stageId: r.stageId, format: r.format, gender: r.gender, start: r.start, status: r.status, source: 'ibu' };
    }
  }
  const summerSt = sid => !!state.data.stages?.[sid]?.summer;   // courses d'été : hors globes et stage winners
  const g = globesWindow(Object.entries({ ...(state.ibu.races || {}), ...db }).filter(([id, r]) => isRealRace(id, r) && !summerSt(r.stageId)).map(([, r]) => r));
  const cg = db[GLOBES_ID];
  if (g && (!cg || cg.start !== g.lock || cg.opens !== g.opens)) updates[`datasets/official/races/${GLOBES_ID}`] = { kind: 'season', start: g.lock, opens: g.opens, status: 'scheduled', source: 'ibu' };
  // Pseudo-courses « stage winner » : une par étape, verrouillée au premier départ de l'étape
  const firstByStage = {};
  for (const [id, r] of Object.entries({ ...(state.ibu.races || {}), ...db })) if (isRealRace(id, r) && r.stageId && !summerSt(r.stageId) && r.start && r.status !== 'cancelled') firstByStage[r.stageId] = Math.min(firstByStage[r.stageId] || Infinity, r.start);
  for (const [sid, start] of Object.entries(firstByStage)) { const k = SW_PREFIX + sid; if (db[k]?.start !== start) updates[`datasets/official/races/${k}`] = { kind: 'stageWinner', stageId: sid, start, status: 'scheduled', source: 'ibu' }; }
  // Pseudo-course du tableau des médailles : verrouillée au premier départ des Championnats du monde
  const allStages = { ...(state.ibu.stages || {}), ...(state.data.stages || {}) };
  const champ = Object.entries(allStages).find(([, st]) => isChampionship(st));
  if (champ && firstByStage[champ[0]] && db[WORLDS_ID]?.start !== firstByStage[champ[0]]) updates[`datasets/official/races/${WORLDS_ID}`] = { kind: 'worldsMedals', stageId: champ[0], start: firstByStage[champ[0]], status: 'scheduled', source: 'ibu' };
  // Pseudo-course des pronos de fin d'année : figée le 31 décembre à minuit
  const yw = yearEndWindow(Object.entries({ ...(state.ibu.races || {}), ...db }).filter(([id, r]) => isRealRace(id, r) && !summerSt(r.stageId)).map(([, r]) => r), now());
  if (yw && (db[YEAR_ID]?.start !== yw.lock || db[YEAR_ID]?.opens !== yw.opens)) updates[`datasets/official/races/${YEAR_ID}`] = { kind: 'yearEnd', start: yw.lock, opens: yw.opens, status: 'scheduled', source: 'ibu' };
  if (!Object.keys(updates).length) return;
  mirroring = true;
  try { await backend.db.update(updates); } catch (e) { reportError('mirror', e); } finally { mirroring = false; }
}

/* ------------------------------------------------- Pronostic des globes de cristal */
// Points provisoires de la ligue sur le pronostic des globes (classement général du moment).
// Les pronostics des autres restent cachés jusqu'à la fin de saison : seul un administrateur peut les lire,
// son navigateur publie donc les points (et rien d'autre) dans meta/globesLive, lisible par tous.
export function globesLeague(preds, standings, scoring) {
  const rows = {};
  if (!standings) return rows;
  for (const [uid, p] of Object.entries(preds || {})) {
    if (!p || ['M', 'F'].some(g => (p[g] || []).filter(Boolean).length < 10)) continue;
    const ev = evaluateGlobes(p, standings, scoring);
    rows[uid] = { pts: ev.pts, hits: ev.hits };
  }
  return rows;
}
let globesSyncing = false;
async function syncGlobesLive() {
  if (!state.isAdmin || !state.dataLoaded || !state.ds || globesSyncing) return;
  const d = state.data || {};
  const st = state.ds === 'official' ? state.ibu?.standings : d.standings;
  if (!st) return;
  const rows = globesLeague(state.predictions[GLOBES_ID], st, mergeScoring(d.scoring));
  if (JSON.stringify(rows) === JSON.stringify(d.meta?.globesLive?.rows || {})) return;
  globesSyncing = true;
  try { await backend.db.set(`datasets/${state.ds}/meta/globesLive`, { rows, at: now() }); } catch (e) { reportError('globesLive', e); } finally { globesSyncing = false; }
}

// Fait en rejoignant la ligue, définitif pour la saison. Possible jusqu'au départ de la dernière course.

export const GLOBES_ID = 'globes';
export const WORLDS_ID = 'worlds-medals';   // pseudo-course : pronostic du tableau des médailles des Mondiaux
export const SW_PREFIX = 'sw-';
// Pour chaque étape (ordre chronologique) : choix explicite de l'étape, sinon dernier choix fait sur une étape précédente.
export function carriedStageWinners(stages, races, predictions) {
  const first = {};
  for (const [id, r] of Object.entries(races || {})) if (r?.stageId && r.start && !r.kind && id !== GLOBES_ID && !String(id).startsWith(SW_PREFIX)) first[r.stageId] = Math.min(first[r.stageId] || Infinity, r.start);
  const order = Object.keys(stages || {}).filter(id => first[id]).sort((a, b) => first[a] - first[b]);
  const out = {}, last = {};
  for (const sid of order) {
    const own = predictions?.[SW_PREFIX + sid] || {};
    for (const [uid, p] of Object.entries(own)) if (p && (p.M || p.F)) last[uid] = { M: p.M || last[uid]?.M || '', F: p.F || last[uid]?.F || '', ...(p.updatedAt ? { updatedAt: p.updatedAt } : {}) };
    const map = {};
    for (const [uid, p] of Object.entries(last)) map[uid] = own[uid] && (own[uid].M || own[uid].F) ? last[uid] : { ...p, carried: true };
    if (Object.keys(map).length) out[SW_PREFIX + sid] = map;
  }
  return out;
}
// Points Fantasy de chaque biathlète sur les courses parties avant `race`
function seasonPointsBefore(race, races, scores) {
  const pts = {};
  for (const [id, sc] of Object.entries(scores || {})) {
    const r = races?.[id];
    if (!r || !sc?.athletes || !((r.start || 0) < (race.start || 0))) continue;
    for (const [aid, v] of Object.entries(sc.athletes)) pts[aid] = (pts[aid] || 0) + (Number(v?.total) || 0);
  }
  return pts;
}
const isRealRace = (id, r) => id !== GLOBES_ID && id !== WORLDS_ID && !String(id).startsWith(SW_PREFIX) && !r?.kind;
// Coefficients d'une course : Mondiaux, étape à domicile (Grand-Bornand), finale de saison (Holmenkollen).
// Les deux derniers ne valent que pour les courses parties après SEASON_EVENTS_FROM (aucun score passé ne change).
function raceBoost(race, stage, settings, finaleId) {
  const b = {};
  if (isChampionship(stage)) { b.fantasy = Number(settings?.championshipCoef) || 1; b.pred = Number(settings?.championshipPredCoef) || 1; }
  else if (!race?.start || race.start < SEASON_EVENTS_FROM) return null;
  const kH = Number(settings?.homeStageCoef) || 1;
  if (!b.fantasy && kH !== 1 && isHomeStage(stage, HOME_NATION)) b.home = { nation: HOME_NATION, coef: kH };
  // Nation à domicile : biathlètes du pays organisateur ×1,5 sur toutes les autres étapes (Mondiaux compris)
  const kN = hostCoef(race, stage, settings);
  if (!b.home && kN) b.home = { nation: stage.country, coef: kN, host: true };
  const kP = Number(settings?.finalePredCoef) || 1;
  if (!b.fantasy && kP !== 1 && finaleId && race.stageId === finaleId) b.pred = kP;
  return Object.keys(b).length ? b : null;
}
// Coefficient « nation à domicile » d'une course (null si la règle ne s'applique pas)
export function hostCoef(race, stage, settings) {
  const k = Number(settings?.hostNationCoef ?? DEFAULT_SETTINGS.hostNationCoef) || 1;
  if (k === 1 || !stage?.country || !race?.start || race.start < HOST_NATION_FROM) return null;
  if (!isChampionship(stage) && isHomeStage(stage, HOME_NATION)) return null;   // Grand-Bornand : règle des Français ×2
  return k;
}
// Finale de saison : étape de la dernière course prévue
function finaleStageId(races) {
  let best = null;
  for (const [id, r] of Object.entries(races || {})) if (isRealRace(id, r) && r.stageId && r.start && r.status !== 'cancelled' && (!best || r.start > best.start)) best = r;
  return best?.stageId || null;
}
// Tir du jour « spécial » : dates fixes + 1er jour de course à domicile et des Mondiaux + dernier jour de la finale
const parisDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
export function tirSpecialDays(stageList) {
  const days = {}, y = new Date(now()).getFullYear();
  for (const yy of [y - 1, y, y + 1]) for (const [md, label] of Object.entries(TIR_SPECIAL_FIXED)) days[`${yy}-${md}`] = label;
  const firstDay = (s, label, last = false) => { const rs = (s?.races || []).filter(r => r.status !== 'cancelled' && r.start); if (rs.length) days[parisDay(last ? rs[rs.length - 1].start : rs[0].start)] ||= label; };
  firstDay(stageList.find(s => s.home), 'Étape à domicile');
  firstDay(stageList.find(s => s.championship), 'Mondiaux');
  firstDay(stageList.find(s => s.finale), 'Finale de la saison', true);
  const from = parisDay(SEASON_EVENTS_FROM);
  for (const d of Object.keys(days)) if (d < from) delete days[d];
  return days;
}
export function globesWindow(raceArr) {
  const starts = raceArr.map(r => r?.start).filter(Boolean).sort((a, b) => a - b);
  if (!starts.length) return null;
  return { opens: 0, lock: starts[starts.length - 1] };
}

/* ----------------------------------------------------------- Mode été */
// Classement d'été : gains des pronostics sur les courses de ski-roues (× poids du général, comme l'hiver)
// + points du tir du jour joués pendant la période d'été (du 7e jour avant la 1re course au lendemain de la dernière).
// Bonus de budget pour l'hiver suivant : 1er +summerBonusFirst M, puis −summerBonusStep par place, au moins summerBonusMin
// pour ceux qui ont joué. Figé par l'administrateur (settings.summerBonus = { uid: M }) puis ajouté au budget.
export function summerBonusFor(ranking, settings) {
  const first = Number(settings.summerBonusFirst ?? 3), step = Number(settings.summerBonusStep ?? 0.25), min = Number(settings.summerBonusMin ?? 0.5);
  const out = {};
  ranking.filter(x => x.played).forEach(x => { out[x.uid] = round1(Math.max(min, first - (x.rank - 1) * step)); });
  return out;
}
function summerInfo({ stageList, raceList, scores, participants, minigame, settings, scoring, t }) {
  const stages = stageList.filter(st => st.summer);
  const races = raceList.filter(r => r.summer && r.status !== 'cancelled');
  const starts = races.map(r => r.start).filter(Boolean);
  if (!starts.length) return { active: false, stages, races, ranking: [], inWindow: () => false, bonus: settings.summerBonus || {} };
  const from = Math.min(...starts) - 7 * 86400e3, to = Math.max(...starts) + 30 * 3600e3;
  const dayStr = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const fromDay = dayStr(from), toDay = dayStr(to);
  const inWindow = day => day >= fromDay && day <= toDay;
  const W = Number(settings.generalPredictionWeight || 0);
  const validated = races.filter(r => scores[r.id]);
  const ranking = participants.map(p => {
    let money = 0, hits = 0, count = 0;
    for (const r of validated) { const u = scores[r.id]?.users?.[p.uid]; if (!u) continue; money += u.predMoney || 0; hits += u.predHits || 0; if (u.predicted) count++; }
    const tir = entries(minigame?.[p.uid]).filter(([day, x]) => inWindow(day) && x?.done).reduce((a, [day, x]) => a + tirPoints(day, x.hits, scoring), 0);
    return { uid: p.uid, name: p.name, photo: p.photo || null, isBot: p.isBot, money: round1(money), hits, count, tir, pts: round1(money * W + tir), played: count > 0 || tir > 0 };
  }).sort((a, b) => b.pts - a.pts || b.money - a.money);
  ranking.forEach((x, i) => { x.rank = i > 0 && ranking[i - 1].pts === x.pts ? ranking[i - 1].rank : i + 1; });
  return {
    active: t >= from && t <= to, over: t > to, from, to, stages, races, validated, upcoming: races.filter(r => r.start > t), ranking, inWindow,
    bonus: settings.summerBonus || null, bonusPreview: summerBonusFor(ranking, settings),
  };
}

/* ----------------------------------------------------------- Palmarès des saisons passées */
// Résumés archivés (archives/{ds}/{saison}/summary), lus une fois à l'ouverture de la page Trophées.
const archiveLoads = new Set();
export function loadArchives() {
  if (!backend || !state.ds) return;
  for (const id of Object.keys(state.data.settings?.pastSeasons || {})) {
    const k = `${state.ds}/${id}`;
    if (archiveLoads.has(k)) continue;
    archiveLoads.add(k);
    backend.db.get(`archives/${state.ds}/${id}/summary`)
      .then(v => { state.archives = { ...(state.archives || {}), [k]: v || null }; emit(); })
      .catch(e => { console.warn('Palmarès', id, e); state.archives = { ...(state.archives || {}), [k]: null }; emit(); });
  }
}

/* ----------------------------------------------------------- Vue dérivée */

function gageInfo(participants, settings) {
  const tally = new Map();
  for (const p of participants) { const t = gageText(p.gage); if (!t) continue; const k = t.toLowerCase(); const e = tally.get(k) || { text: t, votes: 0, who: [], voters: [] }; e.votes++; e.who.push(p.name); e.voters.push(p); tally.set(k, e); }
  return { final: String(settings.gageFinal || '').trim(), proposals: [...tally.values()].sort((a, b) => b.votes - a.votes) };
}

export function league() {
  if (cache && cacheVersion === version) return cache;
  const d = mergeFeed(state.data || {});
  const t = now();
  const settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };
  const lp = state.loginPhoto;
  if (lp) {
    settings.photoPos = { ...settings.photoPos, connexion: lp.pos };
    settings.photoZoom = { ...settings.photoZoom, connexion: lp.zoom };
    settings.photoCustom = { ...settings.photoCustom, connexion: lp.custom || null };
  }
  const scoring = mergeScoring(d.scoring);
  const rewards = mergeRewards(d.rewards);
  const athletes = d.athletes || {};
  const athleteList = entries(athletes).map(([id, a]) => ({ id, ...a })).sort((a, b) => (b.price || 0) - (a.price || 0));
  const stages = d.stages || {};
  const stageList = entries(stages).map(([id, s]) => ({ id, ...s }));
  const results = d.results || {};
  const races = withPursuitStarts(d.races || {}, results);
  // Mode été (ski-roues) : les étapes marquées « summer » ne comptent que pour le classement d'été (pronostics + tir du jour).
  // Pas d'équipe, pas de mercato, pas de stage winner : la saison d'hiver ignore ces courses.
  const isSummerStage = sid => !!stages[sid]?.summer;
  const winterRaces = Object.fromEntries(entries(races).filter(([, r]) => !isSummerStage(r?.stageId)));
  const teams = d.teams || {};
  const sim = mercatoSim();
  // Stage winners reconduits : sans nouveau choix, celui de l'étape précédente reste valable pour les étapes suivantes
  const swPreds = carriedStageWinners(stages, Object.fromEntries(entries(d.races || {}).filter(([, r]) => !isSummerStage(r?.stageId))), state.predictions);
  const participantIds = [...entries(state.members).filter(([, m]) => !m.disabled).map(([uid]) => uid), ...Object.keys(d.bots || {})];
  // Points calculés automatiquement dès qu'un résultat est disponible (une validation manuelle les fige).
  const scores = { ...(d.scores || {}) };
  const scoringIn = mergeScoring(d.scoring), rewardsIn = mergeRewards(d.rewards);
  const finaleId = finaleStageId(winterRaces);
  // Ordre chronologique : le coup de cœur est revérifié avec les points de la saison avant chaque course
  for (const [id, r] of entries(races).sort((a, b) => (a[1].start || 0) - (b[1].start || 0))) {
    if (scores[id] || !isRealRace(id, r) || !r.start || r.start > t || r.status === 'cancelled' || !values(results[id]?.rows).length) continue;
    try {
      if (isSummerStage(r.stageId)) { scores[id] = { ...computeRaceScores({ race: r, result: results[id], athletes, teams: {}, predictions: state.predictions[id] || {}, scoring: scoringIn, rewards: rewardsIn, participantIds, now: t }), auto: true, summer: true }; continue; }
      scores[id] = { ...computeRaceScores({ coupExcluded: coupExcludedAt(r, athletes, seasonPointsBefore(r, winterRaces, scores)), race: r, result: results[id], athletes, teams, predictions: state.predictions[id] || {}, scoring: scoringIn, rewards: rewardsIn, participantIds, now: t, boost: raceBoost(r, stages[r.stageId], settings, finaleId), stageWinners: swPreds[SW_PREFIX + r.stageId], fullTeam: { M: settings.maxMen, F: settings.maxWomen } }), auto: true };
    } catch (e) { console.warn('Calcul impossible pour', id, e); }
  }
  const raceList = entries(races).filter(([id, r]) => isRealRace(id, r)).map(([id, r]) => ({
    id, ...r, stage: stages[r.stageId] || null, championship: isChampionship(stages[r.stageId]),
    hasResult: !!values(results[id]?.rows).length, validated: !!scores[id], autoScored: !!scores[id]?.auto,
    provisional: results[id]?.source === 'ibu' && results[id]?.official === false, resultSource: results[id]?.source || null,
    locked: !!(r.start && r.start <= t), summer: isSummerStage(r.stageId),
  })).sort((a, b) => (a.start || 0) - (b.start || 0));
  const winterList = raceList.filter(r => !r.summer);
  // dates des étapes
  stageList.forEach(s => {
    const rs = raceList.filter(r => r.stageId === s.id);
    s.races = rs; s.first = rs[0]?.start || null; s.last = rs[rs.length - 1]?.start || null; s.championship = isChampionship(s);
    s.home = !s.summer && !s.championship && isHomeStage(s, HOME_NATION) && (s.last || 0) >= SEASON_EVENTS_FROM;
    s.host = s.summer ? null : hostCoef({ start: s.last }, s, settings);   // nation à domicile (coefficient ou null)
    s.finale = s.id === finaleId && (s.last || 0) >= SEASON_EVENTS_FROM;
  });
  stageList.sort((a, b) => (a.first || Infinity) - (b.first || Infinity) || (a.order || 0) - (b.order || 0));
  // Photo du stade affiché sur l'accueil (même bascule que son texte : 6 h après la dernière course de l'étape)
  // Aperçu demandé par l'administrateur (Photos des étapes > Voir) : les photos d'un autre stade, le temps de regarder
  // La pop-up, elle, suit le stade de la prochaine course qu'elle annonce (dès la fin de l'étape précédente).
  { const pv = state.photoPreview && stageList.find(s => venueKey(s) === state.photoPreview);
    const ps = pv || homeStage(stageList, t), key = venueKey(ps);
    const ns = pv || stageList.find(s => s.last && s.last > t), nkey = venueKey(ns);
    syncStagePhotoSub([key, nkey]);
    settings.stagePhotos = d.stagePhotos || {};
    const bgOf = (st, k) => { const home = !!(k && settings.stagePhotos[k]?.custom), popup = !!(k && settings.stagePhotos[k + '--popup']?.custom);
      return home || popup ? { key: k, label: stageVenue(st), home, popup } : null; };
    settings.stageBg = bgOf(ps, key);
    settings.popupBg = bgOf(ns, nkey) || settings.stageBg; }
  // Événements spéciaux, course par course (affichage)
  const stageById = Object.fromEntries(stageList.map(s => [s.id, s]));
  raceList.forEach(r => { const st = stageById[r.stageId]; r.home = !!(st?.home && r.start >= SEASON_EVENTS_FROM); r.finale = !!(st?.finale && r.start >= SEASON_EVENTS_FROM); });
  const tirSpecial = tirSpecialDays(stageList);
  const tirDayCoef = day => tirSpecial[day] ? TIR_SPECIAL_COEF : 1;
  const validatedRaces = winterList.filter(r => r.validated);

  // Pronostic des globes de cristal
  const gw = globesWindow(winterList);
  const standings = state.ds === 'official' ? state.ibu?.standings || null : d.standings || null;
  const globes = gw ? { id: GLOBES_ID, ...gw, open: t >= gw.opens && t < gw.lock, locked: t >= gw.lock, standings, preds: state.predictions[GLOBES_ID] || {},
    // Pronostics des globes reçus du serveur (sinon le formulaire s'afficherait un instant au lancement, avant leur arrivée)
    ready: state.isAdmin || !!state.offlineAt || GLOBES_ID in state.predictions } : null;

  const participants = [];
  entries(state.members).forEach(([uid, m]) => { if (!m.disabled) participants.push({ uid, name: m.name || 'Participant', photo: m.photo || null, isBot: false, isAdmin: !!state.admins[uid], gage: m.gage || null }); });
  entries(d.bots).forEach(([uid, b]) => participants.push({ uid, name: b.name, isBot: true }));
  // Points provisoires de la ligue sur les globes : calculés ici si on voit tous les pronostics, sinon publiés par un administrateur
  if (globes?.standings) {
    const rows = state.isAdmin || globes.locked ? globesLeague(globes.preds, standings, scoringIn) : d.meta?.globesLive?.rows || {};
    globes.league = participants.filter(p => rows[p.uid]).map(p => ({ uid: p.uid, name: p.name, photo: p.photo || null, ...rows[p.uid] }))
      .sort((a, b) => b.pts - a.pts || b.hits - a.hits || a.name.localeCompare(b.name, 'fr'));
  }

  // Record de la saison au tir du jour (meilleur chrono sur un 5/5) : bonus attribué en fin de saison
  const realRaces = winterList.filter(r => isRealRace(r.id, r) && r.status !== 'cancelled');
  const lastRealRace = realRaces[realRaces.length - 1];
  const seasonOver = !!globes?.standings?.final || !!(lastRealRace && lastRealRace.validated);
  let tirRecord = null;
  for (const p of participants) {
    entries(d.minigame?.[p.uid]).forEach(([day, x]) => {
      const ms = Number(x?.ms);
      if (!x?.done || x.hits !== 5 || !(ms >= 1000)) return;
      if (!tirRecord || ms < tirRecord.ms || (ms === tirRecord.ms && x.at < tirRecord.at)) tirRecord = { uid: p.uid, name: p.name, ms, day, at: x.at };
    });
  }
  const tirRecordPts = Number(scoringIn.minigameRecord) || 0;
  const summer = summerInfo({ stageList, raceList, scores, participants, minigame: d.minigame, settings, scoring: scoringIn, t });
  const inSummer = day => summer.inWindow(day);

  // Mondiaux : pronostic du tableau des médailles (3 nations), points attribués à la fin des Championnats
  let worlds = null;
  { const champ = stageList.find(st => isChampionship(st));
    const champRaces = champ ? raceList.filter(r => isRealRace(r.id, r) && r.stageId === champ.id && r.status !== 'cancelled') : [];
    if (champRaces.length) {
      const first = Math.min(...champRaces.map(r => r.start)), last = Math.max(...champRaces.map(r => r.start));
      const start = races[WORLDS_ID]?.start || first;
      // Visible à partir du lendemain (0 h, heure de Paris) de la dernière course de l'étape qui précède les Mondiaux
      const before = raceList.filter(r => isRealRace(r.id, r) && r.stageId !== champ.id && r.status !== 'cancelled' && r.start < first);
      const prevLast = before.length ? Math.max(...before.map(r => r.start)) : null;
      const visibleFrom = prevLast ? nextParisMidnight(prevLast) : 0;
      worlds = { id: WORLDS_ID, stage: champ, start, visibleFrom, visible: t >= visibleFrom, locked: t >= start, open: !!races[WORLDS_ID] && t >= visibleFrom && t < start, preds: state.predictions[WORLDS_ID] || {},
        table: medalTable(champRaces.filter(r => r.validated), results, athletes), done: champRaces.every(r => r.validated) && t > last + 6 * 3600e3, races: champRaces.length };
    } }

  // Pronos de fin d'année : faits de janvier, puis classement du Petit Globe à la fin janvier (courses de janvier comprises)
  const yw = YEAR_END_PUBLIC || (state.isAdmin && yearEndPreview()) ? yearEndWindow(winterList, t) : null;
  let yearEnd = null;
  if (yw) {
    const F = januaryFacts(yw, { races: winterList, results, athletes, stageList, t });
    const w = Number(settings.generalPredictionWeight || 0);
    const parisDay = x => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(x));
    const lastDay = parisDay(yw.to - 1);
    const janGen = Object.fromEntries(participants.map(p => {
      let g = 0;
      for (const r of validatedRaces) if (r.start < yw.to) { const u = scores[r.id]?.users?.[p.uid]; g += (Number(u?.fantasy) || 0) + (Number(u?.predMoney) || 0) * w; }
      g += entries(d.minigame?.[p.uid]).filter(([day, x]) => x?.done && day <= lastDay && !inSummer(day)).reduce((a, [day, x]) => a + tirPoints(day, x.hits, scoringIn) * tirDayCoef(day), 0);
      const q = d.quiz?.[p.uid]?.[String(yw.year - 1)];
      if (q?.done) { const good = Number(q.good) || 0; g += good * (Number(scoringIn.quizRight) || 0) + (good === QUIZ_QUESTIONS ? Number(scoringIn.quizPerfect) || 0 : 0); }
      g += Number(settings.pointsAdjust?.[p.uid]) || 0;
      return [p.uid, round1(g)];
    }));
    const best = Math.max(...Object.values(janGen), -Infinity);
    const top = participants.filter(p => janGen[p.uid] === best).map(p => p.uid);
    const preds = state.predictions[YEAR_ID] || {};
    yearEnd = { id: YEAR_ID, ...yw, open: t >= yw.opens && t < yw.lock, locked: t >= yw.lock, facts: F, done: F.done, top, janGen, preds,
      ready: !!races[YEAR_ID] };
  }

  for (const p of participants) {
    // Mercato simulé (administrateur, cet appareil) : ses achats et ventes d'essai s'ajoutent à son équipe, ici seulement
    const team = sim && p.uid === state.user?.uid ? { ...teams[p.uid], transactions: { ...teams[p.uid]?.transactions, ...sim.tx } } : teams[p.uid];
    const txs = sortedTransactions(team);
    const owned = ownershipAt(team);
    p.transactions = txs;
    // Premier mercato : équipe constituée pour la première fois (ses achats ne vont pas dans l'historique)
    { const full = (Number(settings.maxMen) || 0) + (Number(settings.maxWomen) || 0); let n = 0; p.firstTeamAt = null; p.hasSold = false;
      for (const x of txs) { if (x.type === 'sell') p.hasSold = true; n += x.type === 'buy' ? 1 : -1; if (p.firstTeamAt === null && n >= full) p.firstTeamAt = x.at; } }
    p.history = p.firstTeamAt === null ? [] : txs.filter(x => x.at > p.firstTeamAt);
    p.roster = [...owned.entries()].map(([id, tx]) => ({ id, boughtAt: tx.at, boughtPrice: tx.price, athlete: athletes[id] ? { id, ...athletes[id] } : null }));
    p.spent = txs.reduce((s, x) => s + (x.type === 'buy' ? x.price : -x.price), 0);
    let fantasy = 0, predMoney = 0, predHits = 0, predCount = 0, cum = 0;
    const athletePts = {};
    p.series = [];
    p.raceScores = [];
    for (const r of validatedRaces) {
      const u = scores[r.id]?.users?.[p.uid];
      const f = u?.fantasy || 0;
      fantasy += f; predMoney += u?.predMoney || 0; predHits += u?.predHits || 0; if (u?.predicted) predCount++;
      cum += f;
      p.series.push({ x: r.start, y: round1(cum), raceId: r.id });
      p.raceScores.push({ raceId: r.id, fantasy: f, predMoney: u?.predMoney || 0 });
      entries(u?.owned).forEach(([aid, v]) => { athletePts[aid] = round1((athletePts[aid] || 0) + v); });
    }
    // Globes : points au classement de mi-saison (après le Grand-Bornand) puis au classement final
    p.globes = { pts: 0, lines: [] };
    if (globes?.standings?.final) { const ev = evaluateGlobes(globes.preds[p.uid], globes.standings, scoringIn, 'Fin de saison · '); p.globes.final = ev; p.globes.pts += ev.pts; p.globes.lines.push(...ev.lines); }
    fantasy += p.globes.pts;
    p.worlds = worlds?.done ? evaluateWorlds(worlds.preds[p.uid], worlds.table, scoringIn) : null;
    if (p.worlds) fantasy += p.worlds.pts;
    p.marketGain = marketGain(txs, athletes);
    p.minigameWins = values(d.minigame?.[p.uid]).filter(x => x?.done && x.hits === 5).length;
    p.minigamePts = entries(d.minigame?.[p.uid]).filter(([day, x]) => x?.done && !inSummer(day)).reduce((a, [day, x]) => a + tirPoints(day, x.hits, scoringIn) * tirDayCoef(day), 0);
    p.minigameBest = Math.min(...values(d.minigame?.[p.uid]).filter(x => x?.done && x.hits === 5 && Number(x.ms) >= 1000).map(x => Number(x.ms)), Infinity);
    if (!isFinite(p.minigameBest)) p.minigameBest = null;
    p.minigameRecordPts = seasonOver && tirRecord?.uid === p.uid ? tirRecordPts : 0;
    p.minigamePts += p.minigameRecordPts;
    fantasy += p.minigamePts;
    // Quiz de Noël : points Fantasy et budget par bonne réponse (+ bonus 10/10), un quiz par trêve (clé = année du 25 décembre).
    // Un quiz commencé mais pas terminé (app quittée) compte 0.
    p.quiz = entries(d.quiz?.[p.uid]).filter(([k]) => /^\d{4}$/.test(k)).map(([key, x]) => ({ key, good: x.done ? Math.max(0, Math.min(QUIZ_QUESTIONS, Number(x.good) || 0)) : 0, left: !!x.left || !x.done, at: x.at, ans: x.ans || null }));
    p.quizGood = p.quiz.reduce((a, x) => a + x.good, 0);
    p.quizPts = round1(p.quiz.reduce((a, x) => a + x.good * (Number(scoringIn.quizRight) || 0) + (x.good === QUIZ_QUESTIONS ? Number(scoringIn.quizPerfect) || 0 : 0), 0));
    p.quizMoney = round1(p.quizGood * (Number(rewardsIn.quizBudget) || 0));
    fantasy += p.quizPts;
    // Pronos de fin d'année : gains (budget) distribués quand janvier est terminé
    p.yearEnd = yearEnd ? evaluateYearEnd(yearEnd.preds[p.uid], yearEnd.facts, yearEnd.top, rewardsIn) : null;
    if (p.yearEnd?.money && YEAR_END_PUBLIC) { predMoney += p.yearEnd.money; predHits += p.yearEnd.hits; }   // mode test : aucun gain
    // Correction exceptionnelle de l'administrateur (settings.pointsAdjust = { uid: écart }), ajoutée au total
    p.pointsAdjust = Number(settings.pointsAdjust?.[p.uid]) || 0;
    fantasy += p.pointsAdjust;
    p.fantasy = round1(fantasy);
    p.predMoney = round1(predMoney);
    p.predHits = predHits; p.predCount = predCount;
    p.athletePts = athletePts;
    p.budget = round1(Number(settings.initialBudget) - p.spent + predMoney + (Number(settings.summerBonus?.[p.uid]) || 0) + p.quizMoney);   // + bonus d'été figé par l'administrateur + quiz de Noël
    p.teamValue = round1(p.roster.reduce((s, x) => s + (Number(x.athlete?.price) || 0), 0));
    p.general = round1(fantasy + predMoney * Number(settings.generalPredictionWeight || 0));
    p.stageHistory = stageHistory(p, validatedRaces, scores, stageList);
    p.men = p.roster.filter(x => x.athlete?.gender === 'M').length;
    p.women = p.roster.filter(x => x.athlete?.gender === 'F').length;
  }
  const rankBy = (key, list = participants) => {
    const sorted = list.slice().sort((a, b) => b[key] - a[key]);
    sorted.forEach((p, i) => { p['rank_' + key] = i > 0 && sorted[i - 1][key] === p[key] ? sorted[i - 1]['rank_' + key] : i + 1; });
    return sorted;
  };
  const byGeneral = rankBy('general'), byFantasy = rankBy('fantasy'), byPred = rankBy('predMoney'), byBudget = rankBy('budget'), byValue = rankBy('teamValue');
  // Finale de saison : révélation des globes en direct (pendant l'étape finale, sur le classement général IBU du moment).
  // Avant le départ de la dernière course, seul son propre pronostic est lisible ; ensuite ceux de tous les joueurs.
  let globesLive = null;
  { const fin = stageList.find(s => s.finale);
    const st = globes?.standings;
    if (fin?.first && t >= fin.first && st && (st.M?.length || st.F?.length)) {
      const phase = st.final ? 'final' : globes.locked ? 'live' : 'before';
      const rows = participants.filter(p => globes.preds[p.uid]).map(p => {
        const ev = p.globes.final || evaluateGlobes(globes.preds[p.uid], st, scoringIn);
        return { uid: p.uid, name: p.name, photo: p.photo || null, pts: ev.pts, hits: ev.hits, general: st.final ? p.general : round1(p.general + ev.pts), pick: globes.preds[p.uid] };
      }).sort((a, b) => b.general - a.general);
      // Rang sans les globes (pour montrer qui monte ou descend)
      const base = rows.map(x => ({ uid: x.uid, v: round1(x.general - x.pts) })).sort((a, b) => b.v - a.v);
      const was = {}; base.forEach((x, i) => { was[x.uid] = i > 0 && base[i - 1].v === x.v ? was[base[i - 1].uid] : i + 1; });
      rows.forEach((x, i) => { x.rank = i > 0 && rows[i - 1].general === x.general ? rows[i - 1].rank : i + 1; x.was = was[x.uid]; });
      globesLive = { stage: fin, phase, rows, top: { M: (st.M || []).slice(0, 3), F: (st.F || []).slice(0, 3) }, mine: rows.find(x => x.uid === state.user?.uid) || null };
    } }
  // Badges (calculés, rien n'est enregistré) et résumé de la semaine (le lundi)
  const badges = computeBadges({ participants, validatedRaces, scores, stageList, predictions: { ...state.predictions, ...swPreds }, minigame: d.minigame });
  participants.forEach(p => { p.badges = badges[p.uid] || {}; });
  let weekly = null; try { weekly = weeklySummary({ t, participants, validatedRaces, scores, minigame: d.minigame, athletes, force: weeklyPreview() }); } catch (e) { console.warn('Résumé de la semaine', e); }
  // Fil de discussion de la ligue : 150 derniers messages
  const chat = entries(d.chat).map(([id, m]) => ({ id, ...m, author: participants.find(p => p.uid === m.uid) || { name: 'Ancien joueur' } })).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-150);

  // Statistiques des biathlètes
  const stats = {};
  athleteList.forEach(a => { stats[a.id] = { points: 0, indivPoints: 0, races: 0, wins: 0, podiums: 0, top10: 0, misses: 0, shotRaces: 0, last: [], owners: 0 }; });
  for (const r of validatedRaces) {
    const sc = scores[r.id];
    const rows = values(results[r.id]?.rows);
    for (const [aid, v] of Object.entries(sc.athletes || {})) {
      const s = stats[aid]; if (!s) continue;
      s.points = round1(s.points + v.total);   // points fantasy de la saison (relais compris : ils comptent pour les équipes)
      // Statistiques de la fiche : courses individuelles seulement (les relais restent dans les dernières performances)
      if (!isRelay(r)) {
        s.indivPoints = round1(s.indivPoints + v.total); s.races++;
        if (v.rank === 1) s.wins++;
        if (v.rank && v.rank <= 3) s.podiums++;
        if (v.rank && v.rank <= 10) s.top10++;
        const row = rows.find(x => x.athleteId === aid);
        if (row && row.misses !== null && row.misses !== undefined && row.misses !== '') { s.misses += Number(row.misses); s.shotRaces++; }
      }
      s.last.push({ raceId: r.id, rank: v.rank, pts: v.total, format: r.format, start: r.start });
    }
  }
  Object.values(stats).forEach(s => { s.last = s.last.slice(-5).reverse(); s.avgMisses = s.shotRaces ? round1(s.misses / s.shotRaces) : null; });
  participants.forEach(p => p.roster.forEach(x => { if (stats[x.id]) stats[x.id].owners++; }));

  const upcoming = raceList.filter(r => r.start > t && r.status !== 'cancelled');
  const winterUpcoming = upcoming.filter(r => !r.summer);
  const realMercato = mercatoStatus({ settings, stages, races: winterList, periods: d.mercatoPeriods, now: t });
  const mercato = sim ? { open: true, simulated: true, label: 'Simulation administrateur', since: sim.since, until: null, real: realMercato } : realMercato;
  const me = participants.find(p => p.uid === state.user?.uid) || null;
  // Transferts : au plus `limit` biathlètes de l'équipe verrouillée pour l'étape précédente (équipe au début du mercato)
  // peuvent manquer dans l'équipe actuelle. Remettre un ancien biathlète annule le transfert ; revendre une recrue du mercato ne coûte rien.
  const limit = Number(settings.maxTransfers) || 0;
  const baseIds = me && mercato.open && !mercato.unlimited ? new Set(ownershipAt(teams[me.uid], (mercato.since || 0) - 1).keys()) : new Set();
  const curIds = new Set(me ? me.roster.map(x => x.id) : []);
  const changed = [...baseIds].filter(id => !curIds.has(id));
  const used = changed.length;
  // Ventes de ce mercato qu'on peut annuler (biathlète de l'équipe d'avant) : reprise au prix de la vente, achat d'origine conservé
  const undo = {}; if (me && baseIds.size) for (const x of me.transactions) if (x.type === 'sell' && x.at >= (mercato.since || 0) && baseIds.has(x.athleteId) && !curIds.has(x.athleteId)) undo[x.athleteId] = x;
  const transfers = { limit, used, base: baseIds, changed, undo, unlimited: !limit || !!mercato.unlimited, left: !limit || mercato.unlimited ? Infinity : Math.max(0, limit - used) };
  // Stage winner : étape en cours (verrouillée) et prochaine étape (choix ouvert)
  const swOf = st => st ? { stage: st, id: SW_PREFIX + st.id, pick: me ? swPreds[SW_PREFIX + st.id]?.[me.uid] || null : null, own: me ? state.predictions[SW_PREFIX + st.id]?.[me.uid] || null : null, picks: swPreds[SW_PREFIX + st.id] || {}, locked: st.first <= t } : null;
  const winterStages = stageList.filter(st => !st.summer);
  const curStage = winterStages.find(st => st.first && st.first <= t && t <= (st.last || 0) + 6 * 3600e3);
  const nextStage = winterStages.find(st => st.first && st.first > t);
  const stageWinner = { current: swOf(curStage), next: swOf(nextStage) };
  // Bilan de l'étape précédente : entre la fin d'une étape et le début de la suivante
  let lastStage = null;
  if (!curStage) {
    const done = winterStages.filter(st => st.last && st.last + 6 * 3600e3 < t).sort((a, b) => b.last - a.last)[0];
    if (done) {
      const ids = new Set(raceList.filter(r => r.stageId === done.id && r.validated).map(r => r.id));
      if (ids.size) {
        const ranking = participants.map(p => {
          let pts = 0, pred = 0; for (const x of p.raceScores) if (ids.has(x.raceId)) { pts += x.fantasy; pred += x.predMoney; }
          return { uid: p.uid, name: p.name, photo: p.photo || null, pts: Math.round(pts * 10) / 10, pred: Math.round(pred * 10) / 10 };
        }).sort((a, b) => b.pts - a.pts);
        lastStage = { stage: done, races: ids.size, ranking };
      }
    }
  }
  // Rappel : entre deux étapes (ou à moins de 5 jours de la suivante), tant que l'homme ET la femme ne sont pas choisis
  const nx = stageWinner.next;
  // Pendant une étape, le choix de la suivante est bloqué, exactement comme le mercato : il rouvre dès que le mercato rouvre
  if (curStage && nx && !realMercato.open) nx.locked = true;
  stageWinner.pending = !!(me && nx && !(nx.pick?.M && nx.pick?.F) && !nx.locked && me.roster.length);
  // Tir du jour : une tentative par jour (journée qui commence à 5 h, heure de Paris)
  const day = minigameDay(t);
  const minigame = { day, special: tirSpecial[day] || null, specialDays: tirSpecial, mine: me ? d.minigame?.[me.uid]?.[day] || null : null, pts: tirPoints(day, 5, scoringIn) * tirDayCoef(day), ptsFor: hits => tirPoints(day, hits, scoringIn) * tirDayCoef(day), record: tirRecord, recordPts: tirRecordPts, seasonOver: seasonOver && !summer.active };
  // Quiz de Noël : un seul quiz, à faire entre le 25 décembre et le 1er janvier (journée de Paris, dès minuit)
  const qDay = quizDay(t), qKey = quizKey(qDay);
  const quiz = { day: qDay, key: qKey, open: isQuizDay(qDay), mine: me ? d.quiz?.[me.uid]?.[qKey] || null : null,
    right: Number(scoringIn.quizRight) || 0, perfect: Number(scoringIn.quizPerfect) || 0, money: Number(rewardsIn.quizBudget) || 0 };
  // Équipe incomplète : rappel tant qu'il manque un homme ou une femme (sinon 0 point Fantasy à la prochaine course)
  const taStage = winterUpcoming[0] ? stageList.find(st => st.id === winterUpcoming[0].stageId) || null : null;
  const teamAlert = me && (me.men < settings.maxMen || me.women < settings.maxWomen) && winterUpcoming[0] && !summer.active
    ? { race: winterUpcoming[0], stage: taStage, started: !!(taStage?.first && taStage.first <= t), men: me.men, women: me.women }
    : null;
  // Rappel : prochaine course à venir sans pronostic, sans délai (dès que la précédente est partie)
  const pendingPred = me ? upcoming.find(r => !state.predictions[r.id]?.[me.uid]) || null : null;
  // Dernière minute : la prochaine course part dans moins d'une heure et son pronostic manque
  const urgentPred = pendingPred && pendingPred.id === upcoming[0]?.id && pendingPred.start - t <= 3600e3 ? pendingPred : null;
  const news = entries(d.news).map(([id, n]) => ({ id, ...n })).sort((a, b) => (b.at || 0) - (a.at || 0));

  cache = {
    now: t, ds: state.ds, isDemo: state.ds === 'demo', meta: d.meta || null,
    settings, scoring, rewards, athletes, athleteList, stats, stages, stageList, races, raceList, results, scores,
    wcStandings: standings,
    wcRank: Object.fromEntries(['M', 'F'].flatMap(g => (standings?.[g] || []).map((id, i) => [id, i + 1]))),
    validatedRaces, upcoming, globes, lastStage, championshipRaces: raceList.filter(r => r.championship), gage: gageInfo(participants, settings), feed: state.ds === 'official' ? state.ibu : null, feedError: state.ibuError, nextRace: upcoming[0] || null, mercato, transfers, pendingPred, teamAlert, worlds, seasonOver, urgentPred, weekly, chat, chatUnread: chatUnread(chat), chatError: state.chatError || null, stageWinner, nextStage: nextStage || null, minigame, quiz, yearEnd, participants, me, summer, reactions: d.reactions || {}, startLists: d.startLists || {}, forfaits: me ? forfaitsFor(me, upcoming, d.startLists, t) : [],
    byGeneral, byFantasy, byPred, byBudget, byValue, globesLive, news, predictions: { ...state.predictions, ...swPreds }, teams,
    periods: entries(d.mercatoPeriods).map(([id, p]) => ({ id, ...p })).sort((a, b) => a.start - b.start),
  };
  cacheVersion = version;
  return cache;
}

// Aperçu du résumé de la semaine un autre jour que le lundi (administrateur, sur cet appareil)
export function setPhotoPreview(key) { state.photoPreview = key || null; version++; emit(); }
export const weeklyPreview = () => { try { return localStorage.getItem('lpg-weekly-preview') === '1'; } catch { return false; } };
// Pronos de fin d'année en mode test (administrateur, sur cet appareil) tant qu'ils ne sont pas publiés
export const yearEndPreview = () => { try { return localStorage.getItem('lpg-yearend-preview') === '1'; } catch { return false; } };
export function toggleYearEndPreview() { try { localStorage.setItem('lpg-yearend-preview', yearEndPreview() ? '0' : '1'); } catch { /* stockage indisponible */ } version++; emit(); }
export function toggleWeeklyPreview() { try { localStorage.setItem('lpg-weekly-preview', weeklyPreview() ? '0' : '1'); } catch { /* stockage indisponible */ } version++; emit(); }

// Mercato simulé : l'administrateur ouvre le mercato pour lui seul, sur cet appareil. Rien n'est écrit dans Firebase :
// les achats et ventes d'essai restent dans le navigateur et disparaissent à l'arrêt de la simulation.
const SIM_KEY = 'lpg-mercato-sim';
const simTxKey = () => `lpg-mercato-sim-tx:${state.ds}:${state.user?.uid}`;
function mercatoSim() {
  if (!state.isAdmin || !state.user) return null;
  try {
    const since = Number(localStorage.getItem(SIM_KEY));
    if (!since) return null;
    return { since, tx: JSON.parse(localStorage.getItem(simTxKey()) || '{}') || {} };
  } catch { return null; }
}
export function toggleMercatoSim() {
  try {
    const keys = Object.keys(localStorage).filter(k => k.startsWith('lpg-mercato-sim-tx:'));
    keys.forEach(k => localStorage.removeItem(k));
    if (localStorage.getItem(SIM_KEY)) localStorage.removeItem(SIM_KEY); else localStorage.setItem(SIM_KEY, String(now()));
  } catch { throw new Error('Stockage du navigateur indisponible.'); }
  version++; emit();
}
function addSimTx(tx) {
  const sim = mercatoSim();
  if (!sim) throw new Error('La simulation est arrêtée.');
  sim.tx['sim-' + now().toString(36) + Math.random().toString(36).slice(2, 6)] = tx;
  localStorage.setItem(simTxKey(), JSON.stringify(sim.tx));
  version++; emit();
}
async function saveTx(L, tx) {
  if (L.mercato.simulated) return addSimTx(tx);
  const key = db().newKey(dsPath(`teams/${L.me.uid}/transactions`));
  await db().set(dsPath(`teams/${L.me.uid}/transactions/${key}`), tx);
}

/* ------------------------------------------------------- Fil de discussion */
const chatSeenKey = () => `lpg-chat-seen:${state.ds}:${state.user?.uid}`;
function chatUnread(chat) {
  let seen = 0; try { seen = Number(localStorage.getItem(chatSeenKey())) || 0; } catch { /* stockage indisponible */ }
  return chat.filter(m => m.at > seen && m.uid !== state.user?.uid).length;
}
export function markChatSeen() {
  const last = values(state.data.chat).reduce((mx, m) => Math.max(mx, m?.at || 0), 0);
  try { if (last > (Number(localStorage.getItem(chatSeenKey())) || 0)) { localStorage.setItem(chatSeenKey(), String(last)); version++; emit(); } } catch { /* stockage indisponible */ }
}
export async function postChat(text) {
  const t = String(text || '').trim().slice(0, 500);
  if (!t) throw new Error('Écrivez un message.');
  if (!league().me) throw new Error('Profil introuvable.');
  const key = db().newKey(dsPath('chat'));
  await db().set(dsPath(`chat/${key}`), { uid: state.user.uid, text: t, at: now() });
}
export async function deleteChat(id) { await db().set(dsPath(`chat/${id}`), null); }
// Réaction (un emoji par joueur et par message) ; re-cliquer le même emoji l'enlève
// Relance d'un joueur inactif (administrateur) : le robot des notifications l'envoie sur son téléphone
export async function nudgeMember(uid, text) {
  if (!state.isAdmin) throw new Error('Réservé à l\'administrateur.');
  await db().set(`private/nudges/${uid}`, { at: now(), text: String(text || '').slice(0, 180), by: state.user.uid });
}

// Réaction emoji d'un joueur sur la course d'un autre : reactions/{course}/{joueur visé}/{moi} = emoji (re-toucher l'enlève)
export const RESULT_REACTIONS = ['🔥', '👏', '😂', '😬'];
export async function reactResult(raceId, uid, emoji) {
  if (!RESULT_REACTIONS.includes(emoji)) return;
  if (uid === state.user.uid) throw new Error('Tu ne peux pas réagir à ta propre course.');
  const cur = state.data.reactions?.[raceId]?.[uid]?.[state.user.uid];
  await db().set(dsPath(`reactions/${raceId}/${uid}/${state.user.uid}`), cur === emoji ? null : emoji);
}
export async function reactChat(id, emoji) {
  const cur = state.data.chat?.[id]?.r?.[state.user.uid];
  await db().set(dsPath(`chat/${id}/r/${state.user.uid}`), cur === emoji ? null : emoji);
}

/* --------------------------------------------------------------- Actions */

const dsPath = p => `datasets/${state.ds}/${p}`;
const db = () => backend.db;

export const auth = {
  signIn: (e, p) => backend.auth.signIn(e, p),
  signOut: () => backend.auth.signOut(),
  reset: e => backend.auth.reset(e),
  localAccounts: () => backend.auth.localAccounts?.() || [],
  localReset: (e, p) => backend.auth.localReset(e, p),
  async signUp(email, pw, name, code, gage) {
    await backend.auth.signUp(email, pw);
    await waitFor(() => state.user);
    return joinLeague(name, code, gage);
  },
};

function waitFor(cond, ms = 5000) {
  return new Promise((res, rej) => {
    const t0 = Date.now();
    const tick = () => { const v = cond(); if (v) return res(v); if (Date.now() - t0 > ms) return rej(new Error('Délai dépassé')); setTimeout(tick, 50); };
    tick();
  });
}

const cleanGage = g => g && GAGE_OPTIONS[g.choice] ? { choice: g.choice, text: g.choice === 'other' ? String(g.text || '').trim().slice(0, 140) : '' } : null;

export async function joinLeague(name, code, gage) {
  const uid = state.user.uid;
  const raw = String(code || '').trim();
  const m = { name: String(name || '').trim() || state.user.email.split('@')[0], email: state.user.email || '', code: raw, joinedAt: now() };
  const g = cleanGage(gage); if (g) m.gage = g;
  if (state.mode === 'local' || state.isAdmin) { await db().set(`members/${uid}`, m); return; }
  if (!raw) throw new Error('Saisissez le code d\'invitation donné par l\'organisateur de la ligue.');
  // Le code est comparé à l'identique par la base : on essaie aussi en majuscules / minuscules / sans espaces
  // (l'iPhone met souvent une majuscule ou corrige le mot tout seul).
  const tries = [...new Set([raw, raw.toUpperCase(), raw.toLowerCase(), raw.replace(/\s+/g, ''), raw.replace(/\s+/g, '').toUpperCase(), raw.replace(/\s+/g, '').toLowerCase()])];
  for (const c of tries) {
    try { await db().set(`members/${uid}`, { ...m, code: c }); return; }
    catch (e) { if (!/permission/i.test(String(e?.code || e?.message || e))) throw e; }
  }
  throw new Error('Code d\'invitation incorrect. Vérifiez-le auprès de l\'organisateur de la ligue.');
}

// Visite guidée vue (une fois par compte)
export async function markTutoSeen() {
  if (!state.user || state.member?.tutoSeen) return;
  await db().set(`members/${state.user.uid}/tutoSeen`, now());
}

// Profil du joueur : pseudo et photo (photo = undefined : inchangée, null : retirée)
export async function saveProfile({ name, photo }) {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  if (!n) throw new Error('Choisissez un pseudo.');
  if (n.length > 40) throw new Error('Pseudo trop long (40 caractères maximum).');
  const uid = state.user.uid, u = { [`members/${uid}/name`]: n };
  if (photo !== undefined) u[`members/${uid}/photo`] = photo || null;
  await db().update(u);
}

// Proposition de gage du joueur (modifiable tant que l'administrateur n'a pas arrêté le choix final)
export async function saveGage(gage) {
  const g = cleanGage(gage);
  if (!g || (g.choice === 'other' && !g.text)) throw new Error('Choisissez un gage ou écrivez le vôtre.');
  if (league().gage.final) throw new Error('Le gage final est déjà choisi.');
  await db().set(`members/${state.user.uid}/gage`, g);
}

// Prix minimum des places encore vides après l'achat de `a` (biathlètes disponibles les moins chers, par sexe).
function budgetReserve(L, me, a) {
  const owned = new Set(me.roster.map(x => x.id).concat(a.id || ''));
  let total = 0;
  for (const g of ['M', 'F']) {
    const left = (g === 'M' ? L.settings.maxMen - me.men : L.settings.maxWomen - me.women) - (a.gender === g ? 1 : 0);
    if (left <= 0) continue;
    const prices = L.athleteList.filter(x => x.gender === g && x.active !== false && !owned.has(x.id)).map(x => Number(x.price) || 0).sort((x, y) => x - y);
    total += prices.slice(0, left).reduce((s2, x) => s2 + x, 0);
  }
  return total;
}

export async function buy(athleteId) {
  const L = league();
  const me = L.me, a = L.athletes[athleteId];
  if (!me) throw new Error('Profil participant introuvable.');
  if (!a) throw new Error('Biathlète introuvable.');
  if (!L.mercato.open) throw new Error('Le mercato est fermé.');
  if (a.active === false && !L.transfers.undo?.[athleteId]) throw new Error('Ce biathlète n\'est pas disponible.');
  if (me.roster.some(x => x.id === athleteId)) throw new Error('Ce biathlète est déjà dans votre équipe.');
  // Retour en arrière : un biathlète de l'équipe de l'étape précédente, vendu pendant ce mercato, revient à son prix d'achat d'origine
  const undo = L.transfers.undo?.[athleteId] || null;
  if (undo) {
    const cnt = a.gender === 'M' ? me.men : me.women, mx = a.gender === 'M' ? L.settings.maxMen : L.settings.maxWomen;
    if (cnt >= mx) throw new Error(`Vous avez déjà ${mx} ${a.gender === 'M' ? 'hommes' : 'femmes'}. Vendez-en un d'abord.`);
    if (Number(undo.price) > me.budget + 1e-9) throw new Error(`Budget insuffisant pour le reprendre (${round1(undo.price)} M rendus à la vente).`);
    await saveTx(L, { type: 'buy', athleteId, price: Number(a.price), at: now(), undoOf: undo.id });
    return;
  }
  const max = a.gender === 'M' ? L.settings.maxMen : L.settings.maxWomen;
  const count = a.gender === 'M' ? me.men : me.women;
  if (count >= max) throw new Error(`Vous avez déjà ${max} ${a.gender === 'M' ? 'hommes' : 'femmes'}. Vendez-en un d'abord.`);
  if (Number(a.price) > me.budget + 1e-9) throw new Error(`Budget insuffisant (${me.budget} M disponibles).`);
  // Garder de quoi compléter l'équipe : après cet achat, il faut pouvoir payer les places encore vides au moins cher
  const reserve = budgetReserve(L, me, { ...a, id: athleteId });
  if (Number(a.price) + reserve > me.budget + 1e-9) throw new Error(`Gardez au moins ${round1(reserve)} M pour compléter votre équipe : il vous resterait ${round1(me.budget - Number(a.price))} M.`);
  await saveTx(L, { type: 'buy', athleteId, price: Number(a.price), at: now() });
}

export async function sell(athleteId) {
  const L = league();
  const me = L.me, a = L.athletes[athleteId];
  if (!me || !a) throw new Error('Données introuvables.');
  if (!L.mercato.open) throw new Error('Le mercato est fermé.');
  if (!me.roster.some(x => x.id === athleteId)) throw new Error('Ce biathlète n\'est pas dans votre équipe.');
  // Vendre une recrue de ce mercato ne compte pas : seuls les biathlètes de l'équipe de l'étape précédente comptent
  if (L.transfers.base?.has(athleteId) && L.transfers.left <= 0) throw new Error(`Vous avez déjà changé ${L.transfers.limit} biathlètes par rapport à l'étape précédente. Vous pouvez revendre une recrue de ce mercato ou racheter un ancien biathlète.`);
  await saveTx(L, { type: 'sell', athleteId, price: Number(a.price), at: now() });
}

// Journée du tir : date de Paris décalée de 5 h (le tir du jour ouvre à 5 h du matin).
export function minigameDay(t = now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t - 5 * 3600e3));
}
// Le départ compte comme la tentative du jour (pas de seconde chance en fermant l'app).
// Les vérifications sont immédiates (erreur levée tout de suite) ; l'écriture part sans attendre le serveur
// pour que le pas de tir s'affiche instantanément : la promesse renvoyée suit la confirmation du serveur.
export function startMinigame() {
  const L = league();
  if (!L.me) throw new Error('Profil introuvable.');
  if (L.minigame.mine) throw new Error('Vous avez déjà tiré aujourd\'hui. Revenez demain à partir de 5 h.');
  return { day: L.minigame.day, saved: Promise.resolve(db().set(dsPath(`minigame/${L.me.uid}/${L.minigame.day}`), { hits: 0, at: now(), done: false })) };
}
export async function finishMinigame(hits, ms) {
  const L = league();
  const cur = L.minigame.mine;
  if (!cur || cur.done) return;
  const h = Math.max(0, Math.min(5, Math.round(hits)));
  const rec = { hits: h, at: now(), done: true };
  if (h === 5 && Number(ms) >= 1000) rec.ms = Math.round(ms);   // chrono du 5/5, pour le record de la saison
  await db().set(dsPath(`minigame/${L.me.uid}/${L.minigame.day}`), rec);
}

// Quiz de Noël : le lancement compte comme la tentative du jour (fermer l'app ou la quitter l'annule : 0 bonne réponse).
export async function startQuiz() {
  const L = league();
  if (!L.me) throw new Error('Profil introuvable.');
  if (!L.quiz.open) throw new Error('Le quiz de Noël n\'est ouvert que du 25 décembre au 1er janvier.');
  if (L.quiz.mine) throw new Error('Tu as déjà fait le quiz de Noël.');
  await db().set(dsPath(`quiz/${L.me.uid}/${L.quiz.key}`), { good: 0, at: now(), done: false });
  return L.quiz.key;
}
// ans : une ligne par question { id, ok, pick } ; left = quiz quitté en cours de route (aucune bonne réponse comptée)
export async function finishQuiz(key, ans, left = false) {
  const L = league();
  const cur = L.me ? state.data.quiz?.[L.me.uid]?.[key] : null;
  if (!L.me || !cur || cur.done) return;
  const list = (ans || []).slice(0, QUIZ_QUESTIONS).map(x => ({ id: String(x.id).slice(0, 80), ok: !!x.ok, pick: String(x.pick || '').slice(0, 80) }));
  const rec = { good: left ? 0 : list.filter(x => x.ok).length, at: now(), done: true, ans: list };
  if (left) rec.left = true;
  await db().set(dsPath(`quiz/${L.me.uid}/${key}`), rec);
}

export async function saveStageWinner(stageId, pick) {
  const L = league();
  const st = L.stages[stageId];
  if (!st) throw new Error('Étape introuvable.');
  const first = L.stageList.find(x => x.id === stageId)?.first;
  if (!first || first <= now()) throw new Error('L\'étape a commencé : le choix est verrouillé.');
  if (L.stageWinner?.next?.locked) throw new Error('Une étape est en cours : le choix des stage winners rouvre à la fin de l\'étape.');
  const mine = new Set(L.me?.roster.map(x => x.id));
  for (const g of ['M', 'F']) if (pick[g] && (!mine.has(pick[g]) || L.athletes[pick[g]]?.gender !== g)) throw new Error('Choisissez un biathlète de votre équipe.');
  if (!pick.M && !pick.F) throw new Error('Choisissez au moins un biathlète.');
  await db().set(dsPath(`predictions/${SW_PREFIX + stageId}/${state.user.uid}`), { M: pick.M || '', F: pick.F || '', updatedAt: now() });
}

// Minuit (heure de Paris) qui suit l'instant t
function nextParisMidnight(t) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
  let m = Date.parse(`${day}T00:00:00Z`) + 86400e3;
  // Décalage Paris (1 ou 2 h) : on recule jusqu'à tomber sur 0 h à Paris
  for (const off of [1, 2]) { const c = m - off * 3600e3; if (new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(c)) === '00') return c; }
  return m - 3600e3;
}

export async function saveWorldsMedals(list) {
  const w = league().worlds;
  if (!w || !w.open) throw new Error(w?.locked ? 'Le pronostic des médailles est verrouillé.' : 'Le pronostic des médailles n\'est pas encore ouvert.');
  const N = (list || []).map(x => String(x || '').trim()).filter(Boolean);
  if (N.length !== 3 || new Set(N).size !== 3) throw new Error('Choisissez 3 nations différentes.');
  await db().set(dsPath(`predictions/${WORLDS_ID}/${state.user.uid}`), { N, updatedAt: now() });
}

export async function savePrediction(raceId, pred) {
  if (raceId === GLOBES_ID) {
    const g = league().globes;
    if (!g) throw new Error('Le calendrier ne permet pas encore ce pronostic.');
    if (now() >= g.lock) throw new Error('Les pronostics des globes sont verrouillés.');
    const prev = g.preds[state.user.uid];
    if (['M', 'F'].some(gd => new Set((pred?.[gd] || []).filter(Boolean)).size < 10)) throw new Error('Choisissez 10 hommes et 10 femmes différents.');
    // Définitif ; un ancien pronostic (top 3) peut seulement être complété jusqu'au top 10, sans changer les 3 premiers
    if (prev && ['M', 'F'].every(gd => (prev[gd] || []).filter(Boolean).length >= 10)) throw new Error('Votre pronostic des globes est définitif pour la saison.');
    if (prev && ['M', 'F'].some(gd => (prev[gd] || []).some((id, i) => id && pred[gd]?.[i] !== id))) throw new Error('Vos premiers choix sont définitifs.');
    return writePrediction(raceId, { ...pred, updatedAt: now() });
  }
  if (raceId === YEAR_ID) {
    const y = league().yearEnd;
    if (!y || !y.ready) throw new Error('Les pronos de fin d\'année ne sont pas encore ouverts.');
    if (now() < y.opens) throw new Error('Les pronos de fin d\'année ne sont pas encore ouverts.');
    if (pred.player === state.user.uid) throw new Error('Choisis un autre joueur que toi.');
  }
  const r = league().races[raceId];
  if (!r) throw new Error('Course introuvable.');
  if (r.start <= now()) throw new Error('Les pronostics sont verrouillés : la course a commencé.');
  return writePrediction(raceId, { ...pred, updatedAt: now() });
}

/* -------- Administration */

export const admin = {
  setActiveDataset: ds => db().set('config/activeDataset', ds),
  setInviteCode: code => db().set('private/inviteCode', code),
  setAdmin: (uid, on) => db().set(`admins/${uid}`, on ? true : null),
  updateMember: (uid, patch) => db().update(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`members/${uid}/${k}`, v]))),
  removeMember: uid => db().remove(`members/${uid}`),
  // Remise à zéro d'un joueur : équipe et transferts, pronostics des courses déjà parties, choix
  // du biathlète de l'étape, tirs du jour et points enregistrés. Gage, globes et profil sont conservés.
  async resetPlayer(uid) {
    const t = now(), d = state.data, u = {};
    u[dsPath(`teams/${uid}`)] = null;
    u[dsPath(`minigame/${uid}`)] = null;
    u[dsPath(`quiz/${uid}`)] = null;
    entries(d.races || {}).forEach(([id, r]) => { if (id !== GLOBES_ID && r.start && r.start <= t) u[dsPath(`predictions/${id}/${uid}`)] = null; });
    entries(d.stages || {}).forEach(([id]) => { u[dsPath(`predictions/${SW_PREFIX + id}/${uid}`)] = null; });
    entries(d.scores || {}).forEach(([id, sc]) => { if (sc?.users?.[uid]) u[dsPath(`scores/${id}/users/${uid}`)] = null; });
    await db().update(u);
  },
  saveLoginPhoto: p => db().set('public/loginPhoto', p),
  saveStagePhoto: (key, p) => db().set(dsPath(`stagePhotos/${key}`), p),
  saveSettings: s => db().update(Object.fromEntries(Object.entries(s).map(([k, v]) => [dsPath(`settings/${k}`), v]))),
  saveScoring: s => db().set(dsPath('scoring'), s),
  saveRewards: r => db().set(dsPath('rewards'), r),

  async saveAthlete(id, a) {
    const L = league();
    const prev = id ? L.athletes[id] : null;
    const key = id || db().newKey(dsPath('athletes'));
    const updates = {};
    const fields = { name: a.name, gender: a.gender, nation: a.nation, photoUrl: a.photoUrl || '', active: a.active !== false };
    Object.entries(fields).forEach(([k, v]) => { updates[dsPath(`athletes/${key}/${k}`)] = v; });
    // Le prix n'est écrit que s'il change : sinon la valeur calculée automatiquement (IBU) continue d'évoluer.
    if (!prev || Number(prev.price) !== Number(a.price)) {
      updates[dsPath(`athletes/${key}/price`)] = Number(a.price);
      updates[dsPath(`athletes/${key}/history/${now()}`)] = Number(a.price);
    }
    await db().update(updates);
    return key;
  },
  async setPrices(map) {
    const t = now(), updates = {};
    Object.entries(map).forEach(([id, price]) => { updates[dsPath(`athletes/${id}/price`)] = price; updates[dsPath(`athletes/${id}/history/${t}`)] = price; });
    if (Object.keys(updates).length) await db().update(updates);
  },
  deleteAthlete: id => db().remove(dsPath(`athletes/${id}`)),

  async saveStage(id, s) { const key = id || db().newKey(dsPath('stages')); await db().set(dsPath(`stages/${key}`), s); return key; },
  async deleteStage(id) {
    const L = league();
    if (L.raceList.some(r => r.stageId === id)) throw new Error('Supprimez ou déplacez d\'abord les courses de cette étape.');
    await db().remove(dsPath(`stages/${id}`));
  },
  async saveRace(id, r) { const key = id || db().newKey(dsPath('races')); await db().set(dsPath(`races/${key}`), r); return key; },
  async deleteRace(id) {
    await db().update({ [dsPath(`races/${id}`)]: null, [dsPath(`results/${id}`)]: null, [dsPath(`scores/${id}`)]: null, [dsPath(`predictions/${id}`)]: null });
  },
  async saveResult(raceId, result) {
    await db().update({
      [dsPath(`results/${raceId}`)]: { ...result, updatedAt: now(), source: result.source || 'manual' },
      [dsPath(`races/${raceId}/status`)]: 'finished',
    });
  },
  async deleteResult(raceId) {
    await db().update({ [dsPath(`results/${raceId}`)]: null, [dsPath(`scores/${raceId}`)]: null, [dsPath(`races/${raceId}/status`)]: 'scheduled' });
  },
  // Valide les résultats d'une course : calcule et distribue points Fantasy et gains de pronostics.
  async validateRace(raceId, { adjustPrices = false } = {}) {
    const L = league();
    const race = L.races[raceId];
    const result = L.results[raceId];
    if (!race) throw new Error('Course introuvable.');
    if (!values(result?.rows).length) throw new Error('Aucun résultat saisi pour cette course.');
    const preds = state.predictions[raceId] || {};
    // Course d'été (ski-roues) : pronostics seulement, ni équipe ni valeur marchande
    if (L.stages[race.stageId]?.summer) {
      const sc = { ...computeRaceScores({ race, result, athletes: L.athletes, teams: {}, predictions: preds, scoring: L.scoring, rewards: L.rewards, participantIds: L.participants.map(p => p.uid), now: now() }), summer: true };
      await db().update({ [dsPath(`scores/${raceId}`)]: sc, [dsPath(`races/${raceId}/status`)]: 'finished' });
      return sc;
    }
    const sc = computeRaceScores({ coupExcluded: coupExcludedAt(race, L.athletes, seasonPointsBefore(race, L.races, L.scores)), race, result, athletes: L.athletes, teams: L.teams, predictions: preds, scoring: L.scoring, rewards: L.rewards, participantIds: L.participants.map(p => p.uid), now: now(), boost: raceBoost(L.stages[race.stageId], L.settings), stageWinners: L.predictions[SW_PREFIX + race.stageId], fullTeam: { M: L.settings.maxMen, F: L.settings.maxWomen } });
    const prevAdjusted = (state.data.scores || {})[raceId]?.priceAdjusted;
    const updates = {};
    if (adjustPrices && !prevAdjusted) {
      const pts = Object.entries(sc.athletes);
      const avg = pts.reduce((s, [, v]) => s + v.total, 0) / (pts.length || 1);
      const t = now();
      pts.forEach(([id, v]) => {
        const a = L.athletes[id]; if (!a) return;
        const { price: np, bonus } = priceStep(Number(a.price), a.formBonus, v.total, avg, L.settings, race, v.rank);
        if (np !== Number(a.price)) { updates[dsPath(`athletes/${id}/price`)] = np; updates[dsPath(`athletes/${id}/history/${t}`)] = np; }
        if (bonus !== (Number(a.formBonus) || 0)) updates[dsPath(`athletes/${id}/formBonus`)] = bonus || null;
      });
      sc.priceAdjusted = true;
    } else if (prevAdjusted) sc.priceAdjusted = true;
    updates[dsPath(`scores/${raceId}`)] = sc;
    updates[dsPath(`races/${raceId}/status`)] = 'finished';
    await db().update(updates);
    return sc;
  },
  unvalidateRace: raceId => db().remove(dsPath(`scores/${raceId}`)),
  // Fige le bonus de budget d'été (classement d'été actuel) : ajouté au budget de chaque joueur pour l'hiver suivant
  async freezeSummerBonus(clear = false) {
    const L = league();
    await db().set(dsPath('settings/summerBonus'), clear ? null : L.summer.bonusPreview);
  },
  async recomputeAll() {
    const L = league();
    let n = 0;
    const stored = state.data.scores || {};
    for (const r of L.raceList) if (values(L.results[r.id]?.rows).length && stored[r.id]) { await admin.validateRace(r.id); n++; }
    return n;
  },
  savePeriod: (id, p) => db().set(dsPath(`mercatoPeriods/${id || db().newKey(dsPath('mercatoPeriods'))}`), p),
  deletePeriod: id => db().remove(dsPath(`mercatoPeriods/${id}`)),
  saveNews: (id, n) => db().set(dsPath(`news/${id || db().newKey(dsPath('news'))}`), n),
  deleteNews: id => db().remove(dsPath(`news/${id}`)),
  removeTransaction: (uid, txId) => db().remove(dsPath(`teams/${uid}/transactions/${txId}`)),

  /* ---- Saisons : clôture (archive) puis ouverture de la suivante ---- */
  // Clôture : copie complète du jeu de données (sans les photos de stades, conservées) dans archives/{ds}/{saison}/data,
  // lisible par l'administrateur seul, et un résumé léger lisible par les joueurs (palmarès). Peut être refaite.
  async archiveSeason(titles = []) {
    const L = league(), ds = state.ds, season = L.settings.season, id = seasonShort(season);
    const d = await db().get(`datasets/${ds}`) || {};
    delete d.stagePhotos;
    const members = Object.fromEntries(entries(state.members).map(([uid, m]) => [uid, { name: m.name || '', gage: m.gage || null }]));
    const top3 = g => (L.wcStandings?.[g] || []).slice(0, 3).map(aid => L.athletes[aid]?.name || aid);
    const summary = {
      season, closedAt: now(), races: L.validatedRaces.length, gage: L.gage.final || '', titles,
      wc: { M: top3('M'), F: top3('F') },
      ranking: L.byGeneral.map(p => ({ uid: p.uid, name: p.name, isBot: !!p.isBot, rank: p.rank_general, general: p.general, fantasy: p.fantasy, pred: round1(p.predMoney || 0), globes: round1(p.globes?.pts || 0), badges: Object.keys(p.badges || {}).length })),
    };
    await db().update({
      [`archives/${ds}/${id}`]: { summary, data: d, members },
      [dsPath(`settings/pastSeasons/${id}`)]: { season, closedAt: summary.closedAt },
    });
    return summary;
  },
  // Ouverture : barèmes, réglages, photos, bots et discussion gardés ; calendrier, biathlètes, résultats, équipes,
  // pronostics, tirs du jour, réactions et actualités remis à zéro. Les joueurs gardent leur compte et proposent un nouveau gage.
  async openNextSeason() {
    const L = league(), ds = state.ds, id = seasonShort(L.settings.season);
    if (!state.data.settings?.pastSeasons?.[id]) throw new Error('Clôture d\'abord la saison en cours (archive).');
    const archived = await db().get(`archives/${ds}/${id}/summary/closedAt`);
    if (!archived) throw new Error('Archive introuvable : clôture à nouveau la saison.');
    const next = nextSeason(L.settings.season), u = {};
    for (const k of SEASON_KEYS) u[dsPath(k)] = null;
    Object.assign(u, {
      [dsPath('settings/season')]: next, [dsPath('settings/gageFinal')]: '', [dsPath('settings/summerBonus')]: null,
      [dsPath('settings/pointsAdjust')]: null, [dsPath('settings/mercatoForceOpen')]: null, [dsPath('meta/globesLive')]: null,
    });
    if (ds === 'official') for (const uid of Object.keys(state.members)) u[`members/${uid}/gage`] = null;
    await db().update(u);
    return next;
  },
  loadArchiveSummary: (ds, id) => db().get(`archives/${ds}/${id}/summary`),
  async seedDemo() { await db().set('datasets/demo', buildDemoDataset(now())); },
  purgeDataset: ds => db().remove(`datasets/${ds}`),
  async exportDataset() {
    const data = state.isAdmin ? await db().get(`datasets/${state.ds}`) : state.data;
    return { exportedAt: new Date().toISOString(), dataset: state.ds, data: data || {} };
  },
  async importDataset(json, targetDs) {
    const data = json?.data || json;
    if (!data || typeof data !== 'object') throw new Error('Fichier JSON invalide.');
    const allowed = [...PUBLIC_KEYS, 'predictions', 'quiz'];
    const clean = Object.fromEntries(Object.entries(data).filter(([k]) => allowed.includes(k)));
    if (targetDs === 'official') { delete clean.bots; if (clean.meta?.kind === 'demo') throw new Error('Ce fichier contient des données de démonstration : import refusé dans l\'espace officiel.'); }
    await db().set(`datasets/${targetDs}`, clean);
  },
};
