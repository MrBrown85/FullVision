-- Undo for 2026120107_nightly_jobs_commit.sql. Not applied anywhere.
-- Puts the SET clause back on both nightly procedures, exactly as 2026112701 left them. That brings back the failure
-- the file fixes (both jobs stop at their first COMMIT): run it only to return to that state on purpose. Deletes
-- nothing. Safe to run twice.
begin;
set local lock_timeout = '5s';
alter procedure public.photo_lifecycle_nightly() set search_path to 'public', 'pg_temp';
alter procedure public.grade_return_repair_nightly() set search_path to 'public', 'pg_temp';
commit;
