// Simulation des notifications sur le jeu de données de démonstration (fictif) : aucune connexion, aucun envoi.
// Usage : node scripts/push/test-plan.mjs [jours=10]
import * as store from '../../js/core/store.js';
import { buildDemoDataset } from '../../js/core/demo-data.js';
import { planNotifications } from './plan.mjs';

const days = Number(process.argv[2]) || 10;
const t0 = Date.now();
const d = buildDemoDataset(t0);
// Les bots de la démo jouent le rôle de vrais joueurs abonnés aux notifications
const members = {}, push = {};
for (const [uid, b] of Object.entries(d.bots || {})) {
  members[uid] = { name: b.name };
  push[uid] = { tokens: { a: { token: 'x' } }, prefs: uid.endsWith('2') ? { chat: false, tirMode: 'special' } : {} };
}
d.bots = {};
d.minigame = {};
d.chat = {};
store.state.ds = 'demo';
store.state.members = members;
store.state.data = d;
store.state.predictions = d.predictions || {};
let memo = {};
const count = {}, samples = {};
const apply = (m, upd) => { for (const [k, v] of Object.entries(upd)) { const parts = k.split('/'); let o = m; while (parts.length > 1) { const p = parts.shift(); o = o[p] ||= {}; } if (v === null) delete o[parts[0]]; else o[parts[0]] = v; } };
const realNow = Date.now;
for (let t = t0 - 3 * 86400e3; t < t0 + days * 86400e3; t += 10 * 60e3) {
  Date.now = () => t;
  if (t === t0 + 86400e3) { d.chat = { c1: { uid: Object.keys(members)[0], text: 'Qui a pris Perrot pour le sprint ?', at: t - 60e3 }, c2: { uid: Object.keys(members)[1], text: 'Moi 😎', at: t - 30e3 } }; store.state.data = { ...d }; }
  if (t === t0 + 2 * 86400e3) push[Object.keys(members)[0]].test = t;
  store.invalidate();
  const L = store.league();
  const { msgs, memo: upd } = planNotifications({ L, data: store.state.data, members, push, memo, now: t });
  apply(memo, upd);
  for (const m of msgs) {
    count[m.type] = (count[m.type] || 0) + 1;
    (samples[m.type] ||= []).length < 2 && samples[m.type].push(`${new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })} → ${members[m.uid].name} | ${m.title} | ${m.body} | ${m.url}`);
  }
}
Date.now = realNow;
console.log('Envois par type :', count);
for (const [k, v] of Object.entries(samples)) console.log(`\n[${k}]\n  ` + v.join('\n  '));
