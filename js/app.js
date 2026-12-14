// Point d'entrée : routeur, coque de l'application, modales, notifications et écrans de connexion.

import * as store from './core/store.js';
import { esc, countdown, errorMessage, $ } from './core/utils.js';
import { icon, gageFields, gageFromForm, userAvatar, picto, raceTitle, countdownEl } from './ui.js';
import { globesOnboarding, submitGlobes, globesIncomplete } from './views/predictions.js';
import { dailyHandlers, practiceSheetHtml, reglageSheetHtml } from './views/minigame.js';
import { skiIntroHtml, skiHandlers } from './views/skigame.js';
import { openStory, shouldShowStory, storyPhotoHtml } from './views/story.js';
import { mercatoPopupDue, markMercatoPopupSeen, mercatoPopupHtml } from './views/mercato-popup.js';
import { openWrapped, wrappedReady, wrappedSeen } from './views/wrapped.js';
import { photoFrame, layerStyles, squareThumb } from './core/photo-frame.js';
import { tutorialHtml, tutoGo } from './views/tutorial.js';
import { openNotifications, openPushPrompt, notifStatusText } from './views/notifications.js';
import { refreshPush, pushAsked } from './core/push.js';
import { haptic, countUp, pullToRefresh } from './core/fx.js';
import { snapshot as motionBefore, settle as motionAfter, confirmed as motionConfirmed, tabTap } from './core/motion.js';
import { BADGES } from './core/league-extras.js';
import home from './views/home.js';
import team from './views/team.js';
import mercato from './views/mercato.js';
import predictions from './views/predictions.js';
import calendar from './views/calendar.js';
import results from './views/results.js';
import standings from './views/standings.js';
import chat from './views/chat.js';
import trophiesView from './views/trophies.js';
import adminView, { openPhotoEditor } from './views/admin.js';

const ROUTES = [
  { id: 'accueil', label: 'Accueil', icon: 'home', view: home },
  { id: 'equipe', label: 'Mon équipe', short: 'Équipe', icon: 'team', view: team },
  { id: 'mercato', label: 'Mercato', icon: 'market', view: mercato },
  { id: 'pronostics', label: 'Pronostics', short: 'Pronos', icon: 'target', view: predictions },
  { id: 'calendrier', label: 'Calendrier', short: 'Agenda', icon: 'calendar', view: calendar },
  { id: 'resultats', label: 'Résultats', icon: 'results', view: results },
  { id: 'classement', label: 'Classement', short: 'Classt', icon: 'trophy', view: standings },
  { id: 'discussion', label: 'Discussion', icon: 'chat', view: chat },
  { id: 'trophees', label: 'Trophées', icon: 'trophy', view: trophiesView },
  { id: 'admin', label: 'Administration', icon: 'admin', view: adminView, admin: true },
];

const app = document.getElementById('app');
let shellKey = null;
let pendingRender = false;
const modalStack = [];

export function route() {
  const [path, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [id = 'accueil', ...params] = path.split('/').map(decodeURIComponent);
  const r = ROUTES.find(x => x.id === id) || ROUTES[0];
  params.query = Object.fromEntries(new URLSearchParams(qs));
  return { r, params };
}
export const go = path => { location.hash = '#/' + path; };

/* ------------------------------------------------------------ Toasts */
export function toast(msg, type = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'error' ? 'info' : 'check', 18)}<span>${esc(msg)}</span>`;
  box.appendChild(el);
  setTimeout(() => el.classList.add('out'), type === 'error' ? 5200 : 2800);
  setTimeout(() => el.remove(), type === 'error' ? 5600 : 3200);
}

/* ------------------------------------------------------------ Modales */
let instantModal = false;   // pop-up de lancement : affichée sans fondu
export function openModal(html, handlers = {}, { wide = false, sheet = false, full = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `modal-wrap${full ? ' full' : ''}`;
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${sheet ? 'sheet' : ''} ${full ? 'full' : ''}" role="dialog" aria-modal="true"><button class="icon-btn modal-close" data-action="modal-close" aria-label="Fermer">${icon('close')}</button>${html}</div>`;
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeModal(); });
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  modalStack.push({ el: wrap, handlers });
  handlers.mount?.(wrap);
  foldHelp(wrap);
  countUp(wrap);
  if (instantModal) { wrap.classList.add('in', 'instant'); setTimeout(() => wrap.classList.remove('instant'), 120); }
  else requestAnimationFrame(() => wrap.classList.add('in'));
  return wrap;
}
// Interface épurée : les longs textes explicatifs sont repliés derrière un petit bouton « Infos »
// (« Aide » pour un mode d'emploi, classe "howto" ; un paragraphe peut être forcé avec la classe "explain", ou laissé visible avec "keep").
function foldHelp(root) {
  root.querySelectorAll('p.muted.small, p.explain').forEach(p => {
    if (p.closest('details.help, .keep') || p.classList.contains('keep')) return;
    if (!p.classList.contains('explain') && p.textContent.trim().length < 55) return;
    const d = document.createElement('details'); d.className = 'help';
    const label = p.classList.contains('howto') ? 'Aide' : 'Infos';
    d.innerHTML = `<summary aria-label="${label}">${icon('info', 14)}<span>${label}</span></summary>`;
    p.replaceWith(d); d.appendChild(p);
  });
}
export function closeModal() {
  const m = modalStack.pop();
  if (!m) return;
  m.el.remove();
  try { m.handlers.onClose?.(); } catch (e) { console.warn(e); }
  if (!modalStack.length) { document.body.classList.remove('no-scroll'); if (pendingRender) render(); if (updateTo) setTimeout(applyUpdate, 300); maybeMercatoPopup(); maybePushPrompt(); }
}

export function confirmBox(text, { ok = 'Confirmer', danger = false } = {}) {
  return new Promise(res => {
    let done = false;
    openModal(`<h2>Confirmation</h2><p>${text}</p><div class="row end"><button class="btn ghost" data-action="c-no">Annuler</button><button class="btn ${danger ? 'danger' : 'primary'}" data-action="c-yes">${esc(ok)}</button></div>`, {
      actions: { 'c-no': () => { done = true; closeModal(); res(false); }, 'c-yes': () => { done = true; closeModal(); res(true); } },
      mount: el => el.querySelector('[data-action="modal-close"]').addEventListener('click', () => { if (!done) res(false); }),
    });
  });
}

