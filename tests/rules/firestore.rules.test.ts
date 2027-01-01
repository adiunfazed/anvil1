/**
 * Firestore Security Rules tests. Runs against the local Firestore emulator:
 *   npm run test:rules
 * (requires Java 11+; the Firebase CLI downloads the emulator on first run)
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
  increment,
  type Firestore,
} from 'firebase/firestore';

import { customerIdFor } from '../../src/lib/customers';

const PROJECT_ID = 'demo-rupya-rules';
let env: RulesTestEnvironment;

const ALICE = { uid: 'alice-uid', email: 'alice@example.com' };
const BOB = { uid: 'bob-uid', email: 'bob@example.com' };
const ADMIN = { uid: 'admin-uid', email: 'unfazed.adibiz@gmail.com' };

const ENTRY_ID = 'K7Q2M9XA';
const ACT_1 = 'act-0001';

function db(user: { uid: string; email: string }, claims: Record<string, unknown> = {}, signInProvider = 'password'): Firestore {
  return env.authenticatedContext(user.uid, { email: user.email, email_verified: true, firebase: { sign_in_provider: signInProvider }, ...claims }).firestore() as unknown as Firestore;
}
function anon(): Firestore {
  return env.unauthenticatedContext().firestore() as unknown as Firestore;
}

function shopData(uid: string, email: string, overrides: Record<string, unknown> = {}) {
  return {
    ownerUid: uid,
    ownerEmail: email,
    shopName: 'Sharma Electronics',
    shopPhone: '+919876543210',
    shopType: 'Electronics',
    city: 'Ludhiana',
    suspended: false,
    subscriptionPlan: 'trial',
    subscriptionStatus: 'active',
    subscriptionStartedAt: serverTimestamp(),
    subscriptionEndsAt: Timestamp.fromMillis(Date.now() + 7 * 86400000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function userData(uid: string, email: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    email,
    phone: null,
    ownerName: 'Owner Name',
    onboardingComplete: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function entryData(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    entryId: ENTRY_ID,
    customerName: 'Ravi Kumar',
    customerPhone: '+919812345678',
    itemName: 'Phone',
    brandModel: 'Samsung A52',
    issueDescription: 'Screen not responding',
    accessories: null,
    estimatedCost: 1500,
    expectedCompletionDate: '2026-10-20',
    internalNotes: null,
    status: 'in_progress',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: uid,
    updatedBy: uid,
    lastActivityId: ACT_1,
    ...overrides,
  };
}

function createdActivity(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    action: 'created',
    previousStatus: null,
    newStatus: 'in_progress',
    timestamp: serverTimestamp(),
    actorUid: uid,
    ...overrides,
  };
}

const shopRef = (f: Firestore, shopId: string) => doc(f, 'shops', shopId);
const trialRef = (f: Firestore, key: string) => doc(f, 'trials', key);
/** Creates a shop the way the app does: with its one-time trial record in the same batch. */
function createShop(f: Firestore, shopId: string, data: Record<string, unknown>, trialKey: string | null = ALICE.email, trialUid = shopId) {
  const b = writeBatch(f);
  b.set(shopRef(f, shopId), data);
  if (trialKey) b.set(trialRef(f, trialKey), { uid: trialUid, at: serverTimestamp() });
  return b.commit();
}
const entryRef = (f: Firestore, shopId: string, id = ENTRY_ID) => doc(f, 'shops', shopId, 'entries', id);
const actRef = (f: Firestore, shopId: string, actId: string, id = ENTRY_ID) =>
  doc(f, 'shops', shopId, 'entries', id, 'activity', actId);

/** Seed a shop (and optionally an entry) with rules disabled. */
async function seed(opts: { uid: string; email: string; suspended?: boolean; withEntry?: boolean; status?: string }) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore() as unknown as Firestore;
    const now = Timestamp.now();
    await setDoc(doc(f, 'users', opts.uid), { ...userData(opts.uid, opts.email), createdAt: now, updatedAt: now });
    await setDoc(shopRef(f, opts.uid), {
      ...shopData(opts.uid, opts.email, { suspended: opts.suspended ?? false }),
      createdAt: now,
      updatedAt: now,
    });
    if (opts.withEntry) {
      await setDoc(entryRef(f, opts.uid), {
        ...entryData(opts.uid, { status: opts.status ?? 'in_progress' }),
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(actRef(f, opts.uid, ACT_1), { ...createdActivity(opts.uid), timestamp: now });
    }
  });
}

/** Batch used by the app for status changes. */
function statusChangeBatch(f: Firestore, shopId: string, actorUid: string, from: string, to: string, actId = 'act-0002') {
  const b = writeBatch(f);
  b.update(entryRef(f, shopId), {
    status: to,
    lastActivityId: actId,
    updatedAt: serverTimestamp(),
    updatedBy: actorUid,
  });
  b.set(actRef(f, shopId, actId), {
    action: 'status_changed',
    previousStatus: from,
    newStatus: to,
    timestamp: serverTimestamp(),
    actorUid,
  });
  return b;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
});

afterAll(async () => {
  await env?.cleanup();
});

// ---------------------------------------------------------------------------
describe('authentication', () => {
  it('denies unauthenticated reads and writes everywhere', async () => {
    await seed({ ...ALICE, withEntry: true });
    const f = anon();
    await assertFails(getDoc(doc(f, 'users', ALICE.uid)));
    await assertFails(getDoc(shopRef(f, ALICE.uid)));
    await assertFails(getDocs(collection(f, 'shops')));
    await assertFails(getDoc(entryRef(f, ALICE.uid)));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'entries')));
    await assertFails(setDoc(shopRef(f, 'anon-shop'), shopData('anon-shop', 'x@example.com')));
  });

  it('denies access to unknown collections', async () => {
    const f = db(ALICE);
    await assertFails(setDoc(doc(f, 'admins', ALICE.uid), { admin: true }));
    await assertFails(getDoc(doc(f, 'config', 'global')));
  });
});

