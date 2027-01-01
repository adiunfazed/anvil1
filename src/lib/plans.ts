/** Plans, account summaries and admin statistics. Pure functions, unit-tested. */

const DAY = 86400000;

// ---------- entitlement (this user's plan) ----------
// entitlements/{uid}, written by the admin (and by the user's app only to start the one trial).
// plan/until/suspended are what older apps read, so they keep their meaning: a revoke or a pause
// also sets plan to 'free'. firestore.rules and the Spotr worker use the same Premium test.

export type PlanKind = 'trial' | 'monthly' | 'quarterly' | 'lifetime' | 'custom';
export type PlanStatus = 'active' | 'expired' | 'paused';

export interface Entitlement {
  plan: 'free' | 'premium';
  /** Premium end time; null = no end (lifetime). Ignored on the free plan. */
  until: number | null;
  suspended: boolean;
  updatedAt: number;
  /** what the Premium is (older documents don't say: 'custom') */
  kind: PlanKind;
  status: PlanStatus;
  startedAt: number | null;
  /** while paused: the Premium time that was left, given back on unpause */
  pausedLeft: number | null;
}
export const FREE: Entitlement = { plan: 'free', until: null, suspended: false, updatedAt: 0, kind: 'custom', status: 'active', startedAt: null, pausedLeft: null };

const KINDS: PlanKind[] = ['trial', 'monthly', 'quarterly', 'lifetime', 'custom'];
const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function normaliseEntitlement(raw: any): Entitlement {
  if (!raw || typeof raw !== 'object') return FREE;
  return {
    plan: raw.plan === 'premium' ? 'premium' : 'free',
    until: finite(raw.until),
    suspended: raw.suspended === true,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
    kind: KINDS.includes(raw.kind) ? raw.kind : 'custom',
    status: raw.status === 'expired' || raw.status === 'paused' ? raw.status : 'active',
    startedAt: finite(raw.startedAt),
    pausedLeft: finite(raw.pausedLeft),
  };
}

export function isPremium(e: Entitlement, now = Date.now()): boolean {
  return e.plan === 'premium' && e.status === 'active' && (e.until === null || e.until > now);
}

/** "Premium until 12 Nov 2026", "Premium for life", "No plan", "Premium ended 3 Oct 2026". */
export function planText(e: Entitlement, now = Date.now()): string {
  if (e.status === 'paused') return 'Premium paused';
  if (e.status === 'expired') return 'Premium ended';
  if (e.plan !== 'premium') return 'No plan';
  if (e.until === null) return 'Premium for life';
  const word = e.kind === 'trial' ? 'Free trial' : 'Premium';
  return e.until > now ? `${word} until ${fmtDate(e.until)}` : `${word} ended ${fmtDate(e.until)}`;
}

