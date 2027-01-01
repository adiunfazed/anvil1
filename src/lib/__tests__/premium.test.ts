import { describe, expect, it } from 'vitest';
import { accessOf, checkUtr, extendFrom, FREE, gateOf, isPremium, normaliseEntitlement, PLANS, upiLinkFor, pickedPlan, pickPlan, type Entitlement } from '../plans';
import { afterApproval, applyAccess } from '../../store/billing';

const NOW = 1_800_000_000_000;
const DAY = 86400000;
const ent = (p: Partial<Entitlement>): Entitlement => ({ ...FREE, ...p });

describe('plans and prices', () => {
  it('match what the rules allow', () => {
    expect([PLANS.monthly.price, PLANS.monthly.days]).toEqual([499, 30]);
    expect([PLANS.quarterly.price, PLANS.quarterly.days]).toEqual([1299, 90]);
    expect([PLANS.lifetime.price, PLANS.lifetime.days]).toEqual([4999, 0]);
    expect(PLANS.quarterly.badge).toBe('MOST POPULAR');
    expect(PLANS.quarterly.note).toBe('₹433 a month · save ₹198');
  });
  it('the UPI link carries our ID, name and the exact amount', () => {
    const u = new URL(upiLinkFor('quarterly').replace('upi://', 'https://x/'));
    expect(u.searchParams.get('pa')).toBe('7986568659@ptyes');
    expect(u.searchParams.get('pn')).toBe('ADITYA SHARMA');
    expect(u.searchParams.get('am')).toBe('1299.00');
    expect(upiLinkFor('lifetime')).toContain('am=4999.00');
    expect(upiLinkFor('monthly')).toContain('pa=7986568659@ptyes');
    expect(u.searchParams.get('cu')).toBe('INR');
    expect(upiLinkFor('monthly')).not.toContain('+');
  });
});

describe('checkUtr', () => {
  it('takes 12 digits, with spaces or dashes', () => {
    expect(checkUtr('4123 4567 8901')).toEqual({ ok: true, utr: '412345678901' });
    expect(checkUtr('412-345-678-901')).toEqual({ ok: true, utr: '412345678901' });
  });
  it('explains what is wrong', () => {
    expect(checkUtr('').ok).toBe(false);
    expect(checkUtr('41234567890a').ok).toBe(false);
    expect(checkUtr('41234567').ok).toBe(false);
  });
  it('refuses all-same digits and obvious sequences', () => {
    for (const bad of ['000000000000', '777777777777', '123456789012', '012345678901', '987654321098', '345678901234']) expect(checkUtr(bad).ok).toBe(false);
  });
});

describe('accessOf: the same test as the rules and the Spotr worker', () => {
  it('free, trial, paid, lifetime, ended, paused', () => {
    expect(accessOf(FREE, NOW).kind).toBe('free');
    expect(accessOf(ent({ plan: 'premium', kind: 'trial', until: NOW + 7 * DAY }), NOW)).toMatchObject({ kind: 'trial', active: true, daysLeft: 7 });
    expect(accessOf(ent({ plan: 'premium', kind: 'quarterly', until: NOW + 1.5 * DAY }), NOW)).toMatchObject({ kind: 'paid', active: true, daysLeft: 2, label: '3 months' });
    expect(accessOf(ent({ plan: 'premium', kind: 'lifetime', until: null }), NOW)).toMatchObject({ kind: 'lifetime', active: true, daysLeft: null, label: 'Lifetime Access' });
    expect(accessOf(ent({ plan: 'premium', kind: 'monthly', until: NOW - 1 }), NOW)).toMatchObject({ kind: 'ended', active: false });
    expect(accessOf(ent({ plan: 'free', kind: 'lifetime', until: null, status: 'expired' }), NOW)).toMatchObject({ kind: 'ended', active: false });
    expect(accessOf(ent({ plan: 'free', status: 'paused', pausedLeft: 10 * DAY }), NOW)).toMatchObject({ kind: 'paused', active: false, daysLeft: 10 });
  });
  it('agrees with isPremium everywhere', () => {
    const cases = [FREE, ent({ plan: 'premium', until: NOW + 1 }), ent({ plan: 'premium', until: null }), ent({ plan: 'premium', until: NOW - 1 }), ent({ plan: 'premium', until: null, status: 'expired' }), ent({ plan: 'premium', until: NOW + DAY, status: 'paused' })];
    for (const c of cases) expect(accessOf(c, NOW).active).toBe(isPremium(c, NOW));
  });
  it('reads documents written by older admin panels', () => {
    const e = normaliseEntitlement({ plan: 'premium', until: NOW + DAY, suspended: false, updatedAt: 1 });
    expect(e).toMatchObject({ kind: 'custom', status: 'active' });
    expect(isPremium(e, NOW)).toBe(true);
  });
});

