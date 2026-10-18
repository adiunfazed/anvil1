/**
 * Hands-free: bodyweight sets counted by the phone's camera, on the phone.
 * Only movements the engine was built to judge are offered (see MOVEMENT_ORDER). A set logs
 * itself at the target exactly like a manual tick (bankSet), the rest timer takes over, and
 * the next set starts by itself. Counting by hand is always one switch away.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, ChevronRight, Download, Hand, Lock, Minus, Plus, X } from 'lucide-react';
import { customExercise } from '../lib/catalogue';
import { HoldTimer, MOVEMENT_ORDER, MOVEMENTS, RepCounter, type HoldEvent, type Movement, type MovementKey, type RepEvent } from '../lib/repEngine';
import { toFrame, type Axis } from '../lib/poseSignals';
import { loadTracker, packCached, type PackProgress } from '../lib/poseLoader';
import { buildRecords } from '../lib/records';
import type { Exercise } from '../lib/types';
import { fmtSecs } from '../lib/units';
import { clearRest, getRest, useNow, useRest } from '../store/rest';
import { getState, lookupExercise, saveSettings, useStore } from '../store/store';
import { Button, Card, cx, Screen, Segmented, toast, Toggle } from '../ui/kit';
import { SquareRing } from '../ui/marks';
import { drawSkeleton } from '../ui/skeleton';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { bankSet, finishWorkout } from './Runner';

const PRIVACY = 'Counted on this phone. The video never leaves it and isn’t saved.';

type Kind = 'reps' | 'hold';
interface Plan {
  key: MovementKey;
  kind: Kind;
  target: number; // reps, or seconds for a hold
  sets: number;
  rest: number;
}

/** The exercise a set logs into: the movement itself, or its timed hold. */
function exerciseFor(m: Movement, kind: Kind): Exercise {
  if (kind === 'reps') return lookupExercise(m.exerciseId) ?? customExercise(m.name, 'Full body', 'bodyweight');
  const base = lookupExercise(m.exerciseId);
  return customExercise(m.holdName, base?.section ?? 'Full body', 'bodyweight', 'time');
}

export function HandsFree() {
  const open = useUI((u) => u.handsFree);
  return (
    <Screen open={open} onOpenChange={(v) => setUI({ handsFree: v })} z={60}>
      {(close) => <Flow close={close} />}
    </Screen>
  );
}

