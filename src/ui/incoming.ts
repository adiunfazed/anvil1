/**
 * Things the app is opened WITH: a shared workout link (#w=…) or a home-screen shortcut (?go=…).
 * They're read once at launch, the address is cleaned (so a reload doesn't repeat them), and they
 * wait until the app is ready (after onboarding or sign-in for a new user) to be acted on.
 */
import { useSyncExternalStore } from 'react';
import { codeFromHash } from '../lib/shareWorkout';

export type Go = 'start' | 'food' | 'water' | 'steps' | 'run';
const GO: Go[] = ['start', 'food', 'water', 'steps', 'run'];
const KEY = 'anvil:incoming';
const TTL = 864e5; // a link opened yesterday and never finished is stale

interface Pending {
  share?: string;
  go?: Go;
  at: number;
}

let pending: Pending | null = load();
const ls = new Set<() => void>();

function load(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return p && typeof p.at === 'number' && Date.now() - p.at < TTL ? p : null;
  } catch {
    return null;
  }
}
function save(p: Pending | null) {
  pending = p && (p.share || p.go) ? p : null;
  try {
    if (pending) localStorage.setItem(KEY, JSON.stringify(pending));
    else localStorage.removeItem(KEY);
  } catch {}
  for (const l of ls) l();
}

/** Read the address. Call before the app renders, and again when the hash changes. */
export function captureIncoming() {
  try {
    const share = codeFromHash(location.hash);
    const go = new URLSearchParams(location.search).get('go') as Go | null;
    // shortcuts come from the home-screen icon, which opens the installed app; the same address
    // opened from a link on some web page is ignored, so no other site can log water or start a workout
    const installed = matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    const isGo = !!go && GO.includes(go) && installed;
    if (!share && !isGo && !go && !location.hash.startsWith('#w=')) return;
    // only the newest thing opened counts (an ignored ?go= link leaves anything waiting alone)
    if (share || isGo) save({ share: share ?? undefined, go: isGo ? go! : undefined, at: Date.now() });
    history.replaceState(history.state, '', location.pathname);
  } catch {}
}

export function usePending(): Pending | null {
  return useSyncExternalStore(
    (l) => (ls.add(l), () => ls.delete(l)),
    () => pending,
  );
}

/** Open something from inside the app (a tapped reminder in the Android app). */
export function queueGo(go: Go) {
  if (GO.includes(go)) save({ ...(pending ?? {}), go, at: Date.now() });
}

/** Hand over (and forget) what's waiting. */
export function takeShare(): string | null {
  const s = pending?.share ?? null;
  if (s) save({ ...pending!, share: undefined });
  return s;
}
export function takeGo(): Go | null {
  const g = pending?.go ?? null;
  if (g) save({ ...pending!, go: undefined });
  return g;
}
