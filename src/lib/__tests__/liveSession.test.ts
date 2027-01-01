import { describe, expect, it } from 'vitest';
import { liveContext, liveNudge, liveOpening, liveState } from '../liveSession';
import type { LoggedSet, SessionItem, Workout } from '../types';

const T0 = new Date(2026, 10, 9, 18, 0).getTime();
const set = (uid: string, w: number, r: number, done = false, doneAt: number | null = null, warmup = false): LoggedSet => ({ uid, planWeight: w, planReps: r, weight: done ? w : null, reps: done ? r : null, done, doneAt, warmup, rpe: null, note: '' });
const item = (uid: string, id: string, name: string, sets: LoggedSet[]): SessionItem => ({ uid, exerciseId: id, name, section: 'Chest', mode: 'reps', rest: 120, group: null, note: '', sets });
const past: Workout = { id: 'old', templateId: null, name: 'Push', startedAt: T0 - 3 * 864e5, endedAt: T0 - 3 * 864e5 + 3600e3, updatedAt: 0, items: [item('o1', 'bench', 'Bench Press', [set('a', 80, 8, true, 1), set('b', 80, 8, true, 2), set('c', 80, 7, true, 3)])] };
const live = (sets: LoggedSet[], more: SessionItem[] = []): Workout => ({ id: 'now', templateId: null, name: 'Push', startedAt: T0, endedAt: null, updatedAt: 0, items: [item('i1', 'bench', 'Bench Press', sets), ...more] });

describe('Spotr in a workout', () => {
  it('knows the exercise, set and last time before you start', () => {
    const w = live([set('1', 82.5, 8), set('2', 82.5, 8), set('3', 82.5, 8)], [item('i2', 'ohp', 'Overhead Press', [set('4', 40, 10)])]);
    const st = liveState(w, 'sets', null, [past, w], T0 + 60e3);
    expect(st.ex).toMatchObject({ name: 'Bench Press', setNo: 1, sets: 3, started: false });
    expect(st.nextName).toBe('Overhead Press');
    const o = liveOpening(st, 'kg');
    expect(o.text).toBe('Bench Press is up, 3 sets: 82.5 kg × 8. Last time: 80 kg × 8, 8, 7.');
    expect(o.chips.map((c) => c.label)).toEqual(['Warm-up sets?', 'Form cues']);
  });
  it('mid-rest: what you just did, the time left, what’s next, and asks how it felt', () => {
    const w = live([set('1', 82.5, 8, true, T0 + 300e3), set('2', 82.5, 8), set('3', 82.5, 8)]);
    const st = liveState(w, 'sets', { endsAt: T0 + 300e3 + 120e3, total: 120, itemUid: 'i1' }, [past, w], T0 + 300e3 + 45e3);
    expect(st.rest).toEqual({ left: 75, elapsed: 45, total: 120 });
    const o = liveOpening(st, 'kg');
    expect(o.text).toBe('Bench Press done at 82.5 kg × 8. 1:15 of rest left, then set 2 of 3: 82.5 kg × 8. How did that one feel?');
    expect(o.chips.map((c) => c.label)).toEqual(['Felt easy', 'Felt hard']);
    const ctx = liveContext(st, w, 'kg');
    expect(ctx).toContain('LIVE WORKOUT IN PROGRESS');
    expect(ctx).toContain('Done on it today: 82.5 kg × 8.');
    expect(ctx).toContain('Last session on it: 80 kg × 8, 80 kg × 8, 80 kg × 7.');
    expect(ctx).toContain('Resting now: 0:45 of a 2:00 rest (1:15 left).');
  });
  it('a finished exercise moves you on to the next one', () => {
    const w = live([set('1', 80, 8, true, T0 + 1)], [item('i2', 'ohp', 'Overhead Press', [set('4', 40, 10)])]);
    const st = liveState(w, 'sets', null, [w], T0 + 30e3);
    expect(st.ex?.name).toBe('Overhead Press');
    expect(liveOpening(st, 'kg').text).toContain('First time logging this one');
  });
  it('nudges once, only when it helps', () => {
    const w = live([set('1', 80, 8, true, T0), set('2', 80, 8)]);
    const said = new Set<string>();
    expect(liveNudge(liveState(w, 'sets', null, [w], T0 + 60e3), said, 'kg')).toBeNull(); // still a normal rest
    const n = liveNudge(liveState(w, 'sets', null, [w], T0 + 200e3), said, 'kg');
    expect(n?.text).toBe('3:20 since your last set. Bench Press, set 2: 80 kg × 8.');
    said.add(n!.key);
    expect(liveNudge(liveState(w, 'sets', null, [w], T0 + 260e3), said, 'kg')).toBeNull(); // not twice
    const done = live([set('1', 80, 8, true, T0), set('2', 80, 8, true, T0 + 1)]);
    expect(liveNudge(liveState(done, 'sets', null, [done], T0 + 5e3), said, 'kg')?.key).toBe('all');
    expect(liveNudge(liveState(done, 'warmup', null, [done], T0 + 5e3), new Set(), 'kg')).toBeNull();
  });
  it('warm-up and cool-down have their own words', () => {
    const w = live([set('1', 80, 8)]);
    expect(liveOpening(liveState(w, 'warmup', null, [w], T0), 'kg').text).toContain('Bench Press is your first lift');
    expect(liveOpening(liveState(w, 'cooldown', null, [w], T0 + 50 * 60e3), 'kg').text).toBe('0 sets in 50 min. Cool down for a few minutes, then tap Finish.');
  });
  it('pounds', () => {
    const w = live([set('1', 45.359237, 5)]);
    expect(liveOpening(liveState(w, 'sets', null, [w], T0), 'lb').text).toContain('100 lb × 5');
  });
});
