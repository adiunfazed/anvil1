import { describe, expect, it } from 'vitest';
import { ASANAS, asanaPlan, planSeconds, SURYA, suryaPlan, YOGA_GROUPS } from '../yoga';
import { POSES } from '../poses';

describe('yoga', () => {
  it('every asana is complete and has a diagram', () => {
    const ids = new Set<string>();
    for (const a of ASANAS) {
      expect(ids.has(a.id)).toBe(false);
      ids.add(a.id);
      expect(POSES[a.pose], a.id).toBeTruthy();
      expect(a.steps.length).toBeGreaterThanOrEqual(3);
      expect(a.breath.length).toBeGreaterThan(10);
      expect(a.benefits.length).toBeGreaterThan(10);
      expect(a.avoid.length).toBeGreaterThan(10);
      expect(YOGA_GROUPS).toContain(a.group);
      expect(a.hold).toBeGreaterThanOrEqual(15);
    }
    for (const g of YOGA_GROUPS) expect(ASANAS.some((a) => a.group === g)).toBe(true);
  });
  it('Surya Namaskar: 12 positions, both legs each round', () => {
    expect(SURYA.length).toBe(12);
    for (const s of SURYA) expect(POSES[s.pose]).toBeTruthy();
    const p = suryaPlan(3);
    expect(p.length).toBe(72);
    expect(p[3].cue).toContain('right');
    expect(p[15].cue).toContain('left');
    expect(p.every((s) => !s.cue.includes('{'))).toBe(true);
    expect(planSeconds(p)).toBe(360);
  });
  it('an asana with two sides holds each side', () => {
    const tree = ASANAS.find((a) => a.id === 'vrikshasana')!;
    const p = asanaPlan(tree);
    expect(p.length).toBe(4);
    expect(planSeconds(p)).toBe(5 + 30 + 5 + 30);
    expect(asanaPlan(ASANAS.find((a) => a.id === 'tadasana')!).length).toBe(2);
  });
});

import { BUILT_IN, cleanFlow, flowPlan, fmtHold, itemSeconds } from '../yoga';

describe('yoga templates', () => {
  it('ready-made templates use real asanas', () => {
    for (const f of BUILT_IN) {
      if (f.surya) continue;
      expect(f.items.length).toBeGreaterThanOrEqual(5);
      for (const it of f.items) expect(ASANAS.some((a) => a.id === it.asana), it.asana).toBe(true);
      expect(flowPlan(f.items).length).toBeGreaterThan(f.items.length);
    }
  });
  it('plays each pose with a move-in, both sides when it has two', () => {
    const p = flowPlan([{ asana: 'tadasana', secs: 40 }, { asana: 'vrikshasana', secs: 20 }]);
    expect(p.map((s) => s.secs)).toEqual([5, 40, 5, 20, 5, 20]);
    expect(p[0].cue).toContain('Get into');
    expect(p[2].cue).toContain('Move into');
    expect(itemSeconds({ asana: 'vrikshasana', secs: 20 })).toBe(45);
  });
  it('cleans saved templates', () => {
    expect(cleanFlow({ id: 'a', name: '  Mine ', items: [{ asana: 'tadasana', secs: 5 }, { asana: 'nope', secs: 30 }, { asana: 'balasana', secs: 9999 }] })).toEqual({ id: 'a', name: 'Mine', items: [{ asana: 'tadasana', secs: 10 }, { asana: 'balasana', secs: 600 }], createdAt: 0 });
    expect(cleanFlow({ id: 'a', name: '   ' })).toBeNull();
    expect(cleanFlow(null)).toBeNull();
  });
  it('formats holds', () => {
    expect(fmtHold(45)).toBe('45 s');
    expect(fmtHold(60)).toBe('1 min');
    expect(fmtHold(90)).toBe('1:30');
  });
});
