/**
 * Warm-up and cool-down moves, and the routines built from them. Pure data and maths, unit-tested.
 *
 * Cool-down: static stretches held, never bounced. One hold length for every stretch, chosen from
 * HOLD_OPTIONS (30 s is the usual guidance for static stretching). Order flows standing → floor,
 * finishing lying down with Kegels (guided pelvic-floor squeezes).
 * Warm-up: light bodyweight moves that raise the heart rate and move the joints the session uses.
 */
import type { Section, Workout } from './types';

export interface Stretch {
  id: string;
  name: string;
  /** what you should feel working or stretching, in plain words */
  area: string;
  /** muscle groups it serves (to pick it after or before training them) */
  targets: Section[];
  /** done once per side */
  sides: boolean;
  /** default seconds (stretches use the chosen hold instead; see buildCooldown) */
  hold: number;
  cues: string[];
  /** guided squeeze/relax rhythm in seconds (Kegels): the hold alternates "Squeeze" and "Relax" */
  pulse?: number;
}

export const STRETCHES: Stretch[] = [
  // ---- standing ----
  { id: 'neck-side', name: 'Neck side stretch', area: 'Side of the neck', targets: ['Neck', 'Back'], sides: true, hold: 20, cues: ['Stand tall, shoulders down and relaxed.', 'Tilt one ear toward the shoulder.', 'Rest that hand on your head for a light pull only.'] },
  { id: 'cross-body-shoulder', name: 'Cross-body shoulder stretch', area: 'Back of the shoulder', targets: ['Shoulders', 'Back'], sides: true, hold: 30, cues: ['Bring one arm straight across your chest.', 'Hug it in above the elbow with the other arm.', 'Keep the shoulder down, away from the ear.'] },
  { id: 'overhead-triceps', name: 'Overhead triceps stretch', area: 'Triceps and side of the back', targets: ['Triceps', 'Lats'], sides: true, hold: 30, cues: ['Reach one arm up and bend the elbow behind your head.', 'Gently press the elbow back with the other hand.', 'Ribs down, don’t arch the lower back.'] },
  { id: 'doorway-chest', name: 'Doorway chest stretch', area: 'Chest and front of the shoulder', targets: ['Chest', 'Shoulders'], sides: true, hold: 30, cues: ['Forearm on a door frame or wall, elbow at shoulder height.', 'Step through and turn away until the chest opens.', 'Ease off if you feel it pinch in the front of the shoulder.'] },
  { id: 'wall-biceps', name: 'Biceps and forearm wall stretch', area: 'Biceps and inner forearm', targets: ['Biceps', 'Forearms'], sides: true, hold: 30, cues: ['Palm flat on a wall behind you, arm straight, fingers pointing back.', 'Slowly turn your body away from the wall.', 'Keep the shoulder relaxed.'] },
  { id: 'standing-quad', name: 'Standing quad stretch', area: 'Front of the thigh', targets: ['Legs'], sides: true, hold: 30, cues: ['Hold a wall for balance.', 'Pull one heel toward your glutes, knees side by side.', 'Tuck the hips under to feel the front of the thigh.'] },
  { id: 'wall-calf', name: 'Wall calf stretch', area: 'Calf', targets: ['Calves'], sides: true, hold: 30, cues: ['Hands on a wall, one foot stepped back.', 'Back heel down, back knee straight.', 'Lean in until the calf stretches.'] },
  // ---- floor ----
  { id: 'hip-flexor', name: 'Half-kneeling hip flexor stretch', area: 'Front of the hip', targets: ['Legs', 'Glutes', 'Core'], sides: true, hold: 30, cues: ['Kneel on one knee, the other foot flat in front.', 'Squeeze the back glute and shift forward a little.', 'Stay tall; don’t arch the lower back.'] },
  { id: 'seated-hamstring', name: 'Seated hamstring stretch', area: 'Back of the thigh', targets: ['Legs', 'Glutes'], sides: true, hold: 30, cues: ['Sit with one leg straight, the other foot against that inner thigh.', 'Hinge forward from the hips with a long back.', 'Reach toward the shin or foot. No bouncing.'] },
  { id: 'figure-four', name: 'Figure-four glute stretch', area: 'Glutes and outer hip', targets: ['Glutes', 'Legs'], sides: true, hold: 30, cues: ['Lie on your back and cross one ankle over the other knee.', 'Pull the bottom thigh toward your chest.', 'Head and shoulders stay relaxed on the floor.'] },
  { id: 'childs-pose', name: 'Child’s pose with a long reach', area: 'Lats and upper back', targets: ['Lats', 'Back', 'Shoulders'], sides: false, hold: 30, cues: ['Kneel and sit back toward your heels.', 'Walk the hands forward and let the chest sink.', 'Reach long through the arms and breathe slowly.'] },
  { id: 'cobra', name: 'Cobra stretch', area: 'Abs and front of the body', targets: ['Core'], sides: false, hold: 30, cues: ['Lie face down, hands under the shoulders.', 'Press up gently; hips stay on the floor.', 'Only go as high as the lower back is comfortable.'] },
  { id: 'knees-to-chest', name: 'Knees to chest', area: 'Lower back', targets: ['Back', 'Glutes'], sides: false, hold: 30, cues: ['Lie on your back and hug both knees in.', 'Let the lower back sink into the floor.', 'Breathe slowly and let everything relax.'] },
  // ---- pelvic floor, lying down to finish ----
  { id: 'kegels', name: 'Kegels', area: 'Pelvic floor', targets: [], sides: false, hold: 100, pulse: 5, cues: ['Lie on your back, knees bent, everything else relaxed.', 'Squeeze and lift the muscles you’d use to stop peeing and hold in wind.', 'Squeeze 5 s, relax 5 s. Keep breathing; don’t tense your glutes, thighs or stomach.'] },
];

