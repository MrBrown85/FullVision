-- 2026121701_take_back_return.sql: a teacher takes back a returned grade (2026-12-17). Not applied.
-- The plan: docs/plans/take-back-return-plan.md; the decision: docs/decisions/2026-12-17-take-back-a-return.md.
-- It changes how a grade is returned and it removes values from a row (the returned date and copy, kept in a history
-- table), so it needs Colin's review (CLAUDE.md rule 2). Its second half is 2026121702 (what the student is sent).
--
-- == What broke, and why this file ==
-- A Return could not be undone. A grade returned by mistake (the wrong student, a wrong mark, the whole class early)
-- stayed on the student's page whatever the teacher did. Colin, 2026-12-16: "Unreturn any time".
--
-- == What it changes ==
-- 1. grade_return.return_changed_at: when the newest Return or Take Back of the row was made (the server's clock less
--    the age the app measured, fv_private.change_time of 2026121601). grade_return.taken_back_at: the row is taken
--    back, until a Return reaches it. returned_at stays the server's clock at the Return, because "opened" is
--    seen_at >= returned_at.
-- 2. grade_return_take_back: one row per student taken back (what they had, when, who). The owning teacher reads it.
--    It follows mark_audit: kept when its piece is deleted for good, gone with its student or class, and after 2 years.
-- 3. take_back_return(assessment, students, key, age): in a class that holds grades, each listed student with a
--    returned row goes back to "not returned"; the grade stays the teacher's draft and the copy they had becomes the
--    next Return's Before. An open revision is cancelled; pages sent stay in. In any other class it is refused
--    (not_holding). It also dates the class's two settings, so an older switch to As Soon As I Save that arrives
--    later is left out (2026121608).
-- 4. return_grades, return_work and return_for_revision take p_made_ms_ago. In a class that holds grades, a Return
--    made before the newest Return or Take Back of a student's piece skips that student: no grade, no marks, no
--    revision closed or asked for. No error; the answer lists them (skipped). In a class that returns every save at
--    once nothing is skipped: a save there dates the row with the server's clock, so a Return for Revision made
--    offline just after it would look older.
-- 5. The save rule, one Return and the class release know a taken-back row: a save leaves it taken back, and every
--    Return takes it as it takes a draft, grade or no grade. The next Return shows Updated with the Before, or plain
--    New when the grade is the same.
-- 6. list_course_grade_returns sends taken_back_at; course_draft_count counts those rows; fv_retention_cleanup
--    deletes the history after 2 years.
-- The four functions whose arguments change are dropped in the same transaction, as 2026121501 did. return_grades,
-- return_work and return_for_revision called without an age (the released app) count as made now, as today.
--
-- == What it does to existing rows ==
-- Nothing: two nullable columns with no default, so no rewrite, and one empty table.
--
-- == What applying it accepts ==
-- Nothing a teacher or student sees changes until the new app is released: no released app calls take_back_return or
-- sends an age with a Return.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: PostgreSQL 17; every function it relies on is live's (md5 of
-- pg_get_functiondef); every function it replaces is live's or, on a second run, this file's; the running role owns
-- them. Its last step checks the functions, their grants, the columns, the table's policy and its grants.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted but ids and role names ("C"). Time zone: times in setting_changed are UTC text
-- in a fixed format, as 2026121608 writes them. Version: 17 only. Search path: the file sets its own and every
-- function keeps its own. No non-ASCII character and no backslash is in the file.
--
-- == Locks ==
-- Adding nullable columns takes grade_return's lock for an instant and rewrites nothing. A 5 s lock timeout.
-- take_back_return locks the class's own row, then the class's lock, the order update_course takes them in.
--
-- == How to apply ==
-- After 2026121608. Tested on a throwaway PostgreSQL 17, ICU en-US
-- (local-test/sections/2026-12-17-take-back-return.md).
--   0. local-test/take-back-return-live-precheck.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named take_back_return.
--   2. 2026121702_take_back_student_reads.sql.
--   3. local-test/take-back-return-live-postcheck.sql. Every row ok.
-- Apply both BEFORE the app's change is released (PostgREST finds a function by its argument names).
-- Undo: local-test/take-back-return-undo.sql (both files; every row taken back is put back to Returned first).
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
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
            ('fv_private.class_settings_newer_since()', 'e6c9ec8e8b636db88ed9dbbdf8953724'),
            ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
            ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public._revision_settle(uuid,uuid,boolean)', '5abc02afbaa29294cdb317838657b37c'),
            ('public._markup_give(uuid,uuid)', '68ed4bdfa5ca39324217788ff02169a4'),
            ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
            ('public.update_course(uuid,jsonb,uuid,bigint)', '51d286d05947530912dc21422b034fff')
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

