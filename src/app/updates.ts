/**
 * Notices when a new release goes live while the app is open, so it can offer
 * "Relaunch" without anyone refreshing. Each build writes /version.json with
 * its own ID; the app compares it with the ID it was built with whenever it
 * comes back to the screen, comes back online, and every few minutes.
 */
import { useEffect, useState } from 'react';

// version.json is a few bytes, so checking every minute while the app is on screen is cheap.
const EVERY_MS = 60 * 1000;
const SNOOZE_MS = 30 * 60 * 1000; // closing the card waits half an hour before showing it again

export type UpdateState = { available: false } | { available: true; version: string };

export async function liveBuild(): Promise<{ version: string; build: string } | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const v = (await res.json()) as { version?: unknown; build?: unknown };
    return typeof v.build === 'string' && typeof v.version === 'string' ? { version: v.version, build: v.build } : null;
  } catch {
    return null; // offline or blocked: try again later
  }
}

export function useUpdateAvailable(): { state: UpdateState; later: () => void } {
  const [state, setState] = useState<UpdateState>({ available: false });
  const [snoozedUntil, setSnoozedUntil] = useState(0);

  useEffect(() => {
    if (!import.meta.env.PROD || __APP_BUILD__ === 'dev') return;
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const live = await liveBuild();
      if (!stopped && live && live.build !== __APP_BUILD__) setState({ available: true, version: live.version });
    };
    const onVisible = () => void check();
    const timer = window.setInterval(check, EVERY_MS);
    const first = window.setTimeout(check, 2000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onVisible);
    // a new service worker taking over means a new release is live
    navigator.serviceWorker?.addEventListener('controllerchange', onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.clearTimeout(first);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
      navigator.serviceWorker?.removeEventListener('controllerchange', onVisible);
    };
  }, []);

  // after "Later", ask again once the snooze is over
  const [, tick] = useState(0);
  useEffect(() => {
    if (!snoozedUntil) return;
    const t = window.setTimeout(() => tick((n) => n + 1), Math.max(0, snoozedUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [snoozedUntil]);

  const snoozed = Date.now() < snoozedUntil;
  return {
    state: snoozed ? { available: false } : state,
    later: () => setSnoozedUntil(Date.now() + SNOOZE_MS),
  };
}

/** Loads the new release: installs the new service worker, drops the old app shell, reloads. */
export async function relaunch(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await Promise.race([reg?.update(), new Promise((r) => setTimeout(r, 2500))]);
    // the old saved page must not come back; the next load fetches the new one from the server
    const keys = (await caches?.keys?.()) ?? [];
    await Promise.all(keys.filter((k) => k.startsWith('rupya-shell-')).map((k) => caches.delete(k)));
  } catch {
    // no service worker or cache: a reload is enough
  }
  window.location.reload();
}
