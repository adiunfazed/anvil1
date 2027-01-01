import { PremiumBadge, PremiumNotice, requirePremium } from '../ui/Premium';
import { usePlan } from '../store/account';
import { useMemo, useState, type ReactNode } from 'react';
import { heatLevel, MAP_GROUPS, setsPerGroup, trainNext } from '../lib/muscleMap';
import { BodyMap } from '../ui/BodyMap';
import { useCountUp } from '../ui/countUp';
import { Accessibility, CalendarDays, Check, ChevronRight, Flower2, Footprints, Moon, Play, Plus, Repeat2, Route, ScanLine, Target } from 'lucide-react';
import { sessionsInWeek, workoutSets, workoutVolume, weekStreak } from '../lib/history';
import { DAY_SHORT, mondayIndex, templateSummary, today } from '../lib/programs';
import { startWorkout } from '../lib/session';
import { qualifies } from '../lib/streak';
import { useStretches } from '../store/recovery';
import { todayKey } from '../ui/useToday';
import type { Template, Workout } from '../lib/types';
import { fmtDuration, fmtVolume } from '../lib/units';
import { alive, getState, lookupExercise, setActive, useStore } from '../store/store';
import { useNow } from '../store/rest';
import { Button, Card, Confirm, cx, H2, Sheet } from '../ui/kit';
import { RankButton, RankSheet, StreakChip, StreakSheet, useShieldNotice } from './Standing';
import { StepsChip } from './Steps';
import { isNative } from '../store/native';
import { cancelWorkout } from './Runner';
import { CoolDownNudge } from './CoolDown';
import { QuestCard } from './Quests';
import { useStage } from '../store/sessionFlow';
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
  useShieldNotice();
  const todayT = td.kind === 'train' ? templates.find((t) => t.id === td.templateId) ?? null : null;
  const nextT = td.kind === 'rest' && td.next ? templates.find((t) => t.id === td.next!.templateId) ?? null : null;

  return (
    <div className="px-4">
      <header className="pt-5 pb-5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* the date with steps and streak beside it, so the greeting below always shows in full */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[14px] font-medium text-muted whitespace-nowrap">{now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <StepsChip />
            <StreakChip />
          </div>
          <div className="display text-[28px] text-ink mt-1.5 leading-tight break-words">{s.profile.name ? `Hey ${s.profile.name}` : 'Hey'}</div>
        </div>
        <div className="flex items-start gap-2.5 shrink-0">
          <RankButton />
        </div>
      </header>

      {!s.active && <PremiumNotice className="mb-3" />}
      <div data-tour="today">
        {s.active ? (
          <ActiveHero />
        ) : td.kind === 'train' && todayT ? (
          <TodayHero t={todayT} doneToday={td.doneToday} onSwap={() => setSwap(true)} />
        ) : td.kind === 'rest' ? (
          <Card className="p-4">
            <span className="text-[14px] font-semibold text-muted">Today</span>
            <div className="display text-[26px] text-ink mt-1.5">Rest day</div>
            <p className="text-[15px] text-muted mt-2">{nextT ? `Next up is ${nextT.name}, ${td.next!.dayLabel === 'Tomorrow' ? 'tomorrow' : 'on ' + td.next!.dayLabel}.` : 'Recovery is when you actually get stronger.'}</p>
            <RestPlan />
            <Button kind="ghost" className="w-full mt-3" onClick={() => setSwap(true)}>
              Train anyway
            </Button>
            <p className="text-[12px] text-dim mt-1 text-center">Your streak is safe today.</p>
          </Card>
        ) : (
          <Card className="p-4">
            <div className="display text-[24px] text-ink">{templates.length ? 'What are you training?' : 'Let’s set you up'}</div>
            <p className="text-[15px] text-muted mt-2 leading-snug">{templates.length ? 'Nothing is planned for today. Pick a workout, or just start and add exercises as you go.' : 'Make your workouts once, then start them with one tap. Or just start and add exercises as you go.'}</p>
            <div className="mt-5 flex flex-col gap-2.5">
              {templates.length > 0 ? (
                <Button kind="primary" size="lg" onClick={() => setSwap(true)}>
                  <Play size={17} fill="currentColor" /> Choose a workout
                </Button>
              ) : (
                <Button kind="primary" size="lg" onClick={() => setUI({ splitWizard: true })}>
                  <CalendarDays size={18} /> Plan my week
                </Button>
              )}
              <Button size="lg" onClick={() => beginWorkout(null, 'Workout')}>
                <Plus size={20} strokeWidth={2.5} /> Start empty workout
              </Button>
            </div>
          </Card>
        )}
      </div>

      <QuestCard />
      <CoolDownNudge />
      <ToolsCard />
      <ThisWeek />
      <StreakSheet />
      <RankSheet />
      <SwapSheet open={swap} onOpenChange={setSwap} templates={templates} currentId={todayT?.id ?? null} />
    </div>
  );
}

