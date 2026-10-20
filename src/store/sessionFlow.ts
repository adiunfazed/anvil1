/**
 * Where the running session is: warm-up → sets → cool-down. The warm-up and the cool-down are part
 * of every session: sets open after the warm-up, and a session is saved only after its cool-down.
 * Kept per account next to the active session (not on the workout itself, which syncs).
 */
import { useSyncExternalStore } from 'react';
import type { Workout } from '../lib/types';
import { getState, subscribe as subscribeStore } from './store';

export type Stage = 'warmup' | 'sets' | 'cooldown';
export interface Flow {
  workoutId: string;
  stage: Stage;
}

const key = (space = getState().space) => `anvil:${space}:flow`;
let saved: Flow | null = null;
let savedSpace = '';
const ls = new Set<() => void>();
const emit = () => {
  for (const l of ls) l();
};

function load() {
  savedSpace = getState().space;
  try {
    const v = JSON.parse(localStorage.getItem(key()) ?? 'null');
    saved = v && typeof v.workoutId === 'string' && ['warmup', 'sets', 'cooldown'].includes(v.stage) ? v : null;
  } catch {
    saved = null;
  }
  emit();
}

/** The stage for a session. A session nobody has recorded yet starts with its warm-up, unless
 *  sets were already ticked (a session from before this existed, or logged by camera). */
export function flowFor(w: Workout | null): Stage {
  if (!w) return 'sets';
  if (saved && saved.workoutId === w.id) return saved.stage;
  return w.items.some((i) => i.sets.some((s) => s.done)) ? 'sets' : 'warmup';
}

export function setStage(workoutId: string, stage: Stage) {
  saved = { workoutId, stage };
  try {
    localStorage.setItem(key(), JSON.stringify(saved));
  } catch {}
  emit();
}

export function clearFlow() {
  saved = null;
  try {
    localStorage.removeItem(key());
  } catch {}
  emit();
}

let ver = 0;
export function useStage(w: Workout | null): Stage {
  useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => ver,
  );
  return flowFor(w);
}

if (typeof window !== 'undefined') {
  load();
  ls.add(() => ver++);
  subscribeStore(() => {
    if (getState().space !== savedSpace) load();
  });
}
