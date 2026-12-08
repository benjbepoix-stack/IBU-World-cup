// Boucle du jour : mini-jeu de ski de fond (pas de patineur). DÉMO réservée à l'administrateur :
// rien n'est enregistré en ligne et aucun point n'est gagné pour l'instant.
// Gauche / droite en alternance et en rythme pour avancer ; trop vite, le cœur passe dans le rouge ;
// en descente, les deux pouces appuyés = position de recherche de vitesse (et récupération).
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
const IDEAL = { montee: .36, plat: .5, descente: .5 };      // intervalle idéal entre deux pas (s)
const PUSH = { montee: .8, plat: 1.2, descente: .3 };      // gain de vitesse d'un pas parfait (m/s)
const DRAG = .24, DRAG_TUCK = .07;                          // freinage (par seconde, proportionnel à la vitesse)
const HR_REST = 115, HR_RED = 185, HR_OK = 172;              // cœur : repos, zone rouge, sortie du rouge
const SNOWS = [
  { id: 'dure', label: 'Dure et rapide', k: .92 },
  { id: 'normale', label: 'Bien damée', k: 1 },
  { id: 'fraiche', label: 'Fraîche et lente', k: 1.1 },
];

// Un skieur : état + une fonction pas() + une fonction avance(dt)
export function makeSkier(snow) {
  const s = { pos: 0, v: 0, hr: 125, combo: 0, bestCombo: 0, perfect: 0, steps: 0, last: 0, side: null, red: false, tuck: false, interval: 0, t: 0, splits: { montee: 0, plat: 0, descente: 0 }, faux: 0 };
  s.step = (side, now) => {
    const sec = section(s.pos);
    if (side === s.side) { s.v *= .92; s.faux++; s.combo = 0; return { rate: 'faux' }; }   // deux fois le même pied : faux pas
    const dt = s.last ? now - s.last : IDEAL[sec];
    s.last = now; s.lastT = s.t; s.side = side; s.interval = dt;
    const ideal = IDEAL[sec];
    const q = Math.max(dt > ideal ? .6 : .35, Math.exp(-(((dt - ideal) / (ideal * .6)) ** 2)));   // trop lent : moins de poussées ; trop vite : poussées courtes
    // Série de bons pas : chaque pas propre ajoute 1 % de poussée (jusqu'à +12 %)
    s.combo = q > .8 && !s.red ? s.combo + 1 : 0;
    s.bestCombo = Math.max(s.bestCombo, s.combo); s.steps++;
    if (q > .93) s.perfect++;
    s.v += PUSH[sec] * q * (s.red ? .6 : 1) * (1 + Math.min(.12, s.combo * .01));
    s.hr = Math.min(200, s.hr + 1.6 * Math.min(6, (ideal / Math.max(.08, dt)) ** 3));
    const rate = q > .93 ? 'parfait' : q > .8 ? 'bon' : dt < ideal ? 'vite' : 'lent';
    return { rate, q };
  };
  s.advance = dt => {
    const sec = section(s.pos);
    const tuck = s.tuck && sec === 'descente';
    const drag = (tuck ? DRAG_TUCK : s.tuck ? DRAG * 1.6 : DRAG) * snow.k;     // pouces appuyés sur le plat : on freine
    s.v += (-9.81 * slope(s.pos) * .6 - drag * s.v - .12 * snow.k) * dt;
    if (s.v < 0) s.v = sec === 'montee' ? Math.max(s.v, -.4) : 0;
    s.pos = Math.max(0, s.pos + s.v * dt);
    if (sec === 'montee' && s.last && s.t - s.lastT < .8) s.v = Math.max(s.v, 1.2);   // qui pousse en montée avance toujours un peu
    s.hr = Math.min(200, s.hr - (s.hr - HR_REST) * (tuck ? .35 : .1) * dt);
    if (s.hr > HR_RED) s.red = true; else if (s.hr < HR_OK) s.red = false;
    s.splits[sec] += dt; s.t += dt;
  };
  return s;
}

