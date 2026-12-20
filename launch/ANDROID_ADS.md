# Android advertising setup

Created December 19, 2026 in the existing AdMob publisher account.

- App: Flavor Finder: Swipe & Vote (Android), currently unlisted / requires review.
- SDK app ID: `ca-app-pub-7492972275879789~4512962515`
- Saved banner: `ca-app-pub-7492972275879789/1947187541`
- Completed voting-results banner: `ca-app-pub-7492972275879789/9634105878`

The shared native banner component now supports Android, selects Android-specific units, and retains consent gating and non-personalized requests. Development and default signed production builds use Google test inventory. Explicit live release mode selects the real units. No extra placements were added.

Before Android public release:

- Finish Play developer verification and create/link the Android store listing in AdMob.
- Include the Android app in the applicable AdMob privacy messages and verify privacy-policy URL.
- Confirm app-ads.txt verification and AdMob app readiness after linking the listing.
- Complete Play Data safety disclosures against the signed Android build.
- Test consent, privacy choices, Saved banner, and completed-results banner on an Android device using test ads. Never click live ads during testing.

No Android build or Play release was submitted during this setup.
