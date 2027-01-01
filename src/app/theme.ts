import { useCallback, useEffect, useState } from 'react';

/**
 * Appearance preference. Stored per device (it's a display setting, not
 * business data). index.html applies it before first paint to avoid a flash.
 */
export type ThemePreference = 'light' | 'dark' | 'system';
const KEY = 'rupya-theme';
const THEME_COLORS = { light: '#f2f2f7', dark: '#000000' } as const;

export function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
}

function systemTheme(): 'light' | 'dark' {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(pref: ThemePreference): 'light' | 'dark' {
  const resolved = pref === 'system' ? systemTheme() : pref;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved]);
  return resolved;
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference);
  const [resolved, setResolved] = useState<'light' | 'dark'>(() => applyTheme(readPreference()));

  const setPreference = useCallback((pref: ThemePreference) => {
    try {
      localStorage.setItem(KEY, pref);
    } catch {
      // Private mode: still applies for this session.
    }
    setPreferenceState(pref);
    setResolved(applyTheme(pref));
  }, []);

  // Follow the device when set to "system".
  useEffect(() => {
    if (preference !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setResolved(applyTheme('system'));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  return { preference, resolved, setPreference };
}

/** Call once at startup so "system" follows the device even before Settings is opened. */
export function initTheme(): void {
  const pref = readPreference();
  applyTheme(pref);
  if (pref === 'system' && window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (readPreference() === 'system') applyTheme('system');
    });
  }
}
