/**
 * ANVIL Premium in the app: the plans sheet and UPI payment screen, the lock on Premium features,
 * the "ends soon" notice and the You tab's Premium section.
 *
 * What's Premium is decided by the entitlement (store/account.ts); the rules and the Spotr worker
 * enforce it on the server. Features that run only on the phone (camera counting, charts) can only
 * be locked here, in the app.
 */
import { useEffect, useState } from 'react';
import { Check, ChevronRight, Copy, Crown, Lock, RefreshCcw, ShieldCheck, Smartphone, X } from 'lucide-react';
import { accessOf, checkUtr, pitchOf, planIsKnown, FREE_HISTORY_DAYS, FREE_TEMPLATES, fmtDate, formatINR, getPlan, NOTICE_DAYS, PAID_PLANS, PAY_UPI_ID, pickedPlan, pickPlan, PLANS, TRIAL_DAYS, upiLinkFor, usePlan, CHAT_PER_DAY, type PaidPlan } from '../store/account';
import { startTrial, submitPayment, trialAvailable, useMyPayments, type Payment } from '../store/billing';
import { onAuth, type AuthUser } from '../store/sync';
import { alive, getState, subscribe } from '../store/store';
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
  { title: 'Spotr photo check for food and physique, unlimited (paid plans)', free: 'Not included' },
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

