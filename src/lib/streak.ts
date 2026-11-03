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

export type DayState = 'done' | 'rest' | 'missed' | 'shield' | 'today' | 'before';

/** Streak shields: one is earned by every week with all its planned training days done. */
export const SHIELD_MAX = 2;
/** …or bought with XP when you have none. */
export const SHIELD_COST = 150;

export interface StreakInfo {
  current: number;
  best: number;
  /** today: done (counted), rest (planned rest, not trained), pending (still to train) */
  today: 'done' | 'rest' | 'pending';
  /** last 14 days, oldest first */
  recent: { key: string; date: number; state: DayState }[];
  /** shields held now (0..SHIELD_MAX) */
  shields: number;
  /** days a shield covered, oldest first */
  shielded: string[];
  /** perfect weeks so far (each earned a shield, unless 2 were already held) */
  perfectWeeks: number;
}

/**
 * Walk forward from the first counted day to today. Each day:
 *  1. Monday: last week was perfect (every planned training day done, at least one) → +1 shield,
 *     up to SHIELD_MAX. Shields bought that day are added too (always: XP was paid for them).
 *  2. Trained → the streak grows. Planned rest, or today → nothing changes.
 *     A missed training day uses a shield if there is a streak to protect, otherwise it ends it.
 * Everything comes from the logs and the purchase times, so every device gets the same answer.
 */
export function streakInfo(ws: Workout[], schedule: Schedule, now = Date.now(), buys: number[] = []): StreakInfo {
  const done = trainedDays(ws);
  const rest = restDays(schedule);
  const first = ws.filter(qualifies).reduce((m, w) => Math.min(m, w.startedAt), Infinity);
  const firstKey = Number.isFinite(first) ? dayKey(first) : null;
  const todayD = new Date(now);
  todayD.setHours(12, 0, 0, 0);
  const tk = dayKey(todayD);
  const todayState: StreakInfo['today'] = done.has(tk) ? 'done' : rest[monIdx(todayD)] ? 'rest' : 'pending';
  const buyDays = buys.map((b) => dayKey(b)).sort();

  let current = 0;
  let best = 0;
  let bank = 0;
  let perfectWeeks = 0;
  const shielded: string[] = [];
  if (firstKey) {
    const days: Date[] = [];
    let d = todayD;
    for (let guard = 0; guard < 3700; guard++) {
      if (dayKey(d) < firstKey) break;
      days.push(d);
      d = prevDay(d);
    }
    days.reverse();
    let bi = 0;
    // shields bought before the first counted day are there from the start
    while (bi < buyDays.length && buyDays[bi] < firstKey) bank++, bi++;
    let run = 0;
    for (let i = 0; i < days.length; i++) {
      const x = days[i];
      const k = dayKey(x);
      if (monIdx(x) === 0 && i > 0 && perfectWeek(x, done, rest)) {
        perfectWeeks++;
        if (bank < SHIELD_MAX) bank++; // earned ones stop at SHIELD_MAX
      }
      // a bought shield is always added: XP was spent on it
      while (bi < buyDays.length && buyDays[bi] <= k) bank++, bi++;
      if (done.has(k)) run++;
      else if (k !== tk && !rest[monIdx(x)]) {
        if (run > 0 && bank > 0) {
          bank--;
          shielded.push(k);
        } else run = 0;
      }
      best = Math.max(best, run);
    }
    current = run;
  } else bank = buyDays.length;

  const cover = new Set(shielded);
  const recent: StreakInfo['recent'] = [];
  let d = todayD;
  for (let i = 0; i < 14; i++) {
    const k = dayKey(d);
    const state: DayState = done.has(k) ? 'done' : k === tk ? 'today' : !firstKey || k < firstKey ? 'before' : rest[monIdx(d)] ? 'rest' : cover.has(k) ? 'shield' : 'missed';
    recent.push({ key: k, date: d.getTime(), state: state === 'before' && rest[monIdx(d)] ? 'rest' : state });
    d = prevDay(d);
  }
  recent.reverse();
  return { current, best: Math.max(best, current), today: todayState, recent, shields: bank, shielded, perfectWeeks };
}

/** The Monday–Sunday week before `monday`, with every planned training day trained (and at least one). */
function perfectWeek(monday: Date, done: Set<string>, rest: boolean[]): boolean {
  let planned = 0;
  let x = monday;
  for (let d = 0; d < 7; d++) {
    x = prevDay(x);
    if (rest[monIdx(x)]) continue;
    planned++;
    if (!done.has(dayKey(x))) return false;
  }
  return planned > 0;
}

/** XP spent on shields bought before `before` (all of them by default). */
export function shieldSpend(buys: number[], before = Infinity): number {
  return buys.filter((b) => b < before).length * SHIELD_COST;
}
