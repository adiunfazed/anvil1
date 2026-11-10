import { describe, expect, it } from 'vitest';
// @ts-ignore plain JS worker
import { FOODS as WORKER_FOODS } from '../../../coach-worker/worker.js';
import { amountLabel, FOODS, forGrams, searchFoods } from '../foods';
import { fmtSleep, fmtWater, isTrainingDay, lastDays, sleepSummary, waterTarget } from '../daily';
import { greeting, opener, splitReply, typingMs } from '../chat';
import { allInsights } from '../coach';
import { similarExercises, CATALOGUE, CATALOGUE_BY_ID } from '../catalogue';
import { buildRecords } from '../records';
import type { Insight } from '../coach';
import type { Settings } from '../types';

describe('food search', () => {
  it('uses exactly the scanner’s reference table, every food once', () => {
    const app = Object.fromEntries(FOODS.map((f) => [f.key, f.per100]));
    expect(Object.keys(app).sort()).toEqual(Object.keys(WORKER_FOODS).sort());
    for (const [k, v] of Object.entries(WORKER_FOODS)) expect(app[k], k).toEqual(v);
    expect(new Set(FOODS.map((f) => f.name)).size).toBe(FOODS.length);
  });
  it('finds foods by name and by everyday words', () => {
    expect(searchFoods('roti')[0].key).toBe('roti_chapati_plain');
    expect(searchFoods('chapati')[0].key).toBe('roti_chapati_plain');
    expect(searchFoods('dahi')[0].key).toBe('curd_yogurt_plain_whole');
    expect(searchFoods('chawal')[0].key).toBe('rice_white_cooked');
    expect(searchFoods('chicken').map((f) => f.key).slice(0, 2)).toEqual(expect.arrayContaining(['chicken_breast_cooked_skinless', 'chicken_thigh_cooked_skinless']));
    expect(searchFoods('paneer')[0].key).toBe('paneer');
    expect(searchFoods('   ')).toEqual([]);
    expect(searchFoods('xyzzy')).toEqual([]);
  });
  it('works out nutrition for the amount', () => {
    const roti = FOODS.find((f) => f.key === 'roti_chapati_plain')!;
    expect(forGrams(roti, 80)).toEqual({ kcal: 208, protein: 8, carbs: 42, fat: 2 }); // 2 rotis
    const whey = FOODS.find((f) => f.key === 'whey_protein_powder')!;
    expect(forGrams(whey, 30).protein).toBe(23);
    expect(amountLabel(roti, 2, 80)).toBe('2 rotis');
    expect(amountLabel(roti, 1, 40)).toBe('1 roti');
    expect(amountLabel(roti, 1.5, 60)).toBe('1½ rotis');
    expect(amountLabel(roti, 0.5, 20)).toBe('½ roti');
    expect(amountLabel(roti, null, 125)).toBe('125 g');
    // every food has a household serving or a starting weight, all sensible
    for (const f of FOODS) {
      const g = f.unit?.g ?? f.grams;
      expect(g, f.key).toBeGreaterThan(0);
      expect(g!, f.key).toBeLessThanOrEqual(400);
    }
  });
});

