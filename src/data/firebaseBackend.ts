import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  browserLocalPersistence,
  connectAuthEmulator,
  getRedirectResult,
  initializeAuth,
  browserPopupRedirectResolver,
  onIdTokenChanged,
  reauthenticateWithPopup,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  terminate,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Firestore,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from 'firebase/firestore';
import { SHOP_TYPES, type ShopType } from '../config';
import type { Account, Backend, PhoneSignIn, ShopProfileInput, WriteResult } from './backend';
import { HOST_EMAIL_SHA256 } from '../config';
import { getFirebaseApp, useEmulators } from './firebaseApp';
import { customerIdFor } from '../lib/customers';
import type { PaymentMethod } from '../lib/payments';
import type { TrackRecord } from '../lib/track';
import { paidSoFar, paymentPatch } from './paymentWrite';
import { PAYMENT_PROVIDER, PLANS, TRIAL_DAYS, extendFrom, isPaidPlan, planLabel, type PaidPlan } from '../lib/plans';
import {
  AppError,
  type Activity,
  type AdminAction,
  type AdminLogEntry,
  type Customer,
  type Entry,
  type EntryInput,
  type EntryStatus,
  type HostBilling,
  type HostData,
  type HostUser,
  type PaymentRecord,
  type SubscriptionPlan,
  type UsageDelta,
  type OnboardingInput,
  type Session,
  type Shop,
  type UserProfile,
} from './types';

// ---------------------------------------------------------------------------
// Initialization

let auth: Auth;
let db: Firestore;

