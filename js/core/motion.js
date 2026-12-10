// Mouvements discrets de l'interface (déc. 2026) : rien ne glisse d'une page à l'autre, rien ne secoue.
// Chaque effet est court, sans rebond marqué, et ne se joue qu'une fois au bon moment.
// Tout est coupé quand l'iPhone demande de réduire les animations (Réglages > Accessibilité).
//
// 1. Onglets segmentés : la pastille blanche glisse jusqu'à l'onglet choisi.
// 2. Blocs repliables : la carte s'ouvre et se ferme en douceur, le chevron tourne.
// 3. Cartes plus bas dans la page : apparition douce quand on y arrive en défilant.
// 4. Barres et courbes : elles se remplissent / se tracent quand elles apparaissent.
// 5. Bouton validé : coche verte sur le bouton après un enregistrement réussi.
// 6. Barre d'onglets : l'icône choisie fait un petit « clic » visuel.

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2, .8, .2, 1)';     // sortie douce, sans rebond
const GLIDE = 'cubic-bezier(.32, .72, 0, 1)';   // proche d'un ressort amorti (comme les feuilles iOS)

/* ------------------------------------------------------------ Avant / après chaque affichage */
let before = null;
const segKey = (seg, i) => `${(location.hash.split('/')[1] || '')}:${i}`;
const foldKey = (btn, i) => `${btn.dataset.action || ''}:${i}`;

// Appelée juste avant de remplacer le contenu de la page
export function snapshot(main) {
  before = null;
  if (!main || reduced()) return;
  const segs = {}, folds = {};
  main.querySelectorAll('.seg').forEach((s, i) => {
    const a = s.querySelector(':scope > .active');
    if (a) segs[segKey(s, i)] = { x: a.offsetLeft, w: a.offsetWidth };
  });
  main.querySelectorAll('.fold-btn').forEach((b, i) => {
    const card = b.closest('.card');
    if (card) folds[foldKey(b, i)] = { open: b.classList.contains('open'), h: card.offsetHeight, node: card };
  });
  const accs = {};
  main.querySelectorAll('.acc').forEach(a => {
    const id = a.querySelector(':scope > .acc-head')?.dataset.id;
    if (id) accs[id] = { open: a.classList.contains('open'), done: a.classList.contains('done'), h: a.offsetHeight, node: a };
  });
  before = { hash: location.hash, segs, folds, accs };
}

// Appelée juste après. arrived = vraie arrivée sur la page (pas une simple mise à jour des données)
export function settle(main, { arrived }) {
  if (!main || reduced()) { before = null; return; }
  const prev = before; before = null;
  if (prev) { glideSegs(main, prev); animateFolds(main, prev); animateAccs(main, prev); }
  if (arrived) reveal(main);
  else main.querySelectorAll('.mo-wait').forEach(el => el.classList.remove('mo-wait'));
  confirmPending(main);
}

// Fermeture : l'ancien bloc (encore ouvert) reste affiché pendant qu'il se replie, puis le nouveau reprend sa place.
function collapse(fresh, old, h, dur) {
  const ghost = old.node;
  if (!ghost || ghost.isConnected) return null;
  ghost.inert = true;
  fresh.replaceWith(ghost);
  ghost.style.overflow = 'clip';
  const anim = ghost.animate([{ height: old.h + 'px' }, { height: h + 'px' }], { duration: dur, easing: GLIDE });
  anim.finished.catch(() => {}).finally(() => { if (ghost.isConnected) ghost.replaceWith(fresh); ghost.style.overflow = ''; });
  return anim;
}
const dur = (a, b) => Math.min(520, 300 + Math.abs(a - b) * 0.2);

/* ------------------------------------------------------------ 1. Pastille des onglets */
function glideSegs(main, prev) {
  main.querySelectorAll('.seg').forEach((s, i) => {
    const old = prev.segs[segKey(s, i)];
    const a = s.querySelector(':scope > .active');
    if (!old || !a) return;
    const x = a.offsetLeft, w = a.offsetWidth;
    if (Math.abs(old.x - x) < 2) return;
    const cs = getComputedStyle(a);
    const ghost = document.createElement('span');
    ghost.className = 'seg-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { left: x + 'px', top: a.offsetTop + 'px', width: w + 'px', height: a.offsetHeight + 'px', background: cs.backgroundColor, boxShadow: cs.boxShadow, borderRadius: cs.borderRadius });
    s.classList.add('seg-gliding');
    s.prepend(ghost);
    const anim = ghost.animate([{ transform: `translateX(${old.x - x}px)`, width: old.w + 'px' }, { transform: 'none', width: w + 'px' }], { duration: 380, easing: GLIDE });
    anim.finished.catch(() => {}).finally(() => { ghost.remove(); s.classList.remove('seg-gliding'); });
  });
}

