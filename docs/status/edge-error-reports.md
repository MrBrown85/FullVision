# Server Error Reports

`student-submit` and `teacher-cards` send one Sentry event when a request ends in the function's own fault (`docs/decisions/2026-12-10-edge-errors-to-sentry.md`; setup in `docs/migrations.md`, "Edge functions").

- **Built:** `supabase/functions/_shared/error-report.ts` in both handlers (#2584).
- **Waits on Colin:** it is not live until the secret `SENTRY_DSN_EDGE` is set, both functions are deployed from a commit that has it, and a Sentry alert rule watches the events (`environment:production`, tag `function`).
- **Not covered:** `badge-push`; a failure in the file removal worker after an answer is sent (logged, not reported).
