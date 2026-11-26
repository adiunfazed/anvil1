/**
 * What Spotr can do in the app, as checked data. The coach server returns actions as JSON; nothing
 * is trusted: every action is rebuilt here from known fields, numbers are clamped to sensible
 * ranges, and anything unknown or malformed is dropped. Pure and unit-tested; applying them is
 * src/store/spotrDo.ts.
 */
import { searchExercises } from './catalogue';
import type { Exercise } from './types';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Day = (typeof DAYS)[number];

export interface PlanLine {
  name: string;
  sets: number;
  /** reps, or seconds for a timed exercise */
  reps: number;
  timed: boolean;
  /** kg; null when no weight is planned (bodyweight, or let them choose) */
  weight: number | null;
  /** rest in seconds, or null for the exercise's usual rest */
  rest: number | null;
}

export type Action =
  | { type: 'create_workout'; name: string; exercises: PlanLine[]; day: Day | null }
  | { type: 'edit_workout'; workout: string; name: string | null; exercises: PlanLine[] | null }
  | { type: 'delete_workout'; workout: string }
  | { type: 'schedule'; day: Day; workout: string | null }
  | { type: 'start_workout'; workout: string }
  | { type: 'log_food'; dish: string; portion: string; kcal: number; protein: number; carbs: number; fat: number; when: 'today' | 'yesterday' }
  | { type: 'delete_food'; dish: string }
  | { type: 'add_water'; ml: number }
  | { type: 'log_sleep'; hours: number }
  | { type: 'log_body'; weightKg: number | null; waistCm: number | null; chestCm: number | null; armsCm: number | null; hipsCm: number | null; thighsCm: number | null }
  | { type: 'set_targets'; kcal: number | null; protein: number | null }
  | { type: 'set_water_goal'; ml: number }
  | { type: 'settings'; weeklyTarget: number | null; unit: 'kg' | 'lb' | null };

/** Deleting asks you first. */
export const ASKS_FIRST = new Set<Action['type']>(['delete_workout', 'delete_food']);
export const MAX_ACTIONS = 12;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** a finite number within [lo, hi], rounded to `step`; otherwise null */
function num(v: unknown, lo: number, hi: number, step = 1): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < lo || n > hi) return null;
  return Math.round(n / step) * step;
}
const day = (v: unknown): Day | null => {
  const s = str(v, 12).slice(0, 3).toLowerCase();
  return DAYS.find((d) => d.toLowerCase() === s) ?? null;
};

function line(raw: unknown): PlanLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = str(r.name, 60);
  if (!name) return null;
  const seconds = num(r.seconds, 5, 3600);
  const reps = seconds ?? num(r.reps, 1, 100) ?? 10;
  return {
    name,
    sets: num(r.sets, 1, 10) ?? 3,
    reps,
    timed: seconds !== null,
    weight: num(r.weight_kg ?? r.weight, 0.5, 500, 0.25),
    rest: num(r.rest, 15, 600, 5),
  };
}
function lines(raw: unknown): PlanLine[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw.slice(0, 15).map(line).filter((x): x is PlanLine => !!x);
  return out.length ? out : null;
}

/** One action from untrusted JSON, or null. */
export function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  switch (r.type) {
    case 'create_workout': {
      const name = str(r.name, 40);
      const exercises = lines(r.exercises);
      return name && exercises ? { type: 'create_workout', name, exercises, day: day(r.day) } : null;
    }
    case 'edit_workout': {
      const workout = str(r.workout, 60);
      const name = str(r.name, 40) || null;
      const exercises = lines(r.exercises);
      return workout && (name || exercises) ? { type: 'edit_workout', workout, name, exercises } : null;
    }
    case 'delete_workout':
    case 'start_workout': {
      const workout = str(r.workout, 60);
      return workout ? { type: r.type, workout } : null;
    }
    case 'schedule': {
      const d = day(r.day);
      if (!d) return null;
      const w = r.workout === null || r.workout === 'rest' ? null : str(r.workout, 60) || null;
      return { type: 'schedule', day: d, workout: w };
    }
    case 'log_food': {
      const dish = str(r.dish, 60);
      const kcal = num(r.kcal, 0, 5000);
      if (!dish || kcal === null) return null;
      return { type: 'log_food', dish, portion: str(r.portion, 40) || '1 serving', kcal, protein: num(r.protein, 0, 400, 0.1) ?? 0, carbs: num(r.carbs, 0, 800, 0.1) ?? 0, fat: num(r.fat, 0, 400, 0.1) ?? 0, when: r.date === 'yesterday' || r.when === 'yesterday' ? 'yesterday' : 'today' };
    }
    case 'delete_food': {
      const dish = str(r.dish, 60);
      return dish ? { type: 'delete_food', dish } : null;
    }
    case 'add_water': {
      const ml = num(r.ml, -3000, 3000, 50);
      return ml ? { type: 'add_water', ml } : null;
    }
    case 'log_sleep': {
      const hours = num(r.hours, 1, 16, 0.25);
      return hours ? { type: 'log_sleep', hours } : null;
    }
    case 'log_body': {
      const b = {
        weightKg: num(r.weight_kg, 25, 350, 0.1),
        waistCm: num(r.waist_cm, 30, 250, 0.1),
        chestCm: num(r.chest_cm, 30, 250, 0.1),
        armsCm: num(r.arms_cm, 10, 100, 0.1),
        hipsCm: num(r.hips_cm, 30, 250, 0.1),
        thighsCm: num(r.thighs_cm, 20, 150, 0.1),
      };
      return Object.values(b).some((v) => v !== null) ? { type: 'log_body', ...b } : null;
    }
    case 'set_targets': {
      const kcal = num(r.kcal, 1000, 6000, 10);
      const protein = num(r.protein, 30, 400);
      return kcal || protein ? { type: 'set_targets', kcal, protein } : null;
    }
    case 'set_water_goal': {
      const ml = num(r.ml, 1000, 6000, 50);
      return ml ? { type: 'set_water_goal', ml } : null;
    }
    case 'settings': {
      const weeklyTarget = num(r.weekly_target, 1, 7);
      const unit = r.unit === 'kg' || r.unit === 'lb' ? r.unit : null;
      return weeklyTarget || unit ? { type: 'settings', weeklyTarget, unit } : null;
    }
  }
  return null;
}

export function parseActions(raw: unknown): Action[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_ACTIONS).map(parseAction).filter((a): a is Action => !!a);
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Find a saved workout by the name Spotr used: exact (ignoring case and punctuation), then a unique partial match. */
export function findByName<T extends { name: string }>(list: T[], name: string): T | null {
  const q = norm(name);
  if (!q) return null;
  const exact = list.filter((t) => norm(t.name) === q);
  if (exact.length) return exact[0];
  const part = list.filter((t) => norm(t.name).includes(q) || q.includes(norm(t.name)));
  return part.length === 1 ? part[0] : null;
}

/** The exercise Spotr means: an exact name or alias, else a strong name match. Null if unsure. */
export function matchExercise(pool: Exercise[], name: string): Exercise | null {
  const hits = searchExercises(pool, name);
  if (!hits.length) return null;
  const q = norm(name);
  const top = hits[0];
  if (norm(top.name) === q || top.aliases.some((a) => norm(a) === q)) return top;
  // every word of what Spotr said is in the name ("db romanian deadlift" → no; "romanian deadlift" → yes)
  const words = q.split(' ');
  return words.every((w) => norm(top.name).includes(w)) ? top : null;
}
