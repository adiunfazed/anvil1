import type { Frame } from './repEngine';
import type { MovementKey } from './repEngine';

export interface P {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/** Angle ABC in degrees (at B), 2-D with the image aspect corrected. */
export function angle(a: P, b: P, c: P, aspect = 1): number {
  const v1x = (a.x - b.x) * aspect, v1y = a.y - b.y;
  const v2x = (c.x - b.x) * aspect, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (d === 0) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d));
  return (Math.acos(cos) * 180) / Math.PI;
}

const IDX = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};

const vis = (p: P | undefined) => (p ? p.visibility ?? 0 : 0);

/** Turn one set of 33 pose landmarks (normalised image coords) into a rep-engine frame. */
/**
 * `up` is which image axis points up in the real world: 'y' when the phone stands upright,
 * 'x' when it lies on its side (landscape). Form checks that depend on gravity use it.
 */
export function toFrame(key: MovementKey, lm: P[] | undefined, t: number, aspect: number, up: Axis = 'y', st?: SignalState): Frame {
  const none = { value: null, conf: 0 };
  if (!lm || lm.length < 33) return { t, left: none, right: none, split: null };
  if (key === 'pushup' && st) {
    const fr = st.pushup(lm, t, aspect, up);
    if (fr) return fr;
  }
  if (key === 'squat' && st) {
    const fr = st.squat(lm, t, aspect, up);
    if (fr) return fr;
  }
  const side = (s: 'left' | 'right') => {
    const i = IDX[s];
    const g = (k: keyof typeof i) => lm[i[k]];
    let pts: P[];
    let value: number;
    switch (key) {
      case 'pushup':
      case 'dip':
      case 'pullup':
        pts = [g('shoulder'), g('elbow'), g('wrist')];
        value = angle(pts[0], pts[1], pts[2], aspect);
        break;
      case 'squat':
      case 'lunge':
        pts = [g('hip'), g('knee'), g('ankle')];
        value = angle(pts[0], pts[1], pts[2], aspect);
        break;
      case 'glute-bridge':
      case 'situp':
        pts = [g('shoulder'), g('hip'), g('knee')];
        value = angle(pts[0], pts[1], pts[2], aspect);
        break;
      case 'calf-raise': {
        pts = [g('knee'), g('ankle'), g('heel'), g('toe')];
        const shin = Math.hypot((g('knee').x - g('ankle').x) * aspect, g('knee').y - g('ankle').y);
        value = shin > 0 ? ((g('toe').y - g('heel').y) / shin) * 100 : 0;
        break;
      }
    }
    return { value, conf: Math.min(...pts.map(vis)) };
  };
  let split: number | null = null;
  if (key === 'squat' || key === 'lunge') {
    const la = lm[27], ra = lm[28], lh = lm[23], rh = lm[24];
    if (Math.min(vis(la), vis(ra), vis(lh), vis(rh)) > 0.5) {
      const leg = (Math.hypot((lh.x - la.x) * aspect, lh.y - la.y) + Math.hypot((rh.x - ra.x) * aspect, rh.y - ra.y)) / 2;
      split = leg > 0 ? (Math.abs(la.x - ra.x) * aspect) / leg : null;
    }
  }
  return { t, left: side('left'), right: side('right'), split, posture: postureOf(key, lm, aspect, up) };
}

// ---------- whole-body form checks ----------

export type Axis = 'x' | 'y';

/**
 * Degrees between the hip–shoulder line and vertical (0 = upright, 90 = lying flat).
 * Measured against the vertical axis as a line, so it doesn't matter which way the phone is
 * rotated: a push-up plank reads ~90 whether the phone is portrait or on its side.
 */
export function torsoTilt(shoulder: P, hip: P, aspect = 1, up: Axis = 'y'): number {
  const dx = Math.abs((shoulder.x - hip.x) * aspect);
  const dy = Math.abs(shoulder.y - hip.y);
  const [along, across] = up === 'y' ? [dy, dx] : [dx, dy];
  return (Math.atan2(across, along) * 180) / Math.PI;
}

type Need = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle';
const FRAME_HINT: Record<MovementKey, string> = {
  pushup: 'Move back so your whole body is in frame',
  squat: 'Step back so shoulders to feet are in frame',
  lunge: 'Step back so shoulders to feet are in frame',
  'glute-bridge': 'Keep shoulders, hips and knees in frame',
  'calf-raise': 'Step back so hips to feet are in frame',
  situp: 'Keep shoulders, hips and knees in frame',
  dip: 'Keep shoulders, hips and hands in frame',
  pullup: 'Keep hands, shoulders and hips in frame',
};
/** Body parts that must be visible to judge form at all (the rest are checked when seen). */
const NEEDS: Record<MovementKey, Need[]> = {
  pushup: ['shoulder', 'hip'],
  squat: ['shoulder', 'hip'],
  lunge: ['shoulder', 'hip'],
  'glute-bridge': ['shoulder', 'hip'],
  'calf-raise': ['knee', 'ankle'],
  situp: ['shoulder', 'hip'],
  dip: ['shoulder', 'wrist'],
  pullup: ['shoulder', 'wrist'],
};
const SEEN = 0.4;

