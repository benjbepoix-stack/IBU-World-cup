// Photos des onglets : quelle image afficher et avec quel cadrage.
// Utilisé à la fois par le bandeau de l'application et par l'éditeur de l'administration,
// pour que l'aperçu soit exactement ce que verront les joueurs.
import { PHOTOS } from '../config/photos.js';

export const parsePos = s => { const m = /^\s*(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%\s*$/.exec(String(s || '')); return m ? [Number(m[1]), Number(m[2])] : null; };
// Fondu des bords quand la photo est plus petite que le bandeau (zoom < 100 %)
const FADE = 'linear-gradient(to right, transparent, #000 16%, #000 84%, transparent), linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)';

const narrowScreen = () => typeof window !== 'undefined' && window.innerWidth < 900;

// Cadrage d'une photo : { src, x, y, z, custom } (x, y en %, z = zoom, 1 = 100 %)
// route « stage:<lieu> » = photo d'accueil d'un stade, « stage:<lieu>--popup » = sa photo de pop-up (settings.stagePhotos).
// Accueil et pop-up affichent les photos du stade de la semaine (settings.stageBg) s'il y en a, sauf avec { base: true }.
// La pop-up suit le stade de sa prochaine course (settings.popupBg) et prend sa photo d'accueil s'il n'a pas de photo de pop-up.
export const POPUP_SUFFIX = '--popup';
export function photoFrame(settings, route, { draft, base } = {}) {
  const st = settings || {}, bg = route === 'aujourdhui' ? (st.popupBg || st.stageBg) : st.stageBg;
  if (!draft && !base && bg?.key) {
    const k = route === 'accueil' && bg.home ? bg.key : route === 'aujourdhui' && (bg.popup || bg.home) ? bg.key + (bg.popup ? POPUP_SUFFIX : '') : null;
    if (k) return { ...photoFrame(st, 'stage:' + k), route, hasPos: true, stage: bg };
  }
  const stageKey = route.startsWith('stage:') ? route.slice(6) : null;
  const sp = stageKey ? (st.stagePhotos?.[stageKey] || {}) : null;
  const popup = !!stageKey && stageKey.endsWith(POPUP_SUFFIX);
  const tab = PHOTOS.tabs?.[stageKey ? (popup ? 'aujourdhui' : 'accueil') : route];
  const custom = draft?.src !== undefined ? draft.src : (sp ? sp.custom || null : (st.photoCustom?.[route] || null));
  const home = route === 'accueil' || (!!stageKey && !popup);
  const original = home ? ((narrowScreen() && PHOTOS.heroMobile) || PHOTOS.hero || tab?.src) : tab?.src;
  const saved = parsePos(sp ? sp.pos : st.photoPos?.[route]);
  const def = stageKey ? [50, 50] : (parsePos(tab?.pos) || [50, 50]);
  const [x, y] = draft ? [draft.x, draft.y] : (saved || def);
  const z = draft ? draft.z : (Number(sp ? sp.zoom : st.photoZoom?.[route]) || 1);
  // Photo d'étape non remplie : aucune image par défaut (la vignette reste vide)
  return { src: custom || (stageKey ? '' : original) || '', x, y, z, custom: !!custom, hasPos: !!(draft || saved || (stageKey && custom)), def, route };
}

// Styles des deux calques : la photo nette et, derrière, la même photo floutée et agrandie.
// Le fondu des bords laisse ainsi apparaître les couleurs de la photo elle-même, jamais un fond uni.
export function layerStyles(f) {
  const pos = `${f.x}% ${f.y}%`;
  const usePos = f.hasPos || f.route !== 'accueil';
  // Pas d'illustration de secours : fond uni le temps que la photo charge
  let img = `background-image:${f.src ? `url('${f.src}')` : 'none'}${usePos ? `;background-position:${pos}` : ''}`;
  // Zoom : on agrandit le calque lui-même (et non transform: scale, que Safari peut dessiner flou)
  if (f.z !== 1) img += `;inset:auto;left:${-(f.z - 1) * f.x}%;top:${-(f.z - 1) * f.y}%;width:${f.z * 100}%;height:${f.z * 100}%`;
  if (f.z < 1) img += `;-webkit-mask-image:${FADE};mask-image:${FADE};-webkit-mask-composite:source-in;mask-composite:intersect`;
  const bg = f.z < 1 && f.src ? `background-image:url('${f.src}');background-position:${pos}` : 'display:none';
  return { img, bg };
}

// Image choisie sur l'appareil -> Image chargée
async function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image illisible sur cet appareil.')); i.src = src; });
}
// Encode un canevas (WebP, ou JPEG sur iPhone) sous un poids maximal : la qualité baisse d'abord un peu, la taille ensuite.
function encode(c, budget, qualities) {
  let cur = c, out = '';
  for (let k = 0; k < 6; k++) {
    for (const q of qualities) {
      out = cur.toDataURL('image/webp', q);
      if (!out.startsWith('data:image/webp')) out = cur.toDataURL('image/jpeg', q);
      if (out.length <= budget) return out;
    }
    const n = document.createElement('canvas'); n.width = Math.round(cur.width * 0.88); n.height = Math.round(cur.height * 0.88);
    const g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, n.width, n.height); cur = n;
  }
  return out;
}
// Redimensionne une image choisie sur l'appareil pour l'enregistrer dans la ligue.
export async function shrinkImage(file, { max = 1600, budget = 520e3, qualities = [0.8] } = {}) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Choisissez une image (JPEG, PNG, WebP ou HEIC).');
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImage(url);
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
    return encode(c, budget, qualities);
  } finally { URL.revokeObjectURL(url); }
}

