/**
 * How Spotr sounds and behaves in voice chat. Kept on this phone only: the voices differ from
 * phone to phone, so a choice made on one wouldn't mean the same on another.
 */
import { useSyncExternalStore } from 'react';
import type { Gender } from '../lib/voicePick';

export interface VoicePrefs {
  gender: Gender;
  /** 0.7 (deep) to 1.4 (high); 1 is the voice's own */
  pitch: number;
  /** 0.8 (slow) to 1.4 (fast) */
  rate: number;
  /** Spotr reads his answers out loud */
  speak: boolean;
  /** talking while Spotr speaks cuts him off */
  bargeIn: boolean;
}

export const DEFAULT_VOICE: VoicePrefs = { gender: 'male', pitch: 1, rate: 1.05, speak: true, bargeIn: true };
export const PITCH = { min: 0.7, max: 1.4 };
export const RATE = { min: 0.8, max: 1.4 };

const KEY = 'anvil:voice';
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function normaliseVoice(raw: any): VoicePrefs {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    gender: r.gender === 'female' ? 'female' : 'male',
    pitch: clamp(r.pitch, PITCH.min, PITCH.max, DEFAULT_VOICE.pitch),
    rate: clamp(r.rate, RATE.min, RATE.max, DEFAULT_VOICE.rate),
    speak: r.speak !== false,
    bargeIn: r.bargeIn !== false,
  };
}

let current: VoicePrefs = (() => {
  try {
    return normaliseVoice(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_VOICE;
  }
})();
const ls = new Set<() => void>();

export const getVoicePrefs = () => current;

export function setVoicePrefs(p: Partial<VoicePrefs>) {
  current = normaliseVoice({ ...current, ...p });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
  for (const l of ls) l();
}

export function useVoicePrefs(): VoicePrefs {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => current,
  );
}