/**
 * Is the body in the right shape for this exercise? Checks what the counted angle can't see:
 * a push-up needs a straight, horizontal body; a squat needs the chest up; a pull-up needs the
 * hands overhead on the bar. Returns the first problem in plain words, or null.
 * If the body parts needed for the check aren't visible, that's a problem too: we never assume.
 */
export function postureOf(key: MovementKey, lm: P[], aspect: number, up: Axis = 'y'): { issue: string | null; framing?: boolean } {
  // use the side the camera sees best
  const best = (['left', 'right'] as const)
    .map((s) => ({ s, v: Math.min(...NEEDS[key].map((n) => vis(lm[IDX[s][n]]))) }))
    .sort((a, b) => b.v - a.v)[0];
  if (best.v < SEEN) return { issue: FRAME_HINT[key], framing: true };
  const i = IDX[best.s];
  const g = (n: Need) => lm[i[n]];
  const ok = (n: Need) => vis(g(n)) >= SEEN;
  const tilt = ok('shoulder') && ok('hip') ? torsoTilt(g('shoulder'), g('hip'), aspect, up) : null;
  const upright = up === 'y'; // above/below checks only make sense when we know which way is up

  switch (key) {
    case 'pushup': {
      // straight body: shoulder → hip → ankle (or knee when the feet are out of view)
      // only judge the line on clearly seen points: a guessed ankle would fail good reps
      const sure = (n: Need) => vis(g(n)) >= 0.65;
      const end = sure('ankle') ? g('ankle') : sure('knee') ? g('knee') : null;
      // horizontal? measured shoulder→feet, so a sagging hip doesn't read as "standing"
      const bodyTilt = end ? torsoTilt(g('shoulder'), end, aspect, up) : tilt;
      if (bodyTilt !== null && bodyTilt < 45) return { issue: 'Get down into a plank' };
      if (end && vis(g('hip')) >= 0.65) {
        const line = angle(g('shoulder'), g('hip'), end, aspect);
        if (line < 140) {
          if (!upright) return { issue: 'Keep your body in a straight line' };
          const sh = g('shoulder'), hp = g('hip');
          const k = (hp.x - sh.x) / (end.x - sh.x || 1e-6);
          const lineY = sh.y + (end.y - sh.y) * k;
          return { issue: hp.y > lineY ? 'Hips are sagging. Brace your core' : 'Hips too high. Straight body' };
        }
      }
      return { issue: null };
    }
    case 'squat':
    case 'lunge':
      if (tilt !== null && tilt > 65) return { issue: 'Keep your chest up' };
      return { issue: null };
    case 'glute-bridge':
      if (tilt !== null && tilt < 45) return { issue: 'Lie on your back to bridge' };
      return { issue: null };
    case 'calf-raise': {
      if (ok('hip') && angle(g('hip'), g('knee'), g('ankle'), aspect) < 150) return { issue: 'Keep your knees straight' };
      if (tilt !== null && tilt > 35) return { issue: 'Stand tall' };
      return { issue: null };
    }
    case 'situp': {
      if (ok('knee') && ok('ankle') && angle(g('hip'), g('knee'), g('ankle'), aspect) > 155) return { issue: 'Keep your knees bent' };
      return { issue: null };
    }
    case 'dip':
      if (tilt !== null && tilt > 60) return { issue: 'Stay upright on the bars' };
      if (upright && g('wrist').y < g('shoulder').y) return { issue: 'Hands down on the bars' };
      return { issue: null };
    case 'pullup':
      if (upright && g('wrist').y > g('shoulder').y) return { issue: 'Hands up on the bar' };
      if (tilt !== null && tilt > 40) return { issue: 'Stop swinging' };
      return { issue: null };
  }
}

// ---------- push-ups filmed from the front ----------

const med3 = (xs: number[]) => (xs.length < 3 ? xs[xs.length - 1] : [...xs.slice(-3)].sort((a, b) => a - b)[1]);

