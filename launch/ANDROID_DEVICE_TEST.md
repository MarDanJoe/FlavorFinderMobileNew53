# First Android device test

Initial build: version 1.1.0, versionCode 2, internal APK with test ads. Finished successfully.

Owner reported Android system Back/Home buttons overlap the bottom tabs. Source now adds the Android bottom safe-area inset to both tab height and bottom padding, preserving the content space above the system bar. TypeScript and all 8 auth-navigation tests passed. Replacement versionCode 3 job: https://expo.dev/accounts/ambrose-industries/projects/flavor-finder/builds/cea837d3-17f4-4c6e-b61f-7b1f73928a2a ; verify on-device with three-button navigation and gesture navigation.
Expo job: https://expo.dev/accounts/ambrose-industries/projects/flavor-finder/builds/a90a5668-c5d1-4e84-aea6-a837717cd61d

Open the build page on an Android phone and install its APK when the build finishes. Allow installation from that browser only if Android asks; turn that permission back off after installation. No Play developer verification is needed for this direct-install test.

1. Launch as a guest. Confirm the logo, deck, actions and bottom tabs fit without scrolling.
2. Use current location, then enter a different city. Confirm the restaurants and distances change.
3. Swipe both ways, save a place, open details, then return. Verify Android Back does not leave the app unexpectedly.
4. Change cuisine, radius and sorting. Exhaust results and test expanding the radius.
5. Open Saved; remove a place and undo. Confirm its title is readable and the test banner appears. Do not tap live ads.
6. Create/join a voting room with an iPhone or another Android. Verify shared deck, fixed cards, matching winner and runoff. Check the completed-results test banner.
7. Sign in with a test account. Test private friend requests and an I ate here entry with optional ratings. Verify private visits remain private.
8. Exercise ad privacy choices when offered. Denied or failed consent must not crash or block restaurant features.

Use disposable accounts for account-deletion tests; never delete the owner account.

Not yet verified: physical Android layout, device permissions, test ad delivery, native Back behavior, cross-platform rooms, installation and startup.
