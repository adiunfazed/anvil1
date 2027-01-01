/**
 * Host: Subscriptions & Payments. Check UPI payments, change access by hand, and see the log of
 * every change. The page only exists for the host account; the database rules refuse all of it
 * for anyone else, and write the log entry in the same batch as each change.
 */
import { ArrowLeft, BadgeIndianRupee, CalendarClock, Crown, Hourglass, RotateCw, SearchX, Sparkles, UserX, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReadyApp } from '../app/AppState';
import { Dialog } from '../components/Dialog';
import { SearchField } from '../components/entries';
import { useToast } from '../components/Toast';
import { Button, EmptyState, ErrorState, SkeletonRows, initials } from '../components/ui';
import type { AccessChange, AdminLogEntry, HostBilling as Billing, HostData, HostUser, PaymentRecord, PaymentStatus } from '../data/types';
import { friendlyError, logError } from '../lib/errors';
import { formatDate, formatRelative } from '../lib/format';
import { formatPhone, phoneDigits } from '../lib/phone';
import { PLANS, accessOf, formatINR } from '../lib/plans';

type Filter = PaymentStatus | 'all';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
];
const ACTION_TEXT: Record<AdminLogEntry['action'], string> = {
  approve: 'Approved payment',
  reject: 'Rejected payment',
  grant: 'Granted plan',
  extend: 'Extended access',
  'set-date': 'Set end date',
  revoke: 'Revoked access',
  suspend: 'Paused account',
  reactivate: 'Turned back on',
};

function accessText(u: HostUser): string {
  const a = accessOf(u);
  if (u.suspended) return 'Paused';
  if (a.kind === 'lifetime') return 'Lifetime';
  if (a.kind === 'legacy') return 'Early member';
  if (a.kind === 'none') return 'No plan';
  if (!a.active) return `${a.label} · expired`;
  return `${a.label} · ${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'} left`;
}

