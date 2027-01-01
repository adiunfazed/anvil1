import { describe, expect, it } from 'vitest';
import { PLANS, accessOf, checkUtr, extendFrom, upiLinkFor } from './plans';

const DAY = 86400000;
const now = Date.UTC(2027, 0, 1, 12);
const shop = (o: Partial<Parameters<typeof accessOf>[0]>) => ({ subscriptionPlan: 'trial' as const, subscriptionStatus: 'active' as const, subscriptionEndsAt: null, ...o });

describe('plans', () => {
  it('has the agreed prices and lengths (the rules check the same numbers)', () => {
    expect([PLANS.monthly.price, PLANS.monthly.days]).toEqual([999, 30]);
    expect([PLANS.quarterly.price, PLANS.quarterly.days]).toEqual([2499, 90]);
    expect([PLANS.lifetime.price, PLANS.lifetime.days]).toEqual([6999, 0]);
    expect(PLANS.monthly.price * 3 - PLANS.quarterly.price).toBe(498);
  });

  it('UPI link (and QR) goes to the Rupya UPI ID with the plan amount fixed', () => {
    expect(upiLinkFor('quarterly')).toBe('upi://pay?pa=7986568659@ptyes&pn=ADITYA%20SHARMA&am=2499.00&cu=INR&tn=Rupya%20Quarterly');
    for (const id of ['monthly', 'quarterly', 'lifetime'] as const) {
      const u = new URL(upiLinkFor(id).replace('upi://', 'https://x/'));
      expect(u.searchParams.get('pa')).toBe('7986568659@ptyes');
      expect(Number(u.searchParams.get('am'))).toBe(PLANS[id].price);
      expect(u.searchParams.get('cu')).toBe('INR');
    }
  });

  it('checks UTR numbers', () => {
    expect(checkUtr('4123 4567 8901')).toEqual({ ok: true, utr: '412345678901' });
    expect(checkUtr('').ok).toBe(false);
    expect(checkUtr('12345').ok).toBe(false);
    expect(checkUtr('41234567890a').ok).toBe(false);
    expect(checkUtr('1111111111111').ok).toBe(false);
    expect(checkUtr('000000000000').ok).toBe(false);
    expect(checkUtr('123456789012').ok).toBe(false);
  });

  it('works out access the same way the rules do', () => {
    expect(accessOf(shop({ subscriptionEndsAt: new Date(now + 2.5 * DAY) }), now)).toMatchObject({ kind: 'trial', active: true, daysLeft: 3 });
    expect(accessOf(shop({ subscriptionEndsAt: new Date(now - 1) }), now)).toMatchObject({ kind: 'ended', active: false });
    expect(accessOf(shop({ subscriptionPlan: 'quarterly', subscriptionEndsAt: new Date(now + 40 * DAY) }), now)).toMatchObject({ kind: 'paid', daysLeft: 40 });
    expect(accessOf(shop({ subscriptionPlan: 'lifetime' }), now)).toMatchObject({ kind: 'lifetime', active: true, daysLeft: null });
    expect(accessOf(shop({ subscriptionPlan: 'lifetime', subscriptionStatus: 'expired' }), now)).toMatchObject({ active: false });
    expect(accessOf(shop({ subscriptionPlan: 'legacy' }), now).active).toBe(true);
    expect(accessOf(shop({ subscriptionPlan: 'none', subscriptionStatus: 'expired' }), now)).toMatchObject({ kind: 'none', active: false });
    expect(accessOf(shop({ subscriptionPlan: 'custom', subscriptionEndsAt: new Date(now + DAY) }), now).active).toBe(true);
  });

  it('adds paid days to the time left, or starts from today', () => {
    const today = new Date(now);
    expect(extendFrom(new Date(now + 10 * DAY), 30, today).getTime()).toBe(now + 40 * DAY);
    expect(extendFrom(new Date(now - 10 * DAY), 30, today).getTime()).toBe(now + 30 * DAY);
    expect(extendFrom(null, 90, today).getTime()).toBe(now + 90 * DAY);
  });
});
