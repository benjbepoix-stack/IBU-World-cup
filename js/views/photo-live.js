// Réglage d'une photo directement sur la vraie page : l'administrateur voit l'en-tête, les cartes et le texte
// par-dessus la photo, et la déplace (un doigt) ou la zoome (deux doigts) au même endroit.
// Bandeau d'un onglet et accueil d'un stade : la page elle-même. Pop-up d'un stade : la vraie pop-up, 1re page.
import { esc } from '../core/utils.js';
import { PHOTOS } from '../config/photos.js';
import { photoFrame, layerStyles, shrinkImage, bakeFrame, recompress, visibleRegion, refFrames, POPUP_SUFFIX } from '../core/photo-frame.js';
import { icon } from '../ui.js';
import { openStory } from './story.js';

let live = null;   // réglage en cours : { k, label, x, y, z, src, fresh, route, popup, venue, c }
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const routeNow = () => location.hash.replace(/^#\/?/, '').split('/')[0] || 'accueil';

// Le bandeau de l'application demande ici le cadrage en cours (sinon il remettrait la photo enregistrée à chaque rendu)
export function liveBandStyles(routeId, settings) {
  if (!live || live.popup || live.route !== routeId) return null;
  return layerStyles(photoFrame(settings, live.k, { draft: live }));
}

// Élément qui porte la photo sur la page : bandeau du haut, ou photo de la 1re page de la pop-up
function target() {
  if (live.popup) {
    const box = document.querySelector('.modal.story .sty-photo');
    return box && { box, img: box.querySelector('.dh-img'), bg: box.querySelector('.dh-bg') };
  }
  const box = document.querySelector('.page-band');
  return box && { box, img: box.querySelector('.page-band-img'), bg: box.querySelector('.page-band-bg') };
}

function paint() {
  if (!live) return;
  const t = target(), ls = layerStyles(photoFrame(live.c.store.league().settings, live.k, { draft: live }));
  if (t?.img && t.img.getAttribute('style') !== ls.img) t.img.setAttribute('style', ls.img);
  if (t?.bg && t.bg.getAttribute('style') !== ls.bg) t.bg.setAttribute('style', ls.bg);
  const ui = live.ui; if (!ui) return;
  guide(t);
  ui.querySelector('#pl-range').value = Math.round(live.z * 100);
  ui.querySelector('#pl-zv').textContent = `${Math.round(live.z * 100)} %`;
  ui.querySelector('#pl-orig').hidden = !live.src;
}

// Bandeau d'une page : l'autre format (ordinateur vu d'un téléphone, téléphone vu d'un ordinateur) a une autre
// proportion et montre donc une autre partie de la photo. Un cadre pointillé l'indique, assombri autour.
const wide = () => window.innerWidth >= 900;
function guide(t) {
  const el = live.ui.querySelector('.pl-guide'), box = el.querySelector('i');
  const r = t?.box.getBoundingClientRect();
  if (live.popup || !live.nat || !r?.width || live.z < 1) { el.hidden = true; return; }
  const refs = refFrames(live.route === 'accueil', r.height), o = wide() ? refs.phone : refs.pc;
  const { w, h } = live.nat, cur = visibleRegion(w, h, r.width, r.height, live.x, live.y, live.z), oth = visibleRegion(w, h, o.W, o.H, live.x, live.y, live.z);
  const L = cur.l + oth.x0 * cur.S, T = cur.t + oth.y0 * cur.S, R = cur.l + oth.x1 * cur.S, B = cur.t + oth.y1 * cur.S;
  // L'autre format montre au moins tout ce qui est à l'écran : rien à signaler
  if (L <= 1 && T <= 1 && R >= r.width - 1 && B >= r.height - 1) { el.hidden = true; return; }
  el.hidden = false;
  el.setAttribute('style', `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`);
  box.setAttribute('style', `left:${L}px;top:${T}px;width:${R - L}px;height:${B - T}px`);
  const lb = el.querySelector('b');
  lb.textContent = `Visible sur ${o.label}`;
  lb.setAttribute('style', `left:${Math.max(8, Math.min(L + 8, r.width - 150))}px;top:${Math.max(8, Math.min(T + 8, r.height - 30))}px`);
}

// Taille réelle de l'image : le déplacement suit le doigt au pixel près
function loadNat() {
  live.nat = null;
  const f = photoFrame(live.c.store.league().settings, live.k, { draft: live }); if (!f.src) return;
  const i = new Image(), cur = live; i.onload = () => { if (live === cur) { live.nat = { w: i.naturalWidth, h: i.naturalHeight }; paint(); } }; i.src = f.src;
}

function barHtml() {
  const stage = live.k.startsWith('stage:');
  const what = live.popup ? 'photo de la pop-up' : stage ? 'photo de l\'accueil' : 'bandeau de la page';
  return `<div class="pl-guide" hidden aria-hidden="true"><i></i><b></b></div>
  <div class="pl-touch" aria-label="Zone de réglage de la photo"></div>
  <div class="pl-bar" role="dialog" aria-label="Régler la photo">
    <p class="pl-title"><b>${esc(live.label)}</b> · ${what}<br><span>Glissez n'importe où · pincez pour zoomer</span></p>
    <div class="pl-zoom"><button type="button" class="pl-btn round" data-pl="z" data-d="-1" aria-label="Élargir">−</button>
      <input type="range" min="50" max="300" step="1" id="pl-range" aria-label="Zoom"><b id="pl-zv"></b>
      <button type="button" class="pl-btn round" data-pl="z" data-d="1" aria-label="Zoomer">+</button></div>
    <div class="pl-tools">
      <label class="pl-btn">${icon('upload', 15)} Changer l'image<input type="file" accept="image/*" id="pl-file" hidden></label>
      <button type="button" class="pl-btn" data-pl="reset">Recentrer</button>
      <button type="button" class="pl-btn" data-pl="orig" id="pl-orig">${stage ? 'Retirer' : 'Photo d\'origine'}</button>
    </div>
    <div class="pl-end"><button type="button" class="pl-btn" data-pl="cancel">Annuler</button><button type="button" class="pl-btn primary" data-pl="save">Enregistrer</button></div>
  </div>`;
}

function mountUi() {
  const ui = document.createElement('div');
  ui.className = 'photo-live';
  ui.innerHTML = barHtml();
  document.body.appendChild(ui);
  live.ui = ui;
  const touch = ui.querySelector('.pl-touch'), range = ui.querySelector('#pl-range');
  range.addEventListener('input', () => { live.z = clampN(Number(range.value) / 100, 0.5, 3); paint(); });
  ui.querySelector('#pl-file').addEventListener('change', async e => {
    const file = e.target.files?.[0]; if (!file) return;
    // Accueil (plein écran) : image gardée en haute définition pendant le réglage, seule la partie cadrée est enregistrée
    const big = !live.popup && live.route === 'accueil';
    try { live.src = await shrinkImage(file, big ? { max: 4096, budget: Infinity, qualities: [0.92] } : { max: 1800, budget: 520e3, qualities: [0.86, 0.8] }); live.fresh = big; live.x = 50; live.y = 50; live.z = 1; loadNat(); paint(); }
    catch (err) { alert(err.message); }
    e.target.value = '';
  });
  ui.addEventListener('click', e => {
    const b = e.target.closest('[data-pl]'); if (!b) return;
    const a = b.dataset.pl, d = photoFrame({}, live.k);
    if (a === 'z') { live.z = clampN(Math.round((live.z + Number(b.dataset.d) * 0.1) * 100) / 100, 0.5, 3); paint(); }
    else if (a === 'reset') { live.x = live.src ? 50 : d.x; live.y = live.src ? 50 : d.y; live.z = 1; paint(); }
    else if (a === 'orig') { live.src = null; live.fresh = false; live.x = d.x; live.y = d.y; live.z = 1; loadNat(); paint(); }
    else if (a === 'cancel') stop();
    else if (a === 'save') save(b);
  });
  // Gestes : un doigt déplace, deux doigts zooment (souris : glisser, molette)
  const pts = new Map(); let base = null;
  const snap = () => {
    const p = [...pts.values()], r = target()?.box.getBoundingClientRect(); if (!r) { base = null; return; }
    base = { x: live.x, y: live.y, z: live.z, r, cx: p.reduce((s, q) => s + q.x, 0) / p.length, cy: p.reduce((s, q) => s + q.y, 0) / p.length,
      d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const overflow = r => {
    if (!live.nat) return { ox: r.width * 0.5, oy: r.height * 0.5 };
    const s = Math.max(r.width / live.nat.w, r.height / live.nat.h);
    return { ox: live.nat.w * s - r.width, oy: live.nat.h * s - r.height };
  };
  touch.addEventListener('pointerdown', e => { e.preventDefault(); touch.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); snap(); touch.classList.add('grab'); });
  touch.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !base) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()];
    const cx = p.reduce((s, q) => s + q.x, 0) / p.length, cy = p.reduce((s, q) => s + q.y, 0) / p.length;
    if (p.length > 1 && base.d) live.z = clampN(base.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / base.d, 0.5, 3);
    // Déplacement à l'écran pour 1 % de cadrage : l'image glisse (débord × zoom) et le point d'ancrage du zoom aussi ((zoom − 1) × taille)
    const { ox, oy } = overflow(base.r);
    const kx = ((live.z - 1) * base.r.width + live.z * ox) / 100, ky = ((live.z - 1) * base.r.height + live.z * oy) / 100;
    if (Math.abs(kx) > 0.05) live.x = clampN(base.x - (cx - base.cx) / kx, 0, 100);
    if (Math.abs(ky) > 0.05) live.y = clampN(base.y - (cy - base.cy) / ky, 0, 100);
    paint();
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size) snap(); else { base = null; touch.classList.remove('grab'); } };
  touch.addEventListener('pointerup', up); touch.addEventListener('pointercancel', up);
  touch.addEventListener('wheel', e => { e.preventDefault(); live.z = clampN(live.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.5, 3); paint(); }, { passive: false });
}

