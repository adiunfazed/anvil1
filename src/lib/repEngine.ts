/**
 * Camera rep counter — pure state machine, no camera or DOM. Feed it one frame at a time.
 *
 * Every movement is reduced to a 1-D "signal" per body side (a joint angle in degrees, or a
 * normalised displacement) plus a confidence. A rep = leave the START position, reach the
 * TARGET, return to START. The rules in the spec are implemented here:
 *  - arming gate: the start position must be held `armMs` before counting begins
 *  - median-of-3 smoothing on every side's signal
 *  - adaptive anchoring: start re-anchored to what the user actually holds (up to `anchorMax`
 *    short of nominal); the target moves by the same amount so required range never shrinks
 *  - side locking: tracked side is fixed mid-rep; hand-over only while at the start position
 *  - minimum rep duration, minimum time at the target, minimum travel
 *  - target lock: never counts past `target`
 *  - explained rejections; low confidence pauses and never guesses
 */

export type MovementKey = 'pushup' | 'squat' | 'lunge' | 'glute-bridge' | 'calf-raise' | 'situp' | 'dip' | 'pullup';

export interface Movement {
  key: MovementKey;
  name: string;
  exerciseId: string; // catalogue id this logs into
  start: number; // nominal start-position signal
  target: number; // nominal target signal (bottom for squat, top for bridge)
  anchorMax: number; // how far short of nominal start the anchor may move
  returnTol: number; // must come back within this of the anchor to finish a rep
  armTol: number; // how close to (anchored) start counts as "in position" while arming
  minRepMs: number;
  minHoldMs: number; // time spent at/after the target before coming back
  bilateral: boolean; // true = both sides move together (squat, push-up)
  hint: string; // framing hint when tracking is lost
  setup: string; // where to put the phone
  shallow: string; // what to say when a rep doesn't reach the target
  /** timed hold: which position is held ('start' = top/plank/hang, 'target' = bottom/top of the rep), null = no hold */
  holdAt: 'start' | 'target' | null;
  holdName: string; // what the hold is called in the log
  /**
   * Tracking may drop for up to this long at the bottom of a deep rep and the rep still counts
   * (a push-up filmed from the front puts your face right at the lens). Only after the rep was
   * seen going at least 75% of the way down, and only if you're then seen coming back up.
   */
  bottomGapMs?: number;
}

export const MOVEMENTS: Record<MovementKey, Movement> = {
  pushup: { key: 'pushup', name: 'Push-up', exerciseId: 'push-up', start: 160, target: 105, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 700, minHoldMs: 60, bilateral: true, hint: 'Keep your head, shoulders and hands in view.', setup: 'Phone on the floor, facing you or side-on.', shallow: 'Go lower', holdAt: 'start', holdName: 'High Plank', bottomGapMs: 2500 },
  squat: { key: 'squat', name: 'Squat', exerciseId: 'bodyweight-squat', start: 165, target: 105, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 800, minHoldMs: 60, bilateral: true, hint: 'Step back so your hips, knees and feet are in frame.', setup: 'Phone 2–3 m away, facing you or side-on, head to feet in view.', shallow: 'Go lower', holdAt: 'target', holdName: 'Squat Hold' },
  lunge: { key: 'lunge', name: 'Lunge', exerciseId: 'lunge', start: 165, target: 110, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 800, minHoldMs: 60, bilateral: false, hint: 'Step back so both legs are in frame.', setup: 'Stand side-on, 2–3 m away, both legs in view.', shallow: 'Go lower', holdAt: 'target', holdName: 'Split Squat Hold' },
  'glute-bridge': { key: 'glute-bridge', name: 'Glute bridge', exerciseId: 'glute-bridge', start: 125, target: 165, anchorMax: 10, returnTol: 15, armTol: 20, minRepMs: 700, minHoldMs: 100, bilateral: true, hint: 'Keep shoulders, hips and knees in frame.', setup: 'Phone on the floor at hip height, side-on.', shallow: 'Hips higher', holdAt: 'target', holdName: 'Glute Bridge Hold' },
  'calf-raise': { key: 'calf-raise', name: 'Calf raise', exerciseId: 'bodyweight-calf-raise', start: 0, target: 9, anchorMax: 3, returnTol: 3, armTol: 3, minRepMs: 600, minHoldMs: 80, bilateral: true, hint: 'Keep your feet and knees in frame, with good light.', setup: 'Phone low, side-on, feet clearly visible.', shallow: 'Rise higher', holdAt: 'target', holdName: 'Calf Raise Hold' },
  situp: { key: 'situp', name: 'Sit-up', exerciseId: 'sit-up', start: 125, target: 70, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 900, minHoldMs: 60, bilateral: true, hint: 'Keep shoulders, hips and knees in frame.', setup: 'Phone on the floor, 2 m to your side.', shallow: 'Come all the way up', holdAt: null, holdName: '' },
  dip: { key: 'dip', name: 'Dip', exerciseId: 'chest-dip', start: 160, target: 95, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 700, minHoldMs: 60, bilateral: true, hint: 'Keep shoulders, elbows and hands in frame.', setup: 'Phone at chest height, side-on, 2 m away.', shallow: 'Go lower', holdAt: 'start', holdName: 'Dip Support Hold' },
  pullup: { key: 'pullup', name: 'Pull-up', exerciseId: 'pull-up', start: 160, target: 80, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 800, minHoldMs: 60, bilateral: true, hint: 'Step the phone back so hands, elbows and shoulders are in frame.', setup: 'Phone on the floor 2–3 m in front, angled up at the bar.', shallow: 'Pull higher', holdAt: 'start', holdName: 'Dead Hang' },
};

