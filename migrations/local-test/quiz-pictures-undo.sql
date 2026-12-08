-- Undo for migrations/2026120804_quiz_pictures.sql (2026-12-08).
--
-- == PART 0, the stop (deletes nothing) ==
-- Takes start_quiz_picture_upload away from signed-in teachers: no new picture can be added (the app finds no such
-- function, lets the picture go, and the sync dot says a picture was dropped; the question then shows "The picture
-- can't be shown."). A picture already ready still opens for students, an upload
-- under way can still finish, and a removed picture's file is still deleted.
-- Run PART 0 alone (from "PART 0 begins" to "PART 0 ends").
--
-- == PART 1, the full removal: the rest of this file ==
-- Drops the two triggers, the four policies, the seventeen functions and the table. It stops with nothing changed
-- while quiz_picture holds a row (take the pictures off their questions, or delete the rows: each queues its file),
-- while a queued file is not yet gone from quiz-pictures, while the bucket holds a file, or if a function is neither
-- absent nor as the file left it. The bucket quiz-pictures is left, empty: a bucket is deleted through the Storage
-- API (the Supabase dashboard). Questions keep body.picture; with no row it names nothing and shows nothing.
--
-- Run whole, the file is PART 0 and PART 1 in one transaction. On a database where the file was never applied it
-- changes nothing; a second run changes nothing.

begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- PART 0 begins
do $stop$
begin
    if to_regprocedure('public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)') is not null then
        revoke execute on function public.start_quiz_picture_upload(uuid, uuid, text, text, integer, uuid) from authenticated;
    end if;
end
$stop$;
-- PART 0 ends

do $guard$
declare
    _f   record;
    _md5 text;
    _n   int;
begin
    for _f in select * from (values
        -- FINGERPRINTS-BEGIN undo
        ('public._quiz_picture_bucket()', '1cbb96831723870e73d8a40832a2cd74'),
        ('public._quiz_picture_max_bytes()', '4ddda914ff9adcfbf76477e207cc7dc7'),
        ('public._quiz_picture_path(uuid,uuid,uuid,text)', 'beedb8f04c87569ba6ce38491332da12'),
        ('fv_private.quiz_picture_path_parts(text)', 'dc9509168224d870893822041877bae5'),
        ('public._quiz_picture_object(text)', 'a5ce20ae0f89494c76291e5302de6c35'),
        ('public._quiz_picture_description(text)', '03214d0b4ef6750db83f3169b18ddebb'),
        ('public._quiz_picture_json(uuid)', 'fe9cc0c811e7428ad429e3d6bf863a56'),
        ('public._quiz_picture_sweep(uuid)', '1ec12d3f29a1a20aee87e4b23c78beb1'),
        ('public._quiz_picture_removed()', '753430c306d8a145ff4e5df697ed2642'),
        ('public._quiz_picture_unlinked()', 'f7e677d141e1b93a0273aeec38d6710c'),
        ('fv_private.quiz_picture_upload_allowed(text)', 'ee258b56699ae3b19d0c93d233d7d283'),
        ('fv_private.quiz_picture_read_allowed(text)', 'dc57584437c2c38897154b93d8dc7db4'),
        ('public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', '40c40a958de8826cbc3d1d2e4a245eff'),
        ('public.finish_quiz_picture_upload(uuid,uuid)', '9ed0f4d2dff942ce43e4b84e3b6060e9'),
        ('public.set_quiz_picture_description(uuid,text,uuid)', 'e230bc5df2b04a64876d573d1835b238'),
        ('public.list_quiz_pictures(uuid)', '506b00d5f466cfdf2ce876fc010e9cb8'),
        ('student_submit.quiz_picture(text,uuid,uuid,uuid,text)', '08685ffe3dec6e7c8ad3e5c71859e61f')
        -- FINGERPRINTS-END
    ) as v(fn, now) loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 is not null and _md5 is distinct from _f.now then
            raise exception '% is neither absent nor this file''s definition (md5 %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if to_regclass('public.quiz_picture') is not null then
        select count(*) into _n from public.quiz_picture;
        if _n > 0 then
            raise exception 'quiz_picture still holds % picture(s): take them off first (each removal queues its file). Nothing was changed.', _n;
        end if;
    end if;
    select count(*) into _n from public.submission_file_removal where bucket = 'quiz-pictures' and not done;
    if _n > 0 then
        raise exception '% queued picture file(s) are not yet gone from storage: let the worker finish (a few minutes). Nothing was changed.', _n;
    end if;
    select count(*) into _n from storage.objects where bucket_id = 'quiz-pictures';
    if _n > 0 then
        raise exception 'the bucket quiz-pictures still holds % file(s). Nothing was changed.', _n;
    end if;
end
$guard$;

drop policy if exists fv_quiz_pictures_read on storage.objects;
drop policy if exists fv_quiz_pictures_upload on storage.objects;
drop policy if exists fv_quiz_pictures_teachers_only on storage.objects;
drop policy if exists fv_quiz_pictures_fence on storage.objects;
drop trigger if exists quiz_question_picture on public.quiz_question;
drop table if exists public.quiz_picture;
drop function if exists student_submit.quiz_picture(text, uuid, uuid, uuid, text);
drop function if exists public.list_quiz_pictures(uuid);
drop function if exists public.set_quiz_picture_description(uuid, text, uuid);
drop function if exists public.finish_quiz_picture_upload(uuid, uuid);
drop function if exists public.start_quiz_picture_upload(uuid, uuid, text, text, integer, uuid);
drop function if exists public._quiz_picture_unlinked();
drop function if exists public._quiz_picture_removed();
drop function if exists fv_private.quiz_picture_read_allowed(text);
drop function if exists fv_private.quiz_picture_upload_allowed(text);
drop function if exists public._quiz_picture_sweep(uuid);
drop function if exists public._quiz_picture_json(uuid);
drop function if exists public._quiz_picture_description(text);
drop function if exists public._quiz_picture_object(text);
drop function if exists fv_private.quiz_picture_path_parts(text);
drop function if exists public._quiz_picture_path(uuid, uuid, uuid, text);
drop function if exists public._quiz_picture_max_bytes();
drop function if exists public._quiz_picture_bucket();

commit;
