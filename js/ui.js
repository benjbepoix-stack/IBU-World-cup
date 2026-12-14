// Composants d'interface réutilisables (HTML sous forme de chaînes).

import { esc, initials, fmtM, fmtPts, fmtDate, fmtHour, countdown, values } from './core/utils.js';
import { FORMATS, GENDERS, NATIONS, flagEmoji, GAGE_OPTIONS } from './core/defaults.js';
import { PHOTOS } from './config/photos.js';
import { picto } from './core/pictos.js';
import { BADGES } from './core/league-extras.js';
export { picto };

// Emblème de chaque format de course (dessin original, trait fin)
// Emblèmes originaux par format (grille 32 px, trait 2,2 px, quelques aplats).
const FORMAT_ICONS = {
  // Sprint : chronomètre et éclair
  sprint: '<circle cx="15" cy="18" r="10"/><path d="M12 4h6M15 4v4M25 8.5l1.8-1.8"/><path d="M16.5 11.5 12 19h4.5l-1.5 6 5-8h-4.5z" fill="currentColor" stroke-width="1.2"/>',
  // Poursuite : deux skieurs en chasse (flèches) et traces
  pursuit: '<path d="M4 22h6M3 16h5M4 10h6" opacity=".55"/><path d="M12 9l7 7-7 7"/><path d="M20 9l7 7-7 7"/>',
  // Individuel : cible de biathlon (5 cibles) au-dessus d'une ligne de tir
  individual: '<circle cx="4.6" cy="13" r="2.9" fill="currentColor" stroke="none"/><circle cx="10.3" cy="13" r="2.9" fill="currentColor" stroke="none"/><circle cx="16" cy="13" r="2.9" fill="currentColor" stroke="none"/><circle cx="21.7" cy="13" r="2.6"/><circle cx="27.4" cy="13" r="2.6"/><path d="M4 21.5h24M10 25.5h12" opacity=".7"/>',
  // Individuel court : cible et chrono raccourci
  shortIndividual: '<circle cx="13" cy="17" r="9.5"/><circle cx="13" cy="17" r="5"/><circle cx="13" cy="17" r="1.7" fill="currentColor" stroke="none"/><path d="M22 4.5a7 7 0 0 1 6 6"/><path d="M28 4.5v6h-6"/>',
  // Mass-start : départ groupé, trois couloirs et drapeau
  mass: '<path d="M6 28V13M13 28V9M20 28V13"/><path d="M5 13h2M12 9h2M19 13h2" stroke-width="3"/><path d="M25 28V5"/><path d="M25 5.5h5l-1.5 3 1.5 3h-5" fill="currentColor" stroke-width="1.2"/>',
  // Relais : passage de relais, quatre segments
  relay: '<path d="M16 4a12 12 0 0 1 12 12"/><path d="M28 16a12 12 0 0 1-12 12" opacity=".75"/><path d="M16 28A12 12 0 0 1 4 16" opacity=".55"/><path d="M4 16A12 12 0 0 1 16 4" opacity=".35"/><circle cx="16" cy="4" r="2.4" fill="currentColor" stroke="none"/><path d="M12 16h8M17 13l3 3-3 3"/>',
  // Relais mixte : symboles femme et homme reliés
  mixedRelay: '<circle cx="10" cy="11.5" r="5.5"/><path d="M10 17v9M6.5 22.5h7"/><circle cx="21" cy="19" r="5.5"/><path d="M25 15l4-4M24.5 11h4.5v4.5"/>',
  // Relais mixte simple : aller-retour entre deux relayeurs
  singleMixed: '<circle cx="7" cy="16" r="3.2" fill="currentColor" stroke="none"/><circle cx="25" cy="16" r="3.2"/><path d="M11.5 11.5h9M18 8.5l3 3-3 3"/><path d="M20.5 20.5h-9M14 17.5l-3 3 3 3"/>',
};
export const formatIcon = (format, size = 24) => `<svg class="fmt-ico" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FORMAT_ICONS[format] || FORMAT_ICONS.sprint}</svg>`;
// Visuel d'une course : photo choisie dans js/config/photos.js, sinon l'emblème du format.
export const raceImg = (r, cls = '') => PHOTOS[r?.format]
  ? `<img class="race-img ${cls}" src="${esc(PHOTOS[r.format])}" alt="" loading="lazy" decoding="async">`
  : `<span class="race-emblem f-${esc(r?.format || 'sprint')} ${r?.championship ? 'champ' : ''} ${cls}" title="${esc(FORMATS[r?.format]?.label || '')}">${formatIcon(r?.format, 40)}</span>`;
