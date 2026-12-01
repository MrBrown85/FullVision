-- The three trigger functions of 2026120201 run for no client role, service_role included (2026-12-01).
--
-- THIS FILE CHANGES NO ROW. It only takes back the EXECUTE grant Supabase's
-- default privileges gave service_role on the three functions
-- 2026120201_until_not_before_due.sql made. That file revoked public, anon
-- and authenticated but not service_role, which the rehearsal database's
-- stand-in roles do not grant by default; its live postcheck caught it on
-- Dec 1 ("no client role can call the three": false, service_role only).
-- Nothing was exposed: a trigger function cannot be called on its own. Every
-- other trigger function on live (for example public._quiz_draft_guard)
-- runs for postgres only, and migrations/baseline/60-grants.sql already
-- holds these three that way, so after this file live matches the repo.
--
-- Applied with Colin's OK (Dec 1). Undo: grant execute on the three
-- functions to service_role. After: migrations/local-test/
-- until-not-before-due-live-postcheck.sql, every row true.
--
-- Safe to run twice.

begin;

set local lock_timeout = '5s';

revoke all on function public._assessment_until_not_before_due() from service_role;
revoke all on function public._quiz_until_not_before_due() from service_role;
revoke all on function public._assessment_due_moves_quiz() from service_role;

commit;
