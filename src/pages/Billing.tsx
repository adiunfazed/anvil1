/**
 * Paying for Rupya: plan cards, the UPI payment screen, payment status, and the subscription
 * summary in Settings. Access is only ever given by the host approving a payment; the database
 * rules check the plan's price and refuse anything else.
 */
import { ArrowLeft, BadgeCheck, Check, ChevronRight, CircleAlert, Clock, Copy, Crown, ExternalLink, Hourglass, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp, useReadyApp } from '../app/AppState';
import { BrandMark } from '../components/Brand';
import { UpiQr } from '../components/UpiQr';
import { useToast } from '../components/Toast';
import { Button } from '../components/ui';
import { SUPPORT_CONTACT } from '../config';
import type { PaymentRecord, Session, Shop } from '../data/types';
import { friendlyError, logError } from '../lib/errors';
import { formatDate } from '../lib/format';
import { NOTICE_DAYS, PAY_UPI_ID, PLANS, TRIAL_DAYS, accessOf, checkUtr, formatINR, isPaidPlan, pickPlan, pickedPlan, upiLinkFor, type PaidPlan } from '../lib/plans';

// ---------- after sign-up: open the payment screen for the plan picked on the pricing page ----------

const NEXT_KEY = 'rupya:pay-next';
export function goToPaymentAfterSetup(plan: PaidPlan) {
  try {
    sessionStorage.setItem(NEXT_KEY, plan);
  } catch {
    // not remembered: the plan can still be picked from Settings
  }
}
/** The plan to pay for next, once (cleared when read): chosen at sign-up, or on the pricing page while signed in. */
export function takePaymentAfterSetup(): PaidPlan | null {
  let v: string | null = null;
  try {
    v = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
  } catch {
    // ignore
  }
  if (isPaidPlan(v)) return v;
  const picked = pickedPlan();
  if (picked) pickPlan(null);
  return isPaidPlan(picked) ? picked : null;
}

// ---------- data ----------

export function usePayments(): PaymentRecord[] | null {
  const { backend, session } = useApp();
  const [list, setList] = useState<PaymentRecord[] | null>(null);
  const uid = session?.uid;
  useEffect(() => {
    if (!uid) return;
    return backend.subscribePayments(uid, setList, (err) => {
      logError('payments', err);
      setList([]);
    });
  }, [backend, uid]);
  return list;
}

// ---------- plan cards ----------

export const FEATURES = [
  'Unlimited entries, customers and WhatsApp updates',
  'Status links your customers can open',
  'Money due list with one-tap reminders',
  'UPI pay links for your customers',
  'Nova, the voice helper in Hindi and English',
  'Works on any phone or computer',
];

/** The essentials, in one quiet line, wherever someone is about to pay. */
export function PayTerms() {
  return (
    <p className="plan-terms">
      Full price, no extra charges · No auto-renewal · <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
    </p>
  );
}

type Choice = PaidPlan | 'trial';
const perDay = (p: PaidPlan) => `₹${Math.round(PLANS[p].price / PLANS[p].days)} a day`;
const threeMonthly = PLANS.monthly.price * 3;
const quarterSave = Math.round((1 - PLANS.quarterly.price / threeMonthly) * 100);
const lifetimeMonths = Math.round(PLANS.lifetime.price / PLANS.monthly.price);

function PlanCard({ id, on, current, onSelect }: { id: Choice; on: boolean; current?: PaidPlan | null; onSelect: () => void }) {
  const tag = id === 'trial' ? 'START HERE' : id === 'quarterly' ? 'MOST POPULAR' : id === 'lifetime' ? 'BEST VALUE' : null;
  let name: string;
  let price: string;
  let period: string;
  let foot: ReactNode;
  let was: string | null = null;
  if (id === 'trial') {
    name = `${TRIAL_DAYS}-day free trial`;
    price = '₹0';
    period = `for ${TRIAL_DAYS} days`;
    foot = 'Every feature. No payment needed.';
  } else if (id === 'monthly') {
    name = 'Monthly';
    price = formatINR(PLANS.monthly.price);
    period = 'per month';
    foot = (
      <>
        <b>{perDay('monthly')}</b> Pay month by month.
      </>
    );
  } else if (id === 'quarterly') {
    name = 'Quarterly';
    price = formatINR(PLANS.quarterly.price);
    was = formatINR(threeMonthly);
    period = 'for 3 months';
    foot = (
      <>
        <b>{perDay('quarterly')}</b> <span className="pk-save">Save {quarterSave}%</span> {formatINR(Math.round(PLANS.quarterly.price / 3))} a month, billed once.
      </>
    );
  } else {
    name = 'Lifetime';
    price = formatINR(PLANS.lifetime.price);
    period = 'one time';
    foot = `Pay once. Costs about the same as ${lifetimeMonths} months of Monthly.`;
  }
  return (
    <button type="button" role="radio" aria-checked={on} className={`pk-card${on ? ' is-on' : ''}${id === 'quarterly' ? ' pk-card--pop' : ''}`} onClick={onSelect}>
      {tag && <span className="pk-card__tag">{tag}</span>}
      <span className="pk-card__top">
        <span className="pk-card__name">
          {name}
          {current === id && <span className="pk-card__mine">Your plan</span>}
        </span>
        <span className="pk-radio" aria-hidden="true" />
      </span>
      <span className="pk-card__price">
        <b>{price}</b>
        {was && <s title="3 × Monthly">{was}</s>}
        <span>{period}</span>
      </span>
      <span className="pk-card__foot">{foot}</span>
    </button>
  );
}

