// Page « Le mercato est ouvert » de la pop-up de lancement (juste après la prochaine course),
// tant que le mercato est ouvert : délai, budget et valeur de l'équipe.
import { fmtM } from '../core/utils.js';
import { photoFrame, layerStyles } from '../core/photo-frame.js';
import { icon, countdownEl, picto } from '../ui.js';

export function pageMercato(L) {
  const me = L.me, m = L.mercato;
  // Mercato réel ouvert et équipe déjà constituée (pas en simulation administrateur)
  if (!me || !m?.open || m.simulated || me.firstTeamAt === null) return null;
  const ls = layerStyles(photoFrame(L.settings, 'mercato'));
  return { key: 'mercato', label: `${picto('swap', { size: 18 })} Mercato`, html: `<div class="mp">
    <div class="mp-hero"><div class="mp-hero-bg" style="${ls.bg}"></div><div class="mp-hero-img" style="${ls.img}"></div>
      <div class="mp-hero-t"><span class="mp-pill"><span class="dot"></span>Mercato ouvert</span><h2>C'est le moment de renforcer ton équipe</h2>
        ${m.until ? `<p>${icon('clock', 15)} Fermeture dans ${countdownEl(m.until, L.now)}</p>` : ''}</div>
    </div>
    <div class="mp-tiles">
      <div><small>Budget</small><b>${fmtM(me.budget)}</b></div>
      <div><small>Valeur équipe</small><b>${fmtM(me.teamValue)}</b></div>
    </div>
    <a class="btn block mp-go" href="#/mercato" data-action="daily-go" data-href="#/mercato">Aller au mercato ${icon('arrow', 18)}</a>
  </div>` };
}
