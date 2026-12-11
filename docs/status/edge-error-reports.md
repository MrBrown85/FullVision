# Server Error Reports

`student-submit` and `teacher-cards` send one Sentry event when a request ends in the function's own fault, so an outage like Dec 10 2026's (every revision and typed hand-in refused for about ten days) raises an alert. What sends and what an event holds: `docs/decisions/2026-12-10-edge-errors-to-sentry.md`; how it is set up: `docs/migrations.md`, "Edge functions".

- **Built:** `supabase/functions/_shared/error-report.ts`, hooked into both handlers; `tests/edge-error-report.test.js`.
- **Not live** until the secret `SENTRY_DSN_EDGE` is set, both functions are deployed from the merge commit, and a Sentry alert rule watches the events (`environment:production`, tag `function`).
- **Not covered:** `badge-push`; a failure inside the file removal worker after an answer is sent (it is logged, not reported).
