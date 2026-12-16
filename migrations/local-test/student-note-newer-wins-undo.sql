-- The undo for ../2026121606_student_note_newer_wins.sql (2026-12-16). Not applied anywhere but a throwaway database.
--
-- Drops set_student_note and the table note_state. It deletes only note_state's rows, which hold a time for each
-- student and no words; no note row is touched. upsert_note and delete_note were never changed. ../2026121606 applies
-- again after it.
--
-- ONLY WHILE THE RELEASED APP DOES NOT CALL set_student_note: the app with step 5c saves a note through it alone, and
-- with the function gone each note save is refused and shows on the sync dot. There is no faster stop: the function
-- is new, so nothing older can be put back in its place.
--
-- It stops with nothing changed unless: the server is PostgreSQL 17; set_student_note is 2026121606's function or
-- not there; the running role owns what it drops. On a database without 2026121606 it changes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This undo was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.set_student_note(uuid,text,uuid,bigint)', '4f3efdfd479f737483ec2da64e9719bc')
            -- FINGERPRINTS-END
        ) as v(fn, file)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 is not null and _md5 <> _f.file then
            raise exception '% is not as 2026121606 left it (found %, expected %): something changed it since. Nothing was changed.', _f.fn, _md5, _f.file;
        end if;
        if _md5 is not null and (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
    end loop;
    if to_regclass('public.note_state') is not null
       and (select relowner from pg_class where oid = to_regclass('public.note_state')) is distinct from _me then
        raise exception 'Run this as the owner of note_state (% is not). Nothing was changed.', current_user;
    end if;
end
$guard$;

drop function if exists public.set_student_note(uuid, text, uuid, bigint);
drop table if exists public.note_state;

do $final$
begin
    if to_regprocedure('public.set_student_note(uuid,text,uuid,bigint)') is not null or to_regclass('public.note_state') is not null then
        raise exception 'Not as before 2026121606: the function or the table is still there. Nothing was changed.';
    end if;
end
$final$;

notify pgrst, 'reload schema';

commit;
