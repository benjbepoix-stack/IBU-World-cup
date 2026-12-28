// Visite guidée à la création du compte : quelques écrans très courts, un bouton « Suivant ».
// Vue une fois par compte (members/{uid}/tutoSeen), rejouable depuis le menu « Plus ».
import { picto } from '../core/pictos.js';
import { esc } from '../core/utils.js';

const fmt = n => String(n).replace('.', ',');

function slides(L) {
  const st = L.settings || {};
  const men = st.maxMen ?? 5, women = st.maxWomen ?? 5, budget = st.initialBudget ?? 100;
  const tir = L.minigame?.pts || 7;
  return [
    { pk: 'globe', t: 'Bienvenue au Petit Globe', p: 'Un jeu entre amis qui suit toute la Coupe du monde de biathlon.' },
    { pk: 'duo', t: 'Ton équipe', p: `${men} hommes et ${women} femmes, avec ${budget} M de budget. Une équipe incomplète au départ d'une course ne marque aucun point.` },
    { pk: 'star', t: 'Les points', p: 'À chaque course, tes biathlètes marquent selon leur place et leur tir.' },
    { pk: 'swap', t: 'Le mercato', p: `Entre deux étapes, achète et revends. Les biathlètes du pays qui reçoit l'étape marquent ×${fmt(st.hostNationCoef ?? 1.5)}.` },
    { pk: 'aim', t: 'Les pronostics', p: 'Devine le podium de chaque course. Bien vu, tu gagnes de l\'argent.' },
    { pk: 'tir', t: 'Le tir du jour', p: `Une tentative par jour. Chaque cible touchée rapporte, et un 5 sur 5 vaut ${tir} points.` },
    { pk: 'medal1', t: 'Les Mondiaux', p: `Points ×${fmt(st.championshipCoef ?? 1.5)} et pronostics ×${fmt(st.championshipPredCoef ?? 2)}. Le grand tournant.` },
    { pk: 'trophy', t: 'Les globes de cristal', p: 'Devine le top 10 final. Le gros bonus tombe à la dernière course.' },
  ];
}

export function tutorialHtml(L, replay) {
  const S = slides(L);
  return `<div class="tuto" data-i="0" data-n="${S.length}" role="dialog" aria-label="Comment ça marche">
    <button class="tuto-skip" data-action="tuto-done">${replay ? 'Fermer' : 'Passer'}</button>
    <div class="tuto-track">${S.map((s, i) => `<section class="tuto-slide${i ? '' : ' on'}" aria-hidden="${i ? 'true' : 'false'}">
      ${picto(s.pk, { size: 64, chip: true, cls: 'tuto-pk' })}
      <h1>${esc(s.t)}</h1>
      <p>${esc(s.p)}</p>
    </section>`).join('')}</div>
    <div class="tuto-foot">
      <div class="tuto-dots">${S.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
      <button class="btn primary block tuto-next" data-action="tuto-next">Suivant</button>
    </div>
  </div>`;
}

// Passe à l'écran i ; renvoie false une fois arrivé au bout.
export function tutoGo(root, i) {
  const n = Number(root.dataset.n);
  if (i < 0) i = 0;
  if (i >= n) return false;
  root.dataset.i = String(i);
  root.querySelectorAll('.tuto-slide').forEach((el, k) => { el.classList.toggle('on', k === i); el.classList.toggle('past', k < i); el.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
  root.querySelectorAll('.tuto-dots i').forEach((el, k) => el.classList.toggle('on', k === i));
  const last = i === n - 1;
  root.querySelector('.tuto-next').textContent = last ? 'C\'est parti' : 'Suivant';
  root.querySelector('.tuto-skip').style.visibility = last ? 'hidden' : '';
  return true;
}
