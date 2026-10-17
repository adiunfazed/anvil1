import { useSyncExternalStore } from 'react';

export type Tab = 'train' | 'workouts' | 'progress' | 'you';

export interface UI {
  tab: Tab;
  workoutsSeg: 'workouts' | 'plan' | 'history';
  progressSeg: 'overview' | 'lifts' | 'body';
  runner: boolean;
  summaryId: string | null;
  builderId: string | null; // template id being edited
  exerciseId: string | null; // exercise detail / history sheet
  bodySheet: boolean;
  programSheet: boolean;
  spotr: boolean;
  camera: { itemUid: string } | null;
}

let ui: UI = {
  tab: 'train',
  workoutsSeg: 'workouts',
  progressSeg: 'overview',
  runner: false,
  summaryId: null,
  builderId: null,
  exerciseId: null,
  bodySheet: false,
  programSheet: false,
  spotr: false,
  camera: null,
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
