import { esc, fmtM, fmtPts, fmtDateTime, fmtDate } from '../core/utils.js';
import { icon, stat, raceTitle, raceWhere, formatTag, genderTag, countdownEl, rankBadge, empty, demoBadge, lineChart, SERIES_COLORS, athleteName, teamName } from '../ui.js';
import { isRelay } from '../core/scoring.js';

export default {
  render({ L, state }) {
    const me = L.me;
    const total = L.participants.length;
    const next = L.nextRace;
    const myPred = next ? L.predictions[next.id]?.[state.user.uid] : null;

    const autoNews = L.validatedRaces.slice(-3).reverse().map(r => {
      const s = L.scores[r.id]?.summary || {};
      const w = s.winnerId ? (isRelay(r) ? teamName(s.winnerId) : athleteName(L, s.winnerId)) : '—';
      return { at: L.scores[r.id]?.computedAt || r.start, title: `Résultats : ${raceTitle(r)}`, html: `Victoire de ${w}. Points Fantasy et gains distribués.`, link: `#/resultats/${r.id}` };
    });
    const news = [...L.news.map(n => ({ at: n.at, title: n.title, html: esc(n.body || '') })), ...autoNews].sort((a, b) => b.at - a.at).slice(0, 5);

    const onboarding = !L.athleteList.length ? `<div class="card accent-card">
        <h2>${icon('info')} Ligue vide</h2>
        ${state.isAdmin
          ? `<p>Aucun biathlète ni course dans l'espace <b>${L.isDemo ? 'démonstration' : 'officiel'}</b>. Rendez-vous dans l'administration pour saisir le calendrier et les biathlètes officiels, ou pour charger les données de démonstration fictives.</p><a class="btn primary" href="#/admin">Ouvrir l'administration</a>`
          : '<p>L\'administrateur n\'a pas encore saisi les biathlètes et le calendrier de la saison. Revenez bientôt !</p>'}
      </div>` : '';

    const top = L.byGeneral.slice(0, 5);
    return `
    <section class="page-head">
      <div><p class="eyebrow">${esc(L.settings.leagueName)} ${demoBadge(L)}</p><h1>Bonjour ${esc(me?.name || '')}</h1></div>
    </section>
    ${onboarding}
    <div class="stats-grid">
      ${stat('Classement', me ? `${me.rank_general}<small>/${total}</small>` : '—', `${fmtPts(me?.general || 0)} pts au général`, 'red')}
      ${stat('Points Fantasy', fmtPts(me?.fantasy || 0), `${L.validatedRaces.length} course(s) comptabilisée(s)`)}
      ${stat('Budget disponible', fmtM(me?.budget ?? L.settings.initialBudget), `dont ${fmtM(me?.predMoney || 0, true)} gagnés en pronostics`, 'blue')}
      ${stat('Valeur de l\'équipe', fmtM(me?.teamValue || 0), `${me?.men || 0}/${L.settings.maxMen} H · ${me?.women || 0}/${L.settings.maxWomen} F`)}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><h2>${icon('clock')} Prochaine course</h2><a href="#/calendrier" class="link">Calendrier</a></div>
        ${next ? `
          <div class="next-race">
            <div class="row wrap gap-s">${formatTag(next)} ${genderTag(next.gender)}</div>
            <h3>${esc(raceTitle(next))}</h3>
            <p class="muted">${raceWhere(next)} · ${esc(fmtDateTime(next.start))}</p>
            <div class="big-countdown">${countdownEl(next.start, L.now)}</div>
            <a class="btn ${myPred ? 'ghost' : 'primary'} block" href="#/pronostics/${next.id}">${myPred ? `${icon('check', 16)} Pronostic enregistré — modifier` : 'Faire mon pronostic'}</a>
          </div>` : empty('Aucune course programmée', 'Le calendrier n\'a pas encore de course à venir.')}
      </div>
      <div class="card">
        <div class="card-head"><h2>${icon('market')} Mercato</h2><a href="#/mercato" class="link">Ouvrir</a></div>
        <div class="mercato-state ${L.mercato.open ? 'open' : 'closed'}">
          <span class="dot"></span><b>${L.mercato.open ? 'Ouvert' : 'Fermé'}</b><span class="muted">${esc(L.mercato.label)}</span>
        </div>
        ${L.mercato.open && L.mercato.until ? `<p class="muted small">Fermeture dans ${countdownEl(L.mercato.until, L.now)}</p>` : ''}
        ${!L.mercato.open && L.mercato.nextOpen ? `<p class="muted small">Réouverture dans ${countdownEl(L.mercato.nextOpen, L.now)}</p>` : ''}
        ${me && (me.men < L.settings.maxMen || me.women < L.settings.maxWomen) ? `<p class="hint">${icon('info', 15)} Votre équipe est incomplète : ${L.settings.maxMen - me.men} homme(s) et ${L.settings.maxWomen - me.women} femme(s) à recruter.</p>` : ''}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><h2>${icon('trophy')} Classement provisoire</h2><a href="#/classement" class="link">Tout voir</a></div>
        ${top.length ? `<ol class="leader">${top.map(p => `<li class="${p.uid === me?.uid ? 'me' : ''}">${rankBadge(p.rank_general)}<span class="grow">${esc(p.name)}</span><b>${fmtPts(p.general)}</b><span class="muted small">pts</span></li>`).join('')}</ol>` : empty('Aucun participant')}
      </div>
      <div class="card">
        <div class="card-head"><h2>${icon('news')} Dernières actualités</h2></div>
        ${news.length ? `<ul class="news">${news.map(n => `<li><span class="muted small">${esc(fmtDate(n.at, { day: 'numeric', month: 'short' }))}</span><div><b>${n.link ? `<a href="${n.link}">${esc(n.title)}</a>` : esc(n.title)}</b><p>${n.html}</p></div></li>`).join('')}</ul>` : empty('Pas encore d\'actualité')}
      </div>
    </div>

    ${me && me.series.length > 1 && me.fantasy ? `<div class="card"><div class="card-head"><h2>${icon('bolt')} Ma progression</h2></div>${lineChart([{ name: me.name, color: SERIES_COLORS[0], points: me.series }])}</div>` : ''}
    `;
  },
};
