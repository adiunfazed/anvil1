<p align="center"><img src="brand/rupya-mark.svg" width="88" alt="Rupya logo"></p>

# Rupya

A mobile-first, installable web app for small electronics and watch service shops. Record customers and the items you receive, move each item through **In Progress → Ready → Delivered**, and message customers on WhatsApp when it's ready.

**➡️ Setup and publishing, step by step: [SETUP.md](SETUP.md)**

**Stack:** React 19 + TypeScript (Vite) · Firebase Authentication (Google) · Cloud Firestore + Security Rules · Render static hosting · PWA. No server of our own, no paid plan required.

---

## Status

| Area | State |
|---|---|
| App: sign-in, onboarding, entries (add/view/edit/status/delete), history, search & filters, WhatsApp, Settings, admin, privacy/terms, PWA | ✅ Built |
| Light and dark themes (+ match device) | ✅ Built, checked on desktop and mobile |
| Unit tests (phones, WhatsApp links & messages, IDs, validation, search, customers, devices, Nova, voice, hearing, status links, money format, morning brief, plans) | ✅ 174 passing on Node 24 (v1.11.0) |
| Every button and link incl. phone sign-in and Host, both themes, desktop + phone | ✅ 412 automated checks passing with Nova on (demo mode), plus Nova's own checks |
| Nova helper: tour, tips, panel, reactions, stepping aside, drag, hide/show | ✅ Checked on phone and computer, light and dark |
| Nova's understanding (English, Hindi, Hinglish: adding with follow-up questions, status, payments, edits, deletes, customers, lists, settings, memory) | ✅ 53 unit tests in `src/nova/agent.test.ts` and `nova.test.ts` |
| Nova chat in the browser: typed Hinglish entry, Hindi voice (stand-in recogniser), confirm, memory, New chat, changes reach the app | ✅ `tests/e2e/nova_check.py`, 34 checks × light/dark |
| Type and feel: Geist + Mona Sans self-hosted (precached for offline), press spring, 44px tap areas, reduced motion | ✅ Before/after screenshots at 390px and 360px, both themes; tap-area audit; all checks above re-run |
| App tour: starts after setup, every step's title and spotlight position, Got it / Skip / Escape / Back, not again after reload, Settings → App tour | ✅ `tests/e2e/tour_check.py`, 48 checks × phone/computer × light/dark |
| Payments, UPI pay link, long-press menu, Undo delete, compact title bar, form keyboard, Nova empty screens | ✅ `tests/e2e/payments_check.py`, 37 checks × light/dark (phone), plus desktop screenshots; tour checks re-run |
| Update window: a second build deployed under an open app → “Update ready” appears without a refresh, Later, not shown on forms, Relaunch loads the new build | ✅ Checked against a local server that behaves like Render |
| WhatsApp buttons open the customer's chat directly; payment card: shared picture + message captured from a simulated share sheet, QR scanned back (normal and very long names, paise) | ✅ `tests/e2e/card_check.py` |
| Colour contrast (WCAG AA), both themes | ✅ `npm run check:contrast` |
| Production build, secrets scan | ✅ Passing |
| UI flows, both themes, desktop 1440px + mobile 390px | ✅ Verified in a headless browser in demo mode |
| Firestore Security Rules tests | ⚠️ Written (now incl. payments, UPI ID and v1.10 status links); they run automatically in GitHub Actions and with `npm run test:rules`. Check the Actions run is green before publishing the rules. |
| v1.10: Money due, reminders, status links and the status page, Nova's brief and spoken answers, glass tab bar, payment sheets | ✅ `tests/e2e/v110_check.py`, 32 checks × light/dark; 147 unit tests; tour checks re-run (48 × phone/computer) |
| v1.11: Nova voice chat (waits for you, interrupt by talking, misheard-word fixes) | ✅ `tests/e2e/voice_check.py`, 20 checks × light/dark (simulated mic and voice) |
| v1.11: pricing page, free trial, UPI payment, UTR checks, pending/approved, Settings, Home notice, host approve/grant/revoke/reactivate/extend, audit log, locked account | ✅ `tests/e2e/subscription_check.py`, 55 checks × light/dark, phone + computer |
| Real Google sign-in / cross-device sync | ⏳ After you finish SETUP.md Parts A–D and the Part G checklist |
| Host dashboard | ✅ Built — appears only for unfazed.adibiz@gmail.com signed in with Google (SETUP.md Part G) |
| Phone + OTP sign-in | ✅ Built, **off by default** (`VITE_ENABLE_PHONE`) — needs Firebase Blaze plan + Phone provider to send SMS (SETUP.md Part H) |

