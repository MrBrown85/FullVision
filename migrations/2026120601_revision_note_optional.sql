-- What to Fix may be left empty on a Return for Revision (2026-12-06). Applied to live Dec 6 2026, on Colin's OK.
-- Colin's call, Dec 6: docs/decisions/2026-12-06-revision-note-optional.md (it lands with the app's change).
--
-- THIS FILE DELETES NOTHING AND CHANGES NO ROW. It loosens one check on the table and the same check in two
-- functions.
--
-- == What broke, and why this file ==
-- A teacher who returns work for revision must type something in What to Fix today: the server refuses an empty
-- note three times over (the table's check and both functions that write it). Colin, Dec 6: the feedback may be
-- in the work itself (marks on the pages, rubric comments), so a teacher may return for revision with the note
-- left empty, and the student then sees no space for a note. The app's side is built (it sends what_to_fix '' and
-- hides an empty note) and waits for this file: until it is applied, an empty note from a signed-in teacher would
-- be refused and dead-lettered in the outbox.
--
-- == What it changes ==
--   public.revision_request          the check revision_request_what_to_fix_check, from 1 to 2000 characters to
--                                    at most 2000 (char_length(what_to_fix) <= 2000; a length is never below 0, so
--                                    this is 0 to 2000). The column stays text not null: an empty note is ''.
--   public.return_for_revision       what_to_fix must still be given and be a JSON string; its length once the
--                                    spaces at each end are taken off (btrim, as before) may now be 0 to 2000. It
--                                    stores that trimmed text, so a blank note is stored as ''.
--   public.set_revision_request      the same, when a patch changes what_to_fix.
-- Each function is patched in place behind its live md5 (migrations/baseline), two exact edits each: the length
-- test (not between 1 and 2000, now > 2000) and its error's words. Their grants, owner and every other line stay.
-- A missing what_to_fix, null, a number or a list is still refused (22023), as is one over 2000 characters.
--
-- == What it does not change ==
-- Every reader passes what_to_fix through as the text it is, '' included: public._revision_json and
-- list_course_feedback (the teacher's), student_submit._rec_revision, _rec_state and feedback (the student page),
-- and the student-submit edge function (feedback-routes.ts and rec-shape.ts copy any string as it is). None needs
-- a change; none is touched.
--
-- == What it does to existing rows ==
-- Nothing. Every note there has 1 to 2000 characters, which the new check also allows.
--
-- == What live holds (read-only, Dec 6) ==
--   both functions at the md5s below; the check as CHECK (((char_length(what_to_fix) >= 1) AND
--   (char_length(what_to_fix) <= 2000))); revision_request owned by postgres, as are both functions; PostgreSQL
--   17.6, ICU en-US; 42 revision requests, 36 open, none with a blank note.
--
-- == What applying it accepts ==
-- A teacher can return work for revision with no note, and change a note to empty, through any client, including
-- a straight call to the API. The app in teachers' browsers today never sends an empty note (it refuses one before
-- it sends), so nothing it does changes. Once an empty note is stored, the old check cannot come back until that
-- row has text again (the undo's header says how to check).
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns revision_request and
-- both functions; each function is the one live has (or, on a second run, as this file leaves it) and the only one
-- of its name; the check is live's (or, on a second run, this file's). Its last step checks everything came out as
-- written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone: nothing is sorted, printed or parsed. Version: the guard stops on anything but 17.
-- Search path: the file sets its own and each function keeps its own. The applying role: its ownership is checked;
-- no grant changes. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- revision_request, access exclusive, held to commit, for a moment: the check is dropped and added again, which
-- reads the table's few rows once. A save in flight is waited for up to five seconds; past that the file stops
-- with "lock timeout" and nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-06-revision-note-optional.md).
--   0. local-test/revision-note-optional-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/revision-note-optional-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named revision_note_optional.
--   3. local-test/revision-note-optional-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/, docs/schema.generated.sql and schema.sql in this pull request are as live will be after
--      the apply.
-- Then the app's change (the design branch's Return for Revision with no note) may be released.
-- Undo: local-test/revision-note-optional-undo.sql. PART 0 alone puts both functions back (an empty note is
-- refused again) and changes no row; the whole file also puts the old check back, which refuses while any note is
-- empty.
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
    _def  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.revision_request')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.return_for_revision(uuid,uuid,jsonb,uuid)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.set_revision_request(uuid,jsonb,uuid)')) is distinct from _me then
        raise exception 'Run this as the owner of revision_request and the two functions it patches (% is not). Nothing was changed.', current_user;
    end if;
    -- The two patched in place: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '0f3cc087f25815ba377919f68b870f36', '796642fa70d36b2ab3fbbae09c05adb2'),
            ('public.set_revision_request(uuid,jsonb,uuid)', '6f9fb14cc1c8ced04cca7e0302c40b13', '5b18fd3c6273ae89d9f2633a806fe679')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if (select count(*) from pg_proc where proname = 'return_for_revision') <> 1
       or (select count(*) from pg_proc where proname = 'set_revision_request') <> 1 then
        raise exception 'return_for_revision or set_revision_request is not one function. Nothing was changed.';
    end if;
    -- The table's check: live's (first run) or this file's (a second run).
    select pg_get_constraintdef(oid) into _def
      from pg_constraint
     where conrelid = to_regclass('public.revision_request') and conname = 'revision_request_what_to_fix_check';
    if _def is distinct from 'CHECK (((char_length(what_to_fix) >= 1) AND (char_length(what_to_fix) <= 2000)))'
       and _def is distinct from 'CHECK ((char_length(what_to_fix) <= 2000))' then
        raise exception 'revision_request_what_to_fix_check is not the check this file was written against (found %). Nothing was changed.', coalesce(_def, 'none: missing');
    end if;
