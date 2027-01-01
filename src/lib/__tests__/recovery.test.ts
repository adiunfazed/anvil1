import { describe, expect, it } from 'vitest';
import { CATALOGUE_BY_ID } from '../catalogue';
import { buildPhases, CooldownTimer } from '../cooldownTimer';
import { DETAIL_GROUPS, lastTrained, sinceLabel } from '../detailWork';
import { buildCooldown, buildWarmup, cooldownSeconds, counts, focusFrom, HOLD_OPTIONS, holdSeconds, kegelSeconds, patternsOf, pickStretches, READY_S, sessionFocus, SQUEEZE_OPTIONS, STRETCHES, SWITCH_S, WARMUPS, warmupFor, workedSections } from '../stretches';
import { POSES } from '../poses';
import type { Section, Workout } from '../types';

const W = (sections: Section[], opts: { warmupOnly?: boolean; endedAt?: number; startedAt?: number; ids?: string[] } = {}): Workout => ({
  id: 'w1',
  templateId: null,
  name: 'Push',
  startedAt: opts.startedAt ?? 1000,
  endedAt: opts.endedAt ?? 2000,
  updatedAt: 1,
  items: sections.map((section, k) => ({
    uid: 'i' + k,
    exerciseId: opts.ids?.[k] ?? 'x' + k,
    name: 'x',
    section,
    mode: 'reps' as const,
    rest: 90,
    group: null,
    note: '',
    sets: [{ uid: 's', planWeight: null, planReps: null, weight: 20, reps: 10, done: true, doneAt: 1, warmup: !!opts.warmupOnly, rpe: null, note: '' }],
  })),
});

