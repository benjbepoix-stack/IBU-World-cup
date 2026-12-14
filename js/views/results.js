import { esc, fmtDate, fmtDateTime, fmtM, fmtPts, round1 } from '../core/utils.js';
import { NATIONS, STATUSES } from '../core/defaults.js';
import { icon, hostLabel, raceTitle, raceWhere, raceStatus, flag, empty, demoBadge, athleteName, teamName, avatar, userAvatar, rankBadge, raceImg, stageTitle, stageKind, picto } from '../ui.js';
import { analyze, athletePoints, isRelay, relayMembers } from '../core/scoring.js';
import { RESULT_REACTIONS } from '../core/store.js';

// Page Résultats : la course (résultat officiel) est séparée de la ligue (points Fantasy) et des pronostics.
// Mes résultats passent toujours en premier ; chaque joueur peut être comparé à moi (face-à-face).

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

// Classement général de la Coupe du monde (points), en bas de la liste : top 10, top 30 en dépliant.
let wcG = 'M', wcOpen = false;
function wcCard(L) {
  const st = L.wcStandings;
  const tabs = ['M', 'F'].filter(g => st?.[g]?.length);
  if (!tabs.length) return '';
  const cur = tabs.includes(wcG) ? wcG : tabs[0];
  const pts = st.pts || {};
  const panel = g => { const list = st[g], lead = pts[list[0]] || 0;
    return `<ol class="ls-list ls-panel" data-g="${g}" ${g === cur ? '' : 'hidden'}>${list.slice(0, 30).map((id, i) => { const a = L.athletes[id];
      return `<li class="ls-row${i >= 10 ? ' ls-x' : ''}"><span class="ls-rank">${i + 1}</span><span class="ls-name">${a?.nation ? flag(a.nation) + ' ' : ''}${athleteName(L, id)}</span>${pts[id] != null ? `<span class="ls-pts"><b>${fmtPts(pts[id])}<i> pts</i></b>${i && lead ? `<small>−${fmtPts(lead - pts[id])}</small>` : ''}</span>` : ''}</li>`; }).join('')}</ol>`; };
  const long = tabs.some(g => st[g].length > 10);
  return `<div class="card wc-card"><div class="card-head"><h2>${icon('trophy')} Classement général de la Coupe du monde</h2></div>
    <div class="ls ${wcOpen ? 'open' : ''}">${tabs.length > 1 ? `<div class="ls-head"><div class="seg sm">${tabs.map(g => `<button type="button" class="${g === cur ? 'active' : ''}" data-action="wc-g" data-v="${g}">${g === 'M' ? 'Hommes' : 'Femmes'}</button>`).join('')}</div></div>` : ''}
    ${tabs.map(panel).join('')}
    ${long ? `<button type="button" class="ls-more" data-action="wc-more" aria-expanded="${wcOpen}"><span>${wcOpen ? 'Réduire' : 'Voir le top 30'}</span>${icon('down', 14)}</button>` : ''}</div>
    <p class="muted small">${st.final ? 'Classement final' : 'Classement provisoire'} · mis à jour après chaque course.</p></div>`;
}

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
  const card = (title, sub, list, st = null) => `<div class="card stage ${st?.championship ? 'champ' : ''}"><div class="stage-head"><div>${st ? `<p class="stage-kind">${stageKind(st)}</p>` : ''}<h2>${title}</h2><p class="muted small">${sub}</p></div></div>
    <div class="race-list">${list.slice().reverse().map(r => {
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
    }).join('')}</div></div>`;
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

  return `
    <section class="page-head"><div><p class="eyebrow">Résultats ${demoBadge(L)}</p><h1>Courses terminées</h1></div></section>
    ${mine}
    ${html || empty('Aucun résultat', 'Les résultats apparaissent ici dès leur saisie par l\'administrateur. L\'application n\'invente jamais de résultat.')}
    ${wcCard(L)}`;
}

/* ------------------------------------------------------------- Pronostics */

