/**
 * The Android app (Capacitor). Everything here is a no-op on the web.
 *
 *  - Google sign-in: Google blocks its sign-in page inside app WebViews, so the APK signs in
 *    with the phone's own Google account picker and hands the ID token to Firebase.
 *  - Reminders: scheduled on the phone itself (no server, works offline).
 *  - Updates: the APK checks GitHub Releases for a newer version and offers the download.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { APP_VERSION, cmpVersion } from '../lib/version';
import { planReminders, type Slot } from '../lib/remindPlan';

export const isNative = Capacitor.isNativePlatform();

const env = import.meta.env as Record<string, string | undefined>;
/** owner/repo that publishes the APK (GitHub Releases). Must be a public repo. */
const REPO = (env.VITE_APK_REPO || '').trim();
export const APK_URL = env.VITE_APK_URL || (REPO ? `https://github.com/${REPO}/releases/latest/download/ANVIL.apk` : '');

/** Show "Get the Android app" on Android phones using the website. */
export function canOfferApk(): boolean {
  return !isNative && !!APK_URL && /Android/i.test(navigator.userAgent);
}

export async function openExternal(url: string): Promise<void> {
  if (!isNative) {
    location.href = url;
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}

// ---------- Google sign-in ----------

let socialReady: Promise<void> | null = null;
/** Returns a Google ID token from the phone's account picker, or null if the user backed out. */
export async function nativeGoogleIdToken(): Promise<string | null> {
  const clientId = env.VITE_GOOGLE_WEB_CLIENT_ID;
  if (!clientId) throw new Error('Google sign-in isn’t set up in this app build: the VITE_GOOGLE_WEB_CLIENT_ID GitHub secret is missing. Use email for now.');
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  // stock BridgeActivity: no custom scopes (email and profile come by default; passing any
  // scopes makes Android reject the login) and skip the extra authorise step, which can hang
  socialReady ??= SocialLogin.initialize({ google: { webClientId: clientId, skipAuthOnlyAuthorizationAfterSignIn: true } as any });
  try {
    await socialReady;
  } catch (e) {
    socialReady = null;
    throw e;
  }
  try {
    const r: any = await SocialLogin.login({ provider: 'google', options: {} as any });
    const token = r?.result?.idToken ?? null;
    if (!token) throw new Error('Google didn’t return a sign-in token. Try again.');
    return token;
  } catch (e: any) {
    const m = String(e?.message ?? e);
    if (/cancel/i.test(m) && !/28444|developer console/i.test(m)) return null;
    throw new Error(nativeGoogleError(m));
  }
}

/** Plain words for Android's Google sign-in errors. */
export function nativeGoogleError(m: string): string {
  if (/28444|developer console|\b10\b|DEVELOPER_ERROR/i.test(m)) return 'Google sign-in isn’t linked to this app yet. In Firebase, add the app’s SHA-1 and SHA-256 fingerprints (PUBLISH.md, step 2), wait 5 minutes, then try again.';
  if (/no credential|NoCredential/i.test(m)) return 'No Google account on this phone. Add one in Settings → Accounts, or sign in with email.';
  if (/network|timeout|offline/i.test(m)) return 'No connection. Try again when you’re online.';
  return `Google sign-in failed: ${m.slice(0, 140)}`;
}

export async function nativeGoogleSignOut(): Promise<void> {
  if (!isNative || !socialReady) return;
  try {
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    await SocialLogin.logout({ provider: 'google' });
  } catch {}
}

// ---------- reminders (scheduled on the phone) ----------

const DAYS_AHEAD = 28; // refreshed every time the app opens or the plan changes
const BASE_ID = 7100;

/** Ask for notification permission. Returns false if the user refused. */
export async function nativeNotifyPermission(): Promise<boolean> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}

/**
 * Replace this phone's training reminders: up to 2 daily times. A time set to ring as an alarm
 * goes to the native alarm engine; the others are notifications. Pass on=false to clear all.
 */
