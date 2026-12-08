// Boucle du jour : mini-jeu de ski de fond. DÉMO réservée à l'administrateur :
// rien n'est enregistré en ligne et aucun point n'est gagné pour l'instant.
// Un seul bouton fait monter une jauge d'effort : il faut la garder entre deux barres rouges qui se resserrent
// en montée et s'écartent en descente. Un bouton Sprint donne deux accélérations par boucle.
import { esc } from '../core/utils.js';
import { celebrate, haptic } from '../core/fx.js';

/* ------------------------------------------------------------ Parcours */
// Boucle de 400 m : plat, montée, plat, descente, plat (distance m, altitude m)
const PROFILE = [[0, 0], [40, 1], [72, 4], [144, 11], [176, 12], [232, 12.4], [256, 10.8], [320, 2], [352, .8], [400, 0]];
export const LEN = 400;
export function alt(d) {
  d = Math.max(0, Math.min(LEN, d));
  for (let i = 1; i < PROFILE.length; i++) {
    const [d1, a1] = PROFILE[i], [d0, a0] = PROFILE[i - 1];
    if (d <= d1) return a0 + (a1 - a0) * (d - d0) / (d1 - d0);
  }
  return 0;
}
export const slope = d => (alt(d + 4) - alt(d - 4)) / 8;
export const section = d => slope(d) > .045 ? 'montee' : slope(d) < -.045 ? 'descente' : 'plat';
const SECTIONS = { montee: 'Montée', plat: 'Plat', descente: 'Descente' };

/* ------------------------------------------------------------ Réglages du jeu */
// Un seul bouton : chaque appui fait monter la jauge d'effort, qui redescend toute seule.
// Il faut la garder entre deux barres rouges ; selon le profil, la zone se resserre (montée) ou s'élargit (descente).
export const ZONES = { plat: [.45, .70], montee: [.56, .70], descente: [.25, .82] };
const TAP = .18;                                            // un appui fait monter la jauge de 18 %
const DECAY = { plat: .45, montee: .6, descente: .2 };     // la jauge redescend (par seconde)
const PUSH = { plat: 2.2, montee: 1.8, descente: 1.0 };    // poussée à effort idéal (m/s²)
const DRAG = { plat: .24, montee: .24, descente: .12 };     // freinage proportionnel à la vitesse (glisse meilleure en descente)
const HR_REST = 105, HR_RED = 185, HR_OK = 172;              // cœur : repos, zone rouge, sortie du rouge
export const SPRINTS = 2, SPRINT_S = 4, SPRINT_K = 1.4;     // 2 sprints de 4 s, poussée ×1,4
const SNOWS = [
  { id: 'dure', label: 'Dure et rapide', k: .92 },
  { id: 'normale', label: 'Bien damée', k: 1 },
  { id: 'fraiche', label: 'Fraîche et lente', k: 1.1 },
];
// Zone vue un peu en avance (8 m) et qui glisse en douceur d'un profil à l'autre
const zoneAt = d => ZONES[section(d + 8)];

// Un skieur : état + appui() + sprint() + avance(dt)
export function makeSkier(snow) {
  const s = { pos: 0, v: 0, g: .3, hr: 110, lo: ZONES.plat[0], hi: ZONES.plat[1], red: false, t: 0,
    sprints: SPRINTS, sprintT: 0, zoneT: 0, outT: 0, bestZone: 0, inTime: 0, taps: 0, maxKmh: 0,
    splits: { montee: 0, plat: 0, descente: 0 } };
  s.tap = () => { s.g = Math.min(1.05, s.g + TAP); s.taps++; };
  s.sprint = () => { if (s.sprints > 0 && s.sprintT <= 0 && !s.red) { s.sprints--; s.sprintT = SPRINT_S; return true; } return false; };
  s.state = () => s.g < s.lo ? 'low' : s.g > s.hi ? 'high' : 'ok';
  s.advance = dt => {
    const sec = section(s.pos), [zlo, zhi] = zoneAt(s.pos);
    s.lo += (zlo - s.lo) * Math.min(1, dt * 3); s.hi += (zhi - s.hi) * Math.min(1, dt * 3);
    s.g = Math.max(0, s.g - DECAY[sec] * dt);
    const st = s.state();
    const q = st === 'ok' ? 1 : st === "low" ? Math.max(.25, 1 - (s.lo - s.g) / .3) : Math.max(.6, 1 - (s.g - s.hi) / .4);
    // Rythme parfait : chaque seconde dans la zone ajoute 1 % de poussée (jusqu'à +10 %)
    if (st === 'ok') { s.zoneT += dt; s.outT = 0; s.inTime += dt; } else if ((s.outT += dt) > .3) s.zoneT = 0;
    s.bestZone = Math.max(s.bestZone, s.zoneT);
    const sprint = s.sprintT > 0 ? SPRINT_K : 1;
    if (s.sprintT > 0) s.sprintT -= dt;
    const push = PUSH[sec] * q * (s.red ? .75 : 1) * sprint * (1 + Math.min(.1, s.zoneT * .01));
    s.v += (push - 9.81 * slope(s.pos) * .6 - DRAG[sec] * snow.k * s.v - .12 * snow.k) * dt;
    if (s.v < 0) s.v = 0;
    if (sec === 'montee' && s.g > .1) s.v = Math.max(s.v, 1);   // qui pousse en montée avance toujours un peu
    s.pos = Math.min(LEN, s.pos + s.v * dt);
    // Cœur : suit l'effort ; au-dessus des barres ou en sprint il monte plus vite
    const target = HR_REST + 95 * s.g + (st === 'high' ? 25 : 0) + (s.sprintT > 0 ? 35 : 0) - (sec === 'descente' ? 20 : 0);
    s.hr = Math.min(200, s.hr + (target - s.hr) * .25 * dt);
    if (s.hr > HR_RED) s.red = true; else if (s.hr < HR_OK) s.red = false;
    s.maxKmh = Math.max(s.maxKmh, s.v * 3.6);
    s.splits[sec] += dt; s.t += dt;
  };
  return s;
}

