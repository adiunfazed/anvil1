import { LOWER_BODY } from './catalogue';
import { countable, epley } from './records';
import type { LoggedSet, Section, SessionItem, Unit, Workout } from './types';
import { LB_PER_KG } from './units';

export function finishedWorkouts(ws: Workout[]): Workout[] {
  return ws.filter((w) => !w.deleted && w.endedAt).sort((a, b) => b.startedAt - a.startedAt); // newest first
}

export function setVolume(s: LoggedSet): number {
  return countable(s) && s.weight ? s.weight * s.reps : 0;
}
export function itemVolume(i: SessionItem): number {
  return i.mode === 'time' ? 0 : i.sets.reduce((a, s) => a + setVolume(s), 0);
}
export function workoutVolume(w: Workout): number {
  return w.items.reduce((a, i) => a + itemVolume(i), 0);
}
export function workoutSets(w: Workout): number {
  return w.items.reduce((a, i) => a + i.sets.filter(countable).length, 0);
}

/** The most recent finished session containing this exercise, with its item. */
export function lastItem(ws: Workout[], exerciseId: string, excludeWorkoutId?: string): { workout: Workout; item: SessionItem } | null {
  for (const w of finishedWorkouts(ws)) {
    if (w.id === excludeWorkoutId) continue;
    const item = w.items.find((i) => i.exerciseId === exerciseId && i.sets.some(countable));
    if (item) return { workout: w, item };
  }
  return null;
}

/** All finished sessions for an exercise, newest first. */
export function exerciseSessions(ws: Workout[], exerciseId: string): { workout: Workout; item: SessionItem }[] {
  const out: { workout: Workout; item: SessionItem }[] = [];
  for (const w of finishedWorkouts(ws)) {
    for (const item of w.items) if (item.exerciseId === exerciseId && item.sets.some(countable)) out.push({ workout: w, item });
  }
  return out;
}

export function bestSet(item: SessionItem): LoggedSet | null {
  let best: LoggedSet | null = null;
  let bestScore = -1;
  for (const s of item.sets) {
    if (!countable(s)) continue;
    const score = s.weight && s.weight > 0 ? epley(s.weight, s.reps) + 1e6 : s.reps;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

export interface Suggestion {
  fromKg: number;
  toKg: number;
  reason: string;
}

/** Progression step in kg for the user's unit: upper 2.5 kg / 5 lb, lower 5 kg / 10 lb. */
export function stepKg(section: Section, unit: Unit): number {
  const lower = LOWER_BODY.includes(section);
  return unit === 'kg' ? (lower ? 5 : 2.5) : (lower ? 10 : 5) / LB_PER_KG;
}

/**
 * Suggest a load increase when EVERY working set last time hit (or beat) its planned reps at
 * the same weight. Suggestion only — the caller must let the user accept it.
 */
export function suggestProgression(ws: Workout[], exerciseId: string, section: Section, unit: Unit, excludeWorkoutId?: string): Suggestion | null {
  const last = lastItem(ws, exerciseId, excludeWorkoutId);
  if (!last || last.item.mode === 'time') return null;
  // drop sets go to failure on purpose: judge progress on the straight sets
  const working = last.item.sets.filter((s) => !s.warmup && !s.drop);
  if (working.length === 0) return null;
  for (const s of working) {
    if (!countable(s)) return null; // a set was skipped
    if (!s.weight || s.weight <= 0) return null; // bodyweight: no load to add
    if (s.planReps === null || s.reps < s.planReps) return null;
  }
  const top = Math.max(...working.map((s) => s.weight ?? 0));
  const step = stepKg(section, unit);
  return { fromKg: top, toKg: top + step, reason: 'You hit every planned rep last session.' };
}

// ---------- calendar ----------

export function dayKey(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Monday 00:00 local of the week containing t. */
export function weekStart(t: number): number {
  const d = new Date(t);
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

export function sessionsInWeek(ws: Workout[], t: number): Workout[] {
  const s = weekStart(t);
  const e = s + 7 * 864e5 + 3600e3; // DST slack
  return finishedWorkouts(ws).filter((w) => w.startedAt >= s && w.startedAt < e && weekStart(w.startedAt) === s);
}

/** Consecutive weeks (ending this week, or last week if this one isn't done yet) that met the weekly target. */
export function weekStreak(ws: Workout[], target: number, now = Date.now()): number {
  if (target <= 0) return 0;
  const counts = new Map<number, number>();
  for (const w of finishedWorkouts(ws)) {
    const k = weekStart(w.startedAt);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let k = weekStart(now);
  let streak = 0;
  if ((counts.get(k) ?? 0) >= target) streak++;
  // current week still in progress doesn't break the streak
  for (;;) {
    k = weekStart(k - 3 * 864e5);
    if ((counts.get(k) ?? 0) >= target) streak++;
    else break;
  }
  return streak;
}

export function longestWeekStreak(ws: Workout[], target: number): number {
  if (target <= 0) return 0;
  const weeks = [...new Set(finishedWorkouts(ws).map((w) => weekStart(w.startedAt)))].sort((a, b) => a - b);
  const counts = new Map<number, number>();
  for (const w of finishedWorkouts(ws)) counts.set(weekStart(w.startedAt), (counts.get(weekStart(w.startedAt)) ?? 0) + 1);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of weeks) {
    const ok = (counts.get(k) ?? 0) >= target;
    const consecutive = prev !== null && weekStart(prev + 10 * 864e5) === k;
    run = ok ? (consecutive ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

/** Working sets per section in the given workouts. */
export function setsBySection(ws: Workout[]): Map<Section, number> {
  const m = new Map<Section, number>();
  for (const w of ws) for (const i of w.items) {
    const n = i.sets.filter(countable).length;
    if (n) m.set(i.section, (m.get(i.section) ?? 0) + n);
  }
  return m;
}

export function tonnageBetween(ws: Workout[], from: number, to: number): number {
  return finishedWorkouts(ws)
    .filter((w) => w.startedAt >= from && w.startedAt < to)
    .reduce((a, w) => a + workoutVolume(w), 0);
}

export function mostSetsInAWeek(ws: Workout[]): { sets: number; week: number } | null {
  const m = new Map<number, number>();
  for (const w of finishedWorkouts(ws)) m.set(weekStart(w.startedAt), (m.get(weekStart(w.startedAt)) ?? 0) + workoutSets(w));
  let best: { sets: number; week: number } | null = null;
  for (const [week, sets] of m) if (!best || sets > best.sets) best = { sets, week };
  return best;
}

export function bestSessionVolume(ws: Workout[]): { kg: number; workout: Workout } | null {
  let best: { kg: number; workout: Workout } | null = null;
  for (const w of finishedWorkouts(ws)) {
    const v = workoutVolume(w);
    if (v > 0 && (!best || v > best.kg)) best = { kg: v, workout: w };
  }
  return best;
}
