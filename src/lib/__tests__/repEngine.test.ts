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
      // tracking lost through the bottom (~0.5 s). Most movements: this rep can't be confirmed.
      // Push-ups allow a short gap at the bottom of a deep rep (filmed from the front, your face
      // is at the lens), so there it is a real rep.
      for (let k = 0; k < 15; k++) push(bottomGood, 0.2, side);
      move(bottomGood, top, 600, side);
      if (m.bottomGapMs) valid++;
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
    const { events, c } = run('squat', 10, simulate('squat', ['dropout', 'good'], 4));
    expect(events.some((e) => e.type === 'paused')).toBe(true);
    expect(c.count).toBe(1);
  });

  it('push-ups: a short tracking gap at the bottom of a deep rep still counts, a long or shallow one does not', () => {
    // short gap at the bottom, seen coming back up → counts
    expect(run('pushup', 10, simulate('pushup', ['dropout', 'good'], 4)).c.count).toBe(2);
    const m = MOVEMENTS.pushup;
    const build = (depth: number, gapMs: number) => {
      const fr: Frame[] = [];
      let t = 0;
      const at = (v: number | null, n: number) => {
        for (let k = 0; k < n; k++) (fr.push({ t, left: { value: v, conf: v === null ? 0 : 0.9 }, right: { value: v, conf: v === null ? 0 : 0.9 } }), (t += 33));
      };
      at(m.start, 45); // arm at the top
      for (let k = 0; k <= 20; k++) at(m.start - (m.start - depth) * (k / 20), 1); // down
      at(null, Math.round(gapMs / 33)); // lost
      for (let k = 0; k <= 20; k++) at(depth + (m.start - depth) * (k / 20), 1); // up
      at(m.start, 30);
      return fr;
    };
    const target = m.target; // 105
    const deep = target + (m.start - target) * 0.2; // 80% of the way down
    const shallow = target + (m.start - target) * 0.5; // only half way
    expect(run('pushup', 10, { frames: build(deep, 1000), valid: 1 }).c.count).toBe(1);
    expect(run('pushup', 10, { frames: build(deep, 3200), valid: 0 }).c.count).toBe(0); // too long unseen
    expect(run('pushup', 10, { frames: build(shallow, 1000), valid: 0 }).c.count).toBe(0); // not deep enough when lost
  });

  it('adaptive anchor: a user who cannot fully extend still counts, but must go deeper by the same amount', () => {
    const ok = run('pushup', 10, simulate('pushup', ['good', 'good'], 5, { anchorShort: 12 }));
    expect(ok.c.count).toBe(2);
  });

  it('a wide stance never gets a good squat rejected as a lunge', () => {
    const sim = simulate('squat', ['good', 'good', 'good'], 9);
    for (const f of sim.frames) f.split = 0.8; // feet apart, facing the camera
    expect(run('squat', 10, sim).c.count).toBe(3);
  });

  it('push-ups from the side: a half-hidden far arm reading nonsense does not block counting', () => {
    const sim = simulate('pushup', ['good', 'good', 'good', 'good'], 12);
    for (const f of sim.frames) f.right = { value: 170 + Math.sin(f.t) * 3, conf: 0.6 }; // far arm stuck "straight"
    for (const f of sim.frames) f.left = { ...f.left, conf: 0.95 };
    expect(run('pushup', 10, sim).c.count).toBe(4);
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

// ---------- end to end: synthetic full-body pose landmarks → signals + form checks → engine ----------
import { angle, SignalState, toFrame, type P } from '../poseSignals';

const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: P, len: number, deg: number): P => ({ x: a.x + len * Math.cos(rad(deg)), y: a.y + len * Math.sin(rad(deg)), visibility: 0.95 });
type Flaw = 'none' | 'sag' | 'upright' | 'lean' | 'handsDown';

/** A side-view body (image coords, y down) for `key` with its counted angle at `deg`. */
function body(key: MovementKey, deg: number, flaw: Flaw = 'none'): P[] {
  const v = (x: number, y: number): P => ({ x, y, visibility: 0.95 });
  let sh: P, el: P, wr: P, hp: P, kn: P, an: P;
  const U = 0.15, F = 0.14;
  const reach = (th: number) => Math.sqrt(U * U + F * F - 2 * U * F * Math.cos(rad(th))); // shoulder-wrist distance
  const elbowBetween = (a: P, b: P, side: 1 | -1) => {
    // elbow on the circle: law of cosines from a toward b, bent to one side
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const base = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const off = (Math.acos(Math.max(-1, Math.min(1, (U * U + d * d - F * F) / (2 * U * d)))) * 180) / Math.PI;
    return add(a, U, base + side * off);
  };
  switch (key) {
    case 'squat': {
      const f = 180 - deg;
      an = v(0.5, 0.9);
      kn = add(an, 0.2, -90 + f * 0.35);
      hp = add(kn, 0.2, -90 - (f - f * 0.35));
      const lean = flaw === 'lean' ? 75 : f * 0.35;
      sh = add(hp, 0.25, -90 + lean);
      el = add(sh, U, 80);
      wr = add(el, F, 60);
      break;
    }
    case 'pushup': {
      if (flaw === 'upright') {
        // standing, bending the elbows: arm curls are not push-ups
        hp = v(0.5, 0.5); sh = v(0.5, 0.25); an = v(0.5, 0.9); kn = v(0.5, 0.7);
        el = add(sh, U, 90);
        wr = add(el, F, 90 - (180 - deg));
        break;
      }
      wr = v(0.7, 0.85);
      sh = v(0.7, 0.85 - reach(deg));
      el = elbowBetween(sh, wr, -1);
      an = v(0.15, 0.85);
      hp = v((sh.x + an.x) / 2, (sh.y + an.y) / 2 + (flaw === 'sag' ? 0.2 : 0));
      kn = v((hp.x + an.x) / 2, (hp.y + an.y) / 2);
      break;
    }
    case 'dip': {
      wr = v(0.5, 0.55);
      sh = v(0.5, 0.55 - reach(deg));
      el = elbowBetween(sh, wr, -1);
      hp = add(sh, 0.25, 90 - 12);
      kn = add(hp, 0.2, 100);
      an = add(kn, 0.2, 90);
      break;
    }
    case 'pullup': {
      wr = v(0.5, 0.15);
      sh = v(0.5, 0.15 + reach(deg));
      el = elbowBetween(sh, wr, 1);
      if (flaw === 'handsDown') {
        wr = v(0.5, sh.y + 0.25);
        el = elbowBetween(sh, wr, 1);
        sh = v(0.5, sh.y);
      }
      hp = add(sh, 0.25, 90);
      kn = add(hp, 0.2, 90);
      an = add(kn, 0.2, 90);
      break;
    }
    case 'situp': {
      hp = v(0.5, 0.85);
      kn = add(hp, 0.2, -45);
      an = v(0.78, 0.85);
      sh = add(hp, 0.25, -45 - deg);
      el = add(sh, U, -deg);
      wr = add(el, F, -deg);
      break;
    }
    case 'glute-bridge': {
      sh = v(0.2, 0.85);
      kn = v(0.65, 0.7);
      an = v(0.75, 0.86);
      // find the hip height that makes the angle at the hip = deg
      let lo = 0.767, hi = 0.97; // below the shoulder-knee line, where the angle shrinks as the hips drop
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        const a = angle(sh, v(0.45, mid), kn);
        if (a < deg) hi = mid; else lo = mid;
      }
      hp = v(0.45, (lo + hi) / 2);
      el = add(sh, U, 0);
      wr = add(el, F, 0);
      break;
    }
    case 'calf-raise': {
      hp = v(0.5, 0.45); kn = v(0.5, 0.65); an = v(0.5, 0.85);
      sh = add(hp, 0.25, -90);
      el = add(sh, U, 90); wr = add(el, F, 90);
      const shin = 0.2;
      const toe = v(0.56, 0.88);
      const heel = v(0.47, toe.y - (deg * shin) / 100);
      const lm0: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.2 }));
      const both = (l: number, r: number, p: P) => ((lm0[l] = { ...p }), (lm0[r] = { ...p, x: p.x + 0.003 }));
      both(11, 12, sh); both(13, 14, el); both(15, 16, wr); both(23, 24, hp); both(25, 26, kn); both(27, 28, an); both(29, 30, heel); both(31, 32, toe);
      return lm0;
    }
    case 'lunge': {
      // left leg in front doing the work, right leg behind; feet well apart
      const f = 180 - deg;
      const anF = v(0.62, 0.9), anB = v(0.3, 0.9);
      const knF = add(anF, 0.2, -90 + f * 0.3);
      hp = add(knF, 0.2, -90 - (f - f * 0.3));
      const knB = v(hp.x - 0.08, Math.min(0.88, hp.y + 0.19));
      sh = add(hp, 0.25, -90 + 5);
      el = add(sh, U, 90); wr = add(el, F, 90);
      const lm0: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.2 }));
      const set = (i: number, p: P) => (lm0[i] = { ...p, visibility: 0.9 });
      set(11, sh); set(12, { ...sh, x: sh.x + 0.003 }); set(13, el); set(14, el); set(15, wr); set(16, wr);
      set(23, hp); set(24, { ...hp, x: hp.x + 0.003 });
      set(25, knF); set(27, anF); set(29, anF); set(31, { ...anF, x: anF.x + 0.04 });
      // the back leg stays fairly straight-ish so it never looks like the working leg
      set(26, v(hp.x - 0.12, hp.y + 0.17)); set(28, anB); set(30, anB); set(32, { ...anB, x: anB.x + 0.04 });
      void knB;
      return lm0;
    }
    default:
      throw new Error('no body for ' + key);
  }
  const lm: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.2 }));
  const put = (l: number, r: number, p: P) => ((lm[l] = { ...p }), (lm[r] = { x: p.x + 0.003, y: p.y + 0.002, visibility: 0.9 }));
  put(11, 12, sh); put(13, 14, el); put(15, 16, wr); put(23, 24, hp); put(25, 26, kn); put(27, 28, an);
  put(29, 30, { ...an, x: an.x - 0.02 }); put(31, 32, { ...an, x: an.x + 0.04 });
  lm[0] = { ...sh, y: sh.y - 0.06 };
  return lm;
}

