/**
 * The chosen look, kept on this device (localStorage) so it is there before the first frame on
 * every launch. The light/dark base also goes into the synced settings, as it always has, so a
 * new device starts on the right side. Applying writes CSS variables and data attributes onto
 * <html>; nothing in React re-renders because of a theme change.
 */
import { useSyncExternalStore } from 'react';
import { saveSettings } from './store';
import { DEFAULT_APPEARANCE, normaliseAppearance, resolve, type Appearance, type Resolved } from '../lib/appearance';

const KEY = 'anvil:appearance';
const LOOK = 'anvil:look'; // the resolved variables and attributes, read by index.html before first paint

const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;
export const systemDark = () => mq?.matches ?? true;

function read(): Appearance {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw) return normaliseAppearance(raw);
    // before the studio existed: the old light/dark choice
    const old = localStorage.getItem('anvil:theme');
    return { ...DEFAULT_APPEARANCE, theme: old === 'light' ? 'light' : 'dark' };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

let current: Appearance = read();
const ls = new Set<() => void>();

const STYLE_KEYS = new Set<string>();
/** Put a look on an element: the page (<html>) or the studio's preview box. */
export function wear(el: HTMLElement, r: Resolved) {
  for (const k of STYLE_KEYS) if (!(k in r.vars)) el.style.removeProperty(k);
  for (const [k, v] of Object.entries(r.vars)) {
    el.style.setProperty(k, v);
    STYLE_KEYS.add(k);
  }
  for (const [k, v] of Object.entries(r.attrs)) el.setAttribute(k, v);
}

function applyToPage(animate: boolean) {
  const html = document.documentElement;
  const r = resolve(current, systemDark());
  // a short colour cross-fade, skipped on first paint and when motion is reduced
  const fade = animate && !current.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (fade) html.classList.add('theme-fade');
  wear(html, r);
  try {
    localStorage.setItem(LOOK, JSON.stringify(r));
    localStorage.setItem('anvil:theme', r.base);
  } catch {}
  const g = r.vars['--ground'].split(' ').join(',');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${g})`);
  if (fade) setTimeout(() => html.classList.remove('theme-fade'), 320);
}

export function getAppearance() {
  return current;
}

export function setAppearance(a: Appearance) {
  current = normaliseAppearance(a);
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
  applyToPage(true);
  for (const l of ls) l();
}

/** Called once at start-up. Follows the phone's light/dark when the theme is System. */
let started = false;
export function startAppearance() {
  if (started) return;
  started = true;
  applyToPage(false);
  mq?.addEventListener?.('change', () => current.theme === 'system' && applyToPage(true));
}

/** The synced light/dark setting changed (onboarding, another device): follow it on the basic themes. */
export function followBase(base: 'light' | 'dark') {
  if ((current.theme === 'light' || current.theme === 'dark') && current.theme !== base) setAppearance({ ...current, theme: base });
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => current,
  );
}

const same = (a: Appearance, b: Appearance) => a.theme === b.theme && a.style === b.style && a.reduceMotion === b.reduceMotion && a.toggle === b.toggle;

/** Apply a look and save it to your account too, so your other devices pick it up. */
export function saveLook(a: Appearance) {
  setAppearance(a);
  saveSettings({ theme: resolve(current, systemDark()).base, appearance: current });
}

/** The account's look arrived (sign-in on a new device, a change elsewhere): wear it. */
export function adoptLook(a: Appearance | null) {
  if (a && !same(a, current)) setAppearance(a);
}
