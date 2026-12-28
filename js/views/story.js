// Fenêtre de lancement en mode « story » : une information par page, barres de progression en haut,
// bouton « Suivant » ou balayage. Pages : 1 prochaine course · (événement spécial, la semaine avant) · (quiz de Noël, du 25/12 au 01/01) · (pronos de fin d'année, pendant la trêve) · 2 tir du jour · 3 à faire · (sortez les calculettes, toujours) · (globes pendant la finale) · 4 étape précédente.
// - Tir du jour : page absente une fois le tir du jour fait.
// - À faire : page absente s'il n'y a aucune alerte.
// - Étape précédente : affichée pendant 3 jours après la fin de l'étape (résumé de la semaine : vu une fois).
// Le « Réglage du tir » n'est pas proposé ici (menu Plus) : il reste loin du bouton du tir du jour (correctif iPhone).
import { esc, fmtPts, fmtDate, fmtHour, eventAnnounced, parisDayStart, parisMonday } from '../core/utils.js';
import { FORMATS, NATIONS, TIR_NOTE_UNTIL } from '../core/defaults.js';
import { normalizeRows } from '../core/scoring.js';
import { photoFrame, layerStyles } from '../core/photo-frame.js';
import { avatar, icon, raceTitle, stageTitle, countdownEl, picto, userAvatar, teamAlertBanner, flag, eventIcon } from '../ui.js';
import { globesLiveHtml } from './globes-live.js';
import { pageMercato } from './mercato-popup.js';
import { pageQuiz, quizHandlers } from './quiz.js';
import { pageYearEnd, yearEndHandlers } from './yearend.js';
import { windOfDay, weeklyCardHtml, dailyHandlers, nextPred, recordLine, specialLine } from './minigame.js';

/* ---------- « Vu une fois » : bilan de l'étape précédente et résumé de la semaine ---------- */
const seenKey = (L, kind) => `mpb-seen-${kind}-${L.me?.uid || 'x'}`;
const seenMem = {};
function seen(L, kind, id) {
  const k = seenKey(L, kind);
  try { const v = localStorage.getItem(k); if (v) seenMem[k] = v; } catch {}
  return seenMem[k] === String(id);
}
function markSeen(L, kind, id) {
  const k = seenKey(L, kind);
  seenMem[k] = String(id);
  try { localStorage.setItem(k, String(id)); } catch {}
}
export const RECAP_DAYS = 2;   // bilan affiché jusqu'au soir du 2e jour après la fin de l'étape (dimanche → mardi soir)
const weeklyId = L => L.weekly ? String(L.weekly.from) : null;

/* ---------- Pages ---------- */
// Course en direct : entre le départ et les résultats officiels. Durée maximale par format (minutes),
// pour ne pas rester « en direct » si les résultats tardent à arriver.
const LIVE_MIN = { sprint: 75, pursuit: 65, individual: 110, shortIndividual: 85, mass: 60, relay: 105, mixedRelay: 100, singleMixed: 65 };
export function liveRace(L) {
  const t = L.now;
  return (L.raceList || []).filter(r => r.start && r.start <= t && t < r.start + (LIVE_MIN[r.format] || 90) * 60e3
    && r.status !== 'cancelled' && r.status !== 'finished' && !(r.hasResult && !r.provisional)).pop() || null;
}
const ago = (from, now) => { const m = Math.max(0, Math.round((now - from) / 60e3)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };

// Mes biathlètes (ou mes nations en relais) dans la course en direct, avec le classement provisoire s'il est déjà publié
function liveCard(L, r) {
  const roster = (L.me?.roster || []).map(x => x.athlete ? { id: x.id, ...x.athlete } : null).filter(Boolean);
  const rows = r.hasResult ? normalizeRows(r, L.results[r.id]) : [];
  const relay = FORMATS[r.format]?.relay;
  const sl = L.startLists?.[r.id]?.ids;
  const pos = k => k ? `<span class="sty-start">${k}<sup>${k === 1 ? 'er' : 'e'}</sup></span>` : '';
  let items = [], title;
  if (relay) {
    title = 'Tes nations en piste';
    const byNat = {};
    roster.filter(a => r.gender === 'X' || a.gender === r.gender).forEach(a => (byNat[a.nation] ||= []).push(a));
    items = Object.entries(byNat).map(([n, l]) => ({ n, l, rank: rows.find(x => x.nation === n && x.rank)?.rank || null }))
      .sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99) || y.l.length - x.l.length)
      .map(x => `<li><span class="sty-flag">${flag(x.n)}</span><span class="grow"><b>${esc(NATIONS[x.n] || x.n)}</b><small>${x.l.map(a => esc(a.name.split(' ').slice(-1)[0])).join(', ')}</small></span>${pos(x.rank)}</li>`);
  } else {
    title = 'Tes biathlètes en piste';
    let team = roster.filter(a => a.gender === r.gender);
    if (rows.length) team = team.filter(a => rows.some(x => x.athleteId === a.id));
    else if (sl?.length) team = team.filter(a => sl.includes(a.id));
    items = team.map(a => { const row = rows.find(x => x.athleteId === a.id); return { a, row, rank: row?.status === 'OK' ? row.rank : null }; })
      .sort((x, y) => (x.rank ?? 999) - (y.rank ?? 999))
      .map(({ a, row, rank }) => `<li>${avatar(a, 28)}<span class="grow"><b>${esc(a.name)} ${flag(a.nation)}</b><small>${row ? (row.status !== 'OK' ? esc(row.status === 'DNF' ? 'Abandon' : row.status) : row.misses != null ? `${row.misses} faute${row.misses > 1 ? 's' : ''}` : 'En course') : 'En course'}</small></span>${pos(rank)}</li>`);
  }
  const sub = rows.length ? 'classement provisoire' : 'départ donné';
  const body = items.length ? `<ol>${items.join('')}</ol>` : `<p class="sty-hint">${relay ? 'Aucune de tes nations n\'est au départ.' : 'Aucun de tes biathlètes n\'est au départ.'}</p>`;
  // Mon pronostic sur cette course, pour suivre en direct
  const pred = L.predictions?.[r.id]?.[L.me?.uid];
  const pod = Array.isArray(pred?.podium) ? pred.podium : pred?.podium ? Object.values(pred.podium) : [];
  const nm = id => { const a = L.athletes[id]; return a ? esc(a.name.split(' ').slice(-1)[0]) : esc(relay ? (NATIONS[id] || id) : '?'); };
  const prono = pod.filter(Boolean).length ? `<div class="sty-live-prono"><span>Ton prono</span>${pod.map((id, i) => id ? `<i class="m${i + 1}">${i + 1}</i><b>${nm(id)}</b>` : '').join('')}</div>` : '';
  return `<div class="sty-trend sty-live-card"><div class="sty-trend-h"><span class="sty-live-dot" aria-hidden="true"></span><b>${title}</b><small>${sub}</small></div>${body}${prono}</div>`;
}

