// Tir du jour : mini-jeu de tir au biathlon (5 cibles, une tentative par jour, dès 5 h).
// Maintenir le bouton pour retenir sa respiration (la visée se stabilise), relâcher pour tirer.
// Retenir trop longtemps fait trembler. La fatigue augmente à chaque tir.
import { esc, fmtPts } from '../core/utils.js';
import { icon, raceTitle, countdownEl } from '../ui.js';

const W = 320, H = 150, R = 21, HIT = 15;            // cible : rayon visuel 21 px, zone de touche 15 px
const CX = i => 40 + i * 60, CY = 75;

function gameHtml() {
  const targets = [0, 1, 2, 3, 4].map(i => `<circle class="tg" data-i="${i}" cx="${CX(i)}" cy="${CY}" r="${R}"/>`).join('');
  return `<div class="tir">
    <div class="tir-head"><b>Tir du jour</b><span class="tir-count" id="tir-count">0 / 5</span></div>
    <div class="tir-range">
      <svg viewBox="0 0 ${W} ${H}" class="tir-plate" aria-hidden="true">
        <rect x="6" y="${CY - 34}" width="${W - 12}" height="68" rx="34" class="plate"/>
        ${targets}
        <g id="tir-scope" class="scope"><circle r="27" class="ring"/><path d="M-36 0h-14M36 0h14M0 -36v-14M0 36v14" class="ticks"/><path d="M-8 0h16M0 -8v16" class="cross"/></g>
      </svg>
      <div class="tir-breath"><span id="tir-breath-bar"></span></div>
    </div>
    <p class="muted small tir-help" id="tir-help">Maintenez le bouton pour retenir votre respiration, relâchez pour tirer. Ne retenez pas trop longtemps !</p>
    <button class="btn primary block tir-btn" id="tir-btn" type="button">Maintenir pour viser</button>
  </div>`;
}

