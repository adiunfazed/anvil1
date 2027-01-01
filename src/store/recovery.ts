/**
 * Cool-down log: one entry per finished stretch session. Kept on this phone, one log per account
 * (like the food log). Used for the reminder ("you haven't stretched after this workout") and XP.
 */
import { useSyncExternalStore } from 'react';
import { uid } from '../lib/programs';
import { STRETCH_XP, type CooldownMode } from '../lib/stretches';
import { getState, subscribe as subscribeStore } from './store';

export interface StretchEntry {
  id: string;
  date: string; // YYYY-MM-DD local
  at: number; // when it finished
  mode: CooldownMode;
  seconds: number; // seconds actually held
  workoutId: string | null; // the session it followed, if any
}

const key = (space = getState().space) => `anvil:${space}:stretch`;
let log: StretchEntry[] = [];
let logSpace = '';
const ls = new Set<() => void>();
const emit = () => {
  for (const l of ls) l();
};

function clean(x: any): StretchEntry | null {
  if (!x || typeof x.id !== 'string' || typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return null;
  const at = Number(x.at);
  const seconds = Number(x.seconds);
  return {
    id: x.id,
    date: x.date,
    at: Number.isFinite(at) ? at : Date.parse(x.date + 'T12:00'),
    mode: x.mode === 'full' ? 'full' : 'quick',
    seconds: Number.isFinite(seconds) ? Math.max(0, Math.min(7200, Math.round(seconds))) : 0,
    workoutId: typeof x.workoutId === 'string' ? x.workoutId : null,
  };
}

export function readStretches(space?: string): StretchEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(space)) ?? '[]');
    return Array.isArray(v) ? (v.map(clean).filter(Boolean) as StretchEntry[]) : [];
  } catch {
    return [];
  }
}
function load() {
  logSpace = getState().space;
  log = readStretches();
  emit();
}
function save(next: StretchEntry[]) {
  log = next;
  try {
    localStorage.setItem(key(), JSON.stringify(next.slice(-2000)));
  } catch {}
  emit();
}

export function getStretches(): StretchEntry[] {
  return log;
}
export function useStretches(): StretchEntry[] {
  return useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => log,
  );
}

export function addStretch(e: Omit<StretchEntry, 'id'>): StretchEntry {
  const entry = { ...e, id: uid() };
  save([...log, entry]);
  return entry;
}

/** Restore from a backup: adds entries this phone doesn't have yet. */
export function importStretches(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  const have = new Set(log.map((e) => e.id));
  const add = raw.map(clean).filter((e): e is StretchEntry => !!e && !have.has(e.id));
  if (add.length) save([...log, ...add]);
  return add.length;
}

/** XP: STRETCH_XP for each day with a finished cool-down (one per day). Recomputed every time. */
export function stretchXP(entries: StretchEntry[]): { days: string[]; total: number } {
  const days = [...new Set(entries.map((e) => e.date))].sort();
  return { days, total: days.length * STRETCH_XP };
}
export const stretchXPTotal = () => stretchXP(log).total;

/** Has this session been followed by a cool-down? (any cool-down that started after it ended) */
export function stretchedAfter(entries: StretchEntry[], w: { id: string; endedAt: number | null }): boolean {
  return entries.some((e) => e.workoutId === w.id || (w.endedAt !== null && e.at >= w.endedAt));
}

if (typeof window !== 'undefined') {
  load();
  subscribeStore(() => {
    if (getState().space !== logSpace) load();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === key()) load();
  });
}
