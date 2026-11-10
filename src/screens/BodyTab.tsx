/**
 * Body: today's food, water and sleep, and bodyweight, measurements and photos. Food logging (search, saved meals, recent meals,
 * photo scan, manual entry) lives here; Spotr is the coach.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronRight, Droplet, Image as ImageIcon, Minus, Moon, PencilLine, Plus, ScanLine, Search, Star, Sun, Utensils, X } from 'lucide-react';
import { dayTotals, dayGoal, KCAL_BAND, type FoodEntry } from '../lib/nutrition';
import { amountLabel, forGrams, searchFoods, type Food } from '../lib/foods';
import { fmtClock, fmtSleep, fmtWater, GLASS_ML, isTrainingDay, sleepBetween, sleepSummary, SLEEP_MIN, waterTarget } from '../lib/daily';
import { SleepClock } from '../ui/SleepClock';
import { dayKey } from '../lib/streak';
import { recentDishes, useFood, useTargets } from '../store/food';
import { addWater, clearSleep, isSaved, setSleep, setWaterGoal, toggleMeal, useMeals, useSleep, useWater, useWaterGoal, waterOn } from '../store/daily';
import { processQueue, retryScan, startScan, useScans, type ScanRecord } from '../store/scans';
import { onAuth, type AuthUser } from '../store/sync';
import { alive, useStore } from '../store/store';
import { Button, Card, cx, Segmented, Sheet, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { cueSpotr } from '../ui/spotrLive';
import { logFood } from '../ui/reward';
import { setUI, useUI } from '../ui/uiState';
import { useToday } from '../ui/useToday';
import { AddFoodSheet, scanTitle, useBlobUrl } from './Scan';
import { BodyPanel } from './Body';
import { PageTitle } from './Workouts';

const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;
const en = (n: number) => n.toLocaleString('en-IN');

export function BodyTab() {
  const today = useToday();
  const seg = useUI((u) => u.bodySeg);
  useEffect(() => void processQueue(), []);
  return (
    <div className="px-4">
      <PageTitle>Body</PageTitle>
      <Segmented value={seg} onChange={(v) => setUI({ bodySeg: v })} options={[{ value: 'today', label: 'Today' }, { value: 'body', label: 'Weight & photos' }]} />
      <div className="mt-5">
        {seg === 'today' ? (
          <>
            <div className="flex flex-col gap-3">
              <div data-tour="food">
                <FoodCard today={today} />
              </div>
              <Scans />
              <div data-tour="water" className="flex flex-col gap-3">
                <WaterCard today={today} />
                <SleepCard today={today} />
              </div>
            </div>
            <p className="text-[12px] text-dim mt-5 px-1 leading-snug">Food, water and sleep are kept on this phone and included in your backup. Photo values are estimates.</p>
          </>
        ) : (
          <BodyPanel />
        )}
      </div>
    </div>
  );
}

// ---------- food ----------

function FoodCard({ today }: { today: string }) {
  const profile = useStore((s) => s.profile);
  const entries = useFood();
  const tg = useTargets(profile);
  const goal = dayGoal(entries, today, { kcal: tg.kcal, protein: tg.protein });
  const t = dayTotals(entries, today);
  const meals = entries.filter((e) => e.date === today).sort((a, b) => a.at - b.at);
  const over = !!goal.kcal && t.kcal > goal.kcal * (1 + KCAL_BAND);
  return (
    <Card className="p-4">
      <button onClick={() => (play('select'), setUI({ foodDay: true }))} className="w-full flex items-center justify-between text-left" aria-label="Food today, details">
        <span className="text-[13px] font-semibold text-muted inline-flex items-center gap-1.5">
          <Utensils size={14} className="text-food" /> Food
        </span>
        <span className="text-[13px] font-semibold text-muted flex items-center gap-0.5">
          Details <ChevronRight size={15} />
        </span>
      </button>
      <div className="mt-2 flex items-baseline gap-1.5 num">
        <span className="display text-[34px] leading-none text-ink">{en(t.kcal)}</span>
        <span className="text-[14px] text-muted">{goal.kcal ? `/ ${en(goal.kcal)} kcal` : 'kcal'}</span>
      </div>
      {goal.kcal ? <Track frac={t.kcal / goal.kcal} tone={over ? 'danger' : 'food'} className="mt-3" /> : null}
      <div className="mt-3.5 flex items-baseline justify-between text-[14px] num">
        <span className="text-muted">
          Protein <b className="text-ink">{t.protein} g</b>
          {goal.protein ? <span className="text-dim"> / {goal.protein} g</span> : null}
        </span>
        <span className="text-dim text-[13px]">
          C {t.carbs} · F {t.fat}
        </span>
      </div>
      {goal.protein ? <Track frac={t.protein / goal.protein} tone="food" className="mt-2" thin /> : null}

      {meals.length > 0 && (
        <div className="mt-4 border-t border-rule">
          {meals.map((e) => (
            <button key={e.id} onClick={() => (play('select'), setUI({ foodDay: true }))} className="w-full flex items-center gap-3 pt-2.5 text-left">
              <span className="w-11 text-[12px] text-dim num shrink-0">{new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="flex-1 min-w-0 text-[14px] font-semibold text-ink truncate">{e.dish}</span>
              <span className="text-[13px] text-muted num shrink-0">{en(e.kcal)} kcal</span>
            </button>
          ))}
        </div>
      )}

      <Button kind="primary" size="lg" className="w-full mt-4" onClick={() => setUI({ logFood: today })}>
        <Plus size={19} strokeWidth={2.6} /> Log food
      </Button>
    </Card>
  );
}

function Track({ frac, tone, className, thin }: { frac: number; tone: 'accent' | 'danger' | 'info' | 'food'; className?: string; thin?: boolean }) {
  return (
    <div className={cx('rounded-full bg-sunk overflow-hidden', thin ? 'h-1.5' : 'h-2', className)}>
      <div className={cx('h-full rounded-full transition-[width] duration-300', tone === 'danger' ? 'bg-danger' : tone === 'info' ? 'bg-water' : tone === 'food' ? 'bg-food' : 'bg-accent')} style={{ width: `${Math.max(frac > 0 ? 2 : 0, Math.min(1, frac) * 100)}%` }} />
    </div>
  );
}

/** Photo scans still waiting, failed, or finished but not opened yet (there is no scan history). */
function Scans() {
  const pending = useScans().filter((r) => r.status !== 'done' || !r.seen);
  if (!pending.length) return null;
  return (
    <Card className="px-4 py-1">
      {pending.map((r, i) => (
        <ScanRow key={r.id} r={r} first={i === 0} />
      ))}
    </Card>
  );
}

