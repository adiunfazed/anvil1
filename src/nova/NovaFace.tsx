/**
 * Nova's face, drawn from the avatar definition in nova.json: a rounded capsule body in Rupya
 * green with two dark eyes. Every expression and animation in the file plays as defined (holds,
 * smooth transitions, blinks, head turns, shake and drift). One shared clock drives every face on
 * screen, so two faces in the same mood move and blink together. With reduced motion a face holds
 * the mood's first expression and never blinks.
 */
import { useId, useLayoutEffect, useRef, type RefObject } from 'react';
import def from './nova.json';

type Eye = {
  width: number;
  height: number;
  x: number;
  y: number;
  angle: number;
};
type Expr = {
  head: { x: number; y: number; z: number };
  eyes: { left: Eye; right: Eye; spacing: number };
  motion: { eyes: string; body: string };
};
type Step = { expression: string; holdMs: number; transitionMs: number };
type Anim = {
  steps: Step[];
  blink: {
    enabled: boolean;
    initialDelayMs: number;
    minIntervalMs: number;
    maxIntervalMs: number;
    durationMs: number;
  };
};

export type Mood =
  | 'idle'
  | 'sleeping'
  | 'waking'
  | 'listening'
  | 'thinking'
  | 'searching'
  | 'working'
  | 'excited'
  | 'bored'
  | 'suspicious'
  | 'angry'
  | 'drowsy'
  | 'happy'
  | 'curious'
  | 'confused'
  | 'surprised'
  | 'proud'
  | 'shy'
  | 'sad'
  | 'laughing'
  | 'scared'
  | 'playful'
  | 'celebrate';

const EXPR = def.expressions as unknown as Record<string, Expr>;
const ANIM = def.animations as unknown as Record<string, Anim>;
const BODY = def.body.primary;
export const MOODS = Object.keys(ANIM) as Mood[];

// ---------- pose: the numbers one frame is drawn from ----------

interface Pose {
  hx: number; // head pitch, degrees
  hy: number; // head yaw
  hz: number; // head roll
  sp: number; // eye spacing, centre to centre
  l: Eye;
  r: Eye;
  shakeBody: number; // 0..1
  driftBody: number;
  shakeEyes: number;
}
const poseOf = (name: string): Pose => {
  const e = EXPR[name] ?? EXPR.neutral;
  return {
    hx: e.head.x,
    hy: e.head.y,
    hz: e.head.z,
    sp: e.eyes.spacing,
    l: { ...e.eyes.left },
    r: { ...e.eyes.right },
    shakeBody: +(e.motion.body === 'shake'),
    driftBody: +(e.motion.body === 'slowDrift'),
    shakeEyes: +(e.motion.eyes === 'shake'),
  };
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixEye = (a: Eye, b: Eye, k: number): Eye => ({
  width: mix(a.width, b.width, k),
  height: mix(a.height, b.height, k),
  x: mix(a.x, b.x, k),
  y: mix(a.y, b.y, k),
  angle: mix(a.angle, b.angle, k),
});
const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  hx: mix(a.hx, b.hx, k),
  hy: mix(a.hy, b.hy, k),
  hz: mix(a.hz, b.hz, k),
  sp: mix(a.sp, b.sp, k),
  l: mixEye(a.l, b.l, k),
  r: mixEye(a.r, b.r, k),
  shakeBody: mix(a.shakeBody, b.shakeBody, k),
  driftBody: mix(a.driftBody, b.driftBody, k),
  shakeEyes: mix(a.shakeEyes, b.shakeEyes, k),
});
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const NEUTRAL = poseOf('neutral');

// ---------- one player per mood, shared by every face in that mood ----------

