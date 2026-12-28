// Notifications push : décide QUI reçoit QUOI, à partir de l'état de la ligue (league() de l'application).
// Fonction pure (aucun accès réseau) : testable avec des données fictives (voir test-plan.mjs).
//
// memo (enregistré dans Firebase, private/push) évite les doublons :
//   sent/{clé}      -> date d'envoi (une notification n'est jamais envoyée deux fois)
//   ranks/{uid}     -> { r: rang, g: points } au dernier passage (pour « quelqu'un te double »)
//   chatAt          -> date du dernier message de la Discussion déjà notifié
//   mercato         -> { open } état du mercato au dernier passage
//   testDone/{uid}  -> dernière demande de notification test traitée

import { FORMATS, GENDERS } from '../../js/core/defaults.js';
import { PUSH_TYPES, DEFAULT_PREFS } from '../../js/core/push-types.js';
import { eventAnnounced } from '../../js/core/utils.js';
import { forfaitsFor } from '../../js/core/league-extras.js';

const H = 3600e3, D = 24 * H;
const TZ = 'Europe/Paris';
const parisHour = t => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(t))) % 24;
const hhmm = t => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(':', ' h ');
const dayFr = t => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(t));
const parisDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const num = n => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
const ord = n => (n === 1 ? '1er' : `${n}e`);
const short = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// Heures calmes : rien entre 22 h et 8 h (heure de Paris), sauf les rappels qui ne peuvent pas attendre
export const isQuiet = t => { const h = parisHour(t); return h >= 22 || h < 8; };

