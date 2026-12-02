import { useEffect, useMemo, useRef, useState } from 'react';
import { LegalLinks, LegalSheet, type LegalDoc } from '../ui/Legal';
import { Activity, ArrowLeft, Building2, Check, Dumbbell, HeartPulse, House, Mail, PersonStanding, Target, TrendingUp } from 'lucide-react';
import { EXPERIENCE, GOALS, setsTargetFor } from '../lib/advice';
import { GEARS } from '../lib/gear';
import { DAY_SHORT, PROGRAMS, programPreview, programTemplates, recommendProgram, type Program } from '../lib/programs';
import type { Experience, Gear, Goal, Theme, Unit } from '../lib/types';
import { fromDisplay, LB_PER_KG } from '../lib/units';
import { DEFAULT_PLATES_KG, DEFAULT_PLATES_LB, getState, putDoc, saveProfile, saveSettings, useStore } from '../store/store';
import { firebaseConfigured, isProfileReady, onAuth, onProfileReady, signInGoogle, authErrorText, type AuthUser } from '../store/sync';
import { Button, cx, Segmented, Skeleton, TextInput, useDelayed } from '../ui/kit';
import { AnvilGlyph } from '../ui/marks';
import { setTourState } from '../ui/spotrLive';
import { openLayer, resetLayers, back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI } from '../ui/uiState';
import { EmailSheet } from './EmailSheet';

type Step = 'welcome' | 'name' | 'goal' | 'experience' | 'days' | 'gear' | 'units' | 'body' | 'theme' | 'plan';
const ORDER: Step[] = ['welcome', 'name', 'goal', 'experience', 'days', 'gear', 'units', 'body', 'theme', 'plan'];

