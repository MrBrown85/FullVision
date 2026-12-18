# Server Errors Go to Sentry (2026-12-10)

`student-submit` failed for ten days and only students noticed (Colin, Dec 10: "Yes, start 1 and 2").

1. **What sends.** `student-submit` and `teacher-cards` report their own failures; a student's ordinary refusal sends nothing.
2. **What one event holds.** The error's kind, masked. Never anything from the request.
3. **How it sends.** Plain `fetch`, off without `SENTRY_DSN_EDGE`, rate-limited, never delaying an answer.
4. **The privacy page** says so.
