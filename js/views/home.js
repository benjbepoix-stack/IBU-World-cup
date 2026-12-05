import { esc, fmtPts, fmtDate, fmtHour, eventAnnounced, round1 } from '../core/utils.js';
import { icon, raceTitle, countdownEl, rankBadge, empty, demoBadge, flag, raceImg, stageTitle, stageKind, picto, userAvatar, teamAlertBanner, badgesHtml } from '../ui.js';
import { weeklyCardHtml } from './minigame.js';
import { BADGES } from '../core/league-extras.js';
import { mercatoSub } from './mercato.js';

const dateRange = (a, b) => {
  if (!a) return 'Dates à venir';
  const da = new Date(a), db = new Date(b || a);
  const sameMonth = da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear();
  if (sameMonth) return `${da.getDate()}–${db.getDate()} ${fmtDate(b || a, { month: 'short', year: 'numeric' })}`;
  return `${fmtDate(a, { day: 'numeric', month: 'short' })} – ${fmtDate(b || a, { day: 'numeric', month: 'short', year: 'numeric' })}`;
};

export default {
  render({ L, state }) {
    const me = L.me;
    const t = L.now;
    const next = L.nextRace;
    const stages = L.stageList.filter(s => s.first);
    const current = stages.find(s => s.last && s.last + 6 * 3600e3 >= t) || stages[stages.length - 1] || null;
    const upcoming = L.upcoming.slice(0, 8);
    const myPred = rid => L.predictions[rid]?.[state.user.uid];

    const timeline = stages.length ? `<div class="timeline" id="timeline">
      ${stages.map((s, i) => `<a class="tl-item ${s === current ? 'active' : ''} ${s.last && s.last < t && s !== current ? 'past' : ''}" href="#/calendrier" ${s === current ? 'data-current' : ''}>
        <span class="tl-flag">${s.country ? flag(s.country) : ''}</span>
        <span class="tl-date">${esc(dateRange(s.first, s.last))}</span>
        <span class="tl-dot">${i + 1}</span>
      </a>`).join('')}
    </div>` : '';

    const rail = upcoming.length ? `<div class="race-rail" id="race-rail">${upcoming.map(r => `
      <article class="race-card">
        ${raceImg(r)}
        <div class="race-card-body">
          <h3>${esc(raceTitle(r))}</h3>
          <p>${esc(fmtDate(r.start, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(fmtHour(r.start))}</p>
          <a class="btn outline-light sm" href="#/pronostics/${esc(r.id)}">${myPred(r.id) ? `${icon('check', 15)} Pronostic fait` : 'Pronostiquer'}</a>
        </div>
      </article>`).join('')}</div>` : '';

    const onboarding = !L.athleteList.length ? `<div class="card accent-card">
        <h2>${icon('info')} Ligue vide</h2>
        ${state.isAdmin
          ? `<p>Aucun biathlète ni course dans l'espace <b>${L.isDemo ? 'démonstration' : 'officiel'}</b>. Rendez-vous dans l'administration pour saisir le calendrier et les biathlètes officiels, ou pour charger les données de démonstration fictives.</p><a class="btn primary" href="#/admin">Ouvrir l'administration</a>`
          : '<p>L\'administrateur n\'a pas encore saisi les biathlètes et le calendrier de la saison. Revenez bientôt !</p>'}
      </div>` : '';

    const top = L.byGeneral.slice(0, 3);
    return `
    <section class="home-hero">
      ${timeline}
      <div class="hh-center">
        <p class="kicker ${current?.championship ? 'gold' : ''}">${current ? stageKind(current) : 'Coupe du monde'} ${demoBadge(L)}</p>
        ${current ? `<a class="glass-pill" href="#/calendrier">${esc(stageTitle(current))} ${icon('arrow', 22)}</a>
          ${(() => { const extra = [current.championship ? `points ×${esc(L.settings.championshipCoef)}` : '', current.home ? `Français ×${esc(L.settings.homeStageCoef)}` : '', current.finale ? `pronos ×${esc(L.settings.finalePredCoef)}` : ''].filter(Boolean); return extra.length ? `<p class="hh-sub">${extra.join(' · ')}</p>` : ''; })()}`
          : `<a class="glass-pill" href="#/calendrier">Calendrier ${icon('arrow', 22)}</a>`}
        ${next ? `<p class="hh-count">${icon('clock', 15)} Prochain départ dans ${countdownEl(next.start, t)}</p>` : ''}
      </div>
      ${rail}
    </section>

    <section class="sheet">
      ${onboarding}
      <a class="mercato-banner ${L.mercato.open ? 'open' : 'closed'}" href="#/mercato">
        <span class="dot"></span>
        <span class="grow"><b>Mercato ${L.mercato.open ? 'ouvert' : 'fermé'}</b><small>${mercatoSub(L)}</small></span>
        ${icon('arrow', 20)}
      </a>
      ${weeklyCardHtml(L)}
      ${todoCard(L, t, myPred)}
      ${(() => { const s = L.stageList.find(x => x.championship && eventAnnounced(x, t, L.stageList)); return !s ? '' : `<a class="feature-banner gold" href="#/calendrier"><span class="fb-ico">${picto('trophy', { size: 26 })}</span><span class="grow"><b>Championnats du monde · ${esc(stageTitle(s))}</b><small>Points Fantasy ×${esc(L.settings.championshipCoef)}, gains de pronostics ×${esc(L.settings.championshipPredCoef)} et un titre de champion du monde de la ligue</small></span>${icon('arrow', 20)}</a>`; })()}
      ${eventBanners(L, t)}

      ${leagueNews(L)}
      ${leagueCard(L, me, top)}
    </section>`;
  },
  mount(root) {
    const cur = root.querySelector('.tl-item[data-current]');
    const tl = root.querySelector('#timeline');
    if (cur && tl) tl.scrollLeft = cur.offsetLeft - tl.clientWidth / 2 + cur.clientWidth / 2;
  },
};

// « À faire » : une ligne courte par action du moment, cochée une fois faite
function todoCard(L, t, myPred) {
  if (!L.me) return teamAlertBanner(L);
  const rows = [];
  const row = ({ href = '#', action = '', ico, title, sub = '', done = false, warn = false, side = '' }) => rows.push({ done, html: `<div class="todo-row${done ? ' done' : ''}${warn ? ' warn' : ''}">
      <a class="todo-main" href="${href}"${action ? ` data-action="${action}"` : ''}><span class="todo-ico">${done ? icon('check', 18) : ico}</span><span class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${side ? '' : icon('arrow', 18)}</a>${side}</div>` });
  const a = L.teamAlert;
  if (a) row({ href: '#/mercato', ico: icon('team', 18), warn: true, title: `Compléter l'équipe · ${a.men}/${L.settings.maxMen} H, ${a.women}/${L.settings.maxWomen} F`, sub: `Départ dans ${countdownEl(a.race.start, t)}` });
  const sw = L.stageWinner?.next;
  if (sw && L.me.roster.length && sw.stage.first - t < 5 * 86400e3) row({ href: '#/equipe', ico: icon('bolt', 18), done: !!sw.pick, title: sw.pick ? 'Stage winners choisis' : `Stage winners · ${esc(stageTitle(sw.stage))}`, sub: sw.pick ? '' : `Points ×${esc(L.scoring.stageWinnerCoef)} · verrouillé dans ${countdownEl(sw.stage.first, t)}` });
  const g = L.minigame;
  if (!g.seasonOver) row({ action: g.mine ? '' : 'open-daily', href: g.mine ? '#/' : '#', ico: picto('tir', { size: 20 }), done: !!g.mine, title: g.mine ? `Tir du jour · ${g.mine.done ? `${g.mine.hits}/5` : 'en cours'}` : (g.special ? `⭐ Tir spécial · ${esc(g.special)}` : 'Tir du jour'), sub: g.mine ? '' : `5 cibles, 1 essai · +${fmtPts(g.pts)} pts`,
    side: `<button type="button" class="todo-side" data-action="reglage-open">S'entraîner</button>` });
  const r = L.nextRace;
  if (r) { const done = !!myPred(r.id); row({ href: `#/pronostics/${esc(r.id)}`, ico: icon('target', 18), done, warn: !done && L.urgentPred, title: done ? `Pronostic fait · ${esc(raceTitle(r))}` : `Pronostic · ${esc(raceTitle(r))}`, sub: done ? '' : `Départ dans ${countdownEl(r.start, t)}` }); }
  if (!rows.length) return '';
  const left = rows.filter(x => !x.done).length;
  rows.sort((x, y) => x.done - y.done);
  return `<div class="card todo-card"><div class="card-head"><h2>${picto('flag', { size: 22 })} À faire</h2><span class="badge${left ? ' warn' : ''}">${left ? `${left} sur ${rows.length}` : 'Tout est fait'}</span></div>
    <div class="todo-list">${rows.map(x => x.html).join('')}</div></div>`;
}

// Actus écrites par l'administrateur (les résultats sont déjà dans Résultats) : seulement les 10 derniers jours
function leagueNews(L) {
  const n = L.news.filter(x => L.now - x.at < 10 * 86400e3).sort((a, b) => b.at - a.at)[0];
  return n ? `<div class="card news-card"><span class="muted small">${esc(fmtDate(n.at, { day: 'numeric', month: 'short' }))}</span><b>${esc(n.title)}</b>${n.body ? `<p>${esc(n.body)}</p>` : ''}</div>` : '';
}

// « Ma ligue » : mon rang, l'écart, ma dernière course, le podium et les badges en une rangée
function leagueCard(L, me, top) {
  if (!top.length) return `<div class="card">${empty('Aucun participant')}</div>`;
  let head = '';
  if (me) {
    const rank = me.rank_general, n = L.participants.length;
    const others = L.byGeneral.filter(p => p.uid !== me.uid);
    const ref = rank === 1 ? others[0] : L.byGeneral[0];
    const gap = ref ? Math.abs((me.general || 0) - (ref.general || 0)) : null;
    const lastR = L.validatedRaces[L.validatedRaces.length - 1];
    const u = lastR ? L.scores[lastR.id]?.users?.[me.uid] : null;
    const lastPts = u ? round1((u.fantasy || 0) + (u.predMoney || 0) * Number(L.settings.generalPredictionWeight || 0)) : null;
    head = `<div class="ml-me">
      <div class="ml-rank"><b>${rank ? `${rank}<sup>${rank === 1 ? 'er' : 'e'}</sup>` : '–'}</b><small>sur ${n}</small></div>
      <div class="ml-lines">
        ${gap !== null && n > 1 ? `<div><span>${rank === 1 ? 'Avance sur le 2<sup>e</sup>' : 'Retard sur le 1<sup>er</sup>'}</span><b class="${rank === 1 ? 'up' : 'down'}">${rank === 1 ? '+' : '−'}${fmtPts(gap)} pts</b></div>` : ''}
        ${lastPts !== null ? `<div><span>Dernière course</span><b>+${fmtPts(lastPts)} pts</b></div>` : ''}
      </div></div>`;
  }
  const list = `<ol class="leader">${top.map(p => `<li class="${p.uid === me?.uid ? 'me' : ''}">${rankBadge(p.rank_general, 'season')}${userAvatar(p, 28)}<span class="grow">${esc(p.name)}</span><b>${fmtPts(p.general)}</b><span class="muted small">pts</span></li>`).join('')}</ol>`;
  return `<div class="card league-card"><div class="card-head"><h2>${icon('trophy')} Ma ligue</h2><a href="#/classement" class="link">Classement</a></div>${head}${list}${me ? badgesRow(me) : ''}</div>`;
}

// Badges en une rangée d'icônes ; le détail (et ceux à gagner) se déplie au toucher
function badgesRow(me) {
  const got = BADGES.filter(b => me.badges?.[b.id]);
  const locked = BADGES.filter(b => !me.badges?.[b.id]);
  return `<details class="badges-row"><summary><span class="br-icons">${got.length ? got.map(b => `<span class="br-ico" title="${esc(b.label)}">${picto(b.pk, { size: 22 })}</span>`).join('') : '<span class="muted small">Aucun badge pour l\'instant</span>'}</span><span class="br-n">${got.length} badge${got.length > 1 ? 's' : ''} ${icon('chevron', 14)}</span></summary>
    ${got.length ? badgesHtml(me, { all: false }) : ''}
    ${locked.length ? `<p class="muted small keep br-more">À gagner</p><div class="badges">${locked.map(b => `<div class="badge-item locked" title="${esc(b.desc)}">${picto(b.pk, { size: 30, chip: true })}<b>${esc(b.label)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div>` : ''}</details>`;
}

// Événements spéciaux : étape à domicile (Grand-Bornand) et finale de saison (Holmenkollen),
// annoncés en même temps que la pop-up : à partir du lundi de la semaine de l'étape (règle dans utils.js).
function eventBanners(L, t) {
  const home = L.stageList.find(s => s.home && eventAnnounced(s, t, L.stageList));
  const fin = L.stageList.find(s => s.finale && eventAnnounced(s, t, L.stageList));
  let out = '';
  if (home) out += `<a class="feature-banner gold" href="#/mercato"><span class="fb-ico">${flag(home.country || 'FRA')}</span><span class="grow"><b>Étape à domicile · ${esc(stageTitle(home))}</b><small>Points Fantasy des biathlètes français ×${esc(L.settings.homeStageCoef)} sur toute l'étape. C'est le moment d'avoir des Bleus dans l'équipe !</small></span>${icon('arrow', 20)}</a>`;
  if (fin) out += `<a class="feature-banner gold" href="#/classement"><span class="fb-ico">${picto('globe', { size: 26 })}</span><span class="grow"><b>Finale de la saison · ${esc(stageTitle(fin))}</b><small>Gains de pronostics ×${esc(L.settings.finalePredCoef)} sur toutes les courses, puis la révélation des globes en direct dans Classements.</small></span>${icon('arrow', 20)}</a>`;
  return out;
}
