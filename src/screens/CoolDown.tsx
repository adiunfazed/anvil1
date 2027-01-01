/**
 * Guided warm-up and cool-down. Both are part of every session (see store/sessionFlow): the
 * warm-up opens a session, the cool-down closes it. The cool-down can also be run on its own
 * from Train → Stretch. Each move shows its name, a posture diagram and the timer; stretches can
 * be held 30 s, 1 min or 3 min.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react';
import { CooldownTimer } from '../lib/cooldownTimer';
import { dayKey, qualifies } from '../lib/streak';
import { buildCooldown, buildWarmup, cooldownSeconds, counts, DEFAULT_HOLD, DEFAULT_SQUEEZE, focusFrom, HOLD_OPTIONS, KEGEL_REPS, sessionFocus, SQUEEZE_OPTIONS, STRETCH_XP, type CooldownMode, type Focus, type HoldOption, type SqueezeOption, type StretchStep } from '../lib/stretches';
import { today as todayPlan } from '../lib/programs';
import type { Workout } from '../lib/types';
import { addStretch, stretchedAfter, useStretches } from '../store/recovery';
import { setStage, wasFinisher } from '../store/sessionFlow';
import { dismiss, getState, lookupExercise, useStore } from '../store/store';
import { useNow } from '../store/rest';
import { Figure } from '../ui/Figure';
import { Button, Card, Confirm, cx, IconButton, Screen, toast } from '../ui/kit';
import { haptic, play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';

const mins = (s: number) => Math.max(1, Math.round(s / 60));
const holdLabel = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

// remembered on this phone: how long you like to hold stretches
const HOLD_KEY = 'anvil:stretch-hold';
function loadHold(): HoldOption {
  try {
    const v = Number(localStorage.getItem(HOLD_KEY));
    return (HOLD_OPTIONS as readonly number[]).includes(v) ? (v as HoldOption) : DEFAULT_HOLD;
  } catch {
    return DEFAULT_HOLD;
  }
}
function saveHold(v: HoldOption) {
  try {
    localStorage.setItem(HOLD_KEY, String(v));
  } catch {}
}

const SQUEEZE_KEY = 'anvil:kegel-squeeze';
function loadSqueeze(): SqueezeOption {
  try {
    const v = Number(localStorage.getItem(SQUEEZE_KEY));
    return (SQUEEZE_OPTIONS as readonly number[]).includes(v) ? (v as SqueezeOption) : DEFAULT_SQUEEZE;
  } catch {
    return DEFAULT_SQUEEZE;
  }
}
function saveSqueeze(v: SqueezeOption) {
  try {
    localStorage.setItem(SQUEEZE_KEY, String(v));
  } catch {}
}

/** Kegels: how long each squeeze lasts (the relax after it is the same). */
function SqueezeChips({ value, onChange, className }: { value: number; onChange: (v: SqueezeOption) => void; className?: string }) {
  return (
    <div className={cx('grid grid-cols-3 gap-1.5', className)} role="radiogroup" aria-label="Squeeze length">
      {SQUEEZE_OPTIONS.map((o) => (
        <button
          key={o}
          role="radio"
          aria-checked={value === o}
          onClick={() => (play('select'), onChange(o))}
          className={cx('btn h-9 rounded-full text-[13px] font-bold num', value === o ? 'bg-accent text-on-accent' : 'bg-sunk text-muted border border-rule')}
        >
          {o} s squeeze
        </button>
      ))}
    </div>
  );
}

function HoldChips({ value, onChange, className }: { value: number; onChange: (v: HoldOption) => void; className?: string }) {
  return (
    <div className={cx('grid grid-cols-3 gap-1.5', className)} role="radiogroup" aria-label="Hold each stretch">
      {HOLD_OPTIONS.map((o) => (
        <button
          key={o}
          role="radio"
          aria-checked={value === o}
          onClick={() => (play('select'), onChange(o))}
          className={cx('btn h-9 rounded-full text-[13px] font-bold num', value === o ? 'bg-accent text-on-accent' : 'bg-sunk text-muted border border-rule')}
        >
          {holdLabel(o)}
        </button>
      ))}
    </div>
  );
}

// ---------- standalone cool-down (Train → Stretch, reminders) ----------

