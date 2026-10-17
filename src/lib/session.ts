import { lastItem } from './history';
import { uid } from './programs';
import type { Equipment, Exercise, LoggedSet, SessionItem, Template, Unit, Workout } from './types';
import { cleanNum, fromDisplay, LIMITS, toDisplay } from './units';

export function blankSet(planWeight: number | null, planReps: number | null, weight: number | null): LoggedSet {
  return { uid: uid(), planWeight, planReps, weight, reps: planReps, done: false, doneAt: null, warmup: false, rpe: null, note: '' };
}

/** Build a session item. Weight defaults: plan → same set last time → 0 for bodyweight → empty. Never invented. */
export function itemFromExercise(ex: Exercise, ws: Workout[], plan?: { weight: number | null; reps: number | null }[], rest?: number, group: string | null = null, note = ''): SessionItem {
  const last = lastItem(ws, ex.id);
  const lastWorking = last ? last.item.sets.filter((s) => s.done && !s.warmup) : [];
  const planSets = plan && plan.length ? plan : lastWorking.length ? lastWorking.map((s) => ({ weight: s.weight, reps: s.reps })) : [{ weight: null, reps: null }, { weight: null, reps: null }, { weight: null, reps: null }];
  const sets = planSets.map((p, i) => {
    const prevW = lastWorking[i]?.weight ?? lastWorking[lastWorking.length - 1]?.weight ?? null;
    const w = p.weight ?? prevW ?? (ex.equipment === 'bodyweight' ? 0 : null);
    return blankSet(p.weight, p.reps, w);
  });
  return { uid: uid(), exerciseId: ex.id, name: ex.name, section: ex.section, mode: ex.mode, rest: rest ?? ex.rest ?? 90, group, note, sets };
}

export function startWorkout(t: Template | null, ws: Workout[], lookup: (id: string) => Exercise | undefined, name?: string): Workout {
  const now = Date.now();
  const items: SessionItem[] = [];
  if (t) {
    for (const it of t.items) {
      const ex = lookup(it.exerciseId);
      if (!ex) continue;
      items.push(itemFromExercise(ex, ws, it.sets, it.rest, it.group, it.note));
    }
  }
  return { id: uid(), templateId: t?.id ?? null, name: name ?? t?.name ?? 'Workout', startedAt: now, endedAt: null, items, updatedAt: now };
}

export function cleanSet(s: any): LoggedSet {
  return {
    uid: typeof s?.uid === 'string' ? s.uid : uid(),
    planWeight: cleanNum(s?.planWeight, ...LIMITS.weightKg),
    planReps: cleanNum(s?.planReps, ...LIMITS.secs, 1),
    weight: cleanNum(s?.weight, ...LIMITS.weightKg),
    reps: cleanNum(s?.reps, ...LIMITS.secs, 1),
    done: s?.done === true,
    doneAt: cleanNum(s?.doneAt, 0, 1e13),
    warmup: s?.warmup === true,
    rpe: cleanNum(s?.rpe, ...LIMITS.rpe, 0.5),
    note: typeof s?.note === 'string' ? s.note.slice(0, 200) : '',
  };
}

export function normaliseWorkout(raw: any): Workout | null {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const startedAt = cleanNum(raw.startedAt, 0, 1e13);
  if (startedAt === null) return null;
  return {
    id: raw.id,
    templateId: typeof raw.templateId === 'string' ? raw.templateId : null,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 60) : 'Workout',
    startedAt,
    endedAt: cleanNum(raw.endedAt, 0, 1e13),
    updatedAt: cleanNum(raw.updatedAt, 0, 1e13) ?? startedAt,
    deleted: raw.deleted === true || undefined,
    items: Array.isArray(raw.items)
      ? raw.items.slice(0, 60).filter((i: any) => i && typeof i.exerciseId === 'string').map((i: any) => ({
          uid: typeof i.uid === 'string' ? i.uid : uid(),
          exerciseId: i.exerciseId,
          name: typeof i.name === 'string' ? i.name.slice(0, 60) : i.exerciseId,
          section: typeof i.section === 'string' ? i.section : 'Full body',
          mode: i.mode === 'time' ? 'time' : 'reps',
          rest: cleanNum(i.rest, ...LIMITS.rest, 1) ?? 90,
          group: typeof i.group === 'string' ? i.group : null,
          note: typeof i.note === 'string' ? i.note.slice(0, 300) : '',
          sets: Array.isArray(i.sets) ? i.sets.slice(0, 40).map(cleanSet) : [],
        }))
      : [],
  };
}

/** Superset rule: rest only after the LAST exercise of a group. Returns the next item uid to do instead, if any. */
export function supersetNext(w: Workout, itemUid: string): string | null {
  const idx = w.items.findIndex((i) => i.uid === itemUid);
  const it = w.items[idx];
  if (!it || !it.group) return null;
  const nxt = w.items[idx + 1];
  return nxt && nxt.group === it.group ? nxt.uid : null;
}

// ---------- warm-ups ----------

export function roundTo(v: number, step: number): number {
  return Math.round(v / step) * step;
}

/** Warm-up ramp toward the first working weight. Returned in kg; rounded in the user's unit. */
export function warmups(workKg: number, equipment: Equipment, unit: Unit, barKg: number): { weight: number; reps: number }[] {
  if (!workKg || workKg <= 0) return [];
  const step = unit === 'kg' ? 2.5 : 5;
  const toKg = (disp: number) => fromDisplay(disp, unit);
  const work = toDisplay(workKg, unit);
  const ramp: [number, number][] = equipment === 'barbell' ? [[0, 10], [0.5, 5], [0.7, 3], [0.85, 1]] : [[0.5, 8], [0.75, 4]];
  const bar = toDisplay(barKg, unit);
  const out: { weight: number; reps: number }[] = [];
  let lastDisp = -1;
  for (const [pct, reps] of ramp) {
    let d = pct === 0 ? bar : roundTo(work * pct, step);
    if (equipment === 'barbell') d = Math.max(bar, d);
    if (d >= work - step / 2 || d <= lastDisp || d <= 0) continue;
    lastDisp = d;
    out.push({ weight: toKg(d), reps });
  }
  return out;
}

// ---------- plates ----------

/** Plates per side for a barbell load. Everything in the DISPLAY unit. */
export function plateMath(target: number, bar: number, plates: number[]): { perSide: number[]; remainder: number; possible: boolean } {
  if (target < bar) return { perSide: [], remainder: target - bar, possible: false };
  let side = (target - bar) / 2;
  const sorted = [...plates].filter((p) => p > 0).sort((a, b) => b - a);
  const perSide: number[] = [];
  for (const p of sorted) {
    while (side + 1e-9 >= p) {
      perSide.push(p);
      side -= p;
    }
  }
  const remainder = Math.round(side * 2 * 1000) / 1000;
  return { perSide, remainder, possible: remainder < 1e-6 };
}
