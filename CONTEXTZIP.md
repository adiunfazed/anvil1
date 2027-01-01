# CONTEXTZIP.md

This ZIP was packaged by contextzip from the project **anvil** (Vite + Node.js + Android + Java).
Paths are relative to the project root.

Snapshot: 1-9f59gt
Size: 258 files, 652,977 tokens (o200k_base).

## Changes in 6.37.1

- Restored binary assets that the zips had been dropping since about 6.21 (so the GitHub repo lost them): Android launcher icons (`res/mipmap-*dpi/ic_launcher*.png`), launch screens (`res/drawable*/splash.png`), alarm tones (`res/raw/anvil_rise|pulse|forge.wav`), and the web icons (`public/icon.svg`, `icon-maskable.svg`, `icon-192/512(.maskable).png`, `apple-touch-icon.png`, `public/shortcuts/*.png`), all taken unchanged from the v6.20.1 package. Also `.env.example`. Every `@mipmap/@drawable/@raw/...` reference in the Android app is now checked to resolve to a file in the repo. ALWAYS keep these files in future zips.

## Changes in 6.37.0


- Build fix: `@mediapipe/tasks-vision` is pinned to exactly `1.1.1` (was `^1.1.1`, which let npm pull 1.5.0: it drops the no-SIMD wasm files `scripts/copy-pose.mjs` copies, and removes `FilesetResolver.isSimdSupported`, the old "pre-existing" tsc error in `poseLoader.ts`). 1.1.1's files match `public/pose/wasm` byte for byte. `package-lock.json` is now shipped in the zips (the repo's old lock had `@vitejs/plugin-react` 6.1.2, which needs a newer Vite). Verified: clean `npm install && npm run build` from the zip.

