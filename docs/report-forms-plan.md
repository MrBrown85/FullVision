# Report Forms

Plan of 2026-10-20 from the report printer review; the full text, with each phase's PRs and lessons, is in git history. Decisions: DECISIONS.md, "Report forms (2026-10-20)" and "One Report (2026-11-12)". Built and released: Phase 0 (print fit, #250–#254), Phase 1 (the form engine, #256, #257), Phase 2 (Review and Issue, #259–#261), Phase 3 and its replacements, Page Studio (Phases 6 and 7) and Front and Back in rows (Phase 8). The screen became One Report in November. Safari print parity was measured equal on Oct 20.

## Left to Build

- **Send (Phase 4)**, gated on the district's position on teacher-to-family email. No email leaves FullVision before the district answers. Storing guardian emails and editing them on the Students tab is allowed now (Colin, Oct 24); `migrations/20261020_guardian.sql` is applied. Still to build: the family view-by-link page with the birth-date check, sending through SES in `ca-central-1` with a queue, delivery log and bounce handling, Send as Issue's second output (recipients, composer, preview), assessment emails from the graded rubric, PDF attachments last.
- **The questions to put to the district** (item 5.5), written down so Colin can ask them. Not yet written.
- **A read-only Reports tab on the phone** (item 5.4): the class's issued copies by term and the live report for one student. Parked.

## Risks to Hold

- The fit must hold with the wider fonts of Linux and Windows, not only a Mac; `e2e/progress-reports-print.spec.js` and `e2e/pdf-pages.spec.js` check the printed pages.
- A `<tfoot>` repeated per page is not a free running footer, and Chromium does not implement `break-after: right`.
- Anything that changes what a family sees, or how a grade is shown, is written into DECISIONS first.
