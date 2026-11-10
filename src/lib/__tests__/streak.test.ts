import { describe, expect, it } from 'vitest';
import { streakInfo, MIN_SETS } from '../streak';
import { rankFor, rankInfo, pointsBySession, RANKS } from '../rank';
import type { Schedule, Workout } from '../types';

// Saturday 17 Oct 2026, 18:00 local
const NOW = new Date(2026, 9, 17, 18, 0).getTime();
const day = (offset: number, h = 9) => new Date(2026, 9, 17 + offset, h, 0).getTime();
let n = 0;
function w(offset: number, sets = 4, opts: Partial<Workout> = {}, weight = 50): Workout {
  const start = day(offset);
  return {
    id: 'w' + n++, templateId: null, name: 'W', startedAt: start, endedAt: start + 3600e3, updatedAt: start,
    items: [{ uid: 'i', exerciseId: 'bench-press', name: 'Bench Press', section: 'Chest', mode: 'reps', rest: 90, group: null, note: '',
      sets: Array.from({ length: sets }, (_, k) => ({ uid: 's' + k, planWeight: null, planReps: null, weight, reps: 5, done: true, doneAt: start, warmup: false, rpe: null, note: '' })) }],
    ...opts,
  };
}
const none: Schedule = { kind: 'weekly', week: [null, null, null, null, null, null, null], cycle: [], programName: null };
// Mon Wed Fri training, rest Tue Thu Sat Sun
const mwf: Schedule = { kind: 'weekly', week: ['a', null, 'b', null, 'c', null, null], cycle: [], programName: null };

describe('streak', () => {
  it('no split: every day counts, a skipped day resets', () => {
    expect(streakInfo([w(-1), w(-2), w(-3)], none, NOW).current).toBe(3); // today pending, not a miss
    expect(streakInfo([w(0), w(-1), w(-3)], none, NOW).current).toBe(2); // -2 skipped
    expect(streakInfo([w(0), w(-1), w(-3)], none, NOW).best).toBe(2);
  });
  it('today pending never breaks; yesterday missed does', () => {
    const s = streakInfo([w(-2), w(-3)], none, NOW);
    expect(s.current).toBe(0);
    expect(s.best).toBe(2);
    expect(s.today).toBe('pending');
  });
  it('rest days are skipped, not counted', () => {
    // Sat 17 is a rest day. Fri 16, Wed 14, Mon 12 trained; Tue/Thu/Sat/Sun rest
    const s = streakInfo([w(-1), w(-3), w(-5)], mwf, NOW);
    expect(s.current).toBe(3);
    expect(s.today).toBe('rest');
    // missing Wed 14 breaks it
    expect(streakInfo([w(-1), w(-5)], mwf, NOW).current).toBe(1);
  });
  it('training on a rest day adds to the streak', () => {
    expect(streakInfo([w(0), w(-1), w(-3)], mwf, NOW).current).toBe(3);
  });
  it(`needs ${MIN_SETS} working sets in a finished session`, () => {
    expect(streakInfo([w(-1, MIN_SETS - 1)], none, NOW).current).toBe(0);
    expect(streakInfo([w(-1, 4, { endedAt: null })], none, NOW).current).toBe(0);
    expect(streakInfo([w(-1, 4, { deleted: true })], none, NOW).current).toBe(0);
    expect(streakInfo([w(-1), w(-1, 4, { id: 'dup' })], none, NOW).current).toBe(1); // two sessions, one day
  });
  it('recent shows 14 days ending today', () => {
    const s = streakInfo([w(0), w(-2)], none, NOW);
    expect(s.recent).toHaveLength(14);
    expect(s.recent[13].state).toBe('done');
    expect(s.recent[12].state).toBe('missed');
    expect(s.recent[11].state).toBe('done');
    expect(s.recent[10].state).toBe('before');
  });
  it('empty history', () => {
    expect(streakInfo([], none, NOW)).toMatchObject({ current: 0, best: 0, today: 'pending' });
  });
});

describe('rank', () => {
  it('thresholds', () => {
    expect(rankFor(0).rank.key).toBe('ore');
    expect(rankFor(149).rank.key).toBe('ore');
    expect(rankFor(150).rank.key).toBe('ingot');
    expect(rankFor(9000).rank.key).toBe('meteoric');
    expect(rankFor(9000).next).toBe(null);
    expect(rankFor(325).progress).toBeCloseTo(0.5);
    expect(rankFor(325).toNext).toBe(175);
    expect(RANKS.map((r) => r.min)).toEqual([...RANKS.map((r) => r.min)].sort((a, b) => a - b));
  });
  it('points: session + sets, records beaten (not baselines)', () => {
    const a = w(-3, 4, {}, 50); // baseline: 10 + 4
    const b = w(-2, 4, {}, 60); // beats it: 10 + 4 + 5
    const c = w(-1, 2, {}, 100); // too short: 0 points
    const pts = pointsBySession([a, b, c]);
    expect(pts.map((p) => p.total)).toEqual([14, 19]);
    expect(rankInfo([a, b, c]).points).toBe(33);
  });
  it('set points are capped per session', () => {
    expect(pointsBySession([w(-1, 80)])[0].sets).toBe(40);
  });
});
