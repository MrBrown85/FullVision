-- Undo of 2026121710_score_history_stands_alone.sql. Run the undo files newest first: recently-deleted-16-undo.sql, recently-deleted-15-undo.sql, recently-deleted-14-undo.sql, recently-deleted-13-undo.sql, recently-deleted-12-undo.sql, recently-deleted-11-undo.sql, recently-deleted-10-undo.sql.
-- Puts back the functions as they were before it and the tables as they were (the history of scores deleted since goes). Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f', 'fv_private.score_audit_row()', '0c033a3f6572c5b71b4352e777de0240')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION fv_private.score_audit_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if old.value is distinct from new.value or old.status is distinct from new.status then
        insert into score_audit (score_id, changed_by, old_value, new_value, old_status, new_status)
        values (new.id, (select auth.uid()), old.value, new.value, old.status, new.status);
    end if;
    return null;
end;
$function$;

-- OLD-FUNCTIONS-END
drop trigger if exists score_audit_gone on public.enrollment;
drop function if exists fv_private.score_audit_gone();
drop trigger if exists grade_audit on public.score;
create trigger grade_audit after insert or update on public.score for each row execute function fv_private.score_audit_row();
-- The history of a score no longer there (cleared, or its piece deleted for good) goes: the key to score is back.
delete from public.score_audit h where h.score_id is null or not exists (select 1 from public.score s where s.id = h.score_id);
alter table public.score_audit alter column score_id set not null;
do $key$
begin
    if not exists (select 1 from pg_constraint where conname = 'score_audit_score_id_fkey') then
        alter table public.score_audit add constraint score_audit_score_id_fkey foreign key (score_id) references public.score(id) on delete cascade;
    end if;
end
$key$;
drop trigger if exists same_teacher on public.score_audit;
create trigger same_teacher before insert or update of score_id, changed_by on public.score_audit
    for each row execute function fv_private.same_teacher('score_id:score', 'changed_by:teacher');
drop policy if exists score_audit_read on public.score_audit;
create policy score_audit_read on public.score_audit for select to public
    using ((exists (select 1 from public.score s where ((s.id = score_audit.score_id) and public.fv_owns_enrollment(s.enrollment_id)))));
drop index if exists public.score_audit_cell_idx;
alter table public.score_audit drop column if exists enrollment_id;
alter table public.score_audit drop column if exists assessment_id;
alter table public.score_audit drop column if exists course_id;
commit;
