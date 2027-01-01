# ANVIL

ANVIL is a gym training app that does one job. You run your session, log every set, and watch your numbers go up.

It is a PWA built with React, TypeScript, Vite and Tailwind. It works local-first and offline. Firebase sync is optional.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 70 unit tests
npm run build      # tsc --noEmit + production build + service worker
```

## Deploy on Render (with Firebase for sign-in and sync)

Render hosts the app files. Firebase provides sign-in and the database. The project includes `render.yaml`, so Render reads every setting from it.

1. **Firebase:** register a Web app, enable Google and Email/Password sign-in, and create Firestore in Production mode (`asia-south1`).
2. **Rules:** open Firestore → Rules, paste the whole of `firestore.rules`, then Publish.
3. **GitHub:** push this folder to a GitHub repo.
4. **Render:** New → Blueprint → choose the repo, then fill the six `VITE_FIREBASE_*` values from your Firebase web config.
5. **Authorized domains:** in Firebase → Authentication → Settings → Authorized domains, add your `*.onrender.com` address.
6. **Make Google sign-in run on your own address** (without this, phones come back from the Google screen signed out):
   - Render → your site → **Redirects/Rewrites**. Add these two rules **above** the `/*` rule, with your Firebase project ID:
     - Rewrite `/__/auth/*` → `https://YOUR-PROJECT-ID.firebaseapp.com/__/auth/*`
     - Rewrite `/__/firebase/*` → `https://YOUR-PROJECT-ID.firebaseapp.com/__/firebase/*`
   - Render → **Environment**: set `VITE_FIREBASE_AUTH_DOMAIN` to your Render address with no `https://`, e.g. `anvil-abcd.onrender.com`.
   - Google Cloud console → APIs & Services → Credentials → OAuth 2.0 Client IDs → **Web client (auto created by Google Service)** → Authorized redirect URIs → add `https://anvil-abcd.onrender.com/__/auth/handler`. Save.
   - Render → Manual Deploy → **Clear build cache & deploy**.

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

This runs 42 checks against the real Firestore emulator. It confirms that every document the app writes is accepted, that other users and signed-out visitors are blocked, that bad shapes are rejected, and that only the admin can manage plans (and still can't read training). It needs Java installed.

**What syncs:** workouts (templates), sessions, custom exercises, profile and settings.

**What doesn't sync:**
- Body data, unless the user turns it on.
- Progress photos, which never leave the phone.
- PRs. These are recomputed from session history on the device, so nobody can write a fake one.

## Workouts, split, streak and rank

- **Workout:** a named list of exercises. Workouts → New. The name comes first, then the exercises. **Save, make another** lets you make several in a row.
- **Split:** your week, with a workout or rest on each day. **Plan my week** builds it in one go: pick your days, name them (the same name on two days means the same workout), add exercises to each, then save. Tap any day in Workouts → My split to change it. The old "rotate in order" plans are converted into a week automatically.
- **During a workout:** the ▲ ▼ buttons on each exercise card move it up or down. A superset moves as one block, ▲ ▼ inside a superset swaps its two exercises, and a single exercise steps over a whole superset rather than splitting it. "Superset with …" in the ⋮ menu always names the exercise now below it; **Take out of superset** undoes it.
- **History:** Workouts → History opens with a month calendar: days you trained are filled, today is ringed, ‹ › change month. Tap a day to open that session (or pick one if you trained twice).
- **Share a workout:** Workouts → ⋮ on a workout → **Share** sends a public ANVIL website link (phone's share sheet, or copied; never the Android/iOS local `localhost` address). Opening it loads the workout preview in ANVIL, where the recipient can check the exercises and tap **Add to my workouts**. It carries the exercises, sets, reps, rest, supersets and notes, never weights, in the part after `#`, which isn't sent to any server. Whoever opens it in ANVIL gets a "Shared workout" sheet with **Add to my workouts** (fitted to their equipment; the name gets a number if they already have one like it). Bad or edited links are refused, and so is a link that would unpack to more than 64 KB. On iPhone, a link opens in Safari, which keeps its own data apart from the Home Screen app: signed-in users get it in both through sync. Code: `src/lib/shareWorkout.ts`, `src/screens/SharedWorkout.tsx`.
- **Share a session:** the share button on any session's summary makes a 1080 × 1350 image (the workout's name, date, time, sets, volume, new records, each exercise's best set) and opens the phone's share sheet for Instagram, WhatsApp and so on; where sharing files isn't supported it downloads the image.
- **Share images** (`src/ui/cardKit.ts`, `shareCard.ts`, `momentCard.ts`): one look for the workout, rank and milestone images, in the app's own fonts (Mona Sans for names and numbers, Geist for the rest). The ANVIL mark and the date sit at the top; at the bottom, after a hairline, your **first name only** (never an email or surname) and the app's address when it has a real one. Every line is measured first: a long workout name wraps to two lines, a long rank name or number shrinks to fit, the stats each fit their own column, and the exercise list stops above the footer with "and N more exercises", so nothing overlaps. The rank image shows the rank's real emblem, its name in its colour, your XP and its line, centred on the card.
- **Workout editor:** editing a workout has **Save** in the top corner (it checks the name and that there's at least one exercise, then closes). Going back with unsaved changes asks **Save** or **Discard**; Discard puts the workout back exactly as it was. Start a workout from Train or the Start button on its card.
- **Last time, per set:** under each set still to do: "Last time 60 kg × 8"; tap **Use** to fill it in. Matched by position among the working sets.
- **Timed exercises** (plank, dead hang, side plank, neck holds…): the set's button is ▶. It counts 3 s to get set (with ticks), then the set's seconds, with Pause, and logs the set itself with the chime at the end. **Done** logs the seconds actually held if you stop early.
- **Replace exercise** (⋮ menu, before the first set is logged): for when the machine is taken. Suggests 8 that work the same muscles, the same movement first (Bench Press → Dumbbell Bench Press, Smith Machine Bench Press…), never bodyweight for a loaded lift, never one already in the session; or search all. Sets and reps carry over, weights come from the last time you did the new exercise, and its superset place stays.
- **Drop sets:** the **Drop set** button next to Add set on each weighted exercise adds one after the last set you've done (or the last set), or tap a set's number → **Add a drop set** / **Make this a drop set**. It goes straight after that set, about 20% lighter on your plate step, marked ↘. Ticking the set before it goes straight into it with no rest; the rest starts after the drop. Drop sets count as working sets, but a short drop set never blocks the "add weight" suggestion. Tap ↘ → **Make it a normal set** to undo.
- **Empty workout:** opens the exercise picker straight away and shows your recent lifts as one-tap chips. **Cancel** sits next to Finish, and on the Train card while a session is running.
- **Streak** (`src/lib/streak.ts`) is strict. A day counts when you finish a workout with at least 3 ticked sets. A skipped training day resets it to 0, unless you have a shield. Rest days in your split don't count and don't break it. Today is never a miss until it's over.
- **Streak shields** (Train → streak chip): a shield covers one missed training day so the streak keeps going. You **earn** one for every perfect Monday–Sunday week (every planned training day trained; with no split, every day), and hold at most 2. While you hold fewer than 2 you can **buy** one for 150 XP: the sheet shows your XP, says what it will go down to (and if your rank drops) before you confirm, and the XP comes off at once everywhere it's shown. A double tap buys only one. A shield is used automatically on the next missed training day, only when there's a streak to protect, and the app says so once ("Shield used for Tuesday"). It's all worked out from the logs plus the purchase times (`settings.shieldBuys`, synced; a shield bought on any phone stays bought, also through backups), so every device agrees.
- **Exercises** (`src/lib/catalogue.ts`): 301 in the catalogue, from the big lifts to cardio (Outdoor Run, Walking, Swimming, Ski Erg, Shadow Boxing), grip (Towel Hang) and machines. Every alias finds exactly one exercise (unit-tested). The picker lists all of them when browsing, and `exercisePool()` merges your own exercises in once, leaving out deleted ones.
- **Rank** (`src/lib/rank.ts`): XP is recomputed from your logs every time and never stored (see XP and rank below). The ladder never ends: Ore 0, Ingot 150, Wrought 500, Forged 1,200, Tempered 2,500, Damascus 5,000, Meteoric 9,000, Starmetal 14,000, Nova 20,000, Neutron 28,000, Singularity 38,000, then **Starforge 1, 2, 3…** forever: Starforge 1 at 50,000, and each level after needs 2,000 more XP than the step before (64,000, 80,000, 98,000…). The old thresholds are unchanged, so nobody dropped a rank. `rankAt(i)` gives any rung; ranks compare by their place `i`, so a new Starforge level counts as a new rank everywhere. The emblems are drawn in `src/ui/ranks.tsx` (Starforge shows its number on the big ones).
- **Your climb** (Train → rank emblem, `src/screens/RankMap.tsx`): every rank on one winding dotted path, Ore at the bottom. Ranks you've passed look normal, yours glows with your XP, a bar and how much is left to the next, and the ones ahead are faded. The path is orange as far as you've climbed, and its dots never run through the words. It opens on your rank; tap any rank to read its line. Three ranks past yours are drawn, then a **Beyond: numbered levels, forever** break before Starforge and the path running on past the top. A long Starforge history folds into one stop. **How you earn XP** at the bottom opens the rules: every way to earn XP and how much, grouped as training, food and recovery, straight from the constants that count it (not your history). The share button makes a "My rank" image.

## Body tab: food, water, sleep, weight and photos

Four tabs: Train, Workouts, Body, You. The old Progress tab is gone; its body log lives here and its charts were removed to keep the app simple (each exercise's records and chart are still on its page: tap an exercise's name).

Body (`src/screens/BodyTab.tsx`) has two parts: **Today** (food, water, sleep) and **Weight & photos** (log bodyweight and measurements, the trend chart, progress photos with side-by-side compare, Spotr physique check, all entries).

**Measurements** (`src/lib/measures.ts`): chest, arms, waist, hips and thighs, logged with the weight in Log today. Each one you've measured gets a card with its latest value and the change since the first time ("−3.1 since 1 Oct"); tap it for its trend chart and every entry. A number outside the sensible range for that measurement is refused with a note instead of being quietly changed. Spotr sees the latest measurements and their change. Before anything is measured, a one-line card offers to add them.
- **Food:** today's calories and protein against your targets, carbs and fat, and today's meals. **Details** opens the day view (any day, XP, protein streak, targets, remove a meal, ask Spotr what to eat). **Log food** opens one sheet with:
  - **Search** 260 foods by name or everyday word (roti, dahi, chawal, paneer, golgappa, maggi, chai, biryani, whey…): Indian breakfasts, rice dishes, curries, street food, sweets, drinks, fast food, dairy, fruit and veg (`src/lib/foods.ts`). The photo scanner's reference foods are part of this table with identical numbers (a unit test keeps them identical). Pick an amount in household servings (rotis, katoris, glasses, scoops…) or grams; calories, protein, carbs and fat update as you change it.
  - **Look up with Spotr** (signed in): a food that isn't in the table shows a "Look up “…” with Spotr" row. Spotr returns its serving and per-100 g values, which the worker checks the same way as scans; the food is then remembered on this phone and appears in search like any other, marked as a Spotr estimate (`src/store/foodLookup.ts`).
  - **Scan a photo** (signed in): the same food scanner as before.
  - **Enter it yourself** from a label.
  - **Saved**: tap ☆ on any meal (or in the amount sheet) to keep it for one-tap logging. **Recent**: your last meals, one tap to log again.
- **Water:** one tap adds a glass (250 ml), a bottle (500 ml) or a litre; − takes back the last amount you added. The bar fills toward the target. Target: automatic (35 ml per kg of bodyweight, +500 ml on a training day, 2–5 L, `src/lib/daily.ts`) or your own: tap **Target** to set 1–6 L in 250 ml steps, or go back to automatic.
- **Sleep:** **Log last night** opens ANVIL's sleep clock, a 24-hour ring with midnight at the top. Drag the moon to when you fell asleep; letting go moves on to the sun, which you drag to when you woke up. The night shows as an arc, and the hours asleep are worked out for you, across midnight, in 15-minute steps (arrow keys work too). Both times are saved, so editing starts from them. The last 7 nights show as bars, each under the day the night began (last night sits under yesterday), with a 7-night average; under 7 h shows lighter. (`src/ui/SleepClock.tsx`.)
- **Spotr** reads both: short sleep last night, a low 7-night average, or little water by the evening become tips, and the chat sees them.
- **Physique checks:** Body → Weight & photos → Photos → **Spotr check**.
- Water, sleep and saved meals stay on the phone like the food log, are in the JSON backup, and move into your account on first sign-in.

## Profile picture

You → **Edit profile** → tap the picture (or **Add a picture**) to choose one from the phone; **Change picture** replaces it and **Remove** goes back to your initial. The picture is cropped to a square, scaled to 256 px and saved as a small JPEG (location and other metadata are dropped), with the profile, so it syncs to your other devices when you're signed in. `firestore.rules` now checks that it is a small image: **publish the updated rules** (Firebase → Firestore → Rules, paste `firestore.rules`, Publish).

## Local photos on a shared phone

Progress photos and photo scans live only on the phone (IndexedDB) and now belong to the account that took them, like every other log: another account signing in on the same phone doesn't see them, can't compare against them, and never uploads them. Photos saved before v5.0 go to the first account (or guest) that opens the app after updating; a guest's photos move into their account when they sign in. (`src/store/photos.ts`, `src/store/scans.ts`.)

## Equipment

New users are asked once, in onboarding, where they train: **Full gym**, **Dumbbells at home** or **Bodyweight only**. Everyone can change it in You → Settings → **Equipment**. Everything that suggests an exercise follows it (`src/lib/gear.ts`):
- **Exercise picker:** only what you can do, with "N more need equipment you don't have · Show" at the end.
- **Replace exercise:** suggestions you can do (searching still finds everything).
- **Ready-made splits** (onboarding and Workouts → Use a ready-made split): Push Pull Legs (6 or 3 days), Upper / Lower (4), Full Body 3×, **Upper Lower + PPL** (5), **Full Body 2×** (2), Arnold Split (6), Bro Split (5) and PHUL (4). Onboarding recommends one with the number of days you asked for (5 days used to get the 6-day Push Pull Legs, and 2 days a 3-day plan). Equipment: built with stand-ins, e.g. Bench Press → Dumbbell Bench Press → Push-Up, Squat → Goblet Squat → Bodyweight Squat, Deadlift → Dumbbell Romanian Deadlift → Single-Leg Hip Thrust. Hand-picked for the big lifts, closest muscle match for the rest; every split is unit-tested with every setting.
- **Your saved workouts:** changing equipment swaps any exercise you can't do for the closest one you can (sets and reps kept, weights left for your first session). Each swap remembers the original, its weights and rest, so switching back puts them back exactly. If you changed a swapped exercise yourself, your choice stays.
- **Detail work:** groups use exercises you can do; one with nothing you can do is hidden.
- **Spotr** is told your equipment and only suggests what fits.

## Home-screen shortcuts

On Android (Chrome, Samsung Internet), long-press the installed ANVIL icon: **Start workout** (today's planned workout, or says it's a rest day), **Log food** (opens Log food for today) and **Add water** (adds a glass, says the day's total). They come from the web app manifest (`vite.config.ts`, icons in `public/shortcuts/`), so a phone that installed an older version picks them up when Chrome refreshes the app, usually within a day; reinstalling shows them at once. iPhone doesn't offer shortcuts for Home Screen web apps, so they don't appear there. The app acts on `?go=` only when it was opened as the installed app (so a link on some other web page can't log water or start a workout), reads it once at launch and cleans the address (`src/ui/incoming.ts`, `src/ui/shortcuts.ts`).

## Rest days, rest timer and milestones

- **Rest-day plan:** on a rest day Train shows a short plan: **Mobility · about 10 min** (a stretch routine aimed at what you trained in the last 3 days; it earns the day's recovery XP and shows "Mobility done") and **Easy walk · 20–30 min**. Train anyway is still there.
- **Smart rest:** the timer starts from the exercise's own rest (big lifts longer), then adds 30 s after a heavy set (5 reps or fewer on a big lift) and 30 s after a very hard one (RPE 9+), adds 30 s to big lifts for a strength goal, takes 15 s off small ones for fat loss or fitness, and keeps warm-up sets to a minute. The reason shows under the timer ("heavy set"). A length you pick on the timer sticks for that exercise's next sets. The extra-time button is now **+30s**. (`smartRest` in `src/lib/session.ts`.)
- **Milestones:** the 10th, 25th, 50th, 100th, 250th, 500th and 1,000th workout that counts get a sound and a line when you finish, and a **Milestone** card on the summary with a share image. A new rank also has a share button on the summary. (`src/lib/milestones.ts`, `src/ui/momentCard.ts`.)

## Training reminder

You → Settings → **Training reminder**: a notification at the time you pick (15-minute steps) on your split's training days (every day if you have no split). It names the day's workout ("Push Day today") and skips any day you've already trained.

A web app can't wake itself up, so the reminder is a web push sent by the Spotr worker. One-time setup in Cloudflare:
1. **KV namespace:** Workers & Pages → KV → Create → name it `anvil-reminders`. Then your worker → Settings → Bindings → Add → KV namespace, variable name **`REMINDERS`**, pick `anvil-reminders`.
2. **Keys:** your worker → Settings → Variables and Secrets → add **`VAPID_PUBLIC_KEY`** and **`VAPID_PRIVATE_KEY`** (both type Secret) with a key pair. Make one with `npx web-push generate-vapid-keys` on any computer, or use the pair given with this release. Never put the private key in the app.
3. **Cron:** your worker → Settings → Triggers → Cron Triggers → Add → `*/15 * * * *`.
4. Redeploy `coach-worker/worker.js`.

The app gets the public key from the worker (`GET /vapid`), so nothing changes on Render. Phones: Chrome on Android; on iPhone, iOS 16.4+ with ANVIL added to the Home Screen. Without the setup above the sheet says reminders aren't switched on. Code: `src/store/reminder.ts`, `public/push-sw.js`, and the reminder part of `coach-worker/worker.js` (unit-tested: timing per time zone, VAPID signing, dead subscriptions removed).

## Admin panel

Sign in with Google as **unfazed.adibiz@gmail.com**. An **Admin** card then appears in the You tab. Nobody else sees it, and the Firestore rules refuse everyone else even if they tamper with the app.

- **Numbers:** users, new this week, opened and trained in the last 7 days, Premium, paused, sessions logged, and sign-ups per week.
- **Users:** search by name or email, filter (Premium, Paused, away 30 days), and export the list as CSV.
- **Per user:** joined, last opened, sessions, device, app version. Manage **Premium** (see Plans and UPI payments), **pause** or restore their cloud backup, and keep a private note.
- **Subscriptions & Payments:** overview, payment requests to approve or reject, and the audit log.
- **What you can't see:** anyone's sets, weights or body data. The rules block that for the admin too.
- **Pausing** stops a user's cloud backup. Their app keeps working on their phone, nothing is deleted, and everything uploads when you restore them.
- **Deleting an account completely** is done in Firebase → Authentication.

Users appear in the panel after they open the new version while signed in. To change the admin, edit the email in `firestore.rules` (`isAdmin`) and in `src/store/account.ts` (`ADMIN_EMAIL`).

Each cloud write now also checks the user's plan, which costs one extra Firestore read per write. This is well inside the free quota.

In code, `usePlan()` (from `src/store/account.ts`) returns the entitlement plus `premium`; `requirePremium()` and `PremiumLock` (`src/ui/Premium.tsx`) lock features.

## Sounds

Only three sounds play: a **tick** for ± buttons, adding a set and each counted rep, a **ding** when rest ends, and a **cheer** for a new personal record. Tab switches give a short vibration on Android. Both can be turned off in You → Settings. Every other sound is muted in one place: `play()` in `src/ui/sound.ts`.

## Updates

When a new version is deployed, open apps check for it every 30 minutes and whenever they come back to the screen. A small **Update available** card then appears at the bottom. **RELAUNCH** clears the old cached files and reloads into the new version.

It never touches training data, photos, the sign-in session or unsent sync. A session in progress resumes where it was.

The Android app gets updates as a new APK instead: see **ANDROID.md**.

## Spotr's face

Spotr is a character: the avatar in `src/ui/freddy.json` (a rounded head, two round ears and a crown, two white eyes), drawn on a `<canvas>` by `src/ui/SpotrFace.tsx` in ANVIL orange from the theme (canvas, not SVG, so an animating face costs no style or layout work and taps on it answer at once). Every expression and animation in the file plays as defined (holds, smooth transitions, blinks, head turns), and the two expressions with their own colours fade to them: red with dark eyes when furious, blue when uneasy. It lives in the floating button (there's no fixed Spotr button; tapping the floating one opens the chat), and appears in the chat header and empty chat, the voice sheet, and the workout menu.

It's never still: it breathes, blinks and looks around ('roam': the file's calm expressions in turn). One shared clock drives every face on screen, faces scrolled out of view stop drawing, and with reduced motion the face holds still. When it reacts is decided in `src/lib/spotrMood.ts` (unit-tested):

- **Floating Spotr:** a tap opens the panel on the click that follows it, not when the finger lifts: opening earlier let the phone's own click land on the panel's backdrop while it slid in and shut it again (the same for Spotr during a workout). Every sheet also ignores backdrop taps for its first 450 ms. Picked up, it's surprised; set down, happy. **Shake it hard** (four fast changes of direction within about a second) and it turns red and furious, the phone buzzes, and after you let go it stays furious for a moment, then suspicious, then calms down. It can't be dragged off screen. Nothing touched for 45 seconds: bored. Midnight to 5 am: asleep.
- **Live tips:** each new tip is said once, in a bubble above the floating Spotr for 8 seconds, with a face to match (excited about a PR or progress, proud of a session, drowsy about sleep or rest, suspicious about a missed session or slow week, curious otherwise). Tap it to open the tips; touching anything else or scrolling puts it away. Tips already said are remembered on this device (`anvil:spotr-said`).
- **Ideas to ask:** once a day, when there's no new tip to say and you're signed in with chat available, Spotr suggests something to ask after you've been in the app for 25 seconds, picked for the time of day and today's plan (`ideaFor`): a warm-up for today's session, what to eat after training, a mobility routine on a rest day, a high-protein breakfast, dinner to close the protein gap, sleep tips at night, how the week is going, which lift is stalling. Its face is playful. Tap it and the chat opens with that question already asked. Not at night.
- **Chat:** listening while you type. What you send gets a first reaction: furious if you're rude, laughing at a joke, happy at thanks, excited about a PR, worried about pain, drowsy if you're tired, sad if you're down. Then thinking while the answer is on its way (searching after 4 seconds), and a reaction to the answer: celebrating praise, worried about an injury, drowsy about rest and sleep, curious when it asks you something, happy otherwise, sad after being insulted, confused if the coach couldn't be reached, uneasy (blue) when you're offline.
- **Panel:** happy when it has tips; sad when you tap Not now; curious when you ask why.
- **Reactions elsewhere:** finishing a workout makes it proud (celebrating on a milestone or a new rank) the next time it's on screen; acting on a tip makes it happy.

## Spotr's body language

On top of the faces from `freddy.json`, Spotr moves its whole body to match the mood (`MOVES` in `src/ui/SpotrFace.tsx`). Every move eases in, turns pivot on the middle of the head, and squash and stretch sit on its bottom edge. With reduced motion none of it plays.

| Mood | What Spotr does | When |
|---|---|---|
| **celebrate** | a little dance (sway, bounce on the beat, lean into each step) with orange and gold sparkles popping around it | a new record during a workout; the summary of a workout with a record; a milestone or new rank; finishing the tour |
| **proud** | chest out, chin up, a crisp nod every couple of seconds, a gold glint | the last set of a workout; the summary of a finished workout; buying a shield |
| **happy** | hops | a set ticked (one quick hop); 7+ hours of sleep logged; good answers in chat |
| **excited** | quick hops | hitting the water target; PR talk in chat |
| **laughing**, **playful** | bounce and wiggle | jokes in chat |
| **surprised** | one jump | picked up |
| **sad**, **shy**, **bored** | droop, shrink, slump | being insulted, Not now, nothing touched for a while |
| **scared**, **uneasy** | tremble | pain or injury talk, offline |
| **confused**, **curious**, **thinking**, **searching** | head tilts and drifts | in chat, while it waits |
| **sleeping** | slow breathing, with z's floating up | midnight to 5 am; under 6 hours of sleep logged (drowsy) |
| **furious** | red, puffed up, shaking | shaken hard, or insulted |

The summary only shows Spotr for a workout you've just finished (within two minutes), not one opened later from History.

## Spotr during a workout

Inside a workout (warm-up, sets and cool-down), Spotr waits tucked half off the right edge of the screen (`src/screens/LiveSpotr.tsx`). The floating Spotr isn't shown there. It reacts as you go: proud when you tick a set, celebrating a new record, happy when every set is done. Drag it up or down to move it out of the way (remembered); tap it or pull it out to open it.

- **It starts from where you are** (`src/lib/liveSession.ts`, unit-tested): the exercise and set you're on, what it's planned at, what you did on it last time, your rest (with a live countdown in the card) and what's next. Its opening line and the quick questions fit that moment:
  - before an exercise, warm-up sets and form cues
  - mid-rest, "How did that one feel?" with Felt easy / Felt hard
  - a set later, the weight for this set
  - warm-up and cool-down, their own lines
  - when every set is done, how today went

  An unanswered opening line is replaced by the next one, so the card never fills up with stale updates.
- **Ask it anything:** questions go to the coach with a live block first (`LIVE WORKOUT IN PROGRESS`: the stage, the current exercise and set, today's sets with RPE, last session on it, the rest elapsed and left, every exercise's progress), so answers are about this exact set, in 1-3 sentences. Quick questions show a short label but send the full question. It uses the same server, sign-in and daily limit as the chat.
- **Nudges, rarely:** on its own it speaks up only when it helps, each once per workout and at most one every two minutes: when a rest has run well past 2.5 minutes with no set ticked, at halfway (workouts of 8+ sets), and when every set is done. A nudge shows for 7 seconds; touching anything else puts it away, and tapping it opens Spotr on that moment.
- The conversation is kept for the workout on this device (it survives a reload) and starts fresh with the next one. The phone's back button, tapping outside and ✕ close it.
- The worker's rules have one extra paragraph for in-workout answers. Redeploying the worker is optional: the live block already carries the same instructions.

## The app tour

A spotlight tour (`src/ui/Tour.tsx`): the screen dims and one real control at a time stays lit, with Spotr beside it in a small card saying what it does.

- **Spotlight:** a single box over the control marked `data-tour="…"`, with 8px padding, the control's own corner radius plus 8 (never more than half its height, so pills stay pills), a 1.5px ring, and everything else dimmed by its `box-shadow: 0 0 0 200vmax`. The dim and ring colours are `--tour-dim` / `--tour-ring` in `index.css`: black at 80% with a 35% white ring in dark, `rgb(12 12 14 / 0.62)` with a 90% white ring in light. It glides to the next control in 500ms (ease-out); with reduced motion it jumps.
- **While it's open** nothing underneath can be tapped (a transparent layer catches taps) and the page can't scroll. A control that isn't on screen is skipped; one that's off screen is scrolled into view first (never the tab bar) and measured after ~380ms, and again on scroll and resize.
- **Card:** at most 420px wide, 16px from the edges, 14px below the control when there's room (230px), else 14px above; on a small phone where neither fits, it sits at the bottom. Spotr's face with a fitting mood, a title, one or two sentences, step dots (the current one wider), Skip, and Next ("Got it" on the last step).
- **When:** once per device, about a second after the Train screen first opens after setup, when nothing else is open (`anvil:tour` in localStorage). Replay: You → Settings → **App tour** (it goes to Train first), or asking Spotr in chat ("show me around"). People who never had it are offered it once by the floating Spotr.
- **Closing:** Skip, Got it, Escape and the phone's back button (through the app's back handling, so back closes the tour first). It's a `role="dialog"`, `aria-modal`, labelled "App tour"; focus moves onto the card and Tab stays inside it.

| # | Control | Title | Text |
|---|---|---|---|
| 1 | Today card | Today's workout | Start workout opens today's workout from your split, set by set. On a rest day it suggests mobility, and you can still train. |
| 2 | Streak chip | Your streak | Days in a row you've kept your plan. A workout counts with at least 3 working sets, and planned rest days don't break it. |
| 3 | Rank | Your rank | Finished workouts, sets and new records earn XP, and so do logged food and stretching. Tap to see every rank. |
| 4 | Body tab | Food, water and sleep | Log meals, water and last night's sleep in the Body tab. Your weight and progress photos are there too. |
| 5 | Floating Spotr | That's me, Spotr | Tap me to ask about your training, food or recovery, by typing or talking. Drag me anywhere on the screen. |

## Spotr chat (Premium: Groq + Cloudflare Worker)

The tips work offline and need no setup. They read your training, food log, water, sleep, plan and the time of day (`src/lib/coach.ts`), and the floating Spotr says the top one in its speech bubble (the chat itself shows no tips), e.g. nothing logged since Tuesday ("What have you eaten so far?"), 36 of 135 g protein at 7 pm with real foods to close the gap, today's planned session still to do, a review of a session you finished today against the last one, behind on the weekly target, a muscle group with too few sets this week, small muscles that never get Detail work, and rest-day recovery. Chat runs through a tiny free proxy, `coach-worker/worker.js`, so your Groq key never ships inside the app. Only signed-in users with a verified email can chat or scan (each request carries a Firebase sign-in token the worker checks; Google accounts are verified already, email accounts get a link on sign-up and a **Resend** button in You → Account). The coach's rules live in the worker, so nobody can edit requests to turn it into a free general chatbot. Chat is Premium (checked by the worker) and capped at 30 messages a day; scans and food look-ups share a 60-a-day cap.

1. **Groq key:** console.groq.com → sign up (free, no card) → API Keys → Create. Copy the key.
2. **Cloudflare Worker:** dash.cloudflare.com → sign up (free) → Workers & Pages → Create → Create Worker → name it `anvil-coach` → Deploy → **Edit code**. Delete everything, paste all of `coach-worker/worker.js`, then **Deploy**.
3. **Worker settings → Variables and Secrets:**
   - `GROQ_API_KEY`: type **Secret**, your Groq key.
   - `FIREBASE_PROJECT_ID`: type Text, your Firebase project id.
   - `ALLOWED_ORIGINS`: type Text, your app address, e.g. `https://anvil-abcd.onrender.com`.
