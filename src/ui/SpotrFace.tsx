/**
 * Spotr's face, built from the avatar definition in freddy.json: a rounded orange head with two
 * round ears and a crown behind it, and two white eyes. Every expression and animation in the file
 * is played as defined (holds, smooth transitions, blinks, head turns), and expressions with their
 * own colours (the red angry one, the blue uneasy one) fade to them. The body is otherwise ANVIL
 * orange from the theme. The face is never still: it breathes, blinks and, when idle, looks around.
 * One shared clock drives every face on screen; faces scrolled out of view stop drawing. With
 * reduced motion a face holds the mood's first expression and never blinks.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import def from './freddy.json';

type Eye = { width: number; height: number; x: number; y: number; angle: number };
type Expr = { head: { x: number; y: number; z: number }; eyes: { left: Eye; right: Eye; spacing: number }; motion: { eyes: string; body: string }; colors?: { body?: string; eyes?: string } };
type Step = { expression: string; holdMs: number; transitionMs: number };
type Anim = { steps: Step[]; blink: { enabled: boolean; initialDelayMs: number; minIntervalMs: number; maxIntervalMs: number; durationMs: number } };

/** Animations from the file, plus 'roam' (idle that looks all around), 'furious' and 'uneasy'. */
export type Mood = 'roam' | 'furious' | 'uneasy' | 'idle' | 'sleeping' | 'waking' | 'listening' | 'thinking' | 'searching' | 'working' | 'excited' | 'bored' | 'suspicious' | 'angry' | 'drowsy' | 'happy' | 'curious' | 'confused' | 'surprised' | 'proud' | 'shy' | 'sad' | 'laughing' | 'scared' | 'playful' | 'celebrate';

const EXPR = def.expressions as unknown as Record<string, Expr>;
const FILE_ANIM = def.animations as unknown as Record<string, Anim>;
const hold = (expression: string, holdMs: number): Step => ({ expression, holdMs, transitionMs: 500 });
// moods built only from the file's own expressions
const ANIM: Record<string, Anim> = {
  ...FILE_ANIM,
  // idle, but looking all around: the file's idle glances with the other calm expressions between
  roam: {
    steps: [hold('neutral', 2600), hold('upward-side-glance', 2200), hold('small-attentive', 1800), hold('curious-left', 2400), hold('neutral', 1600), hold('far-right-glance', 2000), hold('gentle-downward-gaze', 2200), hold('attentive-left', 1800), hold('upward-side-glance', 1600), hold('neutral', 2000), hold('curious-left', 1800), hold('downward-gaze', 1800)],
    blink: FILE_ANIM.idle.blink,
  },
  furious: { steps: [hold('angry-brows', 60000)], blink: { ...FILE_ANIM.angry.blink, enabled: false } },
  uneasy: { steps: [hold('uneasy-left', 2300), hold('suspicious-right', 2300)], blink: FILE_ANIM.suspicious.blink },
};
const BODY = def.body.primary;
const NODES = def.body.nodes;

// ---------- pose: the numbers one frame is drawn from ----------

