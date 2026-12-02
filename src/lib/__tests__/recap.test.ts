import { describe, expect, it } from 'vitest';
import { recapWeekFor, weekRecap } from '../recap';
import { weekStart } from '../history';

const set = (weight: number, reps: number) => ({ uid: Math.random().toString(), weight, reps, done: true, warmup: false, drop: false, rpe: null });
const wk = (id: string, at: number, weight: number) =>
  ({ id, name: 'W', startedAt: at, endedAt: at + 3600e3, updatedAt: at, items: [{ uid: 'i' + id, exerciseId: 'bench-press', name: 'Bench Press', section: 'Chest', mode: 'reps', rest: 90, group: null, note: '', sets: [set(weight, 5)] }] }) as any;

describe('weekly recap', () => {
  const mon = new Date(2026, 10, 30, 10).getTime(); // Mon 30 Nov 2026
  it('counts sessions, volume, change and new records for one week', () => {
    const ws = [wk('a', mon - 7 * 864e5, 60), wk('b', mon, 70), wk('c', mon + 2 * 864e5, 80)];
    const r = weekRecap(ws, mon + 864e5);
    expect(r.sessions).toBe(2);
    expect(r.volume).toBe(70 * 5 + 80 * 5);
    expect(r.change).toBeCloseTo((750 - 300) / 300);
    expect(r.prs).toBe(2);
    expect(r.best?.weight).toBe(80);
  });
  it('recaps this week from Sunday 6 pm, else last week', () => {
    expect(recapWeekFor(new Date(2026, 11, 6, 19))).toBe(weekStart(new Date(2026, 11, 6, 19).getTime()));
    expect(recapWeekFor(new Date(2026, 11, 7, 9))).toBe(weekStart(new Date(2026, 11, 1, 9).getTime()));
  });
});
