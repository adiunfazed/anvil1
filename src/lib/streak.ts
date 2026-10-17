/**
 * The daily streak. Strict on purpose:
 *  - A day counts when you FINISH a session with at least MIN_SETS working sets.
 *  - A training day with no such session ends the streak.
 *  - Rest days in your split are ignored: they neither break the streak nor add to it.
 *    Training on a rest day still counts.
 *  - Today is never a miss while it's still today.
 * Without a split every day is a training day.
 */
import type { Schedule, Workout } from './types';

export const MIN_SETS = 3;

export function dayKey(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Working sets (ticked, not warm-up) in a finished session. */
export function workingSets(w: Workout): number {
  let n = 0;
  for (const i of w.items) for (const s of i.sets) if (s.done && !s.warmup) n++;
  return n;
}

export function qualifies(w: Workout): boolean {
  return !w.deleted && !!w.endedAt && workingSets(w) >= MIN_SETS;
}

/** Day keys that count toward the streak. */
export function trainedDays(ws: Workout[]): Set<string> {
  const s = new Set<string>();
  for (const w of ws) if (qualifies(w)) s.add(dayKey(w.startedAt));
  return s;
}

/** Mon=0 … Sun=6 → is it a planned rest day? Only when a split has at least one training day. */
export function restDays(schedule: Schedule): boolean[] {
  const week = schedule.kind === 'weekly' ? schedule.week : [];
  const any = week.some(Boolean);
  return Array.from({ length: 7 }, (_, i) => any && !week[i]);
}

function monIdx(d: Date) {
  return (d.getDay() + 6) % 7;
}

/** Step back one calendar day at local noon (safe across DST changes). */
function prevDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - 1);
  return x;
}

export type DayState = 'done' | 'rest' | 'missed' | 'today' | 'before';

export interface StreakInfo {
  current: number;
  best: number;
  /** today: done (counted), rest (planned rest, not trained), pending (still to train) */
  today: 'done' | 'rest' | 'pending';
  /** last 14 days, oldest first */
  recent: { key: string; date: number; state: DayState }[];
}

export function streakInfo(ws: Workout[], schedule: Schedule, now = Date.now()): StreakInfo {
  const done = trainedDays(ws);
  const rest = restDays(schedule);
  const first = ws.filter(qualifies).reduce((m, w) => Math.min(m, w.startedAt), Infinity);
  const firstKey = Number.isFinite(first) ? dayKey(first) : null;
  const todayD = new Date(now);
  todayD.setHours(12, 0, 0, 0);
  const tk = dayKey(todayD);
  const todayState: StreakInfo['today'] = done.has(tk) ? 'done' : rest[monIdx(todayD)] ? 'rest' : 'pending';

  // current: walk back from today
  let current = 0;
  if (firstKey) {
    let d = todayD;
    for (let guard = 0; guard < 3700; guard++) {
      const k = dayKey(d);
      if (k < firstKey) break;
      if (done.has(k)) current++;
      else if (k !== tk && !rest[monIdx(d)]) break;
      d = prevDay(d);
    }
  }

  // best: walk forward from the first counted day
  let best = 0;
  if (firstKey) {
    let run = 0;
    const days: Date[] = [];
    let d = todayD;
    for (let guard = 0; guard < 3700; guard++) {
      if (dayKey(d) < firstKey) break;
      days.push(d);
      d = prevDay(d);
    }
    days.reverse();
    for (const x of days) {
      const k = dayKey(x);
      if (done.has(k)) run++;
      else if (k !== tk && !rest[monIdx(x)]) run = 0;
      best = Math.max(best, run);
    }
  }

  const recent: StreakInfo['recent'] = [];
  let d = todayD;
  for (let i = 0; i < 14; i++) {
    const k = dayKey(d);
    const state: DayState = done.has(k) ? 'done' : k === tk ? 'today' : !firstKey || k < firstKey ? 'before' : rest[monIdx(d)] ? 'rest' : 'missed';
    recent.push({ key: k, date: d.getTime(), state: state === 'before' && rest[monIdx(d)] ? 'rest' : state });
    d = prevDay(d);
  }
  recent.reverse();
  return { current, best: Math.max(best, current), today: todayState, recent };
}