function pageRace(L, isAdmin) {
  const live = L.me ? liveRace(L) : null;
  if (live) return pageLive(L, live);
  const me = L.me, r = L.nextRace, st = r?.stage || L.nextStage;
  const ls = layerStyles(photoFrame(L.settings, 'aujourdhui'));
  const n = (L.participants || []).length;
  const rank = me?.rank_general;
  const head = r
    ? `<p class="sty-eyebrow">Prochaine course${r.championship ? ' · Mondiaux' : ''}</p><h1>${esc(raceTitle(r))}</h1>
       <p class="sty-where">${st ? `${esc(stageTitle(st))}${st.country ? ' ' + flag(st.country) : ''} · ` : ''}${esc(fmtDate(r.start, { weekday: 'long', day: 'numeric', month: 'short' }))} · ${esc(fmtHour(r.start))}</p>
       <span class="sty-count">${icon('clock', 15)} Départ dans ${countdownEl(r.start, L.now)}</span>`
    : `<p class="sty-eyebrow">${esc(fmtDate(L.now, { weekday: 'long', day: 'numeric', month: 'long' }))}</p><h1>${L.seasonOver ? 'Saison terminée' : 'Aujourd\'hui'}</h1>`;
  // Quelques chiffres du joueur
  let rows = '';
  if (me) {
    const full = me.men >= L.settings.maxMen && me.women >= L.settings.maxWomen;
    const leader = (L.participants || []).reduce((a, p) => (!a || (p.general || 0) > (a.general || 0) ? p : a), null);
    const second = (L.participants || []).filter(p => p.uid !== me.uid).reduce((a, p) => (!a || (p.general || 0) > (a.general || 0) ? p : a), null);
    const gap = rank === 1 ? (second ? me.general - (second.general || 0) : null) : leader ? (leader.general || 0) - me.general : null;
    const inStage = r?.stageId ? L.raceList.filter(x => x.stageId === r.stageId && x.status !== 'cancelled').length : 0;
    // Équipe complète : rien à signaler, la ligne n'apparaît que s'il manque quelqu'un
    const lines = [
      full ? '' : `<div><span>Ton équipe</span><b class="bad">${me.men} H · ${me.women} F</b></div>`,
      inStage ? `<div><span>Courses dans l'étape</span><b>${inStage}</b></div>` : '',
      gap !== null && n > 1 ? `<div><span>${rank === 1 ? 'Avance sur le 2<sup>e</sup>' : 'Retard sur le 1<sup>er</sup>'}</span><b>${rank === 1 ? '+' : '−'}${fmtPts(Math.abs(gap))} pts</b></div>` : '',
    ].filter(Boolean);
    rows = lines.length ? `<div class="sty-mini">${lines.join('')}</div>` : '';
  }
  const stats = me ? `<div class="sty-stats">
      <div><b>${rank ? `${rank}<sup>${rank === 1 ? 'er' : 'e'}</sup>` : '–'}</b><small>sur ${n}</small></div>
      <div><b>${fmtPts(me.general)}</b><small>points</small></div>
      <div><b>${String(me.budget).replace('.', ',')} M</b><small>budget</small></div>
    </div>` : '';
  // Page 1 : photo + classement général de la ligue
  if (me && r) return pageRaceDuel(L, { ls, head, rank, r });
  return { key: 'course', label: 'Le Petit Globe', html: `
    <div class="sty-banner"><div class="sty-photo" aria-hidden="true"><div class="dh-bg" style="${ls.bg}"></div><div class="dh-img" style="${ls.img}"></div></div>
      <div class="sty-race">${head}</div></div>
    <div class="sty-sheet">${stats}${rows}</div>` };
}

