-- Undo for 2026122301_report_issue_form_one.sql: the rule as it was. It stops, changing nothing, while any copy
-- holds the newer setup, since the old rule would refuse that row. Safe to run twice.
begin;
set local lock_timeout = '3s';

do $$
begin
    if exists (select 1 from public.report_issue where form ? 'one' and coalesce(jsonb_typeof(form -> 'front'), '') <> 'array') then
        raise exception 'copies with the newer setup are saved; the old rule would refuse them, so nothing changed';
    end if;
    alter table public.report_issue drop constraint if exists report_issue_form_check;
    alter table public.report_issue add constraint report_issue_form_check check (
        form is null
        or (jsonb_typeof(form) = 'object' and coalesce(jsonb_typeof(form -> 'front'), '') = 'array')
    );
end $$;

commit;
