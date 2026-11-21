/** Weekly quests from the live logs: workouts, this phone's food and cool-downs, your weekly target. */
import { useMemo } from 'react';
import { currentQuests, questXP, type QuestInput } from '../lib/quests';
import type { Profile, Workout } from '../lib/types';
import { effectiveTargets, getFood, useFood, useTargets } from './food';
import { getStretches, useStretches } from './recovery';
import { getState, useStore } from './store';
import { useToday } from '../ui/useToday';

export function questInput(ws: Workout[] = getState().workouts): QuestInput {
  const t = effectiveTargets();
  return { workouts: ws, weeklyTarget: getState().settings.weeklyTarget, food: getFood(), goal: { kcal: t.kcal, protein: t.protein }, stretchDays: getStretches().map((e) => e.date) };
}

export const questXPTotal = (ws?: Workout[]) => questXP(questInput(ws)).total;

/** The same input as a React hook, so screens update the moment anything is logged. */
export function useQuestInput(profile?: Profile): QuestInput {
  const ws = useStore((s) => s.workouts);
  const target = useStore((s) => s.settings.weeklyTarget);
  const p = useStore((s) => s.profile);
  const food = useFood();
  const stretches = useStretches();
  const t = useTargets(profile ?? p);
  return useMemo(() => ({ workouts: ws, weeklyTarget: target, food, goal: { kcal: t.kcal, protein: t.protein }, stretchDays: stretches.map((e) => e.date) }), [ws, target, food, stretches, t.kcal, t.protein]);
}

/** This week's quests, rolling over at midnight on Monday. */
export function useQuests() {
  const inp = useQuestInput();
  const day = useToday();
  return useMemo(() => currentQuests(inp), [inp, day]);
}
