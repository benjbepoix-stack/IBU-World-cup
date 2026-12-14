// Pop-up « Le mercato est ouvert » : une fois par ouverture du mercato et par appareil,
// après la pop-up de lancement. Rappelle le délai, les transferts restants et l'état de l'équipe.
import { esc, fmtM } from '../core/utils.js';
import { photoFrame, layerStyles } from '../core/photo-frame.js';
import { avatar, icon, countdownEl, flag } from '../ui.js';

const seenKey = (L, uid) => `lpg-mercato-popup:${L.isDemo ? 'demo' : 'official'}:${uid}`;
const periodId = L => String(L.mercato.since || L.mercato.until || '');

// À montrer : mercato réel ouvert, équipe déjà constituée, pas encore vu pour cette ouverture
export function mercatoPopupDue(L, uid) {
  const m = L.mercato;
  if (!L.me || !m?.open || m.simulated || L.me.firstTeamAt === null || !periodId(L)) return false;
  try { return localStorage.getItem(seenKey(L, uid)) !== periodId(L); } catch { return false; }
}
export function markMercatoPopupSeen(L, uid) {
  try { localStorage.setItem(seenKey(L, uid), periodId(L)); } catch { /* stockage indisponible */ }
}

export function mercatoPopupHtml(L) {
  const me = L.me, m = L.mercato, T = L.transfers || {};
  const ls = layerStyles(photoFrame(L.settings, 'mercato'));
  // Mes biathlètes : plus forte hausse et plus forte baisse de prix depuis l'achat
  const moves = (me.roster || []).filter(x => x.athlete).map(x => ({ x, d: (x.athlete.price || 0) - (x.boughtPrice || 0) }));
  const up = moves.filter(v => v.d > 0.05).sort((a, b) => b.d - a.d)[0];
  const down = moves.filter(v => v.d < -0.05).sort((a, b) => a.d - b.d)[0];
  const moveRow = (v, label) => v ? `<div class="mp-move">${avatar({ id: v.x.id, ...v.x.athlete }, 34)}<span class="grow"><small>${label}</small><b>${esc(v.x.athlete.name)} ${flag(v.x.athlete.nation)}</b></span><span class="mp-delta ${v.d > 0 ? 'pos' : 'neg'}">${fmtM(v.d, true)}</span></div>` : '';
  const left = T.unlimited ? 'Illimités' : `${T.left}<small>/${T.limit}</small>`;
  return `<div class="mp">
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
    <div class="mp-foot"><a class="btn primary block" href="#/mercato" data-action="mercato-popup-go">Aller au mercato ${icon('arrow', 18)}</a>
      <button type="button" class="btn ghost block" data-action="modal-close">Plus tard</button></div>
  </div>`;
}
