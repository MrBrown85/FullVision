# One Teacher App for iPhone, iPad and Mac (2026-12-20)

Supersedes the iPhone-only calls of 2026-12-19 in `docs/plans/swift-teacher-app-plan.md`, and point 1 of `2026-12-19-teacher-app-simulator-sentry-fetch.md`.

1. **One listing in the App Store for all three,** under `ca.fullvision.teacher` (Apple's Universal Purchase). A teacher gets it once and has it on every Apple device they use. Their FullVision account is the same on each.
2. **The iPad app is a touch version of the Mac app** (Colin: "going to basically be a touch-version of the macOS app"). Both show one set of large screens, designed from the desktop app (`teacher/`), never stretched from the phone's.
3. **The iPhone keeps its own screens,** as built in `ios/TeacherApp`. iPhone and iPad are one app to Apple, so that app shows the phone's screens on an iPhone and the large ones on an iPad.
4. **All three run the same data layer and grade math** (`2026-12-19-teacher-app-web-data-layer.md`).
5. **The students' app stays an app of its own,** with its own listing.
6. **Colin's own iPhone gets builds as they are made,** signed with his free Apple account. Other teachers still wait for Stage 9: no TestFlight build before then.

The website stays for teachers on every other device.
