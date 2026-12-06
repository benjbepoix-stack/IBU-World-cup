// Fenêtre de lancement en mode « story » : une information par page, barres de progression en haut,
// bouton « Suivant » ou balayage. Pages : 1 prochaine course · (événement spécial, la semaine avant) · 2 tir du jour · 3 à faire · (globes pendant la finale) · 4 étape précédente.
// - Tir du jour : page absente une fois le tir du jour fait.
// - À faire : page absente s'il n'y a aucune alerte.
// - Étape précédente : affichée pendant 3 jours après la fin de l'étape (résumé de la semaine : vu une fois).
// Le « Réglage du tir » n'est pas proposé ici (menu Plus) : il reste loin du bouton du tir du jour (correctif iPhone).
import { esc, fmtPts, fmtDate, fmtHour, eventAnnounced } from '../core/utils.js';
import { FORMATS, NATIONS, IBU_POINTS } from '../core/defaults.js';
import { normalizeRows } from '../core/scoring.js';
import { photoFrame, layerStyles } from '../core/photo-frame.js';
import { avatar, icon, raceTitle, stageTitle, countdownEl, picto, rankBadge, userAvatar, teamAlertBanner, flag } from '../ui.js';
import { globesLiveHtml } from './globes-live.js';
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
export const RECAP_DAYS = 3;
const weeklyId = L => L.weekly ? String(L.weekly.from) : null;

/* ---------- Pages ---------- */
function pageRace(L, isAdmin) {
  const me = L.me, r = L.nextRace, st = r?.stage || L.nextStage;
  const ls = layerStyles(photoFrame(L.settings, 'aujourdhui'));
  const n = (L.participants || []).length;
  const rank = me?.rank_general;
  const edit = isAdmin ? `<button type="button" class="dh-edit" data-action="daily-photo-edit" aria-label="Changer la photo">${icon('edit', 16)}<span>Photo</span></button>` : '';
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
  const V = (() => { try { return localStorage.getItem('mpb-sty-v') || ''; } catch { return ''; } })();
  if (me && r && V) return pageRaceV(L, V, { ls, edit, head, rank, n, r });
  return { key: 'course', label: 'Le Petit Globe', html: `
    <div class="sty-banner"><div class="sty-photo" aria-hidden="true"><div class="dh-bg" style="${ls.bg}"></div><div class="dh-img" style="${ls.img}"></div></div>${edit}
      <div class="sty-race">${head}</div></div>
    <div class="sty-sheet">${stats}${rows}</div>` };
}

