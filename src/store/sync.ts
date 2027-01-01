/**
 * Firebase Auth + Firestore sync. Loaded lazily and only when VITE_FIREBASE_* is configured;
 * without it the app is a complete offline/guest app.
 *
 * Merge rule: newest updatedAt wins, per document. A stale server copy can never delete newer
 * local work, because deletions are tombstones with their own updatedAt.
 */
import { isNative, nativeGoogleIdToken, nativeGoogleSignOut } from './native';
import { cleanBuys, getState, migrateGuestInto, normaliseDoc, normaliseProfile, normaliseSettings, putDoc, remote, saveSettings, switchSpace, type CollectionName } from './store';
import type { Settings } from '../lib/types';

const env = import.meta.env;
export const firebaseConfigured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);

export interface AuthUser {
  uid: string;
  email: string | null;
  name: string | null;
  emailVerified: boolean;
  createdAt: number | null;
  /** signed in with Google (the admin must be) */
  google?: boolean;
}

/**
 * While an account is paused the server refuses its writes. Sending them anyway would loop
 * (refused → server copy comes back older → resend), so they wait on the phone instead.
 */
let writesPaused = false;
export function setCloudWritesPaused(paused: boolean) {
  const resume = writesPaused && !paused;
  writesPaused = paused;
  // back from a pause: run the sign-in sync again so everything logged meanwhile goes up
  if (resume && currentUser) setTimeout(() => currentUser && onUser(currentUser), 0);
}

/** Other modules (account, plan) attach to sign-in here; each returns its own cleanup. */
export const signedInHooks: ((u: AuthUser, f: { fs: any; db: any }) => (() => void) | void)[] = [];

type AuthListener = (u: AuthUser | null) => void;
let fb: Promise<any> | null = null;
let currentUser: AuthUser | null = null;
const authListeners = new Set<AuthListener>();
/**
 * False until Firebase has said who is signed in (it restores the saved session a moment after
 * launch). Until then "no user" means "not known yet", not "signed out", so screens must not show
 * sign-in prompts. If Firebase never answers (it failed to load), it turns true after a few seconds.
 */
let authKnown = !firebaseConfigured;
export function isAuthKnown() {
  return authKnown;
}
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
        // Sign-in must run on the app's own domain, or browsers that partition third-party
        // storage (Chrome, Safari, installed web apps) drop the result and the user comes back
        // signed out. Firebase Hosting serves /__/auth/* itself; on Render a rewrite proxies it
        // (see README) and VITE_FIREBASE_AUTH_DOMAIN is set to the Render address.
        authDomain: /\.(web\.app|firebaseapp\.com)$/.test(location.hostname) ? location.hostname : env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      });
      // App Check: proves requests come from this app, so scripts using the public config can't
      // write to Firestore. Only when a reCAPTCHA Enterprise site key is set (see README).
      if (env.VITE_APPCHECK_SITE_KEY) {
        try {
          const ac = await import('firebase/app-check');
          ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(env.VITE_APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
        } catch (e) {
          console.warn('ANVIL App Check failed to start', e);
        }
      }
      // the Android app keeps the session in IndexedDB and never loads Google's sign-in iframe
      const a = isNative ? auth.initializeAuth(app, { persistence: auth.indexedDBLocalPersistence }) : auth.getAuth(app);
      const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      auth.onAuthStateChanged(a, (u: any) => onUser(u ? { uid: u.uid, email: u.email, name: u.displayName, emailVerified: !!u.emailVerified, createdAt: Date.parse(u.metadata?.creationTime ?? '') || null, google: (u.providerData ?? []).some((p: any) => p?.providerId === 'google.com') } : null));
      if (!isNative) auth.getRedirectResult(a).catch((e: any) => {
        console.warn('ANVIL redirect sign-in failed', e);
        window.dispatchEvent(new CustomEvent('anvil:auth-error', { detail: authErrorText(e) }));
      });
      return { auth, a, fs, db };
    })();
  }
  return fb;
}

/** The loaded Firebase modules, or null when sync isn't configured. */
export function firebase(): Promise<{ auth: any; a: any; fs: any; db: any }> | null {
  return load();
}

