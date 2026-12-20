/**
 * The ANVIL sound pack. Every sound is synthesised once into a short AudioBuffer when audio
 * unlocks on the first tap, so playback is instant and never hits autoplay blocks.
 * No sample files, nothing licensed. Each important moment has its own sound:
 *
 *   log          set logged — a short metallic plate clink
 *   exerciseDone every set of an exercise ticked — rising two-note ding
 *   stepUp/Down  ± steppers — tiny blips, higher going up, lower going down
 *   undo         set un-ticked — falling blip
 *   add          set or exercise added — soft pop
 *   remove       set / exercise / session removed — muted thunk
 *   next         superset: move to the next exercise — quick two-note nudge
 *   restStart    rest begins — soft low breath
 *   pip1-3       last three seconds of rest — rising pips
 *   chime        rest finished — double bell
 *   levelUp      progression accepted — upward sweep into a bell
 *   fanfare      new personal record — bright arpeggio with a shimmer
 *   triad        workout finished — full major chord with a long tail
 *   weekGoal     weekly target reached — sparkle run into a chord
 *   swell        session started — low swell
 *   toggleOn/Off switches
 *   thud         camera rejected a rep
 *   select       taps on navigation
 *   steam        Spotr gets angry (shaken): a hiss of steam
 *   twinkle      Spotr is happy (dropped gently): a warm rising ta-da
 *   love         Spotr is held (long press): two soft boops
 *   bonk         Spotr thrown into the edge: a woody knock, then a dizzy wobble
 *   plop         Spotr set down gently: a soft landing
 *   cheer        Spotr's victory lap: a rising whistle into a bright chord
 *   go / ease    cardio intervals: the hard part starts / the easy part starts
 */
import { getState } from '../store/store';

export type Sfx =
  | 'tick' | 'select' | 'log' | 'exerciseDone' | 'stepUp' | 'stepDown' | 'undo' | 'add' | 'remove' | 'next'
  | 'restStart' | 'pip1' | 'pip2' | 'pip3' | 'chime' | 'levelUp' | 'fanfare' | 'triad' | 'weekGoal'
  | 'thud' | 'swell' | 'toggleOn' | 'toggleOff' | 'rankUp' | 'steam' | 'twinkle' | 'love' | 'phew' | 'boing'
  | 'bonk' | 'plop' | 'cheer' | 'go' | 'ease';


const HAPTIC: Partial<Record<Sfx, number | number[]>> = {
  log: 14,
  tick: 10,
  select: 6,
  stepUp: 5,
  stepDown: 5,
  exerciseDone: [18, 60, 24],
  undo: 8,
  add: 8,
  remove: 16,
  next: 10,
  chime: [30, 140, 30],
  levelUp: [12, 40, 20],
  fanfare: [45, 70, 45],
  rankUp: [70, 40, 30, 60, 90],
  triad: 28,
  weekGoal: [20, 50, 20, 50, 40],
  thud: 12,
  swell: 12,
  toggleOn: 6,
  toggleOff: 6,
};

let ctx: AudioContext | null = null;
const buffers = new Map<Sfx, AudioBuffer>();

type Wave = 'sine' | 'tri' | 'bell' | 'metal';
interface Voice {
  f: number;
  at: number;
  dur: number;
  gain: number;
  type?: Wave;
  sweepTo?: number;
  decay?: number; // exponential decay rate for bell/metal
}

const METAL = [1, 2.32, 3.87, 5.6, 7.9];