// Tendance avant la course : en poursuite, les mieux placés au départ (ordre du sprint) ; sinon les biathlètes en forme
// (moyenne de points sur leurs 3 dernières courses, flèche selon la dernière place comparée à la précédente).
function trendCard(L, r) {
  const mineIds = new Set((L.me?.roster || []).map(x => x.id));
  const okG = a => a && (r.gender === 'M' || r.gender === 'F' ? a.gender === r.gender : true);
  const mineTag = id => mineIds.has(id) ? '<span class="sty-mine">ton équipe</span>' : '';
  const row = (a, right, sub) => `<li>${avatar(a, 32)}<span class="grow"><b>${esc(a.name)} ${flag(a.nation)}</b><small>${sub}${mineTag(a.id)}</small></span>${right}</li>`;
  if (r.format === 'pursuit' && r.startRanks) {
    const order = Object.entries(r.startRanks).sort((x, y) => x[1] - y[1]).map(([id, rk]) => ({ a: L.athletes[id] ? { id, ...L.athletes[id] } : null, rk })).filter(x => x.a);
    const top = order.slice(0, 3);
    const myBest = order.find(x => mineIds.has(x.a.id) && !top.includes(x));
    const list = [...top, ...(myBest ? [myBest] : [])];
    return `<div class="sty-trend"><div class="sty-trend-h">${picto('flag', { size: 18 })}<b>Bien placés au départ</b><small>ordre du sprint</small></div>
      <ol>${list.map(x => row(x.a, `<span class="sty-start">${x.rk}<sup>${x.rk === 1 ? 'er' : 'e'}</sup></span>`, x.rk === 1 ? 'Part en tête' : 'Au départ de la poursuite')).join('')}</ol></div>`;
  }
  const done = (L.raceList || []).filter(x => x.hasResult && x.start < r.start && x.status !== 'cancelled');
  // Relais : nations en forme sur tous les relais déjà courus (mixte, mixte simple, hommes, femmes)
  if (FORMATS[r.format]?.relay) {
    const byNat = {};
    for (const x of done.filter(x => FORMATS[x.format]?.relay).sort((p, q) => q.start - p.start))
      for (const row of normalizeRows(x, L.results[x.id])) if (row.nation && row.rank) (byNat[row.nation] ||= []).push({ rank: row.rank, f: x.format, g: x.gender });
    const SH = { relay: 'R', mixedRelay: 'RM', singleMixed: 'RMS' };
    const nats = Object.entries(byNat).filter(([, l]) => l.length >= 2).map(([n, l]) => ({ n, l: l.slice(0, 4), avg: l.slice(0, 4).reduce((s, x) => s + x.rank, 0) / Math.min(4, l.length) })).sort((x, y) => x.avg - y.avg).slice(0, 3);
    if (!nats.length) return '';
    const mineN = n => (L.me?.roster || []).filter(x => x.athlete?.nation === n).length;
    return `<div class="sty-trend"><div class="sty-trend-h">${picto('flag', { size: 18 })}<b>Nations en forme</b><small>tous les relais</small></div>
      <ol>${nats.map(x => `<li><span class="sty-flag">${flag(x.n)}</span><span class="grow"><b>${esc(NATIONS[x.n] || x.n)}</b><small>${x.l.map(k => `<i class="${k.rank <= 3 ? 'pod' : ''}">${k.rank}<em>${SH[k.f] || ''}${k.f === 'relay' ? (k.g === 'F' ? 'F' : 'H') : ''}</em></i>`).join('')}${mineN(x.n) ? `<span class="sty-mine">${mineN(x.n)} de ton équipe</span>` : ''}</small></span><span class="sty-start sm">${String(Math.round(x.avg * 10) / 10).replace('.', ',')}<small>place moy.</small></span></li>`).join('')}</ol></div>`;
  }
  // Mass-start : seuls les 30 qualifiés prennent le départ (25 premiers de la Coupe du monde + 5 meilleurs de l'étape hors top 25)
  let massIn = null, wcRank = {};
  if (r.format === 'mass') {
    const wc = {}, stg = {};
    for (const x of done.filter(x => !FORMATS[x.format]?.relay && x.gender === r.gender))
      for (const row of normalizeRows(x, L.results[x.id])) if (row.athleteId && row.rank && row.rank <= IBU_POINTS.length) {
        const pts = IBU_POINTS[row.rank - 1]; wc[row.athleteId] = (wc[row.athleteId] || 0) + pts;
        if (x.stageId === r.stageId) stg[row.athleteId] = (stg[row.athleteId] || 0) + pts;
      }
    const order = Object.keys(wc).sort((p, q) => wc[q] - wc[p]); order.forEach((id, i) => { wcRank[id] = i + 1; });
    massIn = new Set(order.slice(0, 25));
    Object.keys(stg).filter(id => !massIn.has(id)).sort((p, q) => stg[q] - stg[p]).slice(0, 5).forEach(id => massIn.add(id));
  }
  // Autres formats : focus sur les biathlètes de mon équipe au départ, avec leur forme et l'indicateur qui compte pour ce format
  const shoot = r.format === 'individual' || r.format === 'shortIndividual';
  const HINT = { sprint: 'Course courte : chaque faute coûte un tour de pénalité', individual: 'Chaque faute coûte 1 minute : le tir décide', shortIndividual: 'Chaque faute coûte 45 secondes : le tir décide', mass: 'Seuls les 30 qualifiés prennent le départ', relay: 'Tes biathlètes courent pour leur nation', mixedRelay: 'Tes biathlètes courent pour leur nation', singleMixed: 'Tes biathlètes courent pour leur nation' };
  const team = (L.me?.roster || []).map(x => x.athlete ? { id: x.id, ...x.athlete } : null).filter(okG);
  const out = massIn ? team.filter(a => !massIn.has(a.id)).length : 0;
  const form = team.filter(a => !massIn || massIn.has(a.id)).map(a => {
    const st = L.stats[a.id] || {}, last = (st.last || []).filter(x => x.rank);
    const l3 = last.slice(0, 3), avg = l3.length ? l3.reduce((n, x) => n + (x.pts || 0), 0) / l3.length : 0;
    return { a, avg, miss: st.avgMisses, ranks: l3.map(x => x.rank), d: last.length > 1 ? last[1].rank - last[0].rank : 0 };
  }).sort((x, y) => shoot ? (x.miss ?? 99) - (y.miss ?? 99) : y.avg - x.avg).slice(0, 3);
  if (!form.length && !massIn) return '';
  const arrow = d => d > 0 ? '<span class="tr up">▲</span>' : d < 0 ? '<span class="tr down">▼</span>' : '<span class="tr eq">▶</span>';
  const right = x => shoot ? `<span class="sty-start sm">${x.miss == null ? '–' : String(x.miss).replace('.', ',')}<small>faute${x.miss > 1 ? 's' : ''}/course</small></span>`
    : massIn ? `<span class="sty-start sm">${wcRank[x.a.id] || '–'}<sup>e</sup><small>Coupe du monde</small></span>` : arrow(x.d);
  const chips = x => x.ranks.length ? x.ranks.map(k => `<i class="${k <= 3 ? 'pod' : ''}">${k}</i>`).join('') : 'Pas encore couru';
  return `<div class="sty-trend"><div class="sty-trend-h">${icon('bolt', 18)}<b>${massIn ? 'Tes qualifiés' : 'Ton équipe en forme'}</b><small>${esc(FORMATS[r.format]?.label || '')}</small></div>
    <p class="sty-hint">${esc(HINT[r.format] || '')}</p>
    <ol>${form.map(x => `<li>${avatar(x.a, 32)}<span class="grow"><b>${esc(x.a.name)} ${flag(x.a.nation)}</b><small>${chips(x)}</small></span>${right(x)}</li>`).join('')}</ol>
    ${massIn && !form.length ? '<p class="sty-hint">Aucun de tes biathlètes n\'est qualifié pour cette mass-start.</p>' : ''}
    ${out ? `<p class="sty-out">${out} de tes biathlètes ne ${out > 1 ? 'sont' : 'est'} pas qualifié${out > 1 ? 's' : ''}</p>` : ''}</div>`;
}

