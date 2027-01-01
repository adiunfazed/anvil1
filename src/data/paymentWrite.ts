/**
 * Which payment fields to write when an entry is saved. Pure, so it's tested.
 *
 * Only fields that change are written, and a field at its default (nothing
 * paid, no method, no date) is left out. So saving an entry that involves no
 * money writes the same fields as before payments existed, and older entries
 * keep reading the way they did.
 */
import type { EntryInput } from './types';

type Doc = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Paid so far, as stored. Entries saved before payments were tracked have no
 * amountPaid: if they were already given back, the money was collected then,
 * so they count as paid (not as owed).
 */
export function paidSoFar(d: Doc): number {
  if ('amountPaid' in d) {
    const v = num(d.amountPaid);
    return v != null && v > 0 ? v : 0;
  }
  return d.status === 'delivered' ? (num(d.estimatedCost) ?? 0) : 0;
}

/** `clean` is the checked form input; `before` the stored entry (null when new); `stamp` the server time. */
export function paymentPatch<T extends Pick<EntryInput, 'amountPaid' | 'estimatedCost'>>(clean: T, before: Doc | null, stamp: unknown): Omit<T, 'amountPaid'> & Doc {
  const { amountPaid, ...rest } = clean;
  const now: Doc = {};
  // What the entry would read as without writing amountPaid.
  if (paidSoFar({ ...before, ...rest }) !== amountPaid) now.amountPaid = amountPaid;
  const tracked = 'amountPaid' in now || (!!before && 'amountPaid' in before);
  const settled = clean.estimatedCost != null && clean.estimatedCost > 0 && amountPaid >= clean.estimatedCost;
  const hadDate = before?.paidAt != null;
  if (settled && tracked && !hadDate) now.paidAt = stamp;
  if (!settled) {
    // Editing the price or the amount paid opened it up again.
    if (hadDate) now.paidAt = null;
    if (before?.paymentMethod != null) now.paymentMethod = null;
  }
  return { ...rest, ...now };
}
