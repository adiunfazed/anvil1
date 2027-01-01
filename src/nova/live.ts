/**
 * Nova's wiring to the rest of the app: screens report what just happened (an entry saved, a
 * status changed) and Nova reacts. Plus Nova's per-device settings. Nothing here leaves the device.
 */
import type { EntryStatus } from '../data/types';

export type NovaEvent =
  | { type: 'entry-created'; name: string; item: string; returning: boolean }
  | { type: 'entry-saved' }
  | {
      type: 'status';
      id: string;
      name: string;
      item: string;
      status: EntryStatus;
    }
  | { type: 'whatsapp'; name: string }
  | { type: 'deleted' }
  | { type: 'paid' }
  | { type: 'failed' }
  | { type: 'search-empty' }
  | { type: 'open' }
  | { type: 'tour' }
  | { type: 'tour-open' }
  | { type: 'tour-done'; finished: boolean; lang: 'hi' | 'en' };

type Listener = (e: NovaEvent) => void;
const listeners = new Set<Listener>();

export function novaEmit(e: NovaEvent) {
  for (const l of listeners) {
    try {
      l(e);
    } catch {
      // a reaction must never break the screen that reported it
    }
  }
}

export function onNova(l: Listener) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

// ---------- per-device settings ----------

const KEY = 'rupya:nova';

interface Stored {
  on?: boolean;
  side?: 'left' | 'right';
  lift?: number; // px above the bottom spot
  tours?: string[]; // uids that finished or skipped the tour
  said?: Record<string, string>; // tip id → day it was shown
  tickled?: boolean;
  lang?: 'hi' | 'en';
  muted?: boolean;
}

function read(): Stored {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Stored) : {};
  } catch {
    return {};
  }
}
function write(patch: Partial<Stored>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    // private mode or storage full: Nova still works, it just won't remember
  }
  for (const l of prefListeners) l();
}
const prefListeners = new Set<() => void>();
export function onPrefs(l: () => void) {
  prefListeners.add(l);
  return () => void prefListeners.delete(l);
}

export const novaOn = () => read().on !== false;
export const setNovaOn = (on: boolean) => write({ on });

export function novaSpot(): { side: 'left' | 'right'; lift: number } {
  const s = read();
  const lift = typeof s.lift === 'number' && Number.isFinite(s.lift) ? Math.max(0, Math.min(2000, s.lift)) : 0;
  return { side: s.side === 'left' ? 'left' : 'right', lift };
}
export const setNovaSpot = (side: 'left' | 'right', lift: number) => write({ side, lift: Math.round(lift) });

// The app tour runs once per device. (Earlier versions remembered it per account in `tours`;
// anyone who saw it then counts as having seen it.)
const TOUR_KEY = 'rupya:tour';
export function tourSeen(): boolean {
  try {
    if (localStorage.getItem(TOUR_KEY) === 'done') return true;
  } catch {
    return true; // no storage: never nag
  }
  return (read().tours ?? []).length > 0;
}
export function markTourSeen() {
  try {
    localStorage.setItem(TOUR_KEY, 'done');
  } catch {
    // private mode: it may show again next time, which is harmless
  }
}

const day = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
/** Each tip pops up on its own at most once a day. */
export const saidToday = (id: string) => read().said?.[id] === day();
export function markSaid(id: string) {
  const today = day();
  const said = Object.fromEntries(Object.entries(read().said ?? {}).filter(([, d]) => d === today));
  said[id] = today;
  write({ said });
}

/** The language the user picked for Nova's tour, if any. */
export const novaLang = (): 'hi' | 'en' | null => {
  const l = read().lang;
  return l === 'hi' || l === 'en' ? l : null;
};
export const setNovaLang = (lang: 'hi' | 'en') => write({ lang });
export const novaMuted = () => read().muted === true;
export const setNovaMuted = (muted: boolean) => write({ muted });

export const wasTickled = () => read().tickled === true;
export const setTickled = () => write({ tickled: true });

/** Late at night Nova dozes (11 pm to 5 am, your time) until you need it. */
export const nightNow = (d = new Date()) => d.getHours() >= 23 || d.getHours() < 5;
