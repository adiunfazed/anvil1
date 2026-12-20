import { lastItem } from './history';
import { uid } from './programs';
import type { Equipment, Exercise, Goal, LoggedSet, SessionItem, Template, Unit, Workout } from './types';
import { cleanNum, fromDisplay, LIMITS, toDisplay } from './units';

export function blankSet(planWeight: number | null, planReps: number | null, weight: number | null): LoggedSet {
  return { uid: uid(), planWeight, planReps, weight, reps: planReps, done: false, doneAt: null, warmup: false, rpe: null, note: '' };
}

/** Build a session item. Weight defaults: plan → same set last time → 0 for bodyweight → empty. Never invented. */
export function itemFromExercise(ex: Exercise, ws: Workout[], plan?: { weight: number | null; reps: number | null; drop?: boolean }[], rest?: number, group: string | null = null, note = ''): SessionItem {
  const last = lastItem(ws, ex.id);
  const lastWorking = last ? last.item.sets.filter((s) => s.done && !s.warmup) : [];
  const planSets = plan && plan.length ? plan : lastWorking.length ? lastWorking.map((s) => ({ weight: s.weight, reps: s.reps, drop: s.drop })) : [{ weight: null, reps: null }, { weight: null, reps: null }, { weight: null, reps: null }];
  const sets = planSets.map((p, i) => {
    const prevW = lastWorking[i]?.weight ?? lastWorking[lastWorking.length - 1]?.weight ?? null;
    const w = p.weight ?? prevW ?? (ex.equipment === 'bodyweight' ? 0 : null);
    const b = blankSet(p.weight, p.reps, w);
    return p.drop && i > 0 ? { ...b, drop: true } : b;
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
    ...(s?.drop === true && s?.warmup !== true ? { drop: true } : {}),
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
/** The drop set straight after this set, if there is one still to do (no rest before it). */
export function dropNext(w: Workout, itemUid: string, setUid: string): LoggedSet | null {
  const it = w.items.find((i) => i.uid === itemUid);
  if (!it) return null;
  const i = it.sets.findIndex((s) => s.uid === setUid);
  const nxt = it.sets[i + 1];
  return i >= 0 && nxt && nxt.drop && !nxt.done ? nxt : null;
}

/** A drop set's starting weight: about 20% lighter than the set before, on the user's plate step. */
export function dropWeight(fromKg: number | null, unit: Unit): number | null {
  if (fromKg === null || fromKg <= 0) return fromKg;
  const step = unit === 'kg' ? 2.5 : 5;
  const d = Math.max(step, roundTo(toDisplay(fromKg, unit) * 0.8, step));
  return d >= toDisplay(fromKg, unit) ? fromKg : fromDisplay(d, unit);
}

/**
 * Move an exercise one place up or down. Supersets stay together: a superset moves as one block,
 * an exercise inside a superset swaps places within it, and a single exercise steps over a whole
 * superset rather than splitting it. Returns the new order (the same array if nothing can move).
 */
export function moveItem(items: SessionItem[], idx: number, dir: -1 | 1): SessionItem[] {
  const it = items[idx];
  if (!it) return items;
  const block = (i: number): [number, number] => {
    const g = items[i].group;
    let a = i,
      b = i;
    if (g) {
      while (a > 0 && items[a - 1].group === g) a--;
      while (b < items.length - 1 && items[b + 1].group === g) b++;
    }
    return [a, b];
  };
  const nb = items[idx + dir];
  // inside a superset: swap with the partner next to it
  if (it.group && nb && nb.group === it.group) {
    const out = items.slice();
    [out[idx], out[idx + dir]] = [out[idx + dir], out[idx]];
    return out;
  }
  // the block that moves (this exercise, or its whole superset) and the block it steps over
  const [a, b] = block(idx);
  const edge = dir < 0 ? a - 1 : b + 1;
  if (edge < 0 || edge >= items.length) return items;
  const [c, d] = block(edge);
  const moving = items.slice(a, b + 1);
  const over = items.slice(c, d + 1);
  const out = items.slice();
  if (dir < 0) out.splice(c, b - c + 1, ...moving, ...over);
  else out.splice(a, d - a + 1, ...over, ...moving);
  return out;
}

/**
 * Supersets go in rounds: one set of each exercise, then rest. After a set of `itemUid`, the next
 * exercise in its group that hasn't done this round yet (looking forward, wrapping round, so the
 * order you do them in doesn't matter). Null when the round is complete (time to rest) or the set
 * wasn't part of a superset round (a warm-up set, or the others are finished).
 */
export function supersetNext(w: Workout, itemUid: string, setUid?: string): string | null {
  const it = w.items.find((i) => i.uid === itemUid);
  if (!it || !it.group) return null;
  if (setUid && it.sets.find((s) => s.uid === setUid)?.warmup) return null;
  const members = w.items.filter((i) => i.group === it.group);
  if (members.length < 2) return null;
  const doneN = (i: SessionItem) => i.sets.filter((s) => s.done && !s.warmup).length;
  const left = (i: SessionItem) => i.sets.some((s) => !s.done && !s.warmup);
  const k = members.indexOf(it);
  const mine = doneN(it);
  for (let j = 1; j < members.length; j++) {
    const m = members[(k + j) % members.length];
    if (left(m) && doneN(m) < mine) return m.uid;
  }
  return null;
}

/** The exercise a superset's next round starts with (the first in the group with sets left), or null. */
export function supersetRoundStart(w: Workout, itemUid: string): SessionItem | null {
  const it = w.items.find((i) => i.uid === itemUid);
  if (!it || !it.group) return null;
  return w.items.find((i) => i.group === it.group && i.sets.some((s) => !s.done && !s.warmup)) ?? null;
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

/**
 * Rest after a set, starting from the exercise's own rest (big lifts already rest longer than
 * small ones). A heavy set (5 reps or fewer on a big lift) or a very hard one (RPE 9+) gets 30 s
 * more, and up to 60 s for both; a strength goal adds 30 s to big lifts; a fat-loss or fitness
 * goal takes 15 s off small ones. Warm-up sets rest at most a minute. Rounded to 15 s.
 */
export function smartRest(it: Pick<SessionItem, 'rest'>, s: Pick<LoggedSet, 'weight' | 'reps' | 'rpe' | 'warmup'>, fallback: number, goal: Goal | null): { secs: number; why: string | null } {
  const base = it.rest > 0 ? it.rest : fallback;
  if (s.warmup) return base > 60 ? { secs: 60, why: 'warm-up set' } : { secs: base, why: null };
  const big = base >= 120;
  const loaded = (s.weight ?? 0) > 0;
  let extra = 0;
  const why: string[] = [];
  if (big && loaded && s.reps !== null && s.reps <= 5) (extra += 30), why.push('heavy set');
  if ((s.rpe ?? 0) >= 9) (extra += 30), why.push('hard set');
  if (!extra && goal === 'strength' && big && loaded) (extra += 30), why.push('strength goal');
  if (!extra && (goal === 'leaner' || goal === 'fitness') && !big && base > 45) (extra -= 15), why.push('keeps the pace up');
  // nothing to adjust: exactly the rest you set
  if (!extra) return { secs: base, why: null };
  const secs = Math.min(900, Math.max(30, Math.round((base + extra) / 15) * 15));
  return secs === base ? { secs, why: null } : { secs, why: why.join(' · ') || null };
}
