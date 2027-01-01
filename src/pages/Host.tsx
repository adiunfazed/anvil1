import { BadgeIndianRupee, CalendarPlus, ChevronRight, Clock, MessageCircle, Package, RotateCw, SearchX, ShieldCheck, Timer, UserCheck, Users, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useReadyApp } from '../app/AppState';
import { Dialog } from '../components/Dialog';
import { SearchField } from '../components/entries';
import { useToast } from '../components/Toast';
import { Button, EmptyState, ErrorState, SkeletonRows, initials } from '../components/ui';
import type { HostData, HostUser } from '../data/types';
import { friendlyError, logError } from '../lib/errors';
import { formatDate, formatRelative } from '../lib/format';
import { formatPhone, phoneDigits } from '../lib/phone';
import { accessOf, planLabel } from '../lib/plans';

/** "45 min", "2 h 15 min" */
export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

type Sort = 'active' | 'time' | 'new';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'active', label: 'Last active' },
  { key: 'time', label: 'Most time' },
  { key: 'new', label: 'Newest' },
];
const t = (d: Date | null) => d?.getTime() ?? 0;

/**
 * Private host dashboard. The route only exists for the host account, and the
 * database rules refuse every host query for anyone else. Shop owners' own
 * customers are never shown here.
 */
export function Host() {
  const { backend, session } = useReadyApp();
  const [data, setData] = useState<HostData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [metric, setMetric] = useState<'users' | 'minutes'>('users');
  const [sort, setSort] = useState<Sort>('active');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<HostUser | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await backend.hostLoad());
    } catch (err) {
      logError('host:load', err);
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => {
    if (!data) return null;
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekAgo = now.getTime() - 7 * 86400000;
    const last7 = data.days.slice(-7);
    const userDays = last7.reduce((a, d) => a + d.users, 0);
    const minutes7 = last7.reduce((a, d) => a + d.minutes, 0);
    const count = (f: (u: HostUser) => boolean) => data.users.filter(f).length;
    const tally = (key: (u: HostUser) => string) =>
      Object.entries(
        data.users.reduce<Record<string, number>>((acc, u) => {
          const k = key(u);
          acc[k] = (acc[k] ?? 0) + 1;
          return acc;
        }, {}),
      ).sort((a, b) => b[1] - a[1]);
    return {
      total: data.users.length,
      activeToday: count((u) => t(u.lastActiveAt) >= startToday),
      active7: count((u) => t(u.lastActiveAt) >= weekAgo),
      new7: count((u) => t(u.joinedAt) >= weekAgo),
      minutesToday: data.days[data.days.length - 1]?.minutes ?? 0,
      avgPerUserDay: userDays ? Math.round(minutes7 / userDays) : 0,
      entries: data.users.reduce((a, u) => a + u.entries, 0),
      whatsapp: data.users.reduce((a, u) => a + u.whatsapp, 0),
      paused: count((u) => u.suspended),
      expired: count((u) => !accessOf(u).active),
      plans: tally((u) => planLabel(u.subscriptionPlan)),
      signIn: tally((u) => (u.phone && !u.email ? 'Phone' : 'Google')),
      devices: tally((u) => u.platform ?? 'Unknown'),
      types: tally((u) => u.shopType),
    };
  }, [data]);

  const users = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const digits = phoneDigits(q);
    const filtered = data.users.filter((u) => {
      if (!q) return true;
      if (digits.length >= 3 && phoneDigits(u.phone ?? '').includes(digits)) return true;
      return [u.name, u.email ?? '', u.shopName].join(' ').toLowerCase().includes(q);
    });
    const by: Record<Sort, (a: HostUser, b: HostUser) => number> = {
      active: (a, b) => t(b.lastActiveAt) - t(a.lastActiveAt),
      time: (a, b) => b.minutes - a.minutes,
      new: (a, b) => t(b.joinedAt) - t(a.joinedAt),
    };
    return [...filtered].sort(by[sort]);
  }, [data, query, sort]);

  return (
    <div className="page page--wide">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">RUPYA PLATFORM</p>
          <h1 className="large-title">Host control centre</h1>
          <p className="page-subtitle">Users, subscriptions and account access</p>
        </div>
        <Button variant="secondary" iconOnly icon={RotateCw} aria-label="Refresh" onClick={load} loading={loading} />
      </header>

      <div className="host-intro" role="note">
        <span className="host-intro__icon"><ShieldCheck size={21} aria-hidden="true" /></span>
        <span className="host-intro__copy"><strong>Administrator access verified</strong><span>{session.email ?? 'Signed-in owner account'} · Only the configured Rupya owner account can manage users and subscriptions.</span></span>
      </div>

      <Link to="/host/billing" className="group host-billing-link">
        <span className="row">
          <span className="row__icon" style={{ background: 'var(--accent)' }} aria-hidden="true">
            <BadgeIndianRupee size={18} strokeWidth={2.2} />
          </span>
          <span className="row__body">
            <span className="row__title row__title--strong">Subscriptions & Payments</span>
            <span className="row__sub">Check UPI payments, manage access, audit log</span>
          </span>
          <ChevronRight size={18} className="row__chev" aria-hidden="true" />
        </span>
      </Link>

      {error ? (
        <div className="group">
          <ErrorState text={error} onRetry={load} />
        </div>
      ) : !data || !summary ? (
        <div className="group">
          <SkeletonRows rows={5} />
        </div>
      ) : (
        <>
          <div className="tiles tiles--4">
            <Stat icon={Users} label="Users" value={summary.total} />
            <Stat icon={UserCheck} label="Active today" value={summary.activeToday} />
            <Stat icon={UserCheck} label="Active 7 days" value={summary.active7} />
            <Stat icon={CalendarPlus} label="New 7 days" value={summary.new7} />
            <Stat icon={Clock} label="Time today" value={formatMinutes(summary.minutesToday)} />
            <Stat icon={Timer} label="Avg / user / day" value={formatMinutes(summary.avgPerUserDay)} />
            <Stat icon={Package} label="Entries made" value={summary.entries} />
            <Stat icon={MessageCircle} label="WhatsApp sent" value={summary.whatsapp} />
          </div>

          <section className="section" aria-labelledby="chart-title">
            <div className="section-title">
              <span id="chart-title">Last 30 days</span>
            </div>
            <div className="group" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="segmented" role="radiogroup" aria-label="Chart">
                <button type="button" role="radio" aria-checked={metric === 'users'} className="segmented__option" onClick={() => setMetric('users')}>
                  Active users
                </button>
                <button type="button" role="radio" aria-checked={metric === 'minutes'} className="segmented__option" onClick={() => setMetric('minutes')}>
                  Minutes
                </button>
              </div>
              <BarChart days={data.days} metric={metric} />
            </div>
          </section>

          <section className="section">
            <p className="group-label">Breakdown</p>
            <ul className="group">
              <Breakdown label="Sign-in" items={summary.signIn} />
              <Breakdown label="Devices" items={summary.devices} />
              <Breakdown label="Shop types" items={summary.types} />
              <Breakdown label="Subscription plans" items={summary.plans} />
              <Breakdown label="Expired subscriptions" items={summary.expired ? [['Expired', summary.expired]] : [['None', 0]]} />
              {summary.paused > 0 && <Breakdown label="Paused accounts" items={[['', summary.paused]]} />}
            </ul>
          </section>

          <section className="section" aria-labelledby="users-title">
            <div className="section-title">
              <span id="users-title">Users</span>
            </div>
            <SearchField value={query} onChange={setQuery} placeholder="Search name, email, phone or shop" />
            <div className="segmented" role="radiogroup" aria-label="Sort users">
              {SORTS.map((s) => (
                <button key={s.key} type="button" role="radio" aria-checked={sort === s.key} className="segmented__option" onClick={() => setSort(s.key)}>
                  {s.label}
                </button>
              ))}
            </div>
            {users.length ? (
              <ul className="group group--icons">
                {users.map((u) => (
                  <li key={u.uid}>
                    <button type="button" className="row" onClick={() => setSelected(u)}>
                      <span className="avatar" aria-hidden="true">
                        {initials(u.name)}
                      </span>
                      <span className="row__body">
                        <span className="row__title row__title--strong">
                          {u.name}
                          {u.uid === session.uid && <span className="subtle"> · you</span>}
                        </span>
                        <span className="row__sub">
                          {u.shopName} · {u.email ?? (u.phone ? formatPhone(u.phone) : '—')}
                        </span>
                      </span>
                      <span className="row__trail">
                        {u.suspended ? (
                          <span className="status-pill status-pill--delivered" style={{ height: 22 }}>
                            Paused
                          </span>
                        ) : (
                          <span className="visits">{formatMinutes(u.minutes)}</span>
                        )}
                        <span className="row__time">{u.lastActiveAt ? formatRelative(u.lastActiveAt) : 'Never'}</span>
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
        </>
      )}

      {selected && (
        <UserSheet
          user={selected}
          isSelf={selected.uid === session.uid}
          onClose={() => { setSelected(null); void load(); }}
          onChanged={(suspended) => {
            setData((d) => (d ? { ...d, users: d.users.map((u) => (u.uid === selected.uid ? { ...u, suspended } : u)) } : d));
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number | string }) {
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

function Breakdown({ label, items }: { label: string; items: [string, number][] }) {
  return (
    <li className="row row--detail">
      <span className="row__label">{label}</span>
      <span className="row__text">{items.length ? items.map(([k, v]) => (k ? `${k} ${v}` : String(v))).join(' · ') : '—'}</span>
    </li>
  );
}

function BarChart({ days, metric }: { days: HostData['days']; metric: 'users' | 'minutes' }) {
  const values = days.map((d) => (metric === 'users' ? d.users : d.minutes));
  const max = Math.max(1, ...values);
  const W = 300;
  const H = 120;
  const gap = 2;
  const bw = (W - gap * (days.length - 1)) / days.length;
  const label = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return formatDate(new Date(y, m - 1, d)).replace(/ \d{4}$/, '');
  };
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="140" preserveAspectRatio="none" role="img" aria-label={`${metric === 'users' ? 'Active users' : 'Minutes'} per day, last 30 days`}>
        {values.map((v, i) => {
          const h = v ? Math.max(2, (v / max) * (H - 4)) : 0;
          return (
            <rect key={days[i].date} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={Math.min(2, bw / 2)} fill="var(--accent)" opacity={i === values.length - 1 ? 1 : 0.55}>
              <title>{`${label(days[i].date)}: ${metric === 'users' ? `${v} users` : formatMinutes(v)}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="row__time" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <span>{label(days[0].date)}</span>
        <span>
          Peak {metric === 'users' ? max : formatMinutes(max)} · Total {metric === 'users' ? `${total} user-days` : formatMinutes(total)}
        </span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

function UserSheet({ user, isSelf, onClose, onChanged }: { user: HostUser; isSelf: boolean; onClose: () => void; onChanged: (suspended: boolean) => void }) {
  const { backend } = useReadyApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      await backend.adminSetSuspended(user, !user.suspended);
      toast.show({ title: user.suspended ? 'Account active again' : 'Account paused' });
      onChanged(!user.suspended);
    } catch (err) {
      logError('host:suspend', err);
      toast.show({ tone: 'error', title: 'Couldn’t update', text: friendlyError(err) });
      setBusy(false);
    }
  }

  const a = accessOf(user);
  const rows: [string, string][] = [
    ['Email', user.email ?? '—'],
    ['Phone', user.phone ? formatPhone(user.phone) : '—'],
    ['Shop', `${user.shopName} · ${user.shopType}`],
    ['City', user.city ?? '—'],
    ['Shop phone', user.shopPhone ? formatPhone(user.shopPhone) : '—'],
    ['Joined', formatDate(user.joinedAt)],
    ['Last active', user.lastActiveAt ? formatRelative(user.lastActiveAt) : 'Never'],
    ['Time spent', formatMinutes(user.minutes)],
    ['Visits to app', String(user.sessions)],
    ['Entries made', String(user.entries)],
    ['WhatsApp sent', String(user.whatsapp)],
    ['Device', user.platform ?? '—'],
    ['Plan', planLabel(user.subscriptionPlan)],
    ['Access', a.active ? (a.daysLeft === null ? 'On · no end date' : `On · ${a.daysLeft} days left`) : 'Off'],
    ['Ends', a.endsAt ? formatDate(a.endsAt) : '—'],
  ];

  return (
    <Dialog open onClose={onClose} busy={busy} title={user.name} description={user.suspended ? 'This account is paused.' : undefined}>
      <ul className="group" style={{ textAlign: 'left', background: 'var(--surface-2)', boxShadow: 'none' }}>
        {rows.map(([k, v]) => (
          <li key={k} className="row" style={{ minHeight: 44 }}>
            <span className="row__body muted" style={{ fontSize: 15 }}>
              {k}
            </span>
            <span className="row__value" style={{ color: 'var(--text)', fontSize: 15 }}>
              {v}
            </span>
          </li>
        ))}
      </ul>
      <div className="dialog__actions">
        {!isSelf && (
          <Button variant="secondary" size="lg" block disabled={busy} onClick={() => navigate('/host/billing')}>
            Manage subscription
          </Button>
        )}
        {!isSelf && (
          <Button variant={user.suspended ? 'primary' : 'danger'} size="lg" block loading={busy} onClick={toggle}>
            {user.suspended ? 'Unpause account' : 'Pause account'}
          </Button>
        )}
        <Button variant="plain" size="lg" block onClick={onClose} disabled={busy}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
