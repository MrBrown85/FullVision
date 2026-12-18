# Five Structure Changes After the Stack Decision (2026-12-17)

Colin, Dec 17, asked what the codebase should look like if an engineering team took it over. On the answer, five changes not already in `2026-12-11-stack-for-one-owner-and-agents.md`: "Yes, write it up." This adds to that decision and replaces none of it. Each change below is its own plan, and a data-layer change gets a written design and an independent review before a builder starts (the Dec 15 rule).

Already done or decided, so not here: single-record writes through the outbox (`docs/write-path-plan.md`), modules and the `.ts` rename, strict types, lit-html redrawing only what changed, one field spelling (item 11 of the stack decision), and the two-tabs fix (`docs/plans/two-tabs-design.md`), which comes first.

1. **Ids are made on the device.** A new record gets its permanent id when it is created (`crypto.randomUUID()`), not a local id that is swapped for the server's UUID later. The create RPCs take that id and insert it, and a repeat of the same create does nothing.
   - Why: the swap is about 200 lines of `_rekey`, 217 mentions in 21 files and 246 `_isUuid` checks, and it has caused a run of bugs (duplicate learning maps, a save placed before its create, `tests/queued-create-then-edit.test.js`).
   - Security does not change. Row security and the `fv_owns_*` checks keep one teacher out of another's data, as now. The ids are random 128-bit UUIDs. One new server rule: a create whose id already exists is refused unless that row belongs to the same teacher.
   - When it is built, it supersedes CLAUDE.md rule 6: any id that is not a UUID reaching the database is a bug.
2. **Demo Mode is a stand-in server.** Demo Mode answers the same RPCs in the browser from the device's own storage, so the data layer and screens do not know which server they talk to.
   - Why: 113 `_isDemoSession` and 97 `_writesEnabled` checks, and 11 demo-only files, each a place a new feature can forget. "Every feature works in Demo Mode" then holds by construction.
   - First, one evening's spike on PGlite, which runs the real database functions in the browser, against a hand-written stand-in. Demo Mode stays the only sample data.
3. **One folder per feature.** Each feature (Gradebook, Grader, Assignments, Reports, Bulletins, Class Settings, Quizzes, Observations, Student Work, the questionnaire) gets one folder holding its code, its CSS and its tests. Phone and desktop keep their own screens in `desktop/` and `phone/` inside it, over one shared state and actions file.
   - Why: `teacher/` is 411 files sorted only by name prefix; the grader is split between `grader-*` and `assign-grader-*`; `dashboard.css` is mostly Class Settings; the desktop loads all 71 stylesheets on every page; and about 10,000 lines are built twice for phone and desktop (grader, audio, group rows, Bulletins, Mark Up).
   - A feature's CSS loads with its page. Files are moved, not rewritten, one feature per pull request, after Bridges Off.
4. **One file per database function and table.** The repo holds the database as one file per table and per function (Supabase's declarative schemas), and `supabase db diff` writes each migration from the change. Colin still applies every migration himself, from the repo (`docs/migrations.md`: no database credential at GitHub).
   - Why: 40 tables, among them `course`, `score` and `assessment`, have no `create table` in any migration; `get_class_bundle` has been redefined in 28 migrations; and 42 migrations patch a function from its live text because the repo's copy could not be trusted.
   - Two clean-ups ride with it, each shown to Colin first: revoke direct table writes from signed-in users on the 63 tables that still allow them, so "every write goes through an RPC" is enforced, and drop the RPCs nothing calls.
5. **Tests run the app; they do not read its code as text.** A new test may not read an app file's source. A rule about wording, style or structure becomes an ESLint or stylelint rule.
   - Why: 269 unit test files read app source and 1,336 checks match code with a regex, so a rename or a move breaks hundreds of tests that no teacher would notice (the `.ts` rename had to change 341).
   - The existing ones change when their feature moves (item 3), and the browser tests keep only the journeys a teacher or student takes. The goal is a pull request's checks under 10 minutes.

## Order and size

After the work in flight (Bridges Off, Vite slice 6, the two-tabs fix): item 4 can start now (about four evenings); then item 1, one kind of record at a time (about five evenings); item 2 (about four evenings, with the spike); then items 3 and 5 together, about one evening per feature.

## What it does not change

Anything a teacher or student sees; Supabase in Canada, row security and RPC-only writes; grades only through `shared/calc.ts`; Colin's review of grade math, deletes and every migration; releases only on his word; the guards.
