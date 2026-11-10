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

// ---------- body language: how the whole of Spotr moves in a mood ----------
// (the file defines faces; these are the moves on top: a dance for a record, a proud chest-out with
// a nod for a finished workout, hops when happy, a droop when sad…). t is seconds into the mood.

interface Move {
  x: number;
  y: number;
  r: number;
  sx: number;
  sy: number;
}
const STILL: Move = { x: 0, y: 0, r: 0, sx: 1, sy: 1 };
const TAU = Math.PI * 2;
/** a hop every `every` s, `h` high, with a squash on landing */
const hop = (t: number, every: number, h: number, air = 0.38): Move => {
  const f = (t % every) / air;
  if (f >= 1) {
    const land = Math.max(0, 1 - ((t % every) - air) / 0.16); // squash just after landing
    return { ...STILL, sx: 1 + 0.06 * land, sy: 1 - 0.07 * land };
  }
  const up = Math.sin(Math.PI * f);
  return { x: 0, y: -h * up, r: 0, sx: 1 - 0.03 * up, sy: 1 + 0.05 * up };
};
const MOVES: Partial<Record<Mood, (t: number) => Move>> = {
  // a little dance: sway on two beats, bounce on every beat, lean into each step
  celebrate: (t) => {
    const b = t * 2.3 * TAU;
    const land = Math.pow(1 - Math.abs(Math.sin(b / 2)), 6);
    return { x: Math.sin(b / 2) * 6, y: -Math.abs(Math.sin(b / 2)) * 15, r: Math.sin(b / 2) * 5, sx: 1 + 0.07 * land, sy: 1 - 0.08 * land };
  },
  // chest out, chin up, and a crisp nod every couple of seconds
  proud: (t) => {
    const rise = Math.min(1, t / 0.45);
    const n = (t % 2.4) / 0.35;
    const nod = n < 1 ? Math.sin(Math.PI * n) : 0;
    return { x: 0, y: -8 * rise + 7 * nod, r: -4 * rise, sx: 1 + 0.03 * rise, sy: 1 + 0.05 * rise - 0.05 * nod };
  },
  happy: (t) => hop(t, 1.25, 13),
  excited: (t) => hop(t, 0.62, 11, 0.32),
  laughing: (t) => ({ x: 0, y: -Math.abs(Math.sin(t * 13)) * 6, r: Math.sin(t * 6.5) * 5, sx: 1, sy: 1 }),
  playful: (t) => ({ x: Math.sin(t * 3) * 6, y: -Math.abs(Math.sin(t * 6)) * 4, r: Math.sin(t * 6) * 8, sx: 1, sy: 1 }),
  surprised: (t) => {
    const f = Math.min(1, t / 0.35);
    return { x: 0, y: -18 * Math.sin(Math.PI * f), r: 0, sx: 0.97, sy: 1.05 };
  },
  scared: (t) => ({ x: Math.sin(t * 62) * 1.8, y: 3, r: 0, sx: 0.95, sy: 0.95 }),
  sad: (t) => ({ x: 0, y: 7, r: Math.sin(t * 1.2) * 3, sx: 1.02, sy: 0.96 }),
  shy: (t) => ({ x: 0, y: 5, r: Math.sin(t * 1.4) * 3, sx: 0.97, sy: 0.95 }),
  bored: (t) => ({ x: 0, y: 4, r: Math.sin(t * 0.6) * 5, sx: 1.01, sy: 0.98 }),
  confused: (t) => ({ ...STILL, r: Math.sin(t * 1.6) * 9 }),
  curious: (t) => ({ ...STILL, r: Math.sin(t * 0.9) * 6, sx: 1.02, sy: 1.02 }),
  thinking: (t) => ({ ...STILL, y: Math.sin(t * 2) * 2, r: Math.sin(t) * 3 }),
  searching: (t) => ({ ...STILL, x: Math.sin(t * 2.4) * 7 }),
  furious: () => ({ ...STILL, sx: 1.05, sy: 1.04 }),
  uneasy: (t) => ({ ...STILL, x: Math.sin(t * 9) * 1.5 }),
};
const mixMove = (a: Move, b: Move, k: number): Move => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), r: mix(a.r, b.r, k), sx: mix(a.sx, b.sx, k), sy: mix(a.sy, b.sy, k) });
const FEET = BODY.height / 2; // the bottom edge of the head

// sparkles for a record, a glint for pride, z's for sleep
const STAR = 'M0,-1 L0.26,-0.26 L1,0 L0.26,0.26 L0,1 L-0.26,0.26 L-1,0 L-0.26,-0.26 Z';
const SPARKS: [number, number, number][] = [
  [-112, -122, 22],
  [110, -132, 18],
  [-126, -30, 15],
  [124, -22, 20],
  [-104, 58, 16],
  [106, 64, 15],
];
const GOLD = '#FFC23D';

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
  move: SVGGElement | null;
  sparks: (SVGPathElement | null)[];
  glint: SVGPathElement | null;
  zs: (SVGTextElement | null)[];
}

