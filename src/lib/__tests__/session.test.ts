import { describe, expect, it } from 'vitest';
import { suggestProgression } from '../history';
import { blankSet, cleanSet, dropNext, dropWeight, moveItem } from '../session';
import type { SessionItem, Workout } from '../types';

const item = (name: string, group: string | null = null): SessionItem => ({ uid: name, exerciseId: name, name, section: 'Chest', mode: 'reps', rest: 90, group, note: '', sets: [] });
const names = (xs: SessionItem[]) => xs.map((x) => x.name + (x.group ? '*' : '')).join(' ');

describe('moving exercises', () => {
  const plain = [item('A'), item('B'), item('C')];
  it('moves a single exercise one place', () => {
    expect(names(moveItem(plain, 1, -1))).toBe('B A C');
    expect(names(moveItem(plain, 1, 1))).toBe('A C B');
  });
  it('does nothing at the ends', () => {
    expect(moveItem(plain, 0, -1)).toBe(plain);
    expect(moveItem(plain, 2, 1)).toBe(plain);
  });
  const ss = [item('A'), item('B', 'g'), item('C', 'g'), item('D')];
  it('swaps inside a superset', () => {
    expect(names(moveItem(ss, 1, 1))).toBe('A C* B* D');
    expect(names(moveItem(ss, 2, -1))).toBe('A C* B* D');
  });
  it('moves a whole superset as one block', () => {
    expect(names(moveItem(ss, 1, -1))).toBe('B* C* A D');
    expect(names(moveItem(ss, 2, 1))).toBe('A D B* C*');
  });
  it('steps a single exercise over a whole superset', () => {
    expect(names(moveItem(ss, 0, 1))).toBe('B* C* A D');
    expect(names(moveItem(ss, 3, -1))).toBe('A D B* C*');
  });
  it('never splits a superset, whatever is pressed', () => {
    let xs = [item('A', 'g'), item('B', 'g'), item('C'), item('D', 'h'), item('E', 'h'), item('F')];
    for (let k = 0; k < 400; k++) {
      xs = moveItem(xs, (k * 7) % xs.length, k % 3 ? 1 : -1);
      for (const g of ['g', 'h']) {
        const at = xs.map((x, i) => (x.group === g ? i : -1)).filter((i) => i >= 0);
        expect(at[1] - at[0]).toBe(1);
      }
      expect(xs.length).toBe(6);
    }
  });
});

describe('drop sets', () => {
  it('drops about 20% on the plate step', () => {
    expect(dropWeight(100, 'kg')).toBe(80);
    expect(dropWeight(60, 'kg')).toBe(47.5);
    expect(dropWeight(10, 'kg')).toBe(7.5);
    expect(dropWeight(2.5, 'kg')).toBe(2.5); // can't go lighter on the step
    expect(dropWeight(0, 'kg')).toBe(0);
    expect(dropWeight(null, 'kg')).toBe(null);
    const lb = dropWeight(100 / 2.20462, 'lb')!;
    expect(Math.round(lb * 2.20462)).toBe(80);
  });
  it('knows a drop set comes next', () => {
    const a = blankSet(null, 10, 100);
    const d = { ...blankSet(null, 10, 80), drop: true };
    const w = { items: [{ ...item('A'), sets: [a, d] }] } as unknown as Workout;
    expect(dropNext(w, 'A', a.uid)?.uid).toBe(d.uid);
    expect(dropNext(w, 'A', d.uid)).toBe(null);
  });
  it('keeps the flag through cleaning, never on a warm-up', () => {
    expect(cleanSet({ ...blankSet(null, 8, 60), drop: true }).drop).toBe(true);
    expect('drop' in cleanSet(blankSet(null, 8, 60))).toBe(false);
    expect(cleanSet({ ...blankSet(null, 8, 60), drop: true, warmup: true }).drop).toBe(undefined);
  });
  it('a short drop set does not block the next weight increase', () => {
    const t = Date.now() - 864e5;
    const s = (w: number, r: number, drop = false) => ({ ...blankSet(w, 8, w), reps: r, done: true, doneAt: t, ...(drop ? { drop: true } : {}) });
    const w: Workout = { id: 'w', templateId: null, name: 'x', startedAt: t, endedAt: t + 1, updatedAt: t, items: [{ ...item('bench-press'), sets: [s(100, 8), s(100, 8), s(80, 5, true)] }] };
    expect(suggestProgression([w], 'bench-press', 'Chest', 'kg')?.toKg).toBe(102.5);
  });
});