class Player {
  private t0: number;
  private nextBlink: number;
  private blinkAt = -1;
  private cycle: number;
  private a: Anim;
  constructor(a: Anim, now: number) {
    this.a = a;
    this.t0 = now;
    this.nextBlink = now + a.blink.initialDelayMs;
    this.cycle = Math.max(
      1,
      a.steps.reduce((n, s) => n + s.transitionMs + s.holdMs, 0),
    );
  }
  pose(now: number): Pose {
    const steps = this.a.steps;
    let t = (now - this.t0) % this.cycle;
    let p = NEUTRAL;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const cur = poseOf(s.expression);
      if (t < s.transitionMs) {
        // the first transition of a loop comes from the last step
        const prev = poseOf(steps[(i - 1 + steps.length) % steps.length].expression);
        p = mixPose(steps.length > 1 ? prev : cur, cur, ease(t / s.transitionMs));
        break;
      }
      t -= s.transitionMs;
      if (t < s.holdMs) {
        p = cur;
        break;
      }
      t -= s.holdMs;
    }
    return this.blinked(p, now);
  }
  private blinked(p: Pose, now: number): Pose {
    const b = this.a.blink;
    if (!b.enabled) return p;
    if (this.blinkAt < 0 && now >= this.nextBlink) this.blinkAt = now;
    if (this.blinkAt < 0) return p;
    const k = (now - this.blinkAt) / b.durationMs;
    if (k >= 1) {
      this.blinkAt = -1;
      this.nextBlink = now + b.minIntervalMs + Math.random() * (b.maxIntervalMs - b.minIntervalMs);
      return p;
    }
    const f = 1 - 0.9 * Math.sin(Math.PI * k);
    return {
      ...p,
      l: { ...p.l, height: Math.max(5, p.l.height * f) },
      r: { ...p.r, height: Math.max(5, p.r.height * f) },
    };
  }
}

const players = new Map<Mood, Player>();
const playerOf = (m: Mood, now: number) => {
  let p = players.get(m);
  if (!p) players.set(m, (p = new Player(ANIM[m] ?? ANIM.idle, now)));
  return p;
};

// one animation-frame loop for all faces; it stops when no face is animating
type Sub = (now: number) => void;
const subs = new Set<Sub>();
let raf = 0;
const loop = (now: number) => {
  for (const s of subs) s(now);
  raf = subs.size ? requestAnimationFrame(loop) : 0;
};
const subscribe = (s: Sub) => {
  subs.add(s);
  if (!raf) raf = requestAnimationFrame(loop);
  return () => {
    subs.delete(s);
    if (!subs.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      players.clear();
    }
  };
};

export const prefersReducedMotion = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

// ---------- drawing ----------

const D2R = Math.PI / 180;
const EYE_DEPTH = 46; // how far the eyes travel across the face when the head turns
// The file's eye sizes are tiny on a 205-wide body; scaling them keeps every expression's shape
// and proportions but makes the eyes readable when Nova is only 40–60 px tall.
const EYE_SCALE = 1.7;

interface Parts {
  body: SVGGElement | null;
  eyes: SVGGElement | null;
  eyeL: SVGRectElement | null;
  eyeR: SVGRectElement | null;
  shine: SVGEllipseElement | null;
}

/** Extra head turn (degrees) on top of the animation, e.g. to look at the user's finger. */
export interface Gaze {
  x: number; // pitch: + looks up
  y: number; // yaw: + looks right
}

function draw(parts: Parts, p: Pose, now: number, gaze: Gaze | null) {
  const hx = p.hx + (gaze?.x ?? 0);
  const hy = p.hy + (gaze?.y ?? 0);
  const sy = Math.sin(Math.max(-50, Math.min(50, hy)) * D2R);
  const sx = Math.sin(Math.max(-40, Math.min(40, hx)) * D2R);
  const shake = p.shakeBody ? Math.sin(now / 22) * 4 * p.shakeBody : 0;
  const drift = p.driftBody ? Math.sin(now / 900) * 5 * p.driftBody : 0;
  // the body leans a little; the eyes travel further, so the turn reads as 3D
  parts.body?.setAttribute('transform', `translate(${(sy * 7 + shake).toFixed(2)} ${(-sx * 6 + drift).toFixed(2)}) rotate(${(-p.hz * 0.6).toFixed(2)})`);
  parts.shine?.setAttribute('transform', `translate(${(-sy * 14).toFixed(2)} ${(sx * 10).toFixed(2)})`);
  const ex = sy * EYE_DEPTH + (p.shakeEyes ? Math.sin(now / 30) * 2 * p.shakeEyes : 0);
  const ey = -sx * EYE_DEPTH;
  const eye = (el: SVGRectElement | null, e: Eye, side: -1 | 1) => {
    if (!el) return;
    const w = e.width * EYE_SCALE * (1 + side * sy * 0.14);
    const h = e.height * EYE_SCALE;
    const cx = (side * (p.sp / 2) + e.x) * EYE_SCALE + ex;
    const cy = e.y * EYE_SCALE + ey;
    el.setAttribute('x', (cx - w / 2).toFixed(2));
    el.setAttribute('y', (cy - h / 2).toFixed(2));
    el.setAttribute('width', w.toFixed(2));
    el.setAttribute('height', h.toFixed(2));
    el.setAttribute('rx', (Math.min(w, h) / 2).toFixed(2));
    el.setAttribute('transform', `rotate(${e.angle.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})`);
  };
  eye(parts.eyeL, p.l, -1);
  eye(parts.eyeR, p.r, 1);
}

