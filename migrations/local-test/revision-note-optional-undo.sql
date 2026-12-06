-- Undo for migrations/2026120601_revision_note_optional.sql (2026-12-06). Not applied anywhere but a throwaway
-- database.
--
-- == Which lever: PART 0 first ==
-- PART 0 changes no row: it puts return_for_revision and set_revision_request back word for word as live had them
-- before the file (each edit reversed, then checked against live's md5), so an empty What to Fix is refused again.
-- Notes already stored empty stay empty and still show (as no note). PART 1 puts the table's old check back (1 to
-- 2000 characters), which cannot hold while any note is empty.
--
-- Order with the app: the app that sends an empty note must be gone from teachers' browsers first. After PART 0 its
-- Return for Revision with no note is refused and dead-lettered in the teacher's outbox (the sync dot shows it).
--
-- == PART 0, the stop that changes no row (recommended) ==
-- Run PART 0 alone (from "PART 0 begins" to "PART 0 ends"). On a database without the file it changes nothing; a
-- second run changes nothing.
--
-- == PART 1, the old check: the rest of this file ==
-- Needs PART 0 first (run whole, the file is PART 0 and then PART 1; alone, it stops if PART 0 has not run). It
-- stops with nothing changed while any note is empty. To see how many there are, read-only:
--     select count(*) from public.revision_request where char_length(what_to_fix) = 0;
-- Such a row can take the old check again only once it has a note, which changes what that student sees: a decision
-- for the owner, never part of this file. It locks revision_request (access exclusive, held to commit) before it
-- counts, so nothing is written between the count and the check; a save waits for it, or it gives up after five
-- seconds with nothing changed. On a database where the file was never applied it changes nothing; a second run
-- changes nothing.

-- PART 0 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
    -- function, the file's text (taken out), live's text (put back): the file's edits, reversed
    _edits text[][] := array[
        array['public.return_for_revision(uuid,uuid,jsonb,uuid)',
              $a$char_length(btrim(p_request->>'what_to_fix')) > 2000$a$,
              $a$char_length(btrim(p_request->>'what_to_fix')) not between 1 and 2000$a$],
        array['public.return_for_revision(uuid,uuid,jsonb,uuid)',
              $a$'what_to_fix must be text of at most 2000 characters'$a$,
              $a$'what_to_fix must be 1 to 2000 characters'$a$],
        array['public.set_revision_request(uuid,jsonb,uuid)',
              $a$char_length(btrim(p_patch->>'what_to_fix')) > 2000$a$,
              $a$char_length(btrim(p_patch->>'what_to_fix')) not between 1 and 2000$a$],
        array['public.set_revision_request(uuid,jsonb,uuid)',
              $a$'what_to_fix must be text of at most 2000 characters'$a$,
              $a$'what_to_fix must be 1 to 2000 characters'$a$]
    ];
    _f    record;
    _md5  text;
    _def  text;
    _hits int;
    i     int;
begin
    -- Each function: as the file left it (put back), or as live had it (nothing to do).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '0f3cc087f25815ba377919f68b870f36', '796642fa70d36b2ab3fbbae09c05adb2'),
            ('public.set_revision_request(uuid,jsonb,uuid)', '6f9fb14cc1c8ced04cca7e0302c40b13', '5b18fd3c6273ae89d9f2633a806fe679')
            -- FINGERPRINTS-END
        ) as v(fn, live, file)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 = _f.live then
            continue;
        end if;
        if _md5 <> _f.file then
            raise exception '% is neither live''s definition nor the file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
        if (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from (select oid from pg_roles where rolname = current_user) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
        _def := pg_get_functiondef(to_regprocedure(_f.fn));
        for i in 1 .. array_length(_edits, 1) loop
            continue when _edits[i][1] <> _f.fn;
            _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
            if _hits <> 1 then
                raise exception '% has % matches for "%", expected 1. Nothing was changed.', _f.fn, _hits, _edits[i][2];
            end if;
            _def := replace(_def, _edits[i][2], _edits[i][3]);
        end loop;
        execute _def;
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 <> _f.live then
            raise exception '% did not come back as live had it (md5 %, not %). Nothing was changed.', _f.fn, _md5, _f.live;
        end if;
    end loop;
end
$stop$;
commit;
-- PART 0 ends

-- PART 1 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.revision_request in access exclusive mode;

do $full$
declare
    _def text;
    _n   bigint;
begin
    -- PART 0 first: both functions as live had them.
    if exists (select 1 from (values
                   -- FINGERPRINTS-BEGIN undo-live
                   ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '0f3cc087f25815ba377919f68b870f36'),
                   ('public.set_revision_request(uuid,jsonb,uuid)', '6f9fb14cc1c8ced04cca7e0302c40b13')
                   -- FINGERPRINTS-END
               ) as v(fn, live)
                where md5(pg_get_functiondef(to_regprocedure(v.fn))) is distinct from v.live) then
        raise exception 'Run PART 0 first: a function is not as live had it before the file. Nothing was changed.';
    end if;
    select pg_get_constraintdef(oid) into _def
      from pg_constraint where conrelid = 'public.revision_request'::regclass and conname = 'revision_request_what_to_fix_check';
    if _def = 'CHECK (((char_length(what_to_fix) >= 1) AND (char_length(what_to_fix) <= 2000)))' then
        return;  -- the file was never applied, or this already ran
    end if;
    if _def is distinct from 'CHECK ((char_length(what_to_fix) <= 2000))' then
        raise exception 'revision_request_what_to_fix_check is not the file''s (found %). Nothing was changed.', coalesce(_def, 'none: missing');
    end if;
    select count(*) into _n from public.revision_request where char_length(what_to_fix) = 0;
    if _n > 0 then
        raise exception '% revision request(s) have an empty note, which the old check refuses. Nothing was changed.', _n;
    end if;
    alter table public.revision_request drop constraint revision_request_what_to_fix_check;
    alter table public.revision_request add constraint revision_request_what_to_fix_check
        check (char_length(what_to_fix) between 1 and 2000);
end
$full$;
commit;
-- PART 1 ends
