/**
 * Premium payments and the host's access tools.
 *
 * payments/{utr}      a manual UPI payment, sent by the user as 'pending'; the UTR is the ID, so it
 *                     can be used once. Only the host reviews it.
 * entitlements/{uid}  Premium itself (see lib/plans.ts). Approving a payment writes it in the same
 *                     batch as the payment and the audit entry; the rules refuse anything less.
 * adminLog/{id}       every host action, never changed or removed.
 *
 * "Payment submitted" and "Premium given" are separate steps on purpose: an automatic provider
 * (Razorpay) would verify on a server and then write the same entitlement.
 */
import { useEffect, useState } from 'react';
import { firebase, onAuth, type AuthUser } from './sync';
import { ADMIN_EMAIL } from './account';
import { extendFrom, normaliseEntitlement, PAYMENT_PROVIDER, PLANS, TRIAL_DAYS, type Entitlement, type PaidPlan } from '../lib/plans';
import { getState } from './store';

export type PayStatus = 'pending' | 'approved' | 'rejected';

export interface Payment {
  utr: string;
  uid: string;
  name: string;
  email: string;
  plan: PaidPlan;
  amount: number;
  days: number;
  status: PayStatus;
  submittedAt: number | null;
  reviewedAt: number | null;
  reviewedBy: string | null;
  note: string | null;
}

export interface LogEntry {
  id: string;
  action: string;
  uid: string;
  name: string;
  detail: string;
  by: string;
  at: number | null;
}

const ms = (v: any): number | null => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : null);

function toPayment(id: string, d: any): Payment {
  return {
    utr: id,
    uid: String(d.uid ?? ''),
    name: String(d.name ?? ''),
    email: String(d.email ?? ''),
    plan: (['monthly', 'quarterly', 'lifetime'].includes(d.plan) ? d.plan : 'monthly') as PaidPlan,
    amount: Number(d.amount) || 0,
    days: Number(d.days) || 0,
    status: (['pending', 'approved', 'rejected'].includes(d.status) ? d.status : 'pending') as PayStatus,
    submittedAt: ms(d.submittedAt),
    reviewedAt: ms(d.reviewedAt),
    reviewedBy: typeof d.reviewedBy === 'string' ? d.reviewedBy : null,
    note: typeof d.note === 'string' && d.note ? d.note : null,
  };
}

async function fb() {
  const f = await firebase();
  if (!f) throw new Error('Firebase is not connected.');
  return f;
}

// ---------- the user ----------

/** Whether this account can still start its one free trial (needs a verified email). */
export async function trialAvailable(u: AuthUser): Promise<boolean> {
  if (!u.emailVerified || !u.email) return false;
  const { fs, db } = await fb();
  try {
    return !(await fs.getDoc(fs.doc(db, 'trials', u.email))).exists();
  } catch {
    return false;
  }
}

/**
 * Start the one 7-day trial: the entitlement and trials/{email} in one batch. The rules check all
 * of it (once per email, ever; at most 7 days; never over a running plan, a pause or a revoke).
 */
export async function startTrial(u: AuthUser): Promise<void> {
  if (!u.emailVerified || !u.email) throw new Error('Verify your email first, then start the trial.');
  const { fs, db } = await fb();
  const now = Date.now();
  const b = fs.writeBatch(db);
  b.set(fs.doc(db, 'entitlements', u.uid), { plan: 'premium', kind: 'trial', status: 'active', until: now + TRIAL_DAYS * 86400000, startedAt: now, suspended: false, pausedLeft: null, updatedAt: now, updatedBy: 'trial' });
  b.set(fs.doc(db, 'trials', u.email), { uid: u.uid, at: fs.serverTimestamp() });
  try {
    await b.commit();
  } catch {
    throw new Error('This account has already used its free trial.');
  }
}

