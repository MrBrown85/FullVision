# Writing and applying a change to the live database

What must be true before a change goes to Colin (CLAUDE.md rule 1).

## Which tables it is for

**The live tables** (`fv`) and their functions come from `database/`, one file each. `database/README.md` has their rules.

1. Change the file in `database/`, with a test: `npm run test:database` on a throwaway PostgreSQL, and `npm run test:demo-server` for a rule Demo Mode's server (`layer/demo/`) also keeps. A scheduled job is a line in `database/jobs.sql`.
2. Write what takes live there: the next number in `database/changes/`, as `NNN-short-name.sql`, and `NNN-short-name-undo.sql`, which takes all of it back. The files alone only make an empty database. On live the schema these files call `student_submit` is `student_new`, so a change says `student_new`. `001-student-grades.sql` is the pattern. Once run, a change is never edited but for its first line, which says the day.
   - `database/tests/changes.test.mjs` undoes them all, compares with `000-baseline.txt`, the database before 001, then makes them again and compares with the files. It fails for a file changed with no change written, and for an undo that leaves something.
   - Colin says yes to each, and it is run as "Only through Supabase's own tools" says. A merge runs nothing.
   - After each merge CI asks live for its shape (`scripts/fv-drift.mjs`, `database/shape.sql`). It is red when live is not what the files say, and warns of a change not run there yet. CI's login may not read the scheduled jobs: for those, run `database/shape.sql` on live by hand, save the answer, and give the script the file.
3. A new function in `public` also goes in the list in `database/shape.sql`, and in the `new_database` list in `scripts/schema-snapshot.sql` and `scripts/db-baseline.sql`, which leave the new database out. Without it CI finds a function the old snapshot doesn't have.

**The old tables** (`public`) come from `migrations/`, one file per change. They are out of use but for what "The database" in `docs/ARCHITECTURE.md` lists, and the copying between them and the live ones (`database/move/`) stopped on December 29 2026, but for deletes and closed accounts (`database/README.md`). Rehearse on `migrations/local-test/` (one file per migration in its `sections/`); an empty copy of them: `docs/database-rebuild.md`. `tests/migration-rules.test.js` checks the files in `migrations/` only.

The rest of this page holds for both, except where it says.

## Only through Supabase's own tools

Colin applies it with the Supabase MCP `apply_migration`, or in the SQL editor for a file too big for one call (student privacy; DECISIONS, Nov 17 2026).

- No database credential at GitHub or any other new service.
- The database never fetches the file itself (`pg_net`).
- Keep each migration small enough to send whole. A rule repeated across many functions belongs in one shared function.

## Ready to apply means

1. **Fingerprints from live.** Check every function the migration patches or the harness copies against live `md5(pg_get_functiondef(...))`, in one read-only query that embeds the expected values as `VALUES` and returns only rows that differ. Never copy hashes by hand.
2. **Guards first.** Patch a function only behind a guard that stops, changing nothing, if the live body is not the expected one. One transaction, a lock timeout, safe to run twice.
3. **PostgreSQL 17, collated like live:** `create database … template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'`. A fingerprint built with an aggregate orders by `collate "C"`.
4. **Nothing depends on the server:** not collation, locale, time zone, version, search path or the applying role (`postgres`, not a superuser). Every review answers this.
5. **No `\uXXXX`.** The Supabase tools turn it into the character, so the md5 guard refuses the body. Use `chr()` or `\UXXXXXXXX`.
6. **A tested undo:** a fast stop (drop the new triggers) and a full removal, both proven to leave the catalog and rows as they were.
7. **Pre-checks.** Counts of anything the migration would hide or refuse, run on live, in the file's header with the query.
8. **A concurrency test** running the real definitions of every function that writes the affected tables against each other.
9. **What the app already sends.** Never tighten a server rule before knowing what teachers' open apps send: a refused write becomes a dead letter in their outbox.
10. **Readable.** Re-read the comments after the last fix. The pull request body is one review a non-specialist can read: what each file does, what it does to existing rows, the results, how to apply it, and "what you accept by applying this". One that deletes or rewrites rows, or changes a grade, says it needs Colin's review.

## When the old shape can't be kept

This is for the old tables' functions. No function in `database/` asks for the app's number.

A tab left open runs the old app; keep what it sends working (a default for a new parameter). Only when that can't be done, refuse it, so its saves wait and the page reloads. No function refuses anything yet. The app sends its number as `x-fv-app-level` (`shared/app-level.ts`); a copy from before that sends nothing and counts as 0. A refused save stays in the outbox with no try counted. A tab in the background reloads by itself, and one in use shows the FullVision Was Updated card (`shared/app-old.ts`). The steps:

1. Raise `FV_APP_LEVEL` in `shared/app-level.ts` to N in the pull request whose app sends the new shape. That app also works before the migration and is released first.
2. **A signature that goes:** keep the old one as a stub, `perform public.fv_app_too_old(N);`. Never drop it: the outbox drops a save after PostgREST's 404. The new function gets a new name or a required parameter the old call lacks.
3. **The meaning or a read's answer changes, the signature stays:** `perform public.fv_require_app(N);` first, outside any `exception` block.
4. **Saves already waiting** go out under the new app's number. Say in the pull request what it does with each changed function's old entries (send as is, or rewrite in the send path), and test one per function.
5. `tests/app-level.test.js` fails a migration that asks for more than `FV_APP_LEVEL`.

A call with no headers at all, such as a nightly job, is let through. A copy of the app from before December 17 2026 keeps a refused save but shows no card and doesn't reload. How PostgREST words the 503 is untested until the first use.

Edge functions, the student page and Storage are not covered by this. A direct save, not through the outbox, is not kept when refused. The refusal is a 503 that says "network", because the app released before this keeps a save only on a 5xx.

## Edge functions

`student-submit` and `teacher-cards` ask the new database when the secret `FV_DATA` is `new`, as it is since December 29 2026, and the old one otherwise (`supabase/functions/_shared/which-data.ts`). It is read as the function starts, so changing it needs no deploy.

A function `student-submit` calls is granted to `fv_student_submit` where it is made (`teacher-cards`: `fv_teacher_cards`); `service_role` alone refuses every student. In a migration to the old tables the grant goes inside `if exists (select 1 from pg_roles where rolname = ...)`.

Deploy from a checkout at the commit with Supabase's CLI, never through the Supabase tool (it rewrites `\uXXXX`). `student-submit` needs the packed grade math, which is not in Git, so build it first:

```bash
node scripts/build-student-math.mjs
npx --yes supabase@latest functions deploy student-submit --project-ref novsfeqjhbleyyaztmlh --no-verify-jwt --use-api --yes
```

`supabase/config.toml` holds each function's sign-in check (`verify_jwt`), which the deploy reads: on for `teacher-cards`, off for the other two. Deploy `teacher-cards` with the same command less `--no-verify-jwt`, then make a card on the live site and open it.

Then `functions download` the live function and `cmp` each file with the commit (the packed math with the one just built).

Both report failures to Sentry when `SENTRY_DSN_EDGE` is set; what an event may hold, never personal data: `docs/decisions/topics/data-and-saving.md`.
