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

export type MovementKey = 'pushup' | 'squat' | 'lunge' | 'glute-bridge' | 'calf-raise';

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
  hint: string; // framing hint
}

export const MOVEMENTS: Record<MovementKey, Movement> = {
  pushup: { key: 'pushup', name: 'Push-up', exerciseId: 'push-up', start: 160, target: 100, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 700, minHoldMs: 60, bilateral: true, hint: 'Phone on the floor to your side, whole body in frame.' },
  squat: { key: 'squat', name: 'Squat', exerciseId: 'bodyweight-squat', start: 165, target: 105, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 800, minHoldMs: 60, bilateral: true, hint: 'Stand side-on, 2–3 m away, head to feet in frame.' },
  lunge: { key: 'lunge', name: 'Lunge', exerciseId: 'lunge', start: 165, target: 110, anchorMax: 14, returnTol: 15, armTol: 20, minRepMs: 800, minHoldMs: 60, bilateral: false, hint: 'Stand side-on, 2–3 m away, both legs in frame.' },
  'glute-bridge': { key: 'glute-bridge', name: 'Glute bridge', exerciseId: 'glute-bridge', start: 125, target: 165, anchorMax: 10, returnTol: 15, armTol: 20, minRepMs: 700, minHoldMs: 100, bilateral: true, hint: 'Phone at hip height, side-on, shoulders to feet in frame.' },
  'calf-raise': { key: 'calf-raise', name: 'Calf raise', exerciseId: 'bodyweight-calf-raise', start: 0, target: 9, anchorMax: 3, returnTol: 3, armTol: 3, minRepMs: 600, minHoldMs: 80, bilateral: true, hint: 'Side-on, feet clearly visible, good light.' },
};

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
}

export type RepEvent =
  | { type: 'armed' }
  | { type: 'rep'; count: number }
  | { type: 'complete'; count: number }
  | { type: 'reject'; reason: string }
  | { type: 'paused'; hint: string }
  | { type: 'resumed' };

type Side = 'left' | 'right';
type Phase = 'arming' | 'top' | 'moving';

export const MIN_CONF = 0.55;
const ARM_MS = 900;
const LOST_MS = 250; // conf below threshold this long → pause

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

  push(f: Frame): RepEvent[] {
    const ev: RepEvent[] = [];
    if (this.done) return ev;
    const L = this.smooth('left', f.left.value, f.left.conf);
    const R = this.smooth('right', f.right.value, f.right.conf);
    const dl = L === null ? null : this.depth(L);
    const dr = R === null ? null : this.depth(R);

    // ---- confidence gate ----
    const tracked = this.side ? (this.side === 'left' ? dl : dr) : dl ?? dr;
    const usable = this.m.bilateral ? dl !== null || dr !== null : tracked !== null;
    if (!usable) {
      if (this.lowSince === null) this.lowSince = f.t;
      if (!this.paused && f.t - this.lowSince >= LOST_MS) {
        this.paused = true;
        // a rep in progress cannot be completed on frames we didn't see
        if (this.phase === 'moving') this.phase = 'top';
        this.maxDepth = 0;
        this.reachedAt = null;
        ev.push({ type: 'paused', hint: this.m.hint });
      }
      return ev;
    }
    this.lowSince = null;
    if (this.paused) {
      this.paused = false;
      ev.push({ type: 'resumed' });
      // must be back near the start before anything counts again
      if (this.phase !== 'arming') this.phase = 'top';
    }

    // bilateral: average the sides we can see, so one mistracked limb can't drive a rep
    const pick = (): number | null => {
      if (this.m.bilateral) {
        if (dl !== null && dr !== null) return (dl + dr) / 2;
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
    const topLine = this.offset + this.m.returnTol;
    const bottomLine = this.D + this.offset; // moved with the anchor: range never shrinks
    const startMove = this.offset + Math.max(this.m.returnTol, this.D * 0.25);

    if (this.phase === 'top') {
      if (d > startMove) {
        this.phase = 'moving';
        this.repStart = f.t;
        this.maxDepth = d;
        this.reachedAt = d >= bottomLine ? f.t : null;
        this.maxSplit = 0;
      }
      return ev;
    }

    // ---- moving ----
    this.maxDepth = Math.max(this.maxDepth, d);
    if (d >= bottomLine && this.reachedAt === null) this.reachedAt = f.t;
    if (typeof f.split === 'number' && Number.isFinite(f.split)) this.maxSplit = Math.max(this.maxSplit, f.split);

    if (d <= topLine) {
      // rep attempt finished — judge it
      this.phase = 'top';
      const dur = f.t - this.repStart;
      const held = this.reachedAt !== null ? f.t - this.reachedAt : 0;
      const sawStance = this.maxSplit > 0;
      if (this.m.key === 'lunge' && sawStance && this.maxSplit < 0.35) ev.push({ type: 'reject', reason: 'That looked like a squat' });
      else if (this.m.key === 'squat' && this.maxSplit >= 0.6) ev.push({ type: 'reject', reason: 'That looked like a lunge' });
      else if (this.reachedAt === null) {
        if (this.maxDepth - this.offset >= this.D * 0.4) ev.push({ type: 'reject', reason: this.dir > 0 ? 'Go lower' : 'Go higher' });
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
    }
    return ev;
  }
}