export function Onboarding() {
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const [step, setStep] = useState<Step>('welcome');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(isProfileReady());
  const [emailOpen, setEmailOpen] = useState(false);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => onAuth(setUser), []);
  useEffect(() => onProfileReady(() => setReady(true)), []);

  // signed in → skip the account step; prefill name from Google
  useEffect(() => {
    if (user && step === 'welcome' && ready) {
      if (!getState().profile.name && user.name) saveProfile({ name: user.name.split(' ')[0] });
      setStep('name');
    }
  }, [user, ready, step]);

  const go = (next: Step) => {
    const from = step;
    openLayer(() => setStep(from)); // hardware back returns to the previous question
    setStep(next);
    window.scrollTo(0, 0);
  };
  const next = () => go(ORDER[ORDER.indexOf(step) + 1]);
  const idx = ORDER.indexOf(step);

  if (user && !ready) return <AccountLoading />;

  return (
    <Frame>
      {step !== 'welcome' && (
        <div className="flex items-center gap-3 pt-3 pb-2">
          <button aria-label="Back" onClick={() => back()} className="btn w-10 h-10 rounded-full bg-sunk flex items-center justify-center text-ink">
            <ArrowLeft size={22} />
          </button>
          <div className="flex-1 h-2 rounded-full bg-sunk overflow-hidden" aria-label={`Step ${idx} of ${ORDER.length - 1}`}>
            <div className="h-full bg-accent rounded-full transition-[width] duration-300" style={{ width: `${(idx / (ORDER.length - 1)) * 100}%` }} />
          </div>
        </div>
      )}

      <div key={step} className="flex-1 flex flex-col fade-in">
        {step === 'welcome' && (
          <div className="flex-1 flex flex-col">
            <div className="flex-1 flex flex-col justify-center">
              <AnvilGlyph size={72} className="text-accent" />
              <h1 className="display mt-5 text-[48px] text-ink tracking-[-0.04em]">ANVIL</h1>
              <p className="mt-5 text-[22px] font-semibold leading-snug text-ink max-w-[300px]">Log every set.</p>
              <p className="text-[22px] font-semibold leading-snug text-muted max-w-[300px]">Watch the numbers go up.</p>
            </div>
            <div className="flex flex-col gap-3 pb-6">
              {err && <p className="text-[14px] text-danger text-center">{err}</p>}
              {firebaseConfigured && (
                <>
                  <Button
                    kind="primary"
                    size="lg"
                    onClick={async () => {
                      setErr('');
                      try {
                        await signInGoogle();
                      } catch (e) {
                        setErr(authErrorText(e));
                      }
                    }}
                  >
                    <GoogleG /> Continue with Google
                  </Button>
                  <Button size="lg" onClick={() => setEmailOpen(true)}>
                    <Mail size={18} /> Continue with email
                  </Button>
                </>
              )}
              <Button kind={firebaseConfigured ? 'ghost' : 'primary'} size="lg" onClick={next}>
                {firebaseConfigured ? 'Use without an account' : 'Get started'}
              </Button>
              <p className="text-[13px] text-dim text-center">
                {firebaseConfigured ? 'Without an account, your training stays on this phone. You can sign in later and keep everything.' : 'Your training stays on this phone. Works offline.'}
              </p>
              <p className="text-[12px] text-dim text-center leading-snug">
                By continuing you agree to the <LegalLinks open={setLegal} />. ANVIL gives general fitness guidance, not medical advice.
              </p>
            </div>
            <EmailSheet open={emailOpen} onOpenChange={setEmailOpen} />
            <LegalSheet doc={legal} onClose={() => setLegal(null)} />
          </div>
        )}

        {step === 'name' && <NameStep initial={profile.name} onDone={(name) => (saveProfile({ name }), next())} />}

        {step === 'goal' && (
          <Question title="What are you training for?" sub="This sets your rep ranges and the advice Spotr gives you.">
            {GOALS.map((g) => (
              <Option key={g.key} icon={GOAL_ICON[g.key]} title={g.title} detail={g.detail} selected={profile.goal === g.key} onPick={() => (saveProfile({ goal: g.key }), autoNext(next))} />
            ))}
          </Question>
        )}

        {step === 'experience' && (
          <Question title="How long have you been lifting?" sub="Used to pick a starting plan and weekly volume.">
            {EXPERIENCE.map((e) => (
              <Option key={e.key} title={e.title} detail={e.detail} selected={profile.experience === e.key} onPick={() => (saveProfile({ experience: e.key as Experience }), saveSettings({ setsPerMuscleTarget: setsTargetFor(e.key) }), autoNext(next))} />
            ))}
          </Question>
        )}

        {step === 'days' && <DaysStep initial={profile.daysPerWeek} onDone={(d) => (saveProfile({ daysPerWeek: d }), saveSettings({ weeklyTarget: d }), next())} />}

        {step === 'gear' && (
          <Question title="Where do you train?" sub="Plans and exercise suggestions use only what you have. Change it any time in settings.">
            {GEARS.map((g) => (
              <Option key={g.key} icon={GEAR_ICON[g.key]} title={g.title} detail={g.detail} selected={settings.gear === g.key} onPick={() => (saveSettings({ gear: g.key }), autoNext(next))} />
            ))}
          </Question>
        )}

        {step === 'units' && (
          <Question title="Which unit do you lift in?" sub="The other one is always shown smaller underneath. Change it any time.">
            {(['kg', 'lb'] as Unit[]).map((u) => (
              <Option
                key={u}
                title={u === 'kg' ? 'Kilograms' : 'Pounds'}
                detail={u === 'kg' ? 'Most of the world' : 'US and UK gyms'}
                selected={settings.unit === u}
                right={<UnitSample unit={u} />}
                onPick={() => (saveSettings({ unit: u, plates: u === 'kg' ? DEFAULT_PLATES_KG : DEFAULT_PLATES_LB, barKg: u === 'kg' ? 20 : 45 / LB_PER_KG }), autoNext(next))}
              />
            ))}
          </Question>
        )}

        {step === 'body' && <BodyStep unit={settings.unit} onDone={next} />}

        {step === 'theme' && <ThemeStep value={settings.theme} onPick={(t) => saveSettings({ theme: t })} onDone={next} />}

        {step === 'plan' && <PlanStep />}
      </div>
    </Frame>
  );
}

const GOAL_ICON: Record<Goal, JSX.Element> = {
  muscle: <Dumbbell size={22} />,
  strength: <TrendingUp size={22} />,
  leaner: <Target size={22} />,
  fitness: <HeartPulse size={22} />,
};

export const GEAR_ICON: Record<Gear, JSX.Element> = {
  gym: <Building2 size={22} />,
  home: <House size={22} />,
  body: <PersonStanding size={22} />,
};

function autoNext(next: () => void) {
  setTimeout(next, 220); // long enough to see the selection land
}

/**
 * Signed in and the account is on its way from the server: the shape of the Train screen it opens
 * on. A load that finishes quickly shows nothing at all, so it never flashes.
 */