function init(): { auth: Auth; db: Firestore } {
  if (auth && db) return { auth, db };
  const app = getFirebaseApp();
  auth = initializeAuth(app, {
    persistence: browserLocalPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  db = initializeFirestore(app, {
    // Offline cache: the app keeps working on flaky connections and syncs later.
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  // Complete a redirect-based sign-in if one was used as a fallback.
  getRedirectResult(auth).catch(() => undefined);
  return { auth, db };
}

// ---------------------------------------------------------------------------
// Mapping helpers

function toDate(value: unknown): Date | null {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const optStr = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const optNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const asStatus = (v: unknown): EntryStatus => (v === 'ready' || v === 'delivered' ? v : 'in_progress');
const asMethod = (v: unknown): PaymentMethod | null => (v === 'cash' || v === 'upi' ? v : null);
const asShopType = (v: unknown): ShopType => ((SHOP_TYPES as readonly string[]).includes(v as string) ? (v as ShopType) : 'Other');

function toTrack(snap: QueryDocumentSnapshot<DocumentData>): TrackRecord {
  const d = snap.data({ serverTimestamps: 'estimate' });
  return {
    token: snap.id,
    owner: str(d.owner),
    entry: str(d.entry),
    shop: str(d.shop),
    phone: str(d.phone),
    name: str(d.name),
    item: str(d.item),
    status: asStatus(d.status),
    readyBy: optStr(d.readyBy),
    price: optNum(d.price),
    paid: optNum(d.paid) ?? 0,
    upi: optStr(d.upi),
    updatedAt: toDate(d.updatedAt),
  };
}

function snapData(snap: DocumentSnapshot<DocumentData>): DocumentData {
  // Pending server timestamps resolve to a local estimate instead of null.
  return snap.data({ serverTimestamps: 'estimate' }) ?? {};
}

function toEntry(snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>): Entry {
  const d = snapData(snap);
  return {
    id: snap.id,
    entryId: str(d.entryId) || snap.id,
    customerName: str(d.customerName),
    customerPhone: str(d.customerPhone),
    itemName: str(d.itemName),
    brandModel: optStr(d.brandModel),
    issueDescription: optStr(d.issueDescription),
    accessories: optStr(d.accessories),
    estimatedCost: optNum(d.estimatedCost),
    amountPaid: paidSoFar(d),
    expectedCompletionDate: optStr(d.expectedCompletionDate),
    internalNotes: optStr(d.internalNotes),
    status: asStatus(d.status),
    paymentMethod: asMethod(d.paymentMethod),
    paidAt: toDate(d.paidAt),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
    createdBy: str(d.createdBy),
    updatedBy: str(d.updatedBy),
    lastActivityId: str(d.lastActivityId),
  };
}

function sortNewest(list: Entry[]): Entry[] {
  return list.sort((a, b) => (b.updatedAt?.getTime() ?? Infinity) - (a.updatedAt?.getTime() ?? Infinity));
}

function toCustomer(snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>): Customer {
  const d = snapData(snap);
  return {
    id: snap.id,
    name: str(d.name),
    phone: str(d.phone),
    visitCount: typeof d.visitCount === 'number' && d.visitCount > 0 ? Math.round(d.visitCount) : 1,
    firstVisitAt: toDate(d.firstVisitAt),
    lastVisitAt: toDate(d.lastVisitAt),
  };
}

function toShop(snap: DocumentSnapshot<DocumentData>): Shop {
  const d = snapData(snap);
  return {
    id: snap.id,
    ownerUid: str(d.ownerUid),
    ownerEmail: optStr(d.ownerEmail),
    shopName: str(d.shopName),
    shopPhone: str(d.shopPhone),
    shopType: asShopType(d.shopType),
    upiId: optStr(d.upiId),
    suspended: d.suspended === true,
    city: optStr(d.city),
    selectedPlan: isPaidPlan(d.selectedPlan) ? d.selectedPlan : null,
    subscriptionPlan: (['monthly', 'quarterly', 'lifetime', 'trial', 'none', 'custom'] as SubscriptionPlan[]).includes(d.subscriptionPlan) ? d.subscriptionPlan : 'legacy',
    subscriptionStatus: d.subscriptionStatus === 'expired' ? 'expired' : 'active',
    subscriptionStartedAt: toDate(d.subscriptionStartedAt),
    subscriptionEndsAt: toDate(d.subscriptionEndsAt),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

function toPayment(snap: DocumentSnapshot<DocumentData>): PaymentRecord {
  const d = snapData(snap);
  const plan: PaidPlan = isPaidPlan(d.plan) ? d.plan : 'monthly';
  return {
    utr: snap.id,
    uid: str(d.uid),
    shopName: str(d.shopName),
    email: optStr(d.email),
    plan,
    amount: optNum(d.amount) ?? 0,
    days: optNum(d.days) ?? 0,
    provider: PAYMENT_PROVIDER,
    status: d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
    submittedAt: toDate(d.submittedAt),
    reviewedAt: toDate(d.reviewedAt),
    reviewedBy: optStr(d.reviewedBy),
    note: optStr(d.note),
  };
}

function toLog(snap: QueryDocumentSnapshot<DocumentData>): AdminLogEntry {
  const d = snap.data();
  return {
    id: snap.id,
    action: str(d.action) as AdminAction,
    uid: str(d.uid),
    shopName: str(d.shopName),
    detail: str(d.detail),
    by: str(d.by),
    at: toDate(d.at),
  };
}

const newest = <T extends { at?: Date | null; submittedAt?: Date | null }>(a: T, b: T) =>
  ((b.at ?? b.submittedAt)?.getTime() ?? Date.now()) - ((a.at ?? a.submittedAt)?.getTime() ?? Date.now());

function toUser(snap: DocumentSnapshot<DocumentData>): UserProfile {
  const d = snapData(snap);
  return {
    uid: snap.id,
    email: optStr(d.email),
    phone: optStr(d.phone),
    ownerName: str(d.ownerName),
    onboardingComplete: d.onboardingComplete === true,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

function cleanInput(input: EntryInput): EntryInput {
  const t = (s: string | null) => {
    const v = (s ?? '').trim();
    return v.length ? v : null;
  };
  return {
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone,
    itemName: input.itemName.trim(),
    brandModel: t(input.brandModel),
    issueDescription: t(input.issueDescription),
    accessories: t(input.accessories),
    estimatedCost: input.estimatedCost,
    // never more than the price, and nothing without one
    amountPaid: input.estimatedCost != null && input.estimatedCost > 0 ? Math.min(Math.max(0, input.amountPaid || 0), input.estimatedCost) : 0,
    expectedCompletionDate: input.expectedCompletionDate || null,
    internalNotes: t(input.internalNotes),
  };
}


function newActivityId(): string {
  return doc(collection(db, '_')).id; // random Firestore-style ID, no write
}

/**
 * Commit a batch. When the device is offline the write is applied to the
 * local cache immediately and synced later, so we don't wait for the server.
 */
async function commit(batch: WriteBatch): Promise<WriteResult> {
  const pending = batch.commit();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    pending.catch(() => undefined);
    return { queued: true };
  }
  await pending;
  return { queued: false };
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function providerOf(user: User): Session['provider'] {
  const ids = user.providerData.map((p) => p.providerId);
  if (ids.includes('google.com')) return 'google';
  if (ids.includes('phone')) return 'phone';
  return 'other';
}

/**
 * Host = the verified host Google account (same test as firestore.rules) or a
 * server-granted `admin` claim. Only decides whether the Host screen shows;
 * the database enforces the real permission.
 */
async function sessionFrom(user: User): Promise<Session> {
  let isAdmin = false;
  try {
    const token = await user.getIdTokenResult();
    const viaGoogle = token.signInProvider === 'google.com';
    const emailHash = user.email && user.emailVerified ? await sha256Hex(user.email.trim().toLowerCase()) : '';
    isAdmin = viaGoogle && user.emailVerified && emailHash === HOST_EMAIL_SHA256;
  } catch {
    isAdmin = false;
  }
  return { uid: user.uid, email: user.email, phone: user.phoneNumber, displayName: user.displayName, provider: providerOf(user), isAdmin };
}

function platformName(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && 'ontouchend' in document)) return 'iPad';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Macintosh/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const TRIAL_MS = TRIAL_DAYS * 86400000;
const clamp5 = (n: number | undefined) => Math.max(0, Math.min(5, Math.round(n ?? 0)));

function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

// ---------------------------------------------------------------------------

export function createFirebaseBackend(): Backend {
  init();

  const shopRef = (shopId: string) => doc(db, 'shops', shopId);
  const entriesCol = (shopId: string) => collection(db, 'shops', shopId, 'entries');
  const entryRef = (shopId: string, entryId: string) => doc(db, 'shops', shopId, 'entries', entryId);
  const activityCol = (shopId: string, entryId: string) => collection(db, 'shops', shopId, 'entries', entryId, 'activity');

  const customersCol = (shopId: string) => collection(db, 'shops', shopId, 'customers');
  const customerRef = (shopId: string, phone: string) => doc(db, 'shops', shopId, 'customers', customerIdFor(phone));

  async function readCustomer(shopId: string, phone: string): Promise<DocumentSnapshot<DocumentData> | null> {
    try {
      return await getDoc(customerRef(shopId, phone));
    } catch {
      return null; // offline and not cached: treated as a new customer
    }
  }

  /** One more visit for this phone number (creates the customer on the first visit). */
  function addVisit(batch: WriteBatch, shopId: string, name: string, phone: string, snap: DocumentSnapshot<DocumentData> | null) {
    const ref = customerRef(shopId, phone);
    if (snap?.exists()) {
      batch.update(ref, { name: name.trim(), visitCount: increment(1), lastVisitAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      batch.set(ref, {
        name: name.trim(),
        phone,
        visitCount: 1,
        firstVisitAt: serverTimestamp(),
        lastVisitAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  /** One visit fewer; the customer is removed when they have no entries left. */
  function removeVisit(batch: WriteBatch, shopId: string, phone: string, snap: DocumentSnapshot<DocumentData> | null) {
    if (!snap?.exists()) return;
    const count = Number(snap.data()?.visitCount ?? 0);
    if (count <= 1) batch.delete(customerRef(shopId, phone));
    else batch.update(customerRef(shopId, phone), { visitCount: increment(-1), updatedAt: serverTimestamp() });
  }

  const statsKnown = new Set<string>();
  async function addDayMinutes(uid: string, minutes: number) {
    await setDoc(doc(db, 'platformDays', localDay()), { m: { [uid]: increment(minutes) } }, { merge: true });
  }

  async function deleteEntryWithHistory(shopId: string, entryId: string): Promise<WriteBatch> {
    const batch = writeBatch(db);
    const history = await getDocs(activityCol(shopId, entryId));
    history.forEach((a) => batch.delete(a.ref));
    batch.delete(entryRef(shopId, entryId));
    return batch;
  }

  let usageChain: Promise<void> = Promise.resolve();

  const backend: Backend = {
    kind: 'firebase',

    onSession(cb) {
      return onIdTokenChanged(auth, async (user) => {
        if (!user) return cb(null);
        cb(await sessionFrom(user));
      });
    },

    async signInWithGoogle() {
      try {
        await signInWithPopup(auth, googleProvider());
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, googleProvider());
          return;
        }
        throw err;
      }
    },

    async startPhoneSignIn(e164, container): Promise<PhoneSignIn> {
      // Invisible reCAPTCHA (required by Firebase to stop SMS abuse).
      container.innerHTML = '';
      const host = document.createElement('div');
      container.appendChild(host);
      const verifier = new RecaptchaVerifier(auth, host, { size: 'invisible' });
      try {
        const confirmation = await signInWithPhoneNumber(auth, e164, verifier);
        return {
          async confirm(code: string) {
            await confirmation.confirm(code.trim());
            verifier.clear();
          },
          cancel() {
            verifier.clear();
          },
        };
      } catch (err) {
        verifier.clear();
        throw err;
      }
    },

    async signOut() {
      await fbSignOut(auth);
      // Remove the offline copy of this shop's records from the device, so a
      // shared phone or computer doesn't keep customer data after sign-out.
      try {
        await terminate(db);
        await clearIndexedDbPersistence(db);
      } catch {
        // Best effort; another tab may still hold the cache open.
      }
      window.location.replace('/');
    },

    subscribeAccount(uid, cb, onError) {
      let user: UserProfile | null | undefined;
      let shop: Shop | null | undefined;
      const emit = () => {
        if (user !== undefined && shop !== undefined) cb({ user, shop } satisfies Account);
      };
      const u1 = onSnapshot(
        doc(db, 'users', uid),
        (s) => {
          user = s.exists() ? toUser(s) : null;
          emit();
        },
        onError,
      );
      const u2 = onSnapshot(
        shopRef(uid),
        (s) => {
          shop = s.exists() ? toShop(s) : null;
          emit();
        },
        onError,
      );
      return () => {
        u1();
        u2();
      };
    },

    async completeOnboarding(session, input: OnboardingInput) {
      // One free trial per Google account (or phone number), ever: trials/{email} stays after an account is deleted.
      const trialKey = session.email ?? session.phone;
      if (!trialKey) throw new AppError('auth', 'Please sign in again.');
      const trialRef = doc(db, 'trials', trialKey);
      const hadTrial = (await getDoc(trialRef)).exists();
      const batch = writeBatch(db);
      if (!hadTrial) batch.set(trialRef, { uid: session.uid, at: serverTimestamp() });
      // shopId === uid: ownership comes from the verified auth token.
      batch.set(shopRef(session.uid), {
        ownerUid: session.uid,
        ownerEmail: session.email,
        shopName: input.shopName.trim(),
        shopPhone: input.shopPhone,
        shopType: input.shopType,
        city: input.city.trim(),
        ...(input.selectedPlan ? { selectedPlan: input.selectedPlan } : {}),
        suspended: false,
        ...(hadTrial
          ? { subscriptionPlan: 'none', subscriptionStatus: 'expired', subscriptionStartedAt: null, subscriptionEndsAt: null }
          : {
              subscriptionPlan: 'trial',
              subscriptionStatus: 'active',
              subscriptionStartedAt: serverTimestamp(),
              subscriptionEndsAt: new Date(Date.now() + TRIAL_MS),
            }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', session.uid), {
        uid: session.uid,
        email: session.email,
        phone: session.phone,
        ownerName: input.ownerName.trim(),
        onboardingComplete: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { trial: !hadTrial };
    },

    async updateOwnerName(uid, ownerName) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), { ownerName: ownerName.trim(), updatedAt: serverTimestamp() });
      return commit(batch);
    },

    async updateShop(uid, input: ShopProfileInput) {
      const batch = writeBatch(db);
      batch.update(shopRef(uid), {
        shopName: input.shopName.trim(),
        shopPhone: input.shopPhone,
        shopType: input.shopType,
        ...(input.upiId !== undefined ? { upiId: input.upiId } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        updatedAt: serverTimestamp(),
      });
      return commit(batch);
    },

    async exportEntries(shopId) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new AppError('offline', 'Connect to the internet to download all entries.');
      }
      const s = await getDocs(query(entriesCol(shopId), orderBy('createdAt', 'desc')));
      return s.docs.map(toEntry);
    },

    async deleteAccount(session) {
      const user = auth.currentUser;
      if (!user || user.uid !== session.uid) throw new AppError('auth', 'Please sign in again.');
      if (!navigator.onLine) throw new AppError('offline', 'You need an internet connection to delete your account.');

      // Confirm identity first so we never delete data and then fail to delete the login.
      if (session.provider === 'google') {
        await reauthenticateWithPopup(user, googleProvider());
      } else {
        const last = Date.parse(user.metadata.lastSignInTime ?? '');
        if (!Number.isFinite(last) || Date.now() - last > 5 * 60 * 1000) {
          throw new AppError('recent-login', 'For your safety, sign out, sign in again with your phone, then delete within 5 minutes.');
        }
      }

      const shopSnap = await getDoc(shopRef(session.uid));
      if (shopSnap.exists() && shopSnap.data().suspended === true) {
        throw new AppError('suspended', 'This account is suspended. Please contact support to close it.');
      }
      // status links are public, so they go first (they may not exist if their rules were never published)
      try {
        const links = await getDocs(query(collection(db, 'track'), where('owner', '==', session.uid)));
        await Promise.all(links.docs.map((d) => deleteDoc(d.ref)));
      } catch {
        // no status links, or their rules aren't published
      }
      if (shopSnap.exists()) {
        const entries = await getDocs(entriesCol(session.uid));
        for (const e of entries.docs) {
          const batch = await deleteEntryWithHistory(session.uid, e.id);
          await batch.commit();
        }
        const customers = await getDocs(customersCol(session.uid));
        for (let i = 0; i < customers.docs.length; i += 400) {
          const cb = writeBatch(db);
          customers.docs.slice(i, i + 400).forEach((c) => cb.delete(c.ref));
          await cb.commit();
        }
        const b = writeBatch(db);
        b.delete(shopRef(session.uid));
        await b.commit();
      }
      const b2 = writeBatch(db);
      b2.delete(doc(db, 'stats', session.uid));
      b2.delete(doc(db, 'users', session.uid));
      await b2.commit();
      await user.delete();
      try {
        await terminate(db);
        await clearIndexedDbPersistence(db);
      } catch {
        // ignore
      }
      window.location.replace('/');
    },

    subscribeActiveEntries(shopId, cb, onError) {
      // No orderBy here, so Firestore's automatic single-field index is enough
      // (no composite index to create by hand). The open set is small; sort locally.
      const q = query(entriesCol(shopId), where('status', 'in', ['in_progress', 'ready']));
      return onSnapshot(q, (snap) => cb(sortNewest(snap.docs.map(toEntry))), onError);
    },

    subscribeDeliveredEntries(shopId, max, cb, onError) {
      // Most recently updated entries of any status (single-field index), keeping
      // the delivered ones. "Show older" raises the window.
      const q = query(entriesCol(shopId), orderBy('updatedAt', 'desc'), limit(max));
      return onSnapshot(
        q,
        (snap) => cb(snap.docs.map(toEntry).filter((e) => e.status === 'delivered'), snap.size >= max),
        onError,
      );
    },

    subscribeEntry(shopId, entryId, cb, onError) {
      return onSnapshot(entryRef(shopId, entryId), (s) => cb(s.exists() ? toEntry(s) : null), onError);
    },

    subscribeActivity(shopId, entryId, cb, onError) {
      const q = query(activityCol(shopId, entryId), orderBy('timestamp', 'desc'));
      return onSnapshot(
        q,
        (snap) =>
          cb(
            snap.docs.map((s): Activity => {
              const d = snapData(s);
              return {
                id: s.id,
                action: d.action === 'created' ? 'created' : 'status_changed',
                previousStatus: d.previousStatus ? asStatus(d.previousStatus) : null,
                newStatus: asStatus(d.newStatus),
                timestamp: toDate(d.timestamp),
                actorUid: str(d.actorUid),
              };
            }),
          ),
        onError,
      );
    },

    async findEntryById(shopId, entryId) {
      const s = await getDoc(entryRef(shopId, entryId));
      return s.exists() ? toEntry(s) : null;
    },

    async findEntriesByPhone(shopId, e164) {
      const s = await getDocs(query(entriesCol(shopId), where('customerPhone', '==', e164), limit(50)));
      return s.docs.map(toEntry);
    },

    async createEntry(shopId, actorUid, entryId, input) {
      const existing = await getDoc(entryRef(shopId, entryId)).catch(() => null);
      if (existing?.exists()) throw new AppError('duplicate', 'This entry was already saved.');
      const activityId = newActivityId();
      const customer = await readCustomer(shopId, input.customerPhone);
      const batch = writeBatch(db);
      addVisit(batch, shopId, input.customerName, input.customerPhone, customer);
      const clean = cleanInput(input);
      batch.set(entryRef(shopId, entryId), {
        entryId,
        ...paymentPatch(clean, null, serverTimestamp()),
        status: 'in_progress',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorUid,
        updatedBy: actorUid,
        lastActivityId: activityId,
      });
      batch.set(doc(activityCol(shopId, entryId), activityId), {
        action: 'created',
        previousStatus: null,
        newStatus: 'in_progress',
        timestamp: serverTimestamp(),
        actorUid,
      });
      return commit(batch);
    },

    async updateEntry(shopId, actorUid, entryId, input) {
      const before = await getDoc(entryRef(shopId, entryId)).catch(() => null);
      const oldPhone = before?.exists() ? String(before.data().customerPhone ?? '') : '';
      const oldName = before?.exists() ? String(before.data().customerName ?? '') : '';
      const batch = writeBatch(db);
      if (oldPhone && oldPhone !== input.customerPhone) {
        // Number changed: the visit moves to the other customer.
        removeVisit(batch, shopId, oldPhone, await readCustomer(shopId, oldPhone));
        addVisit(batch, shopId, input.customerName, input.customerPhone, await readCustomer(shopId, input.customerPhone));
      } else if (oldName.trim() !== input.customerName.trim()) {
        const snap = await readCustomer(shopId, input.customerPhone);
        if (snap?.exists()) batch.update(customerRef(shopId, input.customerPhone), { name: input.customerName.trim(), updatedAt: serverTimestamp() });
      }
      const clean = cleanInput(input);
      batch.update(entryRef(shopId, entryId), {
        // Editing the price or the amount paid can settle it, or open it up again.
        ...paymentPatch(clean, before?.exists() ? before.data() : null, serverTimestamp()),
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      return commit(batch);
    },

    async changeStatus(shopId, actorUid, entryId, from, to, payment) {
      if (from === to) return { queued: false };
      const activityId = newActivityId();
      const batch = writeBatch(db);
      batch.update(entryRef(shopId, entryId), {
        status: to,
        ...(payment ? { amountPaid: payment.price, paymentMethod: payment.method, paidAt: serverTimestamp() } : {}),
        lastActivityId: activityId,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      batch.set(doc(activityCol(shopId, entryId), activityId), {
        action: 'status_changed',
        previousStatus: from,
        newStatus: to,
        timestamp: serverTimestamp(),
        actorUid,
      });
      return commit(batch);
    },

    async recordPayment(shopId, actorUid, entryId, payment) {
      const batch = writeBatch(db);
      batch.update(entryRef(shopId, entryId), {
        amountPaid: payment.price,
        paymentMethod: payment.method,
        paidAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      return commit(batch);
    },

    async deleteEntry(shopId, entryId) {
      const before = await getDoc(entryRef(shopId, entryId)).catch(() => null);
      const batch = await deleteEntryWithHistory(shopId, entryId);
      const phone = before?.exists() ? String(before.data().customerPhone ?? '') : '';
      if (phone) removeVisit(batch, shopId, phone, await readCustomer(shopId, phone));
      const result = await commit(batch);
      // its status link goes too (best effort: links still work if the rules for them aren't published)
      void getDocs(query(collection(db, 'track'), where('owner', '==', shopId), where('entry', '==', entryId)))
        .then((snap) => Promise.all(snap.docs.map((d) => deleteDoc(d.ref))))
        .catch(() => undefined);
      return result;
    },

    subscribeTracks(uid, cb, onError) {
      init();
      return onSnapshot(query(collection(db, 'track'), where('owner', '==', uid)), (snap) => cb(snap.docs.map(toTrack)), onError);
    },

    async saveTrack(token, fields) {
      init();
      await setDoc(doc(db, 'track', token), { ...fields, updatedAt: serverTimestamp() });
    },

    async deleteTrack(token) {
      init();
      await deleteDoc(doc(db, 'track', token));
    },

    subscribeCustomers(shopId, cb, onError) {
      return onSnapshot(customersCol(shopId), (snap) => cb(snap.docs.map(toCustomer)), onError);
    },

    subscribeCustomerEntries(shopId, phone, cb, onError) {
      const q = query(entriesCol(shopId), where('customerPhone', '==', phone), limit(500));
      return onSnapshot(
        q,
        (snap) => cb(snap.docs.map(toEntry).sort((a, b) => (b.createdAt?.getTime() ?? Infinity) - (a.createdAt?.getTime() ?? Infinity))),
        onError,
      );
    },

    recordUsage(uid, delta: UsageDelta) {
      // One write at a time, so the first-ever write can't race with the next.
      usageChain = usageChain.then(() => writeUsage(uid, delta)).catch(() => undefined);
      return usageChain;
    },

    async hostLoad(): Promise<HostData> {
      return loadHost();
    },

    subscribePayments(uid, cb, onError) {
      const q = query(collection(db, 'payments'), where('uid', '==', uid));
      return onSnapshot(q, (snap) => cb(snap.docs.map(toPayment).sort(newest)), onError);
    },

    async submitPayment(session, shop, plan, utr) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new AppError('offline', 'Connect to the internet to send your payment details.');
      }
      const ref = doc(db, 'payments', utr);
      // Someone else's payment can't be read, so "permission denied" here means the UTR is taken.
      const taken = await getDoc(ref).then(
        (s) => s.exists(),
        (err) => (String((err as { code?: unknown }).code ?? '').includes('permission-denied') ? true : Promise.reject(err)),
      );
      if (taken) throw new AppError('utr-used', 'This UTR has already been submitted. Check the number in your UPI app.');
      const p = PLANS[plan];
      try {
        await setDoc(ref, {
          uid: session.uid,
          shopName: shop.shopName,
          email: session.email,
          plan,
          amount: p.price,
          days: p.days,
          provider: PAYMENT_PROVIDER,
          status: 'pending',
          submittedAt: serverTimestamp(),
          reviewedAt: null,
          reviewedBy: null,
          note: null,
        });
      } catch (err) {
        // lost a race with someone sending the same UTR
        if (String((err as { code?: unknown }).code ?? '').includes('permission-denied') && (await getDoc(ref).then((x) => x.exists() && x.data().uid !== session.uid, () => true))) {
          throw new AppError('utr-used', 'This UTR has already been submitted. Check the number in your UPI app.');
        }
        throw err;
      }
    },

    async hostBilling(): Promise<HostBilling> {
      const [payments, log] = await Promise.all([getDocs(collection(db, 'payments')), getDocs(query(collection(db, 'adminLog'), orderBy('at', 'desc'), limit(300)))]);
      return { payments: payments.docs.map(toPayment).sort(newest), log: log.docs.map(toLog) };
    },

    async adminReviewPayment(payment, approve, note) {
      const shopSnap = await getDoc(shopRef(payment.uid));
      if (!shopSnap.exists()) throw new AppError('not-found', 'This shop no longer exists.');
      const shop = toShop(shopSnap);
      const batch = writeBatch(db);
      batch.update(doc(db, 'payments', payment.utr), {
        status: approve ? 'approved' : 'rejected',
        reviewedAt: serverTimestamp(),
        reviewedBy: auth.currentUser?.email ?? '',
        note: note?.trim() || null,
      });
      let detail = `${PLANS[payment.plan].name} · ₹${payment.amount} · UTR ${payment.utr}`;
      if (approve) {
        const ends = payment.plan === 'lifetime' ? null : extendFrom(accessEnd(shop), payment.days);
        batch.update(shopRef(payment.uid), {
          subscriptionPlan: payment.plan,
          subscriptionStatus: 'active',
          subscriptionStartedAt: serverTimestamp(),
          subscriptionEndsAt: ends,
          updatedAt: serverTimestamp(),
        });
        if (ends) detail += ` · until ${ends.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
      }
      if (note?.trim()) detail += ` · ${note.trim()}`;
      logAction(batch, approve ? 'approve' : 'reject', payment.uid, shop.shopName, detail);
      await batch.commit();
    },

    async adminChangeAccess(user, change, note) {
      const shopSnap = await getDoc(shopRef(user.uid));
      if (!shopSnap.exists()) throw new AppError('not-found', 'This shop no longer exists.');
      const shop = toShop(shopSnap);
      const batch = writeBatch(db);
      const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      let action: AdminAction;
      let detail: string;
      switch (change.kind) {
        case 'grant': {
          const p = PLANS[change.plan];
          const ends = p.days ? extendFrom(accessEnd(shop), p.days) : null;
          batch.update(shopRef(user.uid), { subscriptionPlan: change.plan, subscriptionStatus: 'active', subscriptionStartedAt: serverTimestamp(), subscriptionEndsAt: ends, updatedAt: serverTimestamp() });
          action = 'grant';
          detail = ends ? `${p.name} · until ${fmt(ends)}` : 'Lifetime';
          break;
        }
        case 'extend': {
          if (shop.subscriptionStatus === 'active' && (shop.subscriptionPlan === 'lifetime' || shop.subscriptionPlan === 'legacy')) throw new AppError('no-end', 'This shop’s access has no end date to extend.');
          const ends = extendFrom(accessEnd(shop), change.days);
          const plan = ['monthly', 'quarterly', 'trial', 'custom'].includes(shop.subscriptionPlan) && shop.subscriptionStatus === 'active' ? shop.subscriptionPlan : 'custom';
          batch.update(shopRef(user.uid), { subscriptionPlan: plan, subscriptionStatus: 'active', subscriptionEndsAt: ends, updatedAt: serverTimestamp() });
          action = 'extend';
          detail = `+${change.days} days · until ${fmt(ends)}`;
          break;
        }
        case 'set-date': {
          batch.update(shopRef(user.uid), { subscriptionPlan: 'custom', subscriptionStatus: 'active', subscriptionEndsAt: change.endsAt, updatedAt: serverTimestamp() });
          action = 'set-date';
          detail = `Access until ${fmt(change.endsAt)}`;
          break;
        }
        case 'revoke':
          batch.update(shopRef(user.uid), { subscriptionStatus: 'expired', updatedAt: serverTimestamp() });
          action = 'revoke';
          detail = `${planLabel(shop.subscriptionPlan)} access ended`;
          break;
        case 'reactivate':
          if (shop.subscriptionPlan === 'none') throw new AppError('no-plan', 'This shop has no plan to turn back on. Grant one instead.');
          batch.update(shopRef(user.uid), { subscriptionStatus: 'active', updatedAt: serverTimestamp() });
          action = 'reactivate';
          detail = `${planLabel(shop.subscriptionPlan)} access back on${shop.subscriptionEndsAt ? ` · until ${fmt(shop.subscriptionEndsAt)}` : ''}`;
          break;
      }
      if (note?.trim()) detail += ` · ${note.trim()}`;
      logAction(batch, action, user.uid, shop.shopName, detail);
      await batch.commit();
    },

    async adminSetSuspended(user, suspended) {
      const batch = writeBatch(db);
      batch.update(shopRef(user.uid), { suspended, updatedAt: serverTimestamp() });
      logAction(batch, suspended ? 'suspend' : 'reactivate', user.uid, user.shopName, suspended ? 'Account paused' : 'Account unpaused');
      await batch.commit();
    },
  };

  /** When paid time should be added from: the current end date if access is running, else now. */
  function accessEnd(shop: Shop): Date | null {
    return shop.subscriptionStatus === 'active' && shop.subscriptionPlan !== 'lifetime' && shop.subscriptionPlan !== 'legacy' ? shop.subscriptionEndsAt : null;
  }

  function logAction(batch: WriteBatch, action: AdminAction, uid: string, shopName: string, detail: string) {
    batch.set(doc(collection(db, 'adminLog')), { action, uid, shopName, detail: detail.slice(0, 300), by: auth.currentUser?.email ?? '', at: serverTimestamp() });
  }

  async function writeUsage(uid: string, delta: UsageDelta) {
      const d = { minutes: clamp5(delta.minutes), sessions: clamp5(delta.sessions), entries: clamp5(delta.entries), whatsapp: clamp5(delta.whatsapp) };
      const ref = doc(db, 'stats', uid);
      try {
        if (!statsKnown.has(uid)) {
          const snap = await getDoc(ref).catch(() => null);
          if (snap && !snap.exists()) {
            await setDoc(ref, {
              ...d,
              platform: platformName(),
              firstSeenAt: serverTimestamp(),
              lastActiveAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            statsKnown.add(uid);
            if (d.minutes) await addDayMinutes(uid, d.minutes);
            return;
          }
          if (snap) statsKnown.add(uid);
        }
        const batch = writeBatch(db);
        batch.update(ref, {
          minutes: increment(d.minutes),
          sessions: increment(d.sessions),
          entries: increment(d.entries),
          whatsapp: increment(d.whatsapp),
          platform: platformName(),
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (d.minutes) batch.set(doc(db, 'platformDays', localDay()), { m: { [uid]: increment(d.minutes) } }, { merge: true });
        await batch.commit();
      } catch {
        // Usage numbers are best effort and must never disturb the shop owner.
      }
    }

  async function loadHost(): Promise<HostData> {
      const from = new Date();
      from.setDate(from.getDate() - 29);
      const [users, shops, stats, days] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'shops')),
        getDocs(collection(db, 'stats')),
        getDocs(query(collection(db, 'platformDays'), where(documentId(), '>=', localDay(from)))),
      ]);
      const shopById = new Map(shops.docs.map((d) => [d.id, toShop(d)]));
      const statsById = new Map(stats.docs.map((d) => [d.id, snapData(d)]));
      const list: HostUser[] = users.docs.map((u) => {
        const user = toUser(u);
        const shop = shopById.get(u.id);
        const st = statsById.get(u.id) ?? {};
        return {
          uid: u.id,
          name: user.ownerName,
          email: user.email,
          phone: user.phone,
          shopName: shop?.shopName ?? '—',
          shopType: shop?.shopType ?? '—',
          shopPhone: shop?.shopPhone ?? '',
          suspended: shop?.suspended ?? false,
          subscriptionPlan: shop?.subscriptionPlan ?? 'legacy',
          subscriptionStatus: shop?.subscriptionStatus ?? 'active',
          subscriptionStartedAt: shop?.subscriptionStartedAt ?? null,
          subscriptionEndsAt: shop?.subscriptionEndsAt ?? null,
          city: shop?.city ?? null,
          selectedPlan: shop?.selectedPlan ?? null,
          joinedAt: user.createdAt,
          lastActiveAt: toDate(st.lastActiveAt),
          minutes: Number(st.minutes ?? 0),
          sessions: Number(st.sessions ?? 0),
          entries: Number(st.entries ?? 0),
          whatsapp: Number(st.whatsapp ?? 0),
          platform: typeof st.platform === 'string' ? st.platform : null,
        };
      });
      const byDay = new Map(days.docs.map((d) => [d.id, (d.data().m ?? {}) as Record<string, number>]));
      const series = Array.from({ length: 30 }, (_, i) => {
        const day = new Date(from);
        day.setDate(from.getDate() + i);
        const key = localDay(day);
        const m = byDay.get(key) ?? {};
        const values = Object.values(m).filter((v) => typeof v === 'number' && v > 0);
        return { date: key, users: values.length, minutes: values.reduce((a, b) => a + b, 0) };
      });
      return { users: list, days: series };
    }

  return backend;
}
