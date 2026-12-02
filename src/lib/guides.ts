/** Exercises with a 3D form demo (public/guides/<id>.mp4, rendered with the same figure as the reels). */
export const GUIDES = new Set(['squat', 'bench-press', 'push-up', 'dumbbell-curl', 'seated-leg-curl', 'lying-leg-curl', 'treadmill-run', 'incline-walk']);
export const guideUrl = (id: string) => `/guides/${id}.mp4`;
