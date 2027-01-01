# Rupya v1.12.0

- **New plans screen:** one card per plan with the price, what it costs a day, and tags — Most popular (Quarterly: ₹28 a day, ₹2,997 struck through, Save 17%, ₹833 a month billed once), Best value (Lifetime: about the same as 7 months of Monthly). One button, “Continue · ₹…”, and one short line of terms. The pricing page uses the same cards with the 7-day free trial first (“Start here”, “Start free trial”), then what every plan includes, the comparison and the FAQ.
- **No more “Not Found” pages.** Refreshing, going back or opening a link to any screen now always opens the app:
  - the service worker opens the app whenever the host answers “Not Found” for a screen;
  - the build also writes `404.html` (a copy of the app page) for hosts that use it.
  Also check the Render rewrite rule (SETUP.md → “Not Found after refresh”).
- **Update card:** when a new version goes live on Render, an “Update available · Rupya x.y.z” card slides up at the bottom of the screen, by itself. The app checks every minute while it's open, and again whenever it comes back to the screen or back online. **Relaunch** clears the old saved page and reloads into the new version, then shows What’s new. The × hides the card for 30 minutes. `version.json` is never cached (render.yaml).

# Rupya v1.11.2

- Plan choice, payment and status screens simplified: frosted-glass cards, no long text. The picker is three rows and one “Continue · ₹…” button; the payment card holds the plan, amount, QR and a tap-to-copy UPI ID; the terms are one short line (full price, no auto-renewal, Terms, Privacy).

# Rupya v1.11.1

- **Payment QR now fills in the plan's amount.** The QR on the payment screen is drawn on the device for the chosen plan (₹999, ₹2,499 or ₹6,999), so scanning it opens the UPI app with the amount already filled in instead of asking the customer to type it. It pays the same UPI ID, `7986568659@ptyes` (ADITYA SHARMA). The “Pay in a UPI app” button uses the same link.
- The old fixed QR image (which had no amount) is removed.
- **Cleaner plan choice:** one list of three plans (Quarterly picked first), a short “included in every plan” list, the total for your choice, and one button: “Continue to pay ₹…”.
- **Plans & pricing** opens from the plan picker (“Compare plans & questions”) and from Settings → Subscription. Picking a plan on the pricing page while signed in goes straight to its payment screen.
- **Clear terms before paying** (picker and pricing page): full price with no extra charges, no auto-renewal, links to Terms and Privacy. FAQ adds “Will I be charged automatically?” and “Any extra charges?”; Terms add no auto-renewal and how to ask for help or a refund.

# Rupya v1.11.0 — Nova voice chat, plans and UPI payments

## Nova
- **Voice chat like a phone call.** Tap the mic once and talk. Nova waits until you've finished: a short pause ends a complete sentence; a pause after “and”, “aur”, “number” or half a phone number gets more time; “umm” on its own never ends your turn. What you say across pauses is joined into one request. Tap Nova to send straight away.
- **Interrupt by talking.** While Nova speaks the microphone stays open; your words stop her at once and become the next request. Her own voice coming back through the speaker is ignored. Phones that can't listen while speaking switch to tap-to-interrupt (remembered on that phone).
- **Hears better.** Nova takes the recogniser's best guess for a shop (names, brands, numbers), fixes near-miss customer names (“Ravie” → Ravi, “Karen” → Karan), and common mishearings (“what's up” → WhatsApp, “by you pay” → UPI, “reddy” → ready unless you have a customer called Reddy).
- **Speaks naturally.** No entry numbers or “₹” read out; amounts as “1,200 rupees / रुपये”.
- **More answers:** a customer's number, today's new entries, today's money, total pending, greetings, “bye”, “cancel”; “who owes me?” links to reminders; shorter fallback.
- The mic stops after 15 seconds of silence (tap Nova to carry on). A voice bar replaces the text box while talking: Nova, what she heard (live), and End.

