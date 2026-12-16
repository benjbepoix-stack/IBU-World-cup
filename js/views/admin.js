// Espace administrateur : ligue (réglages, barèmes), joueurs, calendrier, résultats, biathlètes, mercato, contenu (actualités, photos), outils.
import { esc, fmtM, fmtPts, fmtDate, fmtDateTime, toLocalInput, fromLocalInput, normName, download, values, num, round1, homeStage, venueKey, stageVenue } from '../core/utils.js';
import { FORMATS, GENDERS, NATIONS, STATUSES, SCORING_LABELS, REWARD_LABELS, DEFAULT_SCORING, DEFAULT_REWARDS, seasonShort, nextSeason } from '../core/defaults.js';
import { icon, avatar, flag, formatTag, genderTag, raceTitle, raceStatus, empty, demoBadge } from '../ui.js';
import { isRelay, legsOf, analyze, relayMembers } from '../core/scoring.js';
import { DATASETS } from '../core/store.js';
import { PHOTOS } from '../config/photos.js';
import { photoFrame, layerStyles, shrinkImage, bakeFrame, recompress, POPUP_SUFFIX } from '../core/photo-frame.js';
import { openSignupDemo } from './signup-demo.js';
import { openWrapped } from './wrapped.js';
import { trophies } from './trophies.js';
import { openPhotoLive } from './photo-live.js';

// Photos des onglets : vignettes + éditeur plein écran (un doigt pour déplacer, deux doigts pour zoomer)
function photoCard(L) {
  // Les photos de l'accueil et de la pop-up se règlent stade par stade (Photos des étapes)
  const rows = Object.entries(PHOTOS.tabs || {}).filter(([k]) => k !== 'accueil' && k !== 'aujourdhui').map(([k, t]) => {
    const f = photoFrame(L.settings, k, { base: true }), ls = layerStyles(f);
    const z = Math.round(f.z * 100);
    return `<button type="button" class="pp-prev" data-action="photo-edit" data-k="${k}" aria-label="Régler la photo ${esc(t.label || k)}">
      <div class="pp-bg" style="${ls.bg}"></div><div class="pp-img" style="${ls.img}"></div>
      <span class="pp-label">${esc(t.label || k)}</span><span class="pp-z">${f.custom ? 'Photo perso · ' : ''}${z} %</span>
      <span class="pp-edit">${icon('edit', 15)} Régler</span></button>`;
  }).join('');
  return `<div class="card"><div class="card-head"><h2>Photos des onglets</h2></div>
    <p class="muted small keep">Inclut la photo du <b>menu Administration</b> et celle de la <b>page de connexion</b>. L'accueil et la pop-up se règlent dans <b>Photos des étapes</b>, plus bas.</p>
    <p class="muted small howto">Touchez une photo : elle s'ouvre <b>sur la vraie page</b>, avec l'en-tête et le contenu par-dessus. <b>Un doigt</b> pour la déplacer, <b>deux doigts</b> pour zoomer ou élargir. Vous pouvez aussi <b>changer l'image</b>. Quand la photo est élargie, ses bords se fondent dans un flou de ses propres couleurs.</p>
    <div class="pp-list">${rows}</div></div>`;
}

// Photos des étapes : deux par stade (accueil, pop-up) ; pendant la semaine de l'étape, elles remplacent les photos habituelles.
function stagePhotoCard(L) {
  const seen = new Set(), curSt = homeStage(L.stageList, L.now), cur = venueKey(curSt);
  let nextShown = false;
  const tile = (k, name, what) => {
    const f = photoFrame(L.settings, 'stage:' + k), ls = layerStyles(f);
    const popup = k.endsWith(POPUP_SUFFIX), base = popup ? k.slice(0, -POPUP_SUFFIX.length) : k;
    return `<button type="button" class="pp-prev ${f.custom ? '' : 'pp-empty'}" data-action="photo-edit" data-k="stage:${esc(k)}" data-label="${esc(name)} · ${what}" aria-label="Photo ${what} de l'étape ${esc(name)}">
      <div class="pp-bg" style="${ls.bg}"></div><div class="pp-img" style="${ls.img}"></div>
      <span class="pp-label">${what}</span>${f.custom ? `<span class="pp-see" data-action="photo-preview" data-k="${esc(base)}" data-w="${popup ? 'popup' : 'home'}" role="button" aria-label="Voir le rendu réel">${icon('eye', 14)} Voir</span>` : ''}
      <span class="pp-edit">${icon(f.custom ? 'edit' : 'upload', 15)} ${f.custom ? 'Régler' : 'Ajouter'}</span></button>`;
  };
  const rows = L.stageList.filter(s => { const k = venueKey(s); if (!k || seen.has(k)) return false; seen.add(k); return true; }).map(s => {
    const k = venueKey(s), name = stageVenue(s);
    const when = s.first ? fmtDate(s.first, { day: 'numeric', month: 'short' }) : '';
    // l'accueil passe à l'étape suivante 6 h après la dernière course de l'étape en cours
    const from = curSt?.last ? curSt.last + 6 * 3600e3 : 0, soon = k !== cur && curSt && s.first > curSt.first && from > L.now && !nextShown && (nextShown = true);
    return `<div class="ps-stage" data-stage="${esc(k)}"><p class="ps-head"><b>${esc(name)}</b>${s.country ? ' ' + flag(s.country) : ''}${when ? `<span class="muted small"> · ${esc(when)}</span>` : ''}${k === cur ? ' <span class="ps-now">Cette semaine</span>' : ''}${soon ? ` <span class="muted small">· affichée dès ${esc(fmtDateTime(from))}</span>` : ''}</p>
      <div class="pp-list">${tile(k, name, 'Accueil')}${tile(k + POPUP_SUFFIX, name, 'Pop-up')}</div></div>`;
  }).join('');
  return `<div class="card"><div class="card-head"><h2>Photos des étapes</h2></div>
    <p class="muted small keep">Deux photos par stade : une pour la <b>page d'accueil</b>, une pour la <b>1re page de la pop-up</b>. L'accueil passe aux photos d'un stade <b>6 h après la dernière course de l'étape précédente</b>, en même temps que son texte ; la pop-up suit le stade de la prochaine course. Sans photo de pop-up, la pop-up reprend la photo d'accueil du stade.</p>
    ${rows || '<p class="muted small">Aucune étape au calendrier pour l\'instant.</p>'}</div>`;
}

// Brouillon du réglage en cours : il vit ici, pas dans la page, pour qu'aucune actualisation ne le remette à zéro.
let pe = null;
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function bandRatio(k) {
  const w = window.innerWidth || 390, h = window.innerHeight || 844;
  if (k.startsWith('stage:')) k = k.endsWith(POPUP_SUFFIX) ? 'aujourdhui' : 'accueil';
  // Pop-up : carte arrondie de la 1re page (.v-duel .sty-banner : largeur ≤ 440 px, hauteur 0,72 × largeur, au plus 36 % de l'écran)
  if (k === 'aujourdhui') { const r = document.querySelector('.sty-banner')?.getBoundingClientRect(); if (r?.width) return `${Math.round(r.width)} / ${Math.round(r.height)}`;
    const cw = Math.min(w - 40, 440); return `${Math.round(cw)} / ${Math.round(Math.min(cw * 0.72, h * 0.36))}`; }
  const bandH = k === 'connexion' ? Math.min(h, 980) : k === 'accueil' ? Math.min(h * 0.62, 640) : (document.querySelector('.page-band')?.getBoundingClientRect().height || 340);
  return `${Math.round(w)} / ${Math.round(bandH)}`;
}
const fmtLabel = k => {
  const kk = k.startsWith('stage:') ? (k.endsWith(POPUP_SUFFIX) ? 'aujourdhui' : 'accueil') : k;
  return kk === 'aujourdhui' ? '<b>carte de la pop-up</b> (plus large que haute)' : kk === 'accueil' || kk === 'connexion' ? '<b>écran entier du téléphone</b> (vertical)' : '<b>bandeau en haut de la page</b>';
};
function editorHtml(L) {
  const t = PHOTOS.tabs[pe.k] || {}, stage = pe.k.startsWith('stage:');
  return `<div class="pe">
    <div class="pe-head"><h2>${stage ? 'Étape' : 'Photo'} · ${esc(pe.label || t.label || pe.k)}</h2><p class="muted small howto">Un doigt : déplacer · deux doigts : zoomer</p>
      <p class="pe-format">${icon('info', 14)} Le cadre a le format réel : ${fmtLabel(pe.k)}</p></div>
    <div class="pe-stage" style="aspect-ratio:${bandRatio(pe.k)};--ar:${(([a, b]) => (a / b).toFixed(4))(bandRatio(pe.k).split('/').map(Number))}"><div class="pe-bg"></div><div class="pe-img"></div><div class="pe-shade ${pe.k === 'accueil' || pe.k === 'connexion' || (stage && !pe.k.endsWith(POPUP_SUFFIX)) ? 'home' : ''}"></div>
      <div class="pe-frame"></div></div>
    <div class="pe-zoom"><button type="button" class="btn ghost" data-action="pe-z" data-d="-1" aria-label="Élargir">−</button>
      <input type="range" min="50" max="300" step="1" id="pe-range" aria-label="Zoom"><b id="pe-zv"></b>
      <button type="button" class="btn ghost" data-action="pe-z" data-d="1" aria-label="Zoomer">+</button></div>
    <div class="pe-tools">
      <label class="btn ghost">${icon('upload', 16)} Changer l'image<input type="file" accept="image/*" id="pe-file" hidden></label>
      <button type="button" class="btn ghost" data-action="pe-reset">Cadrage d'origine</button>
      <button type="button" class="btn ghost" data-action="pe-orig" id="pe-orig" ${pe.src ? '' : 'hidden'}>${stage ? 'Retirer la photo' : 'Photo d\'origine'}</button>
    </div>
    <div class="row end gap-s"><button type="button" class="btn ghost" data-action="modal-close">Annuler</button><button type="button" class="btn primary" data-action="pe-save">Enregistrer</button></div>
  </div>`;
}
function editorMount(wrap, L) {
  const stage = wrap.querySelector('.pe-stage'), img = wrap.querySelector('.pe-img'), bg = wrap.querySelector('.pe-bg');
  const range = wrap.querySelector('#pe-range'), zv = wrap.querySelector('#pe-zv');
  let nat = null; // taille réelle de l'image pour un déplacement au doigt près
  const loadNat = () => { nat = null; const f = photoFrame(L.settings, pe.k, { draft: pe }); if (!f.src) return; const i = new Image(); i.onload = () => { nat = { w: i.naturalWidth, h: i.naturalHeight }; }; i.src = f.src; };
  const paint = () => {
    const ls = layerStyles(photoFrame(L.settings, pe.k, { draft: { ...pe, src: pe.src } }));
    img.setAttribute('style', ls.img); bg.setAttribute('style', ls.bg);
    range.value = Math.round(pe.z * 100); zv.textContent = `${Math.round(pe.z * 100)} %`;
    wrap.querySelector('#pe-orig').hidden = !pe.src;
  };
  pe.paint = paint; pe.reload = loadNat; pe.stageEl = stage;
  loadNat(); paint();
  range.addEventListener('input', () => { pe.z = clampN(Number(range.value) / 100, 0.5, 3); paint(); });
  wrap.querySelector('#pe-file').addEventListener('change', async e => {
    const file = e.target.files?.[0]; if (!file) return;
    // Fond de l'accueil : plein écran du téléphone, donc plus grand et moins compressé (≈ 2400 px)
    const big = pe.k === 'accueil' || (pe.k.startsWith('stage:') && !pe.k.endsWith(POPUP_SUFFIX));
    // Accueil : on garde l'image en haute définition pendant le réglage ; seule la partie cadrée est enregistrée (bakeFrame)
    try { pe.src = await shrinkImage(file, big ? { max: 4096, budget: Infinity, qualities: [0.92] } : { max: 1800, budget: 520e3, qualities: [0.86, 0.8] }); pe.fresh = big; pe.x = 50; pe.y = 50; pe.z = 1; loadNat(); paint(); }
    catch (err) { alert(err.message); }
    e.target.value = '';
  });
  // Déplacement : la photo suit le doigt (calcul à partir de la taille réelle de l'image)
  const pts = new Map(); let base = null;
  const snap = () => {
    const p = [...pts.values()], r = stage.getBoundingClientRect();
    base = { x: pe.x, y: pe.y, z: pe.z, r, cx: p.reduce((s, q) => s + q.x, 0) / p.length, cy: p.reduce((s, q) => s + q.y, 0) / p.length,
      d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const overflow = r => {
    if (!nat) return { ox: r.width * 0.5, oy: r.height * 0.5 };
    const s = Math.max(r.width / nat.w, r.height / nat.h);
    return { ox: nat.w * s - r.width, oy: nat.h * s - r.height };
  };
  stage.addEventListener('pointerdown', e => { e.preventDefault(); stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); snap(); stage.classList.add('grab'); });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !base) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()];
    const cx = p.reduce((s, q) => s + q.x, 0) / p.length, cy = p.reduce((s, q) => s + q.y, 0) / p.length;
    if (p.length > 1 && base.d) pe.z = clampN(base.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / base.d, 0.5, 3);
    // Déplacement à l'écran pour 1 % de cadrage : l'image glisse (débord × zoom) et le point d'ancrage du zoom aussi ((zoom − 1) × taille)
    const { ox, oy } = overflow(base.r);
    const kx = ((pe.z - 1) * base.r.width + pe.z * ox) / 100, ky = ((pe.z - 1) * base.r.height + pe.z * oy) / 100;
    if (Math.abs(kx) > 0.05) pe.x = clampN(base.x - (cx - base.cx) / kx, 0, 100);
    if (Math.abs(ky) > 0.05) pe.y = clampN(base.y - (cy - base.cy) / ky, 0, 100);
    paint();
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size) snap(); else { base = null; stage.classList.remove('grab'); } };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); pe.z = clampN(pe.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.5, 3); paint(); }, { passive: false });
}
export function openPhotoEditor(k, c, label) {
  // Toutes les photos se règlent sur la vraie page, sauf celle de la connexion (page invisible une fois connecté)
  if (k !== 'connexion') return openPhotoLive(k, c, label);
  const L = c.store.league();
  const f = photoFrame(L.settings, k, { base: true });
  const stageKey = k.startsWith('stage:') ? k.slice(6) : null;
  pe = { k, label, x: f.x, y: f.y, z: f.z, src: (stageKey ? L.settings.stagePhotos?.[stageKey]?.custom : L.settings.photoCustom?.[k]) || null };
  c.openModal(editorHtml(L), {
    mount: wrap => editorMount(wrap, L),
    actions: {
      'pe-z': b => { pe.z = clampN(Math.round((pe.z + Number(b.dataset.d) * 0.1) * 100) / 100, 0.5, 3); pe.paint(); },
      'pe-reset': () => { const d = photoFrame({}, k); pe.x = pe.src ? 50 : d.x; pe.y = pe.src ? 50 : d.y; pe.z = 1; pe.paint(); },
      'pe-orig': () => { pe.src = null; const d = photoFrame({}, k); pe.x = d.x; pe.y = d.y; pe.z = 1; pe.reload(); pe.paint(); },
      'pe-save': async (b, cc) => {
        const { x, y, z } = pe;
        let src = pe.src, pos = `${Math.round(x * 10) / 10}% ${Math.round(y * 10) / 10}%`, zoom = Math.round(z * 100) / 100;
        const ok = await cc.run(async () => {
          // Nouvelle photo d'accueil : on n'enregistre que la partie cadrée, en haute définition
          if (pe.fresh && src) {
            const r = pe.stageEl.getBoundingClientRect();
            if (z >= 1) ({ custom: src, pos, zoom } = await bakeFrame(src, { W: r.width, H: r.height, x, y, z }));
            else src = await recompress(src);
          }
          // La page de connexion s'affiche avant la connexion : sa photo va dans un espace public, pas dans les réglages de la ligue.
          if (stageKey) await cc.store.admin.saveStagePhoto(stageKey, src ? { pos, zoom, custom: src } : null);
          else if (k === 'connexion') await cc.store.admin.saveLoginPhoto({ pos, zoom, custom: src || null });
          else await cc.store.admin.saveSettings({ [`photoPos/${k}`]: pos, [`photoZoom/${k}`]: zoom, [`photoCustom/${k}`]: src || null });
          return true; }, 'Photo enregistrée.', b);
        if (ok) { pe = null; cc.closeModal(); cc.rerender(); }
      },
    },
  }, { full: true });
}


