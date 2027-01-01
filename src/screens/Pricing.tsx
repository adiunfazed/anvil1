/**
 * The public pricing page (/pricing), no sign-in needed. Picking a plan remembers it and goes to
 * the app to sign in; right after sign-in that plan's payment screen opens. Nothing here gives
 * access: only an approved payment, or the 7-day trial (once per account), does. There's no free tier.
 *
 * Laid out the way people decide: the outcome first, the free trial as the easy start, three plans
 * with the middle one recommended and day rates to compare, what Premium adds, then honest
 * answers. Every number comes from the real plans; there are no invented reviews or counters.
 */
import { useEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronDown, Crown, LineChart, MessageCircle, Minus, Sparkles, X } from 'lucide-react';
import { AnvilGlyph } from '../ui/marks';
import { SUPPORT_EMAIL, CHAT_PER_DAY, FREE_HISTORY_DAYS, FREE_TEMPLATES, PAID_PLANS, PLANS, TRIAL_DAYS, formatINR, pickPlan, type PlanPick } from '../lib/plans';
import { PlanCard, TrustLine } from '../ui/Premium';
import { setUI, useUI } from '../ui/uiState';
import { LegalSheet, type LegalDoc } from '../ui/Legal';
import { useLayer } from '../ui/nav';

const FAQ: [string, string][] = [
  ['How do I pay?', 'By UPI. Scan the QR (the amount fills in by itself), then enter the 12-digit UTR from your UPI app. We check it by hand, usually within a few hours, and Premium switches on.'],
  ['Will I be charged automatically?', 'Never. Plans don’t renew by themselves, and the price you see is the full price, GST included.'],
  ['What happens when my trial or plan ends?', 'ANVIL waits for you to pick a plan. Everything you logged stays exactly as you left it. Paying early adds the days on top.'],
  ['What if a payment goes wrong?', `Write to ${SUPPORT_EMAIL} with your UTR. Unmatched, duplicate or wrong-amount payments are refunded to the account they came from.`],
];

const yes = <Check size={17} strokeWidth={2.8} className="mx-auto text-heat" aria-label="Included" />;
const no = <Minus size={17} className="mx-auto text-dim" aria-label="Not included" />;
const COMPARE: [string, React.ReactNode, React.ReactNode][] = [
  ['Log every set, programs, records, backup', yes, yes],
  [`Spotr chat, your AI coach (${CHAT_PER_DAY} a day)`, no, yes],
  ['Hands-free camera rep counting', no, yes],
  ['History', `${FREE_HISTORY_DAYS} days`, 'All-time'],
  ['Saved workouts', String(FREE_TEMPLATES), 'Unlimited'],
  ['Est. 1RM and volume trends, stall alerts', no, yes],
  ['Measurement charts, progress photos', no, yes],
  ['Spotr photo check, unlimited', no, yes],
];

const WHY: { icon: React.ReactNode; title: string; text: string }[] = [
  { icon: <MessageCircle size={20} />, title: 'A coach that knows your log', text: 'Ask Spotr anything, by typing or talking. He answers from your own sets, meals and sleep, and can build or change your workouts.' },
  { icon: <Camera size={20} />, title: 'Your camera counts the reps', text: 'Hands-free sets for push-ups, squats, pull-ups and more. Prop the phone up and train.' },
  { icon: <LineChart size={20} />, title: 'See every gain', text: 'All-time history, est. 1RM and volume trends, stall alerts, and body charts and photos.' },
];

/** Terms and Privacy, opened in place (the same documents as in the app). */
function PricingLegal() {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const L = ({ d, children }: { d: LegalDoc; children: string }) => (
    <button type="button" onClick={() => setDoc(d)} className="hover:text-ink">
      {children}
    </button>
  );
  return (
    <>
      <p className="flex items-center justify-center gap-2 flex-wrap">
        <L d="terms">Terms</L> · <L d="privacy">Privacy</L> · <a className="hover:text-ink" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      </p>
      <LegalSheet doc={doc} onClose={() => setDoc(null)} />
    </>
  );
}