describe('water and sleep', () => {
  it('water target: 35 ml per kg, +500 ml on training days, 2–5 L', () => {
    expect(waterTarget({ weightKg: 75 }, false)).toBe(2750); // 2625 → nearest glass
    expect(waterTarget({ weightKg: 75 }, true)).toBe(3250);
    expect(waterTarget({ weightKg: null }, false)).toBe(2500);
    expect(waterTarget({ weightKg: 40 }, false)).toBe(2000);
    expect(waterTarget({ weightKg: 160 }, true)).toBe(5000);
    expect(fmtWater(750)).toBe('750 ml');
    expect(fmtWater(1250)).toBe('1.25 L');
    expect(fmtWater(3000)).toBe('3 L');
  });
  it('sleep summary for the last 7 nights', () => {
    expect(lastDays('2026-10-28', 3)).toEqual(['2026-10-26', '2026-10-27', '2026-10-28']);
    const n = (date: string, hours: number) => ({ id: 's-' + date, date, hours, at: 0 });
    const s = sleepSummary([n('2026-10-28', 7.5), n('2026-10-27', 6), n('2026-10-25', 8), n('2026-10-10', 3)], '2026-10-28');
    expect(s.lastNight).toBe(7.5);
    expect(s.logged).toBe(3);
    expect(s.avg).toBe(7.25); // (7.5 + 6 + 8) / 3 on a 15-min step
    expect(s.week).toHaveLength(7);
    // last night (logged on the morning of the 28th) is shown as the night of the 27th
    expect(s.week[6]).toEqual({ date: '2026-10-28', night: '2026-10-27', hours: 7.5 });
    expect(s.week[0].night).toBe('2026-10-21');
    expect(sleepSummary([], '2026-11-01').week[6].night).toBe('2026-10-31'); // across a month
    expect(sleepSummary([n('2026-10-28', 7)], '2026-10-28').avg).toBe(null); // too few nights
    expect(fmtSleep(7.5)).toBe('7 h 30 min');
    expect(fmtSleep(8)).toBe('8 h');
    expect(fmtSleep(6.25)).toBe('6 h 15 min');
  });
  it('a training day: from the plan, or a session done or running that day', () => {
    const sch = { kind: 'weekly', week: ['t1', null, null, null, null, null, null], cycle: [], programName: null } as Settings['schedule'];
    const t = [{ id: 't1', name: 'Push', items: [], updatedAt: 0 }];
    expect(isTrainingDay(sch, t, [], null, '2026-10-26')).toBe(true); // a Monday
    expect(isTrainingDay(sch, t, [], null, '2026-10-27')).toBe(false);
    const w = { id: 'w', templateId: null, name: 'x', startedAt: new Date('2026-10-27T18:00').getTime(), endedAt: new Date('2026-10-27T19:00').getTime(), items: [], updatedAt: 0 };
    expect(isTrainingDay(sch, t, [w], null, '2026-10-27')).toBe(true);
    expect(isTrainingDay(sch, t, [], { ...w, endedAt: null }, '2026-10-27')).toBe(true);
  });
});

describe('Spotr recovery tips', () => {
  const settings = { theme: 'dark', unit: 'kg', sound: true, restAlertsOnly: false, haptics: true, weeklyTarget: 3, barKg: 20, plates: [], setsPerMuscleTarget: 12, defaultRest: 90, schedule: { kind: 'none', week: [null, null, null, null, null, null, null], cycle: [], programName: null }, syncBody: false, camOff: [], camManual: false, updatedAt: 0 } as unknown as Settings;
  const profile = { name: 'Aditya', goal: 'muscle', experience: null, daysPerWeek: 4, sex: null, birthYear: null, heightCm: null, weightKg: 75, onboarded: true, updatedAt: 0 } as any;
  const base = (now: number, extra: object) => ({ workouts: [], templates: [], settings, profile, body: [], records: buildRecords([]), lookup: (id: string) => CATALOGUE_BY_ID.get(id), now, ...extra });
  it('short sleep and low water, with real numbers', () => {
    const now = new Date('2026-10-28T18:00:00').getTime();
    const ins = allInsights(base(now, { sleep: [{ id: 's', date: '2026-10-28', hours: 5.5, at: 0 }], water: { ml: 750, target: 3250 } }));
    const sl = ins.find((i) => i.id.startsWith('sleep:short'))!;
    expect(sl.text).toContain('5 h 30 min of sleep last night');
    expect(sl.kind).toBe('recovery');
    const wa = ins.find((i) => i.id.startsWith('water:'))!;
    expect(wa.text).toBe('750 ml of water so far today, out of 3.25 L. Even mild dehydration costs strength: drink about 2.5 L more, spread out.');
  });
});

