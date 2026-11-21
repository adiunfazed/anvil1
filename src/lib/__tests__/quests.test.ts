import { describe, expect, it } from 'vitest';
import { dayQuest, QUEST_XP, questXP, trainingDay, type QuestInput } from '../quests';
import type { FoodEntry } from '../nutrition';
import type { Schedule, Workout } from '../types';

const at = (date: string, h = 9) => new Date(`${date}T${String(h).padStart(2, '0')}:00`).getTime();
let n = 0;
function w(date: string, sets = 4, weight = 50, h = 9): Workout {
  const t = at(date, h);
  return {
    id: 'w' + n++, templateId: null, name: 'W', startedAt: t, endedAt: t + 3600e3, updatedAt: t,
    items: [{ uid: 'i', exerciseId: 'bench-press', name: 'Bench Press', section: 'Chest', mode: 'reps', rest: 90, group: null, note: '',
      sets: Array.from({ length: sets }, (_, k) => ({ uid: 's' + k, planWeight: null, planReps: null, weight, reps: 5, done: true, doneAt: t, warmup: false, rpe: null, note: '' })) }],
  };
}
const none: Schedule = { kind: 'weekly', week: [null, null, null, null, null, null, null], cycle: [], programName: null };
// Mon Wed Fri training
const mwf: Schedule = { kind: 'weekly', week: ['a', null, 'b', null, 'c', null, null], cycle: [], programName: null };
const base = (o: Partial<QuestInput> = {}): QuestInput => ({ workouts: [], schedule: mwf, food: [], goal: { kcal: 2500, protein: 150 }, stretchDays: [], ...o });
const food = (date: string, protein: number, h = 13): FoodEntry => ({ id: date + protein + h, date, at: at(date, h), dish: 'Meal', portion: '1 plate', factor: 1, kcal: 600, protein, carbs: 50, fat: 20, scanId: null });
// Mon 23, Tue 24, Wed 25 Nov 2026
const MON = '2026-11-23';
const TUE = '2026-11-24';

describe('daily quest', () => {
  it('training days follow the split; with no split, every other day', () => {
    expect(trainingDay(mwf, MON)).toBe(true);
    expect(trainingDay(mwf, TUE)).toBe(false);
    expect(trainingDay(none, MON)).not.toBe(trainingDay(none, TUE));
  });

  it('a new lifter gets "finish a workout" on a training day, done by one session of 3+ sets', () => {
    expect(dayQuest(MON, base())).toMatchObject({ id: `${MON}:workout`, kind: 'workout', title: 'Finish a workout', done: false });
    expect(dayQuest(MON, base({ workouts: [w(MON, 2)] })).done).toBe(false); // too short
    expect(dayQuest(MON, base({ workouts: [w(MON)] })).done).toBe(true);
    expect(dayQuest(MON, base({ workouts: [w(TUE)] })).done).toBe(false); // another day
  });

  it('with history, training days rotate between a workout, your usual sets and a record', () => {
    const hist = [w('2026-11-02', 20), w('2026-11-04', 20), w('2026-11-06', 20), w('2026-11-09', 20)];
    const kinds = new Set<string>();
    for (let d = 1; d <= 30; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      if (!trainingDay(mwf, date)) continue;
      const q = dayQuest(date, base({ workouts: hist }));
      kinds.add(q.kind);
      if (q.kind === 'sets') expect(q.target % 5).toBe(0);
    }
    expect([...kinds].sort()).toEqual(['record', 'sets', 'workout']);
  });

  it('sets quest is about your usual session and counts every session that day', () => {
    const hist = [w('2026-11-16', 15), w('2026-11-18', 15), w('2026-11-20', 15)];
    for (let d = 23; d <= 30; d++) {
      const date = `2026-11-${d}`;
      const q = dayQuest(date, base({ workouts: hist }));
      if (q.kind !== 'sets') continue;
      expect(q.target).toBe(15);
      const later = dayQuest(date, base({ workouts: [...hist, w(date, 8, 50, 8), w(date, 8, 50, 18)] }));
      expect(later).toMatchObject({ have: 15, done: true, kind: 'sets', target: 15 });
      return;
    }
    throw new Error('no sets day found');
  });

  it('rest days: cool-down, or protein for food loggers (2 meals for others)', () => {
    const kinds = new Set<string>();
    for (let d = 1; d <= 14; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      if (trainingDay(mwf, date)) continue;
      kinds.add(dayQuest(date, base()).kind);
    }
    expect([...kinds].sort()).toEqual(['cooldown', 'meals']);
    const logs = ['2026-11-25', '2026-11-26', '2026-11-27'].map((d) => food(d, 40));
    for (let d = 1; d <= 14; d++) {
      const date = `2026-11-${String(d + 27).padStart(2, '0')}`.replace('2026-11-31', '2026-12-01');
      if (trainingDay(mwf, date)) continue;
      const q = dayQuest(date, base({ food: logs }));
      if (q.kind === 'protein') {
        expect(dayQuest(date, base({ food: [...logs, food(date, 80), food(date, 70, 19)] })).done).toBe(true);
        return;
      }
    }
    throw new Error('no protein day');
  });

  it('meals and cool-down count only that day', () => {
    for (let d = 1; d <= 14; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      if (trainingDay(mwf, date)) continue;
      const q = dayQuest(date, base());
      if (q.kind === 'meals') expect(dayQuest(date, base({ food: [food(date, 10), food(date, 10, 19)] }))).toMatchObject({ have: 2, done: true });
      if (q.kind === 'cooldown') {
        expect(dayQuest(date, base({ stretchDays: [date] })).done).toBe(true);
        expect(dayQuest(date, base({ stretchDays: ['2026-11-01'] })).done).toBe(false);
      }
    }
  });

  it('picked from before the day: what you do today never changes which quest it is', () => {
    const hist = [w('2026-11-16'), w('2026-11-18'), w('2026-11-20')];
    for (let d = 23; d <= 29; d++) {
      const date = `2026-11-${d}`;
      expect(dayQuest(date, base({ workouts: [...hist, w(date, 30, 90)] })).kind).toBe(dayQuest(date, base({ workouts: hist })).kind);
    }
  });

  it('XP: 15 for each day it was done, from the day quests began; deleting the session takes it back', () => {
    const ws = [w('2026-11-20'), w('2026-11-23')]; // the first is before quests began
    const now = at('2026-11-23', 20);
    const r = questXP(base({ workouts: ws, schedule: { ...mwf, week: ['a', 'a', 'a', 'a', 'a', 'a', 'a'] } }), now);
    expect(r.quests.map((q) => q.date)).toEqual(['2026-11-23']);
    expect(r.total).toBe(QUEST_XP);
    expect(questXP(base({ workouts: ws.slice(0, 1), schedule: { ...mwf, week: ['a', 'a', 'a', 'a', 'a', 'a', 'a'] } }), now).total).toBe(0);
  });
});