export function CoolDown() {
  const cd = useUI((u) => u.cooldown);
  return (
    <Screen open={!!cd} onOpenChange={(v) => !v && setUI({ cooldown: null })} z={58}>
      {(close) => (cd ? <StandaloneCoolDown workoutId={cd.workoutId} basedOn={cd.basedOn ?? null} close={close} /> : null)}
    </Screen>
  );
}

function StandaloneCoolDown({ workoutId, basedOn, close }: { workoutId: string | null; basedOn: string | null; close: () => void }) {
  const focusId = workoutId ?? basedOn;
  const w = useStore((s) => (focusId ? s.workouts.find((x) => x.id === focusId && !x.deleted) ?? null : null));
  const worked = useMemo(() => doneFocus(w), [w]);
  const [run, setRun] = useState<{ mode: CooldownMode; hold: HoldOption; skip: string[]; n: number } | null>(null);
  const [result, setResult] = useState<{ held: number; counted: boolean; xp: boolean } | null>(null);
  const stretches = useStretches();
  const [stop, setStop] = useState<{ held: number; planned: number; resume: () => void } | null>(null);

  const finish = (held: number, planned: number) => {
    if (!run) return;
    const ok = counts(held, planned);
    const now = Date.now();
    const xp = ok && !stretches.some((e) => e.date === dayKey(now));
    if (ok) addStretch({ date: dayKey(now), at: now, mode: run.mode, seconds: held, workoutId });
    setResult({ held, counted: ok, xp });
  };
  if (result) return <CoolDownDone result={result} onDone={close} onAgain={() => (setResult(null), setRun(null))} />;
  if (!run) return <CoolDownPick subtitle={w ? (workoutId ? `After ${w.name}` : `Rest day · loosens up after ${w.name}`) : 'Full-body stretching'} worked={worked} onBack={close} onStart={(mode, hold, skip) => setRun({ mode, hold, skip, n: 1 })} />;
  return (
    <>
      <GuidedRun key={run.n} kind="cooldown" steps={buildCooldown(run.mode, worked, run.hold, loadSqueeze()).filter((x) => !run.skip.includes(x.stretch.id))} initialHold={run.hold} exitLabel="Stop cool-down" onExit={(held, planned, resume) => setStop({ held, planned, resume })} onComplete={finish} />
      <Confirm
        open={!!stop}
        onOpenChange={(v) => {
          if (!v && stop) stop.resume();
          if (!v) setStop(null);
        }}
        title="Stop the cool-down?"
        body={stop && counts(stop.held, stop.planned) ? 'You’ve held most of it, so it’s saved.' : 'It only counts once you’ve held most of the stretches.'}
        confirm="Stop"
        cancel="Keep going"
        onConfirm={() => {
          const s = stop;
          if (!s) return;
          s.resume = () => {}; // closing the dialog must not restart the clock
          if (counts(s.held, s.planned)) (finish(s.held, s.planned), toast('Cool-down saved'));
          else setTimeout(close, 0);
        }}
      />
    </>
  );
}

