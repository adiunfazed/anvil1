/** Workout-count milestones: the 10th, 25th, 50th… session that counts (3+ sets, finished). */
import { qualifies } from './streak';
import type { Workout } from './types';

export const MILESTONES = [10, 25, 50, 100, 250, 500, 1000];

const LINES: Record<number, string> = {
  10: 'Ten workouts in. The habit is forming.',
  25: 'You’re someone who trains now.',
  50: 'Fifty sessions. Months of showing up.',
  100: 'Most people never get here.',
  250: 'This is just who you are now.',
  500: 'Rare air. Very few lift this long.',
  1000: 'A thousand sessions. Legendary.',
};

/** Which counted workout this was (1 = the first), or null if it doesn't count. */
export function workoutNumber(ws: Workout[], w: Workout): number | null {
  if (!qualifies(w)) return null;
  return ws.filter((x) => qualifies(x) && (x.startedAt < w.startedAt || (x.startedAt === w.startedAt && x.id <= w.id))).length;
}

/** The milestone this workout reached, with its line, or null. */
export function milestoneOf(ws: Workout[], w: Workout): { n: number; line: string } | null {
  const n = workoutNumber(ws, w);
  return n !== null && MILESTONES.includes(n) ? { n, line: LINES[n] } : null;
}

/** 1 → "1st", 22 → "22nd", 113 → "113th" */
export function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n.toLocaleString('en-IN')}${s}`;
}
