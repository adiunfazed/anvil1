import type { Appearance } from './appearance';
// Core data shapes. Every weight in storage is KILOGRAMS. Units only change display/input.

export type Unit = 'kg' | 'lb';
export type Theme = 'dark' | 'light';
export type Goal = 'muscle' | 'strength' | 'leaner' | 'fitness';
export type Experience = 'new' | 'some' | 'experienced';

export type Section =
  | 'Chest' | 'Back' | 'Lats' | 'Shoulders' | 'Biceps' | 'Triceps' | 'Forearms' | 'Neck'
  | 'Legs' | 'Glutes' | 'Calves' | 'Core' | 'Cardio' | 'Full body';

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell';
export type Mode = 'reps' | 'time';
/** what the user can train with: a full gym, dumbbells at home, or bodyweight only */
export type Gear = 'gym' | 'home' | 'body';

export interface Exercise {
  id: string;
  name: string;
  section: Section;
  muscles: string[]; // ordered, first = primary
  equipment: Equipment;
  rest: number; // seconds
  mode: Mode;
  aliases: string[];
  cue?: string;
  how?: string;
  custom?: boolean;
}

export interface PlanSet {
  weight: number | null; // kg, null = not planned
  reps: number | null; // reps (mode reps) or seconds (mode time)
}

export interface TemplateItem {
  uid: string;
  exerciseId: string;
  rest: number;
  note: string;
  group: string | null; // superset group id; consecutive items with same group = superset
  sets: PlanSet[];
  /**
   * Set when the app swapped this exercise for one your equipment allows: the original, its
   * planned weights and rest, and the stand-in it chose. Switching back restores the original,
   * but only while the stand-in is still there (a change you made yourself is never undone).
   */
  orig?: { id: string; sub: string; w: (number | null)[]; rest: number };
}

export interface Template {
  id: string;
  name: string;
  items: TemplateItem[];
  updatedAt: number;
  deleted?: boolean;
}

export interface Schedule {
  kind: 'weekly' | 'cycle' | 'none';
  // weekly: index 0 = Monday ... 6 = Sunday, value = templateId or null (rest)
  week: (string | null)[];
  /** legacy "rotate in order" plans; always empty now (converted into the week on load) */
  cycle: string[];
  programName: string | null;
}

export interface LoggedSet {
  uid: string;
  planWeight: number | null;
  planReps: number | null;
  weight: number | null; // kg actually lifted (0 = bodyweight)
  reps: number | null; // reps or seconds actually done
  done: boolean;
  doneAt: number | null;
  warmup: boolean;
  /** a drop set: done straight after the set before it, lighter, with no rest in between */
  drop?: boolean;
  rpe: number | null;
  note: string;
}

export interface SessionItem {
  uid: string;
  exerciseId: string;
  name: string; // snapshot so history survives catalogue changes
  section: Section;
  mode: Mode;
  rest: number;
  group: string | null;
  note: string;
  sets: LoggedSet[];
}

export interface Workout {
  id: string;
  templateId: string | null;
  name: string;
  startedAt: number;
  endedAt: number | null;
  items: SessionItem[];
  updatedAt: number;
  deleted?: boolean;
}

export interface BodyEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number | null;
  chestCm: number | null;
  armsCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  thighsCm: number | null;
  updatedAt: number;
  deleted?: boolean;
}

export interface Profile {
  name: string;
  goal: Goal | null;
  experience: Experience | null;
  daysPerWeek: number | null;
  sex: 'male' | 'female' | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null; // latest known; the log in BodyEntry is the history
  onboarded: boolean;
  /** profile picture: a small square JPEG as a data URL (synced with the profile), or null */
  photo: string | null;
  updatedAt: number;
}

export interface Settings {
  theme: Theme;
  /** the Appearance Studio choice, synced so a new device starts with your look; null = never chosen */
  appearance: Appearance | null;
  unit: Unit;
  sound: boolean;
  restAlertsOnly: boolean;
  haptics: boolean;
  weeklyTarget: number;
  barKg: number;
  plates: number[]; // available plate sizes in the display unit
  setsPerMuscleTarget: number;
  defaultRest: number;
  schedule: Schedule;
  syncBody: boolean;
  /** hands-free: movements with the camera switched off (counted by hand) */
  camOff: string[];
  /** hands-free: count every movement by hand */
  camManual: boolean;
  /** equipment available: suggestions, plans and swaps follow it */
  gear: Gear;
  /** when each streak shield was bought with XP (timestamps); merged across devices, never dropped */
  shieldBuys: number[];
  /** per exercise: records count only sets done after this time (a PR reset); synced, never deletes history */
  prResets: Record<string, number>;
  updatedAt: number;
}