export function initSync() {
  load();
  setTimeout(() => {
    if (authKnown) return;
    authKnown = true;
    for (const l of authListeners) l(currentUser);
  }, 8000);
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
  authKnown = true;
  profileReady = false;
  writesPaused = false;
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
  if (currentUser?.uid !== u.uid) return; // signed out while loading
  const base = (name: string) => fs.collection(db, 'users', u.uid, name);
  for (const h of signedInHooks) {
    try {
      const off = h(u, { fs, db });
      if (off) unsubs.push(off);
    } catch (e) {
      console.warn('ANVIL sign-in hook failed', e);
    }
  }

  remote.push = (col, doc) => {
    if (writesPaused) return;
    if (col === 'body' && !getState().settings.syncBody) return;
    const ref = col === 'profile' || col === 'settings' ? fs.doc(db, 'users', u.uid, col, 'main') : fs.doc(base(REMOTE_NAME[col as CollectionName]), doc.id);
    if (col === 'settings') {
      // shield purchases are added on the server, never replaced, so another phone's buy survives
      // this write; everything else in settings is newest-wins as usual
      const { shieldBuys, ...rest } = strip(doc);
      const data = Array.isArray(shieldBuys) && shieldBuys.length ? { ...rest, shieldBuys: fs.arrayUnion(...shieldBuys) } : rest;
      fs.setDoc(ref, data, { merge: true }).catch((e: any) => console.warn('ANVIL sync write failed (kept locally)', e));
      return;
    }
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
        // newest wins for settings, except streak shields: a shield bought on any device stays bought
        let mergedBuys: number[] | null = null;
        if (name === 'settings') {
          const a = (r as Settings).shieldBuys;
          const m = cleanBuys([...a, ...(local as Settings).shieldBuys]);
          if (m.length !== a.length || m.length !== (local as Settings).shieldBuys.length) mergedBuys = m;
        }
        if (r.updatedAt > local.updatedAt) {
          const keep = mergedBuys ? { ...r, shieldBuys: mergedBuys } : r;
          localStorage.setItem(`anvil:${st.space}:${name}`, JSON.stringify(keep));
          switchSpace(st.space); // reload from storage, re-emit
          // the server copy lacks a shield bought here: send it back with the same stamp
          if (mergedBuys && mergedBuys.length !== (r as Settings).shieldBuys.length) remote.push?.(name, keep);
        } else if (local.updatedAt > r.updatedAt) {
          if (mergedBuys) {
            saveSettings({ shieldBuys: mergedBuys }); // pushes the merged copy
          } else remote.push?.(name, local);
        } else if (mergedBuys) saveSettings({ shieldBuys: mergedBuys });
      }),
    );
  }
}

export async function signInGoogle(): Promise<void> {
  const f = await load();
  if (!f) throw new Error('Sign-in is not configured yet.');
  if (isNative) {
    // the Android app: the phone's own Google account picker, then Firebase with that token
    const token = await nativeGoogleIdToken();
    if (!token) return;
    try {
      await f.auth.signInWithCredential(f.a, f.auth.GoogleAuthProvider.credential(token));
    } catch (e: any) {
      const c = String(e?.code ?? '');
      if (c.includes('invalid-credential') || c.includes('invalid-idp-response'))
        throw Object.assign(new Error('Firebase rejected the Google sign-in. The VITE_GOOGLE_WEB_CLIENT_ID GitHub secret must be the Web client ID from this same Firebase project (Authentication → Sign-in method → Google → Web SDK configuration).'), { code: 'native-google' });
      throw e;
    }
    return;
  }
  const provider = new f.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // An installed app (home-screen icon) opens the Google popup in a separate browser tab that
  // can't hand the result back, so the user returns signed out. There, use a full-page
  // redirect, which only works when sign-in runs on the app's own domain.
  if (installedApp() && sameDomainAuth()) {
    await f.auth.signInWithRedirect(f.a, provider);
    return;
  }
  try {
    await f.auth.signInWithPopup(f.a, provider);
  } catch (e: any) {
    const code: string = e?.code ?? '';
    if (code.includes('popup-blocked') || code.includes('operation-not-supported') || code.includes('web-storage-unsupported')) {
      await f.auth.signInWithRedirect(f.a, provider);
      return;
    }
    throw e;
  }
}

function installedApp(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}
/** True when /__/auth/* is served from this very domain (Firebase Hosting, or the Render proxy). */
export function sameDomainAuth(): boolean {
  const d = /\.(web\.app|firebaseapp\.com)$/.test(location.hostname) ? location.hostname : env.VITE_FIREBASE_AUTH_DOMAIN;
  return d === location.host || d === location.hostname;
}

export async function signInEmail(email: string, password: string, create: boolean): Promise<void> {
  const f = await load();
  if (!f) throw new Error('Sign-in is not configured yet.');
  if (create) {
    const cred = await f.auth.createUserWithEmailAndPassword(f.a, email, password);
    // Spotr needs a verified email (it spends a shared quota): send the link straight away
    try {
      await f.auth.sendEmailVerification(cred.user);
    } catch {}
  } else await f.auth.signInWithEmailAndPassword(f.a, email, password);
}

