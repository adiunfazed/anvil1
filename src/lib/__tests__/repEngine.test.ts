import { describe, expect, it } from 'vitest';
import { MOVEMENTS, RepCounter, type Frame, type MovementKey, type RepEvent } from '../repEngine';

// Deterministic PRNG so failures are reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

interface Sim {
  frames: Frame[];
  valid: number; // reps a human judge would count
}

type RepKind = 'good' | 'half' | 'fast' | 'dropout';

export function simulate(key: MovementKey, reps: RepKind[], seed: number, opts: { anchorShort?: number; spikes?: boolean; alternate?: boolean } = {}): Sim {
  const m = MOVEMENTS[key];
  const r = rng(seed);
  const dir = m.target < m.start ? 1 : -1;
  const D = Math.abs(m.start - m.target);
  const short = opts.anchorShort ?? 0; // user can't fully reach nominal start
  const unitScale = D / 60; // noise relative to range (calf raise is in small units)
  const top = m.start - dir * short;
  const frames: Frame[] = [];
  let t = 0;
  const dt = 33;
  let otherLeg = false;
  const push = (v: number, conf = 0.9, side: 'both' | 'left' | 'right' = 'both') => {
    let noisy = v + (r() - 0.5) * 6 * unitScale;
    if (opts.spikes && r() < 0.03) noisy += (r() < 0.5 ? -1 : 1) * 40 * unitScale; // one mistracked frame
    const restV = top + (r() - 0.5) * 4 * unitScale;
    const L = side === 'right' ? restV : noisy;
    const R = side === 'left' ? restV : noisy;
    frames.push({ t, left: { value: L, conf }, right: { value: R, conf }, split: key === 'lunge' ? 0.5 : key === 'squat' ? 0.1 : null });
    t += dt;
  };
  const hold = (v: number, ms: number, side: 'both' | 'left' | 'right' = 'both') => {
    for (let k = 0; k < ms / dt; k++) push(v, 0.9, side);
  };
  const move = (a: number, b: number, ms: number, side: 'both' | 'left' | 'right' = 'both', conf = 0.9) => {
    const steps = Math.max(2, Math.round(ms / dt));
    for (let k = 0; k <= steps; k++) push(a + ((b - a) * k) / steps, conf, side);
  };

  // getting into position: big motion that must NOT be rep one
  move(m.start - dir * D * 1.1, top, 1200);
  move(top, m.start - dir * D * 0.8, 500);
  move(m.start - dir * D * 0.8, top, 500);
  hold(top, 1200); // arming hold

  let valid = 0;
  const bottomGood = m.target - dir * (6 * unitScale + 4 * unitScale) - dir * short; // past target, shifted with anchor
  for (const kind of reps) {
    const side = key === 'lunge' && opts.alternate ? ((otherLeg = !otherLeg) ? 'left' : 'right') : 'both';
    if (kind === 'good') {
      move(top, bottomGood, 700, side);
      hold(bottomGood, 150, side);
      move(bottomGood, top, 700, side);
      valid++;
    } else if (kind === 'half') {
      const mid = m.start - dir * D * 0.55;
      move(top, mid, 500, side);
      move(mid, top, 500, side);
    } else if (kind === 'fast') {
      move(top, bottomGood, 250, side);
      move(bottomGood, top, 250, side);
    } else if (kind === 'dropout') {
      move(top, bottomGood, 600, side);
      // tracking lost through the bottom → this rep cannot be confirmed
      for (let k = 0; k < 15; k++) push(bottomGood, 0.2, side);
      move(bottomGood, top, 600, side);
    }
    hold(top, 400 + r() * 400, side);
  }
  return { frames, valid };
}

export function run(key: MovementKey, target: number, sim: Sim) {
  const c = new RepCounter(MOVEMENTS[key], target);
  const events: RepEvent[] = [];
  let maxSeen = 0;
  for (const f of sim.frames) {
    for (const e of c.push(f)) {
      events.push(e);
      if (e.type === 'rep') maxSeen = Math.max(maxSeen, e.count);
    }
  }
  return { c, events, maxSeen };
}

describe('rep engine', () => {
  it('does not count getting into position, then counts clean reps', () => {
    const sim = simulate('pushup', ['good', 'good', 'good', 'good', 'good'], 1);
    const { c } = run('pushup', 20, sim);
    expect(c.count).toBe(5);
  });

  it('50 simulated sets: no phantom reps, never over target', () => {
    const keys: MovementKey[] = ['pushup', 'squat', 'lunge', 'glute-bridge', 'calf-raise'];
    const kinds: RepKind[] = ['good', 'good', 'good', 'half', 'fast', 'dropout'];
    let totalValid = 0;
    let totalCounted = 0;
    for (let i = 0; i < 50; i++) {
      const key = keys[i % keys.length];
      const r = rng(1000 + i);
      const reps: RepKind[] = Array.from({ length: 6 + Math.floor(r() * 10) }, () => kinds[Math.floor(r() * kinds.length)]);
      const sim = simulate(key, reps, 2000 + i, { spikes: true, anchorShort: (i % 3) * 5 * (MOVEMENTS[key].anchorMax / 14), alternate: key === 'lunge' });
      const target = i % 4 === 0 ? Math.max(1, sim.valid - 2) : 99; // some sets hit their target early
      const { c, maxSeen } = run(key, target, sim);
      const expected = Math.min(target, sim.valid);
      expect(c.count, `set ${i} (${key}) ${reps.join(',')}`).toBe(expected);
      expect(maxSeen).toBeLessThanOrEqual(target);
      totalValid += expected;
      totalCounted += c.count;
    }
    expect(totalCounted).toBe(totalValid);
  });

  it('target lock: a 25-rep set never reads 26', () => {
    const sim = simulate('squat', Array.from({ length: 30 }, () => 'good' as RepKind), 7);
    const { c, events } = run('squat', 25, sim);
    expect(c.count).toBe(25);
    expect(events.filter((e) => e.type === 'complete')).toHaveLength(1);
  });

  it('explains rejections', () => {
    const { events } = run('squat', 10, simulate('squat', ['half', 'fast'], 3));
    const reasons = events.filter((e) => e.type === 'reject').map((e) => (e as any).reason);
    expect(reasons).toContain('Go lower');
    expect(reasons).toContain('Slow down');
  });

  it('low confidence pauses and never guesses', () => {
    const { events, c } = run('pushup', 10, simulate('pushup', ['dropout', 'good'], 4));
    expect(events.some((e) => e.type === 'paused')).toBe(true);
    expect(c.count).toBe(1);
  });

  it('adaptive anchor: a user who cannot fully extend still counts, but must go deeper by the same amount', () => {
    const ok = run('pushup', 10, simulate('pushup', ['good', 'good'], 5, { anchorShort: 12 }));
    expect(ok.c.count).toBe(2);
  });

  it('a squat-stance lunge is rejected as a squat', () => {
    const sim = simulate('lunge', ['good', 'good'], 9);
    for (const f of sim.frames) f.split = 0.1;
    const { c, events } = run('lunge', 10, sim);
    expect(c.count).toBe(0);
    expect(events.some((e) => e.type === 'reject' && e.reason === 'That looked like a squat')).toBe(true);
  });
});