// Variantes « qui donnent envie » (aperçu : localStorage mpb-sty-v = affiche | duel | actions)
function pageRaceV(L, V, { ls, edit, head, rank, n, r }) {
  const me = L.me;
  const mine = (me.roster || []).map(x => x.athlete).filter(a => a && (r.gender === 'M' || r.gender === 'F' ? a.gender === r.gender : true));
  const strip = mine.length ? `<div class="sty-squad"><span class="sty-avs">${mine.slice(0, 5).map(a => avatar(a, 34)).join('')}</span><span><b>${mine.length} de tes biathlètes</b><small>au départ de cette course</small></span></div>` : '';
  const sorted = [...(L.participants || [])].sort((a, b) => (b.general || 0) - (a.general || 0));
  const i = sorted.findIndex(p => p.uid === me.uid), rival = i > 0 ? sorted[i - 1] : sorted[1];
  const predDone = !(L.pendingPred && L.pendingPred.id === r.id);
  const banner = `<div class="sty-banner"><div class="sty-photo" aria-hidden="true"><div class="dh-bg" style="${ls.bg}"></div><div class="dh-img" style="${ls.img}"></div></div>${edit}<div class="sty-race">${head}</div></div>`;
  if (V === 'affiche') return { key: 'course v-affiche', dark: true, label: 'Le Petit Globe', html: `
    <div class="sty-poster"><div class="sty-photo" aria-hidden="true"><div class="dh-bg" style="${ls.bg}"></div><div class="dh-img" style="${ls.img}"></div></div>${edit}</div>
    <div class="sty-race">${head}</div>
    <div class="sty-glass"><div><b>${rank}<sup>${rank === 1 ? 'er' : 'e'}</sup></b><small>sur ${n}</small></div><div><b>${fmtPts(me.general)}</b><small>points</small></div><div><b class="${predDone ? 'ok' : 'warn'}">${predDone ? '✓' : '!'}</b><small>${predDone ? 'prono fait' : 'prono à faire'}</small></div></div>
    ${strip}` };
  if (V === 'duel') {
    const gap = rival ? Math.abs((me.general || 0) - (rival.general || 0)) : 0;
    const ahead = rank === 1;
    const duel = rival ? `<div class="sty-duel">
      <div class="sty-duel-row"><span class="who me">${userAvatar(me, 44)}<b>Toi</b><small>${rank}<sup>${rank === 1 ? 'er' : 'e'}</sup></small></span>
        <span class="vs">${ahead ? '+' : '−'}${fmtPts(Math.round(gap * 10) / 10)}<small>pts</small></span>
        <span class="who">${userAvatar(rival, 44)}<b>${esc(rival.name)}</b><small>${rival.rank_general}<sup>${rival.rank_general === 1 ? 'er' : 'e'}</sup></small></span></div>
      <p>${ahead ? `Garde ta couronne : <b>${esc(rival.name)}</b> est à ${fmtPts(Math.round(gap * 10) / 10)} pts.` : `Il te manque <b>${fmtPts(Math.round(gap * 10) / 10)} pts</b> pour passer ${esc(rival.name)}.`}</p></div>` : '';
    return { key: 'course v-duel', label: 'Le Petit Globe', html: `${banner}<div class="sty-sheet">${duel}${trendCard(L, r)}</div>` };
  }
  const w = windOfDay(L.minigame?.day);
  const tile = (cls, ic, t, sub) => `<div class="sty-act ${cls}"><span class="ic">${ic}</span><span class="grow"><b>${t}</b><small>${sub}</small></span></div>`;
  return { key: 'course v-actions', label: 'Le Petit Globe', html: `${banner}<div class="sty-sheet"><p class="sty-kicker">Avant le départ</p>
    ${tile(predDone ? 'done' : 'todo', predDone ? icon('check', 20) : picto('star', { size: 20 }), predDone ? 'Prono enregistré' : 'Fais ton prono', predDone ? 'Tu peux encore le modifier' : 'Pronostique le podium')}
    ${tile('team', `<span class="sty-avs sm">${mine.slice(0, 3).map(a => avatar(a, 26)).join('')}</span>`, `${mine.length} biathlètes au départ`, 'Tes points se jouent ici')}
    ${L.minigame?.mine ? '' : tile('tir', picto('tir', { size: 20 }), 'Tir du jour', `Vent ${esc(w?.label || 'du jour')} · 5/5 pour gagner`)}
    </div>` };
}

