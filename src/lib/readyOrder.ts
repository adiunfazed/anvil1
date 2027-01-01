/** Validation for the Ready-order price drawer. Existing payments are immutable here. */
export interface ReadyPriceCheck {
  ok: boolean;
  price: number | null;
  balance: number | null;
  error: string | null;
}

export function checkReadyPrice(raw: string, alreadyPaid: number): ReadyPriceCheck {
  if (!raw.trim()) {
    return { ok: false, price: null, balance: null, error: 'Enter a price or choose “Send without a price”.' };
  }
  const price = Number(raw);
  if (!Number.isFinite(price) || price <= 0 || price > 10_000_000 || Math.round(price * 100) !== price * 100) {
    return { ok: false, price: null, balance: null, error: 'Enter a valid price greater than ₹0, with up to two decimal places.' };
  }
  if (!Number.isFinite(alreadyPaid) || alreadyPaid < 0 || alreadyPaid > price) {
    return { ok: false, price, balance: null, error: 'The existing amount paid is higher than this price. Update the price without changing the recorded payment.' };
  }
  return { ok: true, price, balance: Math.max(0, price - alreadyPaid), error: null };
}
