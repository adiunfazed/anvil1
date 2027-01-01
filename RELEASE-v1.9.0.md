# Rupya v1.9.0 release notes

This release is an incremental upgrade of the v1.8.0 subscription-enabled project. It keeps the existing React, Firebase, Firestore, PWA and subscription architecture.

## Implemented in this package

- Nova now performs clearly targeted entry status changes, edits, renames and deletes without a redundant yes/no confirmation. Ambiguous targets still require clarification; deleting all records is not exposed as a shortcut. Payment method questions remain explicit.
- Nova voice now has a persistent mute/unmute control and a continuous conversation mode. After a recognized command, it waits for Nova's spoken response (when unmuted) before listening again. The user can stop the session. Recognition permission, network and unsupported-browser failures have user-facing handling.
- Ready-order messaging now opens a bottom action drawer from the Ready entry actions. It shows customer/item, allows a missing or revised price, preserves the recorded advance, calculates the balance, offers a no-price notification, and exposes the WhatsApp draft after saving.
- WhatsApp messages use full customer names, cleaner Indian business English, plain formatting, explicit total/advance/balance lines, and a separate payment-link line. Click-to-Chat still only pre-fills a draft; the owner must tap Send.
- The service-worker cache version is advanced so installed PWAs fetch the new release assets.
- Node is pinned to 24.12.0 because the resolved Firebase SDK packages in this lockfile declare Node >=24.12.0.

## Data and security

- No Firestore schema migration is introduced. Existing `shops/{uid}/entries`, customer aggregates, payment fields, activity history, user profiles and subscription fields are retained.
- No Firestore rules are changed. Existing shop ownership checks and subscription access checks remain the authorization boundary for the app's existing backend operations.
- The Ready price drawer calls the existing `Backend.updateEntry` method and preserves `amountPaid`; it refuses a price lower than the recorded advance.
- Nova still uses the existing shop-scoped backend API. It does not execute arbitrary code or construct arbitrary Firestore queries.

## Build and deployment

1. Use Node.js 24.12.0 or newer.
2. Run `npm ci`.
3. Run `npm run typecheck`, `npm test`, `npm run test:rules`, `npm run check:secrets`, `npm run check:contrast`, and `npm run build`. The Firestore rules test requires the Firebase emulators.
4. Deploy the static build using the existing Render Blueprint (`render.yaml`) or the hosting procedure in `SETUP.md`. Deploy Firestore rules only if they have changed; this release does not change them.
5. Existing installed PWAs should discover the new build through the existing version check and service-worker update flow. No reinstall or user-data migration is required.

## Verification status for this handoff

The project dependencies could not be installed in the build environment: requests to `registry.npmjs.org` failed with DNS `EAI_AGAIN`. The environment only had Node 22.16.0, while the resolved Firebase packages require Node >=24.12.0. Consequently, TypeScript, Vitest, production build, browser/E2E, emulator security-rule and live-device voice checks could not be run here. The original tests were retained and updated where behavior changed; no passing status is claimed. Run the commands above in a Node 24.12+ environment with registry access before production deployment.

## Known limitations

- Web Speech recognition and speech synthesis remain browser/OS services. Continuous listening depends on the browser allowing a new recognition session after each response; iOS Safari and some installed PWA contexts may still impose gesture or background restrictions.
- WhatsApp delivery is not observable by the app. The UI prepares a draft only.
- The existing activity history records entry creation and status transitions. This release does not add a new immutable audit ledger for every field edit or deletion; implementing that safely requires a separately designed Firestore audit schema and corresponding security-rule tests.
