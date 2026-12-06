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
// La pop-up prend la photo d'accueil du stade si elle n'a pas la sienne.
export const POPUP_SUFFIX = '--popup';
export function photoFrame(settings, route, { draft, base } = {}) {
  const st = settings || {}, bg = st.stageBg;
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
  if (f.z !== 1) img += `;transform:scale(${f.z});transform-origin:${pos}`;
  if (f.z < 1) img += `;-webkit-mask-image:${FADE};mask-image:${FADE};-webkit-mask-composite:source-in;mask-composite:intersect`;
  const bg = f.z < 1 && f.src ? `background-image:url('${f.src}');background-position:${pos}` : 'display:none';
  return { img, bg };
}

// Redimensionne une image choisie sur l'appareil (WebP, ou JPEG sur iPhone) pour l'enregistrer dans la ligue.
// On baisse d'abord légèrement la qualité, et seulement ensuite la taille, pour garder une image nette.
export async function shrinkImage(file, { max = 1600, budget = 520e3, qualities = [0.8] } = {}) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Choisissez une image (JPEG, PNG, WebP ou HEIC).');
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image illisible sur cet appareil.')); i.src = url; });
    let side = max, out = '';
    for (let k = 0; k < 6; k++) {
      const s = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
      for (const q of qualities) {
        out = c.toDataURL('image/webp', q);
        if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
        if (out.length <= budget) return out;
      }
      side = Math.round(side * 0.85);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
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
