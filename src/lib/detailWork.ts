/**
 * Detail work: the small muscles most programs skip, which do a lot for how a physique looks.
 * Each group is a short finisher (about 10 minutes) for the end of any workout, 2–3 times a week.
 * Exercise ids are catalogue ids; sets/reps are standard hypertrophy ranges for small muscles.
 */
import type { Workout } from './types';

export interface DetailExercise {
  id: string; // catalogue id
  sets: number;
  /** what to aim for; reps or seconds for timed holds */
  reps: number;
  /** shown as the target, e.g. "15–20" or "20 s" */
  label: string;
  /** "each side" etc. */
  note?: string;
}

export interface DetailGroup {
  key: string;
  name: string;
  why: string;
  safety?: string;
  exercises: DetailExercise[];
}

export const DETAIL_GROUPS: DetailGroup[] = [
  {
    key: 'neck',
    name: 'Neck',
    why: 'A thicker neck frames your face and shoulders, and it grows with direct training like any other muscle. Almost no one trains it.',
    safety: 'Start with no weight and add it in very small jumps. Move slowly, never jerk the head. Stop if you feel pain, tingling or dizziness.',
    exercises: [
      { id: 'neck-isometric-hold', sets: 2, reps: 20, label: '20 s', note: 'each direction' },
      { id: 'neck-flexion', sets: 2, reps: 15, label: '15–20' },
      { id: 'neck-extension', sets: 2, reps: 15, label: '15–20' },
      { id: 'lateral-neck-flexion', sets: 2, reps: 15, label: '15–20', note: 'each side' },
    ],
  },
  {
    key: 'forearms',
    name: 'Forearms & grip',
    why: 'Forearms are on show more than almost any muscle, and a weak grip caps every pull, row and deadlift.',
    exercises: [
      { id: 'wrist-curl', sets: 3, reps: 15, label: '15–20' },
      { id: 'reverse-wrist-curl', sets: 3, reps: 15, label: '15–20' },
      { id: 'reverse-curl', sets: 2, reps: 12, label: '10–15' },
      { id: 'dead-hang', sets: 2, reps: 30, label: '30–45 s' },
    ],
  },
  {
    key: 'lower-legs',
    name: 'Calves & shins',
    why: 'Calves usually get a few rushed sets at the end. Full range with a pause in the stretch makes the difference, and training the shins balances the lower leg.',
    exercises: [
      { id: 'standing-calf-raise', sets: 3, reps: 12, label: '10–15' },
      { id: 'seated-calf-raise', sets: 2, reps: 15, label: '15–20' },
      { id: 'single-leg-calf-raise', sets: 2, reps: 12, label: '12–15', note: 'each leg, no machine needed' },
      { id: 'tibialis-raise', sets: 2, reps: 20, label: '15–25' },
    ],
  },
  {
    key: 'rear-delts',
    name: 'Rear delts & rotator cuff',
    why: 'The back of the shoulder rounds it out from the side and behind, and a strong rotator cuff keeps shoulders healthy under all the pressing.',
    exercises: [
      { id: 'face-pull', sets: 3, reps: 15, label: '12–20' },
      { id: 'reverse-fly', sets: 3, reps: 15, label: '12–20' },
      { id: 'external-rotation', sets: 2, reps: 12, label: '12–15', note: 'each arm, light' },
      { id: 'y-raise', sets: 2, reps: 12, label: '10–15', note: 'light' },
    ],
  },
  {
    key: 'sides',
    name: 'Obliques & serratus',
    why: 'Strong, defined sides and the serratus, the ridges under the armpit that show when you’re lean. Both are stabilisers that big lifts barely load.',
    exercises: [
      { id: 'side-plank', sets: 2, reps: 30, label: '30–45 s', note: 'each side' },
      { id: 'pallof-press', sets: 2, reps: 12, label: '10–12', note: 'each side' },
      { id: 'push-up-plus', sets: 2, reps: 12, label: '10–15' },
    ],
  },
];

export const DETAIL_BY_KEY = new Map(DETAIL_GROUPS.map((g) => [g.key, g]));

/** When this group was last trained: the latest finished session with a ticked set of any of its exercises. */
export function lastTrained(g: DetailGroup, ws: Workout[]): number | null {
  const ids = new Set(g.exercises.map((e) => e.id));
  let last: number | null = null;
  for (const w of ws) {
    if (w.deleted || !w.endedAt) continue;
    if (w.items.some((i) => ids.has(i.exerciseId) && i.sets.some((s) => s.done))) last = Math.max(last ?? 0, w.startedAt);
  }
  return last;
}

/** "Today", "Yesterday", "5 days ago", "Not trained yet" */
export function sinceLabel(at: number | null, now = Date.now()): string {
  if (at === null) return 'Not trained yet';
  const day = (t: number) => {
    const d = new Date(t);
    d.setHours(12, 0, 0, 0);
    return d.getTime();
  };
  const n = Math.round((day(now) - day(at)) / 864e5);
  return n <= 0 ? 'Trained today' : n === 1 ? 'Trained yesterday' : `Trained ${n} days ago`;
}