/** A rest day still has a plan: a short mobility routine for what you trained lately, and a walk. */
function RestPlan() {
  const ws = useStore((s) => s.workouts);
  const stretched = useStretches().some((e) => e.date === todayKey());
  // the latest real session in the last 3 days decides what the mobility loosens
  const last = useMemo(() => {
    const cutoff = Date.now() - 3 * 864e5;
    return ws.filter((w) => qualifies(w) && w.startedAt >= cutoff).sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
  }, [ws]);
  return (
    <div className="mt-4 rounded-[14px] bg-sunk divide-y divide-rule">
      <Row
        done={stretched}
        onClick={() => (play('select'), setUI({ cooldown: { workoutId: null, basedOn: last?.id } }))}
      >
        <span className={cx('w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0', stretched ? 'bg-accent text-on-accent' : 'bg-accent/12 text-accent-ink')}>
          {stretched ? <Check size={18} strokeWidth={3} /> : <Accessibility size={20} />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold text-ink">{stretched ? 'Mobility done' : 'Mobility, about 10 min'}</span>
          <span className="block text-[13px] text-muted mt-0.5 leading-snug">{stretched ? 'Nice. Recovery XP is in for today.' : last ? `Loosens up what you trained in ${last.name}` : 'A head-to-toe stretch to stay loose'}</span>
        </span>
        {!stretched && <ChevronRight size={18} className="text-dim shrink-0" />}
      </Row>
      <div className="flex items-center gap-3 p-3.5">
        <span className="w-10 h-10 rounded-[12px] bg-surface text-ink flex items-center justify-center shrink-0">
          <Footprints size={19} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold text-ink">Easy walk, 20–30 min</span>
          <span className="block text-[13px] text-muted mt-0.5 leading-snug">Keeps blood moving to tired muscles, so they recover faster</span>
        </span>
      </div>
    </div>
  );
}

/** A tappable row, or plain text once it's done. */
function Row({ done, onClick, children }: { done: boolean; onClick: () => void; children: ReactNode }) {
  const cls = 'w-full flex items-center gap-3 p-3.5 text-left';
  return done ? <div className={cls}>{children}</div> : <button onClick={onClick} className={cls}>{children}</button>;
}

function Stat({ n, label }: { n: string | number; label: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="strong text-[16px] text-ink num">{n}</span>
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
  const stage = useStage(a);
  const now = useNow(true, 1000);
  const done = a.items.reduce((n, i) => n + i.sets.filter((x) => x.done).length, 0);
  const total = a.items.reduce((n, i) => n + i.sets.length, 0);
  const [cancel, setCancel] = useState(false);
  return (
    <Card className="p-4">
      <span className="text-[14px] font-semibold text-accent-ink">{stage === 'warmup' ? 'In progress · warm-up first' : stage === 'cooldown' ? 'In progress · cool-down to finish' : stage === 'cardio' ? 'In progress · cardio' : stage === 'after' ? 'In progress · lifting done' : 'In progress'}</span>
      <h1 className="display text-[26px] text-ink mt-1.5">{a.name}</h1>
      <div className="mt-3 flex gap-4">
        <Stat n={`${done}/${total}`} label="sets" />
        <Stat n={fmtDuration(now - a.startedAt)} label="elapsed" />
      </div>
      <Button kind="primary" size="lg" className="w-full mt-5" onClick={() => setUI({ runner: true })}>
        <Play size={18} fill="currentColor" /> Resume
      </Button>
      <Button kind="ghost" className="w-full mt-1 !text-danger" onClick={() => setCancel(true)}>
        Cancel workout
      </Button>
      <Confirm
        open={cancel}
        onOpenChange={setCancel}
        title="Cancel this workout?"
        body={done ? `${done} ticked set${done > 1 ? 's' : ''} will be thrown away and nothing is saved.` : 'Nothing is logged yet, so nothing is lost.'}
        confirm="Cancel workout"
        cancel="Keep it"
        danger
        onConfirm={cancelWorkout}
      />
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
  const nSets = Math.round(useCountUp(sets));
  const nVol = useCountUp(vol);
  const nWeek = Math.round(useCountUp(week.length, 600));
  const [map, setMap] = useState(false);
  return (
    <section className="mt-8">
      <H2 right={streak > 1 ? <span className="text-[14px] font-semibold text-accent-ink num">{streak} weeks in a row</span> : undefined}>This week</H2>
      <Card className="p-4">
        <button onClick={() => (play('select'), setMap(true))} aria-label="Muscles trained this week" className="w-full flex items-center gap-4 text-left">
          <SquareRing frac={week.length / target} size={96} stroke={9} radius={24}>
            <span className="strong text-[22px] text-ink num">{nWeek}</span>
            <span className="text-[12px] font-semibold text-muted -mt-0.5">of {target}</span>
          </SquareRing>
          <div className="flex-1 grid grid-cols-2 gap-3">
            <div>
              <div className="strong text-[20px] text-ink num">{nSets}</div>
              <div className="text-[13px] text-muted mt-1">sets</div>
            </div>
            <div>
              <div className="strong text-[20px] text-ink num">
                {fmtVolume(nVol, unit)}
                <span className="text-[15px] text-muted ml-0.5">{unit}</span>
              </div>
              <div className="text-[13px] text-muted mt-1">lifted</div>
            </div>
          </div>
          <ChevronRight size={18} className="text-dim shrink-0 -mr-1" />
        </button>
        <div className="mt-5 grid grid-cols-7 gap-1.5">
          {DAY_SHORT.map((d, i) => {
            const hasSplit = s.settings.schedule.week.some(Boolean);
            const tid = s.settings.schedule.week[i];
            const t = tid ? s.templates.find((x) => x.id === tid && !x.deleted) : null;
            const on = trained.has(i);
            return (
              <button key={d} onClick={() => (play('select'), setUI({ tab: 'workouts', workoutsSeg: 'plan' }))} className="flex flex-col items-center gap-1 min-w-0" aria-label={`${d}: ${t ? t.name : 'rest'}${on ? ', trained' : ''}`}>
                <span className={cx('text-[11px]', i === todayIdx ? 'text-accent-ink font-bold' : 'text-dim font-semibold')}>{d}</span>
                <span className={cx('w-full aspect-square max-w-[42px] rounded-[10px] flex items-center justify-center', on ? 'bg-heat text-on-heat' : t ? 'bg-sunk' : 'border border-dashed border-rule', i === todayIdx && !on && 'ring-2 ring-heat/70')}>
                  {on ? <Check size={16} strokeWidth={3.2} /> : !t && hasSplit && <Moon size={12} className="text-dim" />}
                </span>
                {hasSplit && <span className={cx('text-[10px] font-semibold w-full text-center truncate', t ? 'text-muted' : 'text-dim')}>{t ? short(t.name) : 'Rest'}</span>}
              </button>
            );
          })}
        </div>
      </Card>
      <MuscleSheet open={map} onOpenChange={setMap} week={week} />
    </section>
  );
}

/** Which muscle groups this week's sets went to, on a front and back figure. */
function MuscleSheet({ open, onOpenChange, week }: { open: boolean; onOpenChange: (v: boolean) => void; week: Workout[] }) {
  const target = useStore((s) => s.settings.setsPerMuscleTarget);
  const sets = useMemo(() => setsPerGroup(week), [week]);
  const next = trainNext(sets);
  const rows = MAP_GROUPS.filter((g) => (sets.get(g) ?? 0) > 0).sort((a, b) => (sets.get(b) ?? 0) - (sets.get(a) ?? 0));
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Muscles this week">
      <BodyMap sets={sets} target={target} />
      {rows.length === 0 ? (
        <p className="text-[15px] text-muted text-center mt-4">Log a workout and the muscles you train light up here.</p>
      ) : (
        <>
          {next && (
            <p className="text-[14px] text-muted mt-4 text-center">
              Least trained: <span className="font-semibold text-heat">{next}</span>, {sets.get(next) ?? 0} of {target} sets
            </p>
          )}
          <ul className="mt-4 divide-y divide-rule">
            {rows.map((g) => (
              <li key={g} className="flex items-center gap-3 py-2.5">
                <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: ['rgb(var(--rule))', 'rgb(var(--heat) / 0.35)', 'rgb(var(--heat) / 0.65)', 'rgb(var(--heat))'][heatLevel(sets.get(g) ?? 0, target)] }} />
                <span className="flex-1 text-[15px] text-ink">{g}</span>
                <span className="text-[14px] text-muted num">
                  {sets.get(g)} / {target} sets
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

/** Ways to train beyond the plan: camera counting, stretching, and the small muscles. */
function ToolsCard() {
  type Tile = [ReactNode, string, string, () => void];
  const tiles: Tile[] = [
    ...(isNative ? [[<Route size={20} />, 'Run', 'GPS, pace and route', () => setUI({ run: true })] as Tile] : []),
    [<Flower2 size={20} />, 'Yoga', 'Flows and templates', () => setUI({ yoga: true })],
    [<Accessibility size={20} />, 'Stretch', 'Guided cool-down', () => setUI({ cooldown: { workoutId: null } })],
    [<Target size={20} />, 'Detail work', 'Neck, grip and calves', () => setUI({ detailWork: true })],
  ];
  const premium = usePlan().premium;
  const tile = ([icon, title, sub, go]: Tile, wide: boolean, pro = false) => (
    <button key={title} onClick={() => (play('select'), go())} className={cx('btn text-left', wide && 'col-span-2')}>
      <Card className={cx('h-full p-4 flex gap-3', wide ? 'items-center' : 'flex-col')}>
        <span className="w-10 h-10 rounded-[12px] bg-heat/12 text-heat flex items-center justify-center shrink-0">{icon}</span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[16px] font-bold text-ink leading-tight">
            {title}
            {pro && <PremiumBadge />}
          </span>
          <span className="block text-[13px] text-muted mt-0.5 leading-snug">{sub}</span>
        </span>
      </Card>
    </button>
  );
  return (
    // glass tiles; Hands-free, the camera rep counter, gets the full row
    <div data-tour="tools" className="mt-3 grid grid-cols-2 gap-2.5">
      {tiles.map((t, k) => tile(t, k === tiles.length - 1 && tiles.length % 2 === 1))}
      {tile([<ScanLine size={20} />, 'Hands-free', 'Push-ups, squats, pull-ups and more, counted by your camera', () => requirePremium('Hands-free counting, where your camera counts the reps, is part of Premium.') && setUI({ handsFree: true })], true, !premium)}
    </div>
  );
}

function short(n: string): string {
  const w = n.trim().split(/\s+/);
  return w[0].length <= 7 ? w[0] : w[0].slice(0, 6) + '.';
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
                <span className="strong block text-[17px] text-ink truncate">{t.name}</span>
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
          <Plus size={20} strokeWidth={2.5} /> Start empty workout
        </Button>
      </div>
    </Sheet>
  );
}