/** Choose one plan (and, on the pricing page, the free trial), continue. */
export function PlanPicker({
  onPick,
  onTrial,
  current,
  initial,
  sticky,
}: {
  onPick: (plan: PaidPlan) => void;
  onTrial?: () => void;
  current?: PaidPlan | null;
  initial?: Choice | null;
  sticky?: boolean;
}) {
  const order: Choice[] = [...(onTrial ? (['trial'] as Choice[]) : []), 'monthly', 'quarterly', 'lifetime'];
  const [sel, setSel] = useState<Choice>(initial ?? current ?? 'quarterly');
  return (
    <section className="pk" aria-label="Choose a plan">
      <div className="pk__list" role="radiogroup" aria-label="Plans">
        {order.map((id) => (
          <PlanCard key={id} id={id} on={sel === id} current={current} onSelect={() => setSel(id)} />
        ))}
      </div>
      <div className={`pk__cta${sticky ? ' pk__cta--sticky' : ''}`}>
        <Button variant="primary" size="lg" block onClick={() => (sel === 'trial' ? onTrial?.() : onPick(sel))}>
          {sel === 'trial' ? 'Start free trial' : `Continue · ${formatINR(PLANS[sel].price)}`}
        </Button>
        <PayTerms />
      </div>
      {!onTrial && (
        <Link to="/pricing" className="pk__more">
          Compare plans
        </Link>
      )}
    </section>
  );
}

// ---------- payment screen ----------

function CopyUpi() {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(PAY_UPI_ID);
      toast.show({ title: 'UPI ID copied' });
    } catch {
      toast.show({ tone: 'error', title: 'Couldn’t copy', text: PAY_UPI_ID });
    }
  }
  return (
    <button type="button" className="sub-pay-upi" onClick={copy} aria-label="Copy UPI ID">
      <span className="sub-pay-upi__id">{PAY_UPI_ID}</span>
      <Copy size={15} aria-hidden="true" />
    </button>
  );
}

export function PayScreen({ plan, session, shop, onBack, onSent }: { plan: PaidPlan; session: Session; shop: Shop; onBack?: () => void; onSent: () => void }) {
  const { backend } = useApp();
  const p = PLANS[plan];
  const [utr, setUtr] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const c = checkUtr(utr);
    if (!c.ok) return setError(c.error);
    setBusy(true);
    setError(null);
    try {
      await backend.submitPayment(session, shop, plan, c.utr);
      onSent();
    } catch (err) {
      logError('payment:submit', err);
      setError(friendlyError(err, 'We couldn’t send your payment details. Check your connection and try again.'));
      setBusy(false);
    }
  }

  return (
    <section className="sub-pay" aria-labelledby="pay-title">
      {onBack && (
        <button type="button" className="sub-pay__back" onClick={onBack}>
          <ArrowLeft size={18} aria-hidden="true" /> Plans
        </button>
      )}
      <div className="sub-pay__card">
        <div className="sub-pay__head">
          <div>
            <h2 id="pay-title" className="sub-pay__plan">{p.name}</h2>
            <p className="sub-pay__duration">{p.days ? `${p.days} days` : 'Lifetime'}</p>
          </div>
          <p className="sub-pay__amount">{formatINR(p.price)}</p>
        </div>
        <UpiQr link={upiLinkFor(plan)} label={`UPI QR code: pay ${formatINR(p.price)} to ${PAY_UPI_ID}`} />
        <p className="sub-pay__scan">Scan with any UPI app</p>
        <CopyUpi />
      </div>
      <a className="btn btn--secondary btn--block sub-pay__app" href={upiLinkFor(plan)}>
        <ExternalLink size={18} aria-hidden="true" /> Open UPI app
      </a>

      <form className="sub-pay__form" onSubmit={submit} noValidate>
        <label className="sub-pay__label" htmlFor="utr">
          After paying, enter the 12-digit UTR
        </label>
        <input
          id="utr"
          className="sub-pay__input"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          placeholder="12 digits"
          value={utr}
          onChange={(e) => {
            setUtr(e.target.value.replace(/[^\d\s-]/g, ''));
            setError(null);
          }}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? 'utr-error' : undefined}
        />
        {error && (
          <p id="utr-error" className="ob__error" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={busy}>
          Submit payment
        </Button>
      </form>
    </section>
  );
}

