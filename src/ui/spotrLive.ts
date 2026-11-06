/**
 * What Spotr reacts to and has already said. A reaction (a finished workout, say) is cued here and
 * played by the floating Spotr the next time it's on screen, within a few minutes. Tips Spotr has
 * spoken out loud are remembered on this device so each one pops up once.
 */
import type { Mood } from './SpotrFace';

const CUE_TTL = 5 * 60e3;
let cue: { mood: Mood; at: number } | null = null;

export function cueSpotr(mood: Mood) {
  cue = { mood, at: Date.now() };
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
