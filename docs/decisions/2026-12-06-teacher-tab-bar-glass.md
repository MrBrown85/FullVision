# The Teacher Phone's Bars Match the Student Page's (2026-12-06)

Its point 4 (the top bar is glass) is superseded by `2026-12-06-phone-top-bar-solid.md`. Its line that the page runs up under the clock from the Home Screen is superseded by `2026-12-07-status-bar-default.md`.

Its last line's fade between tabs is superseded by `2026-12-06-phone-apps-one-family.md` (point 11): a tapped tab now slides.

Colin, Dec 6 2026, in the iPhone simulator: "make the same changes to the teacher app tray that we did with the student app." The tab bar along the bottom of the teacher phone app (`teacher-mobile/`) now looks and moves like the student page's (`s/page-view.css`, `2026-12-05-tab-bar-glide.md`).

1. **A floating glass bar,** 12 px in from the sides and lifted clear of the Home bar, with the content running under it. It is translucent with a blur again, which replaces speed P8's solid bar for old phones.
2. **The lit tab is a white lens** with the same lit rim, its label bold and its icon filled. A pressed tab swells (not under Reduce Motion) instead of dimming.
3. **In Safari the page runs on under Safari's own toolbar,** as the student page's does (Colin: "on the student app this bar is gone, so the user sees behind it"). The page is in the flow at the screen's large height (`100lvh`), since Safari cuts a fixed page off at its toolbar; the tab bar stays above the toolbar.
4. **The top bar is glass too,** as the student page's header is (Colin, asked what the student page does up there): each screen's content scrolls on under it, blurred. Opened from the Home Screen the page runs up under the clock (`black-translucent`) and the glass runs up with it. The grading screen keeps its bar above its cards, whose paper scrolls on its own.
5. **The lit pill glides to the new tab** (`shared/seg-glide.js`). With Reduce Motion the lit tab just changes. With Reduce Transparency the bar is solid.
6. **In dark mode the glass is dark,** a little thicker so grey labels read over a white page of work, with a faint white edge and rim and a lighter grey lens, where light mode's bright rim would glare. `tests/mobile-glass-bars.test.js` holds the glass, the Reduce Transparency fallback and the dark edge; it replaces `mobile-solid-bars.test.js`.

What it does not change: the tabs, their order, the Grade count, or the fade between tabs.
