/** Your total XP and rank: workouts plus food. Recomputed from the logs every time. */
import { pointsBySession, rankFor, type RankInfo } from '../lib/rank';
import type { Workout } from '../lib/types';
import { foodXPTotal } from './food';
import { getState } from './store';

export function workoutXP(ws: Workout[]): number {
  return pointsBySession(ws).reduce((a, p) => a + p.total, 0);
}

export function rankNow(ws: Workout[] = getState().workouts): RankInfo {
  return rankFor(workoutXP(ws) + foodXPTotal());
}
