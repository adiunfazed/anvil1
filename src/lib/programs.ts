import { CATALOGUE, CATALOGUE_BY_ID, slug } from './catalogue';
import { fitTemplate } from './gear';
import type { Exercise, Experience, Gear, Goal, PlanSet, Schedule, Template, TemplateItem, Workout } from './types';
import { cleanNum, LIMITS } from './units';

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function newItem(ex: Exercise, sets = 3, reps: number | null = ex.mode === 'time' ? 30 : 10): TemplateItem {
  return {
    uid: uid(),
    exerciseId: ex.id,
    rest: ex.rest || 90,
    note: '',
    group: null,
    sets: Array.from({ length: sets }, () => ({ weight: null, reps })),
  };
}

function cleanSet(s: Partial<PlanSet> | undefined): PlanSet {
  return {
    weight: cleanNum(s?.weight, ...LIMITS.weightKg),
    reps: cleanNum(s?.reps, ...LIMITS.secs, 1),
  };
}

/** The exercise an equipment swap replaced (see TemplateItem.orig), or nothing if it isn't valid. */
function cleanOrig(o: any): { orig?: TemplateItem['orig'] } {
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !o.id || typeof o.sub !== 'string' || !o.sub) return {};
  const w = Array.isArray(o.w) ? o.w.slice(0, 30).map((x: any) => cleanNum(x, ...LIMITS.weightKg)) : [];
  return { orig: { id: o.id.slice(0, 80), sub: o.sub.slice(0, 80), w, rest: cleanNum(o.rest, ...LIMITS.rest, 1) ?? 90 } };
}

/** Repair anything loaded from storage or the network into a valid Template. */
export function normaliseTemplate(raw: any): Template | null {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const items: TemplateItem[] = Array.isArray(raw.items)
    ? raw.items
        .filter((i: any) => i && typeof i.exerciseId === 'string' && i.exerciseId)
        .slice(0, 60)
        .map((i: any) => ({
          uid: typeof i.uid === 'string' ? i.uid : uid(),
          exerciseId: i.exerciseId,
          rest: cleanNum(i.rest, ...LIMITS.rest, 1) ?? 90,
          note: typeof i.note === 'string' ? i.note.slice(0, 300) : '',
          group: typeof i.group === 'string' ? i.group : null,
          sets: (Array.isArray(i.sets) && i.sets.length ? i.sets : [{}]).slice(0, 30).map(cleanSet),
          ...cleanOrig(i.orig),
        }))
    : [];
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Untitled workout',
    items,
    updatedAt: cleanNum(raw.updatedAt, 0, 1e13) ?? Date.now(),
    deleted: raw.deleted === true || undefined,
  };
}

// ---------- built-in programs ----------
// [exercise name, sets, reps]. Weights are deliberately empty: the app never invents a load.
type Line = [string, number, number];
interface Day {
  name: string;
  lines: Line[];
}
export interface Program {
  key: string;
  name: string;
  blurb: string;
  daysPerWeek: number;
  days: Day[];
  week: (number | null)[]; // Mon..Sun → index into days, null = rest
}

const PUSH: Day = { name: 'Push', lines: [['Bench Press', 4, 6], ['Overhead Press', 3, 8], ['Incline Dumbbell Press', 3, 10], ['Lateral Raise', 3, 15], ['Triceps Pushdown', 3, 12], ['Overhead Cable Extension', 2, 12]] };
const PULL: Day = { name: 'Pull', lines: [['Deadlift', 3, 5], ['Pull-Up', 3, 8], ['Barbell Row', 3, 8], ['Face Pull', 3, 15], ['Hammer Curl', 3, 12], ['Barbell Curl', 2, 10]] };
const LEGS: Day = { name: 'Legs', lines: [['Squat', 4, 6], ['Romanian Deadlift', 3, 8], ['Leg Press', 3, 12], ['Lying Leg Curl', 3, 12], ['Standing Calf Raise', 4, 12]] };
const UPPER_A: Day = { name: 'Upper A', lines: [['Bench Press', 4, 6], ['Barbell Row', 4, 8], ['Dumbbell Shoulder Press', 3, 10], ['Lat Pulldown', 3, 10], ['Dumbbell Curl', 2, 12], ['Triceps Pushdown', 2, 12]] };
const LOWER_A: Day = { name: 'Lower A', lines: [['Squat', 4, 6], ['Romanian Deadlift', 3, 8], ['Leg Extension', 3, 12], ['Lying Leg Curl', 3, 12], ['Standing Calf Raise', 4, 12]] };

