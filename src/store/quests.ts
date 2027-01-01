/** The daily quest from the live logs: workouts, your split, this phone's food and cool-downs. */
import { useMemo } from 'react';
import { dayQuest, questXP, type QuestInput } from '../lib/quests';
import type { Profile, Workout } from '../lib/types';
import { effectiveTargets, getFood, useFood, useTargets } from './food';
import { getStretches, useStretches } from './recovery';
import { getState, useStore } from './store';
import { useToday } from '../ui/useToday';

export function questInput(ws: Workout[] = getState().workouts): QuestInput {
  const t = effectiveTargets();
  return { workouts: ws, schedule: getState().settings.schedule, food: getFood(), goal: { kcal: t.kcal, protein: t.protein }, stretchDays: getStretches().map((e) => e.date) };
}

export const questXPTotal = (ws?: Workout[]) => questXP(questInput(ws)).total;

/** The same input as a React hook, so screens update the moment anything is logged. */
export function useQuestInput(profile?: Profile): QuestInput {
  const ws = useStore((s) => s.workouts);
  const schedule = useStore((s) => s.settings.schedule);
  const p = useStore((s) => s.profile);
  const food = useFood();
  const stretches = useStretches();
  const t = useTargets(profile ?? p);
  return useMemo(() => ({ workouts: ws, schedule, food, goal: { kcal: t.kcal, protein: t.protein }, stretchDays: stretches.map((e) => e.date) }), [ws, schedule, food, stretches, t.kcal, t.protein]);
}

/** Today's quest; a new one at midnight. */
export function useQuest() {
  const inp = useQuestInput();
  const day = useToday();
  return useMemo(() => dayQuest(day, inp), [inp, day]);
}