// Nom court d'une étape (« Kontiolahti ») et type d'épreuve
export const stageTitle = s => s ? (s.location || String(s.name || '').replace(/^.*?(world cup|world championships|coupe du monde)\s*(biathlon)?\s*/i, '') || s.name || 'Étape') : 'Étape';
export const stageKind = s => s?.championship ? 'Championnats du monde' : s?.summer ? 'Été · ski-roues' : 'Coupe du monde';

const ICONS = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  share: '<path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  plusSquare: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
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
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  news: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 10h18M16 15h2"/><path d="M6 6V5a1.5 1.5 0 0 1 1.9-1.4L17 6"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z"/>',
  ski: '<path d="M4 19 20 7"/><circle cx="15" cy="5" r="1.8"/><path d="m7 13 4 1 2 4"/>',
  chat: '<path d="M4 5.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-9l-4.5 3.5V17H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z"/><path d="M7.5 10h9M7.5 13h6"/>',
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

// Bouton discret pour déplier / replier un bloc : chevron seul, sans texte
export const foldBtn = (open, action, label = '') => `<button type="button" class="fold-btn ${open ? 'open' : ''}" data-action="${action}" aria-expanded="${open}" aria-label="${open ? 'Réduire' : 'Développer'}${label ? ' ' + label : ''}">${icon('down', 18)}</button>`;

export const flag = code => `<span class="flag" title="${esc(NATIONS[code] || code || '')}">${flagEmoji(code)}</span>`;

export function avatar(a, size = 40) {
  if (!a) return `<span class="avatar" style="--s:${size}px">?</span>`;
  const cls = a.gender === 'F' ? 'avatar f' : 'avatar m';
  if (a.photoUrl) return `<span class="${cls}" style="--s:${size}px"><img src="${esc(a.photoUrl)}" alt="" loading="lazy" onerror="this.remove()"><b>${esc(initials(a.name))}</b></span>`;
  return `<span class="${cls}" style="--s:${size}px"><b>${esc(initials(a.name))}</b></span>`;
}

