# A Comment With No Grade Keeps the Work Open

`docs/decisions/2026-12-03-comment-only-feedback.md`. A returned comment with no level, score or rubric level leaves the piece on the student's Assignments with Hand In My Work (Send My Work until 2026-12-04), and See Your Feedback opens the comment under "No Grade Yet".

Where it stands: built, not released. The student page only (`shared/student-view.js` marks the piece `feedbackOnly`; `s/page-view.js` draws it). No database change.

- **Tests:** `tests/student-comment-only.test.js` (the real student-submit handler over a stand-in database); `e2e/student-comment-only.spec.js`, phone and Chromebook, Chromium and WebKit.
- **Teacher's lists:** unchanged by decision (point 6): a comment with no grade is Returned there.
- **Not built:** "What's new" does not list new feedback with no grade. No check before printing reports for pieces with a comment and no grade.