function drawMove(parts: Parts, m: Move) {
  // turns pivot on the middle of the head; squash and stretch sit on its bottom edge
  parts.move?.setAttribute('transform', `translate(${m.x.toFixed(2)} ${m.y.toFixed(2)}) rotate(${m.r.toFixed(2)}) translate(0 ${FEET}) scale(${m.sx.toFixed(3)} ${m.sy.toFixed(3)}) translate(0 ${-FEET})`);
}
/** the little extras; `on` per kind fades them in and out with the mood */
function drawFx(parts: Parts, mood: Mood, t: number, k: number) {
  parts.sparks.forEach((el, i) => {
    if (!el) return;
    const [x, y, r] = SPARKS[i];
    const f = (t + i * 0.29) % 1.5 / 0.6; // each pops for 0.6 s in a 1.5 s loop
    const s = mood === 'celebrate' && f < 1 ? Math.sin(Math.PI * f) * k : 0;
    el.setAttribute('transform', `translate(${x} ${y}) rotate(${(t * 90 + i * 30).toFixed(1)}) scale(${(r * s).toFixed(2)})`);
    el.setAttribute('opacity', s ? '1' : '0');
  });
  if (parts.glint) {
    const f = (t % 1.8) / 0.7;
    const s = mood === 'proud' && t > 0.3 && f < 1 ? Math.sin(Math.PI * f) * k : 0;
    parts.glint.setAttribute('transform', `translate(100 -118) rotate(${(f * 45).toFixed(1)}) scale(${(24 * s).toFixed(2)})`);
    parts.glint.setAttribute('opacity', s ? '1' : '0');
  }
  parts.zs.forEach((el, i) => {
    if (!el) return;
    const f = ((t + i * 1.3) % 2.6) / 2.6;
    const on = mood === 'sleeping' ? k : 0;
    el.setAttribute('transform', `translate(${(92 + f * 18 + i * 8).toFixed(1)} ${(-104 - f * 36).toFixed(1)}) scale(${(0.7 + f * 0.6).toFixed(2)})`);
    el.setAttribute('opacity', (on * Math.sin(Math.PI * f)).toFixed(2));
  });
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
const VB = 306; // room for the dance and head turns without clipping
const CY = -19;
const radius = (w: number, h: number, roundness: number) => (Math.min(w, h) / 2) * Math.min(1, roundness);

export function SpotrFace({ size = 28, mood = 'roam', animate = true, className, title }: { size?: number; mood?: Mood; animate?: boolean; className?: string; title?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const parts = useRef<Parts>({ head: null, back: null, eyeL: null, eyeR: null, eyes: null, tint: null, tintBack: null, move: null, sparks: [], glint: null, zs: [] });
  const moved = useRef<Move>(STILL);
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
      drawMove(parts.current, (moved.current = STILL));
      drawFx(parts.current, mood, 0, 0);
      return;
    }
    // ease from whatever is on screen into the new mood, then follow it
    const from = shown.current;
    const fromMove = moved.current;
    draw(parts.current, from, performance.now());
    let t0 = -1;
    return subscribe((now) => {
      if (t0 < 0) t0 = now;
      const target = playerOf(mood, now).pose(now);
      const k = Math.min(1, (now - t0) / 500);
      const p = k < 1 ? mixPose(from, target, ease(k)) : target;
      shown.current = p;
      draw(parts.current, p, now, breath);
      const t = (now - t0) / 1000;
      const want = MOVES[mood]?.(t) ?? STILL;
      const km = Math.min(1, (now - t0) / 350);
      const m = km < 1 ? mixMove(fromMove, want, ease(km)) : want;
      moved.current = m;
      drawMove(parts.current, m);
      drawFx(parts.current, mood, t, Math.min(1, t / 0.3));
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
      <g ref={(el) => void (parts.current.move = el)}>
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
      </g>
      {SPARKS.map((_, i) => (
        <path key={i} ref={(el) => void (parts.current.sparks[i] = el)} d={STAR} fill={i % 2 ? GOLD : 'rgb(var(--heat))'} opacity={0} />
      ))}
      <path ref={(el) => void (parts.current.glint = el)} d={STAR} fill={GOLD} opacity={0} />
      {[0, 1].map((i) => (
        <text key={i} ref={(el) => void (parts.current.zs[i] = el)} fontSize={40} fontWeight={800} fill="rgb(var(--ink-dim))" opacity={0} textAnchor="middle">
          z
        </text>
      ))}
    </svg>
  );
}