function runBody(key: MovementKey, script: (feed: (from: number, to: number, ms: number, flaw?: Flaw) => void, m: (typeof MOVEMENTS)[MovementKey]) => void) {
  const m = MOVEMENTS[key];
  const r = rng(77);
  const c = new RepCounter(m, 50);
  const events: RepEvent[] = [];
  let t = 0;
  const st = new SignalState(); // as in the app: side-on bodies must keep working through it
  const feed = (from: number, to: number, ms: number, flaw: Flaw = 'none') => {
    const n = Math.max(1, Math.round(ms / 33));
    for (let k = 0; k <= n; k++, t += 33) {
      const lm = body(key, from + ((to - from) * k) / n, flaw).map((p) => ({ ...p, x: p.x + (r() - 0.5) * 0.004, y: p.y + (r() - 0.5) * 0.004 }));
      events.push(...c.push(toFrame(key, lm, t, 1, 'y', st)));
      if (st.view !== 'side') throw new Error(`${key}: side view read as front`);
    }
  };
  script(feed, m);
  return { c, events };
}

const BODY_KEYS: MovementKey[] = ['squat', 'pushup', 'dip', 'pullup', 'situp', 'glute-bridge', 'calf-raise', 'lunge'];

describe('full-body landmarks through the engine', () => {
  for (const key of BODY_KEYS) {
    it(`${key}: clean reps count, shallow ones don't, setup never does`, () => {
      const { c } = runBody(key, (feed, m) => {
        const dir = m.target < m.start ? 1 : -1;
        const bottom = m.target - dir * 8;
        const mid = m.start - dir * Math.abs(m.start - m.target) * 0.5;
        feed(m.start, m.start - dir * 40, 600);
        feed(m.start - dir * 40, m.start, 600);
        feed(m.start, m.start, 1300);
        for (let i = 0; i < 5; i++) {
          feed(m.start, bottom, 700); feed(bottom, bottom, 150); feed(bottom, m.start, 700); feed(m.start, m.start, 300);
          feed(m.start, mid, 500); feed(mid, m.start, 500); feed(m.start, m.start, 300);
        }
      });
      expect(c.count).toBe(5);
    });
  }

  it('push-up with sagging hips is not counted, and says why while it happens', () => {
    const { c, events } = runBody('pushup', (feed, m) => {
      feed(m.start, m.start, 1300);
      feed(m.start, 90, 700); feed(90, 90, 150); feed(90, m.start, 700); feed(m.start, m.start, 300); // good
      feed(m.start, 90, 700, 'sag'); feed(90, 90, 150, 'sag'); feed(90, m.start, 700, 'sag'); feed(m.start, m.start, 300); // sag
    });
    expect(c.count).toBe(1);
    expect(events.some((e) => e.type === 'form' && /sagging/.test(e.issue))).toBe(true);
    expect(events.some((e) => e.type === 'reject' && /sagging/.test(e.reason))).toBe(true);
  });

  it('standing arm bends never count as push-ups', () => {
    const { c, events } = runBody('pushup', (feed, m) => {
      feed(m.start, m.start, 1500, 'upright');
      for (let i = 0; i < 5; i++) { feed(m.start, 90, 600, 'upright'); feed(90, m.start, 600, 'upright'); }
    });
    expect(c.count).toBe(0);
    expect(events.some((e) => e.type === 'form' && e.issue === 'Get down into a plank')).toBe(true);
  });

  it('a squat bent over at the hips is rejected: chest up', () => {
    const { c, events } = runBody('squat', (feed, m) => {
      feed(m.start, m.start, 1300);
      feed(m.start, 95, 800, 'lean'); feed(95, 95, 150, 'lean'); feed(95, m.start, 800); feed(m.start, m.start, 300);
    });
    expect(c.count).toBe(0);
    expect(events.some((e) => e.type === 'reject' && e.reason === 'Keep your chest up')).toBe(true);
  });

  it('pull-ups with the hands off the bar never count', () => {
    const { c } = runBody('pullup', (feed, m) => {
      feed(m.start, m.start, 1500, 'handsDown');
      for (let i = 0; i < 4; i++) { feed(m.start, 70, 700, 'handsDown'); feed(70, m.start, 700, 'handsDown'); }
    });
    expect(c.count).toBe(0);
  });
});