function ScanRow({ r, first }: { r: ScanRecord; first: boolean }) {
  const img = useBlobUrl(r.image);
  const sub = r.status === 'failed' ? 'Tap to try again' : r.status === 'queued' ? 'Will analyse when you’re online' : r.status === 'working' ? 'Takes a few seconds' : 'Tap to see it';
  return (
    <button
      onClick={() => {
        play('select');
        if (r.status === 'failed') void retryScan(r.id);
        setUI({ scanId: r.id });
      }}
      className={cx('w-full flex items-center gap-3 py-2.5 text-left', !first && 'border-t border-rule')}
    >
      <span className="w-11 h-11 rounded-[10px] overflow-hidden bg-sunk shrink-0">{img && <img src={img} alt="" className="w-full h-full object-cover" />}</span>
      <span className="flex-1 min-w-0">
        <span className={cx('block text-[14px] font-semibold truncate', r.status === 'done' ? 'text-accent-ink' : 'text-ink')}>{scanTitle(r)}</span>
        <span className="block text-[12px] text-dim truncate">{sub}</span>
      </span>
      {r.status === 'working' ? <span className="w-5 h-5 rounded-full border-[2.5px] border-rule-strong border-t-accent animate-spin shrink-0" /> : <ChevronRight size={17} className="text-dim shrink-0" />}
    </button>
  );
}