// Avatar d'un joueur de la ligue : sa photo de profil, sinon ses initiales
export function userAvatar(p, size = 32) {
  const ini = `<b>${esc(initials(p?.name || '?'))}</b>`;
  return `<span class="avatar u" style="--s:${size}px">${ini}${p?.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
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
// xTicks : [{ x, label }] pour des étiquettes d'abscisse choisies (ex. une par étape) ; dots : un point par valeur.
export function lineChart(series, { height = 180, yFormat = v => fmtPts(v), xFormat = x => fmtDate(x, { day: 'numeric', month: 'short' }), xTicks = null, dots = false, width = null } = {}) {
  const all = series.flatMap(s => s.points);
  if (all.length < 2) return '<div class="chart-empty">Pas encore assez de données pour tracer une évolution.</div>';
  const W = width || 600, H = height, P = { l: 44, r: 12, t: 12, b: 26 };
  let minX = Math.min(...all.map(p => p.x)), maxX = Math.max(...all.map(p => p.x));
  let minY = Math.min(...all.map(p => p.y)), maxY = Math.max(...all.map(p => p.y));
  if (minX === maxX) { minX -= 1; maxX += 1; }
  if (minY === maxY) { minY -= 1; maxY += 1; }
  const pad = (maxY - minY) * 0.08; minY = minY >= 0 && minY - pad < 0 ? 0 : minY - pad; maxY += pad;
  const sx = x => P.l + (x - minX) / (maxX - minX) * (W - P.l - P.r);
  const sy = y => H - P.b - (y - minY) / (maxY - minY) * (H - P.t - P.b);
  const ticks = [0, 0.5, 1].map(f => minY + (maxY - minY) * f);
  const grid = ticks.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${sy(v)}" y2="${sy(v)}" class="grid"/><text x="${P.l - 6}" y="${sy(v) + 4}" text-anchor="end" class="axis">${esc(yFormat(v))}</text>`).join('');
  const xt = xTicks
    ? xTicks.map((t, i) => `<text x="${sx(t.x)}" y="${H - 6}" text-anchor="${xTicks.length > 1 && i === 0 ? 'start' : i === xTicks.length - 1 && i ? 'end' : 'middle'}" class="axis">${esc(t.label)}</text>`).join('')
    : [minX, maxX].map((x, i) => `<text x="${sx(x)}" y="${H - 6}" text-anchor="${i ? 'end' : 'start'}" class="axis">${esc(xFormat(x))}</text>`).join('');
  const lines = series.map(s => {
    if (!s.points.length) return '';
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
    const last = s.points[s.points.length - 1];
    const marks = dots ? s.points.map(p => `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="3.2" fill="${s.color}"/>`).join('') : `<circle cx="${sx(last.x)}" cy="${sy(last.y)}" r="3.5" fill="${s.color}"/>`;
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${marks}`;
  }).join('');
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `<div class="chart ${width ? 'fit' : ''}"><svg viewBox="0 0 ${W} ${H}" ${width ? '' : 'preserveAspectRatio="none"'} role="img">${grid}${xt}${lines}</svg>${legend}</div>`;
}

export const SERIES_COLORS = ['#ff4d5e', '#4c8dff', '#2ec4a6', '#f5b942', '#b07cff', '#5b6b7b'];

export function rankBadge(n, kind) {
  // Classements de la saison : dossard jaune / argent / bronze, puis les fleurs (cérémonie des fleurs) du 4e au 6e
  if (kind === 'season') {
    if (n >= 1 && n <= 3) return picto('bib' + n, { size: 26, chip: true, cls: 'rank-pk' });
    if (n >= 4 && n <= 6) return `<span class="rank flowers" title="Cérémonie des fleurs">${n}${picto('fleurs', { size: 16 })}</span>`;
    return `<span class="rank">${n ?? '—'}</span>`;
  }
  // Championnats du monde : médailles
  if (kind === 'worlds' && n >= 1 && n <= 3) return picto('medal' + n, { size: 26, chip: true, cls: 'rank-pk' });
  const cls = n === 1 ? 'r1' : n === 2 ? 'r2' : n === 3 ? 'r3' : '';
  return `<span class="rank ${cls}">${n ?? '—'}</span>`;
}

// Dossard de leader (1 = jaune, 2 = argent, 3 = bronze)
export const bib = (n, size = 22) => picto('bib' + n, { size });

export function athleteName(L, id) {
  const a = L.athletes[id];
  return a ? esc(a.name) : `<span class="muted">${esc(id || '—')}</span>`;
}

// Nom de biathlète qui doit tenir sur une ligne : nom complet, et « J. NOM » en réserve si la place manque (fitNames).
export function shortAthleteName(name) {
  const w = String(name || '').split(' ').filter(Boolean);
  if (w.length < 2) return w.join(' ');
  const up = w.filter(x => x.length > 1 && x === x.toUpperCase());
  const last = up.length ? up.join(' ') : w[w.length - 1];
  const first = w.find(x => !up.includes(x)) || w[0];
  return `${first[0]}. ${last}`;
}
export function fitName(L, id) {
  const a = L.athletes[id];
  if (!a) return athleteName(L, id);
  return `<span class="fit-nm" data-full="${esc(a.name)}" data-short="${esc(shortAthleteName(a.name))}">${esc(a.name)}</span>`;
}
// À appeler après affichage (et quand un panneau caché devient visible) : abrège les noms qui débordent.
export function fitNames(root) {
  root?.querySelectorAll('.fit-nm').forEach(el => {
    if (!el.offsetParent) return;   // panneau caché : mesuré quand il s'affichera
    el.textContent = el.dataset.full;
    const box = el.closest('.fit-box') || el.parentElement;
    if (box.scrollWidth > box.clientWidth + 1) el.textContent = el.dataset.short;
  });
}

// Nation à domicile : « Slovènes ×1,5 » (nom des habitants au pluriel, sinon « Biathlètes de … »)
const DEMONYMS = { FRA: 'Français', NOR: 'Norvégiens', GER: 'Allemands', SWE: 'Suédois', ITA: 'Italiens', AUT: 'Autrichiens', SUI: 'Suisses', FIN: 'Finlandais', USA: 'Américains', CAN: 'Canadiens', CZE: 'Tchèques', SVK: 'Slovaques', SLO: 'Slovènes', POL: 'Polonais', UKR: 'Ukrainiens', EST: 'Estoniens', LAT: 'Lettons', LTU: 'Lituaniens', BEL: 'Belges', BUL: 'Bulgares', JPN: 'Japonais', KOR: 'Coréens', CHN: 'Chinois' };
export const hostLabel = code => DEMONYMS[code] || `Biathlètes ${NATIONS[code] ? 'de ' + NATIONS[code] : code || ''}`.trim();
export function teamName(code) { return `${flag(code)} ${esc(NATIONS[code] || code || '—')}`; }

export { fmtM, fmtPts, fmtDate, fmtHour, values };

// Gage du dernier : champs du formulaire (gages proposés + propositions des autres joueurs + texte libre)
export function gageFields(current = null, proposals = []) {
  const presets = Object.entries(GAGE_OPTIONS).filter(([k]) => k !== 'other');
  const presetTexts = new Set(presets.map(([, l]) => l.toLowerCase()));
  const others = proposals.filter(p => !presetTexts.has(p.text.toLowerCase()));
  const curText = current?.choice === 'other' ? String(current.text || '') : '';
  const radio = (v, label, sub, on) => `<label class="gage-opt"><input type="radio" name="gage" value="${esc(v)}" ${on ? 'checked' : ''}><span>${esc(label)}${sub ? `<small class="muted">${esc(sub)}</small>` : ''}</span></label>`;
  return `<fieldset class="gage-fields"><legend>Gage du dernier en fin de saison</legend>
    <p class="muted small howto">Choisissez le gage que le dernier du classement général devra relever, ou proposez le vôtre. Les propositions sont visibles par tous, le choix final se fera après l'étape du Grand-Bornand.</p>
    ${presets.map(([k, l]) => radio(k, l, '', current?.choice === k)).join('')}
    ${others.map(p => radio('t:' + p.text, p.text, `Proposé par ${p.who.join(', ')}`, curText && curText.toLowerCase() === p.text.toLowerCase())).join('')}
    <input name="gageText" maxlength="140" placeholder="Ou écrivez votre propre gage" value="" aria-label="Votre propre gage">
  </fieldset>`;
}
export function gageFromForm(fd) {
  const text = String(fd.get('gageText') || '').trim();
  if (text) return { choice: 'other', text };
  const v = String(fd.get('gage') || '');
  if (v.startsWith('t:')) return { choice: 'other', text: v.slice(2) };
  return v && GAGE_OPTIONS[v] && v !== 'other' ? { choice: v, text: '' } : null;
}

// Badge « stage winner » d'un biathlète pour un participant (étape en cours, sinon prochaine étape)
export function swBadge(L, uid, athleteId) {
  const { current, next } = L.stageWinner || {};
  for (const [sw, when] of [[current, 'en cours'], [next, 'à venir']]) {
    const p = sw?.picks?.[uid] || (uid === L.me?.uid ? sw?.pick : null);
    if (p && (p.M === athleteId || p.F === athleteId)) return `<span class="badge sw" title="Stage winner · ${esc(stageTitle(sw.stage))} (${when})">${picto('star', { size: 13 })} Stage winner ×${esc(L.scoring.stageWinnerCoef)}</span>`;
  }
  return '';
}

// Alerte « équipe incomplète » (fenêtre Aujourd'hui et accueil) : sans 5 hommes et 5 femmes au départ, aucun point Fantasy.
export function teamAlertBanner(L, attrs = '') {
  const a = L.teamAlert;
  if (!a) return '';
  const when = a.stage && !a.started ? `avant le début de l'étape ${esc(stageTitle(a.stage))}` : `avant la prochaine course (${esc(raceTitle(a.race))})`;
  const mercato = L.mercato.open ? '' : L.mercato.nextOpen ? ` Le mercato rouvre dans ${countdownEl(L.mercato.nextOpen, L.now)}.` : ' Le mercato est fermé.';
  return `<a class="feature-banner warn" href="#/mercato" ${attrs}><span class="fb-ico">${icon('team', 22)}</span><span class="grow"><b>Équipe incomplète · ${a.men}/${L.settings.maxMen} hommes, ${a.women}/${L.settings.maxWomen} femmes</b><small>Tu dois compléter et valider ton équipe ${when}, sinon elle ne marque aucun point.${mercato} Départ dans ${countdownEl(a.race.start, L.now)}.</small></span>${icon('arrow', 20)}</a>`;
}

// Badges d'un joueur : gagnés en couleur, à gagner en grisé (all = afficher aussi ceux à gagner)
export function badgesHtml(p, { all = true } = {}) {
  const got = p?.badges || {};
  const list = BADGES.filter(b => all || got[b.id]);
  if (!list.length) return '';
  return `<div class="badges">${list.map(b => { const g = got[b.id]; return `<div class="badge-item ${g ? 'got' : 'locked'}" title="${esc(b.desc)}">${picto(b.pk, { size: 30, chip: true })}<b>${esc(b.label)}</b><small>${esc(g?.note ? `${b.desc} · ${g.note}` : b.desc)}</small></div>`; }).join('')}</div>`;
}

// Historique de l'équipe : une ligne par étape (la plus récente en haut), détail des biathlètes en dépliant
export function stageHistoryHtml(L, p) {
  const h = p?.stageHistory || [];
  if (!h.length) return '<p class="muted small keep">Aucune course validée pour l\'instant : l\'historique se remplira après la première étape.</p>';
  const best = Math.max(...h.map(x => x.pts), 1);
  return `<div class="stage-hist">${h.map((s, i) => {
    const rows = Object.entries(s.athletes).sort((a, b) => b[1] - a[1]);
    return `<details class="sh-item" ${i === 0 ? 'open' : ''}><summary><span class="grow"><b>${esc(stageTitle(s.stage))}</b><small>${s.races} course${s.races > 1 ? 's' : ''}${s.incomplete ? ` · ${s.incomplete} sans point (équipe incomplète)` : ''}</small></span><span class="sh-bar"><span style="width:${Math.max(4, Math.round(s.pts / best * 100))}%"></span></span><b class="sh-pts">${fmtPts(s.pts)} pts</b><span class="sh-chev">${icon('down', 16)}</span></summary>
      <ol class="sh-list">${rows.map(([aid, v]) => { const a = L.athletes[aid] ? { id: aid, ...L.athletes[aid] } : { name: aid }; return `<li>${avatar(a, 28)}<span class="grow">${esc(a.name)}${p.uid && L.predictions?.['sw-' + s.stageId]?.[p.uid] && Object.values(L.predictions['sw-' + s.stageId][p.uid]).includes(aid) ? ` ${picto('star', { size: 13 })}` : ''}</span><b>${fmtPts(v)} pts</b></li>`; }).join('')}</ol></details>`;
  }).join('')}</div>`;
}

// Visuel des cartes d'événement spécial (bannières de l'accueil, page « événement » de la story) :
// drapeau du pays hôte pour l'étape à domicile, médaille d'or pour les Mondiaux, globe de cristal pour la finale.
const EV_FLAGS = { FRA: ['#0055a4', '#fff', '#ef4135'], ITA: ['#009246', '#fff', '#ce2b37'], BEL: ['#000', '#fdda24', '#ef3340'] };
export function eventIcon(kind, stage = {}, size = 40) {
  let svg = '';
  if (kind === 'home') {
    const c = EV_FLAGS[stage.country || 'FRA'];
    if (!c) return `<span class="ev-ico ev-emoji" style="--ev:${size}px">${flag(stage.country)}</span>`;
    svg = c.map((col, i) => `<rect x="${i * 16}" y="0" width="16" height="48" fill="${col}"/>`).join('')
      + '<path d="M0 0h48v48H0z" fill="url(#evShine)"/><defs><linearGradient id="evShine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".08"/></linearGradient></defs>';
  } else if (kind === 'worlds') {
    svg = '<path d="M15 3h8l4 15h-8z" fill="#2f6fd6"/><path d="M33 3h-8l-4 15h8z" fill="#e0384f"/>'
      + '<circle cx="24" cy="30" r="13" fill="#f3c74a" stroke="#c49a2c" stroke-width="2.2"/><circle cx="24" cy="30" r="8.5" fill="none" stroke="#c49a2c" stroke-width="1.4"/>'
      + '<path d="M24 25.2l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="#a87d14"/>';
  } else {
    svg = '<circle cx="24" cy="20" r="14" fill="#dff1fb" stroke="#3d9bd6" stroke-width="2.2"/><path d="M10 20h28M24 6c-6 5-6 23 0 28M24 6c6 5 6 23 0 28" fill="none" stroke="#3d9bd6" stroke-width="1.3"/>'
      + '<path d="M17 13a8 8 0 0 1 6-4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M18 36h12l3 7H15z" fill="#7f8c99" stroke="#5d6873" stroke-width="1.6" stroke-linejoin="round"/>';
  }
  return `<span class="ev-ico ev-${kind}" style="--ev:${size}px" aria-hidden="true"><svg viewBox="0 0 48 48" width="${size}" height="${size}">${svg}</svg></span>`;
}
