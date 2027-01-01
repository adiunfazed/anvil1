/**
 * DEMO MODE ONLY — an in-memory sandbox for previewing the interface without a
 * Firebase project. Data lives in memory and is lost on reload. It is only
 * reachable in dev builds with VITE_DEMO_MODE=true, and the UI shows a
 * persistent "Demo mode" banner. Never used in production.
 */
import type { Account, Backend } from './backend';
import { generateEntryId } from '../lib/ids';
import type { TrackRecord } from '../lib/track';
import { customerIdFor } from '../lib/customers';
import { AppError, type Activity, type AdminAction, type AdminLogEntry, type Customer, type Entry, type EntryStatus, type HostUser, type PaymentRecord, type Session, type Shop, type UserProfile } from './types';
import { PLANS, TRIAL_DAYS, extendFrom, planLabel } from '../lib/plans';

// In demo mode the Host screen can be previewed with localStorage 'rupya-demo-host' = '1'.
const demoIsHost = () => {
  try {
    return localStorage.getItem('rupya-demo-host') === '1';
  } catch {
    return false;
  }
};
const googleSession = (): Session => ({
  uid: 'demo-owner',
  email: 'demo@example.com',
  phone: null,
  displayName: 'Demo Owner',
  provider: 'google',
  isAdmin: demoIsHost(),
});

type Listener = () => void;

// Demo: pretend this account already used its free trial (to preview the pay-first path).
const demoTrialUsed = () => {
  try {
    return localStorage.getItem('rupya-demo-trial-used') === '1';
  } catch {
    return false;
  }
};

