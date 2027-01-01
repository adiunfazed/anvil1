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
  { id: 'knees-to-chest', name: 'Knees to chest', area: 'Lower back', targets: ['Back', 'Glutes'], sides: false, hold: 30, cues: ['Lie on your back and hug both knees in.', 'Let the lower back sink into the floor.', 'Breathe slowly and let everything relax.'] },
  // ---- pelvic floor, still lying down ----
  { id: 'kegels', name: 'Kegels', area: 'Pelvic floor', targets: [], sides: false, hold: 100, pulse: 5, cues: ['Lie on your back, knees bent, everything else relaxed.', 'Squeeze and lift the muscles you’d use to stop peeing and hold in wind.', 'Squeeze for the count shown, then relax just as long. Keep breathing; don’t tense your glutes, thighs or stomach.'] },
  // ---- every cool-down ends with these two: roll over, press up, then sink back ----
  { id: 'cobra', name: 'Cobra stretch', area: 'Abs and front of the body', targets: ['Core'], sides: false, hold: 30, cues: ['Lie face down, hands under the shoulders.', 'Press up gently; hips stay on the floor.', 'Only go as high as the lower back is comfortable.'] },
  { id: 'childs-pose', name: 'Child’s pose with a long reach', area: 'Lats and upper back', targets: ['Lats', 'Back', 'Shoulders'], sides: false, hold: 30, cues: ['Kneel and sit back toward your heels.', 'Walk the hands forward and let the chest sink.', 'Reach long through the arms and breathe slowly.'] },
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
  /** the session exercise this move is chosen for, if any ("Bench Press") */
  for?: string;
  /** squeeze/relax seconds for a guided move (Kegels), when not the stretch's default */
  pulse?: number;
}

// ---------- what the session trains: movement patterns, read from the exercises themselves ----------

/** Movement patterns. A bench day and an overhead-press day both say "Shoulders", but warm up differently. */
export type Pattern = 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'squat' | 'hinge' | 'bis' | 'tris' | 'calves' | 'core' | 'neck';

// first match wins, so the more specific patterns come first ("leg curl" is a hinge, not arms)
const MATCH: [Pattern, RegExp][] = [
  ['calves', /calf|calves|tibialis|shin/],
  ['neck', /neck/],
  ['hinge', /deadlift|\brdl\b|romanian|good ?morning|hip thrust|glute|leg curl|hamstring|nordic|swing|back extension|hyperextension|pull[- ]?through/],
  ['squat', /squat|leg press|lunge|split|step[- ]?up|leg extension|hack|sissy|pistol|wall sit/],
  ['tris', /tricep|pushdown|push[- ]down|skull|kickback|french press|extension|bench dip|jm press/],
  ['bis', /curl|wrist|forearm|\bhang\b|grip|farmer/],
  ['hpull', /row|face pull|reverse fly|rear delt|shrug|t-bar|inverted/],
  ['vpull', /pull[- ]?up|chin[- ]?up|pulldown|pull[- ]?down|pullover|\blat\b/],
  ['vpush', /overhead|shoulder press|military|arnold|lateral raise|front raise|landmine press|pike|handstand|y[- ]raise|external rotation/],
  ['hpush', /bench|push[- ]?up|chest press|\bfly|flye|\bdips?\b|pec |crossover|floor press|svend/],
  ['core', /plank|crunch|sit[- ]?up|\babs?\b|leg raise|knee raise|russian|pallof|wood ?chop|dead ?bug|hollow|rollout|side bend|twist/],
];
const BY_SECTION: Record<Section, Pattern[]> = {
  Chest: ['hpush'],
  Back: ['hpull'],
  Lats: ['vpull'],
  Shoulders: ['vpush'],
  Biceps: ['bis'],
  Triceps: ['tris'],
  Forearms: ['bis'],
  Neck: ['neck'],
  Legs: ['squat', 'hinge'],
  Glutes: ['hinge'],
  Calves: ['calves'],
  Core: ['core'],
  Cardio: [],
  'Full body': ['squat', 'hinge', 'hpush', 'hpull'],
};

