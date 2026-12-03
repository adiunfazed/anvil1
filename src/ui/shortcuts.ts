/** Home-screen shortcuts (long-press the app icon on Android): what each one does when the app opens. */
import { useEffect } from 'react';
import { fmtWater, isTrainingDay, waterTarget } from '../lib/daily';
import { today } from '../lib/programs';
import { addWater, getWaterGoal } from '../store/daily';
import { alive, getState } from '../store/store';
import { beginWorkout } from '../screens/Train';
import { takeGo, usePending } from './incoming';
import { toast } from './kit';
import { setUI } from './uiState';
import { todayKey } from './useToday';

export function useShortcuts() {
  const go = usePending()?.go;
  useEffect(() => {
    if (!go) return;
    const g = takeGo(); // clears it, so this effect re-runs with nothing to do: no cleanup on purpose
    // after the first render, so sheets and screens open over a mounted app
    setTimeout(() => run(g), 60);
  }, [go]);
}

function run(g: ReturnType<typeof takeGo>) {
  const st = getState();
  const day = todayKey();
  if (g === 'start') {
    if (st.active) return setUI({ runner: true });
    const templates = alive(st.templates);
    const td = today(st.settings.schedule, templates, st.workouts);
    const t = td.kind === 'train' && !td.doneToday ? templates.find((x) => x.id === td.templateId) : null;
    setUI({ tab: 'train' });
    if (t?.items.length) beginWorkout(t);
    else toast(td.kind === 'rest' ? 'Rest day today. Train anyway from here.' : td.kind === 'train' ? 'Today’s workout is done.' : 'Nothing planned today. Pick a workout here.');
  } else if (g === 'food') {
    setUI({ tab: 'body', bodySeg: 'today', logFood: day });
  } else if (g === 'steps') {
    setUI({ tab: 'train', steps: true });
  } else if (g === 'run') {
    setUI({ run: true });
  } else if (g === 'water') {
    const ml = addWater(day, 250);
    const target = getWaterGoal() ?? waterTarget(st.profile, isTrainingDay(st.settings.schedule, alive(st.templates), st.workouts, st.active, day));
    setUI({ tab: 'body', bodySeg: 'today' });
    toast(`+250 ml · ${fmtWater(ml)} of ${fmtWater(target)} today`);
  }
}
