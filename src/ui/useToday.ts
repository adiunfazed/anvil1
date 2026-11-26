/**
 * Today's local date key ("YYYY-MM-DD"), live: it rolls over at 12 AM on its own, and is
 * re-checked whenever the app comes back to the foreground (timers sleep in the background).
 */
import { useSyncExternalStore } from 'react';
import { dayKey } from '../lib/streak';

let cur = dayKey(Date.now());
const ls = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function check() {
  const k = dayKey(Date.now());
  if (k !== cur) {
    cur = k;
    for (const l of ls) l();
  }
  arm();
}

function arm() {
  if (timer) clearTimeout(timer);
  if (!ls.size) return (timer = null);
  const next = new Date();
  next.setHours(24, 0, 1, 0); // just after the next local midnight
  // cap the wait so a clock or time-zone change is picked up within a minute
  timer = setTimeout(check, Math.min(60_000, Math.max(1000, next.getTime() - Date.now())));
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  window.addEventListener('focus', check);
}

export function todayKey(): string {
  check();
  return cur;
}

export function useToday(): string {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      check();
      return () => {
        ls.delete(l);
        if (!ls.size) arm();
      };
    },
    () => cur,
  );
}
