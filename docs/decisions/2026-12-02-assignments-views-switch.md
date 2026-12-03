# The Assignments Page's Views: Assess, Calendar, Bulk Edit (2026-12-02)

Colin, Dec 2 2026, on the board for the Assignments top bar: Show only where it means something, the views named "Assess - Calendar - Bulk Edit", Bulk Edit "Keep it in", "Switch, then button", and "yes, build it".

This supersedes rule 1 of `docs/plans/assignments-calendar-plan.md` ("The Assignments top bar does not change … No view switch"). The rest of that plan stands.

1. **Three views, named Assess, Calendar and Bulk Edit, in that order.** Assess is the cards view (what the plan and the code called "the list" or "the cards"); Calendar and Bulk Edit are as built. They sit in a plain segmented switch (`.seg`, as Show is drawn) after the class picker and before Search (`teacher/assign-views.js`, `teacher/assign-views.css`).
2. **Switch, then button.** Where the switch fits, it shows. Where it does not, one button shows instead, naming the view shown ("Assess ▾", with the view's icon), and opens a menu of the three views (each with its icon; the one shown ticked and bold), anchored to the button's left edge. Beside the button, "+ New Assessment" reads "+ New" (its accessible name stays "New Assessment").
3. **Show (All, Submitted, To Grade, To Return, Not In) is in Assess only.** It filters cards; Calendar and Bulk Edit have their own filters.
4. **Bulk Edit stays a view.** Nothing else leads between the views: Done Editing (Bulk Edit), Back to List (Calendar) and the ⋯ menu's Bulk Edit and Calendar items are gone. ⋯ keeps Expand All and Collapse All (in Assess only) and Rubrics (in every view).

The orchestrator's calls, for Colin:

5. **Which control shows follows Assess, the tightest view.** At a window size and font the toolbar shows the same control in all three views, so changing view never swaps it. It is worked out from Assess's toolbar (with Show, the full "+ New Assessment", and the width Assess has beside the student list) drawn off-screen, so the first draw is already right: there is no visible flip. It follows the window as it is resized and a font as it loads.
6. **The switch's labels hold no room for their bold** (Show's do). With that room the switch is 1.5 px wider and at 1366 × 640 in a Mac's font it would not fit beside Show; without it, it fits with Search at its 180 px floor, as on the board. The cost: changing view moves the switch's width by under 1.5 px, and Search's edge with it.

The builder's calls:

7. **Keys.** The switch is a tab list: Tab reaches the view shown, ← → Home End move along the three without opening one, Return or Space opens it. After a change of view the keyboard is on the chosen tab, or on the button. The button's menu has the app's menu keys (↑ ↓, Escape back to the button).
8. **Icons.** Assess is two stacked cards (new, `assess`); Calendar is `calendar`; Bulk Edit is `checklist`. The menu's tick is a new `check`. Both new icons are in `shared/line-icons-more.js`, since `shared/constants.js` is at its size limit.

What it measures (Demo Mode's Science 8; `e2e/assignments-views.spec.js` holds each): the switch at 1366 × 640, 1536 and 1920 in a Mac's font, and on an iPad Pro 13 on its side; the button at 1280, on an iPad mini (1133) and iPad Pro 11 (1210) on their sides, and upright. In the wide font (Windows laptops, Chromebooks) the button shows at 1366 and 1376 too. Calendar and Bulk Edit take one row everywhere. Assess takes two rows upright on an iPad, as it did before. One row is lost: in the wide font with the toolbar 970 px wide (the width of an iPad Pro 11 on its side), Assess took one row before and takes two now, since the button (138 px) is wider than what "+ New" saves; at 953 px it was already two.

What it does not change: what each view shows and does, the filters inside Calendar and Bulk Edit, the student list held while Calendar or Bulk Edit is open, and the view kept on the device (`fv-assign-view`, `fv-assign-calendar`).
