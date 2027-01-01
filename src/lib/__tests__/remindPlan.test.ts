import { describe, expect, it } from 'vitest';
import { planReminders } from '../remindPlan';

const all = [true, true, true, true, true, true, true];
describe('planReminders', () => {
  const now = new Date(2026, 11, 2, 12, 0); // Wed 2 Dec, noon
  it('plans both daily times, in order, from the next one', () => {
    const p = planReminders({ slots: [{ time: '07:00', alarm: true }, { time: '18:30', alarm: false }], days: all, names: Array(7).fill(null), skipToday: false, now, daysAhead: 2 });
    expect(p.map((x) => [x.slot, x.at.getDate(), x.at.getHours()])).toEqual([
      [1, 2, 18],
      [0, 3, 7],
      [1, 3, 18],
    ]);
  });
  it('only on training days, names the workout, and skips today once trained', () => {
    const days = [false, false, true, true, false, false, false]; // Wed, Thu
    const names = [null, null, 'Push day', 'Leg day', null, null, null];
    const p = planReminders({ slots: [{ time: '18:00', alarm: false }], days, names, skipToday: true, now, daysAhead: 7 });
    expect(p.length).toBe(1);
    expect(p[0].at.getDate()).toBe(3);
    expect(p[0].title).toBe('Leg day today');
  });
  it('never plans more than 2 times', () => {
    const p = planReminders({ slots: [{ time: '07:00', alarm: false }, { time: '08:00', alarm: false }, { time: '09:00', alarm: false }], days: all, names: Array(7).fill(null), skipToday: false, now, daysAhead: 1 });
    expect(p.length).toBe(0 + 0); // all three are before noon today
    const q = planReminders({ slots: [{ time: '13:00', alarm: false }, { time: '14:00', alarm: false }, { time: '15:00', alarm: false }], days: all, names: Array(7).fill(null), skipToday: false, now, daysAhead: 1 });
    expect(q.length).toBe(2);
  });
});