## Plans and payments
- **Pricing page** at `/pricing` (public): three plans, Quarterly marked Most popular, free-trial button, comparison, FAQ. Only real Rupya features are listed.
- **Free trial:** 7 days, once per Google account or phone number (`trials/{email}`, kept after account deletion). No trial left → the shop starts locked and sees the plans.
- **Sign-up:** a plan picked on the pricing page is remembered through Google sign-in; setup now asks for the **city**; the summary shows the email and the plan; the payment screen opens right after setup.
- **UPI payment screen:** plan, amount, duration, a QR code for `7986568659@ptyes` with the plan's amount filled in (changed in v1.11.1, see below), UPI ID with Copy, a “Pay in a UPI app” button (phones) for the same UPI ID and amount, steps, UTR check (12 digits, no made-up numbers), Submit → “Payment submitted successfully.” → live status (Verification pending → access, or Rejected with the reason and “send again”).
- **Settings → Subscription:** plan (or “Lifetime Access”), status, started, ends, days left, payment history with UTR and status, Choose a plan / Renew.
- **Home notice** from 3 days before the trial or plan ends, and while a payment is being verified.
- **When access ends:** a full-screen renew screen (trial ended / plan ended / choose a plan to start) with the plans and payment; records are kept and come back on renewal.
- **Host → Subscriptions & Payments** (also in Settings for the host): counts (registered, active paid, active trials, pending payments, expired / no plan, lifetime); payment requests with filters and search; approve (switches the plan on in the same write, adding to time left) or reject with a reason; manage any shop — 30 days, 90 days, Lifetime, +7 / +30 days, custom end date, revoke, reactivate, pause/unpause — each with an optional note; **audit log** of every change.

## Data and security (firestore.rules)
- `payments/{utr}`: the UTR is the document ID (one use, ever). Owners create only their own, only `pending`, with the amount and days fixed per plan **in the rules** (999/30, 2499/90, 6999/0). Only the host can approve or reject, once; an approval is refused unless the same write gives that shop that plan running into the future. Never deleted. Others' payments can't be read.
- `adminLog/{id}`: host-only, immutable, signed with the host's verified email and server time.
- `trials/{key}`: created only with the shop, for the caller's own email/phone; can't be changed or deleted.
- Shops: new shops must be the 7-day trial (with its trial record) or locked (`none`); owners can't touch any subscription field; owners may edit `city` and `selectedPlan`. Access requires status `active` for every plan, so the host can revoke lifetime. New plan values `none` and `custom`.
- When access is off the owner can still **read and delete** their records (to download or close the account) but can't add or change anything. Previously an expired owner couldn't delete their account.
- 22 new rules tests; existing onboarding tests updated for the trial record and city.
- No secrets in the app: the UPI ID and QR are public payment details. Razorpay will need a server-side verifier (see SETUP.md).

## Fixes and polish
- Host: extending a Lifetime plan is not offered (it would have turned it into 30 days).
- Host user sheet: subscription buttons moved to Subscriptions & Payments; plan names shown properly.
- Old subscription screen and its CSS removed.
- Privacy notice and Terms: subscription data, payment records kept after deletion, plans and prices.

## Deploy
1. Replace the project files (keep the hidden `.git`), Commit to main, Push origin.
2. GitHub Actions must be green, including **Firestore Security Rules tests**.
3. Publish `firestore.rules` the same day (SETUP.md → “Plans and UPI payments”).

## Verification (Node 24.24)
- `npm run typecheck`, `npm test` (174 passing), `oxlint` (no errors), `npm run build`, `npm run check:secrets`, `npm run check:contrast` — all passing.
- Browser (demo mode): `voice_check.py` 20/20, `subscription_check.py` 55/55 (pricing on phone and computer), `v110_check.py` 32/32 — each in light and dark; `tour_check.py` 48/48 on phone and computer.
- `npm run test:rules` could not run in the build sandbox (the Firestore emulator download is blocked there). It runs in GitHub Actions on push — publish the rules only after it's green.
