/**
 * Water, sleep and saved meals. Kept on this phone, one log per account (space), like the food
 * log: never synced, included in the JSON backup, moved into the account on first sign-in.
 */
import { useSyncExternalStore } from 'react';
import type { SavedMeal, SleepNight, WaterDay } from '../lib/daily';
import { uid } from '../lib/programs';
import { getState, subscribe as subscribeStore } from './store';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: any, lo: number, hi: number, step = 1) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n / step) * step)) : null;
};

/** A small per-account log in localStorage with a React hook. */
export function makeLog<T extends { id: string }>(name: string, clean: (x: any) => T | null, cap: number) {
  const key = (space = getState().space) => `anvil:${space}:${name}`;
  let items: T[] = [];
  let space = '';
  const ls = new Set<() => void>();
  const emit = () => ls.forEach((l) => l());
  const read = (sp?: string): T[] => {
    try {
      const v = JSON.parse(localStorage.getItem(key(sp)) ?? '[]');
      return Array.isArray(v) ? (v.map(clean).filter(Boolean) as T[]) : [];
    } catch {
      return [];
    }
  };
  const load = () => {
    space = getState().space;
    items = read();
    emit();
  };
  const save = (next: T[]) => {
    items = next.slice(-cap);
    try {
      localStorage.setItem(key(), JSON.stringify(items));
    } catch {}
    emit();
  };
  if (typeof window !== 'undefined') {
    load();
    subscribeStore(() => {
      if (getState().space !== space) load();
    });
    window.addEventListener('storage', (e) => e.key === key() && load());
  }
  return {
    get: () => items,
    subscribe: (l: () => void) => (ls.add(l), () => void ls.delete(l)),
    use: () =>
      useSyncExternalStore(
        (l) => (ls.add(l), () => ls.delete(l)),
        () => items,
      ),
    /** add or replace by id */
    put: (x: T) => save([...items.filter((y) => y.id !== x.id), x]),
    remove: (id: string) => save(items.filter((y) => y.id !== id)),
    /** restore from a backup: adds what this phone doesn't have yet */
    importAll: (raw: unknown): number => {
      if (!Array.isArray(raw)) return 0;
      const have = new Set(items.map((x) => x.id));
      const add = raw.map(clean).filter((x): x is T => !!x && !have.has(x.id));
      if (add.length) save([...items, ...add]);
      return add.length;
    },
  };
}

// ---------- water ----------

const water = makeLog<WaterDay>(
  'water',
  (x) => {
    if (!x || typeof x.date !== 'string' || !DATE.test(x.date)) return null;
    const ml = num(x.ml, 0, 10000);
    return ml === null ? null : { id: 'w-' + x.date, date: x.date, ml, at: Number(x.at) || Date.parse(x.date + 'T12:00') };
  },
  800,
);
export const useWater = water.use;
export const getWater = water.get;
export const subscribeWater = water.subscribe;
export const importWater = water.importAll;
export const waterOn = (days: WaterDay[], date: string) => days.find((d) => d.date === date)?.ml ?? 0;
/** Add (or with a negative amount, take away) water for a day. Never below 0 or above 10 L. */
export function addWater(date: string, ml: number) {
  const next = Math.max(0, Math.min(10000, waterOn(water.get(), date) + ml));
  water.put({ id: 'w-' + date, date, ml: next, at: Date.now() });
  return next;
}

/** Your own daily water target in ml (null = worked out from bodyweight). Per account, on this phone. */
const goalKey = () => `anvil:${getState().space}:waterGoal`;
let goalVer = 0;
const goalLs = new Set<() => void>();
export function getWaterGoal(): number | null {
  try {
    const v = Number(localStorage.getItem(goalKey()));
    return Number.isFinite(v) && v >= 1000 && v <= 6000 ? v : null;
  } catch {
    return null;
  }
}
export function setWaterGoal(ml: number | null) {
  try {
    if (ml === null) localStorage.removeItem(goalKey());
    else localStorage.setItem(goalKey(), String(Math.round(ml / 250) * 250));
  } catch {}
  goalVer++;
  goalLs.forEach((l) => l());
}
export function useWaterGoal(): number | null {
  useSyncExternalStore(
    (l) => (goalLs.add(l), () => goalLs.delete(l)),
    () => goalVer,
  );
  return getWaterGoal();
}

// ---------- sleep ----------

const sleep = makeLog<SleepNight>(
  'sleep',
  (x) => {
    if (!x || typeof x.date !== 'string' || !DATE.test(x.date)) return null;
    const hours = num(x.hours, 0, 16, 0.25);
    if (hours === null) return null;
    const bed = typeof x.bed === 'number' ? num(x.bed, 0, 1425, 15) : null;
    const wake = typeof x.wake === 'number' ? num(x.wake, 0, 1425, 15) : null;
    const times = bed !== null && wake !== null ? { bed, wake } : {};
    return { id: 's-' + x.date, date: x.date, hours, ...times, at: Number(x.at) || Date.parse(x.date + 'T12:00') };
  },
  800,
);
export const useSleep = sleep.use;
export const getSleep = sleep.get;
export const importSleep = sleep.importAll;
export const setSleep = (date: string, hours: number, times?: { bed: number; wake: number }) => sleep.put({ id: 's-' + date, date, hours: Math.round(hours * 4) / 4, ...(times ?? {}), at: Date.now() });
export const clearSleep = (date: string) => sleep.remove('s-' + date);

// ---------- saved meals (favourites) ----------

const meals = makeLog<SavedMeal>(
  'meals',
  (x) => {
    if (!x || typeof x.id !== 'string' || typeof x.dish !== 'string' || !x.dish.trim()) return null;
    const n = (v: any, hi: number) => num(v, 0, hi) ?? 0;
    return { id: x.id, dish: x.dish.trim().slice(0, 60), portion: typeof x.portion === 'string' ? x.portion.slice(0, 60) : '', kcal: n(x.kcal, 10000), protein: n(x.protein, 1000), carbs: n(x.carbs, 2000), fat: n(x.fat, 1000), at: Number(x.at) || Date.now() };
  },
  60,
);
export const useMeals = meals.use;
export const getMeals = meals.get;
export const importMeals = meals.importAll;
const same = (a: { dish: string; kcal: number }, b: { dish: string; kcal: number }) => a.dish.toLowerCase() === b.dish.toLowerCase() && a.kcal === b.kcal;
export const isSaved = (list: SavedMeal[], m: { dish: string; kcal: number }) => list.some((x) => same(x, m));
/** Star or un-star a meal. Returns true when it's now saved. */
export function toggleMeal(m: Omit<SavedMeal, 'id' | 'at'>): boolean {
  const hit = meals.get().find((x) => same(x, m));
  if (hit) {
    meals.remove(hit.id);
    return false;
  }
  meals.put({ ...m, id: uid(), at: Date.now() });
  return true;
}