export function patternsOf(name: string, section: Section): Pattern[] {
  const n = name.toLowerCase();
  for (const [p, re] of MATCH) if (re.test(n)) return [p];
  return BY_SECTION[section] ?? [];
}

export interface Focus {
  sections: Section[];
  /** how much of the session each pattern is (the first exercises, the main lifts, count most) */
  score: Partial<Record<Pattern, number>>;
  /** the exercises of each pattern, in order, to say what a move is for */
  lead: Partial<Record<Pattern, { name: string; section: Section }[]>>;
  /** "push day", "leg day"… or null when it's a mix */
  day: string | null;
  /** exercise names, in order */
  names: string[];
}

export function focusFrom(items: { name: string; section: Section }[]): Focus {
  const score: Focus['score'] = {};
  const lead: Focus['lead'] = {};
  const sections = new Set<Section>();
  items.forEach((it, i) => {
    sections.add(it.section);
    const ps = patternsOf(it.name, it.section);
    const w = (i === 0 ? 2 : i === 1 ? 1.5 : 1) / Math.max(1, ps.length);
    for (const p of ps) {
      score[p] = (score[p] ?? 0) + w;
      if (it.name) (lead[p] ??= []).push({ name: it.name, section: it.section });
    }
  });
  if (sections.has('Full body')) for (const x of ['Chest', 'Back', 'Lats', 'Shoulders', 'Legs', 'Glutes'] as Section[]) sections.add(x);
  return { sections: [...sections], score, lead, day: dayOf(score), names: items.map((i) => i.name).filter(Boolean) };
}

const sum = (sc: Focus['score'], ps: Pattern[]) => ps.reduce((a, p) => a + (sc[p] ?? 0), 0);

function dayOf(sc: Focus['score']): string | null {
  const total = sum(sc, ['hpush', 'vpush', 'hpull', 'vpull', 'squat', 'hinge', 'bis', 'tris', 'calves', 'core', 'neck']);
  if (!total) return null;
  const share = (ps: Pattern[]) => sum(sc, ps) / total;
  const legs = share(['squat', 'hinge', 'calves']);
  const push = share(['hpush', 'vpush']);
  const pull = share(['hpull', 'vpull']);
  const arms = share(['bis', 'tris']);
  const upper = push + pull + arms;
  if (legs >= 0.6) return 'leg day';
  if (share(['vpush']) >= 0.6) return 'shoulder day';
  if (push >= 0.6) return 'push day';
  if (pull >= 0.6) return 'pull day';
  if (arms >= 0.6) return 'arm day';
  if (legs >= 0.25 && upper >= 0.25) return 'full-body day';
  if (upper >= 0.7) return 'upper-body day';
  return null;
}

/** Sections or a session's focus: everything below takes either. */
export type Basis = Section[] | Focus;
const asFocus = (b: Basis): Focus => (Array.isArray(b) ? focusFrom(b.map((section) => ({ name: '', section }))) : b);

/** What a session trains: exercises with a ticked working set, or (before any set) the plan. */
export function sessionFocus(w: Workout | null | undefined, planned = false): Focus {
  const items = (w?.items ?? []).filter((i) => planned || i.sets.some((x) => x.done && !x.warmup));
  return focusFrom(items);
}

/** Muscle groups a session works: exercises with a ticked working set, or (before any set) the plan. */
export function workedSections(w: Workout | null | undefined, planned = false): Section[] {
  return sessionFocus(w, planned).sections;
}

/**
 * Pick `n` moves for the session: each move scores by how much of the session it serves, and once
 * a pattern is covered its weight halves, so a bench + squat day gets some of both, not four chest moves.
 */