function render(c: AudioContext, voices: Voice[], length: number, noise?: { at: number; dur: number; gain: number }): AudioBuffer {
  const sr = c.sampleRate;
  const buf = c.createBuffer(1, Math.ceil(length * sr), sr);
  const out = buf.getChannelData(0);
  for (const v of voices) {
    const start = Math.floor(v.at * sr);
    const n = Math.floor(v.dur * sr);
    const phases = [0, 0, 0, 0, 0];
    for (let i = 0; i < n && start + i < out.length; i++) {
      const t = i / sr;
      const p = i / n;
      const f = v.sweepTo ? v.f * Math.pow(v.sweepTo / v.f, p) : v.f;
      const attack = Math.min(1, t / 0.003);
      let s = 0;
      let env: number;
      if (v.type === 'metal') {
        for (let k = 0; k < METAL.length; k++) {
          phases[k] += (2 * Math.PI * f * METAL[k]) / sr;
          s += Math.sin(phases[k]) * Math.exp(-t * (v.decay ?? 18) * (1 + k * 0.6)) / (1 + k * 0.7);
        }
        env = attack;
      } else if (v.type === 'bell') {
        phases[0] += (2 * Math.PI * f) / sr;
        s = Math.sin(phases[0]) + 0.4 * Math.sin(phases[0] * 2.01) + 0.15 * Math.sin(phases[0] * 3.02) + 0.06 * Math.sin(phases[0] * 4.1);
        env = attack * Math.exp(-t * (v.decay ?? 6));
      } else if (v.type === 'tri') {
        phases[0] += (2 * Math.PI * f) / sr;
        s = (2 / Math.PI) * Math.asin(Math.sin(phases[0]));
        env = attack * Math.exp(-t * (v.decay ?? 5)) * (1 - p);
      } else {
        phases[0] += (2 * Math.PI * f) / sr;
        s = Math.sin(phases[0]);
        env = attack * (1 - p) ** 2;
      }
      out[start + i] += s * env * v.gain;
    }
  }
  if (noise) {
    // short filtered noise burst: the "contact" of a plate
    const start = Math.floor(noise.at * sr);
    const n = Math.floor(noise.dur * sr);
    let lp = 0;
    let seed = 7;
    for (let i = 0; i < n && start + i < out.length; i++) {
      seed = (seed * 16807) % 2147483647;
      const w = (seed / 2147483647) * 2 - 1;
      lp += 0.35 * (w - lp);
      out[start + i] += lp * noise.gain * (1 - i / n) ** 3;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.15) / 1.15;
  return buf;
}

const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760, B6: 1975.53, C7: 2093 };

/** Exported for tests: renders every sound into `buffers`. */
export function buildPack(c: AudioContext): Map<Sfx, AudioBuffer> {
  build(c);
  return buffers;
}

