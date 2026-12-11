-- Fast stop for ../2026121005_mark_audit.sql, if saves fail after the apply. Deletes no row.
--
-- Turns the three mark_audit triggers off: saves then work as before the file and write no history. mark_audit keeps
-- its rows, fv_retention_cleanup still purges them at 2 years, and mark_audit_gone still deletes a student's or an
-- assessment's history with them.
-- Locks: ALTER TABLE ... DISABLE TRIGGER takes SHARE ROW EXCLUSIVE on each table, the same as CREATE TRIGGER. Reads
-- (ACCESS SHARE) never wait for it, nor queue behind it while it waits; writes do. Its lock timeout is 2 s: with a
-- write open on one of the three tables it stops with nothing changed, and can be run again.
-- To turn the history back on: the same three lines with ENABLE (under the same lock and timeout), or the migration
-- again; for good: mark-audit-undo.sql.
begin;
set local lock_timeout = '2s';
alter table public.rubric_score disable trigger mark_audit;
alter table public.tag_score disable trigger mark_audit;
alter table public.rubric_check_score disable trigger mark_audit;
commit;
