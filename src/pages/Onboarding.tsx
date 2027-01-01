import { Boxes, ChevronLeft, CircleAlert, Layers, MapPin, PartyPopper, Phone, Store, Tv, User, Watch, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useApp } from '../app/AppState';
import { BrandMark } from '../components/Brand';
import { useToast } from '../components/Toast';
import { Button } from '../components/ui';
import { PRODUCT_NAME, SHOP_TYPES, type ShopType } from '../config';
import { friendlyError, logError } from '../lib/errors';
import { formatPhone, normalizePhone } from '../lib/phone';
import { PLANS, TRIAL_DAYS, formatINR, isPaidPlan, pickPlan, pickedPlan } from '../lib/plans';
import { goToPaymentAfterSetup } from './Billing';

const TYPE_ICONS: Record<ShopType, LucideIcon> = {
  Electronics: Tv,
  Watches: Watch,
  Mixed: Layers,
  Other: Store,
};

const STEPS = ['welcome', 'name', 'shop', 'phone', 'city', 'type', 'done'] as const;
type Step = (typeof STEPS)[number];

export function Onboarding() {
  const { backend, session } = useApp();
  const toast = useToast();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [ownerName, setOwnerName] = useState(session?.displayName ?? '');
  const [shopName, setShopName] = useState('');
  // Phone sign-in: the verified number is a good default for the shop phone.
  const [shopPhone, setShopPhone] = useState(session?.phone ? formatPhone(session.phone).replace(/^\+91 /, '') : '');
  const [city, setCity] = useState('');
  const [shopType, setShopType] = useState<ShopType | null>(null);
  const picked = pickedPlan();
  const selectedPlan = isPaidPlan(picked) ? picked : null;
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!session) return null;
  const step: Step = STEPS[index];
  const firstName = ownerName.trim().split(/\s+/)[0] || 'there';

  function go(delta: 1 | -1) {
    setError(null);
    setDirection(delta === 1 ? 'next' : 'prev');
    setIndex((i) => Math.min(Math.max(i + delta, 0), STEPS.length - 1));
  }

  function validate(): string | null {
    switch (step) {
      case 'name':
        return ownerName.trim() ? (ownerName.trim().length > 80 ? 'That name is too long.' : null) : 'Please type your name.';
      case 'shop':
        return shopName.trim() ? (shopName.trim().length > 80 ? 'That name is too long.' : null) : 'Please type your shop’s name.';
      case 'phone': {
        const p = normalizePhone(shopPhone);
        return p.ok ? null : p.error;
      }
      case 'city':
        return city.trim() ? (city.trim().length > 60 ? 'That name is too long.' : null) : 'Please type your city or town.';
      case 'type':
        return shopType ? null : 'Tap one to choose.';
      default:
        return null;
    }
  }

  async function finish() {
    const phone = normalizePhone(shopPhone);
    if (!session || !phone.ok || !shopType || saving) return;
    setSaving(true);
    try {
      const { trial } = await backend.completeOnboarding(session, { ownerName: ownerName.trim(), shopName: shopName.trim(), shopPhone: phone.e164, shopType, city: city.trim(), selectedPlan });
      pickPlan(null);
      // chose a paid plan on the pricing page: the payment screen opens next (the trial runs meanwhile)
      if (trial && selectedPlan) goToPaymentAfterSetup(selectedPlan);
      toast.show({ title: `Welcome to ${PRODUCT_NAME}`, text: trial ? `Your ${TRIAL_DAYS}-day free trial has started.` : undefined });
    } catch (err) {
      logError('onboarding', err);
      const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
      setError(code === 'permission-denied' || code === 'firestore/permission-denied'
        ? 'Google sign-in worked, but Firebase blocked shop setup. The Firestore security rules may not be published for this release. Ask the Rupya administrator to publish the current firestore.rules, then tap Start using again. Your sign-in is still active; you do not need to sign in again.'
        : friendlyError(err, 'We couldn’t save your shop. Check your connection and try again.'));
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (step === 'done') return void finish();
    const problem = validate();
    if (problem) return setError(problem);
    go(1);
  }

  const phone = normalizePhone(shopPhone);

  let body: ReactNode;
  switch (step) {
    case 'welcome':
      body = (
        <Intro badge={<BrandMark size={64} />} title={`Welcome to ${PRODUCT_NAME}`} lead="Let’s set up your shop. It takes less than a minute." />
      );
      break;
    case 'name':
      body = (
        <>
          <Intro icon={User} title="What’s your name?" lead="So we know what to call you." />
          <div className="ob__field">
            <input
              className="ob__input"
              aria-label="Your name"
              autoComplete="name"
              autoCapitalize="words"
              autoFocus
              maxLength={80}
              placeholder="Your name"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
            />
          </div>
        </>
      );
      break;
    case 'shop':
      body = (
        <>
          <Intro icon={Store} title="What’s your shop called?" lead="Customers see this in your WhatsApp messages." />
          <div className="ob__field">
            <input
              className="ob__input"
              aria-label="Shop name"
              autoComplete="organization"
              autoCapitalize="words"
              autoFocus
              maxLength={80}
              placeholder="e.g. Sharma Electronics"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
            />
          </div>
        </>
      );
      break;
    case 'phone':
      body = (
        <>
          <Intro icon={Phone} title="Your shop’s phone number" lead="The number customers know you by." />
          <div className="ob__field ob__field--prefix">
            <span className="ob__prefix">+91</span>
            <input
              className="ob__input"
              aria-label="Shop phone number"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              autoFocus
              placeholder="98765 43210"
              value={shopPhone}
              onChange={(e) => setShopPhone(e.target.value)}
            />
          </div>
        </>
      );
      break;
    case 'city':
      body = (
        <>
          <Intro icon={MapPin} title="Which city is your shop in?" lead="So we can help you better." />
          <div className="ob__field">
            <input
              className="ob__input"
              aria-label="City"
              autoComplete="address-level2"
              autoCapitalize="words"
              autoFocus
              maxLength={60}
              placeholder="e.g. Ludhiana"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
        </>
      );
      break;
    case 'type':
      body = (
        <>
          <Intro icon={Boxes} title="What do you mostly work on?" lead="Pick the closest one. You can change it later." />
          <div className="ob__choices" role="radiogroup" aria-label="Shop type">
            {SHOP_TYPES.map((t) => {
              const Icon = TYPE_ICONS[t];
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={shopType === t}
                  className="choice-card"
                  onClick={() => {
                    setShopType(t);
                    setError(null);
                  }}
                >
                  <span className="choice-card__icon">
                    <Icon size={22} strokeWidth={2} aria-hidden="true" />
                  </span>
                  {t}
                </button>
              );
            })}
          </div>
        </>
      );
      break;
    case 'done':
      body = (
        <>
          <Intro icon={PartyPopper} title={`You’re all set, ${firstName}!`} lead="Here’s your shop. Tap Back to change anything." />
          <ul className="group ob__summary">
            <SummaryRow label="Shop" value={shopName.trim()} />
            <SummaryRow label="Phone" value={phone.ok ? formatPhone(phone.e164) : shopPhone} />
            <SummaryRow label="City" value={city.trim()} />
            <SummaryRow label="Type" value={shopType ?? ''} />
            <SummaryRow label="Email" value={session.email ?? (session.phone ? formatPhone(session.phone) : '')} />
            {selectedPlan && <SummaryRow label="Plan" value={`${PLANS[selectedPlan].name} · ${formatINR(PLANS[selectedPlan].price)}`} />}
          </ul>
          <p className="ob__note">{selectedPlan ? `You can pay for ${PLANS[selectedPlan].name} right after this. If your account can still have a free trial, it starts now.` : `If your account can still have a free trial, your ${TRIAL_DAYS} days start now. One trial per account.`}</p>
        </>
      );
      break;
  }

  const cta = step === 'welcome' ? 'Get Started' : step === 'done' ? `Start using ${PRODUCT_NAME}` : 'Continue';

  return (
    <form className="ob" onSubmit={submit} noValidate>
      <div className="ob__top">
        <button type="button" className="ob__back" onClick={() => go(-1)} disabled={index === 0 || saving} aria-label="Back">
          <ChevronLeft size={28} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <div
          className="ob__progress"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={index + 1}
        >
          <span style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </div>
        <span className="ob__spacer" />
      </div>

      <div className="ob__stage">
        <section className="ob__surface" aria-live="polite">
        <div key={step} className={`ob__step ob__step--${direction}`}>
          {body}
          {error && (
            <p className="ob__error" role="alert">
              <CircleAlert size={15} aria-hidden="true" />
              {error}
            </p>
          )}
        </div>
        </section>
      </div>

      <div className="ob__footer">
        <Button type="submit" variant="primary" size="lg" block loading={saving}>
          {cta}
        </Button>
      </div>
    </form>
  );
}

function Intro({ icon: Icon, badge, title, lead }: { icon?: LucideIcon; badge?: ReactNode; title: string; lead: string }) {
  return (
    <>
      {badge ?? (
        <span className="ob__badge" aria-hidden="true">
          {Icon && <Icon size={30} strokeWidth={2} />}
        </span>
      )}
      <h1 className="ob__title" style={badge ? { marginTop: 14 } : undefined}>
        {title}
      </h1>
      <p className="ob__lead">{lead}</p>
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="row">
      <span className="row__body">
        <span className="muted" style={{ fontSize: 15 }}>
          {label}
        </span>
      </span>
      <span className="row__value" style={{ color: 'var(--text)', fontWeight: 500 }}>
        {value}
      </span>
    </li>
  );
}