-- == 2. The two times on a row, and the history ==
alter table public.grade_return add column if not exists return_changed_at timestamptz;
alter table public.grade_return add column if not exists taken_back_at timestamptz;

-- No foreign keys, as grade_return has none: its rows go by trigger (section 6). As mark_audit's, a
-- row outlives its piece: a piece deleted for good keeps its history for 2 years.
create table if not exists public.grade_return_take_back (
    id            uuid primary key default gen_random_uuid(),
    enrollment_id uuid not null,
    assessment_id uuid not null,
    course_id     uuid not null,
    taken_back_by uuid,
    made_ms_ago   bigint,                                  -- the age the app sent; null: none
    returned_at   timestamptz not null,                    -- when what the student had was returned
    copy          jsonb,                                   -- the grade they had
    previous_copy jsonb,                                   -- the Before they were shown with it
    updated_at    timestamptz,
    seen_at       timestamptz,
    created_at    timestamptz not null default now()
);
create index if not exists grade_return_take_back_cell_idx on public.grade_return_take_back (enrollment_id, assessment_id, created_at desc);
create index if not exists grade_return_take_back_created_at_idx on public.grade_return_take_back (created_at);
alter table public.grade_return_take_back enable row level security;
drop policy if exists grade_return_take_back_read on public.grade_return_take_back;
create policy grade_return_take_back_read on public.grade_return_take_back for select to authenticated
    using (fv_owns_enrollment(enrollment_id));
revoke all on table public.grade_return_take_back from public, anon, authenticated, service_role;
grant select on table public.grade_return_take_back to authenticated;

