import { esc, fmtM, fmtPts, fmtDateTime, fmtDate, fmtHour } from '../core/utils.js';
import { NATIONS, COUP_DE_COEUR_EXCLUDED, COUP_DE_COEUR_TOP_PERF, loserPredictionOpen } from '../core/defaults.js';
import { icon, raceTitle, countdownEl, empty, demoBadge, athleteName, teamName, flag, picto, stageTitle, foldBtn, rankBadge, userAvatar, fitName, fitNames } from '../ui.js';
import { isRelay } from '../core/scoring.js';

let openId;   // undefined : prochaine course ouverte par défaut ; '' : tout fermé (choix de l'utilisateur)

// Choix possibles : { v, name, nation } (nations pour les relais)
function choices(L, race) {
  if (isRelay(race)) {
    // Liste de départ publiée : seules les nations au départ, dans l'ordre des dossards, avec leurs relayeurs
    const teams = relayTeams(L, race);
    if (teams) return Object.entries(teams).map(([n, l], i) => ({ v: n, name: NATIONS[n] || n, nation: n, n: i + 1, sub: relayerNames(l), q: l.join(' ') }));
    const pool = L.athleteList.filter(a => race.gender === 'X' || a.gender === race.gender);
    return [...new Set(pool.map(a => a.nation))].sort().map(n => ({ v: n, name: NATIONS[n] || n, nation: n }));
  }
  return L.athleteList.filter(a => a.gender === race.gender && a.active !== false).map(a => ({ v: a.id, name: a.name, nation: a.nation }));
}

