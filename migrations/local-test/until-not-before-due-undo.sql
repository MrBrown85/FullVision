-- Undo for migrations/2026120201_until_not_before_due.sql: drops its three triggers and three functions, so saves
-- behave exactly as before the file. The rows it corrected stay Keep Accepting: each was closed to students before
-- its due date, and putting the old last day back would close it again. Safe to run twice.
begin;
set local lock_timeout = '5s';
drop trigger if exists assessment_until_not_before_due on public.assessment;
drop trigger if exists assessment_due_moves_quiz on public.assessment;
drop trigger if exists quiz_until_not_before_due on public.quiz;
drop function if exists public._assessment_until_not_before_due();
drop function if exists public._assessment_due_moves_quiz();
drop function if exists public._quiz_until_not_before_due();
commit;