// Exécute une action asynchrone avec gestion d'erreur et retour visuel.
let lastTabId = null;   // icône de la barre d'onglets : petit « clic » visuel au changement d'onglet
export async function run(fn, okMsg, btn, { offline = false } = {}) {
  if (btn) { btn.disabled = true; btn.classList.add('loading'); }
  try {
    if (store.state.offlineAt && !offline) throw new Error('Hors connexion : ces données sont une copie. Réessaie quand le réseau revient.');
    const out = await fn();
    if (btn || okMsg) haptic('success');
    motionConfirmed(btn);
    if (okMsg) toast(typeof okMsg === 'function' ? okMsg(out) : okMsg);
    return out;
  } catch (e) {
    console.error(e);
    haptic('error');
    toast(errorMessage(e), 'error');
    // Échec : le formulaire garde les choix faits (pas de rafraîchissement qui les effacerait)
    const f = btn?.closest?.('form'); if (f) f.dataset.dirty = '1';
    return undefined;
  } finally {
    if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('loading'); }
  }
}

/* Thème : Auto (suit l'iPhone), Clair ou Sombre. index.html l'applique avant l'affichage ; ici on suit les changements. */
const THEME_KEY = 'lpg-theme';
const darkMq = window.matchMedia?.('(prefers-color-scheme: dark)');
const themePref = () => { try { return localStorage.getItem(THEME_KEY) || 'light'; } catch { return 'light'; } };
function applyTheme() {
  const p = themePref(), dark = p === 'dark' || (p === 'auto' && !!darkMq?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a1622' : '#0c1620');
}
function setTheme(p) { try { localStorage.setItem(THEME_KEY, p); } catch { /* stockage indisponible */ } applyTheme(); }
darkMq?.addEventListener?.('change', applyTheme);
applyTheme();

const ctx = () => ({ store, state: store.state, L: store.league(), go, toast, openModal, closeModal, confirmBox, run, rerender: render });

/* ------------------------------------------------------------ Rendu */
function isEditing() {
  if (modalStack.length) return true;
  const main = $('#main');
  if (!main) return false;
  const a = document.activeElement;
  if (a && main.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && !a.closest('[data-live]')) return true;
  return !!main.querySelector('form[data-dirty]');
}

function scheduleRender() {
  if (isEditing()) { pendingRender = true; showRefreshHint(true); return; }
  render();
}

function showRefreshHint(on) {
  const h = $('#refresh-hint');
  if (h) h.hidden = !on;
}

export function render() {
  pendingRender = false;
  const s = store.state;
  if (!s.user || !s.member) document.getElementById('tuto-layer')?.remove();
  if (!s.booted) { showSplash('Chargement…'); shellKey = null; return; }
  if (s.bootError) { app.innerHTML = errorScreen(s.bootError); shellKey = null; return; }
  if (!s.authReady) { showSplash('Connexion…'); shellKey = null; return; }
  if (!s.user) { if (shellKey !== 'auth') { app.innerHTML = authScreen(); shellKey = 'auth'; } paintAuthPhoto(); return; }
  if (!s.memberLoaded || !s.adminsLoaded) { showSplash('Chargement du profil…'); shellKey = null; return; }
  if (!s.member) {
    const k = 'pending:' + (s.memberError ? 'e' : '') + (s.isAdmin ? 'a' : '') + s.errors.length;
    if (shellKey !== k) { app.innerHTML = pendingScreen(); shellKey = k; }
    return;
  }
  if (s.member.disabled) { app.innerHTML = errorScreen('Votre accès à la ligue a été désactivé par un administrateur.', true); shellKey = null; return; }
  if (!s.dataLoaded) { showSplash('Chargement des données de la ligue…'); shellKey = null; return; }
  // Lancement : l'écran de chargement reste jusqu'à ce que tout soit prêt (version, pronostic des globes, photo de l'étape
  // téléchargée), puis l'accueil et la pop-up apparaissent d'un coup. Rien ne doit s'afficher avant.
  if (launching && !launchReady()) { if (shellKey !== 'launch') { showSplash('Chargement des données de la ligue…'); shellKey = 'launch'; } return; }

  const { r, params } = route();
  if (r.admin && !s.isAdmin) { go('accueil'); return; }
  const key = `shell:${s.isAdmin}:${s.ds}`;
  if (shellKey !== key) { app.innerHTML = shell(); shellKey = key; }
  updateShell(r);
  tabTap(r.id, lastTabId); lastTabId = r.id;
  const main = $('#main');
  const scroll = window.scrollY;
  const sameRoute = main.dataset.route === location.hash;
  try {
    // Pronostic des globes obligatoire en arrivant dans la ligue (sauf pages d'administration)
    const L = store.league();
    const tuto = needsTuto(s) && !r.admin;
    const layer = document.getElementById('tuto-layer');
    if (!tuto) layer?.remove();
    if (tuto) {
      // Calque plein écran hors du contenu : les mises à jour de données ne ramènent pas au premier écran
      if (!layer) { const d = document.createElement('div'); d.id = 'tuto-layer'; d.innerHTML = tutorialHtml(L, tutoReplay); document.body.appendChild(d); }
      main.innerHTML = '';
    } else if (needsOnboarding(L, s) && !r.admin) main.innerHTML = `<div class="onboard">${onboarding(L, s)}</div>`;
    else if (needsTeam(L) && !r.admin && r.id !== 'mercato') { go('mercato'); return; }
    else {
      if (!sameRoute) r.view.enter?.(ctx(), params);   // arrivée sur la page (pas une simple mise à jour des données)
      motionBefore(main);
      main.innerHTML = r.view.render(ctx(), params);
      r.view.mount?.(main, ctx(), params);
      foldHelp(main);
      countUp(main);
      motionAfter(main, { arrived: !sameRoute });
    }
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="card error-card"><h2>Erreur d'affichage</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Recharger</button></div>`;
  }
  main.dataset.route = location.hash;
  checkNewBadges();
  maybeShowDaily(r);
  maybeMercatoPopup(r);
  maybePushPrompt(r);
  if (!pushRefreshed) { pushRefreshed = true; refreshPush(); }
  if (sameRoute) window.scrollTo(0, scroll); else window.scrollTo(0, 0);
  document.getElementById('topbar')?.classList.toggle('scrolled', window.scrollY > 24); // tout de suite, pas une image plus tard
  showRefreshHint(false);
}

// Nouveau badge gagné depuis la dernière visite : confettis et message (une fois par badge et par appareil)
function checkNewBadges() {
  let me = null; try { me = store.league().me; } catch { return; }
  if (!me || store.state.offlineAt) return;
  const key = 'lpg-badges-seen-' + store.state.ds + '-' + me.uid;
  const got = Object.keys(me.badges || {});
  let seen = null; try { seen = JSON.parse(localStorage.getItem(key)); } catch { seen = null; }
  try { localStorage.setItem(key, JSON.stringify(got)); } catch { /* stockage plein */ }
  if (!Array.isArray(seen)) return;   // première visite : on mémorise sans fêter les badges déjà là
  const fresh = got.filter(id => !seen.includes(id));
  if (!fresh.length) return;
  const b = BADGES.find(x => x.id === fresh[0]);
  setTimeout(() => { haptic('success'); toast(fresh.length > 1 ? `${fresh.length} nouveaux badges gagnés !` : `Nouveau badge : ${b?.label || fresh[0]} !`); }, 600);
}

// Story de lancement : seulement au lancement de l'app (pas à chaque actualisation de la page),
// et de nouveau au retour après plus d'une heure en arrière-plan.
// sessionStorage survit à l'actualisation et à la mise à jour automatique, mais pas à la fermeture de l'app.
// Lancement de l'application : tant que launching est vrai, render() garde l'écran de chargement.
let launching = true, launchT0 = 0, launchImgs = null;
const LAUNCH_MAX = 7000;   // réseau très lent : on n'attend jamais plus longtemps
function launchReady() {
  const s = store.state;
  if (!launchT0) { launchT0 = Date.now(); setTimeout(() => { if (launching) scheduleRender(); }, LAUNCH_MAX + 50); }
  const late = Date.now() - launchT0 > LAUNCH_MAX;
  if (!late) {
    if (!updateChecked || updateTo) return false;            // une nouvelle version va recharger la page
    const L = store.league();
    if (L.globes && !L.globes.ready) return false;           // sinon le formulaire des globes apparaît un instant
    if (!s.stagePhotosReady && !s.offlineAt) return false;   // sinon l'accueil montre d'abord l'ancienne photo
    if (!launchImgs) {                                        // photos d'accueil et de pop-up déjà téléchargées à l'apparition
      const st = L.settings, srcs = [...new Set([photoFrame(st, 'accueil').src, photoFrame(st, 'aujourdhui').src].filter(Boolean))];
      launchImgs = 'loading';
      Promise.all(srcs.map(src => new Promise(res => { const im = new Image(); im.onload = im.onerror = res; im.src = src; im.decode?.().then(res, res); })))
        .then(() => { launchImgs = 'done'; scheduleRender(); });
    }
    if (launchImgs !== 'done') return false;
  }
  launching = false;
  launchOpen = true;   // la pop-up de lancement s'ouvre tout de suite, sans fondu sur l'accueil
  return true;
}
let launchOpen = false;
const STORY_KEY = 'mpb-story-shown';
let dailyShownAt = 0;
try { dailyShownAt = Number(sessionStorage.getItem(STORY_KEY)) || 0; } catch {}
function maybeShowDaily(r) {
  // On attend la vérification de version : sinon la fenêtre s'ouvre, puis l'app se met à jour et en rouvre une seconde.
  const instant = launchOpen; launchOpen = false;
  if (!updateChecked || updateTo || dailyShownAt || modalStack.length || r.admin) return;
  const L = store.league();
  if (L.globes && !L.globes.ready) return;   // pronostic des globes pas encore reçu : on ne sait pas encore s'il faut le formulaire
  if (needsTuto(store.state) || needsOnboarding(L, store.state) || needsTeam(L) || !shouldShowStory(L)) return;
  dailyShownAt = Date.now();
  try { sessionStorage.setItem(STORY_KEY, String(dailyShownAt)); } catch {}
  // Saison terminée : le récap s'ouvre une fois à la place de la story
  const open = () => { if (modalStack.length) return; if (wrappedReady(L) && !wrappedSeen(L)) openWrapped(ctx()); else openStory(ctx()); };
  // Au lancement : ouverte dans la même image que l'accueil, déjà visible, pour que l'accueil n'apparaisse jamais avant
  if (instant) { instantModal = true; try { open(); } finally { instantModal = false; } return; }
  setTimeout(open, 400);
}
// Mercato ouvert : une pop-up par ouverture du mercato (et par appareil), après la pop-up de lancement
let mercatoTimer = null;
function maybeMercatoPopup(r = route().r) {
  if (r.admin || r.id === 'mercato') return;
  clearTimeout(mercatoTimer);
  mercatoTimer = setTimeout(() => {
    const s = store.state;
    if (modalStack.length || !updateChecked || updateTo || !s.member || !s.dataLoaded || route().r.admin || route().r.id === 'mercato') return;
    const L = store.league();
    if (needsTuto(s) || needsOnboarding(L, s) || needsTeam(L)) return;
    if (!dailyShownAt && shouldShowStory(L)) return;   // la story passe d'abord
    if (!mercatoPopupDue(L, s.user.uid)) return;
    markMercatoPopupSeen(L, s.user.uid);
    openModal(mercatoPopupHtml(L), {}, { sheet: true });
  }, 900);
}
// Notifications : proposition d'activation, une fois par appareil, quand aucune fenêtre n'est ouverte (donc après la story)
let pushRefreshed = false, pushPromptTimer = null;
function maybePushPrompt(r = route().r) {
  if (pushAsked() || r.admin) return;
  clearTimeout(pushPromptTimer);
  pushPromptTimer = setTimeout(() => {
    const s = store.state;
    if (pushAsked() || modalStack.length || !updateChecked || updateTo || !s.member || !s.dataLoaded) return;
    const L = store.league();
    if (needsTuto(s) || needsOnboarding(L, s) || needsTeam(L) || route().r.admin) return;
    if (!dailyShownAt && shouldShowStory(L)) return;   // la story passe d'abord
    openPushPrompt(ctx());
  }, 1500);
}
// Toucher une notification quand l'app est déjà ouverte : le service worker demande d'aller à l'écran concerné
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data?.type !== 'open') return;
  try { const u = new URL(e.data.url); while (modalStack.length) closeModal(); if (u.hash && u.hash !== location.hash) location.hash = u.hash; else render(); } catch { /* adresse invalide */ }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && dailyShownAt && Date.now() - dailyShownAt > 3600e3) {
    dailyShownAt = 0;
    try { sessionStorage.removeItem(STORY_KEY); } catch {}
    render();
  }
});