export const STRETCH_BY_ID = new Map(STRETCHES.map((s) => [s.id, s]));

/** Seconds of "get ready" before each new move, and to switch sides. */
export const READY_S = 6;
export const SWITCH_S = 4;
/** How long each stretch is held: the only three choices. */
export const HOLD_OPTIONS = [30, 60, 180] as const;
export type HoldOption = (typeof HOLD_OPTIONS)[number];
export const DEFAULT_HOLD: HoldOption = 30;

export type CooldownMode = 'quick' | 'full';

export interface StretchStep {
  stretch: Stretch;
  side: 'left' | 'right' | null;
  hold: number; // seconds
  worked: boolean;
}

/** Muscle groups a session works: exercises with a ticked working set, or (before any set) the plan. */
export function workedSections(w: Workout | null | undefined, planned = false): Section[] {
  if (!w) return [];
  const s = new Set<Section>();
  for (const i of w.items) if (planned || i.sets.some((x) => x.done && !x.warmup)) s.add(i.section);
  if (s.has('Full body')) for (const x of ['Chest', 'Back', 'Lats', 'Shoulders', 'Legs', 'Glutes'] as Section[]) s.add(x);
  return [...s];
}

const QUICK_ALWAYS = ['hip-flexor', 'seated-hamstring']; // tight hips and hamstrings: almost everyone
const QUICK_DEFAULT = ['doorway-chest', 'cross-body-shoulder', 'standing-quad', 'hip-flexor', 'seated-hamstring', 'childs-pose'];
const QUICK_SIZE = 5; // stretches, plus Kegels
const FINISH = ['kegels']; // every cool-down ends with these

/** The moves in a routine, in flow order (standing → floor → Kegels). */
export function pickStretches(mode: CooldownMode, worked: Section[]): Stretch[] {
  if (mode === 'full') return STRETCHES;
  const w = new Set(worked);
  const pool = STRETCHES.filter((s) => !FINISH.includes(s.id));
  let ids: string[];
  if (!w.size) ids = QUICK_DEFAULT.slice(0, QUICK_SIZE);
  else {
    // most relevant first: stretches whose FIRST target was trained, then any target
    const primary = pool.filter((s) => w.has(s.targets[0])).map((s) => s.id);
    const secondary = pool.filter((s) => !w.has(s.targets[0]) && s.targets.some((t) => w.has(t))).map((s) => s.id);
    ids = [...new Set([...primary, ...QUICK_ALWAYS, ...secondary])].slice(0, QUICK_SIZE);
    for (const d of QUICK_DEFAULT) if (ids.length < QUICK_SIZE && !ids.includes(d)) ids.push(d);
  }
  const keep = new Set([...ids, ...FINISH]);
  return STRETCHES.filter((s) => keep.has(s.id));
}

function steps(moves: Stretch[], holdOf: (m: Stretch) => number, worked: Set<Section>): StretchStep[] {
  const out: StretchStep[] = [];
  for (const m of moves) {
    const h = holdOf(m);
    const isWorked = m.targets.some((t) => worked.has(t));
    if (m.sides) out.push({ stretch: m, side: 'left', hold: h, worked: isWorked }, { stretch: m, side: 'right', hold: h, worked: isWorked });
    else out.push({ stretch: m, side: null, hold: h, worked: isWorked });
  }
  return out;
}

/** Steps for a cool-down: every stretch held `hold` seconds (Kegels keep their own guided length). */
export function buildCooldown(mode: CooldownMode, worked: Section[], hold: number = DEFAULT_HOLD): StretchStep[] {
  return steps(pickStretches(mode, worked), (m) => (m.pulse ? m.hold : hold), new Set(worked));
}

/** Total seconds including the get-ready and switch-sides gaps. */
export function cooldownSeconds(st: StretchStep[]): number {
  let t = 0;
  st.forEach((s, i) => {
    t += i > 0 && st[i - 1].stretch.id === s.stretch.id ? SWITCH_S : READY_S;
    t += s.hold;
  });
  return t;
}

