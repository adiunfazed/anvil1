/**
 * The public pricing page (/pricing), no sign-in needed. Picking a plan remembers it and goes to
 * the app to sign in; right after sign-in that plan's payment screen opens. Nothing here gives
 * Premium: only an approved payment (or the 7-day trial, once per account) does.
 */
import { Check, ChevronDown, Minus } from 'lucide-react';
import { AnvilGlyph } from '../ui/marks';
import { CHAT_PER_DAY, FREE_HISTORY_DAYS, FREE_TEMPLATES, PAID_PLANS, PLANS, TRIAL_DAYS, formatINR, pickPlan, type PlanPick } from '../lib/plans';
import { PREMIUM_FEATURES } from '../ui/Premium';

const FAQ: [string, string][] = [
  ['How do I pay?', 'By UPI. After you sign in, scan the QR code (or tap Pay in a UPI app on your phone), pay the plan’s amount, then type the 12-digit UTR number from your UPI app. We check it and switch Premium on.'],
  ['How long does approval take?', 'Every payment is checked by hand, usually within a few hours. Premium switches on by itself the moment it’s approved.'],
  ['Is there a free trial?', `Yes. ${TRIAL_DAYS} days of Premium, free, the first time you sign in. One trial per Google or email account, ever. No payment needed to start.`],
  ['What happens when Premium ends?', 'Nothing you logged is lost. ANVIL goes back to Free: logging, programs, records, backup and export keep working, and Premium features lock until you renew.'],
  ['Can I renew early?', 'Yes. Paying before your Premium ends adds the new days on top of the days you still have.'],
  ['What does Lifetime mean?', 'One payment, and Premium for as long as ANVIL runs. No renewals.'],
];

const yes = <Check size={17} strokeWidth={2.8} className="mx-auto text-heat" aria-label="Included" />;
const no = <Minus size={17} className="mx-auto text-dim" aria-label="Not included" />;

const COMPARE: [string, React.ReactNode, React.ReactNode, React.ReactNode, React.ReactNode][] = [
  ['Price', 'Free', formatINR(PLANS.monthly.price), formatINR(PLANS.quarterly.price), formatINR(PLANS.lifetime.price)],
  ['Premium for', '—', '30 days', '3 months', 'Life'],
  ['Per month', '—', formatINR(PLANS.monthly.price), formatINR(Math.round(PLANS.quarterly.price / 3)), 'Pay once'],
  ['Logging, programs, records, backup', yes, yes, yes, yes],
  [`Spotr chat (${CHAT_PER_DAY} a day)`, no, yes, yes, yes],
  ['Hands-free camera counting', no, yes, yes, yes],
  ['History', `${FREE_HISTORY_DAYS} days`, 'All-time', 'All-time', 'All-time'],
  ['Saved workouts', String(FREE_TEMPLATES), 'Unlimited', 'Unlimited', 'Unlimited'],
  ['1RM and volume trends, stall alerts', no, yes, yes, yes],
  ['Measurement charts, progress photos', no, yes, yes, yes],
  ['Renewal', '—', 'Monthly', 'Every 3 months', 'Never'],
];