// ---------------------------------------------------------------------------
describe('onboarding (users + shops)', () => {
  it('lets a new owner create their own profile and shop in one batch', async () => {
    const f = db(ALICE);
    const b = writeBatch(f);
    b.set(shopRef(f, ALICE.uid), shopData(ALICE.uid, ALICE.email));
    b.set(trialRef(f, ALICE.email), { uid: ALICE.uid, at: serverTimestamp() });
    b.set(doc(f, 'users', ALICE.uid), userData(ALICE.uid, ALICE.email));
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(f, 'users', ALICE.uid)));
    await assertSucceeds(getDoc(shopRef(f, ALICE.uid)));
  });

  it('does not let a new owner self-assign a paid or lifetime plan', async () => {
    const f = db(ALICE);
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { subscriptionPlan: 'lifetime', subscriptionEndsAt: null })));
  });

  it('rejects a shop whose ID is not the caller UID', async () => {
    const f = db(ALICE);
    await assertFails(createShop(f, 'some-other-id', shopData(ALICE.uid, ALICE.email), ALICE.email, ALICE.uid));
    await assertFails(createShop(f, BOB.uid, shopData(BOB.uid, BOB.email), ALICE.email, ALICE.uid));
  });

  it('rejects forged ownership, email, suspension or extra fields at creation', async () => {
    const f = db(ALICE);
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { ownerUid: BOB.uid })));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { ownerEmail: ADMIN.email })));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { suspended: true })));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { role: 'admin' })));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { shopType: 'Bakery' })));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { shopPhone: '12345' })));
    await assertFails(
      createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { createdAt: Timestamp.fromDate(new Date(2020, 0, 1)) })),
    );
  });

  it('rejects user profiles for another UID, forged email, or role fields', async () => {
    const f = db(ALICE);
    await assertFails(setDoc(doc(f, 'users', BOB.uid), userData(BOB.uid, BOB.email)));
    await assertFails(setDoc(doc(f, 'users', ALICE.uid), userData(ALICE.uid, ADMIN.email)));
    await assertFails(setDoc(doc(f, 'users', ALICE.uid), userData(ALICE.uid, ALICE.email, { role: 'admin' })));
    await assertFails(setDoc(doc(f, 'users', ALICE.uid), userData(ALICE.uid, ALICE.email, { admin: true })));
  });

  it('lets owners edit only their name / shop details', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    await assertSucceeds(updateDoc(doc(f, 'users', ALICE.uid), { ownerName: 'Alice S', updatedAt: serverTimestamp() }));
    await assertSucceeds(
      updateDoc(shopRef(f, ALICE.uid), { shopName: 'New Name', shopType: 'Watches', updatedAt: serverTimestamp() }),
    );
    await assertFails(updateDoc(doc(f, 'users', ALICE.uid), { email: 'other@example.com', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(f, 'users', ALICE.uid), { role: 'admin', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { ownerUid: BOB.uid, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { ownerEmail: 'x@example.com', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { suspended: true, updatedAt: serverTimestamp() }));
  });

  it('rejects extra fields on the shop, such as message text', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { messageTemplates: { ready: 'Hi' }, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { notes: 'x', updatedAt: serverTimestamp() }));
  });

  it("denies reading or editing another user's profile and shop", async () => {
    await seed(ALICE);
    const f = db(BOB);
    await assertFails(getDoc(doc(f, 'users', ALICE.uid)));
    await assertFails(getDoc(shopRef(f, ALICE.uid)));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { shopName: 'Hijacked', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(f, 'users', ALICE.uid), { ownerName: 'Hijacked', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(shopRef(f, ALICE.uid)));
    await assertFails(deleteDoc(doc(f, 'users', ALICE.uid)));
  });

  it('prevents overwriting an existing shop by re-running onboarding', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    // setDoc on an existing doc is evaluated as an update; suspended/createdAt
    // are untouched but ownerUid/ownerEmail/createdAt rewrite is rejected.
    await assertFails(setDoc(shopRef(f, ALICE.uid), shopData(ALICE.uid, ALICE.email)));
  });
});

// ---------------------------------------------------------------------------
describe('entries: tenant isolation', () => {
  beforeEach(async () => {
    await seed({ ...ALICE, withEntry: true });
    await seed(BOB);
  });

  it('owner can read and list their own entries', async () => {
    const f = db(ALICE);
    await assertSucceeds(getDoc(entryRef(f, ALICE.uid)));
    await assertSucceeds(getDocs(collection(f, 'shops', ALICE.uid, 'entries')));
    await assertSucceeds(getDocs(collection(f, 'shops', ALICE.uid, 'entries', ENTRY_ID, 'activity')));
  });

  it("another shop cannot read, list, edit or delete Alice's entries", async () => {
    const f = db(BOB);
    await assertFails(getDoc(entryRef(f, ALICE.uid)));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'entries')));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'entries', ENTRY_ID, 'activity')));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { customerName: 'X', updatedAt: serverTimestamp(), updatedBy: BOB.uid }));
    await assertFails(deleteDoc(entryRef(f, ALICE.uid)));
    await assertFails(statusChangeBatch(f, ALICE.uid, BOB.uid, 'in_progress', 'ready').commit());
  });

  it("another shop cannot create entries inside Alice's shop", async () => {
    const f = db(BOB);
    const b = writeBatch(f);
    b.set(entryRef(f, ALICE.uid, 'BBBBBBBB'), entryData(BOB.uid, { entryId: 'BBBBBBBB' }));
    b.set(actRef(f, ALICE.uid, ACT_1, 'BBBBBBBB'), createdActivity(BOB.uid));
    await assertFails(b.commit());
  });

  it('the platform admin cannot read any shop’s customer entries', async () => {
    const f = db(ADMIN, {}, 'google.com');
    await assertFails(getDoc(entryRef(f, ALICE.uid)));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'entries')));
  });
});

// ---------------------------------------------------------------------------
describe('entries: create', () => {
  beforeEach(async () => {
    await seed(ALICE);
  });

  function createBatch(f: Firestore, entry: Record<string, unknown>, activity: Record<string, unknown> | null, id = ENTRY_ID) {
    const b = writeBatch(f);
    b.set(entryRef(f, ALICE.uid, id), entry);
    if (activity) b.set(actRef(f, ALICE.uid, ACT_1, id), activity);
    return b;
  }

  it('creates an In Progress entry with its "created" activity', async () => {
    const f = db(ALICE);
    await assertSucceeds(createBatch(f, entryData(ALICE.uid), createdActivity(ALICE.uid)).commit());
  });

  it('requires the activity record', async () => {
    const f = db(ALICE);
    await assertFails(createBatch(f, entryData(ALICE.uid), null).commit());
  });

  it('rejects entries not starting as In Progress', async () => {
    const f = db(ALICE);
    await assertFails(
      createBatch(f, entryData(ALICE.uid, { status: 'ready' }), createdActivity(ALICE.uid, { newStatus: 'ready' })).commit(),
    );
  });

  it('rejects forged creator, client timestamps, bad fields and bad IDs', async () => {
    const f = db(ALICE);
    const act = createdActivity(ALICE.uid);
    await assertFails(createBatch(f, entryData(ALICE.uid, { createdBy: BOB.uid }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { createdAt: Timestamp.fromDate(new Date(2020, 0, 1)) }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { customerPhone: '98765' }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { customerName: '' }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { estimatedCost: -5 }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { estimatedCost: '500' }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { internalNotes: 'x'.repeat(2001) }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { surprise: true }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { entryId: 'OTHERID1' }), act).commit());
    await assertFails(createBatch(f, entryData(ALICE.uid, { entryId: 'bad-id' }), act, 'bad-id').commit());
  });

  it('rejects a forged activity record', async () => {
    const f = db(ALICE);
    await assertFails(createBatch(f, entryData(ALICE.uid), createdActivity(BOB.uid)).commit());
    await assertFails(
      createBatch(f, entryData(ALICE.uid), createdActivity(ALICE.uid, { timestamp: Timestamp.fromDate(new Date(2020, 0, 1)) })).commit(),
    );
    await assertFails(createBatch(f, entryData(ALICE.uid), createdActivity(ALICE.uid, { action: 'status_changed' })).commit());
  });

  it('cannot create a duplicate entry with an existing ID', async () => {
    const f = db(ALICE);
    await assertSucceeds(createBatch(f, entryData(ALICE.uid), createdActivity(ALICE.uid)).commit());
    const b = writeBatch(f);
    b.set(entryRef(f, ALICE.uid), entryData(ALICE.uid, { lastActivityId: 'act-dup' }));
    b.set(actRef(f, ALICE.uid, 'act-dup'), createdActivity(ALICE.uid));
    await assertFails(b.commit());
  });
});

