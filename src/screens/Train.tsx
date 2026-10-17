import { useState } from 'react';
import { Check, Play, Plus, Repeat2 } from 'lucide-react';
import { sessionsInWeek, workoutSets, workoutVolume, weekStreak } from '../lib/history';
import { DAY_SHORT, mondayIndex, templateSummary, today } from '../lib/programs';
import { startWorkout } from '../lib/session';
import type { Template } from '../lib/types';
import { fmtDuration, fmtVolume } from '../lib/units';
import { alive, getState, lookupExercise, setActive, useStore } from '../store/store';
import { useNow } from '../store/rest';
import { Button, Card, cx, H2, Sheet } from '../ui/kit';
import { SquareRing } from '../ui/marks';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI } from '../ui/uiState';

export function beginWorkout(t: Template | null, name?: string) {
  const st = getState();
  if (st.active) {
    setUI({ runner: true });
    return;
  }
  const w = startWorkout(t, st.workouts, lookupExercise, name);
  setActive(w);
  play('swell');
  // ask once, from a tap, so the rest timer can alert when the screen is off
  try {
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
  } catch {}
  setUI({ runner: true });
}

export function TrainTab() {
  const s = useStore((x) => x);
  const templates = alive(s.templates);
  const now = new Date();
  const td = today(s.settings.schedule, templates, s.workouts, now);
  const [swap, setSwap] = useState(false);
  const todayT = td.kind === 'train' ? templates.find((t) => t.id === td.templateId) ?? null : null;
  const nextT = td.kind === 'rest' && td.next ? templates.find((t) => t.id === td.next!.templateId) ?? null : null;

  return (
    <div className="px-4">
      <header className="pt-5 pb-5 flex items-center justify-between">
        <div>
          <div className="text-[14px] font-medium text-muted">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <div className="display text-[20px] text-ink mt-1">{s.profile.name ? `Hey ${s.profile.name}` : 'Hey'}</div>
        </div>
        <button onClick={() => (play('select'), setUI({ tab: 'you' }))} aria-label="Your profile" className="btn w-10 h-10 rounded-full bg-sunk display text-[16px] text-ink flex items-center justify-center">
          {(s.profile.name || 'A').slice(0, 1).toUpperCase()}
        </button>
      </header>

      {s.active ? (
        <ActiveHero />
      ) : td.kind === 'train' && todayT ? (
        <TodayHero t={todayT} doneToday={td.doneToday} onSwap={() => setSwap(true)} />
      ) : td.kind === 'rest' ? (
        <Card className="p-4">
          <span className="text-[14px] font-semibold text-muted">Today</span>
          <div className="display text-[26px] text-ink mt-1.5">Rest day</div>
          <p className="text-[15px] text-muted mt-2">{nextT ? `Next up is ${nextT.name}, ${td.next!.dayLabel === 'Tomorrow' ? 'tomorrow' : 'on ' + td.next!.dayLabel}.` : 'Recovery is when you actually get stronger.'}</p>
          <Button size="lg" className="w-full mt-5" onClick={() => setSwap(true)}>
            Train anyway
          </Button>
        </Card>
      ) : (
        <Card className="p-4">
          <div className="display text-[24px] text-ink">{templates.length ? 'Pick a workout' : 'Start here'}</div>
          <p className="text-[15px] text-muted mt-2">{templates.length ? 'Nothing is scheduled for today.' : 'Choose a ready-made program or log a session as you go.'}</p>
          <div className="mt-5 flex flex-col gap-2.5">
            {templates.length > 0 ? (
              <Button kind="primary" size="lg" onClick={() => setSwap(true)}>
                Choose workout
              </Button>
            ) : (
              <Button kind="primary" size="lg" onClick={() => setUI({ programSheet: true })}>
                Choose a program
              </Button>
            )}
            <Button size="lg" onClick={() => beginWorkout(null, 'Workout')}>
              <Plus size={20} strokeWidth={2.5} /> Empty session
            </Button>
          </div>
        </Card>
      )}

      <ThisWeek />
      <SwapSheet open={swap} onOpenChange={setSwap} templates={templates} currentId={todayT?.id ?? null} />
    </div>
  );
}

function Stat({ n, label }: { n: string | number; label: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="display text-[16px] text-ink num">{n}</span>
      <span className="text-[14px] text-muted">{label}</span>
    </span>
  );
}

function TodayHero({ t, doneToday, onSwap }: { t: Template; doneToday: boolean; onSwap: () => void }) {
  const sum = templateSummary(t, lookupExercise);
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[14px] font-semibold text-accent-ink">Today</span>
        {doneToday && (
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent-ink">
            <Check size={15} strokeWidth={3} /> Done
          </span>
        )}
      </div>
      <h1 className="display text-[26px] text-ink mt-1.5 break-words">{t.name}</h1>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
        <Stat n={t.items.length} label={t.items.length === 1 ? 'exercise' : 'exercises'} />
        <Stat n={sum.sets} label="sets" />
        <Stat n={sum.minutes} label="min" />
      </div>
      <ul className="mt-5 border-t border-rule">
        {t.items.slice(0, 6).map((it) => (
          <li key={it.uid} className="flex items-center justify-between gap-3 py-3 border-b border-rule">
            <span className="text-[15px] font-medium text-ink truncate">{lookupExercise(it.exerciseId)?.name ?? it.exerciseId}</span>
            <span className="text-[15px] font-semibold text-muted num shrink-0">
              {it.sets.length} × {it.sets[0]?.reps ?? '—'}
            </span>
          </li>
        ))}
        {t.items.length > 6 && <li className="py-3 text-[14px] text-dim border-b border-rule">and {t.items.length - 6} more</li>}
      </ul>
      <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => beginWorkout(t)}>
        <Play size={18} fill="currentColor" /> {doneToday ? 'Train it again' : 'Start workout'}
      </Button>
      <Button kind="ghost" className="w-full mt-1" onClick={onSwap}>
        <Repeat2 size={17} /> Swap for another day
      </Button>
    </Card>
  );
}

