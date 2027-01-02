import { esc, fmtDate, fmtDateTime, fmtM, fmtPts, round1 } from '../core/utils.js';
import { FORMATS, NATIONS, STATUSES } from '../core/defaults.js';
import { icon, hostLabel, raceTitle, raceWhere, flag, empty, demoBadge, athleteName, teamName, avatar, userAvatar, rankBadge, stageTitle, stageKind, picto, foldBtn } from '../ui.js';
import { analyze, athletePoints, isRelay, relayMembers } from '../core/scoring.js';
import { RESULT_REACTIONS } from '../core/store.js';
import { bestRaceScoresCard } from './trophies.js';
import { quizResultsCard } from './quiz.js';
import { yearEndResultsCard } from './yearend.js';

// Page Résultats : la course (résultat officiel) est séparée de la ligue (points Fantasy) et des pronostics.
// Mes résultats passent toujours en premier.

const ord = n => (n === 1 ? '1er' : `${n}e`);
const pl = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;
// « 2 faute(s) » → « 2 fautes », « 0 faute(s) » → « 0 faute »
const plural = t => String(t).replace(/(\d+) ([^\s(]+)\(s\)/g, (m, n, w) => `${n} ${w}${Number(n) > 1 ? 's' : ''}`);
const hits = n => pl(n, 'bon prono', 'bons pronos');
const W = L => Number(L.settings.generalPredictionWeight || 0);
const lastName = s => String(s || '').split(' ').filter(w => w.length > 1 && w === w.toUpperCase()).join(' ') || String(s || '').split(' ').slice(-1)[0];

// Scores de la ligue sur une course : un objet par joueur, rangs Fantasy et général de la course.
function leagueOn(L, race) {
  const score = L.scores[race.id];
  if (!score) return null;
  const w = W(L);
  const list = L.participants.map(p => ({ p, u: score.users?.[p.uid] })).filter(x => x.u && (x.u.owned || x.u.predicted))
    .map(x => ({ ...x, fantasy: Number(x.u.fantasy) || 0, money: Number(x.u.predMoney) || 0, general: round1((Number(x.u.fantasy) || 0) + (Number(x.u.predMoney) || 0) * w) }));
  const rank = key => { const s = list.slice().sort((a, b) => b[key] - a[key]); list.forEach(x => { x[key + 'Rank'] = 1 + s.findIndex(y => y[key] === x[key]); }); };
  rank('fantasy'); rank('money'); rank('general');
  const meUid = L.me?.uid;
  return { score, list, me: list.find(x => x.p.uid === meUid) || null, byFantasy: list.slice().sort((a, b) => b.fantasy - a.fantasy), w };
}
const ownedList = x => Object.entries(x?.u?.owned || {}).map(([id, v]) => ({ id, v: Number(v) || 0 })).sort((a, b) => b.v - a.v);

/* ------------------------------------------------------------------ Liste */

function listView(L) {
  const stages = L.stageList.map(s => ({ ...s, done: s.races.filter(r => r.hasResult) })).filter(s => s.done.length).reverse();
  const orphan = L.raceList.filter(r => !r.stage && r.hasResult).reverse();
  const chips = r => {
    const lg = leagueOn(L, r);
    if (!lg) return '';
    const m = lg.me;
    if (!m) return `<span class="my-chips"><span class="mc r">${pl(lg.list.length, 'joueur')}</span></span>`;
    const top = m.generalRank === 1;
    return `<span class="my-chips"><span class="mc f">${fmtPts(m.fantasy)} pts</span><span class="mc p ${m.money ? '' : 'zero'}">${m.u.predicted ? fmtM(m.money, true) : 'pas de prono'}</span><span class="mc r ${top ? 'top' : ''}">${top ? picto('crown', { size: 14 }) : ''}${ord(m.generalRank)}/${lg.list.length}</span></span>`;
  };
  // Totaux de l'étape par joueur (Fantasy, pronos, général) et mon rang sur l'étape
  const stageTotals = list => {
    const tot = {};
    for (const r of list) { const lg = leagueOn(L, r); if (!lg) continue; for (const x of lg.list) { const t = tot[x.p.uid] ||= { f: 0, m: 0, g: 0, pr: false }; t.f += x.fantasy; t.m += x.money; t.g += x.general; t.pr ||= !!x.u.predicted; } }
    const me = L.me && tot[L.me.uid];
    return me ? { ...me, rank: 1 + Object.values(tot).filter(t => t.g > me.g).length, n: Object.keys(tot).length } : null;
  };
  // À l'arrivée sur la page, seule la dernière étape est développée
  const keyOf = st => st?.id || 'hors-etape';
  if (!openStages) openStages = new Set(stages[0] ? [keyOf(stages[0])] : []);
  const card = (title, sub, list, st = null) => {
    const k = keyOf(st), open = openStages.has(k);
    const t = stageTotals(list);
    const sum = !open && t ? `<span class="my-chips st-sum"><span class="mc f">${fmtPts(t.f)} pts</span><span class="mc p ${t.m ? '' : 'zero'}">${t.pr ? fmtM(t.m, true) + ' pronos' : 'pas de prono'}</span><span class="mc r ${t.rank === 1 ? 'top' : ''}">${t.rank === 1 ? picto('crown', { size: 14 }) : ''}${ord(t.rank)}/${t.n}</span></span>` : '';
    return `<div class="card stage ${st?.championship ? 'champ' : ''} ${open ? '' : 'folded'}"><div class="stage-head" data-action="stage-toggle" data-stage="${esc(k)}"><div class="grow">${st ? `<p class="stage-kind">${stageKind(st)}</p>` : ''}<h2>${title}</h2><p class="muted small">${sub}</p>${sum}</div>${foldBtn(open, 'stage-toggle', 'l\'étape')}</div>
    ${open ? `<div class="race-list">${list.slice().reverse().map(r => {
      const s = L.scores[r.id]?.summary;
      const a = s ? null : analyze(r, L.results[r.id], L.athletes);
      const w = s?.winnerId || a?.winnerId;
      const lg = leagueOn(L, r), m = lg?.me;
      const winner = w ? (isRelay(r) ? teamName(w) : athleteName(L, w)) : '—';
      return `<a class="race-row res-row rr2" href="#/resultats/${esc(r.id)}">
        ${m ? `<span class="rr-rank r${m.generalRank}">${m.generalRank === 1 ? picto('crown', { size: 16 }) : ''}<b>${m.generalRank}<sup>${m.generalRank === 1 ? 'er' : 'e'}</sup></b><small>/${lg.list.length}</small></span>` : `<div class="race-date"><b>${esc(fmtDate(r.start, { day: 'numeric' }))}</b><span>${esc(fmtDate(r.start, { month: 'short' }))}</span></div>`}
        <div class="grow"><b>${esc(raceTitle(r))}</b><span class="muted small">${esc(fmtDate(r.start, { day: 'numeric', month: 'short' }))} · ${winner}</span></div>
        ${m ? `<span class="rr-me my-chips"><span class="mc f">${fmtPts(m.fantasy)} pts</span><span class="mc p ${m.money ? '' : 'zero'}">${m.u.predicted ? fmtM(m.money, true) : 'pas de prono'}</span></span>` : ''}
        ${icon('chevron', 16)}</a>`;
    }).join('')}</div>` : ''}</div>`;
  };
  const html = stages.map(s => card(esc(stageTitle(s)), `${s.country ? flag(s.country) + ' ' + esc(NATIONS[s.country] || s.country) + ' · ' : ''}${s.done.length === s.races.length ? pl(s.races.length, 'course terminée', 'courses terminées') : `${s.done.length} sur ${pl(s.races.length, 'course')} ${s.done.length > 1 ? 'terminées' : 'terminée'}`}`, s.done, s)).join('')
    + (orphan.length ? card('Courses hors étape', '', orphan) : '');

  // Mon bilan sur la dernière étape avec des résultats
  let mine = '';
  const last = stages[0];
  if (last && L.me) {
    const tot = {};
    for (const r of last.done) { const lg = leagueOn(L, r); if (!lg) continue; for (const x of lg.list) { const t = tot[x.p.uid] ||= { f: 0, m: 0, g: 0 }; t.f += x.fantasy; t.m += x.money; t.g += x.general; } }
    const me = tot[L.me.uid];
    if (me) {
      const rank = 1 + Object.values(tot).filter(t => t.g > me.g).length;
      mine = `<div class="card me-stage"><div class="hm-top">${userAvatar(L.me, 36)}<div class="grow"><span class="hm-k">Mon étape à ${esc(stageTitle(last))}</span><b>${fmtPts(me.f)} pts Fantasy · ${fmtM(me.m, true)} pronos</b></div><span class="hm-badge">${ord(rank)} sur ${Object.keys(tot).length}</span></div></div>`;
    }
  }

  // Quiz de Noël : en haut de la page pendant la trêve, puis en bas
  // Pronos de fin d'année : en haut de la trêve à la fin janvier, puis en bas
  const ye = L.yearEnd && L.now < L.yearEnd.to + 7 * 86400e3;
  const quiz = quizResultsCard(L) + yearEndResultsCard(L), quizOnTop = !!L.quiz?.open || ye;
  return `
    <section class="page-head"><div><p class="eyebrow">Résultats ${demoBadge(L)}</p><h1>Courses terminées</h1></div></section>
    ${quizOnTop ? quiz : ''}
    ${mine}
    ${html || empty('Aucun résultat', 'Les résultats apparaissent ici dès leur saisie par l\'administrateur. L\'application n\'invente jamais de résultat.')}
    ${quizOnTop ? '' : quiz}
    ${bestRaceScoresCard(L)}`;
}

/* ------------------------------------------------------------- Pronostics */

// Choix du joueur et réalité pour une ligne de pronostic (étiquettes produites par evaluatePrediction).
function predInfo(L, race, a, pred, line) {
  const nm = id => !id ? '—' : isRelay(race) ? esc(NATIONS[id] || id) : esc(lastName(L.athletes[id]?.name || id));
  const l = line.l;
  let m;
  if ((m = /^Podium (\d)e place/.exec(l))) { const i = m[1] - 1, pick = pred?.podium?.[i]; return { pick: nm(pick), real: nm(a.podium[i]), half: line.ok && pick !== a.podium[i] }; }
  if (l === 'Podium parfait') return { pick: '', real: '' };
  if (l === 'Meilleur tireur') {
    // Nombre de fautes plutôt que la liste (souvent longue) des meilleurs tireurs
    const miss = id => { const v = a.rows.find(r => r.athleteId === id)?.misses; return v === null || v === undefined || v === '' ? null : Number(v); };
    const faults = n => n === null ? '' : `${n} faute${n > 1 ? 's' : ''}`;
    const best = (a.bestShooterIds?.length ? a.bestShooterIds : [a.bestShooterId]).filter(Boolean);
    const pm = pred?.bestShooter ? miss(pred.bestShooter) : null, bm = best.length ? miss(best[0]) : null;
    return { pick: pred?.bestShooter ? `${nm(pred.bestShooter)}${pm !== null ? ` · ${faults(pm)}` : ''}` : '—',
      real: bm !== null ? `${faults(bm)}${best.length > 1 ? ` (${best.length} biathlètes)` : ` (${nm(best[0])})`}` : best.map(nm).join(', ') || '—' };
  }
  if (l === 'Prono du perdant') {
    const v = id => { const x = a.rows.find(r => r.athleteId === id)?.misses; return x === null || x === undefined || x === '' ? null : Number(x); };
    const f = n => `${n} faute${n > 1 ? 's' : ''}`;
    const ids = a.worstShooterIds || [], pm = pred?.worstShooter ? v(pred.worstShooter) : null;
    return { pick: pred?.worstShooter ? `${nm(pred.worstShooter)}${pm !== null ? ` · ${f(pm)}` : ''}` : '—',
      real: a.worstMisses ? `${f(a.worstMisses)} (${ids.length > 1 ? `${ids.length} biathlètes` : nm(ids[0])})` : '—' };
  }
  if (l === 'Fautes du vainqueur') return { pick: esc(pred?.winnerMisses ?? '—'), real: esc(a.winnerMisses ?? '—') };
  if (l === 'Français dans le top 10') return { pick: esc(pred?.frenchTop10 ?? '—'), real: esc(a.frenchTop10 ?? '—') };
  if (l === 'Plus grosse remontée') return { pick: nm(pred?.bestComeback), real: nm(a.bestComebackId) };
  if (/^Coup de cœur/.test(l)) return { pick: nm(pred?.coupDeCoeur), real: line.void ? 'plus éligible' : 'top 10' };
  return { pick: '', real: '' };
}
const lineLabel = l => ({ 'Podium 1e place': '1re place', 'Podium 2e place': '2e place', 'Podium 3e place': '3e place', 'Français dans le top 10': 'Français top 10', 'Coup de cœur dans le top 10': 'Coup de cœur' }[l] || (/^Coup de cœur/.test(l) ? 'Coup de cœur' : l));
const lineState = (line, info) => (line.void ? 'none' : !line.ok ? 'ko' : info.half ? 'half' : 'ok');

// Une ligne de pronostic : question, choix et réalité sur deux lignes courtes, gain à droite.
function predRow(L, race, a, pred, x, who) {
  const info = predInfo(L, race, a, pred, x), st = lineState(x, info);
  const detail = x.void ? `<span>${esc(x.l)}</span>` : `${info.pick ? `<span>${who} : ${info.pick}</span>` : ''}${info.real && info.real !== info.pick ? `<span>Réel : ${info.real}</span>` : ''}${st === 'half' ? '<span class="pl-half">Sur le podium, mauvaise place</span>' : ''}`;
  return `<div class="pl-row ${st}"><span class="pl-ic">${st === 'ko' || st === 'none' ? icon('close', 14) : icon('check', 14)}</span><div class="grow"><b>${esc(lineLabel(x.l))}</b><span class="pl-d">${detail}</span></div><b class="pl-m">${x.ok ? fmtM(x.m, true) : '0'}</b></div>`;
}

function pronosTab(L, race, a, lg) {
  const preds = L.predictions?.[race.id] || {};
  const me = lg.me;
  let mine = '';
  if (me?.u.predicted) {
    const lines = me.u.predLines || [];
    mine = `<div class="card hero-prono"><div class="hm-top">${picto('tir', { size: 34, chip: true })}<div class="grow"><span class="hm-k">Mes pronos · ${ord(me.moneyRank)} de la ligue</span><b class="hm-name">${fmtM(me.money, true)}</b><span class="hm-sub2">${hits(me.u.predHits)} sur ${lines.length}</span></div></div>
      <div class="pl">${lines.map(x => predRow(L, race, a, preds[me.p.uid], x, 'Mon choix')).join('') || '<p class="muted small">Aucune ligne évaluée.</p>'}</div>
      ${lg.w ? `<p class="muted small pl-note">Au général, 1 M de pronos = ${fmtPts(lg.w)} pts : mes ${fmtM(me.money)} valent ${fmtPts(me.money * lg.w)} pts.</p>` : ''}</div>`;
  } else if (me) mine = `<div class="card"><p class="muted">Je n'avais pas fait de pronostic sur cette course.</p></div>`;

  // Les autres joueurs : une ligne par joueur, le détail se déplie
  const players = lg.list.filter(x => x.u.predicted && x !== me).sort((x, y) => y.money - x.money);
  if (!players.length) return mine + (me?.u.predicted ? '' : `<div class="card"><p class="muted small">Aucun pronostic sur cette course.</p></div>`);
  const grid = `<div class="card"><div class="card-head"><h2>${picto('tir', { size: 22 })} Les pronos de tout le monde</h2></div>
    ${players.map(x => `<details class="calc pp"><summary>${userAvatar(x.p, 26)}<span class="pp-name">${esc(x.p.name)}<small>${hits(x.u.predHits)}</small></span><b class="${x.money ? 'pos' : 'muted'}">${fmtM(x.money, true)}</b>${icon('down', 14)}</summary>
      <div class="pl">${(x.u.predLines || []).map(l => predRow(L, race, a, preds[x.p.uid], l, 'Choix')).join('')}</div></details>`).join('')}
  </div>`;
  return mine + grid;
}

/* --------------------------------------------------------------- Ma ligue */

function athleteLines(L, race, pts, id, ownedV) {
  const p = pts[id];
  if (!p) return [{ l: 'N\'a pas couru', v: 0 }];
  const lines = (p.lines || []).map(x => ({ l: x.l, v: x.v }));
  // Coefficient du format (relais × 0,6…) : montré comme une ligne, pour que le détail retombe sur le total affiché
  const k = round1((Number(p.total) || 0) - lines.reduce((t, x) => t + (Number(x.v) || 0), 0));
  if (k && p.coef && p.coef !== 1) lines.push({ l: `${FORMATS[race.format]?.label || 'Format'} : coefficient × ${fmtPts(p.coef)}`, v: k });
  const extra = round1(ownedV - (Number(p.total) || 0));
  if (extra) lines.push({ l: ownedV === 0 ? 'Équipe incomplète' : 'Bonus (stage winner, étape, Mondiaux)', v: extra });
  return lines;
}

function heroMe(L, race, lg, pts) {
  const me = lg.me;
  if (!me) return `<div class="card"><p class="muted">Je n'avais pas d'équipe ni de prono sur cette course.</p></div>`;
  const first = lg.byFantasy[0];
  const all = ownedList(me);
  const mine = all.filter(x => pts[x.id]);
  const nm = id => relayName(L, race, id);
  return `<div class="card hero-me">
    <div class="hm-top">${userAvatar(me.p, 40)}<div class="grow"><span class="hm-k">Ma course</span><b class="hm-name">${ord(me.generalRank)} sur ${lg.list.length} de la ligue</b></div>${me.generalRank <= 3 ? picto('bib' + me.generalRank, { size: 30, chip: true }) : ''}</div>
    <div class="hm-kpis">
      <div><span>Pronos</span><b class="gold">${me.u.predicted ? fmtM(me.money, true) : '—'}</b><em>${me.u.predicted ? hits(me.u.predHits) : 'pas de prono'}</em></div>
      <div><span>Au général</span><b>${fmtPts(me.general)}<small> pts</small></b><em>${ord(me.generalRank)} sur ${lg.list.length}</em></div>
    </div>
    ${me.u.incomplete ? `<p class="hm-warn">${icon('info', 14)} Équipe incomplète au départ : aucun point Fantasy sur cette course.</p>` : ''}
    ${mine.length ? `<p class="hm-sub">D'où viennent mes ${fmtPts(me.fantasy)} pts Fantasy${(c => c && c !== 1 ? ` <span class="hm-coef">format × ${fmtPts(c)}</span>` : '')(pts[mine[0]?.id]?.coef)}</p>
    <div class="hm-ath">${mine.map(x => `<details class="hm-rowd"><summary class="hm-row">${avatar(L.athletes[x.id], 30)}
      <div class="grow"><b>${nm(x.id)} ${flag(L.athletes[x.id]?.nation)}</b><span class="hm-rk">${pts[x.id]?.rank ? ord(pts[x.id].rank) : '—'}</span></div>
      <div class="right"><b>${fmtPts(x.v)}</b></div>${icon('down', 14)}</summary>
      <span class="chips">${athleteLines(L, race, pts, x.id, x.v).map(l => `<span class="chip ${l.v < 0 ? 'neg' : ''}">${esc(plural(l.l))}${l.v != null ? ` ${fmtPts(l.v, true)}` : ''}</span>`).join('')}</span></details>`).join('')}</div>` : `<p class="hm-sub">Aucun de mes biathlètes n'était engagé sur cette course.</p>`}
  </div>`;
}
const relayName = (L, race, id) => esc(L.athletes[id]?.name || id);

function leagueRanking(L, race, lg) {
  const me = lg.me;
  // Classement simple dans l'ordre, aux points du général de la course (Fantasy + pronos), ma ligne à sa place
  const rows = lg.list.slice().sort((a, b) => b.general - a.general || b.fantasy - a.fantasy);
  // Réactions emoji des autres joueurs (🔥 👏 😂 😬) : compteur sur la ligne, boutons dans le détail
  const R = L.reactions?.[race.id] || {};
  const counts = uid => { const c = {}; Object.values(R[uid] || {}).forEach(e => { c[e] = (c[e] || 0) + 1; }); return c; };
  const chips = uid => { const c = counts(uid); const k = RESULT_REACTIONS.filter(e => c[e]); return k.length ? `<span class="lr-reacts">${k.map(e => `<span>${e}${c[e] > 1 ? `<small>${c[e]}</small>` : ''}</span>`).join('')}</span>` : ''; };
  const mine = uid => R[uid]?.[L.me?.uid] || null;
  const reactBar = x => !me || x === me ? '' : `<div class="lr-react-bar"><span class="muted small">Réagir</span>${RESULT_REACTIONS.map(e => `<button type="button" class="chat-react ${mine(x.p.uid) === e ? 'on' : ''}" data-action="result-react" data-race="${esc(race.id)}" data-uid="${esc(x.p.uid)}" data-e="${e}">${e}</button>`).join('')}</div>`;
  const top = x => `<span class="rank ${x.generalRank <= 3 ? 'r' + x.generalRank : ''}">${x.generalRank}</span>${userAvatar(x.p, 28)}<b class="grow">${esc(x.p.name)}${x === me ? ' <span class="badge">moi</span>' : ''}</b>${chips(x.p.uid)}
    <span class="lr-pts"><b>${fmtPts(x.general)}</b> <span class="muted small">pts</span></span>`;
  return `<div class="card lr-compact"><div class="card-head"><h2>${icon('trophy')} La ligue sur cette course</h2><span class="muted small">Au général</span></div>
    ${rows.map(x => x === me ? `<div class="lr me"><div class="lr-top">${top(x)}</div></div>`
      : `<details class="lr" data-uid="${esc(x.p.uid)}"${openRow === x.p.uid ? ' open' : ''}><summary><div class="lr-top">${top(x)}${icon('down', 16)}</div></summary>
        <div class="lr-detail">${reactBar(x)}${ownedList(x).filter(y => L.scores[race.id].athletes?.[y.id]).map(y => `<div class="lr-a">${avatar(L.athletes[y.id], 24)}<span class="grow">${esc(L.athletes[y.id]?.name || y.id)} ${flag(L.athletes[y.id]?.nation)} <span class="muted small">${L.scores[race.id].athletes?.[y.id]?.rank ? ord(L.scores[race.id].athletes[y.id].rank) : ''}</span></span><b>${fmtPts(y.v, true)}</b></div>`).join('') || '<p class="muted small">Aucun biathlète engagé.</p>'}
        ${x.u.incomplete ? '<p class="muted small">Équipe incomplète au départ : 0 point.</p>' : ''}</div></details>`).join('')}
  </div>`;
}

/* ----------------------------------------------------------------- Course */

function courseTab(L, race, a, pts, lg) {
  const relay = isRelay(race);
  const name = id => relay ? teamName(id) : athleteName(L, id);
  const owners = ids => lg ? lg.list.filter(x => ids.some(id => x.u.owned?.[id] !== undefined)) : [];
  const myIds = new Set(Object.keys(lg?.me?.u.owned || {}));
  const rows = a.rows.map(r => {
    const ids = relay ? relayMembers(r) : [r.athleteId];
    const mine = ids.some(id => myIds.has(id));
    const p = ids.length ? pts[ids[0]]?.total : null;
    const ath = relay ? null : L.athletes[r.athleteId];
    const isShoot = !relay && (a.bestShooterIds || [a.bestShooterId]).includes(r.athleteId);
    return `<div class="rcl ${mine ? 'me' : ''}">${r.status === 'OK' ? rankBadge(r.rank) : `<span class="badge muted-b" title="${esc(STATUSES[r.status] || '')}">${esc(r.status)}</span>`}
      ${relay ? `<span class="pod-flag sm rcl-flag">${flag(r.nation)}</span>` : ''}
      <div class="grow nm"><b>${relay ? esc(NATIONS[r.nation] || r.nation) : name(r.athleteId)}</b><span class="muted small">${relay ? esc(ids.map(id => lastName(L.athletes[id]?.name || id)).join(', ')) : `${flag(ath?.nation || r.nation)} ${esc(r.time || '—')}`}</span></div>
      <span class="f ${r.misses === 0 || isShoot ? 'pos' : ''}">${r.misses ?? '—'}</span><b class="p">${p != null ? fmtPts(p) : '—'}</b>${(o => `<span class="owners own">${o.slice(0, o.length > 3 ? 2 : 3).map(x => userAvatar(x.p, 18)).join('')}${o.length > 3 ? `<span class="more">+${o.length - 2}</span>` : ''}</span>`)(owners(ids))}</div>`;
  }).join('');
  const table = `<div class="card"><div class="card-head"><h2>Classement complet</h2><span class="muted small">${a.rows.length} ${relay ? 'équipes' : 'biathlètes'}</span></div>
    <div class="rl-head"><span>Rang</span><span class="grow">${relay ? 'Nation' : 'Biathlète'}</span><span>${relay ? 'Pioches' : 'Fautes'}</span><span>Pts</span><span class="own">Ligue</span></div>
    ${rows}
    <p class="muted small">${lg?.me ? 'Lignes surlignées : mes biathlètes. ' : ''}Pastilles : joueurs de la ligue qui les avaient au départ. Pts = points Fantasy du biathlète.</p></div>`;
  return table;
}

/* ----------------------------------------------------------------- Détail */

function detailView(L, race, params) {
  const result = L.results[race.id];
  const score = L.scores[race.id];
  const a = analyze(race, result, L.athletes);
  const pts = score?.athletes || athletePoints(race, a, L.scoring);
  const lg = leagueOn(L, race);
  const tab = ['ligue', 'pronos', 'course'].includes(params[1]) ? params[1] : (lg ? 'ligue' : 'course');

  const header = `<a class="back" href="#/resultats">${icon('back', 18)} Résultats</a>
    <section class="page-head"><div><p class="eyebrow">Résultat ${demoBadge(L)}</p><h1>${esc(raceTitle(race))}</h1><p class="muted">${raceWhere(race)} · ${esc(fmtDateTime(race.start))}</p></div></section>`;
  const hints = `${race.provisional ? `<p class="hint warn">${icon('info', 15)} Résultats non encore officialisés par l'IBU : les points se mettront à jour automatiquement en cas de changement.</p>` : ''}
    ${result && result.source !== 'ibu' && result.source !== 'demo' && L.feed ? `<p class="hint">${icon('edit', 15)} Résultat saisi ou corrigé manuellement par l'administrateur.</p>` : ''}
    ${result?.source === 'demo' ? `<p class="hint">${icon('info', 15)} Résultat <b>fictif</b> (données de démonstration).</p>` : ''}
    ${score?.boost ? `<p class="hint">${icon('bolt', 15)} Course bonifiée : Fantasy × ${fmtPts(score.boost.fantasy || 1)}, pronos × ${fmtPts(score.boost.pred || 1)}${score.boost.home ? ` · ${esc(hostLabel(score.boost.home.nation))} à domicile × ${fmtPts(score.boost.home.coef)}` : ''}.</p>` : ''}`;
  if (!a.hasData) return header + empty('Pas encore de résultat', 'Les résultats de cette course n\'ont pas encore été saisis.');

  const base = `#/resultats/${encodeURIComponent(race.id)}`;
  const tabs = lg ? `<div class="seg tabs res-tabs">${[['ligue', 'Ma ligue'], ['pronos', 'Pronos'], ['course', 'Course']].map(([k, l]) => `<a class="${k === tab ? 'active' : ''}" href="${base}/${k}">${l}</a>`).join('')}</div>` : '';

  let body;
  if (!lg || tab === 'course') body = courseTab(L, race, a, pts, lg);
  else if (tab === 'pronos') body = pronosTab(L, race, a, lg);
  else body = heroMe(L, race, lg, pts) + leagueRanking(L, race, lg);
  return header + tabs + hints + body;
}

let openStages = null; // étapes développées (remis à zéro à chaque arrivée sur la page)
let openRow = null;   // ligne de la ligue dépliée (gardée ouverte quand une réaction redessine la page)
export default {
  actions: {
    'stage-toggle': (el, c) => { const k = el.dataset.stage || el.closest('[data-stage]')?.dataset.stage; if (!k || !openStages) return; openStages.has(k) ? openStages.delete(k) : openStages.add(k); c.rerender(); },
    'result-react': (el, c) => { openRow = el.dataset.uid; c.store.reactResult(el.dataset.race, el.dataset.uid, el.dataset.e).catch(e => c.toast(e.message, 'error')); },
  },
  // Arrivée depuis une autre page : seule la dernière étape est développée ; retour depuis une course : on garde l'état
  enter() { if (!/^#\/resultats\//.test(document.getElementById('main')?.dataset.route || '')) openStages = null; },
  render({ L }, params) {
    const id = params[0];
    if (id) {
      const race = L.raceList.find(r => r.id === id);
      if (!race) return `<a class="back" href="#/resultats">${icon('back', 18)} Résultats</a>${empty('Course introuvable')}`;
      return detailView(L, race, params);
    }
    return listView(L);
  },
  mount(root) {
    root.querySelectorAll('details.lr[data-uid]').forEach(d => d.addEventListener('toggle', () => { if (d.open) openRow = d.dataset.uid; else if (openRow === d.dataset.uid) openRow = null; }));
  },
};
