-- Fast stop for ../2026121004_grade_audit_by_trigger.sql (applied 2026-12-10), if saves fail. Deletes no row.
--
-- Turns the two grade_audit triggers off: saves then work and write no audit row (the seven functions no longer
-- write one themselves) until grade-audit-undo.sql runs. score_audit and term_rating_audit keep their rows.
-- Locks: ALTER TABLE ... DISABLE TRIGGER takes SHARE ROW EXCLUSIVE on each table. Reads (ACCESS SHARE) never wait for
-- it, nor queue behind it while it waits; writes do. Its lock timeout is 2 s: with a write open on score or
-- term_rating it stops with nothing changed, and can be run again.
-- To turn the audit back on: the same two lines with ENABLE (under the same lock and timeout).
begin;
set local lock_timeout = '2s';
alter table public.score disable trigger grade_audit;
alter table public.term_rating disable trigger grade_audit;
commit;