function Flow({ close }: { close: () => void }) {
  const st = useStore((s) => s.settings);
  const ws = useStore((s) => s.workouts);
  const [step, setStep] = useState<'pick' | 'setup' | 'go'>('pick');
  const [plan, setPlan] = useState<Plan | null>(null);
  const manual = (k: MovementKey) => st.camManual || st.camOff.includes(k);

  const pick = (k: MovementKey) => {
    const m = MOVEMENTS[k];
    // start from what you did last time; otherwise 10 reps
    let last: number | null = null;
    for (const w of [...ws].filter((x) => x.endedAt && !x.deleted).sort((a, b) => b.startedAt - a.startedAt)) {
      const it = w.items.find((i) => i.exerciseId === m.exerciseId);
      const s = it?.sets.filter((x) => x.done && !x.warmup && x.reps);
      if (s?.length) {
        last = s[0].reps;
        break;
      }
    }
    play('select');
    setPlan({ key: k, kind: 'reps', target: Math.min(100, last ?? 10), sets: 3, rest: lookupExercise(m.exerciseId)?.rest ?? 60 });
    setStep('setup');
  };

  if (step === 'pick')
    return (
      <>
        <Header title="Hands-free" onBack={close} />
        <div className="flex-1 overflow-y-auto px-4 pb-8">
          <p className="text-[15px] text-muted leading-snug">Prop the phone up, do your reps, and each set logs itself.</p>
          {!st.camManual && <PackCard />}
          <Card className="mt-3 divide-y divide-rule overflow-hidden">
            {MOVEMENT_ORDER.map((k) => {
              const m = MOVEMENTS[k];
              return (
                <button key={k} className="w-full flex items-center gap-3 pl-4 pr-3 py-3.5 text-left active:bg-sunk" onClick={() => pick(k)}>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[16px] font-bold text-ink">{m.name}</span>
                    <span className="block text-[12px] text-dim truncate mt-0.5">{manual(k) ? 'Counted by hand' : m.holdAt ? 'Reps or a timed hold' : 'Reps'}</span>
                  </span>
                  <ChevronRight size={18} className="text-dim shrink-0" />
                </button>
              );
            })}
          </Card>
          <Card className="mt-3 px-4 py-0.5">
            <Toggle on={st.camManual} onChange={(v) => saveSettings({ camManual: v })} label="Count by hand instead" detail="No camera for any exercise" />
          </Card>
          <Privacy className="mt-4" />
          <p className="text-[12px] text-dim mt-2 leading-snug">Only movements the counter can judge reliably are here. Weighted lifts are logged in a normal workout.</p>
        </div>
      </>
    );

  if (step === 'setup' && plan) {
    const m = MOVEMENTS[plan.key];
    const isHold = plan.kind === 'hold';
    return (
      <>
        <Header title={m.name} onBack={() => setStep('pick')} />
        <div className="flex-1 overflow-y-auto px-4 pb-6">
          {m.holdAt && (
            <Segmented
              value={plan.kind}
              onChange={(k: Kind) => setPlan({ ...plan, kind: k, target: k === 'hold' ? 30 : 10 })}
              options={[
                { value: 'reps', label: 'Reps' },
                { value: 'hold', label: `Hold (${m.holdName})` },
              ]}
            />
          )}
          <Card className="mt-4 p-4 flex flex-col gap-4">
            <Stepper label={isHold ? 'Hold for' : 'Reps per set'} value={plan.target} min={isHold ? 5 : 1} max={isHold ? 300 : 100} step={isHold ? 5 : 1} fmt={isHold ? fmtSecs : String} onChange={(v) => setPlan({ ...plan, target: v })} />
            <Stepper label="Sets" value={plan.sets} min={1} max={10} onChange={(v) => setPlan({ ...plan, sets: v })} />
            <Stepper label="Rest between sets" value={plan.rest} min={15} max={300} step={15} fmt={fmtSecs} onChange={(v) => setPlan({ ...plan, rest: v })} />
          </Card>
          {!manual(plan.key) && (
            <Card tone="sunk" className="mt-4 p-4">
              <div className="text-[14px] font-bold text-ink flex items-center gap-2">
                <Camera size={16} className="text-accent" /> Set up the phone
              </div>
              <p className="text-[14px] text-muted mt-1.5 leading-snug">{m.setup} Then get into position and hold still for a second. Counting starts on its own.</p>
            </Card>
          )}
          <Card className="mt-4 px-4 py-0.5">
            <Toggle on={manual(plan.key)} onChange={(v) => saveSettings(st.camManual && !v ? { camManual: false, camOff: st.camOff.filter((x) => x !== plan.key) } : { camOff: v ? [...st.camOff.filter((x) => x !== plan.key), plan.key] : st.camOff.filter((x) => x !== plan.key) })} label="Count by hand instead" detail={`For ${m.name.toLowerCase()}${isHold ? ' holds' : 's'}`} />
          </Card>
          <Privacy className="mt-4" />
        </div>
        <div className="shrink-0 border-t border-rule bg-ground px-4 pt-3 pb-safe">
          <Button kind="primary" size="lg" className="w-full mb-3" onClick={() => (void requestMotion(), setStep('go'))}>
            {manual(plan.key) ? <Hand size={18} /> : <Camera size={18} />} Start {plan.sets} {plan.sets === 1 ? 'set' : 'sets'}
          </Button>
        </div>
      </>
    );
  }

  if (step === 'go' && plan) return manual(plan.key) ? <ManualSets plan={plan} onLeave={() => setStep('setup')} onClose={close} /> : <CameraSets plan={plan} onLeave={() => setStep('setup')} onClose={close} onManual={() => saveSettings({ camOff: [...st.camOff.filter((x) => x !== plan.key), plan.key] })} />;
  return null;
}

