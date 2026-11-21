/**
 * Weekly quests: three small goals each Monday-to-Sunday week, each worth QUEST_XP when done.
 *
 * Like all XP they're worked out from the logs every time and never stored. A week's quests are
 * picked only from what happened before that week began (plus your weekly target), so they don't
 * change halfway through, and every device with the same history picks the same ones:
 *  1. Train on your weekly target's number of days.
 *  2. One that rotates week to week: a number of working sets a little above your recent weeks,
 *     beating a personal record (once you have lifts to beat), or two days for a muscle you've
 *     been training least.
 *  3. Food or recovery: protein on 4 days if you've been logging food, otherwise cool-downs.
 * Food and cool-downs are logged on the phone, so (as with their own XP) that quest counts what
 * this phone has. Quests start with the week of QUESTS_FROM: earlier weeks earn nothing.
 */
import { weekStart } from './history';
import { dayGoal, dayTotals, lowVolumeMuscles, proteinHit, type DayGoal, type FoodEntry } from './nutrition';
import { buildRecords, countable } from './records';
import { dayKey, qualifies, workingSets } from './streak';
import type { Workout } from './types';

export const QUEST_XP = 25;
/** The Monday of the week quests arrived. */
export const QUESTS_FROM = '2026-11-16';

export type QuestKind = 'days' | 'sets' | 'record' | 'muscle' | 'protein' | 'cooldown';

export interface Quest {
  id: string; // week + kind, stable
  kind: QuestKind;
  title: string;
  target: number;
  have: number;
  done: boolean;
  /** the day it was completed (YYYY-MM-DD), or null */
  doneOn: string | null;
}

export interface QuestInput {
  workouts: Workout[];
  weeklyTarget: number;
  food: FoodEntry[];
  /** today's food targets, for days logged before targets were saved with the food */
  goal: DayGoal;
  /** one entry per finished cool-down: its day */
  stretchDays: string[];
}

const DAY = 864e5;
const keyOf = (d: string) => new Date(d + 'T12:00').getTime();

/** The week's seven day keys, Monday first. */
function weekDays(start: number): string[] {
  const out: string[] = [];
  const d = new Date(start);
  for (let i = 0; i < 7; i++) {
    out.push(dayKey(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Record history, worked out once and only if a quest needs it. */
function lazyHistory(ws: Workout[]) {
  let h: ReturnType<typeof buildRecords>['history'] | null = null;
  return () => (h ??= buildRecords(ws).history);
}

/** The nth (1-based) of these sorted day keys, or null when there aren't n yet. */
const nth = (days: string[], n: number) => (days.length >= n ? days[n - 1] : null);

/** The three quests for the week that starts at `start` (local Monday midnight). */
export function weekQuests(start: number, inp: QuestInput, history = lazyHistory(inp.workouts)): Quest[] {
  const days = weekDays(start);
  const inWeek = (d: string) => d >= days[0] && d <= days[6];
  const wk = days[0];
  const before = inp.workouts.filter((w) => qualifies(w) && w.startedAt < start);
  const these = inp.workouts.filter((w) => qualifies(w) && inWeek(dayKey(w.startedAt))).sort((a, b) => a.startedAt - b.startedAt);
  const quests: Quest[] = [];
  const add = (kind: QuestKind, title: string, target: number, doneDays: string[], have = doneDays.length) => {
    const doneOn = nth(doneDays, target);
    quests.push({ id: `${wk}:${kind}`, kind, title, target, have: Math.min(have, target), done: !!doneOn, doneOn });
  };

  // 1. days trained
  const target = Math.max(1, Math.min(7, Math.round(inp.weeklyTarget) || 3));
  const trained = [...new Set(these.map((w) => dayKey(w.startedAt)))].sort();
  add('days', target === 1 ? 'Train 1 day' : `Train ${target} days`, target, trained);

  // 2. rotates: sets, a record, or a muscle you've been skipping
  const options: QuestKind[] = ['sets'];
  if (before.length >= 3) options.push('record');
  const low = lowVolumeMuscles(inp.workouts.filter((w) => w.startedAt < start), target, start - 1);
  if (low.enough && low.list.length) options.push('muscle');
  const pick = options[Math.round(start / (7 * DAY)) % options.length];
  if (pick === 'sets') {
    const recent = before.filter((w) => w.startedAt >= start - 28 * DAY).reduce((a, w) => a + workingSets(w), 0) / 4;
    const n = Math.min(150, Math.max(30, Math.round((recent * 1.1) / 5) * 5));
    // the day the running total reached n, in order of sessions
    let sum = 0;
    let doneOn: string | null = null;
    for (const w of these) {
      sum += workingSets(w);
      if (!doneOn && sum >= n) doneOn = dayKey(w.startedAt);
    }
    quests.push({ id: `${wk}:sets`, kind: 'sets', title: `Do ${n} working sets`, target: n, have: Math.min(sum, n), done: !!doneOn, doneOn });
  } else if (pick === 'record') {
    const ids = new Set(these.map((w) => w.id));
    const at = new Map(these.map((w) => [w.id, dayKey(w.startedAt)]));
    const prDays = history()
      .filter((e) => e.prev && ids.has(e.entry.workoutId))
      .map((e) => at.get(e.entry.workoutId)!)
      .sort();
    add('record', 'Beat a personal record', 1, prDays);
  } else {
    const m = low.list[0];
    const hit = [...new Set(these.filter((w) => w.items.some((i) => i.section === m && i.sets.filter(countable).length >= 2)).map((w) => dayKey(w.startedAt)))].sort();
    add('muscle', `Train ${m.toLowerCase()} on 2 days`, 2, hit);
  }

  // 3. food if you log it, otherwise recovery
  const lookback = new Set(inp.food.filter((e) => keyOf(e.date) < start && keyOf(e.date) >= start - 14 * DAY).map((e) => e.date));
  if (lookback.size >= 3) {
    const hit = days.filter((d) => proteinHit(dayTotals(inp.food, d).protein, dayGoal(inp.food, d, inp.goal).protein));
    add('protein', 'Hit your protein target on 4 days', 4, hit);
  } else {
    const recent = new Set(inp.stretchDays.filter((d) => keyOf(d) < start && keyOf(d) >= start - 14 * DAY));
    const n = recent.size >= 2 ? 3 : 2;
    const did = [...new Set(inp.stretchDays.filter(inWeek))].sort();
    add('cooldown', `Finish ${n} cool-downs`, n, did);
  }
  return quests;
}

/** This week's quests. */
export function currentQuests(inp: QuestInput, now = Date.now()): Quest[] {
  return weekQuests(weekStart(now), inp);
}

/** Every week's quests since they began, and the XP they've earned (on the day each was done). */
export function questXP(inp: QuestInput, now = Date.now()): { quests: Quest[]; total: number } {
  const quests: Quest[] = [];
  const last = weekStart(now);
  const d = new Date(weekStart(keyOf(QUESTS_FROM)));
  const history = lazyHistory(inp.workouts);
  for (let guard = 0; guard < 2000 && d.getTime() <= last; guard++) {
    quests.push(...weekQuests(d.getTime(), inp, history));
    d.setDate(d.getDate() + 7);
  }
  const done = quests.filter((q) => q.done);
  return { quests: done, total: done.length * QUEST_XP };
}