// Classement général de la ligue : le podium, puis ma place entourée de mes voisins si je suis plus loin
function standingsCard(L) {
  const me = L.me;
  const sorted = [...(L.participants || [])].sort((a, b) => (b.general || 0) - (a.general || 0));
  if (!sorted.length) return '';
  const i = Math.max(0, sorted.findIndex(p => p.uid === me.uid));
  const TOP = 3;
  const keep = new Set(sorted.slice(0, TOP).map((_, k) => k));
  if (i >= TOP) [i - 1, i, i + 1].filter(k => k >= TOP && k < sorted.length).forEach(k => keep.add(k));
  const idx = [...keep].sort((a, b) => a - b);
  const sup = k => `<sup>${k === 1 ? 'er' : 'e'}</sup>`;
  const rows = idx.map((k, j) => {
    const p = sorted[k], rk = p.rank_general || k + 1, mine = p.uid === me.uid;
    const d = Math.round(((p.general || 0) - (me.general || 0)) * 10) / 10;
    const gap = mine ? 'Toi' : d ? `${fmtPts(Math.abs(d))} pts ${d > 0 ? 'devant' : 'derrière'} toi` : 'à égalité avec toi';
    const cut = j > 0 && k - idx[j - 1] > 1 ? '<li class="sty-gen-cut" aria-hidden="true">···</li>' : '';
    return `${cut}<li class="${mine ? 'me' : ''}"><span class="sty-gen-rk">${rk}${sup(rk)}</span>${userAvatar(p, 32)}<span class="grow"><b>${esc(p.name)}</b><small>${gap}</small></span><span class="sty-start sm">${fmtPts(p.general || 0)}<small>pts</small></span></li>`;
  });
  return `<div class="sty-trend sty-gen"><div class="sty-trend-h">${picto('flag', { size: 18 })}<b>Classement général</b><small>${sorted.length} joueur${sorted.length > 1 ? 's' : ''}</small></div>
    <ol>${rows.join('')}</ol></div>`;
}

// Page 1 : bandeau de la course, puis le classement général (en direct : mes biathlètes en piste avant)
function pageRaceDuel(L, { ls, head, r, live = false }) {
  const banner = `<div class="sty-banner"><div class="sty-photo" aria-hidden="true"><div class="dh-bg" style="${ls.bg}"></div><div class="dh-img" style="${ls.img}"></div></div><div class="sty-race">${head}</div></div>`;
  return { key: 'course v-duel', label: 'Le Petit Globe', html: `${banner}<div class="sty-sheet">${live ? liveCard(L, r) : ''}${standingsCard(L)}</div>` };
}

// Page 1 pendant une course : bandeau « En direct », mes biathlètes en piste, puis le classement général
function pageLive(L, r) {
  const st = r.stage;
  const ls = layerStyles(photoFrame(L.settings, 'aujourdhui'));
  const head = `<span class="sty-live-pill"><i aria-hidden="true"></i>En direct${r.championship ? ' · Mondiaux' : ''}</span><h1>${esc(raceTitle(r))}</h1>
       <p class="sty-where">${st ? `${esc(stageTitle(st))}${st.country ? ' ' + flag(st.country) : ''} · ` : ''}départ ${esc(fmtHour(r.start))}</p>
       <span class="sty-count">${icon('clock', 15)} Course lancée depuis ${ago(r.start, L.now)}</span>`;
  const duel = pageRaceDuel(L, { ls, head, rank: L.me.rank_general, r, live: true });
  return { ...duel, key: 'course v-duel v-live', label: 'Le Petit Globe · en direct' };
}

export function pageTir(L) {
  const g = L.minigame;
  return { key: 'tir', label: `${picto('tir', { size: 18 })} Tir du jour`, html: `
    <div class="sty-center tir-card">
      <div class="calc-hero tir-hero"><img src="assets/photos/tir-coach.webp" alt="" loading="lazy" decoding="async"></div>
      <h1>${g.special ? 'Le tir spécial' : 'Le tir du jour'}</h1>
      <p class="sty-lead">5 cibles${g.special ? ' plus petites' : ''}, un seul essai : la première faute arrête le tir. ${fmtPts(g.ptsFor(1))} point${g.ptsFor(1) > 1 ? 's' : ''} par cible touchée, ${fmtPts(g.pts)} pour un 5/5.</p>
      ${g.day <= TIR_NOTE_UNTIL ? '<p class="tir-note"><b>Les points changent !</b> Avant, seul le 5/5 rapportait des points. Maintenant, chaque cible touchée compte.</p>' : ''}
      ${specialLine(g)}
      <span class="sty-wind">🌬️ Vent du jour : <b>${esc(windOfDay(g.day).text)}</b></span>
      ${recordLine(g)}
      <button class="btn primary block sty-tir-btn" data-action="tir-start">Prendre le pas de tir</button>
    </div>` };
}