describe('Spotr chat', () => {
  const ins = (id: string, text: string): Insight => ({ id, score: 1, text, basis: '', action: null, cooldownDays: 1 });
  it('opens with a greeting, the one thing that matters, and one question', () => {
    const eve = new Date('2026-10-28T19:00:00');
    const o = opener(ins('food:none:x', 'Nothing logged today.'), 'Aditya Kumar', eve);
    expect(o.text).toBe('Good evening, Aditya. There’s no food logged for today yet. What have you eaten so far?');
    expect(o.replies.length).toBeLessThanOrEqual(2);
    const p = opener(ins('food:protein:x', 'You’re at 70 of 150 g protein.'), 'Aditya', eve);
    expect(p.text).toBe('Good evening, Aditya. You’re at 70 of 150 g protein. Want me to plan dinner around it?');
    expect((p.text.match(/\?/g) ?? []).length).toBe(1);
    expect(opener(null, null, new Date('2026-10-28T08:00:00')).text.startsWith('Good morning.')).toBe(true);
    expect(opener(null, 'A', eve, 'Push Day').text).toBe('Good evening, A. Push Day is on today. Want to go through it together before you start?');
    for (const id of ['session:x', 'today:x', 'pace:x', 'stall:x', 'sleep:short:x', 'water:x', 'growth:x', 'bw:x', 'prs:x', 'food:kcal-low:x', 'other']) {
      const x = opener(ins(id, 'Something happened.'), 'A', eve);
      expect((x.text.match(/\?/g) ?? []).length, id).toBe(1);
      expect(x.replies.length, id).toBeLessThanOrEqual(2);
    }
    expect(greeting('', new Date('2026-10-28T14:00:00'))).toBe('Good afternoon');
  });
  it('a long answer arrives as a few short messages, lists kept whole', () => {
    expect(splitReply('One line.')).toEqual(['One line.']);
    const r = splitReply('You are at 70 g of protein, so dinner needs to do the heavy lifting tonight.\n\nTwo easy options:\n\n• 150 g chicken breast\n• 200 g paneer\n\nWhich one sounds better?');
    expect(r).toHaveLength(3);
    expect(r[1]).toBe('Two easy options:\n\n• 150 g chicken breast\n• 200 g paneer');
    expect(r[2]).toBe('Which one sounds better?');
    expect(splitReply('a'.repeat(80) + '\n\n' + 'b'.repeat(80) + '\n\n' + 'c'.repeat(80) + '\n\n' + 'd'.repeat(80))).toHaveLength(3);
    expect(typingMs('hi')).toBeGreaterThanOrEqual(450);
    expect(typingMs('x'.repeat(5000))).toBe(1600);
  });
});

describe('replace exercise', () => {
  it('suggests exercises for the same muscles, never ones already in the session', () => {
    const bench = CATALOGUE_BY_ID.get('bench-press')!;
    const s = similarExercises(bench, CATALOGUE, new Set(['dumbbell-bench-press']));
    expect(s.length).toBe(8);
    expect(s.every((e) => e.section === 'Chest' || e.muscles[0].toLowerCase() === 'chest')).toBe(true);
    expect(s.map((e) => e.id)).not.toContain('bench-press');
    expect(s.map((e) => e.id)).not.toContain('dumbbell-bench-press');
    expect(similarExercises(bench, CATALOGUE, new Set())[0].id).toBe('dumbbell-bench-press'); // the same movement first
    expect(similarExercises(CATALOGUE_BY_ID.get('squat')!, CATALOGUE, new Set()).slice(0, 3).every((e) => e.equipment !== 'bodyweight')).toBe(true);
    const plank = CATALOGUE_BY_ID.get('plank')!;
    expect(similarExercises(plank, CATALOGUE, new Set()).every((e) => e.mode === 'time')).toBe(true);
  });
});
