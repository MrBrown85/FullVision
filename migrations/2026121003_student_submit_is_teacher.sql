-- 2026121003_student_submit_is_teacher.sql: the edge function asks the database whether a sign-in is a teacher
-- through a function its login may run.
--
-- What broke: a teacher's Sweep (route sweep, since Nov 24) and the Word file routes (teacher-original-start,
-- teacher-original-finish and teacher-original-link: adding a Word file to a student's typed work, and downloading a
-- student's Word, .doc or Pages file, since Dec 1) answered a server error every time, with
-- "permission denied for schema public".
-- Why: before acting for a teacher, student-submit asks whether the signed-in user is a teacher with a plain read,
-- select exists (select 1 from public.teacher where id = $1 and deleted_at is null). Since 2026112402 the function
-- reaches the database as its own login, fv_student_submit, which may use only the schema student_submit: it has no
-- USAGE on public and no SELECT on public.teacher. A grant would not be enough: row security on public.teacher
-- (teacher_self, id = auth.uid()) hides every row from a role with no sign-in, so the answer would be "not a
-- teacher" (401). Found by the student route tests (tests/db/student-routes.mjs).
-- What this does: adds student_submit.is_teacher(uuid), SECURITY DEFINER, that same read, run as its owner, granted
-- to service_role and, where it exists, to fv_student_submit. The edge function's statement becomes
-- select student_submit.is_teacher($1::uuid) as r (supabase/functions/student-submit/send-routes.ts), deployed
-- after this is applied. No table, row or other function changes.
-- Safe to run twice. Nothing depends on the search path (empty, every name qualified), collation or time zone.
-- Undo: drop function student_submit.is_teacher(uuid); (deploy the edge function from before first, or Sweep and
-- the Word file routes answer a server error, as before this file).

create or replace function student_submit.is_teacher(p_teacher_id uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.teacher where id = p_teacher_id and deleted_at is null) $$;
revoke all on function student_submit.is_teacher(uuid) from public, anon, authenticated;
grant execute on function student_submit.is_teacher(uuid) to service_role;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
    grant execute on function student_submit.is_teacher(uuid) to fv_student_submit;
  end if;
end $$;
