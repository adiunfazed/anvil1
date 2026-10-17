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
  return { t, left: side('left'), right: side('right'), split };
}
