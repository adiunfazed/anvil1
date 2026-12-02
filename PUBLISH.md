# Publish ANVIL: website and Android APK

Do this once, in order. After that, every update is just steps 7–8.

## 1. Put the code on GitHub
1. github.com → **New repository** → name `anvil` → **Public** → Create.
   (Public is needed so phones can download the APK. Secrets never go in the code.)
2. On the new repo page: **uploading an existing file** → drag in everything inside the `anvil` folder from the zip
   (including the hidden `.github` folder; if your computer hides it, use GitHub Desktop or `git push`).
3. Make sure your `.gitignore` contains: `node_modules`, `dist`, `.env.local`, `*.jks`, `ANVIL_KEYSTORE_B64.txt`.
   **Never upload** `anvil-release.jks`, `ANVIL_KEYSTORE_B64.txt` or `SECRETS_README.txt`.

## 2. Firebase (5 minutes)
1. **Firestore → Rules** → paste the whole `firestore.rules` file → **Publish**. (Required: admin safety and account deletion depend on it.)
2. **Project settings → Your apps → Add app → Android** → package name `in.anvilapp.app` → Register.
   Then **Add fingerprint** twice: the SHA-1 and SHA-256 from `SECRETS_README.txt`. Skip the google-services.json download.
3. **Authentication → Sign-in method → Google** → open it → copy the **Web client ID** (for step 4).
4. **Authentication → Settings → Authorized domains**: your Render address and `localhost` are listed.

## 3. Render (website)
Render → your ANVIL service → **Environment** → add `VITE_APK_REPO` = `yourname/anvil` → **Save, rebuild and deploy**.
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
About 6–8 minutes later: repo → **Releases** → `ANVIL 6.10.0` with **ANVIL.apk**.

Install on a phone: open your website in Chrome → You → **Get the Android app** → Download → open the file →
allow "Install unknown apps" for Chrome if asked → **Install**.
If the run fails, open it in Actions, read the red step, and send me the error text.

## 7. Release an update
1. Bump the version in **both** `package.json` and `src/lib/version.ts` (for example `6.10.0` → `6.11.0`).
2. Add the new version **at the top** of `src/lib/changelog.ts` with 2–4 short points. This is the "What's new" window people see after updating (a test fails if you forget).
3. Push to `main`.

## 8. What happens next (automatic)
- Render rebuilds the site; open web apps show **Update available → Relaunch**.
- GitHub builds and publishes the new APK; the Android app shows **"ANVIL x.y.z is ready → Update"** → download → Install.
- After updating, both show **What's new** once, then the app carries on as normal.

## Legal checklist (before going public)
- **Contact email** in `public/legal/privacy.html` and `terms.html` is `unfazed.adibiz@gmail.com`. Change it there if you want a different support address. Add your legal name or company name next to "ANVIL" in both files once you have one.
- **Before payments:** have a lawyer read the Privacy Policy and Terms (especially refunds, taxes/GST invoices and India's DPDP Act rules), and register with your payment provider using your legal name.
- **Names:** search the trademark registry (ipindia.gov.in) and the Play Store for "ANVIL" and "Spotr" in fitness apps before spending on marketing. Rename now if there's a clash; it's cheap today and expensive later.
- **Google Play later:** needs the Play developer account, the privacy policy URL (`https://your-site/legal/privacy.html`), the Data safety form (answer it from section 2–5 of the privacy policy), account-deletion URL (same page, section 7), and Play Billing for subscriptions bought inside the Play version.
