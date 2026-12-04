import { esc, fmtDate, fmtDateTime, fmtM, fmtPts } from '../core/utils.js';
import { NATIONS, STATUSES } from '../core/defaults.js';
import { icon, formatTag, genderTag, raceTitle, raceWhere, raceStatus, flag, empty, demoBadge, athleteName, teamName, avatar, rankBadge, stat, raceImg, stageTitle, stageKind, picto } from '../ui.js';
import { analyze, athletePoints, isRelay, relayMembers } from '../core/scoring.js';

function listView(L) {
  const stages = L.stageList.map(s => ({ ...s, done: s.races.filter(r => r.hasResult) })).filter(s => s.done.length).reverse();
  const orphan = L.raceList.filter(r => !r.stage && r.hasResult).reverse();
  const card = (title, sub, list, st = null) => `<div class="card stage ${st?.championship ? 'champ' : ''}"><div class="stage-head"><div>${st ? `<p class="stage-kind">${stageKind(st)}</p>` : ''}<h2>${title}</h2><p class="muted small">${sub}</p></div></div>
    <div class="race-list">${list.slice().reverse().map(r => {
      const s = L.scores[r.id]?.summary;
      const a = s ? null : analyze(r, L.results[r.id], L.athletes);
      const w = s?.winnerId || a?.winnerId;
      // Meilleurs joueurs de la ligue sur la course (points Fantasy et pronostic)
      const us = Object.entries(L.scores[r.id]?.users || {}).map(([uid, u]) => ({ p: L.participants.find(x => x.uid === uid), u })).filter(x => x.p);
      const bestF = us.slice().sort((x, y) => y.u.fantasy - x.u.fantasy)[0];
      const bestP = us.filter(x => x.u.predMoney > 0).sort((x, y) => y.u.predMoney - x.u.predMoney)[0];
      const league = bestF && bestF.u.fantasy > 0 ? `<span class="race-best"><span>${picto('crown', { size: 15 })} <b>${esc(bestF.p.name)}</b> ${fmtPts(bestF.u.fantasy)} pts</span>${bestP ? `<span>${picto('tir', { size: 15 })} <b>${esc(bestP.p.name)}</b> ${fmtM(bestP.u.predMoney, true)}</span>` : ''}</span>` : '';
      return `<a class="race-row" href="#/resultats/${esc(r.id)}">
        <div class="race-date"><b>${esc(fmtDate(r.start, { day: 'numeric' }))}</b><span>${esc(fmtDate(r.start, { month: 'short' }))}</span></div>
        <span class="race-thumb">${raceImg(r)}</span>
        <div class="grow"><span class="row wrap gap-s">${formatTag(r)} ${genderTag(r.gender)}</span><b>${esc(raceTitle(r))}</b><span class="muted small">Vainqueur : ${w ? (isRelay(r) ? teamName(w) : athleteName(L, w)) : '—'}</span>${league}<span class="race-status-m">${raceStatus(r, L.now)}</span></div>
        <div class="right">${raceStatus(r, L.now)}</div></a>`;
    }).join('')}</div></div>`;
  const html = stages.map(s => card(esc(stageTitle(s)), `${s.country ? flag(s.country) + ' ' + esc(NATIONS[s.country] || s.country) + ' · ' : ''}${s.done.length}/${s.races.length} course(s) terminée(s)`, s.done, s)).join('')
    + (orphan.length ? card('Courses hors étape', '', orphan) : '');

  // Historique de toutes les étapes
  const hist = L.stageList.map(s => {
    const done = s.races.filter(r => r.validated).length;
    return `<tr><td><b>${esc(stageTitle(s))}</b> ${s.country ? flag(s.country) : ''}<br><span class="muted small">${stageKind(s)}</span></td><td>${esc(fmtDate(s.first, { day: 'numeric', month: 'short' }))}</td><td class="num">${done}/${s.races.length}</td><td>${done === s.races.length && s.races.length ? '<span class="badge ok">Terminée</span>' : done ? '<span class="badge warn">En cours</span>' : '<span class="badge">À venir</span>'}</td></tr>`;
  }).join('');
  return `
    <section class="page-head"><div><p class="eyebrow">Résultats ${demoBadge(L)}</p><h1>Courses terminées</h1></div></section>
    ${html || empty('Aucun résultat', 'Les résultats apparaissent ici dès leur saisie par l\'administrateur. L\'application n\'invente jamais de résultat.')}
    ${L.stageList.length ? `<div class="card"><div class="card-head"><h2>${icon('calendar')} Historique des étapes</h2></div><div class="table-wrap"><table class="table"><thead><tr><th>Étape</th><th>Début</th><th class="num">Validées</th><th>Statut</th></tr></thead><tbody>${hist}</tbody></table></div></div>` : ''}`;
}

