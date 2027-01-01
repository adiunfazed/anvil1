/**
 * ANVIL Premium in the app: the plans sheet and UPI payment screen, the lock on Premium features,
 * the "ends soon" notice and the You tab's Premium section.
 *
 * What's Premium is decided by the entitlement (store/account.ts); the rules and the Spotr worker
 * enforce it on the server. Features that run only on the phone (camera counting, charts) can only
 * be locked here, in the app.
 */
import { useEffect, useState } from 'react';
import { Check, ChevronRight, Copy, Crown, Lock, Smartphone, X } from 'lucide-react';
import { accessOf, checkUtr, FREE_HISTORY_DAYS, FREE_TEMPLATES, fmtDate, formatINR, getPlan, NOTICE_DAYS, PAID_PLANS, PAY_UPI_ID, pickedPlan, pickPlan, PLANS, TRIAL_DAYS, upiLinkFor, usePlan, CHAT_PER_DAY, type PaidPlan } from '../store/account';
import { submitPayment, useMyPayments, type Payment } from '../store/billing';
import { onAuth, type AuthUser } from '../store/sync';
import { alive, getState } from '../store/store';
import { isNative } from '../store/native';
import { Button, Card, cx, Sheet, toast } from './kit';
import { play } from './sound';
import { getUI, setUI, useUI } from './uiState';

// ---------- who, and what they have ----------

let authUser: AuthUser | null = null;
onAuth((u) => (authUser = u));

export function useAuthUser(): AuthUser | null {
  const [u, setU] = useState<AuthUser | null>(authUser);
  useEffect(() => onAuth(setU), []);
  return u;
}

/** The Premium features, in the words the app uses. Only ones the app really has. */
export const PREMIUM_FEATURES: { title: string; free: string }[] = [
  { title: `Spotr chat, your AI coach (${CHAT_PER_DAY} messages a day)`, free: 'Spotr’s tips' },
  { title: 'Hands-free: your camera counts the reps', free: 'Count by hand' },
  { title: 'All-time history', free: `Last ${FREE_HISTORY_DAYS} days` },
  { title: 'Est. 1RM and volume trends, stall alerts', free: 'Best sets and records' },
  { title: 'Unlimited saved workouts', free: `${FREE_TEMPLATES} workouts` },
  { title: 'Body measurement charts and progress photos', free: 'Log weight and measurements' },
];

/** Open the plans. Never call it in the middle of a set. */
export function openPaywall(reason: string | null = null, plan: PaidPlan | null = null) {
  play('select');
  setUI({ paywall: { reason, plan } });
}

/** True when the user has Premium; otherwise opens the plans (with why) and returns false. */
export function requirePremium(reason: string): boolean {
  if (accessOf(getPlan()).active) return true;
  openPaywall(reason);
  return false;
}

/** Free keeps FREE_TEMPLATES saved workouts: true if `n` more fit, otherwise the plans open. */
export function canAddTemplates(n = 1): boolean {
  if (accessOf(getPlan()).active) return true;
  if (alive(getState().templates).length + n <= FREE_TEMPLATES) return true;
  openPaywall(`Free keeps ${FREE_TEMPLATES} saved workouts. Premium keeps as many as you like.`);
  return false;
}

// ---------- a locked feature, shown in place ----------

export function PremiumLock({ title, text, className }: { title: string; text: string; className?: string }) {
  const a = accessOf(usePlan());
  return (
    <Card className={cx('p-4 flex items-start gap-3', className)} onClick={() => openPaywall(text)}>
      <span className="w-9 h-9 rounded-[11px] bg-gold/15 text-gold flex items-center justify-center shrink-0">
        <Lock size={17} strokeWidth={2.4} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="block text-[13px] text-muted mt-0.5 leading-snug">{a.kind === 'ended' ? 'Your Premium ended. Renew to unlock.' : text}</span>
      </span>
      <ChevronRight size={19} className="text-dim shrink-0 mt-2" />
    </Card>
  );
}

/** The small crown on a locked entry point. */
export function PremiumBadge({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-gold/15 text-gold text-[10.5px] font-bold', className)} aria-label="Premium">
      <Crown size={11} strokeWidth={2.6} /> PRO
    </span>
  );
}

