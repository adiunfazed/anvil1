/**
 * Daily training reminder (this phone). A web app can't wake itself up, so the reminder is sent
 * by Spotr's server (coach-worker) as a web push at the chosen time on training days; the service
 * worker (public/push-sw.js) shows it with the day's workout name, read from a small cached file.
 */
import { useSyncExternalStore } from 'react';
import { dayKey } from '../lib/streak';
import type { Settings, Template } from '../lib/types';
import { getState, subscribe as subscribeStore } from './store';
import { idToken } from './sync';
import { isNative, nativeNotifyPermission, nativeScheduleReminders } from './native';
import { getAlarmPrefs } from './alarms';
import type { Slot } from '../lib/remindPlan';

const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;
const KEY = 'anvil:reminder';

export interface Reminder {
  on: boolean;
  time: string; // 'HH:MM', on a 15-minute step
}

let state: Reminder = read();
const ls = new Set<() => void>();
function read(): Reminder {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && typeof v.time === 'string' && /^\d{2}:(00|15|30|45)$/.test(v.time)) return { on: !!v.on, time: v.time };
  } catch {}
  return { on: false, time: '18:00' };
}
function write(r: Reminder) {
  state = r;
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {}
  ls.forEach((l) => l());
}
export const getReminder = () => state;
export const useReminder = () =>
  useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => state,
  );

/** Can this phone get reminders at all? (iPhone: only once ANVIL is added to the Home Screen.) */
export function reminderSupport(): 'ok' | 'no-server' | 'unsupported' | 'install' {
  if (isNative) return 'ok'; // the Android app schedules them on the phone itself
  if (!ENDPOINT) return 'no-server';
  const standalone = matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

/** Training days Mon–Sun from the split; with no split, every day. */
export function reminderDays(schedule: Settings['schedule']): boolean[] {
  return schedule.kind === 'weekly' && schedule.week.some(Boolean) ? schedule.week.map(Boolean) : [true, true, true, true, true, true, true];
}

/** The day's workout names, for the notification text (the service worker reads this). */
async function writePlan(schedule: Settings['schedule'], templates: Template[]) {
  try {
    const names = schedule.week.map((id) => (id ? templates.find((t) => t.id === id && !t.deleted)?.name ?? null : null));
    const c = await caches.open('anvil-meta');
    await c.put('/__anvil/reminder.json', new Response(JSON.stringify({ week: names }), { headers: { 'content-type': 'application/json' } }));
  } catch {}
}

const b64 = (s: string) => {
  const p = s.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function subscription(create: boolean): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  const have = await reg.pushManager.getSubscription();
  if (have || !create) return have;
  const r = await fetch(`${ENDPOINT}/vapid`);
  const { key } = await r.json();
  if (!key) throw Object.assign(new Error('server'), { code: 'server' });
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
}

async function post(body: object): Promise<void> {
  const token = await idToken();
  if (!token) throw Object.assign(new Error('auth'), { code: 'auth' });
  const r = await fetch(`${ENDPOINT}/reminder`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  if (r.status === 501) throw Object.assign(new Error('server'), { code: 'server' });
  if (r.status === 403) throw Object.assign(new Error('verify'), { code: 'verify' });
  if (!r.ok) throw Object.assign(new Error('http'), { code: 'http' });
}

function payload(sub: PushSubscription, time: string, skip = '') {
  const st = getState();
  return { subscription: sub.toJSON(), time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, days: reminderDays(st.settings.schedule), skip };
}

/**
 * Turn the reminder on (or change its time). Throws with `code`: 'denied' (notifications blocked),
 * 'auth' (not signed in), 'server' (the worker isn't set up for reminders), or another failure.
 */
/** The Android app: (re)schedule this phone's reminders for the next weeks. */
async function scheduleNative(on: boolean, time: string) {
  const st = getState();
  const names = st.settings.schedule.week.map((id) => (id ? st.templates.find((t) => t.id === id && !t.deleted)?.name ?? null : null));
  const a = getAlarmPrefs();
  const slots: Slot[] = [{ time, alarm: a.alarm[0] }];
  if (a.second && a.second !== time) slots.push({ time: a.second, alarm: a.alarm[1] });
  await nativeScheduleReminders({ on, slots, days: reminderDays(st.settings.schedule), names, skipToday: trainedToday(), sound: a.sound });
}

export async function enableReminder(time: string): Promise<void> {
  if (isNative) {
    if (!(await nativeNotifyPermission())) throw Object.assign(new Error('denied'), { code: 'denied' });
    await scheduleNative(true, time);
    write({ on: true, time });
    return;
  }
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw Object.assign(new Error('denied'), { code: 'denied' });
  const sub = await subscription(true);
  if (!sub) throw new Error('subscribe');
  const st = getState();
  await writePlan(st.settings.schedule, st.templates);
  await post(payload(sub, time, trainedToday() ? dayKey(Date.now()) : ''));
  write({ on: true, time });
}

export async function disableReminder(): Promise<void> {
  if (isNative) {
    await scheduleNative(false, state.time).catch(() => {});
    write({ ...state, on: false });
    return;
  }
  try {
    const sub = await subscription(false);
    if (sub) await post({ subscription: sub.toJSON(), on: false });
  } catch {}
  write({ ...state, on: false });
}

const trainedToday = () => getState().workouts.some((w) => !w.deleted && w.endedAt && dayKey(w.startedAt) === dayKey(Date.now()));

/** Re-send the settings (split changed, or a session was finished today so today's reminder is skipped). */
export async function syncReminder(): Promise<void> {
  if (!state.on || reminderSupport() !== 'ok') return;
  if (isNative) {
    await scheduleNative(true, state.time).catch(() => {});
    return;
  }
  try {
    const sub = await subscription(false);
    if (!sub) return;
    const st = getState();
    await writePlan(st.settings.schedule, st.templates);
    await post(payload(sub, state.time, trainedToday() ? dayKey(Date.now()) : ''));
  } catch {}
}

// keep the server in step with the split and with sessions finished today
if (typeof window !== 'undefined') {
  let sig = '';
  let timer = 0;
  const check = () => {
    const st = getState();
    const next = JSON.stringify([st.settings.schedule.week, st.settings.schedule.kind, st.templates.map((t) => [t.id, t.name, !!t.deleted]), trainedToday()]);
    if (next === sig) return;
    const first = !sig;
    sig = next;
    if (first) return; // nothing changed since the last send on this launch
    clearTimeout(timer);
    timer = window.setTimeout(() => void syncReminder(), 3000);
  };
  check();
  subscribeStore(check);
  // the phone holds 4 weeks of reminders; top them up on every launch
  if (isNative && state.on) setTimeout(() => void syncReminder(), 2500);
}