/* ------------------------------------------------------------ 2. Blocs repliables */
function animateFolds(main, prev) {
  main.querySelectorAll('.fold-btn').forEach((b, i) => {
    const old = prev.folds[foldKey(b, i)];
    const open = b.classList.contains('open');
    if (!old || old.open === open) return;
    const card = b.closest('.card');
    const ico = b.querySelector('.ico');
    ico?.animate([{ transform: `rotate(${open ? 0 : 180}deg)` }, { transform: `rotate(${open ? 180 : 0}deg)` }], { duration: 320, easing: GLIDE });
    if (!card) return;
    const h = card.offsetHeight;
    if (Math.abs(h - old.h) < 2) return;
    if (!open && collapse(card, old, h, dur(h, old.h))) {
      old.node.querySelector('.fold-btn')?.classList.remove('open');
      old.node.querySelector('.fold-btn .ico')?.animate([{ transform: 'rotate(180deg)' }, { transform: 'rotate(0deg)' }], { duration: 320, easing: GLIDE });
      return;
    }
    card.style.overflow = 'clip';
    const anim = card.animate([{ height: old.h + 'px' }, { height: h + 'px' }], { duration: Math.min(460, 260 + Math.abs(h - old.h) * 0.25), easing: GLIDE });
    anim.finished.catch(() => {}).finally(() => { card.style.overflow = ''; });
    if (open) [...card.children].slice(1).forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 60, easing: EASE, fill: 'backwards' }));
  });
}

// Accordéons (pronostics) : ouverture / fermeture en douceur, et badge « Enregistré » qui apparaît
function animateAccs(main, prev) {
  main.querySelectorAll('.acc').forEach(a => {
    const id = a.querySelector(':scope > .acc-head')?.dataset.id;
    const old = id && prev.accs[id];
    if (!old) return;
    const open = a.classList.contains('open');
    if (old.open !== open) {
      const h = a.offsetHeight;
      if (!open) {
        // Juste enregistré : la ligne garde son badge à jour pendant la fermeture
        const head = a.querySelector(':scope > .acc-head');
        if (head && old.node) old.node.querySelector(':scope > .acc-head')?.replaceWith(head.cloneNode(true));
        if (collapse(a, old, h, dur(h, old.h))) {
          old.node.classList.remove('open');
          if (a.classList.contains('done')) old.node.classList.add('done');
          requestAnimationFrame(() => { const t = (old.node.isConnected ? old.node : a).getBoundingClientRect().top; if (t < 70) window.scrollTo({ top: scrollY + t - 120, behavior: 'smooth' }); });
          if (!old.done && a.classList.contains('done')) popBadge(old.node);
          return;
        }
      }
      a.style.overflow = 'clip';
      a.animate([{ height: old.h + 'px' }, { height: h + 'px' }], { duration: Math.min(520, 300 + Math.abs(h - old.h) * 0.2), easing: GLIDE })
        .finished.catch(() => {}).finally(() => { a.style.overflow = ''; });
      if (open) a.querySelector('.acc-body')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 80, easing: EASE, fill: 'backwards' });
    }
    if (!old.done && a.classList.contains('done')) popBadge(a);
  });
}
const popBadge = a => a.querySelector('.acc-head .badge.ok')?.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: .6 }, { opacity: 1, transform: 'scale(1)' }], { duration: 520, delay: 180, easing: EASE, fill: 'backwards' });

// Petits « Infos » / « Aide » et listes dépliables (<details>) : même ouverture en douceur
function onSummaryClick(e) {
  const sum = e.target.closest('summary');
  const d = sum?.parentElement;
  if (!d || d.tagName !== 'DETAILS' || reduced() || !d.closest('#main')) return;
  e.preventDefault();
  d.getAnimations().forEach(a => a.cancel());
  const closed = sum.offsetHeight + 'px';
  d.style.overflow = 'clip';
  if (!d.open) {
    d.open = true;
    const full = d.offsetHeight + 'px';
    const anim = d.animate([{ height: closed }, { height: full }], { duration: 340, easing: GLIDE });
    [...d.children].filter(c => c !== sum).forEach(c => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: 40, easing: EASE, fill: 'backwards' }));
    anim.finished.catch(() => {}).finally(() => { d.style.overflow = ''; });
  } else {
    const anim = d.animate([{ height: d.offsetHeight + 'px' }, { height: closed }], { duration: 280, easing: GLIDE });
    anim.finished.then(() => { d.open = false; }).catch(() => {}).finally(() => { d.style.overflow = ''; });
  }
}
document.addEventListener('click', onSummaryClick);