/** Order shown in the app. */
export const MOVEMENT_ORDER: MovementKey[] = ['pushup', 'squat', 'lunge', 'glute-bridge', 'calf-raise', 'situp', 'dip', 'pullup'];

export interface SideReading {
  value: number | null;
  conf: number; // 0..1
}
export interface Frame {
  t: number; // ms
  left: SideReading;
  right: SideReading;
  /** horizontal ankle separation ÷ leg length (squat vs lunge stance), when known */
  split?: number | null;
  /**
   * Form check for this frame, from the whole body (not just the counted joint).
   * undefined = not checked (tests that only exercise the angle logic); null issue = good form.
   */
  posture?: { issue: string | null; framing?: boolean };
}

export type RepEvent =
  | { type: 'armed' }
  | { type: 'rep'; count: number }
  | { type: 'complete'; count: number }
  | { type: 'reject'; reason: string }
  | { type: 'paused'; hint: string }
  | { type: 'resumed' }
  /** live form feedback while it happens: a rep with bad form will not count */
  | { type: 'form'; issue: string; framing?: boolean };

type Side = 'left' | 'right';
type Phase = 'arming' | 'top' | 'moving';

export const MIN_CONF = 0.55;
const ARM_MS = 900;
const LOST_MS = 400; // conf below threshold this long → pause (short blips are normal detector noise)
const BAD_FORM_FRAMES = 5; // this many bad-form frames in a row spoil a rep (one glitchy frame doesn't)
const FORM_REPEAT_MS = 1800; // don't repeat the same form message faster than this

export class RepCounter {
  readonly m: Movement;
  readonly target: number;
  count = 0;
  phase: Phase = 'arming';
  paused = false;
  private dir: number; // +1 if signal decreases toward target
  private D: number; // nominal travel
  private buf: Record<Side, number[]> = { left: [], right: [] };
  private side: Side | null = null;
  private offset = 0; // adaptive anchor offset in depth units (0..anchorMax)
  private armWin: [number, number][] = [];
  private repStart = 0;
  private maxDepth = 0;
  private reachedAt: number | null = null;
  private lowSince: number | null = null;
  private maxSplit = 0;
  private near: Side = 'left';
  /** how far into the rep you are right now: 0 = start position, 1 = deep enough to count */
  live: number | null = null;
  private badRun = 0; // consecutive bad-form frames
  private spoiled: string | null = null; // form issue that ruined the current rep
  private lastForm: { issue: string; t: number } | null = null;

  constructor(m: Movement, target: number) {
    this.m = m;
    this.target = Math.max(1, Math.floor(target));
    this.dir = m.target < m.start ? 1 : -1;
    this.D = Math.abs(m.start - m.target);
  }

  /** depth: 0 at nominal start, D at nominal target, regardless of direction */
  private depth(v: number): number {
    return (this.m.start - v) * this.dir;
  }