function pageAlerts(L) {
  const p = nextPred(L);
  const go = 'data-action="daily-go"';
  const pred = p ? `<a class="feature-banner warn ${L.urgentPred ? 'urgent' : ''}" href="#/pronostics/${esc(p.id)}" ${go} data-href="#/pronostics/${esc(p.id)}"><span class="fb-ico">${icon('target', 22)}</span><span class="grow"><b>Pronostic à faire : ${esc(raceTitle(p))}</b><small>Départ dans ${countdownEl(p.start, L.now)}</small></span>${icon('arrow', 20)}</a>` : '';
  const sw = L.stageWinner?.pending ? L.stageWinner.next : null;
  const swHtml = sw ? `<a class="feature-banner warn" href="#/equipe" ${go} data-href="#/equipe"><span class="fb-ico">${icon('bolt', 22)}</span><span class="grow"><b>Stage winners à choisir : ${esc(stageTitle(sw.stage))}</b><small>Un homme et une femme de ton équipe, points ×${esc(L.scoring.stageWinnerCoef)} · verrouillé dans ${countdownEl(sw.stage.first, L.now)}</small></span>${icon('arrow', 20)}</a>` : '';
  const team = teamAlertBanner(L, `${go} data-href="#/mercato"`);
  const n = [team, pred, swHtml].filter(Boolean).length;
  if (!n) return null;
  return { key: 'alertes', label: `${picto('flag', { size: 18 })} À faire`, html: `
    <div class="sty-center">
      ${picto('flag', { size: 56, chip: true, cls: 'tuto-pk' })}
      <h1>${n === 1 ? 'Une chose à faire' : `${n} choses à faire`}</h1>
      <div class="sty-alerts">${team}${pred}${swHtml}</div>
    </div>` };
}

function pageRecap(L, { force = false } = {}) {
  const ls = L.lastStage;
  // Bilan visible à chaque lancement dès 6 h après la dernière course, jusqu'à minuit (Paris) du 2e jour qui suit
  const recapEnd = ls ? parisDayStart(ls.stage.last || 0) + (RECAP_DAYS + 1) * 86400e3 : 0;
  const showRecap = ls && (force || L.now < Math.max(recapEnd, (ls.stage.last || 0) + 30 * 3600e3));
  const showWeekly = L.weekly && (force || !seen(L, 'semaine', weeklyId(L)));
  if (!showRecap && !showWeekly) return null;
  let body = '';
  if (showRecap) {
    const R = ls.ranking, top = R.slice(0, 3), st = ls.stage, meId = L.me?.uid;
    // Dévoilement façon podium : la liste apparaît du dernier au 4e, puis la 3e, la 2e et enfin la 1re marche
    const m = Math.max(0, R.length - (top.length >= 2 ? 3 : 0)), gap = Math.min(140, 900 / Math.max(1, m));
    const podDelay = [m * gap + 900, m * gap + 450, m * gap];   // 1re, 2e, 3e marche
    const step = (x, i) => x ? `<div class="p p${i + 1}${x.uid === meId ? ' me' : ''}" style="--d:${Math.round(podDelay[i])}ms">${i === 0 && x.pts > 0 ? '<span class="crown">👑</span>' : ''}${userAvatar(x, i === 0 ? 58 : 46)}<span class="nm">${esc(x.name)}</span><div class="step"><span class="rk">${i + 1}</span><span class="pt">${fmtPts(x.pts)} pts</span></div></div>` : '<div></div>';
    const dates = st.first && st.last ? (parisDayStart(st.first) === parisDayStart(st.last) ? fmtDate(st.first, { day: 'numeric', month: 'long' })
      : `${fmtDate(st.first, { day: 'numeric' })} – ${fmtDate(st.last, { day: 'numeric', month: 'long' })}`) : '';
    // Biathlète de l'étape : le plus de points Fantasy cumulés sur les courses de l'étape
    const tot = {};
    (st.races || []).forEach(r => Object.entries(L.scores?.[r.id]?.athletes || {}).forEach(([id, v]) => { tot[id] = (tot[id] || 0) + (Number(v?.total) || 0); }));
    const mine = new Set((L.me?.roster || []).map(x => x.id));
    const mvpOf = g => { const [id, pts] = Object.entries(tot).filter(([i]) => L.athletes[i]?.gender === g).sort((x, y) => y[1] - x[1])[0] || []; return id && pts > 0 ? { a: { id, ...L.athletes[id] }, pts } : null; };
    const mvpRow = (v, lbl) => v ? `<div class="rc-mvp">${avatar(v.a, 44)}<span class="grow"><small class="rc-k">${lbl}</small><b>${esc(v.a.name)} ${flag(v.a.nation)}</b>${mine.has(v.a.id) ? '<span class="rc-tag">Dans ton équipe</span>' : ''}</span><span class="rc-mvp-pt"><b>${fmtPts(Math.round(v.pts * 10) / 10)}</b><small>pts</small></span></div>` : '';
    const mvpHtml = mvpRow(mvpOf('M'), 'Homme de l\'étape') + mvpRow(mvpOf('F'), 'Femme de l\'étape');
    body += `<div class="rc-head"><p class="sty-eyebrow">Étape terminée · ${ls.races} course${ls.races > 1 ? 's' : ''}</p>
        <h1>Bilan de ${esc(stageTitle(st))}</h1>
        ${dates ? `<p class="rc-dates">${st.country ? flag(st.country) + ' ' : ''}${esc(dates)}</p>` : ''}</div>
      <div class="rc-board"><p class="rc-k">Classement de l'étape</p>
        ${top.length >= 2 ? `<div class="sty-podium reveal">${step(top[1], 1)}${step(top[0], 0)}${step(top[2], 2)}</div>` : ''}
        ${R.length > (top.length >= 2 ? 3 : 0) ? `<ol class="sty-rest reveal">${R.slice(top.length >= 2 ? 3 : 0).map((x, k) => { const i = k + (top.length >= 2 ? 3 : 0); return `<li class="${x.uid === meId ? 'me' : ''}" style="--d:${Math.round((m - 1 - k) * gap)}ms"><span class="rk">${i + 1}</span>${userAvatar(x, 28)}<span class="grow">${esc(x.name)}</span><b>${fmtPts(x.pts)} pts</b></li>`; }).join('')}</ol>` : ''}
      </div>
      ${mvpHtml}`;
  }
  if (showWeekly) body += `<div class="sty-weekly">${weeklyCardHtml(L)}</div>`;
  return { key: 'bilan', label: showRecap ? `${picto('trophy', { size: 18 })} Étape précédente` : `${picto('star', { size: 18 })} La semaine`, html: `<div class="sty-center top">${body}</div>`,
    onShow: () => {
      if (showWeekly) markSeen(L, 'semaine', weeklyId(L));
    } };
}

