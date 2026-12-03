/**
 * Steps (Android app only). The phone's step-counter chip does the counting; this reads the
 * daily totals from the app's Android side, keeps a live count while the app is open, and hands
 * the goal and stride to the home-screen widgets. Nothing here runs on the website.
 */
import { registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { dayKey } from '../lib/streak';
import { DEFAULT_GOAL, strideM, type StepDay } from '../lib/stepsMath';
import { isNative } from './native';
import { getState, subscribe as subscribeStore } from './store';

type Perm = 'granted' | 'denied' | 'prompt';
interface Status {
  sensor: boolean;
  permission: Perm;
  on: boolean;
  days: StepDay[];
  since: number;
}
interface StepsPlugin {
  status(): Promise<Status>;
  enable(): Promise<Status>;
  disable(): Promise<Status>;
  setGoal(o: { goal: number; strideM: number }): Promise<void>;
  openSettings(): Promise<void>;
  watch(): Promise<void>;
  unwatch(): Promise<void>;
  addListener(e: 'change', f: (d: { date: string; steps: number }) => void): Promise<{ remove: () => void }>;
}
const Native = registerPlugin<StepsPlugin>('AnvilSteps');

export interface StepsState extends Status {
  /** the first status has arrived */
  ready: boolean;
  goal: number;
}

const GOAL_KEY = 'anvil:stepGoal';
function readGoal(): number {
  try {
    const n = Number(localStorage.getItem(GOAL_KEY));
    return Number.isFinite(n) && n >= 1000 && n <= 50000 ? Math.round(n) : DEFAULT_GOAL;
  } catch {
    return DEFAULT_GOAL;
  }
}

let state: StepsState = { ready: false, sensor: true, permission: 'prompt', on: false, days: [], since: 0, goal: readGoal() };
const ls = new Set<() => void>();
const set = (p: Partial<StepsState>) => {
  state = { ...state, ...p };
  ls.forEach((l) => l());
};

export const getSteps = () => state;
export function useSteps(): StepsState {
  return useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => state,
  );
}

/** Today's count, from the day list (the live count updates it). */
export const stepsToday = (s: StepsState, now = Date.now()) => s.days.find((d) => d.date === dayKey(now))?.steps ?? 0;

/** The day steps were switched on: days before it are unknown, not zero. */
export const sinceDate = (s: StepsState) => (s.since > 0 ? dayKey(s.since) : null);

function stride(): number {
  const p = getState().profile;
  return strideM(p.heightCm, p.sex);
}

async function pushGoal() {
  if (!isNative) return;
  try {
    await Native.setGoal({ goal: state.goal, strideM: stride() });
  } catch {}
}

function apply(s: Status) {
  set({ ...s, ready: true, days: Array.isArray(s.days) ? s.days : [] });
}

export async function refreshSteps() {
  if (!isNative) return;
  try {
    apply(await Native.status());
    if (state.on && state.permission === 'granted') void Native.watch();
  } catch {}
}

/** Switch steps on: asks for Physical activity the first time. Returns whether it's counting. */
export async function enableSteps(): Promise<boolean> {
  if (!isNative) return false;
  try {
    apply(await Native.enable());
    await pushGoal();
    if (state.on) void Native.watch();
  } catch {}
  return state.on && state.permission === 'granted';
}

export async function disableSteps() {
  if (!isNative) return;
  try {
    apply(await Native.disable());
  } catch {}
}

export const openStepSettings = () => (isNative ? Native.openSettings().catch(() => {}) : Promise.resolve());

export function setStepGoal(goal: number) {
  const g = Math.max(1000, Math.min(50000, Math.round(goal / 500) * 500));
  try {
    localStorage.setItem(GOAL_KEY, String(g));
  } catch {}
  set({ goal: g });
  void pushGoal();
}

if (isNative && typeof window !== 'undefined') {
  void Native.addListener('change', ({ date, steps }) => {
    const days = state.days.some((d) => d.date === date) ? state.days.map((d) => (d.date === date ? { date, steps } : d)) : [...state.days, { date, steps }];
    set({ days });
  }).catch(() => {});
  void refreshSteps().then(pushGoal);
  void import('@capacitor/app').then(({ App }) => {
    App.addListener('resume', () => void refreshSteps());
  });
  // your height changed: the widgets' distance follows
  let was = stride();
  subscribeStore(() => {
    const now = stride();
    if (now !== was) {
      was = now;
      void pushGoal();
    }
  });
}
