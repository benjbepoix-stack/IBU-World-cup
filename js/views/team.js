import { esc, fmtM, round1 } from '../core/utils.js';
import { countKey } from '../core/fx.js';
import { swBadge, stageTitle, countdownEl, icon, avatar, flag, empty, demoBadge, picto, stageHistoryHtml } from '../ui.js';
import { tradeActions } from './athlete-modal.js';
import { topAthletesCard } from './trophies.js';

// Stage winners : un homme et une femme de son équipe, points multipliés sur l'étape.
// Un seul bouton : il fait passer la liste des joueurs en mode sélection (on touche un homme et une femme),
// la navigation est bloquée tant que ce mode est actif, et on rappuie sur le bouton pour valider et quitter.
// Le stage winner choisi est marqué directement dans la liste par le badge jaune.
let swDraft = null;   // { stageId, M, F } pendant la sélection
let swCtx = null;     // contexte de l'app (toast) pour le blocage de navigation

const swEditable = L => { const nx = L.stageWinner?.next; return nx && !nx.locked && L.me ? nx : null; };
const swSaved = (L, nx) => { const mine = new Set(L.me.roster.map(x => x.id)); const v = g => (nx.pick?.[g] && mine.has(nx.pick[g]) ? nx.pick[g] : ''); return { M: v('M'), F: v('F') }; };
function swStop() { swDraft = null; document.body.classList.remove('sw-picking'); }

export function stageWinnerCard(L) {
  const { current } = L.stageWinner || {};
  const k = L.scoring.stageWinnerCoef;
  const next = swEditable(L);
  if (swDraft && (!next || next.stage.id !== swDraft.stageId)) swStop();   // l'étape a commencé entre-temps
  // Choix modifiable (mercato ouvert, entre deux étapes) : le bouton n'existe que dans ce cas
  if (next) {
    const has = swSaved(L, next);
    const picking = !!swDraft;
    const missing = picking ? [!swDraft.M && 'un homme', !swDraft.F && 'une femme'].filter(Boolean) : [];
    const line = picking
      ? (missing.length ? `Touche ${missing.join(' et ')} dans ta liste ci-dessous.` : 'Choix complet : appuie sur Valider pour enregistrer.')
      : `<b>${esc(stageTitle(next.stage))}</b> · points ×${esc(k)}<span class="sw-lockline">Verrouillage dans ${countdownEl(next.stage.first, L.now)}</span>`;
    const label = picking ? 'Valider' : has.M || has.F ? 'Modifier' : 'Choisir';
    return `<div class="card sw-card ${picking ? 'picking' : ''}">
      <div class="card-head"><h2>${icon('bolt')} Stage winners</h2><button type="button" class="btn sm ${picking || !(has.M && has.F) ? 'primary' : ''}" data-action="sw-mode">${label}</button></div>
      <p class="muted small keep">${line}</p></div>`;
  }
  if (!current) return '';
  // Étape en cours : choix verrouillé, pas de bouton (les choix sont marqués dans la liste)
  return `<div class="card sw-card locked"><div class="card-head"><h2>${icon('bolt')} Stage winners</h2><span class="sw-lock">${icon('lock', 14)} Verrouillé</span></div>
    <p class="muted small keep"><b>${esc(stageTitle(current.stage))}</b> · points ×${esc(k)}</p></div>`;
}

const swPickBadge = L => `<span class="badge sw">${picto('star', { size: 13 })} Stage winner ×${esc(L.scoring.stageWinnerCoef)}</span>`;