-- == 3. The save rule, and one Return ==
drop function if exists public._grade_return_one(uuid, uuid, timestamptz);
CREATE OR REPLACE FUNCTION public._grade_return_one(p_enrollment_id uuid, p_assessment_id uuid, p_at timestamp with time zone, p_changed timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _g   grade_return%rowtype;
    _now jsonb;
    _changed timestamptz := coalesce(p_changed, p_at);   -- 2026121701: when the Return was made
begin
    select * into _g from grade_return
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and (is_draft or taken_back_at is not null)
       for update;
    if not found then
        return false;
    end if;
    _now := _grade_copy(p_enrollment_id, p_assessment_id);
    if _now is null then
        -- The teacher cleared a returned grade (or one taken back): returned, there is no grade.
        update grade_return
           set is_draft = false, returned_at = null, returned_copy = null, previous_copy = null, updated_at = null,
               working_copy = null, taken_back_at = null, return_changed_at = _changed
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.taken_back_at is not null then
        -- 2026121701: the next Return after a Take Back. The grade taken back is the Before and the student sees
        -- Updated; the same grade again is plain New.
        update grade_return
           set is_draft = false, returned_at = p_at, returned_copy = null, working_copy = _now,
               taken_back_at = null, return_changed_at = _changed,
               previous_copy = case when _g.previous_copy is distinct from _now then _g.previous_copy end,
               updated_at = case when _g.previous_copy is not null and _g.previous_copy is distinct from _now then p_at end
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    else
        update grade_return
           set is_draft = false, returned_at = p_at, return_changed_at = _changed, returned_copy = null, working_copy = _now,
               previous_copy = case when _g.returned_copy is not null then _g.returned_copy else previous_copy end,
               updated_at = case when _g.returned_copy is not null then p_at else updated_at end
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    end if;
    return true;
end;
$function$;
revoke all on function public._grade_return_one(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public._grade_return_one(uuid, uuid, timestamptz, timestamptz) to service_role;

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

    if _has and _g.taken_back_at is not null then
        -- 2026121701: taken back: whatever is saved, it stays taken back until a Return reaches it. The Before and
        -- the Take Back's time are kept; only whether there is a grade now changes. (A class that does not hold
        -- grades has returned every such row; one left over is returned by this save, as a draft is.)
        if _grade_return_holds(p_enrollment_id) then
            update grade_return set is_draft = _now is not null
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
        elsif _changed then
            perform _grade_return_one(p_enrollment_id, p_assessment_id, _at);
        end if;
        return;
    end if;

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

    -- Any other class: a save that changes the grade is returned at once, and its time is the server's now
    -- (return_changed_at, 2026121701).
    if not _changed then
        return;
    end if;
    if not _has then
        if _now is not null then
            insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at, return_changed_at)
            values (p_enrollment_id, p_assessment_id, false, _at, _at)
            on conflict (enrollment_id, assessment_id) do nothing;
        end if;
    elsif _now is null then
        update grade_return
           set is_draft = false, returned_at = null, returned_copy = null, previous_copy = null, updated_at = null,
               return_changed_at = _at
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.is_draft then
        -- A draft left from When I Return Them: this save returns it.
        update grade_return
           set is_draft = false, returned_at = _at, returned_copy = null, return_changed_at = _at,
               previous_copy = case when _g.returned_copy is not null and _g.returned_copy <> _now
                                    then _g.returned_copy else previous_copy end,
               updated_at = case when _g.returned_copy is not null and _g.returned_copy <> _now
                                 then _at else updated_at end
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.returned_at is null then
        update grade_return set returned_at = _at, return_changed_at = _at
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.seen_at is not null and _g.seen_at >= _g.returned_at and p_before is not null then
        update grade_return set returned_at = _at, return_changed_at = _at, previous_copy = p_before, updated_at = _at
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    elsif _g.previous_copy is not null and _g.previous_copy = _now then
        update grade_return set returned_at = _at, return_changed_at = _at, previous_copy = null, updated_at = null
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    else
        update grade_return
           set returned_at = _at, return_changed_at = _at, updated_at = case when previous_copy is not null then _at else updated_at end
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
      where e.course_id = new.id and (g.is_draft or g.taken_back_at is not null);
    return null;
end;
$function$;

