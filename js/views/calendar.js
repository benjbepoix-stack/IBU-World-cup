import { esc, fmtDate, fmtHour } from '../core/utils.js';
import { NATIONS } from '../core/defaults.js';
import { icon, formatTag, genderTag, raceTitle, raceStatus, flag, empty, demoBadge, raceImg, stageTitle, stageKind } from '../ui.js';

const F = { gender: '', show: 'upcoming' };

export default {
  render({ L }) {
    const t = L.now;
    const match = r => (!F.gender || r.gender === F.gender) && (F.show === 'all' || r.start > t || (r.start <= t && !r.validated));
    const stages = L.stageList.map(s => ({ ...s, list: s.races.filter(match) })).filter(s => s.list.length);
    const orphan = L.raceList.filter(r => !r.stage && match(r));
    const block = (title, sub, list, s = null) => `<div class="card stage ${s?.championship ? 'champ' : ''}">
      <div class="stage-head"><div>${s ? `<p class="stage-kind">${stageKind(s)}</p>` : ''}<h2>${title}</h2><p class="muted small">${sub}</p></div></div>
      <div class="race-list">${list.map(r => `
        <a class="race-row ${r.status === 'cancelled' ? 'cancelled' : ''}" href="${r.hasResult ? `#/resultats/${r.id}` : `#/pronostics/${r.id}`}">
          <div class="race-date"><b>${esc(fmtDate(r.start, { day: 'numeric' }))}</b><span>${esc(fmtDate(r.start, { month: 'short' }))}</span></div>
          <span class="race-thumb">${raceImg(r)}</span>
          <div class="grow"><span class="row wrap gap-s">${formatTag(r)} ${genderTag(r.gender)}</span><b>${esc(raceTitle(r))}</b>
            <span class="muted small">${esc(fmtDate(r.start, { weekday: 'long' }))} · ${esc(fmtHour(r.start))}</span><span class="race-status-m">${raceStatus(r, t)}</span></div>
          <div class="right">${raceStatus(r, t)}</div>
        </a>`).join('')}</div>
    </div>`;
    const html = stages.map(s => block(
      esc(stageTitle(s)),
      `${s.country ? `${flag(s.country)} ${esc(NATIONS[s.country] || s.country)} · ` : ''}${esc(fmtDate(s.first, { day: 'numeric', month: 'long' }))} → ${esc(fmtDate(s.last, { day: 'numeric', month: 'long', year: 'numeric' }))}`,
      s.list, s)).join('') + (orphan.length ? block('Courses hors étape', '', orphan) : '');
    return `
    <section class="page-head"><div><p class="eyebrow">Calendrier ${demoBadge(L)}</p><h1>Coupe du monde ${esc(L.settings.season)}</h1></div></section>
    <div class="row wrap gap-s toolbar">
      <div class="seg sm">${[['upcoming', 'À venir'], ['all', 'Toute la saison']].map(([v, l]) => `<button class="${F.show === v ? 'active' : ''}" data-action="cal-show" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="seg sm">${[['', 'Tous'], ['M', 'Hommes'], ['F', 'Femmes'], ['X', 'Mixte']].map(([v, l]) => `<button class="${F.gender === v ? 'active' : ''}" data-action="cal-g" data-v="${v}">${l}</button>`).join('')}</div>
    </div>
    ${L.raceList.length ? '' : `<p class="hint">${icon('info', 15)} Le calendrier officiel n'est pas inventé par l'application : il est saisi ou importé par l'administrateur à partir des informations publiées par l'IBU.</p>`}
    ${html || empty(L.raceList.length ? 'Aucune course pour ce filtre' : 'Calendrier vide', L.raceList.length ? 'Affichez toute la saison pour voir les courses passées.' : '')}
    <p class="muted small">Heures affichées dans votre fuseau horaire.</p>`;
  },
  actions: {
    'cal-show': (el, c) => { F.show = el.dataset.v; c.rerender(); },
    'cal-g': (el, c) => { F.gender = el.dataset.v; c.rerender(); },
  },
};
