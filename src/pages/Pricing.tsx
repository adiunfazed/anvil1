/**
 * Public pricing page (/pricing). Picking a plan remembers it and goes to sign-in; after sign-up
 * the payment screen opens for that plan. Nothing here grants access.
 */
import { Check, ChevronDown } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/Brand';
import { PRODUCT_NAME } from '../config';
import { TRIAL_DAYS, formatINR, pickPlan, type PlanPick } from '../lib/plans';
import { FEATURES, PlanPicker } from './Billing';

const FAQ: [string, string][] = [
  ['How do I pay?', 'By UPI. Choose a plan in the app and scan the QR code (or tap Pay in a UPI app on your phone) — the amount is filled in for you. Then type the 12-digit UTR number from your UPI app. We check it and switch on your plan.'],
  ['Will I be charged automatically?', 'No. Plans don’t renew on their own and nothing is saved for later payments. When a plan ends, you decide whether to pay again.'],
  ['Are there any extra charges?', 'No. The price you see is the full amount you pay.'],
  ['How long does it take to switch on?', 'Every payment is checked by hand. Your plan switches on as soon as it’s approved, and the app updates by itself.'],
  ['Is there a free trial?', `Yes — ${TRIAL_DAYS} days, free, with every feature. No payment needed to start. One trial per Google account.`],
  ['What happens when my plan ends?', 'Your records stay saved. The app asks you to renew, and everything is back the moment your renewal is approved.'],
  ['Can I renew early or switch plans?', 'Yes. Any time you pay is added to the days you still have.'],
  ['What does Lifetime mean?', 'One payment, and you use Rupya for as long as the service runs. No renewals.'],
];

const COMPARE: [string, string, string, string, string][] = [
  ['Price', 'Free', formatINR(999), formatINR(2499), formatINR(6999)],
  ['Access', `${TRIAL_DAYS} days`, '30 days', '90 days', 'Lifetime'],
  ['Per month', '—', formatINR(999), formatINR(833), 'Pay once'],
  ['Every feature', '✓', '✓', '✓', '✓'],
  ['Renewal', 'Choose a plan', 'Every month', 'Every 3 months', 'Never'],
];

export function Pricing() {
  const navigate = useNavigate();
  const choose = (p: PlanPick) => {
    pickPlan(p);
    navigate('/');
  };
  return (
    <div className="pricing">
      <header className="pricing__top">
        <Link to="/" className="brand">
          <BrandMark />
          {PRODUCT_NAME}
        </Link>
        <Link to="/" className="btn btn--secondary btn--sm">
          Open {PRODUCT_NAME}
        </Link>
      </header>

      <section className="pricing__hero">
        <h1>Choose your plan</h1>
        <p className="pricing__lead">Start with {TRIAL_DAYS} days free, or go Premium.</p>
      </section>

      <div className="pricing__picker">
        <PlanPicker onPick={choose} onTrial={() => choose('trial')} initial="trial" />
      </div>

      <section className="pricing__section" aria-labelledby="inc-title">
        <h2 id="inc-title">Every plan includes</h2>
        <ul className="pricing__inc">
          {FEATURES.map((f) => (
            <li key={f}>
              <Check size={16} strokeWidth={2.6} aria-hidden="true" />
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section className="pricing__section" aria-labelledby="compare-title">
        <h2 id="compare-title">Compare</h2>
        <div className="compare" role="region" aria-labelledby="compare-title" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Plan</span>
                </th>
                <th scope="col">Free trial</th>
                <th scope="col">Monthly</th>
                <th scope="col" className="compare__pop">
                  Quarterly
                </th>
                <th scope="col">Lifetime</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([k, ...v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  {v.map((x, i) => (
                    <td key={i} className={i === 2 ? 'compare__pop' : undefined}>
                      {x}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pricing__section" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q} className="faq__item">
              <summary>
                {q}
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

    </div>
  );
}
