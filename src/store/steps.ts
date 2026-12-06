/**
 * Cross-platform native pedometer bridge.
 * Android uses TYPE_STEP_COUNTER; iOS uses Core Motion CMPedometer.
 * No Health Connect, Apple Health app dependency, or manual data sync.
 */
import { registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { dayKey } from '../lib/streak';
import { DEFAULT_GOAL, strideM, type StepDay } from '../lib/stepsMath';
import { normalizeNativeStepDays } from '../lib/nativeStepData';
import { isNative } from './native';
import { getState, subscribe as subscribeStore } from './store';

type Perm = 'granted' | 'denied' | 'prompt';
interface NativeStatus {
  sensor: boolean;
  permission: Perm;
  on: boolean;
  days: StepDay[];
  since: number;
}
interface StepsPlugin {
  status(): Promise<NativeStatus>;
  enable(): Promise<NativeStatus>;
  disable(): Promise<NativeStatus>;
  watch(): Promise<void>;
  unwatch(): Promise<void>;
  setGoal(o: { goal: number; strideM: number }): Promise<void>;
  openSettings(): Promise<void>;
  addListener(event: 'change', listener: (data: { date: string; steps: number }) => void): Promise<{ remove(): Promise<void> }>;
}
const Native = registerPlugin<StepsPlugin>('AnvilSteps');

export interface StepsState extends NativeStatus {
  ready: boolean;
  goal: number;
  source: 'sensor' | 'none';
}
const GOAL_KEY = 'anvil:stepGoal';
const ENABLED_KEY = 'anvil:nativeStepsEnabled';
const SINCE_KEY = 'anvil:nativeStepsSince';
function readGoal(): number {
  try {
    const n = Number(localStorage.getItem(GOAL_KEY));
    return Number.isFinite(n) && n >= 1000 && n <= 50000 ? Math.round(n) : DEFAULT_GOAL;
  } catch { return DEFAULT_GOAL; }
}
function readSince(): number {
  try { return Number(localStorage.getItem(SINCE_KEY)) || 0; } catch { return 0; }
}
const emptyDays = (): StepDay[] => Array.from({ length: 30 }, (_, i) => {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (29 - i));
  return { date: dayKey(d.getTime()), steps: 0 };
});
let state: StepsState = {
  ready: false, sensor: false, permission: 'prompt', on: false, days: emptyDays(),
  since: readSince(), goal: readGoal(), source: 'none',
};
const listeners = new Set<() => void>();
const set = (patch: Partial<StepsState>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};
export const getSteps = () => state;
export function useSteps(): StepsState {
  return useSyncExternalStore((listener) => (listeners.add(listener), () => listeners.delete(listener)), () => state);
}
export const stepsToday = (s: StepsState, now = Date.now()) => s.days.find((d) => d.date === dayKey(now))?.steps ?? 0;
export const sinceDate = (s: StepsState) => (s.since > 0 ? dayKey(s.since) : null);
function stride(): number {
  const profile = getState().profile;
  return strideM(profile.heightCm, profile.sex);
}
function normalizeStatus(raw: NativeStatus): Partial<StepsState> {
  const days = normalizeNativeStepDays(raw?.days);
  return {
    ready: true,
    sensor: !!raw?.sensor,
    permission: raw?.permission === 'granted' || raw?.permission === 'denied' ? raw.permission : 'prompt',
    on: !!raw?.on,
    days,
    since: Number(raw?.since) || 0,
    source: raw?.sensor ? 'sensor' : 'none',
  };
}
async function pushGoal() {
  if (!isNative) return;
  try { await Native.setGoal({ goal: state.goal, strideM: stride() }); } catch {}
}
let refreshInFlight: Promise<boolean> | null = null;
export async function refreshSteps(): Promise<boolean> {
  if (!isNative) return false;
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const raw = await Native.status();
      set(normalizeStatus(raw));
      await pushGoal();
      return !!raw?.sensor;
    } catch {
      set({ ready: true, sensor: false, source: 'none' });
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}
export async function enableSteps(): Promise<boolean> {
  if (!isNative) return false;
  try {
    const raw = await Native.enable();
    set(normalizeStatus(raw));
    if (raw?.on && raw?.permission === 'granted') {
      try {
        localStorage.setItem(ENABLED_KEY, '1');
        localStorage.setItem(SINCE_KEY, String(raw.since || Date.now()));
      } catch {}
      await Native.watch().catch(() => {});
      await pushGoal();
      return true;
    }
    return false;
  } catch {
    set({ ready: true, permission: 'denied' });
    return false;
  }
}
export async function disableSteps() {
  try { await Native.disable(); } catch {}
  try { localStorage.removeItem(ENABLED_KEY); } catch {}
  set({ on: false });
}
export async function openStepSettings() {
  if (!isNative) return;
  try { await Native.openSettings(); } catch {}
}
export function setStepGoal(goal: number) {
  const g = Math.max(1000, Math.min(50000, Math.round(goal / 500) * 500));
  try { localStorage.setItem(GOAL_KEY, String(g)); } catch {}
  set({ goal: g });
  void pushGoal();
}
if (isNative && typeof window !== 'undefined') {
  void refreshSteps().then(async () => {
    await pushGoal();
    if (state.on && state.permission === 'granted') {
      await Native.watch().catch(() => {});
    }
  });
  void Native.addListener('change', (data) => {
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isFinite(data.steps)) return;
    const next = state.days.filter((d) => d.date !== data.date);
    next.push({ date: data.date, steps: Math.max(0, Math.round(data.steps)) });
    next.sort((a, b) => a.date.localeCompare(b.date));
    set({ days: next.slice(-30) });
  }).catch(() => {});
  void import('@capacitor/app').then(({ App }) => {
    App.addListener('resume', async () => {
      await refreshSteps();
      if (state.on && state.permission === 'granted') await Native.watch().catch(() => {});
    });
  });
  const refreshOnVisible = () => {
    if (document.visibilityState === 'visible') {
      void refreshSteps().then(() => {
        if (state.on && state.permission === 'granted') void Native.watch().catch(() => {});
      });
    } else {
      void Native.unwatch().catch(() => {});
    }
  };
  document.addEventListener('visibilitychange', refreshOnVisible);
  let was = stride();
  subscribeStore(() => {
    const current = stride();
    if (current !== was) { was = current; void pushGoal(); }
  });
}