interface Pose {
  hx: number; // head pitch (+ up), degrees
  hy: number; // head yaw (+ right)
  hz: number; // head roll
  sp: number; // eye spacing, centre to centre
  l: Eye;
  r: Eye;
  shakeBody: number; // 0..1
  driftBody: number;
  shakeEyes: number;
  tint: number; // 0..1, how far the body has turned to the expression's own colour
  tintColor: string;
  eye: [number, number, number];
}
const rgbOf = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const WHITE = rgbOf(def.colors.eyes);
const poseOf = (name: string): Pose => {
  const e = EXPR[name] ?? EXPR.neutral;
  return { hx: e.head.x, hy: e.head.y, hz: e.head.z, sp: e.eyes.spacing, l: { ...e.eyes.left }, r: { ...e.eyes.right }, shakeBody: +(e.motion.body === 'shake'), driftBody: +(e.motion.body === 'slowDrift'), shakeEyes: +(e.motion.eyes === 'shake'), tint: e.colors?.body ? 1 : 0, tintColor: e.colors?.body ?? '#000', eye: e.colors?.eyes ? rgbOf(e.colors.eyes) : WHITE };
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixEye = (a: Eye, b: Eye, k: number): Eye => ({ width: mix(a.width, b.width, k), height: mix(a.height, b.height, k), x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), angle: mix(a.angle, b.angle, k) });
const mixPose = (a: Pose, b: Pose, k: number): Pose => ({ hx: mix(a.hx, b.hx, k), hy: mix(a.hy, b.hy, k), hz: mix(a.hz, b.hz, k), sp: mix(a.sp, b.sp, k), l: mixEye(a.l, b.l, k), r: mixEye(a.r, b.r, k), shakeBody: mix(a.shakeBody, b.shakeBody, k), driftBody: mix(a.driftBody, b.driftBody, k), shakeEyes: mix(a.shakeEyes, b.shakeEyes, k), tint: mix(a.tint, b.tint, k), tintColor: b.tint ? b.tintColor : a.tintColor, eye: [mix(a.eye[0], b.eye[0], k), mix(a.eye[1], b.eye[1], k), mix(a.eye[2], b.eye[2], k)] });
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2); // smooth in and out
const NEUTRAL = poseOf('neutral');

// ---------- one player per mood, shared by every face in that mood ----------

class Player {
  private t0: number;
  private nextBlink: number;
  private blinkAt = -1;
  constructor(private a: Anim, now: number) {
    this.t0 = now;
    this.nextBlink = now + a.blink.initialDelayMs;
  }
  private cycle = () => this.a.steps.reduce((n, s) => n + s.transitionMs + s.holdMs, 0);
  pose(now: number): Pose {
    const steps = this.a.steps;
    let t = (now - this.t0) % this.cycle();
    let p = NEUTRAL;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const prev = poseOf(steps[(i - 1 + steps.length) % steps.length].expression);
      const cur = poseOf(s.expression);
      if (t < s.transitionMs) {
        // the very first transition of a loop comes from the last step (it's a loop)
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
    return { ...p, l: { ...p.l, height: Math.max(4, p.l.height * f) }, r: { ...p.r, height: Math.max(4, p.r.height * f) } };
  }
}

const players = new Map<Mood, Player>();
const playerOf = (m: Mood, now: number) => {
  let p = players.get(m);
  if (!p) players.set(m, (p = new Player(ANIM[m] ?? ANIM.idle, now)));
  return p;
};

// one animation frame loop for all faces; it stops when no face is animating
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
      players.clear(); // the next face starts its mood from the beginning
    }
  };
};

const reduced = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

// ---------- drawing ----------

const D2R = Math.PI / 180;
const EYE_DEPTH = 50; // how far the eyes travel when the head turns
const BACK_DEPTH = 16; // ears and crown sit behind the head and move the other way

interface Parts {
  head: SVGGElement | null;
  back: SVGGElement | null;
  eyeL: SVGRectElement | null;
  eyeR: SVGRectElement | null;
  eyes: SVGGElement | null;
  tint: SVGGElement | null;
  tintBack: SVGGElement | null;
}