async function save(btn) {
  const L = live, c = L.c, { x, y, z, k } = L;
  let src = L.src, pos = `${Math.round(x * 10) / 10}% ${Math.round(y * 10) / 10}%`, zoom = Math.round(z * 100) / 100;
  const stageKey = k.startsWith('stage:') ? k.slice(6) : null;
  const ok = await c.run(async () => {
    // Nouvelle photo d'accueil : on n'enregistre que la partie cadrée, en haute définition
    if (L.fresh && src) {
      const r = target().box.getBoundingClientRect(), refs = refFrames(true, r.height);
      if (z >= 1) ({ custom: src, pos, zoom } = await bakeFrame(src, { W: r.width, H: r.height, x, y, z }, { others: [refs.phone, refs.pc] }));
      else src = await recompress(src);
    }
    if (stageKey) await c.store.admin.saveStagePhoto(stageKey, src ? { pos, zoom, custom: src } : null);
    else await c.store.admin.saveSettings({ [`photoPos/${k}`]: pos, [`photoZoom/${k}`]: zoom, [`photoCustom/${k}`]: src || null });
    return true; }, 'Photo enregistrée.', btn);
  if (ok) stop();
}

// Fin du réglage : retour dans l'administration, à la hauteur de la vignette réglée
function stop() {
  if (!live) return;
  const { c, k, popup, venue, ui, mo } = live;
  live = null;
  ui?.remove(); mo?.disconnect();
  document.body.classList.remove('photo-live');
  window.removeEventListener('hashchange', onNav);
  if (popup && document.querySelector('.modal.story')) c.closeModal();
  if (venue) c.store.setPhotoPreview(null);
  if (routeNow() !== 'admin') location.hash = '#/admin'; else c.rerender();
  let n = 0;
  const find = () => { const el = document.querySelector(`[data-action="photo-edit"][data-k="${CSS.escape(k)}"]`); if (el) el.scrollIntoView({ block: 'center' }); else if (n++ < 20) setTimeout(find, 100); };
  setTimeout(find, 150);
}
// Navigation ailleurs pendant le réglage (bouton retour du téléphone) : on abandonne sans rien enregistrer
function onNav() {
  if (!live || live.popup || routeNow() === live.route) return;
  const ui = live.ui, venue = live.venue, c = live.c;
  live = null; ui?.remove(); document.body.classList.remove('photo-live'); window.removeEventListener('hashchange', onNav);
  if (venue) c.store.setPhotoPreview(null);
}

