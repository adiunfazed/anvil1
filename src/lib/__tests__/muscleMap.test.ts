import { describe, expect, it } from 'vitest';
import { heatLevel, setsPerGroup, trainNext } from '../muscleMap';

const set = (done = true) => ({ uid: Math.random().toString(), weight: 50, reps: 8, done, warmup: false, drop: false, rpe: null }) as any;
const w = (items: [string, number][]) => ({ id: 'w', items: items.map(([section, n]) => ({ section, sets: Array.from({ length: n }, () => set()) })) }) as any;

describe('muscle map', () => {
  it('counts done sets per group and ignores cardio', () => {
    const m = setsPerGroup([w([['Chest', 3], ['Cardio', 2]]), w([['Chest', 2], ['Legs', 4]])]);
    expect(m.get('Chest')).toBe(5);
    expect(m.get('Legs')).toBe(4);
    expect(m.has('Cardio')).toBe(false);
  });
  it('grades against the weekly target', () => {
    expect(heatLevel(0, 12)).toBe(0);
    expect(heatLevel(3, 12)).toBe(1);
    expect(heatLevel(6, 12)).toBe(2);
    expect(heatLevel(12, 12)).toBe(3);
  });
  it('names the least-trained big group only once training has started', () => {
    expect(trainNext(new Map())).toBeNull();
    expect(trainNext(new Map([['Chest', 10], ['Back', 6], ['Lats', 6], ['Shoulders', 8], ['Legs', 9], ['Glutes', 4]]) as any)).toBe('Glutes');
  });
});