- Effects: the Appearance "Switches" section is now "Effects" (same `toggle` setting and `data-toggle` attribute, no data change). One template drives switches, rings, the set tick, fills, bursts and slider thumbs. Rings and the tick read CSS variables set on the nearest `[data-toggle]` element (`--fx-1`, `--fx-2`, `--fx-glow`, `--fx-on`, `--fx-pace`, `--fx-anim`, `--fx-cap`, `--fx-knurl`), so a preview card can wear its own effect; Classic and Dumbbell reset them to `initial`, falling back to the theme's `--heat`. `SquareRing` (`ui/marks.tsx`) strokes with a per-instance gradient (`useId`, `.fx-stop-1/2`) and `.fx-ring` (glow or heartbeat; `.fx-ring.ring-in` keeps the draw-in). Used by the rest ring (Runner, Hands-free), Train's weekly ring, the cardio ring and the studio preview. `.fx-tick` replaces `btn-primary` on a done set tick (Runner) and the hands-free "all sets done" badge. Effect cards in the studio show switch + mini ring + tick. Reduced motion stops the glow.
- Sign-in flash at launch: `sync.ts` has `isAuthKnown()` (false until Firebase's first auth answer; true after 8 s if it never answers). `useAuthKnown()` in `ui/Premium.tsx`. `PlanGate` only treats "no user" as a guest once auth is known; Spotr's "Sign in to chat" and You's account card ("Checking your account…") wait for it too.

## Changes in 6.36.4

- Several Groq keys in the worker: `GROQ_API_KEY`, optional `GROQ_API_KEY_2`, `GROQ_API_KEY_3` (secrets). `groqKeys(env)` dedupes; `groqPost(env, body, fetchFn, timeoutMs)` starts on a rotating key and moves to the next on 429/401/403, returning any other answer as is (the last 429 if all are limited). Chat (`chatModel`), photo check (`vision`) and food look-ups all go through it; "not configured" now means no key at all. Each key should come from a different Groq account (limits are per organisation).

## Changes in 6.36.3

- Photo check fix (worker): Groq shut down `meta-llama/llama-4-scout-17b-16e-instruct` (17 Jul 2026) and the Llama 4 Maverick model, so every scan returned 502. `visionModels()` is now `[GROQ_VISION_MODEL, 'qwen/qwen3.8-27b']` (the 6.34 claim that this id was invalid was wrong). Qwen modes: `reasoning_effort: 'low'` + `reasoning_format: 'hidden'` (temp 1.0, top_p 0.95), then `reasoning_effort: 'none'` (temp 0.7, top_p 0.8). Chat fallbacks: `openai/gpt-oss-20b, qwen/qwen3.6-27b` (Llama 3.x also shut down, Aug 2026); qwen chat runs with thinking off.
- Host access in the worker: `verifyFirebaseUser` also returns the token's email; `HOST_EMAIL` with a verified email counts as paid (the host has no entitlement doc, so chat and photo check were refused with 402).
- A failed scan now shows the upstream status: the worker's 502 carries `status`, and `scans.ts` shows "The photo check didn't work (404). Try again."

## Changes in 6.36.2

- The plan screen (`PlanGate`) and the paywall now use the pricing page's `PlanCard` (big price, struck price, per-day + Save chip, badges, turning border on 3 months, ring + radio when chosen) instead of `PlanRow`, which is removed along with its `.pr*` CSS (that CSS also clashed with the PR-celebration `.pr-chip`). Trial card text: "Logging, programs and records. No payment." Headline is always "Choose your plan"; subtitle "Start with 7 days free, or go Premium." when the trial is open.

## Changes in 6.36.1

- Plan screen, paywall and pay step decluttered and made glassy. `PlanRow`: "Free trial · 7 days · Logging and programs · ₹0", paid rows "₹x/day · Save y%", Lifetime "Pay once"; frosted `.pr` / `.pm-glass` (translucent surface, 24px blur, hairline + top highlight), muted chips, heat-tinted selected state. `PlanGate` uses `.pm-aura` (soft ember radial glow), short title + one-line subtitle, no feature list. `PlanIncludes` removed. `PayTerms` is now one line: "Incl. GST · No auto-renewal · Terms · Privacy" (payee is on the QR card: "₹x to ADITYA SHARMA"; refunds and contact live in the Terms). Pay step: no numbered steps; the UTR field says what to enter. The plans sheet sizes to its content (only the pay step is tall). "Compare plans" is a quiet muted link.
- Pricing page: 4 FAQs (pay, auto-charge incl. GST, when it ends, payment gone wrong), footer "Terms · Privacy · email", glass plan cards, aura background in the app.

## Changes in 6.36.0

- Payment QR is generated on the phone from `upiLinkFor(plan)` (`lib/plans.ts`: `pa`, `pn`, `am` with two decimals, `cu=INR`, `tn`), by `PlanQr` in `ui/Premium.tsx` using the `qrcode` package (lazy import, SVG). Scanning opens the UPI app with the amount filled in. `public/upi-qr.png` is removed. Payee unchanged: `7986568659@ptyes`, ADITYA SHARMA. Verified by decoding each plan's QR (499.00 / 1299.00 / 4999.00) and matching the "Pay in a UPI app" link.
- New shared pieces in `ui/Premium.tsx`: `PlanRow` (compact radio row: name, badge, day rate + saving + days, price, struck price), `PlanIncludes` (3 lines), `PayTerms` (GST included, one-time UPI to ADITYA SHARMA, no auto-renewal, refunds per Terms, Privacy/Terms via `LegalSheet`, support email), `ComparePlansLink`. `PlanCards` and `PREMIUM_FEATURES` removed. `SUPPORT_EMAIL` in `lib/plans.ts`.
- `PlanGate` and the paywall use the rows + includes + compare link + `PayTerms`; CTA reads "Continue · ₹price". The pay step shows "Paying ADITYA SHARMA" and `PayTerms`. A guest opening the paywall with a plan lands on the plans step (was an empty pay step).
- In-app pricing: `InAppPricing` in `screens/Pricing.tsx`, mounted in `App.tsx`, shown by `ui.pricing` (z-49, back-stack aware via `useLayer`). `Pricing` takes `inApp {close, choose}`: X instead of "Open the app", no trial CTAs or sticky bar, plan buttons close it and open that plan's payment step. From the paywall, `openPricing` closes the sheet first and opens the page 320 ms later so back-stack entries don't race. Both modes gained GST and "payment goes wrong" FAQs and a footer with Privacy/Terms and contact.
- Terms §7: payee and GST on the Paying line; refunds: unmatched, duplicate or wrong-amount payments are refunded to the source account, others per consumer law. Effective date 1 January 2027.

## Changes in 6.35.0

- No free tier. `gateOf()` (`lib/plans.ts`): `full` (paid, lifetime, admin custom), `trial`, `locked`. `usePlan()` now returns `premium` = full and `gate`. The 7-day trial = the old Free features (no AI, no Premium extras); every Premium gate (`requirePremium`, `PremiumLock`, `canAddTemplates`, photo check) needs `full`.
- `PlanGate` (`ui/Premium.tsx`, z-48 so the payment sheet opens above it) replaces the plan choice: covers the app when locked (after onboarding), shows the trial (if unused) and plans, a pending payment, or the last rejection, plus Sign out; guests get Google / email sign-in. Admin never gated; no gate when Firebase isn't configured. The old "Free" option and per-phone choice record are gone.
- Worker: Spotr chat now paid plans only (402 for trial and no plan). REDEPLOY THE WORKER.
- Copy: pricing page (Trial vs plan, FAQ), Terms section 7, privacy, README.

## Changes in 6.34.0

- `coach-worker/wrangler.toml`: placeholder `[vars]` removed and `keep_vars = true` added, so a Wrangler or Git deploy keeps the variables set in the Cloudflare dashboard instead of overwriting them with placeholders.
- Pricing presentation: `pitchOf()` in `lib/plans.ts` (day rate, Monthly-equivalent struck price, % saved, badges; tested). `PlanCard`/`PlanCards`/`TrustLine` in `ui/Premium.tsx` used by the plan choice, the paywall and `/pricing`; `.pc` CSS (turning border on 3 months, shining badge, radio dot) and `.rv` scroll reveal in `index.css`. `/pricing` rebuilt: outcome headline, ₹0 trial CTA, plan cards (3 months raised), What you get, Free vs Premium, FAQ (incl. no auto-charge), final CTA, a sticky trial bar after the hero scrolls away. No invented reviews or counters.
- Plan choice: `PlanChoice`/`ChoiceScreen` in `src/ui/Premium.tsx`, mounted in `App.tsx`. Shown after sign-in + onboarding when the plan is known from the server, not Premium, no pending payment, not paused/suspended, and no choice recorded on this phone (`anvil:planChoice:<uid>`). The trial no longer auto-starts: `startTrial`/`trialAvailable` in `src/store/billing.ts`. `account.ts`: `planIsKnown()` (server answer, `includeMetadataChanges`).
- You → Settings: `PremiumRow` (one row → status sheet → Payment history sheet) replaces the big Premium card; Weights moved out of the Appearance card into its own row with `UnitSwitch` (kit.tsx, `.us` CSS, follows the switch template).
- Spotr photo check (kind `scan`/`compare`): worker `planOf()` returns `{ premium, paid }`; scans need `paid` (not the trial), no daily cap; food look-ups keep the 60/day cap; chat checks Premium and 30/day. The vision model default (`qwen/qwen3.8-27b`, not a Groq model) is why photo check failed: now `visionModels()` falls back to Llama 4 Scout/Maverick. App: `requirePaid()` on both scan buttons; 402 message in `store/scans.ts`.
- Admin Subscriptions reloads payments only when the user list reloads.
- REDEPLOY THE WORKER.

## Changes in 6.33.0

- Rules test fix: the Firestore emulator refuses a rules file outside its folder, so `npm test` in `rules-test` now copies `../firestore.rules` in first (`rules-test/firebase.json` points at the copy, which is git-ignored). `firebase.json` hosting headers also allow the microphone.
- ANVIL Premium (freemium; data never locked). Full write-up: README → "Plans and UPI payments". Prices 499/30, 1299/90, 4999/lifetime, 7-day trial once per email.
- `src/lib/plans.ts`: extended `Entitlement` (`kind`, `status`, `startedAt`, `pausedLeft`), `PLANS`, UPI ID/name, `upiLinkFor`, `checkUtr`, `accessOf`, `extendFrom`, `pickPlan`/`pickedPlan`, limits (`FREE_TEMPLATES` 5, `FREE_HISTORY_DAYS` 90, `CHAT_PER_DAY` 30). Removed `extendUntil`. Tests: `__tests__/premium.test.ts`.
- `src/store/account.ts`: trial starts automatically on sign-in (entitlement + `trials/{email}` in one batch); `getPlan()`; `writeEntitlement` keeps every field.
- new `src/store/billing.ts` (payments, live own payments, host review/access in batches with `adminLog`), `src/ui/Premium.tsx` (paywall + UPI pay screen + status, locks, notice, You → Premium), `src/screens/HostBilling.tsx` (Admin → Subscriptions & Payments), `src/screens/Pricing.tsx` (`/pricing`, routed in `main.tsx`). (6.36.0: the static `public/upi-qr.png` was replaced by a generated QR with the amount.)
- Gates: Spotr chat (`Spotr.tsx`, server-side in the worker), Hands-free tile (`Train.tsx`), history 90 days (`Workouts.tsx`, `ExerciseSheet.tsx`), 1RM/volume trends (`ExerciseSheet.tsx`), stall insights (`Spotr.tsx`), 5 saved workouts (`Builder.tsx` createWorkout, `Summary.tsx`, `ProgramSheet.tsx`, `SplitWizard.tsx`), measurement charts and photos (`Body.tsx`). Admin user sheet (`Admin.tsx`) manages Premium with audit.
- `firestore.rules`: `entitlements` (admin, or the user's one trial), `trials`, `payments`, `adminLog`. Tests added to `rules-test/test.mjs`; new workflow `.github/workflows/rules.yml`. PUBLISH THE RULES after the workflow is green.
- Worker: `hasPremium()` reads `entitlements/{uid}` over Firestore REST with the caller's token (no service account); Free → 402 `premium`; 30 chats/day; `premiumOf()` same test as rules. More fallback models, a wait-and-retry round when all are busy, lighter history/context; rules prompt uses corrections from earlier messages. REDEPLOY THE WORKER.
- Spotr app: error notices are no longer sent back to the coach as history (`failed` flag); voice passes the recogniser's other guesses; `askCoach` retries once on busy and recognises the Premium reply.
- `render.yaml`: `Permissions-Policy` now allows `microphone=(self)` (it blocked the mic on the website).
- Legal: privacy (payment data, trial record, kept after deletion) and terms (plans, prices, trial, UPI, ending).

## Changes in 6.32.0

- Dumbbell switch bug: the `::before` bar selector was written as `A, B::before`, so the first half styled the whole switch as a 2 px absolute line (knob fell under the label). Now `A::before, B::before`.
- Coach worker (`coach-worker/worker.js`) — REDEPLOY the worker (`wrangler deploy`) for these:
  - `chatModel()`: light requests (max 2000 completion tokens, reasoning low; 900 for non-reasoning models), 25 s timeout, falls back through `chatModels(env)` = `GROQ_MODEL` then `GROQ_FALLBACK_MODELS` (default `openai/gpt-oss-20b,llama-3.3-70b-versatile`) on 429/5xx/400/404, waits out a Retry-After of up to 3 s once. Cause of "The coach is busy": 6000-token replies with medium reasoning exhausted Groq's per-minute token limit.
  - Context cap 16000 → 12000 characters.
  - `RULES`: helps with everyday life (study, work, focus, small talk) briefly; reads messages as possibly misheard speech (fillers, merged words, Hinglish) and answers the meaning; the old "off-topic: refuse" rule is replaced by short practical answers, neutral on politics/religion, refuse harmful.
  - Tests in `coachWorker.test.ts`.
- Switch style carried into: `.fx-fill` progress bars (workout progress in `Runner.tsx` ×2, `Quests.tsx`, `CoolDown.tsx`: lava/blood/water/bloom fill in the template colours and move; dumbbell adds plate notches; classic unchanged), `.burst` particles on ticking a set (`Runner.tsx`), and `.rng` slider thumbs (Spotr voice). All off with reduced motion.

## Changes in 6.31.1

- Build fix: `AnvilVoicePlugin.java` confidence scores are added to the JSArray as a `Double` object (`JSONArray.put(double)` throws a checked `JSONException`, which failed `compileReleaseJavaWithJavac`).
- Switches reworked (`kit.tsx` `Switch`, `index.css` `.tg` block): the knob is now `.tg-knob` (moves) + `.tg-core` (what you see, remounted on each flip so it squashes) + `.tg-ring` (a ring pulses out on every flip, on and off; never on first paint). Glyphs show dimmed when off and light up when on.
- Blood knob: a heartbeat line that beats, with the red pulsing in time (replaces the drop). Water knob: waves that flow (replaces the drop). Lava cracks glow, the dumbbell lifts and shines, the bloom flower keeps turning and its colour flows. All loops run only while on and stop with reduced motion.

## Changes in 6.31.0

- Spotr voice: new `src/lib/voicePick.ts` (+ tests) reads male/female from voice names (Google `en-in-x-end` etc., `#male`/`#female`, Microsoft/Apple names) and picks installed before streamed, Indian English first; with no voice of the chosen kind installed it moves another voice's pitch and says so in settings. New `src/store/voicePrefs.ts` (this phone only, localStorage `anvil:voice`): gender, pitch, speed, read aloud, talk over Spotr.
- `AnvilVoicePlugin.java`: `voices()`, `openVoiceSettings()` (Android TTS settings), `speak` takes `voice`, `pitch`, `rate` and applies only what changed. `voiceEngine.ts`: `listVoices`, `currentPick`, `openVoiceSettings`; voices are listed when the chat opens so the first answer starts at once.
- new: `src/screens/SpotrSettings.tsx` (voice, voice chat, Meet Spotr, app tour). Opened from a gear in the Spotr chat header and from You → Spotr (this replaces the old Help sheet). VoiceMode follows read-aloud and talk-over.
- Switches: `kit.tsx` `Switch` (used by `Toggle`, everywhere) with templates in `index.css` (`.tg`, selectors on the page's `data-toggle` or the switch's own `data-kind`): classic, lava, blood, water, dumbbell, bloom. Effects run only while on and stop with reduced motion. `Appearance.toggle` ('auto' = match theme: dark/light lava, crimson blood, arctic/cyber water, emerald/sandstone dumbbell, blossom bloom); `resolve()` sets `data-toggle`. Studio has a Switches rail of live samples and a switch in the preview.
- New theme `blossom` (soft blush, rose pink; light base).
- `firestore.rules` `validLook`: adds `toggle` and `blossom` — deploy the rules, or saving the look to the account fails for these. `rules-test/test.mjs` updated.
- Slider styles `.rng` in `index.css`.

## Changes in 6.30.0

- Android microphone: the manifest never declared `RECORD_AUDIO` (so Android never listed Microphone for ANVIL) and had no `<queries>` entry for `android.speech.RecognitionService` / `TTS_SERVICE` (invisible on Android 11+). Both added. Android WebView has no Web Speech API, so voice now goes through a new native plugin.
- new: `android/.../AnvilVoicePlugin.java` (registered in `MainActivity`): permission alias `mic`, `status`, `requestMic`, `openSettings`, `start` (SpeechRecognizer, en-IN, partials, 5 alternatives, gym biasing strings on API 33+, events tagged per utterance), `stop`, `cancel`, `speak`/`stopSpeaking` (TextToSpeech, best en-IN voice, word progress). Stops mic and voice on pause.
- new: `src/ui/voiceEngine.ts`: one API over the plugin (Android) and SpeechRecognition/speechSynthesis (web).
- new: `src/lib/talk.ts` (+ `__tests__/talk.test.ts`): adaptive end of turn (`turnWait`), mishearing fixes (`fixHeard`), alternative choice (`bestHeard`), echo/barge-in (`isEcho`, `interrupts`, `afterEcho`, `stopWord`), `speakable`, `yesNo`.
- new: `src/ui/VoiceMode.tsx`: full-screen voice chat (listen → think → speak → listen; voice or tap barge-in; waits while you think; rests after 20 s of silence; spoken yes/no answers a pending delete; Open settings when the mic is blocked). Also `MicButton`.
- `src/screens/Spotr.tsx`: uses VoiceMode; `send(text, spoken)` returns the reply; spoken turns add a voice hint to the coach context (misheard words, short spoken replies) and skip typing delays. Auto-reopen logic removed.
- deleted: `src/ui/Voice.tsx`, `src/lib/askBack.ts`, `src/lib/__tests__/askBack.test.ts`; `.mic-soon` CSS replaced by `.vm-dot`.
- Keyboard: `capacitor.config.ts` `captureInput` was `true`, which replaces the keyboard's InputConnection with a bare `BaseInputConnection` — that broke swipe typing, suggestions, autocorrect and cursor moves in every field. Now `false`. Text fields got `enterKeyHint`, `autoCapitalize` and composition-safe Enter handling; exercise/food searches use `useDeferredValue` so typing never waits on the list.
- Needs an APK build to verify the native side (no Android SDK in the build sandbox; Java was compile-checked against API stubs only).

## Changes in 6.29.0
- Train tab: the quest card uses the normal card surface, no glow. The feature cards (Run on Android, Yoga, Stretch, Detail work, Hands-free) are unchanged.
- You tab: Equipment, sessions, sets per muscle, default rest and bar/plates moved into a "Training" sheet; App tour and Meet Spotr into a "Help" sheet; "Back up body data" moved to Your data. Nothing removed.
- Weekly recap: Share button renders a branded card (ui/recapCard.ts) and opens the share sheet.
- Reminders: usualTrainingTime() (lib/remindPlan.ts) suggests a time 15 min before your median start over the last 8 weeks (4+ sessions).
- Appearance sync: settings.appearance { theme, style, reduceMotion } saved with the account and adopted on other devices; firestore.rules validLook() checks it (rules tests added in rules-test/test.mjs, run them with the emulator before deploying the rules).
- Onboarding "Pick your look" uses the live Mode and Theme cards and re-themes the screen as you tap.
- Duplicates: nameKey()/findByName() (lib/catalogue.ts) match singular/plural/hyphens/aliases in search and in the new-exercise form ("Use it").
- Unknown custom exercises: the form asks Spotr (existing coach endpoint) once the name settles; the answer is accepted only if section/equipment/muscles are known values (parseExerciseInfo).
- Motion: tab entrance uses transform; presses settle with a small spring. Reduced motion respected.
- Version 6.29.0 with a What's new entry; tests added.

## Changes in 6.28.0
- Appearance Studio (You → Settings): Light, Dark, System and five themes (Arctic, Sandstone, Crimson, Cyber, Emerald), each with three styles (Classy, Bold, Minimal), plus Reduce motion. Live, isolated preview pinned on top; Apply / Cancel / Reset. Retired trial themes and styles (Obsidian, Inferno, Royal, Titanium, Aurora; Glow, Glass, Gradient) map to their nearest survivor if saved.
- Themes are semantic tokens in src/lib/appearance.ts mapped onto the existing CSS variables; styles are CSS variables in index.css; store/appearance.ts applies them to <html> and saves them on the device (anvil:appearance, anvil:look). index.html applies the saved look before first paint. The synced settings.theme still holds light/dark (Firestore rules unchanged).
- The old Look (Dark/Light) switch in Settings is replaced by the Appearance Studio row.
- Timed sets: starting a hold clears the running rest timer (only one clock); the button shows a stop ✕ while holding.
- Custom exercises: new ExerciseForm asks only Reps or Time; muscles, section and equipment (incl. bodyweight) are detected from the name against the catalogue, with an optional equipment override. Custom exercises can be edited from their info sheet and the live exercise menu; any live exercise can switch reps/time before its first set.
- Reduced-motion checks use reducedMotion() (phone setting or the app switch).
- Version 6.28.0, What's new entry, tests for themes (contrast on every theme) and exercise detection.

```
deleted: postcss-radius.cjs
```

## Replying with files

If you return files as a ZIP, please make it easy to apply:

1. Include only the files you created or changed.
2. Keep the exact paths used in this ZIP. Don't wrap them in an extra folder.
3. Send complete files. Never replace code with a placeholder such as
   `// ... rest of the file unchanged`.
4. Leave every `[REDACTED]` value exactly as it is. Those are secrets that
   stay on the user's machine; they're restored automatically.
5. Include this CONTEXTZIP.md in your ZIP, unchanged except for the
   Changes section below.

## Changes

ANVIL 6.28.0 update: see "Changes in 6.28.0" above.

ANVIL 6.27.0 update:
- Every bottom sheet (ui/kit.tsx Sheet) can be pulled down to close: it follows the finger from the grab bar, header, or content scrolled to the top; past a quarter of its height or a quick flick it closes, otherwise it springs back.
- After the last set, a new step offers Cardio or Cool down as two cards with when-and-why advice (goal-aware "Fits your goal" tag). Cardio is simple: pick an activity (Walk, Run, Cycle, Row, Other), pick a time (no limit, 10, 15, 20 or 30 min), Start; one big clock with Pause and Done, a chime at the goal. Cardio always ends in the cool-down, so workouts are still saved the same way. Cardio is logged per account on the device (store/cardio.ts) and shown on the summary.
- Cool-down: tap a move to skip it (live total, at least two moves kept) and +15 s on the current stretch while holding.
- Per-exercise PR reset from the live exercise menu and the template editor menu. Synced in settings as prResets (exercise id -> time); records only count sets done after it, history is untouched, the first set after a reset is a baseline (no rank farming). Firestore rules unchanged.
- Superset fix: rounds in any order. After a set, go to the group member that hasn't done this round; rest only when the round is complete; rest label names the next round's first exercise. Tests added.
- Spotr: throwing him flies him into the edge with a squash, a woody bonk and dizzy spirals (no stars, no happy face); a gentle drop is a soft landing; no star ring on happy; trembling when shaken, growl+hiss sound. New full-screen victory lap (ui/VictoryLap.tsx) on a live PR and a finished workout, skipped with reduced motion. New sounds: bonk, plop, cheer, and cardio go/ease cues. "Meet Spotr" guide in You settings.
- Your climb: XP pace card (XP this week, weeks to next rank at your recent pace) and a Recent XP feed grouped by day.
- Yoga: 10 new asanas (Pranamasana, Hasta Uttanasana, Malasana, Virabhadrasana III, Ashwa Sanchalanasana, Phalakasana, Makarasana, Pawanmuktasana, Ananda Balasana, Viparita Karani) with 6 new diagrams, 5 new ready-made sessions, a searchable Single poses library where any pose can be held with a chosen timer (15 s to 5 min), +15 s during holds, search in Add poses, and "Hold every pose" in the template editor.
- Version 6.27.0. The open-source licences screen is unchanged: it is a static attribution list required by the packages' licences and sends no data.

ANVIL 6.23.0 update:
- Fixed workout sharing from native builds: share links resolve to the public ANVIL website origin instead of Capacitor localhost. Android APK builds inject the public origin from the existing Firebase auth-domain secret.
- Kept the existing validated, compressed workout payload in the URL fragment; recipients get a preview sheet and can add the workout to their own templates.
- Added clipboard fallback and a clear setup error if a build has no public website URL; private workout weights remain excluded.
- Updated browser guidance so Android and iOS users know that browser and installed-app data sync when signed into the same account.

ANVIL 6.22.0 update:
- Replaced Health Connect / HealthKit with native Android TYPE_STEP_COUNTER and iOS Core Motion CMPedometer; no additional health app is required.
- Added a continuous Android health foreground service with a silent ongoing notification, as Android requires the step-counter sensor to remain registered for background counts.
- Added a local Capacitor iOS pedometer plugin and automatic NSMotionUsageDescription configuration after iOS sync.
- Migrated existing Android Health Connect history into the local step history when native counting is enabled; removed periodic short sensor sampling because it silently misses steps.
- Fixed Android step-day handling after a device reboot across midnight.
- Added native daily-total normalization tests and removed the Health Connect dependency.
- Preserved the globally mounted Steps sheet and prior running GPS pause/resume and jump protections; run simulation remains passing.

If you moved, renamed or want to delete files, list them here, one per
line, using this format:

```
moved: old/path.ts -> new/path.ts
deleted: old/unused.ts
```



ANVIL 6.24.0 update:
- Workout-card sharing now uses the native Android/iOS share sheet with the PNG attached.
- Added a separate Save image action: Android writes to Pictures/ANVIL; iOS writes to Photos after add-only permission.
- Retained the existing 4:5 premium session-card design.
- Added the AnvilMedia native bridge for share and gallery export.


ANVIL 6.25.0 update:
- Expanded the Spotr food photo prompt with regional Indian/home-cooked dish recognition, with explicit guidance not to label identifiable sabzis as generic mixed vegetables and not to hallucinate a recipe when visual evidence is weak.
- Added 42 regional Indian recipe references across Himachal/western Himalayas, Punjab, Rajasthan, Gujarat, Maharashtra, Bengal, Kashmir and South India, with English/transliterated/native-script search aliases.
- Kept app and worker nutrition reference tables in sync; added regression tests for regional food search, Hindi-script search, scanner prompt guidance and stable reference nutrition values.
- Bumped app version to 6.25.0. Recipe nutrition values are typical estimates and vary by household preparation.


## v6.26.0 — Run GPS and timer reliability
- Run timer now remains at 00:00 while GPS is waiting for its first acceptable fix; it starts only after the native tracker anchors a valid location.
- Start button requires a fresh GPS reading, and the native plugin independently rejects stale or unusable pre-start fixes.
- Run status and the background bar distinguish GPS-waiting from active and paused states.
- Step-confirmed movement no longer also requires Android to report GPS speed; GPS speed is used as fallback when step sensing is unavailable.
- Reduced filtered route-point spacing and aligned late GPS lock threshold with the UI's 25 m accuracy ceiling.
- Indoor room-to-room tests are not valid GPS tests: GPS cannot reliably resolve short indoor movements. Verify outdoors with clear sky view and a continuous walk/run.
