/**
 * "What's new", shown once after an update (web relaunch or a new APK). Newest first. Keep each
 * point short and in the user's words: what they can do now, not how it was built.
 */
export interface Release {
  version: string;
  points: { title: string; text: string }[];
}

export const CHANGELOG: Release[] = [
  {
    version: '6.37.1',
    points: [
      { title: 'Fixes', text: 'The app icon, launch screen and alarm tones are back in the Android app, and the web app’s icons are restored.' },
    ],
  },
  {
    version: '6.37.0',
    points: [
      { title: 'Effects, everywhere', text: 'Switches are now Effects: the one you pick (or your theme’s) also lights up the rest ring, the set tick and the progress bars.' },
      { title: 'No more sign-in flash', text: 'Opening the app no longer shows the sign-in screen for a moment while your account loads.' },
    ],
  },
  {
    version: '6.36.4',
    points: [
      { title: 'Spotr is busy less often', text: 'Spotr can now share the load across more than one connection, so he keeps answering at busy times.' },
    ],
  },
  {
    version: '6.36.3',
    points: [
      { title: 'Spotr photo check works again', text: 'Food and physique photo checks use Groq’s current vision model. Redeploy the Spotr worker to switch it on.' },
    ],
  },
  {
    version: '6.36.2',
    points: [
      { title: 'Cleaner plans', text: 'A simpler plan screen with clear cards: the price, the day rate and what you save, and one button.' },
    ],
  },
  {
    version: '6.36.0',
    points: [
      { title: 'Scan and the amount is filled in', text: 'The payment QR now carries your plan’s exact amount, so your UPI app opens ready to pay.' },
      { title: 'A clearer plan screen', text: 'Each plan on one line with its price, day rate and saving, what’s included, and the full terms right under the button.' },
      { title: 'Compare plans in the app', text: 'Open the full pricing page from the plan screen or Premium to compare everything before you pay.' },
    ],
  },
  {
    version: '6.35.0',
    points: [
      { title: 'Trial, then a plan', text: 'ANVIL starts with a 7-day free trial for logging, programs and records. Spotr and the Premium features come with a plan. Your data is always kept.' },
    ],
  },
  {
    version: '6.34.0',
    points: [
      { title: 'Choose your plan', text: 'After signing in you pick how to start: the 7-day free trial, a plan, or Free. Plans show the day rate and what you save.' },
      { title: 'Tidier settings', text: 'Premium is one row in Settings, with payment history a tap further. Weights has its own row and a new kg / lb switch in your switch style.' },
      { title: 'Spotr photo check works again', text: 'Food and physique photo checks are back, unlimited on paid plans.' },
    ],
  },
  {
    version: '6.33.0',
    points: [
      { title: 'ANVIL Premium', text: 'Spotr chat, hands-free counting, all-time history, trends, unlimited workouts, and body charts and photos. Everything you log stays free, always. You → Premium.' },
      { title: '7 days free', text: 'Every account gets a 7-day Premium trial once, the first time it signs in.' },
      { title: 'Pay with UPI', text: 'Monthly ₹499, 3 months ₹1,299 or Lifetime ₹4,999. Scan, pay, send the UTR, and Premium switches on once it’s checked.' },
      { title: 'Spotr follows the conversation', text: 'He reads your follow-ups and corrections with what came before, and gets the misheard words right more often.' },
    ],
  },
  {
    version: '6.32.0',
    points: [
      { title: 'Spotr answers reliably', text: 'No more “the coach is busy” after a few messages. Replies are faster, and when it’s busy Spotr switches to a backup instead of giving up.' },
      { title: 'Spotr gets you', text: 'He helps with everyday things too, like study, focus and planning your day, and understands what you meant even when a word was misheard.' },
      { title: 'Your style, everywhere', text: 'Progress bars flow in your switch style, ticking a set gives a small burst, and the voice sliders match too.' },
      { title: 'Dumbbell switches fixed', text: 'They now show and work properly on every screen.' },
    ],
  },
  {
    version: '6.31.1',
    points: [
      { title: 'Livelier switches', text: 'Every switch now squashes and pulses as you flip it, both ways. Blood has a heartbeat that beats, Water has waves that flow, and the colour keeps moving while it’s on.' },
    ],
  },
  {
    version: '6.31.0',
    points: [
      { title: 'Choose Spotr’s voice', text: 'Male or female, with pitch and speed, and a button to hear it. Spotr uses voices already on your phone, so he answers straight away, even offline.' },
      { title: 'Spotr settings', text: 'Tap the settings button in the Spotr chat, or You → Spotr: voice, voice chat, Meet Spotr and the app tour in one place.' },
      { title: 'Switches with character', text: 'Lava that flows, blood that drips, water that waves, a dumbbell that rolls, petals that drift. They match your theme, or pick one in Appearance Studio → Switches.' },
      { title: 'Blossom', text: 'A new soft pink theme, in Appearance Studio.' },
    ],
  },
  {
    version: '6.30.0',
    points: [
      { title: 'Talk to Spotr, properly', text: 'Tap the mic for a real voice chat. Spotr answers out loud and listens again on its own. It waits while you think, and stops the moment you talk over it or say “stop”.' },
      { title: 'Hears gym words right', text: 'Deadlift, RDL, bench press, reps and kilos come through correctly, and Spotr works out the odd misheard word.' },
      { title: 'Microphone fixed on Android', text: 'ANVIL now asks for the microphone like any app. If it was turned off, one tap opens the setting.' },
      { title: 'Typing fixed everywhere', text: 'Swipe typing, suggestions, autocorrect and voice typing on your keyboard now work in every field, and search boxes stay smooth while you type.' },
    ],
  },
  {
    version: '6.29.0',
    points: [
      { title: 'Tidier settings', text: 'Training preferences and Help each live behind one row. Body backup moved to Your data.' },
      { title: 'Share your week', text: 'The Sunday recap now has a Share button that makes a clean ANVIL card of your week.' },
      { title: 'Reminders that know you', text: 'Training reminders suggest a time from when you usually start, a little before it.' },
      { title: 'Your look, everywhere', text: 'Your Appearance Studio choice is saved to your account, so a new phone starts with it. Pick your look in setup, too.' },
      { title: 'No more duplicates', text: 'Typing an exercise you already have, singular or plural, finds it instead of making a copy. Spotr fills in exercises the library doesn’t know.' },
    ],
  },
  {
    version: '6.28.0',
    points: [
      { title: 'Appearance Studio', text: 'You → Settings → Appearance Studio. Light, Dark or System, plus five themes: Arctic, Sandstone, Crimson, Cyber and Emerald. Pick Classy, Bold or Minimal and see it live before you apply.' },
      { title: 'Timed sets fixed', text: 'Starting a hold now stops the rest timer, so only one clock runs. Tap the ✕ to stop a hold.' },
      { title: 'Smarter custom exercises', text: 'Just choose reps or time. ANVIL works out the muscles and equipment from the name, bodyweight included.' },
      { title: 'Reps or time, any exercise', text: 'Switch how an exercise is counted from its menu in a workout, before the first set.' },
    ],
  },
  {
    version: '6.27.1',
    points: [
      { title: 'Cardio or cool-down, not both', text: 'After lifting, pick one. Finishing cardio now saves your workout right away, no cool-down needed.' },
    ],
  },
  {
    version: '6.27.0',
    points: [
      { title: 'Pull sheets down to close', text: 'Drag any pop-up window down by its bar (or from the top of its content) to close it.' },
      { title: 'Cardio or cool-down', text: 'After your last set, pick cardio or a cool-down, with advice on when each one fits. Cardio is three taps: pick what you are doing, pick how long, start.' },
      { title: 'Shape your cool-down', text: 'Tap a stretch to skip it, see the time update, and add 15 seconds to any stretch while you hold it.' },
      { title: 'Reset a PR', text: 'Logged an exercise under the wrong name? Reset its record from the exercise menu in a workout or a template. Your history stays.' },
      { title: 'Supersets fixed', text: 'Do the exercises in any order: after each set you are sent to the one you haven’t done yet, and rest starts when the round is done.' },
      { title: 'Spotr, livelier', text: 'Throw him at an edge and he bonks off it, dizzy. New records and finished workouts get a victory lap. Meet Spotr in settings shows everything he does.' },
      { title: 'Your climb', text: 'See your XP pace to the next rank and a feed of exactly what earned your XP.' },
      { title: 'More yoga', text: '10 new asanas, 5 new ready-made sessions, search, and hold any single pose with your own timer.' },
    ],
  },
  {
    version: '6.26.0',
    points: [
      { title: 'GPS lock before the clock', text: 'A run waits for a usable GPS fix before its timer starts.' },
      { title: 'More responsive distance tracking', text: 'Walking and running distance no longer depends on the phone reporting a separate GPS speed value when its step counter confirms movement.' },
      { title: 'Clearer GPS status', text: 'The run screen and background bar show when GPS is still locking on.' },
    ],
  },
  {
    version: '6.25.0',
    points: [
      { title: 'More regional Indian foods', text: 'Spotr recognises more home-style sabzis and regional dishes, including Himachali, Punjabi, Rajasthani, Gujarati, Maharashtrian, Bengali, Kashmiri and South Indian foods.' },
      { title: 'Better food photo estimates', text: 'Food scans now distinguish more regional preparations, estimate portions item by item and lower confidence when a photo cannot reveal the exact recipe.' },
      { title: 'More foods in search', text: '42 regional dishes are available by English, transliterated and selected native-script names.' },
    ],
  },
  {
    version: '6.24.0',
    points: [
      { title: 'Share workout cards properly', text: 'Share opens your phone’s native app chooser with the workout image attached.' },
      { title: 'Save cards to your gallery', text: 'Save workout cards directly to Pictures/ANVIL on Android or Photos on iPhone.' },
    ],
  },
  {
    version: '6.23.0',
    points: [
      { title: 'Share working workout links', text: 'Workout links now use ANVIL’s public website address instead of the phone’s local app address.' },
      { title: 'Import shared workouts', text: 'Open a shared link to preview its exercises, sets and reps, then add it to your own workouts.' },
    ],
  },
  {
    version: '6.22.0',
    points: [
      { title: 'Native step counting', text: 'Steps use your phone’s built-in pedometer on Android and iPhone. No extra health app or manual sync.' },
      { title: 'Background counting', text: 'Android keeps a silent notification active so steps continue counting when ANVIL is closed.' },
      { title: 'Reliable daily totals', text: 'Daily totals are read from the device pedometer with restart and day-boundary handling.' },
      { title: 'Cleaner setup', text: 'One motion permission. No separate health app or manual syncing.' },
    ],
  },
  {
    version: '6.21.0',
    points: [
      { title: 'Steps opens from every tab', text: 'The Steps panel is available from both Train and You, with consistent back navigation.' },
      { title: 'More reliable run routes', text: 'GPS filtering and pause/resume handling prevent route lines from jumping across gaps.' },
    ],
  },
  {
    version: '6.20.2',
    points: [
      { title: 'More complete step totals', text: 'ANVIL now records the full step-counter total reported by your phone, without dropping steps through a second activity filter.' },
    ],
  },
  {
    version: '6.20.1',
    points: [
      { title: 'Clear of the status bar', text: 'Yoga and Run screens no longer sit under the phone’s clock and icons.' },
      { title: 'Clearer yoga diagrams', text: 'Raised arms, forward bends, camel and cat pose are redrawn so each reads at a glance.' },
    ],
  },
  {
    version: '6.20.0',
    points: [
      { title: 'Spotr has more feelings', text: 'Carry him for a while and he sweats, then sighs “phew” when you let go.' },
      { title: 'Throw him', text: 'Flick him across the screen and he spins with dizzy stars. Hold him still for hearts.' },
      { title: 'A happier sound', text: 'A new music-box chime when Spotr is happy.' },
    ],
  },
  {
    version: '6.19.2',
    points: [
      { title: 'Only real steps', text: 'Steps count only while you walk or run. Shaking your phone or riding a bus adds nothing.' },
      { title: 'A clean run line', text: 'The route waits for a precise GPS lock, smooths out GPS noise and ignores jumps.' },
      { title: 'True distance', text: 'A phone lying still or shaken in your hand adds no distance.' },
    ],
  },
  {
    version: '6.19.1',
    points: [
      { title: 'Cleaner Today', text: 'More ways to train is now a grid of tiles, with Hands-free across the bottom.' },
      { title: 'A calmer Yoga', text: 'Surya Namaskar up top, every template as a tile with its signature pose.' },
    ],
  },
  {
    version: '6.19.0',
    points: [
      { title: 'Steps you really walked', text: 'Bumps in a bus, car or on a bike no longer count, and the widget refreshes when you stop walking.' },
      { title: 'True run distance', text: 'Distance only counts while your feet move, so a phone lying still adds nothing.' },
      { title: 'Run in the background', text: 'A Resume bar above the tabs shows your run while you use the app.' },
      { title: 'Yoga templates', text: 'Ready-made flows like Surya Namaskar, or build your own with the poses and hold times you want.' },
    ],
  },
  {
    version: '6.18.0',
    points: [
      { title: 'Share your run two ways', text: 'Pick your route card or a splits card, see it first, then share.' },
      { title: 'A cleaner You tab', text: 'Just your profile, account and settings. Steps and widgets now sit in Settings.' },
    ],
  },
  {
    version: '6.17.0',
    points: [
      { title: 'Steps', text: 'Tap the ring next to your streak. It counts all day with the app closed and uses almost no battery.' },
      { title: 'Runs', text: 'Track a run with GPS from Train: distance, pace, your route and splits, with a card to share.' },
      { title: 'Yoga', text: 'Classical asanas with diagrams and steps, plus guided Surya Namaskar with a timer.' },
      { title: 'A new look', text: 'A new ANVIL logo, three Steps widgets, and Spotr shows how he feels.' },
    ],
  },
  {
    version: '6.16.0',
    points: [
      { title: '3D demos for 43 exercises', text: 'Deadlifts, rows, pull-ups, dips, hip thrusts, presses and more now show a looping 3D demo.' },
      { title: 'A how-to for every exercise', text: 'All 301 exercises now have step-by-step instructions and the most common mistake to avoid.' },
    ],
  },
  {
    version: '6.15.0',
    points: [
      { title: 'Add water from your home screen', text: 'The Water widget now has +250 and +500 buttons. It’s in your log next time you open ANVIL.' },
      { title: 'Smoother updates', text: 'Updates are checked before installing, so “App not installed” can’t come from a broken download.' },
    ],
  },
  {
    version: '6.14.0',
    points: [
      { title: 'Training alarms', text: 'Set a reminder to ring as a real alarm, even on silent, with Stop and Snooze on the lock screen.' },
      { title: 'Two reminders a day', text: 'Add a second reminder time in You → Training reminders.' },
      { title: 'Your own alarm sound', text: 'Pick Rise, Pulse or Forge, or any song from your phone.' },
    ],
  },
  {
    version: '6.13.0',
    points: [
      { title: 'Updates in one tap', text: 'Tap Update and ANVIL downloads and installs the new version itself. Your data stays.' },
      { title: 'A cleaner look', text: 'Cards are frosted glass with a fine edge, on a deeper black.' },
    ],
  },
  {
    version: '6.12.0',
    points: [
      { title: 'Google sign-in fixed', text: 'Sign in with Google now works in the Android app, using your phone’s own account picker.' },
      { title: 'Add widgets from the app', text: 'You → Home-screen widgets: pick one and tap Add to put it on your home screen.' },
      { title: 'Two new widgets', text: 'Calories left today and Water, alongside Today, This week and Protein.' },
    ],
  },
  {
    version: '6.11.0',
    points: [
      { title: 'Muscle map', text: 'Tap This week on Train to see which muscles you trained, front and back.' },
      { title: 'Form demos in 3D', text: 'Squat, bench, push-up, curls and more show a looping 3D demo in their exercise page.' },
      { title: 'Your week, every Sunday', text: 'A short recap of sessions, kg lifted and new records. In the app it arrives as a notification.' },
      { title: 'Home-screen widgets', text: 'Android: add Today, This week or Protein to your home screen.' },
    ],
  },
  {
    version: '6.10.0',
    points: [
      { title: 'A livelier week', text: 'Your week’s ring draws in and its numbers count up as you open Today.' },
      { title: 'A new tab bar', text: 'A floating glass bar with a sliding highlight, and page titles that stay in view as you scroll.' },
      { title: 'Your data, your call', text: 'Delete your account and its cloud data any time from You → Your data.' },
      { title: 'Privacy and terms', text: 'Read exactly what’s stored and where, in plain words, from the You tab.' },
    ],
  },
  {
    version: '6.9.0',
    points: [
      { title: 'ANVIL for Android', text: 'Install the app for reminders that always arrive and one-tap updates.' },
      { title: 'A calmer, glassier look', text: 'Sheets and bars are frosted glass, with smoother motion.' },
      { title: 'Safer admin', text: 'Admin access now works only through Google sign-in.' },
    ],
  },
];

/** Releases newer than `seen` and up to `current`, newest first (at most 3, so it stays short). */
export function releasesSince(seen: string, current: string, cmp: (a: string, b: string) => number): Release[] {
  return CHANGELOG.filter((r) => cmp(r.version, seen) > 0 && cmp(r.version, current) <= 0).slice(0, 3);
}