// Fantôme de démo : un bon skieur régulier qui garde la jauge au milieu de la zone et sprinte deux fois.
export function ghostRun(snow, aim = .3, react = .12) {
  const g = makeSkier(snow), dt = 1 / 60, track = [];
  let next = 0;
  while (g.pos < LEN && g.t < 240) {
    const c = g.lo + (g.hi - g.lo) * aim;
    if (g.t >= next && g.g < c - .04) { g.tap(); next = g.t + react; }
    if ((g.pos > 176 && g.sprints === 2) || (g.pos > 352 && g.sprints === 1)) g.sprint();
    g.advance(dt);
    track.push(g.pos);
  }
  return { time: g.t, track, splits: g.splits };
}

/* ------------------------------------------------------------ Dessins */
const fmt = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}'${r.toFixed(1).padStart(4, '0').replace('.', '"')}`; };
const fmtGap = s => `${s > 0 ? '+' : '−'}${Math.abs(s).toFixed(1).replace('.', ',')} s`;

function profileSvg(w, h, dark) {
  const px = d => 6 + d / LEN * (w - 12), py = a => h - 8 - a / 13 * (h - 22);
  let segs = '';
  for (let d = 0; d < LEN; d += 4) {
    const s = section(d + 2);
    const c = s === 'montee' ? (dark ? '#ff9a7a' : '#d7563d') : s === 'descente' ? (dark ? '#7cc4ff' : '#2289d1') : (dark ? 'rgba(255,255,255,.55)' : '#8696a5');
    segs += `<line x1="${px(d).toFixed(1)}" y1="${py(alt(d)).toFixed(1)}" x2="${px(d + 4).toFixed(1)}" y2="${py(alt(d + 4)).toFixed(1)}" stroke="${c}" stroke-width="${dark ? 3 : 4}" stroke-linecap="round"/>`;
  }
  const fill = `<path d="M${px(0)} ${h} ${Array.from({ length: 101 }, (_, i) => `L${px(i * 4).toFixed(1)} ${py(alt(i * 4)).toFixed(1)}`).join(' ')} L${px(LEN)} ${h}Z" fill="${dark ? 'rgba(255,255,255,.06)' : 'rgba(34,137,209,.07)'}"/>`;
  const dots = dark ? `<circle id="sk-gdot" r="5.5" fill="rgba(255,255,255,.3)" stroke="#fff" stroke-dasharray="2 2"/><circle id="sk-dot" r="6.5" fill="#f5c451" stroke="#0b1d2e" stroke-width="2"/>` : '';
  return { svg: `<svg class="sk-prof" viewBox="0 0 ${w} ${h}" aria-hidden="true">${fill}${segs}${dots}</svg>`, px, py };
}