// ---------------------------------------------------------------------------
describe('entries: update, status and activity history', () => {
  beforeEach(async () => {
    await seed({ ...ALICE, withEntry: true });
  });

  it('edits editable fields without touching status', async () => {
    const f = db(ALICE);
    await assertSucceeds(
      updateDoc(entryRef(f, ALICE.uid), {
        customerName: 'Ravi K',
        estimatedCost: 1800,
        updatedAt: serverTimestamp(),
        updatedBy: ALICE.uid,
      }),
    );
  });

  it('rejects changing protected fields', async () => {
    const f = db(ALICE);
    const base = { updatedAt: serverTimestamp(), updatedBy: ALICE.uid };
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { ...base, createdBy: BOB.uid }));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { ...base, createdAt: serverTimestamp() }));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { ...base, entryId: 'ZZZZZZZZ' }));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { ...base, updatedBy: BOB.uid }));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { customerName: 'X', updatedAt: Timestamp.fromDate(new Date(2020, 0, 1)), updatedBy: ALICE.uid }));
  });

  it('changes status together with a matching activity record', async () => {
    const f = db(ALICE);
    await assertSucceeds(statusChangeBatch(f, ALICE.uid, ALICE.uid, 'in_progress', 'ready').commit());
    await assertSucceeds(statusChangeBatch(f, ALICE.uid, ALICE.uid, 'ready', 'delivered', 'act-0003').commit());
  });

  it('rejects a status change without an activity record', async () => {
    const f = db(ALICE);
    await assertFails(
      updateDoc(entryRef(f, ALICE.uid), { status: 'ready', updatedAt: serverTimestamp(), updatedBy: ALICE.uid }),
    );
    await assertFails(
      updateDoc(entryRef(f, ALICE.uid), {
        status: 'ready',
        lastActivityId: 'act-missing',
        updatedAt: serverTimestamp(),
        updatedBy: ALICE.uid,
      }),
    );
  });

  it('rejects invalid statuses and fabricated history', async () => {
    const f = db(ALICE);
    await assertFails(statusChangeBatch(f, ALICE.uid, ALICE.uid, 'in_progress', 'cancelled').commit());
    // wrong previous status
    await assertFails(statusChangeBatch(f, ALICE.uid, ALICE.uid, 'delivered', 'ready').commit());
    // wrong actor
    const b = writeBatch(f);
    b.update(entryRef(f, ALICE.uid), { status: 'ready', lastActivityId: 'act-x', updatedAt: serverTimestamp(), updatedBy: ALICE.uid });
    b.set(actRef(f, ALICE.uid, 'act-x'), {
      action: 'status_changed', previousStatus: 'in_progress', newStatus: 'ready', timestamp: serverTimestamp(), actorUid: BOB.uid,
    });
    await assertFails(b.commit());
    // standalone activity without changing the entry
    await assertFails(
      setDoc(actRef(f, ALICE.uid, 'act-lone'), {
        action: 'status_changed', previousStatus: 'in_progress', newStatus: 'ready', timestamp: serverTimestamp(), actorUid: ALICE.uid,
      }),
    );
  });

  it('activity history cannot be edited or deleted on its own', async () => {
    const f = db(ALICE);
    await assertFails(updateDoc(actRef(f, ALICE.uid, ACT_1), { actorUid: BOB.uid }));
    await assertFails(deleteDoc(actRef(f, ALICE.uid, ACT_1)));
  });

  it('deletes an entry together with its history', async () => {
    const f = db(ALICE);
    const b = writeBatch(f);
    b.delete(actRef(f, ALICE.uid, ACT_1));
    b.delete(entryRef(f, ALICE.uid));
    await assertSucceeds(b.commit());
  });
});

// ---------------------------------------------------------------------------
describe('administrator privileges', () => {
  beforeEach(async () => {
    await seed({ ...ALICE, withEntry: true });
    await seed(BOB);
  });

  it('ordinary users cannot list shops or suspend accounts', async () => {
    const f = db(BOB);
    await assertFails(getDocs(collection(f, 'shops')));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { suspended: true, updatedAt: serverTimestamp() }));
  });

  it('custom admin claims do not grant Host access to another account', async () => {
    const f = db(BOB, { role: 'admin', isAdmin: true, admin: true });
    await assertFails(getDocs(collection(f, 'shops')));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { suspended: true, updatedAt: serverTimestamp() }));
  });

  it('the owner email without a Google sign-in provider grants nothing', async () => {
    const f = db({ uid: 'impostor-uid', email: ADMIN.email });
    await assertFails(getDocs(collection(f, 'shops')));
  });

  it('only the verified owner Google account receives Host access', async () => {
    const f = db(ADMIN, {}, 'google.com');
    await assertSucceeds(getDocs(collection(f, 'shops')));
  });

  it('users cannot write any admin flag into their own documents', async () => {
    const f = db(BOB);
    await assertFails(updateDoc(doc(f, 'users', BOB.uid), { admin: true, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, BOB.uid), { admin: true, updatedAt: serverTimestamp() }));
  });

  it('the verified owner can list shops and suspend / reactivate, nothing more', async () => {
    const f = db(ADMIN, {}, 'google.com');
    await assertSucceeds(getDocs(collection(f, 'shops')));
    await assertSucceeds(updateDoc(shopRef(f, ALICE.uid), { suspended: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(shopRef(f, ALICE.uid), { suspended: false, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { shopName: 'Renamed', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { ownerUid: ADMIN.uid, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(shopRef(f, ALICE.uid)));
  });
});

// ---------------------------------------------------------------------------
describe('suspended shops', () => {
  beforeEach(async () => {
    await seed({ ...ALICE, suspended: true, withEntry: true });
  });

  it('owner can still see their shop record (to show the suspension notice)', async () => {
    await assertSucceeds(getDoc(shopRef(db(ALICE), ALICE.uid)));
  });

  it('owner loses access to entries and cannot write', async () => {
    const f = db(ALICE);
    await assertFails(getDoc(entryRef(f, ALICE.uid)));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'entries')));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { customerName: 'X', updatedAt: serverTimestamp(), updatedBy: ALICE.uid }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { shopName: 'X', updatedAt: serverTimestamp() }));
  });

  it('owner cannot escape suspension by deleting and re-creating the shop', async () => {
    const f = db(ALICE);
    await assertFails(deleteDoc(shopRef(f, ALICE.uid)));
    await assertFails(setDoc(shopRef(f, ALICE.uid), shopData(ALICE.uid, ALICE.email)));
  });
});

