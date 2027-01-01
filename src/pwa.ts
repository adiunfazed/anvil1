/** Registers the service worker in production builds only, and keeps it current. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      // updateViaCache 'none': the browser always fetches sw.js itself fresh, so a release is noticed at once
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        // look for a new release whenever the app comes back to the screen
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void reg.update().catch(() => {});
        });
      })
      .catch(() => {
        // Installability is optional; the app works without it.
      });
  });
}
