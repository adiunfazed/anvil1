/**
 * "What's new", shown once after an update (web relaunch or a new APK). Newest first. Keep each
 * point short and in the user's words: what they can do now, not how it was built.
 */
export interface Release {
  version: string;
  points: { title: string; text: string }[];
}

export const CHANGELOG: Release[] = [
  {
    version: '6.10.0',
    points: [
      { title: 'A new tab bar', text: 'A floating glass bar with a sliding highlight, and page titles that stay in view as you scroll.' },
      { title: 'What’s new, every update', text: 'This window shows what changed each time ANVIL updates.' },
      { title: 'Your data, your call', text: 'Delete your account and its cloud data any time from You → Your data.' },
      { title: 'Privacy and terms', text: 'Read exactly what’s stored and where, in plain words, from the You tab.' },
    ],
  },
  {
    version: '6.9.0',
    points: [
      { title: 'ANVIL for Android', text: 'Install the app for reminders that always arrive and one-tap updates.' },
      { title: 'A calmer, glassier look', text: 'Sheets and bars are frosted glass, with smoother motion.' },
      { title: 'Safer admin', text: 'Admin access now works only through Google sign-in.' },
    ],
  },
];

/** Releases newer than `seen` and up to `current`, newest first (at most 3, so it stays short). */
export function releasesSince(seen: string, current: string, cmp: (a: string, b: string) => number): Release[] {
  return CHANGELOG.filter((r) => cmp(r.version, seen) > 0 && cmp(r.version, current) <= 0).slice(0, 3);
}