export function HostBilling() {
  const { backend } = useReadyApp();
  const [users, setUsers] = useState<HostData['users'] | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>('pending');
  const [payQuery, setPayQuery] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [user, setUser] = useState<HostUser | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, b] = await Promise.all([backend.hostLoad(), backend.hostBilling()]);
      setUsers(h.users);
      setBilling(b);
    } catch (err) {
      logError('host:billing', err);
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [backend]);
  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    if (!users || !billing) return null;
    const live = users.filter((u) => !u.suspended);
    const acc = live.map((u) => accessOf(u));
    return {
      registered: users.length,
      paid: acc.filter((a) => a.kind === 'paid').length,
      trials: acc.filter((a) => a.kind === 'trial').length,
      pending: billing.payments.filter((p) => p.status === 'pending').length,
      expired: acc.filter((a) => !a.active).length,
      lifetime: acc.filter((a) => a.kind === 'lifetime').length,
    };
  }, [users, billing]);

  const payments = useMemo(() => {
    if (!billing) return [];
    const q = payQuery.trim().toLowerCase();
    return billing.payments.filter((p) => (filter === 'all' || p.status === filter) && (!q || [p.utr, p.shopName, p.email ?? ''].join(' ').toLowerCase().includes(q)));
  }, [billing, filter, payQuery]);

  const found = useMemo(() => {
    if (!users) return [];
    const q = userQuery.trim().toLowerCase();
    const digits = phoneDigits(q);
    return users
      .filter((u) => {
        if (!q) return true;
        if (digits.length >= 3 && (phoneDigits(u.phone ?? '').includes(digits) || phoneDigits(u.shopPhone).includes(digits))) return true;
        return [u.name, u.email ?? '', u.shopName, u.city ?? ''].join(' ').toLowerCase().includes(q);
      })
      .slice(0, q ? 50 : 20);
  }, [users, userQuery]);

  const done = () => {
    setPayment(null);
    setUser(null);
    void load();
  };

  return (
    <div className="page page--wide">
      <Link to="/host" className="sub-pay__back">
        <ArrowLeft size={18} aria-hidden="true" /> Host
      </Link>
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">RUPYA PLATFORM</p>
          <h1 className="large-title">Subscriptions & Payments</h1>
        </div>
        <Button variant="secondary" iconOnly icon={RotateCw} aria-label="Refresh" onClick={load} loading={loading} />
      </header>

      {error ? (
        <div className="group">
          <ErrorState text={error} onRetry={load} />
        </div>
      ) : !stats || !billing || !users ? (
        <div className="group">
          <SkeletonRows rows={5} />
        </div>
      ) : (
        <>
          <div className="tiles tiles--3">
            <Stat icon={Users} label="Registered" value={stats.registered} />
            <Stat icon={BadgeIndianRupee} label="Active paid" value={stats.paid} />
            <Stat icon={Sparkles} label="Active trials" value={stats.trials} />
            <Stat icon={Hourglass} label="Pending payments" value={stats.pending} />
            <Stat icon={UserX} label="Expired / no plan" value={stats.expired} />
            <Stat icon={Crown} label="Lifetime" value={stats.lifetime} />
          </div>

          <section className="section" aria-labelledby="pay-req">
            <div className="section-title">
              <span id="pay-req">Payment requests</span>
            </div>
            <div className="segmented" role="radiogroup" aria-label="Show payments">
              {FILTERS.map((f) => (
                <button key={f.key} type="button" role="radio" aria-checked={filter === f.key} className="segmented__option" onClick={() => setFilter(f.key)}>
                  {f.label}
                  {f.key === 'pending' && stats.pending ? ` (${stats.pending})` : ''}
                </button>
              ))}
            </div>
            <SearchField value={payQuery} onChange={setPayQuery} placeholder="Search UTR, shop or email" />
            {payments.length ? (
              <ul className="group">
                {payments.map((p) => (
                  <li key={p.utr}>
                    <button type="button" className="row" onClick={() => setPayment(p)}>
                      <span className="row__body">
                        <span className="row__title row__title--strong">
                          {p.shopName} · {formatINR(p.amount)}
                        </span>
                        <span className="row__sub">
                          {PLANS[p.plan].name} · UTR {p.utr}
                        </span>
                      </span>
                      <span className="row__trail">
                        <span className={`sub-pay-row__status sub-pay-row__status--${p.status}`}>{p.status === 'pending' ? 'Pending' : p.status === 'approved' ? 'Approved' : 'Rejected'}</span>
                        <span className="row__time">{p.submittedAt ? formatRelative(p.submittedAt) : ''}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="group">
                <EmptyState icon={SearchX} title={filter === 'pending' ? 'No payments waiting' : 'No payments'} compact />
              </div>
            )}
          </section>

          <section className="section" aria-labelledby="access-title">
            <div className="section-title">
              <span id="access-title">Manage access</span>
            </div>
            <SearchField value={userQuery} onChange={setUserQuery} placeholder="Search name, shop, email, phone or city" />
            {found.length ? (
              <ul className="group group--icons">
                {found.map((u) => (
                  <li key={u.uid}>
                    <button type="button" className="row" onClick={() => setUser(u)}>
                      <span className="avatar" aria-hidden="true">
                        {initials(u.name)}
                      </span>
                      <span className="row__body">
                        <span className="row__title row__title--strong">{u.shopName}</span>
                        <span className="row__sub">
                          {u.name} · {u.email ?? (u.phone ? formatPhone(u.phone) : '—')}
                        </span>
                      </span>
                      <span className="row__trail">
                        <span className="visits">{accessText(u)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="group">
                <EmptyState icon={SearchX} title="No one found" compact />
              </div>
            )}
          </section>

          <section className="section" aria-labelledby="log-title">
            <div className="section-title">
              <span id="log-title">Audit log</span>
            </div>
            {billing.log.length ? (
              <ul className="group">
                {billing.log.map((l) => (
                  <li key={l.id} className="row">
                    <span className="row__body">
                      <span className="row__title">
                        {ACTION_TEXT[l.action] ?? l.action} · {l.shopName}
                      </span>
                      <span className="row__sub">{l.detail}</span>
                    </span>
                    <span className="row__trail">
                      <span className="row__time">{l.at ? formatRelative(l.at) : ''}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="group">
                <EmptyState icon={CalendarClock} title="No changes yet" compact />
              </div>
            )}
          </section>
        </>
      )}

      {payment && <PaymentSheet payment={payment} user={users?.find((u) => u.uid === payment.uid) ?? null} onClose={() => setPayment(null)} onDone={done} />}
      {user && <AccessSheet user={user} onClose={() => setUser(null)} onDone={done} />}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <div className="tile">
      <span className="tile__top">
        <span className="tile__icon tile__icon--all">
          <Icon size={16} strokeWidth={2.4} aria-hidden="true" />
        </span>
      </span>
      <span className="tile__value tile__value--sm">{value}</span>
      <span className="tile__label">{label}</span>
    </div>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <ul className="group host-facts">
      {rows.map(([k, v]) => (
        <li key={k} className="row">
          <span className="row__body muted">{k}</span>
          <span className="row__value">{v}</span>
        </li>
      ))}
    </ul>
  );
}

function PaymentSheet({ payment, user, onClose, onDone }: { payment: PaymentRecord; user: HostUser | null; onClose: () => void; onDone: () => void }) {
  const { backend } = useReadyApp();
  const toast = useToast();
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [note, setNote] = useState('');
  async function review(approve: boolean) {
    setBusy(approve ? 'approve' : 'reject');
    try {
      await backend.adminReviewPayment(payment, approve, note.trim() || null);
      toast.show({ title: approve ? `${PLANS[payment.plan].name} switched on for ${payment.shopName}` : 'Payment rejected' });
      onDone();
    } catch (err) {
      logError('host:review', err);
      toast.show({ tone: 'error', title: 'Couldn’t update', text: friendlyError(err) });
      setBusy(null);
    }
  }
  const rows: [string, string][] = [
    ['Shop', payment.shopName],
    ['Email', payment.email ?? '—'],
    ['Plan', `${PLANS[payment.plan].name} · ${payment.days ? `${payment.days} days` : 'Lifetime'}`],
    ['Amount', formatINR(payment.amount)],
    ['UTR', payment.utr],
    ['Sent', payment.submittedAt ? `${formatDate(payment.submittedAt)} · ${formatRelative(payment.submittedAt)}` : '—'],
    ['Now', user ? accessText(user) : '—'],
    ...(payment.status !== 'pending'
      ? ([
          ['Status', payment.status === 'approved' ? 'Approved' : 'Rejected'],
          ['Reviewed', payment.reviewedAt ? formatDate(payment.reviewedAt) : '—'],
          ...(payment.note ? [['Note', payment.note] as [string, string]] : []),
        ] as [string, string][])
      : []),
  ];
  return (
    <Dialog open onClose={onClose} busy={!!busy} title="Payment" description={payment.status === 'pending' ? 'Check this UTR and amount in your UPI app or bank statement before approving.' : undefined}>
      <Facts rows={rows} />
      {payment.status === 'pending' && (
        <>
          <label className="sub-pay__label" htmlFor="review-note">
            Note (optional — shown to the customer if rejected)
          </label>
          <input id="review-note" className="sub-pay__input sub-pay__input--text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Amount didn’t match" />
        </>
      )}
      <div className="dialog__actions">
        {payment.status === 'pending' && (
          <>
            <Button variant="primary" size="lg" block loading={busy === 'approve'} disabled={!!busy} onClick={() => review(true)}>
              Approve & switch on
            </Button>
            <Button variant="danger-ghost" size="lg" block loading={busy === 'reject'} disabled={!!busy} onClick={() => review(false)}>
              Reject
            </Button>
          </>
        )}
        <Button variant="plain" size="lg" block onClick={onClose} disabled={!!busy}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}

const inputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function AccessSheet({ user, onClose, onDone }: { user: HostUser; onClose: () => void; onDone: () => void }) {
  const { backend, session } = useReadyApp();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => inputDate(new Date(Date.now() + 30 * 86400000)));
  const a = accessOf(user);
  const self = user.uid === session.uid;

  async function run(key: string, fn: () => Promise<void>, done: string) {
    setBusy(key);
    try {
      await fn();
      toast.show({ title: done });
      onDone();
    } catch (err) {
      logError('host:access', err);
      toast.show({ tone: 'error', title: 'Couldn’t update', text: friendlyError(err) });
      setBusy(null);
    }
  }
  const change = (key: string, c: AccessChange, done: string) => run(key, () => backend.adminChangeAccess(user, c, note.trim() || null), done);
  const setEnd = () => {
    const [y, m, d] = date.split('-').map(Number);
    const ends = new Date(y, m - 1, d, 23, 59, 59);
    if (!y || ends.getTime() <= Date.now()) return toast.show({ tone: 'error', title: 'Pick a date in the future' });
    void change('date', { kind: 'set-date', endsAt: ends }, `Access until ${formatDate(ends)}`);
  };

  const rows: [string, string][] = [
    ['Owner', user.name],
    ['Email', user.email ?? '—'],
    ['Phone', user.shopPhone ? formatPhone(user.shopPhone) : '—'],
    ['City', user.city ?? '—'],
    ['Access', accessText(user)],
    ...(a.endsAt ? [['Ends', formatDate(a.endsAt)] as [string, string]] : []),
    ...(user.selectedPlan ? [['Chose at sign-up', PLANS[user.selectedPlan].name] as [string, string]] : []),
    ['Joined', formatDate(user.joinedAt)],
  ];
  const off = !!busy;
  return (
    <Dialog open onClose={onClose} busy={off} title={user.shopName} description={self ? 'This is your own account.' : undefined}>
      <Facts rows={rows} />
      {!self && (
        <div className="host-access">
          <p className="group-label">Give a plan</p>
          <div className="host-access__row">
            <Button block disabled={off} loading={busy === 'monthly'} onClick={() => change('monthly', { kind: 'grant', plan: 'monthly' }, 'Monthly switched on')}>
              30 days
            </Button>
            <Button block disabled={off} loading={busy === 'quarterly'} onClick={() => change('quarterly', { kind: 'grant', plan: 'quarterly' }, 'Quarterly switched on')}>
              90 days
            </Button>
            <Button block disabled={off} loading={busy === 'lifetime'} onClick={() => change('lifetime', { kind: 'grant', plan: 'lifetime' }, 'Lifetime switched on')}>
              Lifetime
            </Button>
          </div>
          {a.kind !== 'lifetime' && a.kind !== 'legacy' && <p className="group-label">Extend</p>}
          {a.kind !== 'lifetime' && a.kind !== 'legacy' && <div className="host-access__row">
            <Button block disabled={off} loading={busy === 'x7'} onClick={() => change('x7', { kind: 'extend', days: 7 }, 'Extended by 7 days')}>
              +7 days
            </Button>
            <Button block disabled={off} loading={busy === 'x30'} onClick={() => change('x30', { kind: 'extend', days: 30 }, 'Extended by 30 days')}>
              +30 days
            </Button>
          </div>}
          <p className="group-label">Custom end date</p>
          <div className="host-access__row">
            <input type="date" className="sub-pay__input sub-pay__input--text" aria-label="Access until" value={date} min={inputDate(new Date(Date.now() + 86400000))} onChange={(e) => setDate(e.target.value)} />
            <Button disabled={off} loading={busy === 'date'} onClick={setEnd}>
              Set
            </Button>
          </div>
          <label className="sub-pay__label" htmlFor="access-note">
            Note for the log (optional)
          </label>
          <input id="access-note" className="sub-pay__input sub-pay__input--text" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Paid cash at the shop" />
        </div>
      )}
      <div className="dialog__actions">
        {!self && a.active && a.kind !== 'legacy' && (
          <Button variant="danger-ghost" size="lg" block disabled={off} loading={busy === 'revoke'} onClick={() => change('revoke', { kind: 'revoke' }, 'Access revoked')}>
            Revoke access
          </Button>
        )}
        {!self && !a.active && user.subscriptionPlan !== 'none' && user.subscriptionStatus === 'expired' && (
          <Button variant="secondary" size="lg" block disabled={off} loading={busy === 'react'} onClick={() => change('react', { kind: 'reactivate' }, 'Access back on')}>
            Reactivate access
          </Button>
        )}
        {!self && (
          <Button
            variant={user.suspended ? 'primary' : 'danger'}
            size="lg"
            block
            disabled={off}
            loading={busy === 'suspend'}
            onClick={() => run('suspend', () => backend.adminSetSuspended(user, !user.suspended), user.suspended ? 'Account unpaused' : 'Account paused')}
          >
            {user.suspended ? 'Unpause account' : 'Pause account'}
          </Button>
        )}
        <Button variant="plain" size="lg" block onClick={onClose} disabled={off}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