// ---------------------------------------------------------------------------
describe('account deletion', () => {
  it('owner can delete their entries, shop and profile', async () => {
    await seed({ ...ALICE, withEntry: true });
    const f = db(ALICE);
    const b = writeBatch(f);
    b.delete(actRef(f, ALICE.uid, ACT_1));
    b.delete(entryRef(f, ALICE.uid));
    await assertSucceeds(b.commit());
    await assertSucceeds(deleteDoc(shopRef(f, ALICE.uid)));
    await assertSucceeds(deleteDoc(doc(f, 'users', ALICE.uid)));
  });
});

// ---------------------------------------------------------------------------
describe('customers (one per phone number)', () => {
  const PHONE = '+919812345678';
  const CID = customerIdFor(PHONE);
  const custRef = (f: Firestore, shopId: string, id = CID) => doc(f, 'shops', shopId, 'customers', id);
  const customer = (overrides: Record<string, unknown> = {}) => ({
    name: 'Ravi Kumar',
    phone: PHONE,
    visitCount: 1,
    firstVisitAt: serverTimestamp(),
    lastVisitAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  });

  beforeEach(async () => {
    await seed(ALICE);
    await seed(BOB);
  });

  it('creates the customer together with their first entry', async () => {
    const f = db(ALICE);
    const b = writeBatch(f);
    b.set(custRef(f, ALICE.uid), customer());
    b.set(entryRef(f, ALICE.uid), entryData(ALICE.uid));
    b.set(actRef(f, ALICE.uid, ACT_1), createdActivity(ALICE.uid));
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(custRef(f, ALICE.uid)));
    await assertSucceeds(getDocs(collection(f, 'shops', ALICE.uid, 'customers')));
  });

  it('counts a return visit and allows a name update, but never a new number', async () => {
    const f = db(ALICE);
    await assertSucceeds(setDoc(custRef(f, ALICE.uid), customer()));
    await assertSucceeds(
      updateDoc(custRef(f, ALICE.uid), { visitCount: increment(1), lastVisitAt: serverTimestamp(), updatedAt: serverTimestamp(), name: 'Ravi K' }),
    );
    await assertFails(updateDoc(custRef(f, ALICE.uid), { phone: '+919000000000', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(custRef(f, ALICE.uid), { visitCount: 0, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(custRef(f, ALICE.uid), { visitCount: 'many', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(custRef(f, ALICE.uid), { name: 'X', updatedAt: Timestamp.fromDate(new Date(2020, 0, 1)) }));
    await assertSucceeds(deleteDoc(custRef(f, ALICE.uid)));
  });

  it('rejects bad IDs, bad numbers and extra fields', async () => {
    const f = db(ALICE);
    await assertFails(setDoc(custRef(f, ALICE.uid, '919812345678'), customer()));
    await assertFails(setDoc(custRef(f, ALICE.uid), customer({ phone: '12345' })));
    await assertFails(setDoc(custRef(f, ALICE.uid), customer({ name: '' })));
    await assertFails(setDoc(custRef(f, ALICE.uid), customer({ vip: true })));
    await assertFails(setDoc(custRef(f, ALICE.uid), customer({ visitCount: 1.5 })));
  });

  it("other shops and the platform admin can't see or touch them", async () => {
    await assertSucceeds(setDoc(custRef(db(ALICE), ALICE.uid), customer()));
    for (const f of [db(BOB), db(ADMIN, {}, 'google.com'), anon()]) {
      await assertFails(getDoc(custRef(f, ALICE.uid)));
      await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'customers')));
      await assertFails(updateDoc(custRef(f, ALICE.uid), { name: 'Hijack', updatedAt: serverTimestamp() }));
      await assertFails(deleteDoc(custRef(f, ALICE.uid)));
    }
    await assertFails(setDoc(custRef(db(BOB), ALICE.uid, customerIdFor('+919000000001')), customer({ phone: '+919000000001' })));
  });

  it('suspended shops lose access to customers', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore() as unknown as Firestore;
      await setDoc(custRef(f, ALICE.uid), { ...customer(), firstVisitAt: Timestamp.now(), lastVisitAt: Timestamp.now(), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
      await updateDoc(shopRef(f, ALICE.uid), { suspended: true });
    });
    await assertFails(getDoc(custRef(db(ALICE), ALICE.uid)));
  });
});

// ---------------------------------------------------------------------------
describe('host (unfazed.adibiz@gmail.com via Google)', () => {
  const HOST = { uid: 'host-uid', email: 'unfazed.adibiz@gmail.com' };
  const hostDb = (claims: Record<string, unknown> = {}) =>
    env
      .authenticatedContext(HOST.uid, { email: HOST.email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...claims })
      .firestore() as unknown as Firestore;

  beforeEach(async () => {
    await seed({ ...ALICE, withEntry: true });
    await env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore() as unknown as Firestore;
      const now = Timestamp.now();
      await setDoc(doc(f, 'stats', ALICE.uid), { minutes: 30, sessions: 4, entries: 3, whatsapp: 1, platform: 'Android', firstSeenAt: now, lastActiveAt: now, updatedAt: now });
      await setDoc(doc(f, 'platformDays', '2026-10-12'), { m: { [ALICE.uid]: 30 } });
    });
  });

  it('can see users, shops, usage and daily activity — and pause a shop', async () => {
    const f = hostDb();
    await assertSucceeds(getDocs(collection(f, 'users')));
    await assertSucceeds(getDocs(collection(f, 'shops')));
    await assertSucceeds(getDocs(collection(f, 'stats')));
    await assertSucceeds(getDoc(doc(f, 'platformDays', '2026-10-12')));
    await assertSucceeds(getDocs(collection(f, 'platformDays')));
    await assertSucceeds(updateDoc(shopRef(f, ALICE.uid), { suspended: true, updatedAt: serverTimestamp() }));
  });

  it("still can't read a shop's customers or entries", async () => {
    const f = hostDb();
    await assertFails(getDoc(entryRef(f, ALICE.uid)));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'entries')));
    await assertFails(getDocs(collection(f, 'shops', ALICE.uid, 'customers')));
  });

  it('impostors get nothing', async () => {
    const tries: Record<string, unknown>[] = [
      { email: HOST.email, email_verified: false, firebase: { sign_in_provider: 'google.com' } },
      { email: HOST.email, email_verified: true, firebase: { sign_in_provider: 'password' } },
      { email: HOST.email, email_verified: true, firebase: { sign_in_provider: 'phone' } },
      { email: 'UNFAZED.ADIBIZ@gmail.com.evil.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } },
      { email: 'someone@gmail.com', email_verified: true, firebase: { sign_in_provider: 'google.com' }, host: true, role: 'host' },
    ];
    for (const token of tries) {
      const f = env.authenticatedContext('impostor', token).firestore() as unknown as Firestore;
      await assertFails(getDocs(collection(f, 'users')));
      await assertFails(getDocs(collection(f, 'stats')));
      await assertFails(getDoc(doc(f, 'platformDays', '2026-10-12')));
      await assertFails(updateDoc(shopRef(f, ALICE.uid), { suspended: true, updatedAt: serverTimestamp() }));
    }
  });
});

