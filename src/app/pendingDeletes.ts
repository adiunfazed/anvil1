/**
 * Delete with Undo. A deleted entry disappears at once but is only really
 * deleted a few seconds later, so Undo can bring it back untouched (history,
 * dates and all). Leaving the app inside that window keeps the entry.
 */
import { useSyncExternalStore } from 'react';

export const UNDO_MS = 5000;

const hidden = new Set<string>();
const timers = new Map<string, number>();
const listeners = new Set<() => void>();
let snapshot: ReadonlySet<string> = new Set();

function changed() {
  snapshot = new Set(hidden);
  listeners.forEach((l) => l());
}

/** Hide the entry now; run `commit` after the Undo window unless undone. */
export function scheduleDelete(id: string, commit: () => Promise<void>): void {
  cancelTimer(id);
  hidden.add(id);
  changed();
  timers.set(
    id,
    window.setTimeout(async () => {
      timers.delete(id);
      try {
        await commit();
      } finally {
        hidden.delete(id);
        changed();
      }
    }, UNDO_MS),
  );
}

export function undoDelete(id: string): void {
  cancelTimer(id);
  if (hidden.delete(id)) changed();
}

function cancelTimer(id: string) {
  const t = timers.get(id);
  if (t != null) window.clearTimeout(t);
  timers.delete(id);
}

export function useHiddenEntries(): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => snapshot,
  );
}

/** The list without entries that are waiting to be deleted. */
export function visible<T extends { id: string }>(list: T[], gone: ReadonlySet<string>): T[] {
  return gone.size ? list.filter((e) => !gone.has(e.id)) : list;
}