// ---------- plan cards (shared with the pricing page) ----------

export function PlanCards({ value, onPick }: { value: PaidPlan | null; onPick: (p: PaidPlan) => void }) {
  return (
    <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Plans">
      {PAID_PLANS.map((id) => {
        const p = PLANS[id];
        const on = value === id;
        return (
          <button key={id} role="radio" aria-checked={on} onClick={() => onPick(id)} className={cx('pm-plan btn relative w-full text-left rounded-[18px] border-2 px-4 py-3.5 transition-colors', on ? 'border-heat bg-heat/[0.07]' : 'border-rule bg-surface')}>
            {p.badge && <span className="absolute -top-2.5 right-4 h-5 px-2 rounded-full bg-heat text-on-heat text-[10.5px] font-bold tracking-[0.04em] flex items-center">{p.badge}</span>}
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[16px] font-bold text-ink">{p.name}</span>
              <span className="text-[19px] font-extrabold text-ink num">{formatINR(p.price)}</span>
            </span>
            <span className="flex items-baseline justify-between gap-3 mt-0.5">
              <span className="text-[13px] text-muted">{p.note}</span>
              <span className="text-[12px] text-dim shrink-0">{p.period}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- the plans and payment sheet ----------

const phone = () => isNative || /Android|iPhone|iPad/i.test(navigator.userAgent);

export function PremiumSheet() {
  const pw = useUI((u) => u.paywall);
  const user = useAuthUser();
  const plan = usePlan();
  const a = accessOf(plan);
  const pays = useMyPayments();
  const pending = pays.find((p) => p.status === 'pending') ?? null;
  const [pick, setPick] = useState<PaidPlan>('quarterly');
  const [step, setStep] = useState<'plans' | 'pay' | 'status'>('plans');
  const [sentUtr, setSentUtr] = useState<string | null>(null);

  useEffect(() => {
    if (!pw) return;
    if (pw.plan) {
      setPick(pw.plan);
      setStep('pay');
    } else setStep(pending ? 'status' : 'plans');
    setSentUtr(null);
  }, [pw]);

  const close = () => setUI({ paywall: null });
  const shown = sentUtr ? pays.find((p) => p.utr === sentUtr) ?? null : pending;

  return (
    <Sheet open={!!pw} onOpenChange={(v) => !v && close()} title={step === 'pay' ? 'Pay with UPI' : 'ANVIL Premium'} tall>
      {step === 'plans' && (
        <>
          {pw?.reason && <p className="text-[14px] text-muted leading-snug -mt-1 mb-3">{a.kind === 'ended' ? 'Your Premium ended. Renew to unlock.' : pw.reason}</p>}
          {a.active && (
            <Card tone="sunk" className="px-4 py-3 mb-3 flex items-center gap-2.5">
              <Crown size={17} className="text-gold shrink-0" />
              <span className="text-[14px] text-ink">
                {a.kind === 'lifetime' ? 'You have Lifetime Access.' : `${a.label}: ${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'} left. Paying now adds the days on top.`}
              </span>
            </Card>
          )}
          <ul className="flex flex-col gap-2 mb-4">
            {PREMIUM_FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-2.5 text-[14px] text-ink leading-snug">
                <Check size={16} strokeWidth={2.8} className="text-heat shrink-0 mt-[2px]" />
                {f.title}
              </li>
            ))}
          </ul>
          <PlanCards value={pick} onPick={(p) => (play('select'), setPick(p))} />
          <Button kind="primary" size="lg" className="w-full mt-4" disabled={a.kind === 'lifetime'} onClick={() => (user ? setStep('pay') : (pickPlan(pick), close(), setUI({ tab: 'you' }), toast('Sign in, then pay. Your plan is saved.')))}>
            {user ? `Continue with ${PLANS[pick].name}` : 'Sign in to continue'}
          </Button>
          {pending && (
            <button onClick={() => setStep('status')} className="w-full mt-3 text-[13.5px] font-semibold text-accent-ink">
              A payment is being verified. See it
            </button>
          )}
          <p className="text-[12px] text-dim mt-3 leading-snug">Logging, programs, records, backup and export stay free forever. If Premium ends, everything you logged stays.</p>
        </>
      )}
      {step === 'pay' && user && <PayForm plan={pick} user={user} onBack={() => setStep('plans')} onSent={(utr) => (setSentUtr(utr), setStep('status'))} />}
      {step === 'status' && <Status pay={shown} active={a.active} onAgain={() => setStep('pay')} onDone={close} />}
    </Sheet>
  );
}

export function PayForm({ plan, user, onBack, onSent }: { plan: PaidPlan; user: AuthUser; onBack: () => void; onSent: (utr: string) => void }) {
  const p = PLANS[plan];
  const [utr, setUtr] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const c = checkUtr(utr);
    if (!c.ok) return setErr(c.error);
    setBusy(true);
    setErr(null);
    try {
      await submitPayment(user, plan, c.utr);
      play('add');
      onSent(c.utr);
    } catch (e: any) {
      setErr(e?.message ?? 'Couldn’t send it. Try again.');
    }
    setBusy(false);
  };
  return (
    <div className="pm-pay">
      <button onClick={onBack} className="flex w-full items-center justify-between rounded-[16px] bg-sunk px-4 py-3 text-left">
        <span>
          <span className="block text-[15px] font-bold text-ink">{p.name}</span>
          <span className="block text-[12.5px] text-dim">{p.days ? `${p.days} days of Premium` : 'Lifetime Access'} · change</span>
        </span>
        <span className="text-[22px] font-extrabold text-ink num">{formatINR(p.price)}</span>
      </button>

      <div className="mt-4 flex flex-col items-center">
        <div className="rounded-[18px] bg-white p-3 shadow-[0_1px_4px_rgb(0_0_0/0.12)]">
          <img src="/upi-qr.png" alt={`UPI QR code for ${PAY_UPI_ID}`} width={196} height={196} className="block w-[196px] h-[196px]" />
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-[15px] font-semibold text-ink num">{PAY_UPI_ID}</span>
          <button
            onClick={() => navigator.clipboard?.writeText(PAY_UPI_ID).then(() => (play('select'), toast('UPI ID copied')), () => toast(PAY_UPI_ID))}
            className="btn h-8 px-2.5 rounded-full bg-sunk text-[12.5px] font-semibold text-ink flex items-center gap-1"
            aria-label="Copy UPI ID"
          >
            <Copy size={13} /> Copy
          </button>
        </div>
        {phone() && (
          <a href={upiLinkFor(plan)} className="btn mt-3 h-11 px-5 rounded-[12px] btn-primary text-[14.5px] font-bold flex items-center gap-2">
            <Smartphone size={16} /> Pay {formatINR(p.price)} in a UPI app
          </a>
        )}
      </div>

      <ol className="mt-5 flex flex-col gap-2">
        {[`Pay ${formatINR(p.price)} by scanning the QR or to the UPI ID.`, 'Find the 12-digit UTR (reference number) in your UPI app.', 'Type it below and send. We verify it and switch Premium on.'].map((t, i) => (
          <li key={i} className="flex items-start gap-3 text-[14px] text-ink leading-snug">
            <span className="w-6 h-6 rounded-full bg-sunk text-[12px] font-bold text-muted flex items-center justify-center shrink-0">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>

      <label className="block mt-5">
        <span className="block text-[13px] font-semibold text-muted mb-1.5">UTR / reference number</span>
        <input
          value={utr}
          onChange={(e) => (setUtr(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 16)), setErr(null))}
          inputMode="numeric"
          enterKeyHint="send"
          autoComplete="off"
          placeholder="12 digits"
          aria-invalid={!!err}
          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && void send()}
          className={cx('w-full h-12 px-4 rounded-[12px] bg-sunk border-2 text-[16px] font-semibold text-ink num tracking-[0.06em] placeholder:text-dim placeholder:tracking-normal outline-none', err ? 'border-danger' : 'border-transparent focus:border-accent')}
        />
        {err && <span className="block text-[13px] text-danger mt-1.5 leading-snug">{err}</span>}
      </label>
      <Button kind="primary" size="lg" className="w-full mt-4" disabled={busy} onClick={send}>
        {busy ? 'Sending…' : 'Submit payment'}
      </Button>
    </div>
  );
}

export function Status({ pay, active, onAgain, onDone }: { pay: Payment | null; active: boolean; onAgain: () => void; onDone: () => void }) {
  if (pay?.status === 'approved' || (!pay && active))
    return (
      <div className="text-center py-6">
        <span className="mx-auto w-14 h-14 rounded-full bg-food/15 text-food flex items-center justify-center">
          <Check size={28} strokeWidth={2.8} />
        </span>
        <p className="display text-[22px] text-ink mt-4">Premium is on</p>
        <p className="text-[14px] text-muted mt-1.5">Thanks for backing ANVIL. Everything Premium is unlocked.</p>
        <Button kind="primary" className="mt-6" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  if (pay?.status === 'rejected')
    return (
      <div className="py-4">
        <span className="w-12 h-12 rounded-full bg-danger/15 text-danger flex items-center justify-center">
          <X size={24} strokeWidth={2.6} />
        </span>
        <p className="text-[18px] font-bold text-ink mt-4">Payment not approved</p>
        <p className="text-[14px] text-muted mt-1.5 leading-snug">{pay.note ? `Reason: ${pay.note}` : 'We couldn’t match this payment.'}</p>
        <p className="text-[12.5px] text-dim mt-1 num">UTR {pay.utr}</p>
        <Button kind="primary" className="w-full mt-5" onClick={onAgain}>
          Send payment details again
        </Button>
      </div>
    );
  return (
    <div className="py-4">
      <span className="w-12 h-12 rounded-full bg-gold/15 text-gold flex items-center justify-center">
        <Check size={24} strokeWidth={2.6} />
      </span>
      <p className="text-[18px] font-bold text-ink mt-4">Payment submitted successfully.</p>
      <p className="text-[14px] text-muted mt-1.5 leading-snug">Your payment is awaiting verification. You will receive access once your payment is approved.</p>
      {pay && (
        <Card tone="sunk" className="mt-4 px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-semibold text-ink">{PLANS[pay.plan].name} · {formatINR(pay.amount)}</span>
            <span className="text-[11.5px] font-bold px-2 py-1 rounded-full bg-gold/15 text-gold">Verification pending</span>
          </div>
          <div className="text-[12.5px] text-dim mt-1 num">UTR {pay.utr}</div>
        </Card>
      )}
      <Button className="w-full mt-5" onClick={onDone}>
        Close
      </Button>
    </div>
  );
}

// ---------- after sign-in: the plan picked on the pricing page ----------

let pickWatch = false;
/** Called once at start-up: a plan chosen before signing in opens its payment screen right after. */
export function watchPickedPlan() {
  if (pickWatch) return;
  pickWatch = true;
  // came from the pricing page without an account: open where signing in is
  if (pickedPlan() && !authUser) setUI({ tab: 'you' });
  onAuth((u) => {
    if (!u) return;
    const p = pickedPlan();
    if (!p) return;
    pickPlan(null);
    if (p !== 'trial' && !getUI().paywall) setTimeout(() => setUI({ paywall: { reason: null, plan: p } }), 600);
  });
}

// ---------- notices ----------

/** Home: from NOTICE_DAYS before Premium ends, and while a payment is being verified. */
export function PremiumNotice({ className }: { className?: string }) {
  const user = useAuthUser();
  const a = accessOf(usePlan());
  const pays = useMyPayments();
  if (!user) return null;
  const pending = pays.some((p) => p.status === 'pending');
  if (pending)
    return (
      <Card className={cx('p-4 flex items-center gap-3', className)} onClick={() => openPaywall()}>
        <Crown size={18} className="text-gold shrink-0" />
        <span className="flex-1 text-[14px] text-ink leading-snug">Your payment is being verified. Premium switches on once it’s approved.</span>
        <ChevronRight size={18} className="text-dim" />
      </Card>
    );
  if ((a.kind === 'trial' || a.kind === 'paid') && a.daysLeft !== null && a.daysLeft <= NOTICE_DAYS)
    return (
      <Card className={cx('p-4 flex items-center gap-3', className)} onClick={() => openPaywall()}>
        <Crown size={18} className="text-gold shrink-0" />
        <span className="flex-1 text-[14px] text-ink leading-snug">
          {a.kind === 'trial' ? 'Your free trial' : 'Your Premium'} ends {a.daysLeft <= 1 ? 'today' : `in ${a.daysLeft} days`}. Renew to keep Spotr chat and the rest.
        </span>
        <span className="text-[13px] font-bold text-heat shrink-0">Renew</span>
      </Card>
    );
  return null;
}

// ---------- You → Premium ----------

const PAY_STATUS: Record<Payment['status'], string> = { pending: 'Verification pending', approved: 'Approved', rejected: 'Rejected' };

export function PremiumSection() {
  const user = useAuthUser();
  const e = usePlan();
  const a = accessOf(e);
  const pays = useMyPayments();
  if (!user) return null;
  const status = a.active ? (a.kind === 'trial' ? 'Free trial' : 'Active') : a.kind === 'paused' ? 'Paused' : a.kind === 'ended' ? 'Ended' : 'Free';
  return (
    <Card className="px-5 py-4 mt-3">
      <div className="flex items-center gap-2.5">
        <span className={cx('w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0', a.active ? 'bg-gold/15 text-gold' : 'bg-sunk text-dim')}>
          <Crown size={18} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[16px] font-bold text-ink">{a.kind === 'free' ? 'Free' : a.label}</span>
          <span className="block text-[13px] text-muted">{status}</span>
        </span>
        <Button size="sm" kind={a.active ? 'secondary' : 'primary'} disabled={a.kind === 'lifetime'} onClick={() => openPaywall()}>
          {a.active ? 'Renew or upgrade' : 'Choose a plan'}
        </Button>
      </div>
      {(e.startedAt || a.endsAt || a.daysLeft !== null) && a.kind !== 'free' && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Mini k="Started" v={e.startedAt ? fmtDate(e.startedAt) : '—'} />
          <Mini k="Ends" v={a.kind === 'lifetime' ? 'Never' : a.endsAt ? fmtDate(a.endsAt) : '—'} />
          <Mini k="Days left" v={a.kind === 'lifetime' ? '∞' : String(a.daysLeft ?? 0)} />
        </div>
      )}
      {a.kind === 'free' && <p className="text-[13px] text-dim mt-3 leading-snug">{`Every account gets a ${TRIAL_DAYS}-day free trial once, when it first signs in. Premium adds Spotr chat, hands-free counting, all-time history and more.`}</p>}
      {a.kind === 'trial' && <p className="text-[13px] text-dim mt-3 leading-snug">Your one free trial. Pay before it ends and the paid days are added on top.</p>}
      {pays.length > 0 && (
        <>
          <div className="text-[12.5px] font-semibold text-muted mt-4 mb-1.5">Payments</div>
          <ul className="divide-y divide-rule">
            {pays.map((p) => (
              <li key={p.utr} className="py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[14px] font-semibold text-ink">
                    {PLANS[p.plan].name} · {formatINR(p.amount)}
                  </span>
                  <span className={cx('text-[11px] font-bold px-2 py-0.5 rounded-full', p.status === 'approved' ? 'bg-food/15 text-food' : p.status === 'rejected' ? 'bg-danger/15 text-danger' : 'bg-gold/15 text-gold')}>{PAY_STATUS[p.status]}</span>
                </div>
                <div className="text-[12.5px] text-dim num mt-0.5">
                  UTR {p.utr} · {p.submittedAt ? fmtDate(p.submittedAt) : 'just now'}
                </div>
                {p.status === 'rejected' && p.note && <div className="text-[12.5px] text-danger mt-0.5 leading-snug">{p.note}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-[12px] bg-sunk px-2 py-2">
      <div className="text-[11px] text-dim">{k}</div>
      <div className="text-[13px] font-semibold text-ink num mt-0.5 truncate">{v}</div>
    </div>
  );
}