function choose(pool: Stretch[], need: Record<string, Partial<Record<Pattern, number>>>, f: Focus, n: number, base: Record<string, number> = {}): { m: Stretch; p: Pattern | null }[] {
  const sc: Partial<Record<Pattern, number>> = { ...f.score };
  const total = sum(sc, Object.keys(sc) as Pattern[]) || 1;
  const left = pool.filter((m) => need[m.id]);
  const out: { m: Stretch; p: Pattern | null }[] = [];
  while (out.length < n && left.length) {
    let best = -1;
    let bestV = 0;
    left.forEach((m, k) => {
      let v = base[m.id] ?? 0;
      for (const [p, wt] of Object.entries(need[m.id]) as [Pattern, number][]) v += (wt * (sc[p] ?? 0)) / total;
      if (v > bestV + 1e-9) (best = k), (bestV = v);
    });
    if (best < 0) break;
    const m = left.splice(best, 1)[0];
    // the pattern this move serves most, for "for your Bench Press"; then cover it less from now on
    let top: Pattern | null = null;
    let topV = 0;
    for (const [p, wt] of Object.entries(need[m.id]) as [Pattern, number][]) {
      const v = wt * (sc[p] ?? 0);
      if (v > topV) (top = p), (topV = v);
      if (wt >= 2) sc[p] = (sc[p] ?? 0) * 0.5;
    }
    out.push({ m, p: top });
  }
  return out;
}

// ---------- cool-down ----------

/** What each stretch serves, by pattern. */
const STRETCH_NEED: Record<string, Partial<Record<Pattern, number>>> = {
  'neck-side': { neck: 3, hpull: 0.7, vpush: 0.5 },
  'cross-body-shoulder': { vpush: 2, hpull: 2, hpush: 1 },
  'overhead-triceps': { tris: 2.5, vpull: 2, hpush: 1, vpush: 0.5 },
  'doorway-chest': { hpush: 3, vpush: 1 },
  'wall-biceps': { bis: 2.5, hpull: 1, vpull: 1 },
  'standing-quad': { squat: 3 },
  'wall-calf': { calves: 3, squat: 0.7 },
  'hip-flexor': { squat: 2, hinge: 1, core: 1 },
  'seated-hamstring': { hinge: 3, squat: 1 },
  'figure-four': { hinge: 2, squat: 1.5 },
  'knees-to-chest': { hinge: 2, hpull: 1, core: 1 },
};
// hips and hamstrings are tight on almost everyone who sits all day: a small head start
const STRETCH_BASE: Record<string, number> = { 'hip-flexor': 0.12, 'seated-hamstring': 0.12 };
const QUICK_DEFAULT = ['doorway-chest', 'cross-body-shoulder', 'hip-flexor', 'seated-hamstring'];
const QUICK_SIZE = 4; // chosen for the session, then the finish below
/** Every cool-down ends with these, in this order: Kegels lying down, then cobra and child's pose. */
export const FINISH = ['kegels', 'cobra', 'childs-pose'];

/** The moves in a routine, in flow order (standing → floor → Kegels → cobra → child's pose). */
export function pickStretches(mode: CooldownMode, basis: Basis): Stretch[] {
  return picked(mode, asFocus(basis)).map((x) => x.m);
}

function picked(mode: CooldownMode, f: Focus): { m: Stretch; p: Pattern | null }[] {
  const chosen = new Map<string, Pattern | null>();
  if (mode === 'full') {
    for (const m of STRETCHES) {
      const need = STRETCH_NEED[m.id] ?? {};
      let top: Pattern | null = null;
      let v = 0;
      for (const [p, wt] of Object.entries(need) as [Pattern, number][]) if (wt * (f.score[p] ?? 0) > v) (top = p), (v = wt * (f.score[p] ?? 0));
      chosen.set(m.id, top);
    }
  } else {
    const pool = STRETCHES.filter((m) => !FINISH.includes(m.id));
    const got = Object.keys(f.score).length ? choose(pool, STRETCH_NEED, f, QUICK_SIZE, STRETCH_BASE) : [];
    for (const g of got) chosen.set(g.m.id, g.p);
    for (const d of QUICK_DEFAULT) if (chosen.size < QUICK_SIZE && !chosen.has(d)) chosen.set(d, null);
    for (const id of FINISH) chosen.set(id, null);
  }
  return STRETCHES.filter((m) => chosen.has(m.id)).map((m) => ({ m, p: chosen.get(m.id) ?? null }));
}

