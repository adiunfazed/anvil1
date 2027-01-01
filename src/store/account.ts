/**
 * Accounts, plans and the admin panel's data.
 *
 * accounts/{uid}      written by the user's own app: who they are and how much they train
 *                     (counts only — never sets, weights or body data). The admin can read it.
 * entitlements/{uid}  written ONLY by the admin: plan, Premium end date, suspended flag.
 *                     The user's app reads its own, so Premium and suspension apply at once.
 * adminNotes/{uid}    admin-only notes about a user.
 *
 * The admin is recognised by verified email, both here (to show the panel) and in
 * firestore.rules (which is what actually protects the data).
 */
import { useSyncExternalStore } from 'react';
import { APP_VERSION } from '../lib/version';
import { getState, subscribe } from './store';
import { FREE, normaliseEntitlement, isPremium, platformOf, statsFrom, TRIAL_DAYS, type AccountRow, type Entitlement } from '../lib/plans';
export * from '../lib/plans';
import { firebase, setCloudWritesPaused, signedInHooks, type AuthUser } from './sync';

export const ADMIN_EMAIL = 'unfazed.adibiz@gmail.com';
export function isAdmin(u: AuthUser | null): boolean {
  return !!u && u.emailVerified && u.google === true && (u.email ?? '').toLowerCase() === ADMIN_EMAIL;
}

let mine: Entitlement = FREE;
const planListeners = new Set<() => void>();
function setMine(e: Entitlement) {
  mine = e;
  for (const l of planListeners) l();
}
export const getPlan = () => mine;
export function usePlan(): Entitlement & { premium: boolean } {
  const e = useSyncExternalStore(
    (l) => (planListeners.add(l), () => planListeners.delete(l)),
    () => mine,
  );
  return { ...e, premium: isPremium(e) };
}

// ---------- the user's own account doc ----------

function installed(): boolean {
  try {
    return matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  } catch {
    return false;
  }
}

const SEEN_EVERY = 6 * 3600000; // "last opened" is refreshed at most every 6 hours

signedInHooks.push((u, { fs, db }) => {
  const ref = fs.doc(db, 'accounts', u.uid);
  const key = `anvil:acct:${u.uid}`;
  const write = (force: boolean) => {
    const now = Date.now();
    let last = 0;
    try {
      last = Number(localStorage.getItem(key) || 0);
    } catch {}
    if (!force && now - last < SEEN_EVERY) return;
    try {
      localStorage.setItem(key, String(now));
    } catch {}
    const s = statsFrom(getState().workouts, now);
    const doc = {
      uid: u.uid,
      email: u.email ?? null,
      name: (getState().profile.name || u.name || '').slice(0, 60),
      createdAt: u.createdAt && u.createdAt <= now ? u.createdAt : now,
      lastSeenAt: now,
      ...s,
      platform: platformOf(navigator.userAgent),
      installed: installed(),
      version: APP_VERSION,
      updatedAt: now,
    };
    fs.setDoc(ref, doc).catch((e: any) => {
      try {
        localStorage.removeItem(key); // try again next open
      } catch {}
      console.warn('ANVIL account write failed', e);
    });
  };
  // wait for the first sync pass so counts include sessions from other devices
  const first = setTimeout(() => write(false), 5000);

  // a finished session refreshes the counts straight away
  const finished = () => getState().workouts.filter((w) => w.endedAt && !w.deleted).length;
  let count = finished();
  const offStore = subscribe(() => {
    const c = finished();
    if (c === count) return;
    const grew = c > count;
    count = c;
    if (grew && getState().active === null) write(true);
  });

  let trialChecked = false;
  const offPlan = fs.onSnapshot(
    fs.doc(db, 'entitlements', u.uid),
    (d: any) => {
      const e = d.exists() ? normaliseEntitlement(d.data()) : FREE;
      setMine(e);
      setCloudWritesPaused(e.suspended);
      if (!trialChecked && !d.metadata?.fromCache) {
        trialChecked = true;
        void startTrialOnce(u, e, fs, db);
      }
    },
    (e: any) => console.warn('ANVIL plan read failed', e),
  );
  return () => {
    clearTimeout(first);
    offStore();
    offPlan();
    setMine(FREE);
  };
});

