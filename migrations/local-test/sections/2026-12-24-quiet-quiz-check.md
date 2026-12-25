# Quiet Quiz Check (2026122403, 2026-12-24)

`../2026122403_quiet_quiz_check.sql`, rehearsed on PostgreSQL 17, sorted as live sorts, rebuilt from the repo (`docs/database-rebuild.md`) with the security tests' two teachers. Never tested against `gradebook-prod`.

```bash
FV_DB_TEST_APPLY=migrations/2026122403_quiet_quiz_check.sql DATABASE_URL=… npm run test:db
```

Results on 2026-12-24:

- **The repo's `list_quiz` is live's:** `ea28e7fdf53f360eb2e7ca23ded1156d`. After the file: `df99f891948337bd5eebaf7b4b369e42`.
- **The app's check** (the id in `shared/data-quizzes.ts`): refused with P0002 before; after, the same answer as an assessment with no quiz.
- **Everything else as before:** the teacher's own quiz, their assessment with no quiz, another teacher's, one in Recently Deleted, an id nothing has and no id. Not signed in is refused with PT401, and a visitor may not run it.
- **Apply:** twice; the second run changes nothing. Only `list_quiz` differs in the whole catalog, by one line; owner and grants are the same. Also as an owner that is not a superuser.
- **Undo:** `quiet-quiz-check-undo.sql`, twice; the whole catalog is then as before.
- **It stops, changing nothing,** when `list_quiz` or `quiz_json` is another text, when a visitor could run `list_quiz`, and when an assessment has the check's id.
- **Every security rule test passes,** with the file and without it.
- **The app** (`probeQuizzes`, both apps): the new answer reads as yes, as the old refusal did, and nothing is kept of it.
- **Fingerprints for live:** `quiet-quiz-check-live-fingerprints.sql`, read only. No row back means go.
- **Concurrency:** it only replaces a function that reads. No race was run.

**Applied to `gradebook-prod` on 2026-12-24** (20261225000406 `quiet_quiz_check`), on Colin's word that day ("Apply it"). Before it, the fingerprint check gave no row. After it, `list_quiz` has the fingerprint above, a teacher may run it and a visitor may not, a visitor may run nothing in `public` or `student_submit`, and `quiz_json(null)` gives the empty answer.

Not proved: that the live log goes quiet.
