# CONTEXTZIP.md

This ZIP was packaged by contextzip from the project **anvil** (Vite + Node.js + Android + Java).
Paths are relative to the project root.

Snapshot: 1-9f59gt
Size: 258 files, 652,977 tokens (o200k_base).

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