// Visite guidée : à la création du compte, puis à la demande depuis « Plus »
let tutoReplay = false, tutoDoneLocal = false;
const needsTuto = s => tutoReplay || (!!s.member && !s.member.tutoSeen && !tutoDoneLocal);
function tutoFinish() {
  const wasReplay = tutoReplay;
  tutoReplay = false; tutoDoneLocal = true;
  if (!wasReplay) store.markTutoSeen().catch(e => console.warn('tutoSeen', e));
  render();
}
{ // balayage gauche / droite entre les écrans
  let x0 = null;
  document.addEventListener('touchstart', e => { x0 = e.target.closest('.tuto') ? e.touches[0].clientX : null; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    const root = document.querySelector('.tuto'); if (!root || Math.abs(dx) < 50) return;
    const i = Number(root.dataset.i) + (dx < 0 ? 1 : -1);
    if (!tutoGo(root, i) && dx < 0) tutoFinish();
  }, { passive: true });
}

// Arrivée dans la ligue : gage du dernier puis pronostic des globes (définitif), avant d'accéder au jeu.
const needsGlobes = (L, s) => !!(L.globes && L.globes.ready && !L.globes.locked && (!L.globes.preds[s.user.uid] || globesIncomplete(L.globes.preds[s.user.uid])) && L.athleteList.length);
const needsGage = L => !L.me?.gage && !L.gage.final;
// Premier mercato : un nouveau joueur constitue son équipe complète avant d'accéder au reste de l'application
const needsTeam = L => !!(L.me && L.mercato.open && !L.mercato.simulated && L.me.firstTeamAt === null && L.athleteList.length);   // même après une revente
function needsOnboarding(L, s) { return !!L.me && (needsGlobes(L, s) || needsGage(L)); }
function onboarding(L, s) {
  if (needsGage(L)) return `<section class="page-head"><div><p class="eyebrow">Bienvenue dans la ligue · étape 1 sur ${needsGlobes(L, s) ? 2 : 1}</p><h1>Le gage du dernier</h1></div></section>
    <div class="card gage-card"><form data-submit="gage" class="stack">${gageFields(null, L.gage.proposals)}<button class="btn primary block" type="submit">Continuer</button></form></div>`;
  return globesOnboarding(L, s.user.uid);
}