// Événements spéciaux : annoncés à partir du lundi de la semaine de l'étape (règle dans utils.js), ou pendant l'étape si on l'a manqué.
// Vu une seule fois par événement (mémorisé sur l'appareil).
export function upcomingEvent(L) {
  const t = L.now;
  const st = L.stageList.find(s => (s.home || s.finale || s.championship) && eventAnnounced(s, t, L.stageList));
  if (!st) return null;
  const S = L.settings;
  if (st.championship) return { id: 'mondiaux-' + st.id, stage: st, pk: 'trophy', kicker: 'Événement spécial', title: 'Les Mondiaux arrivent',
    lead: `Les Championnats du monde, le grand tournant de la saison.`,
    rules: [[`Points Fantasy ×${S.championshipCoef}`, 'sur toutes les courses des Mondiaux'], [`Pronostics ×${S.championshipPredCoef}`, 'tous les gains doublés'], ['Tableau des médailles', 'pronostic des 3 meilleures nations']], cls: 'worlds' };
  if (st.home) return { id: 'domicile-' + st.id, stage: st, pk: 'flag', kicker: 'Étape à domicile', title: `${esc(st.location || 'Le Grand-Bornand')}, on est chez nous !`,
    lead: `Sur toute l'étape, les biathlètes français rapportent deux fois plus. Pense à recruter des Bleus avant la fermeture du mercato.`,
    rules: [[`Français ×${S.homeStageCoef}`, 'points Fantasy de chaque biathlète français'], ['Tir spécial', `le ${fmtDate(st.first, { weekday: 'long', day: 'numeric', month: 'long' })} : cibles plus petites, points ×2`]], cls: 'home', cta: ['#/mercato', 'Aller au mercato'] };
  return { id: 'finale-' + st.id, stage: st, pk: 'globe', kicker: 'Finale de la saison', title: `${esc(st.location || 'Holmenkollen')}, la dernière étape`,
    lead: `Tout se joue maintenant : les pronostics comptent double et les globes sont révélés en direct.`,
    rules: [[`Pronostics ×${S.finalePredCoef}`, 'sur toutes les courses de la finale'], ['Globes en direct', 'ton classement projeté avec les globes, dans Classements'], ['Tir spécial', 'le dernier jour : cibles plus petites, points ×2']], cls: 'finale', cta: ['#/pronostics', 'Faire mes pronostics'] };
}
export function pageEvent(L, { force = false } = {}) {
  const e = upcomingEvent(L);
  if (!e || (!force && seen(L, 'evenement', e.id))) return null;
  const st = e.stage, t = L.now;
  const when = st.first > t ? `Premier départ dans ${countdownEl(st.first, t)}` : 'C\'est en ce moment';
  return { key: 'evenement', label: `${picto(e.pk, { size: 18 })} ${e.kicker}`, html: `
    <div class="sty-center sty-event ${e.cls}">
      ${eventIcon(e.cls, st, 76)}
      <p class="sty-eyebrow">${e.kicker}${st.country ? ' ' + flag(st.country) : ''}</p>
      <h1>${e.title}</h1>
      <p class="sty-lead">${e.lead}</p>
      <ul class="sty-rules">${e.rules.map(([b, s]) => `<li><b>${b}</b><small>${esc(s)}</small></li>`).join('')}</ul>
      <span class="sty-count">${icon('clock', 15)} ${when}</span>
      ${e.cta ? `<a class="btn primary block" href="${e.cta[0]}" data-action="daily-go" data-href="${e.cta[0]}">${e.cta[1]}</a>` : ''}
    </div>`,
    onShow: () => markSeen(L, 'evenement', e.id) };
}

