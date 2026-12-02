import { describe, expect, it } from 'vitest';
import { last7 } from '../trend';

describe('last7', () => {
  it('spans 7 calendar days ending today, across a month edge', () => {
    const r = last7('2026-12-02', (d) => (d === '2026-11-26' ? 100 : d === '2026-12-02' ? 300 : 0));
    expect(r.dates[0]).toBe('2026-11-26');
    expect(r.dates[6]).toBe('2026-12-02');
    expect(r.values).toEqual([100, 0, 0, 0, 0, 0, 300]);
    expect(r.days).toBe(2);
    expect(r.avg).toBe(200);
  });
});