describe('phone on its side (landscape)', () => {
  const rotate = (lm: P[]) => lm.map((p) => ({ ...p, x: p.y, y: 1 - p.x })); // body turned 90° in the image
  it('push-ups still count when the phone lies sideways and we know it', () => {
    const m = MOVEMENTS.pushup;
    const c = new RepCounter(m, 20);
    const sig = new SignalState();
    let t = 0;
    const feed = (from: number, to: number, ms: number) => {
      const n = Math.round(ms / 33);
      for (let k = 0; k <= n; k++, t += 33) c.push(toFrame('pushup', rotate(body('pushup', from + ((to - from) * k) / n)), t, 1, 'x', sig));
    };
    feed(m.start, m.start, 1300);
    for (let i = 0; i < 4; i++) { feed(m.start, 90, 700); feed(90, 90, 150); feed(90, m.start, 700); feed(m.start, m.start, 300); }
    expect(c.count).toBe(4);
  });
});

// ---------- push-ups filmed from the front (phone on the floor facing you) ----------
describe('front-on push-ups', () => {
  const ASPECT = 0.75; // portrait camera
  const WR_Y = 0.66;
  /** A front-view body: `r` = shoulders' height above the hands, in shoulder widths. */
  function front(r: number, opts: { standing?: boolean; handGlitch?: boolean; narrow?: boolean } = {}): P[] {
    const lm: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
    const half = opts.narrow ? 0.06 : 0.15; // shoulder half-width in x
    const W = 2 * half * ASPECT;
    const shY = WR_Y - r * W;
    const set = (i: number, x: number, y: number, v = 0.95) => (lm[i] = { x, y, visibility: v });
    set(0, 0.5, shY - 0.08); // nose
    set(11, 0.5 + half, shY);
    set(12, 0.5 - half, shY);
    set(13, 0.5 + half + 0.03, (shY + WR_Y) / 2, 0.8);
    set(14, 0.5 - half - 0.03, (shY + WR_Y) / 2, 0.8);
    set(15, 0.5 + half + 0.02, opts.handGlitch ? WR_Y - 0.2 : WR_Y, 0.8);
    set(16, 0.5 - half - 0.02, WR_Y, 0.8);
    set(23, 0.56, shY + 0.12, 0.8); // hips just behind and below the shoulders
    set(24, 0.44, shY + 0.12, 0.8);
    if (opts.standing) {
      set(25, 0.56, 0.9, 0.9); // knees clearly in view, far below the hands
      set(26, 0.44, 0.9, 0.9);
    } else {
      set(25, 0.56, shY + 0.2, 0.2); // hidden behind the body
      set(26, 0.44, shY + 0.2, 0.2);
    }
    return lm;
  }
  function runFront(path: { r: number; ms: number; standing?: boolean; glitchEvery?: number; narrowAt?: number[] }[]) {
    const st = new SignalState();
    const c = new RepCounter(MOVEMENTS.pushup, 20);
    const events: RepEvent[] = [];
    let t = 0;
    let prev = path[0].r;
    let n = 0;
    for (const seg of path) {
      const steps = Math.max(1, Math.round(seg.ms / 33));
      for (let k = 1; k <= steps; k++) {
        const r = prev + (seg.r - prev) * (k / steps);
        n++;
        const lm = front(r, { standing: seg.standing, handGlitch: !!seg.glitchEvery && n % seg.glitchEvery === 0, narrow: seg.narrowAt?.includes(k) });
        events.push(...c.push(toFrame('pushup', lm, t, ASPECT, 'y', st)));
        t += 33;
      }
      prev = seg.r;
    }
    return { c, events, st };
  }
  const TOP = 1.5;
  const rep = (bottom: number) => [
    { r: bottom, ms: 700 },
    { r: bottom, ms: 150 },
    { r: TOP, ms: 700 },
    { r: TOP, ms: 400 },
  ];

  it('counts good reps from the front, with the depth taken from your own top position', () => {
    const { c, st } = runFront([{ r: TOP, ms: 1500 }, ...rep(0.65), ...rep(0.7), ...rep(0.6)]);
    expect(st.view).toBe('front');
    expect(c.count).toBe(3);
  });
  it('arm length does not matter: a longer-armed person (bigger top) is judged against their own top', () => {
    const T2 = 1.9;
    const r2 = (b: number) => [{ r: b, ms: 700 }, { r: b, ms: 150 }, { r: T2, ms: 700 }, { r: T2, ms: 400 }];
    expect(runFront([{ r: T2, ms: 1500 }, ...r2(0.85), ...r2(0.9)]).c.count).toBe(2);
  });
  it('half reps from the front are not counted, and say "Go lower"', () => {
    const { c, events } = runFront([{ r: TOP, ms: 1500 }, ...rep(1.1), ...rep(1.05)]);
    expect(c.count).toBe(0);
    expect(events.some((e) => e.type === 'reject' && e.reason === 'Go lower')).toBe(true);
  });
  it('standing in front of the phone never counts', () => {
    const { c, events } = runFront([{ r: TOP, ms: 1500, standing: true }, ...rep(0.6).map((s) => ({ ...s, standing: true }))]);
    expect(c.count).toBe(0);
    expect(events.some((e) => e.type === 'form' && e.issue === 'Get down into a plank')).toBe(true);
  });
  it('glitch frames (a hand thrown somewhere, a collapsed skeleton) never count or nag while you hold the top', () => {
    const { c, events } = runFront([
      { r: TOP, ms: 1500 },
      { r: TOP, ms: 3000, glitchEvery: 7 },
      { r: TOP, ms: 1500, narrowAt: [5, 6, 20, 33] },
    ]);
    expect(c.count).toBe(0);
    expect(events.filter((e) => e.type === 'reject' || e.type === 'paused')).toEqual([]);
  });
  it('glitches during real reps do not cost reps', () => {
    const glitchy = (b: number) => rep(b).map((s) => ({ ...s, glitchEvery: 9 }));
    expect(runFront([{ r: TOP, ms: 1500 }, ...glitchy(0.6), ...glitchy(0.65), ...glitchy(0.6)]).c.count).toBe(3);
  });
});