describe('adding days', () => {
  it('adds paid days to the time left, or starts from now', () => {
    expect(extendFrom(NOW + 3 * DAY, 30, NOW)).toBe(NOW + 33 * DAY);
    expect(extendFrom(NOW - DAY, 30, NOW)).toBe(NOW + 30 * DAY);
    expect(extendFrom(null, 90, NOW)).toBe(NOW + 90 * DAY);
  });
  it('approval keeps the trial days and gives the plan kind the rules check', () => {
    const trial = ent({ plan: 'premium', kind: 'trial', until: NOW + 4 * DAY, startedAt: NOW - 3 * DAY });
    expect(afterApproval(trial, 'monthly', NOW)).toMatchObject({ plan: 'premium', status: 'active', kind: 'monthly', until: NOW + 34 * DAY, startedAt: NOW - 3 * DAY });
    expect(afterApproval(FREE, 'quarterly', NOW)).toMatchObject({ kind: 'quarterly', until: NOW + 90 * DAY, startedAt: NOW });
    expect(afterApproval(trial, 'lifetime', NOW)).toMatchObject({ kind: 'lifetime', until: null });
    // a paused plan's remaining time isn't lost
    expect(afterApproval(ent({ plan: 'free', status: 'paused', pausedLeft: 5 * DAY, until: NOW + 99 * DAY }), 'monthly', NOW).until).toBe(NOW + 35 * DAY);
  });
});

describe('host access actions', () => {
  const paid = ent({ plan: 'premium', kind: 'monthly', until: NOW + 10 * DAY, startedAt: NOW - 20 * DAY });
  const life = ent({ plan: 'premium', kind: 'lifetime', until: null, startedAt: NOW - DAY });
  it('grant, extend and set a date', () => {
    expect(applyAccess(FREE, { kind: 'grant', days: 30 }, NOW).next).toMatchObject({ plan: 'premium', until: NOW + 30 * DAY });
    expect(applyAccess(paid, { kind: 'grant', days: 365 }, NOW).next.until).toBe(NOW + 375 * DAY);
    expect(applyAccess(FREE, { kind: 'grant', days: null }, NOW).next).toMatchObject({ kind: 'lifetime', until: null });
    expect(applyAccess(paid, { kind: 'extend', days: 7 }, NOW).next.until).toBe(NOW + 17 * DAY);
    expect(applyAccess(paid, { kind: 'set-date', until: NOW + 100 * DAY }, NOW).next.until).toBe(NOW + 100 * DAY);
  });
  it('revoke works on lifetime too, and reactivate brings it back', () => {
    const off = applyAccess(life, { kind: 'revoke' }, NOW).next;
    expect(isPremium(off, NOW)).toBe(false);
    expect(off.plan).toBe('free'); // older apps see Free too
    const on = applyAccess(off, { kind: 'reactivate' }, NOW).next;
    expect(isPremium(on, NOW)).toBe(true);
    expect(on.until).toBe(null);
  });
  it('pause keeps the days left and unpause gives them back', () => {
    const p = applyAccess(paid, { kind: 'pause' }, NOW).next;
    expect(isPremium(p, NOW)).toBe(false);
    expect(p.pausedLeft).toBe(10 * DAY);
    const u = applyAccess(p, { kind: 'unpause' }, NOW + 5 * DAY).next;
    expect(u.until).toBe(NOW + 15 * DAY);
    expect(isPremium(u, NOW + 5 * DAY)).toBe(true);
    const lp = applyAccess(life, { kind: 'pause' }, NOW).next;
    expect(applyAccess(lp, { kind: 'unpause' }, NOW).next.until).toBe(null);
  });
});

describe('the plan picked before signing in', () => {
  it('is remembered and cleared', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
    pickPlan('quarterly');
    expect(pickedPlan()).toBe('quarterly');
    pickPlan(null);
    expect(pickedPlan()).toBe(null);
    store.set('anvil:plan', 'forever');
    expect(pickedPlan()).toBe(null);
  });
});

import { pitchOf } from '../plans';
describe('how plans are presented', () => {
  it('day rates, savings and badges come from the real prices', () => {
    expect(pitchOf('monthly')).toMatchObject({ perDay: 17, was: null, badge: null });
    expect(pitchOf('quarterly')).toMatchObject({ perDay: 14, was: 1497, savePct: 13, badge: 'MOST POPULAR' });
    expect(pitchOf('quarterly').line).toBe('₹433 a month, billed once.');
    expect(pitchOf('lifetime')).toMatchObject({ perDay: null, badge: 'BEST VALUE' });
    expect(pitchOf('lifetime').line).toContain('10 months');
  });
});

describe('gateOf: no free tier', () => {
  it('paid plans get everything, the trial gets the basics, everything else is locked', () => {
    expect(gateOf(ent({ plan: 'premium', kind: 'quarterly', until: NOW + DAY }), NOW)).toBe('full');
    expect(gateOf(ent({ plan: 'premium', kind: 'lifetime', until: null }), NOW)).toBe('full');
    expect(gateOf(ent({ plan: 'premium', kind: 'custom', until: NOW + DAY }), NOW)).toBe('full');
    expect(gateOf(ent({ plan: 'premium', kind: 'trial', until: NOW + DAY }), NOW)).toBe('trial');
    expect(gateOf(FREE, NOW)).toBe('locked');
    expect(gateOf(ent({ plan: 'premium', kind: 'trial', until: NOW - 1 }), NOW)).toBe('locked');
    expect(gateOf(ent({ plan: 'free', kind: 'lifetime', until: null, status: 'expired' }), NOW)).toBe('locked');
    expect(gateOf(ent({ plan: 'free', status: 'paused', pausedLeft: DAY }), NOW)).toBe('locked');
  });
});