function ActiveHero() {
  const a = useStore((s) => s.active)!;
  const now = useNow(true, 1000);
  const done = a.items.reduce((n, i) => n + i.sets.filter((x) => x.done).length, 0);
  const total = a.items.reduce((n, i) => n + i.sets.length, 0);
  return (
    <Card className="p-4">
      <span className="text-[14px] font-semibold text-accent-ink">In progress</span>
      <h1 className="display text-[26px] text-ink mt-1.5">{a.name}</h1>
      <div className="mt-3 flex gap-4">
        <Stat n={`${done}/${total}`} label="sets" />
        <Stat n={fmtDuration(now - a.startedAt)} label="elapsed" />
      </div>
      <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => setUI({ runner: true })}>
        <Play size={18} fill="currentColor" /> Resume
      </Button>
    </Card>
  );
}

function ThisWeek() {
  const s = useStore((x) => x);
  const unit = s.settings.unit;
  const now = new Date();
  const week = sessionsInWeek(s.workouts, now.getTime());
  const sets = week.reduce((a, w) => a + workoutSets(w), 0);
  const vol = week.reduce((a, w) => a + workoutVolume(w), 0);
  const streak = weekStreak(s.workouts, s.settings.weeklyTarget, now.getTime());
  const trained = new Set(week.map((w) => mondayIndex(new Date(w.startedAt))));
  const todayIdx = mondayIndex(now);
  const target = s.settings.weeklyTarget;
  return (
    <section className="mt-8">
      <H2 right={streak > 1 ? <span className="text-[14px] font-semibold text-accent-ink num">{streak} weeks in a row</span> : undefined}>This week</H2>
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <SquareRing frac={week.length / target} size={96} stroke={9} radius={24}>
            <span className="display text-[22px] text-ink num">{week.length}</span>
            <span className="text-[12px] font-semibold text-muted -mt-0.5">of {target}</span>
          </SquareRing>
          <div className="flex-1 grid grid-cols-2 gap-3">
            <div>
              <div className="display text-[20px] text-ink num">{sets}</div>
              <div className="text-[13px] text-muted mt-1">sets</div>
            </div>
            <div>
              <div className="display text-[20px] text-ink num">
                {fmtVolume(vol, unit)}
                <span className="text-[15px] text-muted ml-0.5">{unit}</span>
              </div>
              <div className="text-[13px] text-muted mt-1">lifted</div>
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-7 gap-1.5">
          {DAY_SHORT.map((d, i) => {
            const planned = s.settings.schedule.kind === 'weekly' && !!s.settings.schedule.week[i];
            const on = trained.has(i);
            return (
              <div key={d} className="flex flex-col items-center gap-1.5">
                <span className={cx('w-full aspect-square max-w-[40px] rounded-[10px] flex items-center justify-center', on ? 'bg-accent text-on-accent' : planned ? 'bg-sunk' : 'border-2 border-dashed border-rule')}>
                  {on && <Check size={16} strokeWidth={3.2} />}
                </span>
                <span className={cx('text-[12px]', i === todayIdx ? 'text-ink font-bold' : 'text-dim font-medium')}>{d.slice(0, 1)}</span>
              </div>
            );
          })}
        </div>
      </Card>
    </section>
  );
}

function SwapSheet({ open, onOpenChange, templates, currentId }: { open: boolean; onOpenChange: (v: boolean) => void; templates: Template[]; currentId: string | null }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Choose workout">
      <div className="flex flex-col gap-2">
        {templates.map((t) => {
          const sum = templateSummary(t, lookupExercise);
          return (
            <button
              key={t.id}
              onClick={() => {
                back();
                beginWorkout(t);
              }}
              className={cx('btn w-full flex items-center gap-4 p-4 rounded-[14px] text-left', t.id === currentId ? 'bg-accent/12' : 'bg-sunk')}
            >
              <span className="flex-1 min-w-0">
                <span className="display block text-[17px] text-ink truncate">{t.name}</span>
                <span className="block text-[14px] text-muted mt-1">
                  {t.items.length} exercises, {sum.sets} sets
                </span>
              </span>
              <span className="w-10 h-10 rounded-full btn-primary flex items-center justify-center shrink-0">
                <Play size={17} fill="currentColor" />
              </span>
            </button>
          );
        })}
        <Button
          size="lg"
          className="mt-2"
          onClick={() => {
            back();
            beginWorkout(null, 'Workout');
          }}
        >
          <Plus size={20} strokeWidth={2.5} /> Empty session
        </Button>
      </div>
    </Sheet>
  );
}