// ---------- a real recording ----------
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

describe('real phone recording: 2 push-ups filmed from the front', () => {
  // Pose landmarks extracted from a user's screen recording (phone on the floor facing them,
  // face filling the camera at the bottom, tracking lost for over a second each rep).
  const fx = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/pushup-front-video.json', import.meta.url)), 'utf8')) as { aspect: number; keep: number[]; frames: [number, number[][] | null][] };
  const toLm = (pts: number[][] | null): P[] | undefined => {
    if (!pts) return undefined;
    const lm: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
    fx.keep.forEach((i, k) => (lm[i] = { x: pts[k][0], y: pts[k][1], visibility: pts[k][2] }));
    return lm;
  };
  it('counts exactly 2, with no false "go lower" while holding the top', () => {
    const st = new SignalState();
    const c = new RepCounter(MOVEMENTS.pushup, 5);
    const events: RepEvent[] = [];
    for (const [t, pts] of fx.frames) events.push(...c.push(toFrame('pushup', toLm(pts), t, fx.aspect, 'y', st)));
    expect(st.view).toBe('front');
    expect(c.count).toBe(2);
    expect(events.filter((e) => e.type === 'reject')).toEqual([]);
  });
});

// ---------- squats filmed from the front ----------
describe('front-on squats', () => {
  const ASPECT = 0.75;
  const ANKLE_Y = 0.9;
  const STAND = 0.4; // hip height above the ankles when standing, in image heights
  function front(q: number): P[] {
    const lm: P[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
    const set = (i: number, x: number, y: number, v = 0.95) => (lm[i] = { x, y, visibility: v });
    const hipY = ANKLE_Y - STAND * q;
    const shY = hipY - 0.25;
    set(0, 0.5, shY - 0.08);
    set(11, 0.6, shY); set(12, 0.4, shY);
    set(13, 0.64, shY + 0.12); set(14, 0.36, shY + 0.12);
    set(15, 0.62, shY + 0.2); set(16, 0.38, shY + 0.2);
    set(23, 0.57, hipY); set(24, 0.43, hipY);
    set(25, 0.6, (hipY + ANKLE_Y) / 2); set(26, 0.4, (hipY + ANKLE_Y) / 2); // knees out over the toes
    set(27, 0.58, ANKLE_Y); set(28, 0.42, ANKLE_Y);
    return lm;
  }
  function run(bottoms: number[]) {
    const st = new SignalState();
    const c = new RepCounter(MOVEMENTS.squat, 20);
    const events: RepEvent[] = [];
    let t = 0;
    let prev = 1;
    const go = (q: number, ms: number) => {
      const n = Math.max(1, Math.round(ms / 33));
      for (let k = 1; k <= n; k++, t += 33) events.push(...c.push(toFrame('squat', front(prev + (q - prev) * (k / n)), t, ASPECT, 'y', st)));
      prev = q;
    };
    go(1, 1500);
    for (const b of bottoms) (go(b, 800), go(b, 150), go(1, 800), go(1, 400));
    return { c, events, st };
  }
  it('counts squats to depth from the front', () => {
    const r = run([0.7, 0.72, 0.65]);
    expect(r.st.view).toBe('front');
    expect(r.c.count).toBe(3);
  });
  it('the line matches the side view: hips at 76% of standing height counts, 80% does not', () => {
    expect(run([0.76]).c.count).toBe(1);
    const shallow = run([0.8, 0.88]);
    expect(shallow.c.count).toBe(0);
    expect(shallow.events.some((e) => e.type === 'reject' && e.reason === 'Go lower')).toBe(true);
  });
});
