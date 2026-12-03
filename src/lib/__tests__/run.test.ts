import { describe, expect, it } from 'vitest';
import { fmtClock, fmtKm, fmtPace, haversine, makeRun, paceSec, project, runKcal, splits, thin, type RunPoint } from '../run';

// a straight line north: 0.001° of latitude ≈ 111.2 m
const line = (n: number, msPerPoint: number): RunPoint[] => Array.from({ length: n }, (_, i) => [12.9 + i * 0.001, 77.6, i * msPerPoint]);

describe('run maths', () => {
  it('measures distance on the ground', () => {
    expect(haversine([12.9, 77.6], [12.901, 77.6])).toBeGreaterThan(110.5);
    expect(haversine([12.9, 77.6], [12.901, 77.6])).toBeLessThan(111.8);
  });
  it('times each full kilometre where the route crosses it', () => {
    const pts = line(30, 33_000); // ~3.2 km at 33 s per 111 m ≈ 4'57"/km
    const s = splits(pts);
    expect(s.length).toBe(3);
    for (const ms of s) expect(Math.abs(ms - 296_700)).toBeLessThan(2500);
  });
  it('formats pace, clock and km', () => {
    expect(fmtPace(326)).toBe(`5'26"`);
    expect(fmtPace(null)).toBe(`–'––"`);
    expect(fmtClock(1_116_000)).toBe('18:36');
    expect(fmtClock(3_729_000)).toBe('1:02:09');
    expect(fmtKm(3429)).toBe('3.42');
    expect(fmtKm(999)).toBe('0.99');
    expect(paceSec(60_000, 20)).toBeNull();
    expect(paceSec(326_000, 1000)).toBe(326);
  });
  it('estimates energy from weight, less for walking pace', () => {
    expect(runKcal(5000, 27 * 60e3, 70)).toBe(350);
    expect(runKcal(5000, 50 * 60e3, 70)).toBe(263);
    expect(runKcal(5000, 27 * 60e3, null)).toBe(350);
  });
  it('thins a long route but keeps its shape and ends', () => {
    const pts = line(2000, 1000).map((p) => [p[0], p[1] + Math.sin(p[0] * 3000) * 0.0005] as [number, number]);
    const t = thin(pts, 400);
    expect(t.length).toBeLessThanOrEqual(400);
    expect(t[0]).toEqual(pts[0]);
    expect(t[t.length - 1]).toEqual(pts[pts.length - 1]);
  });
  it('fits a route into a box with true proportions', () => {
    const p = project([[12.9, 77.6], [12.91, 77.6]], 200, 100, 10);
    for (const [x, y] of p) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(200);
      expect(y).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(y).toBeLessThanOrEqual(90 + 1e-9);
    }
    expect(p[0][1]).toBeGreaterThan(p[1][1]); // north is up
  });
  it('builds a run and drops broken points', () => {
    const r = makeRun('r1', { startAt: 1, endAt: 2, activeMs: 600_000.4, distance: 2100.6, points: [...line(20, 30_000), [NaN, 1, 2] as RunPoint] }, 80);
    expect(r.activeMs).toBe(600_000);
    expect(r.distance).toBe(2101);
    expect(r.splits.length).toBe(2);
    expect(r.route.length).toBe(20);
  });
});
