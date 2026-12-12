// Petits utilitaires partagés (formatage, échappement, temps).

// Événements spéciaux (étape à domicile, Mondiaux, finale) : annoncés à partir du lundi 0 h (heure de Paris)
// de la semaine de la 1re course, et jamais avant la dernière course de l'étape précédente ; puis jusqu'à la
// dernière course de l'étape. Même règle pour la pop-up (story), les alertes de l'accueil et la notification push.
const PARIS = 'Europe/Paris';
const parisOffset = t => {   // décalage de Paris par rapport à UTC à l'instant t (ms)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: PARIS, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
};
// Lundi 0 h (heure de Paris) de la semaine qui contient l'instant t
export function parisMonday(t) {
  const local = new Date(t + parisOffset(t));
  const back = (local.getUTCDay() + 6) % 7;   // lundi = 0
  const guess = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back);
  return guess - parisOffset(guess - parisOffset(guess));
}
// Minuit (heure de Paris) du jour qui contient l'instant t
export function parisDayStart(t) {
  const local = t + parisOffset(t);
  const guess = t - (((local % 86400e3) + 86400e3) % 86400e3);
  return guess + (parisOffset(t) - parisOffset(guess));
}
// Étape affichée sur l'accueil (texte et photo) : la dernière commencée jusqu'à 6 h après sa dernière course, puis la suivante
export const homeStage = (stageList = [], t = Date.now()) => { const l = stageList.filter(s => s.first); return l.find(s => s.last && s.last + 6 * 3600e3 >= t) || l[l.length - 1] || null; };
// Début de l'annonce d'une étape : lundi de sa semaine, ou fin de l'étape précédente si elle est plus tardive
export function eventAnnounceFrom(s, stageList = []) {
  if (!s?.first) return null;
  const prevLast = Math.max(0, ...stageList.filter(x => x !== s && x.id !== s.id && x.last && x.first && x.first < s.first).map(x => x.last));
  return Math.max(parisMonday(s.first), prevLast ? prevLast + 1 : 0);
}
export const eventAnnounced = (s, t, stageList = []) => !!(s?.first && s.last && s.last > t && t >= eventAnnounceFrom(s, stageList));

// Photo d'étape (fond de l'accueil et de la pop-up) : une par stade, repérée par le nom du lieu.
export const stageVenue = s => s ? (s.location || String(s.name || '').replace(/^.*?(world cup|world championships|coupe du monde)\s*(biathlon)?\s*/i, '') || s.name || '') : '';
export const venueKey = s => stageVenue(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Étape « de la semaine » : la photo bascule à la même heure que les annonces d'événements (lundi de la semaine
// de l'étape, jamais avant la fin de l'étape précédente) ; avant la 1re étape, aucune ; après la dernière, elle reste.
export function photoStage(stageList = [], t = Date.now()) {
  let cur = null;
  for (const s of stageList) { const from = eventAnnounceFrom(s, stageList); if (from !== null && from <= t && (!cur || s.first > cur.first)) cur = s; }
  return cur;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const num = v => (v === '' || v === null || v === undefined || Number.isNaN(Number(v))) ? null : Number(v);
export const round1 = n => Math.round((Number(n) || 0) * 10) / 10;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const values = o => (o ? Object.values(o).filter(Boolean) : []);
export const entries = o => (o ? Object.entries(o).filter(([, v]) => v) : []);

export function fmtM(n, signed = false) {
  const v = round1(n);
  const s = v.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (signed && v > 0 ? '+' : '') + s + '\u00a0M';
}

export function fmtPts(n, signed = false) {
  const v = round1(n);
  const s = v.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return (signed && v > 0 ? '+' : '') + s;
}

export function fmtDate(ms, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('fr-FR', opts);
}
export function fmtHour(ms) {
  if (!ms) return '—';
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
export function fmtDateTime(ms) {
  if (!ms) return '—';
  return `${fmtDate(ms, { day: 'numeric', month: 'short', year: 'numeric' })} · ${fmtHour(ms)}`;
}

export function countdown(target, now = Date.now()) {
  let s = Math.max(0, Math.floor((target - now) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const p = n => String(n).padStart(2, '0');
  if (d > 0) return `${d} j ${p(h)} h ${p(m)} min`;
  return `${p(h)}:${p(m)}:${p(s)}`;
}

// "1:02:03.4", "22:31.5", "45.2" -> secondes
export function parseTime(str) {
  if (str === null || str === undefined || str === '') return null;
  if (typeof str === 'number') return str;
  const clean = String(str).trim().replace(',', '.').replace(/^\+/, '');
  if (!/^[\d:.]+$/.test(clean)) return null;
  const parts = clean.split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function fmtSeconds(sec) {
  if (sec === null || sec === undefined) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function toLocalInput(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function fromLocalInput(str) {
  if (!str) return null;
  const t = new Date(str).getTime();
  return Number.isNaN(t) ? null : t;
}

export function slug(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function normName(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function initials(name) {
  // Mots commençant par une lettre ou un chiffre : « Sarah (démo) » donne « S », pas « S( »
  const ws = String(name || '').split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w));
  return ws.length ? ws.slice(0, 2).map(w => [...w][0]).join('').toUpperCase() : '?';
}

export function download(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function errorMessage(e) {
  const code = e?.code || '';
  const map = {
    'auth/invalid-credential': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/wrong-password': 'Mot de passe incorrect.',
    'auth/user-not-found': 'Aucun compte avec cette adresse.',
    'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse.',
    'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).',
    'auth/invalid-email': 'Adresse e-mail invalide.',
    'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
    'auth/network-request-failed': 'Connexion réseau impossible.',
    'PERMISSION_DENIED': 'Action refusée par la base de données (droits insuffisants ou délai dépassé).',
  };
  if (map[code]) return map[code];
  const msg = String(e?.message || e || 'Erreur inconnue');
  if (/permission[_ ]denied/i.test(msg)) return map.PERMISSION_DENIED;
  return msg;
}