/** Movement pack status on the list: download it ahead of time (e.g. on Wi-Fi) or see it's ready. */
function PackCard() {
  const [state, setState] = useState<'checking' | 'ready' | 'missing' | 'error'>('checking');
  const [p, setP] = useState<PackProgress | null>(null);
  useEffect(() => {
    let live = true;
    packCached().then((ok) => live && setState(ok ? 'ready' : 'missing'), () => live && setState('missing'));
    return () => {
      live = false;
    };
  }, []);
  const get = () => {
    setState('missing');
    loadTracker(setP).then(
      () => (setP(null), setState('ready')),
      () => (setP(null), setState('error')),
    );
  };
  if (state === 'checking') return null;
  if (p) return <div className="mt-4"><PackPanel p={p} light /></div>;
  return (
    <div className="mt-4 flex items-center gap-3 p-3.5 rounded-[14px] bg-surface border border-rule">
      <span className={cx('w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0', state === 'ready' ? 'bg-accent/12 text-accent-ink' : 'bg-sunk text-ink')}>{state === 'ready' ? <Check size={18} strokeWidth={3} /> : <Download size={18} />}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-bold text-ink">{state === 'ready' ? 'Camera counter ready' : state === 'error' ? 'Download didn’t finish' : 'Camera counter: 22 MB'}</span>
        <span className="block text-[12px] text-dim">{state === 'ready' ? 'Works offline' : 'Downloads once. Best on Wi-Fi.'}</span>
      </span>
      {state !== 'ready' && (
        <Button size="sm" kind="primary" onClick={get}>
          {state === 'error' ? 'Retry' : 'Download'}
        </Button>
      )}
    </div>
  );
}

/** Which image axis is "up" in the real world, from the phone's gravity sensor. */
let motionAsked = false;
async function requestMotion() {
  if (motionAsked) return;
  motionAsked = true;
  try {
    const D = (window as any).DeviceMotionEvent;
    if (D && typeof D.requestPermission === 'function') await D.requestPermission(); // iPhone asks once
  } catch {}
}
function useUpAxis(): React.MutableRefObject<Axis> {
  const axis = useRef<Axis>('y');
  useEffect(() => {
    const on = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x == null || g.y == null) return;
      const ax = Math.abs(g.x), ay = Math.abs(g.y);
      let dev: Axis | null = null;
      if (ax > 6 && ax > ay * 1.5) dev = 'x';
      else if (ay > 6 && ay > ax * 1.5) dev = 'y';
      if (!dev) return; // flat or diagonal: keep the last answer
      // if the screen itself rotated, the camera picture rotated with it
      const ang = Math.abs((screen.orientation?.angle ?? (window as any).orientation ?? 0) as number) % 180;
      axis.current = ang === 90 ? (dev === 'x' ? 'y' : 'x') : dev;
    };
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }, []);
  return axis;
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="pt-safe shrink-0">
      <div className="flex items-center gap-2 px-2 pt-2 h-14">
        <button aria-label="Back" onClick={() => (play('select'), onBack())} className="btn w-10 h-10 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center">
          <ArrowLeft size={22} />
        </button>
        <h1 className="display text-[22px] text-ink px-1">{title}</h1>
      </div>
    </div>
  );
}

function Privacy({ className }: { className?: string }) {
  return (
    <p className={cx('text-[12px] text-dim flex items-center gap-1.5', className)}>
      <Lock size={12} className="shrink-0" /> {PRIVACY}
    </p>
  );
}

function Stepper({ label, value, min, max, step = 1, fmt = String, onChange }: { label: string; value: number; min: number; max: number; step?: number; fmt?: (v: number) => string; onChange: (v: number) => void }) {
  const set = (v: number) => {
    play(v > value ? 'stepUp' : 'stepDown');
    onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[15px] font-semibold text-ink">{label}</span>
      <span className="flex items-center gap-1">
        <button aria-label={`Less ${label}`} disabled={value <= min} onClick={() => set(value - step)} className="btn w-10 h-10 rounded-full bg-sunk text-ink flex items-center justify-center disabled:opacity-30">
          <Minus size={17} strokeWidth={2.6} />
        </button>
        <span className="w-16 text-center display text-[18px] text-ink num">{fmt(value)}</span>
        <button aria-label={`More ${label}`} disabled={value >= max} onClick={() => set(value + step)} className="btn w-10 h-10 rounded-full bg-sunk text-ink flex items-center justify-center disabled:opacity-30">
          <Plus size={17} strokeWidth={2.6} />
        </button>
      </span>
    </div>
  );
}

/** Finish: a session hands-free started is saved; otherwise go back to the workout it joined. */
function useFinish(onClose: () => void) {
  const created = useRef(!getState().active);
  return () => {
    clearRest();
    if (created.current && getState().active) {
      finishWorkout(); // saves, closes this screen and opens the summary
      return;
    }
    onClose();
    if (getState().active) {
      setUI({ runner: true });
      toast('Sets added to your workout');
    }
  };
}

// ---------- counting by camera ----------