export async function nativeScheduleReminders(o: { on: boolean; slots: Slot[]; days: boolean[]; names: (string | null)[]; skipToday: boolean; sound: string }): Promise<void> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) => n.id >= BASE_ID && n.id < BASE_ID + 100);
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  const plan = o.on ? planReminders({ slots: o.slots, days: o.days, names: o.names, skipToday: o.skipToday, now: new Date(), daysAhead: DAYS_AHEAD }) : [];
  const { setNativeAlarms } = await import('./alarms');
  const alarms = plan.filter((p) => o.slots[p.slot]?.alarm && p.day < 14).map((p) => ({ id: 1 + p.slot * 50 + p.day, at: p.at.getTime(), title: p.title, body: p.body }));
  await setNativeAlarms(alarms, o.sound);
  const notes = plan.filter((p) => !o.slots[p.slot]?.alarm);
  if (!notes.length) return;
  await LocalNotifications.createChannel({ id: 'reminders', name: 'Training reminders', importance: 4, vibration: true }).catch(() => {});
  await LocalNotifications.schedule({
    notifications: notes.map((p) => ({
      id: BASE_ID + p.slot * 50 + p.day,
      channelId: 'reminders',
      title: p.title,
      body: p.body,
      schedule: { at: p.at, allowWhileIdle: true },
      smallIcon: 'ic_stat_anvil',
      iconColor: '#FF5B1F',
      extra: { go: 'start' },
    })),
  });
}

/**
 * The weekly recap notification: this Sunday at 7 pm, with the week so far. Replaced each time
 * training changes. Never asks for permission itself (reminders do); does nothing without it.
 */
const RECAP_ID = 7290;
export async function nativeScheduleRecap(r: { at: Date; body: string } | null): Promise<void> {
  if (!isNative) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
  await LocalNotifications.cancel({ notifications: [{ id: RECAP_ID }] }).catch(() => {});
  if (!r || r.at.getTime() <= Date.now() + 60000) return;
  await LocalNotifications.createChannel({ id: 'reminders', name: 'Training reminders', importance: 4, vibration: true }).catch(() => {});
  await LocalNotifications.schedule({
    notifications: [{ id: RECAP_ID, channelId: 'reminders', title: 'Your week is in', body: r.body, schedule: { at: r.at, allowWhileIdle: true }, smallIcon: 'ic_stat_anvil', iconColor: '#FF5B1F' }],
  });
}

/** Tapping a reminder opens today's workout. */
export function onReminderTap(go: (where: string) => void): void {
  if (!isNative) return;
  void import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
    LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const w = a.notification?.extra?.go;
      if (typeof w === 'string') go(w);
    }),
  );
}

// ---------- updates (APK) ----------

export interface AppUpdate {
  version: string;
  url: string;
  notes: string;
}
let update: AppUpdate | null = null;
const uls = new Set<() => void>();
export const useAppUpdate = () =>
  useSyncExternalStore(
    (l) => (uls.add(l), () => uls.delete(l)),
    () => update,
  );
export function dismissAppUpdate() {
  try {
    if (update) localStorage.setItem('anvil:skipUpdate', update.version);
  } catch {}
  update = null;
  uls.forEach((l) => l());
}

const AnvilUpdate = registerPlugin<{
  install(o: { url: string; version: string }): Promise<void>;
  addListener(e: 'progress', f: (d: { percent: number }) => void): Promise<{ remove: () => Promise<void> }>;
}>('AnvilUpdate');

/**
 * Download the new APK inside the app and open Android's "Update" prompt (keeps all data).
 * Resolves 'opened' when the installer is showing, 'permission' when Android first needs
 * "Allow from this source" (Settings opens; tap Update again), or throws on a failed download.
 */
export async function installUpdate(url: string, version: string, onProgress: (p: number) => void): Promise<'opened' | 'permission'> {
  const sub = await AnvilUpdate.addListener('progress', (d) => onProgress(d.percent));
  try {
    await AnvilUpdate.install({ url, version });
    return 'opened';
  } catch (e: any) {
    if (e?.code === 'permission') return 'permission';
    throw e;
  } finally {
    void sub.remove();
  }
}

let lastCheck = 0;
async function checkUpdate(force = false) {
  if (!isNative || !REPO || !navigator.onLine) return;
  if (!force && Date.now() - lastCheck < 3 * 3600000) return;
  lastCheck = Date.now();
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const v = String(j.tag_name ?? '').replace(/^v/, '');
    const asset = (j.assets ?? []).find((a: any) => typeof a?.name === 'string' && a.name.endsWith('.apk'));
    const url = asset?.browser_download_url;
    // only ever download from GitHub itself
    if (!v || typeof url !== 'string' || !/^https:\/\/github\.com\//.test(url)) return;
    if (cmpVersion(v, APP_VERSION) <= 0) return;
    let skipped = '';
    try {
      skipped = localStorage.getItem('anvil:skipUpdate') ?? '';
    } catch {}
    if (skipped === v && !force) return;
    update = { version: v, url, notes: String(j.body ?? '').slice(0, 600) };
    uls.forEach((l) => l());
  } catch {}
}

if (isNative && typeof window !== 'undefined') {
  setTimeout(() => void checkUpdate(true), 4000);
  void import('@capacitor/app').then(({ App }) => App.addListener('resume', () => void checkUpdate()));
}
