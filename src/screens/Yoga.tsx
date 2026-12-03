/**
 * Yoga: classical asanas with a diagram, the steps, the breath and who should leave each out,
 * plus Surya Namaskar. Start opens a guided timer: a ring counting down the hold, the next pose
 * shown ahead, a soft tick between poses and a chime at the end of each hold.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward, Sun, X } from 'lucide-react';
import { ASANAS, asanaPlan, planSeconds, SURYA, SURYA_ROUNDS, SURYA_SECS, suryaPlan, YOGA_GROUPS, type Asana, type YogaStep } from '../lib/yoga';
import { dayKey } from '../lib/streak';
import { addStretch } from '../store/recovery';
import { Figure } from '../ui/Figure';
import { Button, Card, cx, IconButton, Screen, Sheet } from '../ui/kit';
import { play, haptic } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';

const holdLabel = (a: Asana) => (a.hold >= 60 ? `${Math.round(a.hold / 60)} min` : `${a.hold} s`) + (a.sides ? ' each side' : '');
const mins = (s: number) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);

let startSession: (plan: YogaStep[], title: string) => void = () => {};

export function Yoga() {
  const open = useUI((u) => u.yoga);
  const [view, setView] = useState<Asana | 'surya' | null>(null);
  const [plan, setPlan] = useState<{ steps: YogaStep[]; title: string } | null>(null);
  startSession = (steps, title) => setPlan({ steps, title });
  return (
    <>
      <Sheet open={open} onOpenChange={(v) => (setUI({ yoga: v }), !v && setView(null))} title="Yoga" tall>
        {view === null ? <Library onPick={setView} /> : view === 'surya' ? <Surya onBack={() => setView(null)} /> : <Detail a={view} onBack={() => setView(null)} />}
      </Sheet>
      <Screen open={!!plan} onOpenChange={(v) => !v && setPlan(null)} z={50}>
        {(close) => (plan ? <Session steps={plan.steps} title={plan.title} close={close} /> : null)}
      </Screen>
    </>
  );
}

function Library({ onPick }: { onPick: (v: Asana | 'surya') => void }) {
  return (
    <>
      <p className="text-[15px] text-muted leading-snug">Classical asanas from Hatha yoga. Each one shows how to get into it, how to breathe, and when to leave it out.</p>
      <button onClick={() => (play('select'), onPick('surya'))} className="btn w-full mt-4 text-left">
        <Card className="p-4 flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-[12px] bg-heat text-on-heat flex items-center justify-center shrink-0">
            <Sun size={22} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[16px] font-bold text-ink">Surya Namaskar</span>
            <span className="block text-[13px] text-muted mt-0.5">Sun salutation · 12 positions, one breath each</span>
          </span>
          <ChevronRight size={19} className="text-dim shrink-0" />
        </Card>
      </button>
      {YOGA_GROUPS.map((g) => (
        <section key={g} className="mt-6">
          <h3 className="text-[13px] font-semibold text-muted mb-2 px-1">{g}</h3>
          <Card className="divide-y divide-rule overflow-hidden">
            {ASANAS.filter((a) => a.group === g).map((a) => (
              <button key={a.id} onClick={() => (play('select'), onPick(a))} className="w-full flex items-center gap-3 px-3 py-2.5 text-left active:bg-sunk">
                <span className="w-[58px] h-[48px] rounded-[10px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
                  <Figure id={a.pose} size={58} at={0} decorative />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[16px] font-bold text-ink truncate">{a.sanskrit}</span>
                  <span className="block text-[13px] text-muted truncate">{a.english}</span>
                </span>
                <span className="text-[12px] text-dim shrink-0 text-right">{holdLabel(a)}</span>
              </button>
            ))}
          </Card>
        </section>
      ))}
    </>
  );
}

function BackRow({ onBack }: { onBack: () => void }) {
  return (
    <button onClick={() => (play('select'), onBack())} className="btn -mt-1 mb-3 inline-flex items-center gap-1 text-[15px] font-semibold text-muted">
      <ChevronLeft size={18} /> All poses
    </button>
  );
}

function Detail({ a, onBack }: { a: Asana; onBack: () => void }) {
  const plan = useMemo(() => asanaPlan(a), [a]);
  return (
    <>
      <BackRow onBack={onBack} />
      <div className="rounded-[20px] bg-sunk flex items-center justify-center py-3">
        <Figure id={a.pose} size={230} animate={a.pose === 'cat-cow'} />
      </div>
      <h2 className="display text-[26px] text-ink mt-4 leading-tight">{a.sanskrit}</h2>
      <p className="text-[15px] text-muted mt-0.5">
        {a.english} · {holdLabel(a)}
      </p>
      <ol className="mt-4 space-y-2.5">
        {a.steps.map((t, i) => (
          <li key={i} className="flex gap-3 text-[15px] text-ink leading-snug">
            <span className="w-4 shrink-0 font-bold text-heat num">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <p className="text-[15px] text-ink leading-snug mt-4">
        <b className="font-semibold">Breath.</b> <span className="text-muted">{a.breath}</span>
      </p>
      <p className="text-[15px] text-ink leading-snug mt-2">
        <b className="font-semibold">Why.</b> <span className="text-muted">{a.benefits}</span>
      </p>
      <Card className="px-4 py-3 mt-4">
        <p className="text-[14px] leading-snug">
          <b className="font-semibold text-ink">Leave it out if:</b> <span className="text-muted">{a.avoid}</span>
        </p>
      </Card>
      <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => startSession(plan, a.sanskrit)}>
        Start · {mins(planSeconds(plan))}
      </Button>
    </>
  );
}

function Surya({ onBack }: { onBack: () => void }) {
  const [rounds, setRounds] = useState<number>(3);
  const plan = useMemo(() => suryaPlan(rounds), [rounds]);
  return (
    <>
      <BackRow onBack={onBack} />
      <h2 className="display text-[26px] text-ink leading-tight">Surya Namaskar</h2>
      <p className="text-[15px] text-muted mt-1 leading-snug">Twelve positions flowing on the breath. One round leads with the right leg, then the left. Move slowly; skip any position that hurts.</p>
      <div className="mt-4">
        <div className="text-[13px] font-semibold text-muted mb-2 px-1">Rounds</div>
        <div className="grid grid-cols-4 gap-2">
          {SURYA_ROUNDS.map((r) => (
            <button key={r} onClick={() => (play('select'), setRounds(r))} className={cx('btn h-11 rounded-[12px] text-[15px] font-semibold num', rounds === r ? 'bg-ink text-ground' : 'bg-sunk text-ink')}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <Card className="mt-4 divide-y divide-rule overflow-hidden">
        {SURYA.map((p, i) => (
          <div key={i} className="flex items-center gap-3 px-3 py-2">
            <span className="w-5 text-[13px] font-bold text-heat num text-center shrink-0">{i + 1}</span>
            <span className="w-[52px] h-[43px] rounded-[9px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
              <Figure id={p.pose} size={52} at={0} decorative />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-ink truncate">{p.name}</span>
              <span className="block text-[12px] text-muted truncate">{p.english}</span>
            </span>
          </div>
        ))}
      </Card>
      <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => startSession(plan, 'Surya Namaskar')}>
        Start · {rounds} {rounds === 1 ? 'round' : 'rounds'}, {mins(planSeconds(plan))}
      </Button>
      <p className="text-[12px] text-dim text-center mt-3">{SURYA_SECS} seconds a position. Leave it out if you’re pregnant or have a back, wrist or heart problem.</p>
    </>
  );
}

/** The guided timer. Time only runs while it's on screen and not paused. */
function Session({ steps, title, close }: { steps: YogaStep[]; title: string; close: () => void }) {
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(steps[0].secs * 1000);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const held = useRef(0);
  const logged = useRef(false);
  const step = steps[i];
  const next = steps[i + 1] ?? null;
  const quick = step.secs <= SURYA_SECS; // a flow (one breath per position) ticks; a hold chimes

  // keep the screen awake during practice, when the phone allows it
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    void nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, []);

  useEffect(() => {
    if (paused || done) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      held.current += dt;
      setLeft((l) => l - dt);
    }, 200);
    return () => clearInterval(id);
  }, [paused, done, i]);

  const go = (to: number) => {
    if (to >= steps.length) return finish();
    const k = Math.max(0, to);
    setI(k);
    setLeft(steps[k].secs * 1000);
  };

  const finish = () => {
    setDone(true);
    play('chime');
    haptic('chime');
    const secs = Math.round(held.current / 1000);
    if (!logged.current && secs >= 60) {
      logged.current = true;
      addStretch({ date: dayKey(Date.now()), at: Date.now(), mode: 'full', seconds: secs, workoutId: null });
    }
  };

  useEffect(() => {
    if (left > 0 || done) return;
    if (quick) play('tick');
    else {
      play('chime');
      haptic('chime');
    }
    go(i + 1);
  }, [left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const frac = Math.max(0, Math.min(1, 1 - left / (step.secs * 1000)));
  const size = 248;
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const shown = Math.max(0, Math.ceil(left / 1000));

  if (done)
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <Figure id="yoga-pranamasana" size={180} />
        <h2 className="display text-[28px] text-ink mt-4">Namaste</h2>
        <p className="text-[15px] text-muted mt-1">
          {title} · {mins(Math.max(1, Math.round(held.current / 1000)))}
        </p>
        {logged.current && <p className="text-[13px] text-dim mt-1">Counts towards your stretch XP today</p>}
        <Button kind="primary" size="lg" className="w-full max-w-[320px] mt-8" onClick={close}>
          Done
        </Button>
      </div>
    );

  return (
    <div className="flex-1 flex flex-col min-h-0" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center gap-2 px-4 pt-4">
        <IconButton label="End practice" onClick={close}>
          <X size={22} />
        </IconButton>
        <span className="flex-1 text-center text-[13px] text-muted truncate">{step.sub}</span>
        <span className="w-10 text-right text-[13px] text-dim num">
          {i + 1}/{steps.length}
        </span>
      </div>
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6">
        <div className="relative" style={{ width: size, height: size }}>
          <svg width={size} height={size} className="absolute inset-0" aria-hidden>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--rule))" strokeWidth={6} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--heat))" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <Figure id={step.pose} size={190} animate={step.pose === 'cat-cow'} />
          </div>
        </div>
        <h2 className="display text-[26px] text-ink mt-5 text-center leading-tight">{step.name}</h2>
        <p className="text-[15px] text-muted mt-1 text-center leading-snug max-w-[340px]">{step.cue}</p>
        <div className="display-num num text-[54px] text-ink mt-2 leading-none">
          {Math.floor(shown / 60)}:{String(shown % 60).padStart(2, '0')}
        </div>
      </div>
      <div className="px-4 pb-5">
        <Card className="px-4 py-2.5 flex items-center gap-2 min-h-[44px]">
          <span className="text-[12px] text-dim">Next</span>
          <span className="text-[14px] font-semibold text-ink truncate">{!next ? 'Finish' : next.name !== step.name ? next.name : next.cue === 'Change sides.' ? 'Change sides' : `Hold for ${next.secs} s`}</span>
        </Card>
        <div className="flex gap-3 mt-3">
          <Button size="lg" className="flex-1" aria-label="Previous" disabled={i === 0} onClick={() => go(i - 1)}>
            <SkipBack size={20} />
          </Button>
          <Button size="lg" kind="primary" className="flex-1" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={20} /> : <Pause size={20} />}
          </Button>
          <Button size="lg" className="flex-1" aria-label="Skip" onClick={() => go(i + 1)}>
            <SkipForward size={20} />
          </Button>
        </div>
      </div>
    </div>
  );
}
