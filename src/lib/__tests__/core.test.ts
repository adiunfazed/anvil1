import { describe, expect, it } from 'vitest';
import { CATALOGUE, CATALOGUE_BY_ID, customExercise, searchExercises, slug } from '../catalogue';
import { buildRecords, celebrated, epley, prsInWorkout } from '../records';
import { suggestProgression, weekStreak, workoutVolume } from '../history';
import { normaliseTemplate, PROGRAMS, programTemplates, recommendProgram, today } from '../programs';
import { normaliseWorkout, plateMath, warmups } from '../session';
import type { LoggedSet, SessionItem, Settings, Workout } from '../types';
import { allInsights } from '../coach';
import { fmtWeight, LB_PER_KG } from '../units';

const DAY = 864e5;
let n = 0;
function set(weight: number | null, reps: number | null, extra: Partial<LoggedSet> = {}): LoggedSet {
  return { uid: 's' + n++, planWeight: weight, planReps: reps, weight, reps, done: true, doneAt: null, warmup: false, rpe: null, note: '', ...extra };
}
function item(exerciseId: string, sets: LoggedSet[], over: Partial<SessionItem> = {}): SessionItem {
  const ex = CATALOGUE_BY_ID.get(exerciseId)!;
  return { uid: 'i' + n++, exerciseId, name: ex.name, section: ex.section, mode: ex.mode, rest: ex.rest, group: null, note: '', sets, ...over };
}
function wk(at: number, items: SessionItem[], templateId: string | null = null): Workout {
  return { id: 'w' + n++, templateId, name: 'W', startedAt: at, endedAt: at + 3600e3, items, updatedAt: at };
}

describe('catalogue', () => {
  it('has 200+ exercises with unique slug ids', () => {
    expect(CATALOGUE.length).toBeGreaterThanOrEqual(200);
    expect(new Set(CATALOGUE.map((e) => e.id)).size).toBe(CATALOGUE.length);
    for (const e of CATALOGUE) expect(e.id).toBe(slug(e.name));
  });
  it('every exercise has a cue and at least one muscle', () => {
    for (const e of CATALOGUE) {
      expect(e.cue && e.cue.length > 5).toBe(true);
      expect(e.muscles.length).toBeGreaterThan(0);
    }
  });
  it('typed name and catalogue entry are the same exercise', () => {
    expect(customExercise('  bench   press ').id).toBe('bench-press');
    expect(customExercise('Bench Press')).toBe(CATALOGUE_BY_ID.get('bench-press'));
    const c = customExercise('Zercher Carry');
    expect(c.custom).toBe(true);
    expect(c.id).toBe(customExercise('zercher carry').id);
  });
  it('searches aliases and muscles', () => {
    expect(searchExercises(CATALOGUE, 'bp')[0].id).toBe('bench-press');
    expect(searchExercises(CATALOGUE, 'bench')[0].id).toBe('bench-press');
    expect(searchExercises(CATALOGUE, 'incline db press')[0].id).toBe('incline-dumbbell-press');
    expect(searchExercises(CATALOGUE, 'rdl')[0].id).toBe('romanian-deadlift');
    expect(searchExercises(CATALOGUE, 'hamstrings').length).toBeGreaterThan(5);
    expect(searchExercises(CATALOGUE, '', 'Calves').every((e) => e.section === 'Calves')).toBe(true);
  });
});

