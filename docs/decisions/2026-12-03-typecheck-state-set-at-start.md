# State Set at Page Start Is Typed Non-Null With a Cast (2026-12-03)

Colin, Dec 3 2026, choosing option A from the type-check run's morning report: "go with A".

1. A variable that starts as `null` and is filled before any use (a page's state such as `S` in `s/app.js`, set when the page starts) is typed with one cast to its non-null type, with a comment that names where it is filled: `/** @type {StudentAppState} */ (/** @type {unknown} */ (null)) // set by share() in s/student.js, before any use`. It is the JavaScript form of TypeScript's `let S!: T`. The checker still checks every field of the state.
2. The comment is required. A cast to non-null with no comment naming where the value is filled is not allowed, and a type-check pull request's reviewer checks for it.
3. A value that can really be empty while the page runs (a screen's state before that screen opens, a timer that may not be running) stays `X | null`. Where its uses then need a null check, the check is running code and goes in a fixes pull request first.
4. The casts already merged in #2270 and #2276 stay where rule 1 fits them and gain their comment; any that fit rule 3 are retyped as `X | null`. One pull request does this tidy-up.

It does not change rule 4 of `docs/plans/typecheck-rest-plan.md`: no `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any`.