// Finale de saison : globes en direct pendant l'étape finale ; la révélation finale n'est montrée qu'une fois
export function pageGlobes(L, { force = false } = {}) {
  const G = L.globesLive;
  if (!G || (G.phase === 'final' && !force && seen(L, 'globes', 'final'))) return null;
  return { key: 'globes', label: `${picto('globe', { size: 18 })} Globes de cristal`, html: `
    <div class="sty-center top">
      <h1>${G.phase === 'final' ? 'La révélation des globes' : 'Les globes en direct'}</h1>
      ${globesLiveHtml(L, { compact: true })}
    </div>`,
    onShow: () => { if (G.phase === 'final') markSeen(L, 'globes', 'final'); } };
}

// « Sortez les calculettes » : les subtilités du barème, présentées par Anne-Sophie.
// Affichée à chaque ouverture de la pop-up (demande de Benjamin du 11/12/2026).
// Depuis le 15/12/2026 : seulement les spécificités de l'étape du week-end qui arrive.
// Les valeurs viennent des barèmes en vigueur (administration), pas de chiffres écrits en dur.
const fr = v => String(Math.round(Number(v) * 100) / 100).replace('.', ',');
const sgn = v => (Number(v) < 0 ? '−' : '+') + fr(Math.abs(Number(v)));
// Étape du week-end qui arrive : bascule le lundi (0 h, Paris) qui suit la fin d'une étape.
// Avant la 1re étape, la 1re ; après la dernière étape de la saison, plus rien.
const aLieu = l => /^Le /.test(l) ? 'au ' + l.slice(3) : /^Les /.test(l) ? 'aux ' + l.slice(4) : 'à ' + l;
const mondayAfter = t => parisDayStart(parisMonday(t) + 7.5 * 86400e3);
export function weekendStage(L) {
  return (L.stageList || []).find(s => !s.summer && s.first && s.last && L.now < mondayAfter(s.last)) || null;
}
const dayOf = t => fmtDate(t, { weekday: 'short', day: 'numeric' }).replace('.', '');
const listFr = l => l.length < 2 ? (l[0] || '') : `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}`;
// Règle phare de l'étape (carte dorée) : Français au Grand-Bornand, Mondiaux, finale ou nation hôte
function stageRule(L, st) {
  const S = L.scoring || {}, T = L.settings || {};
  const kSW = Number(S.stageWinnerCoef) || 1, kHome = Number(T.homeStageCoef) || 1;
  const where = esc(aLieu(st.location || stageTitle(st)));
  if (st.home) return { v: `×${fr(kHome)}`, title: `Français ×${fr(kHome)} ${where}`,
    text: `Sur toute l'étape, chaque biathlète français rapporte ${fr(kHome)} fois ses points Fantasy. En stage winner, un Français vaut même ×${fr(kHome * kSW)}.` };
  if (st.championship) return { v: `×${fr(T.championshipCoef)}`, title: `Mondiaux : points ×${fr(T.championshipCoef)}`,
    text: `Tous les points Fantasy sont multipliés par ${fr(T.championshipCoef)} et les gains de pronostics par ${fr(T.championshipPredCoef)}. Un prono à 1 M en vaut ${fr(T.championshipPredCoef)}, soit ${fr(T.championshipPredCoef * (Number(T.generalPredictionWeight) || 0))} points au général.` };
  if (st.finale) return { v: `×${fr(T.finalePredCoef)}`, title: `Finale : pronostics ×${fr(T.finalePredCoef)}`,
    text: `Sur la dernière étape, chaque gain de pronostic compte double. C'est le moment de rattraper ton retard au général.` };
  if (st.host && st.country) return { v: `×${fr(st.host)}`, title: `${esc(NATIONS[st.country] || st.country)} ×${fr(st.host)} ${where}`,
    text: `Pays hôte de l'étape : ses biathlètes rapportent ${fr(st.host)} fois leurs points Fantasy ce week-end.` };
  return null;
}
// Ce qui compte pour les courses de l'étape, format par format (valeurs lues dans les barèmes en vigueur)
function stageRules(L, st) {
  const S = L.scoring || {}, T = L.settings || {}, C = S.coef || {};
  const kSW = Number(S.stageWinnerCoef) || 1;
  const races = (st.races || []).filter(r => r.status !== 'cancelled' && r.start);
  const byF = {};
  races.forEach(r => (byF[r.format] ||= []).push(r));
  const days = f => { const d = [...new Set(byF[f].map(r => dayOf(r.start)))]; return listFr(d); };
  const k = f => `×${fr(C[f] ?? 1)}`;
  const out = [];
  const nxt = st.first > L.now;
  out.push([`×${fr(kSW)}`, 'Tes stage winners', nxt
    ? `Un homme et une femme de ton équipe, points ×${fr(kSW)} sur tout le week-end. À choisir dans Équipe avant le premier départ (${dayOf(st.first)} ${fmtHour(st.first)}).`
    : `Ton homme et ta femme choisis rapportent ×${fr(kSW)} sur tout le week-end.`]);
  if (byF.sprint) out.push([sgn(S.bonusClean), `Sprint · ${days('sprint')}`, `Deux tirs seulement : chaque balle manquée coûte ${fr(Math.abs(S.penaltyMiss))} et un sans-faute rapporte ${sgn(S.bonusClean)}. Le classement donne aussi l'ordre de départ de la poursuite.`]);
  if (byF.pursuit) out.push([sgn(S.bonusWinClean), `Poursuite · ${days('pursuit')}`, `Remonter d'au moins ${fr(S.pursuitGainThreshold)} places depuis sa place de départ rapporte ${sgn(S.bonusWinClean)}. Un biathlète parti loin peut rapporter gros.`]);
  if (byF.individual) out.push([k('individual'), `Individuel · ${days('individual')}`, `Points ×${fr(C.individual)}. Quatre tirs, vingt balles : chaque faute coûte ${fr(Math.abs(S.penaltyMiss))}, le sans-faute vaut de l'or.`]);
  if (byF.shortIndividual) out.push([k('shortIndividual'), `Individuel court · ${days('shortIndividual')}`, `Quatre tirs sur une course courte : chaque faute coûte ${fr(Math.abs(S.penaltyMiss))}.`]);
  if (byF.mass) out.push([k('mass'), `Mass-start · ${days('mass')}`, `Points ×${fr(C.mass)}, mais seulement 30 partants : un biathlète qui n'est pas au départ ne rapporte rien.`]);
  const rel = ['relay', 'mixedRelay', 'singleMixed'].filter(f => byF[f]);
  if (rel.length) {
    const lbl = rel.map(f => FORMATS[f].label).join(', ');
    const coefs = [...new Set(rel.map(f => fr(C[f] ?? 1)))];
    out.push([`×${coefs.join('/')}`, `${lbl} · ${listFr([...new Set(rel.flatMap(f => byF[f].map(r => dayOf(r.start))))])}`, `Points ×${coefs.join(' ou ×')}. Moitié classement de l'équipe, moitié relais de ton biathlète (son temps et son tir).`]);
  }
  const sp = Object.entries(L.minigame?.specialDays || {}).find(([d]) => races.some(r => new Date(r.start).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }) === d));
  if (sp) out.push(['×2', 'Tir du jour spécial', `Le ${fmtDate(Date.parse(sp[0] + 'T12:00:00Z'), { weekday: 'long', day: 'numeric', month: 'long' })} : cibles plus petites, points ×2.`]);
  return out;
}
export function pageCalc(L) {
  const st = weekendStage(L);
  if (!st) return null;
  const wk = stageRule(L, st), rules = stageRules(L, st);
  const dates = st.first && st.last ? (parisDayStart(st.first) === parisDayStart(st.last) ? fmtDate(st.first, { day: 'numeric', month: 'long' })
    : `${fmtDate(st.first, { day: 'numeric' })} – ${fmtDate(st.last, { day: 'numeric', month: 'long' })}`) : '';
  return { key: 'calc', label: `${icon('target', 18)} Sortez les calculettes`, html: `
    <div class="sty-center top">
      <div class="calc-hero"><img src="assets/photos/anne-sophie.webp" alt="Anne-Sophie" loading="lazy" decoding="async">
        <div class="calc-hero-t"><p class="sty-eyebrow">La rubrique d'Anne-Sophie</p><h1>Sortez les calculettes</h1></div></div>
      <p class="calc-stage"><b>${st.country ? flag(st.country) + ' ' : ''}Ce week-end ${esc(aLieu(st.location || stageTitle(st)))}</b>${dates ? `<small>${esc(dates)}</small>` : ''}</p>
      ${wk ? `<div class="calc-week"><span class="calc-v">${wk.v}</span><span class="grow"><small class="calc-week-k">La règle de l'étape</small><b>${wk.title}</b><small>${esc(wk.text)}</small></span></div>` : ''}
      <ul class="calc-rules">${rules.map(([v, b, s]) => `<li><span class="calc-v">${v}</span><span class="grow"><b>${esc(b)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul>
    </div>`, };
}

// manual = ouverte depuis l'accueil : le bilan reste visible même déjà vu
function pages(L, isAdmin, manual = false) {
  return [
    pageRace(L, isAdmin),
    pageMercato(L),
    pageEvent(L, { force: manual }),
    pageQuiz(L),
    pageYearEnd(L, { force: manual }),
    L.me && !L.minigame.mine ? pageTir(L) : null,
    pageAlerts(L),
    pageCalc(L),
    pageGlobes(L, { force: manual }),
    pageRecap(L, { force: manual }),
  ].filter(Boolean);
}

export const shouldShowStory = L => !!L.me;

export function storyHtml(L, isAdmin = false, manual = false) {
  const P = pages(L, isAdmin, manual);
  return { P, html: `<div class="sty" data-i="0" data-n="${P.length}">
    <div class="sty-top"><div class="sty-bars">${P.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
      <div class="sty-head"><span class="sty-label">${P[0].label}</span></div></div>
    <div class="sty-track">${P.map((p, i) => `<section class="sty-page sty-${p.key}${p.dark ? ' dark' : ''}${i ? '' : ' on'}" aria-hidden="${i ? 'true' : 'false'}" data-label="${esc(p.label)}">${p.html}</section>`).join('')}</div>
    <div class="sty-foot"><button class="btn primary block sty-next" data-action="sty-next">${P.length > 1 ? 'Suivant' : 'C\'est parti'}</button></div>
  </div>` };
}

// Va à la page i ; renvoie false au-delà de la dernière.
function go(root, P, i) {
  const n = P.length;
  if (i < 0) i = 0;
  if (i >= n) return false;
  root.dataset.i = String(i);
  root.querySelectorAll('.sty-page').forEach((el, k) => { el.classList.toggle('on', k === i); el.classList.toggle('past', k < i); el.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
  root.querySelectorAll('.sty-bars i').forEach((el, k) => { el.classList.toggle('done', k < i); el.classList.toggle('on', k === i); });
  const page = root.querySelectorAll('.sty-page')[i];
  root.querySelector('.sty-label').innerHTML = page.dataset.label;
  root.classList.toggle('dark', page.classList.contains('dark'));
  root.closest('.modal')?.classList.toggle('sty-dark', page.classList.contains('dark'));
  root.querySelector('.sty-next').textContent = i === n - 1 ? 'C\'est parti' : 'Suivant';
  page.scrollTop = 0;
  root.classList.remove('scrolled');
  try { P[i].onShow?.(); } catch (e) { console.warn(e); }
  return true;
}

export function openStory(c, { manual = false, start = null } = {}) {
  const { P, html } = storyHtml(c.L, c.state.isAdmin, manual);
  const tir = dailyHandlers(c), quiz = quizHandlers(c), ye = yearEndHandlers(c);
  const base = { ...tir, actions: { ...tir.actions, ...quiz.actions }, submits: { ...tir.submits, ...ye.submits }, onClose: () => { tir.onClose?.(); quiz.onClose?.(); } };
  let root = null;
  const locked = () => root?.classList.contains('locked');
  const next = d => { if (!root || locked()) return; if (!go(root, P, Number(root.dataset.i) + d) && d > 0) c.closeModal(); };
  c.openModal(html, {
    ...base,
    actions: {
      ...base.actions,
      'sty-next': () => next(1),
      // Pendant le tir du jour : pas de navigation (ni bouton, ni balayage) pour ne rien déclencher par erreur
      'tir-start': el => {
        root?.classList.add('locked');
        base.actions['tir-start'](el);
        if (!root?.querySelector('.tir, .tir-end')) root?.classList.remove('locked');   // le tir n'a pas pu démarrer
      },
    },
    mount: wrap => {
      root = wrap.querySelector('.sty');
      wrap.querySelector('.modal').classList.add('story', 'sty-dark');
      root.classList.add('dark');
      go(root, P, Math.max(0, P.findIndex(p => p.key === start)));
      root.addEventListener('tir-end', () => root.classList.remove('locked'));
      // Barre des pages figée en haut : fond dès que la page défile (le contenu ne passe plus dessous)
      root.addEventListener('scroll', e => { if (e.target.classList?.contains('sty-page')) root.classList.toggle('scrolled', e.target.scrollTop > 4); }, { capture: true, passive: true });
      let x0 = null, y0 = 0;
      root.addEventListener('touchstart', e => { x0 = locked() || e.target.closest('.tir') ? null : e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      root.addEventListener('touchend', e => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
        if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
        if (dx < 0) next(1); else go(root, P, Number(root.dataset.i) - 1);
      }, { passive: true });
    },
  }, { full: true });
}

// En-tête photo rafraîchi après un changement de photo par l'administrateur
export function storyPhotoHtml(L) {
  const ls = layerStyles(photoFrame(L.settings, 'aujourdhui'));
  return `<div class="sty-photo" aria-hidden="true"><div class="dh-bg" style="${ls.bg}"></div><div class="dh-img" style="${ls.img}"></div></div>`;
}