describe('personal records', () => {
  it('epley', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 5)).toBeCloseTo(116.667, 2);
    expect(epley(0, 10)).toBe(0);
  });

  it('bodyweight and loaded records never overwrite each other', () => {
    const ws = [
      wk(1 * DAY, [item('push-up', [set(0, 24)])]),
      wk(2 * DAY, [item('push-up', [set(10, 8)])]), // weighted push-ups: a loaded record, bodyweight best stays 24
      wk(3 * DAY, [item('push-up', [set(0, 20)])]),
    ];
    const { best } = buildRecords(ws);
    expect(best.get('push-up')!.bw!.reps).toBe(24);
    expect(best.get('push-up')!.loaded!.weight).toBe(10);
  });

  it('a long easy set cannot beat a heavy single unless e1RM is higher', () => {
    const ws = [wk(1 * DAY, [item('bench-press', [set(140, 1)])]), wk(2 * DAY, [item('bench-press', [set(60, 15)])])];
    const { best } = buildRecords(ws);
    // 60×15 → 90 e1RM < 140
    expect(best.get('bench-press')!.loaded!.weight).toBe(140);
  });

  it('matching your best is not a new best; strictly greater only', () => {
    const prior = buildRecords([wk(1 * DAY, [item('squat', [set(100, 5)])])]).best;
    expect(prsInWorkout(prior, wk(2 * DAY, [item('squat', [set(100, 5)])]))).toHaveLength(0);
    const evs = prsInWorkout(prior, wk(2 * DAY, [item('squat', [set(100, 6)])]));
    expect(evs).toHaveLength(1);
    expect(evs[0].prev!.reps).toBe(5);
  });

  it('first ever set is a baseline, not celebrated; warm-ups and unticked sets never count', () => {
    const w = wk(1 * DAY, [item('squat', [set(200, 5, { warmup: true }), set(300, 1, { done: false }), set(100, 5)])]);
    const evs = prsInWorkout(new Map(), w);
    expect(evs).toHaveLength(1);
    expect(evs[0].entry.weight).toBe(100);
    expect(celebrated(evs)).toHaveLength(0);
  });

  it('reports only the best set per session and compares with the record before the session', () => {
    const prior = buildRecords([wk(1 * DAY, [item('deadlift', [set(150, 3)])])]).best;
    const evs = prsInWorkout(prior, wk(2 * DAY, [item('deadlift', [set(155, 3), set(160, 3)])]));
    expect(evs).toHaveLength(1);
    expect(evs[0].entry.weight).toBe(160);
    expect(evs[0].prev!.weight).toBe(150);
  });

  it('time holds are their own dimension', () => {
    const { best } = buildRecords([wk(1 * DAY, [item('plank', [set(0, 90)])]), wk(2 * DAY, [item('plank', [set(20, 30)])])]);
    expect(best.get('plank')!.hold!.reps).toBe(90);
    expect(best.get('plank')!.loadedHold!.weight).toBe(20);
  });

  it('records are recomputable from history (deleted and unfinished sessions ignored)', () => {
    const a = wk(1 * DAY, [item('squat', [set(100, 5)])]);
    const b = { ...wk(2 * DAY, [item('squat', [set(200, 5)])]), deleted: true };
    const c = { ...wk(3 * DAY, [item('squat', [set(250, 5)])]), endedAt: null };
    expect(buildRecords([a, b, c]).best.get('squat')!.loaded!.weight).toBe(100);
  });
});

describe('progression + volume', () => {
  it('suggests +2.5 kg upper / +5 kg lower only when every set hit its plan', () => {
    const plan = (w: number, r: number, did: number) => set(w, did, { planReps: r });
    const ws = [wk(1 * DAY, [item('bench-press', [plan(60, 10, 10), plan(60, 10, 10)]), item('squat', [plan(100, 5, 5)])])];
    expect(suggestProgression(ws, 'bench-press', 'Chest', 'kg')!.toKg).toBe(62.5);
    expect(suggestProgression(ws, 'squat', 'Legs', 'kg')!.toKg).toBe(105);
    const miss = [wk(1 * DAY, [item('bench-press', [plan(60, 10, 10), plan(60, 10, 8)])])];
    expect(suggestProgression(miss, 'bench-press', 'Chest', 'kg')).toBeNull();
    // lb users get +5 lb
    expect((suggestProgression(ws, 'bench-press', 'Chest', 'lb')!.toKg - 60) * LB_PER_KG).toBeCloseTo(5, 6);
  });
  it('volume counts only completed working sets', () => {
    const w = wk(1, [item('bench-press', [set(60, 10), set(60, 10, { done: false }), set(40, 10, { warmup: true })])]);
    expect(workoutVolume(w)).toBe(600);
  });
  it('week streak', () => {
    const now = new Date('2026-10-16T12:00:00').getTime(); // Friday
    const ws = [0, 7, 14].flatMap((d) => [wk(now - d * DAY, []), wk(now - d * DAY - DAY, []), wk(now - d * DAY - 2 * DAY, [])]);
    expect(weekStreak(ws, 3, now)).toBe(3);
    expect(weekStreak(ws, 4, now)).toBe(0);
  });
});

describe('programs + scheduling', () => {
  it('every built-in program only uses catalogue exercises and never sets a weight', () => {
    for (const p of PROGRAMS) {
      const { templates, schedule } = programTemplates(p);
      expect(schedule.week).toHaveLength(7);
      for (const t of templates) for (const it of t.items) {
        expect(CATALOGUE_BY_ID.has(it.exerciseId)).toBe(true);
        for (const s of it.sets) expect(s.weight).toBeNull();
      }
    }
  });
  it('a full PPL week schedules correctly', () => {
    const { templates, schedule } = programTemplates(PROGRAMS[0]);
    const mon = new Date('2026-10-12T09:00:00'); // Monday
    const names = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon.getTime() + i * DAY);
      const t = today(schedule, templates, [], d);
      return t.kind === 'train' ? templates.find((x) => x.id === t.templateId)!.name : t.kind;
    });
    expect(names).toEqual(['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs', 'rest']);
  });
  it('cycle schedule rotates after each finished session', () => {
    const { templates } = programTemplates(PROGRAMS[0]);
    const sched = { kind: 'cycle' as const, week: [], cycle: templates.map((t) => t.id), programName: null };
    const now = new Date('2026-10-16T09:00:00');
    expect(today(sched, templates, [], now)).toMatchObject({ templateId: templates[0].id });
    const done = [wk(now.getTime() - 2 * DAY, [], templates[0].id)];
    expect(today(sched, templates, done, now)).toMatchObject({ templateId: templates[1].id, doneToday: false });
  });
  it('recommends a program from onboarding answers', () => {
    expect(recommendProgram(3, 'new', 'muscle').key).toBe('full-body');
    expect(recommendProgram(4, 'some', 'strength').key).toBe('phul');
    expect(recommendProgram(6, 'experienced', 'muscle').key).toBe('ppl');
  });
});

