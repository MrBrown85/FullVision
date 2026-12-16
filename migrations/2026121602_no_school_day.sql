-- 2026121602_no_school_day.sql: a No School day is kept on the server (2026-12-16). Applied Dec 16, 2026.
-- Step 2 of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M12. Apply after 2026121601_newer_change_wins.sql (M9): this file uses its clock, fv_private.change_time.
--
-- THIS FILE CHANGES NO EXISTING ROW, TABLE, POLICY OR FUNCTION, AND NO GRADE. It adds one empty table and two
-- functions.
--
-- == What broke, and why this file ==
-- On the Assignments calendar, No School This Day shades a day and moves what was due or closed on it to the next
-- school day. The moved dates are saved (they are ordinary assignment saves). The shading, and the record of what the
-- day moved, were kept on the device that marked it. On another device the day was not shaded, and School Is On This
-- Day there could move nothing back, because the record is what says which pieces to move.
--
-- == What it adds ==
-- 1. public.no_school_day: one row for a class and a day. course_id (the row goes with the class), day, is_off (false
--    once School Is On again: the row is kept, emptied, so an older mark arriving late cannot bring the day back),
--    moves (what the day moved, [{ aid, from, to }] as the device keeps it; a list of at most 500), changed_at (when
--    the change the row holds was made, by the server's clock), updated_at. Row security on; one policy,
--    no_school_day_via_course, for a signed-in teacher's own classes (fv_owns_course). A trigger moves the class's
--    version (course_sync_cursor_no_school_day_gradebook), so another device with the class open reads again.
-- 2. public.set_no_school_day(p_course_id, p_day, p_is_off, p_assessment_ids, p_moves, p_idempotency_key,
--    p_made_ms_ago) returns void. p_assessment_ids names the pieces the day moved, in the order of p_moves; each id is
--    written into its move's "aid". The two must be the same length (22023 otherwise). A piece that is not in the
--    class, or no longer exists, is left out and the rest of the day's record is saved: a piece deleted on another
--    device must not fail the whole day. A class the caller does not own is refused (42501). The newer change to a
--    day wins (M9's rule): a change older than the one the row holds writes nothing and is not an error.
-- 3. public.list_no_school_days(p_course_id) returns jsonb: { "YYYY-MM-DD": [moves] } for the days that are off.
--
-- == What it does to existing rows ==
-- Nothing. The table is new and empty.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today calls neither function. A teacher (authenticated) and the service role may run
-- both; a visitor (anon) and PUBLIC may not. A teacher may read and write the table's rows for their own classes
-- only; a visitor and the service role hold no grant on it. The student page's roles (fv_student_submit,
-- fv_teacher_cards) gain nothing: no function here is in their schemas and neither is granted to them.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the five functions it relies on are live's (md5
-- of pg_get_functiondef), M9's clock among them; and a table or function of these names, if there is one, is this
-- file's own (a second run). Its last step checks that everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s (collate "C"). Time zone: a day is written with
-- to_char(day, 'YYYY-MM-DD') and read as a date; no time is turned to text. Version: the guard stops on anything but
-- 17. Search path: the file sets its own and each function keeps its own. The applying role: each grant is set from
-- nothing. No non-ASCII character and no backslash is in the file.
--
-- == Read on live before the apply (local-test/no-school-day-live-precheck.sql, read-only, catalog only) ==
--   Each function relied on, by md5; that no table, function, policy or trigger of this file's names is there.
--       Expected: no rows.
-- There is nothing to count: the file hides and refuses nothing that exists. Not yet run on gradebook-prod.
--
-- == Locks ==
-- A new table, and a brief lock on course for its foreign key. A 5 s lock timeout: if a long save holds course, the
-- file stops with nothing changed and is run again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1), after M9. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-16-no-school-day.md).
--   1. local-test/no-school-day-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named no_school_day.
--   3. local-test/no-school-day-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Then the app's change may be released. Undo: local-test/no-school-day-undo.sql drops the two functions and the
-- table, with its rows. Release the app without the calls first: an app that calls a missing function shows an error
-- on the sync dot.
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
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% has md5 %, not %: it is not the function this file was tested with (is 2026121601 applied?). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- A table of this name that is not this file's would be taken for it.
    if to_regclass('public.no_school_day') is not null
       and to_regprocedure('public.list_no_school_days(uuid)') is null then
        raise exception 'public.no_school_day exists and this file''s functions do not. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The table: new and empty ==
create table if not exists public.no_school_day (
    course_id   uuid not null,
    day         date not null,
    is_off      boolean not null,
    moves       jsonb not null default '[]'::jsonb,
    changed_at  timestamptz not null,
    updated_at  timestamptz not null default now(),
    constraint no_school_day_pkey primary key (course_id, day),
    constraint no_school_day_course_id_fkey foreign key (course_id) references public.course(id) on delete cascade,
    constraint no_school_day_moves_list check (jsonb_typeof(moves) = 'array' and jsonb_array_length(moves) <= 500)
);
alter table public.no_school_day enable row level security;
revoke all on table public.no_school_day from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.no_school_day to authenticated;

drop policy if exists no_school_day_via_course on public.no_school_day;
create policy no_school_day_via_course on public.no_school_day for all to authenticated
    using (public.fv_owns_course(course_id))
    with check (public.fv_owns_course(course_id));

-- Another device with the class open learns of a change by the class's version, as for an assignment.
drop trigger if exists course_sync_cursor_no_school_day_gradebook on public.no_school_day;
create trigger course_sync_cursor_no_school_day_gradebook after insert or delete or update on public.no_school_day
    for each row execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'course');

