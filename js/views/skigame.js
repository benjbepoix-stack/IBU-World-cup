// Boucle du jour : mini-jeu de ski de fond. DÉMO réservée à l'administrateur :
// rien n'est enregistré en ligne et aucun point n'est gagné pour l'instant.
// Un seul bouton fait monter une jauge d'effort : il faut la garder entre deux barres rouges qui se resserrent
// en montée et s'écartent en descente. Un bouton Sprint donne deux accélérations par boucle.
import { esc } from '../core/utils.js';
import { haptic } from '../core/fx.js';

/* ------------------------------------------------------------ Parcours */
// Boucle de 300 m : plat, montée, plat, descente, plat (distance m, altitude m)
const PROFILE = [[0, 0], [30, .75], [54, 3], [108, 8.25], [132, 9], [174, 9.3], [192, 8.1], [240, 1.5], [264, .6], [300, 0]];
export const LEN = 300;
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
// Zone : centre et largeur. Étroite en montée, un peu plus large en descente ; le centre bouge sans cesse.
export const ZONES = { plat: [.56, .17], montee: [.64, .14], descente: [.50, .26] };
const TAP = .14;                                            // un appui fait monter la jauge de 14 %
const DECAY = { plat: .21, montee: .25, descente: .15 };     // la jauge redescend (par seconde), plus ou moins vite selon le terrain
const PUSH = { plat: 3.0, montee: 2.6, descente: 1.4 };    // poussée à effort idéal (m/s²)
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
// Le centre de la zone ondule (relances, bosses) et la jauge retombe plus ou moins vite : il faut s'adapter en permanence
const drift = t => .055 * Math.sin(t * 1.15) + .03 * Math.sin(t * 2.9 + 1);
const wobble = t => 1 + .35 * Math.sin(t * 1.9) + .2 * Math.sin(t * 4.3 + 2);