// ---------- water ----------

function useTrainingDay(today: string): boolean {
  const s = useStore((x) => x);
  return useMemo(() => isTrainingDay(s.settings.schedule, alive(s.templates), s.workouts, s.active, today), [s.settings.schedule, s.templates, s.workouts, s.active, today]);
}

/** Today's water target: your own, or worked out from bodyweight and whether you train today. */
function useWaterTarget(today: string): { target: number; own: boolean; auto: number; training: boolean } {
  const profile = useStore((s) => s.profile);
  const training = useTrainingDay(today);
  const own = useWaterGoal();
  const auto = waterTarget(profile, training);
  return { target: own ?? auto, own: own !== null, auto, training };
}

const SIZES = [
  { ml: 250, label: 'Glass' },
  { ml: 500, label: 'Bottle' },
  { ml: 1000, label: '1 litre' },
];

function WaterCard({ today }: { today: string }) {
  const days = useWater();
  const { target, own, training } = useWaterTarget(today);
  const ml = waterOn(days, today);
  const [lastAdd, setLastAdd] = useState<number[]>([]);
  const [goal, setGoal] = useState(false);
  useEffect(() => setLastAdd([]), [today]);
  const segs = Math.min(20, Math.max(1, Math.round(target / GLASS_ML)));
  const filled = Math.min(segs, Math.floor((ml / target) * segs + 1e-9));
  const add = (d: number) => {
    const next = addWater(today, d);
    play('add');
    setLastAdd((xs) => [...xs, d].slice(-20));
    if (next >= target && next - d < target) {
      toast('Water target reached');
      cueSpotr('excited');
    }
  };
  /** − takes back the last amount you added (a glass if there's nothing to undo) */
  const undo = () => {
    const d = lastAdd[lastAdd.length - 1] ?? GLASS_ML;
    addWater(today, -d);
    play('remove');
    setLastAdd((xs) => xs.slice(0, -1));
  };
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold text-muted flex items-center gap-1.5">
          <Droplet size={14} className="text-water" /> Water
        </span>
        <button onClick={() => (play('select'), setGoal(true))} className="text-[13px] text-dim flex items-center gap-0.5" aria-label={`Water target ${fmtWater(target)}, change`}>
          Target {fmtWater(target)}
          {own ? '' : training ? ' · training day' : ''}
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5 num">
        <span className="display text-[34px] leading-none text-ink">{fmtWater(ml)}</span>
        <span className="text-[14px] text-muted">of {fmtWater(target)}</span>
      </div>
      <div className="mt-3 flex gap-1" aria-hidden>
        {Array.from({ length: segs }, (_, i) => (
          <span key={i} className={cx('flex-1 h-2 rounded-full transition-colors', i < filled ? 'bg-water' : 'bg-sunk')} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-[48px_1fr_1fr_1fr] gap-2">
        <button aria-label="Undo the last amount" disabled={ml <= 0} onClick={undo} className="btn h-14 rounded-[14px] bg-sunk border border-rule text-ink flex items-center justify-center disabled:opacity-30">
          <Minus size={19} strokeWidth={2.4} />
        </button>
        {SIZES.map((x) => (
          <button key={x.ml} onClick={() => add(x.ml)} aria-label={`Add ${x.label.toLowerCase()}, ${fmtWater(x.ml)}`} className="btn h-14 rounded-[14px] bg-sunk border border-rule flex flex-col items-center justify-center leading-tight">
            <span className="text-[15px] font-bold text-ink num flex items-center gap-1">
              <Plus size={14} strokeWidth={2.8} className="text-water" />
              {fmtWater(x.ml)}
            </span>
            <span className="text-[11px] font-medium text-dim">{x.label}</span>
          </button>
        ))}
      </div>
      <WaterGoalSheet open={goal} onOpenChange={setGoal} today={today} />
    </Card>
  );
}

function WaterGoalSheet({ open, onOpenChange, today }: { open: boolean; onOpenChange: (v: boolean) => void; today: string }) {
  const { target, own, auto, training } = useWaterTarget(today);
  const [v, setV] = useState(target);
  useEffect(() => {
    if (open) setV(target);
  }, [open]);
  const step = (d: number) => (play(d > 0 ? 'stepUp' : 'stepDown'), setV((x) => Math.min(6000, Math.max(1000, x + d))));
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Daily water target"
      footer={
        <div className="flex gap-2">
          {own && (
            <Button size="lg" onClick={() => (setWaterGoal(null), back(), toast('Using the automatic target'))}>
              Use automatic
            </Button>
          )}
          <Button kind="primary" size="lg" className="flex-1" onClick={() => (setWaterGoal(v), back(), toast(`Target ${fmtWater(v)}`))}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex items-center justify-between gap-4 py-4">
        <button aria-label="250 ml less" onClick={() => step(-250)} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center">
          <Minus size={22} strokeWidth={2.4} />
        </button>
        <div className="display text-[40px] leading-none text-ink num" aria-live="polite">
          {fmtWater(v)}
        </div>
        <button aria-label="250 ml more" onClick={() => step(250)} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center">
          <Plus size={22} strokeWidth={2.4} />
        </button>
      </div>
      <p className="text-[13px] text-muted text-center leading-snug">
        Automatic: {fmtWater(auto)} today{training ? ' (a training day)' : ''}, from about 35 ml per kg of bodyweight, plus 500 ml on training days.
      </p>
    </Sheet>
  );
}

// ---------- sleep ----------

function SleepCard({ today }: { today: string }) {
  const nights = useSleep();
  const sum = sleepSummary(nights, today);
  const [edit, setEdit] = useState(false);
  const DAY = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold text-muted flex items-center gap-1.5">
          <Moon size={14} className="text-sleep" /> Sleep
        </span>
        <span className="text-[13px] text-dim">{sum.avg !== null ? `7-night average ${fmtSleep(sum.avg)}` : 'Aim for 7–9 h'}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5 num">
        <span className="display text-[34px] leading-none text-ink">{sum.lastNight !== null ? fmtSleep(sum.lastNight) : '—'}</span>
        <span className="text-[14px] text-muted">last night</span>
      </div>
      {sum.logged > 0 && (
        <div className="mt-4 grid grid-cols-7 gap-2 items-end h-[64px]" aria-label="Sleep, last 7 nights">
          {sum.week.map((d) => {
            const h = d.hours;
            // a night belongs to the evening it began: last night sits under yesterday
            const dow = (new Date(d.night + 'T12:00').getDay() + 6) % 7;
            const label = new Date(d.night + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
            return (
              <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end" title={h !== null ? `Night of ${label}: ${fmtSleep(h)}` : `Night of ${label}: not logged`} aria-label={h !== null ? `Night of ${label}, ${fmtSleep(h)}` : `Night of ${label}, not logged`}>
                <span className={cx('w-full max-w-[22px] rounded-[6px]', h === null ? 'bg-sunk' : h >= SLEEP_MIN ? 'bg-sleep' : 'bg-sleep/40')} style={{ height: h === null ? 4 : `${Math.max(8, Math.min(1, h / 10) * 46)}px` }} />
                <span className={cx('text-[10.5px] font-semibold', d.date === today ? 'text-ink' : 'text-dim')}>{DAY[dow]}</span>
              </div>
            );
          })}
        </div>
      )}
      <Button size="lg" className="w-full mt-4" onClick={() => setEdit(true)}>
        {sum.lastNight !== null ? 'Edit last night' : 'Log last night'}
      </Button>
      <SleepSheet open={edit} onOpenChange={setEdit} date={today} current={sum.lastNight} fallback={sum.avg ?? nights.slice(-1)[0]?.hours ?? 7.5} />
    </Card>
  );
}

function SleepSheet({ open, onOpenChange, date, current, fallback }: { open: boolean; onOpenChange: (v: boolean) => void; date: string; current: number | null; fallback: number }) {
  const nights = useSleep();
  const [step, setStep] = useState<'bed' | 'wake'>('bed');
  const [bed, setBed] = useState(23 * 60);
  const [wake, setWake] = useState(7 * 60);
  useEffect(() => {
    if (!open) return;
    // start from what was logged for this night, else your usual bedtime and length
    const mine = nights.find((n) => n.date === date);
    const last = [...nights].reverse().find((n) => n.bed !== undefined);
    const b = mine?.bed ?? last?.bed ?? 23 * 60;
    const w = mine?.wake ?? (b + Math.round(((mine?.hours ?? current ?? fallback) * 60) / 15) * 15) % 1440;
    setBed(b);
    setWake(w);
    setStep('bed');
  }, [open]);
  const hours = sleepBetween(bed, wake);
  const ok = hours >= 1 && hours <= 16;
  const toWake = () => setTimeout(() => setStep('wake'), 180);
  const save = () => {
    setSleep(date, hours, { bed, wake });
    play('log');
    back();
    toast(`Logged ${fmtSleep(hours)} of sleep`);
    if (hours >= 7) cueSpotr('happy');
    else if (hours < 6) cueSpotr('drowsy');
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Last night’s sleep"
      footer={
        step === 'bed' ? (
          <Button kind="primary" size="lg" className="w-full" onClick={() => (play('select'), setStep('wake'))}>
            Next: when you woke up
          </Button>
        ) : (
          <div className="flex gap-2">
            {current !== null && (
              <Button size="lg" onClick={() => (clearSleep(date), back(), toast('Removed'))}>
                Remove
              </Button>
            )}
            <Button kind="primary" size="lg" className="flex-1" disabled={!ok} onClick={save}>
              Save {ok ? fmtSleep(hours) : ''}
            </Button>
          </div>
        )
      }
    >
      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Sleep times">
        {(
          [
            ['bed', 'Fell asleep', bed],
            ['wake', 'Woke up', wake],
          ] as const
        ).map(([k, label, t]) => (
          <button
            key={k}
            role="tab"
            aria-selected={step === k}
            onClick={() => (play('select'), setStep(k))}
            className={cx('btn rounded-[14px] px-3.5 py-2.5 text-left border-2 transition-colors', step === k ? 'border-sleep bg-sleep/10' : 'border-transparent bg-sunk')}
          >
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
              {k === 'bed' ? <Moon size={13} className="text-sleep" /> : <Sun size={13} className="text-sleep" />} {label}
            </span>
            <span className="block display text-[19px] text-ink num mt-0.5">{fmtClock(t)}</span>
          </button>
        ))}
      </div>
      <div className="relative mt-4">
        <SleepClock
          key={step}
          kind={step}
          label={step === 'bed' ? 'Time you fell asleep' : 'Time you woke up'}
          value={step === 'bed' ? bed : wake}
          from={step === 'wake' ? bed : undefined}
          onChange={step === 'bed' ? setBed : setWake}
          onRelease={step === 'bed' ? toWake : undefined}
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" aria-live="polite">
          <span className="display text-[30px] leading-none text-ink num">{fmtSleep(hours)}</span>
          <span className={cx('text-[12px] mt-1.5 max-w-[140px]', ok && hours >= SLEEP_MIN && hours <= 9 ? 'text-muted' : 'text-dim')}>
            {!ok ? 'Check the two times' : hours < SLEEP_MIN ? 'Under 7 h: recovery suffers' : hours <= 9 ? 'In the 7–9 h range' : 'More than 9 h'}
          </span>
        </div>
      </div>
      <p className="text-[12px] text-dim text-center mt-3">{step === 'bed' ? 'Drag to when you fell asleep.' : 'Now drag to when you woke up.'}</p>
    </Sheet>
  );
}

// ---------- logging food: search, saved, recent, scan, manual ----------

/** The Log food sheet, opened for a day (ui.logFood = 'YYYY-MM-DD'). */
export function LogFood() {
  const date = useUI((u) => u.logFood);
  const entries = useFood();
  const saved = useMeals();
  const [q, setQ] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [manual, setManual] = useState(false);
  const [pick, setPick] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  useEffect(() => onAuth(setUser), []);
  useEffect(() => {
    if (date) setQ('');
  }, [!!date]);
  const results = useMemo(() => searchFoods(q), [q]);
  const recent = useMemo(() => recentDishes(entries, 12).filter((e) => !isSaved(saved, e)).slice(0, 6), [entries, saved]);
  const today = dayKey(Date.now());
  const at = () => (date === today || !date ? Date.now() : new Date(date + 'T12:00').getTime());
  const log = (e: Pick<FoodEntry, 'dish' | 'portion' | 'kcal' | 'protein' | 'carbs' | 'fat'>) => {
    if (!date) return;
    play('log');
    logFood({ date, at: at(), dish: e.dish, portion: e.portion, factor: 1, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, scanId: null });
  };
  const onPicked = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const id = await startScan(f);
      if (!navigator.onLine) toast('Saved. It’ll be analysed when you’re connected.');
      back();
      setUI({ scanId: id });
    } catch {
      toast('That photo couldn’t be opened. Try another.');
    }
  };
  const row = (key: string, m: Pick<FoodEntry, 'dish' | 'portion' | 'kcal' | 'protein' | 'carbs' | 'fat'>, starred: boolean) => (
    <li key={key} className="flex items-center gap-1">
      <button onClick={() => log(m)} className="btn flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left" aria-label={`Log ${m.dish}`}>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-ink truncate">{m.dish}</span>
          <span className="block text-[12.5px] text-dim num truncate">
            {m.portion ? `${m.portion} · ` : ''}
            {en(m.kcal)} kcal · {m.protein} g protein
          </span>
        </span>
      </button>
      <button
        aria-label={starred ? `Remove ${m.dish} from saved` : `Save ${m.dish}`}
        aria-pressed={starred}
        onClick={() => {
          const on = toggleMeal(m);
          play(on ? 'add' : 'remove');
        }}
        className={cx('btn w-10 h-10 rounded-full flex items-center justify-center shrink-0', starred ? 'text-gold' : 'text-dim')}
      >
        <Star size={18} fill={starred ? 'currentColor' : 'none'} />
      </button>
      <button aria-label={`Log ${m.dish}`} onClick={() => log(m)} className="btn w-9 h-9 rounded-full bg-sunk border border-rule flex items-center justify-center text-accent shrink-0">
        <Plus size={17} strokeWidth={2.6} />
      </button>
    </li>
  );
  return (
    <>
      <Sheet open={!!date} onOpenChange={(v) => !v && setUI({ logFood: null })} title={date && date !== today ? `Log food · ${new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Log food'} tall>
        <div className="sticky top-0 bg-surface z-10 -mx-5 px-5 pb-3">
          <div className="relative">
            <Search size={19} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
            <input
              aria-label="Search foods"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search foods"
              className="w-full h-11 pl-11 pr-10 rounded-[12px] bg-sunk border-2 border-transparent text-[15px] font-medium text-ink placeholder:text-dim outline-none focus:border-accent"
            />
            {q && (
              <button aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-dim">
                <X size={17} />
              </button>
            )}
          </div>
        </div>

        {q.trim() ? (
          <ul className="divide-y divide-rule">
            {results.map((f) => {
              const g = f.unit?.g ?? f.grams ?? 100;
              const n = forGrams(f, g);
              return (
                <li key={f.key}>
                  <button onClick={() => (play('select'), setFood(f))} className="btn w-full flex items-center gap-3 py-2.5 text-left">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold text-ink truncate">{f.name}</span>
                      <span className="block text-[12.5px] text-dim num truncate">
                        {f.unit ? `1 ${f.unit.one}` : `${g} g`} · {en(n.kcal)} kcal · {n.protein} g protein
                      </span>
                    </span>
                    <ChevronRight size={17} className="text-dim shrink-0" />
                  </button>
                </li>
              );
            })}
            <li>
              <button onClick={() => (play('select'), setManual(true))} className="btn w-full flex items-center gap-3 py-3 text-left">
                <PencilLine size={18} className="text-accent shrink-0" />
                <span className="flex-1 min-w-0 text-[15px] font-semibold text-ink truncate">Enter “{q.trim()}” yourself</span>
              </button>
            </li>
          </ul>
        ) : (
          <>
            <div className="rounded-[14px] bg-sunk divide-y divide-rule overflow-hidden">
              {ENDPOINT && (
                <button onClick={() => (play('select'), user ? setPick(true) : toast('Sign in to scan photos'))} className="btn w-full flex items-center gap-3 px-3.5 py-3 text-left">
                  <ScanLine size={20} className="text-accent shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-ink">Scan a photo</span>
                    <span className="block text-[12.5px] text-muted">Spotr estimates it from a picture</span>
                  </span>
                  <ChevronRight size={17} className="text-dim shrink-0" />
                </button>
              )}
              <button onClick={() => (play('select'), setManual(true))} className="btn w-full flex items-center gap-3 px-3.5 py-3 text-left">
                <PencilLine size={20} className="text-accent shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold text-ink">Enter it yourself</span>
                  <span className="block text-[12.5px] text-muted">From a label: calories and macros</span>
                </span>
                <ChevronRight size={17} className="text-dim shrink-0" />
              </button>
            </div>
            {saved.length > 0 && (
              <>
                <div className="text-[13px] font-semibold text-muted mt-5 mb-0.5">Saved</div>
                <ul className="divide-y divide-rule">{[...saved].sort((a, b) => a.dish.localeCompare(b.dish)).map((m) => row(m.id, m, true))}</ul>
              </>
            )}
            {recent.length > 0 && (
              <>
                <div className="text-[13px] font-semibold text-muted mt-5 mb-0.5">Recent</div>
                <ul className="divide-y divide-rule">{recent.map((m) => row(m.id, m, false))}</ul>
              </>
            )}
            {!saved.length && !recent.length && <p className="text-[13px] text-dim text-center mt-6 px-6">Search a food above. Tap the star on a meal to keep it in Saved for one-tap logging.</p>}
          </>
        )}
      </Sheet>
      <AmountSheet food={food} onClose={() => setFood(null)} onLog={(e) => log(e)} saved={saved} />
      <AddFoodSheet open={manual} onOpenChange={setManual} initialName={q.trim()} onSave={(e) => log({ ...e, portion: '' })} />
      <Sheet open={pick} onOpenChange={setPick} title="Scan a photo">
        <p className="text-[14px] text-muted mb-4">A plate of food. Spotr identifies it and estimates the portion.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button kind="primary" size="lg" onClick={() => (back(), setTimeout(() => cam.current?.click(), 50))}>
            <Camera size={19} /> Camera
          </Button>
          <Button size="lg" onClick={() => (back(), setTimeout(() => gal.current?.click(), 50))}>
            <ImageIcon size={19} /> Gallery
          </Button>
        </div>
      </Sheet>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPicked} />
      <input ref={gal} type="file" accept="image/*" className="hidden" onChange={onPicked} />
    </>
  );
}

/** How much of a food: servings or grams, with the numbers updating live. */
function AmountSheet({ food, onClose, onLog, saved }: { food: Food | null; onClose: () => void; onLog: (e: Pick<FoodEntry, 'dish' | 'portion' | 'kcal' | 'protein' | 'carbs' | 'fat'>) => void; saved: ReturnType<typeof useMeals> }) {
  const [mode, setMode] = useState<'unit' | 'g'>('unit');
  const [n, setN] = useState(1);
  const [g, setG] = useState(100);
  useEffect(() => {
    if (!food) return;
    setMode(food.unit ? 'unit' : 'g');
    setN(1);
    setG(food.unit?.g ?? food.grams ?? 100);
  }, [food?.key]);
  if (!food) return null;
  const grams = mode === 'unit' && food.unit ? n * food.unit.g : g;
  const v = forGrams(food, grams);
  const portion = amountLabel(food, mode === 'unit' && food.unit ? n : null, grams);
  const entry = { dish: food.name, portion, ...v };
  const starred = isSaved(saved, entry);
  const step = (d: number) => {
    play(d > 0 ? 'stepUp' : 'stepDown');
    if (mode === 'unit') setN((x) => Math.min(20, Math.max(0.5, x + d * 0.5)));
    else setG((x) => Math.min(2000, Math.max(5, Math.round((x + d * (x >= 100 ? 25 : 10)) / 5) * 5)));
  };
  return (
    <Sheet
      open={!!food}
      onOpenChange={(o) => !o && onClose()}
      title={food.name}
      footer={
        <div className="flex gap-2">
          <button
            aria-label={starred ? 'Remove from saved' : 'Save this meal'}
            aria-pressed={starred}
            onClick={() => play(toggleMeal(entry) ? 'add' : 'remove')}
            className={cx('btn w-12 h-12 rounded-[14px] bg-sunk border border-rule flex items-center justify-center shrink-0', starred ? 'text-gold' : 'text-muted')}
          >
            <Star size={20} fill={starred ? 'currentColor' : 'none'} />
          </button>
          <Button kind="primary" size="lg" className="flex-1" onClick={() => (onLog(entry), back())}>
            Log {portion}
          </Button>
        </div>
      }
    >
      {food.unit && <Segmented value={mode} onChange={(m) => (m === 'g' && setG(Math.round(n * food.unit!.g)), setMode(m))} options={[{ value: 'unit', label: `${food.unit.many.replace(/\s*\(.*\)$/, '').replace(/^./, (c) => c.toUpperCase())}` }, { value: 'g', label: 'Grams' }]} className="mb-2" />}
      <div className="flex items-center justify-between gap-4 py-4">
        <button aria-label="Less" onClick={() => step(-1)} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center">
          <Minus size={22} strokeWidth={2.4} />
        </button>
        <div className="text-center min-w-0" aria-live="polite">
          <div className="display text-[30px] leading-tight text-ink num">{portion}</div>
          {mode === 'unit' && food.unit && <div className="text-[13px] text-muted mt-1 num">{Math.round(grams)} g</div>}
        </div>
        <button aria-label="More" onClick={() => step(1)} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center">
          <Plus size={22} strokeWidth={2.4} />
        </button>
      </div>
      <div className="rounded-[16px] bg-sunk p-4 grid grid-cols-4 gap-2 text-center num">
        {[
          ['kcal', v.kcal],
          ['protein', `${v.protein} g`],
          ['carbs', `${v.carbs} g`],
          ['fat', `${v.fat} g`],
        ].map(([l, x]) => (
          <div key={l as string}>
            <div className={cx('display text-ink', l === 'kcal' ? 'text-[20px]' : 'text-[17px]')}>{typeof x === 'number' ? en(x) : x}</div>
            <div className="text-[11.5px] text-muted mt-0.5">{l}</div>
          </div>
        ))}
      </div>
      <p className="text-[12px] text-dim mt-3">Reference values per 100 g (USDA FoodData Central; Indian staples from IFCT-style values). Cooked weights for cooked foods.</p>
    </Sheet>
  );
}
