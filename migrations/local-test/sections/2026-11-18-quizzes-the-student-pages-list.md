# Quizzes, the student page's list (2026111807, 2026-11-18)

One file, `../2026111807_quizzes_student_list.sql`, APPLIED to gradebook-prod on 2026-11-18 from commit `04d50b81` (the text applied: 13,333 bytes, sha256 `d5f7d52e080d929ba00e9b808118fccca1afaaf5f51639d9fcc6fe3a0767127b`; since then only its first comment line says it is applied); post-check 13 of 13 ok; the `student-submit` edge function (v22) deployed from `04d50b81` after it. It needs 2026111806 (MQ2). It adds one read-only function, `student_submit.quiz_list` (`stable`, `security definer`, the path pinned, `service_role` only), for the route `quiz-list`: which pieces of the session's class are quizzes the student may open, by `quiz`'s own rule (`_quiz_window`), and for each `tries_left`, `can_answer`, `closed` and `has_open_try`. It begins with `_session_class`, reads no question, key or answer, writes nothing (no try, no `write_log` row) and takes no row lock. `student_submit.page` and its reply are not changed. It changes no existing row, table, policy, constraint or function. 13,333 bytes, plain ASCII, no backslash. Contract: `quizzes-contract.md`, "quiz_list".

```bash
export PGPORT=54761 FV_ICU_DB=q3a_icu FV_C_DB=q3a_c PYTHONDONTWRITEBYTECODE=1     # the two templates as for 2026111806
PGDATABASE=q3a_icu python3 quizzes_student_list.py
PGDATABASE=q3a_c python3 quizzes_student_list.py
FV_NONSUPER=q3a_postgres PGDATABASE=q3a_icu python3 quizzes_student_list.py
FV_DB_TEST_APPLY=migrations/2026111807_quizzes_student_list.sql DATABASE_URL=postgresql://postgres@127.0.0.1:54761/postgres npm run test:db
```

The script uses `quizzes_student.py`'s world (MQ2 kept as the template has it). Scenarios: `list` (exactly the pieces `quiz` opens, at every stage of a try, and it agrees with `quiz`; Draft, next week, DIBELS, Pairs and Groups left out), `nowrite` (700 calls: no row, no `write_log` row, no lock left on a quiz row, never `too_many`; it answers at once while the teacher holds the quiz for a save), `leak`, `refused`, `others`, `apply`, `lastcheck`, `undo`, `collations`.

Result on 2026-11-18, PostgreSQL 17.11, on databases rebuilt with `--check` from `main` at `c9864884`: under ICU en-US **207 of 207**; under C **207 of 207**; as the non-superuser **214 of 214**. The post-check has 13 rows. `npm run test:db` without the file: every rule test passed (74 student_submit functions; service_role may run 44); with it: every rule test passed (75; 45).

Not verified here: gradebook-prod; the edge function deployed.
