# Sign-Up Stays Open (2026-12-10)

Colin, Dec 10, when a codebase review proposed turning off public sign-up: "not turning off public signup as other districts are signing up". He had already taken closed sign-up off his list on 2026-11-13 (`docs/plans/handoff-review-plan.md`, item 24).

1. **Any teacher can make an account at fullvision.ca.** No invite, no list of allowed email addresses. Do not propose closing it again.
2. **What that leaves open, and what holds.** Anyone on the internet can become a signed-in user, so every function and upload a teacher may use can be reached by a stranger with an account. What protects students is that one account cannot read or change another's rows: row security on every table, checked on a rebuilt copy of the database on every pull request (`tests/db/run.mjs`). That check matters more because sign-up is open.
3. **If it is ever abused,** the answers that keep sign-up open come first: a bot check on the sign-up form, and sign-up limits by address. Neither is built or asked for.

What it does not change: students have no accounts; the student page opens with a printed card. `docs/ROADMAP.md` 1.5 no longer lists closed sign-up.
