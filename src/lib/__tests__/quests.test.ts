import { describe, expect, it } from 'vitest';
import { currentQuests, QUEST_XP, questXP, weekQuests, type QuestInput } from '../quests';
import { weekStart } from '../history';
import type { FoodEntry } from '../nutrition';
import type { Section, Workout } from '../types';

// Thursday 26 Nov 2026 (the week of Mon 23 Nov), 18:00 local
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).getTime();
const NOW = at(2026, 10, 26, 18);
let n = 0;
function w(t: number, sets = 4, section: Section = 'Chest', weight = 50): Workout {
  return {
    id: 'w' + n++, templateId: null, name: 'W', startedAt: t, endedAt: t + 3600e3, updatedAt: t,
    items: [{ uid: 'i', exerciseId: section === 'Chest' ? 'bench-press' : 'squat', name: section === 'Chest' ? 'Bench Press' : 'Squat', section, mode: 'reps', rest: 90, group: null, note: '',
      sets: Array.from({ length: sets }, (_, k) => ({ uid: 's' + k, planWeight: null, planReps: null, weight, reps: 5, done: true, doneAt: t, warmup: false, rpe: null, note: '' })) }],
  };
}
const base = (o: Partial<QuestInput> = {}): QuestInput => ({ workouts: [], weeklyTarget: 3, food: [], goal: { kcal: 2500, protein: 150 }, stretchDays: [], ...o });
const food = (date: string, protein: number): FoodEntry => ({ id: date + protein, date, at: new Date(date + 'T13:00').getTime(), dish: 'Meal', portion: '1 plate', factor: 1, kcal: 600, protein, carbs: 50, fat: 20, scanId: null });

describe('weekly quests', () => {
  it('always three, with stable ids for the week', () => {
    const q = currentQuests(base(), NOW);
    expect(q).toHaveLength(3);
    expect(q.map((x) => x.id.split(':')[0])).toEqual(['2026-11-23', '2026-11-23', '2026-11-23']);
    expect(q[0]).toMatchObject({ kind: 'days', title: 'Train 3 days', target: 3, have: 0, done: false });
  });

  it('days quest: done on the day the target was reached; same-day sessions count once', () => {
    const ws = [w(at(2026, 10, 23)), w(at(2026, 10, 23, 18)), w(at(2026, 10, 24)), w(at(2026, 10, 26))];
    const q = currentQuests(base({ workouts: ws }), NOW)[0];
    expect(q).toMatchObject({ have: 3, done: true, doneOn: '2026-11-26' });
  });

  it('short sessions (under 3 sets) and other weeks do not count', () => {
    const ws = [w(at(2026, 10, 23), 2), w(at(2026, 10, 20))];
    expect(currentQuests(base({ workouts: ws }), NOW)[0].have).toBe(0);
  });

  it('picked from before the week only: training this week never changes which quests you got', () => {
    const before = [w(at(2026, 10, 10)), w(at(2026, 10, 12)), w(at(2026, 10, 17)), w(at(2026, 10, 19))];
    const a = currentQuests(base({ workouts: before }), NOW).map((q) => q.kind + q.target);
    const b = currentQuests(base({ workouts: [...before, w(at(2026, 10, 24), 20), w(at(2026, 10, 25), 20)] }), NOW).map((q) => q.kind + q.target);
    expect(b).toEqual(a);
  });

  it('third quest is protein for people who log food, cool-downs otherwise', () => {
    expect(currentQuests(base(), NOW)[2]).toMatchObject({ kind: 'cooldown', target: 2 });
    const logged = ['2026-11-16', '2026-11-18', '2026-11-20'].map((d) => food(d, 40));
    const q = currentQuests(base({ food: [...logged, ...['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26'].map((d) => food(d, 150))] }), NOW)[2];
    expect(q).toMatchObject({ kind: 'protein', target: 4, have: 4, done: true, doneOn: '2026-11-26' });
  });

  it('cool-down quest counts one per day', () => {
    const q = currentQuests(base({ stretchDays: ['2026-11-23', '2026-11-23', '2026-11-25'] }), NOW)[2];
    expect(q).toMatchObject({ kind: 'cooldown', have: 2, done: true, doneOn: '2026-11-25' });
  });

  it('XP: 25 per finished quest, only from the week quests began', () => {
    const ws = [w(at(2026, 10, 9)), w(at(2026, 10, 10)), w(at(2026, 10, 11)), w(at(2026, 10, 23)), w(at(2026, 10, 24)), w(at(2026, 10, 25))];
    const r = questXP(base({ workouts: ws }), NOW);
    expect(r.quests.every((q) => q.id >= '2026-11-16')).toBe(true);
    expect(r.quests.some((q) => q.id === '2026-11-23:days')).toBe(true);
    expect(r.total).toBe(r.quests.length * QUEST_XP);
    // deleting a session takes the quest (and its XP) away again
    const less = questXP(base({ workouts: ws.slice(0, 5) }), NOW);
    expect(less.quests.some((q) => q.id === '2026-11-23:days')).toBe(false);
  });

  it('sets quest scales a little above your recent weeks', () => {
    // 4 weeks before, 40 sets a week → about 45 this week; pick the week where "sets" is the rotating quest
    const hist: Workout[] = [];
    for (let k = 1; k <= 4; k++) hist.push(w(at(2026, 10, 23 - 7 * k), 20), w(at(2026, 10, 24 - 7 * k), 20));
    for (let k = 0; k < 6; k++) {
      const start = weekStart(at(2026, 10, 23 + 7 * k));
      const q = weekQuests(start, base({ workouts: hist }))[1];
      if (q.kind === 'sets') {
        expect(q.target).toBeGreaterThanOrEqual(30);
        expect(q.target % 5).toBe(0);
        return;
      }
    }
    throw new Error('sets quest never came up');
  });
});