export function createDemoBackend(): Backend {
  let session: Session | null = null;
  let user: UserProfile | null = null;
  let shop: Shop | null = null;
  const entries = new Map<string, Entry>();
  const activity = new Map<string, Activity[]>();
  const listeners = new Set<Listener>();
  const sessionListeners = new Set<(s: Session | null) => void>();
  let seq = 0;
  const usage = { minutes: 0, sessions: 0, entries: 0, whatsapp: 0 };
  const suspendedIds = new Set<string>(['demo-5']);
  // Billing (demo): payments, the host's log and the other sample shops' access, all in memory.
  const payments = new Map<string, PaymentRecord>();
  const paymentListeners = new Set<() => void>();
  const log: AdminLogEntry[] = [];
  const hostUsers = new Map<string, HostUser>();
  const notifyPayments = () => queueMicrotask(() => paymentListeners.forEach((l) => l()));
  // Status links live in this tab's storage, so the demo status page (/s/) can open them.
  const tracks = new Map<string, TrackRecord>();
  const trackListeners = new Set<() => void>();
  const putDemoTrack = (t: TrackRecord | null, token: string) => {
    try {
      if (t) localStorage.setItem(`rupya-demo-track:${token}`, JSON.stringify(t));
      else localStorage.removeItem(`rupya-demo-track:${token}`);
    } catch {
      // storage blocked: the link just won't open in demo mode
    }
    queueMicrotask(() => trackListeners.forEach((l) => l()));
  };

  const notify = () => queueMicrotask(() => listeners.forEach((l) => l()));
  const watch = (fn: Listener) => {
    listeners.add(fn);
    queueMicrotask(fn);
    return () => void listeners.delete(fn);
  };
  const sorted = (list: Entry[]) => [...list].sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  const wait = () => new Promise((r) => setTimeout(r, 250));

  function seedSampleEntries(uid: string) {
    // name, phone, item, model, status, minutes ago, [price, paid so far, method]
    type Pay = [number, number, 'cash' | 'upi' | null];
    const samples: [string, string, string, string | null, EntryStatus, number, Pay?][] = [
      ['Ravi Kumar', '+919812345678', 'Mobile phone', 'Samsung Galaxy A52', 'ready', 35, [1200, 300, null]],
      ['Priya Sharma', '+919876501234', 'Wrist watch', 'Titan Edge', 'in_progress', 120, [450, 0, null]],
      ['Amit Verma', '+918899001122', 'Laptop', 'Lenovo IdeaPad 3', 'in_progress', 260, [2500, 500, null]],
      ['Neha Gupta', '+917788990011', 'Bluetooth speaker', 'JBL Flip 5', 'delivered', 1500, [800, 0, null]],
      ['Sanjay Patel', '+919900112233', 'Mobile phone', 'Redmi Note 12', 'ready', 600, [650, 650, 'upi']],
      // Earlier visits, so the customer ranking has something to show.
      ['Ravi Kumar', '+919812345678', 'Wrist watch', 'Fastrack Reflex', 'delivered', 60 * 24 * 12],
      ['Ravi Kumar', '+919812345678', 'Mobile phone', 'Samsung Galaxy A52', 'delivered', 60 * 24 * 40],
      ['Ravi Kumar', '+919812345678', 'Bluetooth speaker', 'boAt Stone 350', 'delivered', 60 * 24 * 75],
      ['Ravi Kumar', '+919812345678', 'Mobile phone', 'Samsung Galaxy A52', 'delivered', 60 * 24 * 120],
      ['Priya Sharma', '+919876501234', 'Wrist watch', 'Titan Edge', 'delivered', 60 * 24 * 30],
      ['Neha Gupta', '+917788990011', 'Laptop', 'HP Pavilion 14', 'delivered', 60 * 24 * 21],
      ['Neha Gupta', '+917788990011', 'Mobile phone', 'iPhone 12', 'delivered', 60 * 24 * 90],
    ];
    const now = Date.now();
    for (const [name, phone, item, model, status, minsAgo, pay = [800, 800, 'cash'] as Pay] of samples) {
      const id = generateEntryId();
      seq++;
      const t = new Date(now - minsAgo * 60000);
      entries.set(id, {
        id,
        entryId: id,
        customerName: name,
        customerPhone: phone,
        itemName: item,
        brandModel: model,
        issueDescription: 'Sample entry for demo mode',
        accessories: null,
        estimatedCost: pay[0],
        amountPaid: pay[1],
        expectedCompletionDate: null,
        internalNotes: null,
        status,
        paymentMethod: pay[1] >= pay[0] ? pay[2] : null,
        paidAt: pay[1] >= pay[0] ? t : null,
        createdAt: new Date(t.getTime() - 3 * 3600000),
        updatedAt: t,
        createdBy: uid,
        updatedBy: uid,
        lastActivityId: `a${seq}`,
      });
      const created = new Date(t.getTime() - 3 * 3600000);
      const history: Activity[] = [{ id: `c${seq}`, action: 'created', previousStatus: null, newStatus: 'in_progress', timestamp: created, actorUid: uid }];
      if (status !== 'in_progress') {
        history.push({ id: `r${seq}`, action: 'status_changed', previousStatus: 'in_progress', newStatus: 'ready', timestamp: status === 'ready' ? t : new Date(t.getTime() - 3600000), actorUid: uid });
      }
      if (status === 'delivered') {
        history.push({ id: `d${seq}`, action: 'status_changed', previousStatus: 'ready', newStatus: 'delivered', timestamp: t, actorUid: uid });
      }
      activity.set(id, history);
    }
  }

  function current(uid: string): Pick<Shop, 'subscriptionPlan' | 'subscriptionStatus' | 'subscriptionEndsAt'> | null {
    if (shop && uid === shop.id) return shop;
    return hostUsers.get(uid) ?? null;
  }
  function endOf(uid: string): Date | null {
    const c = current(uid);
    return c && c.subscriptionStatus === 'active' && !['lifetime', 'legacy'].includes(c.subscriptionPlan) ? c.subscriptionEndsAt : null;
  }
  function patch(uid: string, p: Partial<Shop>) {
    if (shop && uid === shop.id) shop = { ...shop, ...p, updatedAt: new Date() };
    const h = hostUsers.get(uid);
    if (h) hostUsers.set(uid, { ...h, ...(p as Partial<HostUser>) });
  }
  function setAccess(uid: string, plan: Shop['subscriptionPlan'], ends: Date | null) {
    patch(uid, { subscriptionPlan: plan, subscriptionStatus: 'active', subscriptionStartedAt: new Date(), subscriptionEndsAt: ends });
  }
  function addLog(action: AdminAction, uid: string, shopName: string, detail: string) {
    log.unshift({ id: String(++seq), action, uid, shopName, detail, by: session?.email ?? 'host', at: new Date() });
  }

  const backend: Backend = {
    kind: 'demo',

    onSession(cb) {
      sessionListeners.add(cb);
      queueMicrotask(() => cb(session));
      return () => void sessionListeners.delete(cb);
    },
    async signInWithGoogle() {
      await wait();
      session = googleSession();
      sessionListeners.forEach((l) => l(session));
    },
    async startPhoneSignIn(e164) {
      await wait();
      return {
        async confirm(code: string) {
          await wait();
          if (code.trim() !== '123456') throw Object.assign(new Error('bad code'), { code: 'auth/invalid-verification-code' });
          session = { uid: 'demo-owner', email: null, phone: e164, displayName: null, provider: 'phone', isAdmin: false };
          sessionListeners.forEach((l) => l(session));
        },
        cancel() {},
      };
    },
    async signOut() {
      session = null;
      sessionListeners.forEach((l) => l(null));
    },

    subscribeAccount(_uid, cb) {
      return watch(() => cb({ user, shop } satisfies Account));
    },
    async completeOnboarding(s, input) {
      await wait();
      const now = new Date();
      user = { uid: s.uid, email: s.email, phone: s.phone, ownerName: input.ownerName, onboardingComplete: true, createdAt: now, updatedAt: now };
      const trial = !demoTrialUsed();
      shop = {
        id: s.uid,
        ownerUid: s.uid,
        ownerEmail: s.email,
        shopName: input.shopName,
        shopPhone: input.shopPhone,
        shopType: input.shopType,
        city: input.city,
        selectedPlan: input.selectedPlan,
        upiId: null,
        suspended: false,
        subscriptionPlan: trial ? 'trial' : 'none',
        subscriptionStatus: trial ? 'active' : 'expired',
        subscriptionStartedAt: trial ? now : null,
        subscriptionEndsAt: trial ? new Date(now.getTime() + TRIAL_DAYS * 86400000) : null,
        createdAt: now,
        updatedAt: now,
      };
      seedSampleEntries(s.uid);
      notify();
      return { trial };
    },
    async updateOwnerName(_uid, ownerName) {
      if (user) user = { ...user, ownerName, updatedAt: new Date() };
      notify();
      return { queued: false };
    },
    async updateShop(_uid, input) {
      if (shop) shop = { ...shop, ...input, upiId: input.upiId !== undefined ? input.upiId : shop.upiId, city: input.city !== undefined ? input.city : shop.city, updatedAt: new Date() };
      notify();
      return { queued: false };
    },
    async exportEntries() {
      return sorted([...entries.values()]);
    },
    async deleteAccount() {
      entries.clear();
      activity.clear();
      user = null;
      shop = null;
      await backend.signOut();
    },

    subscribeActiveEntries(_shopId, cb) {
      return watch(() => cb(sorted([...entries.values()].filter((e) => e.status !== 'delivered'))));
    },
    subscribeDeliveredEntries(_shopId, max, cb) {
      return watch(() => {
        const list = sorted([...entries.values()].filter((e) => e.status === 'delivered'));
        cb(list.slice(0, max), list.length > max);
      });
    },
    subscribeEntry(_shopId, id, cb) {
      return watch(() => cb(entries.get(id) ?? null));
    },
    subscribeActivity(_shopId, id, cb) {
      return watch(() => cb([...(activity.get(id) ?? [])].reverse()));
    },
    subscribeCustomers(_shopId, cb) {
      return watch(() => {
        const byPhone = new Map<string, Customer>();
        for (const e of [...entries.values()].sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))) {
          const c = byPhone.get(e.customerPhone);
          if (c) {
            c.visitCount++;
            c.name = e.customerName;
            c.lastVisitAt = e.createdAt;
          } else {
            byPhone.set(e.customerPhone, {
              id: customerIdFor(e.customerPhone),
              name: e.customerName,
              phone: e.customerPhone,
              visitCount: 1,
              firstVisitAt: e.createdAt,
              lastVisitAt: e.createdAt,
            });
          }
        }
        cb([...byPhone.values()]);
      });
    },
    subscribeCustomerEntries(_shopId, phone, cb) {
      return watch(() =>
        cb([...entries.values()].filter((e) => e.customerPhone === phone).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))),
      );
    },
    async findEntryById(_shopId, id) {
      return entries.get(id) ?? null;
    },
    async findEntriesByPhone(_shopId, e164) {
      return [...entries.values()].filter((e) => e.customerPhone === e164);
    },

    async createEntry(_shopId, actor, id, input) {
      await wait();
      if (entries.has(id)) throw new AppError('duplicate', 'This entry was already saved.');
      const now = new Date();
      const aid = `a${++seq}`;
      const paidUp = input.estimatedCost != null && input.estimatedCost > 0 && input.amountPaid >= input.estimatedCost;
      entries.set(id, { ...input, id, entryId: id, status: 'in_progress', paymentMethod: null, paidAt: paidUp ? now : null, createdAt: now, updatedAt: now, createdBy: actor, updatedBy: actor, lastActivityId: aid });
      activity.set(id, [{ id: aid, action: 'created', previousStatus: null, newStatus: 'in_progress', timestamp: now, actorUid: actor }]);
      notify();
      return { queued: false };
    },
    async updateEntry(_shopId, actor, id, input) {
      await wait();
      const e = entries.get(id);
      if (!e) throw new AppError('not-found', 'This record no longer exists.');
      const paidUp = input.estimatedCost != null && input.estimatedCost > 0 && input.amountPaid >= input.estimatedCost;
      const pay = paidUp ? { paidAt: e.paidAt ?? new Date(), paymentMethod: e.paymentMethod } : { paidAt: null, paymentMethod: null };
      entries.set(id, { ...e, ...input, ...pay, updatedAt: new Date(), updatedBy: actor });
      notify();
      return { queued: false };
    },
    async changeStatus(_shopId, actor, id, from, to, payment) {
      const e = entries.get(id);
      if (!e || e.status !== from) throw new AppError('conflict', 'This entry changed. Please try again.');
      const now = new Date();
      const aid = `a${++seq}`;
      const paid = payment ? { amountPaid: payment.price, paymentMethod: payment.method, paidAt: now } : {};
      entries.set(id, { ...e, ...paid, status: to, updatedAt: now, updatedBy: actor, lastActivityId: aid });
      activity.get(id)?.push({ id: aid, action: 'status_changed', previousStatus: from, newStatus: to, timestamp: now, actorUid: actor });
      notify();
      return { queued: false };
    },
    async recordPayment(_shopId, actor, id, payment) {
      const e = entries.get(id);
      if (!e) throw new AppError('not-found', 'This record no longer exists.');
      const now = new Date();
      entries.set(id, { ...e, amountPaid: payment.price, paymentMethod: payment.method, paidAt: now, updatedAt: now, updatedBy: actor });
      notify();
      return { queued: false };
    },
    async deleteEntry(_shopId, id) {
      entries.delete(id);
      activity.delete(id);
      for (const [token, t] of tracks) if (t.entry === id) (tracks.delete(token), putDemoTrack(null, token));
      notify();
      return { queued: false };
    },

    subscribeTracks(_uid, cb) {
      const fn = () => cb([...tracks.values()]);
      trackListeners.add(fn);
      queueMicrotask(fn);
      return () => void trackListeners.delete(fn);
    },
    async saveTrack(token, fields) {
      const t: TrackRecord = { ...fields, token, updatedAt: new Date() };
      tracks.set(token, t);
      putDemoTrack(t, token);
    },
    async deleteTrack(token) {
      tracks.delete(token);
      putDemoTrack(null, token);
    },
    async recordUsage(_uid, delta) {
      usage.minutes += delta.minutes ?? 0;
      usage.sessions += delta.sessions ?? 0;
      usage.entries += delta.entries ?? 0;
      usage.whatsapp += delta.whatsapp ?? 0;
    },
    async hostLoad() {
      await wait();
      const now = Date.now();
      const day = 86400000;
      const sample = (i: number, name: string, email: string | null, phone: string | null, shopName: string, shopType: string, minutes: number, entries: number, whatsapp: number, lastH: number, joinedD: number, platform: string): HostUser => ({
        uid: `demo-${i}`,
        name,
        email,
        phone,
        shopName,
        shopType,
        shopPhone: '+919800000000',
        suspended: suspendedIds.has(`demo-${i}`),
        subscriptionPlan: i % 3 === 0 ? 'monthly' : i % 3 === 1 ? 'quarterly' : 'lifetime',
        subscriptionStatus: 'active',
        subscriptionStartedAt: new Date(now - joinedD * day),
        subscriptionEndsAt: i % 3 === 2 ? null : new Date(now + 20 * day),
        city: ['Ludhiana', 'Delhi', 'Jaipur', 'Pune', 'Chandigarh', 'Lucknow'][i % 6],
        selectedPlan: null,
        joinedAt: new Date(now - joinedD * day),
        lastActiveAt: new Date(now - lastH * 3600000),
        minutes,
        sessions: Math.round(minutes / 6),
        entries,
        whatsapp,
        platform,
      });
      const users: HostUser[] = [
        {
          ...sample(0, user?.ownerName ?? 'Demo Owner', session?.email ?? null, session?.phone ?? null, shop?.shopName ?? 'Demo shop', shop?.shopType ?? 'Other', usage.minutes + 42, usage.entries + 12, usage.whatsapp + 5, 0, 0, 'Android'),
          uid: 'demo-owner',
          subscriptionPlan: shop?.subscriptionPlan ?? 'trial',
          subscriptionStatus: shop?.subscriptionStatus ?? 'active',
          subscriptionStartedAt: shop?.subscriptionStartedAt ?? null,
          subscriptionEndsAt: shop?.subscriptionEndsAt ?? null,
          city: shop?.city ?? null,
          selectedPlan: shop?.selectedPlan ?? null,
          sessions: usage.sessions + 3,
        },
        { ...sample(1, 'Rakesh Gupta', 'rakesh.g@example.com', null, 'Gupta Mobile Point', 'Electronics', 845, 96, 61, 2, 21, 'Android'), subscriptionPlan: 'quarterly', subscriptionStatus: 'active', subscriptionEndsAt: new Date(now + 25 * day) },
        sample(2, 'Farhan Ali', null, '+919811122233', 'Time Zone Watches', 'Watches', 412, 38, 22, 20, 14, 'Android'),
        sample(3, 'Meena Iyer', 'meena.iyer@example.com', null, 'Iyer Electronics', 'Mixed', 230, 19, 9, 50, 9, 'Windows'),
        sample(4, 'Harpreet Singh', null, '+919822233344', 'HS Gadgets', 'Electronics', 95, 7, 3, 130, 4, 'iPhone'),
        sample(5, 'Test Account', 'test@example.com', null, 'Test Shop', 'Other', 12, 2, 0, 400, 25, 'Mac'),
      ];
      const days = Array.from({ length: 30 }, (_, i) => {
        const d = new Date(now - (29 - i) * day);
        const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const active = Math.max(1, Math.round(1 + (i / 29) * 4 + Math.sin(i * 1.7)));
        return { date, users: active, minutes: active * (14 + ((i * 7) % 11)) };
      });
      // keep the host's changes to the sample shops for this session
      const merged = users.map((u) => (u.uid === 'demo-owner' ? u : { ...u, ...(hostUsers.get(u.uid) ?? {}), suspended: suspendedIds.has(u.uid) }));
      merged.forEach((u) => u.uid !== 'demo-owner' && !hostUsers.has(u.uid) && hostUsers.set(u.uid, { ...u }));
      return { users: merged, days };
    },
    subscribePayments(uid, cb) {
      const fn = () => cb([...payments.values()].filter((p) => p.uid === uid).sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0)));
      paymentListeners.add(fn);
      queueMicrotask(fn);
      return () => void paymentListeners.delete(fn);
    },
    async submitPayment(s, sh, plan, utr) {
      await wait();
      if (payments.has(utr)) throw new AppError('utr-used', 'This UTR has already been submitted. Check the number in your UPI app.');
      const p = PLANS[plan];
      payments.set(utr, { utr, uid: s.uid, shopName: sh.shopName, email: s.email, plan, amount: p.price, days: p.days, provider: 'manual_upi', status: 'pending', submittedAt: new Date(), reviewedAt: null, reviewedBy: null, note: null });
      notifyPayments();
    },
    async hostBilling() {
      await wait();
      return { payments: [...payments.values()].sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0)), log: [...log] };
    },
    async adminReviewPayment(payment, approve, note) {
      await wait();
      const cur = payments.get(payment.utr);
      if (!cur || cur.status !== 'pending') throw new AppError('reviewed', 'This payment was already reviewed.');
      payments.set(payment.utr, { ...cur, status: approve ? 'approved' : 'rejected', reviewedAt: new Date(), reviewedBy: session?.email ?? 'host', note: note?.trim() || null });
      if (approve) setAccess(payment.uid, payment.plan, payment.plan === 'lifetime' ? null : extendFrom(endOf(payment.uid), payment.days));
      addLog(approve ? 'approve' : 'reject', payment.uid, payment.shopName, `${PLANS[payment.plan].name} · ₹${payment.amount} · UTR ${payment.utr}${note?.trim() ? ` · ${note.trim()}` : ''}`);
      notifyPayments();
      notify();
    },
    async adminChangeAccess(u, change, note) {
      await wait();
      let action: AdminAction = change.kind;
      let detail = '';
      if (change.kind === 'grant') {
        const p = PLANS[change.plan];
        const ends = p.days ? extendFrom(endOf(u.uid), p.days) : null;
        setAccess(u.uid, change.plan, ends);
        detail = ends ? `${p.name} · until ${ends.toDateString()}` : 'Lifetime';
      } else if (change.kind === 'extend') {
        const c0 = current(u.uid);
        if (c0 && c0.subscriptionStatus === 'active' && ['lifetime', 'legacy'].includes(c0.subscriptionPlan)) throw new AppError('no-end', 'This shop’s access has no end date to extend.');
        const ends = extendFrom(endOf(u.uid), change.days);
        const cur = current(u.uid);
        setAccess(u.uid, cur && ['monthly', 'quarterly', 'trial', 'custom'].includes(cur.subscriptionPlan) && cur.subscriptionStatus === 'active' ? cur.subscriptionPlan : 'custom', ends);
        detail = `+${change.days} days`;
      } else if (change.kind === 'set-date') {
        setAccess(u.uid, 'custom', change.endsAt);
        detail = `Access until ${change.endsAt.toDateString()}`;
      } else if (change.kind === 'revoke') {
        patch(u.uid, { subscriptionStatus: 'expired' });
        detail = `${planLabel(u.subscriptionPlan)} access ended`;
      } else {
        if (current(u.uid)?.subscriptionPlan === 'none') throw new AppError('no-plan', 'This shop has no plan to turn back on. Grant one instead.');
        patch(u.uid, { subscriptionStatus: 'active' });
        action = 'reactivate';
        detail = 'Access back on';
      }
      addLog(action, u.uid, u.shopName, detail + (note?.trim() ? ` · ${note.trim()}` : ''));
      notify();
    },
    async adminSetSuspended(u, suspended) {
      await wait();
      if (suspended) suspendedIds.add(u.uid);
      else suspendedIds.delete(u.uid);
      if (shop && u.uid === shop.id) shop = { ...shop, suspended };
      addLog(suspended ? 'suspend' : 'reactivate', u.uid, u.shopName, suspended ? 'Account paused' : 'Account unpaused');
      notify();
    },
  };
  return backend;
}
