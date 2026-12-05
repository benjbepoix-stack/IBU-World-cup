import { esc, fmtPts, fmtDate, fmtHour, eventAnnounced } from '../core/utils.js';
import { icon, raceTitle, countdownEl, rankBadge, empty, demoBadge, athleteName, teamName, flag, raceImg, stageTitle, stageKind, picto, userAvatar, teamAlertBanner, badgesHtml } from '../ui.js';
import { isRelay } from '../core/scoring.js';
import { weeklyCardHtml, REGLAGE_MAX } from './minigame.js';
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

    const autoNews = L.validatedRaces.slice(-3).reverse().map(r => {
      const s = L.scores[r.id]?.summary || {};
      const w = s.winnerId ? (isRelay(r) ? teamName(s.winnerId) : athleteName(L, s.winnerId)) : '—';
      return { at: L.scores[r.id]?.computedAt || r.start, title: `Résultats : ${raceTitle(r)}`, html: `Victoire de ${w}. Points Fantasy et gains distribués.`, link: `#/resultats/${r.id}` };
    });
    const news = [...L.news.map(n => ({ at: n.at, title: n.title, html: esc(n.body || '') })), ...autoNews].sort((a, b) => b.at - a.at).slice(0, 3);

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

    const top = L.byGeneral.slice(0, 5);
    return `
    <section class="home-hero">
      ${timeline}
      <div class="hh-center">
        <p class="kicker ${current?.championship ? 'gold' : ''}">${current ? stageKind(current) : 'Coupe du monde'} ${demoBadge(L)}</p>
        ${current ? `<a class="glass-pill" href="#/calendrier">${esc(stageTitle(current))} ${icon('arrow', 22)}</a>
          <p class="hh-sub">${current.country ? flag(current.country) + ' · ' : ''}${esc(dateRange(current.first, current.last))}${current.championship ? ` · points ×${esc(L.settings.championshipCoef)}` : ''}${current.home ? ` · Français ×${esc(L.settings.homeStageCoef)}` : ''}${current.finale ? ` · pronos ×${esc(L.settings.finalePredCoef)}` : ''}</p>`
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
      ${teamAlertBanner(L)}
      ${weeklyCardHtml(L)}
      ${L.stageWinner?.next && !L.stageWinner.next.pick && L.me?.roster.length && L.stageWinner.next.stage.first - t < 5 * 86400e3 ? `<a class="feature-banner" href="#/equipe"><span class="fb-ico">${icon('bolt', 22)}</span><span class="grow"><b>Stage winners : ${esc(stageTitle(L.stageWinner.next.stage))}</b><small>Choisissez un homme et une femme de votre équipe, points ×${esc(L.scoring.stageWinnerCoef)} sur l'étape · ${countdownEl(L.stageWinner.next.stage.first, t)}</small></span>${icon('arrow', 20)}</a>` : ''}
      ${L.me && !L.minigame.mine ? `<a class="feature-banner" href="#" data-action="open-daily"><span class="fb-ico">${picto('tir', { size: 28 })}</span><span class="grow"><b>${L.minigame.special ? `⭐ Tir spécial · ${esc(L.minigame.special)}` : 'Tir du jour'}</b><small>5 cibles${L.minigame.special ? ' plus petites' : ''}, 1 essai : blanchissez-les toutes pour +${fmtPts(L.minigame.pts)} pts</small></span>${icon('arrow', 20)}</a>` : ''}
      ${L.me ? `<a class="feature-banner slim" href="#" data-action="reglage-open"><span class="fb-ico">${picto('tir', { size: 24 })}</span><span class="grow"><b>Réglage du tir</b><small>${REGLAGE_MAX} essais par jour pour s'entraîner, sans points</small></span>${icon('arrow', 20)}</a>` : ''}
      ${L.pendingPred && L.pendingPred.id === L.nextRace?.id ? `<a class="feature-banner warn ${L.urgentPred ? 'urgent' : ''}" href="#/pronostics/${esc(L.pendingPred.id)}"><span class="fb-ico">${icon('target', 22)}</span><span class="grow"><b>Pronostic à faire : ${esc(raceTitle(L.pendingPred))}</b><small>Départ dans ${countdownEl(L.pendingPred.start, t)}. Remplissez votre podium avant le départ.</small></span>${icon('arrow', 20)}</a>` : ''}
      ${(() => { const s = L.stageList.find(x => x.championship && eventAnnounced(x, t, L.stageList)); return !s ? '' : `<a class="feature-banner gold" href="#/calendrier"><span class="fb-ico">${picto('trophy', { size: 26 })}</span><span class="grow"><b>Championnats du monde · ${esc(stageTitle(s))}</b><small>Points Fantasy ×${esc(L.settings.championshipCoef)}, gains de pronostics ×${esc(L.settings.championshipPredCoef)} et un titre de champion du monde de la ligue</small></span>${icon('arrow', 20)}</a>`; })()}
      ${eventBanners(L, t)}

      <div class="card">
        <div class="card-head"><h2>${icon('news')} Dernières actualités</h2></div>
        ${news.length ? `<ul class="news">${news.map(n => `<li><span class="muted small">${esc(fmtDate(n.at, { day: 'numeric', month: 'short' }))}</span><div><b>${n.link ? `<a href="${n.link}">${esc(n.title)}</a>` : esc(n.title)}</b><p>${n.html}</p></div></li>`).join('')}</ul>` : empty('Pas encore d\'actualité')}
      </div>
      <div class="card">
        <div class="card-head"><h2>${icon('trophy')} Classement provisoire</h2><a href="#/classement" class="link">Tout voir</a></div>
        ${top.length ? `<ol class="leader">${top.map(p => `<li class="${p.uid === me?.uid ? 'me' : ''}">${rankBadge(p.rank_general, 'season')}${userAvatar(p, 28)}<span class="grow">${esc(p.name)}</span><b>${fmtPts(p.general)}</b><span class="muted small">pts</span></li>`).join('')}</ol>` : empty('Aucun participant')}
      </div>
      ${me ? badgesCard(me) : ''}
    </section>`;
  },
  mount(root) {
    const cur = root.querySelector('.tl-item[data-current]');
    const tl = root.querySelector('#timeline');
    if (cur && tl) tl.scrollLeft = cur.offsetLeft - tl.clientWidth / 2 + cur.clientWidth / 2;
  },
};

// Badges : seulement ceux gagnés ; ceux à gagner restent repliés
function badgesCard(me) {
  const n = Object.keys(me.badges || {}).length;
  const locked = BADGES.filter(b => !me.badges?.[b.id]);
  return `<div class="card badges-card"><div class="card-head"><h2>${picto('trophy', { size: 22 })} Mes badges</h2><span class="badge">${n}</span></div>
    ${n ? badgesHtml(me, { all: false }) : '<p class="muted small keep">Aucun badge pour l\'instant.</p>'}
    ${locked.length ? `<details class="badges-more"><summary class="muted small">${locked.length} badge${locked.length > 1 ? 's' : ''} à gagner</summary><div class="badges">${locked.map(b => `<div class="badge-item locked" title="${esc(b.desc)}">${picto(b.pk, { size: 30, chip: true })}<b>${esc(b.label)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div></details>` : ''}</div>`;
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
