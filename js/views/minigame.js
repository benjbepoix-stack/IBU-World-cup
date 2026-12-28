// Tir du jour : mini-jeu de tir au biathlon (5 cibles, une tentative par jour, dès 5 h).
// Maintenir le bouton pour retenir sa respiration (la visée se stabilise), relâcher pour tirer.
// Retenir trop longtemps fait trembler. La fatigue augmente à chaque tir.
import { esc, fmtPts } from '../core/utils.js';
import { haptic } from '../core/fx.js';
import { raceTitle, picto } from '../ui.js';
import { TIR_SPECIAL_SCALE, TIR_SPECIAL_COEF } from '../core/defaults.js';

const W = 320, H = 150, R = 18, HIT = 17.5;          // cible noire de 18 px : la croix dedans = touché
const CX = i => 40 + i * 60, CY = 75;
const BREATH = 1.5;                                        // durée d'apnée avant tremblement (s)

// Vent du jour : même vent pour tout le monde ce jour-là, tiré au hasard à partir de la date.
// Il règle la difficulté : calme (facile) à fort (très difficile).
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
export function windOfDay(day) {
  const rnd = seeded('vent-' + day);
  const r = rnd(), v = rnd();                                   // calme 20 %, modéré 40 %, fort 30 %, très fort 10 %
  const speed = r < .2 ? Math.floor(v * 3) : r < .6 ? 3 + Math.floor(v * 3) : r < .9 ? 6 + Math.floor(v * 3) : 9 + Math.floor(v * 4);
  const dir = rnd() < .5 ? -1 : 1;
  const level = Math.min(1, speed / 11);
  const label = speed <= 2 ? 'calme' : speed <= 5 ? 'modéré' : speed <= 8 ? 'fort' : 'très fort';
  return { speed, dir, level, label, text: `${dir < 0 ? '←' : '→'} ${speed} m/s · ${label}` };
}
// Conditions du tir pour une journée : vent du jour + cibles plus petites les jours de tir spécial
export const tirConditions = g => ({ ...windOfDay(g.day), scale: g.special ? TIR_SPECIAL_SCALE : 1, special: g.special || null });
// Bandeau « tir spécial » (story, réglage)
export const specialLine = g => g.special
  ? `<p class="tir-special">⭐ Tir spécial · ${esc(g.special)} : cibles plus petites, points ×${TIR_SPECIAL_COEF}</p>` : '';

function gameHtml(w, chrono = true) {
  const targets = [0, 1, 2, 3, 4].map(i => `<circle class="tg" data-i="${i}" cx="${CX(i)}" cy="${CY}" r="${R * (w.scale || 1)}"/>`).join('');
  return `<div class="tir">
    <div class="tir-head"><span class="tir-wind" id="tir-wind">${w.special ? '⭐ ' : ''}Vent ${esc(w.text)}</span>${chrono ? '<span class="tir-chrono" id="tir-chrono">0,00 s</span>' : ''}<span class="tir-count" id="tir-count">0 / 5</span></div>
    <div class="tir-range">
      <svg viewBox="0 0 ${W} ${H}" class="tir-plate" aria-hidden="true">
        <rect x="6" y="${CY - 34}" width="${W - 12}" height="68" rx="34" class="plate"/>
        ${targets}
        <g id="tir-scope" class="scope"><circle r="27" class="ring"/><path d="M-36 0h-14M36 0h14M0 -36v-14M0 36v14" class="ticks"/><path d="M-8 0h16M0 -8v16" class="cross"/></g>
      </svg>
      <div class="tir-breath"><span id="tir-breath-bar"></span></div>
    </div>
    <p class="muted small howto tir-help" id="tir-help">Maintenez pour retenir votre respiration, relâchez quand la croix est dans la cible noire. Le vent pousse la visée : visez un peu contre le vent, et ne retenez pas trop longtemps !</p>
    <button class="btn primary block tir-btn" id="tir-btn" type="button">Maintenir pour viser</button>
  </div>`;
}