// Skieur de profil : skis le long de la pente, corps à l'aplomb penché vers l'avant.
// k (−1…1) = jambe d'appui ; tuck = position de recherche de vitesse.
function skierSvg(k, tuck, ghost, ang) {
  const col = ghost ? 'rgba(255,255,255,.6)' : '#0b1d2e', suit = ghost ? 'rgba(255,255,255,.38)' : '#d7263d', bib = ghost ? 'rgba(255,255,255,.5)' : '#f5c451', rifle = ghost ? col : '#2b3440';
  const B = (tuck ? ang * .5 : ang + 10).toFixed(1);
  if (tuck) return `<line x1="-34" y1="0" x2="34" y2="0" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/>
    <g transform="rotate(${B})">
    <rect x="-14" y="-30" width="4" height="26" rx="1.5" fill="${rifle}" transform="rotate(-70 -12 -17)"/>
    <path d="M-6 0 L-2 -16 L6 -6 L10 0" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-2 -16 Q12 -26 22 -22" fill="none" stroke="${suit}" stroke-width="11" stroke-linecap="round"/>
    <rect x="2" y="-27" width="10" height="9" rx="2" fill="${bib}" transform="rotate(14 7 -22)"/>
    <circle cx="27" cy="-25" r="6" fill="${col}"/>
    <path d="M18 -21 L26 -12" stroke="${col}" stroke-width="4" stroke-linecap="round"/>
    <line x1="22" y1="-12" x2="-22" y2="-18" stroke="${col}" stroke-width="2"/></g>`;
  const back = (k * 12).toFixed(1), kb = (-k * 12).toFixed(1);
  return `<line x1="${-30 + k * 12}" y1="${(2 + Math.abs(k) * 2).toFixed(1)}" x2="${28 + k * 12}" y2="-1" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/>
    <line x1="${-26 - k * 12}" y1="2" x2="${32 - k * 12}" y2="2" stroke="${col}" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>
    <g transform="rotate(${B})">
    <rect x="-3" y="-70" width="4" height="30" rx="1.5" fill="${rifle}" transform="rotate(-28 -1 -55)"/>
    <path d="M${back} 0 L4 -20 L0 -34" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${kb} 2 L8 -18 L0 -34" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>
    <path d="M0 -34 Q8 -50 16 -58" fill="none" stroke="${suit}" stroke-width="11" stroke-linecap="round"/>
    <rect x="3" y="-54" width="10" height="11" rx="2" fill="${bib}" transform="rotate(28 8 -48)"/>
    <circle cx="21" cy="-64" r="6.5" fill="${col}"/>
    <path d="M14 -54 L${(26 + k * 6).toFixed(1)} -40" stroke="${col}" stroke-width="4" stroke-linecap="round"/>
    <line x1="${(26 + k * 6).toFixed(1)}" y1="-42" x2="${(2 + k * 14).toFixed(1)}" y2="2" stroke="${col}" stroke-width="2"/>
    <path d="M12 -55 L${(-2 - k * 6).toFixed(1)} -42" stroke="${col}" stroke-width="4" stroke-linecap="round" opacity=".6"/>
    <line x1="${(-2 - k * 6).toFixed(1)}" y1="-44" x2="${(-26 - k * 8).toFixed(1)}" y2="2" stroke="${col}" stroke-width="2" opacity=".6"/></g>`;
}

const SW = 361, SH = 380, GY = 304;   // GY : hauteur de la piste sous le skieur

// Panneaux et public du stade, au départ et à l'arrivée de la boucle (positions en mètres)
const BOARD_M = [-45, -35, -25, -15, 355, 365, 375, 385, 395, 405];
const BOARD_W = 120;
function boardsSvg() {
  const palette = ['#d7263d', '#f5c451', '#2289d1', '#0f9470', '#ffffff', '#0b1d2e'];
  return BOARD_M.map((m, i) => {
    const heads = [...Array(9)].map((_, j) => {
      const x = 6 + j * 12.5 + (j % 2) * 2, y = -40 - (j % 3) * 3, c = palette[(i * 3 + j * 5) % palette.length];
      return `<rect x="${x - 4}" y="${y + 4}" width="8" height="10" rx="3" fill="${c}"/><circle cx="${x}" cy="${y}" r="3.6" fill="#e8c4a0"/>`;
    }).join('');
    const label = i % 2 ? 'LE PETIT GLOBE' : 'BOUCLE DU JOUR';
    return `<g class="sk-board" data-m="${m}">${heads}
      <rect x="0" y="-26" width="${BOARD_W - 4}" height="20" rx="2" fill="${i % 2 ? '#0b1d2e' : '#163d57'}"/>
      <rect x="0" y="-26" width="${BOARD_W - 4}" height="3" fill="#f5c451"/>
      <text x="${(BOARD_W - 4) / 2}" y="-11.5" text-anchor="middle" font-size="9.5" font-weight="800" letter-spacing="1.2" fill="#fff" font-family="Inter, sans-serif">${label}</text></g>`;
  }).join('');
}

