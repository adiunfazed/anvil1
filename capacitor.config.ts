import type { CapacitorConfig } from '@capacitor/cli';

// The Android app: the same web build (dist/), bundled inside the APK and served from
// https://localhost. Built and published by .github/workflows/android.yml.
const config: CapacitorConfig = {
  appId: 'in.anvilapp.app',
  appName: 'ANVIL',
  webDir: 'dist',
  backgroundColor: '#000000',
  android: { allowMixedContent: false, captureInput: true, webContentsDebuggingEnabled: false },
  server: { androidScheme: 'https' },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_anvil', iconColor: '#FF5B1F' },
    // only Google sign-in is used; the other providers' SDKs are left out of the APK
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false }, logLevel: 1 },
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
  },
};
export default config;
