# Design Fixes From the UI/UX Sweep (Items 2–8)

Written 2026-10-19. All four pull requests are built and released; the full plan is in git history. Kept only because `docs/DECISIONS.md` ("Buttons and breadcrumbs") links it; it can go once that link does.

- **A. Readable blue and quieter controls:** blue text and buttons reach 4.5 to 1 (#1562, #1651, #1652).
- **B. One primary action per screen, and a breadcrumb:** `renderBreadcrumb` in `teacher/ui.js`; the rule is in DECISIONS.
- **C. Gradebook headers:** dates on one line, titles clamped to two lines. Tile colours were dropped on purpose (Colin: do not change the gradebook colours).
- **D. No emoji, one segmented control:** `.seg` and `.seg-btn` in `teacher/styles.css`.

Item 1 (text size and uppercase labels) was deferred by Colin and is covered by DECISIONS, "Text size and casing".