-- == 3. set_no_school_day: a day marked No School, or School Is On again ==
CREATE OR REPLACE FUNCTION public.set_no_school_day(p_course_id uuid, p_day date, p_is_off boolean, p_assessment_ids uuid[], p_moves jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _ids    uuid[] := coalesce(p_assessment_ids, '{}'::uuid[]);
    _in     jsonb := coalesce(p_moves, '[]'::jsonb);
    _moves  jsonb := '[]'::jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_no_school_day');
    if _cached is not null then
        return;
    end if;
    if p_course_id is null or p_day is null or p_is_off is null then
        raise exception 'a class, a day and on or off are required' using errcode = '22023';
    end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'not your class' using errcode = '42501';
    end if;
    if jsonb_typeof(_in) <> 'array' then
        raise exception 'p_moves must be a list' using errcode = '22023';
    end if;
    if jsonb_array_length(_in) <> cardinality(_ids) or cardinality(_ids) > 500 then
        raise exception 'p_assessment_ids and p_moves must be the same length, at most 500' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(_in) as m(move) where jsonb_typeof(m.move) <> 'object') then
        raise exception 'each move must be an object' using errcode = '22023';
    end if;
    -- Each move takes its piece's id from p_assessment_ids. A piece that is not in this class, or was deleted, is
    -- left out; the rest of the day's record is saved.
    if p_is_off then
        select coalesce(jsonb_agg(m.move || jsonb_build_object('aid', i.id) order by m.n), '[]'::jsonb)
          into _moves
          from jsonb_array_elements(_in) with ordinality as m(move, n)
          join unnest(_ids) with ordinality as i(id, n) on i.n = m.n
         where exists (select 1 from assessment a where a.id = i.id and a.course_id = p_course_id);
    end if;
    -- The newer change to a day wins: an older one than the row holds changes nothing. A change at the oldest age
    -- the clock counts (180 days: a device's first send of what it held) only ever makes a row, and changes none.
    _at := fv_private.change_time(p_made_ms_ago);
    insert into no_school_day (course_id, day, is_off, moves, changed_at)
    values (p_course_id, p_day, p_is_off, _moves, _at)
    on conflict (course_id, day) do update
       set is_off = excluded.is_off, moves = excluded.moves, changed_at = excluded.changed_at, updated_at = now()
     where _at >= no_school_day.changed_at and coalesce(p_made_ms_ago, 0) < 15552000000;
    perform fv_idem_store(p_idempotency_key, 'set_no_school_day', jsonb_build_object('course_id', p_course_id));
end; $function$;
revoke all on function public.set_no_school_day(uuid, date, boolean, uuid[], jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_no_school_day(uuid, date, boolean, uuid[], jsonb, uuid, bigint) to authenticated, service_role;

-- == 4. list_no_school_days: the days that are off, each with what it moved ==
CREATE OR REPLACE FUNCTION public.list_no_school_days(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- A day School Is On again (is_off false) is left out. Row security gives another teacher nothing.
    select coalesce(jsonb_object_agg(to_char(d.day, 'YYYY-MM-DD'), d.moves), '{}'::jsonb)
      from no_school_day d
     where d.course_id = p_course_id and d.is_off;
$function$;
revoke all on function public.list_no_school_days(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_no_school_days(uuid) to authenticated, service_role;

-- == 5. The last check: everything as written ==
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
            ('public.set_no_school_day(uuid,date,boolean,uuid[],jsonb,uuid,bigint)', '2e04e42d8c3b92b037ec94f333cee0b6'),
            ('public.list_no_school_days(uuid)', 'f3457a0747b2896284dcede6ad0bbe44')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from 'authenticated, service_role' then
            _bad := _bad || format('grant: %s may be run by %s', _f.fn, coalesce(_got, 'its owner only'));
        end if;
    end loop;
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('set_no_school_day', 'list_no_school_days')) <> 2 then
        _bad := _bad || 'a second function of one of the two names is in public'::text;
    end if;
    select string_agg(w, ', ' order by w collate "C") into _got
      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as w
              from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
             where c.oid = 'public.no_school_day'::regclass and a.grantee <> c.relowner) x;
    if coalesce(_got, '') is distinct from 'authenticated=DELETE, authenticated=INSERT, authenticated=SELECT, authenticated=UPDATE' then
        _bad := _bad || format('table grants are %s', coalesce(_got, 'none'));
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.no_school_day'::regclass) then
        _bad := _bad || 'row security is off'::text;
    end if;
    if (select count(*) from pg_policy where polrelid = 'public.no_school_day'::regclass) <> 1
       or not exists (select 1 from pg_policy where polrelid = 'public.no_school_day'::regclass
                         and polname = 'no_school_day_via_course' and polcmd = '*'
                         and polroles = array[(select oid from pg_roles where rolname = 'authenticated')]) then
        _bad := _bad || 'the policy is not as written'::text;
    end if;
    if (select count(*) from pg_trigger where tgrelid = 'public.no_school_day'::regclass and not tgisinternal) <> 1
       or not exists (select 1 from pg_trigger where tgrelid = 'public.no_school_day'::regclass
                         and tgname = 'course_sync_cursor_no_school_day_gradebook') then
        _bad := _bad || 'the trigger is not as written'::text;
    end if;
    if (select count(*) from pg_attribute where attrelid = 'public.no_school_day'::regclass and attnum > 0 and not attisdropped) <> 6
       or (select count(*) from pg_constraint where conrelid = 'public.no_school_day'::regclass) <> 3 then
        _bad := _bad || 'the table''s columns or constraints are not as written'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new functions at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