  private smooth(side: Side, v: number | null, conf: number): number | null {
    const b = this.buf[side];
    if (v === null || conf < MIN_CONF) {
      b.length = 0;
      return null;
    }
    b.push(v);
    if (b.length > 3) b.shift();
    if (b.length < 3) return null;
    const s = [...b].sort((a, c) => a - c);
    return s[1];
  }

  get done(): boolean {
    return this.count >= this.target;
  }

  /** Is the current tracking gap a short one at the bottom of a deep rep? */
  private bridging(t: number): boolean {
    return !!this.m.bottomGapMs && this.phase === 'moving' && this.lowSince !== null && t - this.lowSince <= this.m.bottomGapMs && this.maxDepth - this.offset >= this.D * 0.75;
  }

  /** Say a form issue out loud, but not the same one over and over. */
  private say(ev: RepEvent[], issue: string, t: number, framing?: boolean) {
    if (this.lastForm && this.lastForm.issue === issue && t - this.lastForm.t < FORM_REPEAT_MS) return;
    this.lastForm = { issue, t };
    ev.push({ type: 'form', issue, framing });
  }

  push(f: Frame): RepEvent[] {
    const ev: RepEvent[] = [];
    if (this.done) return ev;
    const issue = f.posture ? f.posture.issue : null;
    this.badRun = issue ? this.badRun + 1 : 0;
    const badForm = this.badRun >= BAD_FORM_FRAMES;
    const L = this.smooth('left', f.left.value, f.left.conf);
    const R = this.smooth('right', f.right.value, f.right.conf);
    const dl = L === null ? null : this.depth(L);
    const dr = R === null ? null : this.depth(R);

    // ---- confidence gate ----
    const tracked = this.side ? (this.side === 'left' ? dl : dr) : dl ?? dr;
    const usable = this.m.bilateral ? dl !== null || dr !== null : tracked !== null;
    if (!usable) {
      if (this.lowSince === null) this.lowSince = f.t;
      if (!this.paused && f.t - this.lowSince >= LOST_MS && !this.bridging(f.t)) {
        this.paused = true;
        // a rep in progress cannot be completed on frames we didn't see
        if (this.phase === 'moving') this.phase = 'top';
        this.maxDepth = 0;
        this.reachedAt = null;
        ev.push({ type: 'paused', hint: this.m.hint });
      }
      return ev;
    }
    // came back from a short gap at the bottom of a deep rep: the bottom was reached while unseen
    if (this.lowSince !== null && !this.paused && this.bridging(f.t) && this.reachedAt === null) this.reachedAt = this.lowSince;
    this.lowSince = null;
    if (this.paused) {
      this.paused = false;
      ev.push({ type: 'resumed' });
      // must be back near the start before anything counts again
      if (this.phase !== 'arming') this.phase = 'top';
    }

    // bilateral: when both sides agree, average them (steadier). From the side the far limb is
    // half hidden and its angle is often wrong, so when they disagree trust the side the camera
    // sees better, and keep trusting it.
    if (this.m.bilateral && dl !== null && dr !== null && Math.abs(f.left.conf - f.right.conf) > 0.05) {
      this.near = f.left.conf >= f.right.conf ? 'left' : 'right';
    }
    const pick = (): number | null => {
      if (this.m.bilateral) {
        if (dl !== null && dr !== null) {
          if (Math.abs(dl - dr) <= 20) return (dl + dr) / 2;
          return this.near === 'right' ? dr : dl;
        }
        return dl ?? dr;
      }
      return this.side === 'left' ? dl : this.side === 'right' ? dr : null;
    };

    // ---- arming ----
    if (this.phase === 'arming') {
      if (!this.m.bilateral) {
        // choose the side currently in view and straightest; re-chosen until armed
        this.side = dl !== null && (dr === null || dl <= dr) ? 'left' : dr !== null ? 'right' : null;
      }
      const d = pick();
      if (d === null) return ev;
      if (badForm) {
        // can't arm in the wrong position (e.g. standing up for push-ups); while getting set up
        // this is guidance, not a fault
        this.armWin = [];
        this.say(ev, issue!, f.t, true);
        return ev;
      }
      const inPos = d <= this.m.anchorMax + this.m.armTol && d >= -this.m.armTol * 2;
      if (!inPos) {
        this.armWin = [];
        return ev;
      }
      // the hold must be STILL: keep a window whose spread is small, drop older samples otherwise
      this.armWin.push([f.t, d]);
      const steady = Math.max(2, this.m.armTol * 0.4);
      for (;;) {
        const vals = this.armWin.map((x) => x[1]);
        if (Math.max(...vals) - Math.min(...vals) <= steady) break;
        this.armWin.shift();
      }
      if (this.armWin.length >= 5 && f.t - this.armWin[0][0] >= ARM_MS) {
        const s = this.armWin.map((x) => x[1]).sort((a, b) => a - b);
        const held = s[Math.floor(s.length / 2)];
        this.offset = Math.min(this.m.anchorMax, Math.max(0, held));
        this.phase = 'top';
        this.armWin = [];
        ev.push({ type: 'armed' });
      }
      return ev;
    }

    // ---- side hand-over (unilateral only, only while at the start) ----
    if (!this.m.bilateral && this.phase === 'top') {
      const mine = this.side === 'left' ? dl : dr;
      const other = this.side === 'left' ? dr : dl;
      if (other !== null && (mine === null || other > (mine ?? 0) + 10)) this.side = this.side === 'left' ? 'right' : 'left';
    }

    const d = pick();
    if (d === null) return ev;
    this.live = Math.max(0, (d - this.offset) / this.D);
    const topLine = this.offset + this.m.returnTol;
    const bottomLine = this.D + this.offset; // moved with the anchor: range never shrinks
    const startMove = this.offset + Math.max(this.m.returnTol, this.D * 0.25);

    if (this.phase === 'top') {
      if (badForm) this.say(ev, issue!, f.t, f.posture?.framing);
      if (d > startMove) {
        this.phase = 'moving';
        this.repStart = f.t;
        this.maxDepth = d;
        this.reachedAt = d >= bottomLine ? f.t : null;
        this.maxSplit = 0;
        this.spoiled = badForm ? issue : null;
      }
      return ev;
    }

    // ---- moving ----
    if (badForm && !this.spoiled) {
      this.spoiled = issue;
      this.say(ev, issue!, f.t, f.posture?.framing); // tell them now, while it's happening
    }
    this.maxDepth = Math.max(this.maxDepth, d);
    if (d >= bottomLine && this.reachedAt === null) this.reachedAt = f.t;
    if (typeof f.split === 'number' && Number.isFinite(f.split)) this.maxSplit = Math.max(this.maxSplit, f.split);

    if (d <= topLine) {
      // rep attempt finished — judge it
      this.phase = 'top';
      const dur = f.t - this.repStart;
      const held = this.reachedAt !== null ? f.t - this.reachedAt : 0;
      if (this.spoiled && this.reachedAt !== null) ev.push({ type: 'reject', reason: this.spoiled });
      // (no squat-vs-lunge guessing from stance: feet apart facing the camera looks like a lunge
      // in 2D, and a wrongly rejected good rep is worse than none)
      else if (this.reachedAt === null) {
        if (this.maxDepth - this.offset >= this.D * 0.4) ev.push({ type: 'reject', reason: this.m.shallow });
        // tiny movements are ignored silently (shifting feet, breathing)
      } else if (dur < this.m.minRepMs || held < this.m.minHoldMs) {
        ev.push({ type: 'reject', reason: 'Slow down' });
      } else {
        this.count = Math.min(this.target, this.count + 1);
        ev.push({ type: 'rep', count: this.count });
        if (this.done) ev.push({ type: 'complete', count: this.count });
      }
      this.maxDepth = 0;
      this.reachedAt = null;
      this.spoiled = null;
    }
    return ev;
  }
}