// ---------------------------------------------------------------------------
describe('usage counters', () => {
  beforeEach(async () => {
    await seed(ALICE);
    await seed(BOB);
  });
  const stat = (overrides: Record<string, unknown> = {}) => ({
    minutes: 1,
    sessions: 1,
    entries: 0,
    whatsapp: 0,
    platform: 'Android',
    firstSeenAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  });

  it('owner records their own usage in small steps', async () => {
    const f = db(ALICE);
    await assertSucceeds(setDoc(doc(f, 'stats', ALICE.uid), stat()));
    await assertSucceeds(
      updateDoc(doc(f, 'stats', ALICE.uid), { minutes: increment(2), entries: increment(1), lastActiveAt: serverTimestamp(), updatedAt: serverTimestamp() }),
    );
    await assertSucceeds(getDoc(doc(f, 'stats', ALICE.uid)));
    await assertFails(updateDoc(doc(f, 'stats', ALICE.uid), { minutes: increment(500), lastActiveAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(f, 'stats', ALICE.uid), { minutes: 0, lastActiveAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(f, 'stats', ALICE.uid), { firstSeenAt: serverTimestamp(), lastActiveAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(f, 'stats', 'x'), stat()));
  });

  it("users can't read or change anyone else's usage", async () => {
    await assertSucceeds(setDoc(doc(db(ALICE), 'stats', ALICE.uid), stat()));
    const f = db(BOB);
    await assertFails(getDoc(doc(f, 'stats', ALICE.uid)));
    await assertFails(getDocs(collection(f, 'stats')));
    await assertFails(updateDoc(doc(f, 'stats', ALICE.uid), { minutes: increment(1), lastActiveAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  });

  it('daily minutes: only your own key, small steps, not readable by users', async () => {
    const fa = db(ALICE);
    const fb = db(BOB);
    const day = doc(fa, 'platformDays', '2026-10-12');
    await assertSucceeds(setDoc(day, { m: { [ALICE.uid]: increment(2) } }, { merge: true }));
    await assertSucceeds(setDoc(doc(fb, 'platformDays', '2026-10-12'), { m: { [BOB.uid]: increment(3) } }, { merge: true }));
    await assertFails(setDoc(doc(fb, 'platformDays', '2026-10-12'), { m: { [ALICE.uid]: increment(1) } }, { merge: true }));
    await assertFails(setDoc(day, { m: { [ALICE.uid]: increment(50) } }, { merge: true }));
    await assertFails(setDoc(doc(fa, 'platformDays', 'not-a-date'), { m: { [ALICE.uid]: 1 } }));
    await assertFails(getDoc(day));
  });
});

// ---------------------------------------------------------------------------
describe('phone sign-in accounts', () => {
  const PH = { uid: 'phone-uid', phone: '+919811122233' };
  const phoneDb = () =>
    env.authenticatedContext(PH.uid, { phone_number: PH.phone, firebase: { sign_in_provider: 'phone' } }).firestore() as unknown as Firestore;

  it('onboard with the verified phone number and no email', async () => {
    const f = phoneDb();
    const b = writeBatch(f);
    b.set(shopRef(f, PH.uid), shopData(PH.uid, '', { ownerEmail: null }));
    b.set(trialRef(f, PH.phone), { uid: PH.uid, at: serverTimestamp() });
    b.set(doc(f, 'users', PH.uid), userData(PH.uid, '', { email: null, phone: PH.phone }));
    await assertSucceeds(b.commit());
  });

  it("can't claim someone else's phone number or an email", async () => {
    const f = phoneDb();
    await assertFails(setDoc(doc(f, 'users', PH.uid), userData(PH.uid, '', { email: null, phone: '+919000000000' })));
    await assertFails(setDoc(doc(f, 'users', PH.uid), userData(PH.uid, 'x@example.com', { phone: PH.phone })));
  });
});

// ---------------------------------------------------------------------------
describe('payments', () => {
  const paid = (f: Firestore, data: Record<string, unknown>) =>
    updateDoc(entryRef(f, ALICE.uid), { ...data, updatedAt: serverTimestamp(), updatedBy: ALICE.uid });

  it('creates an entry with an advance, and with older entries that have no payment fields', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    const b = writeBatch(f);
    b.set(entryRef(f, ALICE.uid), entryData(ALICE.uid, { amountPaid: 300, paymentMethod: null, paidAt: null }));
    b.set(actRef(f, ALICE.uid, ACT_1), createdActivity(ALICE.uid));
    await assertSucceeds(b.commit());
  });

  it('rejects an advance above the price, without a price, negative or not a number', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    for (const bad of [
      { amountPaid: 2000 },
      { estimatedCost: null, amountPaid: 100 },
      { amountPaid: -1 },
      { amountPaid: '300' },
      { paymentMethod: 'card' },
      { paidAt: 'yesterday' },
      { amountPaid: 0, refund: 10 },
    ]) {
      const b = writeBatch(f);
      b.set(entryRef(f, ALICE.uid), entryData(ALICE.uid, bad));
      b.set(actRef(f, ALICE.uid, ACT_1), createdActivity(ALICE.uid));
      await assertFails(b.commit());
    }
  });

  it('records a payment on an older entry, and edits the amount paid', async () => {
    await seed({ ...ALICE, withEntry: true, status: 'ready' });
    const f = db(ALICE);
    await assertSucceeds(paid(f, { amountPaid: 1500, paymentMethod: 'upi', paidAt: serverTimestamp() }));
    await assertSucceeds(paid(f, { amountPaid: 500, paymentMethod: null, paidAt: null }));
    await assertFails(paid(f, { amountPaid: 1600 }));
    await assertFails(paid(f, { estimatedCost: 400 })); // price below what's already paid
  });

  it('delivers and records the payment in the same write', async () => {
    await seed({ ...ALICE, withEntry: true, status: 'ready' });
    const f = db(ALICE);
    const b = writeBatch(f);
    b.update(entryRef(f, ALICE.uid), {
      status: 'delivered',
      amountPaid: 1500,
      paymentMethod: 'cash',
      paidAt: serverTimestamp(),
      lastActivityId: 'act-0009',
      updatedAt: serverTimestamp(),
      updatedBy: ALICE.uid,
    });
    b.set(actRef(f, ALICE.uid, 'act-0009'), {
      action: 'status_changed',
      previousStatus: 'ready',
      newStatus: 'delivered',
      timestamp: serverTimestamp(),
      actorUid: ALICE.uid,
    });
    await assertSucceeds(b.commit());
  });

  it("other shops can't record payments", async () => {
    await seed({ ...ALICE, withEntry: true });
    await seed(BOB);
    await assertFails(
      updateDoc(entryRef(db(BOB), ALICE.uid), { amountPaid: 1500, paymentMethod: 'cash', paidAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: BOB.uid }),
    );
  });
});

describe('shop UPI ID', () => {
  const save = (f: Firestore, upiId: unknown) => updateDoc(shopRef(f, ALICE.uid), { upiId, updatedAt: serverTimestamp() });

  it('owner can add, change and remove a valid UPI ID', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    await assertSucceeds(save(f, 'sharmashop@okaxis'));
    await assertSucceeds(save(f, '9876543210@ybl'));
    await assertSucceeds(save(f, null));
  });

  it('rejects anything that is not a UPI ID', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    for (const bad of ['not a upi', 'a@b', '<script>@x.y', 'x'.repeat(70) + '@okaxis', 42]) await assertFails(save(f, bad));
  });

  it("other shops and the host can't change it", async () => {
    await seed(ALICE);
    await seed(BOB);
    await assertFails(save(db(BOB), 'bob@okaxis'));
    await assertFails(save(db(ADMIN, {}, 'google.com'), 'host@okaxis'));
  });

  it('a new shop may start with a UPI ID', async () => {
    const f = db(ALICE);
    const b = writeBatch(f);
    b.set(shopRef(f, ALICE.uid), shopData(ALICE.uid, ALICE.email, { upiId: 'sharma@okaxis' }));
    b.set(trialRef(f, ALICE.email), { uid: ALICE.uid, at: serverTimestamp() });
    b.set(doc(f, 'users', ALICE.uid), userData(ALICE.uid, ALICE.email));
    await assertSucceeds(b.commit());
  });
});

// ---------------------------------------------------------------------------
describe('status links (track)', () => {
  const TOKEN = 'Ab3dEf6hJk9mNp2qRs5tUv8w';
  const trackRef = (f: Firestore, token = TOKEN) => doc(f, 'track', token);
  const trackData = (uid: string, overrides: Record<string, unknown> = {}) => ({
    owner: uid,
    entry: ENTRY_ID,
    shop: 'Sharma Electronics',
    phone: '+919876543210',
    name: 'Ravi',
    item: 'mobile phone (Samsung A52)',
    status: 'in_progress',
    readyBy: '2026-10-20',
    price: 1500,
    paid: 300,
    upi: 'sharma@okaxis',
    updatedAt: serverTimestamp(),
    ...overrides,
  });

  it('the owner can create, update and delete a link for their own entry', async () => {
    await seed({ ...ALICE, withEntry: true });
    const f = db(ALICE);
    await assertSucceeds(setDoc(trackRef(f), trackData(ALICE.uid)));
    await assertSucceeds(setDoc(trackRef(f), trackData(ALICE.uid, { status: 'ready', paid: 1500 })));
    await assertSucceeds(getDocs(query(collection(f, 'track'), where('owner', '==', ALICE.uid))));
    await assertSucceeds(deleteDoc(trackRef(f)));
  });

  it('anyone with the link can read that one record, but nobody can list them', async () => {
    await seed({ ...ALICE, withEntry: true });
    await assertSucceeds(setDoc(trackRef(db(ALICE)), trackData(ALICE.uid)));
    await assertSucceeds(getDoc(trackRef(anon())));
    await assertFails(getDocs(collection(anon(), 'track')));
    await assertFails(getDocs(query(collection(db(BOB), 'track'), where('owner', '==', ALICE.uid))));
    await assertFails(getDocs(collection(db(ALICE), 'track'))); // even the owner must ask for their own
  });

  it('strangers and other shops cannot write, change or delete links', async () => {
    await seed({ ...ALICE, withEntry: true });
    await seed(BOB);
    await assertSucceeds(setDoc(trackRef(db(ALICE)), trackData(ALICE.uid)));
    await assertFails(setDoc(trackRef(anon()), trackData(ALICE.uid, { status: 'delivered' })));
    await assertFails(setDoc(trackRef(db(BOB)), trackData(ALICE.uid, { status: 'delivered' })));
    await assertFails(setDoc(trackRef(db(BOB)), trackData(BOB.uid)));
    await assertFails(deleteDoc(trackRef(db(BOB))));
    await assertFails(setDoc(trackRef(db(ADMIN, {}, 'google.com')), trackData(ALICE.uid, { status: 'delivered' })));
  });

  it('a link needs a real entry of the owner, a long token and only the allowed fields', async () => {
    await seed({ ...ALICE, withEntry: true });
    const f = db(ALICE);
    await assertFails(setDoc(trackRef(f, 'short'), trackData(ALICE.uid)));
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { entry: 'ZZZZZZZZ' })));
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { customerPhone: '+919812345678' })));
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { paid: 2000 })));
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { status: 'lost' })));
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { owner: BOB.uid })));
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { updatedAt: Timestamp.fromMillis(0) })));
  });

  it('a link cannot be moved to another entry', async () => {
    await seed({ ...ALICE, withEntry: true });
    const f = db(ALICE);
    await assertSucceeds(setDoc(trackRef(f), trackData(ALICE.uid)));
    await env.withSecurityRulesDisabled(async (ctx) => {
      const now = Timestamp.now();
      await setDoc(entryRef(ctx.firestore() as unknown as Firestore, ALICE.uid, 'B7Q2M9XA'), { ...entryData(ALICE.uid, { entryId: 'B7Q2M9XA' }), createdAt: now, updatedAt: now });
    });
    await assertFails(setDoc(trackRef(f), trackData(ALICE.uid, { entry: 'B7Q2M9XA' })));
  });

  it('a suspended shop cannot create or change links, but can still remove them', async () => {
    await seed({ ...ALICE, withEntry: true });
    await assertSucceeds(setDoc(trackRef(db(ALICE)), trackData(ALICE.uid)));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(shopRef(ctx.firestore() as unknown as Firestore, ALICE.uid), { suspended: true });
    });
    await assertFails(setDoc(trackRef(db(ALICE)), trackData(ALICE.uid, { status: 'ready' })));
    await assertSucceeds(deleteDoc(trackRef(db(ALICE))));
  });
});