function sceneSvg() {
  const trees = [30, 95, 150, 230, 290, 340, 395].map((x, i) => `<g class="sk-tree" data-x="${x}" data-s="${(.7 + (i % 3) * .18).toFixed(2)}" data-y="${122 - (i % 2) * 6}"><path d="M0 -46 L14 -18 L8 -18 L18 0 L-18 0 L-8 -18 L-14 -18Z" fill="#1d4a5f"/><path d="M0 -46 L14 -18 L8 -18 L18 0 L0 0Z" fill="#163d50"/><rect x="-2" y="0" width="4" height="7" fill="#123345"/></g>`).join('');
  const far = [10, 70, 120, 180, 240, 300, 350, 410].map((x, i) => `<g class="sk-far" data-x="${x}"><path d="M0 -24 L8 -8 L4 -8 L10 0 L-10 0 L-4 -8 L-8 -8Z" fill="#6f93ad" transform="scale(${(.7 + (i % 2) * .25).toFixed(2)})"/></g>`).join('');
  const lines = [...Array(9)].map((_, i) => `<line x1="${20 + i * 37 % 320}" y1="${180 + i * 19 % 120}" x2="${70 + i * 37 % 320}" y2="${180 + i * 19 % 120}" stroke="rgba(255,255,255,.7)" stroke-width="2" stroke-linecap="round"/>`).join('');
  return `<svg viewBox="0 0 ${SW} ${SH}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="sk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f9bcb"/><stop offset=".6" stop-color="#b9d6ec"/><stop offset="1" stop-color="#eef5fb"/></linearGradient>
    <radialGradient id="sk-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff8e0"/><stop offset=".25" stop-color="#fff1c2" stop-opacity=".9"/><stop offset="1" stop-color="#fff1c2" stop-opacity="0"/></radialGradient>
    <linearGradient id="sk-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d4e3ef"/></linearGradient>
    <linearGradient id="sk-mtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9dbea"/><stop offset="1" stop-color="#a9c3d8"/></linearGradient></defs>
    <rect width="${SW}" height="${SH}" fill="url(#sk-sky)"/>
    <circle cx="292" cy="96" r="70" fill="url(#sk-sun)"/>
    <g fill="#fff" opacity=".8"><ellipse cx="70" cy="120" rx="34" ry="10"/><ellipse cx="92" cy="112" rx="22" ry="11"/><ellipse cx="240" cy="70" rx="40" ry="11"/><ellipse cx="264" cy="62" rx="22" ry="11"/><ellipse cx="190" cy="160" rx="26" ry="7"/></g>
    <g transform="translate(0 134)">
      <path d="M0 104 L50 64 L90 86 L150 34 L210 82 L260 52 L320 90 L361 66 L361 140 L0 140Z" fill="url(#sk-mtn)"/>
      <path d="M150 34 L136 46 L146 44 L152 50 L160 43 L168 48Z M260 52 L251 60 L258 59 L263 63 L268 58Z M50 64 L42 71 L49 70 L54 74Z" fill="#fff"/>
      <g id="sk-fars" transform="translate(0 116)">${far}</g>
      <path d="M0 124 L60 98 L120 116 L190 90 L250 114 L310 94 L361 110 L361 150 L0 150Z" fill="#8fb1cb"/>
      <g id="sk-trees">${trees}</g></g>
    <g id="sk-ground">
      <rect x="-420" y="0" width="840" height="220" fill="url(#sk-snow)"/>
      <g id="sk-boards">${boardsSvg()}</g>
      <rect x="-420" y="-6" width="840" height="7" fill="#e7eff6"/>
      <line x1="-420" y1="8" x2="420" y2="8" stroke="#c8d8e6" stroke-width="2"/>
      <line x1="-420" y1="20" x2="420" y2="20" stroke="#c8d8e6" stroke-width="1.5" stroke-dasharray="14 10"/>
      <g id="sk-arch"><path d="M-46 0 V-92 Q0 -112 46 -92 V0" fill="none" stroke="#0b1d2e" stroke-width="6"/><rect x="-44" y="-104" width="88" height="20" rx="4" fill="#d7263d"/><text x="0" y="-89.5" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="Inter, sans-serif" letter-spacing="1.5">ARRIVÉE</text>
        <g fill="#0b1d2e">${[...Array(6)].map((_, i) => `<rect x="${-44 + i * 16}" y="-6" width="8" height="8"/><rect x="${-36 + i * 16}" y="2" width="8" height="8"/>`).join('')}</g></g>
      <ellipse id="sk-shadow" cx="4" cy="4" rx="34" ry="4" fill="rgba(11,29,46,.16)"/>
      <g id="sk-ghost"></g><g id="sk-me"></g>
    </g>
    <g id="sk-lines" opacity="0">${lines}</g>
    <g id="sk-flakes" fill="#fff">${[...Array(28)].map(() => `<circle r="${(1 + Math.random() * 1.8).toFixed(1)}" opacity="${(.5 + Math.random() * .5).toFixed(2)}"/>`).join('')}</g>
  </svg>`;
}

// Jauge d'effort : barre, deux traits rouges (zone idéale) et curseur
function gaugeHtml() {
  return `<div class="sk-gauge" id="sk-gauge"><div class="sk-gtrack"><span class="zone" id="sk-gzone"></span><span class="bar" id="sk-glo"></span><span class="bar" id="sk-ghi"></span><span class="fill" id="sk-gfill"></span><span class="cur" id="sk-gcur"></span></div><span class="sk-glabel" id="sk-glabel">Appuie pour partir</span></div>`;
}

/* ------------------------------------------------------------ Comment jouer */
const HOWTO_KEY = 'lpg-ski-howto-2';
const howtoSeen = () => { try { return localStorage.getItem(HOWTO_KEY) === '1'; } catch { return true; } };
const markHowto = () => { try { localStorage.setItem(HOWTO_KEY, '1'); } catch { /* stockage plein */ } };
// Petites vignettes : jauge, barres rouges, boutons
const mini = (inner, h = 92) => `<svg class="sk-how-ill" viewBox="0 0 150 ${h}" aria-hidden="true"><rect width="150" height="${h}" rx="14" fill="#dbe9f4"/>${inner}</svg>`;
const miniGauge = (y, lo, hi, cur, label, col = '#0b1d2e') => `<g transform="translate(12 ${y})"><rect width="126" height="12" rx="6" fill="#fff" stroke="#9fb3c4"/>
  <rect x="${126 * lo}" y="1" width="${126 * (hi - lo)}" height="10" fill="rgba(15,148,112,.22)"/>
  <rect x="${126 * lo - 1.5}" y="-3" width="3" height="18" rx="1" fill="#d7263d"/><rect x="${126 * hi - 1.5}" y="-3" width="3" height="18" rx="1" fill="#d7263d"/>
  ${cur != null ? `<rect x="${126 * cur - 3}" y="-4" width="6" height="20" rx="3" fill="${col}" stroke="#fff" stroke-width="1.5"/>` : ''}
  ${label ? `<text x="0" y="-6" font-size="9.5" font-weight="800" fill="#56697a" font-family="Inter, sans-serif">${label}</text>` : ''}</g>`;
