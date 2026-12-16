// Robot des notifications push (lancé par .github/workflows/push.yml, environ 5 h 40 par passage).
// Il suit la ligue en temps réel dans Firebase (compte de service, secret GitHub FIREBASE_SERVICE_ACCOUNT),
// calcule les classements avec le code de l'application (league()) et envoie les notifications
// avec Firebase Cloud Messaging. Les journaux GitHub sont publics : on n'y écrit aucun pseudo ni message.
//
// Usage : node scripts/push/robot.mjs            (envoi réel)
//         node scripts/push/robot.mjs --dry      (calcule sans envoyer ni rien enregistrer)

import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getMessaging } from 'firebase-admin/messaging';
import { firebaseConfig } from '../../js/config/firebase-config.js';
import * as store from '../../js/core/store.js';
import { planNotifications } from './plan.mjs';
import { SEASON, seasonShort } from '../../js/core/defaults.js';

const DRY = process.argv.includes('--dry');
const MINUTES = Number(process.env.PUSH_MINUTES) || 340;
const END = Date.now() + MINUTES * 60e3;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) { log('Secret FIREBASE_SERVICE_ACCOUNT absent : aucune notification envoyée (voir README, « Notifications »).'); process.exit(0); }
let sa;
try { sa = JSON.parse(raw); } catch { log('Secret FIREBASE_SERVICE_ACCOUNT illisible : il doit contenir tout le fichier .json du compte de service.'); process.exit(1); }

initializeApp({ credential: cert(sa), databaseURL: firebaseConfig.databaseURL });
const db = getDatabase();
const messaging = getMessaging();

// Données suivies en temps réel
const live = { config: undefined, members: undefined, admins: undefined, push: undefined, nudges: {}, data: undefined, ds: null };
let memo = null;
let busy = false, timer = null;   // déclarés avant les écoutes Firebase, qui peuvent appeler soon() tout de suite
let ibu = null;
const follow = (key, path) => db.ref(path).on('value', s => { live[key] = s.val() || {}; if (key === 'push' || key === 'data' || key === 'nudges') soon(); }, e => log('Lecture impossible', path, e.message));
follow('config', 'config');
follow('members', 'members');
follow('admins', 'admins');
follow('push', 'push');
follow('nudges', 'private/nudges');   // relances envoyées par l'administrateur
let dsRef = null;
db.ref('config/activeDataset').on('value', s => {
  const ds = s.val() === 'demo' ? 'demo' : 'official';
  if (ds === live.ds) return;
  if (dsRef) dsRef.off();
  live.ds = ds; live.data = undefined;
  dsRef = db.ref(`datasets/${ds}`);
  dsRef.on('value', x => { live.data = x.val() || {}; soon(); }, e => log('Lecture impossible du jeu de données', e.message));
  log('Jeu de données actif :', ds);
});
memo = (await db.ref('private/push').get()).val() || {};

// Résultats IBU : fichier publié par le robot de synchronisation (copie la plus fraîche sur GitHub).
// Si la ligue est sur une autre saison que le robot (changement de saison), on lit l'archive de sa saison.
async function readFeed(file) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo) {
    try {
      const r = await fetch(`https://raw.githubusercontent.com/${repo}/main/data/ibu/${file}?t=${Date.now()}`);
      if (r.ok) { const doc = await r.json(); if (doc?.meta?.kind === 'official') return doc; }
    } catch { /* copie locale */ }
  }
  try { return JSON.parse(readFileSync(new URL(`../../data/ibu/${file}`, import.meta.url))); } catch { return null; }
}
async function loadFeed() {
  let doc = await readFeed('season.json');
  const want = live.data ? seasonShort(live.data.settings?.season || SEASON) : null;
  if (doc && want && doc.meta?.season && doc.meta.season !== want) doc = await readFeed(`archive/${want}.json`) || { meta: { kind: 'official', season: want, empty: true }, athletes: {}, stages: {}, races: {}, results: {}, standings: null, startLists: {} };
  if (doc) ibu = doc;
}
await loadFeed();
setInterval(loadFeed, 5 * 60e3);

const applyMemo = upd => { for (const [k, v] of Object.entries(upd)) { const parts = k.split('/'); let o = memo; while (parts.length > 1) { const p = parts.shift(); o = o[p] ||= {}; } if (v === null) delete o[parts[0]]; else o[parts[0]] = v; } };
const BAD_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

function soon() { clearTimeout(timer); timer = setTimeout(tick, 16e3); }   // Discussion, notification test : 16 s après le changement

async function tick() {
  if (busy) return soon();
  if ([live.config, live.members, live.admins, live.push, live.data].some(v => v === undefined)) return;
  busy = true;
  try {
    const now = Date.now();
    const s = store.state;
    s.ds = live.ds; s.data = live.data; s.predictions = live.data.predictions || {};
    s.members = live.members; s.admins = live.admins; s.config = live.config; s.ibu = ibu; s.user = null;
    store.invalidate();
    const L = store.league();
    const { msgs, memo: upd } = planNotifications({ L, data: live.data, members: live.members, push: live.push, memo, nudges: live.nudges, now });
    if (msgs.length) {
      const out = [];
      for (const m of msgs) for (const [tid, tk] of Object.entries(live.push[m.uid]?.tokens || {})) {
        if (!tk?.token) continue;
        out.push({ m, tid, msg: { token: tk.token, data: { title: m.title, body: m.body, url: m.url, tag: m.tag }, webpush: { headers: { TTL: String(Math.round(m.ttl / 1000)), Urgency: 'high' } } } });
      }
      const types = msgs.reduce((a, m) => ({ ...a, [m.type]: (a[m.type] || 0) + 1 }), {});
      if (DRY) log('[essai] à envoyer :', JSON.stringify(types), `· ${out.length} appareil(s)`);
      else {
        let ok = 0, ko = 0; const drop = {};
        for (let i = 0; i < out.length; i += 500) {
          const part = out.slice(i, i + 500);
          const res = await messaging.sendEach(part.map(x => x.msg));
          res.responses.forEach((r, j) => {
            if (r.success) ok++;
            else { ko++; if (BAD_TOKEN.has(r.error?.code)) drop[`push/${part[j].m.uid}/tokens/${part[j].tid}`] = null; else log('Échec', r.error?.code || r.error?.message); }
          });
        }
        if (Object.keys(drop).length) await db.ref().update(drop);
        log('Envoyé :', JSON.stringify(types), `· ${ok} réussi(s), ${ko} échec(s), ${Object.keys(drop).length} appareil(s) retiré(s)`);
      }
    }
    if (Object.keys(upd).length && !DRY) { await db.ref('private/push').update(upd); applyMemo(upd); }
    else if (DRY) applyMemo(upd);
  } catch (e) { log('Erreur', e?.message || e); }
  finally { busy = false; }
  if (Date.now() > END) { log('Fin du passage'); process.exit(0); }
}

log(DRY ? 'Robot des notifications (essai, aucun envoi)' : 'Robot des notifications démarré', `· ${MINUTES} min`);
setInterval(tick, 60e3);
setTimeout(tick, 20e3);
