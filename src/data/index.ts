import { DEMO_MODE } from '../config';
import type { Backend } from './backend';
import { createDemoBackend } from './demoBackend';
import { createFirebaseBackend } from './firebaseBackend';
import { isFirebaseConfigured } from './firebaseApp';

let instance: Backend | null = null;

/**
 * Returns the active backend, or null when Firebase has not been configured
 * yet (the app then shows setup instructions instead of pretending to work).
 */
export function getBackend(): Backend | null {
  if (instance) return instance;
  // DEMO_MODE is a compile-time `false` in production builds, so the demo
  // backend is removed from the production bundle.
  if (DEMO_MODE) instance = createDemoBackend();
  else if (isFirebaseConfigured) instance = createFirebaseBackend();
  return instance;
}