function build(c: AudioContext) {
  const set = (k: Sfx, v: Voice[], len: number, noise?: { at: number; dur: number; gain: number }) => buffers.set(k, render(c, v, len, noise));

  set('select', [{ f: 1500, at: 0, dur: 0.022, gain: 0.16 }], 0.03);
  set('tick', [{ f: 1900, at: 0, dur: 0.03, gain: 0.3 }, { f: 950, at: 0, dur: 0.045, gain: 0.18 }], 0.05);
  set('stepUp', [{ f: 1320, at: 0, dur: 0.028, gain: 0.2 }], 0.035);
  set('stepDown', [{ f: 940, at: 0, dur: 0.028, gain: 0.2 }], 0.035);

  // plate clink: inharmonic metal partials + a soft low knock + a breath of noise
  set('log', [
    { f: 1480, at: 0, dur: 0.42, gain: 0.32, type: 'metal', decay: 14 },
    { f: 150, sweepTo: 90, at: 0, dur: 0.09, gain: 0.32 },
  ], 0.45, { at: 0, dur: 0.02, gain: 0.25 });

  set('exerciseDone', [
    { f: N.E6, at: 0, dur: 0.5, gain: 0.22, type: 'bell', decay: 7 },
    { f: N.B6, at: 0.11, dur: 0.7, gain: 0.22, type: 'bell', decay: 6 },
  ], 0.85);
  set('undo', [{ f: 880, at: 0, dur: 0.06, gain: 0.2 }, { f: 620, at: 0.06, dur: 0.08, gain: 0.2 }], 0.15);
  set('add', [{ f: 520, sweepTo: 1100, at: 0, dur: 0.07, gain: 0.26 }], 0.08);
  set('remove', [{ f: 210, sweepTo: 95, at: 0, dur: 0.14, gain: 0.42 }], 0.16, { at: 0, dur: 0.03, gain: 0.12 });
  set('next', [{ f: N.A5, at: 0, dur: 0.07, gain: 0.2, type: 'tri' }, { f: N.D6, at: 0.075, dur: 0.1, gain: 0.2, type: 'tri' }], 0.2);
  set('restStart', [{ f: 420, sweepTo: 260, at: 0, dur: 0.22, gain: 0.12 }], 0.24);

  set('pip1', [{ f: 880, at: 0, dur: 0.09, gain: 0.32 }], 0.1);
  set('pip2', [{ f: 990, at: 0, dur: 0.09, gain: 0.32 }], 0.1);
  set('pip3', [{ f: 1175, at: 0, dur: 0.09, gain: 0.35 }], 0.1);
  set('chime', [{ f: 1318.5, at: 0, dur: 1.1, gain: 0.34, type: 'bell' }, { f: 2637, at: 0, dur: 0.5, gain: 0.06, type: 'bell' }], 1.2);

  set('levelUp', [
    { f: 330, sweepTo: 1320, at: 0, dur: 0.22, gain: 0.18 },
    { f: N.E6, at: 0.2, dur: 0.6, gain: 0.24, type: 'bell', decay: 6 },
  ], 0.85);

  // a short upward rush, a low knock on the landing, then the bright arpeggio and shimmer
  set('fanfare', [
    { f: 240, sweepTo: 960, at: 0, dur: 0.16, gain: 0.07 },
    { f: 130, sweepTo: 62, at: 0.26, dur: 0.16, gain: 0.34 },
    { f: N.C5, at: 0, dur: 0.16, gain: 0.28, type: 'tri' },
    { f: N.E5, at: 0.08, dur: 0.16, gain: 0.28, type: 'tri' },
    { f: N.G5, at: 0.16, dur: 0.16, gain: 0.28, type: 'tri' },
    { f: N.C6, at: 0.26, dur: 0.75, gain: 0.32, type: 'bell', decay: 4 },
    { f: N.G5, at: 0.26, dur: 0.75, gain: 0.18, type: 'bell', decay: 4 },
    { f: N.E6, at: 0.34, dur: 0.5, gain: 0.12, type: 'bell', decay: 6 },
    { f: N.C7, at: 0.42, dur: 0.4, gain: 0.07, type: 'bell', decay: 8 },
  ], 1.15);

  set('triad', [
    { f: N.C5, at: 0, dur: 1.2, gain: 0.22, type: 'bell', decay: 3 },
    { f: N.E5, at: 0.1, dur: 1.2, gain: 0.22, type: 'bell', decay: 3 },
    { f: N.G5, at: 0.2, dur: 1.3, gain: 0.22, type: 'bell', decay: 3 },
    { f: N.C6, at: 0.3, dur: 1.4, gain: 0.2, type: 'bell', decay: 3 },
  ], 1.75);

  const run = [N.C6, N.D6, N.E6, N.G6, N.A6, N.C7];
  set('weekGoal', [
    ...run.map((f, i) => ({ f, at: i * 0.055, dur: 0.25, gain: 0.14, type: 'bell' as Wave, decay: 10 })),
    { f: N.C5, at: 0.36, dur: 1.3, gain: 0.2, type: 'bell', decay: 3 },
    { f: N.E5, at: 0.36, dur: 1.3, gain: 0.18, type: 'bell', decay: 3 },
    { f: N.G5, at: 0.36, dur: 1.3, gain: 0.18, type: 'bell', decay: 3 },
    { f: N.C6, at: 0.36, dur: 1.3, gain: 0.16, type: 'bell', decay: 3 },
  ], 1.75);

  // rank up: a thunder crack (noise + falling rumble), then a wide bell chord that rings out
  set('rankUp', [
    { f: 95, sweepTo: 38, at: 0, dur: 0.6, gain: 0.5 },
    { f: 1800, sweepTo: 300, at: 0, dur: 0.12, gain: 0.08, type: 'metal', decay: 30 },
    { f: N.C5, at: 0.34, dur: 1.6, gain: 0.2, type: 'bell', decay: 2.6 },
    { f: N.G5, at: 0.34, dur: 1.6, gain: 0.18, type: 'bell', decay: 2.6 },
    { f: N.C6, at: 0.4, dur: 1.6, gain: 0.18, type: 'bell', decay: 2.6 },
    { f: N.E6, at: 0.46, dur: 1.4, gain: 0.14, type: 'bell', decay: 3 },
    { f: N.G6, at: 0.52, dur: 1.2, gain: 0.1, type: 'bell', decay: 4 },
    { f: N.C7, at: 0.58, dur: 1.0, gain: 0.06, type: 'bell', decay: 5 },
  ], 2.1, { at: 0, dur: 0.32, gain: 0.42 });

  set('thud', [{ f: 140, sweepTo: 70, at: 0, dur: 0.12, gain: 0.5 }], 0.13);
  set('swell', [{ f: 110, sweepTo: 220, at: 0, dur: 0.45, gain: 0.32 }, { f: 220, sweepTo: 440, at: 0.05, dur: 0.4, gain: 0.1 }, { f: N.G5, at: 0.38, dur: 0.5, gain: 0.1, type: 'bell', decay: 6 }], 0.9);
  // Spotr's feelings: a hiss of steam (noise with a low huff), and a little run of bells
  // angry: a short growl (a stutter of low notes, like a rolled 'grr') under a hiss of steam
  set('steam', [...Array.from({ length: 7 }, (_, i) => ({ f: 118 - i * 4, sweepTo: 96 - i * 4, at: i * 0.055, dur: 0.05, gain: 0.3, type: 'tri' as const, decay: 9 })), { f: 150, sweepTo: 70, at: 0.4, dur: 0.22, gain: 0.14 }], 0.85, { at: 0.12, dur: 0.7, gain: 0.3 });
  // happy: a quick, warm rising "ta-da" (C major, soft triangle) with a little bell sparkle on top
  // happy: a music-box run up a G major chord, soft bells with a little sparkle on top
  set('twinkle', [
    { f: N.G5, at: 0, dur: 0.5, gain: 0.12, type: 'bell', decay: 7 },
    { f: N.B5, at: 0.06, dur: 0.5, gain: 0.11, type: 'bell', decay: 7 },
    { f: N.D6, at: 0.12, dur: 0.55, gain: 0.11, type: 'bell', decay: 6 },
    { f: N.G6, at: 0.18, dur: 0.8, gain: 0.1, type: 'bell', decay: 5 },
    { f: 3135.96, at: 0.18, dur: 0.5, gain: 0.025, type: 'sine' },
  ], 1.0);
  // relief after a long carry: a breath out, falling
  set('phew', [{ f: 520, sweepTo: 210, at: 0.02, dur: 0.42, gain: 0.08 }], 0.6, { at: 0, dur: 0.5, gain: 0.2 });
  // flung across the screen: a springy boing
  set('boing', [{ f: 190, sweepTo: 620, at: 0, dur: 0.11, gain: 0.2 }, { f: 620, sweepTo: 240, at: 0.11, dur: 0.3, gain: 0.15 }], 0.45);
  // thrown into the edge: a short woody knock (two hollow partials + contact noise), then a wobble
  // that slides down and back like a head spinning
  set('bonk', [
    { f: 310, sweepTo: 150, at: 0, dur: 0.09, gain: 0.42 },
    { f: 720, sweepTo: 420, at: 0, dur: 0.05, gain: 0.16, type: 'tri', decay: 30 },
    { f: 620, sweepTo: 520, at: 0.12, dur: 0.12, gain: 0.07 },
    { f: 520, sweepTo: 600, at: 0.24, dur: 0.12, gain: 0.06 },
    { f: 600, sweepTo: 480, at: 0.36, dur: 0.16, gain: 0.05 },
  ], 0.6, { at: 0, dur: 0.04, gain: 0.5 });
  // set down gently: a soft, round landing
  set('plop', [{ f: 460, sweepTo: 170, at: 0, dur: 0.09, gain: 0.26 }, { f: 230, sweepTo: 120, at: 0.07, dur: 0.08, gain: 0.12 }], 0.2, { at: 0.005, dur: 0.02, gain: 0.12 });
  // victory lap: a slide-whistle "wheee" up, a bright major chord, and a second little whoop
  set('cheer', [
    { f: 520, sweepTo: 1560, at: 0, dur: 0.32, gain: 0.12 },
    { f: N.C6, at: 0.3, dur: 0.7, gain: 0.1, type: 'bell', decay: 4.5 },
    { f: N.E6, at: 0.33, dur: 0.7, gain: 0.09, type: 'bell', decay: 4.5 },
    { f: N.G6, at: 0.36, dur: 0.8, gain: 0.09, type: 'bell', decay: 4 },
    { f: 880, sweepTo: 1760, at: 0.62, dur: 0.18, gain: 0.07 },
  ], 1.3);
  // cardio: the hard part starts (two quick rising pips), the easy part starts (one soft falling tone)
  set('go', [{ f: N.A5, at: 0, dur: 0.09, gain: 0.22, type: 'bell', decay: 12 }, { f: N.E6, at: 0.11, dur: 0.16, gain: 0.22, type: 'bell', decay: 9 }], 0.4);
  set('ease', [{ f: N.E5, sweepTo: N.C5, at: 0, dur: 0.32, gain: 0.16, type: 'tri', decay: 4 }], 0.4);
  // love (a long press): two soft "boops" sliding up
  set('love', [
    { f: N.G5, sweepTo: N.C6, at: 0, dur: 0.14, gain: 0.2 },
    { f: N.C6, sweepTo: N.E6, at: 0.17, dur: 0.2, gain: 0.2 },
  ], 0.45);
  set('toggleOn', [{ f: 900, at: 0, dur: 0.03, gain: 0.16 }, { f: 1350, at: 0.035, dur: 0.035, gain: 0.16 }], 0.08);
  set('toggleOff', [{ f: 1350, at: 0, dur: 0.03, gain: 0.14 }, { f: 900, at: 0.035, dur: 0.035, gain: 0.14 }], 0.08);
}

