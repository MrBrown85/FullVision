-- Undo for migrations/2026120701_card_session_until_log_out.sql (2026-12-07). Not applied anywhere but a throwaway
-- database.
--
-- It puts _device_session, verify_card and _card_lookup back word for word as live had them before the file (each
-- edit reversed, then checked against live's md5), gives every session with no end the next midnight in the time
-- zone of the first class it opened (or now, for a session with no class left, which the next card scan deletes),
-- and makes device_session.expires_at not null again. It deletes nothing. Students signed in stay signed in until
-- that midnight.
--
-- Order with the app: the student page in the same pull request reads a session with an end, so it may stay. The
-- page before it signs out after 15 idle minutes again only if it is released again.
--
-- On a database where the file was never applied it changes nothing; a second run changes nothing. One transaction:
-- all or nothing.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $undo$
declare
    -- function, the file's text (taken out), live's text (put back): the file's edits, reversed
    _edits text[][] := array[
        array['student_submit._device_session(text)',
              'and (d.expires_at is null or d.expires_at > now());',
              'and d.expires_at > now();'],
        array['student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)',
              $a$_ends := null;  -- no end: a card's session lasts until Log Out (2026120701)$a$,
              '_ends := _midnight(_course.timezone);'],
        array['student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)',
              'elsif _session.expires_at is not null then  -- a session from before 2026120701 loses its end',
              'elsif _ends < _session.expires_at then'],
        array['student_submit._card_lookup(text,text,text)',
              'empty: sessions past an end (none has one since 2026120701), and log rows',
              'empty: sessions past their midnight, and log rows'],
        array['student_submit._card_lookup(text,text,text)',
              $a$delete from device_session where expires_at < now();
    -- A session has no end (2026120701). One scan in fifty also deletes the
    -- sessions none of whose cards opens any more: each stopped (reprinted
    -- or turned off) or more than a day past its last day. The UTC day less
    -- one, so no class is still on its card's last day anywhere.
    if random() < 0.02 then
        delete from device_session d
         where not exists (select 1 from device_session_enrollment x
                             join student_card k on k.id = x.card_id
                            where x.session_id = d.id and k.stopped_at is null
                              and k.works_until >= (now() at time zone 'UTC')::date - 1);
    end if;$a$,
              'delete from device_session where expires_at < now();']
    ];
    _f    record;
    _md5  text;
    _def  text;
    _hits int;
    i     int;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('student_submit._device_session(text)', '86d4747f0dd055fa4a61945046ca64d3', 'f3ad74df476d323788b324739fea6aa7'),
            ('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', 'b08667fa6b3986c883e8250aa6289da2', '74941e17ae9e0e84fa109e7e30a1617f'),
            ('student_submit._card_lookup(text,text,text)', 'b35a926e60a39330f8851d368acec7e6', 'aa8e522d1d61d8acfe921fb798bb9792')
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
$undo$;

lock table student_submit.device_session in access exclusive mode;

-- Every session with no end: the next midnight of the first class it opened, as verify_card gave one.
update student_submit.device_session d
   set expires_at = coalesce((select student_submit._midnight(c.timezone)
                                from student_submit.device_session_enrollment x
                                join public.enrollment e on e.id = x.enrollment_id
                                join public.course c on c.id = e.course_id
                               where x.session_id = d.id
                               order by x.added_at, x.enrollment_id
                               limit 1), now())
 where d.expires_at is null;

alter table student_submit.device_session alter column expires_at set not null;

commit;