type Status = { kind: 'camera' } | { kind: 'pack'; p: PackProgress } | { kind: 'error'; text: string } | { kind: 'live' };

function CameraSets({ plan, onLeave, onClose, onManual }: { plan: Plan; onLeave: () => void; onClose: () => void; onManual: () => void }) {
  const m = MOVEMENTS[plan.key];
  const ex = useMemo(() => exerciseFor(m, plan.kind), [plan.key, plan.kind]);
  const ws = useStore((s) => s.workouts);
  const prior = useMemo(() => buildRecords(ws), [ws]);
  const priorRef = useRef(prior);
  priorRef.current = prior;
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'camera' });
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState(0);
  const [phase, setPhase] = useState<'arming' | 'counting' | 'paused'>('arming');
  const [flash, setFlash] = useState<{ text: string; tone: 'good' | 'bad' | 'warn' } | null>(null);
  const flashTimer = useRef<number | null>(null);
  const showFlash = (f: { text: string; tone: 'good' | 'bad' | 'warn' } | null, ms: number) => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlash(f);
    if (f) flashTimer.current = window.setTimeout(() => setFlash(null), ms);
  };
  const canvas = useRef<HTMLCanvasElement>(null);
  const accent = useMemo(() => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().split(/\s+/).join(',')})`, []);
  const [hint, setHint] = useState<string | null>(null);
  const [banked, setBanked] = useState(0);
  const counter = useRef<RepCounter | HoldTimer | null>(null);
  const bankedRef = useRef(0);
  const rest = useRest();
  const now = useNow(true, 200);
  const finish = useFinish(onClose);
  const upAxis = useUpAxis();
  const allDone = banked >= plan.sets;

  const arm = () => {
    counter.current = plan.kind === 'hold' ? new HoldTimer(m, plan.target) : new RepCounter(m, plan.target);
    setValue(0);
    setPhase('arming');
    setHint(null);
  };

  const bank = (n: number) => {
    bankSet(ex, n, plan.rest, priorRef.current);
    bankedRef.current += 1;
    setBanked(bankedRef.current);
    if (bankedRef.current >= plan.sets) {
      clearRest();
      setTimeout(() => play('triad'), 700);
    }
  };

  const onEvent = (e: RepEvent | HoldEvent) => {
    switch (e.type) {
      case 'armed':
        setPhase('counting');
        play('select');
        break;
      case 'rep':
        setValue(e.count);
        play('tick');
        showFlash({ text: 'Good rep', tone: 'good' }, 700);
        break;
      case 'second': {
        setValue(e.seconds);
        break;
      }
      case 'reject':
      case 'out':
        play('thud');
        try {
          navigator.vibrate?.([40, 60, 40]);
        } catch {}
        showFlash({ text: e.type === 'reject' ? `Not counted: ${e.reason}` : e.reason, tone: 'bad' }, 1800);
        break;
      case 'form':
        showFlash({ text: e.issue, tone: e.framing ? 'warn' : 'bad' }, 1600);
        break;
      case 'back':
        showFlash(null, 0);
        break;
      case 'paused':
        setPhase('paused');
        setHint(e.hint);
        break;
      case 'resumed':
        setPhase(counter.current?.phase === 'arming' ? 'arming' : 'counting');
        setHint(null);
        break;
      case 'complete':
        bank(plan.kind === 'hold' ? (e as any).seconds : (e as any).count);
        break;
    }
  };
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  // camera + pose model; keep the screen awake while counting
  useEffect(() => {
    let stop = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let landmarker: any = null;
    let lock: any = null;
    (async () => {
      try {
        lock = await (navigator as any).wakeLock?.request('screen').catch(() => null);
        // download the pack (with progress) while the camera starts; whichever is slower shows
        let cameraReady = false;
        const pack = loadTracker((p) => {
          if (!stop) setStatus((cur) => (cur.kind === 'error' || cur.kind === 'live' ? cur : { kind: 'pack', p }));
        });
        pack.catch(() => {});
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera api'), { name: 'NotFoundError' });
        const timeout = new Promise<never>((_, bad) => setTimeout(() => !cameraReady && bad(Object.assign(new Error('camera timeout'), { name: 'CameraTimeout' })), 20000));
        stream = await Promise.race([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }), timeout]);
        cameraReady = true;
        if (stop) return;
        const v = video.current!;
        v.srcObject = stream;
        v.muted = true;
        await Promise.race([v.play().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
        landmarker = await pack;
        if (stop) return;
        setStatus({ kind: 'live' });
        arm();
        let lastT = -1;
        let badRun = 0;
        const loop = () => {
          if (stop) return;
          raf = requestAnimationFrame(loop);
          if (v.readyState < 2) return;
          const t = performance.now();
          if (t - lastT < 30) return; // ~30 fps is plenty
          lastT = t;
          const res = landmarker.detectForVideo(v, t);
          const lm = res?.landmarks?.[0];
          const aspect = v.videoWidth / Math.max(1, v.videoHeight);
          const frame = toFrame(m.key, lm, t, aspect, upAxis.current);
          const conf = Math.max(frame.left.conf, frame.right.conf);
          // the skeleton always shows what the camera sees, even while resting
          // red only after a few bad frames in a row, the same rule the counter uses (no flicker)
          const settingUp = !counter.current || counter.current.phase === 'arming';
          badRun = frame.posture?.issue && !frame.posture.framing && !settingUp ? badRun + 1 : 0;
          if (canvas.current) drawSkeleton(canvas.current, v, lm, m.key, badRun >= 5 ? 'bad' : conf < 0.55 || frame.posture?.framing ? 'unsure' : 'ok', accent);
          const c = counter.current;
          if (!c || c.done || bankedRef.current >= plan.sets) return;
          const r = getRest();
          if (r && r.endsAt > Date.now()) return; // resting: not counting
          for (const e of c.push(frame)) onEventRef.current(e);
        };
        loop();
      } catch (e: any) {
        if (stop) return;
        const name = e?.name ?? '';
        setStatus({
          kind: 'error',
          text:
            name === 'NotAllowedError'
              ? 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.'
              : name === 'CameraTimeout'
                ? 'The camera didn’t start. If your phone asked for permission, allow it, then try again.'
                : name === 'PackDownload'
                  ? 'The download stopped. Check your internet connection and try again. It picks up quickly once it works.'
                : name === 'NotFoundError' || name === 'OverconstrainedError'
                ? 'No usable camera found on this device.'
                : name === 'NotReadableError'
                  ? 'Another app is using the camera. Close it and try again.'
                  : !navigator.onLine
                    ? 'The movement pack downloads once, the first time. Connect to the internet and try again.'
                    : 'The movement tracker couldn’t start on this phone. Try again, or count by hand.',
        });
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      lock?.release?.().catch?.(() => {});
      // the tracker is kept for the next set and the next visit (see poseLoader)
    };
  }, [attempt]);

  // when rest ends, the next set begins by itself
  const resting = !!rest && rest.endsAt > now && !allDone;
  useEffect(() => {
    if (status.kind !== 'live' || allDone || !counter.current?.done || resting) return;
    arm();
  }, [resting, status.kind, banked]);

  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  const unitWord = plan.kind === 'hold' ? 's' : '';

  return (
    <div className="relative flex-1 bg-black overflow-hidden select-none">
      <video ref={video} playsInline muted className="absolute inset-0 w-full h-full object-cover -scale-x-100" />
      <div className="absolute inset-0 bg-black/35" />
      <canvas ref={canvas} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden />

      <div className="absolute top-0 inset-x-0 pt-safe z-10">
        <div className="mx-3 mt-3 flex items-center justify-between">
          <button aria-label="Leave" onClick={() => (play('select'), onLeave())} className="btn w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center backdrop-blur">
            <X size={22} />
          </button>
          {banked > 0 && (
            <Button kind="primary" size="sm" className="!px-5" onClick={finish}>
              Finish
            </Button>
          )}
        </div>
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        {status.kind === 'camera' && (
          <div className="flex flex-col items-center">
            <span className="w-10 h-10 rounded-full border-[3px] border-white/20 border-t-accent animate-spin" />
            <div className="text-[17px] font-semibold text-white mt-4">Starting the camera</div>
            <div className="text-[14px] text-white/60 mt-1 max-w-[260px]">Allow camera access if your phone asks.</div>
          </div>
        )}
        {status.kind === 'pack' && <PackPanel p={status.p} />}
        {status.kind === 'error' && (
          <div className="max-w-[320px] flex flex-col items-center">
            <div className="text-[17px] text-white leading-snug">{status.text}</div>
            <div className="mt-5 flex gap-2">
              <Button kind="primary" onClick={() => (setStatus({ kind: 'camera' }), setAttempt((n) => n + 1))}>
                Try again
              </Button>
              <Button onClick={onManual}>Count by hand</Button>
            </div>
          </div>
        )}
        {status.kind === 'live' && allDone && (
          <>
            <div className="w-16 h-16 rounded-full btn-primary flex items-center justify-center">
              <Check size={32} strokeWidth={3} />
            </div>
            <div className="display text-[30px] text-white mt-4">All {plan.sets} sets done</div>
            <div className="text-[15px] text-white/75 mt-1">Saved to your log</div>
          </>
        )}
        {status.kind === 'live' && !allDone && resting && rest && (
          <>
            <SquareRing frac={(rest.endsAt - now) / (rest.total * 1000)} size={240} stroke={16} radius={56} track="rgb(255 255 255 / 0.2)">
              <span className="display text-[64px] text-white num">{left}</span>
              <span className="text-[14px] text-white/80 mt-1">rest</span>
            </SquareRing>
            <div className="mt-5 text-[16px] text-white/90">Set {banked + 1} starts by itself</div>
          </>
        )}
        {status.kind === 'live' && !allDone && !resting && (
          <>
            <div className="display text-[168px] leading-none text-white num drop-shadow-[0_4px_30px_rgb(0_0_0/0.6)]" aria-live="polite">
              {value}
              {unitWord && <span className="text-[48px] text-white/70">{unitWord}</span>}
            </div>
            <div className="text-[18px] text-white/75 num mt-2">
              of {plan.target}
              {unitWord}
            </div>
            <div className="mt-6 min-h-8 text-[19px] font-semibold max-w-[320px] leading-snug">
              {flash ? (
                <span className={cx('inline-flex items-center gap-2 px-4 py-2 rounded-full', flash.tone === 'bad' ? 'bg-danger text-white' : flash.tone === 'warn' ? 'bg-gold text-on-gold' : 'bg-white/15 text-white')}>{flash.text}</span>
              ) : phase === 'paused' ? <span className="text-gold">{hint ?? m.hint}</span> : phase === 'arming' ? <span className="text-white">Get into position and hold still</span> : <span className="text-accent">{plan.kind === 'hold' ? 'Hold it' : 'Go'}</span>}
            </div>
          </>
        )}
      </div>

      <div className="absolute bottom-0 inset-x-0 pb-safe z-10">
        <div className="mb-5 text-center">
          <div className="text-[14px] font-bold text-white/90">
            {m.name}
            {plan.kind === 'hold' ? ` · ${m.holdName}` : ''} · Set {Math.min(banked + 1, plan.sets)} of {plan.sets}
          </div>
          <div className="text-[12px] text-white/65 mt-1 flex items-center justify-center gap-1.5">
            <Lock size={11} /> {PRIVACY}
          </div>
        </div>
      </div>
    </div>
  );
}

/** First-time download of the movement pack, with a real progress bar. */
function PackPanel({ p, light }: { p: PackProgress; light?: boolean }) {
  const mb = (b: number) => (b / 1048576).toFixed(1);
  const frac = p.total ? Math.min(1, p.loaded / p.total) : 0;
  return (
    <div className={cx('w-full rounded-[20px] border border-white/10 p-5 text-left', light ? 'bg-[#141210]' : 'max-w-[340px] bg-[#141210]/95 shadow-2xl')}>
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-[12px] bg-accent/15 text-accent flex items-center justify-center shrink-0">
          <Download size={20} />
        </span>
        <div className="min-w-0">
          <div className="text-[16px] font-bold text-white">{p.stage === 'starting' ? 'Starting the tracker' : p.stage === 'checking' ? 'Checking the movement pack' : 'Downloading the movement pack'}</div>
          <div className="text-[12.5px] text-white/60 leading-snug">{p.stage === 'starting' ? 'Almost there…' : 'One time only. After this, Hands-free works offline.'}</div>
        </div>
      </div>
      <div className="mt-5 h-2.5 rounded-full bg-white/10 overflow-hidden">
        <div className={cx('h-full rounded-full bg-accent transition-[width] duration-200', p.stage === 'starting' && 'animate-pulse')} style={{ width: `${p.stage === 'starting' ? 100 : Math.max(2, frac * 100)}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-[12.5px] text-white/70 num">
        <span>{p.stage === 'downloading' ? `${mb(p.loaded)} of ${mb(p.total)} MB` : p.stage === 'starting' ? 'Downloaded' : ' '}</span>
        <span>{p.stage === 'downloading' ? `${Math.round(frac * 100)}%` : ''}</span>
      </div>
      <p className="mt-4 text-[12px] text-white/50 flex items-center gap-1.5">
        <Lock size={11} /> The tracker runs on this phone. No video is uploaded.
      </p>
    </div>
  );
}