drop function if exists public.return_grades(uuid, uuid[], uuid);
CREATE OR REPLACE FUNCTION public.return_grades(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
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
    -- 2026121701: when the Return was made (the server's clock less the age the app measured; no age is now). Read
    -- before this call waits for the class's lock.
    _made   timestamptz := fv_private.change_time(p_made_ms_ago);
    _older  uuid[] := '{}';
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
    -- The newer change wins: a student whose piece was returned or taken back after this Return was made is skipped,
    -- and that is no error. Only a class that holds grades can take one back; in any other, a save returns the grade
    -- at the server's time, which says nothing about which was made first.
    select coalesce(array_agg(g.enrollment_id order by g.enrollment_id), '{}') into _older
      from grade_return g
      join enrollment e on e.id = g.enrollment_id and e.course_id = _course
     where g.assessment_id = p_assessment_id and g.enrollment_id = any (coalesce(p_enrollment_ids, '{}'))
       and _grade_return_holds(g.enrollment_id)
       and _made < coalesce(g.return_changed_at, g.returned_at);
    for _e in
        select g.enrollment_id from grade_return g
          join enrollment e on e.id = g.enrollment_id
         where g.assessment_id = p_assessment_id
           and g.enrollment_id = any (coalesce(p_enrollment_ids, '{}'))
           and e.course_id = _course
           and (g.is_draft or g.taken_back_at is not null)
           and g.enrollment_id <> all (_older)
           -- a DIBELS benchmark is not a grade that is returned (2026110905)
           and not exists (select 1 from assessment a where a.id = g.assessment_id and a.score_mode = 'dibels')
         order by g.enrollment_id
    loop
        if _grade_return_one(_e, p_assessment_id, _at, _made) then
            _done := _done || _e;
        end if;
    end loop;

    -- Other devices reload the class, as after any score write.
    if cardinality(_done) > 0 then
        perform _touch_course_sync_cursor(_course, 'gradebook');
    end if;

    _result := jsonb_build_object('returned', cardinality(_done), 'enrollment_ids', to_jsonb(_done), 'returned_at', _at,
                                  'skipped', to_jsonb(_older));
    perform fv_idem_store(p_idempotency_key, 'return_grades', _result);
    return _result;
end;
$function$;
revoke all on function public.return_grades(uuid, uuid[], uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.return_grades(uuid, uuid[], uuid, bigint) to authenticated, service_role;

drop function if exists public.return_work(uuid, uuid[], uuid);
CREATE OR REPLACE FUNCTION public.return_work(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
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
    -- 2026121701: this call's start, so the age handed on counts the wait for the class's lock; and the students
    -- whose piece was returned or taken back after this Return was made: they are given nothing here.
    _from    timestamptz := clock_timestamp();
    _made    timestamptz := fv_private.change_time(p_made_ms_ago);
    _older   uuid[];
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
    _r := return_grades(p_assessment_id, p_enrollment_ids, null,
                        (coalesce(greatest(p_made_ms_ago, 0), 0) + extract(epoch from clock_timestamp() - _from) * 1000)::bigint);
    select coalesce(array_agg(x::uuid), '{}') into _older from jsonb_array_elements_text(_r->'skipped') x;
    -- Then Return ends each listed student's request whose revision is in,
    -- graded or left at the same grade.
    perform _revision_settle(e.id, p_assessment_id, true)
       from enrollment e where e.id = any (coalesce(p_enrollment_ids, '{}')) and e.course_id = _course
                           and e.id <> all (_older);
    for _e in
        select e.id from enrollment e
         where e.id = any (coalesce(p_enrollment_ids, '{}')) and e.course_id = _course and e.id <> all (_older)
           and not exists (select 1 from grade_return g
                            where g.enrollment_id = e.id and g.assessment_id = p_assessment_id
                              and (g.is_draft or g.taken_back_at is not null))
         order by e.id
    loop
        perform _markup_give(_e, p_assessment_id);
        -- Marks given on a grade already returned are a Return too: an older Take Back does not beat it.
        update grade_return set return_changed_at = _made
         where enrollment_id = _e and assessment_id = p_assessment_id and returned_at is not null
           and _made > coalesce(return_changed_at, returned_at);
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
revoke all on function public.return_work(uuid, uuid[], uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.return_work(uuid, uuid[], uuid, bigint) to authenticated, service_role;

drop function if exists public.return_for_revision(uuid, uuid, jsonb, uuid);
CREATE OR REPLACE FUNCTION public.return_for_revision(p_assessment_id uuid, p_enrollment_id uuid, p_request jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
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
    _from    timestamptz := clock_timestamp();   -- 2026121701: this call's start, as in return_work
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
    _ret := return_work(p_assessment_id, array[p_enrollment_id], null,
                        (coalesce(greatest(p_made_ms_ago, 0), 0) + extract(epoch from clock_timestamp() - _from) * 1000)::bigint);
    if _ret->'skipped' ? p_enrollment_id::text then
        -- The piece was returned or taken back after this was asked for: nothing is returned and no request is made.
        _cached := jsonb_build_object('result', 'skipped', 'returned', _ret);
        perform fv_idem_store(p_idempotency_key, 'return_for_revision', _cached);
        return _cached;
    end if;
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
revoke all on function public.return_for_revision(uuid, uuid, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.return_for_revision(uuid, uuid, jsonb, uuid, bigint) to authenticated, service_role;

-- == 4. What the app reads: the rows, and how many wait ==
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
                       -- 2026121701: taken back and not returned since: To Return, grade or no grade
                       'taken_back_at', g.taken_back_at,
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
               and (g.is_draft or g.returned_at is not null or g.taken_back_at is not null)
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
     where e.course_id = p_course_id and (g.is_draft or g.taken_back_at is not null)
       -- a DIBELS benchmark is not a grade that is returned (2026110905)
       and a.score_mode <> 'dibels';
$function$;

-- == 5. Take Back ==
CREATE OR REPLACE FUNCTION public.take_back_return(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached  jsonb;
    _course  uuid;
    _c       course%rowtype;
    _g       grade_return%rowtype;
    _now     jsonb;
    _had     jsonb;
    -- When it was made: the server's clock less the age the app measured, read before this call waits for a lock.
    _at      timestamptz := fv_private.change_time(p_made_ms_ago);
    _floor   timestamptz;
    _key     text;
    _done    uuid[] := '{}';
    _older   uuid[] := '{}';
    _result  jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    select a.course_id into _course from assessment a where a.id = p_assessment_id;
    -- update_course's order: the class's own row, then the class's lock. This call writes the row (setting_changed).
    select * into _c from course where id = _course for no key update;
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
    perform _grade_return_lock_first(_course);
    -- Asked under the lock: the same request twice at once waits above.
    _cached := fv_idem_check(p_idempotency_key, 'take_back_return');
    if _cached is not null then return _cached; end if;
    if not (_c.student_page_enabled and _c.return_grades is not distinct from 'on_return') then
        raise exception 'not_holding' using errcode = 'P0001',
            detail = 'A grade can be taken back only in a class on When I Return Them with its Student Page on.';
    end if;

    for _g in
        select g.* from grade_return g
          join enrollment e on e.id = g.enrollment_id and e.course_id = _course
          join assessment a on a.id = g.assessment_id and a.score_mode <> 'dibels'
         where g.assessment_id = p_assessment_id and g.enrollment_id = any (coalesce(p_enrollment_ids, '{}'))
         order by g.enrollment_id
    loop
        -- The newer change wins: returned or taken back after this was made. Not an error.
        if _at < coalesce(_g.return_changed_at, _g.returned_at) then
            _older := _older || _g.enrollment_id;
            continue;
        end if;
        continue when _g.returned_at is null;      -- nothing the student has been given
        _now := _grade_copy(_g.enrollment_id, p_assessment_id);
        -- What the student had: the returned copy under a draft, else the grade as it is.
        _had := case when _g.is_draft then _g.returned_copy else _now end;
        -- A revision already returned is done; one still open is cancelled, as cancel_revision cancels.
        perform _revision_settle(_g.enrollment_id, p_assessment_id, false);
        update revision_request set state = 'cancelled', closed_at = now(), updated_at = now()
         where assessment_id = p_assessment_id and enrollment_id = _g.enrollment_id and state = 'open';
        insert into grade_return_take_back (enrollment_id, assessment_id, course_id, taken_back_by, made_ms_ago,
                                            returned_at, copy, previous_copy, updated_at, seen_at)
        values (_g.enrollment_id, p_assessment_id, _course, (select auth.uid()), p_made_ms_ago,
                _g.returned_at, _had, _g.previous_copy, _g.updated_at, _g.seen_at);
        update grade_return
           set is_draft = _now is not null, returned_at = null, returned_copy = null, updated_at = null,
               previous_copy = _had, return_changed_at = _at, taken_back_at = _at
         where enrollment_id = _g.enrollment_id and assessment_id = p_assessment_id;
        _done := _done || _g.enrollment_id;
    end loop;

    if cardinality(_done) > 0 then
        -- A Take Back says the class holds grades: an older change of either setting that arrives later is left out
        -- by update_course (2026121608), so no draft is left in a class with no Return button.
        _floor := coalesce((_c.setting_changed->>'_floor')::timestamptz,
                           least(_c.updated_at, fv_private.class_settings_newer_since()));
        foreach _key in array array['student_page_enabled', 'return_grades'] loop
            if _at > coalesce((_c.setting_changed->>_key)::timestamptz, _floor, '-infinity'::timestamptz) then
                _c.setting_changed := _c.setting_changed
                    || jsonb_build_object(_key, to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
            end if;
        end loop;
        update course set setting_changed = _c.setting_changed
         where id = _course and setting_changed is distinct from _c.setting_changed;
        -- Other devices reload the class, as after a Return.
        perform _touch_course_sync_cursor(_course, 'gradebook');
    end if;

    _result := jsonb_build_object('taken_back', cardinality(_done), 'enrollment_ids', to_jsonb(_done),
                                  'taken_back_at', _at, 'skipped', to_jsonb(_older));
    perform fv_idem_store(p_idempotency_key, 'take_back_return', _result);
    return _result;
end;
$function$;
revoke all on function public.take_back_return(uuid, uuid[], uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.take_back_return(uuid, uuid[], uuid, bigint) to authenticated, service_role;


-- == 6. The history goes with its student, so with the class, and after 2 years ==
CREATE OR REPLACE FUNCTION fv_private.grade_return_take_back_gone()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
    -- As mark_audit_gone. A piece deleted for good keeps its history (2 years); a student's goes with them.
    delete from public.grade_return_take_back h using old_rows o where h.enrollment_id = o.id;
    return null;
end;
$function$;
revoke all on function fv_private.grade_return_take_back_gone() from public, anon, authenticated, service_role;
drop trigger if exists grade_return_take_back_gone on public.enrollment;
create trigger grade_return_take_back_gone after delete on public.enrollment
    referencing old table as old_rows
    for each statement execute function fv_private.grade_return_take_back_gone();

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

-- == 7. The last check: everything as written ==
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
            ('public._grade_return_one(uuid,uuid,timestamptz,timestamptz)', '431905756138981487ed741b49890d27', 'public._grade_return_one(uuid,uuid,timestamptz)', 'service_role'),
            ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '61c21e3518f7a3be51cc6cbf2a4c9dd1', '', 'service_role'),
            ('public._grade_return_release()', '59cba835055f14ece275ebe4b87345bc', '', 'service_role'),
            ('public.return_grades(uuid,uuid[],uuid,bigint)', '6fee20fdb710a8d8b1c53d558bc6545f', 'public.return_grades(uuid,uuid[],uuid)', 'authenticated, service_role'),
            ('public.return_work(uuid,uuid[],uuid,bigint)', '0f874c5f66faec41135b9f7d76f0bfc9', 'public.return_work(uuid,uuid[],uuid)', 'authenticated, service_role'),
            ('public.return_for_revision(uuid,uuid,jsonb,uuid,bigint)', '4798e93d381526091adfb68456f54102', 'public.return_for_revision(uuid,uuid,jsonb,uuid)', 'authenticated, service_role'),
            ('public.list_course_grade_returns(uuid)', '83010b945bff592d14c4e6804c58eb5e', '', 'authenticated, service_role'),
            ('public.course_draft_count(uuid)', '0b3297d61eac0f02f18c3990f6593222', '', 'authenticated, service_role'),
            ('public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609', '', 'service_role'),
            ('public.take_back_return(uuid,uuid[],uuid,bigint)', 'bd02204919b6ee01d1d4e90bb9e433da', '', 'authenticated, service_role'),
            ('fv_private.grade_return_take_back_gone()', '58cf2251a44cd0dd74c8d3f4ecbde128', '', '')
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
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if (select count(*) from pg_attribute where attrelid = 'public.grade_return'::regclass and not attisdropped
           and attname in ('return_changed_at', 'taken_back_at')) <> 2 then
        _bad := _bad || 'a new column is missing'::text;
    end if;
    if (select count(*) from pg_trigger where tgname = 'grade_return_take_back_gone') <> 1 then
        _bad := _bad || 'a trigger is missing'::text;
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.grade_return_take_back'::regclass)
       or (select count(*) from pg_policy where polrelid = 'public.grade_return_take_back'::regclass and polcmd = 'r') <> 1
       or exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
                   where c.oid = 'public.grade_return_take_back'::regclass and a.grantee <> c.relowner
                     and not (a.grantee = 'authenticated'::regrole and a.privilege_type = 'SELECT')) then
        _bad := _bad || 'the history table is not read-only for its teacher'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new arguments at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
