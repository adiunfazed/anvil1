# Rupya — setup & publishing, click by click

About 40 minutes. You need: a Google account (Gmail), a GitHub account (free), a Render account (free — you can sign in with GitHub).

**Bold text** = the exact words you'll see on the screen. Websites change wording now and then; if a word is slightly different, click the closest match.

```
Your customers' phones/computers ──► Render (shows the website, free, never sleeps)
                                        │
                                        ▼
                                  Firebase (Google sign-in + database, free)
```

Rupya has no server of its own, so there is **nothing to keep awake and no cron job is needed** (see Part F).

---

## Part A — Firebase (15 min)

### A1. Create the project
1. Open **https://console.firebase.google.com** and sign in with your Gmail.
2. Click the button to create a new project (it says **Create a project**, **Get started by setting up a Firebase project**, or **Add project**).
3. In the text box type **Rupya** → tick the terms box if shown → **Continue**.
4. **AI assistance / Gemini in Firebase**: optional — you can leave it off → **Continue**.
5. **Google Analytics**: switch it **off** (Rupya doesn't track anyone).
6. Click **Create project**. Wait ~30 seconds → **Continue**.

You're now on the project home page (**Project Overview**).

### A2. Add the website ("web app") and copy its 6 keys
1. On **Project Overview**, click the round **`</>`** icon (it means **Web**). If you don't see it, click **+ Add app** first, then **`</>`**.
2. **App nickname**: type **Rupya Web**.
3. Leave **Also set up Firebase Hosting for this app** **unticked** (we use Render).
4. Click **Register app**.
5. You'll see code with `const firebaseConfig = { ... }`. Copy these six values into a note — you'll paste them in Part C:

   | In the code | You'll paste it as |
   |---|---|
   | `apiKey` | `VITE_FIREBASE_API_KEY` |
   | `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `VITE_FIREBASE_PROJECT_ID` |
   | `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET` |
   | `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
   | `appId` | `VITE_FIREBASE_APP_ID` |

   Copy only the text **inside the quotes**. These are not passwords; they just tell the website which Firebase project to use.
6. Click **Continue to console**.

*Lost them? Click the ⚙️ gear next to **Project Overview** → **Project settings** → **General** tab → scroll to **Your apps** → **SDK setup and configuration** → **Config**.*

### A3. Turn on "Continue with Google"
1. In the left menu open **Security** → **Authentication**. (Can't see it? Open **All products** or use the search at the top and type "Authentication".)
2. Click **Get started** (only the first time).
3. Open the **Sign-in method** tab → in the list of providers click **Google**.
4. Switch **Enable** on.
5. **Public-facing name for project**: type **Rupya**. **Support email for project**: choose your Gmail.
6. Click **Save**. The list now shows **Enabled** next to Google.

### A4. Create the database
1. Left menu → **Databases & Storage** → **Firestore**.
2. Click **Create database**.
3. If it asks for an edition, choose **Standard edition**. Leave **Database ID** as **(default)**.
4. **Location**: choose **asia-south1 (Mumbai)**. ⚠️ This can't be changed later. → **Next**.
5. Choose **Start in production mode** (or **Production mode**) → **Create**.

### A5. Paste the security rules
1. Still on the Firestore page, open the **Rules** tab.
2. Select everything in the box and delete it.
3. Open the file **`firestore.rules`** (in the rupya folder, and also sent separately) in Notepad/TextEdit, copy **all** of it, paste it into the box.
4. Click **Publish**.

> **Every time `firestore.rules` changes in an update, paste and publish it again** (steps 1–4). The website updates by itself from GitHub; the rules don't. If the app is newer than the rules, saving shows “You don't have permission”.

That's all for Firebase. There's no index to create — Rupya only uses queries that Firestore indexes automatically.

---

## Part B — Put the code on GitHub (10 min)

The easiest way is the free **GitHub Desktop** app (no commands to type).

1. Unzip **rupya.zip**. You get a folder called **rupya**.
2. Install GitHub Desktop from **https://desktop.github.com** and sign in with your GitHub account.
3. In GitHub Desktop: menu **File** → **Add local repository…** → **Choose…** → pick the **rupya** folder → **Add repository**.
   (The folder already contains its history, so GitHub Desktop recognises it straight away.)
4. Click **Publish repository** in the top bar.
5. **Name**: `rupya`. Keep **Keep this code private** ticked → **Publish repository**.
6. On **github.com**, open your new **rupya** repository → **Actions** tab. A check called **CI** starts by itself: it builds the app and runs every security test against a real Firestore test server. After 3–5 minutes it should show a green ✓.
   - Red ✗? Click it, copy the error and send it to me.

After any future change: GitHub Desktop → **Commit to main** → **Push origin**. Render then updates the website by itself.

---

## Part C — Publish on Render (10 min)

1. Open **https://dashboard.render.com** → sign up / sign in with **GitHub**.
2. Click **+ New** → **Blueprint**.
3. If your repository isn't listed, use the option to connect/configure GitHub and give Render access to **rupya**. Then click **Connect** next to **rupya**.
4. **Blueprint Name**: `rupya`. **Branch**: `main`.
5. Render reads the `render.yaml` file and lists one **static site** called **rupya**. If it asks for values for the `VITE_FIREBASE_…` keys, paste the six values from A2. (`VITE_SUPPORT_CONTACT` is optional — e.g. your WhatsApp number.)
6. Click **Deploy Blueprint**. The first build takes 2–4 minutes.
7. If Render did **not** ask for the six keys: open the **rupya** site → **Environment** in its left menu → **Add Environment Variable** for each of the six (Key = right column of the table in A2, Value = what you copied) → **Save, rebuild, and deploy** (or **Save Changes**, then **Manual Deploy** → **Deploy latest commit**).
8. At the top of the site page you'll see its address, like **https://rupya.onrender.com** (or `rupya-xxxx.onrender.com`). Copy the part after `https://`.

*Without Blueprint (only if needed):* **+ New** → **Static Site** → pick **rupya** → **Build Command** `npm ci && npm run build` → **Publish Directory** `dist` → add the six environment variables → **Create Static Site**. Then in the site's **Redirects/Rewrites** settings add a rule: **Source** `/*`, **Destination** `/index.html`, **Action** **Rewrite**.

---

## Part D — Allow sign-in from your Render address (2 min) ⚠️ don't skip

1. Firebase console → **Security** → **Authentication** → **Settings** tab → **Authorized domains**.
2. Click **Add domain** → paste your address without `https://` (e.g. `rupya.onrender.com`) → **Add**.

Without this, sign-in says "This website address is not yet authorised".

---

## Part E — Try it (10 min)

On your phone **and** computer, open your Render address:

- [ ] **Continue with Google** works; the setup questions appear once; after refreshing you land on **Home**.
- [ ] **New Entry** → tap a device (e.g. **Mobile**) → tap a brand chip → type the model → **Save**.
- [ ] Signed in as unfazed.adibiz@gmail.com you see the **Host** tab; with any other account you don't.
- [ ] **New Entry** → **Save** → it appears on the other device within seconds.
- [ ] Open the entry → **Mark as Ready** → **Tell customer it's ready** opens WhatsApp with the customer's first name, device and price. (Test with your own number.)
- [ ] **Customers** tab: the person is there. Tap them → **New Visit** → name and number are filled in; tap a past item → only type the problem.
- [ ] Sign in with a **second Google account** → it sees **none** of the first shop's data.
- [ ] **Settings** → **Appearance** → Light / Dark / Auto.
- [ ] Phone Chrome menu ⋮ → **Add to Home screen** or **Install app** → Rupya opens full-screen with its icon.

All ticked → ready to share. 🚀

---

## Part F — Do I need a cron job to keep Render awake? **No.**

On Render's free plan only **web services** go to sleep after 15 minutes without visitors. Rupya is a **static site** — static sites don't sleep, and its backend (Firebase) is always on. A cron job or uptime pinger would do nothing useful here. (If one day we add a real server — e.g. automatic WhatsApp messages through the official WhatsApp Business Platform — we'll plan that separately.)

---

## Part G — Your private Host dashboard

Nothing to set up. Sign in to your live Rupya with **Continue with Google** using **unfazed.adibiz@gmail.com** and finish the shop setup once. A **Host** tab (👑) appears — only for that account.

- It shows: total users, active today / last 7 days, new users, time spent (today and average per user per day), entries made, WhatsApp messages opened, a 30-day chart, sign-in type / device / shop-type breakdown, and every user with their details and usage. You can **Pause** or **Unpause** any account.
- It never shows any shop's customers or their records.
- **Why nobody else can see it:** the database itself (the security rules you pasted in A5) only allows this when Google's signed sign-in says the account is unfazed.adibiz@gmail.com, verified, and signed in with Google. Signing in by phone, typing that email anywhere, or editing the app can't unlock it. Your email isn't written in the website's code — only an unreadable fingerprint of it — but it *is* in `firestore.rules`, so keep the GitHub repository **private**.
- Numbers start counting from the moment this version is live. Time is counted in whole minutes while the app is open on screen.
- Subscriptions: every user shows **Plan: Free (testing)** for now. When you're ready to charge, tell me and we'll add plans and payments (e.g. Razorpay) — that needs a small server, which we'll plan then.

Host access is intentionally fixed to the verified Google account `unfazed.adibiz@gmail.com`. There is no alternate admin-grant script or custom-claim override.

---

## Part H — Phone number + OTP sign-in (later, needs a card)

Right now Rupya uses **Google sign-in only** — free, unlimited, no card. Phone sign-in is built but **switched off**, because Firebase only sends SMS codes after you add a billing card (Blaze plan). When you have a card: do the steps below, then on Render → rupya → **Environment** set `VITE_ENABLE_PHONE` to `true` → **Save, rebuild, and deploy**. The **Continue with Phone** button then appears.

The **Continue with Phone** button is already built. Firebase only sends SMS codes on its **pay-as-you-go (Blaze)** plan, so it needs a billing account. Until you do this, phone users see "Phone sign-in isn't switched on yet. Please continue with Google." — Google sign-in keeps working.

**What it costs:** Blaze keeps all the free allowances (your database use stays free at this size). You pay only for SMS codes, per message, by country — see **https://firebase.google.com/pricing** (look for "Phone Auth" / SMS). Set a budget alert (step 5) so there are no surprises.

1. **Upgrade the plan:** Firebase console → at the bottom of the left menu next to **Spark**, click **Upgrade** (or ⚙️ → **Usage and billing** → **Details & settings** → **Modify plan**) → choose **Blaze** → **Continue** → create or pick a **Cloud Billing account** (add a card) → **Purchase** / **Link**.
2. **Turn on Phone:** **Security** → **Authentication** → **Sign-in method** tab → **Add new provider** → **Phone** → switch **Enable** on → **Save**.
3. **Allow SMS to India:** **Authentication** → **Settings** tab → **SMS region policy** → **Allow** → tick **India** → **Save**. (New projects allow no countries by default, so this is required.)
4. **Free testing (recommended):** back on **Sign-in method** → **Phone** → **Phone numbers for testing** → add your number with a code, e.g. `+91 98765 43210` → `123456` → **Save**. That number then signs in with that code without sending a real SMS.
5. **Budget alert:** open **https://console.cloud.google.com/billing** → your billing account → **Budgets & alerts** → **Create budget** → amount e.g. ₹500/month → alerts at 50%, 90%, 100% → **Finish**.
6. Make sure your Render address is in **Authorized domains** (Part D). Phone sign-in does **not** work on `localhost` — test it on your Render address.

**How the free 10 a day are protected:** Google doesn't bill the first 10 SMS each day; after that it's about $0.07 per SMS to India. Users stay signed in on their phone, so a code is needed only the first time on each device. The app waits 60 seconds before allowing "Send a new code" and allows at most 3 codes per visit. Firebase's built-in reCAPTCHA blocks bots, and the India-only region policy (step 3) blocks SMS fraud to other countries. Test numbers (step 4) never count.

Each phone number gets its own account. A shop owner who signs in by phone and later by Google gets two separate shops, so tell users to stick to one way.

---

## Optional — run it on your own computer

Install Node.js 24.12 or newer, then in the rupya folder copy `.env.example` to `.env.local`, paste the six keys, and run `npm install` then `npm run dev` → open http://localhost:5173. (`localhost` is already allowed in Firebase.) `npm run dev:demo` shows a labelled demo with sample data and no Firebase.

---

## Troubleshooting

| You see | Do this |
|---|---|
| "Connect Firebase" page | The six keys are missing on Render (Part C step 7), then redeploy. |
| "This website address is not yet authorised" | Part D. |
| "Google sign-in is not enabled" | Part A3. |
| "Phone sign-in isn't switched on yet" | Part H (Blaze plan + Phone provider). |
| "Couldn't check this device" on phone sign-in | Refresh; make sure the address is in Authorized domains (Part D). |
| No Host tab on your account | Sign in with **Google** (not phone) as unfazed.adibiz@gmail.com, and make sure the latest `firestore.rules` is published (A5). |
| "You don't have permission" | The latest `firestore.rules` isn't published (A5 — redo it after every update that changes the rules), or it was pasted into a different project. |
| Sign-in pop-up blocked | Allow pop-ups for your Render address. |
| Old version after an update | Wait for Render to finish deploying; Rupya then shows “Update ready” → **Relaunch** by itself (within 5 minutes, or as soon as you switch back to it). The version is at the bottom of Settings. |

### Before a big public launch
- Have a professional check the Privacy and Terms pages.
- Search the name "Rupya" and the logo on the IP India trademark search.
- Optional: Firebase **App Check** and a Google Cloud **budget alert**.

## Plans and UPI payments (v1.11.0)

How it works:
- **Free trial:** every new shop gets **7 days**, once per Google account (or phone number). The rules write a `trials/{email}` record in the same step as the shop; it can't be deleted, so deleting and re-creating an account doesn't give a second trial. An account that already used its trial starts **locked** (plan `none`) and sees the plans and payment screen.
- **Pricing page:** `https://YOUR-SITE/pricing` — public, for your cold calls and WhatsApp. Picking a plan there is remembered through sign-up, and the payment screen opens for it right after setup.
- **Payment:** the customer pays **7986568659@ptyes** by the QR code or the UPI-app button, then types the 12-digit UTR. It's saved as `payments/{UTR}` with status **pending**. The rules fix the amount to the plan (₹999 / 30 days, ₹2,499 / 90 days, ₹6,999 / lifetime), so a changed price from a browser is refused, and a UTR can only be used once.
- **You approve:** Host → **Subscriptions & Payments** (also in Settings). Check the UTR and amount in your UPI app / bank statement, then **Approve & switch on** (the plan starts at once; days are added to any time left) or **Reject** with a reason the customer sees.
- **By hand:** search any shop → 30 days / 90 days / Lifetime, +7 / +30 days, a custom end date, Revoke, Reactivate, Pause. Every change is written to the **Audit log** in the same step, and can't be edited.
- **Expiry** is enforced by the Firestore rules, not the app: when access ends the shop can't add or change anything; records stay readable (and deletable) by the owner and come back fully on renewal.
- Existing shops keep their current access (older trials keep their 14 days; shops from before plans stay `legacy`, always on).

**Deploy this release (do both, the same day):**
1. Push the release and check the GitHub Actions run is green, including **Firestore Security Rules tests**.
2. Publish the new `firestore.rules` (Firebase Console → Firestore → Rules → paste → Publish, or the CLI command below).

Until the rules are published, payments and the host's Subscriptions screen will show “permission” errors. Once they are published, a browser still running the **old** app version can't create a new shop (the old app doesn't send the city or the trial record); it is offered the update automatically.

**Later — Razorpay:** the payment code keeps “payment submitted” separate from “access given” (`PaymentProvider` in `src/lib/plans.ts`). Razorpay needs a small server (for example a Firebase Cloud Function) that verifies the payment signature with your Razorpay secret and then switches the plan on. The secret must never be in this app.

## “Not Found” after refresh or going back

Rupya is one page: every address (`/settings`, `/entries/…`) must be answered with `index.html`. `render.yaml` sets this up, but only for services created from the Blueprint. Check once in Render → your static site → **Redirects/Rewrites** that this rule exists, and add it if not:

| Source | Destination | Action |
|---|---|---|
| `/*` | `/index.html` | Rewrite |

Since v1.12.0 the app also covers for a missing rule: the service worker opens the app instead of a “Not Found” page, and the build writes `404.html`.

## Publishing Firestore rules after a web release

A Render static-site deployment does not publish Firestore rules. From this project directory, sign in with Firebase CLI and deploy to the exact Firebase project configured in Render (`VITE_FIREBASE_PROJECT_ID`):

```bash
firebase login
firebase deploy --only firestore:rules,firestore:indexes --project YOUR_FIREBASE_PROJECT_ID
```

Do not use a guessed project ID. Confirm it in Firebase Console → Project settings and compare it with Render's `VITE_FIREBASE_PROJECT_ID`.

## Status links (v1.10.0) — publish the rules once

Status links need the `track` section of `firestore.rules`. Until it's published, the app works exactly as before and simply doesn't offer status links (the host sees a note on each entry page).

1. Push the release to GitHub and open the **Actions** tab: the **Firestore Security Rules tests** step must be green.
2. Firebase Console → **Firestore Database** → **Rules** → paste the whole new `firestore.rules` → **Publish** (or use the CLI command above).
3. Open Rupya: open entries get their links within a few seconds. Open any In Progress entry → **Status link** → copy, and open it in a private window to see what the customer sees.
