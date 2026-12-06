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

// Photo plein écran (accueil) : on n'enregistre que la partie cadrée, exactement, à la résolution d'un écran
// de téléphone (≈ 1300 × 2800 px). Sur un écran d'un autre format, « cover » en rogne juste un peu les bords. Bien plus net qu'une photo
// entière réduite, pour le même poids. Reproduit exactement background-size: cover + position + zoom.
export async function bakeFrame(src, { W, H, x, y, z }, { targetH = 2000, margin = 0, budget = 760e3, qualities = [0.9, 0.85, 0.8, 0.74] } = {}) {
  const im = await loadImage(src), iw = im.naturalWidth, ih = im.naturalHeight;
  const s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
  const left = (W - dw) * x / 100, top = (H - dh) * y / 100, ox = W * x / 100, oy = H * y / 100;
  // zone visible, ramenée dans l'image (pixels d'origine)
  const toImg = (px, py) => [((ox + (px - ox) / z) - left) / s, ((oy + (py - oy) / z) - top) / s];
  let [x0, y0] = toImg(0, 0), [x1, y1] = toImg(W, H);
  const mx = (x1 - x0) * margin, my = (y1 - y0) * margin;
  const cx0 = Math.max(0, x0 - mx), cy0 = Math.max(0, y0 - my), cx1 = Math.min(iw, x1 + mx), cy1 = Math.min(ih, y1 + my);
  const cw = cx1 - cx0, ch = cy1 - cy0;
  const k = Math.min(1, targetH * (1 + 2 * margin) / ch);
  const c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, cx0, cy0, cw, ch, 0, 0, c.width, c.height);
  // position qui remet le cadre choisi au même endroit (marges parfois inégales au bord de la photo)
  const lx = x0 - cx0, rx = cx1 - x1, ty = y0 - cy0, by = cy1 - y1;
  const px = lx + rx > 0.5 ? lx / (lx + rx) * 100 : 50, py = ty + by > 0.5 ? ty / (ty + by) * 100 : 50;
  return { custom: encode(c, budget, qualities), pos: `${Math.round(px * 10) / 10}% ${Math.round(py * 10) / 10}%`, zoom: 1 };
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
