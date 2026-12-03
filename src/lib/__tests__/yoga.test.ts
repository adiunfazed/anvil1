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
