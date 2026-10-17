# ANVIL

ANVIL is a gym training app that does one job. You run your session, log every set, and watch your numbers go up.

It is a PWA built with React, TypeScript, Vite and Tailwind. It works local-first and offline. Firebase sync is optional.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 35 unit tests (src/lib)
npm run build      # tsc --noEmit + production build + service worker
```

## Connect Firebase (project: Anvil)

1. **Register the web app.** Firebase console → your Anvil project → Project settings (gear icon) → Your apps → the `</>` (Web) icon. Name it `ANVIL web` and tick **Also set up Firebase Hosting**. Copy the `firebaseConfig` values.
2. **Turn on sign-in.** Build → Authentication → Get started → Sign-in method. Enable **Google** (pick a support email) and **Email/Password**.
3. **Create the database.** Build → Firestore Database → Create database → **Production mode** → region `asia-south1` (Mumbai). This cannot be changed later.
4. **Add your keys.** Copy `.env.example` to `.env.local` and fill in the `VITE_FIREBASE_*` values from step 1.
5. **Deploy from your computer:**
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add          # pick the Anvil project, alias "default"
   npm run build
   firebase deploy --only firestore:rules,hosting
   ```
   The app then lives at `https://<project-id>.web.app`. Open it on your phone and use "Add to Home screen".

Without `.env.local` the app runs in guest mode only, with no sign-in buttons. It is still fully usable.

### Test the security rules (optional, on your computer)

```bash
cd rules-test && npm install && npm test
```

This runs 23 checks against the real Firestore emulator. It confirms that every document the app writes is accepted, that other users and signed-out visitors are blocked, and that bad shapes are rejected. It needs Java installed.

**What syncs:** workouts (templates), sessions, custom exercises, profile and settings.

**What doesn't sync:**
- Body data, unless the user turns it on.
- Progress photos, which never leave the phone.
- PRs. These are recomputed from session history on the device, so nobody can write a fake one.

## Spotr chat (optional)

The tips in Spotr work offline and cost nothing. They come from pure functions in `src/lib/coach.ts`.

Chat needs a server key. To turn it on:
1. Deploy `functions/`. See the comments in `functions/index.js`.
2. Set `VITE_COACH_ENDPOINT` to the function's URL.
3. Rebuild.

Chat only receives the user's real numbers. Its rules are in `src/lib/coachContext.ts`.

## Where things are

| Path | What |
|---|---|
| `src/index.css` | The only place colours exist. The "Forge" palette (ember orange on warm graphite), dark and light. |
| `src/lib/` | Pure logic with no UI. Covers the rep engine, PR maths, progression, programs and scheduling, the coach rules, validation and the 242-exercise catalogue. |
| `src/lib/__tests__/` | Unit tests. Includes 50 simulated camera sets with noise, 40° spikes, tracking dropouts, half reps and fast reps. |
| `src/store/` | Local-first store, rest timer (timestamp-based), Firebase sync, and photos (IndexedDB). |
| `src/ui/nav.ts` | Back-button stack. Every sheet and screen closes on back, and back on Train asks before exiting. |
| `src/screens/` | Every screen. |
| `firestore.rules` | Ownership and shape validation. |

## Rules the code keeps

- **Weights are stored in kg.** The main unit is shown big and the other unit is shown faded underneath. Switching units never changes history.
- **Unticked sets are not saved when a session finishes.** The log records only what actually happened.
- **No set shows a guessed weight.** Weights come from your plan, then from the same set last time, then 0 for bodyweight exercises. Otherwise the cell stays empty and you're asked for it.
- **Your first time on a lift sets a baseline.** Records are celebrated only when you beat a previous best. Matching your best doesn't count.
- **Renaming a custom exercise starts a new record.** An exercise's identity is its name.