4. Copy the worker address (`https://anvil-coach.<you>.workers.dev`).
5. **Render → Environment:** add `VITE_COACH_ENDPOINT` = that address, then **Clear build cache & deploy**.

**The chat is clean** (`src/screens/Spotr.tsx`): tapping Spotr opens it straight away. Empty, it's just Spotr and one line ("Ask me about your training, food or recovery"): no opening message, no suggested questions, no tips, no buttons. Your messages are pills on the right; Spotr's replies are plain text on the left, and long ones arrive as a few short messages with a typing indicator, lists kept whole (`src/lib/chat.ts`). The pen in the header starts a new chat. The chat is told what the tips found, plus water and sleep, but only brings them up when they bear on what you asked. **v6.4 changed the worker's rules: Spotr answers what you asked and stops, with no offers, extra suggestions or follow-up questions; it asks one question, at the very end, only when it can't answer without it. Redeploy `coach-worker/worker.js`.**

**Spotr can change things for you** (`src/lib/spotrActions.ts`, `src/store/spotrDo.ts`): ask in plain words and it does it.
- **Workouts:** create one ("make me a 45-minute home workout for Mondays"), edit one by name ("add face pulls to Push Day", "rename Legs to Lower"), delete one, put a workout on a day or make a day rest, or start one ("start my push workout": the chat closes and the session begins). Edits keep what you didn't ask to change: an exercise that stays keeps its notes and planned weights. An exercise that isn't in the catalogue is added as your own, and says so.
- **Food and body:** log meals ("I had 2 rotis and dal", today or yesterday), remove one of today's meals, add or take off water, log last night's sleep, log weight and measurements, set your calorie and protein targets or water target, change your weekly target or units.
- **Every change shows under Spotr's reply** as one plain line ("Created “Home Full Body” (6 exercises), on Mondays"), with one **Undo** that puts all of them back. Deletes ask first in a small card (**Keep** / **Delete**). Anything it couldn't do says why ("Couldn't find a workout called “Leg Day”").
- **Nothing is trusted:** the server's actions are rebuilt from known fields, numbers are kept in sensible ranges, workout and exercise names are matched carefully (never guessing between two), and anything malformed or unknown is dropped (unit-tested). Spotr sees your saved workouts in full and your weekly plan, so it edits the real thing. It can't claim a change it didn't make: the worker tells older app versions they can't change anything, and tells this one to say only what's in its actions. Not during a workout: Spotr in the session stays advice only.
- **v6.7 changed the worker again:** scans now return each item's weight and per-100 g values (needed to edit a scanned plate accurately), and the worker answers food look-ups by name (they count toward the daily limit). Redeploy `coach-worker/worker.js`. Until then, scanned items can still be scaled and replaced, but Spotr food look-up won't work.
- **v6.6 changed the worker:** redeploy `coach-worker/worker.js`. Until then, Spotr answers but can't change anything (older app versions keep working either way).