function steps(moves: { m: Stretch; p: Pattern | null }[], holdOf: (m: Stretch) => number, f: Focus, pulse?: number): StretchStep[] {
  const out: StretchStep[] = [];
  for (const { m, p } of moves) {
    const h = holdOf(m);
    const isWorked = !!p;
    const extra: Partial<StretchStep> = {};
    // name the exercise it's for: one of that pattern that trains a muscle this move targets, else the first
    const ls = p ? f.lead[p] : undefined;
    if (ls?.length) extra.for = (ls.find((x) => m.targets.includes(x.section)) ?? ls[0]).name;
    if (m.pulse && pulse && pulse !== m.pulse) extra.pulse = pulse;
    if (m.sides) out.push({ stretch: m, side: 'left', hold: h, worked: isWorked, ...extra }, { stretch: m, side: 'right', hold: h, worked: isWorked, ...extra });
    else out.push({ stretch: m, side: null, hold: h, worked: isWorked, ...extra });
  }
  return out;
}

// ---------- Kegels: squeeze length ----------

/** Kegels: 10 squeezes, each followed by a relax of the same length. */
export const KEGEL_REPS = 10;
/** Seconds per squeeze: 3 s to start, 5 s standard, 10 s once that's easy. The only three choices. */
export const SQUEEZE_OPTIONS = [3, 5, 10] as const;
export type SqueezeOption = (typeof SQUEEZE_OPTIONS)[number];
export const DEFAULT_SQUEEZE: SqueezeOption = 5;
export const kegelSeconds = (squeeze: number) => KEGEL_REPS * squeeze * 2;

