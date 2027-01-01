/**
 * Cardio log: one entry per cardio block done after a workout (or on its own). Kept on this phone,
 * one log per account, like the stretch log in store/recovery.
 */
import { useSyncExternalStore } from 'react';
import { uid } from '../lib/programs';
import { getState, subscribe as subscribeStore } from './store';

export type CardioFormat = 'open' | 'steady' | 'intervals';
export interface CardioEntry {
  id: string;
  at: number; // when it finished
  seconds: number;
  activity: string; // a label the person picked ("Cycle"), or "Cardio"
  format: CardioFormat;
  workoutId: string | null;
}

const key = (space = getState().space) => `anvil:${space}:cardio`;
let log: CardioEntry[] = [];
let logSpace = '';
const ls = new Set<() => void>();

function clean(x: any): CardioEntry | null {
  if (!x || typeof x.id !== 'string') return null;
  const at = Number(x.at);
  const seconds = Number(x.seconds);
  if (!Number.isFinite(at) || !Number.isFinite(seconds)) return null;
  return {
    id: x.id,
    at,
    seconds: Math.max(0, Math.min(6 * 3600, Math.round(seconds))),
    activity: typeof x.activity === 'string' ? x.activity.slice(0, 30) : 'Cardio',
    format: x.format === 'steady' || x.format === 'intervals' ? x.format : 'open',
    workoutId: typeof x.workoutId === 'string' ? x.workoutId : null,
  };
}

function load() {
  logSpace = getState().space;
  try {
    const v = JSON.parse(localStorage.getItem(key()) ?? '[]');
    log = Array.isArray(v) ? (v.map(clean).filter(Boolean) as CardioEntry[]) : [];
  } catch {
    log = [];
  }
  for (const l of ls) l();
}

subscribeStore(() => {
  if (getState().space !== logSpace) load();
});
load();

export function addCardio(e: Omit<CardioEntry, 'id'>) {
  log = [...log, { ...e, id: uid() }].slice(-2000);
  try {
    localStorage.setItem(key(), JSON.stringify(log));
  } catch {}
  for (const l of ls) l();
}

export function useCardio(): CardioEntry[] {
  return useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => log,
  );
}

/** The cardio done after a given session, if any. */
export const cardioAfter = (all: CardioEntry[], workoutId: string) => all.filter((e) => e.workoutId === workoutId);