// Relayeurs de chaque nation, dans l'ordre des relais (liste de départ lue par le robot) : { NOR: ['Prénom Nom', …] } ou null
export function relayTeams(L, race) {
  const t = L.startLists?.[race.id]?.teams;
  if (!t || !Object.keys(t).length) return null;
  return Object.fromEntries(Object.entries(t).map(([n, l]) => [n, (l || []).map(m => L.athletes[m.id]?.name || m.name || '')]));
}
// Nom de famille seul pour tenir sur une ligne : « Julia SIMON » → « Simon », « Sturla Holm LAEGREID » → « Laegreid »
// (deux frères dans l'équipe : initiale du prénom en plus, « F. Claude · E. Claude »)
const splitName = name => {
  const w = String(name).trim().split(/\s+/);
  let i = w.length; while (i > 1 && /^[^a-zà-ÿ]+$/.test(w[i - 1]) && /\p{Lu}/u.test(w[i - 1])) i--;
  if (i === w.length) i = w.length - 1;
  return { first: w.slice(0, i).join(' '), fam: w.slice(i).join(' ').toLowerCase().replace(/(^|[\s'-])\p{L}/gu, m => m.toUpperCase()) };
};
const relayerNames = list => {
  const l = list.map(splitName);
  return l.map(x => esc(l.filter(y => y.fam === x.fam).length > 1 && x.first ? `${x.first[0]}. ${x.fam}` : x.fam)).join(' · ');
};

export const PURSUIT_STARTERS = 60;   // les 60 premiers du sprint prennent le départ de la poursuite
const MASS_TOP = 20;                  // mass start : 30 partants, dont les 20 premiers du général de la Coupe du monde

// Écart de départ de la poursuite, arrondi à la seconde comme sur la liste de départ : 0:00, +0:21…
const fmtGap = s => { const r = Math.round(s); return r === 0 ? '0:00' : `+${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };

// Partants d'une course, dans l'ordre de départ, avec ce qu'on sait d'eux.
// Retourne { ids, n, right, sep, note } ou null (pas d'information : tous les biathlètes restent proposés).
function startersOf(L, race) {
  if (isRelay(race)) return null;
  const sl = L.startLists?.[race.id]?.ids;
  if (race.format === 'pursuit') {
    const R = race.startRanks, G = race.startGaps || {};
    if (!R || !Object.keys(R).length) return null;
    let ids = Object.keys(R).filter(id => R[id] <= PURSUIT_STARTERS).sort((a, b) => R[a] - R[b]);
    // Liste de départ publiée : les forfaits disparaissent (si la liste a bien été lue)
    if (sl && sl.length >= PURSUIT_STARTERS - 10) { const set = new Set(sl); ids = ids.filter(id => set.has(id)); }
    return { ids, n: id => R[id], right: id => G[id] !== undefined ? fmtGap(G[id]) : '', note: `Les ${PURSUIT_STARTERS} premiers du sprint, dans l'ordre de départ, avec leur retard sur le premier.` };
  }
  if (race.format === 'mass') {
    const wc = id => L.wcRank?.[id];
    const right = id => wc(id) ? `${wc(id)}<sup>${wc(id) === 1 ? 'er' : 'e'}</sup> CdM` : '';
    if (sl?.length) return { ids: sl.slice(), n: (id, i) => i + 1, right, note: `Les ${sl.length} partants (liste de départ officielle).` };
    // Liste pas encore publiée : seuls les 20 premiers du général sont sûrs d'être au départ
    const top = Object.keys(L.wcRank || {}).filter(id => L.athletes[id]?.gender === race.gender && L.wcRank[id] <= MASS_TOP).sort((a, b) => L.wcRank[a] - L.wcRank[b]);
    if (!top.length) return null;
    return { ids: top, n: id => wc(id), right: () => '', rest: true, note: `Liste de départ pas encore publiée. Les ${MASS_TOP} premiers du général sont qualifiés${top.length < MASS_TOP ? ` (${top.length} connus pour l'instant)` : ''} ; les autres partants seront connus avec la liste (publiée la veille).` };
  }
  return null;
}

// Options affichées : partants d'abord (numéro, drapeau, nom, info à droite), le reste après un séparateur si besoin
function ordered(L, race, opts, S = startersOf(L, race)) {
  if (!S) return opts;
  const byId = new Map(opts.map(o => [o.v, o]));
  const first = S.ids.map((id, i) => byId.get(id) && { ...byId.get(id), n: S.n(id, i), right: S.right(id) }).filter(Boolean);
  if (!S.rest) return first;
  const inFirst = new Set(first.map(o => o.v));
  const others = opts.filter(o => !inFirst.has(o.v)).sort((a, b) => (L.wcRank?.[a.v] || 999) - (L.wcRank?.[b.v] || 999) || a.name.localeCompare(b.name, 'fr'));
  return others.length ? [...first, { sep: 'Qualification pas encore connue' }, ...others] : first;
}

// Sans réseau, le pronostic est gardé sur le téléphone et part tout seul au retour de la connexion
const PENDING_MSG = 'Pas de réseau : pronostic gardé sur votre téléphone, il partira tout seul au retour de la connexion.';
const PRED_OK = out => out === 'pending' ? PENDING_MSG : 'Pronostic enregistré.';

// Sélecteur de biathlète : bouton + panneau avec recherche « nom ou pays » (valeur dans un champ caché)
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const apRow = o => `${o.n !== undefined ? `<span class="ap-n">${o.n}</span>` : ''}${o.nation ? flag(o.nation) : ''}<span class="ap-name">${esc(o.name)}${o.sub ? `<small class="ap-sub">${o.sub}</small>` : ''}</span>${o.right ? `<span class="ap-r">${o.right}</span>` : ''}`;
// Sélecteur de biathlète (nom sur une ligne + drapeau, recherche) : aussi utilisé par les pronos de fin d'année
export function apSelect(name, opts, val, label) { return sel(name, opts, val, label); }
function sel(name, opts, val, label) {
  // Un choix déjà enregistré reste visible même s'il n'est plus proposé (forfait, hors partants)
  const cur = val ? opts.find(o => o.v === val) || { v: val, name: String(val), nation: '', right: 'non partant' } : null;
  const rows = opts.map(o => o.sep ? `<div class="ap-sep">${esc(o.sep)}</div>`
    : `<button type="button" class="ap-row ${o.v === val ? 'on' : ''}" data-ap-pick data-v="${esc(o.v)}" data-q="${esc(fold(`${o.name} ${o.nation} ${NATIONS[o.nation] || ''} ${o.q || ''}`))}">${apRow(o)}</button>`).join('');
  return `<div class="pf-f"><span>${label}</span><div class="ap"><input type="hidden" name="${name}" value="${esc(val || '')}">
    <button type="button" class="ap-btn" data-ap-open><span class="ap-cur">${cur ? apRow(cur) : '<span class="ap-ph">Choisir</span>'}</span>${icon('down', 16)}</button>
    <div class="ap-panel" hidden><input type="search" class="ap-q" placeholder="Nom ou pays" autocomplete="off" enterkeyhint="search">
      <div class="ap-list">${rows}<button type="button" class="ap-row ap-clear" data-ap-pick data-v="">Aucun choix</button><p class="ap-none muted small" hidden>Aucun résultat</p></div></div></div></div>`;
}
const pickName = (L, race, id) => !id ? '<span class="muted">—</span>' : isRelay(race) ? teamName(id) : athleteName(L, id);

// Coup de cœur : un biathlète hors des plus chers du marché, qui doit finir dans le top 10
function coupOptions(L, race, current = null) {
  const same = L.athleteList.filter(a => a.gender === race.gender && a.active !== false).sort((x, y) => (Number(y.price) || 0) - (Number(x.price) || 0));
  const pts = a => Number(L.stats?.[a.id]?.points) || 0;
  const perf = new Set(same.slice().sort((x, y) => pts(y) - pts(x)).filter(a => pts(a) > 0).slice(0, COUP_DE_COEUR_TOP_PERF).map(a => a.id));
  const opts = same.slice(COUP_DE_COEUR_EXCLUDED).filter(a => !perf.has(a.id)).map(a => ({ v: a.id, name: a.name, nation: a.nation }));
  // Un choix déjà fait reste affiché (et conservé) même s'il n'est plus éligible : il ne rapportera rien
  if (current && !opts.some(o => o.v === current) && L.athletes[current]) opts.unshift({ v: current, name: L.athletes[current].name, nation: L.athletes[current].nation, right: 'plus éligible' });
  return opts;
}
// Le sélecteur fonctionne aussi hors de la page Pronostics (écran des globes à l'inscription) : écouteurs globaux.
function apClose(except) { document.querySelectorAll('.ap.open').forEach(a => { if (a !== except) { a.classList.remove('open'); a.querySelector('.ap-panel').hidden = true; } }); }
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const open = e.target.closest('[data-ap-open]'), pick = e.target.closest('[data-ap-pick]');
    if (open) {
      const ap = open.closest('.ap'), panel = ap.querySelector('.ap-panel'), show = panel.hidden;
      apClose(ap); panel.hidden = !show; ap.classList.toggle('open', show);
      if (show) { const q = ap.querySelector('.ap-q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); ap.querySelector('.ap-row.on')?.scrollIntoView({ block: 'nearest' }); ap.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    } else if (pick) {
      const ap = pick.closest('.ap'), v = pick.dataset.v || '';
      ap.querySelector('input[type=hidden]').value = v;
      ap.querySelectorAll('.ap-row.on').forEach(r => r.classList.remove('on'));
      if (v) pick.classList.add('on');
      ap.querySelector('.ap-cur').innerHTML = v ? pick.innerHTML : '<span class="ap-ph">Choisir</span>';
      const f = ap.closest('form'); if (f) f.dataset.dirty = '1';
      apClose();
    } else if (!e.target.closest('.ap')) apClose();
  });
  document.addEventListener('input', e => {
    if (!e.target.classList?.contains('ap-q')) return;
    const q = fold(e.target.value).trim(), list = e.target.nextElementSibling;
    let n = 0;
    list.querySelectorAll('.ap-row[data-q]').forEach(r => { const ok = !q || r.dataset.q.includes(q); r.hidden = !ok; n += ok; });
    list.querySelectorAll('.ap-sep, .ap-clear').forEach(r => { r.hidden = !!q; });
    list.querySelector('.ap-none').hidden = n > 0;
  });
}

// Coup de cœur parmi les partants connus (ordre de départ), le choix déjà fait reste visible
function coupPick(L, race, S, current) {
  const opts = coupOptions(L, race, current);
  if (!S) return opts;
  const kept = ordered(L, race, opts, S);
  const mine = opts.find(o => o.v === current && o.right);
  return mine && !kept.some(o => o.v === current) ? [mine, ...kept] : kept;
}
// Le coup de cœur choisi est-il encore éligible aujourd'hui ? (revérifié au départ de la course)
const coupStillOk = (L, race, id) => !id || coupOptions(L, race).some(o => o.v === id);

function formHtml(L, race, pred) {
  const S = startersOf(L, race);
  const o = ordered(L, race, choices(L, race), S);
  const relay = isRelay(race);
  if (!o.length) return '<p class="muted">Aucun biathlète disponible pour cette course.</p>';
  const p = pred || {};
  return `<form data-submit="pred" class="pred-form pf-inline">
    <input type="hidden" name="raceId" value="${esc(race.id)}">
    ${S ? `<p class="muted small keep sprint-note">${esc(S.note)}</p>` : ''}
    ${relay ? `<p class="muted small keep sprint-note">${relayTeams(L, race) ? `Les ${o.length} équipes au départ, avec leurs relayeurs dans l'ordre (liste de départ officielle).` : 'Les relayeurs de chaque équipe s\'afficheront dès la publication de la liste de départ (la veille de la course).'}</p>` : ''}
    <div class="pf-podium">
      ${[0, 1, 2].map(i => sel(`podium${i}`, o, p.podium?.[i], `<i class="pf-medal m${i + 1}">${i + 1}</i>`)).join('')}
    </div>
    ${relay ? '' : `<p class="pf-sub">Bonus</p><div class="pf-bonus">
      <label>Fautes du vainqueur<input type="number" name="winnerMisses" min="0" max="40" inputmode="numeric" value="${esc(p.winnerMisses ?? '')}" placeholder="—"></label>
      ${sel('bestShooter', o, p.bestShooter, 'Meilleur tireur')}
      <label>Français top 10<input type="number" name="frenchTop10" min="0" max="10" inputmode="numeric" value="${esc(p.frenchTop10 ?? '')}" placeholder="—"></label>
      ${race.format === 'pursuit' ? sel('bestComeback', o, p.bestComeback, 'Plus grosse remontée') : ''}
      ${sel('coupDeCoeur', coupPick(L, race, S, p.coupDeCoeur), p.coupDeCoeur, "Coup de cœur")}
    </div><p class="muted small keep pf-note">Coup de cœur : hors ${COUP_DE_COEUR_EXCLUDED} plus chers et ${COUP_DE_COEUR_TOP_PERF} plus performants de la saison.</p>
    ${loserPredictionOpen(race) ? `<div class="pf-loser">${sel('worstShooter', o, p.worstShooter, 'Prono du perdant')}
      <p class="muted small keep">Le biathlète qui fera le plus de fautes au tir (parmi les classés). Ex-aequo : tous gagnants. <b>${fmtM(L.rewards?.worstShooter ?? 2.5, true)}</b></p></div>` : ''}`}
    <button class="btn primary block" type="submit">${pred ? 'Mettre à jour' : 'Valider mon pronostic'}</button>
    <p class="muted small keep pf-lock">${icon('lock', 13)} Verrouillé au départ, ${esc(fmtDateTime(race.start))}</p>
  </form>`;
}

function summary(L, race, p) {
  if (!p) return '<p class="muted">Pas de pronostic.</p>';
  const relay = isRelay(race);
  const item = (l, v) => `<div><span class="muted small">${l}</span><b>${v}</b></div>`;
  return `<div class="pred-summary">
    ${item('Podium', [0, 1, 2].map(i => pickName(L, race, p.podium?.[i])).join(' · ') || '—')}
    ${relay ? '' : item('Meilleur tireur', pickName(L, race, p.bestShooter)) + item('Français top 10', esc(p.frenchTop10 ?? '—'))}
    ${relay ? '' : item('Fautes du vainqueur', esc(p.winnerMisses ?? '—'))}
    ${race.format === 'pursuit' ? item('Plus grosse remontée', pickName(L, race, p.bestComeback)) : ''}
    ${loserPredictionOpen(race) ? item('Prono du perdant', pickName(L, race, p.worstShooter)) : ''}
    ${relay ? '' : item('Coup de cœur', pickName(L, race, p.coupDeCoeur) + (!race.locked && !coupStillOk(L, race, p.coupDeCoeur) ? ' <span class="badge warn">plus éligible : aucun gain</span>' : ''))}
  </div>`;
}

// Pronostic des globes de cristal : top 10 final du classement général, fait en rejoignant la ligue
// et définitif pour la saison (évalué en fin de saison uniquement).
export const GLOBE_N = 10;
const ord = i => i ? `${i + 1}<sup>e</sup>` : '1<sup>er</sup>';
export function globesForm(L, uid) {
  const prev = L.globes?.preds?.[uid] || null;   // ancien pronostic (top 3) à compléter
  const athletesOf = gender => L.athleteList.filter(a => a.gender === gender && a.active !== false).sort((x, y) => (Number(y.price) || 0) - (Number(x.price) || 0)).map(a => ({ v: a.id, name: a.name, nation: a.nation }));
  const pick = gender => {
    const opts = athletesOf(gender);
    return `<fieldset class="podium-pick globe-pick"><legend>${gender === 'M' ? 'Hommes' : 'Femmes'}</legend><div class="form-grid two">
      ${Array.from({ length: GLOBE_N }, (_, i) => {
        const fixed = prev?.[gender]?.[i];
        return fixed ? `<label><span>${ord(i)}</span><input type="hidden" name="${gender}${i}" value="${esc(fixed)}"><select disabled><option>${esc(athleteName(L, fixed).replace(/<[^>]+>/g, ''))}</option></select></label>`
          : sel(`${gender}${i}`, opts, null, ord(i));
      }).join('')}</div></fieldset>`;
  };
  return `<form data-submit="globes" class="pred-form">${pick('M')}${pick('F')}
    <div class="row between wrap"><span class="muted small">${icon('lock', 14)} Définitif pour toute la saison</span><button class="btn primary" type="submit">Valider mes globes</button></div></form>`;
}
export const globesIncomplete = p => !!p && ['M', 'F'].some(g => (p[g] || []).filter(Boolean).length < GLOBE_N);

let globesOpen = false;
const openStages = new Set();   // étapes suivantes dépliées à la main (Pronos)
let liveG = 'M';   // gros globe : onglet affiché (Hommes, Femmes, Ligue) ; la ligue est toujours affichée en entier

// Onglets du gros globe : Hommes et Femmes montrent chacun le cadre de mon pronostic, Ligue les points provisoires de chacun.
// Le classement général provisoire (points) n'est plus affiché ici. Sans pronostic complet, seul l'onglet Ligue reste.
function globesTabs(L, panels, uid) {
  const league = L.globes?.league || [];
  const tabs = Object.keys(panels);
  if (league.length) tabs.push('L');
  if (!tabs.length) return '';
  const cur = tabs.includes(liveG) ? liveG : tabs[0];
  // Changer d'onglet ou déplier se fait sans réafficher la page (un formulaire des globes peut être en cours de saisie).
  const panel = g => `<div class="ls-panel" data-g="${g}" ${g === cur ? '' : 'hidden'}>${panels[g]}</div>`;
  // Ligue : points que rapporterait le pronostic de chacun si la saison s'arrêtait aujourd'hui (les choix restent cachés)
  const leaguePanel = () => {
    let rank = 0, prev = null;
    const rows = league.map((p, i) => { if (p.pts !== prev) { rank = i + 1; prev = p.pts; }
      const me = p.uid === uid;
      return `<li class="ls-row${me ? ' me' : ''}"><span class="ls-rank">${rank}</span><span class="ls-name">${userAvatar(p, 24)} ${esc(p.name)}</span><span class="ls-hits">${p.hits} bon${p.hits > 1 ? 's' : ''}</span><span class="ls-pts"><b>${fmtPts(p.pts)}<i> pts</i></b></span></li>`; }).join('');
    return `<div class="ls-panel" data-g="L" ${cur === 'L' ? '' : 'hidden'}><ol class="ls-list">${rows}</ol>
      <p class="ls-sub ls-note">Si la saison s'arrêtait aujourd'hui · les choix des autres restent cachés jusqu'à la fin.</p></div>`;
  };
  const label = { M: 'Hommes', F: 'Femmes', L: 'Ligue' };
  return `<div class="ls open">
    ${tabs.length > 1 ? `<div class="ls-head"><div class="seg sm">${tabs.map(v => `<button type="button" class="${cur === v ? 'active' : ''}" data-action="globes-g" data-v="${v}">${label[v]}</button>`).join('')}</div></div>` : '<div class="ls-head"><h3>Ligue</h3></div>'}
    ${Object.keys(panels).map(panel).join('')}${league.length ? leaguePanel() : ''}
  </div>`;
}

// Mondiaux : pronostic du tableau des médailles (3 nations dans l'ordre du total de médailles)
function worldsCard(L, uid) {
  const w = L.worlds;
  if (!w || !w.visible || (w.done && !w.preds[uid])) return '';   // visible le lendemain de la dernière course de l'étape précédente
  const mine = w.preds[uid]?.N || [];
  const S = L.scoring;
  const nat = n => n ? `${flag(n)} ${esc(NATIONS[n] || n)}` : '<span class="muted">—</span>';
  const table = w.table.length ? `<table class="table medal-table"><thead><tr><th>#</th><th>Nation</th><th class="num">🥇</th><th class="num">🥈</th><th class="num">🥉</th><th class="num">Total</th></tr></thead><tbody>
    ${w.table.slice(0, 6).map((x, i) => `<tr class="${mine[i] === x.nation ? 'exact' : mine.includes(x.nation) && i < 3 ? 'near' : ''}"><td class="num">${i + 1}</td><td>${nat(x.nation)}</td><td class="num">${x.g}</td><td class="num">${x.s}</td><td class="num">${x.b}</td><td class="num"><b>${x.total}</b></td></tr>`).join('')}</tbody></table>` : '';
  let body;
  if (w.open) {
    const pool = [...new Set(L.athleteList.map(a => a.nation).filter(Boolean))].sort((a, b) => (NATIONS[a] || a).localeCompare(NATIONS[b] || b, 'fr'));
    const sel = i => `<label>${i + 1}${i ? 'e' : 're'} nation<select name="n${i}" required><option value="">—</option>${pool.map(n => `<option value="${esc(n)}" ${mine[i] === n ? 'selected' : ''}>${esc(NATIONS[n] || n)}</option>`).join('')}</select></label>`;
    body = `<p class="muted small keep">Quelles nations finiront en tête du tableau des médailles (au total) ? Place exacte ${fmtPts(S.worldsMedalExact)} pts, dans le top 3 mais mal placée ${fmtPts(S.worldsMedalPresence)} pts. Modifiable jusqu'au premier départ, ${countdownEl(w.start, L.now)}.</p>
      <form data-submit="worlds" class="stack"><div class="form-grid three">${sel(0)}${sel(1)}${sel(2)}</div><button class="btn primary" type="submit">${mine.length ? 'Modifier' : 'Valider mon pronostic'}</button></form>`;
  } else if (!w.locked) body = '<p class="muted small keep">Le pronostic ouvrira quand le calendrier des Championnats du monde sera publié.</p>';
  else body = `<div class="globe-sum"><div><span class="muted small">Mon pronostic</span><b>${mine.length ? mine.map(nat).join(' · ') : 'Aucun pronostic'}</b></div>
      <div><span class="muted small">${w.done ? 'Points gagnés' : 'Points'}</span><b>${w.done ? `${fmtPts(L.me?.worlds?.pts || 0)} pts` : 'à la fin des Mondiaux'}</b></div></div>${table || '<p class="muted small">Le tableau des médailles se remplira après les premières courses.</p>'}`;
  return `<div class="card worlds-card"><div class="card-head"><h2>${picto('medal1', { size: 22 })} Médailles des Mondiaux · ${esc(stageTitle(w.stage))}</h2>${w.open ? (mine.length ? `<span class="badge ok">${icon('check', 13)} Enregistré</span>` : '<span class="badge warn">À faire</span>') : ''}</div>${body}</div>`;
}
function globesCard(L, uid) {
  const g = L.globes;
  if (!g) return '';
  const mine = g.preds[uid] || null;
  const st = g.standings || null;
  const G = L.me?.globes || {};
  // Nom sur une ligne : nom complet, remplacé par « J. NOM » s'il ne tient pas (fitNames)
  const nameOf = id => id ? fitName(L, id) : '<span class="muted">—</span>';
  let body;
  if (mine && !globesIncomplete(mine)) {
    const inTop = (gd, id) => (st?.[gd] || []).slice(0, GLOBE_N).includes(id);
    const hits = ['M', 'F'].reduce((n, gd) => n + mine[gd].filter(id => inTop(gd, id)).length, 0);
    // Une ligne par place : mon choix en gras, sa place actuelle au général à droite, le nom du biathlète actuellement à cette place en dessous.
    const ord = n => `${n}<sup>e</sup>`;
    const who = id => { const a = L.athletes[id]; return id ? `${a?.nation ? flag(a.nation) + ' ' : ''}${nameOf(id)}` : '<span class="muted">—</span>'; };
    const col = gd => {
      const list = st?.[gd] || [];
      const n = (mine[gd] || []).filter(id => inTop(gd, id)).length;
      return `<div class="globe-col">${st ? `<div class="gp-head"><span class="gp-score">${n}/${GLOBE_N} dans le top 10 actuel</span></div>` : ''}<ol class="gp-list">
      ${Array.from({ length: GLOBE_N }, (_, i) => { const id = mine[gd]?.[i], real = list[i], at = id && inTop(gd, id) ? list.indexOf(id) + 1 : 0;
        const cls = id && real === id ? 'exact' : id && inTop(gd, id) ? 'near' : st ? 'out' : '';
        const chip = !st || !id ? '' : cls === 'exact' ? `<span class="gp-chip exact">${icon('check', 12)} Exact</span>` : at ? `<span class="gp-chip ${cls}">${ord(at)}</span>` : '<span class="gp-chip out">—</span>';
        return `<li class="gp-row ${cls}">${rankBadge(i + 1, i < 3 ? 'season' : '')}<span class="gp-name"><b>${who(id)}</b>${st && real && real !== id ? `<small>${ord(i + 1)} actuel : ${nameOf(real)}</small>` : ''}</span>${chip}</li>`; }).join('')}
      </ol></div>`;
    };
    body = `<div class="globe-sum">
        <div><span class="muted small">Dans le top 10 actuel</span><b>${st ? `${hits} / ${GLOBE_N * 2}` : '—'}</b></div>
      </div>
      ${G.final ? `<p class="pos"><b>Fin de saison : ${fmtPts(G.final.pts)} pts</b></p>` : '<p class="muted small">Points attribués en fin de saison, sur le classement général final.</p>'}
      ${globesTabs(L, { M: col('M'), F: col('F') }, uid)}`;
  } else if (!g.locked) body = `<p class="muted small keep">Pronostiquez le top 10 final du classement général de la Coupe du monde. Attention : votre choix est définitif pour la saison.</p>${globesTabs(L, {}, uid)}${globesForm(L, uid)}`;
  else body = `<p class="muted">Pronostic fermé pour cette saison.</p>${globesTabs(L, {}, uid)}`;
  const done = mine && !globesIncomplete(mine);
  // Pronostic fait : la carte tient sur une ligne, le détail s'ouvre d'un appui
  if (done && !globesOpen) {
    const hits = st ? ['M', 'F'].reduce((n, gd) => n + mine[gd].filter(id => (st[gd] || []).slice(0, GLOBE_N).includes(id)).length, 0) : null;
    return `<button type="button" class="card globes-card globe-line" data-action="globes-toggle" aria-expanded="false">${icon('trophy')}<b class="grow">Gros globe de cristal</b>${hits !== null ? `<span class="gl-score">${hits}/${GLOBE_N * 2}</span>` : ''}${icon('down', 16)}</button>`;
  }
  return `<div class="card globes-card"><div class="card-head"><h2>${icon('trophy')} Gros globe de cristal</h2>${done ? `<span class="row gap-s"><span class="badge ok">${icon('lock', 13)} Définitif</span>${foldBtn(globesOpen, 'globes-toggle', 'le détail des globes')}</span>` : !g.locked ? '<span class="badge warn">À faire</span>' : ''}</div>${body}</div>`;
}

// Écran affiché à l'arrivée dans la ligue tant que le pronostic des globes n'est pas complet.
export function globesOnboarding(L, uid) {
  const prev = L.globes?.preds?.[uid];
  return `<section class="page-head"><div><p class="eyebrow">${prev ? 'Nouveau format' : 'Bienvenue dans la ligue'}</p><h1>Gros globe de cristal</h1></div></section>
    <div class="card globes-card"><p>${prev ? 'Le pronostic du gros globe passe au <b>top 10</b>. Vos 3 premiers choix sont conservés : complétez les places 4 à 10.' : 'Avant de commencer, pronostiquez le <b>top 10 final du classement général</b> de la Coupe du monde, chez les hommes et chez les femmes.'}</p>
    <p class="muted small">Comparé au classement général final, en fin de saison : place exacte ${fmtPts(L.scoring.globeExact)} pts, dans le top 10 mais mal placé ${fmtPts(L.scoring.globePresence)} pts, top 3 exact ${fmtPts(L.scoring.globePerfect)} pts de plus (par classement). Ce choix est <b>définitif pour toute la saison</b>.</p>
    ${globesForm(L, uid)}</div>`;
}

export function submitGlobes(f, fd, btn, c) {
  const pick = g => Array.from({ length: GLOBE_N }, (_, i) => fd.get(`${g}${i}`) || '');
  const pred = { M: pick('M'), F: pick('F') };
  const dup = arr => { const v = arr.filter(Boolean); return new Set(v).size !== v.length; };
  if (dup(pred.M) || dup(pred.F)) { c.toast('Un même biathlète apparaît deux fois.', 'error'); f.dataset.dirty = '1'; return; }
  if (pred.M.some(x => !x) || pred.F.some(x => !x)) { c.toast(`Choisissez les ${GLOBE_N} hommes et les ${GLOBE_N} femmes.`, 'error'); f.dataset.dirty = '1'; return; }
  return Promise.resolve(c.run(() => c.store.savePrediction('globes', pred), out => out === 'pending' ? PENDING_MSG : 'Pronostic du gros globe enregistré.', btn, { offline: true })).then(() => window.scrollTo(0, 0));
}

export default {
  // À chaque arrivée sur la page : la course demandée (lien depuis l'accueil) ou la prochaine course est ouverte
  enter(c, params) { openId = params[0] || undefined; },
  mount(root) { fitNames(root.querySelector('.globes-card')); },
  render(c) {
    const { L, state } = c;
    const uid = state.user.uid;
    const mine = rid => L.predictions[rid]?.[uid] || null;
    const pend = c.store.pendingPredictions();
    const upcoming = L.upcoming.slice(0, 14);
    // Course ouverte devenue verrouillée (départ donné) : on ouvre la suivante
    if (openId && !upcoming.some(r => r.id === openId)) openId = undefined;
    if (openId === undefined && upcoming[0]) openId = upcoming[0].id;
    const locked = L.raceList.filter(r => r.locked && !r.validated && r.status !== 'cancelled').reverse();
    const history = L.validatedRaces.slice().reverse();
    const me = L.me;

    // Courses groupées par étape : lieu, dates et bonus de finale écrits une seule fois
    const groups = [];
    for (const r of upcoming) { const k = r.stageId || r.id; let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k, st: r.stage, races: [] }); g.races.push(r); }
    // Seule la première étape est dépliée : les suivantes tiennent sur une ligne tant qu'on ne les ouvre pas
    const folded = g => g !== groups[0] && !openStages.has(g.k) && !g.races.some(r => r.id === openId);
    const upHtml = upcoming.length ? groups.map(g => `<div class="pg-group">
      <div class="pg-head"><b>${g.st ? `${esc(stageTitle(g.st))}${g.st.country ? ' ' + flag(g.st.country) : ''}` : 'Hors étape'}</b>${g.races[0].summer ? '<span class="badge gold-b">Été · ski-roues</span>' : ''}${g.races[0].finale ? `<span class="badge gold">Finale · gains ×${esc(L.settings.finalePredCoef)}</span>` : ''}${g.races[0].championship ? `<span class="badge gold">Mondiaux · gains ×${esc(L.settings.championshipPredCoef)}</span>` : ''}</div>
      ${folded(g) ? (() => { const left = g.races.filter(r => !mine(r.id)).length;
        return `<div class="acc pg-acc pg-fold"><button class="acc-head" data-action="stage-unfold" data-k="${esc(g.k)}" aria-expanded="false">
          <span class="grow"><b>${g.races.length} course${g.races.length > 1 ? 's' : ''}</b><span class="muted small">à partir du ${esc(fmtDate(g.races[0].start, { weekday: 'short', day: 'numeric', month: 'short' }))}</span></span>
          <span class="right">${left ? `<span class="badge warn">${left} à faire</span>` : `<span class="badge ok">${icon('check', 13)} Tout est fait</span>`}${icon('down', 16)}</span>
        </button></div>`; })() : g.races.map(r => {
        const p = mine(r.id);
        const open = openId === r.id;
        return `<div class="acc pg-acc ${open ? 'open' : ''} ${p ? 'done' : ''}">
        <button class="acc-head" data-action="toggle" data-id="${esc(r.id)}">
          <span class="grow"><b>${esc(raceTitle(r))}</b><span class="muted small">${esc(fmtDate(r.start, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(fmtHour(r.start))}</span></span>
          <span class="right">${p && pend[r.id] ? `<span class="badge warn">${icon('clock', 13)} En attente de réseau</span>` : p ? `<span class="badge ok">${icon('check', 13)} Enregistré</span>` : '<span class="badge warn">À faire</span>'}<span class="small muted">${countdownEl(r.start, L.now)}</span></span>
        </button>
        ${open ? `<div class="acc-body">${formHtml(L, r, p)}</div>` : ''}
      </div>`; }).join('')}</div>`).join('') : empty('Aucune course à venir', 'Les pronostics s\'ouvrent dès qu\'une course est ajoutée au calendrier.');

    const lockedHtml = locked.length ? locked.slice(0, 8).map(r => `<div class="card sub">
      <div class="card-head"><div><span class="badge">${icon('lock', 12)} Verrouillé</span><h3>${esc(raceTitle(r))}</h3><span class="muted small">${esc(fmtDateTime(r.start))}</span></div>
      <button class="btn sm ghost" data-action="others" data-id="${esc(r.id)}">Pronostics de la ligue</button></div>
      ${summary(L, r, mine(r.id))}
      <p class="muted small">${r.hasResult ? 'Résultats saisis, en attente de validation.' : 'En attente des résultats.'}</p>
    </div>`).join('') : '';

    // Historique groupé par étape : total de l'étape en tête, une ligne par course
    const hGroups = [];
    for (const r of history) { const k = r.stageId || r.id; let g = hGroups[hGroups.length - 1]; if (!g || g.k !== k) hGroups.push(g = { k, st: r.stage, rows: [], money: 0 }); const u = L.scores[r.id]?.users?.[uid]; g.rows.push({ r, u }); g.money += u?.predMoney || 0; }
    // Étapes repliées, sauf celle en cours
    const curSt = L.stageWinner?.current?.stage?.id;
    const histHtml = history.length ? hGroups.map(g => `<details class="ph-group" ${g.k === curSt ? 'open' : ''}>
      <summary class="pg-head"><b>${g.st ? `${esc(stageTitle(g.st))}${g.st.country ? ' ' + flag(g.st.country) : ''}` : 'Hors étape'}</b><span class="ph-total ${g.money ? 'pos' : ''}">${fmtM(g.money, true)}</span>${icon('down', 14)}</summary>
      ${g.rows.map(({ r, u }) => `<a class="ph-row" href="#/resultats/${esc(r.id)}/pronos"><span class="grow">${esc(raceTitle(r))}</span><span class="muted small">${u?.predicted ? `${u.predHits} bon${u.predHits > 1 ? 's' : ''}` : 'pas de prono'}</span><b class="${u?.predMoney ? 'pos' : ''}">${u?.predicted ? fmtM(u.predMoney, true) : '—'}</b>${icon('chevron', 14)}</a>`).join('')}
    </details>`).join('') : empty('Pas encore d\'historique', 'Vos gains apparaîtront après la validation des premiers résultats.');

    return `
    <section class="page-head"><div><p class="eyebrow">Pronostics ${demoBadge(L)}</p><h1>Mes pronostics</h1></div>
      <div class="pill-stat"><span class="muted small">Gains cumulés</span><b class="pos">${fmtM(me?.predMoney || 0, true)}</b></div></section>
    ${worldsCard(L, uid)}
    ${globesCard(L, uid)}
    <div class="card"><div class="card-head"><h2>${icon('target')} Courses à venir</h2><button class="link" data-action="rules">Barème des gains</button></div><div class="acc-list">${upHtml}</div></div>
    ${lockedHtml ? `<h2 class="section-title">Pronostics verrouillés</h2>${lockedHtml}` : ''}
    <div class="card"><div class="card-head"><h2>${icon('results')} Historique</h2></div>${histHtml}</div>`;
  },
  actions: {
    toggle: (el, c) => { openId = openId === el.dataset.id ? '' : el.dataset.id; c.rerender(); },
    'globes-toggle': (el, c) => { globesOpen = !globesOpen; c.rerender(); },
    'stage-unfold': (el, c) => { openStages.add(el.dataset.k); c.rerender(); },
    'globes-g': el => { liveG = el.dataset.v; const box = el.closest('.ls');
      box.querySelectorAll('.seg button').forEach(b => b.classList.toggle('active', b === el));
      box.querySelectorAll('.ls-panel').forEach(p => { p.hidden = p.dataset.g !== liveG; }); fitNames(box); },
    rules: (el, c) => {
      const R = c.L.rewards;
      c.openModal(`<h2>Barème des gains (millions)</h2><table class="table"><tbody>
        ${[['Podium : place exacte (chacune)', R.podiumExact], ['Podium : présent mal placé', R.podiumPresence], ['Bonus podium parfait', R.perfectPodium], ['Meilleur tireur', R.bestShooter], ['Fautes du vainqueur exactes', R.winnerMisses], ['Nombre de Français dans le top 10', R.frenchTop10], ['Poursuite : plus grosse remontée', R.bestComeback], [`Coup de cœur (hors ${COUP_DE_COEUR_EXCLUDED} plus chers et ${COUP_DE_COEUR_TOP_PERF} plus performants) dans le top 10`, R.coupDeCoeur], ['Prono du perdant : le plus de fautes au tir (après le Grand-Bornand, ex-aequo tous gagnants)', R.worstShooter]].map(([l, v]) => `<tr><td>${l}</td><td class="num"><b>${fmtM(v, true)}</b></td></tr>`).join('')}
      </tbody></table>
      <h3>Gros globe de cristal (top 10, points Fantasy en fin de saison)</h3><table class="table"><tbody>
        ${[['Place exacte au général', c.L.scoring.globeExact], ['Dans le top 10 mais mal placé', c.L.scoring.globePresence], ['Top 3 exact (par classement)', c.L.scoring.globePerfect]].map(([l, v]) => `<tr><td>${l}</td><td class="num"><b>${fmtPts(v)} pts</b></td></tr>`).join('')}
      </tbody></table>
      <h3>Stage winners</h3><p class="muted small">Avant chaque étape, un homme et une femme de votre équipe : leurs points Fantasy sont multipliés par ${esc(c.L.scoring.stageWinnerCoef)} sur toute l'étape (onglet Équipe).</p>
      <p class="muted small">Championnats du monde : gains multipliés par ${esc(c.L.settings.championshipPredCoef)}. Finale de la saison (Holmenkollen) : gains multipliés par ${esc(c.L.settings.finalePredCoef)}.</p>
      <p class="muted small">Les gains s'ajoutent à votre budget de recrutement dès la validation des résultats. Pour les relais, les pronostics portent sur les nations (podium uniquement).</p>`);
    },
    others: (el, c) => {
      const L = c.L, r = L.races[el.dataset.id] && L.raceList.find(x => x.id === el.dataset.id);
      const all = L.predictions[r.id] || {};
      const rows = L.participants.map(p => `<div class="card sub"><h3>${esc(p.name)}</h3>${summary(L, r, all[p.uid])}</div>`).join('');
      c.openModal(`<h2>Pronostics · ${esc(raceTitle(r))}</h2>${rows}`, {}, { wide: true });
    },
  },
  submits: {
    globes: submitGlobes,
    worlds: (f, fd, btn, c) => c.run(() => c.store.saveWorldsMedals([fd.get('n0'), fd.get('n1'), fd.get('n2')]), 'Pronostic des médailles enregistré.', btn),
    pred: (f, fd, btn, c) => {
      const raceId = fd.get('raceId');
      const g = k => fd.get(k) || '';
      const podium = [0, 1, 2].map(i => g(`podium${i}`));
      const dup = arr => { const v = arr.filter(Boolean); return new Set(v).size !== v.length; };
      if (dup(podium)) { c.toast('Un même choix apparaît deux fois dans le podium.', 'error'); f.dataset.dirty = '1'; return; }
      const nOrNull = k => (fd.get(k) === '' || fd.get(k) === null ? null : Number(fd.get(k)));
      const pred = { podium, winnerMisses: nOrNull('winnerMisses') };
      if (fd.has('bestShooter')) Object.assign(pred, { bestShooter: g('bestShooter'), frenchTop10: nOrNull('frenchTop10') });
      if (fd.has('bestComeback')) pred.bestComeback = g('bestComeback');
      if (fd.has('coupDeCoeur')) pred.coupDeCoeur = g('coupDeCoeur');
      if (fd.has('worstShooter')) pred.worstShooter = g('worstShooter');
      if (!podium.some(Boolean)) { c.toast('Renseignez au moins une place du podium.', 'error'); f.dataset.dirty = '1'; return; }
      // Enregistré : le volet se referme
      Promise.resolve(c.run(() => c.store.savePrediction(raceId, pred), PRED_OK, btn, { offline: true })).then(ok => { if (ok) { openId = ''; c.rerender(); } });
    },
  },
};