// ---------- payment status ----------

function PaymentState({ payment, onNew }: { payment: PaymentRecord; onNew: () => void }) {
  const p = PLANS[payment.plan];
  if (payment.status === 'pending')
    return (
      <section className="sub-pay-state sub-pay-state--pending" role="status">
        <span className="sub-pay-state__icon">
          <Hourglass size={26} aria-hidden="true" />
        </span>
        <h2>Payment submitted successfully.</h2>
        <p>Your payment is awaiting verification. You will receive access once your payment is approved.</p>
        <dl className="sub-pay-state__facts">
          <div>
            <dt>Plan</dt>
            <dd>
              {p.name} · {formatINR(payment.amount)}
            </dd>
          </div>
          <div>
            <dt>UTR</dt>
            <dd>{payment.utr}</dd>
          </div>
        </dl>
      </section>
    );
  return (
    <section className="sub-pay-state sub-pay-state--rejected" role="alert">
      <span className="sub-pay-state__icon">
        <XCircle size={26} aria-hidden="true" />
      </span>
      <h2>Payment not approved</h2>
      <p>
        UTR {payment.utr} · {formatINR(payment.amount)}
        {payment.note ? <><br />{payment.note}</> : null}
      </p>
      <Button variant="primary" block onClick={onNew}>
        Try again
      </Button>
    </section>
  );
}

/**
 * Pick a plan → pay → wait for approval. Shows the latest payment's state when there is one.
 * A rejected payment is shown until the owner starts a new one.
 */
export function BillingFlow({ session, shop, initialPlan, current, sticky }: { session: Session; shop: Shop; initialPlan?: PaidPlan | null; current?: PaidPlan | null; sticky?: boolean }) {
  const payments = usePayments();
  const [plan, setPlan] = useState<PaidPlan | null>(initialPlan ?? null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!payments) return <div className="sub-pay-loading" aria-busy="true" />;
  const latest = payments[0];
  if (latest?.status === 'pending') return <PaymentState payment={latest} onNew={() => {}} />;
  if (latest?.status === 'rejected' && dismissed !== latest.utr && !plan) return <PaymentState payment={latest} onNew={() => (setDismissed(latest.utr), setPlan(latest.plan))} />;
  if (plan) return <PayScreen plan={plan} session={session} shop={shop} onBack={() => setPlan(null)} onSent={() => setPlan(null)} />;
  return <PlanPicker onPick={setPlan} current={current} initial={initialPlan} sticky={sticky} />;
}

// ---------- gate: no access ----------

/** Shown instead of the app when there's no access (trial over, plan ended, or no trial left). */
export function SubscriptionGate() {
  const { backend, session, shop } = useApp();
  const [gatePlan] = useState(() => takePaymentAfterSetup() ?? shop?.selectedPlan ?? null);
  if (!session || !shop) return null;
  const a = accessOf(shop);
  const title = a.kind === 'none' ? 'Choose your plan' : shop.subscriptionPlan === 'trial' ? 'Your free trial has ended' : 'Renew your plan';
  const lead = a.kind === 'none' ? 'The free trial on this account is used. Pick a plan to start.' : 'Your records are safe. Pick a plan to continue.';
  return (
    <div className="gate-pay">
      <div className="gate-pay__wrap">
        <div className="gate-pay__bar">
          <BrandMark size={30} />
          <button type="button" className="gate-pay__out" onClick={() => backend.signOut()}>
            Sign out
          </button>
        </div>
        <header className="gate-pay__head">
          <h1>{title}</h1>
          <p>{lead}</p>
        </header>
        <BillingFlow session={session} shop={shop} initialPlan={gatePlan} current={isPaidPlan(shop.subscriptionPlan) ? shop.subscriptionPlan : null} sticky />
        {SUPPORT_CONTACT && <p className="gate-pay__help">Help: {SUPPORT_CONTACT}</p>}
      </div>
    </div>
  );
}

// ---------- in the app: /billing ----------

