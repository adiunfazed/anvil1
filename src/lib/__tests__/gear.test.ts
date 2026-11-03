import { describe, expect, it } from 'vitest';
import { CATALOGUE, CATALOGUE_BY_ID, slug } from '../catalogue';
import { fitTemplate, GYM_ONLY, gearAllows, PREFER, substitute } from '../gear';
import { PROGRAMS, programTemplates, newItem } from '../programs';
import type { Gear, Template } from '../types';

const lookup = (id: string) => CATALOGUE_BY_ID.get(id);
const GEARS: Gear[] = ['gym', 'home', 'body'];

describe('equipment', () => {
  it('names real catalogue exercises', () => {
    for (const id of GYM_ONLY) expect(CATALOGUE_BY_ID.has(id), id).toBe(true);
    for (const [from, to] of PREFER) {
      expect(CATALOGUE_BY_ID.has(from), from).toBe(true);
      for (const id of to) expect(CATALOGUE_BY_ID.has(id), id).toBe(true);
    }
  });
  it('allows the right kit', () => {
    const bench = lookup('bench-press')!;
    const db = lookup(slug('Dumbbell Bench Press'))!;
    const push = lookup('push-up')!;
    expect([gearAllows(bench, 'gym'), gearAllows(bench, 'home'), gearAllows(bench, 'body')]).toEqual([true, false, false]);
    expect([gearAllows(db, 'home'), gearAllows(db, 'body')]).toEqual([true, false]);
    expect([gearAllows(push, 'home'), gearAllows(push, 'body')]).toEqual([true, true]);
    expect(gearAllows(lookup(slug('Back Extension'))!, 'home')).toBe(false);
    expect(gearAllows({ ...bench, id: 'my-thing', custom: true }, 'body')).toBe(true);
  });
  it('every ready-made split works with every equipment: all allowed, no repeats in a day', () => {
    for (const p of PROGRAMS)
      for (const g of GEARS) {
        const { templates } = programTemplates(p, g);
        for (const t of templates) {
          const ids = t.items.map((i) => i.exerciseId);
          // with no equipment a long arm day can run out of different moves; never with kit
          if (g !== 'body') expect(new Set(ids).size, `${p.key} ${g} ${t.name}: ${ids}`).toBe(ids.length);
          else expect(new Set(ids).size, `${p.key} ${g} ${t.name}: ${ids}`).toBeGreaterThanOrEqual(ids.length - 2);
          for (const i of t.items) expect(gearAllows(lookup(i.exerciseId)!, g), `${p.key} ${g} ${i.exerciseId}`).toBe(true);
        }
      }
  });
  it('swaps keep the movement where it can: bench → dumbbell bench at home, push-ups with none', () => {
    const bench = lookup('bench-press')!;
    expect(substitute(bench, 'home', CATALOGUE, new Set())!.name).toBe('Dumbbell Bench Press');
    expect(lookup(substitute(bench, 'body', CATALOGUE, new Set())!.id)!.equipment).toBe('bodyweight');
    // biceps with no equipment still get something that works the biceps
    const curl = substitute(lookup('barbell-curl')!, 'body', CATALOGUE, new Set())!;
    expect(curl.muscles.map((m) => m.toLowerCase())).toContain('biceps');
  });
  it('switching back restores the original exactly, weights and rest included', () => {
    const t: Template = { id: 't', name: 'Push', updatedAt: 1, items: [newItem(lookup('bench-press')!, 3, 6), newItem(lookup('push-up')!, 3, 12)] };
    t.items[0].sets = t.items[0].sets.map(() => ({ weight: 80, reps: 6 }));
    t.items[0].rest = 180;
    const home = fitTemplate(t, 'home', lookup, CATALOGUE)!;
    expect(home.swapped).toBe(1);
    expect(home.t.items[0].exerciseId).toBe(slug('Dumbbell Bench Press'));
    expect(home.t.items[0].sets.every((s) => s.weight === null && s.reps === 6)).toBe(true);
    expect(home.t.items[1]).toBe(t.items[1]);
    const body = fitTemplate(home.t, 'body', lookup, CATALOGUE)!;
    expect(lookup(body.t.items[0].exerciseId)!.equipment).toBe('bodyweight');
    expect(body.t.items[0].orig!.id).toBe('bench-press');
    const gym = fitTemplate(body.t, 'gym', lookup, CATALOGUE)!;
    expect(gym.restored).toBe(1);
    expect(gym.t.items[0]).toEqual(t.items[0]);
    expect(fitTemplate(gym.t, 'gym', lookup, CATALOGUE)).toBeNull();
  });
  it('a swap you changed by hand stays as you made it', () => {
    const t: Template = { id: 't', name: 'Push', updatedAt: 1, items: [newItem(lookup('bench-press')!, 3, 6)] };
    const home = fitTemplate(t, 'home', lookup, CATALOGUE)!.t;
    const mine = { ...home, items: [{ ...home.items[0], exerciseId: 'push-up' }] };
    const gym = fitTemplate(mine, 'gym', lookup, CATALOGUE)!;
    expect(gym.restored).toBe(0);
    expect(gym.t.items[0].exerciseId).toBe('push-up');
    expect(gym.t.items[0].orig).toBeUndefined();
  });

  it('an exercise listed twice comes back twice', () => {
    const t: Template = { id: 't', name: 'Push', updatedAt: 1, items: [newItem(lookup('bench-press')!, 3, 6), newItem(lookup('bench-press')!, 2, 10)] };
    const home = fitTemplate(t, 'home', lookup, CATALOGUE)!.t;
    const gym = fitTemplate(home, 'gym', lookup, CATALOGUE)!;
    expect(gym.restored).toBe(2);
    expect(gym.t.items.map((i) => i.exerciseId)).toEqual(['bench-press', 'bench-press']);
  });
  it('an item changed by hand is still checked against the new equipment', () => {
    const t: Template = { id: 't', name: 'Legs', updatedAt: 1, items: [newItem(lookup('squat')!, 3, 6)] };
    const home = fitTemplate(t, 'home', lookup, CATALOGUE)!.t;
    const mine = { ...home, items: [{ ...home.items[0], exerciseId: slug('Dumbbell Bench Press') }] };
    const body = fitTemplate(mine, 'body', lookup, CATALOGUE)!;
    expect(gearAllows(lookup(body.t.items[0].exerciseId)!, 'body')).toBe(true);
    expect(body.t.items[0].orig!.id).toBe(slug('Dumbbell Bench Press'));
  });
});
