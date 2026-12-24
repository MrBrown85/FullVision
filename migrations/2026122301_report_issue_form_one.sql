-- 2026122301_report_issue_form_one.sql: a printed report's copy is kept on the account again.
--
-- == What broke, and why this file ==
-- Each print keeps a copy of every report in it (report_issue, report_issue_student), with the setup the reports
-- were laid out with in report_issue.form. Since One Report (Nov 2026) the app sends that setup as { one: {...} }.
-- The table's rule report_issue_form_check still asked for the older shape, { front: [...] }, so the account
-- refused every copy a teacher printed; only the browser's console said so. The copy stayed on the computer that
-- printed it, and signing out removes those. The nightly test of this table passed all along because it sends no
-- setup at all (e2e-real/persistence/report-issues.spec.js).
--
-- What it changes: the one rule. It accepts no setup, the older shape, or the shape the app sends now. Anything
-- else is refused as before. No function changes: create_report_issue stores the setup as given.
-- What it does to existing rows: nothing. Every row already there passes the wider rule (pre-check below).
--
-- One transaction, a lock timeout, and a guard: it stops, changing nothing, if the rule is missing or is neither
-- the old one nor this one. Safe to run twice.
--
-- Pre-check on live, Dec 23 2026 (read only): the old rule answers false for {"one": {...}}; of 162 rows, 161 have
-- no setup and one the older shape; none would be refused by the wider rule:
--   select count(*) from public.report_issue where not (form is null or (jsonb_typeof(form) = 'object' and
--     (coalesce(jsonb_typeof(form->'front'), '') = 'array' or coalesce(jsonb_typeof(form->'one'), '') = 'object')));
--
-- Rehearsed on the local copy (migrations/local-test/sections/2026-12-23-report-issue-form-one.md).
-- Undo: migrations/local-test/report-issue-form-one-undo.sql. Colin, Dec 23 2026: "Yes, apply it".

begin;
set local lock_timeout = '3s';

do $$
declare
    _def text;
begin
    select pg_get_constraintdef(c.oid) into _def
      from pg_constraint c
     where c.conrelid = 'public.report_issue'::regclass and c.conname = 'report_issue_form_check';
    if _def is null then
        raise exception 'report_issue_form_check is not there; nothing changed';
    end if;
    if position('''one''' in _def) > 0 then
        return; -- already the wider rule
    end if;
    if position('''front''' in _def) = 0 then
        raise exception 'report_issue_form_check is not the rule this file replaces; nothing changed';
    end if;

    alter table public.report_issue drop constraint report_issue_form_check;
    alter table public.report_issue add constraint report_issue_form_check check (
        form is null
        or (jsonb_typeof(form) = 'object'
            and (coalesce(jsonb_typeof(form -> 'front'), '') = 'array'
                 or coalesce(jsonb_typeof(form -> 'one'), '') = 'object'))
    );
end $$;

commit;