**Voice chat** (`src/ui/VoiceMode.tsx`, `src/ui/voiceEngine.ts`, `src/lib/talk.ts`): the mic opens a full-screen voice chat. Spotr answers out loud and listens again; he waits while you think (longer after "and", "um", "matlab"), stops the moment you talk over him or say "stop"/"ruko", fixes common gym mishearings and passes the phone's other guesses to the coach. In the Android app it uses the phone's own recogniser and voice (the `AnvilVoice` plugin, `RECORD_AUDIO` permission); on the web, the browser's. Spotr settings (gear in the chat, or You → Spotr): male or female voice, pitch, speed, read aloud, talk over Spotr.

The model is `openai/gpt-oss-120b` (reasoning low, short replies) on Groq, with lighter models as fallbacks when it's busy. Groq's free plan has per-minute and per-day token limits for the whole app. Spotr sees the user's training log and food log (today's meals, targets and the last 7 days), so it can say exactly what to eat to close the gap. To change it, add a `GROQ_MODEL` variable. The coach only receives the user's own numbers, which are built by `src/lib/coachContext.ts`.

## Plans, trial and UPI payments

ANVIL has **no free tier**. A new account picks the **7-day free trial** (once per email, ever) or a plan: Monthly ₹499 / 30 days, 3 months ₹1,299 / 90 days, Lifetime ₹4,999. The trial covers the basics (logging, programs, records, backup); every plan adds the features below. When no trial or plan is running, a full-screen **plan gate** (`PlanGate` in `src/ui/Premium.tsx`) covers the app until a trial starts or a payment is approved; all data stays saved. Guests are asked to sign in. The admin is never gated, and builds without Firebase (development) aren't either. `gateOf()` in `src/lib/plans.ts`: `full` (paid/lifetime/admin-given), `trial`, `locked`.