function detailView(L, race) {
  const result = L.results[race.id];
  const score = L.scores[race.id];
  const a = analyze(race, result, L.athletes);
  const pts = score?.athletes || athletePoints(race, a, L.scoring);
  const relay = isRelay(race);
  const name = id => relay ? teamName(id) : athleteName(L, id);

  const header = `<a class="back" href="#/resultats">${icon('back', 18)} Résultats</a>
    <section class="page-head"><div><p class="eyebrow">${formatTag(race)} ${genderTag(race.gender)} ${demoBadge(L)}</p><h1>${esc(raceTitle(race))}</h1><p class="muted">${raceWhere(race)} · ${esc(fmtDateTime(race.start))}</p></div></section>
    ${race.provisional ? `<p class="hint warn">${icon('info', 15)} Résultats non encore officialisés par l'IBU : les points se mettront à jour automatiquement en cas de changement.</p>` : ''}
    ${result?.source === 'ibu' ? `<p class="hint">${icon('check', 15)} Résultats officiels importés automatiquement. Points Fantasy et gains calculés automatiquement.</p>` : ''}
    ${result && result.source !== 'ibu' && result.source !== 'demo' && L.feed ? `<p class="hint">${icon('edit', 15)} Résultat saisi ou corrigé manuellement par l'administrateur.</p>` : ''}
    ${result?.source === 'demo' ? `<p class="hint">${icon('info', 15)} Résultat <b>fictif</b> (données de démonstration).</p>` : ''}`;
  if (!a.hasData) return header + empty('Pas encore de résultat', 'Les résultats de cette course n\'ont pas encore été saisis.');

  const tiles = `<div class="stats-grid">
    ${stat(relay ? 'Nation victorieuse' : 'Vainqueur', a.winnerId ? name(a.winnerId) : '—', a.winnerMisses !== null ? `${a.winnerMisses} faute(s)` : '', 'red')}
    ${relay ? stat('Podium', a.podium.map(x => x ? flag(x) : '—').join(' '), '') : stat('Meilleur temps de ski', a.bestSkiId ? name(a.bestSkiId) : '—', '', 'blue')}
    ${relay ? stat('Équipes classées', a.finished.length, '') : stat(a.bestShooterIds.length > 1 ? 'Meilleurs tireurs (ex-aequo)' : 'Meilleur tireur', a.bestShooterIds.length ? a.bestShooterIds.map(name).join(', ') : '—', a.bestShooterIds.length > 1 ? `${a.finished.find(r => r.athleteId === a.bestShooterIds[0])?.misses ?? 0} faute(s)` : '')}
    ${relay ? '' : stat('Français dans le top 10', a.frenchTop10 ?? '—', '')}
  </div>`;

  const rowsHtml = a.rows.map(r => {
    if (relay) {
      const members = relayMembers(r);
      const p = members.length ? pts[members[0]]?.total : null;
      return `<tr><td>${r.status === 'OK' ? rankBadge(r.rank) : `<span class="badge muted-b">${esc(r.status)}</span>`}</td>
        <td><b>${teamName(r.nation)}</b><br><span class="muted small">${members.map(id => esc(L.athletes[id]?.name || id)).join(', ') || '—'}</span></td>
        <td class="num">${esc(r.time || '—')}</td><td class="num">${r.penalties ?? '—'}</td><td class="num">${r.misses ?? '—'}</td><td class="num"><b>${p !== null && p !== undefined ? fmtPts(p) : '—'}</b></td></tr>`;
    }
    const ath = L.athletes[r.athleteId];
    const isSki = a.bestSkiId === r.athleteId, isShoot = a.bestShooterIds.includes(r.athleteId);
    return `<tr><td>${r.status === 'OK' ? rankBadge(r.rank) : `<span class="badge muted-b" title="${esc(STATUSES[r.status] || '')}">${esc(r.status)}</span>`}</td>
      <td><span class="cell-ath">${avatar(ath, 28)}<span><b>${athleteName(L, r.athleteId)}</b><span class="muted small"> ${flag(ath?.nation || r.nation)} ${esc(ath?.nation || r.nation || '')}</span></span></span></td>
      <td class="num">${esc(r.time || '—')}</td>
      <td class="num ${isSki ? 'hl-blue' : ''}">${r.skiSec !== null ? esc(r.skiTime) : '—'}</td>
      <td class="num ${isShoot ? 'hl-green' : ''}">${r.misses ?? '—'}</td>
      <td class="num"><b>${pts[r.athleteId] ? fmtPts(pts[r.athleteId].total) : '—'}</b></td></tr>`;
  }).join('');
  const table = `<div class="card"><div class="card-head"><h2>Classement complet</h2><span class="muted small">${a.rows.length} ${relay ? 'équipes' : 'biathlètes'}</span></div>
    <div class="table-wrap"><table class="table results">
    <thead><tr><th>Rang</th><th>${relay ? 'Nation' : 'Biathlète'}</th><th class="num">Temps</th>${relay ? '<th class="num">Tours pén.</th><th class="num">Pioches</th>' : '<th class="num">Ski</th><th class="num">Fautes</th>'}<th class="num">Pts Fantasy</th></tr></thead>
    <tbody>${rowsHtml}</tbody></table></div>
    ${relay ? '' : '<p class="muted small"><span class="hl-blue">■</span> meilleur temps de ski · <span class="hl-green">■</span> meilleur tireur</p>'}</div>`;

  let league = '';
  if (score) {
    const users = L.participants.map(p => ({ p, u: score.users?.[p.uid] })).filter(x => x.u).sort((x, y) => y.u.fantasy - x.u.fantasy);
    const best = users[0];
    const preds = L.predictions?.[race.id] || {};
    const predRows = L.participants.map(p => ({ p, u: score.users?.[p.uid], pr: preds[p.uid] })).filter(x => x.u?.predicted).sort((x, y) => y.u.predMoney - x.u.predMoney);
    league = `<div class="card league-race"><div class="card-head"><h2>${icon('trophy')} La ligue sur cette course</h2></div>
      ${best && best.u.fantasy > 0 ? `<div class="race-king"><span class="crown">${picto('crown', { size: 34, chip: true })}</span><div><span class="muted small">Meilleur joueur de la course</span><b>${esc(best.p.name)}</b></div><b class="pts">${fmtPts(best.u.fantasy)} pts</b></div>` : ''}
      <div class="table-wrap"><table class="table"><thead><tr><th>Participant</th><th class="num">Pts Fantasy</th><th>Biathlètes ayant marqué</th><th class="num">Pronostic</th></tr></thead><tbody>
      ${users.map(({ p, u }) => `<tr class="${p.uid === L.me?.uid ? 'me' : ''}"><td><b>${esc(p.name)}</b></td><td class="num"><b>${fmtPts(u.fantasy)}</b></td>
        <td class="small">${Object.entries(u.owned || {}).filter(([, v]) => v).sort((x, y) => y[1] - x[1]).map(([id, v]) => `${esc(L.athletes[id]?.name || id)} <b>${fmtPts(v)}</b>`).join(', ') || '<span class="muted">—</span>'}</td>
        <td class="num">${u.predicted ? `<span class="${u.predMoney ? 'pos' : 'muted'}">${fmtM(u.predMoney, true)}</span><br><span class="muted small">${u.predHits} bon(s)</span>` : '<span class="muted">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>
      <h3 class="mt">Résultats des pronostics</h3>
      ${predRows.length ? predRows.map(({ p, u }) => `<details class="calc"><summary><b>${esc(p.name)}</b><span class="${u.predMoney ? 'pos' : 'muted'}">${fmtM(u.predMoney, true)} · ${u.predHits} bon(s)</span></summary>
        <table class="table"><tbody>${(u.predLines || []).map(x => `<tr><td>${x.ok ? `<span class="pos">${icon('check', 13)}</span>` : `<span class="neg">${icon('close', 13)}</span>`} ${esc(x.l)}</td><td class="num ${x.ok ? 'pos' : 'muted'}">${x.ok ? fmtM(x.m, true) : '0'}</td></tr>`).join('') || '<tr><td class="muted">Aucune ligne évaluée</td></tr>'}</tbody></table></details>`).join('') : '<p class="muted small">Aucun pronostic sur cette course.</p>'}
    </div>`;
  }

  // Détail du calcul pour mes biathlètes
  const myIds = L.me ? Object.keys(score?.users?.[L.me.uid]?.owned || {}) : [];
  const mine = myIds.length ? `<div class="card"><div class="card-head"><h2>Détail du calcul de mes biathlètes</h2></div>
    ${myIds.map(id => { const p = pts[id]; if (!p) return `<p><b>${athleteName(L, id)}</b> : n'a pas couru (0 pt)</p>`;
      return `<details class="calc"><summary><b>${athleteName(L, id)}</b><span>${fmtPts(p.total)} pts</span></summary><table class="table"><tbody>${(p.lines || []).map(l => `<tr><td>${esc(l.l)}</td><td class="num">${fmtPts(l.v, true)}</td></tr>`).join('')}<tr><td>Coefficient du format</td><td class="num">× ${p.coef}</td></tr></tbody></table></details>`; }).join('')}
  </div>` : '';

  return header + league + tiles + table + mine;
}

export default {
  render({ L }, params) {
    const id = params[0];
    if (id) {
      const race = L.raceList.find(r => r.id === id);
      if (!race) return `<a class="back" href="#/resultats">${icon('back', 18)} Résultats</a>${empty('Course introuvable')}`;
      return detailView(L, race);
    }
    return listView(L);
  },
};
