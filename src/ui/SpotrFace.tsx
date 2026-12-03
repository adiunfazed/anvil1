/**
 * Spotr's face, built from the avatar definition in freddy.json: a rounded orange head with two
 * round ears and a crown behind it, and two white eyes. Every expression and animation in the file
 * is played as defined (holds, smooth transitions, blinks, head turns), and expressions with their
 * own colours (the red angry one, the blue uneasy one) fade to them. The body is otherwise ANVIL
 * orange from the theme. The face is never still: it breathes, blinks and, when idle, looks around.
 * One shared clock drives every face on screen; faces scrolled out of view stop drawing. With
 * reduced motion a face holds the mood's first expression and never blinks.
 *
 * It's drawn on a <canvas>: a face redraws every frame, and on canvas that costs no style or layout
 * work for the page around it (an animated SVG made the whole screen recalculate 60 times a second,
 * which is what made taps feel stuck on slower phones).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import def from './freddy.json';

type Eye = { width: number; height: number; x: number; y: number; angle: number };
type Expr = { head: { x: number; y: number; z: number }; eyes: { left: Eye; right: Eye; spacing: number }; motion: { eyes: string; body: string }; colors?: { body?: string; eyes?: string } };
type Step = { expression: string; holdMs: number; transitionMs: number };
type Anim = { steps: Step[]; blink: { enabled: boolean; initialDelayMs: number; minIntervalMs: number; maxIntervalMs: number; durationMs: number } };

/** Animations from the file, plus 'roam' (idle that looks all around), 'furious' and 'uneasy'. */
/** An effect over the face for one reaction: relief (sweat and a breath out), hearts, or dizzy stars. */
export type Fx = 'phew' | 'hearts' | 'dizzy' | null;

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
  private poses: Pose[];
  private cycle: number;
  constructor(private a: Anim, now: number) {
    this.t0 = now;
    this.nextBlink = now + a.blink.initialDelayMs;
    this.poses = a.steps.map((s) => poseOf(s.expression));
    this.cycle = a.steps.reduce((n, s) => n + s.transitionMs + s.holdMs, 0);
  }
  pose(now: number): Pose {
    const steps = this.a.steps;
    let t = (now - this.t0) % this.cycle;
    let p = NEUTRAL;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const prev = this.poses[(i - 1 + steps.length) % steps.length];
      const cur = this.poses[i];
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

// sparkles for a record, a glint for pride, z's for sleep: [x, y, size]
const SPARKS: [number, number, number][] = [
  [-112, -122, 22],
  [110, -132, 18],
  [-126, -30, 15],
  [124, -22, 20],
  [-104, 58, 16],
  [106, 64, 15],
];
const GOLD = '#FFC23D';

// ---------- theme colours, read once and again when the theme changes ----------

let colours: { heat: string; dim: string; smoke: string } | null = null;
const themeSubs = new Set<() => void>();
function themeColours() {
  if (!colours) {
    const cs = getComputedStyle(document.documentElement);
    const rgb = (v: string, fb: string) => `rgb(${cs.getPropertyValue(v).trim() || fb})`;
    colours = { heat: rgb('--heat', '255 99 36'), dim: rgb('--ink-dim', '140 140 150'), smoke: rgb('--ink-muted', '161 161 166') };
  }
  return colours;
}
if (typeof window !== 'undefined') {
  const changed = () => {
    colours = null;
    for (const f of themeSubs) f();
  };
  new MutationObserver(changed).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
  try {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', changed);
  } catch {}
}

// ---------- drawing ----------

const D2R = Math.PI / 180;
const EYE_DEPTH = 50; // how far the eyes travel when the head turns
const BACK_DEPTH = 16; // ears and crown sit behind the head and move the other way
// The head spans about 246 × 188 units; the view is square, centred on it, with room to tilt.
const VB = 306; // room for the dance and head turns without clipping
const CY = -19;
const radius = (w: number, h: number, roundness: number) => (Math.min(w, h) / 2) * Math.min(1, roundness);

function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function star(c: CanvasRenderingContext2D) {
  c.beginPath();
  const pts = [0, -1, 0.26, -0.26, 1, 0, 0.26, 0.26, 0, 1, -0.26, 0.26, -1, 0, -0.26, -0.26];
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}

/** What a frame shows; kept on the canvas element for tests (no DOM writes per frame). */
export interface FaceDebug {
  tint: number;
  sparks: number;
  eyeW: number;
}

function paint(cv: HTMLCanvasElement, p: Pose, m: Move, mood: Mood, now: number, t: number, k: number, breath: number, fx: Fx = null) {
  const c = cv.getContext('2d');
  if (!c) return;
  const px = cv.width;
  const { heat, dim, smoke } = themeColours();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  const u = px / VB;
  c.setTransform(u, 0, 0, u, (VB / 2) * u, (VB / 2 - CY) * u);
  const dbg: FaceDebug = { tint: p.tint, sparks: 0, eyeW: 0 };

  // the whole body's move: turns pivot on the middle of the head, squash and stretch on its bottom edge
  c.save();
  c.translate(m.x, m.y);
  c.rotate(m.r * D2R);
  c.translate(0, FEET);
  c.scale(m.sx, m.sy);
  c.translate(0, -FEET);

  const sy = Math.sin(p.hy * D2R);
  const sx = Math.sin(p.hx * D2R);
  const shake = p.shakeBody ? Math.sin(now / 22) * 3 * p.shakeBody : 0;
  const drift = p.driftBody ? Math.sin(now / 900) * 4 * p.driftBody : 0;
  // always alive: a slow breath (deeper and slower asleep)
  const br = breath ? Math.sin(now / (breath > 1 ? 1500 : 1100)) * 2.2 * breath : 0;
  c.translate(sy * 6 + shake, -sx * 5 + drift + br);
  c.rotate(-p.hz * D2R);

  // ears and crown, behind the head, moving the other way when it turns
  c.save();
  c.translate(-sy * BACK_DEPTH, sx * BACK_DEPTH * 0.7);
  for (const n of NODES) {
    const sf = n.surface;
    const [x, y] = n.position;
    rrect(c, x - sf.width / 2, y - sf.height / 2, sf.width, sf.height, radius(sf.width, sf.height, sf.roundness));
    c.fillStyle = heat;
    c.fill();
    if (p.tint > 0.001) {
      c.globalAlpha = p.tint;
      c.fillStyle = p.tintColor;
      c.fill();
    }
    c.globalAlpha = 0.16;
    c.fillStyle = '#000';
    c.fill();
    c.globalAlpha = 1;
  }
  c.restore();

  // the head, with its colour change and soft light from above
  const w = BODY.width;
  const h = BODY.height;
  rrect(c, -w / 2, -h / 2, w, h, radius(w, h, BODY.roundness));
  c.fillStyle = heat;
  c.fill();
  if (p.tint > 0.001) {
    c.globalAlpha = p.tint;
    c.fillStyle = p.tintColor;
    c.fill();
    c.globalAlpha = 1;
  }
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.1)');
  c.fillStyle = g;
  c.fill();

  // eyes turn with the head; the near eye reads slightly wider than the far one
  const ex = sy * EYE_DEPTH + (p.shakeEyes ? Math.sin(now / 30) * 1.8 * p.shakeEyes : 0);
  const ey = -sx * EYE_DEPTH;
  c.fillStyle = `rgb(${Math.round(p.eye[0])},${Math.round(p.eye[1])},${Math.round(p.eye[2])})`;
  for (const [e, side] of [[p.l, -1], [p.r, 1]] as [Eye, -1 | 1][]) {
    const ew = e.width * (1 + side * sy * 0.12);
    const eh = e.height;
    c.save();
    c.translate(side * (p.sp / 2) + e.x + ex, e.y + ey);
    c.rotate(e.angle * D2R);
    rrect(c, -ew / 2, -eh / 2, ew, eh, Math.min(ew, eh) / 2);
    c.fill();
    c.restore();
    if (side === -1) dbg.eyeW = ew;
  }
  c.restore();

  // the extras: sparkles for a record, a glint for pride, z's for sleep
  if (k > 0) {
    if (mood === 'celebrate')
      SPARKS.forEach(([x, y, r], i) => {
        const f = ((t + i * 0.29) % 1.5) / 0.6; // each pops for 0.6 s in a 1.5 s loop
        if (f >= 1) return;
        const sc = Math.sin(Math.PI * f) * k * r;
        c.save();
        c.translate(x, y);
        c.rotate((t * 90 + i * 30) * D2R);
        c.scale(sc, sc);
        star(c);
        c.fillStyle = i % 2 ? GOLD : heat;
        c.fill();
        c.restore();
        dbg.sparks++;
      });
    if (mood === 'proud') {
      const f = (t % 1.8) / 0.7;
      if (t > 0.3 && f < 1) {
        const sc = Math.sin(Math.PI * f) * k * 24;
        c.save();
        c.translate(100, -118);
        c.rotate(f * 45 * D2R);
        c.scale(sc, sc);
        star(c);
        c.fillStyle = GOLD;
        c.fill();
        c.restore();
        dbg.sparks++;
      }
    }
    if (mood === 'sleeping') {
      c.font = "800 40px 'Geist Variable', -apple-system, sans-serif";
      c.textAlign = 'center';
      c.fillStyle = dim;
      for (let i = 0; i < 2; i++) {
        const f = ((t + i * 1.3) % 2.6) / 2.6;
        c.save();
        c.globalAlpha = k * Math.sin(Math.PI * f);
        c.translate(92 + f * 18 + i * 8, -104 - f * 36);
        c.scale(0.7 + f * 0.6, 0.7 + f * 0.6);
        c.fillText('z', 0, 0);
        c.restore();
      }
    }
  }
  // feelings you can see (only on faces big enough to read them, not the tiny ones in chat)
  if (k > 0 && (parseFloat(cv.style.width) || px) >= 40) {
    c.save();
    c.translate(m.x, m.y);
    if (fx === 'phew') {
      // relief: a drop of sweat sliding down, and puffs of a breath out
      const f = (t % 1.4) / 1.4;
      c.globalAlpha = k * 0.9 * Math.sin(Math.PI * f);
      c.fillStyle = '#FFFFFF';
      const x = -110, y = -112 + f * 44; // the left temple (the tip dot sits top right)
      c.beginPath();
      c.moveTo(x, y - 14);
      c.bezierCurveTo(x + 10, y - 2, x + 9, y + 9, x, y + 9);
      c.bezierCurveTo(x - 9, y + 9, x - 10, y - 2, x, y - 14);
      c.fill();
      for (let i = 0; i < 3; i++) {
        const g = ((t + i * 0.3) % 0.9) / 0.9;
        c.globalAlpha = k * 0.85 * (1 - g);
        c.fillStyle = smoke;
        c.beginPath();
        c.arc(64 + g * 56, 46 + Math.sin(g * 6) * 5, 9 + g * 14, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      dbg.sparks++;
    } else if (fx === 'hearts') {
      // little hearts floating up
      for (let i = 0; i < 3; i++) {
        const g = ((t + i * 0.45) % 1.35) / 1.35;
        c.save();
        c.globalAlpha = k * Math.sin(Math.PI * g);
        c.translate((i - 1) * 46 + Math.sin(g * 7 + i) * 8, -96 - g * 70);
        const sc = 1 + g * 0.5;
        c.scale(sc, sc);
        c.fillStyle = heat;
        c.beginPath();
        c.moveTo(0, 6);
        c.bezierCurveTo(-14, -4, -8, -16, 0, -8);
        c.bezierCurveTo(8, -16, 14, -4, 0, 6);
        c.fill();
        c.restore();
      }
      dbg.sparks++;
    } else if (fx === 'dizzy') {
      // flung: stars whizzing round the head
      for (let i = 0; i < 3; i++) {
        const a = t * 6 + (i * Math.PI * 2) / 3;
        const depth = (Math.sin(a) + 1) / 2;
        c.save();
        c.globalAlpha = k * (0.4 + 0.6 * depth);
        c.translate(Math.cos(a) * 84, -120 + Math.sin(a) * 16);
        c.rotate(-t * 4);
        c.scale(15 + depth * 6, 15 + depth * 6);
        star(c);
        c.fillStyle = GOLD;
        c.fill();
        c.restore();
      }
      dbg.sparks++;
    } else if (mood === 'furious' || mood === 'angry') {
      // steam puffing out of both ears
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const f = ((t + i * 0.4) % 1.2) / 1.2;
          const r = 7 + f * 17;
          c.globalAlpha = k * 0.85 * Math.sin(Math.PI * Math.min(1, f * 1.15));
          c.fillStyle = smoke;
          c.beginPath();
          c.arc(side * (104 + f * 24), -100 - f * 44, r, 0, Math.PI * 2);
          c.fill();
          dbg.sparks++;
        }
      c.globalAlpha = 1;
    }
    if (!fx && (mood === 'happy' || mood === 'laughing')) {
      // a ring of little stars circling over the head
      for (let i = 0; i < 5; i++) {
        const a = t * 1.8 + (i * Math.PI * 2) / 5;
        const depth = (Math.sin(a) + 1) / 2; // 0 behind, 1 in front
        c.save();
        c.globalAlpha = k * (0.45 + 0.55 * depth);
        c.translate(Math.cos(a) * 84, -140 + Math.sin(a) * 16);
        c.rotate(t * 2 + i);
        const sc = 9 + depth * 5;
        c.scale(sc, sc);
        star(c);
        c.fillStyle = i % 2 ? heat : GOLD;
        c.fill();
        c.restore();
        dbg.sparks++;
      }
    }
    if (!fx && (mood === 'sad' || mood === 'surprised' || mood === 'scared')) {
      // a tear rolling down, or a drop of sweat on the side of the head
      const sad = mood === 'sad';
      const f = (t % 1.6) / 1.6;
      const x = sad ? -46 : 112;
      const y = sad ? -6 + f * 58 : -112 + f * 40;
      c.globalAlpha = k * 0.85 * Math.sin(Math.PI * f);
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.moveTo(x, y - 13);
      c.bezierCurveTo(x + 9, y - 2, x + 8, y + 8, x, y + 8);
      c.bezierCurveTo(x - 8, y + 8, x - 9, y - 2, x, y - 13);
      c.fill();
      c.globalAlpha = 1;
      dbg.sparks++;
    }
    c.restore();
  }
  (cv as HTMLCanvasElement & { __face?: FaceDebug }).__face = dbg;
}

export function SpotrFace({ size = 28, mood = 'roam', fx = null, animate = true, className, title }: { size?: number; mood?: Mood; fx?: Fx; animate?: boolean; className?: string; title?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const moved = useRef<Move>(STILL);
  const shown = useRef<Pose>(NEUTRAL);
  // faces scrolled out of view (old chat messages) stop drawing until they're back
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = cv.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const live = animate && seen && !reduced();
  const breath = mood === 'sleeping' || mood === 'drowsy' ? 1.6 : mood === 'furious' ? 0 : 1;
  // sharp on any screen, capped so a big face doesn't cost a huge canvas
  const dpr = typeof window === 'undefined' ? 2 : Math.min(3, window.devicePixelRatio || 1);
  const px = Math.round(size * dpr);

  // layout effect: the face is drawn before the first paint
  useLayoutEffect(() => {
    const el = cv.current;
    if (!el) return;
    if (!live) {
      const first = ANIM[mood]?.steps[0]?.expression;
      shown.current = animate && first ? poseOf(first) : NEUTRAL;
      moved.current = STILL;
      const still = () => paint(el, shown.current, STILL, mood, 0, 0, 0, 0);
      still();
      themeSubs.add(still);
      return () => void themeSubs.delete(still);
    }
    // ease from whatever is on screen into the new mood, then follow it
    const from = shown.current;
    const fromMove = moved.current;
    paint(el, from, fromMove, mood, performance.now(), 0, 0, breath);
    let t0 = -1;
    return subscribe((now) => {
      if (t0 < 0) t0 = now;
      const target = playerOf(mood, now).pose(now);
      const k = Math.min(1, (now - t0) / 500);
      const p = k < 1 ? mixPose(from, target, ease(k)) : target;
      shown.current = p;
      const t = (now - t0) / 1000;
      const want = MOVES[mood]?.(t) ?? STILL;
      const km = Math.min(1, (now - t0) / 350);
      const m = km < 1 ? mixMove(fromMove, want, ease(km)) : want;
      moved.current = m;
      paint(el, p, m, mood, now, t, Math.min(1, t / 0.3), breath, fx);
    });
  }, [mood, fx, live, animate, breath, px]);

  return <canvas ref={cv} width={px} height={px} style={{ width: size, height: size }} className={cx('block', className)} data-mood={live ? mood : undefined} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} />;
}

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
