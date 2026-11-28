// Composants d'interface réutilisables (HTML sous forme de chaînes).

import { esc, initials, fmtM, fmtPts, fmtDate, fmtHour, countdown, values } from './core/utils.js';
import { FORMATS, GENDERS, NATIONS, flagEmoji, GAGE_OPTIONS } from './core/defaults.js';
import { PHOTOS } from './config/photos.js';

const ILLUSTRATION = { sprint: 'track', pursuit: 'forest', individual: 'range', shortIndividual: 'range', mass: 'stadium', relay: 'stadium', mixedRelay: 'range', singleMixed: 'track' };
export const raceImageUrl = r => PHOTOS[r?.format] || `assets/illustrations/${ILLUSTRATION[r?.format] || 'stadium'}.svg`;
// Emblème de chaque format de course (dessin original, trait fin)
const FORMAT_ICONS = {
  sprint: '<circle cx="16" cy="18" r="10"/><path d="M13 4h6M16 4v4M16 18l4.5-5"/><path d="M25 9l2-2"/>',
  pursuit: '<path d="M5 9l7 7-7 7"/><path d="M14 9l7 7-7 7"/><circle cx="26.5" cy="16" r="1.6" fill="currentColor" stroke="none"/>',
  individual: '<circle cx="16" cy="16" r="11.5"/><circle cx="16" cy="16" r="7"/><circle cx="16" cy="16" r="2.5" fill="currentColor" stroke="none"/>',
  shortIndividual: '<circle cx="14" cy="18" r="9.5"/><circle cx="14" cy="18" r="4.5"/><path d="M14 18L27 5M21 5h6v6"/>',
  mass: '<path d="M8 27V8M16 27V5M24 27V8"/><path d="M4.5 11.5L8 8l3.5 3.5M12.5 8.5L16 5l3.5 3.5M20.5 11.5L24 8l3.5 3.5"/>',
  relay: '<path d="M7 13a10 10 0 0 1 17.5-4.5"/><path d="M25 4.5v4.5h-4.5"/><path d="M25 19a10 10 0 0 1-17.5 4.5"/><path d="M7 27.5V23h4.5"/>',
  mixedRelay: '<circle cx="11" cy="12" r="5.5"/><path d="M11 17.5V27M7.5 23h7"/><circle cx="21" cy="19" r="5.5"/><path d="M25 15l3.5-3.5M24 11.5h4.5V16"/>',
  singleMixed: '<path d="M5 11h21M21 6l5 5-5 5"/><path d="M27 21H6M11 16l-5 5 5 5"/>',
};
export const formatIcon = (format, size = 24) => `<svg class="fmt-ico" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FORMAT_ICONS[format] || FORMAT_ICONS.sprint}</svg>`;
// Visuel d'une course : photo choisie dans js/config/photos.js, sinon l'emblème du format.
export const raceImg = (r, cls = '') => PHOTOS[r?.format]
  ? `<img class="race-img ${cls}" src="${esc(PHOTOS[r.format])}" alt="" loading="lazy" decoding="async">`
  : `<span class="race-emblem f-${esc(r?.format || 'sprint')} ${r?.championship ? 'champ' : ''} ${cls}" title="${esc(FORMATS[r?.format]?.label || '')}">${formatIcon(r?.format, 40)}</span>`;
// Nom court d'une étape (« Kontiolahti ») et type d'épreuve
export const stageTitle = s => s ? (s.location || String(s.name || '').replace(/^.*?(world cup|world championships|coupe du monde)\s*(biathlon)?\s*/i, '') || s.name || 'Étape') : 'Étape';
export const stageKind = s => s?.championship ? 'Championnats du monde' : 'Coupe du monde';
export const champBadge = r => r?.championship || r?.stage?.championship ? '<span class="badge champ">Mondiaux</span>' : '';

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>',
  market: '<path d="M7 4 3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 4 4"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8a4 4 0 0 1-4-4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  results: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4"/><path d="M12 13v4M8.5 20.5h7M10 17h4l.5 3.5h-5Z"/>',
  admin: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  news: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 10h18M16 15h2"/><path d="M6 6V5a1.5 1.5 0 0 1 1.9-1.4L17 6"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z"/>',
  ski: '<path d="M4 19 20 7"/><circle cx="15" cy="5" r="1.8"/><path d="m7 13 4 1 2 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
  more: '<circle cx="12" cy="5.5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="18.5" r="1.6" fill="currentColor"/>',
  arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
};

