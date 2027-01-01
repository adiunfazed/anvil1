/** Body measurements: which ones, their sensible ranges (cm), and how they've changed. */
import type { BodyEntry, Unit } from './types';

export type MeasureKey = 'chestCm' | 'armsCm' | 'waistCm' | 'hipsCm' | 'thighsCm';

export const MEASURES: { key: MeasureKey; label: string; lo: number; hi: number }[] = [
  { key: 'chestCm', label: 'Chest', lo: 30, hi: 250 },
  { key: 'armsCm', label: 'Arms', lo: 10, hi: 100 },
  { key: 'waistCm', label: 'Waist', lo: 30, hi: 250 },
  { key: 'hipsCm', label: 'Hips', lo: 30, hi: 250 },
  { key: 'thighsCm', label: 'Thighs', lo: 20, hi: 150 },
];

export const lenUnit = (u: Unit) => (u === 'kg' ? 'cm' : 'in');
export const toLen = (cm: number, u: Unit) => (u === 'kg' ? cm : cm / 2.54);
export const fromLen = (v: number, u: Unit) => (u === 'kg' ? v : v * 2.54);

/** One measurement over time, oldest first. */
export function measureLog(body: BodyEntry[], key: MeasureKey): { date: string; cm: number }[] {
  return body
    .filter((b) => !b.deleted && typeof b[key] === 'number')
    .map((b) => ({ date: b.date, cm: b[key] as number }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Latest value, and the change since the first time it was measured (null with only one). */
export function measureChange(body: BodyEntry[], key: MeasureKey): { latest: { date: string; cm: number }; first: { date: string; cm: number }; change: number | null } | null {
  const log = measureLog(body, key);
  if (!log.length) return null;
  const first = log[0];
  const latest = log[log.length - 1];
  return { latest, first, change: log.length > 1 ? Math.round((latest.cm - first.cm) * 10) / 10 : null };
}
