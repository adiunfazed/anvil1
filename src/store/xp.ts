/** Your total XP and rank: workouts, food, cool-downs and weekly quests, less XP spent on streak shields. Recomputed from the logs every time. */
import { pointsBySession, rankFor, type RankInfo } from '../lib/rank';
import { SHIELD_COST, SHIELD_MAX, shieldSpend, streakInfo } from '../lib/streak';
import type { Workout } from '../lib/types';
import { foodXPTotal } from './food';
import { questXPTotal } from './quests';
import { stretchXPTotal } from './recovery';
import { getState, saveSettings } from './store';

export function workoutXP(ws: Workout[]): number {
  return pointsBySession(ws).reduce((a, p) => a + p.total, 0);
}

export function rankNow(ws: Workout[] = getState().workouts): RankInfo {
  return rankFor(Math.max(0, workoutXP(ws) + foodXPTotal() + stretchXPTotal() + questXPTotal(ws) - shieldSpend(getState().settings.shieldBuys)));
}

/** Where shields stand right now: how many are held, your XP, and whether one can be bought. */
export function shieldState() {
  const s = getState();
  const shields = streakInfo(s.workouts, s.settings.schedule, Date.now(), s.settings.shieldBuys).shields;
  const xp = rankNow(s.workouts).points;
  return { shields, xp, full: shields >= SHIELD_MAX, canBuy: shields < SHIELD_MAX && xp >= SHIELD_COST };
}

let lastBuy = 0;
/**
 * Buy one shield: checked against the latest state at the moment of buying (never more than
 * SHIELD_MAX held, never without the XP), recorded once (a double tap on Buy does nothing).
 * The purchase time is the record: XP is worked out from it everywhere, on every device.
 */
export function buyShield(): { ok: true; xp: number; shields: number } | { ok: false; reason: 'full' | 'xp' | 'busy' } {
  const now = Date.now();
  if (now - lastBuy < 800) return { ok: false, reason: 'busy' };
  const st = shieldState();
  if (st.full) return { ok: false, reason: 'full' };
  if (!st.canBuy) return { ok: false, reason: 'xp' };
  lastBuy = now;
  saveSettings({ shieldBuys: [...getState().settings.shieldBuys, now] });
  const after = shieldState();
  return { ok: true, xp: after.xp, shields: after.shields };
}