describe('cool-down routines', () => {
  it('full body covers head to toe in a standing → floor flow, ending Kegels → cobra → child’s pose', () => {
    const steps = buildCooldown('full', []);
    expect(pickStretches('full', []).map((s) => s.id)).toEqual(STRETCHES.map((s) => s.id));
    expect(steps.slice(-3).map((s) => s.stretch.id)).toEqual(['kegels', 'cobra', 'childs-pose']);
    const sided = STRETCHES.filter((s) => s.sides).length;
    expect(steps.length).toBe(STRETCHES.length + sided);
    // the two sides of a stretch are back to back, left first
    steps.forEach((s, i) => s.side === 'left' && expect(steps[i + 1]).toMatchObject({ side: 'right', stretch: s.stretch }));
    // every stretch holds the chosen time; Kegels keep their guided 10 × (5 s squeeze + 5 s relax)
    for (const s of steps) expect(s.hold).toBe(s.stretch.pulse ? 100 : 30);
    const total = cooldownSeconds(steps);
    expect(total).toBe(holdSeconds(steps) + STRETCHES.length * READY_S + sided * SWITCH_S);
    expect(total / 60).toBeGreaterThan(12);
    expect(total / 60).toBeLessThan(17);
  });

  it('the hold has exactly three choices, up to 3 minutes, applied to every stretch', () => {
    expect([...HOLD_OPTIONS]).toEqual([30, 60, 180]);
    for (const h of HOLD_OPTIONS) for (const s of buildCooldown('quick', ['Chest'], h)) expect(s.hold).toBe(s.stretch.pulse ? 100 : h);
  });

  it('quick picks what you trained, then always Kegels, cobra and child’s pose', () => {
    const push = pickStretches('quick', ['Chest', 'Shoulders', 'Triceps']).map((s) => s.id);
    expect(push).toEqual(expect.arrayContaining(['cross-body-shoulder', 'overhead-triceps', 'doorway-chest']));
    const legs = pickStretches('quick', ['Legs', 'Glutes', 'Calves']).map((s) => s.id);
    expect(legs).toEqual(expect.arrayContaining(['hip-flexor', 'wall-calf', 'seated-hamstring']));
    // nothing trained (started by hand): a balanced default
    expect(pickStretches('quick', []).length).toBe(7);
    for (const sel of [push, legs, pickStretches('quick', []).map((s) => s.id)]) {
      expect(sel.length).toBe(7);
      expect(sel.slice(-3)).toEqual(['kegels', 'cobra', 'childs-pose']);
    }
    for (const sel of [push, legs]) {
      const order = sel.map((id) => STRETCHES.findIndex((s) => s.id === id));
      expect(order).toEqual([...order].sort((a, b) => a - b)); // still standing → floor
    }
    const q = cooldownSeconds(buildCooldown('quick', ['Chest', 'Shoulders', 'Triceps'])) / 60;
    expect(q).toBeGreaterThan(5);
    expect(q).toBeLessThan(9);
  });

  it('a session counts once most of it was done, and at least a minute', () => {
    expect(counts(60, 100)).toBe(true);
    expect(counts(59, 60)).toBe(false); // under a minute
    expect(counts(300, 600)).toBe(false); // half isn't enough
    expect(counts(360, 600)).toBe(true);
  });

  it('reads the session’s exercises, not just muscle groups', () => {
    const f = (names: string[]) => focusFrom(names.map((name) => ({ name, section: 'Chest' as Section })));
    expect(patternsOf('Romanian Deadlift', 'Legs')).toEqual(['hinge']);
    expect(patternsOf('Lying Leg Curl', 'Legs')).toEqual(['hinge']);
    expect(patternsOf('Leg Extension', 'Legs')).toEqual(['squat']);
    expect(patternsOf('Overhead Cable Extension', 'Triceps')).toEqual(['tris']);
    expect(patternsOf('Overhead Press', 'Shoulders')).toEqual(['vpush']);
    expect(patternsOf('Hammer Curl', 'Biceps')).toEqual(['bis']);
    expect(patternsOf('Lat Pulldown', 'Lats')).toEqual(['vpull']);
    expect(patternsOf('Mystery Move', 'Glutes')).toEqual(['hinge']); // unknown name: the muscle group decides
    expect(f(['Bench Press', 'Incline Dumbbell Press', 'Overhead Press', 'Triceps Pushdown']).day).toBe('push day');
    expect(f(['Pull-Up', 'Barbell Row', 'Face Pull', 'Barbell Curl']).day).toBe('pull day');
    expect(f(['Squat', 'Leg Press', 'Romanian Deadlift', 'Standing Calf Raise']).day).toBe('leg day');
    expect(f(['Squat', 'Bench Press', 'Barbell Row']).day).toBe('full-body day');
    // a squat day and a deadlift day are both "legs" but warm up and stretch differently
    const squat = f(['Squat', 'Leg Press', 'Leg Extension']);
    const dead = f(['Deadlift', 'Romanian Deadlift', 'Hip Thrust']);
    expect(warmupFor(squat).map((m) => m.id)).toEqual(expect.arrayContaining(['high-knees', 'bodyweight-squats']));
    expect(warmupFor(dead).map((m) => m.id)).toEqual(expect.arrayContaining(['high-knees', 'hip-hinges', 'glute-bridges']));
    expect(pickStretches('quick', squat).map((m) => m.id)).toContain('standing-quad');
    expect(pickStretches('quick', dead).map((m) => m.id)).toContain('seated-hamstring');
    // and each move says which lift it's for
    const bench = buildWarmup(f(['Bench Press', 'Triceps Pushdown']));
    expect(bench.find((x) => x.stretch.id === 'easy-push-ups')?.for).toBe('Bench Press');
    expect(buildCooldown('quick', f(['Overhead Press'])).find((x) => x.stretch.id === 'cross-body-shoulder')?.for).toBe('Overhead Press');
    // the cool-down reads ticked exercises; the warm-up the plan
    const w = W(['Chest', 'Legs']);
    w.items[1].sets[0].done = false;
    expect(Object.keys(sessionFocus(w).score)).toEqual(['hpush']);
    expect(Object.keys(sessionFocus(w, true).score).sort()).toEqual(['hinge', 'hpush', 'squat']);
  });

  it('worked muscles come from ticked working sets only', () => {
    expect(workedSections(W(['Chest', 'Triceps']))).toEqual(['Chest', 'Triceps']);
    expect(workedSections(W(['Chest'], { warmupOnly: true }))).toEqual([]);
    expect(workedSections(null)).toEqual([]);
    // before any set is ticked (the warm-up), the plan says what's coming
    const plan = W(['Legs']);
    plan.items[0].sets[0].done = false;
    expect(workedSections(plan)).toEqual([]);
    expect(workedSections(plan, true)).toEqual(['Legs']);
    expect(workedSections(W(['Full body']))).toEqual(expect.arrayContaining(['Chest', 'Legs', 'Lats']));
  });
});

