# The Student Page Build

Plan: `docs/plans/student-page-build-plan.md`. Slices S0 to S14, S18-T1 and S18-F1 are built and released, behind the per-class build switch.

Not built:

- S15 Passkeys: waits on Colin's approval of the drafted screens.
- S16 MyEdBC Input and the Export Sheet: paused by Colin.
- S17 The MyEd extension: not in this build.
- S18-F2 In Their Words on a report: waits on Colin (the Reflect screen promises "Only Mr. Brown sees this.").
- The quiz list is asked once per class open, so a quiz posted mid-class shows its buttons only after the student opens the class again (`docs/decisions/2026-12-04-student-page-reads-again.md`).
- "What's new" does not list feedback with no grade, and nothing checks before printing reports for pieces with a comment and no grade (`docs/decisions/2026-12-03-comment-only-feedback.md`).
- Your Feedback: Go Through the Notes (one note at a time). The help article's pictures of Your Feedback are not retaken.
- Group rows ("You", "Your Group"): Preview as Student shows no labels, and The Whole Rubric shows none.