/**
 * The 7-day free trial starts by itself the first time a signed-in, verified account opens this
 * version: once per email, ever. The rules check all of it (trials/{email} written in the same
 * batch, at most 7 days, never over a running plan, a pause or a revoke); this only avoids asking
 * when the answer would be no.
 */
async function startTrialOnce(u: AuthUser, e: Entitlement, fs: any, db: any) {
  if (!u.emailVerified || !u.email || e.suspended || e.status !== 'active' || isPremium(e)) return;
  try {
    const rec = await fs.getDoc(fs.doc(db, 'trials', u.email));
    if (rec.exists()) return;
    const now = Date.now();
    const b = fs.writeBatch(db);
    b.set(fs.doc(db, 'entitlements', u.uid), { plan: 'premium', kind: 'trial', status: 'active', until: now + TRIAL_DAYS * 86400000, startedAt: now, suspended: false, pausedLeft: null, updatedAt: now, updatedBy: 'trial' });
    b.set(fs.doc(db, 'trials', u.email), { uid: u.uid, at: fs.serverTimestamp() });
    await b.commit();
  } catch (err) {
    // refused (already had one) or offline: it's checked again next time the app opens
    console.warn('ANVIL trial not started', err);
  }
}

// ---------- admin ----------

async function fb() {
  const f = await firebase();
  if (!f) throw new Error('Firebase is not connected.');
  return f;
}

export async function loadAccounts(): Promise<AccountRow[]> {
  const { fs, db } = await fb();
  const [acc, ent, notes] = await Promise.all([
    fs.getDocs(fs.collection(db, 'accounts')),
    fs.getDocs(fs.collection(db, 'entitlements')),
    fs.getDocs(fs.collection(db, 'adminNotes')),
  ]);
  const ents = new Map<string, Entitlement>();
  ent.forEach((d: any) => ents.set(d.id, normaliseEntitlement(d.data())));
  const ns = new Map<string, string>();
  notes.forEach((d: any) => ns.set(d.id, typeof d.data().text === 'string' ? d.data().text : ''));
  const rows: AccountRow[] = [];
  acc.forEach((d: any) => {
    const r = d.data() ?? {};
    const n = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    rows.push({
      uid: d.id,
      email: typeof r.email === 'string' ? r.email : null,
      name: typeof r.name === 'string' ? r.name : '',
      createdAt: n(r.createdAt) ?? 0,
      lastSeenAt: n(r.lastSeenAt) ?? 0,
      sessions: n(r.sessions) ?? 0,
      sessionsWeek: n(r.sessionsWeek) ?? 0,
      firstSessionAt: n(r.firstSessionAt),
      lastSessionAt: n(r.lastSessionAt),
      platform: typeof r.platform === 'string' ? r.platform : 'other',
      installed: r.installed === true,
      version: typeof r.version === 'string' ? r.version : '',
      ent: ents.get(d.id) ?? FREE,
      note: ns.get(d.id) ?? '',
    });
  });
  return rows.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

export async function writeEntitlement(uid: string, next: Omit<Entitlement, 'updatedAt'>, by: string): Promise<Entitlement> {
  const { fs, db } = await fb();
  // every field is written back, so pausing an account keeps its Premium details as they are
  const doc = { plan: next.plan, until: next.until, suspended: next.suspended, updatedAt: Date.now(), updatedBy: by, kind: next.kind, status: next.status, startedAt: next.startedAt, pausedLeft: next.pausedLeft };
  await fs.setDoc(fs.doc(db, 'entitlements', uid), doc);
  return normaliseEntitlement(doc);
}

export async function writeNote(uid: string, text: string): Promise<void> {
  const { fs, db } = await fb();
  await fs.setDoc(fs.doc(db, 'adminNotes', uid), { text: text.slice(0, 1000), updatedAt: Date.now() });
}

