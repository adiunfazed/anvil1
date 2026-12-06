# ANVIL for Android (APK)

> Step-by-step publishing (first time and every update): see **PUBLISH.md**.

The APK is the same web app, bundled with Capacitor (`android/`). GitHub builds it, signs it and
publishes it on every version bump, so there is nothing to build on your computer.

## How updates reach people
1. Bump `version` in `package.json` **and** `src/lib/version.ts`, then push to `main`.
2. Render redeploys the website. Open web apps show "Update available → Relaunch".
3. GitHub Actions (`.github/workflows/android.yml`) builds `ANVIL.apk` and publishes release `vX.Y.Z`.
4. Open Android apps check GitHub Releases on launch and every time they come back to the front
   (at most every 3 hours). When a newer version is out, they show **"ANVIL X.Y.Z is ready → Update"**.
   Tapping it downloads the APK, and Android asks to install it over the current app. Data stays.

The website shows **"Get the Android app"** (You tab) on Android phones, which always downloads the latest APK.

## One-time setup (about 15 minutes)

**1. GitHub repo**
- The repo must be **public**, so phones can download the APK without a GitHub login.
  (Your secrets stay secret: they live in GitHub Secrets, never in the code.)
- Add to your `.gitignore`: `*.jks`, `*.keystore`, `ANVIL_KEYSTORE_B64.txt`.

**2. GitHub Secrets** (repo → Settings → Secrets and variables → Actions)
- Signing: copy the 4 values from `anvil-android-secrets/SECRETS_README.txt`
  (`ANVIL_KEYSTORE_B64`, `ANVIL_KEYSTORE_PASSWORD`, `ANVIL_KEY_ALIAS`, `ANVIL_KEY_PASSWORD`).
- App config: the same values you gave Render: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
  `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`,
  `VITE_FIREBASE_APP_ID`, `VITE_COACH_ENDPOINT`, plus `VITE_APPCHECK_SITE_KEY` if you use App Check.
- `VITE_GOOGLE_WEB_CLIENT_ID`: Firebase → Authentication → Sign-in method → Google →
  Web SDK configuration → **Web client ID**.

**3. Firebase**
- Project settings → Your apps → **Add app → Android**. Package name: `in.anvilapp.app`.
- Add both fingerprints (SHA-1 and SHA-256) from `SECRETS_README.txt`. This is what lets Google
  sign-in work inside the app. You don't need to download `google-services.json`.
- Authentication → Settings → Authorized domains: make sure `localhost` is listed (it is by default).
- If you use App Check (reCAPTCHA Enterprise): add `localhost` to the key's allowed domains.

**4. Render**: add env var `VITE_APK_REPO` = `yourname/your-repo` (this shows the download button).

**5. Spotr worker**: redeploy `coach-worker/worker.js` (it now accepts the app's own origin,
`https://localhost`; every request still needs a signed-in user's token).

**6. First build**: push to `main` (or Actions → Android APK → Run workflow). When the run finishes,
the release appears under Releases with `ANVIL.apk`.

## What works differently in the app
- **Reminders** are scheduled on the phone itself: no server, and they work offline and after a
  restart. The app tops up the next 4 weeks every time it opens, names each day's workout, and skips
  today once you've trained. Android asks to allow notifications the first time.
- **Google sign-in** uses the phone's own account picker (Google blocks its web sign-in page inside apps).
  Email sign-in works the same as on the web.
- **Camera** (Hands-free, scans): Android asks for camera permission the first time.
- **Steps** use the phone's built-in pedometer: Android `TYPE_STEP_COUNTER` and iOS Core Motion
  `CMPedometer`. No Health Connect, Apple Health app, account, or manual sync is required. Android
  asks for Physical activity permission once; iPhone asks for Motion & Fitness access. Android keeps
  one silent, low-priority notification while background counting is enabled because the sensor
  must remain continuously registered. Counts are stored locally. The sensor may be unavailable on
  some devices, and hardware/firmware counting can differ between manufacturers.

- **Runs** use GPS in a foreground service (location type) only between Start and Finish, so they
  keep going with the screen off. RunTrack.java waits for a precise lock, smooths fixes (Kalman),
  ignores jumps, adds a point only after a 12 m gap, and counts distance only while steps AND GPS
  speed show movement (at most 2.2 m a step). Android asks for location and physical activity.
- **Back button**: closes the open sheet. On the Train tab, pressing back again leaves the app.
- No service worker: the app's files are inside the APK, and updates come as a new APK.

## Keep the signing key safe
`anvil-release.jks` and its password sign every update. If it's lost, installed apps can't be
updated (people would have to uninstall and reinstall). Keep 2 private backups. Never commit it.

## Food scanner updates (6.25.0)
- The Spotr vision prompt now explicitly covers regional Indian home cooking and avoids collapsing identifiable sabzis into generic mixed vegetables.
- Added 42 regional dish references and search aliases, including selected Hindi, Gujarati, Bengali, Telugu, Tamil and Malayalam spellings. Values are typical recipe estimates, not exact household recipes.
- Food photo estimates still depend on visible ingredients and portion cues; oil, recipe variation and hidden ingredients cannot be measured precisely from a photo.
