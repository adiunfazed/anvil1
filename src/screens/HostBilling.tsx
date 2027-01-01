/**
 * Host → Subscriptions & Payments, inside the Admin panel: overview counts, payment requests
 * (filter, search, open one, approve or reject) and the audit log. Managing one person's access
 * (grant, extend, set a date, pause, revoke, reactivate) lives in their user sheet.
 */
import { useEffect, useMemo, useState } from 'react';
import { Check, History, Search, X } from 'lucide-react';
import { accessOf, FREE, fmtDate, formatINR, PLANS, planText, type AccountRow, type Entitlement } from '../store/account';
import { loadAdminLog, loadPayments, reviewPayment, type LogEntry, type Payment, type PayStatus } from '../store/billing';
import { Button, Card, cx, Label, Segmented, Sheet, TextInput, toast } from '../ui/kit';
import { play } from '../ui/sound';

type Filter = PayStatus | 'all';

const STATUS: Record<PayStatus, { text: string; cls: string }> = {
  pending: { text: 'Pending', cls: 'bg-gold/15 text-gold' },
  approved: { text: 'Approved', cls: 'bg-food/15 text-food' },
  rejected: { text: 'Rejected', cls: 'bg-danger/15 text-danger' },
};

const when = (t: number | null) => (t ? `${fmtDate(t)}, ${new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : 'just now');

export function Subscriptions({ rows, onEnt, errorText }: { rows: AccountRow[]; onEnt: (uid: string, ent: Entitlement) => void; errorText: (e: any) => string }) {
  const [pays, setPays] = useState<Payment[] | null>(null);
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('pending');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Payment | null>(null);
  const [showLog, setShowLog] = useState(false);
  const now = Date.now();

  const load = async () => {
    setErr(null);
    try {
      const [p, l] = await Promise.all([loadPayments(), loadAdminLog()]);
      setPays(p);
      setLog(l);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  // loaded with the panel and again when it's refreshed (a new user list), not on every edit
  useEffect(() => {
    void load();
  }, [rows.length]);

  const counts = useMemo(() => {
    const acc = rows.map((r) => accessOf(r.ent, now));
    return {
      registered: rows.length,
      paid: acc.filter((a) => a.kind === 'paid').length,
      trials: acc.filter((a) => a.kind === 'trial').length,
      pending: pays?.filter((p) => p.status === 'pending').length ?? 0,
      free: acc.filter((a) => a.kind === 'free' || a.kind === 'ended' || a.kind === 'paused').length,
      lifetime: acc.filter((a) => a.kind === 'lifetime').length,
    };
  }, [rows, pays]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (pays ?? []).filter((p) => (filter === 'all' || p.status === filter) && (!t || p.utr.includes(t) || p.name.toLowerCase().includes(t) || p.email.toLowerCase().includes(t)));
  }, [pays, filter, q]);

  const entOf = (uid: string) => rows.find((r) => r.uid === uid)?.ent ?? FREE;

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between mb-2 px-0.5">
        <h2 className="strong text-[17px] text-ink">Subscriptions & Payments</h2>
        <button onClick={() => (play('select'), setShowLog(true))} className="text-[13px] font-semibold text-accent-ink flex items-center gap-1">
          <History size={14} /> Audit log
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Count label="Registered" value={counts.registered} />
        <Count label="Active paid" value={counts.paid} />
        <Count label="On trial" value={counts.trials} />
        <Count label="Pending" value={counts.pending} hot={counts.pending > 0} />
        <Count label="Free or ended" value={counts.free} />
        <Count label="Lifetime" value={counts.lifetime} />
      </div>

      {err && <p className="mt-3 text-[13px] text-danger leading-snug">{err}</p>}

      <div className="mt-3 relative">
        <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim pointer-events-none" />
        <TextInput value={q} onChange={setQ} placeholder="Search UTR, name or email" className="pl-10" label="Search payments" />
      </div>
      <Segmented
        className="mt-2"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'pending', label: 'Pending' },
          { value: 'approved', label: 'Approved' },
          { value: 'rejected', label: 'Rejected' },
          { value: 'all', label: 'All' },
        ]}
      />
      <Card className="mt-2 divide-y divide-rule">
        {pays === null ? (
          <div className="p-4 text-[14px] text-dim">Loading payments…</div>
        ) : list.length === 0 ? (
          <div className="p-4 text-[14px] text-dim">{filter === 'pending' ? 'No payments waiting.' : 'Nothing here.'}</div>
        ) : (
          list.slice(0, 100).map((p) => (
            <button key={p.utr} onClick={() => (play('select'), setOpen(p))} className="w-full flex items-center gap-3 px-4 py-3 text-left">
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-ink truncate">{p.name || p.email}</span>
                <span className="block text-[12.5px] text-dim num truncate">
                  {PLANS[p.plan].name} · {formatINR(p.amount)} · {p.utr} · {when(p.submittedAt)}
                </span>
              </span>
              <span className={cx('text-[11.5px] font-bold px-2 py-1 rounded-full shrink-0', STATUS[p.status].cls)}>{STATUS[p.status].text}</span>
            </button>
          ))
        )}
      </Card>

      <ReviewSheet
        payment={open}
        ent={open ? entOf(open.uid) : FREE}
        onClose={() => setOpen(null)}
        onDone={(p, ent) => {
          setPays((ps) => ps?.map((x) => (x.utr === p.utr ? p : x)) ?? ps);
          if (ent) onEnt(p.uid, ent);
          setOpen(null);
          void loadAdminLog().then(setLog, () => {});
        }}
        errorText={errorText}
      />
      <Sheet open={showLog} onOpenChange={setShowLog} title="Audit log" tall>
        {!log?.length ? (
          <p className="text-[14px] text-dim">No actions yet.</p>
        ) : (
          <ul className="divide-y divide-rule -mx-1">
            {log.map((l) => (
              <li key={l.id} className="py-3 px-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[14.5px] font-semibold text-ink capitalize">{l.action.replace('-', ' ')}</span>
                  <span className="text-[12px] text-dim num shrink-0">{when(l.at)}</span>
                </div>
                <div className="text-[13px] text-muted mt-0.5 truncate">{l.name || l.uid}</div>
                <div className="text-[13px] text-dim mt-0.5 leading-snug [overflow-wrap:anywhere]">{l.detail}</div>
                <div className="text-[11.5px] text-dim mt-0.5">by {l.by}</div>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </section>
  );
}

function Count({ label, value, hot }: { label: string; value: number; hot?: boolean }) {
  return (
    <Card className="px-3 py-2.5">
      <div className={cx('strong text-[20px] num', hot ? 'text-gold' : 'text-ink')}>{value}</div>
      <div className="text-[11.5px] text-muted mt-0.5 leading-tight">{label}</div>
    </Card>
  );
}

function ReviewSheet({ payment: p, ent, onClose, onDone, errorText }: { payment: Payment | null; ent: Entitlement; onClose: () => void; onDone: (p: Payment, ent: Entitlement | null) => void; errorText: (e: any) => string }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setNote(''), [p?.utr]);
  const now = Date.now();
  const a = accessOf(ent, now);
  const review = async (approve: boolean) => {
    if (!p) return;
    setBusy(true);
    try {
      const next = await reviewPayment(p, approve, note, ent);
      play(approve ? 'levelUp' : 'remove');
      toast(approve ? 'Approved. Premium is on.' : 'Rejected. They’ll see your reason.');
      onDone({ ...p, status: approve ? 'approved' : 'rejected', reviewedAt: Date.now(), note: note.trim() || null }, next);
    } catch (e) {
      toast(errorText(e));
    }
    setBusy(false);
  };
  const Line = ({ k, v }: { k: string; v: string }) => (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-[14px] text-muted">{k}</span>
      <span className="text-[14px] font-semibold text-ink text-right [overflow-wrap:anywhere]">{v}</span>
    </div>
  );
  return (
    <Sheet open={!!p} onOpenChange={(v) => !v && onClose()} title="Payment" tall>
      {p && (
        <>
          <Card tone="sunk" className="px-4 py-1 divide-y divide-rule">
            <Line k="Name" v={p.name || '—'} />
            <Line k="Email" v={p.email} />
            <Line k="Plan" v={`${PLANS[p.plan].name} · ${formatINR(p.amount)}`} />
            <Line k="Length" v={p.days ? `${p.days} days` : 'Lifetime'} />
            <Line k="UTR" v={p.utr} />
            <Line k="Sent" v={when(p.submittedAt)} />
            <Line k="Status" v={STATUS[p.status].text} />
            {p.reviewedAt && <Line k="Reviewed" v={`${when(p.reviewedAt)}${p.reviewedBy ? ` by ${p.reviewedBy}` : ''}`} />}
            {p.note && <Line k="Reason" v={p.note} />}
          </Card>
          <Label className="mt-5 mb-2">Their access now</Label>
          <Card tone="sunk" className="px-4 py-3">
            <div className="text-[15px] font-semibold text-ink">{planText(ent, now)}</div>
            <div className="text-[13px] text-dim mt-0.5">{a.active && a.daysLeft !== null ? `${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'} left. Approving adds ${p.days ? `${p.days} days on top` : 'Lifetime'}.` : p.days ? `Approving gives ${p.days} days from now.` : 'Approving gives Lifetime Access.'}</div>
          </Card>
          {p.status === 'pending' ? (
            <>
              <p className="mt-5 text-[13px] text-dim leading-snug">Check that {formatINR(p.amount)} with UTR {p.utr} reached your UPI account before approving.</p>
              <input value={note} onChange={(ev) => setNote(ev.target.value.slice(0, 300))} placeholder="Reason, if rejecting (they’ll see it)" aria-label="Reason" className="mt-3 w-full h-11 px-3.5 rounded-[12px] bg-sunk border border-rule text-[14.5px] text-ink placeholder:text-dim outline-none focus:border-accent" />
              <div className="grid grid-cols-2 gap-2 mt-3">
                <Button kind="danger" disabled={busy} onClick={() => review(false)}>
                  <X size={16} /> Reject
                </Button>
                <Button kind="primary" disabled={busy} onClick={() => review(true)}>
                  <Check size={16} strokeWidth={2.6} /> Approve & switch on
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-5 text-[13px] text-dim">This payment has been reviewed. A payment is reviewed once.</p>
          )}
        </>
      )}
    </Sheet>
  );
}
