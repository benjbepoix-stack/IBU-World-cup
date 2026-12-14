// Page « Le mercato est ouvert » de la pop-up de lancement (juste après la prochaine course),
// tant que le mercato est ouvert : délai, transferts restants, budget et plus fortes hausses de prix de la saison.
import { esc, fmtM } from '../core/utils.js';
import { photoFrame, layerStyles } from '../core/photo-frame.js';
import { avatar, icon, countdownEl, flag, picto, priceSeries } from '../ui.js';

export function pageMercato(L) {
  const me = L.me, m = L.mercato;
  // Mercato réel ouvert et équipe déjà constituée (pas en simulation administrateur)
  if (!me || !m?.open || m.simulated || me.firstTeamAt === null) return null;
  const ls = layerStyles(photoFrame(L.settings, 'mercato'));
  // Tous les biathlètes : top 3 des plus fortes hausses de prix depuis le début de la saison (premier prix connu)
  const rise = a => { const p = priceSeries(a.history); const start = p.length ? p[0].y : Number(a.basePrice); return Number.isFinite(start) ? (Number(a.price) || 0) - start : 0; };
  const top = (L.athleteList || []).map(a => ({ a, d: rise(a) })).filter(v => v.d > 0.05).sort((x, y) => y.d - x.d).slice(0, 3);
  const moveRow = (v, i) => `<div class="mp-move"><span class="mp-rk">${i + 1}</span>${avatar(v.a, 34)}<span class="grow"><b>${esc(v.a.name)} ${flag(v.a.nation)}</b></span><span class="mp-delta pos">${fmtM(v.d, true)}</span></div>`;
  return { key: 'mercato', label: `${picto('swap', { size: 18 })} Mercato`, html: `<div class="mp">
    <div class="mp-hero"><div class="mp-hero-bg" style="${ls.bg}"></div><div class="mp-hero-img" style="${ls.img}"></div>
      <div class="mp-hero-t"><span class="mp-pill"><span class="dot"></span>Mercato ouvert</span><h2>C'est le moment de renforcer ton équipe</h2>
        ${m.until ? `<p>${icon('clock', 15)} Fermeture dans ${countdownEl(m.until, L.now)}</p>` : ''}</div>
    </div>
    <div class="mp-tiles">
      <div><small>Budget</small><b>${fmtM(me.budget)}</b></div>
      <div><small>Valeur équipe</small><b>${fmtM(me.teamValue)}</b></div>
    </div>
    ${top.length ? `<div class="mp-moves"><p class="mp-moves-h">Plus fortes hausses depuis le début de la saison</p>${top.map(moveRow).join('')}</div>` : ''}
    <a class="btn block mp-go" href="#/mercato" data-action="daily-go" data-href="#/mercato">Aller au mercato ${icon('arrow', 18)}</a>
  </div>` };
}