export function openPhotoLive(k, c, label) {
  if (live) stop();
  const L = c.store.league(), f = photoFrame(L.settings, k, { base: true });
  const stageKey = k.startsWith('stage:') ? k.slice(6) : null;
  const popup = k === 'aujourdhui' || !!stageKey?.endsWith(POPUP_SUFFIX);
  const venue = stageKey ? (popup ? stageKey.slice(0, -POPUP_SUFFIX.length) : stageKey) : null;
  live = { k, c, popup, venue, route: popup ? null : stageKey ? 'accueil' : k, label: label || PHOTOS.tabs[k]?.label || k,
    x: f.x, y: f.y, z: f.z, src: (stageKey ? L.settings.stagePhotos?.[stageKey]?.custom : L.settings.photoCustom?.[k]) || null };
  document.body.classList.add('photo-live');
  // Les photos de ce stade, et son texte, comme la semaine où il sera affiché
  if (venue) c.store.setPhotoPreview(venue);
  if (popup) {
    if (!document.querySelector('.modal.story')) openStory({ ...c, L: c.store.league() }, { manual: true });
    // La pop-up se redessine parfois (compte à rebours, changement de page) : on remet la photo réglée
    live.mo = new MutationObserver(() => requestAnimationFrame(paint));
    live.mo.observe(document.body, { childList: true, subtree: true });
  } else {
    if (routeNow() !== live.route) location.hash = '#/' + live.route;
    window.addEventListener('hashchange', onNav);
  }
  window.scrollTo(0, 0);
  mountUi(); loadNat(); paint();
  setTimeout(paint, 300);
}
