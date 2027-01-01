import { describe, expect, it } from 'vitest';
import { SHIELD_COST, SHIELD_MAX, shieldSpend, streakInfo } from '../streak';
import type { Schedule, Workout } from '../types';

// Saturday 17 Oct 2026, 18:00 local. Monday this week = 12 Oct (offset −5).
const NOW = new Date(2026, 9, 17, 18, 0).getTime();
const day = (offset: number, h = 9) => new Date(2026, 9, 17 + offset, h, 0).getTime();
let n = 0;
function w(offset: number): Workout {
  const start = day(offset);
  return {
    id: 'w' + n++, templateId: null, name: 'W', startedAt: start, endedAt: start + 3600e3, updatedAt: start,
    items: [{ uid: 'i', exerciseId: 'bench-press', name: 'Bench Press', section: 'Chest', mode: 'reps', rest: 90, group: null, note: '',
      sets: Array.from({ length: 4 }, (_, k) => ({ uid: 's' + k, planWeight: null, planReps: null, weight: 50, reps: 5, done: true, doneAt: start, warmup: false, rpe: null, note: '' })) }],
  };
}
// Mon Wed Fri training
const mwf: Schedule = { kind: 'weekly', week: ['a', null, 'b', null, 'c', null, null], cycle: [], programName: null };

describe('streak shields', () => {
  it('a perfect week earns a shield that covers the next missed training day', () => {
    // last week Mon 5, Wed 7, Fri 9 all done; this week Mon 12 done, Wed 14 missed, Fri 16 done
    const s = streakInfo([w(-12), w(-10), w(-8), w(-5), w(-1)], mwf, NOW);
    expect(s.perfectWeeks).toBe(1);
    expect(s.current).toBe(5);
    expect(s.shields).toBe(0);
    expect(s.shielded).toEqual(['2026-10-14']);
    expect(s.recent.find((d) => d.key === '2026-10-14')!.state).toBe('shield');
  });
  it('without a perfect week the miss ends the streak, as before', () => {
    const s = streakInfo([w(-12), w(-8), w(-5), w(-1)], mwf, NOW);
    expect(s.perfectWeeks).toBe(0);
    expect(s.current).toBe(1);
    expect(s.recent.find((d) => d.key === '2026-10-14')!.state).toBe('missed');
  });
  it('a bought shield covers a miss after the day it was bought, and is used up', () => {
    const ws = [w(-12), w(-8), w(-5), w(-1)];
    const s = streakInfo(ws, mwf, NOW, [day(-4, 20)]);
    expect(s.current).toBe(3);
    expect(s.shields).toBe(0);
    // bought after the miss: it can't repair it, and it's still held
    const late = streakInfo(ws, mwf, NOW, [day(-2, 20)]);
    expect(late.current).toBe(1);
    expect(late.shields).toBe(1);
  });
  it('is never spent when there is no streak to protect', () => {
    // nothing trained since Fri 9; Mon 12 and Wed 14 missed → the first miss uses it, the second ends the streak
    const s = streakInfo([w(-12), w(-10), w(-8)], mwf, NOW);
    expect(s.shielded).toEqual(['2026-10-12']);
    expect(s.current).toBe(0);
    expect(s.shields).toBe(0);
    // streak already 0: a held shield stays held
    const kept = streakInfo([w(-19)], mwf, NOW, [day(-16)]);
    expect(kept.current).toBe(0);
    expect(kept.shields).toBe(1);
  });
  it('holds at most two, and today is never a miss', () => {
    const ws = [-26, -24, -22, -19, -17, -15, -12, -10, -8, -5, -3, -1].map(w);
    const s = streakInfo(ws, mwf, NOW);
    expect(s.perfectWeeks).toBe(3);
    expect(s.shields).toBe(SHIELD_MAX);
    // Mon 19 is today: pending, no shield used
    const mon = new Date(2026, 9, 19, 18).getTime();
    expect(streakInfo(ws, mwf, mon).shields).toBe(SHIELD_MAX);
  });
  it('XP spent counts only purchases before the time asked about', () => {
    expect(shieldSpend([day(-5), day(-1)])).toBe(2 * SHIELD_COST);
    expect(shieldSpend([day(-5), day(-1)], day(-3))).toBe(SHIELD_COST);
  });

  it('a week that starts before the first workout still counts if its planned days were trained', () => {
    // Tue/Thu split; first ever workout Tue 6 Oct, Thu 8 done → perfect week, shield on Mon 12
    const tt: Schedule = { kind: 'weekly', week: [null, 'a', null, 'b', null, null, null], cycle: [], programName: null };
    const s = streakInfo([w(-11), w(-9)], tt, NOW);
    expect(s.perfectWeeks).toBe(1);
    // Tue 13 missed → covered; Thu 15 missed → ends it
    expect(s.shielded).toEqual(['2026-10-13']);
  });
  it('a bought shield is never lost to the cap', () => {
    const ws = [-26, -24, -22, -19, -17, -15, -12, -10, -8].map(w);
    const mon12 = new Date(2026, 9, 12, 18).getTime(); // today pending, nothing missed yet
    const s = streakInfo(ws, mwf, mon12, [day(-6)]); // bought while already holding two
    expect(s.shields).toBe(3); // two earned + one bought on top
  });
});
