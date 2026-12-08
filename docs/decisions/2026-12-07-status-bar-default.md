# The Home Screen Apps Start Below the Clock (2026-12-07)

Its point 3 is corrected by `2026-12-07-top-edge-strip.md`: the strip took the page colour because WebKit found no fixed or sticky box at the top, and that, not the status bar alone, is what leaves the blur.

Colin, Dec 7 2026, after #2441 shipped a solid cover under the clock: "still frosted. do a deep search online for this issue", then, on the finding and its cost: "Yes, switch both".

1. **The teacher phone app and the student page ask iOS for its default status bar** (`teacher-mobile/index.html`, `s/index.html`), not `black-translucent`. Opened from the Home Screen, the page now starts below the clock, and iOS paints the strip behind the clock itself.
2. **Why:** on iOS 26 and later, a Home Screen web app that runs under the clock (`black-translucent`) gets a blur over its top edge that no page can turn off. WebKit only paints a solid colour there when the app reports the top as covered, and `black-translucent` reports nothing covered, so a fixed solid bar (#2441's `#m-top-cover`) still blurs. Sources: the write-up at github.com/rexdotsh/ios-pwa-top-blur (WebKit source and device tests, which cite Apple's comment in WebKit bug 317153 deprecating `black-translucent`), and several projects that shipped the same switch.
3. **The strip behind the clock takes the page's background colour,** not the top bar's and not `theme-color` (checked in the iOS 26.5 Simulator with a red background). The phone app's background colour is now white, the top bar's, and the page itself still shows its grey (`teacher-mobile/styles.css`, `body.mobile-mode`). The student page's stays its grey, under its glass header.
4. **`#m-top-cover` is gone.** It never stopped the blur.
5. **iOS reads the status-bar setting only when the icon is added.** An icon added before this keeps the old look, blur included, until it is deleted and added again. Deleting it also deletes that app's data on the phone: a teacher signs in again, and any change not yet synced is lost, so the sync dot must be green first.

What it does not change: the layout below the top bar, the tab bar, the launch picture, Safari (where the page never ran under the clock), or the desktop app on an iPad (it never asked for `black-translucent`). The styles that pad for the clock (`env(safe-area-inset-top)`) stay, for icons added before this; the inset is 0 on a new one.

Supersedes the part of `2026-12-06-teacher-tab-bar-glass.md` point 4 that says the page runs up under the clock from the Home Screen.
