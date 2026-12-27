# The Screens Are Rebuilt in React and Swift (2026-12-21)

"May be tidied, not rewritten" (point 2) superseded by `2026-12-26-a-new-data-layer-and-database.md`.

Point 4's words "and Apple's controls" superseded for the Mac by `2026-12-25-mac-app-follows-the-react-look.md`. That one point only; the rest stands.

FullVision is for teachers across BC, and its screens grew out of a spreadsheet. They are rebuilt to the shape wanted now, on the parts that already work.

Supersedes, in this folder: points 4 and 5 of `2026-12-11-stack-for-one-owner-and-agents.md` (lit-html; no React, no rewrite), all of `2026-12-10-house-template-for-screens.md`, point 2 of `2026-12-11-vite.md`, and point 3 of `2026-12-17-five-structure-changes.md` (one folder per feature, moved and not rewritten). Each still holds for the current app until it is deleted.

1. **What is rebuilt:** the teacher's desktop screens, their CSS and their page rules (what a page shows and what a button may do). The student page and the phone page follow, after the switch.
2. **What is kept:** the database, the data layer and the grade math. `shared/calc.ts` is still the only place a grade is worked out. The data layer may be tidied, not rewritten.
3. **The web app is React,** in strict TypeScript, built by Vite, styled with CSS Modules on `shared/tokens.css`. No server framework, and no second store of data beside the data layer. The router, grid and menu libraries are chosen by trying them on a full-size Gradebook.
4. **The Mac and iPad app is SwiftUI,** as `2026-12-20-one-teacher-app-iphone-ipad-mac.md` decided. It has the web app's features and Apple's controls.
5. **Page rules are written once,** in TypeScript with no screen code. React and Swift both run them. Screens reach the data only through one typed door, `data-api/`.
6. **New code is held to its rules from the first file,** by tools and with no exceptions list: small files, no `any`, nothing on `window`, no unused code.
7. **The Gradebook comes first,** because it is the hardest page. It sets the pattern the other pages copy.
8. **The current app stays live and fixed until the switch.** Teachers move outside a reporting period, and only when no save is waiting. The old app is then deleted whole.
9. **No feature or fixed bug is lost.** Each page starts with a list of everything the old one does, and is done when every line is ticked on the web and the Mac. Old and new must agree on every grade.

Why the change from December 11: that decision expected a rewrite to take months and bring back fixed bugs. Points 2 and 9 protect the fixes, and point 8 means teachers never wait on the rebuild. Tests on December 21 found the grade math fast enough inside a Mac app, and that React could match the Dashboard's top bar and student cards.

The rules in `CLAUDE.md`, Demo Mode, student data in Canada, and Colin's review of grade math and deletion are unchanged.
