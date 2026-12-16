// Pronos de fin d'année : formulaire dans la pop-up (pendant la trêve), bilan dans l'onglet Résultats.
// Règles et évaluation dans js/core/yearend.js. Gains distribués fin janvier.
import { esc, fmtM, fmtDate, fmtHour } from '../core/utils.js';
import { NATIONS } from '../core/defaults.js';
import { YEAR_ID, YEAR_KEYS, yearEndComplete } from '../core/yearend.js';
import { picto, userAvatar, countdownEl } from '../ui.js';

const sur = n => n.split(' ').slice(-1)[0];
const athName = (L, id) => L.athletes[id]?.name || id || '—';
const natName = n => NATIONS[n] || n || '—';
const playerName = (L, uid) => L.participants.find(p => p.uid === uid)?.name || '—';

// Listes de choix
function options(L) {
  const act = L.athleteList.filter(a => a.active !== false);
  const byRank = g => act.filter(a => a.gender === g).sort((a, b) => (L.wcRank[a.id] || 999) - (L.wcRank[b.id] || 999) || (b.price || 0) - (a.price || 0)).slice(0, 40);
  const fr = act.filter(a => a.nation === 'FRA').sort((a, b) => (L.wcRank[a.id] || 999) - (L.wcRank[b.id] || 999) || (b.price || 0) - (a.price || 0));
  const nat = [...new Set(act.map(a => a.nation).filter(n => NATIONS[n]))].sort((a, b) => natName(a).localeCompare(natName(b), 'fr'));
  const players = L.participants.filter(p => p.uid !== L.me?.uid).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { M: byRank('M'), F: byRank('F'), fr, nat, players };
}
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
const rankLbl = (L, a) => `${a.name}${L.wcRank[a.id] ? ` · ${L.wcRank[a.id]}e` : ''}`;

export function formHtml(L, mine = {}) {
  const O = options(L);
  const sel = (k, list, ph) => `<select name="${k}" required><option value="">${ph}</option>${list}</select>`;
  const row = (n, title, sub, field) => `<li><span class="ye-n">${n}</span><label class="grow"><b>${title}</b><small>${sub}</small>${field}</label></li>`;
  return `<form class="ye-form" data-submit="ye">
    <ol class="ye-list">
      ${row(1, 'Leader du général après Antholz', 'Homme et femme en tête de la Coupe du monde à la fin de l\'étape d\'Antholz.',
        `<div class="ye-two">${sel('leaderM', O.M.map(a => opt(a.id, rankLbl(L, a), mine.leaderM)).join(''), 'Homme…')}${sel('leaderF', O.F.map(a => opt(a.id, rankLbl(L, a), mine.leaderF)).join(''), 'Femme…')}</div>`)}
      ${row(2, 'Premier Français vainqueur en 2027', 'Le premier ou la première à gagner une course individuelle. Personne en janvier : rien.',
        sel('firstFr', O.fr.map(a => opt(a.id, `${a.name} (${a.gender === 'M' ? 'H' : 'F'})`, mine.firstFr)).join(''), 'Choisir…'))}
      ${row(3, 'Podiums français en janvier', 'Courses individuelles, hommes et femmes : un podium par biathlète.',
        sel('podiums', Array.from({ length: 41 }, (_, i) => opt(i, `${i} podium${i > 1 ? 's' : ''}`, mine.podiums)).join(''), 'Combien ?'))}
      ${row(4, 'La nation de janvier', 'Celle qui gagne le plus de courses en janvier, relais compris.',
        sel('nation', O.nat.map(n => opt(n, natName(n), mine.nation)).join(''), 'Choisir…'))}
      ${row(5, 'En tête du Petit Globe fin janvier', 'Le joueur de la ligue premier au général le 31 janvier (pas toi).',
        sel('player', O.players.map(p => opt(p.uid, p.name, mine.player)).join(''), 'Choisir…'))}
    </ol>
    <button class="btn primary block ye-save" type="submit">${yearEndComplete(mine) ? 'Modifier mes pronos' : 'Valider mes pronos'}</button>
  </form>`;
}

// Page de la pop-up : pendant la trêve, tant que les pronos ne sont pas faits (et toujours à l'ouverture manuelle)
export function pageYearEnd(L, { force = false } = {}) {
  const Y = L.yearEnd;
  if (!L.me || !Y?.open || !Y.ready) return null;
  const mine = Y.preds[L.me.uid] || {};
  if (yearEndComplete(mine) && !force) return null;
  const R = L.rewards || {};
  return { key: 'yearend', label: `${picto('target', { size: 18 })} Pronos de fin d'année`, html: `
    <div class="sty-center top ye-card">
      <p class="sty-eyebrow">Trêve de Noël · ${yearEndComplete(mine) ? 'tes pronos sont enregistrés' : `${YEAR_KEYS.length - 1} pronos à faire`}</p>
      <h1>Les pronos de fin d'année</h1>
      <p class="sty-lead">Jusqu'à ${fmtM((Number(R.yeLeader) || 0) * 2 + (Number(R.yeFirstFr) || 0) + (Number(R.yePodiums) || 0) + (Number(R.yeNation) || 0) + (Number(R.yePlayer) || 0))} de budget, distribués fin janvier.</p>
      <span class="sty-count">Verrouillé dans ${countdownEl(Y.lock, L.now)}</span>
      ${formHtml(L, mine)}
    </div>` };
}