// The capsule is 205 × 270; the square view leaves room for leaning and shaking.
const VB = 300;

interface Props {
  size?: number;
  mood?: Mood;
  animate?: boolean;
  className?: string;
  /** Accessible name; without it the face is decorative. */
  title?: string;
  gaze?: RefObject<Gaze | null>;
}

export function NovaFace({ size = 32, mood = 'idle', animate = true, className, title, gaze }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const parts = useRef<Parts>({
    body: null,
    eyes: null,
    eyeL: null,
    eyeR: null,
    shine: null,
  });
  const shown = useRef<Pose>(NEUTRAL);
  const look = useRef<Gaze>({ x: 0, y: 0 });
  const live = animate && !prefersReducedMotion();

  // layout effect: the eyes are placed before the first paint
  useLayoutEffect(() => {
    if (!live) {
      const first = ANIM[mood]?.steps[0]?.expression;
      shown.current = animate && first ? poseOf(first) : NEUTRAL;
      draw(parts.current, shown.current, 0, null);
      return;
    }
    // ease from whatever is on screen into the new mood, then follow it
    const from = shown.current;
    draw(parts.current, from, performance.now(), look.current);
    let t0 = -1;
    return subscribe((now) => {
      if (t0 < 0) t0 = now;
      const target = playerOf(mood, now).pose(now);
      const k = Math.min(1, (now - t0) / 500);
      const p = k < 1 ? mixPose(from, target, ease(k)) : target;
      shown.current = p;
      // the gaze follows smoothly, never snaps
      const g = gaze?.current;
      look.current = {
        x: mix(look.current.x, g?.x ?? 0, 0.08),
        y: mix(look.current.y, g?.y ?? 0, 0.08),
      };
      draw(parts.current, p, now, look.current);
    });
  }, [mood, live, animate, gaze]);

  const w = BODY.width;
  const h = BODY.height;
  const r = (Math.min(w, h) / 2) * Math.min(1, BODY.roundness);
  const fill = `nvf${uid}`;
  const rim = `nvr${uid}`;
  const clip = `nvc${uid}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-VB / 2} ${-VB / 2} ${VB} ${VB}`}
      className={className}
      data-mood={live ? mood : undefined}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        {/* Rupya green, lit from the top left like the logo */}
        <linearGradient id={fill} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#7CFF6B" />
          <stop offset="0.5" stopColor={def.colors.body} />
          <stop offset="1" stopColor="#0E9A47" />
        </linearGradient>
        <radialGradient id={rim} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.7" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#003d14" stopOpacity="0.22" />
        </radialGradient>
        <clipPath id={clip}>
          <rect x={-w / 2 + 6} y={-h / 2 + 6} width={w - 12} height={h - 12} rx={r - 6} />
        </clipPath>
      </defs>
      <g ref={(el) => void (parts.current.body = el)}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={r} fill={`url(#${fill})`} />
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={r} fill={`url(#${rim})`} />
        <ellipse ref={(el) => void (parts.current.shine = el)} cx={-46} cy={-92} rx={34} ry={18} fill="#fff" opacity={0.28} />
        <g ref={(el) => void (parts.current.eyes = el)} fill={def.colors.eyes} clipPath={`url(#${clip})`}>
          <rect ref={(el) => void (parts.current.eyeL = el)} />
          <rect ref={(el) => void (parts.current.eyeR = el)} />
        </g>
      </g>
    </svg>
  );
}