/** What a front-on push-up frame looks like. Pure: measured from one frame. */
export function frontPushupMetrics(lm: P[], aspect: number, up: Axis = 'y') {
  const ls = lm[11], rs = lm[12], lw = lm[15], rw = lm[16], lh = lm[23], rh = lm[24], lk = lm[25], rk = lm[26];
  const shSeen = Math.min(vis(ls), vis(rs)) >= 0.5;
  const wrSeen = Math.min(vis(lw), vis(rw)) >= 0.5;
  const hipSeen = Math.min(vis(lh), vis(rh)) >= 0.5;
  const W = Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y); // shoulder width, in image heights
  const S = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
  const Wr = { x: (lw.x + rw.x) / 2, y: (lw.y + rw.y) / 2 };
  const H = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
  // how high the shoulders are above the hands, in shoulder widths (scale-free: moving closer
  // to the camera makes everything bigger, the ratio stays the same)
  const gap = up === 'y' ? Wr.y - S.y : Math.abs((Wr.x - S.x) * aspect);
  const r = W > 0 ? gap / W : 0;
  const T = hipSeen ? Math.hypot((S.x - H.x) * aspect, S.y - H.y) : null;
  const broad = T === null || T === 0 ? true : W / T >= 0.5; // facing the camera: shoulders look wide
  const front = shSeen && wrSeen && W >= 0.06 && broad && r > 0;
  // from the side the shoulders overlap and the body is long
  const side = hipSeen && T !== null && T > 0 && W / T < 0.35;
  // standing in front of the phone: knees clearly seen, far below the hands
  const kneeSeen = Math.min(vis(lk), vis(rk)) >= 0.6;
  const standing = up === 'y' && kneeSeen && ((lk.y + rk.y) / 2 - Wr.y) / Math.max(W, 1e-6) > 0.6;
  return { W, r, front, side, standing, conf: Math.min(vis(ls), vis(rs), vis(lw), vis(rw)), shSeen, wrSeen, hands: { lx: lw.x * aspect, ly: lw.y, rx: rw.x * aspect, ry: rw.y } };
}

/** What a squat filmed from the front looks like. Pure: measured from one frame. */
export function frontSquatMetrics(lm: P[], aspect: number, up: Axis = 'y') {
  const ls = lm[11], rs = lm[12], lh = lm[23], rh = lm[24], la = lm[27], ra = lm[28];
  const shSeen = Math.min(vis(ls), vis(rs)) >= 0.5;
  const legsSeen = Math.min(vis(lh), vis(rh), vis(la), vis(ra)) >= 0.5;
  const W = Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y);
  const S = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
  const H = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
  const A = { x: (la.x + ra.x) / 2, y: (la.y + ra.y) / 2 };
  const T = Math.hypot((S.x - H.x) * aspect, S.y - H.y);
  // how high the hips are above the ankles (the camera stays put, so no scaling needed)
  const gap = up === 'y' ? A.y - H.y : Math.abs((A.x - H.x) * aspect);
  const front = shSeen && legsSeen && W >= 0.04 && T > 0 && W / T >= 0.5 && gap > 0;
  const side = shSeen && Math.min(vis(lh), vis(rh)) >= 0.5 && T > 0 && W / T < 0.35;
  return { gap, front, side, legsSeen, conf: Math.min(vis(lh), vis(rh), vis(la), vis(ra)) };
}

/** Front squat: hips at 78% of their standing height above the ankles ≈ a 105° knee (the side-view line). */
export const FRONT_SQUAT_BOTTOM = 0.78;

/** Front view: depth = how far the shoulders have dropped toward the hands, against your own top. */
export const FRONT_BOTTOM = 0.55;
const SETTLE_FRAMES = 4; // shoulders at 55% of their top height above the hands = deep enough

/**
 * Memory for signals that need it, kept for one camera session. Push-ups and squats filmed from
 * the front can't use the joint angle (the limb points at the lens), so depth comes from how far
 * the body drops (shoulders toward hands, hips toward ankles), calibrated to the person's own top.
 */
export class SignalState {
  view: 'side' | 'front' = 'side';
  private frontRun = 0;
  private sideRun = 0;
  private rs: number[] = [];
  private tops: [number, number][] = [];
  private ws: number[] = [];
  private settle = 0;
  private jumps = 0;
  private hs: { lx: number; ly: number; rx: number; ry: number }[] = [];