/** Steps for a cool-down: every stretch held `hold` seconds; Kegels run 10 × (squeeze + relax). */
export function buildCooldown(mode: CooldownMode, basis: Basis, hold: number = DEFAULT_HOLD, squeeze: number = DEFAULT_SQUEEZE): StretchStep[] {
  const f = asFocus(basis);
  return steps(picked(mode, f), (m) => (m.pulse ? kegelSeconds(squeeze) : hold), f, squeeze);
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
  // ---- heart rate up ----
  { id: 'jumping-jacks', name: 'Jumping jacks', area: 'Whole body, heart rate up', targets: [], sides: false, hold: 40, cues: ['Jump the feet wide as the arms go overhead.', 'Jump back together, arms down.', 'Light and springy on the balls of the feet.'] },
  { id: 'high-knees', name: 'High knees', area: 'Hips and legs, heart rate up', targets: [], sides: false, hold: 40, cues: ['Jog on the spot, driving the knees up to hip height.', 'Pump the arms, stay light on the balls of the feet.', 'Start easy and build the pace.'] },
  // ---- standing: joints and patterns ----
  { id: 'arm-circles', name: 'Arm circles', area: 'Shoulders', targets: ['Shoulders', 'Chest', 'Back', 'Lats', 'Triceps', 'Biceps'], sides: false, hold: 30, cues: ['Arms straight out to the sides.', 'Small circles growing bigger, 15 s forward.', 'Then 15 s backward. Shoulders down.'] },
  { id: 'arm-swings', name: 'Open and close arm swings', area: 'Chest and upper back', targets: ['Chest', 'Back', 'Shoulders'], sides: false, hold: 30, cues: ['Swing the arms wide open at chest height.', 'Then hug them across the chest, alternating which arm is on top.', 'Smooth and easy, no jerking.'] },
  { id: 'wrist-circles', name: 'Wrist and elbow circles', area: 'Wrists, forearms and elbows', targets: ['Forearms', 'Biceps', 'Triceps'], sides: false, hold: 30, cues: ['Arms out in front, hands in loose fists.', 'Circle the wrists 15 s each way.', 'Then bend and straighten the elbows smoothly.'] },
  { id: 'wall-slides', name: 'Wall slides', area: 'Shoulders and upper back', targets: ['Shoulders', 'Back', 'Lats'], sides: false, hold: 30, cues: ['Back against a wall, arms in a goalpost shape.', 'Slide the arms up the wall, keeping them in contact.', 'Lower slowly, squeezing the shoulder blades down.'] },
  { id: 'bodyweight-squats', name: 'Bodyweight squats', area: 'Legs and hips', targets: ['Legs', 'Glutes', 'Calves'], sides: false, hold: 40, cues: ['Feet shoulder-width, toes slightly out.', 'Sit down between the hips, chest up, heels down.', 'Easy pace, a little deeper each rep.'] },
  { id: 'reverse-lunges', name: 'Reverse lunges', area: 'Quads, glutes and hips', targets: ['Legs', 'Glutes'], sides: false, hold: 40, cues: ['Step one foot back and lower the back knee toward the floor.', 'Front knee over the foot, chest tall.', 'Push through the front heel to stand. Alternate legs.'] },
  { id: 'side-lunges', name: 'Side lunges', area: 'Inner thighs and hips', targets: ['Legs', 'Glutes'], sides: false, hold: 30, cues: ['Step wide and sit into one hip, the other leg straight.', 'Heels down, chest up.', 'Push back to the middle and go to the other side.'] },
  { id: 'leg-swings', name: 'Leg swings', area: 'Hips and hamstrings', targets: ['Legs', 'Glutes'], sides: true, hold: 20, cues: ['Hold a wall, stand tall on one leg.', 'Swing the other leg forward and back, relaxed.', 'Let the swing grow higher gradually.'] },
  { id: 'hip-hinges', name: 'Hip hinges', area: 'Hamstrings and lower back', targets: ['Back', 'Legs', 'Glutes'], sides: false, hold: 30, cues: ['Hands on the chest, knees soft.', 'Push the hips back, flat back, chest toward the floor.', 'Squeeze the glutes to stand tall.'] },
  { id: 'calf-raises', name: 'Calf raises', area: 'Calves and ankles', targets: ['Calves', 'Legs'], sides: false, hold: 30, cues: ['Stand tall, a hand on a wall for balance.', 'Rise high onto the balls of the feet.', 'Lower slowly all the way down.'] },
  // ---- floor ----
  { id: 'inchworms', name: 'Inchworms', area: 'Hamstrings, shoulders and core', targets: ['Back', 'Lats', 'Core'], sides: false, hold: 40, cues: ['From standing, fold and put the hands on the floor.', 'Walk the hands out to a push-up position.', 'Walk them back and stand up. Bend the knees as needed.'] },
  { id: 'easy-push-ups', name: 'Easy push-ups', area: 'Chest, shoulders and triceps', targets: ['Chest', 'Triceps', 'Shoulders'], sides: false, hold: 30, cues: ['Slow, easy reps, on the knees if you like.', 'Body in one line, chest toward the floor.', 'Stop well short of tired: this is a warm-up.'] },
  { id: 'cat-cow', name: 'Cat-cow', area: 'Spine and lower back', targets: ['Back', 'Lats', 'Core'], sides: false, hold: 30, cues: ['On hands and knees, hands under the shoulders.', 'Round the back up toward the ceiling, chin in.', 'Then let the belly drop and lift the chest. Slow and smooth.'] },
  { id: 'thoracic-rotations', name: 'Kneeling T-spine rotations', area: 'Upper back and shoulders', targets: ['Back', 'Lats', 'Shoulders'], sides: true, hold: 20, cues: ['On hands and knees, one hand behind your head.', 'Rotate that elbow up toward the ceiling, eyes follow it.', 'Then down toward the other wrist. Hips stay still.'] },
  { id: 'glute-bridges', name: 'Glute bridges', area: 'Glutes', targets: ['Glutes', 'Legs', 'Back'], sides: false, hold: 30, cues: ['Lie on your back, knees bent, feet flat.', 'Squeeze the glutes and lift the hips into a straight line.', 'Pause at the top, lower slowly.'] },
  { id: 'dead-bugs', name: 'Dead bugs', area: 'Deep core', targets: ['Core'], sides: false, hold: 30, cues: ['Lie on your back, arms up, knees bent over the hips.', 'Lower one arm and the opposite leg toward the floor.', 'Lower back stays flat. Switch sides slowly.'] },
];