// Écran de chargement : 5 cibles qui se blanchissent l'une après l'autre, en boucle (l'appli charge, ce n'est pas bloqué).
// Même balisage que celui écrit dans index.html, pour que l'animation continue sans à-coup d'une étape à l'autre.
function splash(text) {
  return `<div class="center-screen splash"><div class="logo-mark">${icon('target', 34)}</div><div class="load-shots" role="progressbar" aria-label="Chargement">${'<i></i>'.repeat(5)}</div><p class="muted" id="splash-text">${esc(text)}</p></div>`;
}
function showSplash(text) {
  const t = document.getElementById('splash-text');
  if (t && app.querySelector('.center-screen.splash')) { if (t.textContent !== text) t.textContent = text; return; }   // on ne relance pas l'animation
  app.innerHTML = splash(text);
}
function errorScreen(text, withLogout) {
  return `<div class="center-screen"><div class="card narrow"><h2>Oups</h2><p>${esc(text)}</p><div class="row"><button class="btn" onclick="location.reload()">Réessayer</button>${withLogout ? '<button class="btn ghost" data-action="logout">Se déconnecter</button>' : ''}</div></div></div>`;
}

function shell() {
  const s = store.state;
  const L = store.league();
  const tabs = [
    ['accueil', 'Accueil', 'home'], ['equipe', 'Équipe', 'team'],
    ['pronostics', 'Pronos', 'target'], ['resultats', 'Résultats', 'results'], ['classement', 'Classement', 'trophy'],
  ];
  return `
  <div class="page-band" aria-hidden="true"><div class="page-band-bg" style="display:none"></div><div class="page-band-img"></div></div>
  <header class="topbar" id="topbar">
    <a class="brand" href="#/accueil"><span class="brand-name">Le Petit Globe</span><span class="brand-season">${esc(String(L.settings.season).replace('-', '/'))}</span></a>
    <div class="top-actions">
      <button type="button" class="offline-dot" id="offline" hidden data-action="offline-info" title="Hors connexion">Hors ligne</button>
      ${s.mode === 'local' ? '<span class="badge local" title="Données enregistrées uniquement dans ce navigateur">LOCAL</span>' : ''}
      ${s.isAdmin ? `<a class="icon-btn glass" href="#/admin" title="Administration" data-nav="admin">${icon('admin')}</a>` : ''}
    </div>
  </header>
  ${L.isDemo ? `<div class="demo-strip">${icon('info', 15)}<span>Espace <b>démonstration</b> : données fictives, séparées des données officielles.</span></div>` : ''}
  <a id="urgent-strip" class="urgent-strip" hidden href="#/pronostics"></a>
  <button type="button" id="preview-strip" class="preview-strip" hidden data-action="photo-preview-end"></button>
  <main id="main" class="main"></main>
  <button id="update-hint" class="refresh-hint update" hidden data-action="app-update">${icon('refresh', 16)} Nouvelle version — mettre à jour</button>
  <button id="refresh-hint" class="refresh-hint" hidden data-action="force-render">${icon('refresh', 16)} Nouvelles données — actualiser</button>
  <nav class="tabbar" aria-label="Navigation principale">
    ${tabs.map(([id, label, ic]) => `<a href="#/${id}" data-nav="${id}">${icon(ic, 22)}<span>${label}</span></a>`).join('')}
    <button type="button" data-action="more" data-nav="plus">${icon('more', 22)}<span>Plus</span></button>
  </nav>`;
}

