// Page « Le mercato est ouvert » de la pop-up de lancement (juste après la prochaine course),
// tant que le mercato est ouvert : délai, transferts restants, budget et mouvements de prix de mon équipe.
import { esc, fmtM } from '../core/utils.js';
import { photoFrame, layerStyles } from '../core/photo-frame.js';
import { avatar, icon, countdownEl, flag, picto } from '../ui.js';

export function pageMercato(L) {
  const me = L.me, m = L.mercato, T = L.transfers || {};
  // Mercato réel ouvert et équipe déjà constituée (pas en simulation administrateur)
  if (!me || !m?.open || m.simulated || me.firstTeamAt === null) return null;
  const ls = layerStyles(photoFrame(L.settings, 'mercato'));
  // Mes biathlètes : plus forte hausse et plus forte baisse de prix depuis l'achat
  const moves = (me.roster || []).filter(x => x.athlete).map(x => ({ x, d: (x.athlete.price || 0) - (x.boughtPrice || 0) }));
  const up = moves.filter(v => v.d > 0.05).sort((a, b) => b.d - a.d)[0];
  const down = moves.filter(v => v.d < -0.05).sort((a, b) => a.d - b.d)[0];
  const moveRow = (v, label) => v ? `<div class="mp-move">${avatar({ id: v.x.id, ...v.x.athlete }, 34)}<span class="grow"><small>${label}</small><b>${esc(v.x.athlete.name)} ${flag(v.x.athlete.nation)}</b></span><span class="mp-delta ${v.d > 0 ? 'pos' : 'neg'}">${fmtM(v.d, true)}</span></div>` : '';
  const left = T.unlimited ? 'Illimités' : `${T.left}<small>/${T.limit}</small>`;
  return { key: 'mercato', label: `${picto('swap', { size: 18 })} Mercato`, html: `<div class="mp">
    <div class="mp-hero"><div class="mp-hero-bg" style="${ls.bg}"></div><div class="mp-hero-img" style="${ls.img}"></div>
      <div class="mp-hero-t"><span class="mp-pill"><span class="dot"></span>Mercato ouvert</span><h2>C'est le moment de renforcer ton équipe</h2>
        ${m.until ? `<p>${icon('clock', 15)} Fermeture dans ${countdownEl(m.until, L.now)}</p>` : ''}</div>
    </div>
    <div class="mp-tiles">
      <div><small>Transferts</small><b>${left}</b></div>
      <div><small>Budget</small><b>${fmtM(me.budget)}</b></div>
      <div><small>Valeur équipe</small><b>${fmtM(me.teamValue)}</b></div>
    </div>
    ${up || down ? `<div class="mp-moves">${moveRow(up, 'Plus forte hausse')}${moveRow(down, 'Plus forte baisse')}</div>` : ''}
    <a class="btn block mp-go" href="#/mercato" data-action="daily-go" data-href="#/mercato">Aller au mercato ${icon('arrow', 18)}</a>
  </div>` };
}