const miniBtn = (x, y, w, label, gold) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="30" rx="10" fill="${gold ? '#f5c451' : '#0b1d2e'}"/><text x="${w / 2}" y="19.5" text-anchor="middle" font-size="11" font-weight="800" fill="${gold ? '#3d2a00' : '#fff'}" font-family="Inter, sans-serif">${label}</text></g>`;
const HOWTO = [
  ['Un seul bouton, une jauge', 'Chaque appui sur <b>Pousser</b> fait monter la jauge, qui redescend toute seule. Appuie régulièrement pour la garder <b>entre les deux barres rouges</b>.',
    mini(`${miniGauge(22, .45, .7, .58)}${miniBtn(34, 50, 82, 'Pousser', true)}<path d="M75 44 v-6" stroke="#0f9470" stroke-width="2"/>`)],
  ['Les barres suivent la piste', 'En <b>montée</b>, les barres se resserrent : il faut plus d\'appuis et plus de précision. En <b>descente</b>, elles s\'écartent : tu souffles.',
    mini(`${miniGauge(20, .56, .7, null, 'Montée')}${miniGauge(48, .45, .7, null, 'Plat')}${miniGauge(76, .25, .82, null, 'Descente')}`, 96)],
  ['Pas trop fort !', 'Au-dessus de la barre de droite, tu forces : tu avances moins bien et ton <b>cœur</b> s\'emballe. Dans le rouge, tu ralentis.',
    mini(`${miniGauge(30, .45, .7, .9, '', '#d7263d')}<path d="M75 82 C52 68 56 50 66 50 C71 50 75 55 75 55 C75 55 79 50 84 50 C94 50 98 68 75 82Z" fill="#d7263d"/><text x="75" y="68" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" font-family="Inter, sans-serif">190</text>`)],
  ['Le sprint', 'Le bouton <b>Sprint</b> donne 4 secondes d\'accélération, <b>2 fois par boucle</b>. Il fait monter le cœur : garde-le pour la fin !',
    mini(`${miniBtn(14, 30, 54, '⚡ ×2')}${miniBtn(76, 30, 60, 'Pousser', true)}<g stroke="#2289d1" stroke-width="2" stroke-linecap="round"><line x1="20" y1="18" x2="44" y2="18"/><line x1="30" y1="76" x2="58" y2="76"/></g>`)],
  ['Rythme parfait et fantôme', 'Chaque seconde dans la zone ajoute <b>1 % de poussée</b>, jusqu\'à +10 %. Bats le fantôme et passe sous le <b>temps à battre</b>.',
    mini(`<rect x="14" y="16" width="122" height="22" rx="11" fill="#f5c451"/><text x="75" y="31" text-anchor="middle" font-size="10.5" font-weight="800" fill="#3d2a00" font-family="Inter, sans-serif">Rythme parfait · +10 %</text><text x="75" y="70" text-anchor="middle" font-size="20" font-weight="800" fill="#0f9470" font-family="Inter, sans-serif">−1,4 s</text>`)],
];
export function skiHowtoHtml() {
  return `<h2>Comment jouer</h2>
  <ol class="sk-how">${HOWTO.map(([t, d, ill], i) => `<li class="card">${ill}<div><b><span>${i + 1}</span>${t}</b><p>${d}</p></div></li>`).join('')}</ol>
  <button class="btn block sk-again" data-action="ski-start" style="min-height:54px;font-size:16px">Prendre le départ</button>`;
}

/* ------------------------------------------------------------ Écrans */
const bestKey = 'lpg-ski-best-2';
const myBest = () => { try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; } };

export function skiIntroHtml() {
  const { svg } = profileSvg(330, 92, false);
  const best = myBest();
  return `<h2>Boucle du jour</h2>
  <div class="card ski-card">
    <div class="row between"><b>🧪 Démo admin</b><span class="badge">0 pt</span></div>
    <p class="muted small keep" style="margin-top:6px">Version d'essai réservée à l'administrateur : rien n'est enregistré et aucun point n'est gagné.</p>
    <div class="row between" style="margin-top:12px"><b>Boucle de 400 m</b>${best ? `<span class="badge">Ton meilleur : ${fmt(best)}</span>` : ''}</div>
    <div style="margin-top:8px">${svg}</div>
    <div class="sk-legend"><span><i style="background:#d7563d"></i> Montée</span><span><i style="background:#8696a5"></i> Plat</span><span><i style="background:#2289d1"></i> Descente</span></div>
    <ul class="sk-rules">
      <li><span class="sk-ic">▮</span><span><b>Garde la jauge entre les barres rouges.</b><br>Chaque appui la fait monter, elle redescend seule.</span></li>
      <li><span class="sk-ic">⛰</span><span><b>Les barres suivent la piste.</b><br>Serrées en montée, larges en descente.</span></li>
      <li><span class="sk-ic">⚡</span><span><b>Deux sprints par boucle.</b><br>4 secondes plus vite, mais le cœur monte.</span></li>
    </ul>
    <button class="btn primary block mt" data-action="ski-go" style="min-height:54px;font-size:16px">Prendre le départ</button>
    <button class="btn ghost block mt" data-action="ski-howto">Comment jouer ?</button>
  </div>`;
}