export const PROGRAMS: Program[] = [
  {
    key: 'ppl',
    name: 'Push Pull Legs',
    blurb: '6 days. Each muscle twice a week.',
    daysPerWeek: 6,
    days: [PUSH, PULL, LEGS],
    week: [0, 1, 2, 0, 1, 2, null],
  },
  {
    key: 'ppl3',
    name: 'Push Pull Legs ×1',
    blurb: '3 days. Each muscle once a week.',
    daysPerWeek: 3,
    days: [PUSH, PULL, LEGS],
    week: [0, null, 1, null, 2, null, null],
  },
  {
    key: 'upper-lower',
    name: 'Upper / Lower',
    blurb: '4 days. Each muscle twice a week.',
    daysPerWeek: 4,
    days: [
      UPPER_A,
      LOWER_A,
      { name: 'Upper B', lines: [['Overhead Press', 4, 6], ['Pull-Up', 4, 8], ['Incline Dumbbell Press', 3, 10], ['Seated Cable Row', 3, 10], ['Lateral Raise', 3, 15], ['Hammer Curl', 2, 12]] },
      { name: 'Lower B', lines: [['Deadlift', 3, 5], ['Bulgarian Split Squat', 3, 10], ['Hip Thrust', 3, 10], ['Seated Leg Curl', 3, 12], ['Seated Calf Raise', 4, 15]] },
    ],
    week: [0, 1, null, 2, 3, null, null],
  },
  {
    key: 'full-body',
    name: 'Full Body 3×',
    blurb: '3 days. Whole body every session.',
    daysPerWeek: 3,
    days: [
      { name: 'Full Body A', lines: [['Squat', 3, 6], ['Bench Press', 3, 6], ['Barbell Row', 3, 8], ['Lateral Raise', 2, 15], ['Plank', 3, 45]] },
      { name: 'Full Body B', lines: [['Deadlift', 3, 5], ['Overhead Press', 3, 8], ['Lat Pulldown', 3, 10], ['Walking Lunge', 2, 12], ['Hanging Leg Raise', 3, 12]] },
      { name: 'Full Body C', lines: [['Front Squat', 3, 8], ['Incline Dumbbell Press', 3, 10], ['Seated Cable Row', 3, 10], ['Romanian Deadlift', 3, 10], ['Dumbbell Curl', 2, 12]] },
    ],
    week: [0, null, 1, null, 2, null, null],
  },
  {
    key: 'ulppl',
    name: 'Upper Lower + PPL',
    blurb: '5 days. Upper, lower, then push, pull, legs.',
    daysPerWeek: 5,
    days: [{ ...UPPER_A, name: 'Upper' }, { ...LOWER_A, name: 'Lower' }, PUSH, PULL, LEGS],
    week: [0, 1, null, 2, 3, 4, null],
  },
  {
    key: 'full-body-2',
    name: 'Full Body 2×',
    blurb: '2 days. The whole body, for a busy week.',
    daysPerWeek: 2,
    days: [
      { name: 'Full Body A', lines: [['Squat', 3, 6], ['Bench Press', 3, 6], ['Barbell Row', 3, 8], ['Romanian Deadlift', 2, 10], ['Lateral Raise', 2, 15], ['Plank', 3, 45]] },
      { name: 'Full Body B', lines: [['Deadlift', 3, 5], ['Overhead Press', 3, 8], ['Lat Pulldown', 3, 10], ['Bulgarian Split Squat', 2, 10], ['Dumbbell Curl', 2, 12], ['Triceps Pushdown', 2, 12]] },
    ],
    week: [0, null, null, 1, null, null, null],
  },
  {
    key: 'arnold',
    name: 'Arnold Split',
    blurb: '6 days. Chest+back, shoulders+arms, legs.',
    daysPerWeek: 6,
    days: [
      { name: 'Chest & Back', lines: [['Bench Press', 4, 8], ['Pull-Up', 4, 8], ['Incline Dumbbell Press', 3, 10], ['Barbell Row', 3, 10], ['Dumbbell Fly', 3, 12], ['Dumbbell Pullover', 3, 12]] },
      { name: 'Shoulders & Arms', lines: [['Overhead Press', 4, 8], ['Lateral Raise', 4, 12], ['Barbell Curl', 3, 10], ['Skull Crusher', 3, 10], ['Hammer Curl', 3, 12], ['Triceps Pushdown', 3, 12]] },
      { name: 'Legs', lines: [['Squat', 4, 8], ['Romanian Deadlift', 3, 10], ['Leg Press', 3, 12], ['Lying Leg Curl', 3, 12], ['Standing Calf Raise', 4, 15]] },
    ],
    week: [0, 1, 2, 0, 1, 2, null],
  },
  {
    key: 'bro',
    name: 'Bro Split',
    blurb: '5 days. One muscle group per day.',
    daysPerWeek: 5,
    days: [
      { name: 'Chest', lines: [['Bench Press', 4, 8], ['Incline Dumbbell Press', 3, 10], ['Machine Chest Press', 3, 12], ['Cable Fly', 3, 15], ['Chest Dip', 3, 10]] },
      { name: 'Back', lines: [['Deadlift', 3, 5], ['Lat Pulldown', 4, 10], ['Barbell Row', 3, 8], ['Seated Cable Row', 3, 12], ['Face Pull', 3, 15]] },
      { name: 'Shoulders', lines: [['Overhead Press', 4, 8], ['Dumbbell Shoulder Press', 3, 10], ['Lateral Raise', 4, 15], ['Reverse Pec Deck', 3, 15], ['Dumbbell Shrug', 3, 12]] },
      { name: 'Legs', lines: [['Squat', 4, 8], ['Leg Press', 3, 12], ['Romanian Deadlift', 3, 10], ['Leg Extension', 3, 15], ['Lying Leg Curl', 3, 12], ['Standing Calf Raise', 4, 15]] },
      { name: 'Arms', lines: [['Barbell Curl', 4, 10], ['Close-Grip Bench Press', 4, 8], ['Hammer Curl', 3, 12], ['Rope Pushdown', 3, 12], ['Incline Dumbbell Curl', 3, 12], ['Overhead Dumbbell Extension', 3, 12]] },
    ],
    week: [0, 1, 2, 3, 4, null, null],
  },
  {
    key: 'phul',
    name: 'PHUL',
    blurb: '4 days. Two heavy days, two volume days.',
    daysPerWeek: 4,
    days: [
      { name: 'Upper Power', lines: [['Bench Press', 4, 5], ['Barbell Row', 4, 5], ['Overhead Press', 3, 6], ['Weighted Pull-Up', 3, 6], ['Barbell Curl', 3, 8], ['Skull Crusher', 3, 8]] },
      { name: 'Lower Power', lines: [['Squat', 4, 5], ['Deadlift', 3, 5], ['Leg Press', 3, 10], ['Lying Leg Curl', 3, 8], ['Standing Calf Raise', 4, 8]] },
      { name: 'Upper Hypertrophy', lines: [['Incline Dumbbell Press', 4, 10], ['Cable Fly', 3, 12], ['Seated Cable Row', 4, 10], ['Lat Pulldown', 3, 12], ['Lateral Raise', 4, 15], ['Incline Dumbbell Curl', 3, 12], ['Rope Pushdown', 3, 12]] },
      { name: 'Lower Hypertrophy', lines: [['Front Squat', 3, 10], ['Bulgarian Split Squat', 3, 10], ['Leg Extension', 3, 15], ['Seated Leg Curl', 3, 15], ['Seated Calf Raise', 4, 15]] },
    ],
    week: [0, 1, null, 2, 3, null, null],
  },
];

