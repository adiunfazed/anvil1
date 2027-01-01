/** Steps: distance and energy estimates from your height and weight, and how the week went. */

export const DEFAULT_GOAL = 8000;

/** Step length is about 41.5% of height (41.3% for women); a typical value when height isn't set. */
export function strideM(heightCm: number | null, sex: 'male' | 'female' | null): number {
  if (heightCm && heightCm >= 120 && heightCm <= 230) return Math.round(heightCm * (sex === 'female' ? 0.413 : 0.415)) / 100;
  return sex === 'female' ? 0.67 : 0.72;
}

export const stepsKm = (steps: number, stride: number) => (steps * stride) / 1000;

/** Walking costs about 0.04 kcal per step at 70 kg, in proportion to body weight. */
export function stepsKcal(steps: number, weightKg: number | null): number {
  const kg = weightKg && weightKg > 25 && weightKg < 300 ? weightKg : 70;
  return Math.round(steps * 0.04 * (kg / 70));
}

export interface StepDay {
  date: string;
  steps: number;
}

/** Days counted since steps were switched on (days before that aren't zeros, they're unknown). */
export function countedDays(days: StepDay[], sinceDate: string | null): StepDay[] {
  return sinceDate ? days.filter((d) => d.date >= sinceDate) : days;
}

export function weekSummary(days: StepDay[], goal: number, sinceDate: string | null) {
  const week = days.slice(-7);
  const counted = countedDays(week, sinceDate);
  const total = counted.reduce((s, d) => s + d.steps, 0);
  return {
    week,
    total,
    avg: counted.length ? Math.round(total / counted.length) : 0,
    hit: counted.filter((d) => d.steps >= goal).length,
    counted: counted.length,
  };
}

export const fmtSteps = (n: number) => Math.round(n).toLocaleString('en-US');
/** 6.8k */
export const shortSteps = (n: number) => (n < 1000 ? String(Math.round(n)) : n < 10000 ? `${(Math.floor(n / 100) / 10).toFixed(1)}k` : `${Math.floor(n / 1000)}k`);
