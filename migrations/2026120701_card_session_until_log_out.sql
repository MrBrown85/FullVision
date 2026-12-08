-- A student's card stays signed in until the student taps Log Out (2026-12-07). Not applied when this was written.
-- Colin's call, Dec 7: docs/decisions/2026-12-07-card-stays-signed-in.md.
--
-- THIS FILE DELETES NOTHING ON THE DAY IT IS APPLIED. It changes one column, patches three functions in place, and
-- takes the end off every session that is live now. Afterwards, one card scan in fifty deletes the sessions none of
-- whose cards opens any more (section 4).
--
-- == What broke, and why this file ==
-- Students said their cards sign them out too often. A card's session ends at the next midnight in the class's time
-- zone (verify_card sets device_session.expires_at to student_submit._midnight), and the page itself ends it after
-- 15 minutes with nobody touching it. Both were made for shared Chromebooks (DECISIONS.md, "Student page build
-- rulings (2026-11-10, later)" 4, and "Student page build answers" 11). Students use only their own phones and
-- laptops, so Colin's ruling, Dec 7: a card stays signed in until the student taps Log Out. The page's 15 minutes
-- are taken out in the same pull request; this file takes out the midnight.
--
-- == What it changes ==
--   student_submit.device_session      expires_at may be null: no end. A session ends on Log Out (done deletes the
--                                      row), when another card is recognised on the device (verify_card deletes
--                                      it), or when its row is swept (section 4).
--   student_submit._device_session     a session with no end is live: (expires_at is null or expires_at > now()).
--   student_submit.verify_card         a new session gets no end (_ends := null, where it was _midnight). Add
--                                      Another Card joining a session that still has an end (one made before this
--                                      file) takes the end off it, where it used to pull the end in to the earlier
--                                      midnight.
--   student_submit._card_lookup        its comment, and one scan in fifty also deletes the sessions none of whose
--                                      cards opens any more: every card in it stopped (reprinted or turned off)
--                                      or more than a day past its last day (works_until). So a lost or wiped
--                                      device's session does not stay for good. The delete of sessions past an end
--                                      stays, for any made before this file.
--   rows                               every live session's end is taken off (expires_at set to null), so the
--                                      students signed in when it is applied stay signed in.
-- Each function is patched in place behind its live md5 (migrations/baseline), each edit an exact text that must
-- match once. Their grants, owner and every other line stay.
--
-- == What it does not change ==
-- Every reader of expires_at passes it through: _session_class (page, and every route that asks it) and verify_card
-- answer it as JSON, which is null now, and the student-submit edge function copies null as null (card-routes.ts,
-- pick). No reader is touched. A card's own refusals are as they were (_card_refusal: stopped, withdrawn, class
-- deleted, page off or paused, past its last day), and the page signs a student out on each of them. _midnight
-- stays; nothing calls it after this file. done is unchanged.
--
-- == What it does to existing rows ==
-- Every session with an end still ahead loses its end (update, no delete). Sessions already past their end are left
-- for the next card scan to delete, as before. Nothing else.
--
-- == What applying it accepts ==
-- A signed-in phone or laptop stays signed in until Log Out. A lost or stolen device keeps the student's page open
-- until someone taps Log Out on it or scans another card on it, the teacher stops or reprints that card (its next
-- read is refused and the page signs itself out), the student leaves the class, or the card's last day passes. From
-- afar, only the teacher can end it, by stopping or reprinting the card. What a signed-in device can do is what it
-- could do before: read that student's page, send work, answer forms; never another student's.
--
-- == Order with the app ==
-- The student page in this pull request reads both a session with an end and one with none, so it may go out first
-- or after. The page released before it (in students' browsers until the release) does not keep a session with no
-- end on the device: a student who signs in between the apply and the release is signed in until they close the
-- tab. So apply it out of school hours and release the student page the same evening. Sessions made before the apply
-- keep working either way.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns device_session and the
-- three functions; each function is the one live has (or, on a second run, as this file leaves it) and the only one
-- of its name. Its last step checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s. Time zone: the sweep's day is UTC's, with a
-- day's slack (works_until >= the UTC day - 1), so no card is swept while its class's day is still its last.
-- Version: the guard stops on anything but 17. Search path: the file sets its own and each function keeps its own.
-- The applying role: its ownership is checked; no grant changes. No backslash and no non-ASCII character is in the
-- file.
--
-- == Locks ==
-- device_session, access exclusive, held to commit, for a moment (the column's not null is dropped, which reads no
-- row). A sign-in in flight is waited for up to five seconds; past that the file stops with "lock timeout" and
-- nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US
-- (local-test/sections/2026-12-07-card-session-until-log-out.md).
--   0. local-test/card-session-live-precheck.sql, read-only. Expected: only the count rows.
--   1. This whole file as one migration named card_session_until_log_out.
--   2. local-test/card-session-live-postcheck.sql. Every row ok.
--   3. migrations/baseline/, docs/schema.generated.sql and schema.sql in this pull request are as live will be after
--      the apply.
-- Then release the student page (the same evening).
-- Undo: local-test/card-session-undo.sql. It puts the three functions back, gives every session with no end the next
-- midnight of its first class, and makes expires_at not null again.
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
    if (select relowner from pg_class where oid = to_regclass('student_submit.device_session')) is distinct from _me
       or exists (select 1 from pg_proc p
                   where p.oid in (to_regprocedure('student_submit._device_session(text)'),
                                   to_regprocedure('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)'),
                                   to_regprocedure('student_submit._card_lookup(text,text,text)'))
                     and p.proowner is distinct from _me) then
        raise exception 'Run this as the owner of device_session and the three functions it patches (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('student_submit._device_session(text)', '86d4747f0dd055fa4a61945046ca64d3', 'f3ad74df476d323788b324739fea6aa7'),
            ('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', 'b08667fa6b3986c883e8250aa6289da2', '74941e17ae9e0e84fa109e7e30a1617f'),
            ('student_submit._card_lookup(text,text,text)', 'b35a926e60a39330f8851d368acec7e6', 'aa8e522d1d61d8acfe921fb798bb9792')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if (select count(*) from pg_proc where pronamespace = 'student_submit'::regnamespace
          and proname in ('_device_session', 'verify_card', '_card_lookup')) <> 3 then
        raise exception '_device_session, verify_card or _card_lookup is not one function. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The table: a session with no end ==
alter table student_submit.device_session alter column expires_at drop not null;

-- == 3. The three functions: exact edits to the live definitions ==
-- Each anchor must match once, or the file stops and nothing is changed. A function already as this file leaves it
-- (a second run) is left alone.
do $patch$
declare
    _p      record;
    _def    text;
    _hits   int;
    i       int;
begin
    for _p in
        select * from (values
            ('student_submit._device_session(text)', '(d.expires_at is null or d.expires_at > now())', array[
                array['and d.expires_at > now();',
                      'and (d.expires_at is null or d.expires_at > now());']]),
            ('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', 'a card''s session lasts until Log Out', array[
                array['_ends := _midnight(_course.timezone);',
                      '_ends := null;  -- no end: a card''s session lasts until Log Out (2026120701)'],
                array['elsif _ends < _session.expires_at then',
                      'elsif _session.expires_at is not null then  -- a session from before 2026120701 loses its end']]),
            ('student_submit._card_lookup(text,text,text)', 'none of whose cards opens any more', array[
                array['empty: sessions past their midnight, and log rows',
                      'empty: sessions past an end (none has one since 2026120701), and log rows'],
                array['delete from device_session where expires_at < now();',
                      'delete from device_session where expires_at < now();
    -- A session has no end (2026120701). One scan in fifty also deletes the
    -- sessions none of whose cards opens any more: each stopped (reprinted
    -- or turned off) or more than a day past its last day. The UTC day less
    -- one, so no class is still on its card''s last day anywhere.
    if random() < 0.02 then
        delete from device_session d
         where not exists (select 1 from device_session_enrollment x
                             join student_card k on k.id = x.card_id
                            where x.session_id = d.id and k.stopped_at is null
                              and k.works_until >= (now() at time zone ''UTC'')::date - 1);
    end if;']])
        ) as v(fn, done_mark, edits)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        if position(_p.done_mark in _def) > 0 then
            continue;  -- as this file leaves it (the guard checked its md5)
        end if;
        for i in 1 .. array_length(_p.edits, 1) loop
            _hits := (length(_def) - length(replace(_def, _p.edits[i][1], ''))) / length(_p.edits[i][1]);
            if _hits <> 1 then
                raise exception '% has % matches for "%", expected 1. Nothing was changed.', _p.fn, _hits, _p.edits[i][1];
            end if;
            _def := replace(_def, _p.edits[i][1], _p.edits[i][2]);
        end loop;
        execute _def;
    end loop;
end
$patch$;

-- == 4. The sessions live now: no end ==
update student_submit.device_session set expires_at = null where expires_at > now();

-- == 5. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('student_submit._device_session(text)', 'f3ad74df476d323788b324739fea6aa7'),
            ('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', '74941e17ae9e0e84fa109e7e30a1617f'),
            ('student_submit._card_lookup(text,text,text)', 'aa8e522d1d61d8acfe921fb798bb9792')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        -- Never run by a visitor or a teacher: the edge function's alone, as before.
        if has_function_privilege('anon', _f.fn, 'execute') or has_function_privilege('authenticated', _f.fn, 'execute') then
            _bad := _bad || format('grant: %s may be run by a visitor or a teacher', _f.fn);
        end if;
    end loop;
    if exists (select 1 from pg_attribute where attrelid = 'student_submit.device_session'::regclass
                and attname = 'expires_at' and attnotnull) then
        _bad := _bad || 'device_session.expires_at is still not null'::text;
    end if;
    if exists (select 1 from student_submit.device_session where expires_at > now()) then
        _bad := _bad || 'a live session still has an end'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
