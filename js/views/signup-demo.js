// Démo du parcours d'un nouveau joueur, pour l'administrateur : création du compte, visite guidée,
// gage, gros globe et première équipe. Tout se passe dans cette fenêtre : aucun compte n'est créé,
// rien n'est enregistré. Chaque étape peut être passée sans rien remplir.
import { esc, fmtM } from '../core/utils.js';
import { icon, avatar, flag, gageFields } from '../ui.js';
import { tutorialHtml, tutoGo } from './tutorial.js';
import { globesOnboarding } from './predictions.js';

const STEPS = [
  { k: 'compte', t: 'Création du compte' },
  { k: 'tuto', t: 'Visite guidée' },
  { k: 'gage', t: 'Gage du dernier' },
  { k: 'globes', t: 'Gros globe' },
  { k: 'equipe', t: 'Première équipe' },
  { k: 'fin', t: 'Arrivée dans le jeu' },
];

let S = null; // état de la démo (étape, équipe simulée, filtre)

export function openSignupDemo(L) {
  close();
  S = { i: 0, L, team: [], g: 'M' };
  const el = document.createElement('div');
  el.id = 'signup-demo';
  el.className = 'sd';
  document.body.appendChild(el);
  document.body.classList.add('no-scroll');
  // Les clics, saisies et balayages restent dans la démo : aucune action réelle de l'application n'est déclenchée.
  for (const ev of ['click', 'submit', 'input', 'change', 'touchstart', 'touchend']) el.addEventListener(ev, e => { e.stopPropagation(); handle(e); });
  document.addEventListener('keydown', onKey);
  paint();
}

function close() {
  document.getElementById('signup-demo')?.remove();
  document.removeEventListener('keydown', onKey);
  if (!document.querySelector('.modal-wrap')) document.body.classList.remove('no-scroll');
  S = null;
}
const onKey = e => { if (e.key === 'Escape') close(); };

function goStep(i) {
  S.i = Math.max(0, Math.min(STEPS.length - 1, i));
  paint();
}

function paint() {
  const el = document.getElementById('signup-demo');
  if (!el || !S) return;
  const st = STEPS[S.i], last = S.i === STEPS.length - 1;
  el.dataset.step = st.k;
  el.innerHTML = `<div class="sd-bar">
      <button class="sd-btn" data-sd="prev" ${S.i ? '' : 'disabled'} aria-label="Étape précédente">${icon('chevron', 18)}</button>
      <div class="sd-title"><span class="badge demo">DÉMO</span><b>${esc(st.t)}</b><small>Étape ${S.i + 1} sur ${STEPS.length} · rien n'est enregistré</small></div>
      ${last ? '' : `<button class="sd-btn sd-skip" data-sd="next">Passer</button>`}
      <button class="sd-btn" data-sd="close" aria-label="Fermer la démo">${icon('close', 18)}</button>
    </div>
    <div class="sd-dots">${STEPS.map((s, k) => `<button data-sd="goto" data-i="${k}" class="${k === S.i ? 'on' : k < S.i ? 'past' : ''}" aria-label="${esc(s.t)}"></button>`).join('')}</div>
    <div class="sd-body">${body(st.k)}</div>`;
  el.querySelector('.sd-body').scrollTop = 0;
  if (st.k === 'tuto') tutoGo(el.querySelector('.tuto'), 0);
}

function body(k) {
  const L = S.L;
  if (k === 'compte') return `<div class="auth sd-auth">
    <div class="auth-hero"><div class="logo-mark lg">${icon('target', 40)}</div><h1>Le Petit Globe</h1><p>Coupe du monde IBU · saison ${esc(String(L.settings.season || ''))}<br>Ligue privée entre amis</p></div>
    <div class="card auth-card">
      <div class="seg"><button type="button">Connexion</button><button type="button" class="active">Créer un compte</button></div>
      <form data-sd-form="next" class="stack" novalidate>
        <label>Pseudo<input name="name" maxlength="30" placeholder="Affiché dans les classements" autocomplete="off"></label>
        <label>E-mail<input name="email" type="email" autocomplete="off"></label>
        <label>Mot de passe<input name="password" type="password" autocomplete="off"></label>
        <label>Code d'invitation de la ligue<input name="code" placeholder="Fourni par l'administrateur" autocomplete="off"></label>
        <button class="btn primary block" type="submit">Créer mon compte</button>
      </form>
      <p class="hint">${icon('info', 15)} Démo : les champs peuvent rester vides, aucun compte n'est créé.</p>
    </div></div>`;
  if (k === 'tuto') return tutorialHtml(L, false);
  if (k === 'gage') return `<div class="onboard"><section class="page-head"><div><p class="eyebrow">Bienvenue dans la ligue · étape 1 sur 2</p><h1>Le gage du dernier</h1></div></section>
    <div class="card gage-card"><form data-sd-form="next" class="stack">${gageFields(null, L.gage?.proposals || [])}<button class="btn primary block" type="submit">Continuer</button></form></div></div>`;
  if (k === 'globes') return `<div class="onboard">${globesOnboarding(L, '__demo__').replace('data-submit="globes"', 'data-sd-form="next"')}</div>`;
  if (k === 'equipe') return teamHtml(L);
  return `<div class="onboard sd-end"><div class="card stack">
    <div class="logo-mark lg">${icon('check', 36)}</div>
    <h1>C'est parti !</h1>
    <p>Le joueur arrive sur l'<b>accueil</b>. La fenêtre <b>« Aujourd'hui »</b> s'ouvre avec la prochaine étape, son classement et le tir du jour.</p>
    <p class="muted small keep">Ensuite, il ne revoit plus ces écrans. La visite guidée reste disponible dans Plus → Comment ça marche.</p>
    <div class="row wrap gap-s"><button class="btn ghost" data-sd="restart">${icon('refresh', 16)} Recommencer</button><button class="btn primary" data-sd="close">Fermer la démo</button></div>
  </div></div>`;
}

