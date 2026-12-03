# A Comment With No Grade Keeps the Work Open

`docs/decisions/2026-12-03-comment-only-feedback.md`. A returned comment with no level, score or rubric level leaves the piece on the student's Assignments with Send My Work, and See Your Feedback opens the comment under "No Grade Yet".

Where it stands: built, not released. The student page only (`shared/student-view.js` marks the piece `feedbackOnly`; `s/page-view.js` draws it). No database change.

- **Tests:** `tests/student-comment-only.test.js` (the real student-submit handler over a stand-in database); `e2e/student-comment-only.spec.js`, phone and Chromebook, Chromium and WebKit.
- **Not built:** the teacher's lists still count a comment with no grade as Returned, so a forgotten grade does not show there. "What's new" does not list new feedback with no grade.