// Photo du bandeau : cadrage enregistré par l'administrateur (position, zoom, image personnalisée)
function bandStyles(route) {
  let st = {}; try { st = store.league().settings; } catch {}
  return layerStyles(photoFrame(st, route));
}
function updateShell(r) {
  const more = ['calendrier', 'admin', 'discussion', 'trophees'].includes(r.id);
  // Dernière minute : bandeau rouge sur toutes les pages quand la prochaine course part dans moins d'une heure sans pronostic
  { let u = null, t = 0; try { const L = store.league(); u = L.urgentPred; t = L.now; } catch {}
    const strip = document.getElementById('urgent-strip');
    if (strip) { strip.hidden = !u || r.id === 'pronostics'; if (u) strip.innerHTML = `${icon('clock', 16)}<span class="grow"><b>Pronostic à faire : ${esc(raceTitle(u))}</b> · départ dans ${countdownEl(u.start, t)}</span>${icon('arrow', 16)}`; if (u) strip.setAttribute('href', `#/pronostics/${encodeURIComponent(u.id)}`); } }
  { const ps = document.getElementById('preview-strip'), pv = store.state.photoPreview;
    document.body.classList.toggle('photo-preview', !!pv);
    if (ps) { ps.hidden = !pv; if (pv) { let lb = pv; try { lb = store.league().settings.stageBg?.label || pv; } catch {} ps.innerHTML = `${icon('eye', 15)}<span>Aperçu ${esc(lb)}</span><b>· Terminer</b>`; } } }
  { let n = 0; try { n = store.league().chatUnread; } catch {} const pb = document.querySelector('[data-nav="plus"]'); if (pb) pb.classList.toggle('has-dot', n > 0); }
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === r.id || (r.id === 'mercato' && a.dataset.nav === 'equipe') || (more && a.dataset.nav === 'plus')));
  const off = $('#offline');
  if (off) off.hidden = store.state.online && !store.state.offlineAt;
  document.body.dataset.route = r.id;
  // Thème Championnats du monde : pendant l'étape (ou en aperçu demandé par l'administrateur)
  { let worlds = false; try { const L = store.league(), t = L.now; let preview = false; try { preview = localStorage.getItem('mpb-theme-worlds') === '1'; } catch {}
      worlds = preview || L.stageList.some(st => st.championship && st.first && st.first - 12 * 3600e3 <= t && t <= (st.last || st.first) + 24 * 3600e3); } catch {}
    document.body.classList.toggle('worlds', worlds); document.querySelector('meta[name=theme-color]')?.setAttribute('content', worlds ? '#17120a' : '#0c1620'); }
  { let gate = false; try { const L = store.league(); gate = !r.admin && (needsTuto(store.state) || needsOnboarding(L, store.state) || needsTeam(L)); } catch {} document.body.classList.toggle('gated', gate); }
  const band = document.querySelector('.page-band-img'), bandBg = document.querySelector('.page-band-bg');
  const bs = bandStyles(r.id);
  if (band && band.getAttribute('style') !== bs.img) band.setAttribute('style', bs.img);
  if (bandBg && bandBg.getAttribute('style') !== bs.bg) bandBg.setAttribute('style', bs.bg);
  const { pendingPred: pp, nextRace: nr } = store.league(); const pend = !!pp && pp.id === nr?.id; // point rouge seulement si le prono de la prochaine course manque
  document.querySelectorAll('[data-nav="pronostics"]').forEach(a => a.classList.toggle('has-dot', pend));
  const swPend = !!store.league().stageWinner?.pending;
  document.querySelectorAll('[data-nav="equipe"]').forEach(a => a.classList.toggle('has-dot', swPend));
  document.title = `${r.label} · Le Petit Globe`;
}

// En-tête transparent sur les visuels, opaque après défilement
window.addEventListener('scroll', () => { document.getElementById('topbar')?.classList.toggle('scrolled', window.scrollY > 24); }, { passive: true });

/* ------------------------------------------------------------ Connexion */

// Photo de fond de la page de connexion (choisie par l'administrateur, lue dans public/loginPhoto)
function paintAuthPhoto() {
  const img = document.querySelector('.auth-photo .page-band-img'), bg = document.querySelector('.auth-photo .page-band-bg');
  if (!img) return;
  const lp = store.state.loginPhoto || {};
  const ls = layerStyles(photoFrame({ photoPos: { connexion: lp.pos }, photoZoom: { connexion: lp.zoom }, photoCustom: { connexion: lp.custom } }, 'connexion'));
  if (img.getAttribute('style') !== ls.img) img.setAttribute('style', ls.img);
  if (bg.getAttribute('style') !== ls.bg) bg.setAttribute('style', ls.bg);
}