/** Paid Premium (not the free trial): Spotr photo check. Otherwise the plans open and it's false. */
export function requirePaid(reason: string): boolean {
  const a = accessOf(getPlan());
  if (a.kind === 'paid' || a.kind === 'lifetime') return true;
  openPaywall(a.kind === 'trial' ? `${reason} It comes with a paid plan, not the free trial.` : reason);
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

// ---------- plan cards (the paywall, the plan choice and the pricing page) ----------

/**
 * One plan, presented the way people compare plans: the price, the day rate, what it saves
 * against Monthly (struck through) and a badge. The most popular plan gets a slowly turning
 * border; the chosen one a solid ring. Every number comes from PLANS, so nothing is invented.
 */
export function PlanCard({ id, on, onPick, cta }: { id: PaidPlan | 'trial' | 'free'; on: boolean; onPick?: () => void; cta?: React.ReactNode }) {
  const paid = id !== 'trial' && id !== 'free';
  const p = paid ? PLANS[id] : null;
  const pitch = paid ? pitchOf(id) : null;
  const hot = id === 'quarterly';
  const badge = id === 'trial' ? 'START HERE' : pitch?.badge;
  const title = id === 'trial' ? `${TRIAL_DAYS}-day free trial` : id === 'free' ? 'Free' : p!.name;
  const Tag = onPick ? 'button' : 'div';
  return (
    <Tag
      {...(onPick ? { type: 'button' as const, role: 'radio', 'aria-checked': on, onClick: () => (play('select'), onPick()) } : {})}
      className={cx('pc', hot && 'pc-hot', on && 'is-on', id === 'free' && 'pc-quiet')}
    >
      {badge && <span className={cx('pc-badge', hot && 'pc-badge-hot')}>{badge}</span>}
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[16px] font-bold text-ink">{title}</span>
          <span className="flex items-baseline gap-2 mt-1">
            <span className={cx('font-extrabold text-ink num tracking-[-0.02em]', id === 'free' ? 'text-[20px]' : 'text-[26px]')}>{id === 'trial' || id === 'free' ? '₹0' : formatINR(p!.price)}</span>
            {pitch?.was && <span className="text-[14px] text-dim line-through num">{formatINR(pitch.was)}</span>}
            <span className="text-[13px] text-muted">{id === 'trial' ? 'today' : id === 'free' ? 'forever' : p!.period}</span>
          </span>
        </span>
        {onPick && <span className={cx('pc-dot', on && 'is-on')} aria-hidden />}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
        {pitch?.perDay && <span className="text-[13px] font-semibold text-ink num">{formatINR(pitch.perDay)} a day</span>}
        {pitch?.savePct ? <span className="pc-save num">Save {pitch.savePct}%</span> : null}
        <span className="text-[13px] text-muted">{id === 'trial' ? 'Every Premium feature except photo check. No payment, no auto-charge.' : id === 'free' ? 'Log every set. No Spotr chat or Premium features.' : pitch!.line}</span>
      </span>
      {cta}
    </Tag>
  );
}

/** The three paid plans, 3 months chosen by default (the middle, most popular one). */
export function PlanCards({ value, onPick }: { value: PaidPlan | null; onPick: (p: PaidPlan) => void }) {
  return (
    <div className="flex flex-col gap-3 pt-2" role="radiogroup" aria-label="Plans">
      {PAID_PLANS.map((id) => (
        <PlanCard key={id} id={id} on={value === id} onPick={() => onPick(id)} />
      ))}
    </div>
  );
}

/** Three short reasons to trust paying: honest, no invented numbers. */
export function TrustLine({ className }: { className?: string }) {
  return (
    <div className={cx('flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[12.5px] text-dim', className)}>
      <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} /> Pay by UPI, checked by hand</span>
      <span className="inline-flex items-center gap-1.5"><RefreshCcw size={13} /> No auto-renewal</span>
      <span className="inline-flex items-center gap-1.5"><Lock size={13} /> Your logs stay free</span>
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
          <PlanCards value={pick} onPick={setPick} />
          <Button kind="primary" size="lg" className="w-full mt-4" disabled={a.kind === 'lifetime'} onClick={() => (user ? setStep('pay') : (pickPlan(pick), close(), setUI({ tab: 'you' }), toast('Sign in, then pay. Your plan is saved.')))}>
            {user ? `Get ${PLANS[pick].name} · ${formatINR(PLANS[pick].price)}` : 'Sign in to continue'}
          </Button>
          <TrustLine className="mt-3" />
          {pending && (
            <button onClick={() => setStep('status')} className="w-full mt-3 text-[13.5px] font-semibold text-accent-ink">
              A payment is being verified. See it
            </button>
          )}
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
      markDecided(user.uid);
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

// ---------- the plan choice, once per account ----------

const decidedKey = (uid: string) => `anvil:planChoice:${uid}`;
function decided(uid: string): boolean {
  try {
    return localStorage.getItem(decidedKey(uid)) === '1';
  } catch {
    return true;
  }
}
export function markDecided(uid: string) {
  try {
    localStorage.setItem(decidedKey(uid), '1');
  } catch {}
}

type Choice = 'trial' | PaidPlan | 'free';

/**
 * Right after a new account signs in (and has finished setting up), a full screen asks it to
 * choose: the 7-day free trial, a paid plan, or Free. It comes back on the next launch until a
 * choice sticks (the trial started, a payment sent, or Free picked).
 */
export function PlanChoice() {
  const user = useAuthUser();
  const plan = usePlan();
  const onboarded = useStoreOnboarded();
  const pays = useMyPayments();
  const [hidden, setHidden] = useState(false);
  const paying = useUI((u) => !!u.paywall);
  const [trial, setTrial] = useState<boolean | null>(null);
  const [pick, setPick] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const show = !!user && onboarded && !hidden && !paying && planIsKnown() && !plan.premium && plan.status !== 'paused' && !plan.suspended && !pays.some((p) => p.status === 'pending') && !decided(user.uid);

  useEffect(() => {
    if (!show || !user) return;
    let live = true;
    void trialAvailable(user).then((t) => {
      if (!live) return;
      setTrial(t);
      setPick((p) => p ?? (t ? 'trial' : 'quarterly'));
    });
    return () => void (live = false);
  }, [show, user?.uid]);
  if (!show || !user) return null;

  const go = async () => {
    if (!pick) return;
    if (pick === 'free') {
      markDecided(user.uid);
      play('select');
      setHidden(true);
      return;
    }
    if (pick === 'trial') {
      setBusy(true);
      try {
        await startTrial(user);
        markDecided(user.uid);
        play('levelUp');
        toast(`${TRIAL_DAYS} days of Premium are on`);
        setHidden(true);
      } catch (e: any) {
        toast(e?.message ?? 'Couldn’t start the trial.');
        setTrial(false);
        setPick('quarterly');
      }
      setBusy(false);
      return;
    }
    // a paid plan: pay now; if they leave without paying, this screen comes back next time
    setHidden(true);
    openPaywall(null, pick);
  };

  return <ChoiceScreen trial={trial} verified={user.emailVerified} pick={pick} onPick={setPick} busy={busy} onGo={go} />;
}

/** The plan choice screen itself (what it shows; PlanChoice decides when and what happens). */
export function ChoiceScreen({ trial, verified, pick, onPick, busy, onGo }: { trial: boolean | null; verified: boolean; pick: Choice | null; onPick: (c: Choice) => void; busy: boolean; onGo: () => void }) {
  const label = pick === 'trial' ? `Start ${TRIAL_DAYS}-day free trial` : pick === 'free' ? 'Continue with Free' : pick ? `Continue with ${PLANS[pick].name}` : 'Choose a plan';
  return (
    <div className="fixed inset-0 z-[70] bg-ground flex flex-col fade-in" role="dialog" aria-modal="true" aria-label="Choose your plan">
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-safe">
        <div className="mx-auto max-w-[460px] pt-8 pb-6">
          <h1 className="display text-[30px] leading-tight text-ink">Train with a coach who knows every set.</h1>
          <p className="text-[15px] text-muted mt-2 leading-relaxed">Premium adds Spotr, your AI coach, camera rep counting and the full picture of your progress. Logging stays free, always.</p>
          <div className="mt-7 flex flex-col gap-3" role="radiogroup" aria-label="Plans">
            {trial && verified && <PlanCard id="trial" on={pick === 'trial'} onPick={() => onPick('trial')} />}
            {trial && !verified && <p className="text-[13px] text-muted rounded-[14px] bg-sunk px-4 py-3">Verify your email to unlock the {TRIAL_DAYS}-day free trial.</p>}
            {PAID_PLANS.map((id) => (
              <PlanCard key={id} id={id} on={pick === id} onPick={() => onPick(id)} />
            ))}
            <PlanCard id="free" on={pick === 'free'} onPick={() => onPick('free')} />
          </div>
          <TrustLine className="mt-5" />
        </div>
      </div>
      <div className="shrink-0 px-5 pt-3 bg-ground" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
        <div className="mx-auto max-w-[460px]">
          <Button kind="primary" size="lg" className="w-full" disabled={!pick || busy} onClick={onGo}>
            {busy ? 'Starting…' : label}
          </Button>
        </div>
      </div>
    </div>
  );
}

function useStoreOnboarded(): boolean {
  const [v, setV] = useState(() => getState().profile.onboarded);
  useEffect(() => subscribe(() => setV(getState().profile.onboarded)), []);
  return v;
}

// ---------- You → Settings: one row, with the details a tap away ----------

const PAY_STATUS: Record<Payment['status'], string> = { pending: 'Verification pending', approved: 'Approved', rejected: 'Rejected' };

function summary(a: ReturnType<typeof accessOf>): string {
  if (a.kind === 'lifetime') return 'Lifetime Access';
  if (a.kind === 'trial' || a.kind === 'paid') return `${a.label} · ${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'} left`;
  if (a.kind === 'paused') return 'Paused';
  if (a.kind === 'ended') return 'Ended · renew to unlock';
  return 'Free';
}

export function PremiumRow() {
  const user = useAuthUser();
  const e = usePlan();
  const a = accessOf(e);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="w-full flex items-center justify-between gap-3 min-h-[54px] py-2 text-left" onClick={() => (play('select'), user ? setOpen(true) : openPaywall())}>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
            Premium {a.active && <Crown size={14} className="text-gold" />}
          </span>
          <span className="block text-[13px] text-dim mt-0.5 truncate">{user ? summary(a) : `Free · sign in for the ${TRIAL_DAYS}-day trial`}</span>
        </span>
        <ChevronRight size={20} className="text-dim shrink-0" />
      </button>
      {user && <SubscriptionSheet open={open} onOpenChange={setOpen} />}
    </>
  );
}

function SubscriptionSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const e = usePlan();
  const a = accessOf(e);
  const pays = useMyPayments();
  const [history, setHistory] = useState(false);
  const pending = pays.find((p) => p.status === 'pending');
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Premium">
      <div className="flex items-center gap-3">
        <span className={cx('w-11 h-11 rounded-[13px] flex items-center justify-center shrink-0', a.active ? 'bg-gold/15 text-gold' : 'bg-sunk text-dim')}>
          <Crown size={20} />
        </span>
        <span className="min-w-0">
          <span className="block text-[17px] font-bold text-ink">{a.kind === 'free' ? 'Free' : a.label}</span>
          <span className="block text-[13.5px] text-muted">{summary(a)}</span>
        </span>
      </div>
      {a.kind !== 'free' && (
        <div className="mt-4 rounded-[14px] bg-sunk divide-y divide-rule px-4">
          {e.startedAt && <Line k="Started" v={fmtDate(e.startedAt)} />}
          <Line k="Ends" v={a.kind === 'lifetime' ? 'Never' : a.endsAt ? fmtDate(a.endsAt) : '—'} />
        </div>
      )}
      {pending && <p className="mt-3 text-[13px] text-muted leading-snug">A payment of {formatINR(pending.amount)} is being verified. Premium switches on once it’s approved.</p>}
      {a.kind !== 'lifetime' && (
        <Button kind="primary" className="w-full mt-4" onClick={() => (onOpenChange(false), setTimeout(() => openPaywall(), 250))}>
          {a.active ? 'Renew or upgrade' : 'Choose a plan'}
        </Button>
      )}
      {pays.length > 0 && (
        <button onClick={() => (play('select'), setHistory(true))} className="mt-2 w-full flex items-center justify-between min-h-[50px] text-left">
          <span className="text-[15px] font-medium text-ink">Payment history</span>
          <ChevronRight size={20} className="text-dim" />
        </button>
      )}
      <Sheet open={history} onOpenChange={setHistory} title="Payment history">
        <ul className="divide-y divide-rule -mx-1">
          {pays.map((p) => (
            <li key={p.utr} className="py-3 px-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14.5px] font-semibold text-ink">
                  {PLANS[p.plan].name} · {formatINR(p.amount)}
                </span>
                <span className={cx('text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0', p.status === 'approved' ? 'bg-food/15 text-food' : p.status === 'rejected' ? 'bg-danger/15 text-danger' : 'bg-gold/15 text-gold')}>{PAY_STATUS[p.status]}</span>
              </div>
              <div className="text-[12.5px] text-dim num mt-0.5">
                UTR {p.utr} · {p.submittedAt ? fmtDate(p.submittedAt) : 'just now'}
              </div>
              {p.status === 'rejected' && p.note && <div className="text-[12.5px] text-danger mt-0.5 leading-snug">{p.note}</div>}
            </li>
          ))}
        </ul>
      </Sheet>
    </Sheet>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-[14px] text-muted">{k}</span>
      <span className="text-[14px] font-semibold text-ink num">{v}</span>
    </div>
  );
}
