-- 2026122401_rubric_recently_deleted.sql: a deleted rubric waits 30 days, with its scores, and comes back with an
-- assessment that needs it (2026-12-24). Applied to gradebook-prod on 2026-12-24 as 20261224182104
-- rubric_recently_deleted, on Colin's word ("Yes apply the sql").
-- It deletes data (the nightly purge and Delete Forever) and a restore moves grades back, so it needs Colin's review
-- (CLAUDE.md rule 2).
--
-- == What broke, and why this file ==
-- Delete an assessment, delete its rubric, restore the assessment: it comes back with no rubric, and every level,
-- comment and tick given on that rubric is gone for good, so its students have no level. delete_rubric deletes the
-- rubric at once, and the scores of an assessment waiting in Recently Deleted go with it. Colin, 2026-12-23: "A
-- deleted rubric waits 30 days in Recently Deleted, with its scores."
--
-- == What it changes ==
-- 1. rubric.deleted_at and rubric.deleted_changed_at, as an assessment has them (2026121711), both null.
-- 2. A table, rubric_deleted_mark: for each assessment in the class a rubric was deleted from, the levels, comments
--    and ticks it took away, and whether the assessment was on it. Only this file's functions can read or write it.
-- 3. delete_rubric hides the rubric. For the assessments in the class it does what it did before: they lose the
--    rubric and the marks given on it, which are now kept in rubric_deleted_mark. An assessment already in Recently
--    Deleted is left whole: that is the fix. The one-argument function is dropped; the app already open calls it with
--    p_id alone, which finds the new one.
-- 4. A hidden rubric is seen by nobody. The row rule on rubric shows only the others, and the rules on its criteria,
--    checkboxes and competencies read it. get_class_bundle, which does not go through those rules, leaves it out
--    too, and says how many there are ("recently_deleted_rubrics", a new key).
-- 5. A hidden rubric takes nothing new: an assessment can't be put on it, and no mark is saved on it, except on an
--    assessment that is in Recently Deleted too.
-- 6. restore_rubric brings it back, and its marks. An assessment goes back on it unless it was given another rubric,
--    another scoring or new levels since. restore_assessment does the same for the rubric its assessment is on.
-- 7. delete_rubric_forever deletes a hidden one now, only if its deleted_at is the one the list showed, and never
--    while an assessment in Recently Deleted is on it. list_deleted_rubrics is the list.
-- 8. fv_retention_cleanup deletes rubrics hidden over 30 days that no assessment is on, after the assessments, in a
--    block of its own. So Delete Forever on the assessment lets the rubric go at its own 30 days.
-- The four teacher functions run as their owner, because the row rule hides what they work on. Each asks
-- fv_owns_course first, and a repeat with the same key answers the same (fv_idem_check).
--
-- == What it does to existing rows ==
-- Nothing when applied. From then on a delete hides instead of deleting, and the purge and Delete Forever delete.
-- A rubric deleted before this file is applied can't be brought back.
--
-- == What applying it accepts ==
-- The app teachers have open now keeps working: its delete of a rubric succeeds and the class looks the same after.
-- A rubric deleted there waits 30 days too. When a rubric comes back, every assessment it was taken from gets its
-- marks back, not only the one restored, so those grades go back as they were.
--
-- == The checks it makes first ==
-- PostgreSQL 17; every function it relies on and replaces, and the row rule on rubric, are live's or this file's; the
-- running role owns them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone (times compared as timestamptz), version (17 only), search path. ASCII only.
--
-- == Locks ==
-- Two new columns with no default, one trigger and one policy: a short exclusive lock on rubric and assessment.
--
-- == How to apply ==
-- As its own migration named rubric_recently_deleted, BEFORE the app that shows it is released.
-- Fast stop: local-test/rubric-recently-deleted-stop.sql (the old delete_rubric back; rubrics already hidden can still
-- be restored). Full undo: local-test/rubric-recently-deleted-undo.sql, which refuses while any rubric is hidden.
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
    -- Relied on, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
            ('fv_private.delete_lock_first(text,uuid)', '319a83830de75c85b97e525d1d5f8aba'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.fv_owns_score_cell(uuid,uuid)', 'af9e8c17c46771a9d5b8e1fd52c9e8d2'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_on_change()', '250d2d680daa2bd3b54cd041285f1696')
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
            ('public.delete_rubric(uuid)', '8800838f8148a080b9042c1e646c1ca7', 'public.delete_rubric(uuid,uuid,bigint)', '444010c99e04e29816eaaa5c584e2c38'),
            ('public.restore_assessment(uuid,uuid,bigint)', 'b45c391e556cd59b16f62dfb5253a6e5', 'public.restore_assessment(uuid,uuid,bigint)', '75885a4c6fd760bed033915ecca002c2'),
            ('public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331', 'public.fv_retention_cleanup()', '8bcac2d8f122d39b35c8a2d5179248d0'),
            ('public.get_class_bundle(uuid,bigint)', '00096dab93525bcd824f326900355f92', 'public.get_class_bundle(uuid,bigint)', '8dcb7673d12789bf46c2b3ed1e518c50'),
            ('public.fv_owns_rubric_score_cell(uuid,uuid,uuid)', '524e48c2997c6bf4867e3cd7ffa838d2', 'public.fv_owns_rubric_score_cell(uuid,uuid,uuid)', '62c1a5e12cde576f253e4c85a5e2f2c4'),
            ('public.fv_owns_rubric_check_cell(uuid,uuid,uuid)', '27dab5dccc0bb18046989d24d49f6c75', 'public.fv_owns_rubric_check_cell(uuid,uuid,uuid)', 'b5b38a4f5e984ec1840cef29573ffa10')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
    if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'rubric') <> 1
       or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rubric'
                       and policyname = 'rubric_via_course' and permissive = 'PERMISSIVE' and cmd = 'ALL' and qual = with_check
                       and replace(qual, 'public.', '') in ('fv_owns_course(course_id)',
                                                            '((deleted_at IS NULL) AND fv_owns_course(course_id))')) then
        raise exception 'the row rule on rubric is not the one this migration was written against. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The columns, and what a delete took ==