export function yearEndHandlers(c) {
  return {
    submits: {
      ye: (f, fd, btn) => {
        const p = { leaderM: fd.get('leaderM'), leaderF: fd.get('leaderF'), firstFr: fd.get('firstFr'), podiums: fd.get('podiums') === '' ? '' : Number(fd.get('podiums')), nation: fd.get('nation'), player: fd.get('player') };
        if (!yearEndComplete(p)) { c.toast('Il manque un prono.', 'error'); return; }
        c.run(async () => { await c.store.savePrediction(YEAR_ID, p); btn.textContent = 'Modifier mes pronos'; }, 'Pronos de fin d\'année enregistrés.', btn);
      },
    },
  };
}

/* ---------- Onglet Résultats ---------- */
// Mes pronos et leur état (provisoire en janvier), puis, une fois verrouillés, ceux de la ligue
export function yearEndResultsCard(L) {
  const Y = L.yearEnd;
  if (!Y || L.now < Y.opens) return '';
  const F = Y.facts, me = L.me && L.participants.find(p => p.uid === L.me.uid);
  const mine = Y.preds[L.me?.uid];
  const started = L.now >= Y.from;
  // Réalité du moment pour chaque ligne
  const real = {
    leaderM: F.leaders.M.length ? F.leaders.M.map(id => sur(athName(L, id))).join(', ') : '—',
    leaderF: F.leaders.F.length ? F.leaders.F.map(id => sur(athName(L, id))).join(', ') : '—',
    firstFr: F.firstFr ? F.firstFr.map(id => athName(L, id)).join(', ') : F.firstFrFinal ? 'Aucun en janvier' : 'Pas encore',
    podiums: `${F.podiums}`,
    nation: F.nations.length ? F.nations.map(natName).join(', ') + ` (${F.wins[F.nations[0]]} victoire${F.wins[F.nations[0]] > 1 ? 's' : ''})` : '—',
    player: Y.top.length && started ? Y.top.map(u => playerName(L, u)).join(', ') : '—',
  };
  const pick = {
    leaderM: id => sur(athName(L, id)), leaderF: id => sur(athName(L, id)), firstFr: id => athName(L, id),
    podiums: n => `${n}`, nation: natName, player: uid => playerName(L, uid),
  };
  const ev = me?.yearEnd;
  const lines = mine && ev ? ev.lines.map(l => {
    const st = !started ? '' : Y.done ? (l.gain ? `<span class="ye-g ok">${fmtM(l.gain, true)}</span>` : '<span class="ye-g ko">0</span>')
      : l.ok || l.near ? '<span class="ye-g live">en bonne voie</span>' : '';
    return `<li><span class="grow"><small>${esc(l.label)}</small><b>${esc(pick[l.k](mine[l.k]))}</b>${started ? `<small class="ye-real">${Y.done ? 'Résultat' : 'En ce moment'} : ${esc(real[l.k])}</small>` : ''}</span>${st}</li>`;
  }).join('') : '';
  const status = Y.done ? 'gains distribués' : Y.locked ? (started ? `${F.played} course${F.played > 1 ? 's' : ''} jouée${F.played > 1 ? 's' : ''} sur ${F.races} en janvier` : 'verrouillés') : 'à faire dans la pop-up';
  // Après le verrouillage : les gains (ou la tendance) de toute la ligue
  let board = '';
  if (Y.locked) {
    const rows = L.participants.filter(p => Y.preds[p.uid]).map(p => ({ p, n: p.yearEnd?.lines.filter(l => l.ok || l.near).length || 0, m: p.yearEnd?.money || 0 }))
      .sort((a, b) => b.m - a.m || b.n - a.n || a.p.name.localeCompare(b.p.name, 'fr'));
    board = rows.length ? `<p class="ye-k">La ligue</p><ol class="qz-board">${rows.map(r => `<li class="${r.p.uid === L.me?.uid ? 'me' : ''}">${userAvatar(r.p, 28)}<span class="grow"><b>${esc(r.p.name)}</b><small>${r.n} prono${r.n > 1 ? 's' : ''} juste${r.n > 1 ? 's' : ''}${Y.done ? '' : ' pour l\'instant'}</small></span>${Y.done ? `<span class="qz-gain">${fmtM(r.m, true)}</span>` : ''}</li>`).join('')}</ol>` : '';
  }
  return `<div class="card ye-res"><div class="card-head"><h2>${picto('target', { size: 18 })} Pronos de fin d'année</h2><span class="muted small">${esc(status)}</span></div>
    ${lines ? `<ul class="ye-mine">${lines}</ul>` : `<p class="muted small">${Y.open ? 'Tu n\'as pas encore fait tes pronos : ils sont dans la pop-up d\'ouverture, jusqu\'au premier départ de l\'année.' : 'Tu n\'as pas fait de pronos de fin d\'année.'}</p>`}
    ${Y.done ? '' : started ? '<p class="muted small ye-note">Gains distribués quand toutes les courses de janvier sont terminées.</p>' : ''}
    ${board}</div>`;
}
export const yearEndLockText = Y => `${fmtDate(Y.lock, { weekday: 'long', day: 'numeric', month: 'long' })} à ${fmtHour(Y.lock)}`;