function draw(parts: Parts, p: Pose, now: number, breath = 0) {
  const sy = Math.sin(p.hy * D2R);
  const sx = Math.sin(p.hx * D2R);
  const shake = p.shakeBody ? Math.sin(now / 22) * 3 * p.shakeBody : 0;
  const drift = p.driftBody ? Math.sin(now / 900) * 4 * p.driftBody : 0;
  // always alive: a slow breath (deeper and slower asleep)
  const br = breath ? Math.sin(now / (breath > 1 ? 1500 : 1100)) * 2.2 * breath : 0;
  parts.head?.setAttribute('transform', `translate(${(sy * 6 + shake).toFixed(2)} ${(-sx * 5 + drift + br).toFixed(2)}) rotate(${(-p.hz).toFixed(2)})`);
  for (const t of [parts.tint, parts.tintBack]) {
    t?.setAttribute('fill', p.tintColor);
    t?.setAttribute('opacity', p.tint.toFixed(3));
  }
  parts.eyes?.setAttribute('fill', `rgb(${p.eye.map((c) => Math.round(c)).join(' ')})`);
  parts.back?.setAttribute('transform', `translate(${(-sy * BACK_DEPTH).toFixed(2)} ${(sx * BACK_DEPTH * 0.7).toFixed(2)})`);
  // eyes turn with the head; the near eye reads slightly wider than the far one
  const ex = sy * EYE_DEPTH + (p.shakeEyes ? Math.sin(now / 30) * 1.8 * p.shakeEyes : 0);
  const ey = -sx * EYE_DEPTH;
  const eye = (el: SVGRectElement | null, e: Eye, side: -1 | 1) => {
    if (!el) return;
    const w = e.width * (1 + side * sy * 0.12);
    const h = e.height;
    const cx = side * (p.sp / 2) + e.x + ex;
    const cy = e.y + ey;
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

// The head spans about 246 × 188 units; the view is square, centred on it, with room to tilt.
const VB = 290;
const CY = -19;
const radius = (w: number, h: number, roundness: number) => (Math.min(w, h) / 2) * Math.min(1, roundness);

export function SpotrFace({ size = 28, mood = 'roam', animate = true, className, title }: { size?: number; mood?: Mood; animate?: boolean; className?: string; title?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const parts = useRef<Parts>({ head: null, back: null, eyeL: null, eyeR: null, eyes: null, tint: null, tintBack: null });
  const shown = useRef<Pose>(NEUTRAL);
  const svg = useRef<SVGSVGElement>(null);
  // faces scrolled out of view (old chat messages) stop drawing until they're back
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const live = animate && seen && !reduced();
  const breath = mood === 'sleeping' || mood === 'drowsy' ? 1.6 : mood === 'furious' ? 0 : 1;

  // layout effect: the eyes are placed before the first paint
  useLayoutEffect(() => {
    if (!live) {
      const first = ANIM[mood]?.steps[0]?.expression;
      shown.current = animate && first ? poseOf(first) : NEUTRAL;
      draw(parts.current, shown.current, 0);
      return;
    }
    // ease from whatever is on screen into the new mood, then follow it
    const from = shown.current;
    draw(parts.current, from, performance.now());
    let t0 = -1;
    return subscribe((now) => {
      if (t0 < 0) t0 = now;
      const target = playerOf(mood, now).pose(now);
      const k = Math.min(1, (now - t0) / 500);
      const p = k < 1 ? mixPose(from, target, ease(k)) : target;
      shown.current = p;
      draw(parts.current, p, now, breath);
    });
  }, [mood, live, animate, breath]);

  const w = BODY.width;
  const h = BODY.height;
  const shade = `sf${uid}`;
  const back = NODES.map((n, i) => {
    const s = n.surface;
    const [x, y] = n.position;
    return <rect key={i} x={x - s.width / 2} y={y - s.height / 2} width={s.width} height={s.height} rx={radius(s.width, s.height, s.roundness)} />;
  });
  return (
    <svg ref={svg} width={size} height={size} viewBox={`${-VB / 2} ${CY - VB / 2} ${VB} ${VB}`} className={className} data-mood={live ? mood : undefined} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <g ref={(el) => void (parts.current.head = el)}>
        <g ref={(el) => void (parts.current.back = el)}>
          <g fill="rgb(var(--heat))">{back}</g>
          <g ref={(el) => void (parts.current.tintBack = el)} opacity={0}>
            {back}
          </g>
          <g fill="#000" opacity={0.16}>{back}</g>
        </g>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={radius(w, h, BODY.roundness)} fill="rgb(var(--heat))" />
        <g ref={(el) => void (parts.current.tint = el)} data-tint opacity={0}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={radius(w, h, BODY.roundness)} />
        </g>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={radius(w, h, BODY.roundness)} fill={`url(#${shade})`} />
        <g ref={(el) => void (parts.current.eyes = el)} fill={def.colors.eyes}>
          <rect ref={(el) => void (parts.current.eyeL = el)} />
          <rect ref={(el) => void (parts.current.eyeR = el)} />
        </g>
      </g>
    </svg>
  );
}
