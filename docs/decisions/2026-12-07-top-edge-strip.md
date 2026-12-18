# A Strip at the Phone App's Top Edge for iOS to Take Its Colour From (2026-12-07)

Colin, Dec 7 2026: "still fuzzy up there." Corrects `2026-12-07-status-bar-default.md` point 3.

1. **The default status bar was needed but not enough.** iOS 26 also blurs the top unless WebKit finds a fixed or sticky box across the top edge to take a solid colour from.
2. **The phone app had no such box.** Its top bars are not fixed, so the strip took the page colour as WebKit's fallback.
3. **The fix:** `#m-top-edge`, a fixed strip 11 px tall in the top bar's colour, above the screens and below every sheet.
4. **No new install is needed.** An icon added before the status-bar change keeps the blur until added again.
