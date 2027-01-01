/**
 * Water and sleep: targets and summaries. Pure functions, unit-tested.
 * Water: about 35 ml per kg of bodyweight a day (a common guideline for active adults), plus
 * 500 ml on a training day for sweat. Sleep: adults need 7–9 hours; most muscle repair happens then.
 */
import { today as todayPlan } from './programs';
import type { Profile, Settings, Template, Workout } from './types';

export interface WaterDay {
  id: string; // 'w-YYYY-MM-DD'
  date: string;
  ml: number;
  at: number;
}

export interface SleepNight {
  id: string; // 's-YYYY-MM-DD'
  /** the morning the night ended (last night's sleep is logged on today's date) */
  date: string;
  hours: number;
  /** when you fell asleep and woke up, minutes after midnight (logged with the clock) */
  bed?: number;
  wake?: number;
  at: number;
}

export interface SavedMeal {
  id: string;
  dish: string;
  portion: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  at: number;
}

/** One glass. */
export const GLASS_ML = 250;
export const SLEEP_MIN = 7;
export const SLEEP_MAX = 9;

/** Daily water target in ml, on a 250 ml step, between 2 and 5 litres. */
export function waterTarget(p: Pick<Profile, 'weightKg'>, trainingDay: boolean): number {
  const base = p.weightKg ? p.weightKg * 35 : 2500;
  const ml = base + (trainingDay ? 500 : 0);
  return Math.min(5000, Math.max(2000, Math.round(ml / GLASS_ML) * GLASS_ML));
}

/** "1.25 L", "750 ml" */
export function fmtWater(ml: number): string {
  if (ml < 1000) return `${ml} ml`;
  return `${(Math.round(ml / 50) * 50 / 1000).toString()} L`;
}

/** "7 h 30 min", "8 h" */
/** Hours asleep from bedtime to waking (minutes after midnight), across midnight if needed. */
export function sleepBetween(bed: number, wake: number): number {
  const m = (((wake - bed) % 1440) + 1440) % 1440;
  return m / 60;
}

/** 23 * 60 + 15 → "11:15 pm" */
export function fmtClock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function fmtSleep(hours: number): string {
  const m = Math.round(hours * 60);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The last `n` dates ending today, oldest first. */
export function lastDays(today: string, n = 7): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

export interface SleepSummary {
  lastNight: number | null;
  /** average of the nights logged in the last 7, or null if fewer than 3 */
  avg: number | null;
  logged: number;
  /** the last 7 nights, oldest first: `date` is the morning it ended (how it's stored), `night` the evening it began (how it's shown) */
  week: { date: string; night: string; hours: number | null }[];
}

/** '2026-11-04' → '2026-11-03' */
export function dayBefore(date: string): string {
  const d = new Date(date + 'T12:00');
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function sleepSummary(nights: SleepNight[], today: string): SleepSummary {
  const by = new Map(nights.map((n) => [n.date, n.hours]));
  const week = lastDays(today, 7).map((date) => ({ date, night: dayBefore(date), hours: by.get(date) ?? null }));
  const got = week.map((w) => w.hours).filter((h): h is number => h !== null);
  return {
    lastNight: by.get(today) ?? null,
    avg: got.length >= 3 ? Math.round((got.reduce((a, h) => a + h, 0) / got.length) * 4) / 4 : null,
    logged: got.length,
    week,
  };
}

/** A training day: the plan says so, or a session was done or started that day. */
export function isTrainingDay(schedule: Settings['schedule'], templates: Template[], workouts: Workout[], active: Workout | null, date: string): boolean {
  const td = todayPlan(schedule, templates.filter((t) => !t.deleted), workouts, new Date(date + 'T12:00'));
  const key = (t: number) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  return td.kind === 'train' || workouts.some((w) => !w.deleted && w.endedAt && key(w.startedAt) === date) || (!!active && key(active.startedAt) === date);
}
