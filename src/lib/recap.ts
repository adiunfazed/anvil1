/**
 * The weekly recap: one week's sessions, total lifted (and change on the week before), new
 * records and the standout record. Pure, unit-tested.
 */
import { sessionsInWeek, weekStart, workoutVolume } from './history';
import { buildRecords, type RecordEntry } from './records';
import type { Workout } from './types';

export interface Recap {
  start: number; // the week's Monday, 00:00 local
  sessions: number;
  volume: number; // kg
  change: number | null; // fraction vs the week before; null when that week had nothing
  prs: number;
  best: RecordEntry | null;
}

export function weekRecap(ws: Workout[], anyTimeInWeek: number): Recap {
  const start = weekStart(anyTimeInWeek);
  const week = sessionsInWeek(ws, start + 36e5);
  const before = sessionsInWeek(ws, start - 3 * 864e5);
  const volume = week.reduce((a, w) => a + workoutVolume(w), 0);
  const prevVol = before.reduce((a, w) => a + workoutVolume(w), 0);
  const ids = new Set(week.map((w) => w.id));
  const prs = buildRecords(ws).history.filter((e) => e.prev && ids.has(e.entry.workoutId));
  const best = prs.reduce<RecordEntry | null>((b, e) => (!b || e.entry.weight * (1 + e.entry.reps / 30) > b.weight * (1 + b.reps / 30) ? e.entry : b), null);
  return { start, sessions: week.length, volume, change: prevVol > 0 ? (volume - prevVol) / prevVol : null, prs: prs.length, best };
}

/** Which week to recap now: this week from Sunday 6 pm, otherwise last week. */
export function recapWeekFor(now: Date): number {
  const sundayEvening = now.getDay() === 0 && now.getHours() >= 18;
  return weekStart(sundayEvening ? now.getTime() : now.getTime() - 7 * 864e5);
}