// Choix du joueur et réalité pour une ligne de pronostic (étiquettes produites par evaluatePrediction).
function predInfo(L, race, a, pred, line) {
  const nm = id => !id ? '—' : isRelay(race) ? esc(NATIONS[id] || id) : esc(lastName(L.athletes[id]?.name || id));
  const l = line.l;
  let m;
  if ((m = /^Podium (\d)e place/.exec(l))) { const i = m[1] - 1, pick = pred?.podium?.[i]; return { pick: nm(pick), real: nm(a.podium[i]), half: line.ok && pick !== a.podium[i] }; }
  if ((m = /^Top 5 : (\d)e place/.exec(l))) { const i = m[1] - 1, pick = pred?.top5?.[i]; return { pick: nm(pick), real: nm(a.top5[i]), half: line.ok && pick !== a.top5[i] }; }
  if (l === 'Podium parfait') return { pick: '', real: '' };
  if (l === 'Vainqueur') return { pick: nm(pred?.winner), real: nm(a.winnerId) };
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
  if (l === 'Meilleur temps de ski') return { pick: nm(pred?.bestSki), real: nm(a.bestSkiId) };
  if (l === 'Fautes du vainqueur') return { pick: esc(pred?.winnerMisses ?? '—'), real: esc(a.winnerMisses ?? '—') };
  if (l === 'Français dans le top 10') return { pick: esc(pred?.frenchTop10 ?? '—'), real: esc(a.frenchTop10 ?? '—') };
  if (l === 'Plus grosse remontée') return { pick: nm(pred?.bestComeback), real: nm(a.bestComebackId) };
  if (/^Coup de cœur/.test(l)) return { pick: nm(pred?.coupDeCoeur), real: line.void ? 'plus éligible' : 'top 10' };
  return { pick: '', real: '' };
}
const lineKey = l => (/^Coup de cœur/.test(l) ? 'Coup de cœur' : l);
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
  const idle = all.length - mine.length;
  const nm = id => relayName(L, race, id);
  return `<div class="card hero-me">
    <div class="hm-top">${userAvatar(me.p, 40)}<div class="grow"><span class="hm-k">Ma course</span><b class="hm-name">${ord(me.generalRank)} sur ${lg.list.length} de la ligue</b></div>${me.generalRank <= 3 ? picto('bib' + me.generalRank, { size: 30, chip: true }) : ''}</div>
    <div class="hm-kpis">
      <div><span>Fantasy</span><b>${fmtPts(me.fantasy)}<small> pts</small></b><em>${ord(me.fantasyRank)} sur ${lg.list.length}</em></div>
      <div><span>Pronos</span><b class="gold">${me.u.predicted ? fmtM(me.money, true) : '—'}</b><em>${me.u.predicted ? hits(me.u.predHits) : 'pas de prono'}</em></div>
      <div><span>Au général</span><b>${fmtPts(me.general)}<small> pts</small></b><em>${ord(me.generalRank)} sur ${lg.list.length}</em></div>
    </div>
    ${me.u.incomplete ? `<p class="hm-warn">${icon('info', 14)} Équipe incomplète au départ : aucun point Fantasy sur cette course.</p>` : ''}
    ${mine.length ? `<p class="hm-sub">D'où viennent mes ${fmtPts(me.fantasy)} pts Fantasy${(c => c && c !== 1 ? ` <span class="hm-coef">format × ${fmtPts(c)}</span>` : '')(pts[mine[0]?.id]?.coef)}</p>
    <div class="hm-ath">${mine.map(x => `<details class="hm-rowd"><summary class="hm-row">${avatar(L.athletes[x.id], 30)}
      <div class="grow"><b>${nm(x.id)} ${flag(L.athletes[x.id]?.nation)}</b><span class="hm-rk">${pts[x.id]?.rank ? ord(pts[x.id].rank) : '—'}</span></div>
      <div class="right"><b>${fmtPts(x.v)}</b></div>${icon('down', 14)}</summary>
      <span class="chips">${athleteLines(L, race, pts, x.id, x.v).map(l => `<span class="chip ${l.v < 0 ? 'neg' : ''}">${esc(plural(l.l))}${l.v != null ? ` ${fmtPts(l.v, true)}` : ''}</span>`).join('')}</span></details>`).join('')}</div>${idle ? `<p class="hm-idle">${idle > 1 ? `${idle} biathlètes de mon équipe n'étaient pas au départ` : '1 biathlète de mon équipe n\'était pas au départ'}</p>` : ''}` : `<p class="hm-sub">Aucun de mes biathlètes n'était engagé sur cette course.</p>`}
  </div>`;
}
const relayName = (L, race, id) => esc(L.athletes[id]?.name || id);

function insights(L, race, lg) {
  const me = lg.me;
  if (!me || lg.list.length < 2) return '';
  const nm = id => esc(lastName(L.athletes[id]?.name || id));
  const myIds = new Set(Object.keys(me.u.owned || {}));
  const out = [];
  const first = lg.byFantasy[0];
  if (first && first !== me && first.fantasy > me.fantasy) {
    const theirs = ownedList(first).filter(x => !myIds.has(x.id) && x.v > 0).slice(0, 2);
    const shared = ownedList(first).filter(x => myIds.has(x.id) && x.v > 0).slice(0, 2);
    out.push(['up', icon('arrow', 14), `${esc(first.p.name)} prend ${fmtPts(first.fantasy - me.fantasy)} pts de plus que moi en Fantasy`,
      `${theirs.length ? `${theirs.map(x => `${nm(x.id)} (${fmtPts(x.v, true)})`).join(' et ')} ${theirs.length > 1 ? 'ne sont pas' : 'n\'est pas'} dans mon équipe.` : ''}${shared.length ? ` En commun : ${shared.map(x => nm(x.id)).join(', ')}.` : ''}`]);
  } else if (first === me && lg.byFantasy[1]) {
    const second = lg.byFantasy[1];
    const own = ownedList(me).filter(x => x.v > 0 && !lg.list.some(y => y !== me && y.u.owned?.[x.id] !== undefined))[0];
    out.push(['gold', picto('crown', { size: 16 }), `Meilleur score Fantasy de la ligue, ${fmtPts(me.fantasy - second.fantasy)} pts devant ${esc(second.p.name)}`,
      own ? `${nm(own.id)} (${fmtPts(own.v, true)}) : personne d'autre ne l'avait.` : '']);
  }
  // Pronos : ma meilleure ligne, en signalant si j'étais seul
  const preds = L.predictions?.[race.id] || {};
  const best = (me.u.predLines || []).filter(l => l.ok).sort((x, y) => y.m - x.m)[0];
  if (best) {
    const alone = !lg.list.some(y => y !== me && (y.u.predLines || []).some(l => l.ok && lineKey(l.l) === lineKey(best.l)));
    const info = predInfo(L, race, analyze(race, L.results[race.id], L.athletes), preds[me.p.uid], best);
    out.push(['ok', icon('check', 14), `Mon prono « ${esc(lineLabel(best.l))} »${info.pick ? ` (${info.pick})` : ''} a payé : ${fmtM(best.m, true)}`, alone ? 'Je suis le seul de la ligue à l\'avoir trouvé.' : '']);
  }
  // Vainqueur au général différent du meilleur score Fantasy : les pronos ont fait la différence
  const g = lg.list.slice().sort((x, y) => y.general - x.general)[0];
  if (lg.w && g && first && g !== first && g.money > 0) out.push(['gold', picto('crown', { size: 16 }), `${g === me ? 'Je gagne' : `${esc(g.p.name)} gagne`} la course au général`, `Ses pronos (${fmtM(g.money, true)}) valent ${fmtPts(g.money * lg.w)} pts, plus que l'écart Fantasy.`.replace('Ses', g === me ? 'Mes' : 'Ses')]);
  if (!out.length) return '';
  return `<div class="card insights"><div class="card-head"><h2>${picto('aim', { size: 22 })} Ce qui a fait la différence</h2></div>
    <ul class="ins">${out.map(([c, ic, t, s]) => `<li><span class="ins-ic ${c}">${ic}</span><div><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div></li>`).join('')}</ul></div>`;
}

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
        ${x.u.incomplete ? '<p class="muted small">Équipe incomplète au départ : 0 point.</p>' : ''}
        ${me ? `<a class="btn sm ghost duel-btn" href="#/resultats/${esc(race.id)}/duel/${esc(x.p.uid)}">${picto('duo', { size: 18 })} Face-à-face avec ${esc(x.p.name)}</a>` : ''}</div></details>`).join('')}
  </div>`;
}

