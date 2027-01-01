import { describe, expect, it } from 'vitest';
import { normalizeNativeStepDays } from '../nativeStepData';

describe('native pedometer daily totals', () => {
  it('keeps valid dates, rounds counts, and sorts chronologically', () => {
    expect(normalizeNativeStepDays([
      { date: '2026-12-06', steps: 231.6 },
      { date: '2026-12-04', steps: 10 },
    ])).toEqual([
      { date: '2026-12-04', steps: 10 },
      { date: '2026-12-06', steps: 232 },
    ]);
  });

  it('rejects malformed dates, negative values, non-finite values and impossible totals', () => {
    expect(normalizeNativeStepDays([
      { date: 'not-a-date', steps: 200 },
      { date: '2026-12-06', steps: -1 },
      { date: '2026-12-06', steps: Number.NaN },
      { date: '2026-12-06', steps: 250001 },
      null,
      'bad row',
    ])).toEqual([]);
  });

  it('keeps one canonical value per date rather than adding overlapping totals', () => {
    expect(normalizeNativeStepDays([
      { date: '2026-12-06', steps: 100 },
      { date: '2026-12-06', steps: 125 },
    ])).toEqual([{ date: '2026-12-06', steps: 125 }]);
  });
});
