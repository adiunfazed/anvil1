/**
 * Runs (Android app only): the GPS run itself lives in the app's Android side (RunService), so it
 * keeps going with the screen off. This starts, pauses and finishes it, follows it live while the
 * run screen is open, and keeps your finished runs on this phone (one list per account, in the
 * JSON backup, like water and sleep).
 */
import { registerPlugin } from '@capacitor/core';
import { useEffect, useRef, useState } from 'react';
import { makeRun, type Run, type RunPoint } from '../lib/run';
import { uid } from '../lib/programs';
import { makeLog } from './daily';
import { isNative } from './native';
import { getState } from './store';

type Perm = 'granted' | 'denied' | 'prompt';
export interface RunStatus {
  permission: Perm;
  gps: boolean;
  state: 'idle' | 'running' | 'paused';
  startAt?: number;
  activeMs?: number;
  distance?: number;
  /** GPS accuracy in metres of the last fix, or -1 */
  acc: number;
  /** ms since the last fix, or -1 */
  fixAge: number;
  count?: number;
  points?: RunPoint[];
}
interface RunPlugin {
  status(o?: { from?: number }): Promise<RunStatus>;
  requestPermission(): Promise<RunStatus>;
  openLocationSettings(): Promise<void>;
  warmUp(): Promise<void>;
  coolDown(): Promise<void>;
  start(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  finish(): Promise<{ startAt: number; endAt: number; activeMs: number; distance: number; points: RunPoint[] }>;
  discard(): Promise<void>;
}
export const RunNative = registerPlugin<RunPlugin>('AnvilRun');

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : null);
function clean(x: any): Run | null {
  if (!x || typeof x.id !== 'string') return null;
  const startAt = num(x.startAt);
  const endAt = num(x.endAt);
  const activeMs = num(x.activeMs);
  const distance = num(x.distance);
  if (startAt == null || endAt == null || activeMs == null || distance == null) return null;
  const pair = (p: any): p is [number, number] => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
  return {
    id: x.id,
    startAt,
    endAt,
    activeMs: Math.max(0, activeMs),
    distance: Math.max(0, distance),
    kcal: Math.max(0, num(x.kcal) ?? 0),
    splits: Array.isArray(x.splits) ? x.splits.map(Number).filter((n: number) => Number.isFinite(n) && n > 0).slice(0, 200) : [],
    route: Array.isArray(x.route) ? x.route.filter(pair).slice(0, 1000).map((p: number[]) => [p[0], p[1]] as [number, number]) : [],
  };
}

const runs = makeLog<Run>('runs', clean, 200);
export const useRuns = runs.use;
export const getRuns = runs.get;
export const importRuns = runs.importAll;
export const removeRun = runs.remove;

/** Finish the run in progress and keep it. Null if it was too short to count (under 50 m or a minute). */
export async function finishRun(): Promise<Run | null> {
  const raw = await RunNative.finish();
  if (!raw || raw.distance < 50 || raw.activeMs < 60_000) return null;
  const r = makeRun(uid(), { ...raw, points: Array.isArray(raw.points) ? raw.points : [] }, getState().profile.weightKg);
  runs.put(r);
  return r;
}

export interface Live extends RunStatus {
  route: RunPoint[];
}

/** The run's state, every second while the screen is open (the route grows from where it was). */
export function useRunLive(on: boolean): Live | null {
  const [live, setLive] = useState<Live | null>(null);
  const route = useRef<RunPoint[]>([]);
  useEffect(() => {
    if (!on || !isNative) return;
    let stop = false;
    const tick = async () => {
      try {
        const s = await RunNative.status({ from: route.current.length });
        if (stop) return;
        if (s.state === 'idle' || (s.count != null && s.count < route.current.length)) route.current = [];
        else if (s.points?.length) route.current = [...route.current, ...s.points];
        setLive({ ...s, route: route.current });
      } catch {}
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [on]);
  return live;
}