function CoolDownDone({ result, onDone, onAgain }: { result: { held: number; counted: boolean; xp: boolean }; onDone: () => void; onAgain: () => void }) {
  return (
    <div className="flex-1 flex flex-col px-6 pt-safe pb-safe">
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <span className="w-20 h-20 rounded-[24px] bg-accent/12 text-accent-ink flex items-center justify-center">
          <Check size={40} strokeWidth={3} />
        </span>
        <h1 className="display text-[28px] text-ink mt-5">{result.counted ? 'Cool-down done' : 'That’s a start'}</h1>
        <p className="text-[15px] text-muted mt-2 max-w-[300px]">{result.counted ? `${mins(result.held)} min of stretching. Session finished properly.` : 'Most stretches were skipped, so this one isn’t counted.'}</p>
        {result.xp && <span className="mt-4 inline-flex items-center h-8 px-3.5 rounded-full bg-accent/12 text-accent-ink text-[14px] font-bold num">+{STRETCH_XP} XP</span>}
      </div>
      {!result.counted && (
        <Button size="lg" className="w-full mb-2.5" onClick={onAgain}>
          <RotateCcw size={17} /> Go again
        </Button>
      )}
      <Button kind="primary" size="lg" className="w-full mb-4" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

// ---------- choose quick or full, and the hold ----------

function CoolDownPick({ subtitle, worked, onBack, onStart, footerNote, backLabel = 'Back' }: { subtitle: string; worked: Focus; onBack: () => void; onStart: (mode: CooldownMode, hold: HoldOption, skip: string[]) => void; footerNote?: string; backLabel?: string }) {
  const stretches = useStretches();
  const today = dayKey(Date.now());
  const xpLeft = !stretches.some((e) => e.date === today);
  const [mode, setMode] = useState<CooldownMode>('quick');
  const [hold, setHoldRaw] = useState<HoldOption>(loadHold);
  const setHold = (v: HoldOption) => (setHoldRaw(v), saveHold(v));
  const squeeze = loadSqueeze();
  const [skip, setSkip] = useState<string[]>([]);
  const quick = buildCooldown('quick', worked, hold, squeeze);
  const full = buildCooldown('full', worked, hold, squeeze);
  const all = mode === 'quick' ? quick : full;
  const list = all.filter((x, i) => i === 0 || all[i - 1].stretch.id !== x.stretch.id);
  const steps = all.filter((x) => !skip.includes(x.stretch.id));
  const kept = list.length - list.filter((x) => skip.includes(x.stretch.id)).length;
  const toggle = (id: string) => {
    if (!skip.includes(id) && kept <= 2) return toast('Keep at least two moves');
    play(skip.includes(id) ? 'add' : 'remove');
    setSkip((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  };
  const trained = Object.keys(worked.score).length > 0;
  const opt = (m: CooldownMode, title: string, sub: string, secs: number, n: number) => (
    <button
      onClick={() => (play('select'), setMode(m), setSkip([]))}
      aria-pressed={mode === m}
      className={cx('btn flex-1 min-w-0 p-3.5 rounded-[16px] border text-left flex flex-col justify-start', mode === m ? 'border-accent bg-accent/10' : 'border-rule bg-surface')}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[16px] font-bold text-ink">{title}</span>
        <span className="text-[13px] font-semibold text-muted num shrink-0">~{mins(secs)} min</span>
      </span>
      <span className="block text-[12px] text-muted mt-1 leading-snug">
        {n} moves · {sub}
      </span>
    </button>
  );
  return (
    <>
      <div className="pt-safe shrink-0">
        <div className="flex items-center gap-2 px-2 h-14">
          <IconButton label={backLabel} onClick={onBack} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <div className="flex-1 min-w-0 px-1">
            <div className="text-[15px] font-bold text-ink">Cool-down</div>
            <div className="text-[12px] text-dim truncate">{subtitle}</div>
          </div>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
        <h1 className="display text-[26px] text-ink leading-tight">Stretch it out</h1>
        <p className="text-[15px] text-muted mt-2 leading-snug">
          {trained ? warmLine(worked) : 'A head-to-toe routine for after any session.'} Hold gently, never bounce, never into pain. Ends with Kegels, cobra and child’s pose.
        </p>
        <div className="mt-5 flex gap-2">
          {opt('quick', 'Quick', trained ? 'what you trained' : 'the essentials', cooldownSeconds(quick), moves(quick))}
          {opt('full', 'Full body', 'head to toe', cooldownSeconds(full), moves(full))}
        </div>
        <div className="mt-4 text-[13px] font-semibold text-muted mb-2">Hold each stretch</div>
        <HoldChips value={hold} onChange={setHold} />
        <div className="mt-5 flex items-baseline justify-between mb-1">
          <span className="text-[13px] font-semibold text-muted">In this routine</span>
          <span className="text-[12px] text-dim">Tap a move to skip it</span>
        </div>
        <ol className="divide-y divide-rule">
          {list.map((st, i) => {
            const off = skip.includes(st.stretch.id);
            return (
              <MoveRow
                key={st.stretch.id}
                n={i + 1}
                st={st}
                after="After your"
                off={off}
                onToggle={() => toggle(st.stretch.id)}
                right={off ? 'Skipped' : st.stretch.pulse ? `${KEGEL_REPS} × ${st.pulse ?? st.stretch.pulse} s` : `${holdLabel(st.hold)}${st.stretch.sides ? ' each side' : ''}`}
              />
            );
          })}
        </ol>
      </div>
      <div className="shrink-0 border-t border-rule px-4 pt-3 pb-safe">
        <Button kind="primary" size="lg" className="w-full mb-3" onClick={() => onStart(mode, hold, skip)}>
          <Play size={17} fill="currentColor" /> Start · ~{mins(cooldownSeconds(steps))} min
        </Button>
        {(footerNote || xpLeft) && <p className="text-[12px] text-dim text-center -mt-1 mb-3">{footerNote ?? `+${STRETCH_XP} XP when you finish`}</p>}
      </div>
    </>
  );
}

/** One move in a routine list: diagram, name, and what it's for in this session. */
function MoveRow({ n, st, after, right, off, onToggle }: { n: number; st: StretchStep; after: string; right: string; off?: boolean; onToggle?: () => void }) {
  const m = st.stretch;
  return (
    <li className={cx('flex items-center gap-3 py-2 transition-opacity', onToggle && 'cursor-pointer', off && 'opacity-45')} onClick={onToggle} role={onToggle ? 'checkbox' : undefined} aria-checked={onToggle ? !off : undefined}>
      <span className="w-5 text-[13px] font-bold text-dim num shrink-0">{n}</span>
      <span className="w-14 h-12 shrink-0 rounded-[10px] bg-sunk flex items-center justify-center overflow-hidden">
        <Figure id={m.id} size={56} decorative />
      </span>
      <span className="flex-1 min-w-0">
        <span className={cx('block text-[15px] font-semibold text-ink leading-tight', onToggle ? 'line-clamp-2' : 'truncate')}>{m.name}</span>
        <span className="block text-[12px] text-dim truncate">{st.for ? `${after} ${st.for}` : m.area}</span>
      </span>
      <span className={cx('text-[12px] font-semibold num shrink-0', off ? 'text-dim line-through' : 'text-muted')}>{right}</span>
      {onToggle && (
        <span className={cx('w-6 h-6 rounded-full border flex items-center justify-center shrink-0', off ? 'border-rule-strong' : 'bg-accent border-accent text-on-accent')}>{!off && <Check size={14} strokeWidth={3} />}</span>
      )}
    </li>
  );
}

/** Moves in a routine (a stretch done on both sides is one move). */
const moves = (st: StretchStep[]) => st.filter((x, i) => i === 0 || st[i - 1].stretch.id !== x.stretch.id).length;

/** What a finished (or finishing) session trained: ticked sets, or the plan if nothing was ticked. */
function doneFocus(w: Workout | null): Focus {
  const f = sessionFocus(w);
  return Object.keys(f.score).length ? f : sessionFocus(w, true);
}

/** "Built around your push day…" / "Your chest and triceps are warm…" */
function warmLine(f: Focus): string {
  if (f.day) return `Built around your ${f.day}, a good time to stretch while you’re warm.`;
  const xs = f.sections.filter((x) => x !== 'Cardio' && x !== 'Full body').slice(0, 4);
  if (!xs.length) return 'Your muscles are warm, a good time to stretch them.';
  const plural = xs.length > 1 || /s$/i.test(xs[0]);
  return `Your ${listWords(xs)} ${plural ? 'are' : 'is'} warm, a good time to stretch ${plural ? 'them' : 'it'}.`;
}

function listWords(xs: string[]): string {
  const l = xs.map((x) => x.toLowerCase());
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
}

// ---------- the guided run (warm-up or cool-down) ----------

function GuidedRun({
  kind,
  steps,
  initialHold,
  exitLabel,
  exitIcon = 'close',
  onExit,
  onComplete,
}: {
  kind: 'warmup' | 'cooldown';
  steps: StretchStep[];
  initialHold?: HoldOption;
  exitLabel: string;
  exitIcon?: 'close' | 'minimise';
  /** leaving early: the time held so far, the time planned, and a function to restart the clock */
  onExit: (heldS: number, plannedS: number, resume: () => void) => void;
  onComplete: (heldS: number, plannedS: number) => void;
}) {
  const timer = useRef<CooldownTimer>();
  if (!timer.current) timer.current = new CooldownTimer(steps, Date.now());
  const t = timer.current;
  const [, force] = useState(0);
  const [hold, setHoldRaw] = useState<number>(initialHold ?? DEFAULT_HOLD);
  const done = useRef(false);
  const complete = () => {
    if (done.current) return;
    done.current = true;
    onComplete(Math.round(t.heldMs / 1000), Math.round(t.plannedMs / 1000));
  };
  const completeRef = useRef(complete);
  completeRef.current = complete;

  // the clock: 4 updates a second; the "timer over" chime and a buzz as each move ends
  useEffect(() => {
    let lastPulse = -1;
    const id = setInterval(() => {
      const now = Date.now();
      for (const e of t.tick(now)) {
        if (e.type === 'holdDone' && !e.late) (play('chime'), haptic('exerciseDone'));
        if (e.type === 'finished') completeRef.current();
      }
      // guided squeeze/relax: a tick and a buzz as each squeeze starts, a buzz as each relax starts
      const p = t.phase;
      const s = p && t.steps[p.step];
      if (p && s && p.kind === 'hold' && s.stretch.pulse && !t.paused) {
        const n = Math.floor((p.ms - t.left(now)) / ((s.pulse ?? s.stretch.pulse) * 1000));
        if (n !== lastPulse) {
          lastPulse = n;
          haptic('tick');
          if (n % 2 === 0) play('tick');
        }
      } else lastPulse = -1;
      force((n) => n + 1);
    }, 250);
    return () => clearInterval(id);
  }, []);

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

  const now = Date.now();
  const p = t.phase;
  if (!p) return <div className="flex-1" />;
  const s = t.steps[p.step];
  const m = s.stretch;
  const left = t.left(now);
  const secs = Math.ceil(left / 1000);
  const holding = p.kind === 'hold';
  const frac = 1 - left / p.ms;
  const label = holding ? (s.side ? (s.side === 'left' ? 'Left side' : 'Right side') : kind === 'warmup' ? 'Go' : 'Hold') : p.kind === 'switch' ? 'Switch sides' : p.step === 0 ? 'Get ready' : 'Next up';
  // Kegels: squeeze / relax rhythm during the hold, each with its own countdown
  const pl = s.pulse ?? m.pulse ?? 0;
  let pulse: { squeeze: boolean; rep: number; reps: number; secs: number; frac: number } | null = null;
  if (pl && holding) {
    const reps = Math.round(p.ms / 1000 / (pl * 2));
    const el = Math.max(0, p.ms - left);
    const n = Math.min(reps * 2 - 1, Math.floor(el / (pl * 1000)));
    const into = el - n * pl * 1000;
    pulse = { squeeze: n % 2 === 0, rep: Math.floor(n / 2) + 1, reps, secs: Math.max(1, Math.ceil((pl * 1000 - into) / 1000)), frac: Math.min(1, into / (pl * 1000)) };
  }
  const mm = Math.floor(secs / 60);
  const clock = mm ? `${mm}:${String(secs % 60).padStart(2, '0')}` : String(secs);
  const resume = () => (t.resume(Date.now()), force((n) => n + 1));

  return (
    <>
      <div className="pt-safe shrink-0">
        <div className="flex items-center gap-3 px-2 h-14">
          <IconButton label={exitLabel} onClick={() => (t.pause(Date.now()), force((n) => n + 1), onExit(Math.round(t.heldMs / 1000), Math.round(t.plannedMs / 1000), resume))} filled>
            {exitIcon === 'close' ? <X size={22} /> : <ChevronDown size={24} strokeWidth={2.5} />}
          </IconButton>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold text-muted mb-1">{kind === 'warmup' ? 'Warm-up' : 'Cool-down'}</div>
            <div className="h-1.5 rounded-full bg-sunk overflow-hidden">
              <div className="fx-fill h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(p.step / steps.length) * 100}%` }} />
            </div>
          </div>
          <span className="text-[13px] font-semibold text-muted num w-12 text-right pr-2">
            {p.step + 1}/{steps.length}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-3 flex flex-col">
        <div className="my-auto py-1">
          <div className="text-center">
            <span className={cx('inline-flex items-center h-7 px-3 rounded-full text-[13px] font-semibold', holding ? 'bg-accent/12 text-accent-ink' : 'bg-sunk text-muted')}>{label}</span>
            <h1 className="display text-[24px] text-ink leading-tight mt-2.5">{m.name}</h1>
            <div className="text-[14px] text-muted mt-0.5">{m.area}</div>
          </div>

          <div className="flex justify-center mt-2">
            <div className={cx('rounded-[20px] bg-surface border border-rule px-2 pt-2', !holding && 'opacity-70')}>
              <Figure id={m.id} size={232} animate={holding && !t.paused} />
            </div>
          </div>

          {/* the timer, under the diagram */}
          <div className="mt-3 max-w-[360px] mx-auto w-full">
            <div className="flex items-baseline justify-center gap-2" aria-live="polite">
              {pulse ? (
                <>
                  <span className={cx('display-num text-[52px] leading-none num w-[1.3em] text-right', pulse.squeeze ? 'text-accent-ink' : 'text-muted')}>{pulse.secs}</span>
                  <span className="flex flex-col items-start leading-tight">
                    <span className={cx('text-[20px] font-bold', pulse.squeeze ? 'text-accent-ink' : 'text-muted')}>{pulse.squeeze ? 'Squeeze' : 'Relax'}</span>
                    <span className="text-[13px] font-semibold text-muted num">{t.paused ? 'paused' : `rep ${pulse.rep} of ${pulse.reps}`}</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="display-num text-[52px] leading-none text-ink num">{clock}</span>
                  <span className="text-[13px] font-semibold text-muted">{t.paused ? 'paused' : holding ? (secs >= 60 ? 'min' : 'sec') : 'get set'}</span>
                </>
              )}
            </div>
            <div className="mt-3 h-2 rounded-full bg-sunk overflow-hidden">
              {/* Kegels: the bar fills with each squeeze and each relax */}
              <div className={cx('h-full rounded-full', holding ? (pulse && !pulse.squeeze ? 'bg-rule-strong' : 'bg-accent') : 'bg-rule-strong')} style={{ width: `${Math.max(0, Math.min(1, pulse ? pulse.frac : frac)) * 100}%` }} />
            </div>
            {kind === 'cooldown' && m.pulse && (
              <SqueezeChips
                className="mt-3"
                value={pl}
                onChange={(v) => {
                  saveSqueeze(v);
                  t.setSqueeze(v, Date.now());
                  force((n) => n + 1);
                }}
              />
            )}
            {kind === 'cooldown' && !m.pulse && holding && (
              <div className="flex justify-center mt-3">
                <button onClick={() => (play('add'), t.extend(15_000), force((n) => n + 1))} className="btn h-9 px-4 rounded-full bg-sunk border border-rule text-[13px] font-bold text-ink num">
                  +15 s on this stretch
                </button>
              </div>
            )}
            {kind === 'cooldown' && !m.pulse && (
              <HoldChips
                className="mt-3"
                value={hold}
                onChange={(v) => {
                  setHoldRaw(v);
                  saveHold(v);
                  t.setHold(v);
                  force((n) => n + 1);
                }}
              />
            )}
          </div>

          <ol className="mt-4 flex flex-col gap-1.5 max-w-[420px] mx-auto w-full">
            {m.cues.map((c, i) => (
              <li key={i} className="flex gap-2.5 text-[14px] text-ink leading-snug">
                <span className="w-5 h-5 rounded-full bg-sunk text-[11px] font-bold text-muted flex items-center justify-center shrink-0 num mt-px">{i + 1}</span>
                <span>{c}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="shrink-0 px-6 pt-1 pb-safe">
        <div className="flex items-center justify-center gap-6 pb-4">
          <button aria-label="Previous" onClick={() => (play('select'), t.prev(Date.now()), force((n) => n + 1))} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center">
            <SkipBack size={22} />
          </button>
          <button
            aria-label={t.paused ? 'Resume' : 'Pause'}
            onClick={() => {
              play('select');
              const n = Date.now();
              t.paused ? t.resume(n) : t.pause(n);
              force((x) => x + 1);
            }}
            className="btn w-[68px] h-[68px] rounded-full btn-primary flex items-center justify-center"
          >
            {t.paused ? <Play size={28} fill="currentColor" /> : <Pause size={28} fill="currentColor" />}
          </button>
          <button
            aria-label={holding ? 'Next' : 'Start now'}
            onClick={() => {
              play('select');
              for (const e of t.next(Date.now())) if (e.type === 'finished') complete();
              force((n) => n + 1);
            }}
            className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center"
          >
            <SkipForward size={22} />
          </button>
        </div>
      </div>
    </>
  );
}

// ---------- in a session: the warm-up that opens it, the cool-down that closes it ----------

/** Session stage 1: the warm-up. Sets open once it's done. */
export function WarmUpStage({ w, focus: only, title, minimise, onCancel, onDone }: { w: Workout | null; focus?: Focus; title: string; minimise: () => void; onCancel: () => void; onDone: () => void }) {
  const focus = useMemo(() => only ?? planFocus(w), [w?.items, only?.names.join(',')]);
  const [phase, setPhase] = useState<'intro' | 'run' | 'short'>('intro');
  const [n, setN] = useState(0);
  const steps = useMemo(() => buildWarmup(focus), [focus]);
  if (phase === 'run')
    return (
      <GuidedRun
        key={n}
        kind="warmup"
        steps={steps}
        exitLabel="Leave the warm-up"
        exitIcon="minimise"
        onExit={() => (setPhase('intro'), setN((x) => x + 1))}
        onComplete={(held, planned) => {
          if (counts(held, planned)) (onDone(), toast('Warmed up. Time to lift.'));
          else (setPhase('short'), setN((x) => x + 1));
        }}
      />
    );
  return (
    <>
      <div className="pt-safe shrink-0">
        <div className="flex items-center gap-2 px-2 h-14">
          <IconButton label="Minimise session" onClick={minimise} filled>
            <ChevronDown size={24} strokeWidth={2.5} />
          </IconButton>
          <div className="flex-1 min-w-0 px-1">
            <div className="text-[15px] font-bold text-ink truncate">{title}</div>
            <div className="text-[12px] text-dim">Step 1 of 3 · warm-up</div>
          </div>
          <Button kind="ghost" size="sm" className="!px-2.5 !text-danger" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
        <h1 className="display text-[26px] text-ink leading-tight">{phase === 'short' ? 'Finish the warm-up' : 'Warm up first'}</h1>
        <p className="text-[15px] text-muted mt-2 leading-snug">
          {phase === 'short'
            ? `Most of it was skipped. Do the moves to unlock your sets; it takes about ${mins(cooldownSeconds(steps))} minutes.`
            : `About ${mins(cooldownSeconds(steps))} minutes of light bodyweight moves to raise your heart rate and loosen the joints ${focus.names.length ? `for ${forWhat(focus)}` : 'you’re about to load'}. Your sets open once it’s done.`}
        </p>
        <ol className="mt-4 divide-y divide-rule">
          {steps
            .filter((s, i) => i === 0 || steps[i - 1].stretch.id !== s.stretch.id)
            .map((s, i) => (
              <MoveRow key={s.stretch.id} n={i + 1} st={s} after="Preps your" right={`${holdLabel(s.hold)}${s.stretch.sides ? ' each side' : ''}`} />
            ))}
        </ol>
      </div>
      <div className="shrink-0 border-t border-rule px-4 pt-3 pb-safe">
        <Button kind="primary" size="lg" className="w-full mb-3" onClick={() => setPhase('run')}>
          <Play size={17} fill="currentColor" /> {phase === 'short' ? 'Go again' : 'Start warm-up'} · ~{mins(cooldownSeconds(steps))} min
        </Button>
      </div>
    </>
  );
}

/** What a session is about to train: its exercises, or for an empty session, today's planned workout. */
function planFocus(w: Workout | null): Focus {
  if (w?.items.length) return sessionFocus(w, true);
  const st = getState();
  const templates = st.templates.filter((t) => !t.deleted);
  const td = todayPlan(st.settings.schedule, templates, st.workouts);
  const t = td.kind === 'train' ? templates.find((x) => x.id === td.templateId) : null;
  const items = (t?.items ?? []).map((i) => lookupExercise(i.exerciseId)).filter((e): e is NonNullable<typeof e> => !!e);
  return focusFrom(items.map((e) => ({ name: e.name, section: e.section })));
}

/** "your push day: Bench Press, Overhead Press and 3 more" */
function forWhat(f: Focus): string {
  const names = [...new Set(f.names)];
  const list = names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
  return f.day ? `your ${f.day}: ${list}` : list;
}

/** Session stage 3: the cool-down. The session is saved when it's done. */
export function CoolDownStage({ w, onBack, onFinished }: { w: Workout; onBack: () => void; onFinished: () => void }) {
  const worked = useMemo(() => doneFocus(w), [w.items]);
  const [run, setRun] = useState<{ mode: CooldownMode; hold: HoldOption; skip: string[]; n: number } | null>(null);
  const [short, setShort] = useState(false);
  if (short)
    return (
      <div className="flex-1 flex flex-col px-6 pt-safe pb-safe">
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <h1 className="display text-[26px] text-ink">Hold the stretches to finish</h1>
          <p className="text-[15px] text-muted mt-2 max-w-[300px]">Most of the cool-down was skipped. Your workout is saved once the cool-down is done.</p>
        </div>
        <Button kind="primary" size="lg" className="w-full mb-2.5" onClick={() => (setShort(false), setRun((r) => (r ? { ...r, n: r.n + 1 } : r)))}>
          <RotateCcw size={17} /> Go again
        </Button>
        <Button size="lg" className="w-full mb-4" onClick={onBack}>
          Back to workout
        </Button>
      </div>
    );
  if (!run)
    return <CoolDownPick subtitle={`Last step · ${w.name}`} worked={worked} onBack={onBack} backLabel="Back to workout" onStart={(mode, hold, skip) => setRun({ mode, hold, skip, n: 1 })} footerNote="Your workout is saved when the cool-down is done" />;
  return (
    <GuidedRun
      key={run.n}
      kind="cooldown"
      steps={buildCooldown(run.mode, worked, run.hold, loadSqueeze()).filter((x) => !run.skip.includes(x.stretch.id))}
      initialHold={run.hold}
      exitLabel="Back to the cool-down list"
      onExit={() => setRun(null)}
      onComplete={(held, planned) => {
        if (!counts(held, planned)) return setShort(true);
        const now = Date.now();
        addStretch({ date: dayKey(now), at: now, mode: run.mode, seconds: held, workoutId: w.id });
        onFinished();
      }}
    />
  );
}

/** Mark the warm-up done for this session. */
export const warmedUp = (id: string) => setStage(id, 'sets');

// ---------- reminders (for sessions that ended without one, e.g. before this existed) ----------

/** The session to remind about: finished today, within the last 4 hours, not stretched after, not dismissed. */
export function useCoolDownDue(): Workout | null {
  const ws = useStore((s) => s.workouts);
  const dismissed = useStore((s) => s.dismissed);
  const stretches = useStretches();
  const now = useNow(true, 60_000);
  return useMemo(() => {
    const t = Date.now();
    const w = ws.filter((x) => qualifies(x) && x.endedAt! > t - 4 * 3600e3 && dayKey(x.endedAt!) === dayKey(t)).sort((a, b) => b.endedAt! - a.endedAt!)[0];
    if (!w || stretchedAfter(stretches, w) || wasFinisher(w.id)) return null;
    if ((dismissed['cool-' + w.id] ?? 0) > t) return null;
    return w;
  }, [ws, dismissed, stretches, now]);
}

/** On Train after a session that wasn't cooled down: a quiet nudge to stretch. */
export function CoolDownNudge() {
  const w = useCoolDownDue();
  if (!w) return null;
  return (
    <Card className="mt-3 p-3.5 flex items-center gap-3">
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold text-ink truncate">Cool down after {w.name}</span>
        <span className="block text-[13px] text-muted">A few minutes of stretching while you’re warm</span>
      </span>
      <Button kind="primary" size="sm" onClick={() => setUI({ cooldown: { workoutId: w.id } })}>
        Stretch
      </Button>
      <button aria-label="Not today" onClick={() => (play('select'), dismiss('cool-' + w.id, 1))} className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-dim shrink-0">
        <X size={18} />
      </button>
    </Card>
  );
}

/** On the summary of a session finished today. */
export function CoolDownCard({ w }: { w: Workout }) {
  const stretches = useStretches();
  if (!qualifies(w) || dayKey(w.endedAt!) !== dayKey(Date.now()) || wasFinisher(w.id)) return null;
  if (stretchedAfter(stretches, w))
    return (
      <div className="mt-3 flex items-center gap-2 px-1 text-[14px] font-semibold text-accent-ink">
        <Check size={16} strokeWidth={3} /> Cooled down
      </div>
    );
  const xp = !stretches.some((e) => e.date === dayKey(Date.now()));
  return (
    <Card className="mt-3 p-4">
      <div className="text-[15px] font-bold text-ink">Don’t skip the cool-down</div>
      <p className="text-[14px] text-muted mt-1 leading-snug">A few minutes of stretching for what you just trained, while you’re still warm.{xp ? ` +${STRETCH_XP} XP.` : ''}</p>
      <Button kind="primary" className="w-full mt-3" onClick={() => setUI({ cooldown: { workoutId: w.id } })}>
        <Play size={16} fill="currentColor" /> Start stretching
      </Button>
    </Card>
  );
}
