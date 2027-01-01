/**
 * Payments for an entry: the price, what the customer has paid so far (an
 * advance at drop-off, the rest at pickup), and what's still due. Rupya only
 * records what the owner tells it; it never moves money.
 */

export type PaymentMethod = 'cash' | 'upi';

export interface PaymentFields {
  estimatedCost: number | null;
  amountPaid: number;
  paymentMethod: PaymentMethod | null;
  paidAt: Date | null;
}

export type PaymentState =
  | { kind: 'no-price'; paid: number }
  | { kind: 'due'; price: number; paid: number; balance: number }
  | { kind: 'paid'; price: number; paid: number; method: PaymentMethod | null; paidAt: Date | null };

const money = (n: number) => Math.round(n * 100) / 100;

export function paymentState(e: PaymentFields): PaymentState {
  const paid = money(Math.max(0, e.amountPaid || 0));
  if (e.estimatedCost == null || e.estimatedCost <= 0) return { kind: 'no-price', paid };
  const price = money(e.estimatedCost);
  if (paid >= price) return { kind: 'paid', price, paid, method: e.paymentMethod, paidAt: e.paidAt };
  return { kind: 'due', price, paid, balance: money(price - paid) };
}

/** What's still to pay, or 0. */
export function balanceDue(e: PaymentFields): number {
  const s = paymentState(e);
  return s.kind === 'due' ? s.balance : 0;
}

export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'Cash', upi: 'UPI' };

// ---------- UPI ----------

/** A UPI ID looks like name@bank: letters, digits, dot, dash or underscore before the @. */
const UPI_RE = /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,35}$/; // same rule as firestore.rules

export function normalizeUpiId(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const v = raw.trim().replace(/\s+/g, '');
  if (!v) return { ok: true, value: null };
  if (!UPI_RE.test(v)) return { ok: false, error: 'Enter a UPI ID like yourshop@okaxis.' };
  return { ok: true, value: v.toLowerCase() };
}

export interface PayRequest {
  upiId: string;
  payee: string; // shop name
  amount: number; // rupees
  entryId: string | null; // shown on the pay page and as the UPI payment note
}

const ENTRY_RE = /^[A-Z0-9]{4,12}$/;

/** The note the customer's UPI app shows with the payment, e.g. "Entry K7Q2M9XA". */
export function payNote(r: PayRequest): string {
  return r.entryId ? `Entry ${r.entryId}` : '';
}

/** The standard UPI deep link that GPay, PhonePe, Paytm and BHIM all open (and the QR code holds). */
export function upiDeepLink(r: PayRequest): string {
  const q = new URLSearchParams({ pa: r.upiId, pn: r.payee, am: r.amount.toFixed(2), cu: 'INR' });
  if (r.entryId) q.set('tn', payNote(r));
  return `upi://pay?${q.toString()}`;
}

/**
 * A normal web link to the pay page. WhatsApp only makes http(s) links
 * tappable, so the message carries this; the page opens the UPI app or shows
 * the QR code. `/pay/` is its own small page (no sign-in code, its own link
 * preview), and the app also answers `/pay` in case the host rewrites it.
 */
export function payPageUrl(origin: string, r: PayRequest): string {
  const q = new URLSearchParams({ pa: r.upiId, pn: r.payee, am: String(r.amount) });
  if (r.entryId) q.set('e', r.entryId);
  return `${origin.replace(/\/$/, '')}/pay/?${q.toString()}`;
}

/** Reads and checks the pay page's address. Anything odd is rejected, never shown. */
export function parsePayRequest(search: string): PayRequest | null {
  const q = new URLSearchParams(search);
  const upi = normalizeUpiId(q.get('pa') ?? '');
  const payee = (q.get('pn') ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const amount = Number(q.get('am'));
  // "e" is the entry number; links from v1.5.0 carried it as "tn=Entry K7Q2M9XA".
  const e = (q.get('e') ?? /^Entry ([A-Z0-9]+)$/.exec((q.get('tn') ?? '').trim())?.[1] ?? '').trim().toUpperCase();
  if (!upi.ok || !upi.value || !payee) return null;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return null;
  return { upiId: upi.value, payee, amount: money(amount), entryId: ENTRY_RE.test(e) ? e : null };
}