## Features
- **Navigation:** Home · Customers · Settings (tab bar on phones, sidebar on computers).
- **Home:** greeting, one big **New Entry** button, three tiles — tap **In Progress** or **Ready** to show just those items below (tap again for Recent), **Due** opens Money due — plus search across all items.
- **Money due (v1.10):** everything given back but not fully paid, oldest first, with the total and number of customers. **Remind** opens each customer's WhatsApp chat with the reminder (amount, and the UPI pay link when a UPI ID is set); the big **Remind next** button walks down the list one tap at a time, and reminded rows are ticked off for the day on this device.
- **Status links (v1.10):** every open entry gets a private link to a small public page (`/s/?t=…`, no sign-in) where the customer sees the status, the promised date, what's left to pay (with the UPI pay page) and a Call button. The “received” WhatsApp update carries it, and the entry page can copy or share it. The page reads one record, `track/{token}`, holding only the shop name and phone, the customer's first name, the item, status, date and amounts — never the customer's phone, the problem or notes. The token is 24 random characters. Records follow the entry automatically and are removed 30 days after delivery, when the entry is deleted, or with the account. If the new rules aren't published yet, the feature switches itself off and the host sees a note on the entry page.
- **Customers:** a directory with one record per phone number (names can repeat, numbers can't), ranked by visits — icons for Returning (2+), Regular (5+) and VIP (10+). Each customer page shows full history, total amount and a **New Visit** button that pre-fills name and number and offers past items with one tap, so only the problem needs typing. Typing a known number on any new entry also recognises the customer.
- **Entry:** quick actions (WhatsApp, Call on phones, Edit); a three-step status tracker with one big next-step button (Mark as Ready → Tell customer it’s ready / Mark as Delivered); details that hide empty fields; history; Delete at the bottom. The name shrinks into the top bar as you scroll.
- **Payments:** price plus an optional advance; the entry shows **₹X due** or **Paid in full** (cash or UPI, with date). Marking an item Delivered with money still due asks once: Paid by Cash, Paid by UPI, or Not paid yet. Unpaid delivered items show “₹X due” in lists, get a WhatsApp payment reminder, and Nova answers “Who owes me?”. Items delivered before payments existed count as paid.
- **WhatsApp messages:** professional Indian business English, full customer name, item and status, a plain-text bill (total, advance and remaining balance), a separate payment-link line and shop sign-off. Ready orders open a price drawer before the owner prepares the WhatsApp draft.
- **WhatsApp:** with nothing due, every WhatsApp button opens the customer's own chat with the message typed in — the owner just taps Send. When money is due (and a UPI ID is set), the button first asks:
  - **Message with QR card** — the payment card (shop, amount, item, entry number and a QR code holding the exact UPI payment) and the message go through the phone's share menu: choose WhatsApp, then the chat. WhatsApp lets a website open a chat with text, but a picture has to go through the share menu.
  - **Message only** — the customer's own chat opens with the message; its pay link opens their UPI app straight away with the amount filled in.
- **UPI pay link:** add your UPI ID in Settings and the “ready” and reminder messages carry a pay link. It opens a small page of its own (`/pay/`, no sign-in code, its own “Pay by UPI” preview in WhatsApp): a “Pay with UPI app” button plus a QR code to pay from another phone; on computers, the QR code. Money goes straight from the customer’s UPI app to yours; Rupya never touches it.
- **Long-press a row** (right-click on a computer) for WhatsApp, Call, the next status, Mark as paid and Delete.
- **Delete with Undo:** delete happens at once with an Undo button for 5 seconds — no “Are you sure?”.
- **Sign-in:** Continue with Google, or Continue with Phone (6-digit SMS code, auto-verifies, resend timer).
- **New Entry:** device tiles (Mobile, Laptop, Watch, Tablet, Audio, TV, Computer, Other) → brand chips (this shop's own brands first) or type any brand → model. Quick “Ready by” chips (Today, Tomorrow, In 3 days, In a week) or the phone’s own date picker. Number pad for price and advance, and the keyboard’s Next key moves to the next field.
- **Plans & payment (v1.11):** public `/pricing` page; 7-day free trial once per account; Monthly ₹999 / Quarterly ₹2,499 / Lifetime ₹6,999 paid by UPI QR with a 12-digit UTR; pending → approved / rejected; plan, days left and payment history in Settings; a Home notice 3 days before the end; a full-screen renew screen when access ends (records kept). Prices and access are enforced by the Firestore rules. See SETUP.md → “Plans and UPI payments”.
- **Host (private):** Subscriptions & Payments — approve or reject payments, grant / extend / set date / revoke / reactivate access, audit log; users, active today/7 days, new users, time spent, entries, WhatsApp opens, 30-day chart, breakdowns, per-user details, pause/unpause. Never shows customers.
- **First run:** a seven-step setup — welcome, your name, shop name, shop phone, city, what you work on, summary — one question per screen with slide transitions.
- **Nova voice:** Nova says her answers out loud (typed or spoken, Hindi or English, the device's best voice), with a mute button in the chat and **Settings → Speak answers**; **voice chat (v1.11)**: tap the mic and talk like a phone call — Nova waits until you've finished (longer after “and”, “aur” or half a number; “umm” never ends your turn), joins what you say across pauses, picks the recogniser's guess that fits your shop, fixes misheard customer names and words, and stops the moment you talk over her (tap to interrupt on phones that can't listen while speaking).
- **Nova's morning brief (v1.10):** the first time Nova opens each day she starts with the day at a glance — ready for pickup, in progress, due today, late, and money still due — with buttons to the ready list and Money due, and says it aloud. On Home she offers it with a small tip. Ask “today's brief” or “aaj ka haal” any time.
- **Nova (helper):** a small green character from `src/nova/nova.json` (every expression and animation in the file). It floats at the screen edge and steps aside from buttons, fields and the Save bar (tucks away while you type on a phone); drag it anywhere. It follows your taps with its eyes, reacts to what you do (happy on save, excited on Ready, proud on delivery, sad offline, dozes late at night), pops up a tip on Home when something needs attention (late items, ready for days, due today), and opens a chat where it **does the work**: type or tap the microphone, in English, Hindi or Hinglish (“Ravi ka Samsung phone aaya hai, screen tooti hai, 1200 rupaye, 300 advance, kal tak”). Nova adds entries (asking for anything missing — name, number, item, problem — and showing the entry before saving), marks them Ready or Delivered, records payments (cash/UPI), changes price, advance, number, name, date, problem or notes, deletes entries (with Undo), renames or removes a customer, sets the UPI ID or theme, opens pages, and answers questions (what's ready, due today, late, who owes money, this month's money, top customers). It executes clearly targeted everyday edits and status changes directly, asks when a target is ambiguous, and uses an Undo window for deletions; payment method is still asked when money is due, understands “usko / it / the first one” from the conversation, and remembers the chat on this device until you tap **New chat**. The understanding runs on the phone (`src/nova/agent.ts`, `nlu.ts`, `translit.ts`; no server, no AI key); the microphone uses the phone's own speech recognition (Google on Android, Apple on iPhone). The **app tour** runs once per device, about a second after Home first opens: the screen dims and only the control being explained stays lit (New Entry, the counts, search, the Customers tab, Nova), with a card from Nova; Skip, Got it, Escape and the phone's back button close it; Settings → App tour replays it. It starts by asking Hindi or English, then Nova speaks each line in that language using the device's own speech voice (free, no limits, no account; best natural voice picked automatically) with captions that light up sentence by sentence (word by word where the device reports it); Next/Back stops the line and starts the next; mute and replay buttons; if the device has no Hindi voice, the Hindi words are shown without sound. Turn Nova off in Settings.
- **Settings:** Appearance (Light / Dark / Auto), Nova on/off, Speak answers and tour, shop details and UPI ID, Add to Home Screen, Download all entries (CSV), Privacy & Terms, Sign Out, Delete Account.
- **Updates:** when a new version goes live while Rupya is open, an “Update ready” sheet offers **Relaunch** (or **Later**, which asks again after an hour) — no refreshing needed. It checks when you come back to the app, when you're back online and every 5 minutes, and waits while you're filling in a form. The version is shown at the bottom of Settings — tap it to check for an update right away. Pages are always fetched fresh from the server, so a new release is never hidden behind a cached copy.
- Offline-capable (changes sync when back online), installable, accessible (labels, focus states, keyboard, reduced motion).

## Brand
- **Logo:** the rupee sign ₹ and dollar sign $ blended into one glyph, in green on a near-black tile (founder-supplied artwork). App icons are cut from the original image (`brand/rupya-logo-original.png`); the in-app mark and favicon use a vector trace of it (`brand/rupya-glyph.svg`, `src/components/brandPath.ts`).
- **Colour:** Rupya green as the single accent — `#0F7D36` in light mode (white text on it passes WCAG AA at 5.2:1) and the logo's bright `#3DDC5C` in dark mode on a green-tinted near-black (`#080B09`). Check with `npm run check:contrast`.
- Tokens for both themes: `src/styles/tokens.css`. Rename the product with `VITE_PRODUCT_NAME` (also update `public/manifest.webmanifest` and `index.html`).

## Architecture
```
users/{uid}                                    owner profile
shops/{uid}                                    shop profile incl. optional upiId (shop ID = owner's Auth UID)
shops/{uid}/customers/{hash(phone)}            one per phone number: name, visit count, first/last visit
shops/{uid}/entries/{entryId}                  customer + item + price/amountPaid/paymentMethod/paidAt (entryId = 8-char code)
shops/{uid}/entries/{entryId}/activity/{id}    append-only status history
```
- **Ownership from the verified token.** Shop ID equals the owner's Firebase UID, so access is decided by `request.auth.uid`, never by an ID or email the browser supplies.
- **Trusted history without servers.** A status change must be written with a matching activity record in one batch; rules check actor, server time, real previous status and new status. History can't be edited, only deleted together with its entry.
- **New entries always start In Progress; duplicate-proof IDs** (generated once per form, rules refuse existing IDs).
- **Host** = only the Google-verified account unfazed.adibiz@gmail.com (checked inside Firestore rules from Google's signed token: verified email + `google.com` sign-in). No other account or custom admin claim grants Host access. The host can read users, shops, usage and daily totals and pause/unpause shops — never entries or customers. The app only ships a SHA-256 fingerprint of the email to decide whether to show the tab.
- **Usage counters:** `stats/{uid}` (minutes, visits, entries, WhatsApp opens, device, last active) and `platformDays/{date}` (minutes per user per day). Users may only add small amounts to their own counters; only the host can read them.
- **Data loading:** open items and all customers live-synced; delivered items load in pages; a customer's full history is fetched when you open them. Every query uses Firestore's automatic single-field indexes — no composite index to create.
- **Customer IDs** are a one-way hash of the phone number, so numbers never appear in web addresses; visit counts are updated in the same batch as each entry.
- **Privacy:** no analytics; customer phones never in app URLs or logs; offline cache cleared on sign-out; service worker never caches API data.

## Commands
```bash
npm run dev            # local app with your Firebase (.env.local)
npm run dev:demo       # labelled demo mode, in-memory sample data, no Firebase
npm test               # unit tests
npm run test:rules     # Security Rules tests on the Firestore emulator (needs Java)
npm run build          # production build → dist/
npm run check:secrets  # fails if credentials leak into source/build
npm run check:contrast # WCAG contrast of key colour pairs, light + dark
npm run deploy:rules   # publish firestore.rules + indexes via Firebase CLI
```

## Security checklist
- [x] Default deny; explicit allow rules only; field allow-lists, types, lengths, server timestamps.
- [x] No self-granted roles/ownership/suspension; Host access is restricted to the single verified owner Google account.
- [x] No Admin SDK or service-account material in `src/`, `public/`, `dist/` (checked on every build in CI and Render).
- [x] `.env*`, service-account files and `.firebaserc` git-ignored.
- [x] Security headers on Render (`nosniff`, `X-Frame-Options`, HSTS, a baseline CSP, referrer & permissions policy). These come from `render.yaml`, so they apply only to a Blueprint deploy; a hand-made Static Site needs them added under Settings → Headers.
- [ ] Security Rules tests green in GitHub Actions.
- [ ] Privacy notice and terms reviewed by a professional; trademark search for the name/logo.
- [ ] Optional: Firebase App Check, Google Cloud budget alert.

## WhatsApp
Official **Click to Chat** (`https://wa.me/<digits>?text=<encoded>`), opened as a normal link so pop-up blockers never interfere. Numbers are stored as E.164; bare 10-digit Indian mobiles get +91. Rupya writes the message for each entry and status — customer's first name, the device (item + brand/model), price, ready-by date, entry number and shop name; missing details are simply left out. There is no message editor. The owner presses Send in WhatsApp; Rupya never claims a message was sent. Message wording lives in `src/lib/whatsapp.ts`. No automation or bulk messaging; automatic notifications would need the official WhatsApp Business Platform later.

## Layout
```
src/config.ts                product name, flags, shop types
src/data/                    types, backend interface, Firebase backend, dev-only demo backend
src/app/                     session/account state, entries store, search, theme, install prompt
src/components/              design-system components, shell, logo, WhatsApp dialog
src/pages/                   screens
src/nova/                    Nova: avatar (nova.json), face, floating helper, chat (NovaPanel), understanding (agent.ts, nlu.ts, translit.ts), microphone (listen.ts), tour, answers (brain.ts)
src/styles/                  tokens (light + dark) and component styles
firestore.rules              Security Rules        tests/rules/  rules tests
render.yaml                  Render static-site blueprint
.github/workflows/ci.yml     CI: typecheck, tests, build, secrets, contrast, rules tests
scripts/                     check-secrets, contrast
brand/                       logo files
```
