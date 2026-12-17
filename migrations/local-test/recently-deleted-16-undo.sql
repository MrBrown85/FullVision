-- Undo of 2026121716_assessment_recently_deleted.sql. Run it before recently-deleted-15-undo.sql.
-- Puts back the functions as they were before it and drops the four functions it made; it refuses while any piece is in Recently Deleted. Safe without the file and safe twice.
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
            ('public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609', 'public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331'),
            ('public.delete_assessment(uuid)', '3cfeec6333de8b94e29461282bea4e49', 'public.delete_assessment(uuid,uuid,bigint)', '058c245f2d4b48a1904ef033da39c8ce')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
    if exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'deleted_at' and not attisdropped) then
        execute 'select exists (select 1 from public.assessment where deleted_at is not null)' into _h;
        if _h then
            raise exception 'An assessment is in Recently Deleted: restore or delete it for good first (or use recently-deleted-stop.sql). Nothing was changed.';
        end if;
    end if;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION public.fv_retention_cleanup()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _teachers_purged int;
    _courses_purged int;
    _students_purged int;
    _purge_students uuid[];
    _score_audit_purged int;
    _tr_audit_purged    int;
    _mark_audit_purged  int;
    _take_back_purged   int;
begin
    -- Hard-delete teachers whose soft-delete passed the 30-day grace window.
    -- Cascades: teacher -> student/enrollment/score/observation/term_rating/etc.
    delete from teacher
     where deleted_at is not null
       and deleted_at < now() - interval '30 days';
    get diagnostics _teachers_purged = row_count;

    -- Hard-delete classes whose soft-delete passed the 30-day grace window.
    -- Cascades through enrollment, assessment, observation, etc. Remember
    -- their students first so the ones left with no class go too.
    select coalesce(array_agg(distinct e.student_id), '{}')
      into _purge_students
      from enrollment e
      join course c on c.id = e.course_id
     where c.deleted_at is not null
       and c.deleted_at < now() - interval '30 days';

    delete from course
     where deleted_at is not null
       and deleted_at < now() - interval '30 days';
    get diagnostics _courses_purged = row_count;

    delete from student s
     where s.id = any(_purge_students)
       and not exists (select 1 from enrollment e where e.student_id = s.id);
    get diagnostics _students_purged = row_count;

    -- Audit retention: 2 years.
    delete from score_audit where changed_at < now() - interval '2 years';
    get diagnostics _score_audit_purged = row_count;

    delete from term_rating_audit where changed_at < now() - interval '2 years';
    get diagnostics _tr_audit_purged = row_count;

    delete from mark_audit where changed_at < now() - interval '2 years';
    get diagnostics _mark_audit_purged = row_count;

    delete from grade_return_take_back where created_at < now() - interval '2 years';
    get diagnostics _take_back_purged = row_count;

    return jsonb_build_object(
        'teachers_purged',     _teachers_purged,
        'courses_purged',      _courses_purged,
        'students_purged',     _students_purged,
        'score_audit_purged',  _score_audit_purged,
        'term_rating_audit_purged', _tr_audit_purged,
        'mark_audit_purged',   _mark_audit_purged,
        'take_back_purged',    _take_back_purged,
        'ran_at', now()
    );
end; $function$;

drop function if exists public.delete_assessment(uuid,uuid,bigint);
CREATE OR REPLACE FUNCTION public.delete_assessment(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    -- The piece, then the class, before its scores and marks go with it: the one order every writer of marks follows
    -- (2026121101).
    perform fv_private.delete_lock_first('assessment', p_id);
    delete from assessment where id = p_id;
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
end; $function$;
revoke all on function public.delete_assessment(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_assessment(uuid) to authenticated, service_role;

-- OLD-FUNCTIONS-END
drop function if exists public.restore_assessment(uuid,uuid,bigint);
drop function if exists public.delete_assessment_forever(uuid,timestamp with time zone,uuid);
drop function if exists public.list_deleted_assessments(uuid);
notify pgrst, 'reload schema';
commit;
