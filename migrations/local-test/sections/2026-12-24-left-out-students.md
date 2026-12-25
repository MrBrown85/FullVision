# Students Left Out (2026122402, 2026-12-24)

`../2026122402_left_out_students.sql` proved on PostgreSQL 17, sorted as live sorts, rebuilt from the repo (`docs/database-rebuild.md`). Never tested against `gradebook-prod`.

```bash
# The student page's own routes, as a chosen student and as one left out; then with each change taken out.
FV_LEFT_OUT_FAULTS=1 FV_DB_TEST_APPLY=migrations/2026122402_left_out_students.sql DATABASE_URL=… npm run test:db
# The app's own form, saving to the database.
FV_DB_TEST_APPLY=migrations/2026122402_left_out_students.sql npm run test:saves -- left-out.spec
```

Results on 2026-12-24:

- **A student left out:** 25 ways to get the work or hand it in, through the student-submit function's own code and login (`tests/db/left-out-routes.mjs`). All 25 are closed to them, and all 25 are open to a chosen student in the same class. A hand-in begun before they were left out is refused at the end. Chosen again, they can finish it.
- **A student with work in, or a returned grade:** still sees it.
- **Each change taken out, one at a time:** all 19 student page functions then give the student left out something, so each is needed and each is tested.
- **The choice is stored** for individual and group work from the new app's form. For individual work the test fails with the old app, and with the old database.
- **Every security rule test passes,** with the file and without it.
- **Apply:** twice on one copy; the second run changes nothing. **Undo:** `left-out-students-undo.sql`, twice; the whole catalog is then as it was before.
- **Fingerprints for live:** `left-out-students-live-fingerprints.sql`, read only. No row back means go.
- **Concurrency:** no lock is added or moved, and the new check only reads. A hand-in asks again as it finishes, under the class's lock. No race was run.

**Applied to `gradebook-prod` on 2026-12-24** (20261224230450 `left_out_students`), on Colin's yes. Before it, every fingerprint matched and no piece named anyone left out (0 of 2,834). After it, every function has the text above, only their owner may run the three new ones, and 323 real pairs of student and piece answered as before.

Not proved: a student's own phone.