// Premier mercato simulé : on recrute dans une liste, l'équipe n'existe que dans la démo.
function teamHtml(L) {
  const st = L.settings, budget0 = Number(st.initialBudget ?? 100);
  const picked = S.team.map(id => ({ id, ...L.athletes[id] })).filter(a => a.name);
  const spent = picked.reduce((s, a) => s + Number(a.price || 0), 0), budget = budget0 - spent;
  const men = picked.filter(a => a.gender === 'M').length, women = picked.filter(a => a.gender === 'F').length;
  const total = st.maxMen + st.maxWomen, full = men === st.maxMen && women === st.maxWomen;
  const list = L.athleteList.filter(a => a.gender === S.g && a.active !== false).sort((a, b) => b.price - a.price);
  const rows = list.length ? list.map(a => {
    const own = S.team.includes(a.id);
    const max = a.gender === 'M' ? st.maxMen : st.maxWomen, cnt = a.gender === 'M' ? men : women;
    const can = own || (cnt < max && Number(a.price) <= budget + 1e-9);
    return `<div class="ath-row ${own ? 'owned' : ''}"><div class="ath-main">${avatar(a, 44)}
        <span class="grow"><b>${esc(a.name)}</b><span class="muted small">${flag(a.nation)} ${esc(a.nation)}</span></span>
        <span class="right price"><b>${fmtM(a.price)}</b></span></div>
      <div class="ath-btn"><button class="btn sm ${own ? 'ghost' : 'primary'}" data-sd="pick" data-id="${esc(a.id)}" ${can ? '' : 'disabled'}>${own ? 'Retirer' : 'Recruter'}</button></div></div>`;
  }).join('') : '<p class="muted">Aucun biathlète saisi pour l\'instant.</p>';
  return `<div class="onboard"><section class="page-head"><div><p class="eyebrow">Mercato</p><h1>Recrutement</h1></div></section>
    <div class="card first-team"><h2>Bienvenue ! Composez votre équipe</h2>
      <p>Recrutez <b>${st.maxMen} hommes et ${st.maxWomen} femmes</b> avec votre budget pour accéder au reste de l'application.</p>
      <div class="ft-bar"><span style="width:${Math.round((men + women) / total * 100)}%"></span></div>
      <p class="muted small keep">${men}/${st.maxMen} hommes · ${women}/${st.maxWomen} femmes · budget restant ${fmtM(budget)}</p>
      ${full ? '<button class="btn primary block" data-sd="next">Valider mon équipe</button>' : `<p class="muted small keep">Tant que l'équipe n'est pas complète, le joueur reste sur cette page. Ici, « Passer » permet d'aller à la suite.</p>`}
    </div>
    <div class="seg sm">${[['M', 'Hommes'], ['F', 'Femmes']].map(([v, l]) => `<button type="button" class="${S.g === v ? 'active' : ''}" data-sd="g" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="ath-list">${rows}</div></div>`;
}

let x0 = null;
function handle(e) {
  if (!S) return;
  if (e.type === 'touchstart') { x0 = e.target.closest('.tuto') ? e.touches[0].clientX : null; return; }
  if (e.type === 'touchend') {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    const root = document.querySelector('#signup-demo .tuto'); if (!root || Math.abs(dx) < 50) return;
    if (!tutoGo(root, Number(root.dataset.i) + (dx < 0 ? 1 : -1)) && dx < 0) goStep(S.i + 1);
    return;
  }
  if (e.type === 'submit') { e.preventDefault(); goStep(S.i + 1); return; }
  if (e.type !== 'click') return;
  const t = e.target.closest('[data-sd], [data-action]');
  if (!t) return;
  if (t.tagName === 'A') e.preventDefault();
  const a = t.dataset.sd, act = t.dataset.action;
  if (act === 'tuto-next') { const root = t.closest('.tuto'); if (!tutoGo(root, Number(root.dataset.i) + 1)) goStep(S.i + 1); return; }
  if (act === 'tuto-done') return goStep(S.i + 1);
  if (a === 'close') return close();
  if (a === 'prev') return goStep(S.i - 1);
  if (a === 'next') return goStep(S.i + 1);
  if (a === 'goto') return goStep(Number(t.dataset.i));
  if (a === 'restart') { S.team = []; return goStep(0); }
  if (a === 'g') { S.g = t.dataset.v; return paint(); }
  if (a === 'pick') {
    const id = t.dataset.id;
    S.team = S.team.includes(id) ? S.team.filter(x => x !== id) : [...S.team, id];
    const sc = document.querySelector('#signup-demo .sd-body')?.scrollTop || 0;
    paint();
    const b = document.querySelector('#signup-demo .sd-body'); if (b) b.scrollTop = sc;
  }
}
