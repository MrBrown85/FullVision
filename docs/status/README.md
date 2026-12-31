# Work Left, One Page an Area

Each page says what is not built, owed or waiting on Colin in one area. A design that is still to be built from is in `docs/plans/`. A leftover of a line or two goes in `docs/ROADMAP.md`. When the last of a page is built and released, the page is deleted (`docs/decisions/2026-12-17-finished-docs-leave-the-repo.md`).

- **Look for the area's page first.** A new feature's leftovers go in the page for its area. Add a page only when none fits.
- **Name:** a few words in lowercase with hyphens (`student-page.md`).
- **First line:** `# The Area's Name`, in Title Case. `tests/docs-sync.test.js` checks both.
- **A change** updates its page in the same pull request.

## Where a Doc Went

Code comments and older decisions still name these. Each is in git history: `git log --diff-filter=D -- <its old path>`.

| Old doc                                          | Now                                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `docs/STATUS.md`                                 | `docs/ROADMAP.md`                                                                                     |
| `docs/STUDENT-VOICE-PLAN.md`                     | `docs/status/student-page.md`                                                                         |
| `docs/report-forms-plan.md`                      | `docs/status/reports-and-comments.md`                                                                 |
| `docs/comment-bank-school-codes.md`              | `docs/comment-bank.md`                                                                                |
| `docs/course-sets/`                              | `docs/comment-bank.md`                                                                                |
| `docs/emails/2026-11-24-quizzes.md`              | Gone: Quizzes is released, and Colin waived the email                                                 |
| `docs/research/teacher-audit-2026-11-30.html`    | Gone: a one-time audit. Its ideas are in `docs/ROADMAP.md`, 2                                         |
| `_dev/docs/Apple macOS Design Rulebook.md`       | Gone: the Mac app is set aside                                                                        |
| `docs/plans/caching-plan.md`                     | Gone: built, for a service worker the live site no longer uses                                        |
| `docs/plans/class-copies-indexeddb-plan.md`      | `docs/status/removing-old-code.md`, 1                                                                 |
| `docs/plans/data-split-map.md`                   | `docs/status/removing-old-code.md`, 4                                                                 |
| `docs/plans/es-modules-plan.md`                  | `docs/status/removing-old-code.md`, 3                                                                 |
| `docs/plans/help-videos-plan.md`                 | `docs/help-authoring.md`, "Videos Still to Make"                                                      |
| `docs/plans/highlighting-handed-in-work.md`      | `docs/status/student-page.md`                                                                         |
| `docs/plans/migration-pipeline-plan.md`          | `docs/ROADMAP.md`, "Under the hood"                                                                   |
| `docs/plans/new-app-address.md`                  | Gone: the new app is at fullvision.ca. The switch left over is in `docs/ROADMAP.md`, "Under the hood" |
| `docs/plans/old-app-version-check-plan.md`       | `docs/migrations.md`, "When the old shape can't be kept"                                              |
| `docs/plans/outbox-indexeddb-plan.md`            | `docs/status/removing-old-code.md`, 1                                                                 |
| `docs/plans/per-course-reporting-plan.md`        | `docs/status/reports-and-comments.md`                                                                 |
| `docs/plans/speed-assessment.md`                 | `docs/ROADMAP.md`, "Under the hood"                                                                   |
| `docs/plans/student-page-build-plan.md`          | `docs/status/student-page.md`                                                                         |
| `docs/plans/student-results-on-server-design.md` | `docs/status/student-page.md`                                                                         |
| `docs/plans/swift-teacher-app-apple-parts.md`    | `docs/status/teacher-iphone-app.md`                                                                   |
| `docs/plans/swift-teacher-app-plan.md`           | `docs/status/teacher-iphone-app.md`                                                                   |
| `docs/plans/two-tabs-design.md`                  | Gone: never built, and drawn for the old data layer                                                   |
| `docs/plans/vite-plan.md`                        | Gone: built. How the build works is in `docs/ARCHITECTURE.md`                                         |
| `docs/plans/write-comments-plan.md`              | `docs/status/reports-and-comments.md`                                                                 |
| `docs/status/device-only-to-server.md`           | `docs/status/removing-old-code.md`, 2                                                                 |
| `docs/status/edge-error-reports.md`              | `docs/ROADMAP.md`, "Under the hood"                                                                   |
| `docs/status/phone-new-look.md`                  | `docs/ROADMAP.md`, the small leftovers                                                                |
| `docs/status/recently-deleted.md`                | `docs/ROADMAP.md`, the small leftovers                                                                |
| `docs/status/student-work-card.md`               | `docs/status/student-page.md`                                                                         |
| `docs/status/take-back-return.md`                | `docs/ROADMAP.md`, the small leftovers                                                                |
| `docs/status/type-check-the-rest.md`             | `docs/status/removing-old-code.md`, 4                                                                 |
| `docs/status/word-files.md`                      | `docs/status/student-page.md`                                                                         |
| `e2e-live/README.md`                             | `e2e-saves/README.md`, "Checks of the Live Site"                                                      |
| `assets/fonts/README.md`                         | `vendor/README.md`, "Fonts"                                                                           |
