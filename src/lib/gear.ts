/**
 * Equipment. The user says once what they can train with (a full gym, dumbbells at home, or
 * bodyweight only) and everything that suggests an exercise follows it: the exercise picker,
 * Replace, ready-made splits, Detail work and Spotr. Changing it re-fits saved workouts, and
 * switching back restores exactly what was there (TemplateItem.orig).
 */
import { similarExercises, slug } from './catalogue';
import type { Exercise, Gear, Template, TemplateItem } from './types';

export const GEARS: { key: Gear; title: string; detail: string }[] = [
  { key: 'gym', title: 'Full gym', detail: 'Barbells, machines, cables and dumbbells' },
  { key: 'home', title: 'Dumbbells at home', detail: 'Dumbbells and your bodyweight' },
  { key: 'body', title: 'Bodyweight only', detail: 'No equipment. A pull-up bar helps.' },
];
export const GEAR_TITLE: Record<Gear, string> = { gym: 'Full gym', home: 'Dumbbells at home', body: 'Bodyweight only' };

/** Bodyweight moves that still need gym kit (a hyper bench, ropes, a dip belt, a plate…). */
export const GYM_ONLY = new Set(['Back Extension', '45° Hip Extension', 'Battle Ropes', 'Wall Ball', 'Medicine Ball Slam', 'Weighted Dip', 'Weighted Pull-Up'].map(slug));
/** …and ones that need a weight or a small tool, fine with kit at home but not with none. */
const NEEDS_KIT = new Set(['Weighted Plank', 'Ab Wheel Rollout'].map(slug));

/** Can this exercise be done with this equipment? Your own exercises always can. */
export function gearAllows(ex: Exercise, gear: Gear): boolean {
  if (gear === 'gym' || ex.custom) return true;
  if (GYM_ONLY.has(ex.id)) return false;
  if (ex.equipment === 'bodyweight') return gear === 'home' || !NEEDS_KIT.has(ex.id);
  return gear === 'home' && ex.equipment === 'dumbbell';
}

/**
 * Hand-picked stand-ins for the big lifts, best first: the same movement with dumbbells, then
 * with bodyweight. Anything not listed falls back to the closest match by muscle.
 */
const PREFER_ROWS: [string[], string[]][] = [
  [['Bench Press', 'Paused Bench Press', 'Floor Press', 'Decline Bench Press', 'Machine Chest Press', 'Smith Machine Bench Press'], ['Dumbbell Bench Press', 'Push-Up']],
  [['Incline Bench Press', 'Incline Machine Press', 'Smith Machine Incline Press', 'Landmine Press'], ['Incline Dumbbell Press', 'Decline Push-Up']],
  [['Close-Grip Bench Press', 'JM Press'], ['Tate Press', 'Diamond Push-Up']],
  [['Cable Fly', 'Pec Deck', 'High-to-Low Cable Fly'], ['Dumbbell Fly', 'Push-Up']],
  [['Low-to-High Cable Fly'], ['Incline Dumbbell Fly', 'Decline Push-Up']],
  [['Deadlift', 'Trap Bar Deadlift', 'Sumo Deadlift', 'Kettlebell Deadlift', 'Romanian Deadlift', 'Stiff-Leg Deadlift'], ['Dumbbell Romanian Deadlift', 'Single-Leg Hip Thrust', 'Glute Bridge']],
  [['Lying Leg Curl', 'Seated Leg Curl', 'Standing Leg Curl'], ['Single-Leg Romanian Deadlift', 'Glute Bridge']],
  [['Barbell Row', 'Pendlay Row', 'T-Bar Row', 'Seated Cable Row', 'Machine Row', 'Meadows Row', 'Kettlebell Row', 'Single-Arm Cable Row', 'Wide-Grip Cable Row'], ['Dumbbell Row', 'Chest-Supported Row', 'Inverted Row']],
  [['Lat Pulldown', 'Machine Pulldown', 'Assisted Pull-Up', 'Weighted Pull-Up', 'Single-Arm Lat Pulldown'], ['Pull-Up', 'Chin-Up', 'Inverted Row']],
  [['Close-Grip Lat Pulldown', 'Reverse-Grip Lat Pulldown'], ['Chin-Up', 'Pull-Up', 'Inverted Row']],
  [['Straight-Arm Pulldown'], ['Dumbbell Pullover', 'Pull-Up']],
  [['Overhead Press', 'Seated Barbell Press', 'Push Press', 'Machine Shoulder Press', 'Smith Machine Shoulder Press', 'Kettlebell Press', 'Z Press', 'Bradford Press'], ['Dumbbell Shoulder Press', 'Pike Push-Up']],
  [['Upright Row', 'Cable Upright Row'], ['Lateral Raise', 'Pike Push-Up']],
  [['Face Pull', 'Rear Delt Cable Fly'], ['Reverse Fly', 'Inverted Row']],
  [['Triceps Pushdown', 'Rope Pushdown', 'Reverse-Grip Pushdown', 'Cable Kickback', 'Machine Triceps Extension'], ['Triceps Kickback', 'Diamond Push-Up', 'Bench Dip']],
  [['Overhead Cable Extension'], ['Overhead Dumbbell Extension', 'Bench Dip']],
  [['Skull Crusher'], ['Dumbbell Skull Crusher', 'Diamond Push-Up']],
  [['Squat', 'Low-Bar Squat', 'Pause Squat', 'Box Squat', 'Safety Bar Squat', 'Smith Machine Squat', 'Hack Squat', 'Belt Squat', 'Pendulum Squat', 'Front Squat', 'Kettlebell Goblet Squat'], ['Goblet Squat', 'Bodyweight Squat']],
  [['Leg Press', 'Single-Leg Press'], ['Bulgarian Split Squat', 'Lunge']],
  [['Leg Extension', 'Single-Leg Extension'], ['Split Squat', 'Sissy Squat']],
  [['Hip Thrust', 'Machine Hip Thrust', 'Barbell Glute Bridge', 'Cable Kickback (Glute)'], ['Single-Leg Hip Thrust', 'Glute Bridge']],
  [['Standing Calf Raise', 'Seated Calf Raise', 'Leg Press Calf Raise', 'Smith Machine Calf Raise', 'Donkey Calf Raise'], ['Single-Leg Calf Raise', 'Bodyweight Calf Raise']],
  [['Barbell Shrug'], ['Dumbbell Shrug']],
  [['Barbell Curl'], ['Dumbbell Curl', 'Chin-Up']],
  [['Lateral Raise'], ['Pike Push-Up']],
];
export const PREFER = new Map<string, string[]>(PREFER_ROWS.flatMap(([from, to]) => from.map((f) => [slug(f), to.map(slug)] as [string, string[]])));

