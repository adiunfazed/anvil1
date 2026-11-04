import { describe, expect, it } from 'vitest';
import { milestoneOf, ordinal, workoutNumber } from '../milestones';
import { smartRest } from '../session';
import type { Workout } from '../types';

const set = (o: Partial<{ weight: number | null; reps: number | null; rpe: number | null; warmup: boolean }> = {}) => ({ weight: 100, reps: 8, rpe: null, warmup: false, ...o });

describe('smart rest', () => {
  it('starts from the exercise’s own rest and explains any change', () => {
    expect(smartRest({ rest: 150 }, set(), 90, 'muscle')).toEqual({ secs: 150, why: null });
    expect(smartRest({ rest: 150 }, set({ reps: 3 }), 90, 'muscle')).toEqual({ secs: 180, why: 'heavy set' });
    expect(smartRest({ rest: 150 }, set({ reps: 3, rpe: 9.5 }), 90, 'muscle')).toEqual({ secs: 210, why: 'heavy set · hard set' });
    expect(smartRest({ rest: 75 }, set({ rpe: 10 }), 90, 'muscle').secs).toBe(105);
    expect(smartRest({ rest: 150 }, set(), 90, 'strength')).toEqual({ secs: 180, why: 'strength goal' });
    expect(smartRest({ rest: 75 }, set(), 90, 'leaner')).toEqual({ secs: 60, why: 'keeps the pace up' });
    expect(smartRest({ rest: 150 }, set({ warmup: true }), 90, null)).toEqual({ secs: 60, why: 'warm-up set' });
    expect(smartRest({ rest: 0 }, set(), 90, null)).toEqual({ secs: 90, why: null });
    // bodyweight reps on a big move aren't "heavy"; the cap holds
    expect(smartRest({ rest: 120 }, set({ weight: 0, reps: 5 }), 90, 'strength').secs).toBe(120);
    expect(smartRest({ rest: 300 }, set({ reps: 1, rpe: 10 }), 90, null).secs).toBe(360);
    // a rest you set yourself is kept exactly when nothing adjusts it
    expect(smartRest({ rest: 600 }, set(), 90, null)).toEqual({ secs: 600, why: null });
    expect(smartRest({ rest: 20 }, set(), 90, null)).toEqual({ secs: 20, why: null });
    expect(smartRest({ rest: 100 }, set(), 90, null)).toEqual({ secs: 100, why: null });
    expect(smartRest({ rest: 600 }, set({ rpe: 10 }), 90, null)).toEqual({ secs: 630, why: 'hard set' });
  });
});

describe('milestones', () => {
  const w = (i: number, sets = 4): Workout => ({
    id: 'w' + String(i).padStart(3, '0'), templateId: null, name: 'W', startedAt: 1e12 + i * 864e5, endedAt: 1e12 + i * 864e5 + 3e6, updatedAt: 1,
    items: [{ uid: 'i', exerciseId: 'squat', name: 'Squat', section: 'Legs', mode: 'reps', rest: 90, group: null, note: '',
      sets: Array.from({ length: sets }, (_, k) => ({ uid: 's' + k, planWeight: null, planReps: null, weight: 60, reps: 5, done: true, doneAt: 1, warmup: false, rpe: null, note: '' })) }],
  });
  it('counts only sessions that count, in order', () => {
    const ws = Array.from({ length: 12 }, (_, i) => w(i, i === 3 ? 2 : 4)); // the 4th is too short
    expect(workoutNumber(ws, ws[3])).toBeNull();
    expect(workoutNumber(ws, ws[10])).toBe(10);
    expect(milestoneOf(ws, ws[10])!.n).toBe(10);
    expect(milestoneOf(ws, ws[9])).toBeNull();
  });
  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111, 1000].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th', '1,000th']);
  });
});

describe('sleep clock maths', () => {
  it('works out hours asleep, across midnight', async () => {
    const { sleepBetween, fmtClock } = await import('../daily');
    expect(sleepBetween(23 * 60, 7 * 60)).toBe(8); // 11 pm → 7 am
    expect(sleepBetween(23 * 60 + 45, 6 * 60 + 30)).toBe(6.75);
    expect(sleepBetween(1 * 60, 9 * 60 + 15)).toBe(8.25); // after midnight → morning
    expect(sleepBetween(14 * 60, 15 * 60 + 30)).toBe(1.5); // a nap
    expect(sleepBetween(22 * 60, 22 * 60)).toBe(0);
    expect([0, 45, 12 * 60, 13 * 60 + 5, 23 * 60 + 15].map(fmtClock)).toEqual(['12:00 am', '12:45 am', '12:00 pm', '1:05 pm', '11:15 pm']);
  });
});
