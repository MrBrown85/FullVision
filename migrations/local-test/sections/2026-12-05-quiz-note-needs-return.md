# A Note Changed After Return Needs Return Again (2026120505, 2026-12-05)

`quiz_note_needs_return.py` proves `../2026120505_quiz_note_needs_return.sql` (G7b of the Quiz Answers Board build, `docs/plans/quiz-board-build-plan.md`) on a database rebuilt from the repo, which has 2026120503 as live will have it. In a class that holds grades, `note_quiz_answer` turns a returned grade into a draft (keeping the returned copy) when the For the Student note changes; an Only Me note, an unchanged note, a cell already a draft and a class that returns every save at once change nothing. The next Return sends the note (`quiz_result`, 2026120503). No column, table, trigger or grant changes. The database it is given is only a template: each scenario runs on its own copy.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db_c> node ../../scripts/db-rebuild.mjs --check   # and one in C
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_note_needs_return.py
```

Scenarios: `held`, `atonce`, `apply` (fingerprints, pre-check counts, each guard stops, only `note_quiz_answer` changes, no row changes, a second run changes nothing, ASCII), `undo`, `collations`.

Result on 2026-12-05, PostgreSQL 17 (Postgres.app), databases rebuilt from this branch's baseline (`--check`: both match): 78 of 78 ok (ICU en-US and C in one run). The earlier quiz harnesses `quiz_notes_wait.py` (85) and `quiz_own_total_copy.py` (97) still pass. Never run against `gradebook-prod`.

The repo's baseline carries this file, so the harness runs `quiz-note-needs-return-undo.sql` first to put the template back as live has it.
