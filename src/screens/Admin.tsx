import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Ban, Copy, Crown, Download, RefreshCw, Search, ShieldCheck, Smartphone, Monitor } from 'lucide-react';
import { accessOf, accountsCsv, adminStats, FREE, fmtDate, isPremium, loadAccounts, planText, writeEntitlement, writeNote, ADMIN_EMAIL, type AccountRow, type Entitlement } from '../store/account';
import { changeAccess, type AccessAction } from '../store/billing';
import { Subscriptions } from './HostBilling';
import { Button, Card, Confirm, cx, IconButton, Label, Screen, Segmented, Sheet, Skeleton, TextInput, toast, useDelayed } from '../ui/kit';
import { play } from '../ui/sound';

type Filter = 'all' | 'premium' | 'suspended' | 'quiet';
const SHOW = 150;

export function AdminScreen({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return <Screen open={open} onOpenChange={onOpenChange} z={45}>{(close) => <Panel close={close} />}</Screen>;
}

function ago(t: number | null, now: number): string {
  if (!t) return 'never';
  const m = Math.floor((now - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 60) return `${d}d ago`;
  return fmtDate(t);
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

function errorText(e: any): string {
  const code: string = e?.code ?? '';
  if (code.includes('permission-denied')) return 'Firestore refused. Publish the new firestore.rules (Firebase → Firestore → Rules), and sign in with ' + ADMIN_EMAIL + ' using Google.';
  if (code.includes('unavailable')) return 'No connection. The admin panel needs internet.';
  return e?.message ?? 'Could not load users.';
}

function Panel({ close }: { close: () => void }) {
  const [rows, setRows] = useState<AccountRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const now = Date.now();

  const refresh = async () => {
    setBusy(true);
    setErr(null);
    try {
      setRows(await loadAccounts());
    } catch (e) {
      setErr(errorText(e));
    }
    setBusy(false);
  };
  useEffect(() => {
    refresh();
  }, []);

  const stats = useMemo(() => (rows ? adminStats(rows, now) : null), [rows]);
  const list = useMemo(() => {
    if (!rows) return [];
    const t = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'premium' && !isPremium(r.ent, now)) return false;
      if (filter === 'suspended' && !r.ent.suspended) return false;
      if (filter === 'quiet' && r.lastSeenAt > now - 30 * 86400000) return false;
      if (!t) return true;
      return (r.email ?? '').toLowerCase().includes(t) || r.name.toLowerCase().includes(t) || r.uid.toLowerCase().startsWith(t);
    });
  }, [rows, q, filter]);
  const user = rows?.find((r) => r.uid === sel) ?? null;
  const update = (uid: string, patch: Partial<AccountRow>) => setRows((rs) => rs?.map((r) => (r.uid === uid ? { ...r, ...patch } : r)) ?? rs);

  return (
    <>
      <header className="shrink-0 pt-safe">
        <div className="flex items-center gap-2 px-2 h-[60px]">
        <IconButton label="Back" onClick={close}>
          <ArrowLeft size={22} />
        </IconButton>
        <div className="flex-1 min-w-0">
          <div className="strong text-[19px] text-ink flex items-center gap-2">
            <ShieldCheck size={18} className="text-accent" /> Admin
          </div>
        </div>
        <IconButton label="Refresh" onClick={refresh}>
          <RefreshCw size={19} className={busy ? 'animate-spin' : ''} />
        </IconButton>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-10">
        {err && (
          <Card className="p-4 border-danger/40">
            <div className="text-[15px] font-semibold text-danger">Couldn’t load</div>
            <div className="text-[14px] text-muted mt-1 leading-snug">{err}</div>
            <Button className="mt-3" size="sm" onClick={refresh}>
              Try again
            </Button>
          </Card>
        )}
        {!rows && !err && <UsersLoading />}

        {stats && rows && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Users" value={stats.users} />
              <Stat label="New, 7 days" value={stats.newWeek} />
              <Stat label="Premium" value={stats.premium} accent />
              <Stat label="Opened, 7 days" value={stats.openedWeek} />
              <Stat label="Trained, 7 days" value={stats.trainedWeek} />
              <Stat label="Suspended" value={stats.suspended} />
            </div>
            <Card className="mt-2 p-4 grid grid-cols-2 gap-3">
              <div>
                <div className="strong text-[20px] text-ink num">{stats.sessions.toLocaleString('en-IN')}</div>
                <div className="text-[12px] text-muted mt-0.5">Sessions logged, all users</div>
              </div>
              <div>
                <div className="strong text-[20px] text-ink num">{stats.perTrained ?? '—'}</div>
                <div className="text-[12px] text-muted mt-0.5">Sessions a week, per user who trained</div>
              </div>
            </Card>

            <Card className="mt-2 p-4">
              <Label className="mb-3">Sign-ups per week</Label>
              <Weeks weeks={stats.weeks} />
            </Card>

            <Subscriptions rows={rows} onEnt={(uid, ent) => update(uid, { ent })} errorText={errorText} />

            <div className="mt-6 flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim pointer-events-none" />
                <TextInput value={q} onChange={setQ} placeholder="Search name or email" className="pl-10" label="Search users" />
              </div>
              <IconButton label="Export users as CSV" filled onClick={() => (download(`anvil-users-${new Date().toISOString().slice(0, 10)}.csv`, accountsCsv(list)), toast(`Exported ${list.length} user${list.length === 1 ? '' : 's'}`))}>
                <Download size={18} />
              </IconButton>
            </div>
            <Segmented
              className="mt-2"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'premium', label: 'Premium' },
                { value: 'suspended', label: 'Paused' },
                { value: 'quiet', label: 'Away 30d' },
              ]}
            />

            <Card className="mt-3 divide-y divide-rule overflow-hidden">
              {list.length === 0 && <div className="p-6 text-center text-[14px] text-dim">{rows.length === 0 ? 'No accounts yet. Users appear here after they sign in on the new version.' : 'No one matches.'}</div>}
              {list.slice(0, SHOW).map((r) => (
                <button key={r.uid} onClick={() => (play('select'), setSel(r.uid))} className="w-full text-left flex items-center gap-3 px-4 py-3 active:bg-sunk">
                  <span className={cx('w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 text-[15px] font-bold', isPremium(r.ent, now) ? 'bg-gold/15 text-gold' : 'bg-sunk text-muted')}>{(r.name || r.email || '?').slice(0, 1).toUpperCase()}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[15px] font-semibold text-ink truncate">{r.name || r.email || 'No name'}</span>
                      {isPremium(r.ent, now) && <Crown size={13} className="text-gold shrink-0" />}
                      {r.ent.suspended && <Ban size={13} className="text-danger shrink-0" />}
                    </span>
                    <span className="block text-[12px] text-dim truncate">{r.email ?? r.uid}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-[13px] font-semibold text-ink num">{r.sessions}</span>
                    <span className="block text-[11px] text-dim">{ago(r.lastSeenAt, now)}</span>
                  </span>
                </button>
              ))}
            </Card>
            {list.length > SHOW && <p className="text-[12px] text-dim mt-2 text-center">Showing {SHOW} of {list.length}. Search to narrow it down, or export the CSV for everyone.</p>}
            <p className="text-[12px] text-dim mt-4 leading-snug">You see account summaries only. Nobody, including you, can read another person’s sets, weights or body data. To delete an account completely, use Firebase → Authentication.</p>
          </>
        )}
      </div>
      <UserSheet user={user} onClose={() => setSel(null)} onChange={update} />
    </>
  );
}

