// Notifications push (Firebase Cloud Messaging) : activation sur l'appareil, préférences du joueur.
// Données : push/{uid}/tokens/{id} = { token, at, device }  ·  push/{uid}/prefs/{type} = false pour couper
//           push/{uid}/test = date d'une demande de notification test (envoyée par le robot)
// Sur iPhone, les notifications web ne marchent que si l'app est ajoutée à l'écran d'accueil (iOS 16.4+).

import { vapidKey } from '../config/firebase-config.js';
import { backend, state, now } from './store.js';
import { DEFAULT_PREFS } from './push-types.js';

const FIREBASE_VERSION = '10.12.2';
const LS_TOKEN = 'lpg-push-token';
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* stockage indisponible */ } } };

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const deviceName = () => isIOS() ? (/iPad/.test(navigator.userAgent) ? 'iPad' : 'iPhone') : /Android/i.test(navigator.userAgent) ? 'Android' : 'Ordinateur';
export const deviceLabel = () => ({ iPhone: 'cet iPhone', iPad: 'cet iPad', Android: 'ce téléphone', Ordinateur: 'cet appareil' })[deviceName()];

// État sur cet appareil : off (pas configuré) · install (iPhone : ajouter à l'écran d'accueil) · unsupported ·
// denied (bloquées dans les réglages) · ask (à activer) · on (activées)
export function pushStatus() {
  if (!backend || backend.type !== 'firebase' || !vapidKey) return 'off';
  const api = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && !isStandalone()) return 'install';
  if (!api) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && ls.get(LS_TOKEN)) return 'on';
  return 'ask';
}

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function messagingApi() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [{ getApp }, M] = await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-messaging.js`)]);
  if (!(await M.isSupported())) throw new Error('Notifications non disponibles sur ce navigateur.');
  return { M, messaging: M.getMessaging(getApp()) };
}
async function registration() {
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  return reg;
}

// Enregistre (ou rafraîchit) le jeton de cet appareil dans Firebase
async function saveToken() {
  const uid = state.user?.uid; if (!uid) throw new Error('Connexion requise.');
  const reg = await registration();
  const { M, messaging } = await messagingApi();
  const token = await M.getToken(messaging, { vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Impossible d\'obtenir l\'autorisation de cet appareil.');
  const id = await sha(token);
  const old = ls.get(LS_TOKEN);
  const updates = { [`push/${uid}/tokens/${id}`]: { token, at: now(), device: deviceName() } };
  if (old && old !== id) updates[`push/${uid}/tokens/${old}`] = null;
  await backend.db.update(updates);
  ls.set(LS_TOKEN, id);
  ls.set('lpg-push-refresh', String(Date.now()));
}

// À appeler directement dans le geste de l'utilisateur (iPhone : la demande d'autorisation doit suivre un toucher)
export async function enablePush() {
  if (!('Notification' in window)) throw new Error('Notifications non disponibles sur ce navigateur.');
  const perm = await Notification.requestPermission();
  if (perm === 'denied') throw new Error('Notifications refusées. Pour changer d\'avis : Réglages de l\'iPhone › Notifications › Le Petit Globe.');
  if (perm !== 'granted') throw new Error('Notifications non autorisées.');
  await saveToken();
}

export async function disablePush() {
  const uid = state.user?.uid; const id = ls.get(LS_TOKEN);
  try { const { M, messaging } = await messagingApi(); await M.deleteToken(messaging); } catch { /* jeton déjà invalide */ }
  if (uid && id) await backend.db.set(`push/${uid}/tokens/${id}`, null);
  ls.set(LS_TOKEN, null);
}

// Au lancement : le jeton peut changer (réinstallation, mise à jour d'iOS) ; on le rafraîchit une fois par jour.
export async function refreshPush() {
  if (pushStatus() !== 'on') return;
  if (Date.now() - (Number(ls.get('lpg-push-refresh')) || 0) < 20 * 3600e3) return;
  try { await saveToken(); } catch (e) { console.warn('Notifications', e); }
}

export async function loadPush() {
  const uid = state.user?.uid; if (!uid) return { prefs: { ...DEFAULT_PREFS }, devices: 0 };
  const v = (await backend.db.get(`push/${uid}`)) || {};
  return { prefs: { ...DEFAULT_PREFS, ...(v.prefs || {}) }, devices: Object.keys(v.tokens || {}).length };
}
export const savePref = (key, val) => backend.db.set(`push/${state.user.uid}/prefs/${key}`, val);
export const requestTest = () => backend.db.set(`push/${state.user.uid}/test`, now());

// Proposition d'activation (une seule fois par appareil, l'app de l'écran d'accueil compte comme un autre appareil)
export const pushAsked = () => !!ls.get('lpg-push-asked');
export const markPushAsked = () => ls.set('lpg-push-asked', String(Date.now()));