describe('cool-down timer', () => {
  const steps = buildCooldown('quick', ['Chest']);
  const phases = buildPhases(steps);

  it('runs ready → hold → switch → hold …, counts holds, and finishes', () => {
    expect(phases[0].kind).toBe('ready');
    expect(phases[1].kind).toBe('hold');
    if (steps[1].stretch.id === steps[0].stretch.id) expect(phases[2].kind).toBe('switch');
    const t = new CooldownTimer(steps, 0);
    const total = phases.reduce((a, p) => a + p.ms, 0);
    let done = 0;
    let now = 0;
    while (!t.finished && now <= total + 1000) {
      now += 100;
      for (const e of t.tick(now)) if (e.type === 'holdDone') done++;
    }
    expect(t.finished).toBe(true);
    expect(done).toBe(steps.length);
    expect(t.heldMs).toBe(holdSeconds(steps) * 1000);
  });

  it('pause stops the clock; a sleeping phone catches up without chiming every missed hold', () => {
    const t = new CooldownTimer(steps, 0);
    t.tick(3000);
    t.pause(3000);
    expect(t.tick(60_000)).toEqual([]);
    expect(t.left(60_000)).toBe(phases[0].ms - 3000);
    t.resume(60_000);
    // asleep for a long time: everything due is reported as late
    const ev = t.tick(60_000 + 200_000);
    const holds = ev.filter((e) => e.type === 'holdDone');
    expect(holds.length).toBeGreaterThan(1);
    expect(holds.slice(0, -1).every((e) => e.type === 'holdDone' && e.late)).toBe(true);
  });

  it('skipping counts only what was actually held; back restarts the stretch', () => {
    const t = new CooldownTimer(steps, 0);
    t.next(1000); // skip get-ready → hold starts at 1 s
    expect(t.phase!.kind).toBe('hold');
    t.next(11_000); // held 10 s then skipped
    expect(t.heldMs).toBe(10_000);
    expect(t.phase!.step).toBe(1);
    t.next(12_000); // into step 1's hold
    t.prev(15_000); // back from a hold → this step's get-ready
    expect(t.phase).toMatchObject({ step: 1 });
    expect(t.phase!.kind).not.toBe('hold');
    t.prev(16_000); // back from a get-ready → the previous step
    expect(t.phase).toMatchObject({ step: 0, kind: 'ready' });
    expect(t.heldMs).toBe(13_000); // 10 s + the 3 s of step 1 actually held
  });

  it('changing the hold mid-routine applies from the current stretch on, never to Kegels', () => {
    const st = buildCooldown('quick', ['Chest'], 30);
    const t = new CooldownTimer(st, 0);
    t.next(0); // into the first hold
    t.setHold(180);
    const holds = t.phases.filter((p) => p.kind === 'hold');
    expect(holds.every((p) => p.ms === (st[p.step].stretch.pulse ? 100_000 : 180_000))).toBe(true);
    expect(t.plannedMs).toBe(holds.reduce((a, p) => a + p.ms, 0));
    // shortening below what's already held ends that hold at once
    t.tick(100_000);
    t.setHold(30);
    const ev = t.tick(100_001);
    expect(ev.some((e) => e.type === 'holdDone')).toBe(true);
  });

  it('skipping everything finishes with almost nothing held', () => {
    const t = new CooldownTimer(steps, 0);
    let n = 0;
    while (!t.finished && n++ < 200) t.next(n);
    expect(t.finished).toBe(true);
    expect(t.heldMs).toBeLessThan(200);
  });
});

describe('detail work', () => {
  it('every exercise exists in the catalogue, with timed holds where the label says seconds', () => {
    for (const g of DETAIL_GROUPS)
      for (const e of g.exercises) {
        const ex = CATALOGUE_BY_ID.get(e.id);
        expect(ex, `${g.key}: ${e.id}`).toBeTruthy();
        expect(ex!.mode === 'time', `${e.id} mode`).toBe(e.label.endsWith('s'));
        expect(e.sets).toBeGreaterThanOrEqual(2);
      }
  });
  it('neck exercises live in their own muscle group', () => {
    for (const e of DETAIL_GROUPS.find((g) => g.key === 'neck')!.exercises) expect(CATALOGUE_BY_ID.get(e.id)!.section).toBe('Neck');
  });
  it('last trained comes from finished sessions with a ticked set', () => {
    const neck = DETAIL_GROUPS.find((g) => g.key === 'neck')!;
    const day = 864e5;
    const now = Date.UTC(2026, 9, 20, 6);
    const ws = [W(['Neck'], { ids: ['neck-flexion'], startedAt: now - 3 * day, endedAt: now - 3 * day + 3600e3 })];
    expect(lastTrained(neck, ws)).toBe(now - 3 * day);
    expect(sinceLabel(lastTrained(neck, ws), now)).toBe('Trained 3 days ago');
    expect(lastTrained(neck, [W(['Chest'])])).toBe(null);
    expect(sinceLabel(null)).toBe('Not trained yet');
    expect(lastTrained(neck, [{ ...ws[0], endedAt: null }])).toBe(null); // still in progress
  });
});