// Lance le jeu dans l'élément donné ; appelle onEnd(hits) à la fin.
function runGame(root, onEnd) {
  const scope = root.querySelector('#tir-scope'), btn = root.querySelector('#tir-btn'), bar = root.querySelector('#tir-breath-bar');
  const count = root.querySelector('#tir-count'), help = root.querySelector('#tir-help');
  let shot = 0, hits = 0, holding = false, holdStart = 0, t0 = performance.now(), raf = 0, over = false;
  let x = CX(0), y = CY, dx = (Math.random() - .5) * 10, dy = (Math.random() - .5) * 10;
  const ph = Array.from({ length: 4 }, () => Math.random() * Math.PI * 2);
  const amp = () => {
    const fatigue = 1 + shot * 0.12;
    if (!holding) return 26 * fatigue;
    const held = (performance.now() - holdStart) / 1000;
    if (held < 0.35) return (26 - held * 50) * fatigue;          // la respiration se bloque
    if (held < 2.2) return 8.5 * fatigue;                         // visée stable
    return Math.min(40, 8.5 + (held - 2.2) * 30) * fatigue;      // manque d'air : tremblement
  };
  function frame(now) {
    const t = (now - t0) / 1000, a = amp();
    // Balancement de la respiration (Lissajous) + dérive lente + battements du cœur
    dx += (Math.random() - .5) * 0.9; dy += (Math.random() - .5) * 0.9; dx *= 0.97; dy *= 0.97;
    const pulse = Math.sin(t * 7.5) > 0.92 ? 1.6 : 0;
    x = CX(shot) + a * (Math.sin(t * 1.7 + ph[0]) * 0.8 + Math.sin(t * 3.1 + ph[1]) * 0.35) + dx * a / 20;
    y = CY + a * (Math.sin(t * 1.3 + ph[2]) * 0.6 + Math.sin(t * 2.6 + ph[3]) * 0.3) + dy * a / 20 + pulse;
    scope.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    if (holding) { const held = (now - holdStart) / 1000; bar.style.transform = `scaleX(${Math.min(1, held / 2.2)})`; bar.classList.toggle('over', held > 2.2); }
    if (!over) raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const press = e => { e.preventDefault(); if (over || holding) return; holding = true; holdStart = performance.now(); btn.textContent = 'Relâchez pour tirer'; btn.classList.add('holding'); };
  const release = e => {
    e.preventDefault(); if (over || !holding) return;
    holding = false; bar.style.transform = 'scaleX(0)'; bar.classList.remove('over'); btn.classList.remove('holding');
    const hit = Math.hypot(x - CX(shot), y - CY) <= HIT;
    const tg = root.querySelector(`.tg[data-i="${shot}"]`);
    tg.classList.add(hit ? 'hit' : 'miss');
    if (navigator.vibrate) navigator.vibrate(hit ? 15 : [30, 40, 30]);
    if (hit) hits++;
    shot++;
    count.textContent = `${hits} / ${shot}`;
    if (!hit) { over = true; cancelAnimationFrame(raf); setTimeout(() => onEnd(hits, shot), 650); return; } // une faute : c'est perdu
    if (shot === 5) { over = true; cancelAnimationFrame(raf); setTimeout(() => onEnd(hits, shot), 650); return; }
    btn.textContent = 'Maintenir pour viser';
    help.textContent = `Cible ${shot + 1} sur 5.`;
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', e => { if (holding) release(e); });
  btn.addEventListener('contextmenu', e => e.preventDefault());
  return () => { over = true; cancelAnimationFrame(raf); };
}

// Fenêtre « Aujourd'hui » affichée à l'ouverture de l'app : rappel de pronostic et tir du jour.
export function dailySheetHtml(L) {
  const p = L.pendingPred, g = L.minigame;
  const pred = p ? `<a class="feature-banner warn" href="#/pronostics/${esc(p.id)}" data-action="daily-go" data-href="#/pronostics/${esc(p.id)}"><span class="fb-ico">${icon('target', 22)}</span><span class="grow"><b>Pronostic à faire : ${esc(raceTitle(p))}</b><small>Départ dans ${countdownEl(p.start, L.now)}</small></span>${icon('arrow', 20)}</a>` : '';
  const game = !g.mine ? `<div class="card tir-card"><div class="row between"><b>🎯 Tir du jour</b><span class="badge">+${fmtPts(g.pts)} pts</span></div>
      <p class="muted small">5 cibles, 1 seul essai. Blanchissez les 5 cibles pour gagner ${fmtPts(g.pts)} points. Une faute et c'est fini pour aujourd'hui.</p>
      <button class="btn primary block" data-action="tir-start">Prendre le pas de tir</button></div>`
    : `<p class="muted small">Tir du jour : ${g.mine.done ? `${g.mine.hits}/5${g.mine.hits === 5 ? ` · +${fmtPts(g.pts)} pts` : ''}` : 'tentative non terminée'}. Prochain tir demain à partir de 5 h.</p>`;
  return `<h2>Aujourd'hui</h2>${pred}${game}`;
}

export function shouldShowDaily(L) { return !!L.me && (!!L.pendingPred || !L.minigame.mine); }

export function dailyHandlers(c) {
  let stop = null;
  return {
    actions: {
      'daily-go': el => { stop?.(); c.closeModal(); location.hash = el.dataset.href; },
      'tir-start': async el => {
        const card = el.closest('.tir-card') || el.parentElement;
        try { await c.store.startMinigame(); } catch (e) { c.toast(e.message, 'error'); return; }
        card.innerHTML = gameHtml();
        stop = runGame(card, async (hits, shots) => {
          try { await c.store.finishMinigame(hits); } catch (e) { c.toast(e.message, 'error'); }
          const win = hits === 5;
          card.innerHTML = `<div class="tir-end ${win ? 'win' : ''}"><div class="tir-big">${win ? '5/5' : `${hits}/5`}</div>
            <b>${win ? `Cibles blanchies ! +${fmtPts(c.L.minigame.pts)} points` : `Raté sur la cible ${shots}.`}</b>
            <p class="muted small">${win ? 'Bravo, ces points s\'ajoutent à votre total Fantasy.' : 'Pas de points aujourd\'hui. Nouvelle tentative demain à partir de 5 h.'}</p></div>`;
        });
      },
    },
    mount: wrap => wrap.querySelector('[data-action="modal-close"]')?.addEventListener('click', () => stop?.()),
  };
}
