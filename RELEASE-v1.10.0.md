# Rupya v1.10.0 — status links, money due, Nova's brief, glass

## New
- **Status links.** Every open entry gets a private link to a public page (`/s/?t=…`) where the customer sees the status, promised date, balance (with the UPI pay page) and a Call button, without signing in. The “received” WhatsApp update includes it; the entry page can copy or share it.
- **Money due.** The Home “Due” tile opens a list of items given back with money still owed, oldest first. Each row has a one-tap WhatsApp reminder; **Remind next** walks down the list. Reminded rows are ticked off for the day.
- **Nova's morning brief.** The first time Nova opens each day she gives the day at a glance (ready, in progress, due today, late, money due) with buttons to act on it, and says it aloud. Also on request: “today's brief”, “aaj ka haal”.
- **Nova speaks every answer** (typed or spoken), with a mute button and **Settings → Speak answers**.

## Design
- Glass layer (`src/styles/glass.css`): soft ambient light behind the app, lighter cards, a floating frosted tab bar on phones, frosted title bar, sheets, dialogs, toasts and sidebar. Glass is mostly opaque, so phones that don't blur still look clean, and it is fully solid where blur isn't supported.
- Motion: lists settle in row by row, Home tiles pop in, titles and avatars glide in, the active tab springs. All of it switches off with “Reduce motion”.
- Content fades out under the floating tab bar; the Save bar sits above it.

## Declutter
- The Home “Customers” tile (a duplicate of the Customers tab) is replaced by **Due**.
- Nova's “who owes me?” answer links straight to reminders.

## Fixes
- WhatsApp messages: customer names typed with extra spaces no longer print as “Ravi   Kumar”.
- Nova: “make a entry of mohan, iphone 13 repair” no longer saves “Of, repair” as the problem.
- CI uses the project's Node version (24.12) instead of 22.
- Four outdated test expectations from v1.9.x corrected; the suite is green (147 tests).

## Data and security
- New public collection `track/{token}`: get-only for the public by exact 24-character token; owners can list only their own; create/update only by an active owner, only the listed fields, only for their own existing entry, never moved to another entry; owners can always delete. Rule tests are in `tests/rules/firestore.rules.test.ts` (6 new cases).
- No changes to entries, customers, shops, users, stats or Host rules. No schema migration.
- Status-link records never contain the customer's phone, the problem description or internal notes.

## Deploy
1. Replace the project files (keep the hidden `.git` folder), commit and push.
2. Check the GitHub Actions run is green, including **Firestore Security Rules tests**.
3. Publish `firestore.rules` (SETUP.md → “Status links (v1.10.0)”).
Until step 3, everything else works and status links stay off.

## Verification
- Node 24.24: `npm run typecheck`, `npm test` (147 passing), `npm run build`, `npm run check:secrets`, `npm run check:contrast` — all passing.
- Browser (demo mode): `tests/e2e/v110_check.py` 32/32 in light and dark; `tests/e2e/tour_check.py` 48/48 on phone and computer.
- `npm run test:rules` could not run in the build sandbox (the Firestore emulator download was blocked); it runs in GitHub Actions on push.
- `nova_check.py`, `payments_check.py` and `card_check.py` were already out of date in v1.9.2 (they expect flows changed in v1.9.0) and are not counted above; `v110_check.py` covers the payment sheets these releases touch.
