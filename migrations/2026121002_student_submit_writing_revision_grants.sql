-- 2026121002_student_submit_writing_revision_grants.sql: the edge function's login may run the Write Your Work functions.
-- APPLIED Dec 10 2026 (about 15:30 UTC) on Colin's OK, through Supabase's migration tool, as
-- student_submit_writing_revision_grants.
--
-- What broke: since Write Your Work (about Nov 30), students who handed in a revision or typed work were refused
-- with "permission denied for function revision_start" (and writing, writing_save, writing_start).
-- Why: 2026112702_student_writing.sql created these four student_submit functions and granted EXECUTE to
-- service_role only. The student-submit edge function connects as the narrow login fv_student_submit
-- (2026112402), which had no EXECUTE on them. Every other migration since 2026112402 that added a function for the
-- edge function also granted it to the login; this one did not.
-- What this does: grants EXECUTE on the four to fv_student_submit, where it exists. Nothing else changes; no rows.
-- Undo: revoke execute on the four from fv_student_submit (students are refused again).
-- Guard: tests/edge-function-grants.test.js fails when an edge function calls a function its login cannot run.

do $login$
begin
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        grant execute on function student_submit.revision_start(text, uuid, uuid, jsonb, text, uuid, text, integer) to fv_student_submit;
        grant execute on function student_submit.writing(text, uuid, uuid, text) to fv_student_submit;
        grant execute on function student_submit.writing_save(text, uuid, uuid, jsonb, integer, text) to fv_student_submit;
        grant execute on function student_submit.writing_start(text, uuid, uuid, text, jsonb, integer, text, text, uuid, text) to fv_student_submit;
    end if;
end
$login$;