export function Pricing() {
  const choose = (p: PlanPick) => {
    pickPlan(p);
    location.href = '/';
  };
  return (
    <div className="min-h-[100dvh] bg-ground text-ink">
      <header className="pt-safe">
        <div className="mx-auto max-w-[1080px] px-5 h-16 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2 text-[18px] font-extrabold tracking-[-0.02em]">
            <AnvilGlyph size={26} className="text-heat" /> ANVIL
          </a>
          <a href="/" className="btn h-10 px-4 rounded-full bg-sunk border border-rule text-[14px] font-semibold flex items-center">
            Open the app
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[1080px] px-5 pb-20">
        <section className="pt-10 pb-10 text-center">
          <h1 className="display text-[38px] sm:text-[52px] leading-[1.05] tracking-[-0.03em] max-w-[14ch] mx-auto">Train with a coach in your pocket.</h1>
          <p className="text-[16.5px] sm:text-[18px] text-muted mt-4 max-w-[46ch] mx-auto leading-relaxed">ANVIL is free to log every set. Premium adds Spotr, your AI coach, camera rep counting and the full picture of your progress.</p>
          <button onClick={() => choose('trial')} className="btn mt-7 h-[52px] px-7 rounded-full btn-primary text-[16px] font-bold">
            Start {TRIAL_DAYS}-day free trial
          </button>
          <p className="text-[13px] text-dim mt-3">No payment to start. One trial per account.</p>
        </section>

        <section aria-label="Plans" className="grid gap-3 sm:grid-cols-3">
          {PAID_PLANS.map((id) => {
            const p = PLANS[id];
            const hot = !!p.badge;
            return (
              <div key={id} className={`relative rounded-[22px] border-2 p-5 flex flex-col ${hot ? 'border-heat bg-heat/[0.06]' : 'border-rule bg-surface'}`}>
                {p.badge && <span className="absolute -top-3 left-5 h-6 px-2.5 rounded-full bg-heat text-on-heat text-[11px] font-bold tracking-[0.04em] flex items-center">{p.badge}</span>}
                <div className="text-[17px] font-bold">{p.name}</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-[34px] font-extrabold num tracking-[-0.02em]">{formatINR(p.price)}</span>
                  <span className="text-[14px] text-muted">{p.period}</span>
                </div>
                <div className="text-[13.5px] text-muted mt-1">{p.note}</div>
                <button onClick={() => choose(id)} className={`btn mt-5 h-12 rounded-[14px] text-[15px] font-bold ${hot ? 'btn-primary' : 'bg-sunk border border-rule text-ink'}`}>
                  Choose {p.name}
                </button>
              </div>
            );
          })}
        </section>

        <section className="mt-14">
          <h2 className="display text-[26px] tracking-[-0.02em]">What Premium adds</h2>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {PREMIUM_FEATURES.map((f) => (
              <li key={f.title} className="rounded-[16px] bg-surface border border-rule px-4 py-3.5 flex items-start gap-3">
                <Check size={18} strokeWidth={2.8} className="text-heat shrink-0 mt-[1px]" />
                <span>
                  <span className="block text-[15px] font-semibold">{f.title}</span>
                  <span className="block text-[13px] text-dim mt-0.5">Free: {f.free}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14">
          <h2 className="display text-[26px] tracking-[-0.02em]">Compare</h2>
          <div className="mt-4 overflow-x-auto rounded-[18px] border border-rule bg-surface">
            <table className="w-full min-w-[560px] text-[14px]">
              <thead>
                <tr className="text-left">
                  <th className="px-4 py-3 font-semibold text-muted" />
                  {['Free', 'Monthly', '3 months', 'Lifetime'].map((h) => (
                    <th key={h} className="px-3 py-3 font-bold text-center">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r[0]} className="border-t border-rule">
                    <td className="px-4 py-3 text-muted">{r[0]}</td>
                    {r.slice(1).map((c, i) => (
                      <td key={i} className="px-3 py-3 text-center font-semibold num">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-14 max-w-[760px]">
          <h2 className="display text-[26px] tracking-[-0.02em]">Questions</h2>
          <div className="mt-4 flex flex-col gap-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="pr-faq group rounded-[16px] bg-surface border border-rule px-4">
                <summary className="flex items-center justify-between gap-3 py-4 cursor-pointer list-none text-[15.5px] font-semibold">
                  {q}
                  <ChevronDown size={18} className="text-dim shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pb-4 text-[14.5px] text-muted leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-16 rounded-[26px] bg-surface border border-rule px-6 py-10 text-center">
          <h2 className="display text-[28px] tracking-[-0.02em]">Start free today.</h2>
          <p className="text-[15px] text-muted mt-2">{TRIAL_DAYS} days of Premium. Keep everything you log, always.</p>
          <button onClick={() => choose('trial')} className="btn mt-6 h-[52px] px-7 rounded-full btn-primary text-[16px] font-bold">
            Start {TRIAL_DAYS}-day free trial
          </button>
        </section>
      </main>
    </div>
  );
}
