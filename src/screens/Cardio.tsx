/**
 * After the last set: cardio or the cool-down. Kept as simple as possible:
 *
 *   AfterChoice  two cards, each saying when it is the better pick and why
 *   CardioStage  pick what you're doing (a picture), pick how long (or no limit), Start.
 *                Then one big clock with Pause and Done.
 *
 * Either choice is the last step: finishing cardio or the cool-down saves the workout (Runner finishWorkout).
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bike, Check, ChevronRight, Footprints, HeartPulse, Pause, Play, Waves, Wind, X, Zap } from 'lucide-react';
import { useStore } from '../store/store';
import type { Workout } from '../lib/types';
import { addCardio } from '../store/cardio';
import { Button, Confirm, cx, IconButton } from '../ui/kit';
import { haptic, play } from '../ui/sound';

// ---------- the choice ----------

export function AfterChoice({ w, onBack, onCardio, onCoolDown }: { w: Workout; onBack: () => void; onCardio: () => void; onCoolDown: () => void }) {
  const goal = useStore((s) => s.profile.goal);
  // fat loss and general fitness lean towards cardio; strength and size towards recovering well
  const pick: 'cardio' | 'cool' = goal === 'leaner' || goal === 'fitness' ? 'cardio' : 'cool';
  return (
    <>
      <Header title="Lifting done" sub={w.name} onBack={onBack} backLabel="Back to workout" />
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
        <h1 className="display text-[28px] text-ink leading-tight">How do you want to finish?</h1>
        <p className="text-[15px] text-muted mt-1.5 leading-snug">Pick one. Your workout is saved when it's done.</p>

        <ChoiceCard
          className="mt-5"
          tone="accent"
          icon={<HeartPulse size={22} strokeWidth={2.2} />}
          title="Cardio"
          meta="10–30 min at your own pace"
          tag={pick === 'cardio' ? 'Fits your goal' : undefined}
          best={['Fat loss, heart health or stamina is the goal', 'You still have energy left after lifting']}
          why="Lifting first keeps your strength sets fresh. Easy to moderate cardio afterwards adds calories burned and fitness without eating into your muscle gains."
          onClick={onCardio}
        />
        <ChoiceCard
          className="mt-3"
          tone="calm"
          icon={<Wind size={22} strokeWidth={2.2} />}
          title="Cool down"
          meta="3–8 min of guided stretching"
          tag={pick === 'cool' ? 'Fits your goal' : undefined}
          best={['You trained heavy or hard today', 'You are short on time or energy']}
          why="Brings your heart rate down gently and keeps your joints moving well. It won't stop next-day soreness, but it helps you wind down."
          onClick={onCoolDown}
        />
        <p className="text-[12px] text-dim mt-4 leading-snug px-1">Tip: if your next session is legs, keep today's cardio easy so your legs recover in time.</p>
      </div>
    </>
  );
}

function ChoiceCard({ icon, title, meta, best, why, tag, tone, onClick, className }: { icon: React.ReactNode; title: string; meta: string; best: string[]; why: string; tag?: string; tone: 'accent' | 'calm'; onClick: () => void; className?: string }) {
  return (
    <button onClick={() => (play('select'), onClick())} className={cx('btn w-full text-left rounded-[22px] border bg-surface p-4 active:scale-[0.99] transition-transform', tag ? 'border-accent' : 'border-rule', className)}>
      <span className="flex items-center gap-3">
        <span className={cx('w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0', tone === 'accent' ? 'bg-accent text-on-accent' : 'bg-sunk text-ink border border-rule')}>{icon}</span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2">
            <span className="display text-[21px] text-ink leading-none">{title}</span>
            {tag && <span className="h-[22px] px-2 rounded-full bg-accent/12 text-accent-ink text-[11px] font-bold inline-flex items-center">{tag}</span>}
          </span>
          <span className="block text-[13px] text-muted mt-1">{meta}</span>
        </span>
        <ChevronRight size={20} className="text-dim shrink-0" />
      </span>
      <span className="block mt-3.5 text-[11px] font-bold tracking-[0.08em] text-dim">BEST WHEN</span>
      <span className="mt-1.5 flex flex-col gap-1.5">
        {best.map((b) => (
          <span key={b} className="flex gap-2 text-[14px] text-ink leading-snug">
            <Check size={16} strokeWidth={3} className="text-accent-ink shrink-0 mt-[2px]" />
            {b}
          </span>
        ))}
      </span>
      <span className="block mt-3 pt-3 border-t border-rule text-[13px] text-muted leading-snug">{why}</span>
    </button>
  );
}

function Header({ title, sub, onBack, backLabel, icon = 'back' }: { title: string; sub?: string; onBack: () => void; backLabel: string; icon?: 'back' | 'close' }) {
  return (
    <div className="pt-safe shrink-0">
      <div className="flex items-center gap-2 px-2 h-14">
        <IconButton label={backLabel} onClick={onBack} filled>
          {icon === 'back' ? <ArrowLeft size={22} /> : <X size={22} />}
        </IconButton>
        <div className="flex-1 min-w-0 px-1">
          <div className="text-[15px] font-bold text-ink">{title}</div>
          {sub && <div className="text-[12px] text-dim truncate">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

// ---------- pick and go ----------

const KINDS = [
  { id: 'Walk', icon: Footprints },
  { id: 'Run', icon: Zap },
  { id: 'Cycle', icon: Bike },
  { id: 'Row', icon: Waves },
  { id: 'Other', icon: HeartPulse },
] as const;
const TIMES = [0, 10, 15, 20, 30] as const; // 0 = no limit

const PREF = 'anvil:cardio-pick';
function loadPick(): { kind: string; mins: number } {
  try {
    const v = JSON.parse(localStorage.getItem(PREF) ?? 'null');
    return { kind: KINDS.some((k) => k.id === v?.kind) ? v.kind : 'Walk', mins: (TIMES as readonly number[]).includes(v?.mins) ? v.mins : 15 };
  } catch {
    return { kind: 'Walk', mins: 15 };
  }
}

const fmt = (s: number) => {
  s = Math.max(0, Math.floor(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function CardioStage({ w, onBack, onDone }: { w: Workout | null; onBack: () => void; onDone: () => void }) {
  const [go, setGo] = useState<{ kind: string; mins: number } | null>(null);
  if (go) return <CardioRun kind={go.kind} mins={go.mins} workoutId={w?.id ?? null} onDone={onDone} />;
  return <CardioPick onBack={onBack} onStart={setGo} />;
}

function CardioPick({ onBack, onStart }: { onBack: () => void; onStart: (p: { kind: string; mins: number }) => void }) {
  const [pick, setPickRaw] = useState(loadPick);
  const set = (p: Partial<typeof pick>) => {
    const next = { ...pick, ...p };
    setPickRaw(next);
    try {
      localStorage.setItem(PREF, JSON.stringify(next));
    } catch {}
  };
  return (
    <>
      <Header title="Cardio" sub="Last step" onBack={onBack} backLabel="Back" />
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-6">
        <h1 className="display text-[28px] text-ink leading-tight mt-2">What are you doing?</h1>
        <div className="grid grid-cols-5 gap-2 mt-4" role="radiogroup" aria-label="Cardio">
          {KINDS.map(({ id, icon: I }) => {
            const on = pick.kind === id;
            return (
              <button key={id} role="radio" aria-checked={on} onClick={() => (play('select'), set({ kind: id }))} className={cx('btn rounded-[18px] border py-3 flex flex-col items-center gap-1.5', on ? 'bg-heat/12 border-heat text-ink' : 'bg-surface border-rule text-muted')}>
                <I size={24} strokeWidth={2.2} className={on ? 'text-heat' : ''} />
                <span className="text-[13px] font-semibold">{id}</span>
              </button>
            );
          })}
        </div>

        <h2 className="display text-[22px] text-ink leading-tight mt-8">How long?</h2>
        <div className="grid grid-cols-5 gap-2 mt-3" role="radiogroup" aria-label="How long">
          {TIMES.map((m) => {
            const on = pick.mins === m;
            return (
              <button key={m} role="radio" aria-checked={on} onClick={() => (play('select'), set({ mins: m }))} className={cx('btn h-14 rounded-[18px] border flex flex-col items-center justify-center', on ? 'bg-heat/12 border-heat text-ink' : 'bg-surface border-rule text-muted')}>
                <span className="text-[18px] font-bold num leading-none">{m ? m : '∞'}</span>
                <span className="text-[11px] font-semibold mt-1">{m ? 'min' : 'no limit'}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-8 rounded-[18px] bg-sunk border border-rule p-4">
          <div className="text-[14px] font-bold text-ink">How hard?</div>
          <p className="text-[14px] text-muted mt-1 leading-snug">Easy to moderate. You can still talk in full sentences, but you breathe harder than on a walk. This pace suits most days after lifting.</p>
        </div>
      </div>
      <div className="shrink-0 px-5 pt-3 pb-safe">
        <Button kind="primary" size="lg" className="w-full mb-3" onClick={() => onStart(pick)}>
          <Play size={18} fill="currentColor" /> Start
        </Button>
      </div>
    </>
  );
}

function CardioRun({ kind, mins, workoutId, onDone }: { kind: string; mins: number; workoutId: string | null; onDone: () => void }) {
  const clock = useRef({ start: Date.now(), paused: 0, pausedAt: 0 });
  const [, force] = useState(0);
  const [asking, setAsking] = useState(false);
  const [doneSecs, setDoneSecs] = useState<number | null>(null);
  const rang = useRef(false);
  const c = clock.current;
  const now = Date.now();
  const el = (now - c.start - c.paused - (c.pausedAt ? now - c.pausedAt : 0)) / 1000;
  const goal = mins * 60;
  const reached = goal > 0 && el >= goal;
  const K = KINDS.find((k) => k.id === kind) ?? KINDS[0];

  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);
  // the goal time: one chime, then the clock keeps going until you press Done
  useEffect(() => {
    if (reached && !rang.current && !c.pausedAt) {
      rang.current = true;
      play('chime');
      haptic('chime');
    }
  });
  // keep the screen on
  useEffect(() => {
    let lock: any = null;
    let gone = false;
    const get = async () => {
      try {
        lock = await (navigator as any).wakeLock?.request('screen');
        if (gone) lock?.release?.();
      } catch {}
    };
    void get();
    const vis = () => document.visibilityState === 'visible' && void get();
    document.addEventListener('visibilitychange', vis);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', vis);
      lock?.release?.().catch?.(() => {});
    };
  }, []);

  const toggle = () => {
    play('select');
    const n = Date.now();
    if (c.pausedAt) (c.paused += n - c.pausedAt, (c.pausedAt = 0));
    else c.pausedAt = n;
    force((x) => x + 1);
  };
  const finish = () => {
    const secs = Math.round(el);
    if (secs >= 60) addCardio({ at: Date.now(), seconds: secs, activity: kind, format: goal ? 'steady' : 'open', workoutId });
    setDoneSecs(secs);
  };

  if (doneSecs !== null)
    return (
      <div className="flex-1 flex flex-col px-6 pt-safe pb-safe">
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <span className="w-20 h-20 rounded-full bg-heat text-on-heat flex items-center justify-center">
            <Check size={38} strokeWidth={3} />
          </span>
          <h1 className="display text-[30px] text-ink mt-5">Great job!</h1>
          <div className="display-num num text-[48px] text-ink mt-1 leading-none">{fmt(doneSecs)}</div>
          <p className="text-[16px] text-muted mt-2">{kind}</p>
        </div>
        <Button kind="primary" size="lg" className="w-full mb-4" onClick={onDone}>
          Finish workout
        </Button>
      </div>
    );

  const R = 124;
  const C = 2 * Math.PI * R;
  const frac = goal ? Math.min(1, el / goal) : (el % 60) / 60;
  return (
    <>
      <div className="pt-safe shrink-0 h-14" />
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6">
        <span className="inline-flex items-center gap-2 text-[17px] font-bold text-ink">
          <K.icon size={22} className="text-heat" /> {kind}
        </span>
        <div className="relative mt-6" style={{ width: 284, height: 284 }}>
          <svg width="284" height="284" viewBox="0 0 284 284" className="-rotate-90" style={{ overflow: 'visible' }}>
            <defs>
              <linearGradient id="fx-cardio" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" className="fx-stop-2" />
                <stop offset="1" className="fx-stop-1" />
              </linearGradient>
            </defs>
            <circle cx="142" cy="142" r={R} fill="none" strokeWidth="16" className="stroke-sunk" />
            <circle cx="142" cy="142" r={R} fill="none" strokeWidth="16" strokeLinecap="round" stroke="url(#fx-cardio)" className="fx-ring" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - frac), transition: 'stroke-dashoffset 250ms linear' }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="display-num num text-[68px] text-ink leading-none">{fmt(el)}</div>
            <div className="text-[15px] font-semibold text-muted mt-2">{c.pausedAt ? 'Paused' : reached ? 'Goal done!' : goal ? `of ${mins} min` : 'Keep going'}</div>
          </div>
        </div>
      </div>
      <div className="shrink-0 px-5 pt-2 pb-safe">
        <div className="flex gap-3 mb-4">
          <Button size="lg" className="flex-1" onClick={toggle}>
            {c.pausedAt ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />} {c.pausedAt ? 'Resume' : 'Pause'}
          </Button>
          <Button kind="primary" size="lg" className="flex-1" onClick={() => (play('select'), el >= 60 ? finish() : setAsking(true))}>
            <Check size={20} strokeWidth={3} /> Done
          </Button>
        </div>
      </div>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title="Less than a minute"
        body="Cardio under a minute isn't saved. Finish the workout anyway?"
        confirm="Finish workout"
        cancel="Keep going"
        onConfirm={onDone}
      />
    </>
  );
}
