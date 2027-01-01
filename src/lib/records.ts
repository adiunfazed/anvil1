import type { LoggedSet, Mode, Workout } from './types';

/**
 * Personal records, computed from session history (never stored as truth, so a failed write
 * can never lose one). Four independent dimensions so they never overwrite each other:
 *   bw     – rep-counted, no added load → best reps         ("24 push-ups")
 *   loaded – rep-counted with load      → best Epley e1RM   ("100 kg × 5")
 *   hold   – time-held, no load         → best seconds      ("90 s plank")
 *   loadedHold – time-held with load    → heaviest, then longest
 * A new record must be STRICTLY greater. Matching your best is not a new best.
 */
export type Dim = 'bw' | 'loaded' | 'hold' | 'loadedHold';

export interface RecordEntry {
  exerciseId: string;
  name: string;
  dim: Dim;
  weight: number; // kg
  reps: number; // reps or seconds
  value: number; // comparable score
  at: number;
  workoutId: string;
}

export interface PREvent {
  entry: RecordEntry;
  prev: RecordEntry | null; // null = first time this was ever logged (baseline, not celebrated)
}

export function epley(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export function dimOf(mode: Mode, weight: number): Dim {
  if (mode === 'time') return weight > 0 ? 'loadedHold' : 'hold';
  return weight > 0 ? 'loaded' : 'bw';
}

export function scoreOf(dim: Dim, weight: number, reps: number): number {
  switch (dim) {
    case 'bw':
    case 'hold':
      return reps;
    case 'loaded':
      return epley(weight, reps);
    case 'loadedHold':
      // heavier always wins; seconds break ties (seconds < 10000)
      return Math.round(weight * 100) * 10000 + Math.min(reps, 9999);
  }
}

/** A set counts toward records only if it was actually completed with positive reps/seconds. */
export function countable(s: LoggedSet): s is LoggedSet & { reps: number } {
  return s.done && !s.warmup && typeof s.reps === 'number' && s.reps > 0;
}

function finished(ws: Workout[]): Workout[] {
  return ws.filter((w) => !w.deleted && w.endedAt).sort((a, b) => a.startedAt - b.startedAt);
}

export type BestMap = Map<string, Partial<Record<Dim, RecordEntry>>>;

export interface RecordBook {
  best: BestMap;
  /** every time a record was raised, in chronological order (baselines included, flagged by prev=null) */
  history: PREvent[];
}

export type Resets = Record<string, number>;

export function buildRecords(workouts: Workout[], resets: Resets = {}): RecordBook {
  const best: BestMap = new Map();
  const history: PREvent[] = [];
  for (const w of finished(workouts)) {
    for (const ev of prsInWorkout(best, w, resets)) {
      history.push(ev);
      const m = best.get(ev.entry.exerciseId) ?? {};
      m[ev.entry.dim] = ev.entry;
      best.set(ev.entry.exerciseId, m);
    }
  }
  return { best, history };
}

/**
 * Records set in one workout against `prior` bests (not mutated).
 * Only the best set per exercise+dimension in the session is reported, compared with the
 * best from BEFORE the session, so "up from" is always the previous session's record.
 */
export function prsInWorkout(prior: BestMap, w: Workout, resets: Resets = {}): PREvent[] {
  const top = new Map<string, RecordEntry>();
  for (const item of w.items) {
    const from = resets[item.exerciseId] ?? 0;
    for (const s of item.sets) {
      if (!countable(s)) continue;
      // after a PR reset, only sets done later count
      if (from && (s.doneAt ?? w.startedAt) <= from) continue;
      const weight = s.weight && s.weight > 0 ? s.weight : 0;
      const dim = dimOf(item.mode, weight);
      const value = scoreOf(dim, weight, s.reps);
      const key = item.exerciseId + '|' + dim;
      const cur = top.get(key);
      if (!cur || value > cur.value) {
        top.set(key, { exerciseId: item.exerciseId, name: item.name, dim, weight, reps: s.reps, value, at: s.doneAt ?? w.startedAt, workoutId: w.id });
      }
    }
  }
  const out: PREvent[] = [];
  for (const entry of top.values()) {
    const prev = prior.get(entry.exerciseId)?.[entry.dim] ?? null;
    if (!prev || entry.value > prev.value + 1e-9) out.push({ entry, prev });
  }
  return out;
}

/** PRs worth celebrating: beat an existing record (not a first-ever baseline). */
export function celebrated(evs: PREvent[]): PREvent[] {
  return evs.filter((e) => e.prev !== null);
}

/** Best for a single exercise across dims, for "Best 100 kg × 5" labels. */
export function headline(best: BestMap, exerciseId: string): RecordEntry | null {
  const m = best.get(exerciseId);
  if (!m) return null;
  return m.loaded ?? m.loadedHold ?? m.bw ?? m.hold ?? null;
}