// Chrono : de la prise du pas de tir à la 5e balle
export const fmtChrono = ms => (ms / 1000).toFixed(2).replace('.', ',') + ' s';
export const recordLine = g => g.record
  ? `<p class="tir-record">🏆 Record de la saison : <b>${fmtChrono(g.record.ms)}</b> · ${esc(g.record.name)}${g.recordPts ? ` <span class="muted">(+${fmtPts(g.recordPts)} pts ${g.seasonOver ? 'attribués' : 'en fin de saison'})</span>` : ''}</p>`
  : `<p class="tir-record">🏆 Pas encore de record : le meilleur chrono sur un 5/5 de la saison gagne ${fmtPts(g.recordPts)} pts.</p>`;

// Lance le jeu dans l'élément donné ; appelle onEnd(hits) à la fin.
function runGame(root, onEnd, w) {
  const scope = root.querySelector('#tir-scope'), btn = root.querySelector('#tir-btn'), bar = root.querySelector('#tir-breath-bar');
  const count = root.querySelector('#tir-count'), help = root.querySelector('#tir-help'), chrono = root.querySelector('#tir-chrono');
  let shot = 0, hits = 0, holding = false, holdStart = 0, t0 = performance.now(), raf = 0, over = false;
  let x = CX(0), y = CY, dx = (Math.random() - .5) * 10, dy = (Math.random() - .5) * 10;
  const ph = Array.from({ length: 4 }, () => Math.random() * Math.PI * 2);
  // Vent : pousse la visée sous le vent (rafales variables à chaque balle) et ajoute des turbulences
  const gust = () => w.dir * w.level * 12 * (0.8 + Math.random() * 0.4);
  let wind = gust();
  const turb = 1 + w.level * 0.4;
  const amp = () => {
    const fatigue = (1 + shot * 0.18) * turb;
    if (!holding) return 26 * fatigue;
    const held = (performance.now() - holdStart) / 1000;
    if (held < 0.45) return (26 - held * 34) * fatigue;          // la respiration se bloque
    if (held < BREATH) return 10.5 * fatigue;                     // visée stable
    return Math.min(46, 10.5 + (held - BREATH) * 40) * fatigue;  // manque d'air : tremblement
  };
  function frame(now) {
    const t = (now - t0) / 1000, a = amp();
    // Balancement de la respiration (Lissajous) + dérive lente + battements du cœur
    dx += (Math.random() - .5) * 0.9; dy += (Math.random() - .5) * 0.9; dx *= 0.97; dy *= 0.97;
    const pulse = Math.sin(t * 7.5) > 0.92 ? 1.6 : 0;
    x = CX(shot) + wind * (0.7 + 0.3 * Math.sin(t * 0.9)) + a * (Math.sin(t * 1.7 + ph[0]) * 0.8 + Math.sin(t * 3.1 + ph[1]) * 0.35) + dx * a / 20;
    y = CY + a * (Math.sin(t * 1.3 + ph[2]) * 0.6 + Math.sin(t * 2.6 + ph[3]) * 0.3) + dy * a / 20 + pulse;
    if (chrono) chrono.textContent = fmtChrono(now - t0);
    scope.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    if (holding) { const held = (now - holdStart) / 1000; bar.style.transform = `scaleX(${Math.min(1, held / BREATH)})`; bar.classList.toggle('over', held > BREATH); }
    if (!over) raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const press = () => { if (over || holding) return; holding = true; holdStart = performance.now(); btn.textContent = 'Relâchez pour tirer'; btn.classList.add('holding'); };
  // Geste interrompu par le système (appel, centre de notifications, geste iOS) : on annule la visée sans tirer
  const abort = () => {
    if (over || !holding) return;
    holding = false; bar.style.transform = 'scaleX(0)'; bar.classList.remove('over'); btn.classList.remove('holding');
    btn.textContent = 'Maintenir pour viser';
  };
  const release = () => {
    if (over || !holding) return;
    lastRelease = performance.now();
    holding = false; bar.style.transform = 'scaleX(0)'; bar.classList.remove('over'); btn.classList.remove('holding');
    const hit = Math.hypot(x - CX(shot), y - CY) <= HIT * (w.scale || 1);
    const tg = root.querySelector(`.tg[data-i="${shot}"]`);
    tg.classList.add(hit ? 'hit' : 'miss');
    if (navigator.vibrate) navigator.vibrate(hit ? 15 : [30, 40, 30]);
    wind = gust();
    if (hit) hits++;
    shot++;
    count.textContent = `${hits} / ${shot}`;
    const ms = performance.now() - t0;
    if (!hit) { over = true; cancelAnimationFrame(raf); setTimeout(() => onEnd(hits, shot, ms), 650); return; } // une faute : c'est perdu
    if (shot === 5) { over = true; cancelAnimationFrame(raf); if (chrono) chrono.textContent = fmtChrono(ms); setTimeout(() => onEnd(hits, shot, ms), 650); return; }
    btn.textContent = 'Maintenir pour viser';
    help.textContent = `Cible ${shot + 1} sur 5.`;
  };
  let lastRelease = 0, touchId = null;
  // Doigt (iPhone, Android) : évènements tactiles bloqués dès le contact. Sans ça, iOS prend l'appui long
  // (1 à 2 s pour retenir son souffle) pour une loupe, une sélection ou un défilement, annule le geste
  // et le tir partait tout seul ou le bouton restait bloqué.
  btn.addEventListener('touchstart', e => {
    e.preventDefault();
    if (touchId !== null) return;
    touchId = e.changedTouches[0].identifier; press();
  }, { passive: false });
  const touchUp = cancel => e => {
    if (touchId === null || ![...e.changedTouches].some(t => t.identifier === touchId)) return;
    e.preventDefault(); touchId = null;
    cancel ? abort() : release();
  };
  btn.addEventListener('touchend', touchUp(false), { passive: false });
  btn.addEventListener('touchcancel', touchUp(true), { passive: false });
  btn.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  // Souris ou stylet : évènements pointeur, capturés pour que le relâchement compte même hors du bouton
  const mouse = e => e.pointerType !== 'touch';
  btn.addEventListener('pointerdown', e => { if (!mouse(e)) return; e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch {} press(); });
  btn.addEventListener('pointerup', e => { if (mouse(e)) { e.preventDefault(); release(); } });
  btn.addEventListener('pointercancel', e => { if (mouse(e)) abort(); });
  // Appli mise en arrière-plan pendant la visée : pas de tir fantôme
  const hidden = () => { if (document.hidden) { touchId = null; abort(); } };
  document.addEventListener('visibilitychange', hidden);
  // iPhone : le « clic » qui suit le relâchement tombe là où est le doigt, après le changement de mise en page ;
  // on l'ignore pour qu'il n'active pas un autre bouton passé sous le doigt.
  const swallow = e => { if (performance.now() - lastRelease < 600 && !btn.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  document.addEventListener('click', swallow, true);
  btn.addEventListener('contextmenu', e => e.preventDefault());
  return () => { over = true; cancelAnimationFrame(raf); document.removeEventListener('click', swallow, true); document.removeEventListener('visibilitychange', hidden); };
}

// Résumé du lundi : la semaine écoulée en trois lignes
export function weeklyCardHtml(L) {
  const w = L.weekly;
  if (!w) return '';
  const d = t => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' }).format(new Date(t));
  const row = (pk, title, body) => `<li>${picto(pk, { size: 26, chip: true })}<span class="grow"><small>${title}</small><b>${body}</b></span></li>`;
  const items = [
    w.player && row('crown', 'Joueur de la semaine', `${esc(w.player.name)} · ${fmtPts(w.player.pts)} pts${w.podium[1] ? ` <span class="muted">devant ${esc(w.podium[1].name)}</span>` : ''}`),
    w.pred && row('aim', 'Meilleur pronostic', `${esc(w.pred.name)} · +${String(w.pred.money).replace('.', ',')} M sur ${esc(raceTitle(w.pred.race))}`),
    w.tir && row('tir', 'Tir le plus rapide', `${esc(w.tir.name)} · 5/5 en ${fmtChrono(w.tir.ms)}`),
  ].filter(Boolean).join('');
  return `<div class="card weekly-card"><div class="row between"><b class="pk-title">${picto('flag', { size: 20 })} La semaine en bref</b><span class="badge">${d(w.from)} – ${d(w.to - 1)}</span></div>
    <ol class="weekly-list">${items}</ol>${w.races ? `<p class="muted small keep">${w.races} course${w.races > 1 ? 's' : ''} cette semaine.</p>` : ''}</div>`;
}

// Pronostic à rappeler dans la fenêtre : seulement celui de la prochaine course ; s'il est déjà validé, rien.
export const nextPred = L => L.pendingPred && L.pendingPred.id === L.nextRace?.id ? L.pendingPred : null;

// Entraînement réservé à l'administrateur : même tir, rien n'est enregistré.
export function practiceSheetHtml() {
  return `<h2>Tir d'essai</h2><div class="card tir-card practice"><div class="row between"><b>🧪 Mode test</b><span class="badge">0 pt</span></div>
    <p class="muted small">Réservé à l'administrateur, autant d'essais que vous voulez. Rien n'est enregistré et aucun point n'est gagné.</p>
    <button class="btn primary block" data-action="tir-practice-go">Prendre le pas de tir</button></div>`;
}

// Réglage du tir : entraînement ouvert à tous, 3 essais par jour (même journée que le tir du jour, dès 5 h).
// Même vent que le tir du jour pour régler sa visée. Rien n'est enregistré en ligne, aucun point.
// Le compteur est gardé sur l'appareil (aucun enjeu : ces essais ne comptent pas).
export const REGLAGE_MAX = 3;
const reglageMem = {};
const reglageKey = L => `mpb-reglage-${L.me?.uid || 'x'}-${L.minigame.day}`;
function reglageUsed(L) {
  const k = reglageKey(L);
  try { const v = Number(localStorage.getItem(k)); if (v) reglageMem[k] = Math.max(reglageMem[k] || 0, v); } catch {}
  return reglageMem[k] || 0;
}
function reglageUse(L) {
  const k = reglageKey(L), n = reglageUsed(L) + 1;
  reglageMem[k] = n;
  try { localStorage.setItem(k, String(n)); } catch {}
  return n;
}
export const reglageLeft = L => Math.max(0, REGLAGE_MAX - reglageUsed(L));
export function reglageSheetHtml(L) {
  const left = reglageLeft(L);
  return `<h2>Réglage du tir</h2><div class="card tir-card practice"><div class="row between"><b class="pk-title">${picto('tir', { size: 22 })} Entraînement</b><span class="badge">0 pt</span></div>
    <p class="tir-forecast">🌬️ Vent du jour : <b>${esc(windOfDay(L.minigame.day).text)}</b></p>${specialLine(L.minigame)}
    <p class="muted small keep">${REGLAGE_MAX} essais par jour pour régler votre visée, avec le vent du jour. Ils ne rapportent aucun point et ne comptent pas pour le tir du jour.</p>
    ${reglageBtn(left)}</div>`;
}
const reglageBtn = (left, again = false) => left
  ? `<button class="btn primary block mt" data-action="tir-reglage-go">${again ? 'Nouvel essai' : 'Prendre le pas de tir'} · ${left} restant${left > 1 ? 's' : ''}</button>`
  : `<p class="muted small keep mt">Plus d'essai de réglage aujourd'hui. Prochains essais demain à partir de 5 h.</p>`;

// Fin du tir : photo + message (québécois si 5/5), choisis par Benjamin
const MSG_WIN = [
  'Tabarnouche, t\'es en feu ! T\'as pogné les cinq cibles.',
];
const MSG_LOSE = [
  'Un tir raté, pas la saison. On y retourne demain !',
];
const pick = a => a[Math.floor(Math.random() * a.length)];
export function tirEndHtml(win, hits, title, sub, extra = '', ms = null) {
  return `<div class="tir-end ${win ? 'win' : ''}">
    <img class="tir-photo" src="assets/photos/${win ? 'tir-gagne' : 'tir-rate'}.webp" alt="">
    <p class="tir-quote">« ${esc(pick(win ? MSG_WIN : MSG_LOSE))} »</p>
    <div class="tir-big">${hits}/5</div>
    ${win && ms ? `<div class="tir-time">⏱ ${fmtChrono(ms)}</div>` : ''}
    <b>${title}</b>
    <p class="muted small">${sub}</p>${extra}</div>`;
}

export function dailyHandlers(c) {
  let stop = null;
  return {
    actions: {
      'tir-reglage': () => { stop?.(); c.closeModal(); c.openModal(reglageSheetHtml(c.L), dailyHandlers(c), { full: true }); },
      'tir-reglage-go': el => {
        const L = c.L;
        if (!L.me || !reglageLeft(L)) return;
        reglageUse(L);
        const card = el.closest('.tir-card') || el.parentElement;
        const w = tirConditions(L.minigame);                // mêmes conditions que le tir du jour (cibles réduites les jours spéciaux)
        card.innerHTML = gameHtml(w, false);                 // réglage : pas de chrono, le temps ne compte pas
        stop = runGame(card, (hits, shots) => {
          const win = hits === 5;
          card.innerHTML = tirEndHtml(win, hits, win ? 'Cibles blanchies !' : `Raté sur la cible ${shots}.`, `Réglage sans points ni chrono · vent ${esc(w.text)}.`,
            reglageBtn(reglageLeft(L), true));
        }, w);
      },
      'tir-practice-go': el => {
        if (!c.state.isAdmin) return;
        const card = el.closest('.tir-card') || el.parentElement;
        const w = windOfDay('essai-' + Math.random());   // vent au hasard à chaque essai
        card.innerHTML = gameHtml(w);
        stop = runGame(card, (hits, shots, ms) => {
          const win = hits === 5;
          card.innerHTML = tirEndHtml(win, hits, win ? 'Cibles blanchies !' : `Raté sur la cible ${shots}.`, `Essai sans points · vent ${esc(w.text)}.`,
            '<button class="btn primary block mt" data-action="tir-practice-go">Recommencer</button>', ms);
        }, w);
      },
      'daily-go': el => { stop?.(); c.closeModal(); location.hash = el.dataset.href; },
      'tir-start': el => {
        const card = el.closest('.tir-card') || el.parentElement;
        if (card.dataset.started) return;                    // double appui : un seul départ
        let start;
        try { start = c.store.startMinigame(); } catch (e) { c.toast(e.message, 'error'); return; }
        card.dataset.started = '1';
        card.closest('.modal')?.querySelector('.tir-test-btn')?.remove();   // tir du jour choisi : plus de réglage dans cette fenêtre
        // Pas de tir affiché tout de suite, sans attendre la réponse du serveur
        const w = tirConditions({ ...c.store.league().minigame, day: start.day });   // journée du tir qui vient de démarrer (la fenêtre a pu être ouverte avant 5 h)
        card.innerHTML = gameHtml(w);
        // Départ refusé par le serveur (déjà tiré sur un autre appareil…) : on arrête le tir
        start.saved.catch(e => {
          if (!card.isConnected || card.querySelector('.tir-end')) return;
          stop?.(); stop = null;
          card.innerHTML = `<p class="muted small keep">Le tir n'a pas pu démarrer : ${esc(e.message || 'connexion impossible')}.</p>`;
          c.toast(e.message || 'Le tir n\'a pas pu démarrer.', 'error');
          card.dispatchEvent(new CustomEvent('tir-end', { bubbles: true }));
        });
        stop = runGame(card, async (hits, shots, ms) => {
          const prev = c.L.minigame.record;
          try { if (!c.store.league().minigame.mine) await start.saved; await c.store.finishMinigame(hits, ms); } catch (e) { c.toast(e.message, 'error'); }
          const win = hits === 5;
          const newRecord = win && (!prev || ms < prev.ms);
          const g = c.store.league().minigame, pts = g.ptsFor(hits), gain = `+${fmtPts(pts)} point${pts > 1 ? 's' : ''}`;
          card.innerHTML = tirEndHtml(win, hits, win ? `Cibles blanchies ! ${gain}` : `Raté sur la cible ${shots}.${pts ? ` ${gain}` : ''}`,
            win ? 'Bravo, ces points s\'ajoutent à votre total Fantasy.' : pts ? 'Chaque cible touchée compte dans votre total Fantasy. Nouvelle tentative demain à partir de 5 h.' : 'Pas de points aujourd\'hui. Nouvelle tentative demain à partir de 5 h.',
            (newRecord ? '<p class="tir-newrec">Nouveau record de la saison !</p>' : '') + recordLine(g), win ? ms : null);
          haptic(win ? 'success' : 'error');
          card.dispatchEvent(new CustomEvent('tir-end', { bubbles: true }));   // la story débloque sa navigation
        }, w);
      },
    },
    // Fenêtre fermée de n'importe quelle façon (croix, fond, changement de page) : on arrête l'animation du tir
    onClose: () => stop?.(),
  };
}
