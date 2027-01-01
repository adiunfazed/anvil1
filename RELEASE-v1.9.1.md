# Rupya v1.9.1

## Nova
- Better extraction of customer names in natural instructions such as “make an entry of Mohan”.
- Avoids saving the full command as the repair problem when parsing the customer and device separately.
- Removed the in-chat Hindi/English toggle to reduce voice UI clutter; voice input remains available and Nova still detects the response language.
- Cleans literal punctuation labels from spoken responses and slightly slows speech for clearer, more conversational delivery.

## Updates
- Adds a post-update “What’s new” sheet that remains visible until the user dismisses it.
- Separates the update invitation from the release notes and preserves the existing service-worker update mechanism.

## Compatibility and security
- No Firestore schema migration.
- No changes to authentication, shop-level access rules, or subscription enforcement.
- Host identity remains restricted to the verified host Google account or trusted server-granted admin claim.

## Verification note
The source-level regression tests have been added. A full production build and browser/device voice verification must be run with the repository's supported Node.js version and installed dependencies before production certification.
