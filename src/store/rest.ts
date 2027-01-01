/**
 * Rest timer. Stored as timestamps (endsAt), never as a counting-down number, so it stays true
 * when the screen sleeps, the tab is throttled, or the app is killed and reopened.
 */
import { useSyncExternalStore } from 'react';

export interface Rest {
  endsAt: number;
  total: number; // seconds
  itemUid: string;
  setUid: string;
  label: string; // what's next, for the notification
  /** why it's longer or shorter than usual ("heavy set"), or null */
  why?: string | null;
  pipped: number; // last pip second played (3,2,1) so each plays once
  alerted: boolean;
}

const KEY = 'anvil:rest';
let rest: Rest | null = (() => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return r && typeof r.endsAt === 'number' && r.endsAt > Date.now() - 60e3 ? r : null;
  } catch {
    return null;
  }
})();
const ls = new Set<() => void>();
function save() {
  try {
    if (rest) localStorage.setItem(KEY, JSON.stringify(rest));
    else localStorage.removeItem(KEY);
  } catch {}
  for (const l of ls) l();
}

export function getRest() {
  return rest;
}
export function startRest(seconds: number, itemUid: string, setUid: string, label: string, why: string | null = null) {
  rest = { endsAt: Date.now() + seconds * 1000, total: seconds, itemUid, setUid, label, why, pipped: 99, alerted: false };
  save();
}
export function setRestLength(seconds: number) {
  if (!rest) return;
  const elapsed = rest.total * 1000 - (rest.endsAt - Date.now());
  rest = { ...rest, total: seconds, endsAt: Date.now() + Math.max(0, seconds * 1000 - elapsed), why: null, pipped: 99, alerted: false };
  save();
}
export function addRest(seconds: number) {
  if (!rest) return;
  rest = { ...rest, endsAt: Math.max(Date.now(), rest.endsAt) + seconds * 1000, total: rest.total + seconds, alerted: false, pipped: 99 };
  save();
}
export function patchRest(p: Partial<Rest>) {
  if (!rest) return;
  rest = { ...rest, ...p };
  save();
}
export function clearRest() {
  rest = null;
  save();
}
export function useRest(): Rest | null {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => rest,
  );
}

/** Re-render every `ms` while `on`. */
export function useNow(on: boolean, ms = 250): number {
  return useSyncExternalStore(
    (l) => {
      if (!on) return () => {};
      const id = setInterval(l, ms);
      return () => clearInterval(id);
    },
    () => (on ? Math.floor(Date.now() / ms) * ms : 0),
  );
}
