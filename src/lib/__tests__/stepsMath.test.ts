import { describe, expect, it } from 'vitest';
import { shortSteps, stepsKcal, stepsKm, strideM, weekSummary } from '../stepsMath';

describe('steps maths', () => {
  it('estimates stride from height', () => {
    expect(strideM(175, 'male')).toBe(0.73);
    expect(strideM(160, 'female')).toBe(0.66);
    expect(strideM(null, null)).toBe(0.72);
    expect(strideM(20, 'male')).toBe(0.72);
  });
  it('turns steps into km and kcal', () => {
    expect(stepsKm(10000, 0.72)).toBeCloseTo(7.2);
    expect(stepsKcal(10000, 70)).toBe(400);
    expect(stepsKcal(10000, 105)).toBe(600);
  });
  it('sums the week only over days that were counted', () => {
    const days = ['01', '02', '03', '04', '05', '06', '07'].map((d, i) => ({ date: `2026-12-${d}`, steps: i < 3 ? 0 : 9000 }));
    const w = weekSummary(days, 8000, '2026-12-04');
    expect(w.counted).toBe(4);
    expect(w.total).toBe(36000);
    expect(w.avg).toBe(9000);
    expect(w.hit).toBe(4);
  });
  it('shortens big counts', () => {
    expect(shortSteps(842)).toBe('842');
    expect(shortSteps(6842)).toBe('6.8k');
    expect(shortSteps(12408)).toBe('12k');
  });
});
