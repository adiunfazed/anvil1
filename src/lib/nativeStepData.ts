import type { StepDay } from './stepsMath';

/** Validate and normalize native daily totals before they reach UI or persistence. */
export function normalizeNativeStepDays(input: unknown): StepDay[] {
  if (!Array.isArray(input)) return [];
  const byDate = new Map<string, number>();
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { date?: unknown; steps?: unknown };
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
    const steps = Number(row.steps);
    if (!Number.isFinite(steps) || steps < 0 || steps > 250000) continue;
    byDate.set(row.date, Math.round(steps));
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, steps]) => ({ date, steps }));
}
