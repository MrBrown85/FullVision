# The Assignments Page's Views: Assess, Calendar, Bulk Edit (2026-12-02)

Colin, Dec 2 2026, on the Assignments View Switch board (https://claude.ai/artifact/YZ2CNk3Td9jzGrJrA6qe65): Show only where it means something, the views named "Assess - Calendar - Bulk Edit", Bulk Edit "Keep it in", "Switch, then button", and "yes, build it". After the build's review, the same day: "Plan for two digits" and "Try a narrower button".

This supersedes `DECISIONS.md`, "The Assignments toolbar: Search, Show, New (2026-11-25)", item 5: ⋯ no longer holds Bulk Edit, and Done Editing is gone. It also supersedes rule 1 of `docs/plans/assignments-calendar-plan.md` (removed; in git history) ("The Assignments top bar does not change … No view switch") and that plan's "Back to List". The rest of both stands.

1. **Three views, named Assess, Calendar and Bulk Edit, in that order.** Assess is the cards view (what the plan and the code called "the list" or "the cards"); Calendar and Bulk Edit are as built. They sit in a plain segmented switch (`.seg`, as Show is drawn) after the class picker and before Search (`teacher/assign-views.js`, `teacher/assign-views.css`).
2. **Switch, then button.** Where the switch fits, it shows. Where it does not, one button shows instead, naming the view shown ("Assess ▾", with the view's icon), and opens a menu of the three views (each with its icon; the one shown ticked and bold), anchored to the button's left edge. Beside the button, "+ New Assessment" reads "+ New" (its accessible name stays "New Assessment").
3. **Then a narrower button** ("Try a narrower button"). Where the button with its name still takes Assess to two rows, it shows the view's icon and ▾ alone. Its accessible name and its title stay "View: Assess" (and so on); its menu is the same.
4. **Plan for two digits.** Which control shows is worked out with Show's counts (To Grade, To Return) at two digits at least, so a count crossing 9 never swaps the control in the middle of a lesson. Each of the switch's labels holds room for its bold, as Show's do, so changing view moves nothing beside it.
5. **Show (All, Submitted, To Grade, To Return, Not In) is in Assess only.** It filters cards; Calendar and Bulk Edit have their own filters.
6. **Bulk Edit stays a view.** Nothing else leads between the views: Done Editing (Bulk Edit), Back to List (Calendar) and the ⋯ menu's Bulk Edit and Calendar items are gone. ⋯ keeps Expand All and Collapse All (in Assess only) and Rubrics (in every view).

**Superseded the same day.** The first build left the switch's labels without room for their bold, to fit it beside Show at 1366 × 640 in a Mac's font, and Colin accepted it ("Keep the switch") as an exception to `docs/design.md`'s "a control's width never follows its text". The review then found the switch fit at 1366 only with one-digit counts, with 0 to 2 px to spare: a To Grade count reaching 10 swapped it for the button in the middle of a session. Colin chose "Plan for two digits" instead (point 4). There is no exception now, and a 1366-wide laptop always gets the Assess ▾ button.

The orchestrator's calls, for Colin:

7. **Which control shows follows Assess, the tightest view.** At a window size and font the toolbar shows the same control in all three views, so changing view never swaps it. It is worked out from Assess's toolbar (with Show, + New's words, and the width Assess has beside the student list) drawn off-screen, so the first draw is already right: there is no visible flip. It follows the window as it is resized, a font as it loads, and To Return as it comes and goes without a draw.

The builder's calls:

8. **Keys.** The switch is a tab list: Tab reaches the view shown, ← → Home End move along the three without opening one, Return or Space opens it. After a change of view the keyboard is on the chosen tab, or on the button. The button's menu has the app's menu keys (↑ ↓, Escape back to the button).
9. **Icons.** Assess is two stacked cards (new, `assess`); Calendar is `calendar`; Bulk Edit is `checklist`. The menu's tick is a new `check`. Both new icons are in `shared/line-icons-more.js`, since `shared/constants.js` is at its size limit.
10. **The chip row on Assignments is at least 8 px wide** (`teacher/assign-views.css`). Beside the switch Search can be squeezed below 300 px, and the row's −8 px margins then let a first chip give Search 8 px and move Show.

**What it measures** (Demo Mode's Science 8, with Show's five options; Dec 2 2026, against `main` at the same sizes). The switch: 1440 in Inter, and 1536 and 1920 in Inter and the wide font (Windows laptops, Chromebooks). The button with its name: 1366 × 640 and 1280 in both, 1440 in the wide font, iPads on their side in Inter (Pro 13, mini, Pro 11), and the Pro 13 on its side in the wide font. The icon alone: about 860 to 1110 wide in Inter, 960 to 1260 in the wide font, the mini and Pro 11 on their side in the wide font, and iPads upright. Calendar and Bulk Edit take one row everywhere.

Assess takes one row wherever `main` did, and at some widths where `main` took two, across the review's ranges:

- **Inter.** 870 to 930, 1040 to 1110 (5 px steps), and 910 × 427 and 1093: one row, the icon. `main` took two rows at 860 to 865 and 1040 to 1045.
- **The wide font.** 960 to 1020 and 1140 to 1260: one row, the icon. `main` took two rows at 960 and 1140. At 910 × 427 and 1093, two rows, as `main`.
- **Upright iPads.** Assess takes two rows, as `main` did. Calendar and Bulk Edit take one.

What it does not change: what each view shows and does, the filters inside Calendar and Bulk Edit, the student list held while Calendar or Bulk Edit is open, and the view kept on the device (`fv-assign-view`, `fv-assign-calendar`).
