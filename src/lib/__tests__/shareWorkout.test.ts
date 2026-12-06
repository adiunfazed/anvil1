import { describe, expect, it } from 'vitest';
import { CATALOGUE_BY_ID } from '../catalogue';
import { codeFromHash, decodeWorkout, encodeWorkout, resolveShareOrigin, workoutLink } from '../shareWorkout';
import type { Exercise, Template } from '../types';

const mine: Exercise = { id: 'sandbag-shoulder', name: 'Sandbag Shoulder', section: 'Shoulders', muscles: ['Shoulders'], equipment: 'bodyweight', rest: 60, mode: 'reps', aliases: [], custom: true };
const lookup = (id: string) => CATALOGUE_BY_ID.get(id) ?? (id === mine.id ? mine : undefined);
const known = (id: string) => CATALOGUE_BY_ID.has(id);
const t: Template = {
  id: 't1', name: 'Push Day', updatedAt: 5,
  items: [
    { uid: 'a', exerciseId: 'bench-press', rest: 150, note: 'pause the first rep', group: null, sets: [{ weight: 80, reps: 6 }, { weight: 80, reps: 6 }, { weight: 75, reps: 8 }] },
    { uid: 'b', exerciseId: 'lateral-raise', rest: 60, note: '', group: 'g1', sets: [{ weight: 10, reps: 15 }, { weight: 10, reps: 15 }] },
    { uid: 'c', exerciseId: mine.id, rest: 45, note: '', group: 'g1', sets: [{ weight: null, reps: 20 }] },
    { uid: 'd', exerciseId: 'plank', rest: 60, note: '', group: null, sets: [{ weight: null, reps: 45 }] },
  ],
};

describe('share a workout', () => {
  it('round-trips exercises, sets, reps, rest, supersets, notes and own exercises, but never weights', async () => {
    const code = await encodeWorkout(t, lookup);
    expect(code[0]).toBe('z');
    const r = (await decodeWorkout(code, known))!;
    expect(r.name).toBe('Push Day');
    expect(r.template.id).not.toBe('t1');
    expect(r.template.items.map((i) => i.exerciseId)).toEqual(['bench-press', 'lateral-raise', mine.id, 'plank']);
    expect(r.template.items.map((i) => i.sets.map((s) => s.reps))).toEqual([[6, 6, 8], [15, 15], [20], [45]]);
    expect(r.template.items.every((i) => i.sets.every((s) => s.weight === null))).toBe(true);
    expect(r.template.items.map((i) => i.rest)).toEqual([150, 60, 45, 60]);
    expect(r.template.items[0].note).toBe('pause the first rep');
    const [, b, c] = r.template.items;
    expect(b.group).toBeTruthy();
    expect(b.group).toBe(c.group);
    expect(r.template.items[0].group).toBeNull();
    expect(r.customs.map((x) => x.name)).toEqual(['Sandbag Shoulder']);
  });
  it('makes a link whose hash reads back, and is short', async () => {
    const link = await workoutLink(t, lookup, 'https://anvil.app');
    expect(link.startsWith('https://anvil.app/#w=z')).toBe(true);
    expect(link.length).toBeLessThan(400);
    expect(codeFromHash(new URL(link).hash)).toBe(link.split('#w=')[1]);
    expect(codeFromHash('#something')).toBeNull();
  });
  it('never shares the Capacitor localhost origin and resolves the public app domain', () => {
    expect(resolveShareOrigin('https://localhost', undefined, 'anvil.example.com')).toBe('https://anvil.example.com');
    expect(resolveShareOrigin('capacitor://localhost', 'https://anvil.example.com')).toBe('https://anvil.example.com');
    expect(resolveShareOrigin('http://localhost:5173', undefined, undefined)).toBeNull();
    expect(resolveShareOrigin('https://anvil.example.com', undefined, undefined)).toBe('https://anvil.example.com');
  });
  it('refuses junk, tampering and unknown exercises', async () => {
    expect(await decodeWorkout('', known)).toBeNull();
    expect(await decodeWorkout('zAAAA', known)).toBeNull();
    expect(await decodeWorkout('j' + Buffer.from('{"v":2}').toString('base64url'), known)).toBeNull();
    const only = (o: object) => 'j' + Buffer.from(JSON.stringify(o)).toString('base64url');
    expect(await decodeWorkout(only({ v: 1, n: 'X', i: [['not-a-real-move', 60, [10], 0, '']], x: [] }), known)).toBeNull();
    // a custom exercise whose id doesn't match its name is dropped, and so is the item
    expect(await decodeWorkout(only({ v: 1, n: 'X', i: [['evil', 60, [10], 0, '']], x: [['evil', 'Nice Name', 'Chest', 'barbell', 'reps']] }), known)).toBeNull();
    // numbers are clamped; a lone superset member is not a superset
    const r = (await decodeWorkout(only({ v: 1, n: '  Legs  ', i: [['squat', 99999, [5, -3, 'x'], 7, 42]], x: [] }), known))!;
    expect(r.name).toBe('Legs');
    expect(r.template.items[0].rest).toBeLessThanOrEqual(900);
    expect(r.template.items[0].group).toBeNull();
    expect(r.template.items[0].note).toBe('');
    expect(await decodeWorkout('z' + 'A'.repeat(9000), known)).toBeNull();
    // a small link that would unpack to megabytes is refused
    const { deflateRawSync } = await import('node:zlib');
    const bomb = 'z' + deflateRawSync(Buffer.alloc(5_000_000, 0x20), { level: 9 }).toString('base64url');
    expect(bomb.length).toBeLessThan(8000);
    expect(await decodeWorkout(bomb, known)).toBeNull();
  });
});