// Navigation bloquée pendant la sélection : tout ce qui n'est pas le bouton ou la liste des joueurs est ignoré.
function swBlocked() {
  if (!document.querySelector('#toasts .toast.info:not(.out)')) swCtx?.toast('Termine ton choix : rappuie sur Valider pour continuer.', 'info');
  const b = document.querySelector('[data-action="sw-mode"]');
  if (b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }
}
document.addEventListener('click', e => {
  if (!swDraft) return;
  const el = e.target.closest('a[href], button, [data-action], [data-nav], label, input, select');
  if (!el || el.closest('.sw-zone')) return;
  e.preventDefault(); e.stopPropagation();
  swBlocked();
}, true);
let swHash = null;
window.addEventListener('hashchange', e => {
  if (!swDraft) return;
  // Retour arrière (geste ou bouton) : on reste sur Mon équipe
  e.stopImmediatePropagation();
  if (swHash && location.hash !== swHash) history.replaceState(null, '', swHash);
  swBlocked();
}, true);

// Équipe d'un autre joueur (fiche ouverte depuis Classement) : mêmes cartes que Mon équipe, sans vente ni sélection
export function rosterViewHtml(L, p) {
  const wr = id => L.wcRank?.[id] || Infinity;
  const col = (g, max, label) => {
    const list = p.roster.filter(x => x.athlete?.gender === g).sort((a, b) => wr(a.id) - wr(b.id) || (b.athlete.price || 0) - (a.athlete.price || 0));
    const cards = list.map(x => {
      const a = x.athlete, diff = (a.price || 0) - (x.boughtPrice || 0);
      return `<div class="roster-card" data-action="open-athlete" data-id="${esc(x.id)}">
        ${avatar(a, 38)}
        <div class="grow"><b>${esc(a.name)}</b>${swBadge(L, p.uid, x.id)}<span class="muted small">${flag(a.nation)} ${esc(a.nation)} · <span class="${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}">${fmtM(a.price)}</span></span></div>
      </div>`;
    });
    for (let i = list.length; i < max; i++) cards.push(`<div class="roster-card empty-slot"><span class="avatar dashed" style="--s:46px">${icon('plus', 18)}</span><div class="grow"><b>Place libre</b></div></div>`);
    return `<div class="card"><div class="card-head"><h2>${label} <span class="muted">${list.length}/${max}</span></h2></div><div class="roster">${cards.join('')}</div></div>`;
  };
  return `<div class="grid-2">${col('M', L.settings.maxMen, 'Hommes')}${col('F', L.settings.maxWomen, 'Femmes')}</div>`;
}

