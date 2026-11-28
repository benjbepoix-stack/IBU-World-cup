import { esc, fmtM, fmtDateTime, fmtDate } from '../core/utils.js';
import { NATIONS, BEST_SKI_PREDICTION, PODIUM_ONLY } from '../core/defaults.js';
import { icon, formatTag, genderTag, raceTitle, raceWhere, countdownEl, empty, demoBadge, athleteName, teamName, flag } from '../ui.js';
import { isRelay } from '../core/scoring.js';

let openId = null;

function choices(L, race) {
  if (isRelay(race)) {
    const pool = L.athleteList.filter(a => race.gender === 'X' || a.gender === race.gender);
    return [...new Set(pool.map(a => a.nation))].sort().map(n => ({ v: n, l: `${NATIONS[n] || n}` }));
  }
  return L.athleteList.filter(a => a.gender === race.gender && a.active !== false).map(a => ({ v: a.id, l: `${a.name} (${a.nation})` }));
}

const sel = (name, opts, val, label) => `<label><span>${label}</span><select name="${name}"><option value="">—</option>${opts.map(o => `<option value="${esc(o.v)}" ${o.v === val ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></label>`;
const pickName = (L, race, id) => !id ? '<span class="muted">—</span>' : isRelay(race) ? teamName(id) : athleteName(L, id);

function formHtml(L, race, pred) {
  const o = choices(L, race);
  const relay = isRelay(race);
  if (!o.length) return '<p class="muted">Aucun biathlète disponible pour cette course.</p>';
  const p = pred || {};
  return `<form data-submit="pred" class="pred-form">
    <input type="hidden" name="raceId" value="${esc(race.id)}">
    ${PODIUM_ONLY ? '' : `<div class="form-grid">${sel('winner', o, p.winner, relay ? 'Nation victorieuse' : 'Vainqueur')}</div>`}
    <fieldset class="podium-pick"><legend>Podium</legend><div class="form-grid three">
      ${[0, 1, 2].map(i => sel(`podium${i}`, o, p.podium?.[i], ['1<sup>er</sup>', '2<sup>e</sup>', '3<sup>e</sup>'][i])).join('')}
    </div></fieldset>
    ${PODIUM_ONLY ? '' : `<fieldset><legend>Top 5</legend><div class="form-grid five">
      ${[0, 1, 2, 3, 4].map(i => sel(`top5_${i}`, o, p.top5?.[i], `${i + 1}<sup>e</sup>`)).join('')}
    </div></fieldset>`}
    <div class="form-grid">
      <label>Fautes du vainqueur<input type="number" name="winnerMisses" min="0" max="40" inputmode="numeric" value="${esc(p.winnerMisses ?? '')}" placeholder="—"></label>
    </div>
    ${relay ? '' : `<div class="form-grid">
      ${BEST_SKI_PREDICTION ? sel('bestSki', o, p.bestSki, 'Meilleur temps de ski') : ''}
      ${sel('bestShooter', o, p.bestShooter, 'Meilleur tireur')}
      <label>Français dans le top 10<input type="number" name="frenchTop10" min="0" max="10" inputmode="numeric" value="${esc(p.frenchTop10 ?? '')}" placeholder="—"></label>
    </div>`}
    <div class="row between wrap">
      <span class="muted small">${icon('lock', 14)} Verrouillage au départ : ${esc(fmtDateTime(race.start))}</span>
      <button class="btn primary" type="submit">${pred ? 'Mettre à jour' : 'Valider mon pronostic'}</button>
    </div>
  </form>`;
}

function summary(L, race, p) {
  if (!p) return '<p class="muted">Pas de pronostic.</p>';
  const relay = isRelay(race);
  const item = (l, v) => `<div><span class="muted small">${l}</span><b>${v}</b></div>`;
  return `<div class="pred-summary">
    ${PODIUM_ONLY ? '' : item(relay ? 'Nation victorieuse' : 'Vainqueur', pickName(L, race, p.winner))}
    ${item('Podium', [0, 1, 2].map(i => pickName(L, race, p.podium?.[i])).join(' · ') || '—')}
    ${PODIUM_ONLY ? '' : item('Top 5', [0, 1, 2, 3, 4].map(i => pickName(L, race, p.top5?.[i])).join(' · ') || '—')}
    ${relay ? '' : (BEST_SKI_PREDICTION ? item('Meilleur skieur', pickName(L, race, p.bestSki)) : '') + item('Meilleur tireur', pickName(L, race, p.bestShooter)) + item('Français top 10', esc(p.frenchTop10 ?? '—'))}
    ${item('Fautes du vainqueur', esc(p.winnerMisses ?? '—'))}
  </div>`;
}

// Pronostic des globes de cristal : top 3 final du classement général, ouvert pendant la trêve.
function globesCard(L, uid) {
  const g = L.globes;
  if (!g) return '';
  const mine = g.preds[uid] || null;
  const athletesOf = gender => L.athleteList.filter(a => a.gender === gender).map(a => ({ v: a.id, l: `${a.name} (${a.nation})` }));
  const nameOf = id => id ? athleteName(L, id) : '<span class="muted">—</span>';
  const pick = gender => `<fieldset class="podium-pick"><legend>${gender === 'M' ? 'Hommes' : 'Femmes'}</legend><div class="form-grid three">
      ${[0, 1, 2].map(i => sel(`${gender}${i}`, athletesOf(gender), mine?.[gender]?.[i], ['1<sup>er</sup>', '2<sup>e</sup>', '3<sup>e</sup>'][i])).join('')}</div></fieldset>`;
  const recap = `<div class="pred-summary">${['M', 'F'].map(gd => `<div><span class="muted small">${gd === 'M' ? 'Hommes' : 'Femmes'}</span><b>${[0, 1, 2].map(i => nameOf(mine?.[gd]?.[i])).join(' · ')}</b></div>`).join('')}</div>`;
  const final = g.standings?.final;
  const me = L.me;
  let body;
  if (g.open) body = `<p class="muted small">Pronostiquez le top 3 final du classement général de la Coupe du monde. Verrouillage au premier départ de ${new Date(g.lock).getFullYear()} : ${esc(fmtDateTime(g.lock))} (${countdownEl(g.lock, L.now)}).</p>
      <form data-submit="globes" class="pred-form">${pick('M')}${pick('F')}
      <div class="row between wrap"><span class="muted small">${icon('lock', 14)} Modifiable jusqu'au verrouillage</span><button class="btn primary" type="submit">${mine ? 'Mettre à jour' : 'Valider mes globes'}</button></div></form>`;
  else if (!g.locked) body = `<p class="muted">Ouverture à la trêve, après la dernière course de l'année : ${esc(fmtDateTime(g.opens))} (${countdownEl(g.opens, L.now)}).</p>`;
  else body = `${recap}${final ? `<p class="${me?.globes?.money ? 'pos' : 'muted'}"><b>Gain : ${fmtM(me?.globes?.money || 0, true)}</b></p>` : '<p class="muted small">Résultat à la fin de la saison, d\'après le classement général final.</p>'}`;
  return `<div class="card globes-card"><div class="card-head"><h2>${icon('trophy')} Globes de cristal</h2>${mine ? `<span class="badge ok">${icon('check', 13)} Enregistré</span>` : g.open ? '<span class="badge warn">À faire</span>' : ''}</div>${body}</div>`;
}