export function BillingPage() {
  const { session, shop } = useReadyApp();
  const [params] = useSearchParams();
  const q = params.get('plan');
  const a = accessOf(shop);
  return (
    <div className="page">
      <h1 className="large-title">{a.kind === 'lifetime' ? 'Your plan' : 'Choose your plan'}</h1>
      {a.kind === 'lifetime' ? (
        <div className="group sub-pay-state">
          <span className="sub-pay-state__icon sub-pay-state__icon--ok">
            <Crown size={26} aria-hidden="true" />
          </span>
          <h2>Lifetime Access</h2>
          <p>You have Rupya for life. Nothing more to pay.</p>
        </div>
      ) : (
        <BillingFlow session={session} shop={shop} initialPlan={isPaidPlan(q) ? q : null} current={isPaidPlan(shop.subscriptionPlan) ? shop.subscriptionPlan : null} />
      )}
    </div>
  );
}

// ---------- Settings: subscription ----------

const STATUS_TEXT: Record<PaymentRecord['status'], string> = { pending: 'Verification pending', approved: 'Approved', rejected: 'Rejected' };

export function SubscriptionSection() {
  const { shop } = useReadyApp();
  const payments = usePayments();
  const a = accessOf(shop);
  const status = a.active ? 'Active' : a.kind === 'none' ? 'No plan' : 'Expired';
  const rows: [string, string][] = [
    ['Plan', a.kind === 'lifetime' ? 'Lifetime Access' : a.label],
    ['Status', status],
    ...(shop.subscriptionStartedAt ? [['Started', formatDate(shop.subscriptionStartedAt)] as [string, string]] : []),
    ...(a.kind === 'trial' || a.kind === 'paid' ? [['Ends', formatDate(a.endsAt)] as [string, string], ['Days left', String(a.daysLeft)] as [string, string]] : []),
  ];
  const cta = a.kind === 'lifetime' || a.kind === 'legacy' ? null : a.kind === 'trial' ? 'Choose a plan' : 'Renew or upgrade';
  return (
    <section className="section">
      <p className="group-label">Subscription</p>
      <ul className="group">
        {rows.map(([k, v]) => (
          <li key={k} className="row row--detail">
            <span className="row__label">{k}</span>
            <span className="row__text">{v}</span>
          </li>
        ))}
        {cta && (
          <li>
            <Link to="/billing" className="row sub-cta">
              <span className="row__body">
                <span className="row__title">{cta}</span>
              </span>
              <BadgeCheck size={18} aria-hidden="true" />
            </Link>
          </li>
        )}
        <li>
          <Link to="/pricing" className="row">
            <span className="row__body">
              <span className="row__title">Plans & pricing</span>
            </span>
            <ChevronRight size={18} className="row__chev" aria-hidden="true" />
          </Link>
        </li>
      </ul>
      {!!payments?.length && (
        <>
          <p className="group-label" style={{ marginTop: 18 }}>
            Payment history
          </p>
          <ul className="group">
            {payments.map((p) => (
              <li key={p.utr} className="row sub-pay-row">
                <span className="row__body">
                  <span className="row__title">
                    {PLANS[p.plan].name} · {formatINR(p.amount)}
                  </span>
                  <span className="row__sub">
                    UTR {p.utr} · {formatDate(p.submittedAt)}
                    {p.status === 'rejected' && p.note ? ` · ${p.note}` : ''}
                  </span>
                </span>
                <span className={`sub-pay-row__status sub-pay-row__status--${p.status}`}>
                  {p.status === 'approved' ? <Check size={14} aria-hidden="true" /> : p.status === 'pending' ? <Clock size={14} aria-hidden="true" /> : <XCircle size={14} aria-hidden="true" />}
                  {STATUS_TEXT[p.status]}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ---------- Home: "ends soon" / payment pending ----------

export function AccessNotice() {
  const { shop } = useReadyApp();
  const payments = usePayments();
  const a = accessOf(shop);
  const pending = payments?.find((p) => p.status === 'pending');
  if (pending)
    return (
      <Link to="/billing" className="access-note access-note--info">
        <Hourglass size={17} aria-hidden="true" />
        <span>Payment for {PLANS[pending.plan].name} is being verified.</span>
      </Link>
    );
  if ((a.kind !== 'trial' && a.kind !== 'paid') || a.daysLeft === null || a.daysLeft > NOTICE_DAYS) return null;
  const when = a.daysLeft <= 1 ? 'in less than a day' : `in ${a.daysLeft} days`;
  return (
    <Link to="/billing" className="access-note">
      <Clock size={17} aria-hidden="true" />
      <span>
        {a.kind === 'trial' ? `Your ${TRIAL_DAYS}-day free trial ends ${when}.` : `Your ${a.label} plan ends ${when}.`} <strong>{a.kind === 'trial' ? 'Choose a plan' : 'Renew'}</strong>
      </span>
    </Link>
  );
}