/** Send the verification link again to the signed-in email account. */
export async function resendVerification(): Promise<void> {
  const f = await load();
  const u = f?.a.currentUser;
  if (!u) throw new Error('Sign in first.');
  await f.auth.sendEmailVerification(u);
}

export async function resetPassword(email: string): Promise<void> {
  const f = await load();
  if (!f) throw new Error('Sign-in is not configured yet.');
  await f.auth.sendPasswordResetEmail(f.a, email);
}

/** A fresh Firebase ID token for the signed-in user, or null (guest / not configured). */
export async function idToken(): Promise<string | null> {
  const f = await load();
  const u = f?.a.currentUser;
  if (!u) return null;
  try {
    // just verified the email in another tab or app? pick it up, so the token says so
    if (!u.emailVerified) {
      await u.reload().catch(() => {});
      if (f.a.currentUser?.emailVerified) return await f.a.currentUser.getIdToken(true);
    }
    return await u.getIdToken();
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  const f = await load();
  if (f) await f.auth.signOut(f.a);
  await nativeGoogleSignOut();
}

export function authErrorText(e: any): string {
  const code: string = e?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Email or password is wrong.';
  if (code.includes('email-already-in-use')) return 'That email already has an account. Sign in instead.';
  if (code.includes('weak-password')) return 'Use at least 6 characters.';
  if (code.includes('invalid-email')) return 'That email address doesn’t look right.';
  if (code.includes('network')) return 'No connection. Try again, or use the app without an account for now.';
  if (code.includes('popup-closed') || code.includes('cancelled-popup')) return 'Sign-in window closed before it finished. If you picked an account and still see this, open ANVIL in Chrome (not the home-screen app) and try again.';
  if (code.includes('missing-initial-state') || code.includes('redirect-cancelled')) return 'Sign-in came back without a result. This phone blocks sign-in across sites: the app’s sign-in needs to run on its own address (see README, Render step 6).';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a minute and try again.';
  if (code.includes('unauthorized-domain')) return 'This web address is not allowed to sign in yet. Add it in Firebase → Authentication → Settings → Authorized domains.';
  if (code.includes('operation-not-allowed')) return 'This sign-in method is turned off in Firebase → Authentication → Sign-in method.';
  return e?.message ?? 'Something went wrong.';
}

/**
 * Delete the signed-in account: its cloud data (training, profile, settings, account summary),
 * then the sign-in itself, then this phone's copy of that account's data. Firebase only deletes a
 * sign-in that happened in the last few minutes, so that is checked FIRST: nothing is deleted
 * unless the whole deletion can finish. Throws { code: 'recent' } when the user must sign in again.
 */
export async function deleteAccount(): Promise<void> {
  const f = await load();
  const u = f?.a.currentUser;
  if (!f || !u) throw Object.assign(new Error('Not signed in.'), { code: 'auth' });
  const t = await f.auth.getIdTokenResult(u, true);
  if (Date.now() - Date.parse(t.authTime) > 4 * 60000) throw Object.assign(new Error('recent'), { code: 'recent' });
  const uid = u.uid;
  const { fs, db } = f;
  setCloudWritesPaused(true); // nothing on this phone may write back while it's being deleted
  try {
    for (const name of ['templates', 'workouts', 'bodyweight', 'exercises']) {
      const snap = await fs.getDocs(fs.collection(db, 'users', uid, name));
      let batch = fs.writeBatch(db);
      let n = 0;
      for (const d of snap.docs) {
        batch.delete(d.ref);
        if (++n % 400 === 0) {
          await batch.commit();
          batch = fs.writeBatch(db);
        }
      }
      if (n % 400) await batch.commit();
    }
    await fs.deleteDoc(fs.doc(db, 'users', uid, 'profile', 'main'));
    await fs.deleteDoc(fs.doc(db, 'users', uid, 'settings', 'main'));
    await fs.deleteDoc(fs.doc(db, 'accounts', uid));
    await f.auth.deleteUser(u);
  } catch (e) {
    setCloudWritesPaused(false);
    throw e;
  }
  await nativeGoogleSignOut();
  // this phone's copy of that account (the guest space and other accounts stay)
  setTimeout(() => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith(`anvil:${uid}:`) || k === `anvil:acct:${uid}`)) localStorage.removeItem(k);
      }
    } catch {}
    setCloudWritesPaused(false);
  }, 1500);
}
