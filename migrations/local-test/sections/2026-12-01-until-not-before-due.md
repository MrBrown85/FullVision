# A last day before the due date becomes Yes, Marked Late (2026120201, 2026-12-01)

One file, `../2026120201_until_not_before_due.sql`, **not applied**. Colin, Dec 1: students in his Social Studies 10 got "Hand this one in on paper" on pieces due Jan 31, because each was set Until Nov 12 and its due date was moved later. `set_assessment_student_work` refuses a last day before the due date, but `update_assessment`, `create_assessment`, `duplicate_assessment`, `import_json_restore` and `save_quiz` write the dates without that check. The file adds three trigger functions and their triggers, replaces no function, and corrects the rows that are wrong when it runs: `assessment_until_not_before_due` (before insert or update of `due_date`, `after_due` or `accept_until`), `quiz_until_not_before_due` (before insert or update of a quiz's `after_due` or `accept_until`), and `assessment_due_moves_quiz` (after a due date moves: the piece's quiz follows; SECURITY DEFINER because teachers have no grant on `quiz`, and `quiz.updated_at` is left alone so an open builder is not refused as stale). Files: `until-not-before-due-live-precheck.sql`, `-live-postcheck.sql` (every row true), `-undo.sql` (drops the triggers and functions; corrected rows stay Keep Accepting), harness `until_not_before_due.py`.

Live, read-only, Dec 1: 1 piece wrong (History 12, "Current Events: Week of October 26", Until Nov 12, due Jan 31); 0 quizzes; none of the file's names there. The 12 Social Studies 10 pieces were set to Keep Accepting by hand on Dec 1 on Colin's word.

```bash
# Rebuild an empty PostgreSQL 17 database under ICU en-US and another under C, each with --check, then:
PATH=<PostgreSQL 17 bin>:$PATH PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PG8000_PATH=<pg8000 folder> \
  PGDATABASE=<rebuilt db> python3 until_not_before_due.py
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/postgres FV_DB_TEST_APPLY=migrations/2026120201_until_not_before_due.sql npm run test:db
```

Result on 2026-12-01, PostgreSQL 17.12 (Postgres.app), from fresh rebuilds: under ICU en-US **66 of 66**; under C **66 of 66**. `npm run test:db` with the file: every security rule test passed. The race scenario moves a due date while the quiz builder saves its old Until day, both orders, three times each: the second waits for the first, both finish, no deadlock, and the quiz ends Keep Accepting. The baseline and `docs/schema.generated.sql` in this pull request are as live will be after the apply: a fresh rebuild from them passes `--check` (snapshot, 516 function md5s, grants).

What you accept by applying this: one History 12 piece reopens for sending, marked late, until you close it. From then on, moving a due date past a piece's or quiz's Until day changes it to Yes, Marked Late instead of closing it early. A save of Until a day before the due date (the form, a quiz) is stored as Yes, Marked Late. Until a day on or after the due date, Yes, Marked Late and No are unchanged.