export default {
  render({ L, state }, params) {
    if (params[0]) { openId = params[0]; params[0] = null; }
    const uid = state.user.uid;
    const mine = rid => L.predictions[rid]?.[uid] || null;
    const upcoming = L.upcoming.slice(0, 14);
    if (!openId && upcoming[0]) openId = upcoming[0].id;
    const locked = L.raceList.filter(r => r.locked && !r.validated && r.status !== 'cancelled').reverse();
    const history = L.validatedRaces.slice().reverse();
    const me = L.me;

    const upHtml = upcoming.length ? upcoming.map(r => {
      const p = mine(r.id);
      const open = openId === r.id;
      return `<div class="acc ${open ? 'open' : ''}">
        <button class="acc-head" data-action="toggle" data-id="${esc(r.id)}">
          <span class="grow"><span class="row wrap gap-s">${formatTag(r)} ${genderTag(r.gender)}</span><b>${esc(raceTitle(r))}</b><span class="muted small">${raceWhere(r)} · ${esc(fmtDateTime(r.start))}</span></span>
          <span class="right">${p ? `<span class="badge ok">${icon('check', 13)} Enregistré</span>` : '<span class="badge warn">À faire</span>'}<span class="small muted">${countdownEl(r.start, L.now)}</span></span>
        </button>
        ${open ? `<div class="acc-body">${formHtml(L, r, p)}</div>` : ''}
      </div>`;
    }).join('') : empty('Aucune course à venir', 'Les pronostics s\'ouvrent dès qu\'une course est ajoutée au calendrier.');

    const lockedHtml = locked.length ? locked.slice(0, 8).map(r => `<div class="card sub">
      <div class="card-head"><div><span class="row wrap gap-s">${formatTag(r)} ${genderTag(r.gender)} <span class="badge">${icon('lock', 12)} Verrouillé</span></span><h3>${esc(raceTitle(r))}</h3><span class="muted small">${esc(fmtDateTime(r.start))}</span></div>
      <button class="btn sm ghost" data-action="others" data-id="${esc(r.id)}">Pronostics de la ligue</button></div>
      ${summary(L, r, mine(r.id))}
      <p class="muted small">${r.hasResult ? 'Résultats saisis, en attente de validation.' : 'En attente des résultats.'}</p>
    </div>`).join('') : '';

    const histHtml = history.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>Course</th><th class="num">Bons pronos</th><th class="num">Gain</th><th></th></tr></thead><tbody>
      ${history.map(r => { const u = L.scores[r.id]?.users?.[uid]; return `<tr>
        <td><b>${esc(raceTitle(r))}</b><br><span class="muted small">${esc(fmtDate(r.start))} · ${raceWhere(r)}</span></td>
        <td class="num">${u?.predicted ? u.predHits : '<span class="muted">—</span>'}</td>
        <td class="num ${u?.predMoney ? 'pos' : ''}"><b>${u?.predicted ? fmtM(u.predMoney, true) : '—'}</b></td>
        <td class="num"><button class="btn sm ghost" data-action="detail" data-id="${esc(r.id)}">Détail</button></td></tr>`; }).join('')}
      </tbody></table></div>` : empty('Pas encore d\'historique', 'Vos gains apparaîtront après la validation des premiers résultats.');

    return `
    <section class="page-head"><div><p class="eyebrow">Pronostics ${demoBadge(L)}</p><h1>Mes pronostics</h1></div>
      <div class="pill-stat"><span class="muted small">Gains cumulés</span><b class="pos">${fmtM(me?.predMoney || 0, true)}</b></div></section>
    ${globesCard(L, uid)}
    <div class="card"><div class="card-head"><h2>${icon('target')} Courses à venir</h2><button class="link" data-action="rules">Barème des gains</button></div><div class="acc-list">${upHtml}</div></div>
    ${lockedHtml ? `<h2 class="section-title">Pronostics verrouillés</h2>${lockedHtml}` : ''}
    <div class="card"><div class="card-head"><h2>${icon('results')} Historique</h2></div>${histHtml}</div>`;
  },
  actions: {
    toggle: (el, c) => { openId = openId === el.dataset.id ? null : el.dataset.id; c.rerender(); },
    rules: (el, c) => {
      const R = c.L.rewards;
      c.openModal(`<h2>Barème des gains (millions)</h2><table class="table"><tbody>
        ${[...(PODIUM_ONLY ? [] : [['Vainqueur exact', R.winner]]), ['Podium : place exacte (chacune)', R.podiumExact], ['Podium : présent mal placé', R.podiumPresence], ['Bonus podium parfait', R.perfectPodium], ...(PODIUM_ONLY ? [] : [['Top 5 : place exacte', R.top5Exact], ['Top 5 : présent mal placé', R.top5Presence]]), ...(BEST_SKI_PREDICTION ? [['Meilleur temps de ski', R.bestSki]] : []), ['Meilleur tireur', R.bestShooter], ['Fautes du vainqueur exactes', R.winnerMisses], ['Nombre de Français dans le top 10', R.frenchTop10]].map(([l, v]) => `<tr><td>${l}</td><td class="num"><b>${fmtM(v, true)}</b></td></tr>`).join('')}
      </tbody></table>
      <h3>Globes de cristal (pronostic de la trêve)</h3><table class="table"><tbody>
        ${[['Place exacte au général final', R.globeExact], ['Dans le top 3 mais mal placé', R.globePresence], ['Top 3 parfait (par classement)', R.globePerfect]].map(([l, v]) => `<tr><td>${l}</td><td class="num"><b>${fmtM(v, true)}</b></td></tr>`).join('')}
      </tbody></table>
      <p class="muted small">Championnats du monde : gains multipliés par ${esc(c.L.settings.championshipPredCoef)}.</p>
      <p class="muted small">Les gains s'ajoutent à votre budget de recrutement dès la validation des résultats. Pour les relais, les pronostics portent sur les nations.</p>`);
    },
    others: (el, c) => {
      const L = c.L, r = L.races[el.dataset.id] && L.raceList.find(x => x.id === el.dataset.id);
      const all = L.predictions[r.id] || {};
      const rows = L.participants.map(p => `<div class="card sub"><h3>${esc(p.name)}</h3>${summary(L, r, all[p.uid])}</div>`).join('');
      c.openModal(`<h2>Pronostics · ${esc(raceTitle(r))}</h2>${rows}`, {}, { wide: true });
    },
    detail: (el, c) => {
      const L = c.L, r = L.raceList.find(x => x.id === el.dataset.id);
      const u = L.scores[r.id]?.users?.[c.state.user.uid];
      const mine = L.predictions[r.id]?.[c.state.user.uid];
      c.openModal(`<h2>${esc(raceTitle(r))}</h2><p class="muted">${esc(fmtDateTime(r.start))}</p>
        <h3>Mon pronostic</h3>${summary(L, r, mine)}
        <h3>Évaluation</h3>
        ${u?.predLines?.length ? `<table class="table"><tbody>${u.predLines.map(x => `<tr><td>${x.ok ? `<span class="pos">${icon('check', 14)}</span>` : `<span class="neg">${icon('close', 14)}</span>`} ${esc(x.l)}</td><td class="num ${x.ok ? 'pos' : 'muted'}">${x.ok ? fmtM(x.m, true) : '0'}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="num"><b>${fmtM(u.predMoney, true)}</b></td></tr></tfoot></table>` : '<p class="muted">Aucun pronostic pour cette course.</p>'}
        <a class="btn ghost block" href="#/resultats/${esc(r.id)}">Voir les résultats</a>`);
    },
  },
  submits: {
    globes: (f, fd, btn, c) => {
      const pick = g => [0, 1, 2].map(i => fd.get(`${g}${i}`) || '');
      const pred = { M: pick('M'), F: pick('F') };
      const dup = arr => { const v = arr.filter(Boolean); return new Set(v).size !== v.length; };
      if (dup(pred.M) || dup(pred.F)) { c.toast('Un même biathlète apparaît deux fois.', 'error'); f.dataset.dirty = '1'; return; }
      if (![...pred.M, ...pred.F].some(Boolean)) { c.toast('Choisissez au moins un biathlète.', 'error'); f.dataset.dirty = '1'; return; }
      c.run(() => c.store.savePrediction('globes', pred), 'Pronostic des globes enregistré.', btn);
    },
    pred: (f, fd, btn, c) => {
      const raceId = fd.get('raceId');
      const g = k => fd.get(k) || '';
      const podium = [0, 1, 2].map(i => g(`podium${i}`));
      const top5 = [0, 1, 2, 3, 4].map(i => g(`top5_${i}`));
      const dup = arr => { const v = arr.filter(Boolean); return new Set(v).size !== v.length; };
      if (dup(podium) || dup(top5)) { c.toast('Un même choix apparaît deux fois dans le podium.', 'error'); f.dataset.dirty = '1'; return; }
      const nOrNull = k => (fd.get(k) === '' || fd.get(k) === null ? null : Number(fd.get(k)));
      const pred = { winner: g('winner'), podium, top5, winnerMisses: nOrNull('winnerMisses') };
      if (fd.has('bestShooter')) Object.assign(pred, { ...(fd.has('bestSki') ? { bestSki: g('bestSki') } : {}), bestShooter: g('bestShooter'), frenchTop10: nOrNull('frenchTop10') });
      if (!pred.winner && !podium.some(Boolean) && !top5.some(Boolean)) { c.toast('Renseignez au moins une place du podium.', 'error'); f.dataset.dirty = '1'; return; }
      c.run(() => c.store.savePrediction(raceId, pred), 'Pronostic enregistré.', btn);
    },
  },
};
