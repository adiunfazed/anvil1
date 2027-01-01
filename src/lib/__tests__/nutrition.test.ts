import { describe, expect, it } from 'vitest';
import { dayGoal, dayTotals, dayXP, FOOD_XP, foodXP, lowVolumeMuscles, proteinStreak, scaled, targetsFor, type FoodEntry } from '../nutrition';
import type { Profile, Section, Workout } from '../types';

const P = (p: Partial<Profile>): Profile => ({ name: 'A', goal: 'muscle', experience: 'some', daysPerWeek: 4, sex: 'male', birthYear: 1998, heightCm: 178, weightKg: 75, onboarded: true, photo: null, updatedAt: 1, ...p });
const NOW = new Date(2026, 9, 18);

describe('nutrition', () => {
  it('targets follow the standard formulas and need the inputs', () => {
    const t = targetsFor(P({}), NOW);
    // Mifflin: 10*75 + 6.25*178 - 5*28 + 5 = 1727.5; ×1.55 = 2677.6; +250 = 2927.6 → 2950 (nearest 50)
    expect(t.kcal).toBe(2950);
    expect(t.protein).toBe(135); // 75 × 1.8 = 135
    expect(targetsFor(P({ goal: 'leaner' }), NOW).protein).toBe(150);
    expect(targetsFor(P({ heightCm: null }), NOW).kcal).toBe(null);
    expect(targetsFor(P({ weightKg: null }), NOW)).toMatchObject({ kcal: null, protein: null });
  });
  it('portion scaling and day totals', () => {
    expect(scaled({ kcal: 400, protein: 30, carbs: 40, fat: 12 }, 1.5)).toEqual({ kcal: 600, protein: 45, carbs: 60, fat: 18 });
    const e = (date: string, kcal: number, protein: number): FoodEntry => ({ id: date + kcal, date, at: 1, dish: 'x', portion: '', factor: 1, kcal, protein, carbs: 0, fat: 0, scanId: null });
    expect(dayTotals([e('2026-10-18', 500, 30), e('2026-10-18', 300, 20), e('2026-10-17', 900, 50)], '2026-10-18')).toMatchObject({ kcal: 800, protein: 50, count: 2 });
  });
  it('low-volume muscles come from real sets, and need enough training to say anything', () => {
    const now = NOW.getTime();
    const w = (daysAgo: number, section: Section, n: number): Workout => ({
      id: section + daysAgo, templateId: null, name: 'w', startedAt: now - daysAgo * 864e5, endedAt: now - daysAgo * 864e5 + 3600e3, updatedAt: 1,
      items: [{ uid: 'i', exerciseId: 'x', name: 'x', section, mode: 'reps', rest: 90, group: null, note: '', sets: Array.from({ length: n }, (_, k) => ({ uid: 's' + k, planWeight: null, planReps: null, weight: 50, reps: 8, done: true, doneAt: 1, warmup: false, rpe: null, note: '' })) }],
    });
    expect(lowVolumeMuscles([w(1, 'Chest', 20)], 12, now)).toEqual({ list: [], enough: false });
    const ws = [w(1, 'Chest', 30), w(3, 'Back', 30), w(5, 'Legs', 30), w(8, 'Shoulders', 10), w(10, 'Calves', 4)];
    const r = lowVolumeMuscles(ws, 12, now);
    expect(r.enough).toBe(true);
    // never-trained groups first, then the least trained; well-trained ones never appear
    expect(r.list).toEqual(['Lats', 'Biceps', 'Triceps', 'Glutes']);
    const r2 = lowVolumeMuscles([...ws, w(2, 'Lats', 30), w(4, 'Biceps', 30), w(6, 'Triceps', 30), w(7, 'Glutes', 30), w(9, 'Core', 30)], 12, now);
    expect(r2.list).toEqual(['Calves', 'Shoulders']);
  });
  it('food XP: protein at 90%+, calories within 10%, 2+ meals logged', () => {
    const G = { kcal: 2000, protein: 150 };
    let n = 0;
    const e = (date: string, kcal: number, protein: number, snap?: { tk: number | null; tp: number | null }): FoodEntry => ({ id: 'e' + n++, date, at: n, dish: 'x', portion: '', factor: 1, kcal, protein, carbs: 0, fat: 0, scanId: null, ...snap });
    // one meal, nothing hit
    expect(dayXP([e('2026-10-18', 600, 40)], '2026-10-18', G).total).toBe(0);
    // two meals: logged only
    expect(dayXP([e('2026-10-18', 600, 40), e('2026-10-18', 600, 40)], '2026-10-18', G)).toMatchObject({ logged: FOOD_XP.logged, protein: 0, kcal: 0 });
    // protein 135 = exactly 90% → hit; kcal 1800 = exactly -10% → hit
    expect(dayXP([e('d', 900, 70), e('d', 900, 65)], 'd', G)).toMatchObject({ protein: 5, kcal: 5, logged: 2, total: 12 });
    // 134 g is under 90%; 2201 kcal is over +10%
    expect(dayXP([e('d', 1100, 70), e('d', 1101, 64)], 'd', G)).toMatchObject({ protein: 0, kcal: 0 });
    // no targets → no target XP
    expect(dayXP([e('d', 2000, 150), e('d', 1, 1)], 'd', { kcal: null, protein: null }).total).toBe(FOOD_XP.logged);
    // a day keeps the targets it was logged with
    const past = [e('2026-10-10', 1000, 100, { tk: 1000, tp: 100 }), e('2026-10-10', 0, 0, { tk: 1000, tp: 100 })];
    expect(dayGoal(past, '2026-10-10', G)).toEqual({ kcal: 1000, protein: 100 });
    expect(dayXP(past, '2026-10-10', G).total).toBe(12);
    // the total adds up the days
    expect(foodXP([...past, e('2026-10-11', 600, 40)], G).total).toBe(12);
  });
  it('protein streak: today adds once hit and never breaks it; a missed day does', () => {
    const G = { kcal: null, protein: 100 };
    let n = 0;
    const e = (date: string, protein: number): FoodEntry => ({ id: 'p' + n++, date, at: n, dish: 'x', portion: '', factor: 1, kcal: 0, protein, carbs: 0, fat: 0, scanId: null });
    const log = [e('2026-10-14', 100), e('2026-10-15', 50), e('2026-10-16', 95), e('2026-10-17', 120)];
    expect(proteinStreak(log, G, '2026-10-18')).toBe(2); // 16 and 17; today still open
    expect(proteinStreak([...log, e('2026-10-18', 90)], G, '2026-10-18')).toBe(3);
    // across a month boundary
    expect(proteinStreak([e('2026-09-30', 100), e('2026-10-01', 100)], G, '2026-10-01')).toBe(2);
    expect(proteinStreak([], G, '2026-10-18')).toBe(0);
  });
});
