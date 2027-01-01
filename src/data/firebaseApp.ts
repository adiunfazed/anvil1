import { initializeApp, type FirebaseApp } from 'firebase/app';

/**
 * Firebase web config. These values identify the project; they are not
 * secrets (access is controlled by Security Rules), but they still live in
 * .env.local rather than in source so each environment can differ.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const REQUIRED: (keyof typeof config)[] = ['apiKey', 'authDomain', 'projectId', 'appId'];

export const missingFirebaseConfig: string[] = REQUIRED.filter((k) => !config[k]?.trim()).map(
  (k) => `VITE_FIREBASE_${k.replace(/([A-Z])/g, '_$1').toUpperCase()}`,
);

export const isFirebaseConfigured = missingFirebaseConfig.length === 0;
export const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true';

let app: FirebaseApp | null = null;
export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured');
  if (!app) app = initializeApp(config);
  return app;
}
