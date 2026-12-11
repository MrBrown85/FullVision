# The Edge Function Asks Whether a Sign-In Is a Teacher Through a Function (2026121003, 2026-12-10)

`../2026121003_student_submit_is_teacher.sql` adds `student_submit.is_teacher(uuid)`: SECURITY DEFINER, an empty search path, whether `public.teacher` has that id with no `deleted_at`. It is granted to `service_role` and, where it exists, to the login `fv_student_submit`; `public`, `anon` and `authenticated` have nothing. No table, row or other function changes.

What it fixes: a teacher's Sweep (since Nov 24) and the Word file routes (`teacher-original-start`, `-finish`, `-link`, since Dec 1) answered a server error every time with "permission denied for schema public". student-submit read `public.teacher` directly as `fv_student_submit`, which has no USAGE on `public`; with that granted, row security on `public.teacher` (`teacher_self`) still hid every row, so it would have answered 401. The edge function's `SQL.isTeacher` now calls the function (`supabase/functions/student-submit/send-routes.ts`).

Rehearsal: the security rule tests and the student route tests on a rebuilt database (`docs/database-rebuild.md`), with this file applied after the rebuild:

```bash
FV_DB_TEST_APPLY=migrations/2026121003_student_submit_is_teacher.sql \
  DATABASE_URL=postgresql://postgres@127.0.0.1:54531/postgres npm run test:db
```

Result (2026-12-10, PostgreSQL 17.12): the rebuild's three proofs match the baseline and snapshot as they will be after the apply (this pull request carries both), every rule test passes, and the student routes run 79 of the 79 `student_submit` functions student-submit calls as `fv_student_submit`, Sweep and the three Word file routes among them. Without this file those four routes fail as on live. The file runs twice with no error and no change.

Order: apply the file, then merge, then deploy `student-submit` from `main` (`docs/migrations.md`, "Edge functions"). The function from before the deploy keeps failing those four routes as it does today; the new one would fail them until the file is applied.

Undo: deploy `student-submit` from before this change, then `drop function student_submit.is_teacher(uuid);`.
