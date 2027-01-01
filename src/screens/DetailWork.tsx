/** Detail work: the small muscles most programs skip (neck, forearms, calves…), as quick finishers. */
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Play, Plus, ShieldAlert } from 'lucide-react';
import { DETAIL_GROUPS, fitGroup, lastTrained, sinceLabel, type DetailGroup } from '../lib/detailWork';
import { itemFromExercise, startWorkout } from '../lib/session';
import { getState, lookupExercise, setActive, useStore } from '../store/store';
import { flowFor, setStage } from '../store/sessionFlow';
import { Figure } from '../ui/Figure';
import { Button, Card, cx, Sheet, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';

/** Start the group as its own short session, or add it to the session in progress. Close any sheets first. */
export function runFinisher(g: DetailGroup) {
  const st = getState();
  const have = new Set(st.active?.items.map((i) => i.exerciseId) ?? []);
  const items = g.exercises
    .filter((e) => !have.has(e.id))
    .map((e) => {
      const ex = lookupExercise(e.id);
      return ex ? itemFromExercise(ex, st.workouts, Array.from({ length: e.sets }, () => ({ weight: null, reps: e.reps }))) : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  if (st.active) {
    if (items.length) setActive({ ...st.active, items: [...st.active.items, ...items] });
    // new exercises to do: a session waiting on its cool-down goes back to sets
    if (items.length && ['after', 'cardio', 'cooldown'].includes(flowFor(st.active))) setStage(st.active.id, 'sets');
    toast(items.length ? `Added ${items.length} exercise${items.length === 1 ? '' : 's'} to your workout` : 'Already in your workout');
  } else {
    const w = startWorkout(null, st.workouts, lookupExercise, `${g.name} finisher`);
    // a finisher is a few accessory exercises, not a full workout: straight to the sets, no cool-down
    setStage(w.id, 'sets', true);
    setActive({ ...w, items });
    play('swell');
  }
  setUI({ runner: true });
}

export function DetailWork() {
  const open = useUI((u) => u.detailWork);
  const ws = useStore((s) => s.workouts);
  const gear = useStore((s) => s.settings.gear);
  const [group, setGroup] = useState<DetailGroup | null>(null);
  // your equipment decides the exercises; a group with nothing you can do is left out
  const groups = useMemo(() => DETAIL_GROUPS.map((g) => fitGroup(g, gear)).filter((g) => g.exercises.length), [gear]);
  return (
    <>
      <Sheet open={open} onOpenChange={(v) => (setUI({ detailWork: v }), !v && setGroup(null))} title="Detail work" tall>
        <p className="text-[15px] text-muted leading-snug">The small muscles most programs skip, and they change how a physique looks. Add one as a 10-minute finisher, 2–3 times a week.</p>
        <Card className="mt-4 divide-y divide-rule overflow-hidden">
          {groups.map((g) => {
            const since = sinceLabel(lastTrained(g, ws, gear));
            return (
              <button key={g.key} onClick={() => (play('select'), setGroup(g))} className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-sunk">
                <span className="flex-1 min-w-0">
                  <span className="block text-[16px] font-bold text-ink">{g.name}</span>
                  <span className="block text-[13px] text-muted truncate mt-0.5">
                    {g.exercises.length} exercises · {since}
                  </span>
                </span>
                <ChevronRight size={18} className="text-dim shrink-0" />
              </button>
            );
          })}
        </Card>
        <p className="text-[12px] text-dim mt-3 px-1">Find these in the exercise list too (Neck, Forearms, Calves, Shoulders, Core), to add them to your own workouts.</p>
      </Sheet>
      <GroupSheet g={open ? group : null} onClose={() => setGroup(null)} />
    </>
  );
}

/** "Do this. Then that." → ["Do this.", "Then that."] */
const steps = (how: string) => how.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);

function GroupSheet({ g, onClose }: { g: DetailGroup | null; onClose: () => void }) {
  const active = useStore((s) => !!s.active);
  const ws = useStore((s) => s.workouts);
  const gear = useStore((s) => s.settings.gear);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setOpen(null), [g?.key]);
  return (
    <Sheet
      open={!!g}
      onOpenChange={(v) => !v && onClose()}
      title={g?.name}
      tall
      footer={
        g && (
          <Button
            kind="primary"
            size="lg"
            className="w-full"
            onClick={() => {
              // close this sheet and the list through the back stack first, then open the workout
              back();
              back();
              runFinisher(g);
            }}
          >
            {active ? <Plus size={19} strokeWidth={2.6} /> : <Play size={17} fill="currentColor" />} {active ? 'Add to current workout' : 'Start as a finisher'}
          </Button>
        )
      }
    >
      {g && (
        <>
          <p className="text-[15px] text-ink leading-snug">{g.why}</p>
          <p className="text-[13px] text-muted mt-2">
            2–3 times a week, at the end of a workout · {sinceLabel(lastTrained(g, ws, gear))}
          </p>
          {g.safety && (
            <Card tone="sunk" className="mt-4 p-3.5 flex gap-2.5">
              <ShieldAlert size={18} className="text-accent-ink shrink-0 mt-0.5" />
              <p className="text-[13px] text-ink leading-snug">{g.safety}</p>
            </Card>
          )}
          <div className="mt-4 divide-y divide-rule">
            {g.exercises.map((e) => {
              const ex = lookupExercise(e.id);
              if (!ex) return null;
              const isOpen = open === e.id;
              return (
                <div key={e.id}>
                  <button onClick={() => (play('select'), setOpen(isOpen ? null : e.id))} aria-expanded={isOpen} className="w-full flex items-center gap-3 py-3 text-left">
                    <span className="w-14 h-12 shrink-0 rounded-[10px] bg-sunk flex items-center justify-center overflow-hidden">
                      <Figure id={e.id} size={56} decorative />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="text-[15px] font-bold text-ink min-w-0">{ex.name}</span>
                        <span className="text-[14px] font-semibold text-ink num shrink-0">
                          {e.sets} × {e.label}
                        </span>
                      </span>
                      {e.note && <span className="block text-[12px] font-semibold text-accent-ink mt-0.5">{e.note}</span>}
                      {!isOpen && ex.cue && <span className="block text-[13px] text-muted mt-0.5 leading-snug">{ex.cue}</span>}
                    </span>
                    <ChevronDown size={18} className={cx('text-dim shrink-0 transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="pb-4 fade-in">
                      <div className="rounded-[16px] bg-sunk flex justify-center pt-2 px-2">
                        <Figure id={e.id} size={232} animate />
                      </div>
                      <ol className="mt-3 flex flex-col gap-1.5">
                        {steps(ex.how ?? ex.cue ?? '').map((c, i) => (
                          <li key={i} className="flex gap-2.5 text-[14px] text-ink leading-snug">
                            <span className="w-5 h-5 rounded-full bg-sunk text-[11px] font-bold text-muted flex items-center justify-center shrink-0 num mt-px">{i + 1}</span>
                            <span>{c}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[12px] text-dim mt-2">Tap an exercise for its diagram and how to do it. Weights start from what you used last time.</p>
        </>
      )}
    </Sheet>
  );
}
