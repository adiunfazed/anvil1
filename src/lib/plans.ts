/**
 * Rupya plans, prices and subscription state.
 *
 * The prices here are for showing. They are also written into firestore.rules, which refuses a
 * payment whose amount or length doesn't match its plan, so changing a price means changing it in
 * both places (and in the rules tests).
 */
import type { Shop } from '../data/types';

export type PaidPlan = 'monthly' | 'quarterly' | 'lifetime';
export const PAID_PLANS: PaidPlan[] = ['monthly', 'quarterly', 'lifetime'];
export const isPaidPlan = (v: unknown): v is PaidPlan => typeof v === 'string' && (PAID_PLANS as string[]).includes(v);

export interface PlanInfo {
  id: PaidPlan;
  name: string;
  price: number;
  /** days of access; 0 = lifetime */
  days: number;
  period: string;
  note: string;
  badge?: string;
}

export const PLANS: Record<PaidPlan, PlanInfo> = {
  monthly: { id: 'monthly', name: 'Monthly', price: 999, days: 30, period: 'per month', note: 'Billed for 30 days. Renew any time.' },
  quarterly: { id: 'quarterly', name: 'Quarterly', price: 2499, days: 90, period: 'for 3 months', note: '₹833 a month · you save ₹498', badge: 'MOST POPULAR' },
  lifetime: { id: 'lifetime', name: 'Lifetime', price: 6999, days: 0, period: 'one time', note: 'Pay once. Use Rupya for as long as it runs.' },
};

export const TRIAL_DAYS = 7;
/** Show the "ends soon" notice this many days before access ends. */
export const NOTICE_DAYS = 3;

// ---------- manual UPI payment ----------

/** Where payments go. The payment QR is drawn from this UPI ID with the plan's exact amount. */
export const PAY_UPI_ID = '7986568659@ptyes';
export const PAY_UPI_NAME = 'ADITYA SHARMA';

/** How a payment is made. Only manual UPI exists today; Razorpay would be added as another provider
 * whose payments are verified on a server before access is given (never in the browser). */
export type PaymentProvider = 'manual_upi';
export const PAYMENT_PROVIDER: PaymentProvider = 'manual_upi';

/** The UPI payment for a plan: our UPI ID with the amount fixed, so the UPI app doesn't ask for one.
 * Used for both the QR code and the "Pay in a UPI app" button. */
export function upiLinkFor(plan: PaidPlan): string {
  const p = PLANS[plan];
  const enc = (v: string) => encodeURIComponent(v);
  // pa keeps its "@" as is: some UPI apps don't decode %40 in the payee address
  return `upi://pay?pa=${PAY_UPI_ID}&pn=${enc(PAY_UPI_NAME)}&am=${p.price.toFixed(2)}&cu=INR&tn=${enc(`Rupya ${p.name}`)}`;
}

/** UPI reference numbers (UTR) are 12 digits. Returns the digits, or an error to show. */
export function checkUtr(raw: string): { ok: true; utr: string } | { ok: false; error: string } {
  const utr = raw.replace(/[\s-]/g, '');
  if (!utr) return { ok: false, error: 'Type the 12-digit UTR / reference number from your UPI app.' };
  if (!/^\d+$/.test(utr)) return { ok: false, error: 'The UTR has numbers only.' };
  if (utr.length !== 12) return { ok: false, error: `The UTR has 12 digits — this has ${utr.length}.` };
  if (/^(\d)\1{11}$/.test(utr) || utr === '123456789012' || utr === '012345678901') return { ok: false, error: 'That doesn’t look like a real UTR. Check it in your UPI app.' };
  return { ok: true, utr };
}

// ---------- subscription state ----------

export type AccessKind = 'legacy' | 'lifetime' | 'trial' | 'paid' | 'none' | 'ended';

export interface Access {
  kind: AccessKind;
  active: boolean;
  /** whole days left (paid and trial), rounded up; null when it doesn't end */
  daysLeft: number | null;
  endsAt: Date | null;
  /** "Quarterly", "Free trial", "Lifetime" … */
  label: string;
}

const DAY = 86400000;

export function planLabel(plan: Shop['subscriptionPlan']): string {
  switch (plan) {
    case 'monthly':
    case 'quarterly':
    case 'lifetime':
      return PLANS[plan].name;
    case 'trial':
      return 'Free trial';
    case 'custom':
      return 'Custom access';
    case 'none':
      return 'No plan';
    default:
      return 'Early member';
  }
}

/** The same test the database rules use to decide whether the shop can be used. */
export function accessOf(shop: Pick<Shop, 'subscriptionPlan' | 'subscriptionStatus' | 'subscriptionEndsAt'>, now = Date.now()): Access {
  const label = planLabel(shop.subscriptionPlan);
  const endsAt = shop.subscriptionEndsAt;
  if (shop.subscriptionStatus !== 'active') return { kind: shop.subscriptionPlan === 'none' ? 'none' : 'ended', active: false, daysLeft: 0, endsAt, label };
  if (shop.subscriptionPlan === 'legacy') return { kind: 'legacy', active: true, daysLeft: null, endsAt: null, label };
  if (shop.subscriptionPlan === 'lifetime') return { kind: 'lifetime', active: true, daysLeft: null, endsAt: null, label };
  if (shop.subscriptionPlan === 'none') return { kind: 'none', active: false, daysLeft: 0, endsAt, label };
  if (!endsAt || endsAt.getTime() <= now) return { kind: 'ended', active: false, daysLeft: 0, endsAt, label };
  return { kind: shop.subscriptionPlan === 'trial' ? 'trial' : 'paid', active: true, daysLeft: Math.ceil((endsAt.getTime() - now) / DAY), endsAt, label };
}

/** When approving a payment: paid days are added to whatever time is left. */
export function extendFrom(current: Date | null, days: number, now = new Date()): Date {
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + days * DAY);
}

export const formatINR = (n: number) => `₹${n.toLocaleString('en-IN')}`;

// ---------- the plan picked on the pricing page, kept until sign-up ----------

const PICK_KEY = 'rupya:plan';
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
  } catch {
    // private mode: the choice just isn't remembered
  }
}
