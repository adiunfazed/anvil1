import { describe, expect, it } from 'vitest';
import { CATALOGUE } from '../catalogue';
import { findByName, matchExercise, parseAction, parseActions, MAX_ACTIONS } from '../spotrActions';

describe('Spotr actions are checked before anything happens', () => {
  it('builds a workout from known fields, with sensible defaults and ranges', () => {
    const a = parseAction({ type: 'create_workout', name: '  Home   Full Body ', day: 'monday', exercises: [{ name: 'Goblet Squat', sets: 3, reps: 12, weight_kg: 12 }, { name: 'Plank', sets: 3, seconds: 45 }, { name: '' }, { name: 'Curl', sets: 99, reps: -4, weight_kg: 9999 }], extra: 'ignored' });
    expect(a).toEqual({
      type: 'create_workout', name: 'Home Full Body', day: 'Mon',
      exercises: [
        { name: 'Goblet Squat', sets: 3, reps: 12, timed: false, weight: 12, rest: null },
        { name: 'Plank', sets: 3, reps: 45, timed: true, weight: null, rest: null },
        { name: 'Curl', sets: 3, reps: 10, timed: false, weight: null, rest: null },
      ],
    });
  });
  it('drops anything malformed or unknown', () => {
    expect(parseAction({ type: 'create_workout', name: 'X', exercises: [] })).toBe(null);
    expect(parseAction({ type: 'edit_workout', workout: 'Push' })).toBe(null); // nothing to change
    expect(parseAction({ type: 'wipe_everything' })).toBe(null);
    expect(parseAction({ type: 'log_food', dish: 'Toast' })).toBe(null); // no calories
    expect(parseAction({ type: 'add_water', ml: 0 })).toBe(null);
    expect(parseAction({ type: 'add_water', ml: 50000 })).toBe(null);
    expect(parseAction({ type: 'log_body' })).toBe(null);
    expect(parseAction({ type: 'schedule', day: 'Funday', workout: 'Legs' })).toBe(null);
    expect(parseAction('create_workout')).toBe(null);
    expect(parseActions('nope')).toEqual([]);
    expect(parseActions(Array.from({ length: 30 }, () => ({ type: 'add_water', ml: 250 })))).toHaveLength(MAX_ACTIONS);
  });
  it('food, water, sleep, body, targets and settings', () => {
    expect(parseAction({ type: 'log_food', dish: 'Paneer bhurji', kcal: '420', protein: 28.04, date: 'yesterday' })).toEqual({ type: 'log_food', dish: 'Paneer bhurji', portion: '1 serving', kcal: 420, protein: 28, carbs: 0, fat: 0, when: 'yesterday' });
    expect(parseAction({ type: 'add_water', ml: 333 })).toEqual({ type: 'add_water', ml: 350 });
    expect(parseAction({ type: 'log_sleep', hours: 7.4 })).toEqual({ type: 'log_sleep', hours: 7.5 });
    expect(parseAction({ type: 'log_body', weight_kg: 76.44, waist_cm: 5 })).toMatchObject({ weightKg: 76.4, waistCm: null });
    expect(parseAction({ type: 'set_targets', kcal: 3000, protein: 120 })).toEqual({ type: 'set_targets', kcal: 3000, protein: 120 });
    expect(parseAction({ type: 'settings', weekly_target: 5, unit: 'stone' })).toEqual({ type: 'settings', weeklyTarget: 5, unit: null });
    expect(parseAction({ type: 'schedule', day: 'fri', workout: 'rest' })).toEqual({ type: 'schedule', day: 'Fri', workout: null });
  });
  it('finds your workout by the name Spotr used, never guessing between two', () => {
    const list = [{ name: 'Push Day' }, { name: 'Pull Day' }, { name: 'Home Workout' }];
    expect(findByName(list, 'push day')?.name).toBe('Push Day');
    expect(findByName(list, 'Home-Workout')?.name).toBe('Home Workout');
    expect(findByName(list, 'home')?.name).toBe('Home Workout');
    expect(findByName(list, 'day')).toBe(null); // ambiguous
    expect(findByName(list, 'Legs')).toBe(null);
  });
  it('matches exercises by name or alias, and says so when unsure', () => {
    expect(matchExercise(CATALOGUE, 'Goblet Squat')?.name).toBe('Goblet Squat');
    expect(matchExercise(CATALOGUE, 'ghr')?.name).toBe('Glute-Ham Raise');
    expect(matchExercise(CATALOGUE, 'Romanian Deadlift')?.name).toMatch(/Romanian Deadlift/);
    expect(matchExercise(CATALOGUE, 'Underwater basket weaving')).toBe(null);
  });
});
