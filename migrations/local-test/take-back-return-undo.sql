-- Undo of 2026121701_take_back_return.sql, after take-back-student-reads-undo.sql. Safe without the file and safe twice.
-- The fast stop, with nothing else changed (no new Take Back; a Return still reaches every row taken back):
--   revoke execute on function public.take_back_return(uuid, uuid[], uuid, bigint) from authenticated, service_role;
-- The full removal, below. Every row taken back and not returned since goes back to Returned, from its history: the
-- student sees the grade again. One whose grade was changed or cleared since is a draft over the copy they had. A
-- cancelled revision stays cancelled. The history is dropped.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _md5 text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public._grade_return_one(uuid,uuid,timestamptz)', '99e3165d005b5b2020ec40dcf307c689', 'public._grade_return_one(uuid,uuid,timestamptz,timestamptz)', '431905756138981487ed741b49890d27'),
            ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '89899f9dbc1569f7f1cc4216e252eb32', 'public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '61c21e3518f7a3be51cc6cbf2a4c9dd1'),
            ('public._grade_return_release()', '81222b025ca3625612b1bcd3ff9e2431', 'public._grade_return_release()', '59cba835055f14ece275ebe4b87345bc'),
            ('public.return_grades(uuid,uuid[],uuid)', '7f38e838fd64a648e230ab232c5cce28', 'public.return_grades(uuid,uuid[],uuid,bigint)', '6fee20fdb710a8d8b1c53d558bc6545f'),
            ('public.return_work(uuid,uuid[],uuid)', '13f1d5ec77567d5909c49c493ad77b64', 'public.return_work(uuid,uuid[],uuid,bigint)', '0f874c5f66faec41135b9f7d76f0bfc9'),
            ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '796642fa70d36b2ab3fbbae09c05adb2', 'public.return_for_revision(uuid,uuid,jsonb,uuid,bigint)', '4798e93d381526091adfb68456f54102'),
            ('public.list_course_grade_returns(uuid)', '0779f1e345fb278fd8702592163784c1', 'public.list_course_grade_returns(uuid)', '83010b945bff592d14c4e6804c58eb5e'),
            ('public.course_draft_count(uuid)', '65c23f8cbce58587ebd640c7f40e1e89', 'public.course_draft_count(uuid)', '0b3297d61eac0f02f18c3990f6593222'),
            ('public.fv_retention_cleanup()', '3c196d813950a92e1838e4de40f87887', 'public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the files left it nor as it was before them. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

do $rows$
begin
    if to_regclass('public.grade_return_take_back') is null then return; end if;
    -- Marks made since are not given by an undo.
    alter table public.grade_return disable trigger markup_given_on_return;
    execute $q$
        update grade_return g
           set returned_at = h.returned_at, previous_copy = h.previous_copy, updated_at = h.updated_at, taken_back_at = null,
               is_draft = g.working_copy is distinct from h.copy,
               returned_copy = case when g.working_copy is distinct from h.copy then h.copy end
          from (select distinct on (enrollment_id, assessment_id) * from grade_return_take_back
                 order by enrollment_id, assessment_id, created_at desc) h
         where h.enrollment_id = g.enrollment_id and h.assessment_id = g.assessment_id and g.taken_back_at is not null
           and h.copy is not null
    $q$;
    alter table public.grade_return enable trigger markup_given_on_return;
end
$rows$;
drop trigger if exists grade_return_take_back_gone on public.enrollment;
drop function if exists fv_private.grade_return_take_back_gone();
drop function if exists public.take_back_return(uuid, uuid[], uuid, bigint);
-- OLD-FUNCTIONS-BEGIN
drop function if exists public._grade_return_one(uuid,uuid,timestamptz,timestamptz);
CREATE OR REPLACE FUNCTION public._grade_return_one(p_enrollment_id uuid, p_assessment_id uuid, p_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _g   grade_return%rowtype;
    _now jsonb;
begin
    select * into _g from grade_return
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and is_draft
       for update;
    if not found then
        return false;
    end if;
    _now := _grade_copy(p_enrollment_id, p_assessment_id);
    if _now is null then
        -- The teacher cleared a returned grade: returned, there is no grade.
        update grade_return
           set is_draft = false, returned_at = null, returned_copy = null, previous_copy = null, updated_at = null,
               working_copy = null
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    else
        update grade_return
           set is_draft = false, returned_at = p_at, returned_copy = null, working_copy = _now,
               previous_copy = case when _g.returned_copy is not null then _g.returned_copy else previous_copy end,
               updated_at = case when _g.returned_copy is not null then p_at else updated_at end
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    end if;
    return true;
end;
$function$;
revoke all on function public._grade_return_one(uuid,uuid,timestamptz) from public, anon, authenticated, service_role;
grant execute on function public._grade_return_one(uuid,uuid,timestamptz) to service_role;

CREATE OR REPLACE FUNCTION public._grade_return_apply(p_enrollment_id uuid, p_assessment_id uuid, p_before jsonb, _now jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _g       grade_return%rowtype;
    _has     boolean;
    _changed boolean := _now is distinct from p_before;
    _at      timestamptz := clock_timestamp();
begin
    select * into _g from grade_return
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;
    _has := found;

    if _grade_return_holds(p_enrollment_id) then
        -- When I Return Them: a change waits as a draft.
        if not _has then
            if _changed and _now is not null then
                insert into grade_return (enrollment_id, assessment_id, is_draft)
                values (p_enrollment_id, p_assessment_id, true)
                on conflict (enrollment_id, assessment_id) do nothing;
            end if;
        elsif not _g.is_draft then
            if not _changed then
                null;  -- a save that changed nothing
            elsif _g.returned_at is not null and p_before is not null then
                update grade_return set is_draft = true, returned_copy = p_before
                 where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
            else
                update grade_return
                   set is_draft = _now is not null, returned_at = null, previous_copy = null, updated_at = null
                 where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
            end if;
        elsif _g.returned_copy is not null then
            -- A draft on a returned grade: put back, it is Returned again.
            if _now is not distinct from _g.returned_copy then
                update grade_return set is_draft = false, returned_copy = null
                 where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
            end if;
        elsif _now is null then
            -- A draft never returned, with nothing left in it.
            update grade_return set is_draft = false
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
        end if;
        return;
    end if;

    -- Any other class: a save that changes the grade is returned at once.
    if not _changed then
        return;
    end if;
    if not _has then
        if _now is not null then
            insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at)
            values (p_enrollment_id, p_assessment_id, false, _at)
            on conflict (enrollment_id, assessment_id) do nothing;
        end if;
    elsif _now is null then
        update grade_return
           set is_draft = false, returned_at = null, returned_copy = null, previous_copy = null, updated_at = null
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.is_draft then
        -- A draft left from When I Return Them: this save returns it.
        update grade_return
           set is_draft = false, returned_at = _at, returned_copy = null,
               previous_copy = case when _g.returned_copy is not null and _g.returned_copy <> _now
                                    then _g.returned_copy else previous_copy end,
               updated_at = case when _g.returned_copy is not null and _g.returned_copy <> _now
                                 then _at else updated_at end
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.returned_at is null then
        update grade_return set returned_at = _at
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.seen_at is not null and _g.seen_at >= _g.returned_at and p_before is not null then
        update grade_return set returned_at = _at, previous_copy = p_before, updated_at = _at
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.previous_copy is not null and _g.previous_copy = _now then
        update grade_return set returned_at = _at, previous_copy = null, updated_at = null
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    else
        update grade_return
           set returned_at = _at, updated_at = case when previous_copy is not null then _at else updated_at end
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public._grade_return_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if current_setting('fv.restoring', true) = 'on' then return null; end if;
    perform _grade_return_lock(new.id);
    perform _grade_return_one(g.enrollment_id, g.assessment_id, clock_timestamp())
       from grade_return g
       join enrollment e on e.id = g.enrollment_id
      where e.course_id = new.id and g.is_draft;
    return null;
end;
$function$;

drop function if exists public.return_grades(uuid,uuid[],uuid,bigint);
CREATE OR REPLACE FUNCTION public.return_grades(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _course uuid;
    _e      uuid;
    _at     timestamptz := clock_timestamp();
    _done   uuid[] := '{}';
    _result jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'return_grades');
    if _cached is not null then return _cached; end if;

    select a.course_id into _course from assessment a where a.id = p_assessment_id;
    -- Wait for any save to this class that is under way, then read.
    perform _grade_return_lock_first(_course);
    for _e in
        select g.enrollment_id from grade_return g
          join enrollment e on e.id = g.enrollment_id
         where g.assessment_id = p_assessment_id
           and g.enrollment_id = any (coalesce(p_enrollment_ids, '{}'))
           and e.course_id = _course
           and g.is_draft
           -- a DIBELS benchmark is not a grade that is returned (2026110905)
           and not exists (select 1 from assessment a where a.id = g.assessment_id and a.score_mode = 'dibels')
         order by g.enrollment_id
    loop
        if _grade_return_one(_e, p_assessment_id, _at) then
            _done := _done || _e;
        end if;
    end loop;

    -- Other devices reload the class, as after any score write.
    if cardinality(_done) > 0 then
        perform _touch_course_sync_cursor(_course, 'gradebook');
    end if;

    _result := jsonb_build_object('returned', cardinality(_done), 'enrollment_ids', to_jsonb(_done), 'returned_at', _at);
    perform fv_idem_store(p_idempotency_key, 'return_grades', _result);
    return _result;
end;
$function$;
revoke all on function public.return_grades(uuid,uuid[],uuid) from public, anon, authenticated, service_role;
grant execute on function public.return_grades(uuid,uuid[],uuid) to authenticated, service_role;

drop function if exists public.return_work(uuid,uuid[],uuid,bigint);
CREATE OR REPLACE FUNCTION public.return_work(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _course uuid;
    _r       jsonb;
    _e       uuid;
    _pages   int := 0;
    _who     uuid[] := '{}';
    _waiting uuid[];
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    select a.course_id into _course from assessment a where a.id = p_assessment_id;
    perform _grade_return_lock_first(_course);
    -- Asked under the lock: the same request twice at once waits above.
    _cached := fv_idem_check(p_idempotency_key, 'return_work');
    if _cached is not null then return _cached; end if;
    -- return_grades, unchanged. It asks who is signed in and whether they
    -- own the assessment again, and takes the lock this call holds. No key:
    -- this call remembers the whole answer under its own.
    -- A revision returned since by another path is closed first, so this
    -- Return cannot read it as anything else.
    perform _revision_settle(e.id, p_assessment_id, false)
       from enrollment e where e.id = any (coalesce(p_enrollment_ids, '{}')) and e.course_id = _course;
    -- The listed students' pages with marks waiting (as _markup_give reads
    -- them), counted at the end once given.
    select coalesce(array_agg(m.file_id), '{}') into _waiting
      from markup m join enrollment e on e.id = m.enrollment_id
     where m.assessment_id = p_assessment_id and e.id = any (coalesce(p_enrollment_ids, '{}')) and e.course_id = _course
       and m.given_rev is distinct from m.working_rev
       and not (m.given is null and jsonb_array_length(coalesce(m.working->'marks', '[]'::jsonb)) = 0);
    _r := return_grades(p_assessment_id, p_enrollment_ids, null);
    -- Then Return ends each listed student's request whose revision is in,
    -- graded or left at the same grade.
    perform _revision_settle(e.id, p_assessment_id, true)
       from enrollment e where e.id = any (coalesce(p_enrollment_ids, '{}')) and e.course_id = _course;
    for _e in
        select e.id from enrollment e
         where e.id = any (coalesce(p_enrollment_ids, '{}')) and e.course_id = _course
           and not exists (select 1 from grade_return g
                            where g.enrollment_id = e.id and g.assessment_id = p_assessment_id and g.is_draft)
         order by e.id
    loop
        perform _markup_give(_e, p_assessment_id);
    end loop;
    select count(*)::int, coalesce(array_agg(distinct m.enrollment_id order by m.enrollment_id), '{}')
      into _pages, _who
      from markup m
     where m.file_id = any (_waiting) and m.given_rev = m.working_rev;
    _cached := _r || jsonb_build_object('marks_given', _pages, 'marks_enrollment_ids', to_jsonb(_who));
    perform fv_idem_store(p_idempotency_key, 'return_work', _cached);
    return _cached;
end;
$function$;
revoke all on function public.return_work(uuid,uuid[],uuid) from public, anon, authenticated, service_role;
grant execute on function public.return_work(uuid,uuid[],uuid) to authenticated, service_role;

drop function if exists public.return_for_revision(uuid,uuid,jsonb,uuid,bigint);
CREATE OR REPLACE FUNCTION public.return_for_revision(p_assessment_id uuid, p_enrollment_id uuid, p_request jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached  jsonb;
    _course  uuid;
    _a       assessment%rowtype;
    _k       text;
    _fix     text;
    _by      date;
    _crit    uuid[] := '{}';
    _keep    boolean := true;
    _open    revision_request%rowtype;
    _sub     submission%rowtype;
    _g       grade_return%rowtype;
    _ret     jsonb;
    _id      uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    select * into _a from assessment where id = p_assessment_id;
    _course := _a.course_id;
    if not fv_owns_enrollment(p_enrollment_id)
       or not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.course_id = _course and e.withdrawn_at is null) then
        raise exception 'student not found' using errcode = 'P0002';
    end if;
    -- The request's shape, before anything is written.
    if p_request is null or jsonb_typeof(p_request) <> 'object' then
        raise exception 'the request must be an object' using errcode = '22023';
    end if;
    for _k in select jsonb_object_keys(p_request) loop
        if _k not in ('what_to_fix', 'revise_by', 'criterion_ids', 'keep_grade') then
            raise exception 'unknown field %', _k using errcode = '22023';
        end if;
    end loop;
    if jsonb_typeof(p_request->'what_to_fix') is distinct from 'string'
       or char_length(btrim(p_request->>'what_to_fix')) > 2000 then
        raise exception 'what_to_fix must be text of at most 2000 characters' using errcode = '22023';
    end if;
    _fix := btrim(p_request->>'what_to_fix');
    if p_request ? 'revise_by' and jsonb_typeof(p_request->'revise_by') <> 'null' then
        if jsonb_typeof(p_request->'revise_by') <> 'string' or _fv_date(p_request->>'revise_by') is null then
            raise exception 'revise_by must be a date, YYYY-MM-DD' using errcode = '22023';
        end if;
        _by := _fv_date(p_request->>'revise_by');
    end if;
    if p_request ? 'keep_grade' then
        if jsonb_typeof(p_request->'keep_grade') <> 'boolean' then
            raise exception 'keep_grade must be true or false' using errcode = '22023';
        end if;
        _keep := (p_request->>'keep_grade')::boolean;
    end if;
    if p_request ? 'criterion_ids' then
        if jsonb_typeof(p_request->'criterion_ids') <> 'array'
           or exists (select 1 from jsonb_array_elements(p_request->'criterion_ids') x
                       where jsonb_typeof(x) <> 'string'
                          or x #>> '{}' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') then
            raise exception 'criterion_ids must be a list of ids' using errcode = '22023';
        end if;
        select coalesce(array_agg(distinct (x #>> '{}')::uuid), '{}') into _crit from jsonb_array_elements(p_request->'criterion_ids') x;
        if exists (select 1 from unnest(_crit) c
                    where not exists (select 1 from criterion cr where cr.id = c and cr.rubric_id = _a.rubric_id)) then
            raise exception 'a criterion is not on this assessment''s rubric' using errcode = '22023';
        end if;
    end if;

    perform _grade_return_lock_first(_course);
    -- Asked under the lock.
    _cached := fv_idem_check(p_idempotency_key, 'return_for_revision');
    if _cached is not null then return _cached; end if;
    if not exists (select 1 from assessment a where a.id = p_assessment_id)
       or not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        -- deleted or withdrawn while this call waited for the class
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    if _a.score_mode = 'dibels' then
        return jsonb_build_object('result', 'not_for_dibels');
    end if;
    -- A request whose revision's grade has since been returned is done.
    perform _revision_settle(p_enrollment_id, p_assessment_id, false);
    select * into _open from revision_request
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'open';
    if found then
        return jsonb_build_object('result', 'already_open', 'request', _revision_json(_open.id));
    end if;
    if not _keep then
        return jsonb_build_object('result', 'hide_not_available');
    end if;

    -- The work is returned first, as Return would return it.
    _ret := return_work(p_assessment_id, array[p_enrollment_id], null);
    _sub := _piece_latest(p_assessment_id, p_enrollment_id);
    select * into _g from grade_return where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    insert into revision_request (course_id, assessment_id, enrollment_id, what_to_fix, revise_by, criterion_ids, keep_grade,
                                  first_submission_id, first_version, first_grade, first_returned_at, created_by)
    values (_course, p_assessment_id, p_enrollment_id, _fix, _by, _crit, _keep,
            _sub.id, coalesce(_sub.version, 1),
            -- What the student has now: just returned, so not a draft.
            case when _g.returned_at is not null and not _g.is_draft then _grade_copy(p_enrollment_id, p_assessment_id) end,
            case when _g.returned_at is not null and not _g.is_draft then _g.returned_at end,
            (select auth.uid()))
    returning id into _id;
    _cached := jsonb_build_object('result', 'made', 'request', _revision_json(_id), 'returned', _ret, 'hidden', false);
    perform fv_idem_store(p_idempotency_key, 'return_for_revision', _cached);
    return _cached;
end;
$function$;
revoke all on function public.return_for_revision(uuid,uuid,jsonb,uuid) from public, anon, authenticated, service_role;
grant execute on function public.return_for_revision(uuid,uuid,jsonb,uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_course_grade_returns(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select coalesce(jsonb_object_agg(x.assessment_id::text, x.students), '{}'::jsonb)
      from (select g.assessment_id,
                   jsonb_object_agg(g.enrollment_id::text, jsonb_strip_nulls(jsonb_build_object(
                       'is_draft', g.is_draft, 'returned_at', g.returned_at, 'updated_at', g.updated_at,
                       'returned_copy', g.returned_copy, 'previous_copy', g.previous_copy,
                       -- E3: the Note for the Report the returned grade went out with, while a
                       -- regrade of it is open (sent only then; held_note null is an empty note)
                       'held_note_at', case when g.is_draft and g.returned_at is not null and g.held_note_at = g.returned_at
                                            then g.held_note_at end,
                       'held_note', case when g.is_draft and g.returned_at is not null and g.held_note_at = g.returned_at
                                         then g.held_note end))) as students
              from grade_return g
              join enrollment e on e.id = g.enrollment_id
              join assessment a on a.id = g.assessment_id
             where e.course_id = p_course_id
               -- a row with nothing to say (a grade cleared, a save in flight) is left out.
               -- seen_at is the student's own and is not sent to the teacher, and a DIBELS
               -- benchmark is not a grade that is returned (2026110905).
               and (g.is_draft or g.returned_at is not null)
               and a.score_mode <> 'dibels'
             group by g.assessment_id) x;
$function$;

CREATE OR REPLACE FUNCTION public.course_draft_count(p_course_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select count(*)::int
      from grade_return g
      join enrollment e on e.id = g.enrollment_id
      join assessment a on a.id = g.assessment_id
     where e.course_id = p_course_id and g.is_draft
       -- a DIBELS benchmark is not a grade that is returned (2026110905)
       and a.score_mode <> 'dibels';
$function$;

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

    return jsonb_build_object(
        'teachers_purged',     _teachers_purged,
        'courses_purged',      _courses_purged,
        'students_purged',     _students_purged,
        'score_audit_purged',  _score_audit_purged,
        'term_rating_audit_purged', _tr_audit_purged,
        'mark_audit_purged',   _mark_audit_purged,
        'ran_at', now()
    );
end; $function$;

-- OLD-FUNCTIONS-END
drop table if exists public.grade_return_take_back;
alter table public.grade_return drop column if exists taken_back_at;
alter table public.grade_return drop column if exists return_changed_at;
notify pgrst, 'reload schema';
commit;
