# Android advertising setup

Created December 19, 2026 in the existing AdMob publisher account.

- App: Flavor Finder: Swipe & Vote (Android), currently unlisted / requires review.
- SDK app ID: `ca-app-pub-7492972275879789~4512962515`
- Saved banner: `ca-app-pub-7492972275879789/1947187541`
- Completed voting-results banner: `ca-app-pub-7492972275879789/9634105878`

The shared native banner component now supports Android, selects Android-specific units, and retains consent gating and non-personalized requests. Development and default signed production builds use Google test inventory. Explicit live release mode selects the real units. No extra placements were added.

Before Android public release:

- Finish Play developer verification and create/link the Android store listing in AdMob.
- US-state message now published for Android (3 apps total, December 19, 2026). Check European-message coverage before expanding distribution beyond the US.
- Confirm app-ads.txt verification and AdMob app readiness after linking the listing.
- Complete Play Data safety disclosures against the signed Android build.
- Test consent, privacy choices, Saved banner, and completed-results banner on an Android device using test ads. Never click live ads during testing.

Android test build preparation: `android-test` extends the production environment with test ads, internal distribution and APK output. Android package is `com.mardanjoe.flavorfinder`. Google Play submission remains pending.

Validation: all 123 tests and TypeScript checks passed. Native Android compilation and physical-device testing are separate gates.
