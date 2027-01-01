# Rupya v1.9.2 — onboarding and Host reliability

## Changes
- Removed the unnecessary “Not you? Sign out” action from the first onboarding screen.
- Onboarding save failures now remain visible inline; Firestore permission failures explain that Firebase rules may need publishing.
- Refined onboarding spacing, safe-area behaviour, mobile sizing, readable error states and restrained glass surfaces.
- Refined Host control-centre heading and verified-owner context.
- Restricted Host UI and Firestore administrator privileges to the verified Google account `unfazed.adibiz@gmail.com`; arbitrary `admin` custom claims no longer grant Host access.

## Deployment note
Render deploys the static web application only. Firestore rules are deployed separately. After confirming the Firebase project ID, publish `firestore.rules` and indexes using Firebase CLI or the Firebase Console. Do not publish rules from an unverified project.

## Verification status
Static source edits and archive integrity can be checked locally. Full production build, Firestore emulator tests and live Google sign-in/onboarding require Node 24.12+, dependencies, the actual Firebase project and browser testing.