export const WARMUP_BY_ID = new Map(WARMUPS.map((s) => [s.id, s]));

/** What each warm-up move prepares, by pattern. */
const WARMUP_NEED: Record<string, Partial<Record<Pattern, number>>> = {
  'arm-circles': { vpush: 2, hpush: 1, bis: 1, tris: 1, vpull: 1 },
  'arm-swings': { hpush: 2.5, hpull: 1, bis: 0.5, tris: 0.5 },
  'wrist-circles': { bis: 2.5, tris: 1.5, hpush: 0.5, vpush: 0.3 },
  'wall-slides': { vpush: 3, vpull: 2, hpush: 0.5 },
  'bodyweight-squats': { squat: 3, hinge: 0.5 },
  'reverse-lunges': { squat: 2.5, hinge: 1 },
  'side-lunges': { squat: 2, hinge: 1 },
  'leg-swings': { hinge: 2, squat: 1.5 },
  'hip-hinges': { hinge: 3, hpull: 0.5 },
  'calf-raises': { calves: 3, squat: 0.5 },
  inchworms: { core: 1.5, hinge: 1, hpush: 1 },
  'easy-push-ups': { hpush: 3, tris: 1.5, vpush: 0.5 },
  'cat-cow': { hinge: 2, hpull: 2, vpull: 1, core: 1 },
  'thoracic-rotations': { vpull: 2.5, hpull: 2, vpush: 1.5 },
  'glute-bridges': { hinge: 3, squat: 0.5, core: 0.5 },
  'dead-bugs': { core: 3, hinge: 0.5 },
};
const WARMUP_DEFAULT = ['arm-circles', 'bodyweight-squats', 'leg-swings', 'inchworms'];
const WARMUP_SIZE = 4; // after the move that raises the heart rate

/**
 * A ~4-minute warm-up built from the session's own exercises: one move to raise the heart rate
 * (high knees on a leg day, jumping jacks otherwise), then four that prepare the joints and
 * movement patterns the main lifts use. An empty session gets a balanced default.
 */
export function warmupFor(basis: Basis): Stretch[] {
  return warmPicked(asFocus(basis)).map((x) => x.m);
}

function warmPicked(f: Focus): { m: Stretch; p: Pattern | null }[] {
  const legs = sum(f.score, ['squat', 'hinge', 'calves']);
  const upper = sum(f.score, ['hpush', 'vpush', 'hpull', 'vpull', 'bis', 'tris']);
  const raiser = legs > upper ? 'high-knees' : 'jumping-jacks';
  const pool = WARMUPS.filter((m) => WARMUP_NEED[m.id]);
  const got = Object.keys(f.score).length ? choose(pool, WARMUP_NEED, f, WARMUP_SIZE) : [];
  const chosen = new Map<string, Pattern | null>([[raiser, null]]);
  for (const g of got) chosen.set(g.m.id, g.p);
  for (const d of WARMUP_DEFAULT) if (chosen.size < WARMUP_SIZE + 1 && !chosen.has(d)) chosen.set(d, null);
  return WARMUPS.filter((m) => chosen.has(m.id)).map((m) => ({ m, p: chosen.get(m.id) ?? null }));
}

export function buildWarmup(basis: Basis): StretchStep[] {
  const f = asFocus(basis);
  return steps(warmPicked(f), (m) => m.hold, f);
}