/** Call from the first user gesture. Safe to call repeatedly. */
export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      build(ctx);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/**
 * Only a few sounds are ever heard:
 *   tick    ± on reps / weight / sets, adding a set, and each rep the camera counts
 *   ding    rest is over
 *   record  a new personal record
 *   steam / plop / phew / bonk / love / cheer  Spotr angry / set down / relieved / thrown / held / victory lap
 *   go / ease / pips  cardio interval cues
 * Every other call site stays silent (kept so a sound can be brought back in one place).
 */
const AUDIBLE: Partial<Record<Sfx, Sfx>> = { tick: 'tick', stepUp: 'tick', stepDown: 'tick', add: 'tick', chime: 'chime', fanfare: 'fanfare', steam: 'steam', twinkle: 'twinkle', love: 'love', phew: 'phew', boing: 'boing', bonk: 'bonk', plop: 'plop', cheer: 'cheer', go: 'go', ease: 'ease', pip1: 'pip1', pip2: 'pip2', pip3: 'pip3' };

export function play(s: Sfx, opts: { force?: boolean } = {}) {
  const real = AUDIBLE[s];
  if (!real) return;
  const st = getState().settings;
  if (!(opts.force || st.sound) || !ctx || !buffers.has(real)) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = buffers.get(real)!;
    const g = ctx.createGain();
    g.gain.value = real === 'tick' ? 0.6 : ['steam', 'twinkle', 'love', 'phew', 'boing', 'bonk', 'plop', 'cheer'].includes(real) ? 0.7 : 0.9;
    src.connect(g).connect(ctx.destination);
    src.start();
  } catch {}
}

/** A light tap when a switch is flipped (Android; iPhones have no vibration API). */
export function tapHaptic() {
  if (!getState().settings.haptics) return;
  try {
    navigator.vibrate?.(8);
  } catch {}
}

export function haptic(s: Sfx) {
  const st = getState().settings;
  const p = HAPTIC[s];
  if (!st.haptics || p === undefined) return;
  try {
    navigator.vibrate?.(p);
  } catch {}
}