function raceHtml(snow, target) {
  const { svg } = profileSvg(357, 50, true);
  return `<div class="ski">
    <div class="sk-hud"><div><small>Chrono</small><span class="t" id="sk-t">0'00"0</span></div>
      <div class="sk-gap"><small>Fantôme · à battre ${fmt(target)}</small><span class="g" id="sk-gap">±0,0 s</span></div></div>
    <div class="sk-scene">${sceneSvg()}<span class="sk-banner" id="sk-banner"></span><span class="sk-speed" id="sk-kmh">0 km/h</span>
      ${gaugeHtml()}
      <div class="sk-count" id="sk-count">3</div>
      <span class="sk-combo" id="sk-combo" hidden></span><span class="sk-heart" id="sk-heart"><i>♥</i><b>110</b></span><div class="sk-inter" id="sk-inter" hidden></div></div>
    <div class="sk-track"><div class="row between"><span id="sk-dist">0 m</span><span>❄ ${esc(snow.label)}</span><span>${LEN} m</span></div>${svg}</div>
    <div class="sk-ctrl">
      <button class="sk-sprint" id="sk-sprint" type="button"><span class="k">⚡</span><span class="l">Sprint</span><span class="n" id="sk-sprint-n">×${SPRINTS}</span></button>
      <button class="sk-push" id="sk-push" type="button"><span class="k">Pousser</span><span class="l">appuie en rythme</span></button>
    </div>
  </div>`;
}

function endHtml(me, ghost, target) {
  const win = me.t <= target, best = myBest();
  const newBest = !best || me.t < best;
  if (newBest) { try { localStorage.setItem(bestKey, String(me.t)); } catch { /* stockage plein */ } }
  const split = k => { const d = me.splits[k] - ghost.splits[k]; return `<div class="sk-split"><small>${SECTIONS[k]}</small><b>${me.splits[k].toFixed(1).replace('.', '"')}</b><i class="${d <= 0 ? 'pos' : 'neg'}">${fmtGap(d)}</i></div>`; };
  const gap = me.t - ghost.time;
  return `<h2>${win ? 'Belle boucle !' : 'Arrivée'}</h2>
  <div class="card sk-res">
    <div class="big">${fmt(me.t)}</div>
    <div class="sk-win ${win ? '' : 'miss'}">${win ? '✓ Sous le temps à battre' : `✗ ${fmtGap(me.t - target)} sur le temps à battre`}</div>
    <p class="muted small keep" style="margin-top:10px">${gap <= 0 ? `Tu bats le fantôme de <b class="pos">${fmtGap(gap).slice(1)}</b>.` : `Le fantôme finit <b class="neg">${fmtGap(gap).slice(1)}</b> devant toi.`}
      ${newBest && best ? ' Nouveau meilleur temps sur cet appareil.' : ''}</p>
    <div class="sk-stats"><span><b>${Math.round(me.inTime / Math.max(1, me.t) * 100)} %</b>du temps dans la zone</span><span><b>${me.bestZone.toFixed(0)} s</b>plus long rythme parfait</span><span><b>${Math.round(me.maxKmh)}</b>km/h max</span></div>
    <p class="muted small keep">Démo : en vrai, passer sous le temps à battre rapporterait des points.</p>
  </div>
  <div class="sk-splits">${['montee', 'plat', 'descente'].map(split).join('')}</div>
  <p class="sk-splits-note">Écart par section avec le fantôme</p>
  <div class="row" style="gap:10px"><button class="btn block" data-action="modal-close">Fermer</button><button class="btn block sk-again" data-action="ski-go">Recommencer</button></div>`;
}

