# The Teacher Phone's Tab Bar Matches the Student Page's (2026-12-06)

Colin, Dec 6 2026, in the iPhone simulator: "make the same changes to the teacher app tray that we did with the student app." The tab bar along the bottom of the teacher phone app (`teacher-mobile/`) now looks and moves like the student page's (`s/page-view.css`, `2026-12-05-tab-bar-glide.md`).

1. **A floating glass bar,** 12 px in from the sides and lifted clear of the Home bar, with the content running under it. It is translucent with a blur again, which replaces speed P8's solid bar for old phones.
2. **The lit tab is a white lens** with the same lit rim, its label bold and its icon filled. A pressed tab swells (not under Reduce Motion) instead of dimming.
3. **In Safari the page runs on under Safari's own toolbar,** as the student page's does (Colin: "on the student app this bar is gone, so the user sees behind it"). The page is in the flow at the screen's large height (`100lvh`), since Safari cuts a fixed page off at its toolbar; the tab bar stays above the toolbar.
4. **The lit pill glides to the new tab** (`shared/seg-glide.js`). With Reduce Motion the lit tab just changes. With Reduce Transparency the bar is solid.

What it does not change: the tabs, their order, the Grade count, or the fade between tabs.
