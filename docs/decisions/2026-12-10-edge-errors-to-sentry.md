# Server Errors Go to Sentry (2026-12-10)

Colin, Dec 10 2026, after `student-submit` had refused every revision and typed hand-in for about ten days ("permission denied for function revision_start") and only students' word reached him: "Yes, start 1 and 2". Item 1 is this: the edge functions report their own failures, so an outage reaches Sentry's alerts the way a teacher's page error does.

1. **What sends.** `student-submit` and `teacher-cards` send one Sentry event when a request ends in the function's own fault: a database or code error, a missing secret, Supabase Auth unreachable, or the wrong region. A student's ordinary refusal (a wrong code, not found, too many tries, a bad request) sends nothing (`supabase/functions/_shared/error-report.ts`).
2. **What one event holds.** The function's name, the route, the outcome, the error's class, and for a database error its SQLSTATE and the first line of its message with every quoted value, id, email, date, number and token masked; `environment: production`, and the release when `SENTRY_RELEASE` is a commit sha. Never the request: no body, code, password, session token, id, name, address or its hash, header or user agent. The message of an error that is not the database's is never read.
3. **How it sends.** Plain `fetch` to Sentry's envelope address, no SDK. Off unless `SENTRY_DSN_EDGE` holds a Sentry DSN. At most one event per route a minute and ten a minute in all, in each running copy of a function. Never delays or changes an answer.
4. **The privacy page** says the server functions send these reports and what they hold.

Not changed: the log line each request writes to Supabase's logs; the teacher pages' Sentry reporting (`shared/sentry-init.js`); the Student Page itself still sends no report. `badge-push` is not covered.
