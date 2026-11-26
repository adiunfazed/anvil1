/**
 * Food log maths and the inputs the photo scanner needs. Pure functions, unit-tested.
 * Every number shown from a photo is an estimate and is labelled as one in the UI.
 */
import { countable } from './records';
import type { Profile, Section, Workout } from './types';

export interface ScannedFood {
  dish: string;
  portion: string;
  confidence: 'high' | 'medium' | 'low';
  note: string;
  /** each item; newer scans also carry its edible grams and values per 100 g (and the reference food it matched) */
  items: { name: string; portion: string; kcal: number; protein: number; carbs: number; fat: number; grams?: number; per100?: { kcal: number; protein: number; carbs: number; fat: number }; ref?: string | null }[];
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodEntry {
  id: string;
  date: string; // YYYY-MM-DD local
  at: number;
  dish: string;
  portion: string;
  /** portion multiplier the user chose (1 = as estimated) */
  factor: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  scanId: string | null;
  /** the daily targets in force when this was logged (so past days keep their own goal) */
  tk?: number | null;
  tp?: number | null;
}

export const PORTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function scaled(f: Pick<ScannedFood, 'kcal' | 'protein' | 'carbs' | 'fat'>, factor: number) {
  return {
    kcal: Math.round((f.kcal * factor) / 5) * 5,
    protein: Math.round(f.protein * factor),
    carbs: Math.round(f.carbs * factor),
    fat: Math.round(f.fat * factor),
  };
}

export function dayTotals(entries: FoodEntry[], date: string) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, count: 0 };
  for (const e of entries) {
    if (e.date !== date) continue;
    t.kcal += e.kcal;
    t.protein += e.protein;
    t.carbs += e.carbs;
    t.fat += e.fat;
    t.count++;
  }
  return t;
}

export interface Targets {
  kcal: number | null;
  protein: number | null;
  /** how the numbers were worked out, shown under them */
  basis: string;
}

/**
 * Daily targets from the profile, using standard formulas (no guessing beyond them):
 *  - protein: g per kg bodyweight by goal (1.8 muscle/strength, 2.0 fat loss, 1.4 general fitness)
 *  - calories: Mifflin-St Jeor resting energy × activity from training days, adjusted for the goal
 * Missing inputs → that target is null and the UI asks for the profile detail instead.
 */
export function targetsFor(p: Profile, now = new Date()): Targets {
  const w = p.weightKg;
  const perKg = p.goal === 'leaner' ? 2.0 : p.goal === 'fitness' ? 1.4 : 1.8;
  const protein = w ? Math.round((w * perKg) / 5) * 5 : null;
  let kcal: number | null = null;
  const age = p.birthYear ? now.getFullYear() - p.birthYear : null;
  if (w && p.heightCm && age && age >= 16 && age <= 90) {
    const sexAdj = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
    const bmr = 10 * w + 6.25 * p.heightCm - 5 * age + sexAdj;
    const days = p.daysPerWeek ?? 3;
    const activity = days <= 2 ? 1.375 : days <= 4 ? 1.55 : 1.725;
    const adj = p.goal === 'muscle' ? 250 : p.goal === 'strength' ? 150 : p.goal === 'leaner' ? -400 : 0;
    kcal = Math.round((bmr * activity + adj) / 50) * 50;
  }
  const basis = [protein ? `protein ${perKg} g per kg` : null, kcal ? 'calories from your height, weight, age and training days' : null].filter(Boolean).join(', ');
  return { kcal, protein, basis: basis ? `Estimated: ${basis}.` : '' };
}

const TRACKED: Section[] = ['Chest', 'Back', 'Lats', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Glutes', 'Calves', 'Core'];

/**
 * Muscle groups with the least training in the last 4 weeks, judged against the weekly sets
 * target. Needs at least 4 finished sessions in that window; otherwise there's no basis.
 */
export function lowVolumeMuscles(ws: Workout[], weeklyTarget: number, now = Date.now()): { list: Section[]; enough: boolean } {
  const from = now - 28 * 86400000;
  const recent = ws.filter((w) => !w.deleted && w.endedAt && w.startedAt >= from && w.startedAt <= now);
  if (recent.length < 4) return { list: [], enough: false };
  const sets = new Map<Section, number>();
  for (const w of recent) for (const i of w.items) sets.set(i.section, (sets.get(i.section) ?? 0) + i.sets.filter(countable).length);
  const perWeek = (s: Section) => (sets.get(s) ?? 0) / 4;
  const list = TRACKED.filter((s) => perWeek(s) < weeklyTarget * 0.5).sort((a, b) => perWeek(a) - perWeek(b)).slice(0, 4);
  return { list, enough: true };
}

// ---------- daily goals and XP ----------

/** XP for food, per day. Earned from the log, recomputed every time (never stored). */
export const FOOD_XP = { logged: 2, protein: 5, kcal: 5 };
/** "Hit" means at least 90% of the protein target, and calories within 10% of the target. */
export const PROTEIN_HIT = 0.9;
export const KCAL_BAND = 0.1;

export interface DayGoal {
  kcal: number | null;
  protein: number | null;
}

/** The targets a day is judged against: the latest snapshot logged that day, else today's. */
export function dayGoal(entries: FoodEntry[], date: string, current: DayGoal): DayGoal {
  let at = -1;
  let g: DayGoal | null = null;
  for (const e of entries) {
    if (e.date !== date || e.at < at) continue;
    if (typeof e.tk === 'number' || typeof e.tp === 'number') {
      at = e.at;
      g = { kcal: typeof e.tk === 'number' ? e.tk : null, protein: typeof e.tp === 'number' ? e.tp : null };
    }
  }
  return g ?? current;
}

export const proteinHit = (v: number, t: number | null) => !!t && v >= t * PROTEIN_HIT;
export const kcalHit = (v: number, t: number | null) => !!t && v > 0 && Math.abs(v - t) <= t * KCAL_BAND;

export interface DayXP {
  date: string;
  logged: number;
  protein: number;
  kcal: number;
  total: number;
}

export function dayXP(entries: FoodEntry[], date: string, current: DayGoal): DayXP {
  const t = dayTotals(entries, date);
  const g = dayGoal(entries, date, current);
  const logged = t.count >= 2 ? FOOD_XP.logged : 0;
  const protein = proteinHit(t.protein, g.protein) ? FOOD_XP.protein : 0;
  const kcal = kcalHit(t.kcal, g.kcal) ? FOOD_XP.kcal : 0;
  return { date, logged, protein, kcal, total: logged + protein + kcal };
}

/** XP from every logged day, oldest first. */
export function foodXP(entries: FoodEntry[], current: DayGoal): { days: DayXP[]; total: number } {
  const dates = [...new Set(entries.map((e) => e.date))].sort();
  const days = dates.map((d) => dayXP(entries, d, current)).filter((d) => d.total > 0);
  return { days, total: days.reduce((a, d) => a + d.total, 0) };
}

function prevKey(date: string): string {
  const d = new Date(date + 'T12:00');
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Days in a row with the protein target hit. Today only adds once it's hit; it never breaks the run. */
export function proteinStreak(entries: FoodEntry[], current: DayGoal, today: string): number {
  const hit = (d: string) => proteinHit(dayTotals(entries, d).protein, dayGoal(entries, d, current).protein);
  let n = hit(today) ? 1 : 0;
  let d = prevKey(today);
  for (let guard = 0; guard < 3700 && hit(d); guard++) {
    n++;
    d = prevKey(d);
  }
  return n;
}
