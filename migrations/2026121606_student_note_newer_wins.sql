-- 2026121606_student_note_newer_wins.sql: a student's note is one piece of text, and the newer change wins
-- (2026-12-16). Applied Dec 16, 2026.
-- Step 5c of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M18. Colin's call, Dec 16: a note replaced by a newer one is gone; two devices' texts are not joined.
--
-- THIS FILE REWRITES NO EXISTING ROW AND CHANGES NO GRADE. It adds one empty table and one function. The new function
-- DELETES note rows when a note is replaced or cleared, as the app does today with delete_note (CLAUDE.md rule 2).
--
-- == What broke, and why this file ==
-- The app shows one note for each student. The server keeps note rows, and the app edited a note with two calls:
-- delete_note for each row it knew, then upsert_note. Which rows it knew was kept in memory only. So after an offline
-- start an edit added a row and deleted none (the next load showed old and new joined), a cleared note came back,
-- and two devices editing one student's note left both texts, joined.
--
-- == What it changes ==
-- 1. public.note_state (enrollment_id uuid primary key references enrollment on delete cascade, changed_at
--    timestamptz not null): when a student's note was last changed, kept even when the note is empty, so an older
--    edit cannot bring back a note a newer change cleared. Row security on, policy note_state_via_enrollment (the
--    class's teacher, as note has it); a teacher (authenticated) may read and write it, as note.
-- 2. public.set_student_note(p_enrollment_id uuid, p_body text, p_idempotency_key uuid default null,
--    p_made_ms_ago bigint default null) returns void. In one transaction: it refuses a student the caller does not
--    own (P0002); works out when the change was made (fv_private.change_time: the server's clock less the age the
--    device gives; no age is now); takes one lock per student, so two saves of one note run one after the other; and
--    writes only when the change is the same age as or newer than what the student's note holds. What it holds is
--    the later of note_state.changed_at and the newest created_at among the student's note rows: a student with no
--    note_state row yet, or whose note was last written by the released app, has the time of that write only in
--    note.created_at. A write: every note row of the student is deleted, one row is added when the text is not
--    blank (its created_at the change's time), and note_state takes the change's time. An older write changes
--    nothing and is not an error. The answer is stored under the idempotency key either way.
-- upsert_note and delete_note stay as they are, for the app in teachers' browsers today; their writes carry no time
-- and count as made on arrival (note.created_at).
--
-- == What it does to existing rows ==
-- Nothing. A student with several note rows keeps them until the note is next saved; the app already shows them
-- joined. note_state starts empty.
--
-- == What applying it accepts ==
-- The released app calls nothing here and is not changed by it. Once the new app is released, a note saved on one
-- device replaces the student's note rows; where two devices changed one student's note, the newer change is kept
-- and the older words are gone. The class's version moves as today (note's own trigger). No student role touches
-- notes: fv_student_submit and fv_teacher_cards gain nothing.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the functions it relies on are live's
-- (md5 of pg_get_functiondef, public on the search path); set_student_note is not there or, on a second run, is this
-- file's; note_state is not there or is owned by the running role, which also owns note. Its last step checks that
-- everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s (collate "C"). Time zone: only timestamptz is
-- compared. Version: the guard stops on anything but 17. Search path: the file sets its own and the function keeps
-- its own. The applying role: ownership is checked, and the grants are set from nothing. No non-ASCII character, no
-- backslash.
--
-- == Read on live before the apply (local-test/student-note-newer-wins-live-counts.sql, read-only) ==
--   students with more than one note row     joined on screen today; each becomes one row at its next save.
--   note rows dated in the future            expected 0: such a row would refuse every change until its date passes.
-- Not yet run on gradebook-prod.
--
-- == Locks ==
-- Making a table with a foreign key to enrollment takes a brief lock on enrollment. A 5 s lock timeout: if a long
-- save holds it, the file stops with nothing changed and is run again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-16-student-note-newer-wins.md).
--   0. local-test/student-note-newer-wins-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/student-note-newer-wins-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named student_note_newer_wins.
--   3. local-test/student-note-newer-wins-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- APPLY IT BEFORE THE APP'S CHANGE IS RELEASED: the new app saves a note only through set_student_note.
-- Undo: local-test/student-note-newer-wins-undo.sql drops the function and the table (the times only; no note row).
-- Only while the released app does not call set_student_note.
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
    -- Relied on, or left beside the new function, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
            ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
            ('public.upsert_note(uuid,text,uuid)', '765184040461474bda28769d7d9131e4'),
            ('public.delete_note(uuid)', 'd0ed8d4155433f12c3eefd1a4a7762d4')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The new function: not there (first run) or this file's (a second run), and no other of its name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN makes
            ('public.set_student_note(uuid,text,uuid,bigint)', '4f3efdfd479f737483ec2da64e9719bc')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 is not null and _md5 <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %): something else made it. Nothing was changed.', _f.fn, _md5;
        end if;
        if (select count(*) from pg_proc where proname = 'set_student_note' and pronamespace = 'public'::regnamespace)
           <> (case when _md5 is null then 0 else 1 end) then
            raise exception 'another set_student_note is in public. Nothing was changed.';
        end if;
        if _md5 is not null and (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
    end loop;
    if (select relowner from pg_class where oid = to_regclass('public.note')) is distinct from _me then
        raise exception 'Run this as the owner of note (% is not). Nothing was changed.', current_user;
    end if;
    if to_regclass('public.note_state') is not null
       and (select relowner from pg_class where oid = to_regclass('public.note_state')) is distinct from _me then
        raise exception 'public.note_state exists and % does not own it. Nothing was changed.', current_user;
    end if;
end
$guard$;

-- == 2. When each student's note was last changed, kept when the note is empty ==
create table if not exists public.note_state (
    enrollment_id uuid primary key references public.enrollment(id) on delete cascade,
    changed_at    timestamptz not null
);
alter table public.note_state enable row level security;
drop policy if exists note_state_via_enrollment on public.note_state;
create policy note_state_via_enrollment on public.note_state as permissive for all to public
    using (public.fv_owns_enrollment(enrollment_id)) with check (public.fv_owns_enrollment(enrollment_id));
revoke all on table public.note_state from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.note_state to authenticated;

-- == 3. set_student_note: one note for each student; the newer change wins ==
CREATE OR REPLACE FUNCTION public.set_student_note(p_enrollment_id uuid, p_body text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _held   timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'set_student_note');
    if _cached is not null then
        return;
    end if;

    if not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'student not found or not owned' using errcode = 'P0002';
    end if;

    _at := fv_private.change_time(p_made_ms_ago);
    -- One save of a student's note at a time: the lock is held to the end of the transaction.
    perform pg_advisory_xact_lock(hashtext('note:' || p_enrollment_id::text), 0);

    -- When the note the student has was changed: this function's own record, or, for a note last written by
    -- upsert_note (which keeps no record), the newest row's created_at. Neither: there is nothing to be older than.
    select greatest((select changed_at from note_state where enrollment_id = p_enrollment_id),
                    (select max(created_at) from note where enrollment_id = p_enrollment_id))
      into _held;

    if _held is null or _at >= _held then
        delete from note where enrollment_id = p_enrollment_id;
        if btrim(coalesce(p_body, '')) <> '' then
            insert into note (enrollment_id, body, created_at) values (p_enrollment_id, p_body, _at);
        end if;
        insert into note_state (enrollment_id, changed_at) values (p_enrollment_id, _at)
        on conflict (enrollment_id) do update set changed_at = excluded.changed_at;
    end if;

    perform fv_idem_store(p_idempotency_key, 'set_student_note', jsonb_build_object('ok', true));
end; $function$;
revoke all on function public.set_student_note(uuid, text, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_student_note(uuid, text, uuid, bigint) to authenticated, service_role;

-- == 4. The last check: everything as written ==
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
            ('public.set_student_note(uuid,text,uuid,bigint)', '4f3efdfd479f737483ec2da64e9719bc', 'authenticated, service_role')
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
    if not coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.note_state')), false) then
        _bad := _bad || 'note_state is missing or has row security off'::text;
    end if;
    if (select count(*) from pg_policy where polrelid = to_regclass('public.note_state')) <> 1 then
        _bad := _bad || 'note_state does not have its one policy'::text;
    end if;
    select string_agg(grantee || ' ' || privilege_type, ', ' order by grantee collate "C", privilege_type collate "C") into _got
      from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'note_state' and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role');
    if _got is distinct from 'authenticated DELETE, authenticated INSERT, authenticated SELECT, authenticated UPDATE' then
        _bad := _bad || format('note_state is granted as: %s', coalesce(_got, 'nothing'));
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new function at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
