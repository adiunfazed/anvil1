import type { Unit } from './types';

export const LB_PER_KG = 2.2046226218;

export function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

/** Sanitise any number on its way into or out of storage. Returns null for garbage. */
export function cleanNum(v: unknown, lo: number, hi: number, step = 0): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  const c = clamp(n, lo, hi);
  if (!(step > 0)) return c;
  // round to the step, without float tails like 98.30000000000001
  const dp = (String(step).split('.')[1] ?? '').length;
  return Number((Math.round(c / step) * step).toFixed(dp));
}

export const LIMITS = {
  weightKg: [0, 1000] as const,
  reps: [0, 1000] as const,
  secs: [0, 3600] as const,
  rest: [0, 900] as const,
  rpe: [1, 10] as const,
};

export function toDisplay(kg: number, unit: Unit): number {
  return unit === 'kg' ? kg : kg * LB_PER_KG;
}
export function fromDisplay(v: number, unit: Unit): number {
  return unit === 'kg' ? v : v / LB_PER_KG;
}

/** Round to sensible display precision: kg to 0.25, lb to 0.5. Strips trailing zeros. */
export function fmtWeight(kg: number, unit: Unit): string {
  const v = toDisplay(kg, unit);
  const step = unit === 'kg' ? 0.25 : 0.5;
  const r = Math.round(v / step) * step;
  return trim(r);
}

/** Bodyweight: 0.1 precision in either unit (scales are that precise; plates aren't). */
export function fmtBody(kg: number, unit: Unit): string {
  return trim(Math.round(toDisplay(kg, unit) * 10) / 10);
}

export function trim(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function other(unit: Unit): Unit {
  return unit === 'kg' ? 'lb' : 'kg';
}

/** Default increment for ± buttons in the display unit. */
export function increment(unit: Unit): number {
  return unit === 'kg' ? 2.5 : 5;
}

export function fmtVolume(kg: number, unit: Unit): string {
  const v = Math.round(toDisplay(kg, unit));
  return v.toLocaleString('en-IN');
}

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function fmtSecs(s: number): string {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}:${String(r).padStart(2, '0')}` : `${m} min`;
}
