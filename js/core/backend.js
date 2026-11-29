// Couche d'accès aux données : Firebase (Auth + Realtime Database) ou mode local (navigateur).
// Les deux implémentations exposent la même interface, ce qui permet de tester l'application
// sans configuration puis de basculer sur Firebase en renseignant js/config/firebase-config.js.

import { firebaseConfig } from '../config/firebase-config.js';

const FIREBASE_VERSION = '10.12.2';
const clean = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

export function isFirebaseConfigured() {
  const c = firebaseConfig || {};
  return !!(c.apiKey && !/^VOTRE/i.test(c.apiKey) && c.databaseURL && !/votre-projet/.test(c.databaseURL));
}

export async function createBackend() {
  const forceLocal = new URLSearchParams(location.search).has('local');
  if (isFirebaseConfigured() && !forceLocal) return firebaseBackend();
  return localBackend();
}

/* ---------------------------------------------------------------- Firebase */

async function firebaseBackend() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [{ initializeApp }, A, D] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-database.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = D.getDatabase(app);
  let offset = 0;
  D.onValue(D.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  const connListeners = new Set();
  D.onValue(D.ref(db, '.info/connected'), s => connListeners.forEach(f => f(!!s.val())));

  return {
    type: 'firebase',
    now: () => Date.now() + offset,
    onConnection: f => { connListeners.add(f); return () => connListeners.delete(f); },
    auth: {
      onChange: cb => A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null)),
      signIn: (email, pw) => A.signInWithEmailAndPassword(auth, email, pw),
      signUp: (email, pw) => A.createUserWithEmailAndPassword(auth, email, pw),
      signOut: () => A.signOut(auth),
      reset: email => A.sendPasswordResetEmail(auth, email),
    },
    db: {
      on: (path, cb, onErr) => D.onValue(D.ref(db, path), s => cb(s.val()), e => onErr && onErr(e)),
      get: async path => (await D.get(D.ref(db, path))).val(),
      set: (path, v) => D.set(D.ref(db, path), clean(v)),
      update: updates => D.update(D.ref(db), clean(updates)),
      remove: path => D.remove(D.ref(db, path)),
      newKey: path => D.push(D.ref(db, path)).key,
    },
  };
}

/* ------------------------------------------------------------- Mode local */

function localBackend() {
  const KEY = 'fantasy-biathlon-local-db';
  const ACC = 'fantasy-biathlon-local-accounts';
  const SES = 'fantasy-biathlon-local-session';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('Stockage local indisponible', e); } };

  let tree = read(KEY, {});
  const listeners = new Set();
  const authListeners = new Set();
  let current = read(SES, null);

  const split = p => String(p).split('/').filter(Boolean);
  const getAt = path => split(path).reduce((n, k) => (n == null ? null : n[k] ?? null), tree);
  function setAt(path, value) {
    const keys = split(path);
    if (!keys.length) { tree = value ?? {}; return; }
    let n = tree;
    for (let i = 0; i < keys.length - 1; i++) {
      if (n[keys[i]] == null || typeof n[keys[i]] !== 'object') n[keys[i]] = {};
      n = n[keys[i]];
    }
    const last = keys[keys.length - 1];
    if (value === null || value === undefined) delete n[last]; else n[last] = value;
    prune(tree);
  }
  function prune(node) {
    if (!node || typeof node !== 'object') return;
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (v && typeof v === 'object') { prune(v); if (!Array.isArray(v) && !Object.keys(v).length) delete node[k]; }
    }
  }
  const related = (a, b) => { const x = split(a).join('/'), y = split(b).join('/'); return !x || !y || x === y || x.startsWith(y + '/') || y.startsWith(x + '/'); };
  function notify(paths) {
    write(KEY, tree);
    for (const l of listeners) {
      if (paths.some(p => related(p, l.path))) {
        const v = getAt(l.path);
        queueMicrotask(() => l.cb(v === null ? null : clean(v)));
      }
    }
  }

  const delay = () => new Promise(r => setTimeout(r, 30));
  const err = (code, message) => Object.assign(new Error(message), { code });
  const setUser = u => { current = u; write(SES, u); authListeners.forEach(f => f(u)); };

  // Synchronisation entre onglets
  window.addEventListener('storage', e => {
    if (e.key === KEY) { tree = read(KEY, {}); notify(['']); }
  });

  return {
    type: 'local',
    now: () => Date.now(),
    onConnection: f => { f(true); return () => {}; },
    auth: {
      onChange: cb => { authListeners.add(cb); queueMicrotask(() => cb(current)); return () => authListeners.delete(cb); },
      async signIn(email, pw) {
        await delay();
        const acc = read(ACC, {})[String(email).toLowerCase()];
        if (!acc || acc.pw !== pw) throw err('auth/invalid-credential', 'Identifiants incorrects');
        setUser({ uid: acc.uid, email: acc.email });
      },
      async signUp(email, pw) {
        await delay();
        const all = read(ACC, {});
        const k = String(email).toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(k)) throw err('auth/invalid-email', 'E-mail invalide');
        if (all[k]) throw err('auth/email-already-in-use', 'Déjà utilisé');
        if (!pw || pw.length < 6) throw err('auth/weak-password', 'Trop court');
        const uid = 'local-' + Math.random().toString(36).slice(2, 10);
        all[k] = { uid, email: k, pw };
        write(ACC, all);
        // En mode local, le premier compte créé est administrateur.
        if (!getAt('admins') || !Object.keys(getAt('admins')).length) { setAt(`admins/${uid}`, true); notify(['admins']); }
        setUser({ uid, email: k });
      },
      async signOut() { setUser(null); },
      async reset() { throw err('local', 'Réinitialisation par e-mail indisponible en mode local.'); },
      // Mode local : les comptes n'existent que sur cet appareil, on peut donc choisir un nouveau mot de passe ici.
      localAccounts: () => Object.keys(read(ACC, {})),
      async localReset(email, pw) {
        await delay();
        const all = read(ACC, {}), k = String(email).toLowerCase().trim();
        if (!all[k]) throw err('auth/user-not-found', 'Aucun compte avec cet e-mail sur cet appareil.');
        if (!pw || pw.length < 6) throw err('auth/weak-password', 'Trop court');
        all[k].pw = pw; write(ACC, all);
        setUser({ uid: all[k].uid, email: all[k].email });
      },
    },
    db: {
      on(path, cb) {
        const l = { path, cb };
        listeners.add(l);
        const v = getAt(path);
        queueMicrotask(() => cb(v === null ? null : clean(v)));
        return () => listeners.delete(l);
      },
      async get(path) { return clean(getAt(path)); },
      async set(path, v) { await delay(); setAt(path, clean(v)); notify([path]); },
      async update(updates) {
        await delay();
        const u = clean(updates);
        Object.entries(u).forEach(([p, v]) => setAt(p, v));
        notify(Object.keys(u));
      },
      async remove(path) { await delay(); setAt(path, null); notify([path]); },
      newKey: () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    },
  };
}