export function pageTir(L) {
  const g = L.minigame;
  return { key: 'tir', label: `${picto('tir', { size: 18 })} Tir du jour`, html: `
    <div class="sty-center tir-card">
      ${picto('tir', { size: 64, chip: true, cls: 'tuto-pk' })}
      <h1>${g.special ? 'Le tir spécial' : 'Le tir du jour'}</h1>
      <p class="sty-lead">5 cibles${g.special ? ' plus petites' : ''}, un seul essai. Blanchis les 5 et gagne ${fmtPts(g.pts)} points.</p>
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
      <p class="sty-lead">Touche une ligne pour t'en occuper.</p>
      <div class="sty-alerts">${team}${pred}${swHtml}</div>
    </div>` };
}

function pageRecap(L, { force = false } = {}) {
  const ls = L.lastStage;
  // Bilan visible à chaque lancement pendant 3 jours après la fin de l'étape (bilan disponible 6 h après la dernière course)
  const showRecap = ls && (force || L.now < (ls.stage.last || 0) + 6 * 3600e3 + RECAP_DAYS * 86400e3);
  const showWeekly = L.weekly && (force || !seen(L, 'semaine', weeklyId(L)));
  if (!showRecap && !showWeekly) return null;
  let body = '';
  if (showRecap) {
    const R = ls.ranking, top = R.slice(0, 3);
    const step = (x, i) => x ? `<div class="p p${i + 1}${x.uid === L.me?.uid ? ' me' : ''}">${i === 0 && x.pts > 0 ? '<span class="crown">👑</span>' : ''}${userAvatar(x, i === 0 ? 62 : 50)}<span class="nm">${esc(x.name)}</span><div class="step"><span class="rk">${i + 1}</span><span class="pt">${fmtPts(x.pts)} pts</span></div></div>` : '<div></div>';
    body += `<h1>Bilan de ${esc(stageTitle(ls.stage))}</h1>
      <p class="sty-lead">${ls.races} course${ls.races > 1 ? 's' : ''}.${R[0]?.pts ? ` Meilleur joueur : <b>${esc(R[0].name)}</b>, ${fmtPts(R[0].pts)} points.` : ''}</p>
      ${top.length >= 2 ? `<div class="sty-podium">${step(top[1], 1)}${step(top[0], 0)}${step(top[2], 2)}</div>` : ''}
      <ol class="sty-rest">${R.slice(top.length >= 2 ? 3 : 0).map((x, k) => { const i = k + (top.length >= 2 ? 3 : 0); return `<li class="${x.uid === L.me?.uid ? 'me' : ''}"><span class="rk">${rankBadge(i + 1)}</span>${userAvatar(x, 28)}<span class="grow">${esc(x.name)}</span><b>${fmtPts(x.pts)} pts</b></li>`; }).join('')}</ol>`;
  }
  if (showWeekly) body += `<div class="sty-weekly">${weeklyCardHtml(L)}</div>`;
  return { key: 'bilan', label: showRecap ? `${picto('trophy', { size: 18 })} Étape précédente` : `${picto('star', { size: 18 })} La semaine`, html: `<div class="sty-center top">${body}</div>`,
    onShow: () => { if (showWeekly) markSeen(L, 'semaine', weeklyId(L)); } };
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
      ${picto(e.pk, { size: 64, chip: true, cls: 'tuto-pk' })}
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

// manual = ouverte depuis l'accueil : le bilan reste visible même déjà vu
function pages(L, isAdmin, manual = false) {
  return [
    pageRace(L, isAdmin),
    pageEvent(L, { force: manual }),
    L.me && !L.minigame.mine ? pageTir(L) : null,
    pageAlerts(L),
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
  try { P[i].onShow?.(); } catch (e) { console.warn(e); }
  return true;
}

export function openStory(c, { manual = false, start = null } = {}) {
  const { P, html } = storyHtml(c.L, c.state.isAdmin, manual);
  const base = dailyHandlers(c);
  let root = null;
  const locked = () => root?.classList.contains('locked');
  const next = d => { if (!root || locked()) return; if (!go(root, P, Number(root.dataset.i) + d) && d > 0) c.closeModal(); };
  c.openModal(html, {
    ...base,
    actions: {
      ...base.actions,
      'sty-next': () => next(1),
      // Pendant le tir du jour : pas de navigation (ni bouton, ni balayage) pour ne rien déclencher par erreur
      'tir-start': async el => {
        root?.classList.add('locked');
        await base.actions['tir-start'](el);
        if (!root?.querySelector('.tir, .tir-end')) root?.classList.remove('locked');   // le tir n'a pas pu démarrer
      },
    },
    mount: wrap => {
      root = wrap.querySelector('.sty');
      wrap.querySelector('.modal').classList.add('story', 'sty-dark');
      root.classList.add('dark');
      go(root, P, Math.max(0, P.findIndex(p => p.key === start)));
      root.addEventListener('tir-end', () => root.classList.remove('locked'));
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