let tab = 'ligue';
let draft = null; // brouillon de saisie des résultats
let resultRaceId = null;
let athQ = '';

// Huit onglets : les réglages du jeu, les joueurs, la saison (calendrier, résultats, biathlètes, mercato),
// ce que voient les joueurs (actualités, photos), puis les outils (aperçus, essais, espace de données, sauvegarde).
const TABS = [
  ['ligue', 'Ligue'], ['joueurs', 'Joueurs'], ['calendrier', 'Calendrier'], ['resultats', 'Résultats'],
  ['biathletes', 'Biathlètes'], ['mercato', 'Mercato'], ['contenu', 'Contenu'], ['outils', 'Outils'],
];

const nationOptions = v => Object.entries(NATIONS).sort((a, b) => a[1].localeCompare(b[1], 'fr')).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)} (${k})</option>`).join('');
const opt = (obj, v) => Object.entries(obj).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(typeof l === 'object' ? l.label : l)}</option>`).join('');

/* ------------------------------------------------------------------ Onglets */

// Mode été : étapes de ski-roues (cochées « Étape d'été » dans Calendrier), classement d'été et bonus de budget pour l'hiver
function summerCard(L) {
  const S = L.summer, st = L.settings, frozen = S.bonus && Object.keys(S.bonus).length;
  const list = S.ranking.filter(x => x.played);
  return `<div class="card"><div class="card-head"><h2>☀️ Mode été (ski-roues)</h2>${S.stages.length ? `<span class="badge ${S.active ? 'ok' : ''}">${S.active ? 'En cours' : S.over ? 'Terminé' : 'À venir'}</span>` : ''}</div>
    <p class="muted small keep">Créez les étapes d'été dans Calendrier (case « Étape d'été »), puis leurs courses et leurs résultats comme l'hiver. Les joueurs font leurs pronostics et le tir du jour ; le classement d'été est séparé. À la fin de l'été, figez le bonus : il s'ajoute au budget de chacun pour l'hiver suivant.</p>
    <form data-submit="summer-bonus" class="form-grid">
      <label>Bonus du 1er (M)<input name="summerBonusFirst" type="number" step="0.05" min="0" value="${esc(st.summerBonusFirst ?? 3)}"></label>
      <label>En moins par place (M)<input name="summerBonusStep" type="number" step="0.05" min="0" value="${esc(st.summerBonusStep ?? 0.25)}"></label>
      <label>Minimum pour ceux qui ont joué (M)<input name="summerBonusMin" type="number" step="0.05" min="0" value="${esc(st.summerBonusMin ?? 0.5)}"></label>
      <div class="full"><button class="btn">Enregistrer le barème</button></div>
    </form>
    ${list.length ? `<table class="table mt"><tbody>${list.map(x => `<tr><td>${x.rank}</td><td>${esc(x.name)}</td><td class="num">${fmtPts(x.pts)} pts</td><td class="num"><b>${fmtM((frozen ? S.bonus : S.bonusPreview)[x.uid] || 0, true)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted small keep">Aucun joueur classé pour l\'instant.</p>'}
    <div class="row gap-s mt">${frozen ? `<span class="badge ok">${icon('lock', 13)} Bonus figés et ajoutés aux budgets</span><button class="btn sm ghost" data-action="summer-unfreeze">Annuler</button>` : `<button class="btn primary" data-action="summer-freeze" ${list.length ? '' : 'disabled'}>Figer les bonus d'été</button>`}</div>
  </div>`;
}

function tabLigue(L, state) {
  const st = L.settings, n = (name, v, step, min, max) => `<input name="${name}" type="number" step="${step}"${min !== undefined ? ` min="${min}"` : ''}${max !== undefined ? ` max="${max}"` : ''} value="${esc(v)}">`;
  return `
  <div class="card"><div class="card-head"><h2>Paramètres de la ligue</h2></div>
    <form data-submit="settings" class="stack">
      <div class="form-grid">
        <label>Nom de la ligue<input name="leagueName" value="${esc(st.leagueName)}" required></label>
        <label>Saison<input value="${esc(st.season)}" disabled title="Changée dans Outils › Saisons"></label>
        <label>Budget initial (M)${n('initialBudget', st.initialBudget, 0.1, 0)}</label>
        <label>Poids des pronostics au général (pts par M)${n('generalPredictionWeight', st.generalPredictionWeight, 0.5, 0)}</label>
        <label>Nombre d'hommes${n('maxMen', st.maxMen, 1, 0, 20)}</label>
        <label>Nombre de femmes${n('maxWomen', st.maxWomen, 1, 0, 20)}</label>
      </div>
      <fieldset><legend>Coefficients des événements</legend><div class="form-grid">
        <label>Mondiaux : points Fantasy${n('championshipCoef', st.championshipCoef, 0.1, 1)}</label>
        <label>Mondiaux : gains de pronostics${n('championshipPredCoef', st.championshipPredCoef, 0.1, 1)}</label>
        <label>Étape à domicile (Grand-Bornand) : points des Français${n('homeStageCoef', st.homeStageCoef, 0.1, 1)}</label>
        <label>Autres étapes : points des biathlètes du pays organisateur${n('hostNationCoef', st.hostNationCoef, 0.1, 1)}</label>
        <label>Finale (Holmenkollen) : gains de pronostics${n('finalePredCoef', st.finalePredCoef, 0.1, 1)}</label>
      </div></fieldset>
      <fieldset><legend>Gage du dernier</legend>
        <label>Gage final (à fixer après l'étape du Grand-Bornand, vide = vote en cours)<input name="gageFinal" maxlength="140" list="gage-props" value="${esc(st.gageFinal || '')}" placeholder="${esc(L.gage.proposals[0]?.text || 'Choisir parmi les propositions')}"></label>
        <datalist id="gage-props">${L.gage.proposals.map(x => `<option value="${esc(x.text)}">${x.votes} vote(s)</option>`).join('')}</datalist>
      </fieldset>
      <div class="row end"><button class="btn primary">Enregistrer</button></div>
    </form>
  </div>
  <div class="card"><div class="card-head"><h2>Code d'invitation</h2></div>
    <form data-submit="invite" class="row wrap gap-s">
      <input name="code" value="${esc(state.inviteCode || '')}" placeholder="Ex. BIATHLON2027" required minlength="4" style="flex:1;min-width:180px">
      <button class="btn primary">Enregistrer</button>
    </form>
    <p class="muted small">Vos amis le saisissent lors de la création de leur compte pour rejoindre la ligue privée.</p>
  </div>
  ${tabBaremes(L)}`;
}

// Tableau de bord : qui joue, qui décroche. « Inactif » = aucune visite ni action depuis 7 jours.
function activityOf(L, state, uid) {
  const m = state.members?.[uid] || {}, p = L.participants.find(x => x.uid === uid);
  const preds = Object.values(state.predictions || {}).map(r => r?.[uid]?.updatedAt || 0);
  const lastPred = Math.max(0, ...preds);
  const txs = Object.values(state.data?.teams?.[uid]?.transactions || {}).map(t => t?.at || 0);
  const days = Object.keys(state.data?.minigame?.[uid] || {});
  const lastTir = days.length ? Date.parse(days.sort().slice(-1)[0] + 'T12:00:00') : 0;
  const last = Math.max(m.lastSeen || 0, lastPred, ...txs, lastTir, m.joinedAt || 0);
  const week = days.filter(d => L.now - Date.parse(d + 'T12:00:00') < 7 * 86400e3).length;
  const nr = L.nextRace, missingPred = !!(nr && !state.predictions?.[nr.id]?.[uid]);
  const teamOk = !p || (p.men >= L.settings.maxMen && p.women >= L.settings.maxWomen);
  return { m, p, last, lastSeen: m.lastSeen || 0, lastPred, week, missingPred, teamOk, inactive: L.now - last > 7 * 86400e3 };
}
const ago = (t, now) => { if (!t) return 'jamais'; const d = Math.floor((now - t) / 86400e3); if (d <= 0) { const h = Math.floor((now - t) / 3600e3); return h <= 0 ? 'à l\'instant' : `il y a ${h} h`; } return d === 1 ? 'hier' : `il y a ${d} j`; };
function nudgeText(L, name) {
  const nr = L.nextRace;
  return `Salut ${name} ! Le Petit Globe t'attend 🎯${nr ? ` Prochaine course : ${raceTitle(nr)}, ${fmtDateTime(nr.start)}. Pense à ton prono !` : ''}`;
}
function tabActivite(L, state) {
  const rows = Object.entries(state.members || {}).filter(([, m]) => !m.disabled).map(([uid]) => ({ uid, ...activityOf(L, state, uid) }))
    .sort((a, b) => b.inactive - a.inactive || a.last - b.last);
  const inactive = rows.filter(r => r.inactive).length, url = location.origin + location.pathname;
  return `<div class="card"><div class="card-head"><h2>${icon('team')} Activité des joueurs</h2><span class="badge ${inactive ? 'warn' : 'ok'}">${inactive} inactif${inactive > 1 ? 's' : ''}</span></div>
    <p class="muted small">Inactif : aucune visite ni action (prono, tir, mercato) depuis 7 jours. « Relancer » envoie une notification sur son téléphone s'il les a activées ; « WhatsApp » prépare le même message.</p>
    <ul class="act-list">${rows.map(r => {
      const txt = nudgeText(L, r.m.name || 'toi');
      const flags = [r.missingPred ? 'prono à faire' : '', !r.teamOk ? 'équipe incomplète' : '', `${r.week}/7 tirs`].filter(Boolean);
      return `<li class="${r.inactive ? 'off' : ''}">
        <div class="act-top"><span class="act-dot"></span><b class="grow">${esc(r.m.name || r.uid)}</b><span class="muted small">${r.lastSeen ? 'vu ' + ago(r.lastSeen, L.now) : 'actif ' + ago(r.last, L.now)}</span></div>
        <div class="act-sub muted small">${flags.map(esc).join(' · ')}${r.lastPred ? ` · dernier prono ${ago(r.lastPred, L.now)}` : ''}</div>
        <div class="act-btns"><button class="btn sm ${r.inactive ? 'primary' : 'ghost'}" data-action="adm-nudge" data-id="${esc(r.uid)}" data-t="${esc(txt)}">${icon('bell', 14)} Relancer</button>
          <a class="btn sm ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt + ' ' + url)}">WhatsApp</a></div></li>`;
    }).join('')}</ul></div>`;
}

// Correction exceptionnelle du total d'un joueur : on saisit le total voulu, l'écart est enregistré
// (settings.pointsAdjust = { uid: écart }) et le joueur continue ensuite à marquer normalement.
function pointsAdjustCard(L) {
  const list = L.participants.filter(p => !p.isBot).slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const adj = list.filter(p => p.pointsAdjust);
  return `<div class="card"><div class="card-head"><h2>Corriger le total d'un joueur</h2></div>
    <p class="muted small keep">Exceptionnel : choisissez un joueur et le total voulu au classement général. L'écart est ajouté à ses points, puis il continue à marquer normalement course après course.</p>
    <form data-submit="points-adjust" class="form-grid">
      <label>Joueur<select name="uid" required><option value="">Choisir…</option>${list.map(p => `<option value="${esc(p.uid)}">${esc(p.name)} · ${fmtPts(p.general)} pts</option>`).join('')}</select></label>
      <label>Total voulu (pts)<input name="target" type="number" step="0.1" required></label>
      <div class="full"><button class="btn primary">Fixer le total</button></div>
    </form>
    ${adj.length ? `<table class="table mt"><tbody>${adj.map(p => `<tr><td><b>${esc(p.name)}</b></td><td class="num">${fmtPts(p.pointsAdjust, true)} pts</td><td class="num">total ${fmtPts(p.general)}</td><td class="num"><button class="btn sm ghost" data-action="points-adjust-clear" data-id="${esc(p.uid)}">Retirer</button></td></tr>`).join('')}</tbody></table>` : ''}
  </div>`;
}

function tabJoueurs(L, state) { return tabActivite(L, state) + tabParticipants(L, state); }

function tabParticipants(L, state) {
  const members = Object.entries(state.members || {});
  const bots = L.participants.filter(p => p.isBot);
  return `<div class="card"><div class="card-head"><h2>Participants (${members.length})</h2></div>
    <p class="muted small">Les participants créent eux-mêmes leur compte avec le code d'invitation. Vous pouvez ensuite les renommer, les nommer administrateurs, corriger leur équipe ou les désactiver.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Pseudo</th><th>E-mail</th><th class="num">Budget</th><th class="num">Pts</th><th>Rôle</th><th></th></tr></thead><tbody>
    ${members.map(([uid, m]) => { const p = L.participants.find(x => x.uid === uid); return `<tr class="${m.disabled ? 'inactive' : ''}">
      <td><b>${esc(m.name)}</b>${m.disabled ? ' <span class="badge muted-b">Désactivé</span>' : ''}</td><td class="small">${esc(m.email || '')}</td>
      <td class="num">${p ? fmtM(p.budget) : '—'}</td><td class="num">${p ? fmtPts(p.fantasy) : '—'}</td>
      <td>${state.admins[uid] ? '<span class="badge ok">Admin</span>' : '<span class="badge">Joueur</span>'}</td>
      <td class="num nowrap"><button class="btn sm ghost" data-action="edit-member" data-id="${esc(uid)}">${icon('edit', 15)}</button><button class="btn sm ghost" data-action="member-team" data-id="${esc(uid)}">Équipe</button></td></tr>`; }).join('')}
    </tbody></table></div></div>
    ${pointsAdjustCard(L)}
    ${bots.length ? `<div class="card"><div class="card-head"><h2>Participants fictifs ${demoBadge(L)}</h2></div><p class="muted small">${bots.map(b => esc(b.name)).join(', ')} — présents uniquement dans l'espace démonstration.</p></div>` : ''}`;
}

function tabBiathletes(L) {
  const q = normName(athQ);
  const list = L.athleteList.filter(a => !q || normName(a.name).includes(q));
  return `<div class="card"><div class="card-head"><h2>Biathlètes (${L.athleteList.length})</h2>
      <div class="row gap-s"><button class="btn sm ghost" data-action="import-athletes">${icon('upload', 15)} Import CSV</button><button class="btn sm primary" data-action="edit-athlete">${icon('plus', 15)} Ajouter</button></div></div>
    <form data-live onsubmit="return false"><label class="search">${icon('search', 18)}<input id="adm-ath-q" type="search" placeholder="Filtrer" value="${esc(athQ)}"></label></form>
    ${list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Biathlète</th><th>Nation</th><th></th><th class="num">Prix</th><th></th></tr></thead><tbody>
      ${list.map(a => `<tr class="${a.active === false ? 'inactive' : ''}"><td><span class="cell-ath">${avatar(a, 28)}<b>${esc(a.name)}</b></span></td><td>${flag(a.nation)} ${esc(a.nation)}</td><td>${genderTag(a.gender)}</td><td class="num">${fmtM(a.price)}</td>
      <td class="num nowrap"><button class="btn sm ghost" data-action="edit-athlete" data-id="${esc(a.id)}">${icon('edit', 15)}</button></td></tr>`).join('')}
    </tbody></table></div>` : empty('Aucun biathlète', 'Ajoutez les biathlètes de la saison un par un ou par import CSV.')}
  </div>
  ${L.athleteList.length ? `<details class="card adm-fold"><summary><h2>Modifier plusieurs prix d'un coup</h2>${icon('chevron', 18)}</summary>
    <form data-submit="prices"><div class="table-wrap"><table class="table"><thead><tr><th>Biathlète</th><th></th><th class="num">Prix (M)</th></tr></thead><tbody>
      ${L.athleteList.map(a => `<tr><td>${esc(a.name)} ${flag(a.nation)}</td><td>${genderTag(a.gender)}</td><td class="num"><input name="${esc(a.id)}" type="number" step="0.1" min="0" value="${a.price}" class="w-s"></td></tr>`).join('')}
    </tbody></table></div><div class="row end mt"><button class="btn primary">Enregistrer les prix modifiés</button></div></form>
  </details>` : ''}`;
}

function tabCalendrier(L) {
  return `<div class="card"><div class="card-head"><h2>Étapes (${L.stageList.length})</h2><button class="btn sm primary" data-action="edit-stage">${icon('plus', 15)} Étape</button></div>
    ${L.stageList.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Étape</th><th>Lieu</th><th>Dates</th><th class="num">Courses</th><th></th></tr></thead><tbody>
      ${L.stageList.map(s => `<tr><td><b>${esc(s.name)}</b>${s.summer ? ' <span class="badge gold-b">Été</span>' : ''}</td><td>${esc(s.location || '')} ${s.country ? flag(s.country) : ''}</td><td class="small">${s.first ? esc(fmtDate(s.first, { day: 'numeric', month: 'short' })) + ' → ' + esc(fmtDate(s.last, { day: 'numeric', month: 'short' })) : '—'}</td><td class="num">${s.races.length}</td>
      <td class="num nowrap"><button class="btn sm ghost" data-action="edit-stage" data-id="${esc(s.id)}">${icon('edit', 15)}</button></td></tr>`).join('')}
    </tbody></table></div>` : empty('Aucune étape')}
  </div>
  <div class="card"><div class="card-head"><h2>Courses (${L.raceList.length})</h2>
    <div class="row gap-s"><button class="btn sm ghost" data-action="import-races">${icon('upload', 15)} Import CSV</button><button class="btn sm primary" data-action="edit-race" ${L.stageList.length ? '' : 'disabled title="Créez d\'abord une étape"'}>${icon('plus', 15)} Course</button></div></div>
    <p class="muted small howto">Saisissez le calendrier à partir des informations officielles publiées par l'IBU. Heures dans votre fuseau horaire.</p>
    ${L.raceList.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Course</th><th>Étape</th><th>Statut</th><th></th></tr></thead><tbody>
      ${L.raceList.map(r => `<tr><td class="small nowrap">${esc(fmtDateTime(r.start))}</td><td>${formatTag(r)} ${genderTag(r.gender)}</td><td class="small">${esc(r.stage?.name || '—')}</td><td>${raceStatus(r, L.now)}</td>
      <td class="num nowrap"><button class="btn sm ghost" data-action="edit-race" data-id="${esc(r.id)}">${icon('edit', 15)}</button></td></tr>`).join('')}
    </tbody></table></div>` : empty('Aucune course')}
  </div>
  ${summerCard(L)}`;
}

function emptyRow(race) { return isRelay(race) ? { rank: '', nation: '', athleteIds: Array(legsOf(race)).fill(''), time: '', penalties: '', misses: '', status: 'OK' } : { rank: '', athleteId: '', time: '', skiTime: '', misses: '', status: 'OK', startPos: '' }; }

function loadDraft(L, raceId) {
  const race = L.races[raceId];
  const res = L.results[raceId];
  const rows = values(res?.rows).map(r => ({ ...r, athleteIds: r.athleteIds ? relayMembers(r) : undefined }));
  draft = { raceId, rows: rows.length ? rows : [emptyRow(race)], bestSkiId: res?.bestSkiId || '', bestShooterId: res?.bestShooterId || '' };
}

function tabResultats(L, state) {
  const races = L.raceList.filter(r => r.status !== 'cancelled');
  const pending = races.filter(r => r.start <= L.now && !r.validated);
  if (!resultRaceId) resultRaceId = pending[0]?.id || races[0]?.id || null;
  if (!races.length) return syncCard(state) + `<div class="card">${empty('Aucune course', 'Créez d\'abord le calendrier.')}</div>`;
  const race = L.raceList.find(r => r.id === resultRaceId) || races[0];
  resultRaceId = race.id;
  if (!draft || draft.raceId !== race.id) loadDraft(L, race.id);
  const relay = isRelay(race);
  const pool = L.athleteList.filter(a => race.gender === 'X' || a.gender === race.gender);
  const athOpts = v => `<option value="">—</option>` + pool.map(a => `<option value="${esc(a.id)}" ${a.id === v ? 'selected' : ''}>${esc(a.name)} (${a.nation})</option>`).join('');
  const natOpts = v => `<option value="">—</option>` + [...new Set(pool.map(a => a.nation))].sort().map(n => `<option value="${n}" ${n === v ? 'selected' : ''}>${n}</option>`).join('');
  const statusOpts = v => Object.entries(STATUSES).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${k}</option>`).join('');
  const inp = (i, f, v, attrs = '') => `<input data-i="${i}" data-f="${f}" value="${esc(v ?? '')}" ${attrs}>`;
  const rows = draft.rows.map((r, i) => relay ? `<tr>
      <td>${inp(i, 'rank', r.rank, 'type="number" min="1" class="w-xs"')}</td>
      <td><select data-i="${i}" data-f="nation" class="w-s">${natOpts(r.nation)}</select></td>
      <td>${(r.athleteIds || []).map((id, k) => `<select data-i="${i}" data-f="athleteIds" data-k="${k}" class="w-m">${athOpts(id).replace('<option value="">—</option>', `<option value="">Relayeur ${k + 1}</option>`)}</select>`).join('')}</td>
      <td>${inp(i, 'time', r.time, 'class="w-s" placeholder="1:10:22.5"')}</td>
      <td>${inp(i, 'penalties', r.penalties, 'type="number" min="0" class="w-xs"')}</td>
      <td>${inp(i, 'misses', r.misses, 'type="number" min="0" class="w-xs"')}</td>
      <td><select data-i="${i}" data-f="status">${statusOpts(r.status)}</select></td>
      <td><button type="button" class="icon-btn" data-action="row-del" data-i="${i}">${icon('trash', 16)}</button></td></tr>`
    : `<tr>
      <td>${inp(i, 'rank', r.rank, 'type="number" min="1" class="w-xs"')}</td>
      <td><select data-i="${i}" data-f="athleteId" class="w-m">${athOpts(r.athleteId)}</select></td>
      <td>${inp(i, 'time', r.time, 'class="w-s" placeholder="22:31.5 / +12.3"')}</td>
      <td>${inp(i, 'skiTime', r.skiTime, 'class="w-s" placeholder="21:05.0"')}</td>
      <td>${inp(i, 'misses', r.misses, 'type="number" min="0" class="w-xs"')}</td>
      ${race.format === 'pursuit' ? `<td>${inp(i, 'startPos', r.startPos, 'type="number" min="1" class="w-xs"')}</td>` : ''}
      <td><select data-i="${i}" data-f="status">${statusOpts(r.status)}</select></td>
      <td><button type="button" class="icon-btn" data-action="row-del" data-i="${i}">${icon('trash', 16)}</button></td></tr>`).join('');
  const a = analyze(race, { rows: draft.rows, bestSkiId: draft.bestSkiId, bestShooterId: draft.bestShooterId }, L.athletes);
  const score = L.scores[race.id] && !L.scores[race.id].auto ? L.scores[race.id] : null;
  return `${syncCard(state)}<div class="card">
    <div class="card-head"><h2>Saisie des résultats</h2></div>
    <label>Course<select id="res-race">${races.map(r => `<option value="${esc(r.id)}" ${r.id === race.id ? 'selected' : ''}>${esc(fmtDate(r.start, { day: '2-digit', month: '2-digit' }))} · ${esc(raceTitle(r))} · ${esc(r.stage?.location || r.stage?.name || '')} ${r.validated ? '✓' : r.hasResult ? '•' : ''}</option>`).join('')}</select></label>
    <p class="muted small">${raceStatus(race, L.now)} ${score ? `Points distribués le ${esc(fmtDateTime(score.computedAt))}.` : ''}</p>
    <form data-submit="save-result" id="res-form" onsubmit="return false">
      <div class="table-wrap"><table class="table edit"><thead><tr>
        ${relay ? '<th>Rang</th><th>Nation</th><th>Relayeurs</th><th>Temps</th><th>Tours pén.</th><th>Pioches</th><th>Statut</th><th></th>'
          : `<th>Rang</th><th>Biathlète</th><th>Temps</th><th>Temps ski</th><th>Fautes</th>${race.format === 'pursuit' ? '<th>Départ</th>' : ''}<th>Statut</th><th></th>`}
      </tr></thead><tbody>${rows}</tbody></table></div>
      <div class="row wrap gap-s mt">
        <button type="button" class="btn sm ghost" data-action="row-add">${icon('plus', 15)} Ligne</button>
        <button type="button" class="btn sm ghost" data-action="row-add10">+10 lignes</button>
        <button type="button" class="btn sm ghost" data-action="paste-results">${icon('upload', 15)} Coller un classement</button>
        <button type="button" class="btn sm ghost" data-action="sort-rows">Trier par rang</button>
      </div>
      ${relay ? '' : `<div class="form-grid mt">
        <label>Meilleur temps de ski <span class="muted small">(auto : ${a.bestSkiId && !draft.bestSkiId ? esc(L.athletes[a.bestSkiId]?.name) : '—'})</span><select data-f="bestSkiId"><option value="">Automatique</option>${pool.map(x => `<option value="${esc(x.id)}" ${x.id === draft.bestSkiId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>Meilleur tireur <span class="muted small">(auto : ${a.bestShooterId && !draft.bestShooterId ? esc(L.athletes[a.bestShooterId]?.name) : '—'})</span><select data-f="bestShooterId"><option value="">Automatique</option>${pool.map(x => `<option value="${esc(x.id)}" ${x.id === draft.bestShooterId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      </div>`}
      <div class="row wrap gap-s mt end">
        <button type="button" class="btn ghost" data-action="reload-draft">Annuler les modifications</button>
        ${L.results[race.id] ? '<button type="button" class="btn ghost danger-text" data-action="delete-result">Supprimer le résultat</button>' : ''}
        <button type="button" class="btn" data-action="save-result">Enregistrer</button>
      </div>
    </form>
  </div>
  <div class="card"><div class="card-head"><h2>Validation et distribution</h2></div>
    <p>Les points Fantasy et les gains de pronostics sont <b>calculés automatiquement</b> dès qu'un résultat est disponible (import IBU ou saisie), sans action de votre part. La validation est facultative : elle <b>fige</b> le calcul de cette course avec les barèmes actuels.</p>
    <label class="check"><input type="checkbox" id="adjust-prices" ${L.settings.priceAutoEnabled && !score?.priceAdjusted && !L.feed ? 'checked' : ''} ${score?.priceAdjusted ? 'disabled' : ''}> Ajuster automatiquement les valeurs marchandes ${score?.priceAdjusted ? '(déjà fait pour cette course)' : ''}</label>
    <div class="row wrap gap-s mt">
      <button class="btn primary" data-action="validate" ${L.results[race.id] ? '' : 'disabled'}>${icon('check', 16)} ${score ? 'Recalculer et figer à nouveau' : 'Figer les points de cette course'}</button>
      ${score ? '<button class="btn ghost" data-action="unvalidate">Revenir au calcul automatique</button>' : ''}
      <button class="btn ghost" data-action="recompute-all">Recalculer toutes les courses validées</button>
    </div>
    ${score ? `<details class="mt"><summary>Aperçu de la distribution</summary><div class="table-wrap"><table class="table"><thead><tr><th>Participant</th><th class="num">Pts Fantasy</th><th class="num">Gain pronostic</th></tr></thead><tbody>
      ${L.participants.map(p => { const u = score.users?.[p.uid]; return `<tr><td>${esc(p.name)}</td><td class="num">${fmtPts(u?.fantasy || 0)}</td><td class="num">${u?.predicted ? fmtM(u.predMoney, true) : '—'}</td></tr>`; }).join('')}
    </tbody></table></div></details>` : ''}
  </div>`;
}

function tabMercato(L) {
  const s = L.settings;
  return `<div class="card"><div class="card-head"><h2>Périodes de mercato</h2></div>
    ${(m => `<div class="mercato-state ${m.open ? 'open' : 'closed'}"><span class="dot"></span><b>${m.open ? 'Ouvert' : 'Fermé'}</b><span class="muted">${esc(m.label)}</span></div>`)(L.mercato.real || L.mercato)}
    <div class="sim-note mt"><p class="muted small keep"><b>Ouverture exceptionnelle</b> · ${L.settings.mercatoForceOpen ? `Le mercato est ouvert pour tous les joueurs depuis le ${esc(fmtDateTime(Number(L.settings.mercatoForceOpen)))}, transferts illimités. Refermez-le pour revenir au fonctionnement normal.` : 'Ouvre le mercato pour tous les joueurs, même pendant une étape, avec transferts illimités, jusqu\'à ce que vous le refermiez.'}</p>
      <button class="btn ${L.settings.mercatoForceOpen ? '' : 'primary'}" data-action="mercato-force">${L.settings.mercatoForceOpen ? 'Refermer et revenir à la normale' : 'Ouvrir le mercato exceptionnellement'}</button></div>
    <div class="sim-note mt"><p class="muted small keep"><b>Simuler un mercato ouvert</b> · Pour tester achats et ventes quand le mercato est fermé. Vous seul le voyez, sur cet appareil ; rien n'est enregistré et vos essais disparaissent à l'arrêt.</p>
      <button class="btn" data-action="mercato-sim">${L.mercato.simulated ? 'Arrêter la simulation' : '🧪 Simuler un mercato ouvert'}</button></div>
    <form data-submit="mercato-mode" class="form-grid mt">
      <label>Mode<select name="mercatoMode">
        ${[['auto', 'Automatique : ouvert entre les étapes'], ['periods', 'Périodes personnalisées'], ['open', 'Toujours ouvert'], ['closed', 'Fermé']].map(([k, l]) => `<option value="${k}" ${s.mercatoMode === k ? 'selected' : ''}>${l}</option>`).join('')}
      </select></label>
      <label>Délai après la dernière course d'une étape (h)<input name="mercatoBufferHours" type="number" min="0" step="1" value="${s.mercatoBufferHours}"></label>
      <label>Biathlètes changés max par rapport à l'étape précédente, 0 = illimité<input name="maxTransfers" type="number" min="0" step="1" value="${s.maxTransfers}"></label>
      <div class="full row end"><button class="btn primary">Enregistrer</button></div>
    </form>
    <h3>Périodes personnalisées</h3>
    ${L.periods.length ? `<ul class="plain">${L.periods.map(p => `<li class="row between"><span><b>${esc(p.label || 'Mercato')}</b> · ${esc(fmtDateTime(p.start))} → ${esc(fmtDateTime(p.end))}</span><button class="icon-btn" data-action="del-period" data-id="${esc(p.id)}">${icon('trash', 16)}</button></li>`).join('')}</ul>` : '<p class="muted small">Aucune période.</p>'}
    <form data-submit="add-period" class="form-grid">
      <label>Libellé<input name="label" placeholder="Mercato de Noël"></label>
      <label>Ouverture<input name="start" type="datetime-local" required></label>
      <label>Fermeture<input name="end" type="datetime-local" required></label>
      <div class="row end"><button class="btn">Ajouter</button></div>
    </form>
  </div>
  <div class="card"><div class="card-head"><h2>Évolution automatique des valeurs</h2></div>
    <form data-submit="price-auto" class="form-grid">
      <label class="check full"><input type="checkbox" name="priceAutoEnabled" ${s.priceAutoEnabled ? 'checked' : ''}> Proposer l'ajustement automatique à chaque validation</label>
      <label>Sensibilité (par 100 pts d'écart)<input name="priceAutoFactor" type="number" step="0.01" min="0" value="${s.priceAutoFactor}"></label>
      <label>Variation max par course (%)<input name="priceAutoMaxPct" type="number" step="1" min="0" value="${s.priceAutoMaxPct}"></label>
      <label>Prix minimum (M)<input name="priceMin" type="number" step="0.1" min="0" value="${s.priceMin}"></label>
      <label>Prix maximum (M)<input name="priceMax" type="number" step="0.1" min="0" value="${s.priceMax}"></label>
      <div class="full row end"><button class="btn primary">Enregistrer</button></div>
    </form>
    <p class="muted small">Nouvelle valeur = valeur × (1 + sensibilité × (points de la course − moyenne) / 100), bornée par la variation maximale et les prix min/max.</p>
  </div>`;
}

function tabBaremes(L) {
  const S = L.scoring, R = L.rewards;
  const numIn = (name, v, step = 1) => `<input name="${name}" type="number" step="${step}" value="${v}">`;
  const head = t => `<summary><h2>${t}</h2>${icon('chevron', 18)}</summary>`;
  return `<details class="card adm-fold">${head('Barème des points Fantasy')}
    <form data-submit="scoring" class="stack">
      <label>Points du classement final (du 1er au dernier, séparés par des virgules)<textarea name="rankPoints" rows="2">${esc(S.rankPoints.join(', '))}</textarea></label>
      <label>Points du classement des relais<textarea name="relayRankPoints" rows="2">${esc(S.relayRankPoints.join(', '))}</textarea></label>
      <div class="form-grid">${Object.entries(SCORING_LABELS).map(([k, l]) => `<label>${esc(l)}${numIn(k, S[k], k === 'pursuitGainThreshold' ? 1 : 0.5)}</label>`).join('')}</div>
      <fieldset><legend>Coefficient par format</legend><div class="form-grid">${Object.entries(FORMATS).map(([k, f]) => `<label>${esc(f.label)}${numIn('coef_' + k, S.coef[k] ?? 1, 0.05)}</label>`).join('')}</div></fieldset>
      <p class="muted small">Bonus de classement non cumulatifs (seul le palier le plus haut compte). Le total est multiplié par le coefficient du format. Pour les relais, chaque relayeur reçoit les points de son équipe.</p>
      <div class="row end gap-s"><button type="button" class="btn ghost" data-action="reset-scoring">Valeurs par défaut</button><button class="btn primary">Enregistrer le barème</button></div>
    </form></details>
  <details class="card adm-fold">${head('Barème des gains de pronostics (M)')}
    <form data-submit="rewards" class="stack">
      <div class="form-grid">${Object.entries(REWARD_LABELS).map(([k, l]) => `<label>${esc(l)}${numIn(k, R[k], 0.1)}</label>`).join('')}</div>
      <div class="row end gap-s"><button type="button" class="btn ghost" data-action="reset-rewards">Valeurs par défaut</button><button class="btn primary">Enregistrer les gains</button></div>
    </form>
    <p class="muted small howto">Après une modification de barème, utilisez « Recalculer toutes les courses validées » (onglet Résultats) pour l'appliquer rétroactivement.</p>
  </details>`;
}

function tabContenu(L) { return tabActus(L) + photoCard(L) + stagePhotoCard(L); }

function tabActus(L) {
  return `<div class="card"><div class="card-head"><h2>Publier une actualité</h2></div>
    <form data-submit="news" class="stack">
      <label>Titre<input name="title" required maxlength="120"></label>
      <label>Texte<textarea name="body" rows="3" maxlength="1000"></textarea></label>
      <div class="row end"><button class="btn primary">Publier</button></div>
    </form></div>
  <div class="card"><div class="card-head"><h2>Actualités publiées</h2></div>
    ${L.news.length ? `<ul class="news">${L.news.map(n => `<li><span class="muted small">${esc(fmtDate(n.at))}</span><div class="grow"><b>${esc(n.title)}</b><p>${esc(n.body || '')}</p></div><button class="icon-btn" data-action="del-news" data-id="${esc(n.id)}">${icon('trash', 16)}</button></li>`).join('')}</ul>` : empty('Aucune actualité')}
  </div>`;
}

// État du robot de synchronisation (espace officiel) : une ligne en tête de l'onglet Résultats
function syncCard(state) {
  const f = state.ibu;
  return `<div class="card"><div class="card-head"><h2>${icon('refresh')} Synchronisation automatique</h2>${f ? `<span class="badge ok">${icon('check', 12)} Active</span>` : '<span class="badge warn">Aucune donnée</span>'}</div>
    ${f ? `<p class="small">Dernière mise à jour : <b>${esc(fmtDateTime(Date.parse(f.meta.generatedAt)))}</b> · ${Object.keys(f.athletes || {}).length} biathlètes · ${Object.keys(f.races || {}).length} courses · ${Object.keys(f.results || {}).length} résultats</p>`
      : `<p class="small">${esc(state.ibuError || '')} Le robot (GitHub Actions) n'a pas encore produit le fichier <code>data/ibu/season.json</code>. Voir le README, section « Synchronisation ».</p>`}
    <p class="muted small howto">Le robot lit ${f?.meta?.source ? esc(f.meta.source) : 'biathlon.live'} toutes les 10 minutes. Biathlètes, calendrier et résultats s'ajoutent seuls et les points se calculent sans validation ; vos saisies manuelles restent prioritaires pour corriger une donnée. Espace officiel uniquement.</p>
  </div>`;
}

// Aperçus et essais : rien n'est enregistré, tout reste sur cet appareil
function toolsCard() {
  const on = k => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
  const row = (title, sub, btn) => `<li><div class="grow"><b>${title}</b><small class="muted">${sub}</small></div>${btn}</li>`;
  return `<div class="card"><div class="card-head"><h2>Aperçus et essais</h2></div>
    <p class="muted small keep">Visibles par vous seul, sur cet appareil. Rien n'est enregistré et aucun point n'est gagné.</p>
    <ul class="adm-tools">
      ${row('Tir du jour', 'Jouer le mini-jeu autant de fois que vous voulez.', '<button class="btn sm" data-action="tir-practice-open">Tester</button>')}
      ${row('Quiz de Noël', 'Le quiz comme les joueurs le verront, sans points ni budget, autant de fois que vous voulez.', '<button class="btn sm" data-action="quiz-practice-open">Tester</button>')}
      ${row('Pronos de fin d\'année', 'Pas encore publiés : visibles par vous seul dans la pop-up et dans Résultats. Aucun gain.', `<button class="btn sm" data-action="yearend-preview">${on('lpg-yearend-preview') ? 'Arrêter' : 'Tester'}</button>`)}
      ${row('Thème Championnats du monde', 'Or et noir, automatique pendant l\'étape des Mondiaux.', `<button class="btn sm" data-action="theme-worlds">${on('mpb-theme-worlds') ? 'Arrêter' : 'Voir'}</button>`)}
      ${row('Résumé du lundi', '« La semaine en bref », affiché le lundi.', `<button class="btn sm" data-action="weekly-preview">${on('lpg-weekly-preview') ? 'Arrêter' : 'Voir'}</button>`)}
      ${row('Récap de fin de saison', '« Ta saison en résumé », avec vos chiffres actuels.', '<button class="btn sm" data-action="wrapped-preview">Voir</button>')}
      ${row('Démo d\'inscription', 'Les écrans d\'un nouveau joueur, sans créer de compte.', '<button class="btn sm" data-action="signup-demo">Lancer</button>')}
    </ul>
  </div>`;
}

// Passage de saison : 1. clôturer (archive complète + palmarès), 2. ouvrir la suivante (remise à zéro du jeu).
function seasonCard(L, state) {
  const season = L.settings.season, id = seasonShort(season), next = nextSeason(season);
  const past = Object.entries(L.settings.pastSeasons || {}).sort((a, b) => b[0].localeCompare(a[0]));
  const archived = L.settings.pastSeasons?.[id];
  const step = (n, done, title, sub, btn) => `<li><div class="grow"><b>${done ? icon('check', 14) + ' ' : `${n}. `}${title}</b><small class="muted">${sub}</small></div>${btn}</li>`;
  return `<div class="card"><div class="card-head"><h2>Saisons</h2></div>
    <p class="small">Saison en cours : <b>${esc(season)}</b>${L.seasonOver ? ' · terminée' : ''}. Les comptes, pseudos, photos, réglages, barèmes, photos des stades et la discussion passent d'une saison à l'autre.</p>
    <ul class="adm-tools">
      ${step(1, archived, `Clôturer ${esc(season)}`, archived ? `Archivée le ${fmtDate(archived.closedAt, { day: 'numeric', month: 'long', year: 'numeric' })}. Vous pouvez archiver à nouveau si un résultat a changé.` : `Copie complète de la saison (lisible par vous seul) et palmarès visible par les joueurs dans Trophées.${L.seasonOver ? '' : ' La saison n\'est pas finie : à faire après la dernière course.'}`,
        `<button class="btn sm" data-action="season-archive">${archived ? 'Archiver à nouveau' : 'Clôturer'}</button>`)}
      ${step(2, false, `Ouvrir ${esc(next)}`, 'Calendrier, biathlètes, résultats, équipes, pronostics, tirs du jour, réactions et actualités repartent de zéro. Chaque joueur propose un nouveau gage et refait son équipe. À faire avant les courses d\'été de ski-roues, qui comptent pour l\'hiver qui suit.',
        `<button class="btn sm ${archived ? 'danger' : ''}" data-action="season-open" ${archived ? '' : 'disabled'}>Ouvrir</button>`)}
    </ul>
    <p class="muted small">Le robot des résultats passe tout seul à la saison suivante le 1er mai et range l'ancienne dans data/ibu/archive. Exportez l'espace en JSON avant d'ouvrir une saison.</p>
    ${past.length ? `<h3>Saisons archivées</h3><ul class="plain small">${past.map(([k, v]) => `<li>${esc(v.season || k)} · clôturée le ${fmtDate(v.closedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</li>`).join('')}</ul>` : ''}
  </div>`;
}

function tabOutils(L, state) {
  const ds = state.ds;
  return toolsCard() + seasonCard(L, state) + `<div class="card"><div class="card-head"><h2>Espace de données actif</h2></div>
    <p class="small">Les données <b>officielles</b> et de <b>démonstration</b> sont stockées dans deux espaces totalement séparés (équipes, pronostics, résultats et classements compris). Tous les participants voient l'espace actif.</p>
    <div class="seg">${Object.entries(DATASETS).map(([k, l]) => `<button class="${ds === k ? 'active' : ''}" data-action="set-ds" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="row wrap gap-s mt">
      <button class="btn" data-action="seed-demo">${icon('refresh', 16)} ${ds === 'demo' && L.athleteList.length ? 'Régénérer' : 'Charger'} les données de démonstration</button>
      <button class="btn ghost danger-text" data-action="purge" data-v="demo">Supprimer l'espace démo</button>
    </div>
    <p class="muted small">La démonstration contient des biathlètes, sites, dates et résultats <b>fictifs</b>, et 3 participants fictifs. Elle n'est jamais copiée dans l'espace officiel.</p>
  </div>
  <div class="card"><div class="card-head"><h2>Sauvegarde et restauration</h2></div>
    <p class="small">Exportez tout l'espace <b>${esc(DATASETS[ds])}</b> (biathlètes, calendrier, résultats, équipes, pronostics, barèmes) au format JSON.</p>
    <button class="btn" data-action="export">${icon('download', 16)} Exporter en JSON</button>
    <h3>Restaurer</h3>
    <p class="small">Remplace <b>tout le contenu</b> de l'espace choisi par celui du fichier. Un fichier de démonstration ne peut pas être importé dans l'espace officiel.</p>
    <div class="form-grid">
      <label>Espace cible<select id="import-target">${Object.entries(DATASETS).map(([k, l]) => `<option value="${k}" ${k === ds ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Fichier JSON<input type="file" id="import-file" accept="application/json,.json"></label>
    </div>
    <div class="row end mt"><button class="btn danger" data-action="import">Importer</button></div></div>
  <div class="card"><div class="card-head"><h2>Zone sensible</h2></div>
    <button class="btn ghost danger-text" data-action="purge" data-v="official">Vider l'espace officiel</button>
    <p class="muted small">Supprime définitivement toutes les données officielles (pensez à exporter avant).</p></div>`;
}

/* ------------------------------------------------------------------ Imports CSV */

const splitLine = l => l.split(/\t|;/).map(s => s.trim());
const lines = txt => String(txt || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^#/.test(l));

function findAthlete(L, key, gender) {
  if (!key) return null;
  if (L.athletes[key]) return key;
  const k = normName(key);
  const tokens = k.split(' ').sort().join(' ');
  const pool = L.athleteList.filter(a => !gender || gender === 'X' || a.gender === gender);
  const exact = pool.find(a => normName(a.name) === k) || pool.find(a => normName(a.name).split(' ').sort().join(' ') === tokens);
  return exact?.id || null;
}

function parseFormat(s) {
  const k = normName(s).replace(/\s/g, '');
  const found = Object.entries(FORMATS).find(([id, f]) => id.toLowerCase() === k || normName(f.label).replace(/[\s-]/g, '') === k.replace(/-/g, '') || f.short.toLowerCase() === k);
  return found?.[0] || null;
}
// Devine les colonnes d'une ligne copiée depuis une page de résultats :
// rang, nom, code nation (3 lettres), tirs ("0 1 0 0" ou "0+1+0+0"), temps total ou retard ("+12.3"), statut.
function smartRow(line) {
  const cells = line.split(/\t+/).map(c => c.trim()).filter(Boolean);
  const parts = cells.length > 2 ? cells : line.split(/\s{2,}/).map(c => c.trim()).filter(Boolean);
  let rank = null, name = '', nation = '', time = '', misses = null, status = 'OK';
  const words = [];
  for (const c of parts) {
    if (rank === null && /^=?\d{1,3}\.?$/.test(c) && !words.length) { rank = parseInt(c.replace(/\D/g, ''), 10); continue; }
    if (/^(DNF|DNS|DSQ|LAP|LPD|DQ)$/i.test(c)) { status = { LPD: 'LAP', DQ: 'DSQ' }[c.toUpperCase()] || c.toUpperCase(); continue; }
    if (!nation && /^[A-Z]{3}$/.test(c)) { nation = c; continue; }
    if (/^\d(\s*[+ ]\s*\d){1,4}$/.test(c)) { misses = c.split(/[+\s]+/).reduce((a, b) => a + Number(b), 0); continue; }
    if (/^\+?\d{1,2}:\d{2}(:\d{2})?([.,]\d)?$/.test(c) || /^\+\d{1,3}([.,]\d)?$/.test(c)) { if (!time) time = c; else if (c.startsWith('+') && rank !== 1) time = c; continue; }
    if (/\p{L}{2,}/u.test(c) && !name) { name = c.replace(/\s+([A-Z]{3})$/, (m, code) => { if (!NATIONS[code]) return m; nation = nation || code; return ''; }).trim(); continue; }
    if (/^\d+$/.test(c) && misses === null && Number(c) <= 20 && name) { misses = Number(c); continue; }
  }
  if (!name) return null;
  if (rank === null && status === 'OK') status = 'DNF';
  if (status !== 'OK') rank = null;
  return { rank, name, nation, time, misses, status };
}

const parseGender = s => { const k = normName(s); return /^(h|m|hommes?|men)$/.test(k) ? 'M' : /^(f|w|femmes?|women|dames)$/.test(k) ? 'F' : /^(x|mixte|mixed)$/.test(k) ? 'X' : null; };

/* ------------------------------------------------------------------ Vue */

export default {
  render({ L, state }) {
    const body = ({ ligue: tabLigue, joueurs: tabJoueurs, calendrier: tabCalendrier, resultats: tabResultats, biathletes: tabBiathletes, mercato: tabMercato, contenu: tabContenu, outils: tabOutils }[tab] || tabLigue)(L, state);
    return `<section class="page-head"><div><p class="eyebrow">${icon('shield', 14)} Administration · espace ${esc(DATASETS[state.ds])} ${demoBadge(L)}</p><h1>Administration</h1></div></section>
      <div class="seg tabs scroll">${TABS.map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" data-action="adm-tab" data-v="${k}">${l}</button>`).join('')}</div>
      ${body}`;
  },
  mount(root, ctx) {
    const q = root.querySelector('#adm-ath-q');
    if (q) q.addEventListener('input', () => { athQ = q.value; const pos = q.selectionStart; ctx.rerender(); const n = document.querySelector('#adm-ath-q'); n?.focus(); n?.setSelectionRange(pos, pos); });
    const rr = root.querySelector('#res-race');
    if (rr) rr.addEventListener('change', () => { resultRaceId = rr.value; draft = null; ctx.rerender(); });
    const form = root.querySelector('#res-form');
    if (form) {
      const onEdit = e => {
        const t = e.target; const f = t.dataset.f; if (!f || !draft) return;
        if (t.dataset.i === undefined) { draft[f] = t.value; return; }
        const row = draft.rows[Number(t.dataset.i)];
        if (f === 'athleteIds') row.athleteIds[Number(t.dataset.k)] = t.value; else row[f] = t.value;
        if (f === 'athleteId' && t.value && !row.nation) row.nation = ctx.L.athletes[t.value]?.nation || '';
      };
      form.addEventListener('input', onEdit);
      form.addEventListener('change', onEdit);
    }
  },
  actions: {
    'adm-tab': (el, c) => { tab = el.dataset.v; c.rerender(); },
    'weekly-preview': (el, c) => c.store.toggleWeeklyPreview(),
    'yearend-preview': (el, c) => { c.store.toggleYearEndPreview(); c.toast(c.store.yearEndPreview() ? 'Pronos de fin d\'année visibles pour vous : ouvrez la pop-up depuis l\'accueil.' : 'Mode test des pronos arrêté.'); },
    'mercato-force': (el, c) => { const on = !c.store.league().settings.mercatoForceOpen; return c.run(() => c.store.admin.saveSettings({ mercatoForceOpen: on ? Date.now() : null }), on ? 'Mercato ouvert exceptionnellement pour tous.' : 'Mercato revenu au fonctionnement normal.', el); },
    'mercato-sim': (el, c) => c.run(() => c.store.toggleMercatoSim(), c.store.league().mercato.simulated ? 'Simulation arrêtée.' : 'Mercato simulé ouvert, pour vous seul.', el),
    'theme-worlds': (el, c) => { try { localStorage.setItem('mpb-theme-worlds', localStorage.getItem('mpb-theme-worlds') === '1' ? '0' : '1'); } catch {} c.rerender(); },
    'photo-edit': (el, c) => openPhotoEditor(el.dataset.k, c, el.dataset.label),
    'signup-demo': (el, c) => openSignupDemo(c.L),
    'wrapped-preview': (el, c) => openWrapped(c),
    'points-adjust-clear': (el, c) => c.run(() => c.store.admin.saveSettings({ [`pointsAdjust/${el.dataset.id}`]: null }), 'Correction retirée.', el),
    'summer-freeze': async (el, c) => { if (!(await c.confirmBox('Figer le bonus d\'été ? Il s\'ajoute tout de suite au budget de chaque joueur classé.'))) return; c.run(() => c.store.admin.freezeSummerBonus(), 'Bonus d\'été figés.', el); },
    'summer-unfreeze': (el, c) => c.run(() => c.store.admin.freezeSummerBonus(true), 'Bonus d\'été retirés.', el),

    /* Saisons */
    'season-archive': async (el, c) => {
      const L = c.L;
      if (!(await c.confirmBox(`Clôturer la saison <b>${esc(L.settings.season)}</b> ? Une copie complète est archivée et le palmarès apparaît dans Trophées.${L.seasonOver ? '' : '<br><br><b>Attention :</b> la saison n\'est pas encore finie.'} Rien n'est effacé.`, { ok: 'Clôturer' }))) return;
      const titles = trophies(L).filter(t => t.who && !t.last).map(t => ({ pk: t.pk, title: t.title, uid: t.who.uid, name: t.who.name, value: String(t.value(t.who)).replace(/<[^>]*>/g, '') }));
      c.run(() => c.store.admin.archiveSeason(titles), 'Saison archivée.', el);
    },
    'season-open': async (el, c) => {
      const L = c.L, next = nextSeason(L.settings.season);
      if (!(await c.confirmBox(`Ouvrir la saison <b>${esc(next)}</b> ? Calendrier, biathlètes, résultats, équipes, pronostics, tirs du jour, réactions et actualités de <b>${esc(L.settings.season)}</b> sont retirés de l'app (ils restent dans l'archive). Les joueurs refont leur équipe et proposent un nouveau gage.`, { ok: `Ouvrir ${esc(next)}`, danger: true }))) return;
      c.run(() => c.store.admin.openNextSeason(), `Saison ${next} ouverte.`, el);
    },

    /* Ligue */
    'set-ds': async (el, c) => {
      const v = el.dataset.v;
      if (v === c.state.ds) return;
      if (!(await c.confirmBox(`Basculer toute la ligue sur l'espace <b>${DATASETS[v]}</b> ? Tous les participants verront ces données.`))) return;
      draft = null; resultRaceId = null;
      c.run(() => c.store.admin.setActiveDataset(v), `Espace ${DATASETS[v]} activé.`);
    },
    'seed-demo': async (el, c) => {
      if (!(await c.confirmBox('Charger (ou régénérer) les données de démonstration fictives ? L\'espace démo actuel sera remplacé. L\'espace officiel n\'est pas modifié.'))) return;
      await c.run(() => c.store.admin.seedDemo(), 'Données de démonstration chargées.', el);
      if (c.state.ds !== 'demo' && await c.confirmBox('Basculer maintenant la ligue sur l\'espace démonstration ?', { ok: 'Basculer' })) c.run(() => c.store.admin.setActiveDataset('demo'));
    },
    purge: async (el, c) => {
      const v = el.dataset.v;
      if (!(await c.confirmBox(`Supprimer définitivement toutes les données de l'espace <b>${DATASETS[v]}</b> ?`, { ok: 'Supprimer', danger: true }))) return;
      draft = null;
      c.run(() => c.store.admin.purgeDataset(v), 'Espace vidé.', el);
    },

    'adm-nudge': (el, c) => c.run(() => c.store.nudgeMember(el.dataset.id, el.dataset.t), 'Relance envoyée : notification dans quelques minutes si ce joueur les a activées (pas entre 22 h et 8 h).', el),
    /* Participants */
    'edit-member': (el, c) => {
      const uid = el.dataset.id, m = c.state.members[uid] || {};
      c.openModal(`<h2>Participant</h2><form data-submit="member" class="stack">
        <input type="hidden" name="uid" value="${esc(uid)}">
        <label>Pseudo<input name="name" value="${esc(m.name || '')}" required maxlength="30"></label>
        <label class="check"><input type="checkbox" name="admin" ${c.state.admins[uid] ? 'checked' : ''} ${uid === c.state.user.uid ? 'disabled' : ''}> Administrateur</label>
        <label class="check"><input type="checkbox" name="disabled" ${m.disabled ? 'checked' : ''} ${uid === c.state.user.uid ? 'disabled' : ''}> Désactivé (exclu de la ligue et des classements)</label>
        <button type="button" class="btn ghost danger-text" data-action="reset-player">Remettre à zéro (équipe, pronos, points)</button>
        <div class="row between"><button type="button" class="btn ghost danger-text" data-action="remove-member" data-id="${esc(uid)}" ${uid === c.state.user.uid ? 'disabled' : ''}>Retirer de la ligue</button><button class="btn primary">Enregistrer</button></div>
      </form>`, {
        submits: {
          member: async (f, fd, btn, cc) => {
            await cc.run(async () => {
              await cc.store.admin.updateMember(uid, { name: fd.get('name').trim(), disabled: uid !== cc.state.user.uid && fd.get('disabled') ? true : null });
              if (uid !== cc.state.user.uid) await cc.store.admin.setAdmin(uid, !!fd.get('admin'));
            }, 'Participant mis à jour.', btn);
            cc.closeModal();
          },
        },
        actions: {
          'reset-player': async (b, cc) => {
            if (!(await cc.confirmBox(`Remettre <b>${esc(m.name || 'ce joueur')}</b> à zéro ? Son équipe, ses transferts, ses pronostics des courses passées, ses tirs du jour et ses points sont effacés. Il repart avec le budget de départ. Le gage et les globes sont conservés.`, { danger: true, ok: 'Remettre à zéro' }))) return;
            await cc.run(() => cc.store.admin.resetPlayer(uid), 'Joueur remis à zéro.');
            cc.closeModal();
          },
          'remove-member': async (b, cc) => {
            if (!(await cc.confirmBox('Retirer ce participant ? Son profil est supprimé (son équipe reste archivée dans les données).', { danger: true, ok: 'Retirer' }))) return;
            await cc.run(() => cc.store.admin.removeMember(uid), 'Participant retiré.');
            cc.closeModal();
          },
        },
      });
    },
    'member-team': (el, c) => {
      const uid = el.dataset.id;
      const show = () => {
        const L = c.store.league();
        const p = L.participants.find(x => x.uid === uid);
        const txs = Object.entries(L.teams[uid]?.transactions || {}).sort((a, b) => a[1].at - b[1].at);
        return `<h2>Équipe de ${esc(p?.name || c.state.members[uid]?.name || uid)}</h2>
          <p class="muted">Budget ${fmtM(p?.budget || 0)} · Valeur ${fmtM(p?.teamValue || 0)} · Effectif : ${(p?.roster || []).map(x => esc(x.athlete?.name || x.id)).join(', ') || '—'}</p>
          <h3>Transactions</h3>
          ${txs.length ? `<div class="table-wrap"><table class="table"><tbody>${txs.map(([id, t]) => `<tr><td class="small">${esc(fmtDateTime(t.at))}</td><td>${t.type === 'buy' ? 'Achat' : 'Vente'}</td><td>${esc(L.athletes[t.athleteId]?.name || t.athleteId)}</td><td class="num">${fmtM(t.price)}</td><td><button class="icon-btn" data-action="del-tx" data-id="${esc(id)}" title="Annuler cette transaction">${icon('trash', 15)}</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune transaction.</p>'}
          <p class="muted small">Supprimer une transaction la retire de l'historique (correction d'erreur). Pensez à recalculer les courses validées ensuite.</p>`;
      };
      const m = c.openModal(show(), {
        actions: {
          'del-tx': async (b, cc) => {
            if (!(await cc.confirmBox('Annuler cette transaction ?', { danger: true }))) return;
            await cc.run(() => cc.store.admin.removeTransaction(uid, b.dataset.id), 'Transaction supprimée.');
            cc.closeModal();
          },
        },
      }, { wide: true });
      return m;
    },

    /* Biathlètes */
    'edit-athlete': (el, c) => {
      const id = el.dataset.id || null;
      const a = id ? c.L.athletes[id] : { gender: 'M', nation: 'FRA', price: 8, active: true };
      c.openModal(`<h2>${id ? 'Modifier' : 'Ajouter'} un biathlète</h2>
        <form data-submit="athlete" class="form-grid">
          <label class="full">Nom complet<input name="name" value="${esc(a.name || '')}" required maxlength="60"></label>
          <label>Catégorie<select name="gender"><option value="M" ${a.gender === 'M' ? 'selected' : ''}>Homme</option><option value="F" ${a.gender === 'F' ? 'selected' : ''}>Femme</option></select></label>
          <label>Nation<select name="nation">${nationOptions(a.nation)}</select></label>
          <label>Valeur (M)<input name="price" type="number" step="0.1" min="0" value="${a.price ?? ''}" required></label>
          <label class="check"><input type="checkbox" name="active" ${a.active !== false ? 'checked' : ''}> Disponible au mercato</label>
          <label class="full">URL de la photo (facultatif)<input name="photoUrl" type="url" value="${esc(a.photoUrl || '')}" placeholder="https://…"></label>
          <div class="full row between">${id ? '<button type="button" class="btn ghost danger-text" data-action="del-athlete">Supprimer</button>' : '<span></span>'}<button class="btn primary">Enregistrer</button></div>
        </form>`, {
        submits: {
          athlete: async (f, fd, btn, cc) => {
            const price = Number(fd.get('price'));
            if (!(price >= 0)) return cc.toast('Valeur invalide.', 'error');
            const ok = await cc.run(() => cc.store.admin.saveAthlete(id, { name: fd.get('name').trim(), gender: fd.get('gender'), nation: fd.get('nation'), price: round1(price), photoUrl: fd.get('photoUrl').trim(), active: !!fd.get('active') }), 'Biathlète enregistré.', btn);
            if (ok) cc.closeModal();
          },
        },
        actions: {
          'del-athlete': async (b, cc) => {
            const owners = cc.L.stats[id]?.owners || 0;
            if (!(await cc.confirmBox(`Supprimer ce biathlète ? ${owners ? `<b>${owners} participant(s)</b> le possèdent : préférez le rendre indisponible.` : ''}`, { danger: true, ok: 'Supprimer' }))) return;
            await cc.run(() => cc.store.admin.deleteAthlete(id), 'Biathlète supprimé.');
            cc.closeModal(); cc.closeModal();
          },
        },
      });
    },
    'import-athletes': (el, c) => {
      c.openModal(`<h2>Importer des biathlètes</h2>
        <p class="muted small howto">Une ligne par biathlète : <code>nom ; genre (H/F) ; nation (code IOC) ; valeur en M ; URL photo (facultatif)</code>. Séparateur « ; » ou tabulation. Un nom existant est mis à jour.</p>
        <form data-submit="imp-ath" class="stack"><textarea name="txt" rows="10" placeholder="Prénom Nom;H;FRA;12.5"></textarea><button class="btn primary">Importer</button></form>`, {
        submits: {
          'imp-ath': async (f, fd, btn, cc) => {
            const errs = []; const items = [];
            lines(fd.get('txt')).forEach((l, i) => {
              const [name, g, nat, price, photo] = splitLine(l);
              const gender = parseGender(g);
              if (!name || !gender || gender === 'X' || !nat || !(Number(String(price).replace(',', '.')) >= 0)) return errs.push(`Ligne ${i + 1} invalide : ${l}`);
              items.push({ name, gender, nation: nat.toUpperCase(), price: round1(Number(String(price).replace(',', '.'))), photoUrl: photo || '' });
            });
            if (errs.length) return cc.toast(errs.slice(0, 3).join(' · '), 'error');
            await cc.run(async () => { for (const it of items) { const ex = findAthlete(cc.store.league(), it.name, it.gender); await cc.store.admin.saveAthlete(ex, { ...it, active: true }); } }, `${items.length} biathlète(s) importé(s).`, btn);
            cc.closeModal();
          },
        },
      });
    },

    /* Calendrier */
    'edit-stage': (el, c) => {
      const id = el.dataset.id || null;
      const s = id ? c.L.stages[id] : { order: c.L.stageList.length + 1 };
      c.openModal(`<h2>${id ? 'Modifier' : 'Ajouter'} une étape</h2>
        <form data-submit="stage" class="form-grid">
          <label class="full">Nom<input name="name" value="${esc(s.name || '')}" required placeholder="Étape 1"></label>
          <label>Lieu<input name="location" value="${esc(s.location || '')}" required></label>
          <label>Pays<select name="country">${nationOptions(s.country)}</select></label>
          <label>Ordre<input name="order" type="number" min="1" value="${s.order || 1}"></label>
          <label class="full row gap-s"><input type="checkbox" name="summer" ${s.summer ? 'checked' : ''}> Étape d'été (ski-roues) : pronostics et tir du jour seulement, classement d'été séparé</label>
          <div class="full row between">${id ? '<button type="button" class="btn ghost danger-text" data-action="del-stage">Supprimer</button>' : '<span></span>'}<button class="btn primary">Enregistrer</button></div>
        </form>`, {
        submits: { stage: async (f, fd, btn, cc) => { const ok = await cc.run(() => cc.store.admin.saveStage(id, { name: fd.get('name').trim(), location: fd.get('location').trim(), country: fd.get('country'), order: Number(fd.get('order')) || 1, ...(fd.get('summer') ? { summer: true } : {}) }), 'Étape enregistrée.', btn); if (ok) cc.closeModal(); } },
        actions: { 'del-stage': async (b, cc) => { if (!(await cc.confirmBox('Supprimer cette étape ?', { danger: true }))) return; const ok = await cc.run(() => cc.store.admin.deleteStage(id).then(() => true), 'Étape supprimée.'); cc.closeModal(); if (ok) cc.closeModal(); } },
      });
    },
    'edit-race': (el, c) => {
      const id = el.dataset.id || null;
      const r = id ? c.L.races[id] : { stageId: c.L.stageList[c.L.stageList.length - 1]?.id, format: 'sprint', gender: 'M', status: 'scheduled' };
      c.openModal(`<h2>${id ? 'Modifier' : 'Ajouter'} une course</h2>
        <form data-submit="race" class="form-grid">
          <label class="full">Étape<select name="stageId" required>${c.L.stageList.map(s => `<option value="${esc(s.id)}" ${s.id === r.stageId ? 'selected' : ''}>${esc(s.name)} · ${esc(s.location || '')}</option>`).join('')}</select></label>
          <label>Format<select name="format">${opt(FORMATS, r.format)}</select></label>
          <label>Catégorie<select name="gender">${opt(GENDERS, r.gender)}</select></label>
          <label>Date et heure de départ<input name="start" type="datetime-local" value="${toLocalInput(r.start)}" required></label>
          <label>Statut<select name="status">${opt({ scheduled: 'Programmée', finished: 'Terminée', cancelled: 'Annulée' }, r.status)}</select></label>
          <div class="full row between">${id ? '<button type="button" class="btn ghost danger-text" data-action="del-race">Supprimer</button>' : '<span></span>'}<button class="btn primary">Enregistrer</button></div>
        </form>`, {
        submits: {
          race: async (f, fd, btn, cc) => {
            const start = fromLocalInput(fd.get('start'));
            if (!start) return cc.toast('Date invalide.', 'error');
            const fmt = fd.get('format'), g = fd.get('gender');
            if (FORMATS[fmt].mixed && g !== 'X') return cc.toast('Un relais mixte doit être en catégorie Mixte.', 'error');
            if (!FORMATS[fmt].mixed && g === 'X') return cc.toast('Seuls les relais mixtes sont en catégorie Mixte.', 'error');
            const ok = await cc.run(() => cc.store.admin.saveRace(id, { stageId: fd.get('stageId'), format: fmt, gender: g, start, status: fd.get('status') }), 'Course enregistrée.', btn);
            if (ok) cc.closeModal();
          },
        },
        actions: { 'del-race': async (b, cc) => { if (!(await cc.confirmBox('Supprimer cette course ainsi que ses résultats, points et pronostics ?', { danger: true }))) return; await cc.run(() => cc.store.admin.deleteRace(id), 'Course supprimée.'); cc.closeModal(); cc.closeModal(); } },
      });
    },
    'import-races': (el, c) => {
      c.openModal(`<h2>Importer des courses</h2>
        <p class="muted small howto">Une ligne par course : <code>étape ; lieu ; pays (code IOC) ; AAAA-MM-JJ HH:MM ; format ; genre (H/F/X)</code>.<br>Formats acceptés : ${Object.values(FORMATS).map(f => esc(f.label)).join(', ')}. L'étape est créée si elle n'existe pas. Heure dans votre fuseau horaire.</p>
        <form data-submit="imp-races" class="stack"><textarea name="txt" rows="10" placeholder="Étape 1;Lieu;SWE;2026-12-01 14:15;Sprint;F"></textarea><button class="btn primary">Importer</button></form>`, {
        submits: {
          'imp-races': async (f, fd, btn, cc) => {
            const errs = [], items = [];
            lines(fd.get('txt')).forEach((l, i) => {
              const [stage, loc, country, date, fmtS, gS] = splitLine(l);
              const fmt = parseFormat(fmtS), g = parseGender(gS);
              const start = fromLocalInput(String(date || '').replace(' ', 'T'));
              if (!stage || !fmt || !g || !start) return errs.push(`Ligne ${i + 1} invalide`);
              items.push({ stage, loc, country: (country || '').toUpperCase(), start, format: fmt, gender: FORMATS[fmt].mixed ? 'X' : g });
            });
            if (errs.length) return cc.toast(errs.slice(0, 3).join(' · '), 'error');
            await cc.run(async () => {
              const map = {};
              cc.L.stageList.forEach(s => { map[normName(s.name)] = s.id; });
              let order = cc.L.stageList.length;
              for (const it of items) {
                const k = normName(it.stage);
                if (!map[k]) map[k] = await cc.store.admin.saveStage(null, { name: it.stage, location: it.loc || '', country: it.country || '', order: ++order });
                await cc.store.admin.saveRace(null, { stageId: map[k], format: it.format, gender: it.gender, start: it.start, status: 'scheduled' });
              }
            }, `${items.length} course(s) importée(s).`, btn);
            cc.closeModal();
          },
        },
      });
    },

    /* Résultats */
    'row-add': (el, c) => { draft.rows.push(emptyRow(c.L.races[draft.raceId])); c.rerender(); },
    'row-add10': (el, c) => { const r = c.L.races[draft.raceId]; const start = draft.rows.length; for (let i = 0; i < 10; i++) draft.rows.push({ ...emptyRow(r), rank: String(start + i + 1) }); c.rerender(); },
    'row-del': (el, c) => { draft.rows.splice(Number(el.dataset.i), 1); if (!draft.rows.length) draft.rows.push(emptyRow(c.L.races[draft.raceId])); c.rerender(); },
    'sort-rows': (el, c) => { draft.rows.sort((a, b) => (num(a.rank) ?? 9999) - (num(b.rank) ?? 9999)); c.rerender(); },
    'reload-draft': (el, c) => { draft = null; c.rerender(); },
    'paste-results': (el, c) => {
      const race = c.L.races[draft.raceId];
      const relay = isRelay(race);
      c.openModal(`<h2>Coller un classement</h2>
        <p class="muted small howto">${relay ? 'Une ligne par équipe : <code>rang ; nation (code IOC) ; relayeurs séparés par des virgules ; temps ; tours de pénalité ; balles de pioche ; statut</code>'
          : '<b>Le plus simple :</b> sélectionnez le tableau de résultats sur biathlonresults.com, copiez-le et collez-le ici tel quel (rang, nom, nation, tirs et temps sont reconnus ; les biathlètes inconnus sont ajoutés automatiquement).<br>Format manuel possible : <code>rang ; nom ; temps ; temps de ski ; fautes ; statut (OK/DNF/DNS/DSQ/LAP) ; position de départ</code>'}. Séparateur « ; » ou tabulation. Les noms sont reconnus même inversés (NOM Prénom).</p>
        <form data-submit="paste" class="stack"><textarea name="txt" rows="12"></textarea>
        <label class="check"><input type="checkbox" name="replace" checked> Remplacer les lignes existantes</label>
        <button class="btn primary">Analyser et ajouter</button></form>`, {
        submits: {
          paste: async (f, fd, btn, cc) => {
            const L = cc.L, out = [], errs = [];
            lines(fd.get('txt')).forEach((l, i) => {
              const p = splitLine(l);
              if (relay) {
                const [rank, nat, mem, time, pen, sp, st] = p;
                const ids = String(mem || '').split(',').map(s => findAthlete(L, s.trim(), race.gender === 'X' ? null : race.gender) || '');
                if (!nat) return errs.push(`Ligne ${i + 1}`);
                while (ids.length < legsOf(race)) ids.push('');
                out.push({ rank: rank || '', nation: nat.toUpperCase(), athleteIds: ids.slice(0, legsOf(race)), time: time || '', penalties: pen || '', misses: sp || '', status: (st || (rank ? 'OK' : 'DNF')).toUpperCase() });
              } else if (!l.includes(';')) {
                // Copie directe d'une page de résultats (biathlonresults.com…) : colonnes devinées
                const r = smartRow(l);
                if (!r) return;
                const id = findAthlete(L, r.name, race.gender);
                out.push({ rank: r.rank ?? '', athleteId: id || '', _name: r.name, _nation: r.nation, nation: id ? L.athletes[id].nation : r.nation, time: r.time, skiTime: '', misses: r.misses ?? '', status: r.status, startPos: '' });
              } else {
                const [rank, name, time, ski, misses, st, sp] = p;
                const id = findAthlete(L, name, race.gender);
                if (!id) return errs.push(`« ${name} » introuvable (ligne ${i + 1})`);
                out.push({ rank: rank || '', athleteId: id, nation: L.athletes[id].nation, time: time || '', skiTime: ski || '', misses: misses ?? '', status: (st || (num(rank) ? 'OK' : 'DNF')).toUpperCase(), startPos: sp || '' });
              }
            });
            if (!out.length) return cc.toast(errs[0] || 'Aucune ligne reconnue.', 'error');
            // Biathlètes inconnus : créés automatiquement (valeur de départ 4 M, modifiable)
            const unknown = out.filter(r => !relay && !r.athleteId && r._name);
            if (unknown.length) {
              btn.disabled = true;
              for (const r of unknown) {
                const id = await cc.run(() => cc.store.admin.saveAthlete(null, { name: r._name, gender: race.gender, nation: r._nation || '', price: 4, active: true, photoUrl: '' }));
                if (id) r.athleteId = id; else errs.push(`« ${r._name} » non créé`);
              }
            }
            out.forEach(r => { delete r._name; delete r._nation; });
            if (unknown.length) cc.toast(`${unknown.length} nouveau(x) biathlète(s) ajouté(s) à la liste.`);
            const kept = out.filter(r => r.athleteId || r.nation);
            draft.rows = fd.get('replace') ? kept : [...draft.rows.filter(r => r.athleteId || r.nation), ...kept];
            cc.closeModal(); cc.rerender();
            cc.toast(`${out.length} ligne(s) ajoutée(s).${errs.length ? ` ${errs.length} non reconnue(s) : ${errs.slice(0, 2).join(', ')}` : ''}`, errs.length ? 'error' : 'ok');
          },
        },
      }, { wide: true });
    },
    'save-result': async (el, c) => {
      const race = c.L.races[draft.raceId];
      const relay = isRelay(race);
      const rows = draft.rows.filter(r => relay ? r.nation : r.athleteId).map(r => {
        const status = r.status || 'OK';
        const base = { rank: status === 'OK' ? num(r.rank) : null, time: r.time || '', misses: num(r.misses), status };
        return relay ? { ...base, nation: r.nation, athleteIds: (r.athleteIds || []).filter(Boolean), penalties: num(r.penalties) }
          : { ...base, athleteId: r.athleteId, nation: c.L.athletes[r.athleteId]?.nation || r.nation || '', skiTime: r.skiTime || '', ...(num(r.startPos) ? { startPos: num(r.startPos) } : {}) };
      });
      if (!rows.length) return c.toast('Aucune ligne complète à enregistrer.', 'error');
      const ids = rows.map(r => relay ? r.nation : r.athleteId);
      if (new Set(ids).size !== ids.length) return c.toast(`Un même ${relay ? 'pays' : 'biathlète'} apparaît deux fois.`, 'error');
      if (rows.some(r => r.status === 'OK' && !r.rank)) return c.toast('Chaque biathlète classé (statut OK) doit avoir un rang.', 'error');
      const ok = await c.run(() => c.store.admin.saveResult(draft.raceId, { rows, bestSkiId: draft.bestSkiId || null, bestShooterId: draft.bestShooterId || null }).then(() => true), 'Résultat enregistré. Pensez à valider pour distribuer les points.', el);
      if (ok) { draft = null; c.rerender(); }
    },
    'delete-result': async (el, c) => {
      if (!(await c.confirmBox('Supprimer le résultat et les points distribués pour cette course ?', { danger: true }))) return;
      await c.run(() => c.store.admin.deleteResult(draft.raceId), 'Résultat supprimé.');
      draft = null;
    },
    validate: async (el, c) => {
      const adjust = document.getElementById('adjust-prices')?.checked;
      const sc = await c.run(() => c.store.admin.validateRace(resultRaceId, { adjustPrices: adjust }), 'Points et gains distribués.', el);
      if (sc) draft = null;
    },
    unvalidate: async (el, c) => {
      if (!(await c.confirmBox('Annuler la distribution des points et gains de cette course ? (les variations de prix déjà appliquées sont conservées)'))) return;
      c.run(() => c.store.admin.unvalidateRace(resultRaceId), 'Distribution annulée.');
    },
    'recompute-all': async (el, c) => {
      if (!(await c.confirmBox('Recalculer toutes les courses validées avec les barèmes actuels ? (les valeurs marchandes ne sont pas réajustées)'))) return;
      c.run(() => c.store.admin.recomputeAll(), n => `${n} course(s) recalculée(s).`, el);
    },

    /* Mercato */
    'del-period': (el, c) => c.run(() => c.store.admin.deletePeriod(el.dataset.id), 'Période supprimée.'),

    /* Barèmes */
    'reset-scoring': async (el, c) => { if (await c.confirmBox('Rétablir le barème de points par défaut ?')) c.run(() => c.store.admin.saveScoring(DEFAULT_SCORING), 'Barème rétabli.'); },
    'reset-rewards': async (el, c) => { if (await c.confirmBox('Rétablir le barème de gains par défaut ?')) c.run(() => c.store.admin.saveRewards(DEFAULT_REWARDS), 'Barème rétabli.'); },

    /* Actualités */
    'del-news': (el, c) => c.run(() => c.store.admin.deleteNews(el.dataset.id), 'Actualité supprimée.'),

    /* Données */
    export: async (el, c) => {
      const data = await c.run(() => c.store.admin.exportDataset(), null, el);
      if (data) download(`fantasy-biathlon-${data.dataset}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
    },
    import: async (el, c) => {
      const file = document.getElementById('import-file')?.files?.[0];
      const target = document.getElementById('import-target')?.value;
      if (!file) return c.toast('Choisissez un fichier JSON.', 'error');
      let json;
      try { json = JSON.parse(await file.text()); } catch { return c.toast('Le fichier n\'est pas un JSON valide.', 'error'); }
      if (!(await c.confirmBox(`Remplacer tout l'espace <b>${DATASETS[target]}</b> par le contenu de <b>${esc(file.name)}</b> ?`, { danger: true, ok: 'Importer' }))) return;
      draft = null;
      c.run(() => c.store.admin.importDataset(json, target), 'Import terminé.', el);
    },
  },
  submits: {
    invite: (f, fd, btn, c) => c.run(() => c.store.admin.setInviteCode(fd.get('code').trim()), 'Code d\'invitation enregistré.', btn),
    settings: (f, fd, btn, c) => c.run(() => c.store.admin.saveSettings({
      leagueName: fd.get('leagueName').trim(), initialBudget: Number(fd.get('initialBudget')),
      maxMen: Number(fd.get('maxMen')), maxWomen: Number(fd.get('maxWomen')), generalPredictionWeight: Number(fd.get('generalPredictionWeight')), championshipCoef: Number(fd.get('championshipCoef')) || 1, championshipPredCoef: Number(fd.get('championshipPredCoef')) || 1, hostNationCoef: Number(fd.get('hostNationCoef')) || 1, homeStageCoef: Number(fd.get('homeStageCoef')) || 1, finalePredCoef: Number(fd.get('finalePredCoef')) || 1, gageFinal: String(fd.get('gageFinal') || '').trim().slice(0, 140),
    }), 'Paramètres enregistrés.', btn),
    'points-adjust': (f, fd, btn, c) => {
      const p = c.store.league().participants.find(x => x.uid === fd.get('uid')), target = Number(fd.get('target'));
      if (!p || !Number.isFinite(target)) return;
      const delta = round1(target - (p.general - (p.pointsAdjust || 0)));   // écart calculé sans l'ancienne correction
      return c.run(() => c.store.admin.saveSettings({ [`pointsAdjust/${p.uid}`]: delta || null }), `${p.name} : total fixé à ${fmtPts(target)} pts.`, btn);
    },
    'summer-bonus': (f, fd, btn, c) => c.run(() => c.store.admin.saveSettings({ summerBonusFirst: Number(fd.get('summerBonusFirst')) || 0, summerBonusStep: Number(fd.get('summerBonusStep')) || 0, summerBonusMin: Number(fd.get('summerBonusMin')) || 0 }), 'Barème d\'été enregistré.', btn),
    'mercato-mode': (f, fd, btn, c) => c.run(() => c.store.admin.saveSettings({ mercatoMode: fd.get('mercatoMode'), mercatoBufferHours: Number(fd.get('mercatoBufferHours')) || 0, maxTransfers: Math.max(0, Math.round(Number(fd.get('maxTransfers')) || 0)) }), 'Mercato mis à jour.', btn),
    'add-period': (f, fd, btn, c) => {
      const start = fromLocalInput(fd.get('start')), end = fromLocalInput(fd.get('end'));
      if (!start || !end || end <= start) return c.toast('Dates de période invalides.', 'error');
      c.run(() => c.store.admin.savePeriod(null, { label: fd.get('label').trim() || 'Mercato', start, end }), 'Période ajoutée.', btn);
    },
    'price-auto': (f, fd, btn, c) => c.run(() => c.store.admin.saveSettings({
      priceAutoEnabled: !!fd.get('priceAutoEnabled'), priceAutoFactor: Number(fd.get('priceAutoFactor')) || 0, priceAutoMaxPct: Number(fd.get('priceAutoMaxPct')) || 0,
      priceMin: Number(fd.get('priceMin')) || 0, priceMax: Number(fd.get('priceMax')) || 999,
    }), 'Réglages enregistrés.', btn),
    prices: (f, fd, btn, c) => {
      const changes = {};
      for (const [id, v] of fd.entries()) { const a = c.L.athletes[id]; const p = round1(Number(v)); if (a && p >= 0 && p !== Number(a.price)) changes[id] = p; }
      if (!Object.keys(changes).length) return c.toast('Aucun prix modifié.');
      c.run(() => c.store.admin.setPrices(changes), `${Object.keys(changes).length} prix mis à jour.`, btn);
    },
    scoring: (f, fd, btn, c) => {
      const list = k => String(fd.get(k) || '').split(/[,;\s]+/).filter(Boolean).map(Number).filter(n => !Number.isNaN(n));
      const s = { rankPoints: list('rankPoints'), relayRankPoints: list('relayRankPoints'), coef: {} };
      if (!s.rankPoints.length) return c.toast('Le barème de classement est vide.', 'error');
      Object.keys(SCORING_LABELS).forEach(k => { s[k] = Number(fd.get(k)) || 0; });
      Object.keys(FORMATS).forEach(k => { s.coef[k] = Number(fd.get('coef_' + k)) || 0; });
      c.run(() => c.store.admin.saveScoring(s), 'Barème enregistré.', btn);
    },
    rewards: (f, fd, btn, c) => {
      const r = {}; Object.keys(REWARD_LABELS).forEach(k => { r[k] = fd.has(k) ? Number(fd.get(k)) || 0 : (c.L.rewards?.[k] ?? DEFAULT_REWARDS[k]); });
      c.run(() => c.store.admin.saveRewards(r), 'Gains enregistrés.', btn);
    },
    news: (f, fd, btn, c) => c.run(() => c.store.admin.saveNews(null, { title: fd.get('title').trim(), body: fd.get('body').trim(), at: c.store.now() }), 'Actualité publiée.', btn).then(() => f.reset()),
  },
};