// ---------------------------------------------------------------------------
describe('subscriptions: free trial, access and expiry', () => {
  async function setShop(uid: string, fields: Record<string, unknown>) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(shopRef(ctx.firestore() as unknown as Firestore, uid), fields);
    });
  }
  const none = { subscriptionPlan: 'none', subscriptionStatus: 'expired', subscriptionStartedAt: null, subscriptionEndsAt: null };

  it('a new shop gets the 7-day trial together with its one-time trial record', async () => {
    const f = db(ALICE);
    await assertSucceeds(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email)));
    await assertSucceeds(getDoc(trialRef(f, ALICE.email)));
  });

  it('a trial needs its trial record, and can’t be longer than 7 days', async () => {
    const f = db(ALICE);
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email), null));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { subscriptionEndsAt: Timestamp.fromMillis(Date.now() + 14 * 86400000) })));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { city: '' })));
  });

  it('only one trial per Google account: deleting and re-creating the account gets a locked shop', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(trialRef(ctx.firestore() as unknown as Firestore, ALICE.email), { uid: 'old-alice-uid', at: Timestamp.now() });
    });
    const f = db(ALICE);
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email), ALICE.email));
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email), null));
    await assertSucceeds(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, none), null));
  });

  it('a trial record can’t be claimed for someone else, changed or deleted', async () => {
    const f = db(ALICE);
    await assertFails(setDoc(trialRef(f, BOB.email), { uid: ALICE.uid, at: serverTimestamp() }));
    await assertSucceeds(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email)));
    await assertFails(updateDoc(trialRef(f, ALICE.email), { uid: 'x' }));
    await assertFails(deleteDoc(trialRef(f, ALICE.email)));
    await assertFails(getDoc(trialRef(db(BOB), ALICE.email)));
  });

  it('a new shop can never give itself a paid, lifetime or custom plan', async () => {
    const f = db(ALICE);
    for (const plan of ['monthly', 'quarterly', 'lifetime', 'custom', 'legacy']) {
      await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { subscriptionPlan: plan })));
      await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { ...none, subscriptionPlan: plan }), null));
    }
    await assertFails(createShop(f, ALICE.uid, shopData(ALICE.uid, ALICE.email, { ...none, subscriptionStatus: 'active' }), null));
  });

  it('owners can’t touch their own subscription fields', async () => {
    await seed(ALICE);
    const f = db(ALICE);
    const far = Timestamp.fromMillis(Date.now() + 999 * 86400000);
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { subscriptionPlan: 'lifetime', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { subscriptionEndsAt: far, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { subscriptionStatus: 'expired', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(shopRef(f, ALICE.uid), { city: 'Amritsar', selectedPlan: 'quarterly', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { selectedPlan: 'free', updatedAt: serverTimestamp() }));
    // an ended or locked shop can't switch itself back on
    await setShop(ALICE.uid, { subscriptionStatus: 'expired' });
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { subscriptionStatus: 'active', updatedAt: serverTimestamp() }));
    await setShop(ALICE.uid, { subscriptionPlan: 'none', subscriptionEndsAt: null });
    await assertFails(updateDoc(shopRef(f, ALICE.uid), { subscriptionPlan: 'trial', subscriptionStatus: 'active', subscriptionEndsAt: far, updatedAt: serverTimestamp() }));
  });

  it('when access ends the records stay: readable and deletable, but nothing new can be added', async () => {
    await seed({ ...ALICE, withEntry: true });
    await setShop(ALICE.uid, { subscriptionEndsAt: Timestamp.fromMillis(Date.now() - 60000) });
    const f = db(ALICE);
    await assertSucceeds(getDoc(entryRef(f, ALICE.uid)));
    await assertFails(updateDoc(entryRef(f, ALICE.uid), { customerName: 'X', updatedAt: serverTimestamp(), updatedBy: ALICE.uid }));
    const b = writeBatch(f);
    b.set(entryRef(f, ALICE.uid, 'A2B3C4D5'), entryData(ALICE.uid, { entryId: 'A2B3C4D5' }));
    b.set(actRef(f, ALICE.uid, ACT_1, 'A2B3C4D5'), createdActivity(ALICE.uid));
    await assertFails(b.commit());
  });

  it('a locked shop (no plan) can’t add anything', async () => {
    await seed({ ...ALICE, withEntry: true });
    await setShop(ALICE.uid, none);
    await assertFails(updateDoc(entryRef(db(ALICE), ALICE.uid), { customerName: 'X', updatedAt: serverTimestamp(), updatedBy: ALICE.uid }));
  });

  it('lifetime works with no end date, and the host can revoke it', async () => {
    await seed({ ...ALICE, withEntry: true });
    await setShop(ALICE.uid, { subscriptionPlan: 'lifetime', subscriptionEndsAt: null });
    const edit = () => updateDoc(entryRef(db(ALICE), ALICE.uid), { customerName: 'Ravi K', updatedAt: serverTimestamp(), updatedBy: ALICE.uid });
    await assertSucceeds(edit());
    await assertSucceeds(updateDoc(shopRef(db(ADMIN, {}, 'google.com'), ALICE.uid), { subscriptionStatus: 'expired', updatedAt: serverTimestamp() }));
    await assertFails(edit());
  });

  it('shops from before plans keep working', async () => {
    await seed({ ...ALICE, withEntry: true });
    await env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore() as unknown as Firestore;
      const snap = await getDoc(shopRef(f, ALICE.uid));
      const { subscriptionPlan, subscriptionStatus, subscriptionStartedAt, subscriptionEndsAt, city, ...old } = snap.data() as Record<string, unknown>;
      void subscriptionPlan; void subscriptionStatus; void subscriptionStartedAt; void subscriptionEndsAt; void city;
      await setDoc(shopRef(f, ALICE.uid), old);
    });
    await assertSucceeds(updateDoc(entryRef(db(ALICE), ALICE.uid), { customerName: 'Ravi K', updatedAt: serverTimestamp(), updatedBy: ALICE.uid }));
  });
});

