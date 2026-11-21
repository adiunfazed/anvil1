/**
 * Daily quest: one small goal a day, worth QUEST_XP when it's done that day. A new one comes at
 * midnight.
 *
 * Like all XP it's worked out from the logs every time and never stored. A day's quest is picked
 * from your split and what you logged before that day, so it never changes during the day, and
 * every device with the same history picks the same one:
 *  - A training day in your split (or, with no split, every other day) gets a training quest that
 *    rotates: finish a workout, do your usual number of working sets, or beat a personal record
 *    (the last two once you have 3 or more sessions).
 *  - A rest day gets a recovery or food quest that rotates: a cool-down or mobility session, and
 *    hitting your protein target if you log food (logging 2 meals if you don't yet).
 * Food and cool-downs are logged on the phone, so (as with their own XP) those quests count what
 * this phone has. Like the streak, rest days follow your split as it is now. Quests start on
 * QUESTS_FROM: earlier days earn nothing.
 */
import { dayGoal, dayTotals, proteinHit, type DayGoal, type FoodEntry } from './nutrition';
import { buildRecords } from './records';
import { dayKey, qualifies, workingSets } from './streak';
import type { Schedule, Workout } from './types';

export const QUEST_XP = 15;
/** The first day with a quest. */
export const QUESTS_FROM = '2026-11-22';

export type QuestKind = 'workout' | 'sets' | 'record' | 'cooldown' | 'protein' | 'meals';

export interface Quest {
  id: string; // the day + kind, stable
  date: string; // YYYY-MM-DD
  kind: QuestKind;
  title: string;
  /** one line on why it's today's */
  why: string;
  target: number;
  have: number;
  done: boolean;
}

export interface QuestInput {
  workouts: Workout[];
  schedule: Schedule;
  food: FoodEntry[];
  /** today's food targets, for days logged before targets were saved with the food */
  goal: DayGoal;
  /** one entry per finished cool-down: its day */
  stretchDays: string[];
}

const DAY = 864e5;
const startOf = (date: string) => new Date(date + 'T00:00').getTime();
/** a whole number per calendar day, steady across time zones and clock changes */
const dayNo = (date: string) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / DAY);
const mondayIndex = (date: string) => (new Date(date + 'T12:00').getDay() + 6) % 7;

/** Indexes built once per input, so working out every day's quest stays quick after years of logs. */
interface Prep {
  qual: Workout[]; // finished sessions with 3+ sets, oldest first
  byDay: Map<string, Workout[]>;
  food: Map<string, FoodEntry[]>;
  foodDays: string[]; // sorted
  stretch: Set<string>;
  history: () => ReturnType<typeof buildRecords>['history'];
}
function prep(inp: QuestInput): Prep {
  const qual = inp.workouts.filter(qualifies).sort((a, b) => a.startedAt - b.startedAt);
  const byDay = new Map<string, Workout[]>();
  for (const w of qual) {
    const k = dayKey(w.startedAt);
    byDay.set(k, [...(byDay.get(k) ?? []), w]);
  }
  const food = new Map<string, FoodEntry[]>();
  for (const e of inp.food) food.set(e.date, [...(food.get(e.date) ?? []), e]);
  let h: ReturnType<typeof buildRecords>['history'] | null = null;
  return { qual, byDay, food, foodDays: [...food.keys()].sort(), stretch: new Set(inp.stretchDays), history: () => (h ??= buildRecords(inp.workouts).history) };
}
/** how many sorted items come before `x` */
function countBelow<T>(arr: T[], x: number, key: (t: T) => number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (key(arr[mid]) < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Is this a training day? Your split says; with no split, every other day. */
export function trainingDay(schedule: Schedule, date: string): boolean {
  const split = schedule.kind === 'weekly' && schedule.week.some(Boolean);
  return split ? !!schedule.week[mondayIndex(date)] : dayNo(date) % 2 === 0;
}

/** The quest for one day (YYYY-MM-DD), with how far it's got. */
export function dayQuest(date: string, inp: QuestInput, p: Prep = prep(inp)): Quest {
  const start = startOf(date);
  const nBefore = countBelow(p.qual, start, (w) => w.startedAt);
  const today = p.byDay.get(date) ?? [];
  const n = dayNo(date);
  const q = (kind: QuestKind, title: string, why: string, target: number, have: number): Quest => ({ id: `${date}:${kind}`, date, kind, title, why, target, have: Math.min(have, target), done: have >= target });

  if (trainingDay(inp.schedule, date)) {
    const options: QuestKind[] = nBefore >= 3 ? ['workout', 'sets', 'record'] : ['workout'];
    const kind = options[n % options.length];
    if (kind === 'sets') {
      // your usual session over the last 4 weeks, rounded to 5 (10 to 40)
      const recent = p.qual.slice(countBelow(p.qual, start - 28 * DAY, (w) => w.startedAt), nBefore);
      const avg = recent.length ? recent.reduce((a, w) => a + workingSets(w), 0) / recent.length : 15;
      const target = Math.min(40, Math.max(10, Math.round(avg / 5) * 5));
      return q('sets', `Do ${target} working sets`, 'About your usual session', target, today.reduce((a, w) => a + workingSets(w), 0));
    }
    if (kind === 'record') {
      const ids = new Set(today.map((w) => w.id));
      const beaten = p.history().filter((e) => e.prev && ids.has(e.entry.workoutId)).length;
      return q('record', 'Beat a personal record', 'Any lift: more weight or more reps', 1, beaten);
    }
    return q('workout', 'Finish a workout', 'At least 3 sets', 1, today.length);
  }

  const from = dayKey(start - 14 * DAY + 12 * 3600e3);
  const logsFood = countBelow(p.foodDays, start, (d) => startOf(d)) - countBelow(p.foodDays, startOf(from), (d) => startOf(d)) >= 3;
  const food = p.food.get(date) ?? [];
  const kind: QuestKind = n % 2 === 0 ? 'cooldown' : logsFood ? 'protein' : 'meals';
  if (kind === 'cooldown') return q('cooldown', 'Finish a cool-down or mobility', 'Rest days are for recovery', 1, p.stretch.has(date) ? 1 : 0);
  if (kind === 'protein') {
    const hit = proteinHit(dayTotals(food, date).protein, dayGoal(food, date, inp.goal).protein);
    return q('protein', 'Hit your protein target', 'Muscle is built on rest days too', 1, hit ? 1 : 0);
  }
  return q('meals', 'Log 2 meals', 'So Spotr can help with food', 2, dayTotals(food, date).count);
}

/** Every day's quest since they began, and the XP from the ones done. */
export function questXP(inp: QuestInput, now = Date.now()): { quests: Quest[]; total: number } {
  const quests: Quest[] = [];
  const last = dayKey(now);
  const p = prep(inp);
  const d = new Date(QUESTS_FROM + 'T12:00');
  for (let guard = 0; guard < 20000; guard++) {
    const key = dayKey(d);
    if (key > last) break;
    const qst = dayQuest(key, inp, p);
    if (qst.done) quests.push(qst);
    d.setDate(d.getDate() + 1);
  }
  return { quests, total: quests.length * QUEST_XP };
}