export function raceName(r) {
  const f = FORMATS[r.format]?.label || r.label || 'Course';
  const g = r.gender === 'M' ? 'hommes' : r.gender === 'F' ? 'femmes' : r.gender === 'X' ? '' : (GENDERS[r.gender] || '').toLowerCase();
  return `${f}${g ? ' ' + g : ''}`;
}
const place = st => st?.location || String(st?.name || '').replace(/^.*?World Cup( Biathlon)?\s*/i, '') || 'la prochaine étape';
const when = (t, now) => (parisDay(t) === parisDay(now) ? `aujourd'hui à ${hhmm(t)}` : parisDay(t) === parisDay(now + D) ? `demain à ${hhmm(t)}` : `${dayFr(t)} à ${hhmm(t)}`);
export const safeKey = s => String(s).replace(/[.#$/[\]]/g, '_');

/**
 * @param L       résultat de league() (calculé sans utilisateur connecté)
 * @param data    données brutes du jeu de données actif (minigame, chat…)
 * @param members members/{uid} (pseudo, disabled)
 * @param push    push/{uid} : { prefs, tokens, test }
 * @param memo    private/push
 * @param now     date courante (ms)
 * @returns { msgs: [{ uid, type, key, title, body, url, tag, ttl }], memo: mises à jour de private/push (chemins relatifs) }
 */
export function planNotifications({ L, data = {}, members = {}, push = {}, memo = {}, nudges = {}, now }) {
  const msgs = [], upd = {};
  const sent = memo.sent || {};
  const quiet = isQuiet(now);
  const S = L.settings || {};
  const byUid = Object.fromEntries((L.participants || []).map(p => [p.uid, p]));
  // Destinataires : joueurs actifs ayant au moins un appareil abonné
  const recipients = Object.entries(push || {})
    .filter(([uid, p]) => members[uid] && !members[uid].disabled && p && Object.values(p.tokens || {}).some(x => x?.token))
    .map(([uid, p]) => ({ uid, prefs: { ...DEFAULT_PREFS, ...(p.prefs || {}) }, p }));
  const add = (r, type, key, title, body, url, extra = {}) => {
    const k = safeKey(`${key}_${r.uid}`);
    if (sent[k] || upd['sent/' + k]) return;
    if (type !== 'test' && type !== 'nudge' && r.prefs[type] === false) return;
    upd['sent/' + k] = now;
    msgs.push({ uid: r.uid, type, key: k, title, body, url, tag: extra.tag || type, ttl: extra.ttl || 6 * H });
  };

  // Notification test demandée depuis Mon profil (envoyée immédiatement, même la nuit)
  for (const r of recipients) {
    const t = Number(r.p.test) || 0;
    if (t && t > (Number(memo.testDone?.[r.uid]) || 0) && now - t < 30 * 60e3) {
      upd['testDone/' + r.uid] = t;
      add(r, 'test', `test_${t}`, '🔔 Notification test', 'Tout fonctionne ! Tu recevras ici les alertes du Petit Globe.', '#/accueil', { ttl: H });
    } else if (t && t > (Number(memo.testDone?.[r.uid]) || 0)) upd['testDone/' + r.uid] = t;
  }

  // Relance envoyée par l'administrateur depuis Administration › Activité (hors heures calmes, valable 24 h)
  for (const r of recipients) {
    const n = nudges?.[r.uid], t = Number(n?.at) || 0;
    if (!t || t <= (Number(memo.nudgeDone?.[r.uid]) || 0)) continue;
    if (now - t > 24 * H) { upd['nudgeDone/' + r.uid] = t; continue; }
    if (quiet) continue;
    upd['nudgeDone/' + r.uid] = t;
    add(r, 'nudge', `nudge_${t}`, '🎯 Le Petit Globe t\'attend', short(n.text || 'Reviens faire ton prono et ton tir du jour !'), '#/accueil', { ttl: 12 * H });
  }

  // 1. Prono à faire : 2 h avant le départ (toujours, même pendant les heures calmes)
  for (const race of L.upcoming || []) {
    const dt = race.start - now;
    if (dt <= 0 || dt > 2 * H) continue;
    for (const r of recipients) {
      if (!byUid[r.uid] || L.predictions?.[race.id]?.[r.uid]) continue;
      add(r, 'prono', `prono_${race.id}`, `⏱ Prono à faire : ${raceName(race)}`,
        `Départ à ${hhmm(race.start)}, dans ${dt > 90 * 60e3 ? '2 h' : dt > 45 * 60e3 ? '1 h' : Math.max(1, Math.round(dt / 60e3)) + ' min'}. Ton podium n'est pas encore rempli.`,
        `#/pronostics/${encodeURIComponent(race.id)}`, { ttl: Math.max(60, Math.round(dt / 1000)) * 1000 });
    }
  }

  // 1 bis. Forfait : un biathlète de l'équipe absent de la liste de départ publiée (dès sa publication, hors heures calmes)
  if (!quiet) {
    for (const r of recipients) {
      const p = byUid[r.uid]; if (!p) continue;
      for (const f of forfaitsFor(p, L.upcoming, L.startLists, now)) {
        const names = f.missing.map(x => x.name);
        add(r, 'forfait', `forfait_${f.race.id}`, `🚑 Forfait : ${raceName(f.race)}`,
          `${names.join(', ')} ${names.length > 1 ? 'ne sont pas' : 'n\'est pas'} sur la liste de départ (${when(f.race.start, now)}).`, '#/equipe');
      }
    }
  }

  // 2 et 3. La veille de l'étape (24 h avant la 1re course) : stage winners et équipe incomplète
  const ns = L.nextStage;
  if (ns?.first && ns.first - now > 0 && ns.first - now <= 24 * H && !quiet) {
    const coef = num(L.scoring?.stageWinnerCoef || 2);
    for (const r of recipients) {
      const p = byUid[r.uid]; if (!p) continue;
      const pick = L.predictions?.['sw-' + ns.id]?.[r.uid];
      if (p.roster?.length && !(pick?.M && pick?.F)) {
        add(r, 'stageWinners', `sw_${ns.id}`, 'Stage winners à choisir ⭐',
          `${place(ns)} commence ${when(ns.first, now)}. Choisis ton homme et ta femme, leurs points comptent ×${coef}.`, '#/equipe');
      }
      const mM = Math.max(0, (Number(S.maxMen) || 0) - (p.men || 0)), mF = Math.max(0, (Number(S.maxWomen) || 0) - (p.women || 0));
      if (mM + mF > 0 && (p.roster?.length || p.firstTeamAt !== null)) {
        const what = [mM ? `${mM} homme${mM > 1 ? 's' : ''}` : '', mF ? `${mF} femme${mF > 1 ? 's' : ''}` : ''].filter(Boolean).join(' et ');
        add(r, 'team', `team_${ns.id}`, 'Équipe incomplète',
          `Il te manque ${what} pour ${place(ns)}. Une équipe incomplète ne marque aucun point Fantasy.`, '#/mercato');
      }
    }
  }

  // 4. Résultats d'une course : tes points dès que la course est publiée (officielle, ou 6 h après le départ)
  if (!quiet) {
    for (const race of L.validatedRaces || []) {
      if (!race.start || now - race.start > 36 * H) continue;
      if (race.provisional && now - race.start < 6 * H) continue;
      const users = L.scores?.[race.id]?.users || {};
      const ranked = Object.entries(users).map(([uid, u]) => ({ uid, f: Number(u?.fantasy) || 0 })).sort((a, b) => b.f - a.f);
      for (const r of recipients) {
        const u = users[r.uid]; if (!u) continue;
        const rank = 1 + ranked.filter(x => x.f > (Number(u.fantasy) || 0)).length;
        const best = Object.entries(u.owned || {}).sort((a, b) => b[1] - a[1])[0];
        const bestName = best ? (L.athletes?.[best[0]]?.name || '').split(' ').slice(-1)[0] || L.athletes?.[best[0]]?.name : null;
        let body = `Tu marques ${num(u.fantasy)} pts (${ord(rank)} de la ligue sur la course).`;
        if (best && best[1] > 0 && bestName) body += ` Ton meilleur atout : ${bestName} (+${num(best[1])}).`;
        if (u.predMoney > 0) body += ` Prono : +${num(u.predMoney)} M.`;
        add(r, 'results', `res_${race.id}`, `🏁 Résultats : ${raceName(race)}`, body, `#/resultats/${encodeURIComponent(race.id)}`, { tag: 'res-' + race.id });
      }
    }
  }

  // 5. Tir du jour : le matin à partir de 8 h, s'il n'est pas encore joué (option : seulement les tirs spéciaux)
  const mg = L.minigame;
  const seasonFirst = (L.stageList || []).find(s => s.first)?.first;
  const seasonLast = [...(L.stageList || [])].reverse().find(s => s.last)?.last;
  if (mg?.day && !quiet && parisHour(now) < 12 && seasonFirst && now >= seasonFirst - 2 * D && (!seasonLast || now <= seasonLast + D)) {
    for (const r of recipients) {
      if (!byUid[r.uid] || data.minigame?.[r.uid]?.[mg.day]) continue;
      if (r.prefs.tirMode === 'special' && !mg.special) continue;
      const title = mg.special ? `🎯 Tir spécial : ${mg.special}` : '🎯 Tir du jour';
      const body = mg.special ? `Cibles plus petites mais points doublés : un 5/5 rapporte ${num(mg.pts)} pts.` : `Le tir du jour est ouvert. Chaque cible touchée rapporte, un 5/5 vaut ${num(mg.pts)} pts.`;
      add(r, 'tir', `tir_${mg.day}`, title, body, '#/accueil');
    }
  }

  // 6. Bilan de l'étape : rang sur l'étape et progression au classement général (dans les 3 jours)
  const ls = L.lastStage;
  if (ls && !quiet && now - (ls.stage.last || 0) < 3 * D) {
    const base = (L.participants || []).map(p => { const s = ls.ranking.find(x => x.uid === p.uid); return { uid: p.uid, v: (p.general || 0) - (s?.pts || 0) }; }).sort((a, b) => b.v - a.v);
    const before = {}; base.forEach((x, i) => { before[x.uid] = i > 0 && base[i - 1].v === x.v ? before[base[i - 1].uid] : i + 1; });
    for (const r of recipients) {
      const p = byUid[r.uid]; const i = ls.ranking.findIndex(x => x.uid === r.uid);
      if (!p || i < 0) continue;
      const me = ls.ranking[i];
      const sr = 1 + ls.ranking.filter(x => x.pts > me.pts).length;
      const d = (before[r.uid] || p.rank_general) - p.rank_general;
      const move = d > 0 ? `+${d} place${d > 1 ? 's' : ''}` : d < 0 ? `${d} place${d < -1 ? 's' : ''}` : 'même place';
      add(r, 'recap', `bilan_${ls.stage.id}`, `📊 Bilan : ${place(ls.stage)}`,
        `Tu finis ${ord(sr)} de l'étape avec ${num(me.pts)} pts. Au général : ${ord(p.rank_general)} (${move}).`, '#/classement');
    }
  }

  // 7. Quelqu'un te double au classement général (comparaison avec le passage précédent)
  if (!quiet) {
    const snap = memo.ranks || null;
    const cur = Object.fromEntries((L.participants || []).map(p => [p.uid, { r: p.rank_general, g: Math.round((p.general || 0) * 10) / 10 }]));
    if (snap) {
      for (const r of recipients) {
        const was = snap[r.uid], p = byUid[r.uid];
        if (!was || !p || cur[r.uid].r <= was.r) continue;
        const passers = (L.participants || []).filter(q => q.uid !== r.uid && snap[q.uid] && snap[q.uid].r > was.r && q.rank_general < p.rank_general).sort((a, b) => a.general - b.general);
        if (!passers.length) continue;
        const names = passers.map(q => q.name);
        const who = names.length === 1 ? `${names[0]} passe` : names.length === 2 ? `${names[0]} et ${names[1]} passent` : `${names.length} joueurs passent`;
        const gap = passers[0].general - p.general;
        add(r, 'overtaken', `dbl_${now}`, 'Tu t\'es fait doubler 😬',
          `${who} devant toi au classement de la ligue. Tu es ${ord(p.rank_general)}${gap > 0 ? `, à ${num(gap)} pts` : ''}.`, '#/classement', { tag: 'overtaken' });
      }
    }
    if (JSON.stringify(cur) !== JSON.stringify(snap)) upd.ranks = cur;
  }

  // 8. Discussion : nouveaux messages (groupés, envoyés 15 s après le dernier message)
  {
    const list = Object.entries(data.chat || {}).filter(([, m]) => m?.at && m.text).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.at - b.at);
    const lastAt = list.length ? list[list.length - 1].at : 0;
    if (memo.chatAt === undefined || memo.chatAt === null) { upd.chatAt = lastAt; }
    else if (lastAt > memo.chatAt && !quiet && now - lastAt >= 15e3) {
      const fresh = list.filter(m => m.at > memo.chatAt);
      const nameOf = uid => byUid[uid]?.name || members[uid]?.name || 'Un joueur';
      for (const r of recipients) {
        const mine = fresh.filter(m => m.uid !== r.uid);
        if (!mine.length) continue;
        const last = mine[mine.length - 1];
        const title = mine.length === 1 ? `💬 Discussion · ${nameOf(last.uid)}` : `💬 Discussion · ${mine.length} nouveaux messages`;
        const body = mine.length === 1 ? short(last.text) : `${nameOf(last.uid)} : ${short(last.text, 110)}`;
        add(r, 'chat', `chat_${last.id}`, title, body, '#/discussion', { tag: 'chat' });
      }
      upd.chatAt = lastAt;
    } else if (lastAt < memo.chatAt) upd.chatAt = lastAt;   // message supprimé
  }

  // 9. Événements spéciaux (étape à domicile, Mondiaux, finale) : dès l'annonce, c.-à-d. le lundi de la semaine
  //    de l'étape et jamais avant la fin de l'étape précédente (même règle que l'application, voir utils.js)
  if (!quiet) {
    for (const st of L.stageList || []) {
      if (!st.first || !(st.home || st.championship || st.finale)) continue;
      const dt = st.first - now;
      if (dt <= 0 || !eventAnnounced(st, now, L.stageList)) continue;
      const days = Math.round(dt / D);
      const soon = days >= 2 ? `Dans ${days} jours` : days === 1 ? 'Demain' : 'Aujourd\'hui';
      let title, body;
      if (st.championship) { title = `${soon} : les Mondiaux 🥇`; body = `${place(st)} : points Fantasy ×${num(S.championshipCoef)} et pronos ×${num(S.championshipPredCoef)}. Prépare ton équipe !`; }
      else if (st.home) { title = `${soon} : ${place(st)} 🇫🇷`; body = `Étape à domicile : les biathlètes français rapportent ×${num(S.homeStageCoef)} à leurs propriétaires. Prépare ton équipe !`; }
      else { title = `${soon} : la finale à ${place(st)} 🏆`; body = `Pronos ×${num(S.finalePredCoef)} et révélation des globes en direct. Dernière ligne droite !`; }
      for (const r of recipients) add(r, 'events', `evt_${st.id}`, title, body, '#/calendrier');
    }
  }

  // 10. Mercato : ouverture, puis 3 h avant la fermeture
  {
    const m = L.mercato || {};
    const was = memo.mercato?.open;
    if (was === undefined || was === null) upd.mercato = { open: !!m.open };
    else if (!!m.open !== !!was && !quiet) {
      upd.mercato = { open: !!m.open };
      if (m.open && !(m.until && m.until - now <= 3 * H)) {   // fermeture proche : seul le rappel de fermeture part
        const until = m.until ? ` jusqu'à ${dayFr(m.until)}, ${hhmm(m.until)}` : '';
        const lim = !m.unlimited && Number(S.maxTransfers) ? ` (${S.maxTransfers} transferts)` : ' (transferts illimités)';
        for (const r of recipients) if (byUid[r.uid]) add(r, 'mercato', `mopen_${m.since || parisDay(now)}`, '⇄ Mercato ouvert', `Tu peux modifier ton équipe${until}${lim}.`, '#/mercato', { tag: 'mercato' });
      }
    }
    if (m.open && m.until) {
      const dt = m.until - now;
      if (dt > 0 && dt <= 3 * H && (!quiet || dt <= H)) {
        for (const r of recipients) {
          const p = byUid[r.uid]; if (!p) continue;
          const limit = Number(S.maxTransfers) || 0;
          // Même règle que l'app : biathlètes de l'équipe d'avant le mercato qui ne sont plus dans l'équipe
          const base = new Set(); for (const x of p.transactions || []) { if ((x.at || 0) >= (m.since || 0)) break; if (x.type === 'buy') base.add(x.athleteId); else if (x.type === 'sell') base.delete(x.athleteId); }
          const cur = new Set((p.roster || []).map(x => x.id));
          const used = [...base].filter(id => !cur.has(id)).length;
          const left = !m.unlimited && limit ? ` (${Math.max(0, limit - used)} sur ${limit} restants)` : '';
          add(r, 'mercato', `mclose_${m.until}`, `⇄ Mercato : fermeture à ${hhmm(m.until)}`, `Dernière chance pour tes transferts avant ${place(L.nextStage)}${left}.`, '#/mercato', { tag: 'mercato' });
        }
      }
    }
  }

  // Tout premier passage : rien n'est envoyé (pas de rafale de notifications anciennes), tout est marqué comme traité
  if (!memo.ready) { upd.ready = now; return { msgs: msgs.filter(m => m.type === 'test'), memo: upd }; }

  // Ménage : on oublie les envois de plus de 15 jours
  for (const [k, t] of Object.entries(sent)) if (now - t > 15 * D) upd['sent/' + k] = null;
  return { msgs, memo: upd };
}

export { PUSH_TYPES };
