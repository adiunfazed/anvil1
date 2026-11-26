import { describe, expect, it } from 'vitest';
import { measureChange, measureLog, MEASURES } from '../measures';
import { normaliseBody } from '../../store/store';
import type { BodyEntry } from '../types';

const e = (date: string, o: Partial<BodyEntry>): BodyEntry => ({ id: 'bw-' + date, date, weightKg: null, chestCm: null, armsCm: null, waistCm: null, hipsCm: null, thighsCm: null, updatedAt: 1, ...o });

describe('measurements', () => {
  it('change since the first time, oldest first, skipping deleted and empty days', () => {
    const body = [e('2026-10-01', { waistCm: 90 }), e('2026-10-20', { weightKg: 80 }), e('2026-11-01', { waistCm: 86.4 }), e('2026-11-10', { waistCm: 70, deleted: true })];
    expect(measureLog(body, 'waistCm').map((x) => x.cm)).toEqual([90, 86.4]);
    expect(measureChange(body, 'waistCm')).toMatchObject({ change: -3.6, first: { date: '2026-10-01' }, latest: { date: '2026-11-01' } });
    expect(measureChange(body, 'hipsCm')).toBe(null);
    expect(measureChange([e('2026-10-01', { armsCm: 38 })], 'armsCm')!.change).toBe(null);
  });
  it('hips are kept when loading, and every measurement stays in its range', () => {
    expect(normaliseBody({ id: 'x', date: '2026-11-01', hipsCm: 98.25 })!.hipsCm).toBe(98.3);
    for (const m of MEASURES) expect(normaliseBody({ id: 'x', date: '2026-11-01', [m.key]: 9999 })![m.key]).toBe(m.hi);
  });
});