function authScreen() {
  const local = store.state.mode === 'local';
  return `<div class="auth has-photo">
    <div class="auth-photo" aria-hidden="true"><div class="page-band-bg" style="display:none"></div><div class="page-band-img"></div></div>
    <div class="auth-hero">
      <div class="logo-mark lg">${icon('target', 40)}</div>
      <h1>Le Petit Globe</h1>
      <p>Coupe du monde IBU · saison 2026-2027<br>Ligue privée entre amis</p>
    </div>
    <div class="card auth-card">
      <div class="seg" role="tablist">
        <button class="active" data-action="auth-tab" data-tab="login">Connexion</button>
        <button data-action="auth-tab" data-tab="signup">Créer un compte</button>
      </div>
      <form data-submit="login" class="stack" id="f-login" novalidate>
        <label>E-mail<input name="email" type="email" autocomplete="email" required></label>
        <label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label>
        <button class="btn primary block" type="submit">Se connecter</button>
        <button class="link" type="button" data-action="${local ? 'reset-pw-local' : 'reset-pw'}">Mot de passe oublié ?</button>
      </form>
      <form data-submit="signup" class="stack" id="f-signup" hidden novalidate>
        <label>Pseudo<input name="name" required maxlength="30" placeholder="Affiché dans les classements"></label>
        <label>E-mail<input name="email" type="email" autocomplete="email" required></label>
        <label>Mot de passe<input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
        <label>Code d'invitation de la ligue<input name="code" ${local ? '' : 'required'} placeholder="Fourni par l'administrateur" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false"></label>
        <button class="btn primary block" type="submit">Créer mon compte</button>
      </form>
      ${local ? `<p class="hint">${icon('info', 15)} <b>Mode local</b> : Firebase n'est pas encore configuré. Les comptes et données restent dans ce navigateur. Le premier compte créé devient administrateur.</p>` : ''}
    </div>
  </div>`;
}

function pendingScreen() {
  const s = store.state;
  return `<div class="center-screen"><div class="card narrow stack">
    <h2>Rejoindre la ligue</h2>
    <p>Votre compte <b>${esc(s.user.email)}</b> est créé mais n'est pas encore membre de la ligue.</p>
    <form data-submit="join" class="stack">
      <label>Pseudo<input name="name" required maxlength="30" value="${esc((s.user.email || '').split('@')[0])}"></label>
      <label>Code d'invitation<input name="code" required autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Fourni par l'organisateur"></label>
      <button class="btn primary block">Rejoindre</button>
    </form>
    <details class="hint"><summary>Vous êtes l'organisateur ?</summary>
      <p>Ajoutez-vous comme administrateur dans la console Firebase (Realtime Database) : créez le nœud <code>admins/${esc(s.user.uid)}</code> avec la valeur <code>true</code>, puis rechargez la page.</p>
      <p>Votre identifiant (UID) : <code class="sel">${esc(s.user.uid)}</code></p>
      <p class="keep small">Diagnostic : administrateur ${s.isAdmin ? 'détecté ✅' : 'non détecté ❌'}${s.errors.length ? ` · erreurs : ${s.errors.map(e => esc(e.where + ' : ' + e.message)).join(' ; ')}` : ''}</p>
      <button type="button" class="btn sm" data-action="retry-admin">Vérifier et créer mon profil admin</button>
    </details>
    ${s.memberError ? `<p class="error-text">${esc(errorMessage(s.memberError))}</p>` : ''}
    <button class="btn ghost" data-action="logout">Se déconnecter</button>
  </div></div>`;
}

// Mon profil : pseudo et photo, visibles par tous les joueurs (classements, équipes)
function openProfile() {
  const me = store.state.member || {};
  let photo; // undefined : inchangée, null : retirée, sinon nouvelle image
  const cur = () => (photo === undefined ? me.photo : photo) || null;
  const paint = wrap => {
    const name = wrap.querySelector('[name=name]').value.trim() || me.name;
    wrap.querySelector('.pf-av').innerHTML = userAvatar({ name, photo: cur() }, 112);
    wrap.querySelector('[data-action="pf-remove"]').hidden = !cur();
    wrap.querySelector('.pf-pick span').textContent = cur() ? 'Changer la photo' : 'Ajouter une photo';
  };
  openModal(`<h2>Mon profil</h2>
    <form data-submit="profile" class="stack">
      <div class="profile-edit"><div class="pf-av"></div>
        <div class="row gap-s"><label class="btn ghost pf-pick">${icon('upload', 16)} <span>Ajouter une photo</span><input type="file" accept="image/*" id="pf-file" hidden></label>
        <button type="button" class="btn ghost" data-action="pf-remove" hidden>Retirer la photo</button></div></div>
      <label>Pseudo<input name="name" maxlength="40" required autocomplete="nickname" value="${esc(me.name || '')}"></label>
      <p class="keep muted small">Votre pseudo et votre photo sont visibles par les joueurs de la ligue.</p>
      <button type="button" class="more-item ntf-entry" data-action="notif-open">${icon('bell', 22)}<span><b>Notifications</b><small>${esc(notifStatusText())}</small></span>${icon('chevron', 18)}</button>
      <button class="btn primary block">Enregistrer</button>
    </form>`, {
    mount: wrap => {
      paint(wrap);
      wrap.querySelector('[name=name]').addEventListener('input', () => paint(wrap));
      wrap.querySelector('#pf-file').addEventListener('change', async e => {
        const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
        try { photo = await squareThumb(file); paint(wrap); } catch (err) { toast(err.message, 'error'); }
      });
    },
    actions: { 'pf-remove': el => { photo = null; paint(el.closest('.modal-wrap')); } },
    submits: { profile: (f, fd, btn) => run(async () => { await store.saveProfile({ name: fd.get('name'), photo }); closeModal(); }, 'Profil enregistré.', btn) },
  }, { sheet: true });
}

let previewBack = null;   // stade regardé depuis Photos des étapes (pour y revenir)
const globalActions = {
  'open-daily': (el, c) => openStory(c, { start: 'tir' }),
  'wrapped-open': (el, c) => openWrapped(c),
  // Photos des étapes > Voir : la vraie page d'accueil ou la vraie pop-up, avec les photos de ce stade
  'photo-preview': (el, c) => {
    if (!c.state.isAdmin) return;
    store.setPhotoPreview(el.dataset.k);
    if (el.dataset.w === 'home') { previewBack = el.dataset.k; location.hash = '#/accueil'; return; }
    const depth = modalStack.length;
    openStory({ ...c, L: store.league() }, { manual: true });
    const mo = new MutationObserver(() => { if (modalStack.length <= depth) { mo.disconnect(); store.setPhotoPreview(null); } });
    mo.observe(document.body, { childList: true });
  },
  // Retour dans l'admin au niveau du stade regardé, pas en haut de la page
  'photo-preview-end': () => {
    const k = previewBack; previewBack = null;
    store.setPhotoPreview(null); location.hash = '#/admin';
    if (!k) return;
    let n = 0; const find = () => { const el = document.querySelector(`.ps-stage[data-stage="${CSS.escape(k)}"]`); if (el) el.scrollIntoView({ block: 'center' }); else if (n++ < 20) setTimeout(find, 100); };
    setTimeout(find, 150);
  },
  // Photo de la fenêtre « Aujourd'hui » réglable depuis la fenêtre elle-même ; l'en-tête est rafraîchi après l'enregistrement
  'daily-photo-edit': (el, c) => {
    if (!c.state.isAdmin) return;
    const refresh = () => { const h = document.querySelector('.sty-photo'); if (!h) return; const t = document.createElement('div'); t.innerHTML = storyPhotoHtml(store.league()); h.replaceWith(t.firstElementChild); };
    const depth = modalStack.length;
    // Pendant la semaine d'une étape qui a sa photo, c'est elle qui est affichée : on règle donc celle-là.
    const bg = store.league().settings.stageBg;
    if (bg) openPhotoEditor('stage:' + bg.key + '--popup', c, bg.label + ' · Pop-up'); else openPhotoEditor('aujourdhui', c);
    const mo = new MutationObserver(() => { if (modalStack.length <= depth) { mo.disconnect(); setTimeout(refresh, 100); } });
    mo.observe(document.body, { childList: true });
  },
  'reglage-open': (el, c) => { closeModal(); if (c.L?.me) openModal(reglageSheetHtml(c.L), dailyHandlers(c), { full: true }); },
  'tir-practice-open': (el, c) => { if (c.state.isAdmin) openModal(practiceSheetHtml(), dailyHandlers(c), { full: true }); },
  'ski-demo-open': (el, c) => { if (c.state.isAdmin) openModal(skiIntroHtml(), skiHandlers(c), { full: true }); },
  logout: async () => { while (modalStack.length) closeModal(); if (await confirmBox('Se déconnecter de la ligue ?', { ok: 'Se déconnecter' })) store.auth.signOut(); },
  'modal-close': () => closeModal(),
  'mercato-popup-go': () => { closeModal(); go('mercato'); },
  'retry-admin': (el) => run(() => store.retryAdminProfile(), 'Profil administrateur créé.', el).then(() => { shellKey = null; render(); }),
  more: (el, c) => {
    const s = store.state;
    const item = (href, ic, label, sub) => `<a class="more-item" href="${href}" data-action="more-go">${icon(ic, 22)}<span><b>${label}</b><small>${sub}</small></span>${icon('chevron', 18)}</a>`;
    const me = s.member || {};
    openModal(`<h2>Plus</h2><div class="more-list">
      ${item('#/calendrier', 'calendar', 'Calendrier', 'Toutes les courses de la saison')}
      ${item('#/trophees', 'trophy', 'Trophées', 'Le palmarès de la saison')}
      ${item('#/discussion', 'chat', `Discussion${c.L?.chatUnread ? ` <span class="count-dot">${c.L.chatUnread}</span>` : ''}`, 'Le fil de la ligue')}
      <button class="more-item" data-action="tuto-replay">${icon('info', 22)}<span><b>Comment ça marche</b><small>Le jeu expliqué en quelques écrans</small></span>${icon('chevron', 18)}</button>
      ${s.isAdmin ? item('#/admin', 'admin', 'Administration', 'Ligue, biathlètes, résultats, barèmes') : ''}
      <div class="more-item theme-row">${icon('moon', 22)}<span><b>Thème</b><small>Auto suit l'iPhone</small></span><div class="theme-seg">${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, l]) => `<button type="button" class="${themePref() === k ? 'active' : ''}" data-action="theme-set" data-theme="${k}">${l}</button>`).join('')}</div></div>
      <button class="more-item" data-action="profile-open">${userAvatar(me, 40)}<span><b>${esc(me.name || 'Mon profil')}</b><small>Pseudo, photo et notifications</small></span>${icon('chevron', 18)}</button>
      <button class="more-item danger" data-action="logout">${icon('logout', 22)}<span><b>Se déconnecter</b><small>${esc(s.user?.email || '')}</small></span></button>
    </div>`, {}, { sheet: true });
  },
  'theme-set': el => {
    setTheme(el.dataset.theme);
    el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === el));
    haptic();
  },
  'profile-open': () => { closeModal(); openProfile(); },
  'notif-open': (el, c) => { closeModal(); openNotifications(c); },
  'tuto-next': el => { const root = el.closest('.tuto'); if (!tutoGo(root, Number(root.dataset.i) + 1)) tutoFinish(); },
  'tuto-done': () => tutoFinish(),
  'tuto-replay': () => { closeModal(); tutoReplay = true; render(); },
  'more-go': el => { closeModal(); location.hash = el.getAttribute('href'); },
  'app-update': () => { if (updateTo) reloadTo(updateTo); },
  // Pastille « Hors ligne » : la date de la copie affichée s'obtient en la touchant
  'offline-info': () => { const oa = store.state.offlineAt;
    toast(oa ? `Hors ligne : données du ${new Date(oa).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Vos pronostics partiront au retour du réseau.` : 'Hors ligne : vos pronostics partiront au retour du réseau.'); },
  'force-render': () => { document.activeElement?.blur(); document.querySelectorAll('form[data-dirty]').forEach(f => delete f.dataset.dirty); render(); },
  'auth-tab': el => {
    document.querySelectorAll('[data-action="auth-tab"]').forEach(b => b.classList.toggle('active', b === el));
    $('#f-login').hidden = el.dataset.tab !== 'login';
    $('#f-signup').hidden = el.dataset.tab !== 'signup';
  },
  'reset-pw-local': () => {
    const accounts = store.auth.localAccounts?.() || [];
    const email = $('#f-login [name=email]')?.value.trim() || accounts[0] || '';
    openModal(`<h2>Nouveau mot de passe</h2>
      <p class="muted small howto">Mode local : les comptes sont enregistrés sur cet appareil. Choisissez un nouveau mot de passe pour votre compte.</p>
      <form data-submit="reset-pw-local" class="stack">
        <label>E-mail du compte<input name="email" type="email" list="local-accounts" value="${esc(email)}" required></label>
        <datalist id="local-accounts">${accounts.map(a => `<option value="${esc(a)}">`).join('')}</datalist>
        ${accounts.length ? `<p class="muted small">Comptes sur cet appareil : ${accounts.map(esc).join(', ')}</p>` : ''}
        <label>Nouveau mot de passe<input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
        <button class="btn primary block">Enregistrer et se connecter</button>
      </form>`, {
      submits: { 'reset-pw-local': (f, fd, btn) => run(async () => { await store.auth.localReset(fd.get('email'), fd.get('password')); closeModal(); }, 'Mot de passe modifié.', btn) },
    }, { sheet: true });
  },
  'reset-pw': async () => {
    const email = $('#f-login [name=email]').value.trim();
    if (!email) return toast('Saisissez d\'abord votre e-mail.', 'error');
    await run(() => store.auth.reset(email), 'E-mail de réinitialisation envoyé.');
  },
};

const globalSubmits = {
  globes: submitGlobes,
  gage: (f, fd, btn) => run(() => store.saveGage(gageFromForm(fd)), 'Gage enregistré.', btn),
  login: (f, fd, btn) => run(() => store.auth.signIn(fd.get('email').trim(), fd.get('password')), null, btn),
  signup: (f, fd, btn) => {
    if (fd.get('password').length < 6) return toast('Mot de passe : 6 caractères minimum.', 'error');
    if (!fd.get('name').trim()) return toast('Choisissez un pseudo.', 'error');
    return run(async () => {
      try { await store.auth.signUp(fd.get('email').trim(), fd.get('password'), fd.get('name'), fd.get('code')); }
      catch (e) { if (store.state.user) throw new Error('Compte créé, mais le code d\'invitation est refusé. Vérifiez-le ci-dessous.'); throw e; }
    }, null, btn);
  },
  join: (f, fd, btn) => run(() => store.joinLeague(fd.get('name'), fd.get('code')), 'Bienvenue dans la ligue !', btn).then(() => { shellKey = null; render(); }),
};

function handlersFor(kind) {
  const top = modalStack[modalStack.length - 1];
  const view = route().r.view;
  return [top?.handlers?.[kind], view?.[kind], kind === 'actions' ? globalActions : globalSubmits];
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const name = el.dataset.action;
  for (const h of handlersFor('actions')) {
    if (h && h[name]) { e.preventDefault(); h[name](el, ctx(), e); return; }
  }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-submit]');
  if (!f) return;
  e.preventDefault();
  const name = f.dataset.submit;
  delete f.dataset.dirty;
  const btn = f.querySelector('button[type=submit], button:not([type])');
  for (const h of handlersFor('submits')) {
    if (h && h[name]) { h[name](f, new FormData(f), btn, ctx()); return; }
  }
});
document.addEventListener('input', e => {
  const f = e.target.closest('#main form');
  if (f && !f.hasAttribute('data-live')) f.dataset.dirty = '1';
});
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !isEditing()) render(); }, 80));

// Comptes à rebours en direct
setInterval(() => {
  const t = store.now();
  document.querySelectorAll('[data-countdown]').forEach(el => {
    const target = Number(el.dataset.countdown);
    el.textContent = target > t ? countdown(target, t) : 'Départ !';
  });
}, 1000);

// Mise à jour automatique : dès qu'une nouvelle version est publiée, l'application se recharge d'elle-même
// (navigateur comme icône sur l'écran d'accueil), sans avoir à renvoyer le lien.
const APP_VERSION = new URL(import.meta.url).searchParams.get('v') || '';
let updateTo = null, updateChecked = false;
async function checkUpdate() {
  if (!APP_VERSION || !/^https?:/.test(location.protocol)) { if (!updateChecked) { updateChecked = true; scheduleRender(); } return; }
  const first = !updateChecked;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const v = String((await r.json()).v || '');
    if (v && v !== APP_VERSION) { updateTo = v; if (first) { if (!reloadTo(v)) updateTo = null; } else applyUpdate(); }
  } catch {} finally { if (first) { updateChecked = true; scheduleRender(); } }
}
function applyUpdate() {
  if (!updateTo) return;
  // On n'interrompt pas une saisie ni une fenêtre ouverte : le bandeau propose alors d'actualiser.
  if (isEditing() || modalStack.length) { const h = $('#update-hint'); if (h) h.hidden = false; return; }
  reloadTo(updateTo);
}
function reloadTo(v) {
  // Paramètre ?v= dans l'adresse : force l'iPhone à ignorer une page d'accueil gardée en cache.
  let tries = 0; try { tries = Number(sessionStorage.getItem('mpb-upd-' + v)) || 0; sessionStorage.setItem('mpb-upd-' + v, String(tries + 1)); } catch {}
  if (tries >= 1) return false; // déjà essayé : on évite toute boucle de rechargement
  const u = new URL(location.href); u.searchParams.set('v', v);
  location.replace(u.toString());
  return true;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
window.addEventListener('pageshow', e => { if (e.persisted) checkUpdate(); });
window.addEventListener('focus', () => checkUpdate());
setInterval(checkUpdate, 5 * 60e3);
checkUpdate(); // dès le lancement, avant la fenêtre « Aujourd'hui »
setTimeout(() => { if (!updateChecked) { updateChecked = true; scheduleRender(); } }, 4000); // réseau lent : on n'attend pas plus

// Changement de page : affichage direct, sans glissé ni fondu (déc. 2026, demande de Benjamin)
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // le navigateur ne rejoue pas d'ancien défilement avant notre rendu
window.addEventListener('hashchange', () => { while (modalStack.length) closeModal(); render(); });

// Tirer vers le bas en haut de la page : recharge l'application (dernière version et données fraîches)
pullToRefresh({
  canStart: e => !modalStack.length && !document.getElementById('tuto-layer') && !!document.getElementById('main') && !e.target.closest('input, textarea, select'),
  onRefresh: () => location.reload(),
});

// Hors connexion : le service worker garde une copie des fichiers de l'app pour l'ouvrir sans réseau
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname)) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e)));
}
store.onChange(scheduleRender);
// Pronostics faits hors connexion, envoyés au retour du réseau
store.onChange(() => {
  const n = store.state.pendingNotice; if (!n) return;
  store.state.pendingNotice = null;
  if (n.sent.length) toast(n.sent.length > 1 ? `Réseau revenu : ${n.sent.length} pronostics envoyés.` : 'Réseau revenu : pronostic envoyé.');
  if (n.late.length) toast(n.late.length > 1 ? `${n.late.length} pronostics n'ont pas pu partir avant le départ de la course.` : 'Pronostic non envoyé : la course était déjà partie au retour du réseau.', 'error');
});
render();
store.boot();