describe('validation on the way in', () => {
  it('clamps garbage numbers and repairs shapes', () => {
    const t = normaliseTemplate({ id: 'x', name: '', items: [{ exerciseId: 'squat', rest: 99999, sets: [{ weight: -5, reps: 'abc' }, { weight: 1e9, reps: 5.4 }] }, { nope: 1 }] })!;
    expect(t.name).toBe('Untitled workout');
    expect(t.items).toHaveLength(1);
    expect(t.items[0].rest).toBe(900);
    expect(t.items[0].sets[0]).toEqual({ weight: 0, reps: null });
    expect(t.items[0].sets[1]).toEqual({ weight: 1000, reps: 5 });
    expect(normaliseWorkout({ id: 'a' })).toBeNull();
    expect(normaliseWorkout({ id: 'a', startedAt: 5, items: [{ exerciseId: 'x', sets: [{ weight: NaN, reps: 3, done: 'yes' }] }] })!.items[0].sets[0]).toMatchObject({ weight: null, reps: 3, done: false });
  });
  it('lb display rounding', () => {
    expect(fmtWeight(100, 'kg')).toBe('100');
    expect(fmtWeight(100, 'lb')).toBe('220.5');
    expect(fmtWeight(62.5, 'kg')).toBe('62.5');
  });
});

describe('warm-ups and plates', () => {
  it('ramps toward the working weight and never reaches it', () => {
    const w = warmups(100, 'barbell', 'kg', 20);
    expect(w.map((x) => x.weight)).toEqual([20, 50, 70, 85]);
    expect(w.every((x) => x.weight < 100)).toBe(true);
    expect(warmups(20, 'barbell', 'kg', 20)).toEqual([]);
  });
  it('plate math', () => {
    expect(plateMath(100, 20, [25, 20, 15, 10, 5, 2.5, 1.25])).toEqual({ perSide: [25, 15], remainder: 0, possible: true });
    expect(plateMath(101, 20, [25, 20, 15, 10, 5, 2.5, 1.25]).possible).toBe(false);
    expect(plateMath(15, 20, [25]).possible).toBe(false);
  });
});

describe('coach', () => {
  const settings: Settings = {
    theme: 'dark', unit: 'kg', sound: true, restAlertsOnly: false, haptics: true, weeklyTarget: 3, barKg: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25],
    setsPerMuscleTarget: 12, defaultRest: 90, schedule: { kind: 'none', week: [null, null, null, null, null, null, null], cycle: [], programName: null }, syncBody: false, updatedAt: 0,
  };
  const profile = { name: 'A', goal: null, experience: null, daysPerWeek: 3, sex: null, birthYear: null, heightCm: null, weightKg: null, onboarded: true, updatedAt: 0 };
  const base = (workouts: Workout[], now: number) => ({ workouts, templates: [], settings, profile, body: [], records: buildRecords(workouts), lookup: (id: string) => CATALOGUE_BY_ID.get(id), now });

  it('with no data says only the first-session line', () => {
    const ins = allInsights(base([], Date.now()));
    expect(ins.map((i) => i.id)).toEqual(['first-session']);
  });
  it('detects a stalled lift with the real numbers and explains its basis', () => {
    const now = new Date('2026-10-16T12:00:00').getTime();
    const ws = [3, 6, 9].map((d) => wk(now - d * DAY, [item('bench-press', [set(70, 8), set(70, 8)])]));
    const ins = allInsights(base(ws, now));
    const stall = ins.find((i) => i.id.startsWith('stall:'))!;
    expect(stall.text).toBe('Bench Press has sat at 70 kg × 8 for three sessions. Try 72.5 kg for one top set.');
    expect(stall.basis).toContain('last 3');
  });
  it('push/pull imbalance uses real counts', () => {
    const now = new Date('2026-10-16T12:00:00').getTime();
    const ws = [wk(now - DAY, [item('bench-press', Array.from({ length: 18 }, () => set(60, 8))), item('barbell-row', Array.from({ length: 6 }, () => set(60, 8)))])];
    expect(allInsights(base(ws, now)).find((i) => i.id.startsWith('balance:'))!.text).toBe("You've done 18 push sets and 6 pull sets this week.");
  });
});