  /** A frame for a front-on push-up, or null to use the normal (side-on) reading. */
  pushup(lm: P[], t: number, aspect: number, up: Axis): Frame | null {
    const m = frontPushupMetrics(lm, aspect, up);
    if (m.front) (this.frontRun++, (this.sideRun = 0));
    else if (m.side) (this.sideRun++, (this.frontRun = 0));
    if (this.view === 'side' && this.frontRun >= 3) this.view = 'front';
    else if (this.view === 'front' && this.sideRun >= 10) this.view = 'side';
    if (this.view !== 'front') return null;

    const none = { value: null, conf: 0 };
    // after losing you the model re-locks badly for a few frames; glitch frames (caught by the
    // width and hand checks below) are just dropped
    const gap = (posture?: Frame['posture'], burst = true): Frame => {
      if (burst) this.settle = SETTLE_FRAMES;
      return { t, left: none, right: none, split: null, posture };
    };
    if (!m.shSeen || !m.wrSeen) return gap({ issue: 'Keep your head, shoulders and hands in view', framing: true });
    // a skeleton whose shoulders suddenly jump in width is a bad detection, not a movement
    const recent = this.ws.slice(-5);
    const wRef = recent.length >= 3 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : null;
    if (m.W < 0.06 || m.r <= 0) return gap();
    // hands stay planted during push-ups: a hand suddenly jumping is the model losing track
    const hx = this.hs.slice(-5);
    const mid = (k: 'lx' | 'ly' | 'rx' | 'ry') => [...hx].map((h) => h[k]).sort((a, b) => a - b)[hx.length >> 1];
    const handJump =
      hx.length >= 3 && wRef !== null && (Math.hypot(m.hands.lx - mid('lx'), m.hands.ly - mid('ly')) > wRef * 0.25 || Math.hypot(m.hands.rx - mid('rx'), m.hands.ry - mid('ry')) > wRef * 0.25);
    if (handJump || (wRef !== null && (m.W < wRef * 0.78 || m.W > wRef * 1.35))) {
      // a real change of distance (you moved, or moved the phone) persists: re-learn it
      if (++this.jumps >= 10) (this.ws = []), (this.hs = []), (this.jumps = 0);
      return gap(undefined, false);
    }
    this.jumps = 0;
    this.ws.push(m.W);
    this.hs.push(m.hands);
    if (this.hs.length > 15) this.hs.shift();
    if (this.ws.length > 15) this.ws.shift();
    if (this.settle > 0) {
      this.settle--;
      return { t, left: none, right: none, split: null };
    }

    this.rs.push(m.r);
    if (this.rs.length > 3) this.rs.shift();
    const rm = med3(this.rs);
    this.tops.push([t, rm]);
    while (this.tops.length && t - this.tops[0][0] > 8000) this.tops.shift();
    const top = Math.max(...this.tops.map((x) => x[1]));
    const q = Math.max(0, Math.min(1.3, m.r / top));
    // same scale as the elbow angle the engine expects: 160 at the top, 105 at FRONT_BOTTOM
    const value = 160 - (55 * (1 - q)) / (1 - FRONT_BOTTOM);
    const reading = { value, conf: m.conf };
    return { t, left: reading, right: reading, split: null, posture: { issue: m.standing ? 'Get down into a plank' : null } };
  }

  /**
   * A frame for a squat filmed from the front, or null to use the normal (side-on) knee angle.
   * Facing the camera the knee bends toward the lens, so its on-screen angle hardly changes;
   * depth comes from how far the hips drop toward the ankles, against your own standing height.
   */
  squat(lm: P[], t: number, aspect: number, up: Axis): Frame | null {
    const m = frontSquatMetrics(lm, aspect, up);
    if (m.front) (this.frontRun++, (this.sideRun = 0));
    else if (m.side) (this.sideRun++, (this.frontRun = 0));
    if (this.view === 'side' && this.frontRun >= 3) this.view = 'front';
    else if (this.view === 'front' && this.sideRun >= 10) this.view = 'side';
    if (this.view !== 'front') return null;
    const none = { value: null, conf: 0 };
    if (!m.legsSeen || m.gap <= 0) {
      this.settle = SETTLE_FRAMES;
      return { t, left: none, right: none, split: null, posture: m.legsSeen ? undefined : { issue: 'Step back so hips to feet are in frame', framing: true } };
    }
    // a sudden jump in hip height between frames is a bad detection, not a movement
    const recent = this.rs.slice(-5);
    const ref = recent.length >= 3 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : null;
    if (ref !== null && Math.abs(m.gap - ref) > ref * 0.25) {
      if (++this.jumps >= 10) (this.rs = []), (this.jumps = 0);
      return { t, left: none, right: none, split: null };
    }
    this.jumps = 0;
    this.rs.push(m.gap);
    if (this.rs.length > 15) this.rs.shift();
    if (this.settle > 0) {
      this.settle--;
      return { t, left: none, right: none, split: null };
    }
    this.tops.push([t, med3(this.rs)]);
    while (this.tops.length && t - this.tops[0][0] > 8000) this.tops.shift();
    const top = Math.max(...this.tops.map((x) => x[1]));
    const q = Math.max(0, Math.min(1.3, m.gap / top));
    // the knee-angle scale the engine expects: 165 standing, 105 at FRONT_SQUAT_BOTTOM
    const value = 165 - (60 * (1 - q)) / (1 - FRONT_SQUAT_BOTTOM);
    const reading = { value, conf: m.conf };
    return { t, left: reading, right: reading, split: null, posture: { issue: null } };
  }
}
