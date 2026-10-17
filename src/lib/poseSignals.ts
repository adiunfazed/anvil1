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
export function toFrame(key: MovementKey, lm: P[] | undefined, t: number, aspect: number): Frame {
  const none = { value: null, conf: 0 };
  if (!lm || lm.length < 33) return { t, left: none, right: none, split: null };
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
  return { t, left: side('left'), right: side('right'), split, posture: postureOf(key, lm, aspect) };
}

// ---------- whole-body form checks ----------

/** Degrees between the hip→shoulder line and straight up (0 = standing tall, 90 = lying flat). */
export function torsoTilt(shoulder: P, hip: P, aspect = 1): number {
  const dx = (shoulder.x - hip.x) * aspect;
  const dy = hip.y - shoulder.y; // image y grows downward
  return (Math.atan2(Math.abs(dx), dy) * 180) / Math.PI;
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
const NEEDS: Record<MovementKey, Need[]> = {
  pushup: ['shoulder', 'hip', 'ankle'],
  squat: ['shoulder', 'hip', 'knee', 'ankle'],
  lunge: ['shoulder', 'hip', 'knee', 'ankle'],
  'glute-bridge': ['shoulder', 'hip', 'knee'],
  'calf-raise': ['hip', 'knee', 'ankle'],
  situp: ['shoulder', 'hip', 'knee'],
  dip: ['shoulder', 'hip', 'wrist'],
  pullup: ['shoulder', 'hip', 'wrist'],
};

/**
 * Is the body in the right shape for this exercise? Checks what the counted angle can't see:
 * a push-up needs a straight, horizontal body; a squat needs the chest up; a pull-up needs the
 * hands overhead on the bar. Returns the first problem in plain words, or null.
 * If the body parts needed for the check aren't visible, that's a problem too: we never assume.
 */
export function postureOf(key: MovementKey, lm: P[], aspect: number): { issue: string | null } {
  // use the side the camera sees best
  const best = (['left', 'right'] as const)
    .map((s) => ({ s, v: Math.min(...NEEDS[key].map((n) => vis(lm[IDX[s][n]]))) }))
    .sort((a, b) => b.v - a.v)[0];
  if (best.v < 0.5) return { issue: FRAME_HINT[key] };
  const i = IDX[best.s];
  const g = (n: Need) => lm[i[n]];
  const tilt = g('shoulder') && g('hip') ? torsoTilt(g('shoulder'), g('hip'), aspect) : 0;

  switch (key) {
    case 'pushup': {
      if (tilt < 50) return { issue: 'Get down into a plank' };
      const line = angle(g('shoulder'), g('hip'), g('ankle'), aspect);
      if (line < 155) {
        // which way does the hip break the shoulder-to-ankle line?
        const sh = g('shoulder'), an = g('ankle'), hp = g('hip');
        const k = (hp.x - sh.x) / (an.x - sh.x || 1e-6);
        const lineY = sh.y + (an.y - sh.y) * k;
        return { issue: hp.y > lineY ? 'Hips are sagging. Brace your core' : 'Hips too high. Straight body' };
      }
      return { issue: null };
    }
    case 'squat':
    case 'lunge':
      if (tilt > 55) return { issue: 'Keep your chest up' };
      return { issue: null };
    case 'glute-bridge':
      if (tilt < 45) return { issue: 'Lie on your back to bridge' };
      return { issue: null };
    case 'calf-raise': {
      const knee = angle(g('hip'), g('knee'), g('ankle'), aspect);
      if (knee < 155) return { issue: 'Keep your knees straight' };
      if (g('shoulder') && vis(g('shoulder')) > 0.5 && tilt > 30) return { issue: 'Stand tall' };
      return { issue: null };
    }
    case 'situp': {
      // knees stay bent and the hips stay down; the counted angle does the rest
      if (vis(g('ankle')) > 0.5) {
        const knee = angle(g('hip'), g('knee'), g('ankle'), aspect);
        if (knee > 150) return { issue: 'Keep your knees bent' };
      }
      return { issue: null };
    }
    case 'dip':
      if (tilt > 50) return { issue: 'Stay upright on the bars' };
      if (g('wrist').y < g('shoulder').y) return { issue: 'Hands down on the bars' };
      return { issue: null };
    case 'pullup':
      if (g('wrist').y > g('shoulder').y) return { issue: 'Hands up on the bar' };
      if (tilt > 35) return { issue: 'Stop swinging' };
      return { issue: null };
  }
}
