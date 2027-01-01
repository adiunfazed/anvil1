/**
 * Sets per muscle group for a week, for the muscle map (Train → This week). Uses each logged
 * item's section, the same grouping as the weekly sets-per-muscle target. Pure, unit-tested.
 */
import type { Section, Workout } from './types';
import { countable } from './records';

export const MAP_GROUPS: Section[] = ['Chest', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Core', 'Back', 'Lats', 'Glutes', 'Legs', 'Calves'];

export function setsPerGroup(week: Workout[]): Map<Section, number> {
  const m = new Map<Section, number>();
  for (const w of week) for (const i of w.items) {
    const n = i.sets.filter(countable).length;
    if (n && MAP_GROUPS.includes(i.section)) m.set(i.section, (m.get(i.section) ?? 0) + n);
  }
  return m;
}

/** 0 = untouched, 1 = some, 2 = good, 3 = at or over the target. */
export function heatLevel(sets: number, target: number): 0 | 1 | 2 | 3 {
  if (sets <= 0) return 0;
  if (sets >= target) return 3;
  return sets >= target / 2 ? 2 : 1;
}

/** The big group trained least this week (ties: list order), or null before any training. */
export function trainNext(m: Map<Section, number>): Section | null {
  if (![...m.values()].some((n) => n > 0)) return null;
  const big: Section[] = ['Chest', 'Back', 'Lats', 'Shoulders', 'Legs', 'Glutes'];
  return big.reduce((lo, s) => ((m.get(s) ?? 0) < (m.get(lo) ?? 0) ? s : lo), big[0]);
}