// ---------------------------------------------------------------------------
describe('subscriptions: UPI payments and the host', () => {
  const UTR = '412345678901';
  const HOST = () => db(ADMIN, {}, 'google.com');
  const payRef = (f: Firestore, utr = UTR) => doc(f, 'payments', utr);
  const payment = (uid: string, email: string, overrides: Record<string, unknown> = {}) => ({
    uid,
    shopName: 'Sharma Electronics',
    email,
    plan: 'quarterly',
    amount: 2499,
    days: 90,
    provider: 'manual_upi',
    status: 'pending',
    submittedAt: serverTimestamp(),
    reviewedAt: null,
    reviewedBy: null,
    note: null,
    ...overrides,
  });
  async function pending(uid = ALICE.uid, email = ALICE.email, utr = UTR, overrides: Record<string, unknown> = {}) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(payRef(ctx.firestore() as unknown as Firestore, utr), { ...payment(uid, email, overrides), submittedAt: Timestamp.now() });
    });
  }
  const review = (status: string, note: string | null = null) => ({ status, reviewedAt: serverTimestamp(), reviewedBy: ADMIN.email, note });

  beforeEach(async () => {
    await seed(ALICE);
    await seed(BOB);
  });

  it('an owner sends a payment for the real price of a plan, as pending', async () => {
    const f = db(ALICE);
    await assertSucceeds(setDoc(payRef(f), payment(ALICE.uid, ALICE.email)));
    await assertSucceeds(setDoc(payRef(f, '512345678901'), payment(ALICE.uid, ALICE.email, { plan: 'monthly', amount: 999, days: 30 })));
    await assertSucceeds(setDoc(payRef(f, '612345678901'), payment(ALICE.uid, ALICE.email, { plan: 'lifetime', amount: 6999, days: 0 })));
    await assertSucceeds(getDoc(payRef(f)));
    await assertSucceeds(getDocs(query(collection(f, 'payments'), where('uid', '==', ALICE.uid))));
  });

  it('prices and lengths from the browser are never trusted', async () => {
    const f = db(ALICE);
    const bad = [
      { amount: 1 },
      { amount: 999 },
      { days: 3650 },
      { plan: 'lifetime', amount: 999, days: 0 },
      { plan: 'monthly', amount: 999, days: 90 },
      { plan: 'forever', amount: 0, days: 0 },
      { amount: '2499' },
    ];
    for (const o of bad) await assertFails(setDoc(payRef(f), payment(ALICE.uid, ALICE.email, o)));
  });

  it('owners can’t approve, pre-review, forge or back-date a payment', async () => {
    const f = db(ALICE);
    await assertFails(setDoc(payRef(f), payment(ALICE.uid, ALICE.email, { status: 'approved' })));
    await assertFails(setDoc(payRef(f), payment(ALICE.uid, ALICE.email, { reviewedBy: ALICE.email })));
    await assertFails(setDoc(payRef(f), payment(BOB.uid, BOB.email)));
    await assertFails(setDoc(payRef(f), payment(ALICE.uid, 'other@example.com')));
    await assertFails(setDoc(payRef(f), payment(ALICE.uid, ALICE.email, { submittedAt: Timestamp.fromDate(new Date(2020, 0, 1)) })));
    await assertFails(setDoc(payRef(f), payment(ALICE.uid, ALICE.email, { provider: 'razorpay' })));
    await pending();
    await assertFails(updateDoc(payRef(f), { status: 'approved' }));
    await assertFails(updateDoc(payRef(f), review('approved')));
    await assertFails(deleteDoc(payRef(f)));
  });

  it('a UTR must be 12 digits and can only ever be used once', async () => {
    await assertFails(setDoc(payRef(db(ALICE), '12345'), payment(ALICE.uid, ALICE.email)));
    await assertFails(setDoc(payRef(db(ALICE), 'abcdefghijkl'), payment(ALICE.uid, ALICE.email)));
    await pending();
    await assertFails(setDoc(payRef(db(ALICE)), payment(ALICE.uid, ALICE.email)));
    await assertFails(setDoc(payRef(db(BOB)), payment(BOB.uid, BOB.email)));
  });

  it('others’ payments stay private; a free UTR can be checked', async () => {
    await pending();
    await assertFails(getDoc(payRef(db(BOB))));
    await assertFails(getDocs(collection(db(BOB), 'payments')));
    await assertSucceeds(getDoc(payRef(db(BOB), '999999999991')));
    await assertFails(getDoc(payRef(anon())));
  });

  it('a suspended shop can’t send payments', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(shopRef(ctx.firestore() as unknown as Firestore, ALICE.uid), { suspended: true });
    });
    await assertFails(setDoc(payRef(db(ALICE)), payment(ALICE.uid, ALICE.email)));
  });

  it('the host approves: the payment and the shop’s access change together, and it is logged', async () => {
    await pending();
    const f = HOST();
    await assertSucceeds(getDocs(collection(f, 'payments')));
    const b = writeBatch(f);
    b.update(payRef(f), review('approved'));
    b.update(shopRef(f, ALICE.uid), {
      subscriptionPlan: 'quarterly',
      subscriptionStatus: 'active',
      subscriptionStartedAt: serverTimestamp(),
      subscriptionEndsAt: Timestamp.fromMillis(Date.now() + 97 * 86400000),
      updatedAt: serverTimestamp(),
    });
    b.set(doc(collection(f, 'adminLog')), { action: 'approve', uid: ALICE.uid, shopName: 'Sharma Electronics', detail: `Quarterly · ₹2499 · UTR ${UTR}`, by: ADMIN.email, at: serverTimestamp() });
    await assertSucceeds(b.commit());
  });

  it('an approval must give that plan’s access in the same write', async () => {
    await pending();
    const f = HOST();
    await assertFails(updateDoc(payRef(f), review('approved')));
    const b = writeBatch(f);
    b.update(payRef(f), review('approved'));
    b.update(shopRef(f, ALICE.uid), { subscriptionPlan: 'monthly', subscriptionStatus: 'active', subscriptionEndsAt: Timestamp.fromMillis(Date.now() + 30 * 86400000), updatedAt: serverTimestamp() });
    await assertFails(b.commit());
  });

  it('the host rejects with a reason; a reviewed payment can’t be reviewed again', async () => {
    await pending();
    const f = HOST();
    await assertSucceeds(updateDoc(payRef(f), review('rejected', 'UTR not found in bank statement')));
    await assertFails(updateDoc(payRef(f), review('approved')));
    await assertFails(updateDoc(payRef(f), { amount: 1 }));
    await assertFails(deleteDoc(payRef(f)));
  });

  it('the host can grant, extend, set a date, revoke and reactivate access', async () => {
    const f = HOST();
    const set = (fields: Record<string, unknown>) => updateDoc(shopRef(f, ALICE.uid), { ...fields, updatedAt: serverTimestamp() });
    await assertSucceeds(set({ subscriptionPlan: 'lifetime', subscriptionStatus: 'active', subscriptionEndsAt: null }));
    await assertSucceeds(set({ subscriptionPlan: 'custom', subscriptionEndsAt: Timestamp.fromMillis(Date.now() + 45 * 86400000) }));
    await assertSucceeds(set({ subscriptionStatus: 'expired' }));
    await assertSucceeds(set({ subscriptionStatus: 'active' }));
    await assertFails(set({ subscriptionPlan: 'gold' }));
    await assertFails(set({ subscriptionStatus: 'paused' }));
  });

  it('only the host sees and writes the audit log, and entries can’t be changed', async () => {
    const f = HOST();
    const entry = { action: 'grant', uid: ALICE.uid, shopName: 'Sharma Electronics', detail: 'Lifetime', by: ADMIN.email, at: serverTimestamp() };
    const ref = doc(f, 'adminLog', 'log-1');
    await assertSucceeds(setDoc(ref, entry));
    await assertSucceeds(getDocs(collection(f, 'adminLog')));
    await assertFails(updateDoc(ref, { detail: 'changed' }));
    await assertFails(deleteDoc(ref));
    await assertFails(setDoc(doc(f, 'adminLog', 'log-2'), { ...entry, by: 'someone@example.com' }));
    await assertFails(setDoc(doc(db(ALICE), 'adminLog', 'log-3'), { ...entry, by: ALICE.email }));
    await assertFails(getDocs(collection(db(ALICE), 'adminLog')));
  });

  it('impostors of the host can’t approve anything', async () => {
    await pending();
    const tries = [
      db({ uid: 'x', email: ADMIN.email }),
      db(BOB, { admin: true, role: 'admin' }, 'google.com'),
      env.authenticatedContext('y', { email: ADMIN.email, email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore() as unknown as Firestore,
    ];
    for (const f of tries) {
      await assertFails(getDocs(collection(f, 'payments')));
      await assertFails(updateDoc(payRef(f), review('approved')));
      await assertFails(updateDoc(shopRef(f, ALICE.uid), { subscriptionPlan: 'lifetime', subscriptionEndsAt: null, updatedAt: serverTimestamp() }));
    }
  });
});
