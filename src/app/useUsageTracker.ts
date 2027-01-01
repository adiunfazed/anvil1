import { useEffect } from 'react';
import { useReadyApp } from './AppState';

/**
 * Counts minutes while the app is open and on screen, and sends them in
 * small batches (for the host dashboard). Never shows errors to the user.
 */
export function useUsageTracker() {
  const { backend, session } = useReadyApp();
  const uid = session.uid;

  useEffect(() => {
    let pending = 0;
    let stopped = false;
    const flush = () => {
      if (pending <= 0) return;
      const minutes = Math.min(pending, 5);
      pending -= minutes;
      void backend.recordUsage(uid, { minutes });
    };

    void backend.recordUsage(uid, { sessions: 1 });

    const tick = window.setInterval(() => {
      if (stopped || document.visibilityState !== 'visible' || !navigator.onLine) return;
      pending += 1;
      if (pending >= 3) flush();
    }, 60_000);

    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);

    return () => {
      stopped = true;
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [backend, uid]);
}