/* ------------------------------------------------------------ Course */
function runRace(modal, onEnd) {
  const snow = SNOWS[Math.floor(Math.random() * SNOWS.length)];   // démo : neige au hasard à chaque essai
  const ghost = ghostRun(snow);
  const target = Math.ceil((ghost.time + 2) * 10) / 10;
  modal.classList.add('ski-modal');
  const box = modal.querySelector('.ski-host');
  box.innerHTML = raceHtml(snow, target);
  const $ = id => box.querySelector('#' + id);
  const me = makeSkier(snow);
  const prof = profileSvg(357, 50, true);
  const pushBtn = $('sk-push'), sprintBtn = $('sk-sprint');
  const trees = [...box.querySelectorAll('.sk-tree')], fars = [...box.querySelectorAll('.sk-far')], boards = [...box.querySelectorAll('.sk-board')];
  const flakes = [...box.querySelectorAll('#sk-flakes circle')].map(c => ({ c, x: Math.random() * SW, y: Math.random() * SH, v: 18 + Math.random() * 30 }));
  let raf = 0, over = false, started = false, last = 0, phase = 0, prevSec = 'plat', interT = 0, prevState = 'low';

  const push = () => {
    if (!started || over) return;
    me.tap(); haptic();
    pushBtn.classList.remove('hit'); void pushBtn.offsetWidth; pushBtn.classList.add('hit');
  };
  const sprint = () => {
    if (!started || over) return;
    if (me.sprint()) { haptic('success'); } else haptic('error');
  };
  const bind = (btn, fn) => {
    btn.addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
    btn.addEventListener('contextmenu', e => e.preventDefault());
  };
  bind(pushBtn, push); bind(sprintBtn, sprint);
  const keys = e => {
    if (e.repeat) return;
    if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); push(); }
    else if (e.key === 'ArrowUp' || e.key === 's' || e.key === 'S') { e.preventDefault(); sprint(); }
  };
  addEventListener('keydown', keys);

  const LABELS = { low: 'Plus vite !', ok: 'Rythme parfait', high: 'Trop fort !' };
  function draw(dt) {
    const sec = section(me.pos), s = slope(me.pos), ang = Math.atan(s * 2.6) * 180 / Math.PI;
    const tuck = sec === 'descente' && me.state() !== 'high';
    $('sk-ground').setAttribute('transform', `translate(${SW / 2} ${GY}) rotate(${(-ang).toFixed(2)})`);
    const scroll = (els, speed, period, off) => els.forEach(t => { const x = ((+t.dataset.x - me.pos * speed) % period + period) % period - off; t.setAttribute('transform', `translate(${x.toFixed(1)} ${t.dataset.y || 0})${t.dataset.s ? ` scale(${t.dataset.s})` : ''}`); });
    scroll(fars, 1.5, 420, 30); scroll(trees, 4, 420, 30);
    boards.forEach(t => { const x = (+t.dataset.m - me.pos) * 12; t.style.display = Math.abs(x) < 320 ? '' : 'none'; t.setAttribute('transform', `translate(${(x - BOARD_W / 2).toFixed(1)} 0)`); });
    // Foulée : le rythme des jambes suit la vitesse
    phase += dt * (1.2 + me.v * .55) * (me.sprintT > 0 ? 1.3 : 1);
    const k = tuck ? 0 : Math.sin(phase);
    $('sk-me').innerHTML = skierSvg(k, tuck, false, ang);
    const gi = Math.min(Math.round(me.t * 60), ghost.track.length - 1);
    const gpos = ghost.track[Math.max(0, gi)] ?? LEN, gdx = (gpos - me.pos) * 12, gsec = section(gpos);
    $('sk-ghost').innerHTML = Math.abs(gdx) < 230 ? `<g transform="translate(${gdx.toFixed(1)} 0)">${skierSvg(gsec === 'descente' ? 0 : Math.sin(phase + 1.3), gsec === 'descente', true, ang)}</g>` : '';
    const ax = (LEN - me.pos) * 12;
    $('sk-arch').setAttribute('transform', `translate(${ax.toFixed(1)} 0)`); $('sk-arch').style.display = ax < 260 ? '' : 'none';
    $('sk-lines').setAttribute('opacity', (me.sprintT > 0 || (tuck && me.v > 9)) ? '1' : '0');
    const fall = me.v * 5;
    flakes.forEach(f => { f.y += f.v * dt; f.x -= fall * dt + .2; if (f.y > SH) f.y = -4; if (f.x < -4) f.x = SW + 4; f.c.setAttribute('cx', f.x.toFixed(1)); f.c.setAttribute('cy', f.y.toFixed(1)); });
    // Jauge
    const pct = v => `${(Math.min(1, v) * 100).toFixed(1)}%`, st = me.state();
    $('sk-glo').style.left = pct(me.lo); $('sk-ghi').style.left = pct(me.hi);
    $('sk-gzone').style.left = pct(me.lo); $('sk-gzone').style.width = pct(me.hi - me.lo);
    $('sk-gfill').style.width = pct(me.g); $('sk-gcur').style.left = pct(me.g);
    const gauge = $('sk-gauge');
    gauge.className = `sk-gauge ${started ? st : ''}${me.red ? ' red' : ''}`;
    $('sk-glabel').textContent = !started ? 'Prêt ?' : me.red ? 'Dans le rouge : relâche !' : LABELS[st];
    if (started && st !== prevState) { if (st === 'ok') haptic(); prevState = st; }
    // Profil, chrono, écart
    $('sk-dot').setAttribute('cx', prof.px(me.pos).toFixed(1)); $('sk-dot').setAttribute('cy', prof.py(alt(me.pos)).toFixed(1));
    $('sk-gdot').setAttribute('cx', prof.px(gpos).toFixed(1)); $('sk-gdot').setAttribute('cy', prof.py(alt(gpos)).toFixed(1));
    $('sk-dist').textContent = `${Math.round(me.pos)} m`;
    $('sk-kmh').textContent = `${Math.round(me.v * 3.6)} km/h`;
    $('sk-t').textContent = fmt(me.t);
    let gt = ghost.track.findIndex(p => p >= me.pos); if (gt < 0) gt = ghost.track.length;
    const gap = me.t - gt / 60, g = $('sk-gap');
    g.textContent = started ? fmtGap(gap) : '±0,0 s'; g.className = 'g ' + (!started ? '' : gap > 0 ? 'bad' : 'good');
    const b = $('sk-banner');
    b.className = 'sk-banner' + (sec === 'descente' ? ' down' : '');
    b.textContent = sec === 'montee' ? '⛰ Montée · zone serrée' : sec === 'descente' ? '⚡ Descente · souffle' : '→ Plat';
    const cb = $('sk-combo'), bonus = Math.min(10, Math.floor(me.zoneT));
    cb.hidden = me.zoneT < 3; if (!cb.hidden) { cb.textContent = `Rythme parfait · +${bonus} %`; cb.classList.toggle('max', bonus >= 10); }
    box.querySelector('.ski').classList.toggle('in-red', me.red);
    const hr = Math.round(me.hr), heart = $('sk-heart');
    heart.querySelector('b').textContent = hr; heart.classList.toggle('red', me.red); heart.classList.toggle('high', me.hr > HR_RED - 12);
    heart.querySelector('i').style.animationDuration = `${(60 / hr).toFixed(2)}s`;
    // Sprint : compte à rebours sur le bouton
    sprintBtn.classList.toggle('on', me.sprintT > 0);
    sprintBtn.disabled = !started || (me.sprints === 0 && me.sprintT <= 0);
    $('sk-sprint-n').textContent = me.sprintT > 0 ? `${Math.ceil(me.sprintT)} s` : `×${me.sprints}`;
    sprintBtn.style.setProperty('--left', me.sprintT > 0 ? (me.sprintT / SPRINT_S).toFixed(3) : 0);
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (started && !over) {
      me.advance(dt);
      const sec = section(me.pos);
      if (sec !== prevSec) {
        let gt = ghost.track.findIndex(p => p >= me.pos); if (gt < 0) gt = ghost.track.length;
        const d = me.t - gt / 60, el = $('sk-inter');
        el.innerHTML = `<small>Intermédiaire · ${Math.round(me.pos)} m</small><b class="${d > 0 ? 'bad' : 'good'}">${fmtGap(d)}</b>`;
        el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); interT = 1.8;
        haptic(d > 0 ? 'light' : 'success');
        prevSec = sec;
      }
      if (interT > 0 && (interT -= dt) <= 0) $('sk-inter').hidden = true;
      if (me.pos >= LEN) {
        over = true; draw(dt);
        haptic(me.t <= target ? 'success' : 'error');
        if (me.t <= target) celebrate('snow', { duration: 3000 });
        setTimeout(() => onEnd(me, ghost, target), 700);
        return;
      }
    }
    draw(dt);
    if (!over) raf = requestAnimationFrame(frame);
  }
  // Compte à rebours 3, 2, 1, partez
  const count = $('sk-count');
  [3, 2, 1].forEach((n, i) => setTimeout(() => { if (!over) { count.textContent = n; haptic(); } }, i * 700));
  setTimeout(() => { if (over) return; count.textContent = 'Partez !'; started = true; haptic('success'); setTimeout(() => count.remove(), 600); }, 2100);
  last = performance.now(); raf = requestAnimationFrame(frame);
  return () => { over = true; cancelAnimationFrame(raf); removeEventListener('keydown', keys); };
}

