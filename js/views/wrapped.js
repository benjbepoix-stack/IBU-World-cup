// « Ta saison en résumé » : récap de fin de saison façon Spotify Wrapped, en écrans plein écran colorés.
// Ouvert une fois automatiquement quand la saison est terminée (dernière course validée), puis depuis la
// bannière de l'accueil. L'administrateur peut le prévisualiser à tout moment (Administration › Ligue).
import { esc, fmtM, fmtPts, round1 } from '../core/utils.js';
import { BADGES } from '../core/league-extras.js';
import { avatar, userAvatar, raceTitle, picto, flag } from '../ui.js';
import { celebrate, haptic, countUp } from '../core/fx.js';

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

function slides(L) {
  const S = wrappedStats(L), me = S.me, k = Date.now().toString(36);
  const big = (v, dec = 1, suf = '') => `<b class="wr-big" data-count="wr-${k}-${Math.random().toString(36).slice(2, 7)}" data-from="0" data-to="${round1(v)}" data-dec="${dec}"${suf ? ` data-suffix="${suf}"` : ''}>${fmtPts(v)}${suf}</b>`;
  const out = [];
  out.push({ cls: 'g1', html: `<p class="wr-k">Le Petit Globe · saison ${esc(String(L.settings.season).replace('-', '/'))}</p>
    <h1>Ta saison<br>en résumé</h1><div class="wr-av">${userAvatar(me, 96)}</div><p class="wr-l">${esc(me.name)}, voici ce que tu as fait cet hiver.</p>` });
  out.push({ cls: 'g2', html: `<p class="wr-k">Au classement de la ligue</p><b class="wr-rank">${ord(me.rank_general)}</b><p class="wr-l">sur ${S.n} joueurs</p>
    <div class="wr-row"><div>${big(me.general)}<small>points au général</small></div><div>${big(me.fantasy)}<small>points Fantasy</small></div></div>` });
  if (S.fav?.a) out.push({ cls: 'g3', html: `<p class="wr-k">Ton biathlète fétiche</p><div class="wr-av">${avatar(S.fav.a, 104)}</div>
    <h2>${esc(S.fav.a.name)} ${flag(S.fav.a.nation)}</h2>${big(S.fav.pts)}<p class="wr-l">points rapportés à ton équipe</p>` });
  if (S.bestRace?.race) out.push({ cls: 'g4', html: `<p class="wr-k">Ta plus grosse course</p><h2>${esc(raceTitle(S.bestRace.race))}</h2>
    <p class="wr-l">${esc(S.bestRace.race.stage?.location || '')}</p>${big(S.bestRace.pts)}<p class="wr-l">points en une seule course</p>` });
  out.push({ cls: 'g5', html: `<p class="wr-k">Tes pronostics</p>${big(me.predHits, 0)}<p class="wr-l">pronostics justes sur ${me.predCount} course${me.predCount > 1 ? 's' : ''}</p>
    <div class="wr-row"><div><b class="wr-mid">${fmtM(me.predMoney, true)}</b><small>gagnés</small></div>${S.bestPred?.race ? `<div><b class="wr-mid">${fmtM(S.bestPred.m, true)}</b><small>meilleur coup · ${esc(raceTitle(S.bestPred.race))}</small></div>` : ''}</div>` });
  out.push({ cls: 'g6', html: `<p class="wr-k">Au tir du jour</p>${big(me.minigameWins || 0, 0)}<p class="wr-l">fois 5 sur 5</p>
    ${me.minigameBest ? `<div class="wr-row"><div><b class="wr-mid">${fmtChrono(me.minigameBest)}</b><small>ton meilleur chrono</small></div></div>` : ''}
    <div class="wr-row"><div><b class="wr-mid">${S.trades}</b><small>achats et ventes au mercato</small></div></div>` });
  if (S.badges.length) out.push({ cls: 'g7', html: `<p class="wr-k">Tes badges</p>${big(S.badges.length, 0)}<p class="wr-l">badge${S.badges.length > 1 ? 's' : ''} gagné${S.badges.length > 1 ? 's' : ''}</p>
    <div class="wr-badges">${S.badges.map(b => `<span>${picto(b.pk, { size: 30, chip: true })}<small>${esc(b.label)}</small></span>`).join('')}</div>` });
  out.push({ cls: 'g8 final', html: `<p class="wr-k">Ton profil de joueur</p><div class="wr-emoji">${S.persona.emoji}</div><h1>${esc(S.persona.title)}</h1><p class="wr-l">${esc(S.persona.text)}</p>
    <button class="btn wr-share" data-action="wr-share">Partager mon résumé</button>`, share: `Ma saison sur Le Petit Globe : ${ord(me.rank_general)} sur ${S.n}, ${fmtPts(me.general)} points, ${me.predHits} pronos justes, ${me.minigameWins || 0} fois 5/5 au tir. Profil : ${S.persona.title} ${S.persona.emoji}` });
  return out;
}

export function openWrapped(c) {
  const L = c.L;
  if (!L.me) return;
  const P = slides(L);
  let i = 0, root = null;
  const go = j => {
    if (j < 0) j = 0;
    if (j >= P.length) { c.closeModal(); return; }
    i = j;
    root.querySelectorAll('.wr-slide').forEach((el, x) => el.classList.toggle('on', x === i));
    root.querySelectorAll('.wr-bars i').forEach((el, x) => { el.classList.toggle('done', x < i); el.classList.toggle('on', x === i); });
    const cur = root.querySelectorAll('.wr-slide')[i];
    cur.querySelectorAll('[data-counted]').forEach(el => delete el.dataset.counted);
    countUp(cur);
    haptic();
    if (i === P.length - 1) setTimeout(() => celebrate('confetti'), 350);
  };
  markSeen(L);
  c.openModal(`<div class="wr">
      <div class="wr-bars">${P.map((_, x) => `<i class="${x ? '' : 'on'}"></i>`).join('')}</div>
      ${P.map((p, x) => `<section class="wr-slide ${p.cls}${x ? '' : ' on'}">${p.html}</section>`).join('')}
      <button class="wr-tap prev" data-action="wr-prev" aria-label="Précédent"></button><button class="wr-tap next" data-action="wr-next" aria-label="Suivant"></button>
    </div>`, {
    actions: {
      'wr-next': () => go(i + 1), 'wr-prev': () => go(i - 1),
      'wr-share': async () => {
        const text = P[P.length - 1].share;
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); c.toast('Résumé copié : colle-le dans WhatsApp.'); } } catch { /* partage annulé */ }
      },
    },
    mount: wrap => { root = wrap.querySelector('.wr'); wrap.querySelector('.modal').classList.add('wrapped'); go(0); },
  }, { full: true });
}
