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

**The old tables** (`public`) are out of use but for what `database/old/README.md` lists, and the copying between them and the live ones (`database/move/`) stopped on December 29 2026, but for deletes and closed accounts (`database/README.md`). A change to one is a numbered file in `database/changes/` like any other, rehearsed on a copy made as that page says.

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

## Edge functions

`student-submit` and `teacher-cards` ask only the new tables. The copies deployed before December 31 2026 still read the secret `FV_DATA`: leave it `new` until both are deployed again.

A function `student-submit` calls is granted to `fv_student_submit` where it is made (`teacher-cards`: `fv_teacher_cards`); `service_role` alone refuses every student.

Deploy from a checkout at the commit with Supabase's CLI, never through the Supabase tool (it rewrites `\uXXXX`). `student-submit` needs the packed grade math, which is not in Git, so build it first:

```bash
node scripts/build-student-math.mjs
npx --yes supabase@latest functions deploy student-submit --project-ref novsfeqjhbleyyaztmlh --no-verify-jwt --use-api --yes
```

`supabase/config.toml` holds each function's sign-in check (`verify_jwt`), which the deploy reads: on for `teacher-cards`, off for the others. Deploy `teacher-cards` with the same command less `--no-verify-jwt`, then make a card on the live site and open it.

`apple-sign-in` deploys with `student-submit`'s command and its own name. Its three secrets are named in its `index.ts`.

Then `functions download` the live function and `cmp` each file with the commit (the packed math with the one just built).

Both report failures to Sentry when `SENTRY_DSN_EDGE` is set; what an event may hold, never personal data: `docs/decisions/topics/data-and-saving.md`.
