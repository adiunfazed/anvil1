import { AppError } from '../data/types';

/**
 * Turn any thrown value into a short message that is safe to show. Never
 * includes customer data, and never logs it.
 */
export function friendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof AppError) return error.message;
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';

  switch (code) {
    // Auth
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'Sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.';
    case 'auth/unauthorized-domain':
      return 'This website address is not yet authorised for sign-in. Add it under Firebase Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t switched on yet.';
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'That phone number doesn’t look right.';
    case 'auth/invalid-verification-code':
    case 'auth/missing-verification-code':
      return 'That code isn’t right. Check the SMS and try again.';
    case 'auth/code-expired':
      return 'That code has expired. Tap “Send a new code”.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-app-credential':
      return 'Couldn’t check this device. Refresh the page and try again.';
    case 'auth/quota-exceeded':
      return 'Too many codes were sent today. Try later, or continue with Google.';
    case 'auth/billing-not-enabled':
      return 'Phone sign-in isn’t switched on yet. Please continue with Google.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign in again and retry.';
    case 'auth/user-mismatch':
      return 'Please confirm with the same Google account you are signed in with.';
    // Firestore
    case 'permission-denied':
    case 'firestore/permission-denied':
      return "You don't have permission to do that. If your account was suspended, contact support.";
    case 'unavailable':
    case 'firestore/unavailable':
      return 'Can’t reach the server right now. Check your connection and try again.';
    case 'failed-precondition':
    case 'firestore/failed-precondition':
      return 'The database is still being set up (an index may be building). Try again in a few minutes.';
    case 'deadline-exceeded':
      return 'The request took too long. Please try again.';
    case 'resource-exhausted':
      return 'Usage limit reached. Please try again later.';
    case 'not-found':
      return 'This record no longer exists.';
  }
  return fallback;
}

/**
 * For saves. A save the database refuses usually means its rules in Firebase
 * are older than this version of the app; the host is told how to fix it.
 */
export function friendlyWriteError(error: unknown, isHost: boolean, fallback?: string): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  if (isHost && (code === 'permission-denied' || code === 'firestore/permission-denied')) {
    return 'Firebase is still using older database rules. Publish the latest firestore.rules (Firebase console → Firestore Database → Rules → Publish), then try again.';
  }
  return friendlyError(error, fallback);
}

/** Log an error for debugging without leaking personal data. */
export function logError(context: string, error: unknown): void {
  const code = typeof error === 'object' && error && 'code' in error ? (error as { code: unknown }).code : undefined;
  console.warn(`[${context}]`, code ?? (error instanceof Error ? error.name : 'error'));
}