// Partie de l'image visible dans un cadre W × H (en pixels de l'image) : même calcul que layerStyles
// (background-size: cover, position x % y %, zoom z par agrandissement du calque).
// l, t : coin haut-gauche de l'image dans le cadre ; S : pixels d'écran par pixel d'image.
export function visibleRegion(iw, ih, W, H, x, y, z) {
  const S = Math.max(W / iw, H / ih) * z, l = (W - iw * S) * x / 100, t = (H - ih * S) * y / 100;
  return { x0: -l / S, y0: -t / S, x1: (W - l) / S, y1: (H - t) / S, S, l, t };
}
// Formats de référence du bandeau : téléphone (393 × 852) et ordinateur (1440 × 900).
// Accueil : 62 % de la hauteur de l'écran, 640 px au plus ; autres pages : hauteur fixe du bandeau.
export function refFrames(home, bandH) {
  const h = vh => home ? Math.min(vh * 0.62, 640) : bandH;
  return { phone: { W: 393, H: h(852), label: 'téléphone' }, pc: { W: 1440, H: h(900), label: 'ordinateur' } };
}
// Cadrage (pos, zoom) qui montre exactement la zone r (pixels de l'image cw × ch) dans un cadre W × H
function frameFor(cw, ch, W, H, r) {
  const s0 = Math.max(W / cw, H / ch), S = W / (r.x1 - r.x0), dw = cw * S, dh = ch * S;
  const x = dw - W > 0.5 ? r.x0 * S / (dw - W) * 100 : 50, y = dh - H > 0.5 ? r.y0 * S / (dh - H) * 100 : 50;
  const c = v => Math.round(Math.max(0, Math.min(100, v)) * 100) / 100;
  return { pos: `${c(x)}% ${c(y)}%`, zoom: Math.round(Math.max(1, S / s0) * 1000) / 1000 };
}

// Photo d'accueil (zoom ≥ 100 %) : on n'enregistre que la partie utile de l'image, en haute définition.
// Partie utile = ce que montre l'écran du réglage + ce que montreront les autres formats (others : téléphone,
// ordinateur) avec le même cadrage ; l'écran du réglage retrouve exactement son cadre (pos et zoom recalculés),
// et un ordinateur garde sa bande large au lieu d'un agrandissement flou du cadre du téléphone.
export async function bakeFrame(src, { W, H, x, y, z }, { others = [], targetH = 1700, maxSide = 4096, budget = 760e3, qualities = [0.9, 0.85, 0.8, 0.74] } = {}) {
  const im = await loadImage(src), iw = im.naturalWidth, ih = im.naturalHeight;
  const r0 = visibleRegion(iw, ih, W, H, x, y, z);
  let cx0 = r0.x0, cy0 = r0.y0, cx1 = r0.x1, cy1 = r0.y1;
  for (const o of others) {
    const r = visibleRegion(iw, ih, o.W, o.H, x, y, z);
    cx0 = Math.min(cx0, r.x0); cy0 = Math.min(cy0, r.y0); cx1 = Math.max(cx1, r.x1); cy1 = Math.max(cy1, r.y1);
  }
  cx0 = Math.max(0, Math.floor(cx0)); cy0 = Math.max(0, Math.floor(cy0)); cx1 = Math.min(iw, Math.ceil(cx1)); cy1 = Math.min(ih, Math.ceil(cy1));
  const cw = cx1 - cx0, ch = cy1 - cy0;
  // Résolution : le cadre du réglage garde ≈ targetH pixels de haut (écran de téléphone net), sans dépasser maxSide
  const k = Math.min(1, targetH / (r0.y1 - r0.y0), maxSide / Math.max(cw, ch));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(cw * k)); c.height = Math.max(1, Math.round(ch * k));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, cx0, cy0, cw, ch, 0, 0, c.width, c.height);
  const kx = c.width / cw, ky = c.height / ch;
  const f = frameFor(c.width, c.height, W, H, { x0: (r0.x0 - cx0) * kx, y0: (r0.y0 - cy0) * ky, x1: (r0.x1 - cx0) * kx, y1: (r0.y1 - cy0) * ky });
  return { custom: encode(c, budget, qualities), ...f };
}
// Recompresse une image déjà chargée (data URL) sous un poids maximal
export async function recompress(src, { max = 2400, budget = 760e3, qualities = [0.9, 0.84, 0.78] } = {}) {
  const im = await loadImage(src), s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  return encode(c, budget, qualities);
}

// Photo de profil : carré recadré au centre, petit (≈ 10 Ko) car lu par tous les joueurs de la ligue
export async function squareThumb(file, size = 192) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Choisissez une image (JPEG, PNG, WebP ou HEIC).');
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image illisible sur cet appareil.')); i.src = url; });
    const side = Math.min(im.naturalWidth, im.naturalHeight);
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    let out = '';
    for (const q of [0.82, 0.7, 0.55]) { out = c.toDataURL('image/jpeg', q); if (out.length < 45000) break; }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