end
$guard$;

-- == 2. The table: a note of 0 to 2000 characters ==
do $check$
begin
    if pg_get_constraintdef((select oid from pg_constraint where conrelid = 'public.revision_request'::regclass
                                and conname = 'revision_request_what_to_fix_check'))
       <> 'CHECK ((char_length(what_to_fix) <= 2000))' then
        alter table public.revision_request drop constraint revision_request_what_to_fix_check;
        alter table public.revision_request add constraint revision_request_what_to_fix_check
            check (char_length(what_to_fix) <= 2000);
    end if;
end
$check$;

-- == 3. The two functions: two exact edits each to the live definition ==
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
            ('public.return_for_revision(uuid,uuid,jsonb,uuid)', array[
                array['char_length(btrim(p_request->>''what_to_fix'')) not between 1 and 2000',
                      'char_length(btrim(p_request->>''what_to_fix'')) > 2000'],
                array['''what_to_fix must be 1 to 2000 characters''',
                      '''what_to_fix must be text of at most 2000 characters''']]),
            ('public.set_revision_request(uuid,jsonb,uuid)', array[
                array['char_length(btrim(p_patch->>''what_to_fix'')) not between 1 and 2000',
                      'char_length(btrim(p_patch->>''what_to_fix'')) > 2000'],
                array['''what_to_fix must be 1 to 2000 characters''',
                      '''what_to_fix must be text of at most 2000 characters''']])
        ) as v(fn, edits)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        if position('what_to_fix must be text of at most 2000 characters' in _def) > 0 then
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

-- == 4. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '796642fa70d36b2ab3fbbae09c05adb2'),
            ('public.set_revision_request(uuid,jsonb,uuid)', '5b18fd3c6273ae89d9f2633a806fe679')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        -- Run by a teacher and the service role, as before; never by a visitor.
        if not has_function_privilege('authenticated', _f.fn, 'execute')
           or not has_function_privilege('service_role', _f.fn, 'execute')
           or has_function_privilege('anon', _f.fn, 'execute') then
            _bad := _bad || format('grant: %s is not run by whom it was', _f.fn);
        end if;
    end loop;
    if (select pg_get_constraintdef(oid) from pg_constraint
         where conrelid = 'public.revision_request'::regclass and conname = 'revision_request_what_to_fix_check')
       is distinct from 'CHECK ((char_length(what_to_fix) <= 2000))' then
        _bad := _bad || 'the check revision_request_what_to_fix_check is not 0 to 2000 characters'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
