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

