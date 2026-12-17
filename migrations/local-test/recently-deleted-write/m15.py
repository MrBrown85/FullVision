H15 = '''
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
'''
rc_ = F('public.fv_retention_cleanup')
rc_.sub("    _take_back_purged   int;\n", "    _take_back_purged   int;\n    _due                uuid[] := '{}';\n    _class              uuid;\n    _assessments_purged int := 0;\n    _purge_error        text;\n")
rc_.sub("    -- Audit retention: 2 years.\n", """    -- 2026121716: pieces in Recently Deleted over 30 days, in a block of their own. Every due piece first, in id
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
""")
rc_.sub("        'take_back_purged',    _take_back_purged,\n",
        "        'take_back_purged',    _take_back_purged,\n        'assessments_purged',  _assessments_purged,\n        'assessments_purge_error', _purge_error,\n")
B15 = '''-- == 2. Delete hides ==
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
''' + rc_.sql()
write('2026121716_assessment_recently_deleted.sql', H15, B15, notify=True)