// ---------- timed holds ----------

export type HoldEvent =
  | { type: 'armed' }
  | { type: 'second'; seconds: number }
  | { type: 'out'; reason: string }
  | { type: 'back' }
  | { type: 'paused'; hint: string }
  | { type: 'resumed' }
  | { type: 'complete'; seconds: number };


/**
 * Times a hold. Same gates as reps: 0.9 s in position before the clock starts, median-of-3
 * smoothing, low confidence pauses the clock and never guesses, and time only counts on frames
 * where the position is actually seen. Leaving the position stops the clock (it doesn't reset).
 */
export class HoldTimer {
  readonly m: Movement;
  readonly targetMs: number;
  heldMs = 0;
  phase: 'arming' | 'holding' | 'out' = 'arming';
  paused = false;
  private dir: number;
  private D: number;
  private buf: Record<Side, number[]> = { left: [], right: [] };
  private inSince: number | null = null;
  private lastT: number | null = null;
  private lowSince: number | null = null;
  private outSince: number | null = null;
  private badRun = 0;

  constructor(m: Movement, seconds: number) {
    if (!m.holdAt) throw new Error(`${m.name} has no hold`);
    this.m = m;
    this.targetMs = Math.max(1, Math.floor(seconds)) * 1000;
    this.dir = m.target < m.start ? 1 : -1;
    this.D = Math.abs(m.start - m.target);
  }
  get seconds(): number {
    return Math.floor(this.heldMs / 1000);
  }
  get done(): boolean {
    return this.heldMs >= this.targetMs;
  }
  private smooth(side: Side, v: number | null, conf: number): number | null {
    const b = this.buf[side];
    if (v === null || conf < MIN_CONF) {
      b.length = 0;
      return null;
    }
    b.push(v);
    if (b.length > 3) b.shift();
    if (b.length < 3) return null;
    return [...b].sort((a, c) => a - c)[1];
  }
  /** is this depth inside the held position? */
  private inZone(d: number): boolean {
    if (this.m.holdAt === 'target') return d >= this.D - Math.max(this.m.returnTol, this.D * 0.2);
    return d <= this.m.anchorMax + this.m.armTol && d >= -this.m.armTol * 2;
  }
  push(f: Frame): HoldEvent[] {
    const ev: HoldEvent[] = [];
    if (this.done) return ev;
    const L = this.smooth('left', f.left.value, f.left.conf);
    const R = this.smooth('right', f.right.value, f.right.conf);
    const depth = (v: number) => (this.m.start - v) * this.dir;
    const ds = [L, R].filter((x): x is number => x !== null).map(depth);
    const prevT = this.lastT;
    this.lastT = f.t;
    if (!ds.length) {
      this.lastT = null; // time on unseen frames never counts
      if (this.lowSince === null) this.lowSince = f.t;
      if (!this.paused && f.t - this.lowSince >= LOST_MS) {
        this.paused = true;
        this.inSince = null;
        ev.push({ type: 'paused', hint: this.m.hint });
      }
      return ev;
    }
    this.lowSince = null;
    if (this.paused) {
      this.paused = false;
      ev.push({ type: 'resumed' });
    }
    // bilateral: average; unilateral (lunge): the deeper side is the working leg
    const d = this.m.bilateral ? ds.reduce((a, b) => a + b, 0) / ds.length : Math.max(...ds);
    const formIssue = f.posture ? f.posture.issue : null;
    this.badRun = formIssue ? this.badRun + 1 : 0;
    const badForm = this.badRun >= BAD_FORM_FRAMES;
    const zone = this.inZone(d) && !badForm; // bad form = not holding the position

    if (this.phase === 'arming') {
      if (!zone) {
        this.inSince = null;
        return ev;
      }
      if (this.inSince === null) this.inSince = f.t;
      if (f.t - this.inSince >= ARM_MS) {
        this.phase = 'holding';
        ev.push({ type: 'armed' });
      }
      return ev;
    }

    if (!zone) {
      this.lastT = null;
      if (this.outSince === null) this.outSince = f.t;
      if (this.phase === 'holding' && f.t - this.outSince >= 200) {
        this.phase = 'out';
        ev.push({ type: 'out', reason: badForm && formIssue ? formIssue : this.m.holdAt === 'target' ? this.m.shallow : 'Back into position' });
      }
      return ev;
    }
    this.outSince = null;
    if (this.phase === 'out') {
      this.phase = 'holding';
      ev.push({ type: 'back' });
      return ev; // the clock restarts from the next frame seen in position
    }
    if (prevT !== null) {
      const before = this.seconds;
      this.heldMs = Math.min(this.targetMs, this.heldMs + Math.min(100, Math.max(0, f.t - prevT)));
      if (this.seconds > before) ev.push({ type: 'second', seconds: this.seconds });
      if (this.done) ev.push({ type: 'complete', seconds: this.seconds });
    }
    return ev;
  }
}
