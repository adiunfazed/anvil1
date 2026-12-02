/**
 * Android: training alarms and the second reminder. Settings live on this phone; the alarms
 * themselves are set by the app's native alarm engine (they ring on time, even on silent).
 */
import { registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { isNative } from './native';

export interface AlarmPrefs {
  second: string | null; // second reminder time, or none
  alarm: [boolean, boolean]; // ring as an alarm, per reminder
  sound: string; // 'tone:rise' | 'tone:pulse' | 'tone:forge' | a content:// song
  soundName: string;
}
export const TONES = [
  { id: 'tone:rise', name: 'Rise' },
  { id: 'tone:pulse', name: 'Pulse' },
  { id: 'tone:forge', name: 'Forge' },
];
const KEY = 'anvil:alarmPrefs';
const DEF: AlarmPrefs = { second: null, alarm: [false, false], sound: 'tone:rise', soundName: 'Rise' };
function read(): AlarmPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!v || typeof v !== 'object') return DEF;
    return {
      second: typeof v.second === 'string' && /^\d\d:\d\d$/.test(v.second) ? v.second : null,
      alarm: [v.alarm?.[0] === true, v.alarm?.[1] === true],
      sound: typeof v.sound === 'string' && (v.sound.startsWith('tone:') || v.sound.startsWith('content://')) ? v.sound : DEF.sound,
      soundName: typeof v.soundName === 'string' ? v.soundName.slice(0, 80) : DEF.soundName,
    };
  } catch {
    return DEF;
  }
}
let prefs = read();
const ls = new Set<() => void>();
export const getAlarmPrefs = () => prefs;
export function setAlarmPrefs(p: Partial<AlarmPrefs>) {
  prefs = { ...prefs, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {}
  ls.forEach((l) => l());
}
export const useAlarmPrefs = () =>
  useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => prefs,
  );

interface AlarmPlugin {
  setAlarms(o: { alarms: { id: number; at: number; title: string; body: string }[]; sound: string }): Promise<void>;
  status(): Promise<{ exact: boolean }>;
  pickSound(): Promise<{ uri?: string; name?: string; cancelled?: boolean }>;
  preview(o: { sound: string }): Promise<void>;
  stopPreview(): Promise<void>;
}
const AnvilAlarm = registerPlugin<AlarmPlugin>('AnvilAlarm');

export async function setNativeAlarms(alarms: { id: number; at: number; title: string; body: string }[], sound: string) {
  if (!isNative) return;
  await AnvilAlarm.setAlarms({ alarms, sound });
}
export async function pickSong(): Promise<{ uri: string; name: string } | null> {
  const r = await AnvilAlarm.pickSound();
  return r.uri ? { uri: r.uri, name: r.name || 'Song from your phone' } : null;
}
export const previewSound = (sound: string) => AnvilAlarm.preview({ sound });
export const stopPreview = () => AnvilAlarm.stopPreview().catch(() => {});
export async function exactAlarmsAllowed(): Promise<boolean> {
  try {
    return (await AnvilAlarm.status()).exact;
  } catch {
    return true;
  }
}