// Fantôme de démo : un bon skieur régulier, qui garde le cœur hors du rouge. Sa course sert de référence.
export function ghostRun(snow) {
  const g = makeSkier(snow), dt = 1 / 60, track = [];
  let next = 0, side = 'G';
  while (g.pos < LEN && g.t < 240) {
    const sec = section(g.pos);
    g.tuck = sec === 'descente';
    if (!g.tuck && g.t >= next) { g.step(side, g.t); side = side === 'G' ? 'D' : 'G'; next = g.t + IDEAL[sec] * (g.hr > 176 ? 1.2 : .98); }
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
function sceneSvg() {
  const trees = [30, 95, 150, 230, 290, 340, 395].map((x, i) => `<g class="sk-tree" data-x="${x}" data-s="${(.7 + (i % 3) * .18).toFixed(2)}" data-y="${122 - (i % 2) * 6}"><path d="M0 -46 L14 -18 L8 -18 L18 0 L-18 0 L-8 -18 L-14 -18Z" fill="#1d4a5f"/><rect x="-2" y="0" width="4" height="7" fill="#123345"/></g>`).join('');
  const flags = [...Array(8)].map((_, i) => `<g class="sk-flag" data-x="${i * 90}"><line x1="0" y1="0" x2="0" y2="-16" stroke="#e05a47" stroke-width="2"/><rect x="0" y="-16" width="9" height="6" fill="#e05a47"/></g>`).join('');
  const lines = [...Array(9)].map((_, i) => `<line x1="${20 + i * 37 % 320}" y1="${40 + i * 19 % 120}" x2="${70 + i * 37 % 320}" y2="${40 + i * 19 % 120}" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-linecap="round"/>`).join('');
  return `<svg viewBox="0 0 ${SW} ${SH}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="sk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc3e2"/><stop offset="1" stop-color="#e8f1f8"/></linearGradient>
    <linearGradient id="sk-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dbe7f1"/></linearGradient></defs>
    <rect width="${SW}" height="${SH}" fill="url(#sk-sky)"/>
    <g fill="#fff" opacity=".75"><ellipse cx="70" cy="120" rx="34" ry="10"/><ellipse cx="92" cy="112" rx="22" ry="11"/><ellipse cx="270" cy="80" rx="40" ry="11"/><ellipse cx="294" cy="72" rx="22" ry="11"/><ellipse cx="200" cy="160" rx="26" ry="7"/></g>
    <g transform="translate(0 134)">
    <path d="M0 104 L50 64 L90 86 L150 34 L210 82 L260 52 L320 90 L361 66 L361 134 L0 134Z" fill="#b9d0e3"/>
    <path d="M150 34 L136 46 L146 44 L152 50 L160 43 L168 48Z" fill="#fff"/>
    <path d="M0 124 L60 98 L120 116 L190 90 L250 114 L310 94 L361 110 L361 144 L0 144Z" fill="#8fb1cb"/>
    <g id="sk-trees">${trees}</g></g>
    <g id="sk-ground">
      <rect x="-420" y="0" width="840" height="220" fill="url(#sk-snow)"/>
      <line x1="-420" y1="10" x2="420" y2="10" stroke="#c8d8e6" stroke-width="2"/>
      <line x1="-420" y1="22" x2="420" y2="22" stroke="#c8d8e6" stroke-width="1.5" stroke-dasharray="14 10"/>
      <g id="sk-flags">${flags}</g>
      <g id="sk-arch"><path d="M-46 0 V-92 Q0 -112 46 -92 V0" fill="none" stroke="#0b1d2e" stroke-width="6"/><rect x="-44" y="-104" width="88" height="20" rx="4" fill="#d7263d"/><text x="0" y="-89.5" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="Inter, sans-serif" letter-spacing="1.5">ARRIVÉE</text>
        <g fill="#0b1d2e">${[...Array(6)].map((_, i) => `<rect x="${-44 + i * 16}" y="-6" width="8" height="8"/><rect x="${-36 + i * 16}" y="2" width="8" height="8"/>`).join('')}</g></g>
      <g id="sk-ghost"></g><g id="sk-me"></g>
    </g>
    <g id="sk-lines" opacity="0">${lines}</g>
    <g id="sk-beat" transform="translate(${SW / 2 + 6} ${GY - 36})" opacity="0">
      <circle id="sk-beat-target" r="36" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="5 5"/>
      <circle id="sk-beat-ring" r="36" fill="none" stroke="#f5c451" stroke-width="4"/>
    </g>
    <g id="sk-flakes" fill="#fff">${[...Array(28)].map(() => `<circle r="${(1 + Math.random() * 1.8).toFixed(1)}" opacity="${(.5 + Math.random() * .5).toFixed(2)}"/>`).join('')}</g>
  </svg>`;
}


/* ------------------------------------------------------------ Comment jouer */
const HOWTO_KEY = 'lpg-ski-howto';
const howtoSeen = () => { try { return localStorage.getItem(HOWTO_KEY) === '1'; } catch { return true; } };
const markHowto = () => { try { localStorage.setItem(HOWTO_KEY, '1'); } catch { /* stockage plein */ } };
// Petites vignettes : même décor que la course, en miniature
const mini = (inner, h = 92) => `<svg class="sk-how-ill" viewBox="0 0 150 ${h}" aria-hidden="true"><rect width="150" height="${h}" rx="14" fill="#dbe9f4"/>${inner}</svg>`;
const snowLine = (y = 74, ang = 0) => `<g transform="translate(75 ${y}) rotate(${ang})"><rect x="-90" y="0" width="180" height="40" fill="#fff"/><line x1="-90" y1="6" x2="90" y2="6" stroke="#c8d8e6" stroke-width="1.5"/></g>`;
const miniSkier = (k, tuck, ang = 0, x = 75, y = 74, sc = .62) => `<g transform="translate(${x} ${y}) rotate(${-ang}) scale(${sc})">${skierSvg(k, tuck, false, ang)}</g>`;
const miniPad = (x, label, state) => `<g transform="translate(${x} 18)"><rect width="56" height="56" rx="14" fill="${state === 'held' ? '#f5c451' : state === 'next' ? 'rgba(245,196,81,.18)' : '#1d3346'}" stroke="${state ? '#f5c451' : 'rgba(255,255,255,.2)'}" stroke-width="2"/><text x="28" y="37" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="24" fill="${state === 'held' ? '#3d2a00' : state === 'next' ? '#f5c451' : '#fff'}">${label}</text></g>`;
const HOWTO = [
  ['Suis le cercle', 'Un cercle se resserre autour du skieur. Tape au moment où il touche le cercle pointillé : <b>Parfait !</b>',
    mini(`${snowLine()}${miniSkier(.4, false)}<circle cx="78" cy="52" r="24" fill="none" stroke="#0b1d2e" stroke-width="1.6" stroke-dasharray="4 4"/><circle cx="78" cy="52" r="34" fill="none" stroke="#f5c451" stroke-width="3"/><path d="M118 30 l-8 6 M118 30 l-2 9" stroke="#b77500" stroke-width="2" stroke-linecap="round"/><text x="75" y="14" text-anchor="middle" font-size="10" font-weight="800" fill="#b77500" font-family="Inter, sans-serif">PARFAIT !</text>`)],
  ['Gauche, droite, gauche…', 'Alterne les deux boutons, le bouton à toucher brille. Deux fois le même côté, c\'est un <b>faux pas</b>.',
    `<svg class="sk-how-ill" viewBox="0 0 150 92" aria-hidden="true"><rect width="150" height="92" rx="14" fill="#0f2233"/>${miniPad(12, 'G', '')}${miniPad(82, 'D', 'next')}<text x="75" y="88" text-anchor="middle" font-size="9.5" font-weight="700" fill="rgba(255,255,255,.7)" font-family="Inter, sans-serif">ensuite : gauche</text></svg>`],
  ['Montée et plat', 'En montée, le cercle va plus vite : <b>pas courts</b>. Sur le plat, il ralentit : <b>grands pas</b>.',
    mini(`<path d="M10 76 L40 74 L95 40 L140 38 L140 92 L10 92Z" fill="#fff"/><path d="M10 76 L40 74" stroke="#8696a5" stroke-width="3"/><path d="M40 74 L95 40" stroke="#d7563d" stroke-width="3"/><path d="M95 40 L140 38" stroke="#8696a5" stroke-width="3"/><text x="58" y="44" font-size="10" font-weight="800" fill="#d7563d" font-family="Inter, sans-serif">vite</text><text x="104" y="28" font-size="10" font-weight="800" fill="#56697a" font-family="Inter, sans-serif">calme</text>`)],
  ['Écoute ton cœur', 'Taper plus vite que le cercle fait monter le cœur. <b>Dans le rouge</b>, tu avances moins : ralentis pour récupérer.',
    mini(`<path d="M75 70 C40 48 46 22 62 22 C70 22 75 30 75 30 C75 30 80 22 88 22 C104 22 110 48 75 70Z" fill="#d7263d"/><text x="75" y="48" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" font-family="Inter, sans-serif">186</text><rect x="20" y="78" width="110" height="6" rx="3" fill="#c8d6e2"/><rect x="20" y="78" width="96" height="6" rx="3" fill="#ff8a8a"/><rect x="104" y="78" width="26" height="6" rx="3" fill="#d7263d" opacity=".55"/>`)],
  ['En descente, les deux pouces', 'Garde <b>les deux boutons appuyés</b> : position de recherche de vitesse, tu vas plus vite et ton cœur récupère.',
    mini(`${snowLine(62, -20)}${miniSkier(0, true, 20, 75, 62, .8)}<g stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"><line x1="14" y1="20" x2="40" y2="20"/><line x1="22" y1="32" x2="44" y2="32"/><line x1="104" y1="18" x2="132" y2="18"/></g>`)],
  ['Séries, fantôme et chrono', 'Chaque bon pas d\'affilée ajoute 1 % de poussée, jusqu\'à <b>+12 %</b>. Bats le fantôme et passe sous le <b>temps à battre</b>.',
    mini(`${snowLine()}<g opacity=".55">${miniSkier(-.4, false, 0, 104, 74, .55).replace(/#0b1d2e|#d7263d|#f5c451|#2b3440/g, '#ffffff')}</g>${miniSkier(.5, false, 0, 62, 74, .6)}<rect x="8" y="8" width="66" height="18" rx="9" fill="#f5c451"/><text x="41" y="21" text-anchor="middle" font-size="10" font-weight="800" fill="#3d2a00" font-family="Inter, sans-serif">Série ×12</text>`)],
];
export function skiHowtoHtml() {
  return `<h2>Comment jouer</h2>
  <ol class="sk-how">${HOWTO.map(([t, d, ill], i) => `<li class="card">${ill}<div><b><span>${i + 1}</span>${t}</b><p>${d}</p></div></li>`).join('')}</ol>
  <button class="btn block sk-again" data-action="ski-start" style="min-height:54px;font-size:16px">Prendre le départ</button>`;
}

/* ------------------------------------------------------------ Écrans */
const bestKey = 'lpg-ski-best';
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
      <li><span class="sk-ic">◎</span><span><b>Suis le cercle.</b><br>Tape gauche, droite… quand le cercle touche le skieur.</span></li>
      <li><span class="sk-ic">♥</span><span><b>Reste hors du rouge.</b><br>Trop vite, le cœur s'emballe et tu avances moins.</span></li>
      <li><span class="sk-ic">⚡</span><span><b>En descente, garde les deux pouces.</b><br>Position de recherche de vitesse, et tu récupères.</span></li>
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
      <div class="sk-count" id="sk-count">3</div><div class="sk-pops" id="sk-pops"></div>
      <span class="sk-combo" id="sk-combo" hidden></span><span class="sk-heart" id="sk-heart"><i>♥</i><b>125</b></span><div class="sk-inter" id="sk-inter" hidden></div></div>
    <div class="sk-track"><div class="row between"><span id="sk-dist">0 m</span><span>❄ ${esc(snow.label)}</span><span>${LEN} m</span></div>${svg}</div>
    <p class="sk-hint" id="sk-hint">Attends le départ…</p>
    <div class="sk-pads">
      <button class="sk-pad" data-side="G" type="button"><span class="k">G</span><span class="l">Gauche</span></button>
      <button class="sk-pad" data-side="D" type="button"><span class="k">D</span><span class="l">Droite</span></button>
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
      ${newBest && best ? ' Nouveau meilleur temps sur cet appareil.' : ''}${me.faux ? ` ${me.faux} faux pas.` : ''}</p>
    <div class="sk-stats"><span><b>${me.steps ? Math.round(me.perfect / me.steps * 100) : 0} %</b>pas parfaits</span><span><b>×${me.bestCombo}</b>meilleure série</span><span><b>${Math.round(me.maxKmh || 0)}</b>km/h max</span></div>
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
  const target = Math.ceil((ghost.time + 1) * 10) / 10;
  modal.classList.add('ski-modal');
  const box = modal.querySelector('.ski-host');
  box.innerHTML = raceHtml(snow, target);
  const $ = id => box.querySelector('#' + id);
  const me = makeSkier(snow);
  const held = { G: false, D: false };
  const prof = profileSvg(357, 50, true);
  const pads = [...box.querySelectorAll('.sk-pad')];
  const trees = [...box.querySelectorAll('.sk-tree')], flags = [...box.querySelectorAll('.sk-flag')];
  let startS = 0;
  let raf = 0, over = false, started = false, t0 = 0, last = 0, k = 0, kTarget = 0, gi = 0, flash = '', flashT = 0, prevSec = 'plat', interT = 0;
  const flakes = [...box.querySelectorAll('#sk-flakes circle')].map(c => ({ c, x: Math.random() * SW, y: Math.random() * SH, v: 18 + Math.random() * 30 }));
  const pops = $('sk-pops');
  const RATES = { parfait: 'Parfait !', bon: 'Bien', vite: 'Trop vite', lent: 'Trop lent', faux: 'Faux pas' };
  const pop = (rate, side) => {
    const el = document.createElement('span');
    el.className = `sk-pop ${rate} ${side === 'G' ? 'l' : 'r'}`; el.textContent = RATES[rate];
    pops.replaceChildren(el); setTimeout(() => el.remove(), 650);   // une seule note à la fois, au-dessus du skieur
  };

  const press = side => {
    held[side] = true;
    if (!started || over) return;
    me.tuck = held.G && held.D;
    if (me.tuck) return;
    const r = me.step(side, performance.now() / 1000);
    pop(r.rate, side);
    kTarget = side === 'G' ? 1 : -1;
    if (r.rate === 'faux') { flash = 'Faux pas : alterne gauche et droite !'; flashT = 1.2; haptic('error'); } else haptic();
  };
  const release = side => { held[side] = false; me.tuck = held.G && held.D; };
  pads.forEach(p => {
    const side = p.dataset.side;
    p.addEventListener('pointerdown', e => { e.preventDefault(); p.setPointerCapture?.(e.pointerId); press(side); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => p.addEventListener(ev, () => release(side)));
    p.addEventListener('contextmenu', e => e.preventDefault());
  });
  const keys = e => {
    const side = e.key === 'ArrowLeft' ? 'G' : e.key === 'ArrowRight' ? 'D' : null;
    if (!side) return;
    e.preventDefault();
    if (e.type === 'keydown' && !e.repeat) press(side);
    if (e.type === 'keyup') release(side);
  };
  addEventListener('keydown', keys); addEventListener('keyup', keys);

  function draw() {
    const sec = section(me.pos), s = slope(me.pos), ang = Math.atan(s * 2.6) * 180 / Math.PI;
    const tuck = me.tuck && sec === 'descente';
    $('sk-ground').setAttribute('transform', `translate(${SW / 2} ${GY}) rotate(${(-ang).toFixed(2)})`);
    trees.forEach(t => { const x = ((+t.dataset.x - me.pos * 4) % 420 + 420) % 420 - 30; t.setAttribute('transform', `translate(${x.toFixed(1)} ${t.dataset.y}) scale(${t.dataset.s})`); });
    flags.forEach(f => { const x = ((+f.dataset.x - me.pos * 12) % 720 + 720) % 720 - 360; f.setAttribute('transform', `translate(${x.toFixed(1)} 0)`); });
    k += (kTarget - k) * .25; kTarget *= .92;
    $('sk-me').innerHTML = skierSvg(k, tuck, false, ang);
    const gpos = ghost.track[Math.min(gi, ghost.track.length - 1)] ?? LEN;
    const gdx = (gpos - me.pos) * 12;
    const gsec = section(gpos);
    $('sk-ghost').innerHTML = Math.abs(gdx) < 230 ? `<g transform="translate(${gdx.toFixed(1)} 0)">${skierSvg(gsec === 'descente' ? 0 : Math.sin(gi / 9), gsec === 'descente', true, ang)}</g>` : '';
    $('sk-lines').setAttribute('opacity', tuck && me.v > 9 ? '1' : '0');
    $('sk-dot').setAttribute('cx', prof.px(me.pos).toFixed(1)); $('sk-dot').setAttribute('cy', prof.py(alt(me.pos)).toFixed(1));
    $('sk-gdot').setAttribute('cx', prof.px(gpos).toFixed(1)); $('sk-gdot').setAttribute('cy', prof.py(alt(gpos)).toFixed(1));
    $('sk-dist').textContent = `${Math.round(me.pos)} m`;
    $('sk-kmh').textContent = `${Math.round(me.v * 3.6)} km/h`;
    $('sk-t').textContent = fmt(me.t);
    // Écart avec le fantôme : temps que le fantôme a mis pour atteindre ma position
    let gt = ghost.track.findIndex(p => p >= me.pos); if (gt < 0) gt = ghost.track.length;
    const gap = me.t - gt / 60, g = $('sk-gap');
    g.textContent = started ? fmtGap(gap) : '±0,0 s'; g.className = 'g ' + (!started ? '' : gap > 0 ? 'bad' : 'good');
    const ax = (LEN - me.pos) * 12;
    $('sk-arch').setAttribute('transform', `translate(${ax.toFixed(1)} 0)`); $('sk-arch').style.display = ax < 260 ? '' : 'none';
    const fall = me.v * (tuck ? 9 : 4);
    flakes.forEach(f => { f.y += f.v / 60; f.x -= fall / 60 + .2; if (f.y > SH) f.y = -4; if (f.x < -4) f.x = SW + 4; f.c.setAttribute('cx', f.x.toFixed(1)); f.c.setAttribute('cy', f.y.toFixed(1)); });
    const cb = $('sk-combo');
    cb.hidden = me.combo < 5; if (me.combo >= 5) { cb.textContent = `Série ×${me.combo} · +${Math.min(12, me.combo)} %`; cb.classList.toggle('max', me.combo >= 12); }
    box.querySelector('.ski').classList.toggle('in-red', me.red);
    const b = $('sk-banner');
    b.className = 'sk-banner' + (sec === 'descente' ? (tuck ? ' down on' : ' down') : '');
    b.textContent = sec === 'montee' ? '⛰ Montée · pas courts et rapides' : sec === 'descente' ? (tuck ? '⚡ Recherche de vitesse' : '⚡ Descente · deux pouces !') : '→ Plat · grands pas réguliers';
    // Cercle de rythme : il se resserre autour du skieur et touche le cercle pointillé au moment idéal du pas suivant
    const ideal = IDEAL[sec], nowS = performance.now() / 1000;
    const phase = (nowS - (me.last || startS)) / ideal;
    const showBeat = started && !over && sec !== 'descente' && !me.tuck;
    const beat = $('sk-beat'), ring = $('sk-beat-ring'), inWin = Math.abs(phase - 1) < .16;
    beat.setAttribute('opacity', showBeat ? (phase > 1.5 ? Math.max(.25, 1 - (phase - 1.5)) : 1).toFixed(2) : '0');
    ring.setAttribute('r', (36 + Math.max(0, 1 - phase) * 74).toFixed(1));
    ring.setAttribute('stroke', me.red ? '#ff8a8a' : inWin ? '#6fe3b9' : '#f5c451');
    ring.setAttribute('stroke-width', inWin ? '6' : '4');
    $('sk-beat-target').setAttribute('stroke', inWin ? '#6fe3b9' : '#fff');
    // Cœur : bat à sa vraie fréquence, rouge dans la zone rouge
    const hr = Math.round(me.hr), heart = $('sk-heart');
    heart.querySelector('b').textContent = hr; heart.classList.toggle('red', me.red); heart.classList.toggle('high', me.hr > HR_RED - 12);
    heart.querySelector('i').style.animationDuration = `${(60 / hr).toFixed(2)}s`;
    const hint = $('sk-hint');
    if (flashT > 0) hint.innerHTML = esc(flash);
    else if (!started) hint.textContent = 'Attends le départ…';
    else if (me.red) hint.innerHTML = '<b class="neg">Dans le rouge</b> : ralentis le rythme pour récupérer';
    else if (sec === 'descente') hint.textContent = tuck ? 'Garde les deux pouces jusqu\'en bas' : 'Appuie sur les deux en même temps';
    else if (me.steps < 6) hint.innerHTML = 'Tape quand le cercle <b>touche le skieur</b>';
    else hint.innerHTML = `Prochain pas : <b>${me.side === 'G' ? 'droite' : 'gauche'}</b>`;
    pads.forEach(p => {
      const side = p.dataset.side;
      p.classList.toggle('held', tuck || (sec === 'descente' && held[side]));
      const isNext = started && !tuck && sec !== 'descente' && side !== me.side;
      p.classList.toggle('next', isNext); p.classList.toggle('beat', isNext && inWin);
      p.querySelector('.l').textContent = tuck ? 'maintenu' : side === 'G' ? 'Gauche' : 'Droite';
    });
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (started && !over) {
      me.advance(dt); gi = Math.round(me.t * 60); flashT -= dt;
      me.maxKmh = Math.max(me.maxKmh || 0, me.v * 3.6);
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
        over = true; draw();
        haptic(me.t <= target ? 'success' : 'error');
        if (me.t <= target) celebrate('snow', { duration: 3000 });
        setTimeout(() => onEnd(me, ghost, target), 700);
        return;
      }
    }
    draw();
    if (!over) raf = requestAnimationFrame(frame);
  }
  // Compte à rebours 3, 2, 1, partez
  const count = $('sk-count');
  [3, 2, 1].forEach((n, i) => setTimeout(() => { if (!over) { count.textContent = n; haptic(); } }, i * 700));
  setTimeout(() => { if (over) return; count.textContent = 'Partez !'; started = true; t0 = performance.now(); startS = t0 / 1000; haptic('success'); setTimeout(() => count.remove(), 600); }, 2100);
  last = performance.now(); raf = requestAnimationFrame(frame);
  return () => { over = true; cancelAnimationFrame(raf); removeEventListener('keydown', keys); removeEventListener('keyup', keys); };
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