/** The shape of the stats and the user list while they load. */
function UsersLoading() {
  const late = useDelayed(true);
  return (
    <div role="status" aria-label="Loading users">
      <span className="sr-only">Loading users…</span>
      {late && (
        <div className="fade-in" aria-hidden>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <Card key={i} className="px-3 py-3">
                <Skeleton className="h-6 w-12 rounded-[8px]" />
                <Skeleton className="h-3 w-16 rounded-full mt-2" />
              </Card>
            ))}
          </div>
          <Card className="mt-3 px-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className={cx('py-3.5', i > 0 && 'border-t border-rule')}>
                <Skeleton className="h-4 w-40 rounded-full" />
                <Skeleton className="h-3 w-56 rounded-full mt-2" />
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Card className="px-3 py-3">
      <div className={cx('strong text-[22px] num', accent ? 'text-accent' : 'text-ink')}>{value.toLocaleString('en-IN')}</div>
      <div className="text-[12px] text-muted mt-0.5 leading-tight">{label}</div>
    </Card>
  );
}

function Weeks({ weeks }: { weeks: { start: number; count: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  return (
    <div className="flex items-end gap-1.5 h-[112px]">
      {weeks.map((w, i) => (
        <div key={w.start} className="flex-1 flex flex-col items-center justify-end h-full">
          <span className="text-[11px] font-semibold text-ink num mb-1">{w.count || ''}</span>
          <div className={cx('w-full rounded-[4px]', i === weeks.length - 1 ? 'bg-accent' : 'bg-accent/35')} style={{ height: `${Math.max(w.count ? 6 : 2, (w.count / max) * 72)}px` }} />
          <span className="text-[10px] text-dim mt-1.5 whitespace-nowrap">{new Date(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
        </div>
      ))}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-[14px] text-muted">{k}</span>
      <span className="text-[14px] font-semibold text-ink text-right truncate">{v}</span>
    </div>
  );
}

function UserSheet({ user, onClose, onChange }: { user: AccountRow | null; onClose: () => void; onChange: (uid: string, patch: Partial<AccountRow>) => void }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [ask, setAsk] = useState<null | 'suspend' | 'revoke'>(null);
  useEffect(() => {
    setNote(user?.note ?? '');
    setAsk(null);
  }, [user?.uid]);
  const now = Date.now();
  const e: Entitlement = user?.ent ?? FREE;
  const prem = isPremium(e, now);
  const acc = accessOf(e, now);
  const [accessNote, setAccessNote] = useState('');
  const [date, setDate] = useState('');
  useEffect(() => {
    setAccessNote('');
    setDate('');
  }, [user?.uid]);

  const apply = async (next: Omit<Entitlement, 'updatedAt'>, msg: string, sfx: 'levelUp' | 'remove' | 'toggleOn' | 'toggleOff') => {
    if (!user) return;
    setSaving(true);
    try {
      const ent = await writeEntitlement(user.uid, next, ADMIN_EMAIL);
      onChange(user.uid, { ent });
      play(sfx);
      toast(msg);
    } catch (err) {
      toast(errorText(err));
    }
    setSaving(false);
  };
  const act = async (a: AccessAction, msg: string, sfx: 'levelUp' | 'remove' | 'toggleOn' | 'toggleOff') => {
    if (!user) return;
    setSaving(true);
    try {
      const ent = await changeAccess(user.uid, user.name || user.email || 'User', e, a, accessNote);
      onChange(user.uid, { ent });
      setAccessNote('');
      play(sfx);
      toast(msg);
    } catch (err) {
      toast(errorText(err));
    }
    setSaving(false);
  };
  const lifetime = prem && e.until === null;

  return (
    <>
      <Sheet open={!!user} onOpenChange={(v) => !v && onClose()} title={user ? user.name || user.email || 'User' : ''} tall>
        {user && (
          <>
            <div className="text-[13px] text-dim -mt-1 mb-3 truncate">{user.email}</div>

            <Card tone="sunk" className="px-4 py-1 divide-y divide-rule">
              <Row k="Joined" v={user.createdAt ? fmtDate(user.createdAt) : '—'} />
              <Row k="Last opened" v={ago(user.lastSeenAt, now)} />
              <Row k="Sessions logged" v={String(user.sessions)} />
              <Row k="Last 7 days" v={`${user.sessionsWeek} session${user.sessionsWeek === 1 ? '' : 's'}`} />
              <Row k="Last session" v={user.lastSessionAt ? fmtDate(user.lastSessionAt) : 'none yet'} />
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[14px] text-muted">Device</span>
                <span className="text-[14px] font-semibold text-ink flex items-center gap-1.5">
                  {user.platform === 'desktop' ? <Monitor size={15} /> : <Smartphone size={15} />}
                  {({ ios: 'iPhone', android: 'Android', desktop: 'Computer' } as Record<string, string>)[user.platform] ?? 'Other'}
                  {user.installed ? ', installed' : ', browser'}
                </span>
              </div>
              <Row k="App version" v={user.version || '—'} />
            </Card>

            <Label className="mt-6 mb-2">Premium</Label>
            <Card tone="sunk" className="p-4">
              <div className="flex items-center gap-2">
                <Crown size={18} className={prem ? 'text-gold' : 'text-dim'} />
                <span className="text-[15px] font-semibold text-ink">{planText(e, now)}</span>
              </div>
              <div className="text-[13px] text-dim mt-1">
                {acc.label}
                {acc.daysLeft !== null && acc.active ? ` · ${acc.daysLeft} day${acc.daysLeft === 1 ? '' : 's'} left` : ''}
                {e.startedAt ? ` · since ${fmtDate(e.startedAt)}` : ''}
              </div>
              <div className="text-[12.5px] font-semibold text-muted mt-4 mb-2">Grant</div>
              <div className="grid grid-cols-3 gap-2">
                <Button size="sm" disabled={saving} onClick={() => act({ kind: 'grant', days: 30 }, 'Premium: 30 days', 'levelUp')}>
                  30 days
                </Button>
                <Button size="sm" disabled={saving} onClick={() => act({ kind: 'grant', days: 365 }, 'Premium: 365 days', 'levelUp')}>
                  365 days
                </Button>
                <Button size="sm" kind="gold" disabled={saving || lifetime} onClick={() => act({ kind: 'grant', days: null }, 'Lifetime Access on', 'levelUp')}>
                  Lifetime
                </Button>
              </div>
              {prem && e.until !== null && (
                <>
                  <div className="text-[12.5px] font-semibold text-muted mt-4 mb-2">Extend</div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" disabled={saving} onClick={() => act({ kind: 'extend', days: 7 }, '+7 days', 'levelUp')}>
                      +7 days
                    </Button>
                    <Button size="sm" disabled={saving} onClick={() => act({ kind: 'extend', days: 30 }, '+30 days', 'levelUp')}>
                      +30 days
                    </Button>
                  </div>
                </>
              )}
              <div className="text-[12.5px] font-semibold text-muted mt-4 mb-2">Set an end date</div>
              <div className="flex gap-2">
                <input type="date" value={date} onChange={(ev) => setDate(ev.target.value)} aria-label="Premium end date" className="flex-1 min-w-0 h-10 px-3 rounded-[10px] bg-surface border border-rule text-[14px] text-ink outline-none focus:border-accent" />
                <Button
                  size="sm"
                  disabled={saving || !date || new Date(`${date}T23:59:59`).getTime() <= now}
                  onClick={() => act({ kind: 'set-date', until: new Date(`${date}T23:59:59`).getTime() }, `Premium until ${fmtDate(new Date(`${date}T23:59:59`).getTime())}`, 'levelUp')}
                >
                  Set
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4">
                {e.status === 'paused' ? (
                  <Button size="sm" disabled={saving} onClick={() => act({ kind: 'unpause' }, 'Premium unpaused', 'toggleOn')}>
                    Unpause
                  </Button>
                ) : (
                  <Button size="sm" kind="ghost" disabled={saving || !prem} onClick={() => act({ kind: 'pause' }, 'Premium paused', 'toggleOff')}>
                    Pause
                  </Button>
                )}
                {e.status === 'expired' ? (
                  <Button size="sm" disabled={saving || (e.kind !== 'lifetime' && (e.until === null || e.until <= now))} onClick={() => act({ kind: 'reactivate' }, 'Premium back on', 'toggleOn')}>
                    Reactivate
                  </Button>
                ) : (
                  <Button size="sm" kind="ghost" disabled={saving || e.plan !== 'premium'} onClick={() => setAsk('revoke')}>
                    Revoke
                  </Button>
                )}
              </div>
              <input value={accessNote} onChange={(ev) => setAccessNote(ev.target.value.slice(0, 200))} placeholder="Note for the audit log (optional)" aria-label="Note for the audit log" className="mt-3 w-full h-10 px-3 rounded-[10px] bg-surface border border-rule text-[14px] text-ink placeholder:text-dim outline-none focus:border-accent" />
            </Card>

            <Label className="mt-6 mb-2">Cloud backup</Label>
            <Card tone="sunk" className="p-4">
              <div className="text-[14px] text-muted leading-snug">{e.suspended ? 'Paused. This person can still use the app on their phone, but nothing they change backs up.' : 'Active. Pausing stops their cloud backup. It doesn’t delete anything.'}</div>
              {e.suspended ? (
                <Button className="w-full mt-3" disabled={saving} onClick={() => apply({ ...e, suspended: false }, 'Account restored', 'toggleOn')}>
                  Restore account
                </Button>
              ) : (
                <Button kind="danger" className="w-full mt-3" disabled={saving} onClick={() => setAsk('suspend')}>
                  <Ban size={16} /> Pause account
                </Button>
              )}
            </Card>

            <Label className="mt-6 mb-2">Private note</Label>
            <textarea
              value={note}
              onChange={(ev) => setNote(ev.target.value.slice(0, 1000))}
              rows={3}
              aria-label="Private note"
              placeholder="Only you can see this"
              className="w-full px-4 py-3 rounded-[12px] bg-sunk border border-rule text-[15px] text-ink placeholder:text-dim outline-none focus:border-accent resize-none"
            />
            <div className="flex gap-2 mt-2">
              <Button
                size="sm"
                disabled={saving || note === user.note}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await writeNote(user.uid, note);
                    onChange(user.uid, { note });
                    toast('Note saved');
                  } catch (err) {
                    toast(errorText(err));
                  }
                  setSaving(false);
                }}
              >
                Save note
              </Button>
              <Button size="sm" kind="ghost" onClick={() => navigator.clipboard?.writeText(user.uid).then(() => toast('User ID copied'), () => toast(user.uid))}>
                <Copy size={15} /> Copy user ID
              </Button>
            </div>
          </>
        )}
      </Sheet>
      <Confirm
        open={!!user && ask === 'suspend'}
        onOpenChange={(v) => !v && setAsk(null)}
        title="Pause this account?"
        body="Their app keeps working on their phone, but their changes stop backing up until you restore it. Nothing is deleted."
        confirm="Pause"
        danger
        onConfirm={() => apply({ ...e, suspended: true }, 'Account paused', 'toggleOff')}
      />
      <Confirm
        open={!!user && ask === 'revoke'}
        onOpenChange={(v) => !v && setAsk(null)}
        title="Revoke Premium?"
        body="They go back to Free straight away, Lifetime included. Their training data stays, and you can reactivate it later."
        confirm="Revoke"
        danger
        onConfirm={() => act({ kind: 'revoke' }, 'Premium revoked', 'remove')}
      />
    </>
  );
}