export function fmtDate(t: number): string {
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- plans and prices ----------
// The prices are also written into firestore.rules (planPriceOk), which refuses a payment whose
// amount or length doesn't match its plan: change a price in both places, and in the rules tests.

export type PaidPlan = 'monthly' | 'quarterly' | 'lifetime';
export const PAID_PLANS: PaidPlan[] = ['monthly', 'quarterly', 'lifetime'];
export const isPaidPlan = (v: unknown): v is PaidPlan => typeof v === 'string' && (PAID_PLANS as string[]).includes(v);

export interface PlanInfo {
  id: PaidPlan;
  name: string;
  price: number;
  /** days of Premium; 0 = lifetime */
  days: number;
  period: string;
  note: string;
  badge?: string;
}

export const PLANS: Record<PaidPlan, PlanInfo> = {
  monthly: { id: 'monthly', name: 'Monthly', price: 499, days: 30, period: 'per month', note: '30 days of Premium. Renew any time.' },
  quarterly: { id: 'quarterly', name: '3 months', price: 1299, days: 90, period: 'for 3 months', note: '₹433 a month · save ₹198', badge: 'MOST POPULAR' },
  lifetime: { id: 'lifetime', name: 'Lifetime', price: 4999, days: 0, period: 'one time', note: 'Pay once. Premium for as long as ANVIL runs.' },
};

/** How each plan is presented: a day rate, what it's worth against Monthly, a badge. Pure maths. */
export interface PlanPitch {
  /** whole rupees a day, rounded (null for lifetime) */
  perDay: number | null;
  /** the same days at the Monthly price (shown struck through), or null */
  was: number | null;
  /** percent saved against Monthly, or null */
  savePct: number | null;
  badge: string | null;
  line: string;
}
export function pitchOf(id: PaidPlan): PlanPitch {
  const p = PLANS[id];
  const m = PLANS.monthly;
  if (id === 'lifetime') return { perDay: null, was: null, savePct: null, badge: 'BEST VALUE', line: `Pay once. Costs the same as ${Math.round(p.price / m.price)} months of Monthly.` };
  const perDay = Math.round(p.price / p.days);
  if (id === 'monthly') return { perDay, was: null, savePct: null, badge: null, line: 'Try Premium month by month.' };
  const was = Math.round((m.price * p.days) / m.days);
  return { perDay, was, savePct: Math.round(((was - p.price) / was) * 100), badge: 'MOST POPULAR', line: `${formatINR(Math.round(p.price / (p.days / 30)))} a month, billed once.` };
}

export const TRIAL_DAYS = 7;
/** Show the "ends soon" notice this many days before Premium ends. */
export const NOTICE_DAYS = 3;
/** What the free trial covers, and where Premium starts. */
export const FREE_TEMPLATES = 5;
export const FREE_HISTORY_DAYS = 90;
export const CHAT_PER_DAY = 30;

/** Where payments go. The payment QR is drawn from upiLinkFor(plan), so it carries the plan's amount. */
export const PAY_UPI_ID = '7986568659@ptyes';
export const PAY_UPI_NAME = 'ADITYA SHARMA';
/** Where people write about payments, refunds and their account (also in the Terms). */
export const SUPPORT_EMAIL = 'unfazed.adibiz@gmail.com';

/** How a payment is made. Only manual UPI today; Razorpay would be another provider whose payments
 * are verified on a server before Premium is given (never in the browser). */
export type PaymentProvider = 'manual_upi';
export const PAYMENT_PROVIDER: PaymentProvider = 'manual_upi';

/**
 * The UPI payment link for a plan: our UPI ID and name, the exact amount (two decimals, as the UPI
 * spec writes it) and a note. Used for the "Pay in a UPI app" button and drawn as the payment QR,
 * so scanning it opens the UPI app with the plan's amount already filled in.
 */
export function upiLinkFor(plan: PaidPlan): string {
  const p = PLANS[plan];
  const params = new URLSearchParams({ pa: PAY_UPI_ID, pn: PAY_UPI_NAME, am: p.price.toFixed(2), cu: 'INR', tn: `ANVIL ${p.name}` });
  return `upi://pay?${params.toString().replace(/\+/g, '%20').replace(/%40/g, '@')}`;
}

/** UPI reference numbers (UTR) are 12 digits. Returns the digits, or an error to show. */
export function checkUtr(raw: string): { ok: true; utr: string } | { ok: false; error: string } {
  const utr = raw.replace(/[\s-]/g, '');
  if (!utr) return { ok: false, error: 'Type the 12-digit UTR (reference number) from your UPI app.' };
  if (!/^\d+$/.test(utr)) return { ok: false, error: 'The UTR has numbers only.' };
  if (utr.length !== 12) return { ok: false, error: `The UTR has 12 digits. This has ${utr.length}.` };
  const up = '01234567890123456789';
  const down = '98765432109876543210';
  if (/^(\d)\1{11}$/.test(utr) || up.includes(utr) || down.includes(utr)) return { ok: false, error: 'That doesn’t look like a real UTR. Check it in your UPI app.' };
  return { ok: true, utr };
}

export const formatINR = (n: number) => `₹${n.toLocaleString('en-IN')}`;

// ---------- Premium state, as the user sees it ----------

export type AccessKind = 'free' | 'trial' | 'paid' | 'lifetime' | 'ended' | 'paused';

export interface Access {
  kind: AccessKind;
  active: boolean;
  /** whole days left, rounded up; null when it doesn't end */
  daysLeft: number | null;
  endsAt: number | null;
  /** "3 months", "Free trial", "Lifetime Access", "Free" … */
  label: string;
}

const KIND_LABEL: Record<PlanKind, string> = { trial: 'Free trial', monthly: 'Monthly', quarterly: '3 months', lifetime: 'Lifetime Access', custom: 'Premium' };

/** The same test as isPremium (and the rules), with what the You tab and notices need. */
export function accessOf(e: Entitlement, now = Date.now()): Access {
  const label = e.until === null && e.kind !== 'trial' ? 'Lifetime Access' : KIND_LABEL[e.kind];
  if (e.status === 'paused') return { kind: 'paused', active: false, daysLeft: e.pausedLeft === null ? null : Math.ceil(e.pausedLeft / DAY), endsAt: null, label };
  if (e.status === 'expired') return { kind: 'ended', active: false, daysLeft: 0, endsAt: e.until, label };
  if (e.plan !== 'premium') return { kind: 'free', active: false, daysLeft: 0, endsAt: null, label: 'No plan' };
  if (e.until === null) return { kind: 'lifetime', active: true, daysLeft: null, endsAt: null, label: 'Lifetime Access' };
  if (e.until <= now) return { kind: 'ended', active: false, daysLeft: 0, endsAt: e.until, label };
  return { kind: e.kind === 'trial' ? 'trial' : 'paid', active: true, daysLeft: Math.ceil((e.until - now) / DAY), endsAt: e.until, label };
}

/**
 * What this entitlement lets the user do. There's no free tier:
 * - 'full': a paid plan (or one the admin gave): everything.
 * - 'trial': the 7-day trial: logging, programs, records and backup, no Premium extras.
 * - 'locked': no trial or plan running: the app waits for a plan (their data stays saved).
 */
export type Gate = 'full' | 'trial' | 'locked';
export function gateOf(e: Entitlement, now = Date.now()): Gate {
  const a = accessOf(e, now);
  if (!a.active) return 'locked';
  return a.kind === 'trial' ? 'trial' : 'full';
}

/** Paid days are added to whatever Premium time is left (so renewing early loses nothing). */
export function extendFrom(until: number | null, days: number, now = Date.now()): number {
  const base = until !== null && until > now ? until : now;
  return base + days * DAY;
}

// ---------- the plan picked on the pricing page, kept through sign-in ----------

const PICK_KEY = 'anvil:plan';
export type PlanPick = PaidPlan | 'trial';
export function pickedPlan(): PlanPick | null {
  try {
    const v = localStorage.getItem(PICK_KEY);
    return v === 'trial' || isPaidPlan(v) ? v : null;
  } catch {
    return null;
  }
}
export function pickPlan(v: PlanPick | null) {
  try {
    if (v) localStorage.setItem(PICK_KEY, v);
    else localStorage.removeItem(PICK_KEY);
  } catch {}
}

export interface LocalStats {
  sessions: number;
  sessionsWeek: number;
  firstSessionAt: number | null;
  lastSessionAt: number | null;
}

/** Counts from finished sessions on this device. Pure, so it is unit-tested. */
export function statsFrom(workouts: { endedAt?: number | null; startedAt: number; deleted?: boolean }[], now = Date.now()): LocalStats {
  const done = workouts.filter((w) => !w.deleted && typeof w.endedAt === 'number');
  let first: number | null = null;
  let last: number | null = null;
  let week = 0;
  for (const w of done) {
    const end = w.endedAt as number;
    if (first === null || w.startedAt < first) first = w.startedAt;
    if (last === null || end > last) last = end;
    if (end > now - 7 * DAY) week++;
  }
  return { sessions: done.length, sessionsWeek: Math.min(week, 100), firstSessionAt: first, lastSessionAt: last };
}

export function platformOf(ua: string): 'ios' | 'android' | 'desktop' | 'other' {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'desktop';
  return 'other';
}


export interface AccountRow extends LocalStats {
  uid: string;
  email: string | null;
  name: string;
  createdAt: number;
  lastSeenAt: number;
  platform: string;
  installed: boolean;
  version: string;
  ent: Entitlement;
  note: string;
}


export function accountsCsv(rows: AccountRow[]): string {
  const iso = (t: number | null) => (t ? new Date(t).toISOString() : '');
  const head = ['uid', 'email', 'name', 'joined', 'last_opened', 'sessions', 'sessions_last_7_days', 'first_session', 'last_session', 'platform', 'installed', 'version', 'plan', 'premium_until', 'suspended', 'note'];
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    // names and notes come from users: a cell starting with = + - @ (or tab/CR) would run as a
    // spreadsheet formula when the admin opens the file, so make it plain text with a leading '
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out = [head];
  for (const r of rows)
    out.push([
      r.uid, r.email ?? '', r.name, iso(r.createdAt), iso(r.lastSeenAt), String(r.sessions), String(r.sessionsWeek), iso(r.firstSessionAt), iso(r.lastSessionAt),
      r.platform, r.installed ? 'yes' : 'no', r.version, isPremium(r.ent) ? 'premium' : 'free', r.ent.plan === 'premium' ? (r.ent.until === null ? 'lifetime' : iso(r.ent.until)) : '', r.ent.suspended ? 'yes' : 'no', r.note,
    ].map(String));
  return out.map((r) => r.map(cell).join(',')).join('\n');
}

export interface AdminStats {
  users: number;
  newWeek: number;
  openedWeek: number;
  trainedWeek: number;
  premium: number;
  suspended: number;
  sessions: number;
  /** average sessions in the last 7 days among users who trained in that window; null if none */
  perTrained: number | null;
  /** sign-ups per week, oldest first; `start` = the week's Monday 00:00 local */
  weeks: { start: number; count: number }[];
}

export function adminStats(rows: AccountRow[], now = Date.now(), nWeeks = 8): AdminStats {
  const wk = now - 7 * DAY;
  const trained = rows.filter((r) => r.lastSessionAt !== null && r.lastSessionAt > wk);
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // this Monday
  const weeks: { start: number; count: number }[] = [];
  for (let i = nWeeks - 1; i >= 0; i--) {
    const s = new Date(d);
    s.setDate(d.getDate() - 7 * i);
    weeks.push({ start: s.getTime(), count: 0 });
  }
  for (const r of rows) {
    for (let i = weeks.length - 1; i >= 0; i--) {
      if (r.createdAt >= weeks[i].start) {
        weeks[i].count++;
        break;
      }
    }
  }
  return {
    users: rows.length,
    newWeek: rows.filter((r) => r.createdAt > wk).length,
    openedWeek: rows.filter((r) => r.lastSeenAt > wk).length,
    trainedWeek: trained.length,
    premium: rows.filter((r) => isPremium(r.ent, now)).length,
    suspended: rows.filter((r) => r.ent.suspended).length,
    sessions: rows.reduce((a, r) => a + r.sessions, 0),
    perTrained: trained.length ? Math.round((trained.reduce((a, r) => a + r.sessionsWeek, 0) / trained.length) * 10) / 10 : null,
    weeks,
  };
}