**The gate** shows the trial (if unused; needs a verified email) and the three plans, a payment waiting for approval, or the reason a payment was rejected, plus Sign out. The trial never starts by itself. The lock is in the app; the server enforces what costs money (Spotr chat and photo check, paid plans only).

**You → Settings → Premium** is one row (plan and days left); tapping it shows the status and **Payment history**.



| Plan feature | On the trial | Where it's enforced |
|---|---|---|
| Spotr chat, 30 messages a day | Spotr's tips | **Server**: the worker reads the caller's own `entitlements/{uid}` with their ID token and allows paid plans only (HTTP 402 otherwise); app shows the plans |
| Hands-free camera counting | count by hand | app only (runs on the phone) |
| All-time history | last 90 days | app only (data stays on the phone and in the cloud) |
| Est. 1RM and volume trends, stall alerts | best sets, records | app only |
| Unlimited saved workouts | 5 | app only |
| Measurement charts, progress photos | log weight and measurements | app only |
| Spotr photo check (food and physique), unlimited | not included | **Server**: paid plans only, no daily cap |

Features that run only on the phone (and the gate itself) can only be locked in the app. The data behind them is never removed.

**Data** (all enforced by `firestore.rules`, tested in `rules-test/test.mjs`, run by `.github/workflows/rules.yml`):
- `entitlements/{uid}`: `plan` (`free`/`premium`), `until` (ms, null = lifetime), `suspended`, `kind` (`trial`, `monthly`, `quarterly`, `lifetime`, `custom`), `status` (`active`, `expired`, `paused`), `startedAt`, `pausedLeft`. Premium = plan `premium`, status not expired/paused, and no end or an end in the future. Only the admin writes it, except that a signed-in, verified user may start their **one** trial.
- `trials/{email}`: written in the same batch as the trial, never changed or deleted, outlives account deletion. One trial per account, ever; at most 7 days + 1 hour.
- `payments/{utr}`: the 12-digit UTR is the ID, so a UTR works once. Users create only their own, only `pending`, with the amount and length the rules hard-code per plan (499/30, 1299/90, 4999/0). Only the admin reviews, once; an approval must give that plan running into the future **and** write `adminLog/approve-{utr}` in the same batch. Nobody deletes.
- `adminLog/{id}`: admin-only, written with the admin's token email and the server time, never changed.

