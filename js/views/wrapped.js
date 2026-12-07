// « Ta saison en résumé » : récap de fin de saison façon Spotify Wrapped, en écrans plein écran colorés.
// Ouvert une fois automatiquement quand la saison est terminée (dernière course validée), puis depuis la
// bannière de l'accueil. L'administrateur peut le prévisualiser à tout moment (Administration › Ligue).
import { esc, fmtM, fmtPts, round1 } from '../core/utils.js';
import { BADGES } from '../core/league-extras.js';
import { avatar, userAvatar, raceTitle, picto, flag } from '../ui.js';
import { celebrate, haptic } from '../core/fx.js';

const SEEN = 'lpg-wrapped-seen';
const seenKey = L => `${SEEN}-${L.ds}-${L.settings.season}`;
export const wrappedSeen = L => { try { return localStorage.getItem(seenKey(L)) === '1'; } catch { return true; } };
const markSeen = L => { try { localStorage.setItem(seenKey(L), '1'); } catch { /* stockage indisponible */ } };
export const wrappedReady = L => !!(L.me && L.seasonOver && L.validatedRaces.length);

const ord = n => (n === 1 ? '1er' : `${n}e`);
const fmtChrono = ms => `${(ms / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

// Chiffres de la saison du joueur
export function wrappedStats(L) {
  const me = L.me, n = L.participants.length;
  const favId = Object.entries(me.athletePts || {}).sort((a, b) => b[1] - a[1])[0];
  const fav = favId ? { a: L.athletes[favId[0]] ? { id: favId[0], ...L.athletes[favId[0]] } : null, pts: favId[1] } : null;
  const best = (me.raceScores || []).slice().sort((a, b) => b.fantasy - a.fantasy)[0];
  const bestRace = best && best.fantasy > 0 ? { race: L.raceList.find(r => r.id === best.raceId), pts: best.fantasy } : null;
  const bestPred = (me.raceScores || []).slice().sort((a, b) => b.predMoney - a.predMoney)[0];
  const trades = (me.history || []).filter(x => x.type === 'buy' || x.type === 'sell').length;
  const badges = BADGES.filter(b => me.badges?.[b.id]);
  // Mon profil de joueur : le trait le plus marqué de la saison
  const races = Math.max(1, L.validatedRaces.length);
  const traits = [
    { k: 'sniper', score: (me.minigameWins || 0) / 20, title: 'Le Sniper', emoji: '🎯', text: 'Tu as la gâchette la plus sûre du pas de tir.' },
    { k: 'devin', score: (me.predHits || 0) / (races * 2.2), title: 'Le Devin', emoji: '🔮', text: 'Tes pronostics ont souvent vu juste avant tout le monde.' },
    { k: 'trader', score: trades / 30, title: 'Le Trader', emoji: '📈', text: 'Toujours au mercato, à flairer la bonne affaire.' },
    { k: 'fidele', score: trades <= 6 ? 0.8 : 0, title: 'Le Fidèle', emoji: '🤝', text: 'Une équipe, une saison : tu as cru en tes biathlètes.' },
    { k: 'leader', score: me.rank_general === 1 ? 2 : 0, title: 'Le Patron', emoji: '👑', text: 'Personne n\'a fait mieux que toi cette saison.' },
  ].sort((a, b) => b.score - a.score);
  const persona = traits[0].score > 0.35 ? traits[0] : { title: 'Le Régulier', emoji: '⛷️', text: 'Présent à chaque étape, sans jamais lâcher.' };
  return { me, n, fav, bestRace, bestPred: bestPred && bestPred.predMoney > 0 ? { race: L.raceList.find(r => r.id === bestPred.raceId), m: bestPred.predMoney } : null, trades, badges, persona };
}

/* ------------------------------------------------------------ Habillage biathlon */
// Les chiffres roulent comme un compteur mécanique ; la progression se lit sur des cibles qui passent au blanc.
const DUR = 6500; // durée d'un écran avant de passer au suivant (le dernier reste affiché)
const odo = (txt, cls = '') => `<b class="odo ${cls}" aria-label="${esc(txt)}">${[...String(txt)].map((ch, k) => /\d/.test(ch)
  ? `<span class="od" aria-hidden="true"><span class="od-s" style="--v:${ch};--k:${k}">${'01234567890123456789'.split('').map(d => `<i>${d}</i>`).join('')}</span></span>`
  : `<span class="od-c" aria-hidden="true">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('')}</b>`;
const num = (v, dec = 1) => odo(fmtPts(dec ? round1(v) : Math.round(v)));
const targets = (n, cls = '') => `<div class="wr-tg ${cls}">${Array.from({ length: 5 }, (_, x) => `<i class="${x < n ? 'hit' : 'miss'}" style="--k:${x}"></i>`).join('')}</div>`;
const tile = (big, label) => `<div class="wr-tile">${big}<small>${label}</small></div>`;
const MTN = ['M0 120 L90 60 L150 92 L240 30 L330 88 L420 46 L520 100 L610 40 L700 84 L800 36 L900 96 L1000 50 L1100 90 L1200 44 L1300 100 L1400 60 L1400 200 L0 200Z',
  'M0 140 L120 94 L210 128 L320 80 L430 132 L560 86 L660 124 L780 78 L900 130 L1020 90 L1140 128 L1260 84 L1400 126 L1400 200 L0 200Z',
  'M0 168 Q200 128 400 160 T800 154 T1200 160 T1400 150 L1400 200 L0 200Z'];

function slides(L) {
  const S = wrappedStats(L), me = S.me, season = String(L.settings.season).replace('-', '/');
  const out = [], first = me.rank_general === 1;
  out.push({ k: 'intro', glow: '#2289d1', html: `
    ${targets(5, 'xl shoot')}
    <p class="wr-k">Saison ${esc(season)}</p>
    <h1 class="wr-h">Ta saison<br>en résumé</h1>
    <div class="wr-me">${userAvatar(me, 34)}<span>${esc(me.name)}, voici ton hiver.</span></div>`, shots: 5 });
  out.push({ k: 'rank', glow: first ? '#f2b705' : '#2289d1', html: `
    <p class="wr-k">Classement final</p>
    <div class="wr-bib${first ? ' yellow' : ''}"><span class="bib-top">Le Petit Globe</span><b>${me.rank_general}<sup>${me.rank_general === 1 ? 'er' : 'e'}</sup></b><span class="bib-name">${esc(me.name)}</span></div>
    <p class="wr-l">${first ? 'Dossard jaune : le Petit Globe est pour toi !' : `sur ${S.n} joueurs`}</p>
    <div class="wr-row">${tile(num(me.general), 'points au général')}${tile(num(me.fantasy), 'points Fantasy')}</div>`, confetti: first });
  if (S.fav?.a) out.push({ k: 'fav', glow: '#0f9470', html: `
    <p class="wr-k">Ton biathlète fétiche</p>
    <div class="wr-portrait">${avatar(S.fav.a, 132)}</div>
    <div class="wr-lower"><span class="lt-bar"></span><span class="lt-flag">${flag(S.fav.a.nation)}</span><b>${esc(S.fav.a.name)}</b></div>
    ${num(S.fav.pts)}<p class="wr-l">points rapportés à ton équipe</p>` });
  if (S.bestRace?.race) out.push({ k: 'race', glow: '#d7263d', html: `
    <p class="wr-k">Ta plus grosse course</p>
    <div class="wr-board"><div class="bd-lamps"><i></i><i></i><i></i><i></i><i></i></div>
      <p class="bd-t">${esc(raceTitle(S.bestRace.race))}</p><p class="bd-s">${esc(S.bestRace.race.stage?.location || '')}</p>
      ${odo(fmtPts(S.bestRace.pts), 'led')}<p class="bd-s">points en une course</p></div>` });
  out.push({ k: 'pred', glow: '#f2b705', html: `
    <p class="wr-k">Tes pronostics</p>
    <div class="wr-podium"><span class="p2"><i>2</i></span><span class="p1"><i>1</i></span><span class="p3"><i>3</i></span></div>
    ${num(me.predHits, 0)}<p class="wr-l">pronostics justes sur ${me.predCount} course${me.predCount > 1 ? 's' : ''}</p>
    <div class="wr-row">${tile(`<b class="wr-mid">${fmtM(me.predMoney, true)}</b>`, 'gagnés')}${S.bestPred?.race ? tile(`<b class="wr-mid">${fmtM(S.bestPred.m, true)}</b>`, `meilleur coup · ${esc(raceTitle(S.bestPred.race))}`) : ''}</div>` });
  out.push({ k: 'tir', glow: '#2289d1', html: `
    <p class="wr-k">Au pas de tir</p>
    ${targets(5, 'xl shoot')}
    ${num(me.minigameWins || 0, 0)}<p class="wr-l">fois 5 sur 5 au tir du jour</p>
    <div class="wr-row">${me.minigameBest ? tile(`<b class="wr-mid">${fmtChrono(me.minigameBest)}</b>`, 'meilleur chrono') : ''}${tile(`<b class="wr-mid">${S.trades}</b>`, 'achats et ventes au mercato')}</div>`, shots: 5 });
  if (S.badges.length) out.push({ k: 'badges', glow: '#c99a2e', html: `
    <p class="wr-k">Ta vitrine</p>
    ${num(S.badges.length, 0)}<p class="wr-l">badge${S.badges.length > 1 ? 's' : ''} gagné${S.badges.length > 1 ? 's' : ''}</p>
    <div class="wr-badges">${S.badges.map((b, x) => `<span style="--k:${x}"><em>${picto(b.pk, { size: 34, chip: true })}</em><small>${esc(b.label)}</small></span>`).join('')}</div>` });
  out.push({ k: 'card', glow: '#8fd3ff', last: true, html: `
    <p class="wr-k">Ta carte de joueur</p>
    <div class="wr-card"><div class="cd-in">
      <div class="cd-top"><span>Le Petit Globe</span><span>${esc(season)}</span></div>
      <div class="cd-av">${userAvatar(me, 84)}<span class="cd-rk">${ord(me.rank_general)}</span></div>
      <b class="cd-name">${esc(me.name)}</b>
      <span class="cd-persona">${S.persona.emoji} ${esc(S.persona.title)}</span>
      <p class="cd-txt">${esc(S.persona.text)}</p>
      <div class="cd-stats"><span><b>${fmtPts(me.general)}</b>pts</span><span><b>${me.predHits}</b>pronos</span><span><b>${me.minigameWins || 0}</b>× 5/5</span></div>
      ${targets(5, 'sm')}
      <i class="cd-shine"></i></div></div>
    <button class="btn wr-share" data-action="wr-share">Partager ma carte</button>`,
    share: `Ma saison sur Le Petit Globe : ${ord(me.rank_general)} sur ${S.n}, ${fmtPts(me.general)} points, ${me.predHits} pronos justes, ${me.minigameWins || 0} fois 5/5 au tir. Profil : ${S.persona.title} ${S.persona.emoji}`, S });
  return out;
}

// Image de la carte (1080 × 1350) pour la partager dans WhatsApp ou Instagram
async function cardImage(L, S) {
  const me = S.me, W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#14304a'); bg.addColorStop(1, '#08131f');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 380, 40, W / 2, 380, 620); glow.addColorStop(0, 'rgba(143,211,255,.35)'); glow.addColorStop(1, 'rgba(143,211,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.07)';
  g.beginPath(); g.moveTo(0, H); MTN[0].match(/L\d+ \d+/g).forEach(p => { const [x, y] = p.slice(1).split(' ').map(Number); g.lineTo(x * W / 1400, H - 300 + y * 1.5); }); g.lineTo(W, H); g.fill();
  await document.fonts?.ready;
  const font = (w, s) => `${w} ${s}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
  g.textAlign = 'center'; g.fillStyle = '#fff';
  g.font = font(600, 44); g.globalAlpha = .8; g.fillText(`LE PETIT GLOBE · SAISON ${String(L.settings.season).replace('-', '/')}`, W / 2, 130); g.globalAlpha = 1;
  for (let x = 0; x < 5; x++) { g.beginPath(); g.arc(W / 2 + (x - 2) * 110, 260, 38, 0, 6.29); g.fillStyle = '#fff'; g.fill(); }
  g.font = font(700, 260); g.fillStyle = me.rank_general === 1 ? '#f2b705' : '#fff'; g.fillText(ord(me.rank_general), W / 2, 590);
  g.font = font(600, 54); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(`SUR ${S.n} JOUEURS`, W / 2, 660);
  g.font = font(700, 96); g.fillStyle = '#fff'; g.fillText(me.name.toUpperCase(), W / 2, 800);
  g.font = font(600, 60); g.fillStyle = '#8fd3ff'; g.fillText(`${S.persona.title.toUpperCase()}`, W / 2, 880);
  const st = [[fmtPts(me.general), 'POINTS'], [String(me.predHits), 'PRONOS JUSTES'], [String(me.minigameWins || 0), 'FOIS 5/5']];
  st.forEach(([v, l], x) => {
    const cx = W / 2 + (x - 1) * 320;
    g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.roundRect(cx - 140, 960, 280, 200, 32); g.fill();
    g.fillStyle = '#fff'; g.font = font(700, 88); g.fillText(v, cx, 1070);
    g.font = font(600, 34); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(l, cx, 1120);
  });
  return new Promise(res => c.toBlob(res, 'image/png'));
}

// Neige d'ambiance, légère, tant que le récap est ouvert
function ambientSnow(cv, alive) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), g = cv.getContext('2d');
  const W = cv.width = cv.clientWidth * dpr, H = cv.height = cv.clientHeight * dpr;
  const f = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: (0.6 + Math.random() * 2.2) * dpr, v: (0.25 + Math.random() * 0.9) * dpr, p: Math.random() * 6.28 }));
  const frame = t => {
    if (!alive()) return;
    g.clearRect(0, 0, W, H);
    for (const s of f) {
      s.y += s.v; s.x += Math.sin(t / 1400 + s.p) * 0.35 * dpr;
      if (s.y > H) { s.y = -4; s.x = Math.random() * W; }
      g.globalAlpha = 0.35 + s.r / (3 * dpr) * 0.5; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.29); g.fillStyle = '#fff'; g.fill();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function openWrapped(c) {
  const L = c.L;
  if (!L.me) return;
  const P = slides(L);
  let i = 0, root = null, open = true, held = false, holdT = null, shotT = [];
  const go = j => {
    if (j < 0) j = 0;
    if (j >= P.length) { c.closeModal(); return; }
    i = j;
    shotT.forEach(clearTimeout); shotT = [];
    root.style.setProperty('--i', i);
    root.style.setProperty('--glow', P[i].glow);
    root.querySelectorAll('.wr-slide').forEach((el, x) => { el.classList.toggle('on', x === i); el.classList.toggle('past', x < i); });
    root.querySelectorAll('.wr-bars i').forEach((el, x) => {
      el.classList.toggle('done', x < i);
      el.classList.remove('on'); if (x === i && !P[x].last) { void el.offsetWidth; el.classList.add('on'); }
    });
    haptic();
    // Un petit retour à chaque cible touchée
    if (P[i].shots) for (let s = 0; s < P[i].shots; s++) shotT.push(setTimeout(() => haptic(), 520 + s * 300));
    if (P[i].confetti || P[i].last) shotT.push(setTimeout(() => celebrate('confetti'), P[i].last ? 900 : 1300));
  };
  markSeen(L);
  const card = P[P.length - 1];
  c.openModal(`<div class="wr" style="--n:${P.length};--dur:${DUR}ms">
      <div class="wr-glow"></div>
      <canvas class="wr-snow" aria-hidden="true"></canvas>
      <div class="wr-mtn" aria-hidden="true">${MTN.map((d, x) => `<svg class="m${x}" viewBox="0 0 1400 200" preserveAspectRatio="none"><path d="${d}"/></svg>`).join('')}</div>
      <div class="wr-bars">${P.map(() => '<i><span></span></i>').join('')}</div>
      ${P.map(p => `<section class="wr-slide s-${p.k}">${p.html}</section>`).join('')}
      <button class="wr-tap prev" data-action="wr-prev" aria-label="Précédent"></button><button class="wr-tap next" data-action="wr-next" aria-label="Suivant"></button>
    </div>`, {
    actions: {
      'wr-next': () => { if (!held) go(i + 1); }, 'wr-prev': () => { if (!held) go(i - 1); },
      'wr-share': async () => {
        const text = card.share;
        try {
          const blob = await cardImage(L, card.S).catch(() => null);
          const file = blob && new File([blob], 'le-petit-globe-saison.png', { type: 'image/png' });
          if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
          else if (navigator.share) await navigator.share({ text });
          else { await navigator.clipboard.writeText(text); c.toast('Résumé copié : colle-le dans WhatsApp.'); }
        } catch { /* partage annulé */ }
      },
    },
    onClose: () => { open = false; shotT.forEach(clearTimeout); },
    mount: wrap => {
      root = wrap.querySelector('.wr');
      wrap.querySelector('.modal').classList.add('wrapped');
      // La cible en cours se remplit ; quand elle est pleine, on passe à l'écran suivant
      root.querySelector('.wr-bars').addEventListener('animationend', e => { if (e.target.parentElement?.classList.contains('on')) go(i + 1); });
      // Appui long : pause (comme une story), le relâcher reprend sans changer d'écran
      root.addEventListener('pointerdown', e => {
        if (!e.target.closest('.wr-tap')) return;
        held = false;
        holdT = setTimeout(() => { held = true; root.classList.add('paused'); }, 220);
      });
      const release = () => { clearTimeout(holdT); root.classList.remove('paused'); setTimeout(() => { held = false; }, 0); };
      root.addEventListener('pointerup', release); root.addEventListener('pointercancel', release);
      // La carte de joueur suit le doigt
      const cd = root.querySelector('.wr-card');
      cd?.addEventListener('pointermove', e => {
        const r = cd.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        cd.style.setProperty('--rx', `${(-y * 14).toFixed(1)}deg`); cd.style.setProperty('--ry', `${(x * 16).toFixed(1)}deg`); cd.classList.add('tilt');
      });
      cd?.addEventListener('pointerleave', () => { cd.classList.remove('tilt'); cd.style.removeProperty('--rx'); cd.style.removeProperty('--ry'); });
      ambientSnow(root.querySelector('.wr-snow'), () => open && root.isConnected);
      go(0);
    },
  }, { full: true });
}