/** A split's workouts, fitted to the equipment (gym exercises swapped, remembered for switching back). */
export function programTemplates(p: Program, gear: Gear = 'gym'): { templates: Template[]; schedule: Schedule } {
  const now = Date.now();
  const lookup = (id: string) => CATALOGUE_BY_ID.get(id);
  const templates = p.days.map((d) => {
    const t: Template = {
      id: uid(),
      name: d.name,
      updatedAt: now,
      items: d.lines.map(([name, sets, reps]) => {
        const ex = CATALOGUE_BY_ID.get(slug(name));
        if (!ex) throw new Error('Program references unknown exercise: ' + name);
        return newItem(ex, sets, reps);
      }),
    };
    return fitTemplate(t, gear, lookup, CATALOGUE)?.t ?? t;
  });
  return {
    templates,
    schedule: { kind: 'weekly', week: p.week.map((i) => (i === null ? null : templates[i].id)), cycle: [], programName: p.name },
  };
}

/** Each day's exercise names as the split would be made with this equipment. */
export function programPreview(p: Program, gear: Gear): { name: string; exercises: string[] }[] {
  return programTemplates(p, gear).templates.map((t) => ({ name: t.name, exercises: t.items.map((i) => CATALOGUE_BY_ID.get(i.exerciseId)?.name ?? i.exerciseId) }));
}

