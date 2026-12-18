# The Home Screen Apps Start Below the Clock (2026-12-07)

Point 3 is corrected by `2026-12-07-top-edge-strip.md`. Supersedes the under-the-clock part of `2026-12-06-teacher-tab-bar-glass.md` point 4.

Colin, Dec 7 2026: "Yes, switch both".

1. **The teacher phone app and the student page ask iOS for its default status bar**, not `black-translucent`, so from the Home Screen the page starts below the clock.
2. **Why:** iOS 26 blurs a web app's top under `black-translucent`, and no page can turn it off.
3. **The strip behind the clock takes the page's background colour.** The phone app's background is now white, the top bar's.
4. **`#m-top-cover` is gone.** It never stopped the blur.
5. **iOS reads the status-bar setting only when the icon is added.** An older icon keeps the blur until deleted and added again; deleting it deletes the app's data on the phone, so the sync dot must be green first.
