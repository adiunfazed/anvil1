/** Changing equipment: saves it and re-fits every saved workout (switching back restores them). */
import { CATALOGUE } from '../lib/catalogue';
import { fitTemplate, GEAR_TITLE } from '../lib/gear';
import type { Exercise, Gear } from '../lib/types';
import { alive, getState, lookupExercise, putDoc, saveSettings, useStore } from './store';

/** Every exercise the app can suggest: the catalogue plus your own. */
export function exercisePool(): Exercise[] {
  return [...CATALOGUE, ...getState().exercises.filter((e) => !(e as { deleted?: boolean }).deleted)];
}

export function useGear(): Gear {
  return useStore((s) => s.settings.gear);
}

/** Set the equipment and re-fit saved workouts. Returns a short line saying what changed. */
export function setGear(gear: Gear): string {
  const st = getState();
  if (st.settings.gear !== gear) saveSettings({ gear });
  const pool = exercisePool();
  let swapped = 0;
  let restored = 0;
  let workouts = 0;
  for (const t of alive(st.templates)) {
    const r = fitTemplate(t, gear, lookupExercise, pool);
    if (!r) continue;
    putDoc('templates', r.t);
    swapped += r.swapped;
    restored += r.restored;
    if (r.swapped || r.restored) workouts++;
  }
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  if (swapped && restored) return `${GEAR_TITLE[gear]} · ${n(swapped, 'exercise')} swapped, ${restored} put back`;
  if (swapped) return `${GEAR_TITLE[gear]} · ${n(swapped, 'exercise')} in ${n(workouts, 'workout')} swapped for ones you can do`;
  if (restored) return `${GEAR_TITLE[gear]} · ${n(restored, 'exercise')} put back in ${n(workouts, 'workout')}`;
  return GEAR_TITLE[gear];
}
