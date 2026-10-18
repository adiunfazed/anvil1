import { useSyncExternalStore } from 'react';

export type Tab = 'train' | 'workouts' | 'progress' | 'you';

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
  progressSeg: 'overview' | 'lifts' | 'body';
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
}

let ui: UI = {
  tab: 'train',
  workoutsSeg: 'workouts',
  progressSeg: 'overview',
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