/** "Biceps (long head)" → "biceps" */
const muscle = (m: string) => m.toLowerCase().replace(/\s*\(.*\)\s*/g, '').trim();

/**
 * The closest exercise this equipment allows: the same movement or main muscle first (as for
 * Replace), then anything that works that muscle, then anything in the same muscle group.
 * Never one already in `have`. Null only when nothing at all fits.
 */
export function substitute(ex: Exercise, gear: Gear, pool: Exercise[], have: Set<string>): Exercise | null {
  if (gearAllows(ex, gear)) return ex;
  const ok = pool.filter((e) => e.id !== ex.id && !have.has(e.id) && gearAllows(e, gear));
  for (const id of PREFER.get(ex.id) ?? []) {
    const e = ok.find((x) => x.id === id);
    if (e) return e;
  }
  const near = similarExercises(ex, ok, have, 1)[0];
  if (near) return near;
  const main = ex.muscles[0] ? muscle(ex.muscles[0]) : '';
  const works = ok.filter((e) => e.mode === ex.mode && main && e.muscles.some((m) => muscle(m) === main));
  if (works.length) return works.sort((a, b) => Number(b.section === ex.section) - Number(a.section === ex.section) || a.name.localeCompare(b.name))[0];
  const mine = new Set(ex.muscles.map(muscle));
  const any = ok
    .filter((e) => e.section === ex.section || e.muscles.some((m) => mine.has(muscle(m))))
    .sort((a, b) => Number(b.mode === ex.mode) - Number(a.mode === ex.mode) || Number(b.section === ex.section) - Number(a.section === ex.section) || a.name.localeCompare(b.name))[0];
  if (any) return any;
  // everything that fits is already in the workout: doing one of them twice beats an exercise you can't do
  return have.size ? substitute(ex, gear, pool, new Set()) : null;
}

/**
 * Re-fit one saved workout to the equipment. Items swapped earlier come back to their original
 * when it's allowed again (only if the stand-in is still there); items the equipment rules out
 * are swapped, keeping sets and reps, with planned weights cleared (the session fills them from
 * your last time on the new exercise). Returns null when nothing changes.
 */
export function fitTemplate(t: Template, gear: Gear, lookup: (id: string) => Exercise | undefined, pool: Exercise[]): { t: Template; swapped: number; restored: number } | null {
  let swapped = 0;
  let restored = 0;
  const have = new Set(t.items.map((i) => i.exerciseId));
  const items = t.items.map((item): TemplateItem => {
    let it = item;
    // 1. back to the original?
    if (it.orig && it.exerciseId !== it.orig.sub) {
      // changed by hand since the swap: that choice stands, forget the original (and still check it below)
      const { orig: _drop, ...rest } = it;
      it = rest;
    }
    if (it.orig) {
      const o = lookup(it.orig.id);
      // every swapped item goes back, so a workout that had an exercise twice gets both back
      if (o && gearAllows(o, gear)) {
        restored++;
        have.delete(it.exerciseId);
        have.add(o.id);
        const { orig, ...plain } = it;
        return { ...plain, exerciseId: o.id, rest: orig.rest, sets: plain.sets.map((s, i) => ({ ...s, weight: orig.w[i] ?? null })) };
      }
    }
    // 2. ruled out now? swap it
    const cur = lookup(it.exerciseId);
    if (!cur || gearAllows(cur, gear)) return it;
    const base = it.orig ? lookup(it.orig.id) ?? cur : cur;
    have.delete(it.exerciseId);
    const sub = substitute(base, gear, pool, have) ?? (base !== cur ? substitute(cur, gear, pool, have) : null);
    if (!sub) {
      have.add(it.exerciseId);
      return it;
    }
    swapped++;
    have.add(sub.id);
    const orig = it.orig ? { ...it.orig, sub: sub.id } : { id: it.exerciseId, sub: sub.id, w: it.sets.map((s) => s.weight), rest: it.rest };
    return { ...it, exerciseId: sub.id, rest: sub.rest || it.rest, sets: it.sets.map((s) => ({ ...s, weight: null })), orig };
  });
  const changed = swapped || restored || items.some((x, i) => x !== t.items[i]);
  return changed ? { t: { ...t, items }, swapped, restored } : null;
}