/** Blocks rise into place once as they come into view. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>('.rv') ?? [];
    if (!('IntersectionObserver' in window)) return els.forEach((e) => e.classList.add('in'));
    const io = new IntersectionObserver(
      (list) => {
        for (const x of list)
          if (x.isIntersecting) {
            x.target.classList.add('in');
            io.unobserve(x.target);
          }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return root;
}

/**
 * The same page inside the app (web and APK), opened from "Compare plans". It sits above the plan
 * screen; choosing a plan closes it and opens that plan's payment step. Back or X closes it.
 */
export function InAppPricing() {
  const open = useUI((u) => u.pricing);
  const close = useLayer(open, (v) => setUI({ pricing: v }));
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[49] overflow-y-auto overscroll-contain pm-aura fade-in">
      <Pricing inApp={{ close, choose: (p) => (close(), setTimeout(() => setUI({ paywall: { reason: null, plan: p } }), 60)) }} />
    </div>
  );
}

export function Pricing({ inApp }: { inApp?: { close: () => void; choose: (p: Exclude<PlanPick, 'trial'>) => void } } = {}) {
  const root = useReveal();
  const hero = useRef<HTMLElement>(null);
  const [sticky, setSticky] = useState(false);
  // once the hero's trial button scrolls away, a slim bar keeps it at hand
  useEffect(() => {
    const el = hero.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([x]) => setSticky(!x.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const choose = (p: PlanPick) => {
    if (inApp) {
      if (p === 'trial') inApp.close();
      else inApp.choose(p);
      return;
    }
    pickPlan(p);
    location.href = '/';
  };
  const delay = (i: number) => ({ transitionDelay: `${i * 80}ms` });

  return (
    <div ref={root} className={`${inApp ? "" : "min-h-[100dvh] bg-ground"} text-ink overflow-x-hidden`}>
      <header className="pt-safe">
        <div className="mx-auto max-w-[1080px] px-5 h-16 flex items-center justify-between">
          <a href={inApp ? undefined : '/'} className="flex items-center gap-2 text-[18px] font-extrabold tracking-[-0.02em]">
            <AnvilGlyph size={26} className="text-heat" /> ANVIL
          </a>
          {inApp ? (
            <button onClick={inApp.close} aria-label="Close" className="btn w-10 h-10 rounded-full bg-sunk border border-rule flex items-center justify-center">
              <X size={19} />
            </button>
          ) : (
            <a href="/" className="btn h-10 px-4 rounded-full bg-sunk border border-rule text-[14px] font-semibold flex items-center">
              Open the app
            </a>
          )}
        </div>
      </header>

      <main className={`mx-auto max-w-[1080px] px-5 ${inApp ? "pb-[calc(env(safe-area-inset-bottom)+40px)]" : "pb-28"}`}>
        <section ref={hero} className="pt-10 pb-12 text-center">
          <span className="rv inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-heat/12 text-heat text-[12.5px] font-bold" style={delay(0)}>
            <Crown size={13} /> ANVIL Premium
          </span>
          <h1 className="rv display text-[38px] sm:text-[56px] leading-[1.04] tracking-[-0.035em] max-w-[15ch] mx-auto mt-4" style={delay(1)}>
            Get stronger with a coach who knows every set.
          </h1>
          <p className="rv text-[16.5px] sm:text-[18px] text-muted mt-4 max-w-[46ch] mx-auto leading-relaxed" style={delay(2)}>
            Spotr, your AI coach, reads your training and tells you exactly what to do next.{inApp ? '' : ` Start with ${TRIAL_DAYS} days free, then pick a plan.`}
          </p>
          {!inApp && <div className="rv mt-7 flex flex-col items-center gap-3" style={delay(3)}>
            <button onClick={() => choose('trial')} className="btn h-[54px] px-8 rounded-full btn-primary text-[16.5px] font-bold inline-flex items-center gap-2">
              <Sparkles size={18} /> Start {TRIAL_DAYS}-day free trial
            </button>
            <span className="text-[13px] text-dim">₹0 today · no payment details · one trial per account</span>
          </div>}
        </section>

        <section aria-label="Plans" className="grid gap-4 sm:grid-cols-3 sm:items-end">
          {PAID_PLANS.map((id, i) => (
            <div key={id} className="rv" style={delay(i)}>
              <PlanCard
                id={id}
                on={false}
                cta={
                  <button onClick={() => choose(id)} className={`btn mt-4 w-full h-12 rounded-[14px] text-[15px] font-bold ${id === 'quarterly' ? 'btn-primary' : 'bg-sunk border border-rule text-ink'}`}>
                    Choose {PLANS[id].name}
                  </button>
                }
              />
            </div>
          ))}
        </section>
        <TrustLine className="rv mt-5" />

        <section className="mt-20">
          <h2 className="rv display text-[28px] sm:text-[34px] tracking-[-0.025em] text-center">What you get</h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {WHY.map((w, i) => (
              <div key={w.title} className="rv rounded-[22px] bg-surface border border-rule p-5" style={delay(i)}>
                <span className="w-11 h-11 rounded-[14px] bg-heat/12 text-heat flex items-center justify-center">{w.icon}</span>
                <div className="text-[17px] font-bold mt-4">{w.title}</div>
                <p className="text-[14.5px] text-muted mt-1.5 leading-relaxed">{w.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-20">
          <h2 className="rv display text-[28px] sm:text-[34px] tracking-[-0.025em] text-center">Trial vs plan</h2>
          <div className="rv mt-6 mx-auto max-w-[720px] overflow-hidden rounded-[22px] border border-rule bg-surface">
            <table className="w-full text-[14px]">
              <thead>
                <tr>
                  <th className="px-4 py-3.5" />
                  <th className="w-[86px] px-2 py-3.5 font-bold text-center text-muted">{TRIAL_DAYS}-day trial</th>
                  <th className="w-[96px] px-2 py-3.5 font-bold text-center bg-heat/[0.07] text-heat">Any plan</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r[0]} className="border-t border-rule">
                    <td className="px-4 py-3 text-ink leading-snug">{r[0]}</td>
                    <td className="px-2 py-3 text-center font-semibold text-muted num">{r[1]}</td>
                    <td className="px-2 py-3 text-center font-semibold num bg-heat/[0.07]">{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-20 mx-auto max-w-[760px]">
          <h2 className="rv display text-[28px] sm:text-[34px] tracking-[-0.025em] text-center">Questions</h2>
          <div className="mt-6 flex flex-col gap-2">
            {FAQ.map(([q, a], i) => (
              <details key={q} className="rv group rounded-[18px] bg-surface border border-rule px-4" style={delay(i % 3)}>
                <summary className="flex items-center justify-between gap-3 py-4 cursor-pointer list-none text-[15.5px] font-semibold">
                  {q}
                  <ChevronDown size={18} className="text-dim shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pb-4 text-[14.5px] text-muted leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {!inApp && <section className="rv mt-20 rounded-[28px] border border-rule px-6 py-12 text-center" style={{ background: 'linear-gradient(180deg, rgb(var(--heat) / 0.1), rgb(var(--surface)) 75%)' }}>
          <h2 className="display text-[30px] sm:text-[38px] tracking-[-0.025em]">Your next PR starts today.</h2>
          <p className="text-[15.5px] text-muted mt-2">{TRIAL_DAYS} days free. Then from {formatINR(Math.round(PLANS.quarterly.price / PLANS.quarterly.days))} a day.</p>
          <button onClick={() => choose('trial')} className="btn mt-6 h-[54px] px-8 rounded-full btn-primary text-[16.5px] font-bold">
            Start {TRIAL_DAYS}-day free trial
          </button>
        </section>}
        <footer className="mt-16 pt-6 border-t border-rule text-center text-[12.5px] text-dim">
          <PricingLegal />
        </footer>
      </main>

      {!inApp && <div className={`fixed inset-x-0 bottom-0 z-20 transition-transform duration-300 ${sticky ? 'translate-y-0' : 'translate-y-full'}`} aria-hidden={!sticky}>
        <div className="glass-bar border-t border-rule px-4 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
          <div className="mx-auto max-w-[1080px] flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold truncate">{TRIAL_DAYS} days free, then from {formatINR(Math.round(PLANS.quarterly.price / PLANS.quarterly.days))} a day</div>
              <div className="text-[12px] text-dim truncate">No payment to start. No auto-renewal.</div>
            </div>
            <button tabIndex={sticky ? 0 : -1} onClick={() => choose('trial')} className="btn h-11 px-5 rounded-full btn-primary text-[14.5px] font-bold shrink-0">
              Start free
            </button>
          </div>
        </div>
      </div>}
    </div>
  );
}