/** Which built-in program fits what the user told us in onboarding. */
export function recommendProgram(days: number | null, exp: Experience | null, goal: Goal | null): Program {
  const d = days ?? 3;
  if (d <= 2) return PROGRAMS.find((p) => p.key === 'full-body-2')!;
  if (d === 3) return PROGRAMS.find((p) => p.key === 'full-body')!;
  if (d === 4) return PROGRAMS.find((p) => p.key === (goal === 'strength' && exp !== 'new' ? 'phul' : 'upper-lower'))!;
  // five days gets a five-day split (it used to get the six-day Push Pull Legs)
  if (d === 5) return PROGRAMS.find((p) => p.key === 'ulppl')!;
  return PROGRAMS.find((p) => p.key === (exp === 'new' ? 'upper-lower' : 'ppl'))!;
}

// ---------- scheduling ----------

export function mondayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export type Today =
  | { kind: 'none' }
  | { kind: 'rest'; next: { templateId: string; dayLabel: string } | null }
  | { kind: 'train'; templateId: string; doneToday: boolean };

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function today(schedule: Schedule, templates: Template[], workouts: Workout[], now = new Date()): Today {
  const alive = new Set(templates.filter((t) => !t.deleted).map((t) => t.id));
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const doneToday = workouts.filter((w) => !w.deleted && w.endedAt && w.startedAt >= startOfDay.getTime());

  if (schedule.kind === 'weekly') {
    const idx = mondayIndex(now);
    const id = schedule.week[idx];
    if (id && alive.has(id)) return { kind: 'train', templateId: id, doneToday: doneToday.some((w) => w.templateId === id) };
    for (let k = 1; k <= 7; k++) {
      const j = (idx + k) % 7;
      const nid = schedule.week[j];
      if (nid && alive.has(nid)) return { kind: 'rest', next: { templateId: nid, dayLabel: k === 1 ? 'Tomorrow' : DAY_NAMES[j] } };
    }
    return { kind: 'none' };
  }
  return { kind: 'none' };
}

export function templateSummary(t: Template, lookup: (id: string) => Exercise | undefined): { sets: number; volumeKg: number | null; minutes: number } {
  let sets = 0;
  let vol = 0;
  let anyWeight = false;
  let secs = 0;
  for (const it of t.items) {
    const ex = lookup(it.exerciseId);
    for (const s of it.sets) {
      sets++;
      if (ex?.mode !== 'time' && s.weight && s.reps) {
        vol += s.weight * s.reps;
        anyWeight = true;
      }
      // ~40 s per working set + the rest after it
      secs += (ex?.mode === 'time' ? s.reps ?? 30 : 40) + it.rest;
    }
  }
  return { sets, volumeKg: anyWeight ? vol : null, minutes: Math.max(5, Math.round(secs / 60 / 5) * 5) };
}

/**
 * The split is always a 7-day week now. Old "rotate in order" plans are laid onto the week,
 * one workout per day from Monday, so nobody loses their plan.
 */
export function normaliseSchedule(sch: any): Schedule {
  const ids = (xs: any) => (Array.isArray(xs) ? xs : []).map((x: any) => (typeof x === 'string' && x ? x : null));
  const name = typeof sch?.programName === 'string' ? sch.programName.slice(0, 60) : null;
  if (sch?.kind === 'cycle') {
    const c = ids(sch.cycle).filter(Boolean).slice(0, 7);
    if (c.length) return { kind: 'weekly', week: Array.from({ length: 7 }, (_, i) => c[i] ?? null), cycle: [], programName: name };
  }
  const week = Array.from({ length: 7 }, (_, i) => ids(sch?.week)[i] ?? null);
  return { kind: week.some(Boolean) || sch?.kind === 'weekly' ? 'weekly' : 'none', week, cycle: [], programName: name };
}