export function skiHandlers(c) {
  let stop = null;
  const hostOf = el => {
    const modal = el.closest('.modal');
    let host = modal.querySelector('.ski-host');
    if (!host) {
      [...modal.children].forEach(n => { if (!n.classList.contains('modal-close')) n.remove(); });
      host = document.createElement('div'); host.className = 'ski-host'; modal.appendChild(host);
    }
    modal.scrollTop = 0;
    return { modal, host };
  };
  const showHowto = el => { stop?.(); stop = null; const { modal, host } = hostOf(el); modal.classList.remove('ski-modal'); host.innerHTML = skiHowtoHtml(); };
  const start = el => {
    stop?.();
    const { modal, host } = hostOf(el);
    stop = runRace(modal, (me, ghost, target) => {
      stop?.(); stop = null;
      modal.classList.remove('ski-modal');
      host.innerHTML = endHtml(me, ghost, target);
    });
  };
  return {
    actions: {
      // Premier départ sur cet appareil : la page « Comment jouer » s'affiche d'abord
      'ski-go': el => { if (c.state.isAdmin) (howtoSeen() ? start(el) : showHowto(el)); },
      'ski-start': el => { if (c.state.isAdmin) { markHowto(); start(el); } },
      'ski-howto': el => { if (c.state.isAdmin) showHowto(el); },
    },
    onClose: () => stop?.(),
  };
}