/* ------------------------------------------------------------ 3 et 4. Apparition au défilement, barres et courbes */
let io = null;
const BARS = '.ft-bar > span, .sh-bar > span, .gage-bar > span, .d-bar > span';
function play(el) {
  if (el.classList.contains('mo-wait')) {
    el.classList.add('mo-in');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('mo-wait')));
    setTimeout(() => el.classList.remove('mo-in'), 800);
  }
  el.querySelectorAll(BARS).forEach((b, i) => {
    const right = b.parentElement.classList.contains('d-bar') && b === b.parentElement.lastElementChild;
    b.style.transformOrigin = right ? 'right center' : 'left center';
    b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 700, delay: 120 + i * 40, easing: GLIDE, fill: 'backwards' });
  });
  el.querySelectorAll('.chart svg path[stroke]').forEach(p => {
    let len = 0; try { len = p.getTotalLength(); } catch { return; }
    if (!len) return;
    p.style.strokeDasharray = len;
    p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 1100, delay: 150, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'backwards' })
      .finished.catch(() => {}).finally(() => { p.style.strokeDasharray = ''; });
  });
  el.querySelectorAll('.chart svg circle').forEach(c => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 900, fill: 'backwards' }));
}
function reveal(main) {
  io?.disconnect();
  const items = [...main.querySelectorAll(':scope > *, .sheet > *')].filter(el => !el.classList.contains('sheet') && el.offsetHeight > 0);
  const fold = window.innerHeight - 40;
  const later = [];
  items.forEach(el => {
    if (el.getBoundingClientRect().top < fold) play(el);   // déjà visible : rien ne bouge, sauf barres et courbes
    else { el.classList.add('mo-wait'); later.push(el); }
  });
  if (!later.length || !('IntersectionObserver' in window)) { later.forEach(play); return; }
  io = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    play(en.target);
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
  later.forEach(el => io.observe(el));
}

/* ------------------------------------------------------------ 5. Bouton validé */
// À l'enregistrement réussi, le bouton est souvent redessiné : on le retrouve par son formulaire ou son action.
let pending = null;
const btnKey = btn => {
  const f = btn.form || btn.closest('form');
  if (f?.dataset.submit) return { form: f.dataset.submit, race: f.querySelector('[name="raceId"]')?.value || '' };
  if (btn.dataset.action) return { action: btn.dataset.action, id: btn.dataset.id || '' };
  return null;
};
const findBtn = (root, k) => {
  if (k.form) return [...root.querySelectorAll(`form[data-submit="${CSS.escape(k.form)}"]`)].find(f => (f.querySelector('[name="raceId"]')?.value || '') === k.race)?.querySelector('[type="submit"], button:not([type])');
  return [...root.querySelectorAll(`[data-action="${CSS.escape(k.action)}"]`)].find(b => (b.dataset.id || '') === k.id);
};
export function confirmed(btn) {
  if (!btn || reduced()) return;
  const k = btnKey(btn);
  if (!k) return;
  pending = { k, until: Date.now() + 1500 };
  setTimeout(() => confirmPending(document.getElementById('main'), btn), 0);
}
function confirmPending(main, direct) {
  if (!pending || Date.now() > pending.until) { pending = null; return; }
  const b = direct?.isConnected ? direct : main && findBtn(main, pending.k);
  if (!b || b.classList.contains('is-done')) return;
  b.classList.add('is-done');
  setTimeout(() => b.classList.remove('is-done'), 1400);
}

/* ------------------------------------------------------------ 6. Barre d'onglets */
export function tabTap(routeId, lastId) {
  if (reduced() || !lastId || routeId === lastId) return;
  const ico = document.querySelector('.tabbar .active .ico');
  ico?.animate([{ transform: 'scale(1)' }, { transform: 'scale(.84)', offset: .35 }, { transform: 'scale(1.06)', offset: .7 }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
}