alter table public.rubric add column if not exists deleted_at timestamptz;
alter table public.rubric add column if not exists deleted_changed_at timestamptz;
create index if not exists rubric_deleted_idx on public.rubric using btree (deleted_at) where deleted_at is not null;

create table if not exists public.rubric_deleted_mark (
    rubric_id      uuid    not null references public.rubric(id) on delete cascade,
    assessment_id  uuid    not null references public.assessment(id) on delete cascade,
    was_on         boolean not null,   -- the assessment was scored on this rubric when it was deleted
    levels         jsonb   not null,   -- the rubric_score rows, whole
    ticks          jsonb   not null,   -- the rubric_check_score rows, whole
    primary key (rubric_id, assessment_id)
);
create index if not exists rubric_deleted_mark_assessment_idx on public.rubric_deleted_mark using btree (assessment_id);
alter table public.rubric_deleted_mark enable row level security;
revoke all on table public.rubric_deleted_mark from public, anon, authenticated, service_role;

-- == 3. A hidden rubric is seen by nobody, and takes nothing new ==
alter policy rubric_via_course on public.rubric
    using (deleted_at is null and public.fv_owns_course(course_id))
    with check (deleted_at is null and public.fv_owns_course(course_id));

CREATE OR REPLACE FUNCTION public.fv_owns_rubric_score_cell(eid uuid, aid uuid, crid uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    return exists (select 1 from enrollment e
                         join course c on c.id = e.course_id
                         join assessment a on a.course_id = e.course_id
                         join rubric r on r.course_id = e.course_id
                         join criterion cr on cr.rubric_id = r.id
                       where e.id = eid and a.id = aid and cr.id = crid
                         and c.teacher_id = (select auth.uid())
                         and c.deleted_at is null
                         -- 2026122401: not a deleted rubric, unless the piece waits in Recently Deleted with it
                         and (r.deleted_at is null or a.deleted_at is not null));
end;
$function$;

CREATE OR REPLACE FUNCTION public.fv_owns_rubric_check_cell(eid uuid, aid uuid, ckid uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    return exists (select 1 from enrollment e
                         join course c on c.id = e.course_id
                         join assessment a on a.course_id = e.course_id
                         join rubric r on r.course_id = e.course_id
                         join criterion cr on cr.rubric_id = r.id
                         join criterion_check ck on ck.criterion_id = cr.id
                       where e.id = eid and a.id = aid and ck.id = ckid
                         and c.teacher_id = (select auth.uid())
                         and c.deleted_at is null
                         -- 2026122401: not a deleted rubric, unless the piece waits in Recently Deleted with it
                         and (r.deleted_at is null or a.deleted_at is not null));
end;
$function$;

-- An assessment put on a hidden rubric is refused in the words the foreign key used when the rubric was gone.
CREATE OR REPLACE FUNCTION public._rubric_not_deleted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _gone timestamptz;
begin
    if new.rubric_id is null or (tg_op = 'UPDATE' and new.rubric_id is not distinct from old.rubric_id) then return new; end if;
    -- key share: waits for a delete of the rubric under way, and for nothing else.
    select r.deleted_at into _gone from rubric r where r.id = new.rubric_id for key share;
    if _gone is not null then
        raise exception 'insert or update on table "assessment" violates foreign key constraint "assessment_rubric_id_fkey"'
            using errcode = '23503', table = 'assessment', constraint = 'assessment_rubric_id_fkey';
    end if;
    return new;
end;
$function$;
revoke all on function public._rubric_not_deleted() from public, anon, authenticated, service_role;
drop trigger if exists rubric_not_deleted on public.assessment;
create trigger rubric_not_deleted before insert or update of rubric_id on public.assessment
    for each row execute function public._rubric_not_deleted();

-- == 4. Delete hides ==
-- The one order every function here takes its locks in: this rubric's own, the assessments the rubric is or was on, in id order, then the
-- rubric, then the class, as saving an assessment on it does. Only for the signed-in teacher's own class, which it
-- answers with; null for any other.
CREATE OR REPLACE FUNCTION fv_private.rubric_lock_first(p_id uuid, p_assessment_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _course uuid;
begin
    select r.course_id into _course from rubric r where r.id = p_id and fv_owns_course(r.course_id);
    if _course is null then return null; end if;
    -- One delete or restore of a rubric at a time, so the assessments found next are the ones it changes.
    perform pg_advisory_xact_lock(hashtextextended('rubric ' || p_id::text, 0));
    perform 1 from assessment a
     where a.course_id = _course
       and (a.id = p_assessment_id or a.rubric_id = p_id
            or exists (select 1 from rubric_deleted_mark m where m.rubric_id = p_id and m.assessment_id = a.id)
            or exists (select 1 from rubric_score s join criterion c on c.id = s.criterion_id
                        where s.assessment_id = a.id and c.rubric_id = p_id))
     order by a.id for update of a;
    perform 1 from rubric r where r.id = p_id for update;
    perform _grade_return_lock_first(_course);
    return _course;
end;
$function$;
revoke all on function fv_private.rubric_lock_first(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function fv_private.rubric_lock_first(uuid, uuid) to authenticated;

drop function if exists public.delete_rubric(uuid);
CREATE OR REPLACE FUNCTION public.delete_rubric(p_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _at     timestamptz := fv_private.change_time(p_made_ms_ago);
    _course uuid;
    _r      rubric%rowtype;
    _cached jsonb;
    _answer jsonb := jsonb_build_object('deleted', true);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _course := fv_private.rubric_lock_first(p_id);
    select * into _r from rubric where id = p_id and course_id = _course;
    if not found then raise exception 'rubric not found' using errcode = 'P0002'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'delete_rubric');
    if _cached is not null then return _cached; end if;

    if _at < _r.deleted_changed_at then
        _answer := jsonb_build_object('deleted', false);   -- a restore made after this delete has landed
    elsif _r.deleted_at is not null then
        update rubric set deleted_changed_at = _at where id = p_id;   -- a repeat keeps the first day
    else
        -- What each assessment in the class loses. One in Recently Deleted (deleted_at set) keeps its own.
        insert into rubric_deleted_mark (rubric_id, assessment_id, was_on, levels, ticks)
        select p_id, a.id, a.rubric_id is not distinct from p_id, l.rows, t.rows
          from assessment a
         cross join lateral (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) as rows
                               from rubric_score s join criterion c on c.id = s.criterion_id
                              where s.assessment_id = a.id and c.rubric_id = p_id) l
         cross join lateral (select coalesce(jsonb_agg(to_jsonb(k)), '[]'::jsonb) as rows
                               from rubric_check_score k join criterion_check x on x.id = k.check_id
                               join criterion c on c.id = x.criterion_id
                              where k.assessment_id = a.id and c.rubric_id = p_id) t
         where a.course_id = _course and a.deleted_at is null
           and (a.rubric_id = p_id or l.rows <> '[]'::jsonb or t.rows <> '[]'::jsonb);
        delete from rubric_score s using criterion c, assessment a
         where c.id = s.criterion_id and c.rubric_id = p_id and a.id = s.assessment_id and a.deleted_at is null;
        delete from rubric_check_score k using criterion_check x, criterion c, assessment a
         where x.id = k.check_id and c.id = x.criterion_id and c.rubric_id = p_id
           and a.id = k.assessment_id and a.deleted_at is null;
        update assessment set rubric_id = null where rubric_id = p_id and deleted_at is null;
        update rubric set deleted_at = now(), deleted_changed_at = _at where id = p_id;
    end if;
    perform fv_idem_store(p_idempotency_key, 'delete_rubric', _answer);
    return _answer;
end;
$function$;
revoke all on function public.delete_rubric(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.delete_rubric(uuid, uuid, bigint) to authenticated, service_role;

-- == 5. It comes back ==
-- Only for the signed-in teacher's own class, under rubric_lock_first. Nothing when the rubric is not hidden.
CREATE OR REPLACE FUNCTION fv_private.rubric_comes_back(p_id uuid, p_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _since timestamptz;
begin
    select r.deleted_at into _since from rubric r where r.id = p_id and fv_owns_course(r.course_id);
    if _since is null then return; end if;
    update rubric set deleted_at = null, deleted_changed_at = p_at where id = p_id;
    -- Back on the assessments it was taken from, but not one given another rubric, another scoring or a level since.
    update assessment a set rubric_id = p_id
      from rubric_deleted_mark m
     where m.rubric_id = p_id and m.assessment_id = a.id and m.was_on
       and a.rubric_id is null and a.score_mode = 'proficiency'
       and not exists (select 1 from tag_score t where t.assessment_id = a.id and t.value is not null and t.updated_at > _since)
       and not exists (select 1 from score s where s.assessment_id = a.id and s.value is not null and s.updated_at > _since);
    -- Every level, comment and tick, for the students and criteria that are still there.
    insert into rubric_score
    select s.* from rubric_deleted_mark m
     cross join lateral jsonb_populate_recordset(null::rubric_score, m.levels) s
     where m.rubric_id = p_id
       and exists (select 1 from enrollment e where e.id = s.enrollment_id)
       and exists (select 1 from criterion c where c.id = s.criterion_id)
    on conflict do nothing;
    insert into rubric_check_score
    select k.* from rubric_deleted_mark m
     cross join lateral jsonb_populate_recordset(null::rubric_check_score, m.ticks) k
     where m.rubric_id = p_id
       and exists (select 1 from enrollment e where e.id = k.enrollment_id)
       and exists (select 1 from criterion_check x where x.id = k.check_id)
    on conflict do nothing;
    delete from rubric_deleted_mark where rubric_id = p_id;
end;
$function$;
revoke all on function fv_private.rubric_comes_back(uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function fv_private.rubric_comes_back(uuid, timestamptz) to authenticated;

CREATE OR REPLACE FUNCTION public.restore_rubric(p_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _at     timestamptz := fv_private.change_time(p_made_ms_ago);
    _course uuid;
    _r      rubric%rowtype;
    _cached jsonb;
    _answer jsonb := jsonb_build_object('restored', true);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _course := fv_private.rubric_lock_first(p_id);
    select * into _r from rubric where id = p_id and course_id = _course;
    _cached := fv_idem_check(p_idempotency_key, 'restore_rubric');
    if _cached is not null then return _cached; end if;
    if _r.id is null then
        -- Deleted for good, or never this teacher's: nothing to bring back.
        _answer := jsonb_build_object('restored', false, 'gone', true);
    elsif _at < _r.deleted_changed_at then
        _answer := jsonb_build_object('restored', false);   -- a delete made after this restore has landed
    else
        perform fv_private.rubric_comes_back(p_id, _at);
    end if;
    perform fv_idem_store(p_idempotency_key, 'restore_rubric', _answer);
    return _answer;
end;
$function$;
revoke all on function public.restore_rubric(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.restore_rubric(uuid, uuid, bigint) to authenticated, service_role;

-- == 6. Delete Forever, and the list ==
CREATE OR REPLACE FUNCTION public.delete_rubric_forever(p_id uuid, p_deleted_at timestamp with time zone, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _course uuid;
    _r      rubric%rowtype;
    _cached jsonb;
    _answer jsonb := jsonb_build_object('deleted', false);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _course := fv_private.rubric_lock_first(p_id);
    select * into _r from rubric where id = p_id and course_id = _course;
    if not found then raise exception 'rubric not found' using errcode = 'P0002'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'delete_rubric_forever');
    if _cached is not null then return _cached; end if;
    if exists (select 1 from assessment a where a.rubric_id = p_id) then
        _answer := _answer || jsonb_build_object('needed', true);   -- an assessment in Recently Deleted is on it
    elsif _r.deleted_at is not null and _r.deleted_at is not distinct from p_deleted_at then
        delete from rubric where id = p_id;
        _answer := jsonb_build_object('deleted', true);
    end if;
    perform fv_idem_store(p_idempotency_key, 'delete_rubric_forever', _answer);
    return _answer;
end;
$function$;
revoke all on function public.delete_rubric_forever(uuid, timestamptz, uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_rubric_forever(uuid, timestamptz, uuid) to authenticated, service_role;

-- 'needed': an assessment in Recently Deleted is on it, so it stays while that does.
CREATE OR REPLACE FUNCTION public.list_deleted_rubrics(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then raise exception 'course not found' using errcode = 'P0002'; end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'deleted_at', r.deleted_at,
                                            'gone_after', r.deleted_at + interval '30 days',
                                            'needed', exists (select 1 from assessment a where a.rubric_id = r.id))
                         order by r.deleted_at desc, r.id)
          from rubric r
         where r.course_id = p_course_id and r.deleted_at is not null), '[]'::jsonb);
end;
$function$;
revoke all on function public.list_deleted_rubrics(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_deleted_rubrics(uuid) to authenticated, service_role;

-- == 7. Three functions changed in place: restore_assessment, get_class_bundle and the nightly cleanup ==
-- Each line is found the number of times it should be, or the file stops. The last check has the whole text's md5.
do $patch$
declare
    _p     record;
    _def   text;
    _found int;
begin
    for _p in
        select * from (values
            ('public.restore_assessment(uuid,uuid,bigint)', 1,
             $old$    perform fv_private.delete_lock_first('assessment', p_id);
$old$,
             $new$    -- 2026122401: with its rubric, in the order fv_private.rubric_lock_first says; then as before.
    perform fv_private.rubric_lock_first((select a.rubric_id from assessment a where a.id = p_id), p_id);
    perform fv_private.delete_lock_first('assessment', p_id);
$new$),
            ('public.restore_assessment(uuid,uuid,bigint)', 1,
             $old$            update assessment set deleted_at = null, deleted_changed_at = _at where id = p_id;
        end if;
$old$,
             $new$            update assessment set deleted_at = null, deleted_changed_at = _at where id = p_id;
        end if;
        -- 2026122401: with its rubric, if that was deleted too.
        if _a.rubric_id is not null then perform fv_private.rubric_comes_back(_a.rubric_id, _at); end if;
$new$),
            ('public.get_class_bundle(uuid,bigint)', 6,
             $old$         where r.course_id = p_course_id$old$,
             $new$         where r.deleted_at is null and r.course_id = p_course_id$new$),
            ('public.get_class_bundle(uuid,bigint)', 1,
             $old$from public.rubric r where r.course_id = p_course_id)$old$,
             $new$from public.rubric r where r.deleted_at is null and r.course_id = p_course_id)$new$),
            ('public.get_class_bundle(uuid,bigint)', 1,
             $old$(select count(*) from public.assessment a where a.course_id = p_course_id and a.deleted_at is not null)
$old$,
             $new$(select count(*) from public.assessment a where a.course_id = p_course_id and a.deleted_at is not null),
        -- 2026122401: and how many rubrics
        'recently_deleted_rubrics', (select count(*) from public.rubric r where r.course_id = p_course_id and r.deleted_at is not null)
$new$),
            ('public.fv_retention_cleanup()', 1,
             $old$    _purge_error        text;
$old$,
             $new$    _purge_error        text;
    _rubrics_purged     int := 0;
    _rubric_error       text;
$new$),
            ('public.fv_retention_cleanup()', 1,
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
            ('public.fv_retention_cleanup()', 1,
             $old$        'assessments_purge_error', _purge_error,
$old$,
             $new$        'assessments_purge_error', _purge_error,
        'rubrics_purged',      _rubrics_purged,
        'rubrics_purge_error', _rubric_error,
$new$)
        ) as v(fn, times, old, new)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        continue when position(_p.new in _def) > 0;   -- a second run
        _found := (length(_def) - length(replace(_def, _p.old, ''))) / length(_p.old);
        if _found <> _p.times then
            raise exception '% has the line to change % times, not %. Nothing was changed.', _p.fn, _found, _p.times;
        end if;
        execute replace(_def, _p.old, _p.new);
    end loop;
end
$patch$;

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
            ('public.delete_rubric(uuid,uuid,bigint)', '444010c99e04e29816eaaa5c584e2c38', 'authenticated, service_role'),
            ('public.restore_rubric(uuid,uuid,bigint)', 'b4414a9f2c9617618574b4d399257327', 'authenticated, service_role'),
            ('public.delete_rubric_forever(uuid,timestamp with time zone,uuid)', 'b23941fcd30d247ce0acf3eb3dfcc0ee', 'authenticated, service_role'),
            ('public.list_deleted_rubrics(uuid)', '5070f4c1e279a3e02c740c46a3e8a1b8', 'authenticated, service_role'),
            ('fv_private.rubric_lock_first(uuid,uuid)', '6343dd4e1b41b6a0efa886c2aaa24e59', 'authenticated'),
            ('fv_private.rubric_comes_back(uuid,timestamp with time zone)', '6c03cda43966d44b790720cb16ca960a', 'authenticated'),
            ('public._rubric_not_deleted()', '6ffe1058a13e9986db2d96005b633eaf', ''),
            ('public.restore_assessment(uuid,uuid,bigint)', '75885a4c6fd760bed033915ecca002c2', 'authenticated, service_role'),
            ('public.get_class_bundle(uuid,bigint)', '8dcb7673d12789bf46c2b3ed1e518c50', 'authenticated, service_role'),
            ('public.fv_retention_cleanup()', '8bcac2d8f122d39b35c8a2d5179248d0', 'service_role'),
            ('public.fv_owns_rubric_score_cell(uuid,uuid,uuid)', '62c1a5e12cde576f253e4c85a5e2f2c4', 'authenticated, service_role'),
            ('public.fv_owns_rubric_check_cell(uuid,uuid,uuid)', 'b5b38a4f5e984ec1840cef29573ffa10', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if to_regprocedure('public.delete_rubric(uuid)') is not null then
        _bad := _bad || 'the old delete_rubric is still there'::text;
    end if;
    if exists (select 1 from pg_class c, aclexplode(c.relacl) a where c.oid = 'public.rubric_deleted_mark'::regclass and a.grantee <> c.relowner)
       or not (select relrowsecurity from pg_class where oid = 'public.rubric_deleted_mark'::regclass) then
        _bad := _bad || 'rubric_deleted_mark can be read by more than its owner'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new arguments at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
