/** Your total XP and rank: workouts, food and cool-downs, less XP spent on streak shields. Recomputed from the logs every time. */
import { pointsBySession, rankFor, type RankInfo } from '../lib/rank';
import { shieldSpend } from '../lib/streak';
import type { Workout } from '../lib/types';
import { foodXPTotal } from './food';
import { stretchXPTotal } from './recovery';
import { getState } from './store';

export function workoutXP(ws: Workout[]): number {
  return pointsBySession(ws).reduce((a, p) => a + p.total, 0);
}

export function rankNow(ws: Workout[] = getState().workouts): RankInfo {
  return rankFor(Math.max(0, workoutXP(ws) + foodXPTotal() + stretchXPTotal() - shieldSpend(getState().settings.shieldBuys)));
}