// Un skieur : état + appui() + sprint() + avance(dt)
export function makeSkier(snow) {
  const s = { pos: 0, v: 0, g: .3, hr: 110, lo: ZONES.plat[0] - ZONES.plat[1] / 2, hi: ZONES.plat[0] + ZONES.plat[1] / 2, red: false, t: 0,
    sprints: SPRINTS, sprintT: 0, zoneT: 0, outT: 0, bestZone: 0, inTime: 0, taps: 0, maxKmh: 0,
    splits: { montee: 0, plat: 0, descente: 0 } };
  s.tap = () => { s.g = Math.min(1.05, s.g + TAP); s.taps++; };
  s.sprint = () => { if (s.sprints > 0 && s.sprintT <= 0 && !s.red) { s.sprints--; s.sprintT = SPRINT_S; return true; } return false; };
  s.state = () => s.g < s.lo ? 'low' : s.g > s.hi ? 'high' : 'ok';
  s.advance = dt => {
    const sec = section(s.pos), [zc, zw] = zoneAt(s.pos), c = zc + drift(s.t);
    s.lo += (c - zw / 2 - s.lo) * Math.min(1, dt * 3); s.hi += (c + zw / 2 - s.hi) * Math.min(1, dt * 3);
    s.g = Math.max(0, s.g - DECAY[sec] * wobble(s.t) * dt);
    const st = s.state();
    const q = st === 'ok' ? 1 : st === 'low' ? Math.max(.4, 1 - (s.lo - s.g) / .18) : Math.max(.5, 1 - (s.g - s.hi) / .25);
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
export function ghostRun(snow, aim = .15, react = .1) {
  const g = makeSkier(snow), dt = 1 / 60, track = [];
  let next = 0;
  while (g.pos < LEN && g.t < 240) {
    const c = g.lo + (g.hi - g.lo) * aim;
    if (g.t >= next && g.g < c) { g.tap(); next = g.t + react; }
    if ((g.pos > 132 && g.sprints === 2) || (g.pos > 264 && g.sprints === 1)) g.sprint();
    g.advance(dt);
    track.push(g.pos);
  }
  return { time: g.t, track, splits: g.splits };
}

/* ------------------------------------------------------------ Dessins */
const fmt = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}'${r.toFixed(1).padStart(4, '0').replace('.', '"')}`; };
const fmtGap = s => `${s > 0 ? '+' : '−'}${Math.abs(s).toFixed(1).replace('.', ',')} s`;

function profileSvg(w, h, dark) {
  const px = d => 6 + d / LEN * (w - 12), py = a => h - 8 - a / 10 * (h - 22);
  let segs = '';
  for (let d = 0; d < LEN; d += 4) {
    const s = section(d + 2);
    const c = s === 'montee' ? (dark ? '#ff9a7a' : '#d7563d') : s === 'descente' ? (dark ? '#7cc4ff' : '#2289d1') : (dark ? 'rgba(255,255,255,.55)' : '#8696a5');
    segs += `<line x1="${px(d).toFixed(1)}" y1="${py(alt(d)).toFixed(1)}" x2="${px(d + 4).toFixed(1)}" y2="${py(alt(d + 4)).toFixed(1)}" stroke="${c}" stroke-width="${dark ? 3 : 4}" stroke-linecap="round"/>`;
  }
  const fill = `<path d="M${px(0)} ${h} ${Array.from({ length: 101 }, (_, i) => `L${px(i * LEN / 100).toFixed(1)} ${py(alt(i * LEN / 100)).toFixed(1)}`).join(' ')} L${px(LEN)} ${h}Z" fill="${dark ? 'rgba(255,255,255,.06)' : 'rgba(34,137,209,.07)'}"/>`;
  const dots = dark ? `<circle id="sk-gdot" r="5.5" fill="rgba(255,255,255,.3)" stroke="#fff" stroke-dasharray="2 2"/><circle id="sk-dot" r="6.5" fill="#f5c451" stroke="#0b1d2e" stroke-width="2"/>` : '';
  return { svg: `<svg class="sk-prof" viewBox="0 0 ${w} ${h}" aria-hidden="true">${fill}${segs}${dots}</svg>`, px, py };
}

// Skieur de profil, dessiné en volumes : skis le long de la pente, corps penché vers l'avant.
// k (−1…1) = jambe d'appui ; tuck = position de recherche de vitesse ; ghost = fantôme translucide.
const P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
function skierSvg(k, tuck, ghost, ang) {
  const C = ghost
    ? { suit: 'rgba(255,255,255,.55)', suit2: 'rgba(255,255,255,.4)', top: 'rgba(255,255,255,.6)', stripe: 'rgba(255,255,255,.3)', bib: 'rgba(255,255,255,.5)', skin: 'rgba(255,255,255,.7)', hat: 'rgba(255,255,255,.6)', ski: 'rgba(255,255,255,.6)', pole: 'rgba(255,255,255,.55)', rifle: 'rgba(255,255,255,.45)', boot: 'rgba(255,255,255,.6)', glass: 'rgba(255,255,255,.4)', num: 'transparent' }
    : { suit: '#123a55', suit2: '#0d2c42', top: '#d7263d', stripe: '#ffffff', bib: '#f5c451', skin: '#e9c3a0', hat: '#d7263d', ski: '#0b1d2e', pole: '#56697a', rifle: '#2b2f36', boot: '#0b1d2e', glass: '#0b1d2e', num: '#3d2a00' };
  const B = (tuck ? ang * .5 : ang + 8).toFixed(1);
  // Pose : hanche, épaule, tête, pieds, genoux, mains
  const pose = tuck
    ? { hip: [-6, -25], sh: [22, -33], head: [34, -36], feet: [[-2, 0], [6, 0]], knees: [[12, -13], [16, -12]], hands: [[30, -20], [28, -22]], lift: [0, 0] }
    : (() => {
      const hip = [0, -38], sh = [15, -65], head = [22, -77];
      const fa = [14 * k, 0], fb = [-14 * k, 0];
      const knee = f => [(hip[0] + f[0]) / 2 + (f[0] > 0 ? 9 : 4), (hip[1] + f[1]) / 2 + 1];
      const arm = s => [sh[0] + 16 + 10 * s, sh[1] + 16 - 4 * Math.abs(s)];
      return { hip, sh, head, feet: [fa, fb], knees: [knee(fa), knee(fb)], hands: [arm(k), arm(-k)], lift: [k < 0 ? -k * 4 : 0, k > 0 ? k * 4 : 0] };
    })();
  const { hip, sh, head, feet, knees, hands, lift } = pose;
  const ski = (f, l, far) => `<g opacity="${far ? .7 : 1}"><path d="M${P(f[0] - 30, -l)} L${P(f[0] + 30, -l)} Q${P(f[0] + 38, -l)} ${P(f[0] + 39, -l - 5)}" fill="none" stroke="${C.ski}" stroke-width="3.6" stroke-linecap="round"/>${ghost ? '' : `<path d="M${P(f[0] + 28, -l)} L${P(f[0] + 34, -l)}" stroke="#d7263d" stroke-width="3.6" stroke-linecap="round"/>`}</g>`;
  const leg = (i, far) => `<path d="M${P(hip[0], hip[1])} L${P(knees[i][0], knees[i][1])} L${P(feet[i][0], feet[i][1] - 3 - lift[i])}" fill="none" stroke="${far ? C.suit2 : C.suit}" stroke-width="${far ? 8 : 9}" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="${(feet[i][0] - 5).toFixed(1)}" y="${(feet[i][1] - 7 - lift[i]).toFixed(1)}" width="12" height="6" rx="2.5" fill="${C.boot}"/>`;
  const arm = (i, far) => {
    const h = hands[i], tip = tuck ? [h[0] - 52, h[1] + 4] : [h[0] - 26 - 10 * (i ? -k : k), 0];
    return `<line x1="${h[0].toFixed(1)}" y1="${h[1].toFixed(1)}" x2="${tip[0].toFixed(1)}" y2="${tip[1].toFixed(1)}" stroke="${C.pole}" stroke-width="2" opacity="${far ? .7 : 1}"/>
    <path d="M${P(sh[0] - 2, sh[1] + 3)} L${P((sh[0] + h[0]) / 2 + 2, (sh[1] + h[1]) / 2 + 4)} L${P(h[0], h[1])}" fill="none" stroke="${far ? C.suit2 : C.top}" stroke-width="${far ? 5.5 : 6.5}" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${h[0].toFixed(1)}" cy="${h[1].toFixed(1)}" r="3.2" fill="${C.boot}"/>`;
  };
  // Torse : forme pleine de la hanche à l'épaule, bande blanche et dossard
  const dx = sh[0] - hip[0], dy = sh[1] - hip[1], len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
  const tw = 7.5;
  const torso = `<path d="M${P(hip[0] + nx * tw, hip[1] + ny * tw)} L${P(sh[0] + nx * (tw + 1), sh[1] + ny * (tw + 1))} Q${P(sh[0] + dx / len * 6, sh[1] + dy / len * 6)} ${P(sh[0] - nx * (tw + 1), sh[1] - ny * (tw + 1))} L${P(hip[0] - nx * tw, hip[1] - ny * tw)} Z" fill="${C.top}"/>
    <path d="M${P(hip[0] + nx * 2, hip[1] + ny * 2)} L${P(sh[0] + nx * 2, sh[1] + ny * 2)}" stroke="${C.stripe}" stroke-width="2" opacity=".9"/>`;
  const ang2 = Math.atan2(dy, dx) * 180 / Math.PI + 90;
  const mid = [(hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2];
  const bib = `<g transform="translate(${P(mid[0] - nx * 1, mid[1] - ny * 1)}) rotate(${ang2.toFixed(1)})"><rect x="-6" y="-7" width="12" height="13" rx="2" fill="${C.bib}"/><text x="0" y="3.5" text-anchor="middle" font-size="8" font-weight="800" fill="${C.num}" font-family="Inter, sans-serif">7</text></g>`;
  // Carabine sur le dos (le long du torse, côté dos)
  const r0 = [hip[0] - nx * 9, hip[1] - ny * 9], r1 = [sh[0] - nx * 9 + dx / len * 8, sh[1] - ny * 9 + dy / len * 8];
  const rifle = `<path d="M${P(r0[0], r0[1])} L${P(r1[0], r1[1])}" stroke="${C.rifle}" stroke-width="4" stroke-linecap="round"/><path d="M${P(r0[0], r0[1])} l${P(-nx * 5, -ny * 5)}" stroke="${C.rifle}" stroke-width="6" stroke-linecap="round"/>`;
  const headSvg = `<circle cx="${head[0]}" cy="${head[1]}" r="7.5" fill="${C.skin}"/>
    <path d="M${P(head[0] - 7.8, head[1] - 1)} Q${P(head[0] - 7, head[1] - 10)} ${P(head[0] + 1, head[1] - 9.5)} Q${P(head[0] + 7.5, head[1] - 8)} ${P(head[0] + 7.6, head[1] - 2)} Z" fill="${C.hat}"/>
    <path d="M${P(head[0] - 7.8, head[1] - 2.2)} L${P(head[0] + 7.6, head[1] - 2.2)}" stroke="${ghost ? C.stripe : '#fff'}" stroke-width="1.8"/>
    <path d="M${P(head[0] + 1.5, head[1] + .5)} L${P(head[0] + 8, head[1] + .2)}" stroke="${C.glass}" stroke-width="3" stroke-linecap="round"/>`;
  return `${ski(feet[1], lift[1], true)}${ski(feet[0], lift[0], false)}
    <g transform="rotate(${B})">${arm(1, true)}${leg(1, true)}${rifle}${leg(0, false)}${torso}${bib}${headSvg}${arm(0, false)}</g>`;
}

const SW = 361, SH = 380, GY = 304;   // GY : hauteur de la piste sous le skieur
const WORLD = 20;                       // pixels par mètre au niveau de la piste (vitesse ressentie)

// Petit générateur pseudo-aléatoire stable : le décor est le même à chaque essai
function rng(seed) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

// Rangée de sapins avec neige sur les branches, dessinée deux fois pour boucler sans couture
function forestRow(seed, n, w, y, size, col, shade, snow) {
  const r = rng(seed); let out = '';
  for (let i = 0; i < n; i++) {
    const x = i * w / n + r() * (w / n) * .6, s = size * (.75 + r() * .5), h = s * 2.4;
    const tree = `<g transform="translate(${x.toFixed(1)} ${y + r() * 6})"><path d="M0 ${-h} L${s} ${-h * .3} L${s * .45} ${-h * .3} L${s * 1.2} 0 L${-s * 1.2} 0 L${-s * .45} ${-h * .3} L${-s} ${-h * .3}Z" fill="${col}"/>
      <path d="M0 ${-h} L${s} ${-h * .3} L${s * .45} ${-h * .3} L${s * 1.2} 0 L0 0Z" fill="${shade}"/>
      ${snow ? `<path d="M0 ${-h} L${s * .45} ${-h * .66} L${s * .1} ${-h * .62} L${-s * .2} ${-h * .68} L${-s * .45} ${-h * .66}Z M${-s * .95} ${-h * .3} L${-s * .3} ${-h * .36} L${s * .2} ${-h * .3}Z" fill="${snow}"/>` : ''}</g>`;
    out += tree;
  }
  return `<g>${out}</g><g transform="translate(${w} 0)">${out}</g>`;
}

// Panneaux et public du stade, au départ et à l'arrivée de la boucle (positions en mètres)
const BOARD_M = [-28, -22, -16, -10, -4, LEN - 30, LEN - 24, LEN - 18, LEN - 12, LEN - 6, LEN, LEN + 6];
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

const FW = 480;   // largeur d'un motif de décor qui boucle
function sceneSvg() {
  // Piquets de balisage, reliés par une corde, tous les 5 m : ils défilent à la vitesse de la piste
  const posts = [...Array(8)].map((_, i) => `<g class="sk-post" data-i="${i}"><path d="M0 -26 Q${WORLD * 2.5} -20 ${WORLD * 5} -26" fill="none" stroke="#d7263d" stroke-width="1.6"/><rect x="-2" y="-30" width="4" height="30" rx="1" fill="#0b1d2e"/><rect x="-2" y="-30" width="4" height="7" fill="#f5c451"/></g>`).join('');
  // Rainures et marques dans la neige (défilent à la vitesse de la piste)
  const marks = [...Array(14)].map((_, i) => `<rect class="sk-mark" data-i="${i}" y="${12 + (i % 3) * 9}" width="${14 + (i % 4) * 7}" height="2" rx="1" fill="#c3d5e4"/>`).join('');
  // Premier plan : bosses de neige floues qui passent très vite devant
  const front = [...Array(5)].map((_, i) => `<ellipse class="sk-front" data-i="${i}" cy="${SH - 6}" rx="${60 + (i % 3) * 22}" ry="${18 + (i % 2) * 8}" fill="#f4f8fb"/>`).join('');
  const lines = [...Array(12)].map((_, i) => `<line x1="${(i * 53) % SW}" y1="${150 + (i * 37) % 200}" x2="${(i * 53) % SW + 40 + (i % 3) * 20}" y2="${150 + (i * 37) % 200}" stroke="rgba(255,255,255,.75)" stroke-width="${1.5 + (i % 2)}" stroke-linecap="round"/>`).join('');
  return `<svg viewBox="0 0 ${SW} ${SH}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="sk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f80b8"/><stop offset=".55" stop-color="#9cc6e6"/><stop offset="1" stop-color="#e9f3fa"/></linearGradient>
    <radialGradient id="sk-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fffbe9"/><stop offset=".2" stop-color="#fff3c9" stop-opacity=".95"/><stop offset="1" stop-color="#fff3c9" stop-opacity="0"/></radialGradient>
    <linearGradient id="sk-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#eaf2f8"/><stop offset="1" stop-color="#cfdeea"/></linearGradient>
    <linearGradient id="sk-m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8cfe2"/><stop offset="1" stop-color="#9db9d0"/></linearGradient>
    <linearGradient id="sk-m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb0c9"/><stop offset="1" stop-color="#7697b2"/></linearGradient>
    <linearGradient id="sk-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f3fa" stop-opacity="0"/><stop offset="1" stop-color="#e9f3fa" stop-opacity=".85"/></linearGradient></defs>
    <rect width="${SW}" height="${SH}" fill="url(#sk-sky)"/>
    <circle cx="300" cy="92" r="80" fill="url(#sk-sun)"/>
    <g fill="#fff" opacity=".85"><path d="M30 126 q14 -16 34 -8 q10 -14 30 -4 q20 -2 22 12 z"/><path d="M200 74 q12 -14 30 -7 q12 -12 28 -2 q18 0 18 11 z" opacity=".8"/></g>
    <g id="sk-mtn1" data-k=".4">${[0, FW].map(o => `<g transform="translate(${o} 0)">
      <path d="M0 250 L40 205 L70 222 L130 158 L176 210 L220 178 L262 214 L320 170 L380 220 L430 186 L480 250Z" fill="url(#sk-m1)"/>
      <path d="M130 158 L176 210 L150 214 L140 190Z M320 170 L380 220 L350 222 L336 196Z M220 178 L262 214 L240 214Z" fill="#8eaac2" opacity=".6"/>
      <path d="M130 158 L116 173 L126 171 L132 178 L140 169 L147 175Z M320 170 L308 183 L318 181 L324 187 L331 179 L337 183Z M430 186 L420 196 L428 195 L433 200 L440 193Z M40 205 L33 213 L40 212 L45 216Z" fill="#fff"/></g>`).join('')}</g>
    <g id="sk-mtn2" data-k="1">${[0, FW].map(o => `<g transform="translate(${o} 0)"><path d="M0 262 L60 232 L120 250 L190 222 L250 246 L310 226 L380 252 L430 236 L480 262 L480 280 L0 280Z" fill="url(#sk-m2)"/></g>`).join('')}</g>
    <rect y="200" width="${SW}" height="80" fill="url(#sk-haze)"/>
    <g id="sk-f1" data-k="2.5">${forestRow(3, 22, FW, 268, 6, '#6e90aa', '#5f8199', '#e6eef5')}</g>
    <g id="sk-f2" data-k="5">${forestRow(7, 14, FW, 282, 10, '#2f5c78', '#264e68', '#f2f7fb')}</g>
    <g id="sk-f3" data-k="9">${forestRow(11, 9, FW, 296, 15, '#1b4560', '#153a52', '#ffffff')}</g>
    <g id="sk-ground">
      <rect x="-420" y="-2" width="840" height="230" fill="url(#sk-snow)"/>
      <g id="sk-boards">${boardsSvg()}</g>
      <g id="sk-posts">${posts}</g>
      <rect x="-420" y="-3" width="840" height="5" fill="#ffffff"/>
      <line x1="-420" y1="6" x2="420" y2="6" stroke="#b9cde0" stroke-width="2"/>
      <line x1="-420" y1="9.5" x2="420" y2="9.5" stroke="#dbe7f1" stroke-width="1.5"/>
      <g id="sk-marks">${marks}</g>
      <g id="sk-arch"><path d="M-46 0 V-92 Q0 -112 46 -92 V0" fill="none" stroke="#0b1d2e" stroke-width="6"/><rect x="-44" y="-104" width="88" height="20" rx="4" fill="#d7263d"/><text x="0" y="-89.5" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="Inter, sans-serif" letter-spacing="1.5">ARRIVÉE</text>
        <g fill="#0b1d2e">${[...Array(6)].map((_, i) => `<rect x="${-44 + i * 16}" y="-6" width="8" height="8"/><rect x="${-36 + i * 16}" y="2" width="8" height="8"/>`).join('')}</g></g>
      <ellipse id="sk-shadow" cx="4" cy="3" rx="38" ry="4.5" fill="rgba(11,29,46,.18)"/>
      <g id="sk-ghost"></g><g id="sk-me"></g>
    </g>
    <g id="sk-front">${front}</g>
    <g id="sk-lines" opacity="0">${lines}</g>
  </svg>`;
}

// Jauge d'effort : barre, deux traits rouges (zone idéale) et curseur
function gaugeHtml() {
  return `<div class="sk-gauge" id="sk-gauge"><div class="sk-gtrack"><span class="zone" id="sk-gzone"></span><span class="bar" id="sk-glo"></span><span class="bar" id="sk-ghi"></span><span class="fill" id="sk-gfill"></span><span class="cur" id="sk-gcur"></span></div><span class="sk-glabel" id="sk-glabel">Appuie pour partir</span></div>`;
}

/* ------------------------------------------------------------ Comment jouer */
const HOWTO_KEY = 'lpg-ski-howto-3';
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
  ['Les barres suivent la piste', 'En <b>montée</b>, les barres se resserrent et la jauge retombe plus vite. En <b>descente</b>, elles s\'écartent. Et elles <b>bougent sans arrêt</b> : suis-les !',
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
    <div class="row between" style="margin-top:12px"><b>Boucle de ${LEN} m</b>${best ? `<span class="badge">Ton meilleur : ${fmt(best)}</span>` : ''}</div>
    <div style="margin-top:8px">${svg}</div>
    <div class="sk-legend"><span><i style="background:#d7563d"></i> Montée</span><span><i style="background:#8696a5"></i> Plat</span><span><i style="background:#2289d1"></i> Descente</span></div>
    <ul class="sk-rules">
      <li><span class="sk-ic">▮</span><span><b>Garde la jauge entre les barres rouges.</b><br>Chaque appui la fait monter, elle redescend seule.</span></li>
      <li><span class="sk-ic">⛰</span><span><b>Les barres bougent.</b><br>Serrées en montée, plus larges en descente, jamais au même endroit.</span></li>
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
  const boards = [...box.querySelectorAll('.sk-board')], posts = [...box.querySelectorAll('.sk-post')], marks = [...box.querySelectorAll('.sk-mark')], fronts = [...box.querySelectorAll('.sk-front')];
  const layers = ['sk-mtn1', 'sk-mtn2', 'sk-f1', 'sk-f2', 'sk-f3'].map(id => ({ el: $(id), k: +$(id).dataset.k }));
  const wrap = (x, period, off) => ((x % period) + period) % period - off;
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
    // Vitesse ressentie : chaque plan défile à sa vitesse (montagnes lentes, piquets et premier plan très rapides)
    const kmh = me.v * 3.6, shake = kmh > 30 ? (Math.random() - .5) * Math.min(1.6, (kmh - 30) / 12) : 0;
    $('sk-ground').setAttribute('transform', `translate(${SW / 2} ${(GY + shake).toFixed(1)}) rotate(${(-ang).toFixed(2)})`);
    layers.forEach(l => l.el.setAttribute('transform', `translate(${(-((me.pos * l.k) % FW)).toFixed(1)} 0)`));
    posts.forEach(t => t.setAttribute('transform', `translate(${wrap(+t.dataset.i * 5 * WORLD - me.pos * WORLD, 8 * 5 * WORLD, 4 * 5 * WORLD).toFixed(1)} 0)`));
    marks.forEach(t => t.setAttribute('x', wrap(+t.dataset.i * 45 - me.pos * WORLD, 14 * 45, 7 * 45).toFixed(1)));
    fronts.forEach(t => t.setAttribute('cx', wrap(+t.dataset.i * 130 - me.pos * WORLD * 1.7, 650, 120).toFixed(1)));
    boards.forEach(t => { const x = (+t.dataset.m - me.pos) * WORLD; t.style.display = Math.abs(x) < 320 ? '' : 'none'; t.setAttribute('transform', `translate(${(x - BOARD_W / 2).toFixed(1)} 0)`); });
    // Foulée : le rythme des jambes suit la vitesse
    phase += dt * (1.2 + me.v * .55) * (me.sprintT > 0 ? 1.3 : 1);
    const k = tuck ? 0 : Math.sin(phase);
    $('sk-me').innerHTML = skierSvg(k, tuck, false, ang);
    const gi = Math.min(Math.round(me.t * 60), ghost.track.length - 1);
    const gpos = ghost.track[Math.max(0, gi)] ?? LEN, gdx = (gpos - me.pos) * WORLD, gsec = section(gpos);
    $('sk-ghost').innerHTML = Math.abs(gdx) < 230 ? `<g transform="translate(${gdx.toFixed(1)} 0)">${skierSvg(gsec === 'descente' ? 0 : Math.sin(phase + 1.3), gsec === 'descente', true, ang)}</g>` : '';
    const ax = (LEN - me.pos) * WORLD;
    $('sk-arch').setAttribute('transform', `translate(${ax.toFixed(1)} 0)`); $('sk-arch').style.display = ax < 300 ? '' : 'none';
    // Traits de vitesse : apparaissent dès 25 km/h, plus marqués en sprint
    const lines = $('sk-lines');
    lines.setAttribute('opacity', Math.max(me.sprintT > 0 ? .9 : 0, Math.min(1, (kmh - 25) / 20)).toFixed(2));
    lines.setAttribute('transform', `translate(${(-((me.t * 900) % 60)).toFixed(1)} 0)`);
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