export function AccountLoading() {
  const late = useDelayed(true, 250);
  return (
    <div className="min-h-[100dvh] max-w-[560px] mx-auto px-4 pt-safe" role="status" aria-label="Loading your account">
      <span className="sr-only">Loading your account…</span>
      {late && (
        <div className="fade-in" aria-hidden>
          <div className="pt-5 flex items-start justify-between">
            <div>
              <Skeleton className="h-3.5 w-36 rounded-full" />
              <div className="flex items-center gap-2.5 mt-3">
                <Skeleton className="h-7 w-44 rounded-[10px]" />
                <Skeleton className="h-8 w-14 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-12 w-11 rounded-[14px]" />
          </div>
          <div className="mt-6 rounded-card bg-surface border border-rule p-4">
            <Skeleton className="h-3.5 w-14 rounded-full" />
            <Skeleton className="h-7 w-48 rounded-[10px] mt-3" />
            <Skeleton className="h-3.5 w-56 rounded-full mt-3" />
            <Skeleton className="h-12 w-full rounded-[14px] mt-5" />
          </div>
          <div className="mt-3 rounded-card bg-surface border border-rule px-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className={cx('flex items-center gap-3 py-3.5', i > 0 && 'border-t border-rule')}>
                <Skeleton className="w-11 h-11 rounded-[12px] shrink-0" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-28 rounded-full" />
                  <Skeleton className="h-3 w-44 rounded-full mt-2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="min-h-[100dvh] max-w-[480px] mx-auto px-4 flex flex-col pt-safe pb-safe">{children}</div>;
}

function Question({ title, sub, children, footer }: { title: string; sub?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex-1 flex flex-col">
      <h2 className="display mt-6 text-[28px] text-ink">{title}</h2>
      {sub && <p className="mt-3 text-[15px] text-muted leading-snug">{sub}</p>}
      <div className="mt-7 flex flex-col gap-3">{children}</div>
      <div className="flex-1" />
      {footer && <div className="sticky bottom-0 -mx-4 px-4 pb-6 pt-4 bg-ground">{footer}</div>}
    </div>
  );
}

function Option({ title, detail, selected, onPick, icon, right }: { title: string; detail?: string; selected: boolean; onPick: () => void; icon?: JSX.Element; right?: JSX.Element }) {
  return (
    <button
      onClick={() => {
        play('select');
        onPick();
      }}
      aria-pressed={selected}
      className={cx('btn w-full min-h-[62px] px-4 py-4 rounded-[12px] border-2 text-left flex items-center gap-4 transition-colors', selected ? 'border-accent bg-accent/10' : 'border-transparent bg-surface active:border-rule-strong')}
    >
      {icon && <span className={cx('w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0', selected ? 'btn-primary' : 'bg-sunk text-ink')}>{icon}</span>}
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold text-ink">{title}</span>
        {detail && <span className="block text-[14px] text-muted mt-0.5">{detail}</span>}
      </span>
      {right}
      <span className={cx('w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0', selected ? 'border-accent bg-accent text-on-accent' : 'border-rule-strong')}>{selected && <Check size={14} strokeWidth={3} />}</span>
    </button>
  );
}

function UnitSample({ unit }: { unit: Unit }) {
  const kg = 100;
  const o: Unit = unit === 'kg' ? 'lb' : 'kg';
  const fmt = (u: Unit) => (u === 'kg' ? '100' : '220.5');
  return (
    <span className="flex flex-col items-end leading-none num mr-1">
      <span className="strong text-[17px] text-ink">
        {fmt(unit)}
        <span className="text-[11px] text-muted ml-0.5">{unit}</span>
      </span>
      <span className="text-[11px] text-dim mt-1">
        {fmt(o)} {o}
      </span>
      <span className="sr-only">{kg}</span>
    </span>
  );
}

function NameStep({ initial, onDone }: { initial: string; onDone: (n: string) => void }) {
  const [v, setV] = useState(initial);
  const ok = v.trim().length > 0;
  return (
    <Question
      title="What should we call you?"
      sub="Just a first name is fine."
      footer={
        <Button kind="primary" size="lg" className="w-full" disabled={!ok} onClick={() => onDone(v.trim())}>
          Continue
        </Button>
      }
    >
      <TextInput value={v} onChange={setV} placeholder="Your name" autoFocus onEnter={() => ok && onDone(v.trim())} className="h-12 text-[12px] font-semibold" label="Your name" />
    </Question>
  );
}

function DaysStep({ initial, onDone }: { initial: number | null; onDone: (d: number) => void }) {
  const [d, setD] = useState<number>(initial ?? 3);
  return (
    <Question
      title="How many days a week can you train?"
      sub="Be honest — a plan you can keep beats a perfect one you can’t."
      footer={
        <Button kind="primary" size="lg" className="w-full" onClick={() => onDone(d)}>
          Continue
        </Button>
      }
    >
      <div className="grid grid-cols-5 gap-2">
        {[2, 3, 4, 5, 6].map((n) => (
          <button
            key={n}
            onClick={() => {
              play('select');
              setD(n);
            }}
            aria-pressed={d === n}
            className={cx('btn h-[72px] rounded-[12px] flex flex-col items-center justify-center', d === n ? 'btn-primary' : 'bg-surface text-ink')}
          >
            <span className="display-num text-[24px] num">{n}</span>
            <span className={cx('text-[13px] font-semibold mt-1', d === n ? 'text-on-accent/80' : 'text-dim')}>days</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex justify-between px-1" aria-hidden>
        {DAY_SHORT.map((s, i) => (
          <span key={s} className={cx('w-9 h-9 rounded-full flex items-center justify-center text-[12px]', recommendProgram(d, null, null).week[i] !== null ? 'bg-sunk text-ink font-semibold' : 'text-dim')}>
            {s[0]}
          </span>
        ))}
      </div>
    </Question>
  );
}

function BodyStep({ unit, onDone }: { unit: Unit; onDone: () => void }) {
  const p = useStore((s) => s.profile);
  const [hUnit, setHUnit] = useState<'cm' | 'ft'>(unit === 'lb' ? 'ft' : 'cm');
  const [cm, setCm] = useState(p.heightCm ? String(p.heightCm) : '');
  const [ft, setFt] = useState(p.heightCm ? String(Math.floor(p.heightCm / 30.48)) : '');
  const [inch, setInch] = useState(p.heightCm ? String(Math.round((p.heightCm / 2.54) % 12)) : '');
  const [wt, setWt] = useState(p.weightKg ? String(Math.round((unit === 'kg' ? p.weightKg : p.weightKg * LB_PER_KG) * 10) / 10) : '');
  const [sex, setSex] = useState<'male' | 'female' | 'skip'>(p.sex ?? 'skip');
  const [year, setYear] = useState(p.birthYear ? String(p.birthYear) : '');
  const save = () => {
    const height = hUnit === 'cm' ? Number(cm) || null : ft || inch ? (Number(ft) * 12 + Number(inch || 0)) * 2.54 : null;
    const w = wt ? fromDisplay(Number(wt.replace(',', '.')), unit) : null;
    saveProfile({ heightCm: height, weightKg: w, sex: sex === 'skip' ? null : sex, birthYear: year ? Number(year) : null });
    const st = getState();
    const saved = st.profile.weightKg;
    if (saved) {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      putDoc('body', { id: 'bw-' + date, date, weightKg: saved, chestCm: null, armsCm: null, waistCm: null, hipsCm: null, thighsCm: null, updatedAt: Date.now() });
    }
    onDone();
  };
  return (
    <Question
      title="About you"
      sub="All optional. Used to compare your lifts to your bodyweight and track weight against your goal. Never shared."
      footer={
        <div className="flex gap-3">
          <Button kind="ghost" size="lg" onClick={onDone}>
            Skip
          </Button>
          <Button kind="primary" size="lg" className="flex-1" onClick={save}>
            Continue
          </Button>
        </div>
      }
    >
      <Field label="Bodyweight">
        <div className="relative">
          <TextInput value={wt} onChange={setWt} inputMode="decimal" placeholder={unit === 'kg' ? 'e.g. 72.5' : 'e.g. 160'} label="Bodyweight" />
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-dim text-[15px]">{unit}</span>
        </div>
      </Field>
      <Field
        label="Height"
        right={<Segmented value={hUnit} onChange={setHUnit} options={[{ value: 'cm', label: 'cm' }, { value: 'ft', label: 'ft / in' }]} className="w-[160px]" />}
      >
        {hUnit === 'cm' ? (
          <div className="relative">
            <TextInput value={cm} onChange={setCm} inputMode="decimal" placeholder="e.g. 175" label="Height in cm" />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-dim text-[15px]">cm</span>
          </div>
        ) : (
          <div className="flex gap-2">
            <div className="relative flex-1">
              <TextInput value={ft} onChange={setFt} inputMode="numeric" placeholder="5" label="Feet" />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-dim text-[15px]">ft</span>
            </div>
            <div className="relative flex-1">
              <TextInput value={inch} onChange={setInch} inputMode="numeric" placeholder="10" label="Inches" />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-dim text-[15px]">in</span>
            </div>
          </div>
        )}
      </Field>
      <Field label="Sex">
        <Segmented value={sex} onChange={setSex} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'skip', label: 'Prefer not' }]} />
      </Field>
      <Field label="Year of birth">
        <TextInput value={year} onChange={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="e.g. 1998" label="Year of birth" />
      </Field>
    </Question>
  );
}

function Field({ label, children, right }: { label: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 min-h-[32px]">
        <span className="text-[15px] font-semibold text-ink">{label}</span>
        {right}
      </div>
      {children}
    </div>
  );
}

/** Each preview card renders in its own theme, whatever the current one is. */
function ThemeStep({ value, onPick, onDone }: { value: Theme; onPick: (t: Theme) => void; onDone: () => void }) {
  return (
    <Question
      title="Pick your look"
      sub="Dark is easier on the eyes in most gyms. You can switch in settings."
      footer={
        <Button kind="primary" size="lg" className="w-full" onClick={onDone}>
          Continue
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        {(['dark', 'light'] as Theme[]).map((t) => (
          <ThemePreview key={t} theme={t} selected={value === t} onPick={() => onPick(t)} />
        ))}
      </div>
    </Question>
  );
}

export function ThemePreview({ theme, selected, onPick }: { theme: Theme; selected: boolean; onPick: () => void }) {
  return (
    <button
      data-theme={theme}
      onClick={() => {
        play('select');
        onPick();
      }}
      aria-pressed={selected}
      aria-label={theme === 'dark' ? 'Dark theme' : 'Light theme'}
      className={cx('btn rounded-[12px] p-3 text-left bg-ground border-2 transition-colors', selected ? 'border-accent' : 'border-rule')}
    >
      <div className="rounded-[14px] bg-surface p-2.5">
        <div className="strong text-[13px] text-ink">Bench Press</div>
        {[1, 2].map((n) => (
          <div key={n} className="mt-1.5 flex items-center gap-1.5 rounded-[8px] bg-sunk px-1.5 py-1">
            <span className="text-[10px] text-dim w-3 num">{n}</span>
            <span className="text-[11px] text-ink font-semibold num flex-1 whitespace-nowrap">60 kg</span>
            <span className="text-[11px] text-ink num flex-1">10</span>
            <span className={cx('w-4 h-4 rounded-[5px] flex items-center justify-center', n === 1 ? 'bg-accent text-on-accent' : 'border border-rule-strong')}>{n === 1 && <Check size={10} strokeWidth={3} />}</span>
          </div>
        ))}
        <div className="mt-2 h-6 rounded-[8px] btn-primary text-[10px] font-semibold flex items-center justify-center">Finish</div>
      </div>
      <div className="mt-2.5 flex items-center justify-between">
        <span className="text-[15px] font-bold text-ink">{theme === 'dark' ? 'Dark' : 'Light'}</span>
        <span className={cx('w-5 h-5 rounded-full border-2 flex items-center justify-center', selected ? 'border-accent bg-accent text-on-accent' : 'border-rule-strong')}>{selected && <Check size={12} strokeWidth={3} />}</span>
      </div>
    </button>
  );
}

function PlanStep() {
  const p = useStore((s) => s.profile);
  const rec = recommendProgram(p.daysPerWeek, p.experience, p.goal);
  const [pick, setPick] = useState<Program | 'own'>(rec);
  const [showAll, setShowAll] = useState(false);
  const finishing = useRef(false);
  const finish = () => {
    if (finishing.current) return;
    finishing.current = true;
    if (pick !== 'own') {
      const { templates, schedule } = programTemplates(pick, getState().settings.gear);
      for (const t of templates) putDoc('templates', t);
      saveSettings({ schedule, weeklyTarget: Math.max(1, schedule.week.filter(Boolean).length) });
    }
    play('triad', { force: true });
    resetLayers();
    setTourState('pending'); // Spotr shows them around once they're in
    saveProfile({ onboarded: true });
    // "build my own" goes straight into building the week
    if (pick === 'own') setTimeout(() => setUI({ splitWizard: true }), 350);
  };
  const list = showAll ? PROGRAMS : [rec];
  return (
    <Question
      title={`${p.name ? p.name + ', h' : 'H'}ere’s a plan to start`}
      sub={`Picked for ${p.daysPerWeek ?? 3} days a week${p.experience === 'new' ? ' and someone new to lifting' : ''}. Weights start empty — you fill them in your first session.`}
      footer={
        <Button kind="primary" size="lg" className="w-full" onClick={finish}>
          {pick === 'own' ? 'Build my own split' : `Use ${pick.name}`}
        </Button>
      }
    >
      {list.map((pr) => (
        <ProgramCard key={pr.key} p={pr} selected={pick !== 'own' && pick.key === pr.key} badge={pr.key === rec.key ? 'For you' : undefined} onPick={() => setPick(pr)} />
      ))}
      {!showAll && (
        <button className="h-12 text-[15px] text-accent-ink font-bold" onClick={() => (play('select'), setShowAll(true))}>
          See all {PROGRAMS.length} splits
        </button>
      )}
      <Option title="I’ll build my own" detail="Pick your days and make your own workouts next." selected={pick === 'own'} onPick={() => setPick('own')} icon={<Activity size={22} />} />
    </Question>
  );
}

export function ProgramCard({ p, selected, badge, onPick, inSheet }: { p: Program; selected: boolean; badge?: string; onPick: () => void; inSheet?: boolean }) {
  const gear = useStore((s) => s.settings.gear);
  const days = useMemo(() => (selected ? programPreview(p, gear) : []), [p, gear, selected]);
  return (
    <button
      onClick={() => {
        play('select');
        onPick();
      }}
      aria-pressed={selected}
      className={cx('btn w-full rounded-[12px] border-2 p-4 text-left transition-colors', selected ? 'border-accent bg-accent/10' : cx('border-transparent', inSheet ? 'bg-sunk' : 'bg-surface'))}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="strong text-[18px] text-ink">{p.name}</span>
            {badge && <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-accent text-on-accent">{badge}</span>}
          </div>
          <div className="text-[15px] text-muted mt-1">{p.blurb}</div>
        </div>
        <span className={cx('w-6 h-6 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0', selected ? 'border-accent bg-accent text-on-accent' : 'border-rule-strong')}>{selected && <Check size={14} strokeWidth={3} />}</span>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1">
        {p.week.map((d, i) => (
          <div key={i} className={cx('rounded-[10px] py-2 text-center', d === null ? 'bg-transparent' : selected ? 'bg-accent text-on-accent' : inSheet ? 'bg-surface' : 'bg-sunk')}>
            <div className={cx('text-[10px] font-semibold', d !== null && selected ? 'text-on-accent/75' : 'text-dim')}>{DAY_SHORT[i]}</div>
            <div className={cx('text-[11px] font-bold truncate px-0.5', d === null ? 'text-dim' : selected ? 'text-on-accent' : 'text-ink')}>{d === null ? 'Rest' : shortDay(p.days[d].name)}</div>
          </div>
        ))}
      </div>
      {selected && (
        <div className="mt-4 text-[14px] text-muted leading-snug">
          {days.map((d) => (
            <div key={d.name} className="mt-1">
              <span className="text-ink font-bold">{d.name}:</span> {d.exercises.join(', ')}
            </div>
          ))}
        </div>
      )}
    </button>
  );
}

function shortDay(n: string): string {
  const m = n.match(/^(Upper|Lower|Full Body) (A|B|C|Power|Hypertrophy)$/);
  if (m) return (m[1] === 'Full Body' ? 'Full' : m[1].slice(0, 2)) + ' ' + (m[2].length > 1 ? m[2][0] + m[2].slice(1, 3).toLowerCase() : m[2]);
  const known: Record<string, string> = { 'Chest & Back': 'Ch+Bk', 'Shoulders & Arms': 'Sh+Arm', Shoulders: 'Delts' };
  return known[n] ?? n.split(/[ &]/)[0].slice(0, 6);
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.87h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.75 2.98-4.32 2.98-7.34zM12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.06v2.59A10 10 0 0 0 12 22zM6.4 13.9a6 6 0 0 1 0-3.8V7.51H3.06a10 10 0 0 0 0 8.98L6.4 13.9zM12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.51L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98z" />
    </svg>
  );
}
