-- Undo of ../2026122401_rubric_recently_deleted.sql: every function, the row rule and the tables as they were. It
-- refuses while a rubric is in Recently Deleted, since that one would be in its class again: restore it or delete it for
-- good first. Take the app that shows them back first.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
set local check_function_bodies = off;   -- a body is changed line by line below
do $guard$
declare
    _p    record;
    _def  text;
begin
    lock table public.rubric in access exclusive mode;
    if exists (select 1 from public.rubric where deleted_at is not null) then
        raise exception 'a rubric is in Recently Deleted. Nothing was changed.';
    end if;
    -- The lines 2026122401 put in come out, and each function must then be what it was, by its md5.
    for _p in
        select * from (values
            ('public.restore_assessment(uuid,uuid,bigint)',
             $old$    perform fv_private.delete_lock_first('assessment', p_id);
$old$,
             $new$    -- 2026122401: with its rubric, in the order fv_private.rubric_lock_first says; then as before.
    perform fv_private.rubric_lock_first((select a.rubric_id from assessment a where a.id = p_id), p_id);
    perform fv_private.delete_lock_first('assessment', p_id);
$new$),
            ('public.restore_assessment(uuid,uuid,bigint)',
             $old$            update assessment set deleted_at = null, deleted_changed_at = _at where id = p_id;
        end if;
$old$,
             $new$            update assessment set deleted_at = null, deleted_changed_at = _at where id = p_id;
        end if;
        -- 2026122401: with its rubric, if that was deleted too.
        if _a.rubric_id is not null then perform fv_private.rubric_comes_back(_a.rubric_id, _at); end if;
$new$),
            ('public.get_class_bundle(uuid,bigint)',
             $old$         where r.course_id = p_course_id$old$,
             $new$         where r.deleted_at is null and r.course_id = p_course_id$new$),
            ('public.get_class_bundle(uuid,bigint)',
             $old$from public.rubric r where r.course_id = p_course_id)$old$,
             $new$from public.rubric r where r.deleted_at is null and r.course_id = p_course_id)$new$),
            ('public.get_class_bundle(uuid,bigint)',
             $old$(select count(*) from public.assessment a where a.course_id = p_course_id and a.deleted_at is not null)
$old$,
             $new$(select count(*) from public.assessment a where a.course_id = p_course_id and a.deleted_at is not null),
        -- 2026122401: and how many rubrics
        'recently_deleted_rubrics', (select count(*) from public.rubric r where r.course_id = p_course_id and r.deleted_at is not null)
$new$),
            ('public.fv_retention_cleanup()',
             $old$    _purge_error        text;
$old$,
             $new$    _purge_error        text;
    _rubrics_purged     int := 0;
    _rubric_error       text;
$new$),
            ('public.fv_retention_cleanup()',
             $old$    -- Audit retention: 2 years.
$old$,
             $new$    -- 2026122401: rubrics deleted over 30 days ago that no assessment is on, after the assessments above. One that a
    -- piece in Recently Deleted needs, or that is in use, waits for another night.
    begin
        delete from rubric r
         where r.id in (select x.id from rubric x
                         where x.deleted_at is not null and x.deleted_at < now() - interval '30 days'
                           and not exists (select 1 from assessment a where a.rubric_id = x.id)
                         order by x.id
                           for update skip locked);
        get diagnostics _rubrics_purged = row_count;
    exception when others then
        _rubrics_purged := 0;
        _rubric_error := sqlstate || ' ' || sqlerrm;
    end;

    -- Audit retention: 2 years.
$new$),
            ('public.fv_retention_cleanup()',
             $old$        'assessments_purge_error', _purge_error,
$old$,
             $new$        'assessments_purge_error', _purge_error,
        'rubrics_purged',      _rubrics_purged,
        'rubrics_purge_error', _rubric_error,
$new$),
            ('public.fv_owns_rubric_score_cell(uuid,uuid,uuid)',
             $old$and c.deleted_at is null);$old$,
             $new$and c.deleted_at is null
                         -- 2026122401: not a deleted rubric, unless the piece waits in Recently Deleted with it
                         and (r.deleted_at is null or a.deleted_at is not null));$new$),
            ('public.fv_owns_rubric_check_cell(uuid,uuid,uuid)',
             $old$and c.deleted_at is null);$old$,
             $new$and c.deleted_at is null
                         -- 2026122401: not a deleted rubric, unless the piece waits in Recently Deleted with it
                         and (r.deleted_at is null or a.deleted_at is not null));$new$)
        ) as v(fn, old, new)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        execute replace(_def, _p.new, _p.old);
    end loop;
end
$guard$;
drop trigger if exists rubric_not_deleted on public.assessment;
drop function if exists public._rubric_not_deleted();
drop function if exists public.restore_rubric(uuid,uuid,bigint);
drop function if exists public.delete_rubric_forever(uuid,timestamptz,uuid);
drop function if exists public.list_deleted_rubrics(uuid);
drop function if exists fv_private.rubric_comes_back(uuid,timestamptz);
drop function if exists fv_private.rubric_lock_first(uuid,uuid);
drop function if exists public.delete_rubric(uuid,uuid,bigint);
CREATE OR REPLACE FUNCTION public.delete_rubric(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    -- assessment.rubric_id is ON DELETE SET NULL; criterion/criterion_tag/rubric_score cascade.
    delete from rubric where id = p_id;
    if not found then
        raise exception 'rubric not found' using errcode = 'P0002';
    end if;
end;
$function$;
revoke all on function public.delete_rubric(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_rubric(uuid) to authenticated, service_role;
alter policy rubric_via_course on public.rubric
    using (public.fv_owns_course(course_id)) with check (public.fv_owns_course(course_id));
drop table if exists public.rubric_deleted_mark;
alter table public.rubric drop column if exists deleted_at, drop column if exists deleted_changed_at;
do $final$
declare
    _f record;
begin
    for _f in
        select * from (values
            ('public.delete_rubric(uuid)', '8800838f8148a080b9042c1e646c1ca7'),
            ('public.restore_assessment(uuid,uuid,bigint)', 'b45c391e556cd59b16f62dfb5253a6e5'),
            ('public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331'),
            ('public.get_class_bundle(uuid,bigint)', '00096dab93525bcd824f326900355f92'),
            ('public.fv_owns_rubric_score_cell(uuid,uuid,uuid)', '524e48c2997c6bf4867e3cd7ffa838d2'),
            ('public.fv_owns_rubric_check_cell(uuid,uuid,uuid)', '27dab5dccc0bb18046989d24d49f6c75')
        ) as v(fn, was)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) is distinct from _f.was then
            raise exception '% is not as it was before 2026122401. Nothing was changed.', _f.fn;
        end if;
    end loop;
end
$final$;
notify pgrst, 'reload schema';
commit;
