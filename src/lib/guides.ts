/**
 * Exercises with a 3D form demo: exercise id → clip in public/guides/<clip>.mp4 (rendered with
 * the same figure as the reels). Close variations share a clip.
 */
const CLIPS: Record<string, string[]> = {
  squat: ['squat'],
  'bench-press': ['bench-press'],
  'push-up': ['push-up'],
  'dumbbell-curl': ['dumbbell-curl', 'hammer-curl', 'alternating-dumbbell-curl'],
  'seated-leg-curl': ['seated-leg-curl'],
  'lying-leg-curl': ['lying-leg-curl'],
  'treadmill-run': ['treadmill-run'],
  'incline-walk': ['incline-walk'],
  deadlift: ['deadlift'],
  'overhead-press': ['overhead-press'],
  lunge: ['lunge', 'split-squat'],
  'dumbbell-lunge': ['walking-lunge', 'reverse-lunge'],
  'romanian-deadlift': ['romanian-deadlift', 'stiff-leg-deadlift'],
  'barbell-row': ['barbell-row'],
  'pull-up': ['pull-up', 'wide-grip-pull-up', 'weighted-pull-up', 'neutral-grip-pull-up'],
  'chin-up': ['chin-up'],
  'dumbbell-bench-press': ['dumbbell-bench-press'],
  'dumbbell-shoulder-press': ['dumbbell-shoulder-press'],
  'lateral-raise': ['lateral-raise'],
  'hip-thrust': ['hip-thrust'],
  'goblet-squat': ['goblet-squat', 'kettlebell-goblet-squat'],
  'front-squat': ['front-squat'],
  'leg-extension': ['leg-extension', 'single-leg-extension'],
  'calf-raise': ['bodyweight-calf-raise', 'standing-calf-raise'],
  dips: ['triceps-dip', 'chest-dip', 'weighted-dip'],
  plank: ['plank', 'weighted-plank'],
  crunch: ['crunch'],
  'bulgarian-split-squat': ['bulgarian-split-squat'],
  'skull-crusher': ['skull-crusher'],
};
const BY_ID = new Map<string, string>();
for (const [clip, ids] of Object.entries(CLIPS)) for (const id of ids) BY_ID.set(id, clip);

export const GUIDE_CLIPS = Object.keys(CLIPS);
export const hasGuide = (id: string) => BY_ID.has(id);
export const guideUrl = (id: string) => `/guides/${BY_ID.get(id) ?? id}.mp4`;
export const guideIds = () => [...BY_ID.keys()];
