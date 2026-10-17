/**
 * Firebase Auth + Firestore sync. Loaded lazily and only when VITE_FIREBASE_* is configured;
 * without it the app is a complete offline/guest app.
 *
 * Merge rule: newest updatedAt wins, per document. A stale server copy can never delete newer
 * local work, because deletions are tombstones with their own updatedAt.
 */
import { getState, migrateGuestInto, normaliseDoc, normaliseProfile, normaliseSettings, putDoc, remote, switchSpace, type CollectionName } from './store';

const env = import.meta.env;
export const firebaseConfigured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);

export interface AuthUser {
  uid: string;
  email: string | null;
  name: string | null;
}

type AuthListener = (u: AuthUser | null) => void;
let fb: Promise<any> | null = null;
let currentUser: AuthUser | null = null;
const authListeners = new Set<AuthListener>();
let unsubs: (() => void)[] = [];
let profileReady = false;
const readyListeners = new Set<() => void>();
/** True once the signed-in account's profile has been read from the server (or we gave up waiting). */
export function isProfileReady() {
  return profileReady;
}
export function onProfileReady(l: () => void): () => void {
  readyListeners.add(l);
  return () => readyListeners.delete(l);
}
function markReady() {
  if (profileReady) return;
  profileReady = true;
  for (const l of readyListeners) l();
}

const COLLECTIONS: CollectionName[] = ['templates', 'workouts', 'body', 'exercises'];
const REMOTE_NAME: Record<CollectionName, string> = { templates: 'templates', workouts: 'workouts', body: 'bodyweight', exercises: 'exercises' };

function load() {
  if (!firebaseConfigured) return null;
  if (!fb) {
    fb = (async () => {
      const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
      const app = initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        // On Firebase Hosting the app's own domain serves /__/auth/handler; using it keeps
        // redirect sign-in working in browsers that partition third-party storage.
        authDomain: /\.(web\.app|firebaseapp\.com)$/.test(location.hostname) ? location.hostname : env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      });
      const a = auth.getAuth(app);
      const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      auth.onAuthStateChanged(a, (u: any) => onUser(u ? { uid: u.uid, email: u.email, name: u.displayName } : null));
      auth.getRedirectResult(a).catch(() => {});
      return { auth, a, fs, db };
    })();
  }
  return fb;
}

export function initSync() {
  load();
}

export function onAuth(l: AuthListener): () => void {
  authListeners.add(l);
  l(currentUser);
  return () => authListeners.delete(l);
}

function strip(doc: any) {
  // Firestore rejects undefined
  return JSON.parse(JSON.stringify(doc));
}

async function onUser(u: AuthUser | null) {
  for (const f of unsubs) f();
  unsubs = [];
  remote.push = null;
  currentUser = u;
  profileReady = false;
  if (!u) {
    if (getState().space !== 'guest') switchSpace('guest');
    for (const l of authListeners) l(null);
    return;
  }
  if (getState().space !== u.uid) {
    migrateGuestInto(u.uid);
    switchSpace(u.uid);
  }
  for (const l of authListeners) l(u);
  setTimeout(markReady, 4000); // offline: don't wait forever
  const { fs, db } = await load()!;
  const base = (name: string) => fs.collection(db, 'users', u.uid, name);

  remote.push = (col, doc) => {
    if (col === 'body' && !getState().settings.syncBody) return;
    const ref = col === 'profile' || col === 'settings' ? fs.doc(db, 'users', u.uid, col, 'main') : fs.doc(base(REMOTE_NAME[col as CollectionName]), doc.id);
    fs.setDoc(ref, strip(doc)).catch((e: any) => console.warn('ANVIL sync write failed (kept locally)', e));
  };

  // collections
  for (const col of COLLECTIONS) {
    let first = true;
    unsubs.push(
      fs.onSnapshot(base(REMOTE_NAME[col]), (snap: any) => {
        const local = new Map<string, any>((getState()[col] as any[]).map((d) => [d.id, d]));
        const seen = new Set<string>();
        snap.forEach((d: any) => {
          const r = normaliseDoc(col, { ...d.data(), id: d.id });
          if (!r) return;
          seen.add(r.id);
          const l = local.get(r.id);
          if (!l || r.updatedAt > l.updatedAt) putDoc(col, r, false, true);
          else if (l.updatedAt > r.updatedAt) remote.push?.(col, l);
        });
        // first snapshot: push anything the server has never seen (offline work, migrated guest data)
        if (first) {
          first = false;
          for (const [id, l] of local) if (!seen.has(id)) remote.push?.(col, l);
        }
      }, (e: any) => console.warn('ANVIL sync read failed', col, e)),
    );
  }
  // singletons
  for (const name of ['profile', 'settings'] as const) {
    unsubs.push(
      fs.onSnapshot(fs.doc(db, 'users', u.uid, name, 'main'), (d: any) => {
        if (name === 'profile') setTimeout(markReady, 0);
        const st = getState();
        const local = st[name];
        if (!d.exists()) {
          if (local.updatedAt) remote.push?.(name, local);
          return;
        }
        const r = name === 'profile' ? normaliseProfile(d.data()) : normaliseSettings(d.data());
        if (r.updatedAt > local.updatedAt) {
          localStorage.setItem(`anvil:${st.space}:${name}`, JSON.stringify(r));
          switchSpace(st.space); // reload from storage, re-emit
        } else if (local.updatedAt > r.updatedAt) remote.push?.(name, local);
      }),
    );
  }
}

export async function signInGoogle(): Promise<void> {
  const f = await load();
  if (!f) throw new Error('Sign-in is not configured yet.');
  const provider = new f.auth.GoogleAuthProvider();
  // Installed PWAs on mobile block popups; redirect works everywhere.
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  if (standalone) await f.auth.signInWithRedirect(f.a, provider);
  else await f.auth.signInWithPopup(f.a, provider);
}

export async function signInEmail(email: string, password: string, create: boolean): Promise<void> {
  const f = await load();
  if (!f) throw new Error('Sign-in is not configured yet.');
  if (create) await f.auth.createUserWithEmailAndPassword(f.a, email, password);
  else await f.auth.signInWithEmailAndPassword(f.a, email, password);
}

export async function resetPassword(email: string): Promise<void> {
  const f = await load();
  if (!f) throw new Error('Sign-in is not configured yet.');
  await f.auth.sendPasswordResetEmail(f.a, email);
}

export async function signOut(): Promise<void> {
  const f = await load();
  if (f) await f.auth.signOut(f.a);
}

export function authErrorText(e: any): string {
  const code: string = e?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Email or password is wrong.';
  if (code.includes('email-already-in-use')) return 'That email already has an account. Sign in instead.';
  if (code.includes('weak-password')) return 'Use at least 6 characters.';
  if (code.includes('invalid-email')) return 'That email address doesn’t look right.';
  if (code.includes('network')) return 'No connection. Try again, or use the app without an account for now.';
  if (code.includes('popup-closed') || code.includes('cancelled-popup')) return '';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a minute and try again.';
  return e?.message ?? 'Something went wrong.';
}
