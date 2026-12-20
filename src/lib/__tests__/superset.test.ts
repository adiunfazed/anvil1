import { describe, expect, it } from 'vitest';
import { supersetNext, supersetRoundStart } from '../session';
import { buildRecords } from '../records';
import type { Workout } from '../types';

const set = (uid: string, done = false, extra: object = {}) => ({ uid, weight: 50, reps: 10, done, doneAt: done ? 1 : null, ...extra }) as any;
const item = (uid: string, sets: any[], group: string | null = 'g') => ({ uid, exerciseId: uid, name: uid.toUpperCase(), mode: 'reps', rest: 90, note: '', group, sets }) as any;
const wk = (items: any[]): Workout => ({ id: 'w', templateId: null, name: 'W', startedAt: 0, endedAt: null, items, updatedAt: 0 });

describe('superset rounds', () => {
  it('goes back to the first exercise after a set of the second', () => {
    const w = wk([item('a', [set('a1'), set('a2')]), item('b', [set('b1', true), set('b2')])]);
    expect(supersetNext(w, 'b', 'b1')).toBe('a');
  });
  it('moves to the second after the first, then rests when the round is done', () => {
    const w1 = wk([item('a', [set('a1', true), set('a2')]), item('b', [set('b1'), set('b2')])]);
    expect(supersetNext(w1, 'a', 'a1')).toBe('b');
    const w2 = wk([item('a', [set('a1', true), set('a2')]), item('b', [set('b1', true), set('b2')])]);
    expect(supersetNext(w2, 'b', 'b1')).toBeNull();
    expect(supersetRoundStart(w2, 'b')?.uid).toBe('a');
  });
  it('works in either order and with three exercises', () => {
    const w = wk([item('a', [set('a1')]), item('b', [set('b1')]), item('c', [set('c1', true)])]);
    expect(supersetNext(w, 'c', 'c1')).toBe('a');
    const w2 = wk([item('a', [set('a1', true)]), item('b', [set('b1')]), item('c', [set('c1', true)])]);
    expect(supersetNext(w2, 'a', 'a1')).toBe('b');
  });
  it('rests normally for warm-up sets and when the partner is finished', () => {
    const w = wk([item('a', [set('aw', true, { warmup: true }), set('a1')]), item('b', [set('b1')])]);
    expect(supersetNext(w, 'a', 'aw')).toBeNull();
    const w2 = wk([item('a', [set('a1', true), set('a2', true), set('a3')]), item('b', [set('b1', true), set('b2', true)])]);
    expect(supersetNext(w2, 'a', 'a2')).toBeNull();
  });
  it('is not a superset without a group', () => {
    const w = wk([item('a', [set('a1', true)], null), item('b', [set('b1')], null)]);
    expect(supersetNext(w, 'a', 'a1')).toBeNull();
  });
});

describe('PR reset', () => {
  const done = (id: string, t: number, kg: number) => ({ ...wk([item(id, [{ uid: 's' + t, weight: kg, reps: 5, done: true, doneAt: t }], null)]), id: 'w' + t, startedAt: t, endedAt: t + 1 });
  it('counts only sets after the reset', () => {
    const ws = [done('bench', 100, 120), done('bench', 300, 80)];
    expect(buildRecords(ws).best.get('bench')?.loaded?.weight).toBe(120);
    expect(buildRecords(ws, { bench: 200 }).best.get('bench')?.loaded?.weight).toBe(80);
    // the first set after a reset is a fresh baseline, not a celebrated record
    expect(buildRecords(ws, { bench: 200 }).history.find((e) => e.entry.weight === 80)?.prev).toBeNull();
    expect(buildRecords(ws, { other: 200 }).best.get('bench')?.loaded?.weight).toBe(120);
  });
});
