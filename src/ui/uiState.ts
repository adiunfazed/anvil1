import { useSyncExternalStore } from 'react';

export type Tab = 'train' | 'workouts' | 'body' | 'you';

export interface UI {
  tab: Tab;
  workoutsSeg: 'workouts' | 'plan' | 'history';
  /** a brand-new workout: name first, offers "save and make another" */
  builderNew: boolean;
  /** when set, saving the new workout also puts it on this split day (Mon=0) */
  builderDay: number | null;
  splitWizard: boolean;
  streakSheet: boolean;
  rankSheet: boolean;
  /** Body tab: today's food, water and sleep, or bodyweight, measurements and photos */
  bodySeg: 'today' | 'body';
  runner: boolean;
  summaryId: string | null;
  builderId: string | null; // template id being edited
  exerciseId: string | null; // exercise detail / history sheet
  bodySheet: boolean;
  programSheet: boolean;
  spotr: boolean;
  /** hands-free (camera rep counter) screen */
  handsFree: boolean;
  /** an open photo scan (Spotr scanner) */
  scanId: string | null;
  /** the food day view */
  foodDay: boolean;
  /** Spotr chat screen */
  spotrChat: boolean;
  /** a question to send as soon as the chat opens (e.g. from the food day) */
  chatAsk: string | null;
  /** the cool-down stretch screen; workoutId = the session it follows (null = started by hand) */
  cooldown: { workoutId: string | null; /** rest-day mobility: tailor it to this recent session without tying it to it */ basedOn?: string } | null;
  /** detail work (neck, forearms, calves…) */
  detailWork: boolean;
  /** the Log food sheet, open for this day (YYYY-MM-DD) */
  logFood: string | null;
  /** the app tour by Spotr: the step on screen, or null */
  tour: number | null;
  /** the cross-platform Steps sheet */
  steps: boolean;
  /** the run screen (Android app) */
  run: boolean;
  /** a saved run, open on its summary */
  runId: string | null;
  /** the Yoga sheet */
  yoga: boolean;
  /** the Premium plans and payment sheet: why it opened, and a plan to go straight to paying for */
  paywall: { reason: string | null; plan: 'monthly' | 'quarterly' | 'lifetime' | null } | null;
  /** the full pricing page, opened inside the app */
  pricing: boolean;
}

let ui: UI = {
  tab: 'train',
  workoutsSeg: 'workouts',
  bodySeg: 'today',
  runner: false,
  summaryId: null,
  builderId: null,
  builderNew: false,
  builderDay: null,
  splitWizard: false,
  streakSheet: false,
  rankSheet: false,
  exerciseId: null,
  bodySheet: false,
  programSheet: false,
  spotr: false,
  handsFree: false,
  scanId: null,
  foodDay: false,
  spotrChat: false,
  chatAsk: null,
  cooldown: null,
  detailWork: false,
  logFood: null,
  tour: null,
  steps: false,
  run: false,
  runId: null,
  yoga: false,
  paywall: null,
  pricing: false,
};
const ls = new Set<() => void>();

export function getUI() {
  return ui;
}
export function setUI(p: Partial<UI>) {
  ui = { ...ui, ...p };
  for (const l of ls) l();
}
export function useUI<T>(sel: (u: UI) => T): T {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => sel(ui),
  );
}