/** Send a payment for review. Resolves, or throws an Error whose message can be shown. */
export async function submitPayment(u: AuthUser, plan: PaidPlan, utr: string): Promise<void> {
  const { fs, db } = await fb();
  const ref = fs.doc(db, 'payments', utr);
  const p = PLANS[plan];
  let taken = false;
  try {
    taken = (await fs.getDoc(ref)).exists();
  } catch {
    taken = true; // someone else's payment can't be read: that UTR is in use
  }
  if (taken) throw new Error('This UTR has already been used. Check the number in your UPI app.');
  try {
    await fs.setDoc(ref, {
      uid: u.uid,
      name: (getState().profile.name || u.name || u.email || 'ANVIL user').slice(0, 80),
      email: u.email,
      plan,
      amount: p.price,
      days: p.days,
      provider: PAYMENT_PROVIDER,
      status: 'pending',
      submittedAt: fs.serverTimestamp(),
      reviewedAt: null,
      reviewedBy: null,
      note: null,
    });
  } catch (e: any) {
    if (String(e?.code ?? '').includes('permission-denied')) throw new Error('This UTR has already been used, or your email isn’t verified yet.');
    throw new Error('Couldn’t send it. Check your connection and try again.');
  }
}

/** The signed-in user's own payments, newest first, kept live. */
export function useMyPayments(): Payment[] {
  const [list, setList] = useState<Payment[]>([]);
  useEffect(() => {
    let off: (() => void) | null = null;
    let alive = true;
    const stop = onAuth((u) => {
      off?.();
      off = null;
      setList([]);
      if (!u) return;
      void firebase()?.then(({ fs, db }) => {
        if (!alive) return;
        off = fs.onSnapshot(
          fs.query(fs.collection(db, 'payments'), fs.where('uid', '==', u.uid)),
          (snap: any) => {
            const out: Payment[] = [];
            snap.forEach((d: any) => out.push(toPayment(d.id, d.data())));
            setList(out.sort((a, b) => (b.submittedAt ?? Date.now()) - (a.submittedAt ?? Date.now())));
          },
          (e: any) => console.warn('ANVIL payments read failed', e),
        );
      });
    });
    return () => {
      alive = false;
      stop();
      off?.();
    };
  }, []);
  return list;
}

// ---------- the host ----------

export async function loadPayments(): Promise<Payment[]> {
  const { fs, db } = await fb();
  const snap = await fs.getDocs(fs.collection(db, 'payments'));
  const out: Payment[] = [];
  snap.forEach((d: any) => out.push(toPayment(d.id, d.data())));
  return out.sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0));
}

export async function loadAdminLog(): Promise<LogEntry[]> {
  const { fs, db } = await fb();
  const snap = await fs.getDocs(fs.query(fs.collection(db, 'adminLog'), fs.orderBy('at', 'desc'), fs.limit(300)));
  const out: LogEntry[] = [];
  snap.forEach((d: any) => {
    const x = d.data();
    out.push({ id: d.id, action: String(x.action ?? ''), uid: String(x.uid ?? ''), name: String(x.name ?? ''), detail: String(x.detail ?? ''), by: String(x.by ?? ''), at: ms(x.at) });
  });
  return out;
}

const DAY = 86400000;

/** The entitlement document exactly as the rules expect it. */
function entDoc(e: Entitlement, now: number) {
  return { plan: e.plan, until: e.until, suspended: e.suspended, updatedAt: now, updatedBy: ADMIN_EMAIL, kind: e.kind, status: e.status, startedAt: e.startedAt, pausedLeft: e.pausedLeft };
}

/** Premium after approving `plan` on top of `e`: paid days are added to any time left. */
export function afterApproval(e: Entitlement, plan: PaidPlan, now = Date.now()): Entitlement {
  const running = e.plan === 'premium' && e.status === 'active' && (e.until === null || e.until > now);
  if (plan === 'lifetime') return { ...e, plan: 'premium', status: 'active', kind: 'lifetime', until: null, pausedLeft: null, startedAt: running && e.startedAt ? e.startedAt : now };
  const left = running ? e.until : e.status === 'paused' && e.pausedLeft ? now + e.pausedLeft : null;
  return { ...e, plan: 'premium', status: 'active', kind: plan, until: extendFrom(left, PLANS[plan].days, now), pausedLeft: null, startedAt: running && e.startedAt ? e.startedAt : now };
}

