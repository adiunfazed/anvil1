/**
 * What Spotr reacts to and has already said. A reaction (a finished workout, say) is cued here and
 * played by the floating Spotr the next time it's on screen, within a few minutes. Tips Spotr has
 * spoken out loud are remembered on this device so each one pops up once.
 */
import type { Mood } from './SpotrFace';

const CUE_TTL = 5 * 60e3;
let cue: { mood: Mood; at: number } | null = null;
const hearing = new Set<(m: Mood) => void>();

/** Spotr reacts now if it's on screen, otherwise the next time it appears. */
export function cueSpotr(mood: Mood) {
  if (hearing.size) for (const h of hearing) h(mood);
  else cue = { mood, at: Date.now() };
}
/** The floating Spotr listens for reactions while it's on screen. */
export function hearCues(h: (m: Mood) => void) {
  hearing.add(h);
  return () => void hearing.delete(h);
}
/** Take the waiting reaction, if it's still fresh. */
export function takeCue(): Mood | null {
  const c = cue;
  cue = null;
  return c && Date.now() - c.at < CUE_TTL ? c.mood : null;
}

const SAID = 'anvil:spotr-said';
const KEEP = 60;
function said(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SAID) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(-KEEP) : [];
  } catch {
    return [];
  }
}
export const hasSaid = (id: string) => said().includes(id);
export function markSaid(id: string) {
  try {
    const v = said().filter((x) => x !== id);
    v.push(id);
    localStorage.setItem(SAID, JSON.stringify(v.slice(-KEEP)));
  } catch {}
}

/** Late at night Spotr dozes (midnight to 5 am, your time). */
export const nightNow = (d = new Date()) => d.getHours() < 5;

// ---------- the tour ----------
const TOUR = 'anvil:tour';
/** 'pending': a new user who should get the tour; 'done': taken or skipped; null: never offered */
export function tourState(): 'pending' | 'done' | null {
  try {
    const v = localStorage.getItem(TOUR);
    return v === 'pending' || v === 'done' ? v : null;
  } catch {
    return null;
  }
}
export function setTourState(v: 'pending' | 'done') {
  try {
    localStorage.setItem(TOUR, v);
  } catch {}
}
