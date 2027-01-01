/**
 * Feeds the Android home-screen widgets (Today, This week, Protein) whenever training or food
 * changes, and opens today's workout when the widget's button is tapped. No-op on the web.
 */
import { registerPlugin } from '@capacitor/core';
import { sessionsInWeek, weekStreak } from '../lib/history';
import { dayTotals } from '../lib/nutrition';
import { templateSummary, today } from '../lib/programs';
import { dayKey } from '../lib/streak';
import { queueGo } from '../ui/incoming';
import { effectiveTargets, getFood, subscribeFood } from './food';
import { addWater, getWater, getWaterGoal, subscribeWater, waterOn } from './daily';
import { isTrainingDay, waterTarget } from '../lib/daily';
import { isNative } from './native';
import { alive, getState, lookupExercise, subscribe } from './store';

interface WidgetData {
  label: string;
  title: string;
  sub: string;
  action: string;
  streak: string;
  weekDone: number;
  weekTarget: number;
  protein: number;
  proteinTarget: number;
  kcal: number;
  kcalTarget: number;
  water: number;
  waterDate: string;
  waterTarget: number;
}
export type WidgetKind = 'today' | 'week' | 'protein' | 'water' | 'calories' | 'steps' | 'stepsWeek' | 'stepsBar';
const AnvilWidget = registerPlugin<{ update(d: WidgetData): Promise<void>; canPin(): Promise<{ value: boolean }>; takeWater(): Promise<{ items: { date: string; ml: number }[] }>; pin(o: { kind: WidgetKind }): Promise<{ value: boolean }> }>('AnvilWidget');

/** Can the app put a widget on the home screen itself (Android 8+, most launchers)? */
export async function canPinWidget(): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await AnvilWidget.canPin()).value;
  } catch {
    return false;
  }
}
/** Ask the launcher to add one widget; Android shows its own confirm. */
export async function pinWidget(kind: WidgetKind): Promise<boolean> {
  try {
    return (await AnvilWidget.pin({ kind })).value;
  } catch {
    return false;
  }
}

function snapshot(): WidgetData {
  const s = getState();
  const now = new Date();
  const templates = alive(s.templates);
  const td = today(s.settings.schedule, templates, s.workouts, now);
  const t = td.kind === 'train' ? templates.find((x) => x.id === td.templateId) : undefined;
  const streak = weekStreak(s.workouts, s.settings.weeklyTarget, now.getTime());
  const day = dayKey(now);
  const food = dayTotals(getFood(), day);
  const wGoal = getWaterGoal() ?? waterTarget(s.profile, isTrainingDay(s.settings.schedule, templates, s.workouts, s.active, day));
  const goal = effectiveTargets(s.profile);
  let label = 'TODAY';
  let title = 'Open ANVIL';
  let sub = 'Start a workout or log your food';
  let action = 'Start workout';
  if (s.active) {
    title = s.active.name;
    sub = 'In progress';
    action = 'Resume';
  } else if (t) {
    const sum = templateSummary(t, lookupExercise);
    title = t.name;
    sub = `${t.items.length} exercises · ${sum.sets} sets · ${sum.minutes} min`;
    if (td.kind === 'train' && td.doneToday) {
      label = 'DONE TODAY';
      action = 'Train again';
    }
  } else if (td.kind === 'rest') {
    title = 'Rest day';
    sub = 'Recovery is when you get stronger';
    action = 'Open';
  }
  return {
    label,
    title,
    sub,
    action,
    streak: streak > 1 ? `${streak} weeks in a row` : '',
    weekDone: sessionsInWeek(s.workouts, now.getTime()).length,
    weekTarget: s.settings.weeklyTarget,
    protein: Math.round(food.protein),
    proteinTarget: goal.protein ?? 0,
    kcal: Math.round(food.kcal),
    kcalTarget: goal.kcal ?? 0,
    water: Math.round(waterOn(getWater(), day)),
    waterDate: day,
    waterTarget: Math.round(wGoal),
  };
}

/** Water added with the widget's + buttons while the app was closed: add it to the log. */
async function takeWidgetWater() {
  try {
    const { items } = await AnvilWidget.takeWater();
    for (const w of items ?? []) {
      if (typeof w?.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(w.date) && w.ml > 0 && w.ml <= 2000) addWater(w.date, w.ml);
    }
  } catch {}
}

let timer: ReturnType<typeof setTimeout> | undefined;
let last = '';
function push() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      const d = snapshot();
      const k = JSON.stringify(d);
      if (k === last) return;
      last = k;
      void AnvilWidget.update(d).catch(() => {});
    } catch {}
  }, 1500);
}

if (isNative && typeof window !== 'undefined') {
  subscribe(push);
  subscribeFood(push);
  subscribeWater(push);
  void takeWidgetWater().then(push);
  // a new day changes "today": refresh when the app comes back to the front
  void import('@capacitor/app').then(({ App }) => {
    App.addListener('resume', () => {
      last = '';
      void takeWidgetWater().then(push);
    });
    // the widget's button: anvil://start opens today's workout
    const handle = (url?: string | null) => {
      if (!url) return;
      if (/^anvil:\/\/start/.test(url)) queueGo('start');
      else if (/^anvil:\/\/steps/.test(url)) queueGo('steps');
      else if (/^anvil:\/\/run/.test(url)) queueGo('run');
    };
    App.addListener('appUrlOpen', (e) => handle(e.url));
    void App.getLaunchUrl().then((r) => handle(r?.url));
  });
}