// ---------- counting by hand: a plain set list ----------

function ManualSets({ plan, onLeave, onClose }: { plan: Plan; onLeave: () => void; onClose: () => void }) {
  const m = MOVEMENTS[plan.key];
  const ex = useMemo(() => exerciseFor(m, plan.kind), [plan.key, plan.kind]);
  const ws = useStore((s) => s.workouts);
  const prior = useMemo(() => buildRecords(ws), [ws]);
  const [values, setValues] = useState<number[]>(() => Array.from({ length: plan.sets }, () => plan.target));
  const [done, setDone] = useState<boolean[]>(() => Array.from({ length: plan.sets }, () => false));
  const rest = useRest();
  const now = useNow(!!rest, 250);
  const finish = useFinish(onClose);
  const isHold = plan.kind === 'hold';
  const step = isHold ? 5 : 1;
  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;

  return (
    <>
      <Header title={isHold ? m.holdName : m.name} onBack={onLeave} />
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        {rest && rest.endsAt > now && (
          <Card tone="sunk" className="p-3 mb-3 flex items-center gap-3">
            <SquareRing frac={(rest.endsAt - now) / (rest.total * 1000)} size={56} stroke={6} radius={16}>
              <span className="display text-[16px] text-ink num">{left}</span>
            </SquareRing>
            <span className="text-[15px] font-semibold text-ink">Rest</span>
          </Card>
        )}
        <Card className="divide-y divide-rule overflow-hidden">
          {values.map((v, i) => (
            <div key={i} className={cx('flex items-center gap-3 px-4 py-3', done[i] && 'bg-accent/8')}>
              <span className="w-12 text-[14px] font-bold text-muted">Set {i + 1}</span>
              <span className="flex-1 flex items-center justify-center gap-1">
                <button aria-label={`Less, set ${i + 1}`} disabled={done[i] || v <= step} onClick={() => (play('stepDown'), setValues((xs) => xs.map((x, j) => (j === i ? Math.max(step, x - step) : x))))} className="btn w-10 h-10 rounded-full bg-sunk text-ink flex items-center justify-center disabled:opacity-30">
                  <Minus size={16} strokeWidth={2.6} />
                </button>
                <span className="w-16 text-center">
                  <span className="display text-[20px] text-ink num">{isHold ? fmtSecs(v) : v}</span>
                  {!isHold && <span className="block text-[11px] text-dim -mt-0.5">reps</span>}
                </span>
                <button aria-label={`More, set ${i + 1}`} disabled={done[i]} onClick={() => (play('stepUp'), setValues((xs) => xs.map((x, j) => (j === i ? Math.min(isHold ? 600 : 200, x + step) : x))))} className="btn w-10 h-10 rounded-full bg-sunk text-ink flex items-center justify-center disabled:opacity-30">
                  <Plus size={16} strokeWidth={2.6} />
                </button>
              </span>
              <button
                aria-label={done[i] ? `Set ${i + 1} logged` : `Log set ${i + 1}`}
                disabled={done[i]}
                onClick={() => {
                  bankSet(ex, v, plan.rest, prior);
                  setDone((d) => d.map((x, j) => (j === i ? true : x)));
                }}
                className={cx('btn w-11 h-11 rounded-[12px] flex items-center justify-center', done[i] ? 'btn-primary' : 'bg-sunk border border-rule text-dim')}
              >
                <Check size={20} strokeWidth={3} />
              </button>
            </div>
          ))}
        </Card>
        <Button
          size="lg"
          className="w-full mt-3"
          onClick={() => {
            setValues((xs) => [...xs, xs[xs.length - 1] ?? plan.target]);
            setDone((d) => [...d, false]);
          }}
        >
          <Plus size={18} /> Add set
        </Button>
      </div>
      {done.some(Boolean) && (
        <div className="shrink-0 border-t border-rule bg-ground px-4 pt-3 pb-safe">
          <Button kind="primary" size="lg" className="w-full mb-3" onClick={finish}>
            <Check size={18} strokeWidth={3} /> Finish
          </Button>
        </div>
      )}
    </>
  );
}