/* ------------------------------------------------------------ Face-à-face */

function duelView(L, race, lg, uid) {
  const me = lg.me, o = lg.list.find(x => x.p.uid === uid);
  if (!me || !o) return `<div class="card"><p class="muted">Face-à-face indisponible pour ce joueur.</p></div>`;
  const ran = id => !!L.scores[race.id].athletes?.[id];
  const mine = ownedList(me).filter(x => ran(x.id)), theirs = ownedList(o).filter(x => ran(x.id));
  const oIds = new Set(theirs.map(x => x.id)), myIds = new Set(mine.map(x => x.id));
  const shared = mine.filter(x => oIds.has(x.id));
  const onlyMe = mine.filter(x => !oIds.has(x.id)), onlyO = theirs.filter(x => !myIds.has(x.id));
  const sum = l => round1(l.reduce((s, x) => s + x.v, 0));
  const nm = id => esc(lastName(L.athletes[id]?.name || id));
  const side = (l, cls) => l.map(x => `<div class="d-a ${cls}">${avatar(L.athletes[x.id], 26)}<div class="grow"><b>${nm(x.id)}</b><span class="muted small">${L.scores[race.id].athletes?.[x.id]?.rank ? ord(L.scores[race.id].athletes[x.id].rank) : '—'}</span></div><b>${fmtPts(x.v, true)}</b></div>`).join('') || '<p class="muted small">—</p>';
  const a = analyze(race, L.results[race.id], L.athletes), preds = L.predictions?.[race.id] || {};
  const keys = [];
  [me, o].forEach(x => (x.u.predLines || []).forEach(l => { const k = lineKey(l.l); if (!keys.includes(k)) keys.push(k); }));
  const pc = (x, k) => { const line = (x.u.predLines || []).find(l => lineKey(l.l) === k); if (!line) return '<span class="muted">—</span>';
    const info = predInfo(L, race, a, preds[x.p.uid], line), st = lineState(line, info);
    return `<span class="${st}">${info.pick && info.pick !== '—' ? info.pick + ' ' : ''}${st === 'ko' || st === 'none' ? '✕' : '+' + fmtPts(line.m)}</span>`; };
  const others = lg.list.filter(x => x !== me);
  return `<div class="card duel"><div class="card-head"><h2>${picto('duo', { size: 22 })} Face-à-face</h2>
      <div class="sel">${userAvatar(o.p, 22)}<select data-duel="${esc(race.id)}">${others.map(x => `<option value="${esc(x.p.uid)}" ${x === o ? 'selected' : ''}>${esc(x.p.name)}</option>`).join('')}</select>${icon("down", 14)}</div></div>
    <div class="d-score"><div>${userAvatar(me.p, 44)}<b>Moi</b><strong>${fmtPts(me.general)}</strong></div><span class="vs">au général<br><b class="${me.general >= o.general ? 'pos' : 'neg'}">${fmtPts(me.general - o.general, true)}</b></span><div>${userAvatar(o.p, 44)}<b>${esc(o.p.name)}</b><strong>${fmtPts(o.general)}</strong></div></div>
    <div class="d-bar"><span style="flex:${Math.max(1, me.general)}"></span><span style="flex:${Math.max(1, o.general)}"></span></div>
    <div class="d-why"><span>Fantasy <b class="${me.fantasy >= o.fantasy ? 'pos' : 'neg'}">${fmtPts(me.fantasy - o.fantasy, true)}</b></span>${lg.w ? `<span>Pronos <b class="${me.money >= o.money ? 'pos' : 'neg'}">${fmtPts((me.money - o.money) * lg.w, true)}</b> <em>(${fmtM(me.money - o.money, true)})</em></span>` : ''}</div>
    ${shared.length ? `<h3>En commun <span class="muted small">s'annulent</span></h3><div class="d-shared">${shared.map(x => `<span class="chip">${avatar(L.athletes[x.id], 20)} ${nm(x.id)} ${fmtPts(x.v, true)}</span>`).join('')}</div>` : ''}
    <h3>La différence Fantasy <span class="muted small">${fmtPts(sum(onlyMe))} contre ${fmtPts(sum(onlyO))}</span></h3>
    <div class="d-cols"><div>${side(onlyMe, 'mine')}<div class="d-tot">${fmtPts(sum(onlyMe))}</div></div><div>${side(onlyO, 'theirs')}<div class="d-tot">${fmtPts(sum(onlyO))}</div></div></div>
    ${keys.length ? `<h3>Pronos <span class="muted small">${me.u.predicted ? fmtM(me.money, true) : '—'} contre ${o.u.predicted ? fmtM(o.money, true) : '—'}</span></h3>
    <div class="d-pr">${keys.map(k => `<div class="d-pr-row"><span>${pc(me, k)}</span><em>${esc(lineLabel(k))}</em><span>${pc(o, k)}</span></div>`).join('')}</div>` : ''}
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
  const tab = ['ligue', 'pronos', 'course', 'duel'].includes(params[1]) ? params[1] : (lg ? 'ligue' : 'course');

  const header = `<a class="back" href="#/resultats">${icon('back', 18)} Résultats</a>
    <section class="page-head"><div><p class="eyebrow">Résultat ${demoBadge(L)}</p><h1>${esc(raceTitle(race))}</h1><p class="muted">${raceWhere(race)} · ${esc(fmtDateTime(race.start))}</p></div></section>`;
  const hints = `${race.provisional ? `<p class="hint warn">${icon('info', 15)} Résultats non encore officialisés par l'IBU : les points se mettront à jour automatiquement en cas de changement.</p>` : ''}
    ${result && result.source !== 'ibu' && result.source !== 'demo' && L.feed ? `<p class="hint">${icon('edit', 15)} Résultat saisi ou corrigé manuellement par l'administrateur.</p>` : ''}
    ${result?.source === 'demo' ? `<p class="hint">${icon('info', 15)} Résultat <b>fictif</b> (données de démonstration).</p>` : ''}
    ${score?.boost ? `<p class="hint">${icon('bolt', 15)} Course bonifiée : Fantasy × ${fmtPts(score.boost.fantasy || 1)}, pronos × ${fmtPts(score.boost.pred || 1)}${score.boost.home ? ` · ${esc(hostLabel(score.boost.home.nation))} à domicile × ${fmtPts(score.boost.home.coef)}` : ''}.</p>` : ''}`;
  if (!a.hasData) return header + empty('Pas encore de résultat', 'Les résultats de cette course n\'ont pas encore été saisis.');

  const base = `#/resultats/${encodeURIComponent(race.id)}`;
  const tabs = lg ? `<div class="seg tabs res-tabs">${[['ligue', 'Ma ligue'], ['pronos', 'Pronos'], ['course', 'Course']].map(([k, l]) => `<a class="${k === tab || (tab === 'duel' && k === 'ligue') ? 'active' : ''}" href="${base}/${k}">${l}</a>`).join('')}</div>` : '';

  let body;
  if (!lg || tab === 'course') body = courseTab(L, race, a, pts, lg);
  else if (tab === 'pronos') body = pronosTab(L, race, a, lg);
  else if (tab === 'duel') body = `<a class="back dark" href="${base}/ligue">${icon('back', 16)} La ligue sur cette course</a>` + duelView(L, race, lg, params[2]);
  else body = heroMe(L, race, lg, pts) + insights(L, race, lg) + leagueRanking(L, race, lg);
  return header + tabs + hints + body;
}

let openRow = null;   // ligne de la ligue dépliée (gardée ouverte quand une réaction redessine la page)
export default {
  actions: {
    'wc-g': el => { wcG = el.dataset.v; const box = el.closest('.ls');
      box.querySelectorAll('.seg button').forEach(b => b.classList.toggle('active', b === el));
      box.querySelectorAll('.ls-panel').forEach(p => { p.hidden = p.dataset.g !== wcG; }); },
    'wc-more': el => { wcOpen = !wcOpen; el.closest('.ls').classList.toggle('open', wcOpen);
      el.setAttribute('aria-expanded', wcOpen); el.firstElementChild.textContent = wcOpen ? 'Réduire' : 'Voir le top 30'; },
    'result-react': (el, c) => { openRow = el.dataset.uid; c.store.reactResult(el.dataset.race, el.dataset.uid, el.dataset.e).catch(e => c.toast(e.message, 'error')); },
  },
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
    root.querySelector('[data-duel]')?.addEventListener('change', e => {
      location.hash = `#/resultats/${encodeURIComponent(e.target.dataset.duel)}/duel/${encodeURIComponent(e.target.value)}`;
    });
  },
};
