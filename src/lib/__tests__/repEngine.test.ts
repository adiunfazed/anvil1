import { describe, expect, it } from 'vitest';
import { HoldTimer, MOVEMENT_ORDER, MOVEMENTS, RepCounter, type Frame, type HoldEvent, type MovementKey, type RepEvent } from '../repEngine';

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
    const keys: MovementKey[] = MOVEMENT_ORDER;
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

  it('every movement: shallow reps are rejected with its own words, clean reps all count', () => {
    for (const key of MOVEMENT_ORDER) {
      const { c, events } = run(key, 20, simulate(key, ['half', 'good', 'half', 'good', 'good'], 31));
      expect(c.count, key).toBe(3);
      const reasons = events.filter((e) => e.type === 'reject').map((e) => (e as any).reason);
      expect(reasons, key).toContain(MOVEMENTS[key].shallow);
    }
  });

  it('getting into position and standing still never counts, for every movement', () => {
    for (const key of MOVEMENT_ORDER) {
      const { c } = run(key, 20, simulate(key, [], 41, { spikes: true }));
      expect(c.count, key).toBe(0);
    }
  });

  it('alternating lunges: every rep on either leg counts', () => {
    const reps = Array.from({ length: 12 }, () => 'good' as RepKind);
    const { c } = run('lunge', 99, simulate('lunge', reps, 51, { alternate: true, spikes: true }));
    expect(c.count).toBe(12);
  });
});

// ---------- holds ----------

function holdSim(key: MovementKey, plan: { kind: 'in' | 'out' | 'lost'; ms: number }[], seed: number) {
  const m = MOVEMENTS[key];
  const r = rng(seed);
  const dir = m.target < m.start ? 1 : -1;
  const D = Math.abs(m.start - m.target);
  const scale = D / 60;
  const inV = m.holdAt === 'target' ? m.target - dir * 4 * scale : m.start;
  const outV = m.holdAt === 'target' ? m.start - dir * D * 0.45 : m.start - dir * D * 0.7;
  const frames: Frame[] = [];
  let t = 0;
  let seenIn = 0;
  const dt = 33;
  // walking into position first: must not count
  for (let k = 0; k < 30; k++, t += dt) frames.push({ t, left: { value: outV, conf: 0.9 }, right: { value: outV, conf: 0.9 } });
  for (const p of plan) {
    for (let k = 0; k < p.ms / dt; k++, t += dt) {
      const v = (p.kind === 'out' ? outV : inV) + (r() - 0.5) * 4 * scale + (r() < 0.03 ? 40 * scale : 0);
      const conf = p.kind === 'lost' ? 0.1 : 0.9;
      frames.push({ t, left: { value: v, conf }, right: { value: v, conf } });
      if (p.kind === 'in') seenIn += dt;
    }
  }
  return { frames, seenIn };
}

describe('hold timer', () => {
  const holds = MOVEMENT_ORDER.filter((k) => MOVEMENTS[k].holdAt);
  it('times only what it sees in position, and stops exactly at the target', () => {
    for (const key of holds) {
      const { frames, seenIn } = holdSim(key, [{ kind: 'in', ms: 4000 }, { kind: 'out', ms: 1500 }, { kind: 'lost', ms: 1500 }, { kind: 'in', ms: 4000 }], 7);
      const h = new HoldTimer(MOVEMENTS[key], 60);
      const evs: HoldEvent[] = [];
      for (const f of frames) evs.push(...h.push(f));
      // arming takes 0.9 s and the median filter a couple of frames; nothing outside or unseen counts
      expect(h.heldMs, key).toBeLessThanOrEqual(seenIn - 900);
      expect(h.heldMs, key).toBeGreaterThan(seenIn - 2200);
      expect(evs.some((e) => e.type === 'out'), key).toBe(true);
      expect(evs.some((e) => e.type === 'paused'), key).toBe(true);
      const capped = new HoldTimer(MOVEMENTS[key], 3);
      let completes = 0;
      for (const f of frames) completes += capped.push(f).filter((e) => e.type === 'complete').length;
      expect(capped.seconds, key).toBe(3);
      expect(completes, key).toBe(1);
    }
  });
  it('sit-ups have no hold', () => {
    expect(() => new HoldTimer(MOVEMENTS.situp, 30)).toThrow();
  });
});

// ---------- end to end: synthetic pose landmarks → signals → engine ----------
import { toFrame, type P } from '../poseSignals';

const JOINTS: Partial<Record<MovementKey, [number, number, number][]>> = {
  // [a, b, c] landmark indices per side; the angle is measured at b
  squat: [[23, 25, 27], [24, 26, 28]],
  pushup: [[11, 13, 15], [12, 14, 16]],
  dip: [[11, 13, 15], [12, 14, 16]],
  pullup: [[11, 13, 15], [12, 14, 16]],
  situp: [[11, 23, 25], [12, 24, 26]],
  'glute-bridge': [[11, 23, 25], [12, 24, 26]],
};

function landmarks(key: MovementKey, deg: number, jitter: () => number, vis = 0.95): P[] {
  const lm: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: vis }));
  JOINTS[key]!.forEach(([a, b, c], side) => {
    const bx = 0.45 + side * 0.04, by = 0.5;
    const L = 0.15;
    const rad = (deg * Math.PI) / 180;
    lm[b] = { x: bx + jitter(), y: by + jitter(), visibility: vis };
    lm[a] = { x: bx + jitter(), y: by - L + jitter(), visibility: vis }; // straight up from the joint
    lm[c] = { x: bx + L * Math.sin(rad) + jitter(), y: by - L * Math.cos(rad) + jitter(), visibility: vis };
  });
  return lm;
}

describe('landmarks through the engine', () => {
  for (const key of Object.keys(JOINTS) as MovementKey[]) {
    it(`${key}: counts clean reps, ignores shallow ones, no phantom reps from setup`, () => {
      const m = MOVEMENTS[key];
      const r = rng(77);
      const j = () => (r() - 0.5) * 0.004;
      const c = new RepCounter(m, 50);
      let t = 0;
      const feed = (from: number, to: number, ms: number) => {
        const n = Math.round(ms / 33);
        for (let k = 0; k <= n; k++, t += 33) c.push(toFrame(key, landmarks(key, from + ((to - from) * k) / n, j), t, 1));
      };
      const dir = m.target < m.start ? 1 : -1;
      const bottom = m.target - dir * 8;
      feed(m.start, m.start - dir * 50, 600); // walking in, wild angles
      feed(m.start - dir * 50, m.start, 600);
      feed(m.start, m.start, 1300); // arming hold
      for (let i = 0; i < 5; i++) {
        feed(m.start, bottom, 700);
        feed(bottom, bottom, 150);
        feed(bottom, m.start, 700);
        feed(m.start, m.start, 300);
        // a shallow one between each good one
        const mid = m.start - dir * Math.abs(m.start - m.target) * 0.5;
        feed(m.start, mid, 500);
        feed(mid, m.start, 500);
        feed(m.start, m.start, 300);
      }
      expect(c.count).toBe(5);
    });
  }
});