export function icon(name, size = 20) {
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export const flag = code => `<span class="flag" title="${esc(NATIONS[code] || code || '')}">${flagEmoji(code)}</span>`;
export const nationLabel = code => `${flag(code)} <span class="nat-code">${esc(code || '—')}</span>`;

export function avatar(a, size = 40) {
  if (!a) return `<span class="avatar" style="--s:${size}px">?</span>`;
  const cls = a.gender === 'F' ? 'avatar f' : 'avatar m';
  if (a.photoUrl) return `<span class="${cls}" style="--s:${size}px"><img src="${esc(a.photoUrl)}" alt="" loading="lazy" onerror="this.remove()"><b>${esc(initials(a.name))}</b></span>`;
  return `<span class="${cls}" style="--s:${size}px"><b>${esc(initials(a.name))}</b></span>`;
}

export const genderTag = g => `<span class="tag g-${esc(g)}">${esc(g === 'M' ? 'H' : g === 'F' ? 'F' : 'Mixte')}</span>`;
export const formatTag = r => `<span class="tag fmt">${formatIcon(r.format, 14)}${esc(FORMATS[r.format]?.label || r.format || '—')}</span>${r.championship ? ' <span class="badge champ">Mondiaux</span>' : ''}`;
export const raceTitle = r => `${FORMATS[r.format]?.label || r.format || 'Course'} ${GENDERS[r.gender] ? (r.gender === 'X' ? '' : (r.gender === 'M' ? 'hommes' : 'femmes')) : ''}`.trim();
export const raceWhere = r => r.stage ? `${esc(r.stage.location || r.stage.name || '')}${r.stage.country ? ' ' + flag(r.stage.country) : ''}` : '<span class="muted">Étape non renseignée</span>';

export function demoBadge(L) { return L?.isDemo ? '<span class="badge demo" title="Données fictives de démonstration">DÉMO</span>' : ''; }

export function countdownEl(target, now) {
  return `<span class="countdown" data-countdown="${target}">${countdown(target, now)}</span>`;
}

export function raceStatus(r, now) {
  if (r.status === 'cancelled') return '<span class="badge muted-b">Annulée</span>';
  if (r.validated && r.provisional) return '<span class="badge warn">Provisoire · points calculés</span>';
  if (r.validated) return '<span class="badge ok">Points distribués</span>';
  if (r.hasResult) return '<span class="badge warn">Résultats provisoires</span>';
  if (r.start && r.start <= now) return '<span class="badge live">En cours / à saisir</span>';
  return `<span class="badge">${icon('clock', 14)} ${countdownEl(r.start, now)}</span>`;
}

export function empty(title, text = '', action = '') {
  return `<div class="empty"><div class="empty-ico">${icon('info', 26)}</div><h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ''}${action}</div>`;
}

export function stat(label, value, sub = '', accent = '') {
  return `<div class="stat ${accent}"><span class="stat-label">${esc(label)}</span><span class="stat-value">${value}</span>${sub ? `<span class="stat-sub">${sub}</span>` : ''}</div>`;
}

export function trend(history) {
  const pts = Object.entries(history || {}).map(([t, v]) => [Number(t), Number(v)]).sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return '<span class="trend flat">=</span>';
  const d = pts[pts.length - 1][1] - pts[pts.length - 2][1];
  if (Math.abs(d) < 0.05) return '<span class="trend flat">=</span>';
  return `<span class="trend ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${fmtM(Math.abs(d))}</span>`;
}

export function priceSeries(history) {
  return Object.entries(history || {}).map(([t, v]) => ({ x: Number(t), y: Number(v) })).sort((a, b) => a.x - b.x);
}

// Graphique en lignes SVG minimaliste. series: [{ name, color, points:[{x,y}] }]
export function lineChart(series, { height = 180, yFormat = v => fmtPts(v), xFormat = x => fmtDate(x, { day: 'numeric', month: 'short' }) } = {}) {
  const all = series.flatMap(s => s.points);
  if (all.length < 2) return '<div class="chart-empty">Pas encore assez de données pour tracer une évolution.</div>';
  const W = 600, H = height, P = { l: 44, r: 12, t: 12, b: 26 };
  let minX = Math.min(...all.map(p => p.x)), maxX = Math.max(...all.map(p => p.x));
  let minY = Math.min(...all.map(p => p.y)), maxY = Math.max(...all.map(p => p.y));
  if (minX === maxX) { minX -= 1; maxX += 1; }
  if (minY === maxY) { minY -= 1; maxY += 1; }
  const pad = (maxY - minY) * 0.08; minY -= pad; maxY += pad;
  const sx = x => P.l + (x - minX) / (maxX - minX) * (W - P.l - P.r);
  const sy = y => H - P.b - (y - minY) / (maxY - minY) * (H - P.t - P.b);
  const ticks = [0, 0.5, 1].map(f => minY + (maxY - minY) * f);
  const grid = ticks.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${sy(v)}" y2="${sy(v)}" class="grid"/><text x="${P.l - 6}" y="${sy(v) + 4}" text-anchor="end" class="axis">${esc(yFormat(v))}</text>`).join('');
  const xt = [minX, maxX].map((x, i) => `<text x="${sx(x)}" y="${H - 6}" text-anchor="${i ? 'end' : 'start'}" class="axis">${esc(xFormat(x))}</text>`).join('');
  const lines = series.map(s => {
    if (!s.points.length) return '';
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
    const last = s.points[s.points.length - 1];
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${sx(last.x)}" cy="${sy(last.y)}" r="3.5" fill="${s.color}"/>`;
  }).join('');
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">${grid}${xt}${lines}</svg>${legend}</div>`;
}

export const SERIES_COLORS = ['#ff4d5e', '#4c8dff', '#f2f2f2', '#2ec4a6', '#f5b942', '#b07cff'];

export function rankBadge(n) {
  const cls = n === 1 ? 'r1' : n === 2 ? 'r2' : n === 3 ? 'r3' : '';
  return `<span class="rank ${cls}">${n ?? '—'}</span>`;
}

export function athleteName(L, id) {
  const a = L.athletes[id];
  return a ? esc(a.name) : `<span class="muted">${esc(id || '—')}</span>`;
}

export function teamName(code) { return `${flag(code)} ${esc(NATIONS[code] || code || '—')}`; }

export function lastResultsMini(stats) {
  const last = stats?.last || [];
  if (!last.length) return '<span class="muted small">Aucune course</span>';
  return last.slice(0, 3).map(x => `<span class="mini-res ${x.rank && x.rank <= 3 ? 'pod' : ''}" title="${esc(FORMATS[x.format]?.label || '')} · ${fmtPts(x.pts)} pts">${x.rank ? x.rank + 'e' : '—'}</span>`).join('');
}

export { fmtM, fmtPts, fmtDate, fmtHour, values };

// Gage du dernier : champs du formulaire (inscription, classement)
export function gageFields(current = null) {
  const opts = Object.entries(GAGE_OPTIONS);
  return `<fieldset class="gage-fields"><legend>Gage du dernier en fin de saison</legend>
    <p class="muted small">Proposez le gage que le dernier du classement général devra relever. Le choix final se fera à la mi-saison.</p>
    ${opts.map(([k, l]) => `<label class="gage-opt"><input type="radio" name="gage" value="${k}" ${current?.choice === k ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}
    <input name="gageText" maxlength="140" placeholder="Si « Autre » : écrivez votre gage" value="${esc(current?.choice === 'other' ? current.text || '' : '')}" aria-label="Votre gage">
  </fieldset>`;
}
export function gageFromForm(fd) {
  const text = String(fd.get('gageText') || '').trim();
  let choice = fd.get('gage');
  if (text && (!choice || choice === 'other')) choice = 'other';
  if (!choice || (choice === 'other' && !text)) return null;
  return { choice, text: choice === 'other' ? text : '' };
}
