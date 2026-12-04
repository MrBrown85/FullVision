# The Student Page's Motion

The student page moves like an app (`docs/decisions/2026-12-04-student-page-motion.md`): a tab slides the page (280 ms), and on a phone a sideways swipe moves between tabs with the finger; To Do and Coming Up slide the list and glide the lit segment; a screen opened from a card slides in from the right (220 ms) and Back slides it out; a sheet rises with its scrim fading in; every button dips when pressed. The bar along the bottom only changes colour. On a Chromebook the top tabs' pill glides and the page slides on a click.

`s/motion.js` wraps `StudentPage.paint`: when the state shows a new tab, segment or screen, it copies what is leaving into a closed shadow root (`.sp-motion-host`, inert, aria-hidden) and slides that copy and the newly drawn screen. `s/motion-swipe.js` is the swipe; `s/motion.css` the dip, `touch-action` and the glide's pill. `shared/seg-glide.js` now knows `.sp-tab` and `.sp-segment` and leaves `.sp-tabs-bottom` alone. Nothing with Reduce Motion or in print; `shared/motion-safety.js` finishes any move the clock leaves stalled. `e2e/student-page-motion.spec.js` (Chromium and WebKit; `FV_SLOW=6` for a slowed CPU). Not released.

Only a real iPhone can show: the swipe beside Safari's own edge swipe for Back, `touch-action` on iOS, and how the pressed dip feels under a finger.
