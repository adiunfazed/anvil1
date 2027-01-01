/**
 * Food log and daily targets. Kept on this phone, one log per account (space).
 * Each entry stores the targets in force when it was logged, so changing your goal later
 * doesn't rewrite how past days were judged (or the XP they earned).
 */
import { useSyncExternalStore } from 'react';
import { dayXP, foodXP, targetsFor, type DayGoal, type FoodEntry } from '../lib/nutrition';
import { uid } from '../lib/programs';
import { dayKey } from '../lib/streak';
import type { Profile } from '../lib/types';
import { getState, subscribe as subscribeStore } from './store';

const foodKey = (space = getState().space) => `anvil:${space}:food`;
const tKey = (space = getState().space) => `anvil:${space}:foodTargets`;

let food: FoodEntry[] = [];
let foodSpace = '';
let targetsVer = 0;
const fl = new Set<() => void>();
function emit() {
  for (const l of fl) l();
}

function clean(x: any): FoodEntry | null {
  if (!x || typeof x.id !== 'string' || typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return null;
  const n = (v: any, hi: number) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(hi, Math.round(Number(v)))) : 0);
  return {
    id: x.id,
    date: x.date,
    at: Number.isFinite(Number(x.at)) ? Number(x.at) : Date.parse(x.date + 'T12:00'),
    dish: typeof x.dish === 'string' && x.dish.trim() ? x.dish.trim().slice(0, 60) : 'Food',
    portion: typeof x.portion === 'string' ? x.portion.slice(0, 60) : '',
    factor: Number.isFinite(Number(x.factor)) && Number(x.factor) > 0 ? Number(x.factor) : 1,
    kcal: n(x.kcal, 10000),
    protein: n(x.protein, 1000),
    carbs: n(x.carbs, 2000),
    fat: n(x.fat, 1000),
    scanId: typeof x.scanId === 'string' ? x.scanId : null,
    tk: typeof x.tk === 'number' ? x.tk : null,
    tp: typeof x.tp === 'number' ? x.tp : null,
  };
}

export function readFood(space?: string): FoodEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(foodKey(space)) ?? '[]');
    return Array.isArray(v) ? (v.map(clean).filter(Boolean) as FoodEntry[]) : [];
  } catch {
    return [];
  }
}

function loadFood() {
  foodSpace = getState().space;
  food = readFood();
  emit();
}
function saveFood(next: FoodEntry[]) {
  food = next;
  try {
    localStorage.setItem(foodKey(), JSON.stringify(next.slice(-3000)));
  } catch {}
  emit();
}

export function subscribeFood(l: () => void): () => void {
  fl.add(l);
  return () => fl.delete(l);
}
export function getFood(): FoodEntry[] {
  return food;
}
export function useFood(): FoodEntry[] {
  return useSyncExternalStore(
    (l) => (fl.add(l), () => fl.delete(l)),
    () => food,
  );
}

// ---------- targets ----------

/** Your own daily targets, if you set them (otherwise they're estimated from the profile). */
export function getTargetOverride(space?: string): DayGoal {
  try {
    const v = JSON.parse(localStorage.getItem(tKey(space)) ?? 'null');
    return { kcal: typeof v?.kcal === 'number' ? v.kcal : null, protein: typeof v?.protein === 'number' ? v.protein : null };
  } catch {
    return { kcal: null, protein: null };
  }
}
/** New targets apply from today: today's entries are re-stamped, past days keep theirs. */
export function setTargetOverride(t: DayGoal) {
  try {
    localStorage.setItem(tKey(), JSON.stringify(t));
  } catch {}
  targetsVer++;
  const now = effectiveTargets();
  const today = dayKey(Date.now());
  if (food.some((e) => e.date === today)) saveFood(food.map((e) => (e.date === today ? { ...e, tk: now.kcal, tp: now.protein } : e)));
  else emit();
}

/** The targets in force: your own where set, otherwise the estimate from your profile. */
export function effectiveTargets(p: Profile = getState().profile): DayGoal & { own: boolean; basis: string } {
  const est = targetsFor(p);
  const own = getTargetOverride();
  return { kcal: own.kcal ?? est.kcal, protein: own.protein ?? est.protein, own: own.kcal !== null || own.protein !== null, basis: est.basis };
}

/** Re-renders when the log or your own targets change. */
export function useTargets(p: Profile): ReturnType<typeof effectiveTargets> {
  useSyncExternalStore(
    (l) => (fl.add(l), () => fl.delete(l)),
    () => targetsVer,
  );
  return effectiveTargets(p);
}

// ---------- logging ----------

export interface Logged {
  entry: FoodEntry;
  /** XP this day earned because of this entry (0 when nothing changed) */
  gained: number;
  /** what newly happened: 'protein' | 'kcal' | 'logged' */
  hits: ('protein' | 'kcal' | 'logged')[];
  /** calories went past the target band with this entry */
  overKcal: boolean;
}

export function addFood(e: Omit<FoodEntry, 'id' | 'tk' | 'tp'>): Logged {
  const t = effectiveTargets();
  const before = dayXP(food, e.date, t);
  const entry: FoodEntry = { ...e, id: uid(), tk: t.kcal, tp: t.protein };
  saveFood([...food, entry]);
  const after = dayXP(food, e.date, t);
  const hits: Logged['hits'] = [];
  if (after.protein > before.protein) hits.push('protein');
  if (after.kcal > before.kcal) hits.push('kcal');
  if (after.logged > before.logged) hits.push('logged');
  return { entry, gained: after.total - before.total, hits, overKcal: after.kcal < before.kcal };
}

/** Restore from a backup: adds entries this phone doesn't have yet. Returns how many were added. */
export function importFood(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  const have = new Set(food.map((e) => e.id));
  const add = raw.map(clean).filter((e): e is FoodEntry => !!e && !have.has(e.id));
  if (add.length) saveFood([...food, ...add]);
  return add.length;
}

export function removeFood(id: string) {
  saveFood(food.filter((e) => e.id !== id));
}

/** Put a removed entry back exactly as it was (undo). */
export function restoreFood(e: FoodEntry) {
  if (!food.some((x) => x.id === e.id)) saveFood([...food, e]);
}

/** All food XP earned so far (part of your rank). */
export function foodXPTotal(): number {
  return foodXP(food, effectiveTargets()).total;
}

/** Dishes you've logged before, newest first, one per name (for one-tap re-logging). */
export function recentDishes(entries: FoodEntry[], n = 6): FoodEntry[] {
  const seen = new Set<string>();
  const out: FoodEntry[] = [];
  for (const e of [...entries].sort((a, b) => b.at - a.at)) {
    const k = e.dish.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
    if (out.length >= n) break;
  }
  return out;
}

// ---------- start-up ----------

if (typeof window !== 'undefined') {
  loadFood();
  let profile = getState().profile;
  subscribeStore(() => {
    const st = getState();
    if (st.space !== foodSpace) {
      targetsVer++;
      profile = st.profile;
      loadFood();
    } else if (st.profile !== profile) {
      // profile edits (weight, goal…) change the estimated targets: today follows them
      profile = st.profile;
      const now = effectiveTargets(st.profile);
      const today = dayKey(Date.now());
      if (food.some((e) => e.date === today && (e.tk !== now.kcal || e.tp !== now.protein))) saveFood(food.map((e) => (e.date === today ? { ...e, tk: now.kcal, tp: now.protein } : e)));
    }
  });
  // another tab changed the log
  window.addEventListener('storage', (e) => {
    if (e.key === foodKey()) loadFood();
    if (e.key === tKey()) (targetsVer++, emit());
  });
}