describe('warm-up', () => {
  it('starts by raising the heart rate, then fits the session', () => {
    const up = warmupFor(['Chest', 'Triceps']).map((m) => m.id);
    expect(up[0]).toBe('jumping-jacks');
    expect(up).toEqual(expect.arrayContaining(['arm-swings', 'easy-push-ups']));
    const low = warmupFor(['Legs', 'Glutes']).map((m) => m.id);
    expect(low[0]).toBe('high-knees');
    expect(low).toEqual(expect.arrayContaining(['bodyweight-squats', 'glute-bridges', 'leg-swings']));
    const mixed = warmupFor(['Chest', 'Legs']).map((m) => m.id);
    expect(mixed).toEqual(expect.arrayContaining(['bodyweight-squats', 'easy-push-ups']));
    for (const b of [['Chest'], ['Back'], ['Shoulders'], ['Biceps'], ['Legs'], ['Calves'], ['Core'], []] as Section[][]) {
      const ids = warmupFor(b).map((m) => m.id);
      expect(ids.length, b.join()).toBe(5);
      expect(new Set(ids).size).toBe(5);
      // still in flow order: standing first, floor last
      const order = ids.map((id) => WARMUPS.findIndex((m) => m.id === id));
      expect(order).toEqual([...order].sort((a, b) => a - b));
    }
    expect(warmupFor([]).map((m) => m.id)).toEqual(['jumping-jacks', 'arm-circles', 'bodyweight-squats', 'leg-swings', 'inchworms']);
  });
  it('takes about 3–5 minutes', () => {
    for (const s of [['Chest'], ['Legs'], []] as any[]) {
      const m = cooldownSeconds(buildWarmup(s)) / 60;
      expect(m).toBeGreaterThan(3);
      expect(m).toBeLessThan(5);
    }
  });
});

describe('Kegels', () => {
  it('squeeze 3, 5 or 10 s, ten times, relaxing as long as each squeeze', () => {
    expect([...SQUEEZE_OPTIONS]).toEqual([3, 5, 10]);
    for (const q of SQUEEZE_OPTIONS) {
      const k = buildCooldown('quick', [], 30, q).find((x) => x.stretch.id === 'kegels')!;
      expect(k.hold).toBe(kegelSeconds(q));
      expect(k.hold).toBe(10 * q * 2);
    }
  });
  it('changing the squeeze length mid-set restarts the set at the new length, keeping what was held', () => {
    const st = buildCooldown('quick', [], 30, 5);
    const t = new CooldownTimer(st, 0);
    const k = st.findIndex((x) => x.stretch.id === 'kegels');
    while (t.phase!.step < k || t.phase!.kind !== 'hold') t.next(0);
    t.tick(12_000); // 12 s into the Kegels
    const before = t.heldMs;
    t.setSqueeze(10, 12_000);
    expect(t.heldMs - before).toBe(12_000);
    expect(t.phase!.ms).toBe(200_000);
    expect(t.left(12_000)).toBe(200_000);
    expect(t.steps[k].pulse).toBe(10);
    // stretches are untouched
    expect(t.phases.filter((p) => p.kind === 'hold' && p.step !== k).every((p) => p.ms === 30_000)).toBe(true);
  });
});

describe('posture diagrams', () => {
  it('every stretch, warm-up move and Detail work exercise has one; moving exercises have two positions', () => {
    for (const m of [...STRETCHES, ...WARMUPS]) expect(POSES[m.id], m.id).toBeTruthy();
    for (const g of DETAIL_GROUPS) for (const e of g.exercises) expect(POSES[e.id], e.id).toBeTruthy();
    for (const m of WARMUPS) expect(POSES[m.id].alt, m.id).toBeTruthy();
    for (const [id, p] of Object.entries(POSES)) {
      expect(p.j.head && p.j.neck && p.j.hip, id).toBeTruthy();
      for (const xy of [...Object.values(p.j), ...Object.values(p.alt ?? {})]) {
        expect(xy![0], id).toBeGreaterThanOrEqual(0);
        expect(xy![0], id).toBeLessThanOrEqual(120);
        expect(xy![1], id).toBeGreaterThanOrEqual(0);
        expect(xy![1], id).toBeLessThanOrEqual(95);
      }
    }
  });
});
