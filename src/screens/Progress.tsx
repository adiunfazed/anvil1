import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { CATALOGUE_BY_ID } from '../lib/catalogue';
import { streakInfo } from '../lib/streak';
import { bestSessionVolume, dayKey, finishedWorkouts, mostSetsInAWeek, sessionsInWeek, setsBySection, tonnageBetween, weekStart, weekStreak } from '../lib/history';
import { buildRecords, headline } from '../lib/records';
import type { Section } from '../lib/types';
import { fmtVolume, other } from '../lib/units';
import { useStore } from '../store/store';
import { Button, Card, cx, Empty, H2, Lift, Segmented } from '../ui/kit';
import { TargetBars } from '../ui/Chart';
import { setUI, useUI } from '../ui/uiState';
import { BodyPanel } from './Body';
import { PageTitle } from './Workouts';

const MUSCLE_ROWS: { label: string; sections: Section[] }[] = [
  { label: 'Chest', sections: ['Chest'] },
  { label: 'Back', sections: ['Back', 'Lats'] },
  { label: 'Shoulders', sections: ['Shoulders'] },
  { label: 'Biceps', sections: ['Biceps'] },
  { label: 'Triceps', sections: ['Triceps'] },
  { label: 'Legs', sections: ['Legs'] },
  { label: 'Glutes', sections: ['Glutes'] },
  { label: 'Calves', sections: ['Calves'] },
  { label: 'Core', sections: ['Core'] },
];

export function ProgressTab() {
  const seg = useUI((u) => u.progressSeg);
  return (
    <div className="px-4">
      <PageTitle>Progress</PageTitle>
      <Segmented value={seg} onChange={(v) => setUI({ progressSeg: v })} options={[{ value: 'overview', label: 'Overview' }, { value: 'lifts', label: 'Lifts' }, { value: 'body', label: 'Body' }]} />
      <div className="mt-5">
        {seg === 'overview' && <Overview />}
        {seg === 'lifts' && <Lifts />}
        {seg === 'body' && <BodyPanel />}
      </div>
    </div>
  );
}

const isTimeDim = (d: string) => d === 'hold' || d === 'loadedHold';