**How paying works**: Premium → pick a plan → the UPI screen shows a QR drawn on the phone from `upiLinkFor(plan)` (UPI ID `7986568659@ptyes`, payee ADITYA SHARMA and the plan's exact amount, so the UPI app opens with it filled in), the UPI ID with Copy, a "Pay in a UPI app" button on phones, and a UTR box. After sending: "Payment submitted successfully." The status updates live; approval switches Premium on (paid days are added to any time left, trial included), a rejection shows your reason with "Send payment details again".

**Host** (Admin panel → Subscriptions & Payments): overview, payment requests (filter, search by UTR/name/email, approve & switch on, reject with a reason), audit log. Per user (tap them): grant 30 days, 365 days or Lifetime, extend +7/+30, set an end date, pause/unpause, revoke (Lifetime too), reactivate, each with an optional note in the audit log.

**Public pricing page**: `/pricing` (no sign-in). Picking a plan remembers it; the payment screen opens right after sign-in. The same page opens inside the app (web and APK) from "Compare plans and what's included" on the plan screen and in Premium; there, choosing a plan goes straight to its payment step. Every place people pay shows the same small print: prices include GST, one-time UPI payment to ADITYA SHARMA, no auto-renewal, refunds per the Terms, Privacy/Terms links and the support email.

**Deploy steps**
1. Run the rules tests (push, or `cd rules-test && npm install && npm test` with Java installed). When green, publish `firestore.rules` (Firebase → Firestore → Rules).
2. Redeploy the worker: `cd coach-worker && npx wrangler deploy`. It needs no new secret: it reads plans with the user's own token.
3. Deploy the site / build the APK as usual.
4. Give yourself access if you want to test Spotr: Admin → your account → Lifetime.

Old app versions keep working: they read only `plan`/`until`/`suspended`, which keep their meaning (revoke and pause also set `plan` to `free`). An old app can't start a trial or pay; Spotr chat in an old app follows the server's Premium check.

Later, Razorpay: verify the payment on a server (a Worker route with the Razorpay secret as a worker secret, never a `VITE_` variable), then write the same `entitlements` document. "Payment submitted" and "Premium given" are already separate steps.

## Security (v6.9) and getting ready for payments

Audit of v6.8 (rules, auth, admin, worker, headers, dependencies, secrets in code). Fixed in this version:

- **Admin can only be your Google account.** Before, any account with the admin email and a verified address passed; now the rules and the app also require **Google** sign-in (`sign_in_provider == google.com`), so an email/password account can never become the admin. **Publish the new `firestore.rules`** (Firebase console → Firestore → Rules, or `firebase deploy --only firestore:rules`). The rules test covers it.
- **Headers:** `Strict-Transport-Security` (HTTPS only) and `Cross-Origin-Opener-Policy: same-origin-allow-popups` added to `render.yaml`.
- **Node 24** on Render (Firebase 13 requires it; Node 20 builds were running unsupported).
- **Android app:** no cleartext traffic, no backups of app data to other devices, release builds not debuggable, and update downloads accepted only from `https://github.com/`.
- Checked and fine: no keys or secrets in the code; 0 known vulnerabilities in shipped packages (`npm audit --omit=dev`); no unsafe HTML; every user reads and writes only their own data; plans and suspensions are written only by the admin; records and ranks can't be written by any client; the worker verifies Firebase tokens (signature, project, issuer, expiry) and caps size and rate.

**Before taking payments:**
1. A payment must never be trusted from the app. The flow is: app opens checkout (Razorpay or Stripe) → the provider calls **your server** (a webhook on the Cloudflare worker) → the server checks the provider's **signature** → the server writes `entitlements/{uid}` with a Firebase service account. The app only reads its entitlement, as it does now, so Premium can't be faked.
2. Keep entitlement writes server-only: the rules already allow writes only by the admin (and the service account bypasses rules), so no rule change is needed.
3. Store the provider's secret key and webhook secret as **worker secrets**, never `VITE_` variables (anything starting with `VITE_` ends up inside the app).
4. Turn on **App Check enforcement** (steps below) and a Google Cloud **budget alert** before launch.
5. Selling digital subscriptions inside an app installed from Google Play requires Google Play Billing. This APK is installed directly from your site, so a web checkout is fine for it.

## Security (v4.8)

A security audit was run on v4.7 and its fixes are in this version. **Redeploy `coach-worker/worker.js`** to get the worker part.

- **Verified email:** the worker refuses chat, scans and reminders from email accounts that haven't opened their verification link, so throwaway sign-ups can't drain the shared Groq quota. For testing only, a Text variable `ALLOW_UNVERIFIED` = `true` turns this off.
- **Limits:** 60 chats and scans and 20 reminder saves per user a day, and a reminder save that changes nothing doesn't write to KV. These counters live in each worker instance, so they are a soft cap.
- **Hard cap per address (recommended, free):** your worker → Settings → Bindings → Add → **Rate limiting**, variable name **`RATE_LIMITER`**, e.g. 30 requests per 60 seconds. The worker uses it automatically when it's there (one bucket per IP address, checked before anything else).
- **Request size:** the worker refuses anything over 3.2 MB (the largest real request is a compare scan with two photos) before reading it.
- **Local testing:** the worker no longer accepts `http://localhost` unless you add a Text variable `ALLOW_LOCALHOST` = `true`. Leave it off in production.
- **Firestore App Check:** the rules already keep every user to their own data; App Check also stops scripts outside the app from writing to your project. In this order:
  1. Google Cloud console (same project) → **Security → reCAPTCHA** (Fraud Defense) → **Create key** → type **Website**, domains: your Render address (e.g. `anvil-abcd.onrender.com`) and `localhost` if you test locally. Leave "Use checkbox challenge" off. Copy the key ID.
  2. Firebase → App Check → Apps → anvil → **Fraud Defense (reCAPTCHA Enterprise)** → paste the key ID, TTL 1 day → Save.
  3. Render → Environment → add **`VITE_APPCHECK_SITE_KEY`** = the same key ID → **Clear build cache & deploy**.
  4. Wait a day or two, then Firebase → App Check → **APIs → Cloud Firestore**: check that most requests are *verified*, then press **Enforce**. Do not enforce before step 3 is live, or sync stops for everyone (anyone still on an old version syncs again after the update).
  Also set a budget alert in Google Cloud → Billing.
- **Hosting headers:** `render.yaml` and `firebase.json` now send `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` (camera for this site only). On Render, a Blueprint sync applies them; or add them by hand under the service's **Headers**.
- **CSV export:** names and emails that start with `=`, `+`, `-` or `@` are written as text, so a spreadsheet can't run them as formulas.
- **Sign out** now turns off this phone's training reminder first, so the next person on the phone doesn't get it.

## Spotr scanner (food and physique)

Body → **Log food** → **Scan a photo** for food; Body → Weight & photos → **Spotr check** for a physique photo. Paid Premium only (not the trial), unlimited; the worker checks the plan. Vision model: `GROQ_VISION_MODEL` if set, then `qwen/qwen3.8-27b` (Groq's vision model since it shut down the Llama 4 models in July 2026), short thinking first, then instruct mode. An unknown model is skipped. If the check fails, the app shows the error code (e.g. 401 = bad Groq key, 404 = model gone, 413 = photo too big). More Groq keys: add `GROQ_API_KEY_2` and `GROQ_API_KEY_3` as secrets (each from a different Groq account); the worker spreads requests over them and moves on when one is rate-limited or rejected. The host account (unfazed.adibiz@gmail.com, verified in the signed token) always counts as paid in the worker.

- **What it does:** the model decides whether the photo is food or a physique photo. If it can't tell, it says so. Photos of children are skipped entirely.
- **Food accuracy:** the model only identifies each item and estimates its weight from cues in the photo (plate size, katori, roti count…). For the reference foods the nutrition numbers come from a reference table in the worker (USDA FoodData Central; IFCT-style values for Indian staples). Other dishes use the model's per-100 g values, which the worker checks: macros can't add up to more than the food's weight, and calories must agree with the macros. The worker returns each item's weight and per-100 g values so it can be edited exactly. Every result is labelled as an estimate.
- **Thinking mode:** scans run with reasoning switched on (`reasoning_effort: medium`, reasoning hidden). If Groq rejects that or returns unusable JSON, the worker retries once in plain mode.
- **Food:** the result lists what's **On the plate**, each item with its amount, calories and protein, under the plate's totals. Tap an item to fix what the scanner got wrong: change the amount in servings or grams (its numbers update from its per-100 g values), **Replace** it with the right food from the search (the weight is kept), or **Remove** it. **Add food** adds something it missed. Once changed, the plate is marked **Edited** and logs with its corrected name and amounts (e.g. "3 rotis, 1 katori rajma masala"). The maths lives in `src/lib/plate.ts` (unit-tested). Log it adds the meal to the day view. The day shows totals against targets, what's left, XP and a protein streak. **Add food** logs a meal by hand, **Log again** re-logs one with a tap, and **What to eat** asks Spotr chat what to eat for the rest of the day. Targets are estimated from the profile (Mifflin-St Jeor plus training days) or set by hand. Each day keeps the targets it was logged with.
- **Physique:** shows up to 3 observations and changes since the latest earlier photo in the same pose, plus muscles that look under-worked compared with the training log (this part needs at least 4 sessions in 4 weeks). It never gives body fat, weight, ratings or appearance comments; the worker filters those out as a second line of defence. Save to my photos adds it to Body → Weight & photos with its date and pose, where any two photos can be compared side by side.
- **No scan history:** a scan is deleted, photo included, as soon as its result is closed. Spotr only lists scans still waiting, failed, or finished but not opened yet. Version 4.2's saved scans are removed on first launch.
- **Privacy:** the photo is redrawn on a canvas, which strips EXIF and location, and resized to 1024 px. Only the worker sees it, and it isn't stored there. The food log and progress photos stay on the phone; the JSON backup (You → Backup) includes the food log.
- **Offline:** a scan taken offline is analysed automatically when the phone is back online.
- **Midnight:** "Food today" rolls over at 12 AM local time on its own, and again checks the date whenever the app comes back to the foreground.
- **Limits:** Groq's free plan is shared by the whole app (about 1,000 requests a day), so it isn't truly unlimited. Code: `src/store/scans.ts`, `src/store/food.ts`, `src/screens/Scan.tsx`, `src/lib/nutrition.ts`.

## XP and rank

Rank comes from XP, recomputed from your logs every time (`src/store/xp.ts`).
- **Training:** 10 per finished workout with 3+ sets, 1 per set (up to 40), 5 per beaten record (up to 5).
- **Food, per day:** 5 for hitting the protein target (90%+), 5 for calories within 10% of target, 2 for logging 2+ meals. Logging a meal says which goals it hit and the XP it earned (or cost, if it takes calories past the target). Food XP is counted on this phone.
- **Recovery:** 3 a day for finishing a cool-down stretch, also counted on this phone.
- **Daily quest:** 15 when it's done (below).

## Daily quest

One goal a day on the Train tab, right under Today, in a card with a soft warm glow (it rests once the quest is done; still under reduced motion), worth 15 XP when it's done that day (`src/lib/quests.ts`, unit-tested). A new one comes at midnight. A quiet "Quest done · +15 XP" note comes when it's finished, wherever that happened (a workout, a meal, a cool-down or a sync), and never twice. Food and cool-down quests take you to the right place when tapped.
- **Training days** (your split's, or every other day with no split): finish a workout (3+ sets), or, once you have 3+ sessions, rotating with **do your usual number of working sets** (your average session over 4 weeks, rounded to 5, 10 to 40, counting every session that day) and **beat a personal record**.
- **Rest days:** a cool-down or mobility session, rotating with **hit your protein target** if you've logged food on 3+ of the last 14 days, or **log 2 meals** if you haven't.

A day's quest is picked from your split and what happened before that day, so what you do during the day never changes it. Like the streak, rest days follow your split as it is now. It's worked out from the logs like all XP: delete the session and the quest (and its 15 XP) goes back. Quests started on 22 November 2026; earlier days earn nothing. Food and cool-down quests count this phone's logs, like their own XP.

## Warm-up, cool-down and Detail work

**Every session is warm-up → sets → cool-down** (`src/store/sessionFlow.ts`).
- **Warm-up (mandatory):** starting any full workout (a plan, an empty workout or hands-free) opens a 3–4 minute bodyweight warm-up first. The sets open only once it's done. You can minimise and come back; Train shows "warm-up first". Sessions that already have ticked sets (from before this update) skip it.
- **Smart, per session:** the warm-up and cool-down read the session's own exercises, not just muscle groups. Each exercise is matched to a movement pattern (horizontal/vertical push, horizontal/vertical pull, squat, hinge, biceps, triceps, calves, core, neck), the first lifts count most, and the day is named ("push day", "leg day", "full-body day"…). Moves are scored by how much of the session they prepare or stretch, and once a pattern is covered its weight halves, so a squat + bench day gets some of both. A squat day warms up with high knees, squats and lunges; a deadlift day with leg swings, hip hinges, cat-cow and glute bridges; a pull day with wall slides, cat-cow and T-spine rotations. Each move says what it's for ("Preps your Bench Press", "After your Overhead Press"). An empty session uses today's planned workout. 18 warm-up moves in all.
- **Cool-down (mandatory after every full workout):** Finish → Cool down. The workout is saved only when the cool-down is done; "Back to workout" returns to the sets. Hands-free sessions end the same way.
- **What counts:** a warm-up or cool-down counts once at least 60% of its time was actually done (and at least a minute). Skip too much and it asks you to go again. Every finished cool-down also earns 3 recovery XP a day.
- **Guided screen** (`src/screens/CoolDown.tsx`, clock in `src/lib/cooldownTimer.ts`): the move's name, a posture diagram, the timer under it, and 3 form cues. Warm-up diagrams animate between the two positions of the move. Pause, skip and back; the screen stays on; the end of each move plays the "timer over" chime. The clock runs on timestamps, so a phone that sleeps catches up correctly.
- **Hold choice:** each stretch is held **30 s, 1 min or 3 min**, chosen before starting and changeable on any stretch (applies from that stretch on, remembered on the phone).
- **Routines** (`src/lib/stretches.ts`): 13 standard static stretches ordered standing → floor, then **Kegels**, then **cobra and child's pose: every cool-down ends with these two**. Quick = the 4 stretches that matter most after that session + Kegels, cobra, child's pose; Full body = all 14.
- **Kegels:** 10 guided reps, each a squeeze then a relax of the same length, with a big countdown for every squeeze and relax ("4 · Squeeze · rep 2 of 10"), a bar that fills with each one, a tick and a buzz as each squeeze starts and a buzz as each relax starts. Squeeze length **3 s, 5 s or 10 s**, chosen on the Kegels screen (remembered; changing it mid-set restarts the set at rep 1).
- **Posture diagrams** (`src/lib/poses.ts`, drawn by `src/ui/Figure.tsx`): original stick-figure drawings on a 120×100 grid, with the stretched or working part in the accent colour, plus simple props (bench, step, bar, dumbbells, cable) where the exercise needs them. Every stretch, warm-up move and Detail work exercise has one (unit-tested).
- **Also on its own:** Train → Stretch runs the cool-down any time.
- **Detail work** (`src/lib/detailWork.ts`, `src/screens/DetailWork.tsx`): 5 groups most programs skip: Neck, Forearms & grip, Calves & shins, Rear delts & rotator cuff, Obliques & serratus. Each has why it matters, safety notes (neck: start with no weight, slow, stop with pain, tingling or dizziness), sets × reps and when you last trained it. **Start as a finisher** opens a short session straight to the sets, with no warm-up or cool-down (it's a few accessory exercises, not a full workout), and Finish saves it at once; during a workout it says **Add to current workout**, and that workout keeps its cool-down.
- **How to do them:** tap any Detail work exercise for a large animated diagram and numbered how-to steps; the same diagram shows on the exercise's page.
- **New exercises:** a **Neck** muscle group (Neck Isometric Hold, Neck Flexion, Neck Extension, Lateral Neck Flexion) and Push-Up Plus (serratus), also in the exercise picker.

## Hands-free (camera rep counter)

Train → **Hands-free**. Bodyweight reps only: push-ups, squats, lunges, glute bridges, calf raises, sit-ups, dips and pull-ups.

- **Flow:** pick an exercise, set reps, sets and rest, then go to the full-screen camera. Each set logs itself at the target, rest runs, and the next set starts on its own. The only controls are an X to leave and Finish once a set is saved.
- **Logging:** a set logs exactly like a ticked set: same session, history, PR rules, sounds and rest timer.
- **Privacy:** MediaPipe Pose runs on the phone. No video is uploaded or saved.
- **Camera counter pack (~22 MB):** served from this app, not a third-party CDN. The pose model is in `public/pose/`, and the WebAssembly runtime is copied from `node_modules` by `scripts/copy-pose.mjs` before every build. `src/lib/poseLoader.ts` downloads it once with a real progress bar, keeps it in Cache Storage so it works offline afterwards, and falls back from GPU to CPU on phones where the GPU path fails.
- **Front or side:** push-ups and squats count with the phone facing you or to your side. Facing the camera, the elbow or knee points at the lens, so its on-screen angle barely changes; there the counter switches on its own to how far your body drops (shoulders toward hands, hips toward ankles), calibrated to your own top position. The counting line matches the side view: shoulders down to 55% of their top height above the hands, hips down to 78% of standing height (≈ a 105° knee). Glitch frames (a hand thrown elsewhere, shoulders suddenly narrower) are dropped, and if tracking drops for up to 2.5 s at the bottom of a deep push-up (your face at the lens), the rep still counts once you're seen coming back up.
- **Phone orientation:** the gravity sensor tells the form checks which way is up, so the phone can stand upright or lie on its side.
- **Form checks:** `postureOf` in `src/lib/poseSignals.ts` checks the whole body, not just the counted joint. Examples: a straight horizontal body for push-ups, chest up for squats, hands on the bar for pull-ups, straight knees for calf raises. A rep with 3 or more bad-form frames is not counted, and the reason shows on screen as it happens.
- **Skeleton:** `src/ui/skeleton.ts` draws the tracked body over the camera. The counted joints are orange, the lines turn red while form is wrong and gold while tracking is unsure.
- **Engine:** `src/lib/repEngine.ts`. It handles arming, median-of-3 smoothing, adaptive anchoring, side locking, minimum duration, pause and travel, target lock, explained rejections, and pausing on low confidence.
- **Tests:** `src/lib/__tests__/repEngine.test.ts` simulates landmark frames through the engine. It covers 50 noisy sets across all 8 movements, shallow reps, alternating lunges, wide-stance squats, side-on and front-on push-ups, front-on squats, and a real phone recording of front-on push-ups (`fixtures/pushup-front-video.json`).

## Where things are

| Path | What |
|---|---|
| `src/index.css` | The only place colours exist. The "Tempered" palette: true black (dark) or system grey (light) surfaces, monochrome selections and small controls, ANVIL orange for the main button on each screen and for progress (rings, the streak flame, worked muscles in diagrams, charts), and one colour each for food (green), water (blue) and sleep (indigo) on their icon and meter. No gradients or glows. Type: Geist for all text and Mona Sans for page titles, big numbers and hero words (`.display`, `.display-num`; `.strong` is the bold Geist style for section and row titles), both self-hosted variable fonts bundled from `@fontsource-variable` and precached for offline. Characters outside their Latin sets (arrows, ≈) fall back to the phone's font. Big numbers that tick or step use Geist's tabular figures, since Mona Sans draws its tabular zero with a slash. Every button gives a little on press (`scale: 0.965` on a spring), every tap target is at least 44 × 44 through an invisible larger hit area, sheets slide up (420ms) and back down when closed, screens and tabs enter with a short fade and 8px rise, and reduced motion cuts animations to 1ms. While something real is loading (the account after sign-in, progress photos, a photo being analysed, the admin list) a skeleton in the shape of what's coming appears, only if it takes longer than about 0.2s (`Skeleton`, `useDelayed` in `ui/kit.tsx`). |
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