export default {
  render({ L }) {
    const me = L.me;
    if (!me) return empty('Profil introuvable', 'Votre profil participant n\'est pas encore chargé.');
    const slot = (g, max) => {
      // Ordre du classement général actuel de la Coupe du monde (non classés à la fin, par prix)
      const wr = id => L.wcRank?.[id] || Infinity;
      const list = me.roster.filter(x => x.athlete?.gender === g).sort((a, b) => wr(a.id) - wr(b.id) || (b.athlete.price || 0) - (a.athlete.price || 0));
      const cards = list.map(x => {
        const a = x.athlete;
        const diff = (a.price || 0) - (x.boughtPrice || 0);
        const chosen = swDraft && swDraft[g] === x.id;
        return `<div class="roster-card ${swDraft ? 'pickable' : ''} ${chosen ? 'chosen' : ''}" data-action="${swDraft ? 'sw-pick' : 'open-athlete'}" data-id="${esc(x.id)}" data-g="${g}">
          ${avatar(a, 38)}
          <div class="grow"><b>${esc(a.name)}</b>${swDraft ? (chosen ? swPickBadge(L) : '') : swBadge(L, me.uid, x.id)}<span class="muted small">${flag(a.nation)} ${esc(a.nation)} · <span class="${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}" ${diff ? `title="${esc(fmtM(diff, true))} depuis l'achat"` : ''}>${fmtM(a.price)}</span></span></div>
          ${L.mercato.open && !swDraft ? `<button type="button" class="btn sm ghost rm-btn" data-action="sell" data-id="${esc(x.id)}" aria-label="Retirer ${esc(a.name)}">Retirer</button>` : ''}
        </div>`;
      });
      const missing = me.roster.filter(x => !x.athlete).map(x => `<div class="roster-card ghost"><span class="avatar" style="--s:46px">?</span><div class="grow"><b>Biathlète supprimé</b><span class="muted small">${esc(x.id)}</span></div></div>`);
      for (let i = list.length; i < max; i++) cards.push(`<a class="roster-card empty-slot" href="#/mercato?g=${g}"><span class="avatar dashed" style="--s:46px">${icon('plus', 18)}</span><div class="grow"><b>Place libre</b><span class="muted small">${L.mercato.open ? `Ajouter ${g === 'M' ? 'un biathlète' : 'une biathlète'}` : 'Mercato fermé'}</span></div>${icon('plus', 20)}</a>`);
      return cards.join('') + (g === 'M' ? missing.join('') : '');
    };
    return `
    <section class="page-head"><div><p class="eyebrow">Mon équipe ${demoBadge(L)}</p><h1>Mon équipe</h1></div></section>
      <div class="head-stats">
        <div class="pill-stat"><span class="muted small">Valeur</span><b>${fmtM(me.teamValue)}</b><span class="ps-sub">${me.roster.length}/${L.settings.maxMen + L.settings.maxWomen} biathlètes</span></div>
        <div class="pill-stat"><span class="muted small">Budget</span><b class="${me.budget < 0 ? 'neg' : ''}"><span ${countKey('team-budget', round1(me.budget), 1, '\u00a0M')}>${fmtM(me.budget)}</span></b><span class="ps-sub">disponible</span></div>
      </div>
    <div class="sw-zone">${stageWinnerCard(L)}</div>
    ${!L.mercato.open ? `<p class="hint">${icon('lock', 15)} Mercato fermé : votre effectif est figé jusqu'à la prochaine ouverture.</p>` : ''}
    <div class="grid-2 ${swDraft ? 'sw-zone' : ''}">
      <div class="card"><div class="card-head"><h2>Hommes <span class="muted">${me.men}/${L.settings.maxMen}</span></h2></div><div class="roster">${slot('M', L.settings.maxMen)}</div></div>
      <div class="card"><div class="card-head"><h2>Femmes <span class="muted">${me.women}/${L.settings.maxWomen}</span></h2></div><div class="roster">${slot('F', L.settings.maxWomen)}</div></div>
    </div>
    <div class="card"><div class="card-head"><h2>${picto('flag', { size: 22 })} Mon équipe étape par étape</h2></div>${stageHistoryHtml(L, me)}</div>
    ${topAthletesCard(L)}`;
  },
  enter(c) { swCtx = c; if (swDraft) swStop(); },
  actions: {
    ...tradeActions(),
    'sw-mode': async (el, c) => {
      swCtx = c;
      const L = c.L, nx = swEditable(L);
      if (!nx) { swStop(); return c.rerender(); }
      if (!swDraft) {
        swDraft = { stageId: nx.stage.id, ...swSaved(L, nx) };
        swHash = location.hash;
        document.body.classList.add('sw-picking');
        c.rerender();
        { const card = document.querySelector('.sw-card'), top = document.getElementById('topbar'); if (card) window.scrollTo({ top: Math.max(0, card.getBoundingClientRect().top + window.scrollY - (top?.offsetHeight || 0) - 12), behavior: 'smooth' }); }
        return;
      }
      // Validation : on enregistre seulement si le choix a changé ; un choix incomplet est enregistré tel quel avec un rappel
      const saved = swSaved(L, nx), d = swDraft;
      if ((d.M || d.F) && (d.M !== saved.M || d.F !== saved.F)) {
        const miss = !d.M ? ' Il manque encore un homme.' : !d.F ? ' Il manque encore une femme.' : '';
        const ok = await c.run(() => c.store.saveStageWinner(d.stageId, { M: d.M, F: d.F }).then(() => true), 'Stage winners enregistrés.' + miss, el);
        if (!ok) return;   // échec : on reste en sélection
      }
      swStop();
      c.rerender();
    },
    'sw-pick': (el, c) => {
      if (!swDraft) return;
      swDraft[el.dataset.g] = el.dataset.id;
      c.rerender();
    },
  },
};