export const holdSeconds = (st: StretchStep[]) => st.reduce((a, s) => a + s.hold, 0);

/** A warm-up or cool-down counts once most of it was actually done (and at least a minute). */
export const COUNTS_FRACTION = 0.6;
export const counts = (heldS: number, plannedS: number) => heldS >= Math.max(60, plannedS * COUNTS_FRACTION);
export const STRETCH_XP = 3; // per day with a finished cool-down

// ---------- warm-up ----------

export const WARMUPS: Stretch[] = [
  { id: 'jumping-jacks', name: 'Jumping jacks', area: 'Whole body, heart rate up', targets: [], sides: false, hold: 40, cues: ['Jump the feet wide as the arms go overhead.', 'Jump back together, arms down.', 'Light and springy on the balls of the feet.'] },
  { id: 'arm-circles', name: 'Arm circles', area: 'Shoulders', targets: ['Shoulders', 'Chest', 'Back', 'Lats', 'Triceps', 'Biceps'], sides: false, hold: 30, cues: ['Arms straight out to the sides.', 'Small circles growing bigger, 15 s forward.', 'Then 15 s backward. Shoulders down.'] },
  { id: 'arm-swings', name: 'Open and close arm swings', area: 'Chest and upper back', targets: ['Chest', 'Back', 'Shoulders'], sides: false, hold: 30, cues: ['Swing the arms wide open at chest height.', 'Then hug them across the chest, alternating which arm is on top.', 'Smooth and easy, no jerking.'] },
  { id: 'easy-push-ups', name: 'Easy push-ups', area: 'Chest, shoulders and triceps', targets: ['Chest', 'Triceps', 'Shoulders'], sides: false, hold: 30, cues: ['Slow, easy reps, on the knees if you like.', 'Body in one line, chest toward the floor.', 'Stop well short of tired: this is a warm-up.'] },
  { id: 'inchworms', name: 'Inchworms', area: 'Hamstrings, shoulders and core', targets: ['Back', 'Lats', 'Core'], sides: false, hold: 40, cues: ['From standing, fold and put the hands on the floor.', 'Walk the hands out to a push-up position.', 'Walk them back and stand up. Bend the knees as needed.'] },
  { id: 'bodyweight-squats', name: 'Bodyweight squats', area: 'Legs and hips', targets: ['Legs', 'Glutes', 'Calves'], sides: false, hold: 40, cues: ['Feet shoulder-width, toes slightly out.', 'Sit down between the hips, chest up, heels down.', 'Easy pace, a little deeper each rep.'] },
  { id: 'leg-swings', name: 'Leg swings', area: 'Hips and hamstrings', targets: ['Legs', 'Glutes'], sides: true, hold: 20, cues: ['Hold a wall, stand tall on one leg.', 'Swing the other leg forward and back, relaxed.', 'Let the swing grow higher gradually.'] },
  { id: 'glute-bridges', name: 'Glute bridges', area: 'Glutes', targets: ['Glutes', 'Legs', 'Back'], sides: false, hold: 30, cues: ['Lie on your back, knees bent, feet flat.', 'Squeeze the glutes and lift the hips into a straight line.', 'Pause at the top, lower slowly.'] },
  { id: 'hip-hinges', name: 'Hip hinges', area: 'Hamstrings and lower back', targets: ['Back', 'Legs', 'Glutes'], sides: false, hold: 30, cues: ['Hands on the chest, knees soft.', 'Push the hips back, flat back, chest toward the floor.', 'Squeeze the glutes to stand tall.'] },
];

export const WARMUP_BY_ID = new Map(WARMUPS.map((s) => [s.id, s]));

const UPPER: Section[] = ['Chest', 'Back', 'Lats', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Neck'];
const LOWER: Section[] = ['Legs', 'Glutes', 'Calves'];

/**
 * A ~4-minute warm-up for the session's muscles. Always starts with jumping jacks to raise the
 * heart rate; upper-body days add shoulder work and easy push-ups, lower-body days squats, leg
 * swings, bridges and hinges; mixed, full-body or empty sessions get some of both.
 */
export function warmupFor(sections: Section[]): Stretch[] {
  const s = new Set(sections);
  const up = UPPER.some((x) => s.has(x));
  const low = LOWER.some((x) => s.has(x));
  const ids =
    up && !low && !s.has('Full body')
      ? ['jumping-jacks', 'arm-circles', 'arm-swings', 'easy-push-ups', 'inchworms']
      : low && !up && !s.has('Full body')
        ? ['jumping-jacks', 'bodyweight-squats', 'leg-swings', 'glute-bridges', 'hip-hinges']
        : ['jumping-jacks', 'arm-circles', 'bodyweight-squats', 'leg-swings', 'inchworms'];
  return ids.map((id) => WARMUP_BY_ID.get(id)!);
}

export function buildWarmup(sections: Section[]): StretchStep[] {
  return steps(warmupFor(sections), (m) => m.hold, new Set());
}