/** Approve or reject: the payment, the access and the audit entry go in one batch. */
export async function reviewPayment(p: Payment, approve: boolean, note: string, current: Entitlement): Promise<Entitlement | null> {
  const { fs, db } = await fb();
  const now = Date.now();
  const b = fs.writeBatch(db);
  b.update(fs.doc(db, 'payments', p.utr), { status: approve ? 'approved' : 'rejected', reviewedAt: fs.serverTimestamp(), reviewedBy: ADMIN_EMAIL, note: note.trim().slice(0, 300) || null });
  let next: Entitlement | null = null;
  if (approve) {
    next = afterApproval(current, p.plan, now);
    b.set(fs.doc(db, 'entitlements', p.uid), entDoc(next, now));
  }
  b.set(fs.doc(db, 'adminLog', `${approve ? 'approve' : 'reject'}-${p.utr}`), {
    action: approve ? 'approve' : 'reject',
    uid: p.uid,
    name: p.name.slice(0, 80),
    detail: `${PLANS[p.plan].name} · ₹${p.amount} · UTR ${p.utr}${note.trim() ? ` · ${note.trim()}` : ''}`.slice(0, 300),
    by: ADMIN_EMAIL,
    at: fs.serverTimestamp(),
  });
  await b.commit();
  return next;
}

export type AccessAction = { kind: 'grant'; days: number | null } | { kind: 'extend'; days: number } | { kind: 'set-date'; until: number } | { kind: 'revoke' } | { kind: 'reactivate' } | { kind: 'pause' } | { kind: 'unpause' };

/** What an access action does to `e` (pure, so it's tested), and the words for the audit log. */
export function applyAccess(e: Entitlement, a: AccessAction, now = Date.now()): { next: Entitlement; detail: string } {
  const running = e.plan === 'premium' && e.status === 'active' && (e.until === null || e.until > now);
  switch (a.kind) {
    case 'grant':
      if (a.days === null) return { next: { ...e, plan: 'premium', status: 'active', kind: 'lifetime', until: null, pausedLeft: null, startedAt: now }, detail: 'Lifetime' };
      return { next: { ...e, plan: 'premium', status: 'active', kind: 'custom', until: extendFrom(running ? e.until : null, a.days, now), pausedLeft: null, startedAt: running && e.startedAt ? e.startedAt : now }, detail: `${a.days} days` };
    case 'extend':
      return { next: { ...e, plan: 'premium', status: 'active', until: extendFrom(running ? e.until : null, a.days, now), pausedLeft: null, startedAt: e.startedAt ?? now }, detail: `+${a.days} days` };
    case 'set-date':
      return { next: { ...e, plan: 'premium', status: 'active', kind: e.kind === 'lifetime' || e.kind === 'trial' ? 'custom' : e.kind, until: a.until, pausedLeft: null, startedAt: e.startedAt ?? now }, detail: `Ends ${new Date(a.until).toDateString()}` };
    case 'revoke':
      return { next: { ...e, plan: 'free', status: 'expired', pausedLeft: null }, detail: 'Premium off' };
    case 'reactivate':
      return { next: { ...e, plan: 'premium', status: 'active', pausedLeft: null, until: e.kind === 'lifetime' ? null : e.until }, detail: e.kind === 'lifetime' ? 'Lifetime back on' : 'Back on' };
    case 'pause':
      return { next: { ...e, plan: 'free', status: 'paused', pausedLeft: e.until === null ? null : Math.max(0, e.until - now) }, detail: e.until === null ? 'Paused (lifetime)' : `Paused with ${Math.ceil(Math.max(0, e.until - now) / DAY)} days left` };
    case 'unpause':
      return { next: { ...e, plan: 'premium', status: 'active', until: e.kind === 'lifetime' && e.pausedLeft === null ? null : now + (e.pausedLeft ?? 0), pausedLeft: null }, detail: 'Unpaused' };
  }
}

/** Change someone's access, with the audit entry in the same batch. */
export async function changeAccess(uid: string, name: string, current: Entitlement, a: AccessAction, note: string): Promise<Entitlement> {
  const { fs, db } = await fb();
  const now = Date.now();
  const { next, detail } = applyAccess(current, a, now);
  const b = fs.writeBatch(db);
  b.set(fs.doc(db, 'entitlements', uid), entDoc(next, now));
  b.set(fs.doc(db, 'adminLog', `${a.kind}-${uid.slice(0, 40)}-${now}`), {
    action: a.kind,
    uid,
    name: name.slice(0, 80),
    detail: `${detail}${note.trim() ? ` · ${note.trim()}` : ''}`.slice(0, 300),
    by: ADMIN_EMAIL,
    at: fs.serverTimestamp(),
  });
  await b.commit();
  return normaliseEntitlement(entDoc(next, now));
}