function Overview() {
  const ws = useStore((s) => s.workouts);
  const st = useStore((s) => s.settings);
  const unit = st.unit;
  const o = other(unit);
  const done = finishedWorkouts(ws);
  const now = Date.now();
  const book = useMemo(() => buildRecords(ws), [ws]);
  if (!done.length)
    return (
      <Empty title="Nothing here yet" action={<Button kind="primary" size="lg" onClick={() => setUI({ tab: 'train' })}>Go train</Button>}>
        Finish your first session and your numbers start here.
      </Empty>
    );

  const d = new Date();
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const yearStart = new Date(d.getFullYear(), 0, 1).getTime();
  const wk = weekStart(now);
  const weekKg = tonnageBetween(ws, wk, wk + 8 * 864e5);
  const monthKg = tonnageBetween(ws, monthStart, now + 864e5);
  const yearKg = tonnageBetween(ws, yearStart, now + 864e5);
  const bySec = setsBySection(sessionsInWeek(ws, now));
  const rows = MUSCLE_ROWS.map((r) => ({ label: r.label, value: r.sections.reduce((a, s) => a + (bySec.get(s) ?? 0), 0) }));

  const days = new Map<string, number>();
  for (const w of done) days.set(dayKey(w.startedAt), (days.get(dayKey(w.startedAt)) ?? 0) + 1);
  const firstWeek = weekStart(now - 15 * 7 * 864e5);
  const cols = Array.from({ length: 16 }, (_, c) => Array.from({ length: 7 }, (_, r) => new Date(firstWeek + (c * 7 + r) * 864e5 + 3 * 3600e3)));

  const streak = weekStreak(ws, st.weeklyTarget, now);
  const daily = streakInfo(ws, st.schedule, now);
  const bsv = bestSessionVolume(ws);
  const msw = mostSetsInAWeek(ws);
  const board = [...book.best.keys()]
    .map((id) => ({ id, e: headline(book.best, id)! }))
    .filter((x) => x.e)
    .sort((a, b) => b.e.at - a.e.at);

  return (
    <div className="flex flex-col gap-8">
      <Card className="p-4">
        <div className="text-[14px] font-semibold text-muted">Lifted this week</div>
        <div className="display text-[36px] text-ink num mt-2">
          {fmtVolume(weekKg, unit)}
          <span className="text-[24px] text-muted ml-1">{unit}</span>
        </div>
        <div className="text-[13px] text-dim num mt-1">
          {fmtVolume(weekKg, o)} {o}
        </div>
        <div className="mt-5 pt-4 border-t border-rule grid grid-cols-2 gap-3">
          <div>
            <div className="display text-[17px] text-ink num">
              {fmtVolume(monthKg, unit)}
              <span className="text-[13px] text-muted ml-0.5">{unit}</span>
            </div>
            <div className="text-[13px] text-muted mt-1">This month</div>
          </div>
          <div>
            <div className="display text-[17px] text-ink num">
              {fmtVolume(yearKg, unit)}
              <span className="text-[13px] text-muted ml-0.5">{unit}</span>
            </div>
            <div className="text-[13px] text-muted mt-1">{d.getFullYear()}</div>
          </div>
        </div>
      </Card>

      <section>
        <H2 right={<span className="text-[14px] font-semibold text-muted">Target {st.setsPerMuscleTarget}</span>}>Sets per muscle</H2>
        <Card className="p-4">
          <TargetBars rows={rows} target={st.setsPerMuscleTarget} />
          <p className="text-[13px] text-dim mt-4">Working sets since Monday.</p>
        </Card>
      </section>

      <section>
        <H2>Consistency</H2>
        <Card className="p-4">
          <div className="flex gap-8 mb-5">
            <div>
              <div className="display text-[22px] text-ink num">{streak}</div>
              <div className="text-[13px] text-muted mt-1">{streak === 1 ? 'week' : 'weeks'} on target</div>
            </div>
            <div>
              <div className="display text-[22px] text-ink num">{done.length}</div>
              <div className="text-[13px] text-muted mt-1">sessions</div>
            </div>
          </div>
          <div className="flex gap-[3px]" role="img" aria-label="Sessions over the last 16 weeks">
            {cols.map((col, c) => (
              <div key={c} className="flex flex-col gap-[3px] flex-1">
                {col.map((day, r) => {
                  const n = days.get(dayKey(day)) ?? 0;
                  const future = day.getTime() > now;
                  return <div key={r} className={cx('aspect-square rounded-[4px]', future ? 'bg-transparent' : n ? 'bg-accent' : 'bg-sunk')} />;
                })}
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[12px] text-dim mt-2">
            <span>16 weeks ago</span>
            <span>This week</span>
          </div>
        </Card>
      </section>

      <section>
        <H2>Records</H2>
        <Card className="p-2">
          {board.slice(0, 30).map(({ id, e }) => (
            <button key={id} className="btn w-full px-3 py-3 flex items-center gap-3 text-left rounded-[14px] active:bg-sunk" onClick={() => setUI({ exerciseId: id })}>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-ink truncate">{e.name}</span>
                <span className="block text-[13px] text-dim">{new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </span>
              <Lift kg={e.weight} reps={e.reps} unit={unit} mode={isTimeDim(e.dim) ? 'time' : 'reps'} className="display text-[15px] text-gold" />
              <ChevronRight size={18} className="text-dim" />
            </button>
          ))}
        </Card>
      </section>

      <section>
        <H2>Bests</H2>
        <Card className="p-2">
          <Row label="Most lifted in a session" value={bsv ? `${fmtVolume(bsv.kg, unit)} ${unit}` : '—'} sub={bsv ? `${bsv.workout.name}, ${new Date(bsv.workout.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : undefined} />
          <Row label="Most sets in a week" value={msw ? String(msw.sets) : '—'} sub={msw ? `Week of ${new Date(msw.week).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : undefined} />
          <Row label="Best day streak" value={`${daily.best} ${daily.best === 1 ? 'day' : 'days'}`} sub={`Now: ${daily.current}`} />
        </Card>
      </section>
    </div>
  );
}

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="px-3 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[15px] font-semibold text-ink">{label}</div>
        {sub && <div className="text-[13px] text-dim truncate">{sub}</div>}
      </div>
      <div className="display text-[16px] text-ink num text-right shrink-0">{value}</div>
    </div>
  );
}

function Lifts() {
  const ws = useStore((s) => s.workouts);
  const unit = useStore((s) => s.settings.unit);
  const book = useMemo(() => buildRecords(ws), [ws]);
  const list = useMemo(() => {
    const m = new Map<string, { id: string; name: string; last: number; n: number }>();
    for (const w of finishedWorkouts(ws))
      for (const it of w.items) {
        const cur = m.get(it.exerciseId);
        if (cur) cur.n++;
        else m.set(it.exerciseId, { id: it.exerciseId, name: CATALOGUE_BY_ID.get(it.exerciseId)?.name ?? it.name, last: w.startedAt, n: 1 });
      }
    return [...m.values()].sort((a, b) => b.last - a.last);
  }, [ws]);
  if (!list.length) return <Empty title="No lifts yet">Every exercise you log gets its own chart and records.</Empty>;
  return (
    <Card className="p-2">
      {list.map((x) => {
        const e = headline(book.best, x.id);
        return (
          <button key={x.id} className="btn w-full px-3 py-3 flex items-center gap-3 text-left rounded-[14px] active:bg-sunk" onClick={() => setUI({ exerciseId: x.id })}>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-ink truncate">{x.name}</span>
              <span className="block text-[13px] text-dim num">
                {x.n} {x.n === 1 ? 'session' : 'sessions'}, last on {new Date(x.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </span>
            </span>
            {e && <Lift kg={e.weight} reps={e.reps} unit={unit} mode={isTimeDim(e.dim) ? 'time' : 'reps'} className="display text-[15px] text-ink" />}
            <ChevronRight size={18} className="text-dim" />
          </button>
        );
      })}
    </Card>
  );
}
