/**
 * The cool-down clock. Pure: give it the time, it says where you are. Works from timestamps, so a
 * phone that sleeps mid-stretch catches up correctly when it wakes, and only time actually spent
 * in a hold is counted as stretched.
 */
import { kegelSeconds, READY_S, SWITCH_S, type StretchStep } from './stretches';

export type PhaseKind = 'ready' | 'switch' | 'hold';
export interface Phase {
  kind: PhaseKind;
  step: number; // index into steps
  ms: number; // changes only through setHold
}

export function buildPhases(steps: StretchStep[]): Phase[] {
  const out: Phase[] = [];
  steps.forEach((s, i) => {
    const same = i > 0 && steps[i - 1].stretch.id === s.stretch.id;
    out.push({ kind: same ? 'switch' : 'ready', step: i, ms: (same ? SWITCH_S : READY_S) * 1000 });
    out.push({ kind: 'hold', step: i, ms: s.hold * 1000 });
  });
  return out;
}

export type TimerEvent = { type: 'holdDone'; step: number; late: boolean } | { type: 'finished' };

export class CooldownTimer {
  readonly phases: Phase[];
  readonly steps: StretchStep[];
  idx = 0;
  private start: number;
  private pausedAt: number | null = null;
  heldMs = 0;
  finished = false;

  constructor(steps: StretchStep[], now: number) {
    this.steps = steps;
    this.phases = buildPhases(steps);
    this.start = now;
    if (!this.phases.length) this.finished = true;
  }

  get phase(): Phase | null {
    return this.finished ? null : this.phases[this.idx];
  }
  get paused(): boolean {
    return this.pausedAt !== null;
  }
  /** ms left in the current phase */
  left(now: number): number {
    const p = this.phase;
    if (!p) return 0;
    const t = this.pausedAt ?? now;
    return Math.max(0, p.ms - (t - this.start));
  }
  /** holds completed so far (for "4 / 18") */
  get stepIndex(): number {
    return this.phase ? this.phase.step : this.phases.length ? this.phases[this.phases.length - 1].step + 1 : 0;
  }

  /** Advance the clock. A hold that ended more than 1.5 s ago (phone asleep) is reported as late, so it isn't chimed. */
  tick(now: number): TimerEvent[] {
    const ev: TimerEvent[] = [];
    if (this.finished || this.pausedAt !== null) return ev;
    for (;;) {
      const p = this.phases[this.idx];
      const end = this.start + p.ms;
      if (now < end) break;
      if (p.kind === 'hold') {
        this.heldMs += p.ms;
        ev.push({ type: 'holdDone', step: p.step, late: now - end > 1500 });
      }
      this.idx++;
      this.start = end;
      if (this.idx >= this.phases.length) {
        this.finished = true;
        ev.push({ type: 'finished' });
        break;
      }
    }
    return ev;
  }

  pause(now: number) {
    if (!this.finished && this.pausedAt === null) this.pausedAt = now;
  }
  resume(now: number) {
    if (this.pausedAt === null) return;
    this.start += now - this.pausedAt;
    this.pausedAt = null;
  }

  private jump(to: number, now: number) {
    const p = this.phases[this.idx];
    // leaving a hold early: the part you actually held still counts
    if (p && p.kind === 'hold') this.heldMs += Math.max(0, Math.min(p.ms, (this.pausedAt ?? now) - this.start));
    if (to >= this.phases.length) {
      this.idx = this.phases.length - 1;
      this.finished = true;
      return;
    }
    this.idx = Math.max(0, to);
    this.start = now;
    if (this.pausedAt !== null) this.pausedAt = now;
  }

  /** Total hold time planned, in ms (changes when the hold length is changed). */
  get plannedMs(): number {
    return this.phases.reduce((a, p) => a + (p.kind === 'hold' ? p.ms : 0), 0);
  }

  /** Hold the current stretch a little longer (this one only). Not for guided moves like Kegels. */
  extend(ms: number) {
    const p = this.phase;
    if (!p || p.kind !== 'hold' || this.steps[p.step].stretch.pulse) return;
    p.ms = Math.min(p.ms + ms, 10 * 60_000);
  }

  /**
   * Change how long stretches are held, from the current stretch on (guided moves like Kegels
   * keep their own length). A hold already past the new length ends on the next tick.
   */
  setHold(seconds: number) {
    if (this.finished) return;
    const from = this.phases[this.idx].step;
    for (const p of this.phases) if (p.kind === 'hold' && p.step >= from && !this.steps[p.step].stretch.pulse) p.ms = seconds * 1000;
  }

  /**
   * Change the squeeze length of guided moves (Kegels) from the current step on. In the middle of
   * one, what was held so far counts and the set starts again from the first squeeze.
   */
  setSqueeze(seconds: number, now: number) {
    if (this.finished) return;
    const cur = this.phases[this.idx];
    for (const p of this.phases) {
      const st = this.steps[p.step];
      if (p.kind !== 'hold' || p.step < cur.step || !st.stretch.pulse) continue;
      st.pulse = seconds;
      st.hold = kegelSeconds(seconds);
      p.ms = st.hold * 1000;
    }
    if (cur.kind === 'hold' && this.steps[cur.step].stretch.pulse) {
      this.heldMs += Math.max(0, (this.pausedAt ?? now) - this.start);
      this.start = now;
      if (this.pausedAt !== null) this.pausedAt = now;
    }
  }

  /** Skip: from a get-ready, start the hold now; from a hold, go to the next stretch. */
  next(now: number): TimerEvent[] {
    if (this.finished) return [];
    this.jump(this.idx + 1, now);
    return this.finished ? [{ type: 'finished' }] : [];
  }

  /** Back: from a hold, restart this stretch's get-ready; from a get-ready, go to the previous stretch. */
  prev(now: number) {
    if (this.finished) return;
    // every step has exactly two phases: [get-ready or switch-sides, hold] at 2·step and 2·step+1
    const p = this.phases[this.idx];
    const step = p.kind === 'hold' ? p.step : p.step - 1;
    this.jump(2 * Math.max(0, step), now);
  }
}
