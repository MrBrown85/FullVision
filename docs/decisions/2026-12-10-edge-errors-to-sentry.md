# Server Errors Go to Sentry (2026-12-10)

`student-submit` failed for ten days and only students noticed (Colin, Dec 10: "Yes, start 1 and 2").

1. **What sends.** `student-submit` and `teacher-cards` send one event when a request ends in their own fault (database or code error, missing secret, Auth unreachable, wrong region). A student's ordinary refusal sends nothing.
2. **What one event holds.** Function, route, outcome, the error's class, and for a database error its code and first line with every value masked. Never anything from the request: no body, code, password, token, id, name, address, header or user agent.
3. **How it sends.** Plain `fetch`, off without `SENTRY_DSN_EDGE`, at most one event per route a minute and ten in all, never delaying an answer.
4. **The privacy page** says the server functions send these reports and what they hold.
