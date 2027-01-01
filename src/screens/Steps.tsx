/**
 * Steps: the small ring next to your streak, and the sheet it opens (today, your week, goal,
 * sharing). Counting happens on the phone's step chip (mobile app); the website explains that.
 */
import { useEffect, useMemo, useState } from 'react';
import { Footprints, Minus, Plus } from 'lucide-react';
import { fmtSteps, shortSteps, stepsKcal, stepsKm, strideM, weekSummary, type StepDay } from '../lib/stepsMath';
import { dayKey } from '../lib/streak';
import { APK_URL, canOfferApk, isNative, openExternal } from '../store/native';
import { disableSteps, enableSteps, openStepSettings, refreshSteps, setStepGoal, sinceDate, stepsToday, useSteps } from '../store/steps';
import { useStore } from '../store/store';
import { stepsDayCard, stepsWeekCard } from '../ui/moveCards';
import { shareImage } from '../ui/shareCard';
import { Button, Card, cx, Segmented, Sheet, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { useToday } from '../ui/useToday';

/** A progress ring with something in the middle. */
function Ring({ size, frac, stroke, children }: { size: number; frac: number; stroke: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  return (
    <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden className="absolute inset-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--rule))" strokeWidth={stroke} />
        {f > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--heat))" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray 400ms ease' }} />}
      </svg>
      {children}
    </span>
  );
}

/** Next to the streak: a tiny goal ring around a shoe, and the count. */
export function StepsChip() {
  const s = useSteps();
  useToday();
  if (!isNative || !s.ready || !s.sensor) return null;
  const counting = s.on && s.permission === 'granted';
  const n = stepsToday(s);
  return (
    <button
      onClick={() => (play('select'), setUI({ steps: true }))}
      data-tour="steps"
      aria-label={counting ? `Steps today: ${fmtSteps(n)}` : 'Steps: set up'}
      className={cx('btn h-8 rounded-full inline-flex items-center gap-1 border border-rule bg-sunk shrink-0', counting ? 'pl-[3px] pr-2.5' : 'px-[3px]')}
    >
      <Ring size={26} frac={counting ? n / s.goal : 0} stroke={2.6}>
        <Footprints size={12} strokeWidth={2.4} className="text-ink" />
      </Ring>
      {counting && <span className="strong text-[15px] num text-ink">{shortSteps(n)}</span>}
    </button>
  );
}

/** Seven bars, today last; days at the goal half orange, a dashed goal line. */
function WeekBars({ days, goal, since }: { days: StepDay[]; goal: number; since: string | null }) {
  const max = Math.max(goal, ...days.map((d) => d.steps), 1);
  return (
    <div>
      <div className="relative h-[120px] flex items-end gap-2">
        <div className="absolute inset-x-0 border-t border-dashed border-rule-strong" style={{ bottom: `${(goal / max) * 100}%` }} aria-hidden />
        {days.map((d, i) => {
          const before = since != null && d.date < since;
          const today = i === days.length - 1;
          return (
            <div
              key={d.date}
              className={cx('flex-1 rounded-[6px]', today ? 'bg-heat' : d.steps >= goal ? 'bg-heat/55' : 'bg-rule')}
              style={{ height: before ? 3 : `${Math.max(3, (d.steps / max) * 120)}px`, opacity: before ? 0.5 : 1 }}
              title={`${fmtSteps(d.steps)} steps`}
            />
          );
        })}
      </div>
      <div className="flex gap-2 mt-1.5">
        {days.map((d) => (
          <span key={d.date} className="flex-1 text-center text-[12px] text-dim">
            {new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'narrow' })}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The last 7 days, oldest first, with days nobody counted filled in as 0. */
function last7(days: StepDay[], now: number): StepDay[] {
  const by = new Map(days.map((d) => [d.date, d.steps]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = dayKey(now - (6 - i) * 864e5);
    return { date, steps: by.get(date) ?? 0 };
  });
}

export function StepsSheet() {
  const open = useUI((u) => u.steps);
  const s = useSteps();
  const profile = useStore((x) => x.profile);
  const day = useToday();
  const [goalOpen, setGoalOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) void refreshSteps();
  }, [open]);
  const now = Date.now();
  const week = useMemo(() => last7(s.days, now), [s.days, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const since = sinceDate(s);
  const sum = weekSummary(week, s.goal, since);
  const today = stepsToday(s, now);
  const stride = strideM(profile.heightCm, profile.sex);
  const counting = s.on && s.permission === 'granted';

  const turnOn = async () => {
    setBusy(true);
    const ok = await enableSteps();
    setBusy(false);
    if (ok) toast('Connected to your phone’s pedometer');
    else toast('Motion permission is unavailable or not granted');
  };

  let body: React.ReactNode;
  if (!isNative) {
    body = (
      <>
        <p className="text-[15px] text-muted leading-snug">Step tracking uses your phone’s built-in pedometer in the ANVIL app. The browser version cannot access motion sensors.</p>
        {canOfferApk() && APK_URL && (
          <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => void openExternal(APK_URL)}>
            Get the Android app
          </Button>
        )}
      </>
    );
  } else if (!s.sensor) {
    body = (
      <>
        <p className="text-[15px] text-muted leading-snug">
          Your phone does not provide a compatible step-counting sensor. ANVIL cannot count steps on this device.
        </p>
        
      </>
    );
  } else if (!counting) {
    const denied = s.permission === 'denied';
    body = (
      <>
        <div className="flex justify-center pt-2 pb-4">
          <Ring size={112} frac={0} stroke={10}>
            <Footprints size={34} className="text-heat" />
          </Ring>
        </div>
        <p className="text-[15px] text-muted leading-snug text-center">ANVIL uses your phone’s built-in pedometer. Allow motion access once; no extra health app, account or manual syncing is needed. On Android, a silent notification stays visible while background counting is active.</p>
        {denied ? (
          <>
            <p className="text-[14px] text-dim leading-snug text-center mt-3">ANVIL needs motion permission to read the built-in pedometer. Allow it in the system prompt, then come back.</p>
            <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => void openStepSettings()}>
              Open app settings
            </Button>
          </>
        ) : (
          <Button kind="primary" size="lg" className="w-full mt-5" disabled={busy} onClick={() => void turnOn()}>
            Turn on step counting
          </Button>
        )}
      </>
    );
  } else {
    const pct = Math.round((today / s.goal) * 100);
    body = (
      <>
        <Card className="p-4 flex items-center gap-4">
          <Ring size={68} frac={today / s.goal} stroke={7}>
            <Footprints size={22} className="text-ink" />
          </Ring>
          <div className="min-w-0">
            <div className="display-num num text-[32px] leading-none text-ink">{fmtSteps(today)}</div>
            <div className="text-[14px] text-muted mt-1.5">{pct >= 100 ? `Today · goal reached (${pct}%)` : `Today · ${pct}% of ${fmtSteps(s.goal)}`}</div>
          </div>
        </Card>
        <Card className="p-4 mt-3">
          <div className="flex items-baseline justify-between mb-3.5">
            <span className="text-[15px] font-bold text-ink">Last 7 days</span>
            <span className="text-[14px] font-semibold text-heat">
              {sum.hit} of {sum.counted} {sum.counted === 1 ? 'goal' : 'goals'} hit
            </span>
          </div>
          <WeekBars days={week} goal={s.goal} since={since} />
        </Card>
        <div className="grid grid-cols-3 gap-2 mt-3">
          {[
            [stepsKm(today, stride).toFixed(1), 'km today'],
            [String(stepsKcal(today, profile.weightKg)), 'kcal today'],
            [shortSteps(sum.avg), 'a day, avg'],
          ].map(([v, l]) => (
            <Card key={l} className="px-3 py-2.5">
              <div className="num text-[19px] font-bold text-ink">{v}</div>
              <div className="text-[12px] text-muted">{l}</div>
            </Card>
          ))}
        </div>
        <div className="flex gap-2 mt-4">
          <Button className="flex-1" onClick={() => setGoalOpen(true)}>
            Goal {fmtSteps(s.goal)}
          </Button>
          <Button className="flex-1" onClick={() => setShareOpen(true)}>
            Share
          </Button>
        </div>
        <p className="text-[12px] text-dim text-center mt-4 leading-snug">Step totals come from your phone’s built-in pedometer. Distance and kcal are estimates from your height and weight.</p>
      </>
    );
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(v) => setUI({ steps: v })} title="Steps">
        {body}
      </Sheet>
      <GoalSheet open={goalOpen} onOpenChange={setGoalOpen} />
      <ShareSheet open={shareOpen} onOpenChange={setShareOpen} week={week} today={today} km={stepsKm(today, stride)} sum={sum} />
    </>
  );
}

const PRESETS = [6000, 8000, 10000, 12000];

function GoalSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const s = useSteps();
  const [g, setG] = useState(s.goal);
  useEffect(() => {
    if (open) setG(s.goal);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d: number) => {
    play(d > 0 ? 'stepUp' : 'stepDown');
    setG((x) => Math.max(1000, Math.min(50000, x + d)));
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Daily step goal">
      <div className="flex items-center justify-between gap-4 py-2">
        <button className="btn w-12 h-12 rounded-full bg-sunk flex items-center justify-center" aria-label="500 fewer" onClick={() => step(-500)}>
          <Minus size={20} />
        </button>
        <span className="display-num num text-[44px] text-ink">{fmtSteps(g)}</span>
        <button className="btn w-12 h-12 rounded-full bg-sunk flex items-center justify-center" aria-label="500 more" onClick={() => step(500)}>
          <Plus size={20} />
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 mt-3">
        {PRESETS.map((p) => (
          <button key={p} onClick={() => (play('select'), setG(p))} className={cx('btn h-10 rounded-[12px] text-[14px] font-semibold num', g === p ? 'bg-ink text-ground' : 'bg-sunk text-ink')}>
            {p / 1000}k
          </button>
        ))}
      </div>
      <Button
        kind="primary"
        size="lg"
        className="w-full mt-5"
        onClick={() => {
          setStepGoal(g);
          back();
        }}
      >
        Save
      </Button>
      <button
        className="btn w-full mt-4 text-[14px] font-semibold text-dim py-2"
        onClick={() => {
          void disableSteps();
          back();
          toast('Step counting off');
        }}
      >
        Turn off step counting
      </button>
    </Sheet>
  );
}

function ShareSheet({ open, onOpenChange, week, today, km, sum }: { open: boolean; onOpenChange: (v: boolean) => void; week: StepDay[]; today: number; km: number; sum: ReturnType<typeof weekSummary> }) {
  const s = useSteps();
  const name = useStore((x) => x.profile.name);
  const [kind, setKind] = useState<'today' | 'week'>('today');
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  useEffect(() => {
    if (!open) return;
    let gone = false;
    let url = '';
    const make = kind === 'today' ? stepsDayCard({ steps: today, goal: s.goal, km, date: Date.now(), name }) : stepsWeekCard({ days: week, total: sum.total, avg: sum.avg, hit: sum.hit, counted: sum.counted, goal: s.goal, date: Date.now(), name });
    void make.then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setImg({ url, blob });
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setImg(null);
    };
  }, [open, kind, today, s.goal, km, sum.total, sum.avg, sum.hit, sum.counted, name, week]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Share your steps">
      <Segmented
        value={kind}
        onChange={(v) => (play('select'), setKind(v))}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'week', label: 'This week' },
        ]}
      />
      <div className="mt-4 rounded-[18px] overflow-hidden border border-rule bg-sunk mx-auto" style={{ width: 240, aspectRatio: '4 / 5' }}>
        {img && <img src={img.url} alt="Your steps card" className="w-full h-full object-cover" />}
      </div>
      <Button
        kind="primary"
        size="lg"
        className="w-full mt-5"
        disabled={!img}
        onClick={async () => {
          if (!img) return;
          const r = await shareImage(img.blob, kind === 'today' ? 'anvil-steps.png' : 'anvil-steps-week.png', 'My steps');
          if (r === 'saved') toast('Image saved');
        }}
      >
        Share
      </Button>
    </Sheet>
  );
}
