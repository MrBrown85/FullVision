-- 2026121716_assessment_recently_deleted.sql: deleting an assessment hides it for 30 days; Restore brings it back
-- (2026-12-17). Not applied. Last of seven (docs/plans/recently-deleted-plan.md, sections 4 and 8).
-- It deletes data (the nightly purge and Delete Forever) and a restore moves grades back, so it needs Colin's review
-- (CLAUDE.md rule 2).
--
-- == What broke, and why this file ==
-- delete_assessment deleted the piece and everything under it at once. Colin, 2026-12-10: a 30-day Recently
-- Deleted, with Undo and Ctrl/Cmd+Z, and a Delete Forever button that asks first (his answers 1, 2 and 6).
--
-- == What it changes ==
-- 1. delete_assessment(p_id, p_idempotency_key, p_made_ms_ago) hides the piece: deleted_at is the server's clock
--    as the call lands, so a delete made offline weeks ago still gets its 30 days. It answers {"deleted": true}, or
--    {"deleted": false} when a restore made later than this delete has already landed (the newer change wins,
--    fv_private.change_time of 2026121601). A piece already hidden keeps its deleted_at. Nothing under the piece is
--    touched. The old one-argument function is dropped here (as 2026121501 did): the app already open calls it
--    with p_id alone, which finds the new one, and ignores the answer.
-- 2. restore_assessment(p_id, p_idempotency_key, p_made_ms_ago) clears deleted_at: {"restored": true} (also for a
--    piece never hidden), {"restored": false, "gone": true} for one no longer there, {"restored": false} when a
--    delete made later has landed.
-- 3. delete_assessment_forever(p_id, p_deleted_at, p_idempotency_key) deletes a hidden piece now, with the
--    observations linked to it, only if its deleted_at is the one the list showed; else {"deleted": false}.
-- 4. list_deleted_assessments(p_course_id): each hidden piece, newest first, with when it goes for good.
-- 5. fv_retention_cleanup deletes pieces hidden over 30 days, and their linked observations, in a block of its own:
--    if it fails, the rest of the cleanup still runs and the answer says so. It locks every due piece in id order
--    (skip locked: one in use waits for tomorrow), then their classes in id order, then checks each again. A save
--    locks its piece and then its class (fv_private.mark_lock_first), so the purge never holds a class while it
--    waits for a piece. Starts from 2026121701's text (Take Back). Its answer gains assessments_purged.
-- The four teacher functions run as the teacher (row security), take the piece and then its class
-- (fv_private.delete_lock_first), and are granted to authenticated and service_role only.
--
-- == What it does to existing rows ==
-- Nothing when applied. From then on a delete hides instead of deleting, and the purge and Delete Forever delete.
--
-- == What applying it accepts ==
-- Deleting an assessment, also from the app already open in teachers' browsers, keeps it 30 days. That app still
-- deletes the observations linked to a piece itself (one delete_observation each), so those do not come back with a
-- restore made from the new app. Student work and files stay in Storage for the 30 days.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121715 is applied; every function it relies on and replaces is live's or this file's; the
-- running role owns them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone (times compared as timestamptz), version (17 only), search path. ASCII only.
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121715, as its own migration named assessment_recently_deleted, BEFORE the app's change is released.
-- Fast stop: local-test/recently-deleted-stop.sql (the old delete_assessment back; pieces already hidden stay hidden
-- and can still be restored). Full undo: local-test/recently-deleted-16-undo.sql, which refuses while any piece is
-- hidden.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them (or as the file before this one leaves them).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.duplicate_assessment(uuid,uuid)', 'c5ee954f4f052bfa3dbf7f7877629705'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
            ('fv_private.delete_lock_first(text,uuid)', '319a83830de75c85b97e525d1d5f8aba'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Each one this file replaces: live's (first run) or this file's (a second run), owned by the role running this.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609', 'public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331'),
            ('public.delete_assessment(uuid)', '3cfeec6333de8b94e29461282bea4e49', 'public.delete_assessment(uuid,uuid,bigint)', '058c245f2d4b48a1904ef033da39c8ce')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if _f.before_sig <> _f.after_sig and to_regprocedure(_f.before_sig) is not null and to_regprocedure(_f.after_sig) is not null then
            raise exception 'both % and % are there. Nothing was changed.', _f.before_sig, _f.after_sig;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. Delete hides ==
drop function if exists public.delete_assessment(uuid);
CREATE OR REPLACE FUNCTION public.delete_assessment(p_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    -- When it was made: the server's clock less the age the app measured, read before this call waits for a lock.
    _at     timestamptz := fv_private.change_time(p_made_ms_ago);
    _a      assessment%rowtype;
    _cached jsonb;
    _r      jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    -- The piece, then the class (2026121101). Locks nothing that is not this teacher's own.
    perform fv_private.delete_lock_first('assessment', p_id);
    -- Asked under the lock: the same request twice at once waits above.
    _cached := fv_idem_check(p_idempotency_key, 'delete_assessment');
    if _cached is not null then return _cached; end if;
    select * into _a from assessment where id = p_id;   -- row security: this teacher's own
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
    if _at < _a.deleted_changed_at then
        -- A restore made after this delete has landed: the newer change wins. Not an error.
        _r := jsonb_build_object('deleted', false);
    else
        -- deleted_at is when it reached the server, and a repeat keeps the first: its 30 days do not restart.
        update assessment set deleted_at = coalesce(deleted_at, now()), deleted_changed_at = _at where id = p_id;
        _r := jsonb_build_object('deleted', true);
    end if;
    perform fv_idem_store(p_idempotency_key, 'delete_assessment', _r);
    return _r;
end;
$function$;
revoke all on function public.delete_assessment(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.delete_assessment(uuid, uuid, bigint) to authenticated, service_role;

-- == 3. Restore ==
CREATE OR REPLACE FUNCTION public.restore_assessment(p_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _at     timestamptz := fv_private.change_time(p_made_ms_ago);
    _a      assessment%rowtype;
    _cached jsonb;
    _r      jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    perform fv_private.delete_lock_first('assessment', p_id);
    _cached := fv_idem_check(p_idempotency_key, 'restore_assessment');
    if _cached is not null then return _cached; end if;
    select * into _a from assessment where id = p_id;
    if not found then
        -- Deleted for good (the purge, Delete Forever) or never this teacher's: nothing to bring back.
        _r := jsonb_build_object('restored', false, 'gone', true);
    elsif _at < _a.deleted_changed_at then
        -- A delete made after this restore has landed: the newer change wins.
        _r := jsonb_build_object('restored', false);
    else
        if _a.deleted_at is not null or _a.deleted_changed_at is distinct from _at then
            update assessment set deleted_at = null, deleted_changed_at = _at where id = p_id;
        end if;
        _r := jsonb_build_object('restored', true);
    end if;
    perform fv_idem_store(p_idempotency_key, 'restore_assessment', _r);
    return _r;
end;
$function$;
revoke all on function public.restore_assessment(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.restore_assessment(uuid, uuid, bigint) to authenticated, service_role;

-- == 4. Delete Forever ==
CREATE OR REPLACE FUNCTION public.delete_assessment_forever(p_id uuid, p_deleted_at timestamp with time zone, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _a      assessment%rowtype;
    _cached jsonb;
    _r      jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    perform fv_private.delete_lock_first('assessment', p_id);
    _cached := fv_idem_check(p_idempotency_key, 'delete_assessment_forever');
    if _cached is not null then return _cached; end if;
    select * into _a from assessment where id = p_id;
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
    if _a.deleted_at is null or _a.deleted_at is distinct from p_deleted_at then
        -- Restored since the list was read, or restored and deleted again: never destroyed by an old press.
        _r := jsonb_build_object('deleted', false);
    else
        delete from observation where assessment_id = p_id;
        delete from assessment where id = p_id;
        _r := jsonb_build_object('deleted', true);
    end if;
    perform fv_idem_store(p_idempotency_key, 'delete_assessment_forever', _r);
    return _r;
end;
$function$;
revoke all on function public.delete_assessment_forever(uuid, timestamptz, uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_assessment_forever(uuid, timestamptz, uuid) to authenticated, service_role;

-- == 5. The list ==
CREATE OR REPLACE FUNCTION public.list_deleted_assessments(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then raise exception 'course not found' using errcode = 'P0002'; end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'deleted_at', a.deleted_at,
                                            'gone_after', a.deleted_at + interval '30 days')
                         order by a.deleted_at desc, a.id)
          from assessment a
         where a.course_id = p_course_id and a.deleted_at is not null), '[]'::jsonb);
end;
$function$;
revoke all on function public.list_deleted_assessments(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_deleted_assessments(uuid) to authenticated, service_role;

-- == 6. The purge ==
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
    _due                uuid[] := '{}';
    _class              uuid;
    _assessments_purged int := 0;
    _purge_error        text;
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

    -- 2026121716: pieces in Recently Deleted over 30 days, in a block of their own. Every due piece first, in id
    -- order (one in use waits for tomorrow), then their classes in id order: a save locks its piece and then its
    -- class, so this never holds a class while it waits for a piece. Then each is checked again, its linked
    -- observations go (as a delete from the app removes them) and the piece goes, with all under it.
    begin
        select coalesce(array_agg(x.id order by x.id), '{}') into _due
          from (select a.id from assessment a
                 where a.deleted_at is not null and a.deleted_at < now() - interval '30 days'
                 order by a.id
                   for update skip locked) x;
        for _class in select distinct a.course_id from assessment a where a.id = any (_due) order by 1 loop
            perform _grade_return_lock(_class);
        end loop;
        delete from observation o using assessment a
         where o.assessment_id = a.id and a.id = any (_due)
           and a.deleted_at is not null and a.deleted_at < now() - interval '30 days';
        delete from assessment a
         where a.id = any (_due) and a.deleted_at is not null and a.deleted_at < now() - interval '30 days';
        get diagnostics _assessments_purged = row_count;
    exception when others then
        _assessments_purged := 0;
        _purge_error := sqlstate || ' ' || sqlerrm;
    end;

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
        'assessments_purged',  _assessments_purged,
        'assessments_purge_error', _purge_error,
        'ran_at', now()
    );
end; $function$;

-- == The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331', '', 'service_role'),
            ('public.delete_assessment(uuid,uuid,bigint)', '058c245f2d4b48a1904ef033da39c8ce', 'public.delete_assessment(uuid)', 'authenticated, service_role'),
            ('public.restore_assessment(uuid,uuid,bigint)', 'b45c391e556cd59b16f62dfb5253a6e5', '', 'authenticated, service_role'),
            ('public.delete_assessment_forever(uuid,timestamp with time zone,uuid)', '0f991a9aab4c92ff047ab585bc5a9ba9', '', 'authenticated, service_role'),
            ('public.list_deleted_assessments(uuid)', '21c28bd5984f3b2e16ae1ca417cfb80f', '', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner
                   -- the edge function's login has its grants on live, and CREATE OR REPLACE keeps them
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new arguments at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
