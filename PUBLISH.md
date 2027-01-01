# Publish ANVIL: website and Android APK

Your existing repository is `adiunfazed/anvil1`. Keep using it: the same Android signing key must be used for every APK update.

## 1. Put the code on GitHub
1. Open `https://github.com/adiunfazed/anvil1`. It must remain **Public** so phones can download releases without a GitHub login.
2. Upload the contents of this ZIP to the repository root, replacing the existing files. Include the hidden `.github` folder and `.github/workflows/android.yml`; do not upload the ZIP as a nested folder.
3. The ZIP includes a root `.gitignore`. Never upload a keystore, password file, `.env` file or any GitHub secret. The existing GitHub Actions secrets remain stored in GitHub and are not replaced by this ZIP.

## 2. Firebase (5 minutes)
1. **Firestore → Rules** → paste the whole `firestore.rules` file → **Publish**. (Required: admin safety and account deletion depend on it.)
2. **Project settings → Your apps → Add app → Android** → package name `in.anvilapp.app` → Register.
   Then **Add fingerprint** twice: the SHA-1 and SHA-256 from `SECRETS_README.txt`. Skip the google-services.json download.
3. **Authentication → Sign-in method → Google** → open it → copy the **Web client ID** (for step 4).
4. **Authentication → Settings → Authorized domains**: your Render address and `localhost` are listed.

## 3. Render (website)
Render → your ANVIL service → **Environment** → add `VITE_APK_REPO` = `adiunfazed/anvil1` → **Save, rebuild and deploy**.
(New service? **New → Blueprint** → pick the repo; `render.yaml` sets everything up, then add the env values it asks for.)

## 4. GitHub secrets (for the APK)
Repo → **Settings → Secrets and variables → Actions → New repository secret**. Add each:

| Name | Value |
|---|---|
| `ANVIL_KEYSTORE_B64` | the whole text of `ANVIL_KEYSTORE_B64.txt` |
| `ANVIL_KEYSTORE_PASSWORD` | from `SECRETS_README.txt` |
| `ANVIL_KEY_ALIAS` | `anvil` |
| `ANVIL_KEY_PASSWORD` | from `SECRETS_README.txt` |
| `VITE_GOOGLE_WEB_CLIENT_ID` | the Web client ID from Firebase (step 2.3) |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_COACH_ENDPOINT` | the same values you gave Render |
| `VITE_APPCHECK_SITE_KEY` | only if you use App Check (then also add `localhost` to that reCAPTCHA key's domains) |

## 5. Spotr server
Cloudflare → your worker → **Edit code** → paste the new `coach-worker/worker.js` → **Deploy**.

## 6. Build the APK
Repo → **Actions** → **Android APK** → **Run workflow** (it also runs by itself on every push to `main`).
About 6–8 minutes later: repo → **Releases** → `ANVIL 6.25.0` with the signed **ANVIL.apk** asset. The workflow also runs automatically on pushes to `main` when the version has not already been released.

Install on a phone: open your website in Chrome → You → **Get the Android app** → Download → open the file →
allow "Install unknown apps" for Chrome if asked → **Install**.
If the run fails, open it in Actions, read the red step, and send me the error text.

## 7. Release an update
1. Bump the version in **both** `package.json` and `src/lib/version.ts` (increment the current version, e.g. `6.25.0` → `6.25.1`).
2. Add the new version **at the top** of `src/lib/changelog.ts` with 2–4 short points. This is the "What's new" window people see after updating (a test fails if you forget).
3. Push to `main`. GitHub Actions installs dependencies, runs tests and the production build, signs the APK with the existing keystore, creates the matching `vX.Y.Z` GitHub Release and uploads `ANVIL.apk`. Do not change or regenerate the signing keystore between releases.

## 8. What happens next (automatic)
- Render rebuilds the site; open web apps show **Update available → Relaunch**.
- GitHub builds and publishes the new APK; the Android app shows **"ANVIL x.y.z is ready → Update"** → download → Install.
- After updating, both show **What's new** once, then the app carries on as normal.

## Legal checklist (before going public)
- **Contact email** in `public/legal/privacy.html` and `terms.html` is `unfazed.adibiz@gmail.com`. Change it there if you want a different support address. Add your legal name or company name next to "ANVIL" in both files once you have one.
- **Before payments:** have a lawyer read the Privacy Policy and Terms (especially refunds, taxes/GST invoices and India's DPDP Act rules), and register with your payment provider using your legal name.
- **Names:** search the trademark registry (ipindia.gov.in) and the Play Store for "ANVIL" and "Spotr" in fitness apps before spending on marketing. Rename now if there's a clash; it's cheap today and expensive later.
- **Google Play later:** needs the Play developer account, the privacy policy URL (`https://your-site/legal/privacy.html`), the Data safety form (answer it from section 2–5 of the privacy policy), account-deletion URL (same page, section 7), and Play Billing for subscriptions bought inside the Play version.


## iOS native build

Steps use the built-in Core Motion pedometer on iPhone; no HealthKit entitlement or Apple Health
read permission is required. Android keeps a silent low-priority foreground notification while
background counting is enabled; this is required because Android stops the step-counter sensor
when the app unregisters from it. Generate the iOS project on a Mac, then run:

```bash
npm install
npx cap add ios
npm run cap:sync:ios
npx cap open ios
```

The sync script adds `NSMotionUsageDescription` and `NSPhotoLibraryAddUsageDescription` to the generated app Info.plist. The latter is used only when a user chooses to save a workout card to Photos.
Build and sign the iOS app in Xcode. The repository's current GitHub Actions workflow publishes
Android APKs only; iOS distribution requires an Apple Developer account and an Xcode archive.

The pedometer reads hardware-generated counts. Accuracy and background behavior depend on the
phone's sensor and operating-system implementation; ANVIL cannot promise identical totals to
every manufacturer's proprietary fitness dashboard. Devices without a step-counting sensor are
shown as unsupported rather than displaying fabricated totals.

## Food scanner update (6.25.0)
Deploy the updated `coach-worker/worker.js` to Cloudflare as well as the app. The larger regional food reference table is bundled in the app for search and in the worker for scan nutrition references. If only the APK/site is updated, photo-scan behavior on the old worker will not change.


### v6.26.0 Run tracking fix
Upload the full v6.26.0 ZIP contents to the repository root and let the existing Android workflow build/sign the APK. This release changes native Android Java files as well as the web UI, so install the newly built APK to test it; a web-only refresh is not sufficient.
