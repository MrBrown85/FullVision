-- After the switch, for a month: what a device still sends to today's tables is brought over, and what is made on the new side is
-- copied back, so going back loses nothing. fv_move.keep does both for whichever classes need it, and is run by the clock.
create table if not exists fv_move.watch (
    class_id uuid primary key,
    seen     jsonb,          -- how far today's side had come when it was last brought over (today_at)
    sent     bigint not null default 0,   -- the new side's number that was last copied back
    looked_at timestamptz,   -- when it was last looked through whole
    trouble  text            -- why the last go failed; null: it did not
);
alter table fv_move.watch add column if not exists kept_at timestamptz;   -- when both sides were last made the same
-- With the clock stopped (295-late-alone.sql): since when what is known by another id is kept, how far the rest had come, and when
-- something was last found.
alter table fv_move.watch add column if not exists known_at timestamptz, add column if not exists seen_more jsonb, add column if not exists found_at timestamptz;

-- How far today's side of a class has come: a save from a device moves this. The class's own two times, and what is saved
-- without moving either: bulletins, work handed in, what is written on it, handouts, forms, questions asked, and a Return.
create or replace function fv_move.today_at(p_class uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_array(gradebook_updated_at, student_records_updated_at,
        (select jsonb_build_array(count(*), max(b.updated_at)) from public.bulletin b where b.course_id = p_class),
        (select jsonb_build_array(count(*), max(s.updated_at)) from public.submission s where s.course_id = p_class),
        (select jsonb_build_array(count(*), sum(f.rotation)) from public.submission_file f join public.submission s on s.id = f.submission_id where s.course_id = p_class),
        (select jsonb_build_array(count(*), max(m.working_at)) from public.markup m where m.course_id = p_class),
        (select max(w.working_at) from public.writing_comments w join public.submission s on s.id = w.submission_id where s.course_id = p_class),
        (select max(r.updated_at) from public.recording_comments r join public.submission s on s.id = r.submission_id where s.course_id = p_class),
        (select jsonb_build_array(count(*), max(r.updated_at)) from public.assessment_resource r where r.course_id = p_class),
        (select jsonb_build_array(count(*), max(q.updated_at)) from public.questionnaire q where q.course_id = p_class),
        (select jsonb_build_array(count(*), max(q.updated_at)) from public.question q join public.questionnaire f on f.id = q.questionnaire_id where f.course_id = p_class),
        (select max(f.updated_at) from public.feedback_reflection f where f.course_id = p_class),
        (select max(g.return_changed_at) from public.grade_return g join public.assessment a on a.id = g.assessment_id where a.course_id = p_class))
      from public.course_sync_cursor where course_id = p_class
$$;

-- Holds what is saved on today's side without the class's own row, so a save there waits until this class is kept.
create or replace function fv_move.hold_today(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into public.course_sync_cursor (course_id) values (p_class) on conflict do nothing;
    select 1 from public.course_sync_cursor where course_id = p_class for update;
    select 1 from public.bulletin where course_id = p_class for no key update;
    select 1 from public.submission where course_id = p_class for no key update;
    select 1 from public.submission_file f where f.submission_id in (select id from public.submission where course_id = p_class) for no key update;
    select 1 from public.markup where course_id = p_class for no key update;
    select 1 from public.writing_comments w where w.submission_id in (select id from public.submission where course_id = p_class) for no key update;
    select 1 from public.recording_comments r where r.submission_id in (select id from public.submission where course_id = p_class) for no key update;
    select 1 from public.assessment_resource where course_id = p_class for no key update;
    select 1 from public.questionnaire where course_id = p_class for no key update;
    select 1 from public.question q where q.questionnaire_id in (select id from public.questionnaire where course_id = p_class) for no key update;
    select 1 from public.feedback_reflection where course_id = p_class for no key update;
$$;

-- One class, whole, back to today's tables, in one transaction. A place of a teacher's own is a class here too.
create or replace function fv_move.back(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _held text := current_setting('session_replication_role');
begin
    if not exists (select 1 from fv.class where id = p_class) then raise exception 'this class is not on the new side'; end if;
    -- As a statement: Supabase lets its postgres, which is no superuser, set this only so, and refuses it through set_config.
    set local session_replication_role = replica;
    if exists (select 1 from fv.teacher where id = p_class) then
        perform fv_move.back_own(p_class);
    else
        -- Their own things first: an observation names the starter it began with.
        perform fv_move.back_own(fv_move.owner(p_class));
        perform fv_move.back_class(p_class), fv_move.back_map(p_class), fv_move.back_students(p_class), fv_move.back_work(p_class);
        perform fv_move.back_quizzes(p_class), fv_move.back_marks(p_class), fv_move.back_handins(p_class), fv_move.back_handouts(p_class);
        perform fv_move.back_markups(p_class), fv_move.back_returns(p_class), fv_move.back_notes(p_class), fv_move.back_forms(p_class);
        perform fv_move.back_bulletins(p_class), fv_move.back_reports(p_class), fv_move.back_under_way(p_class), fv_move.back_gone(p_class);
    end if;
    perform fv_move.settle();
    execute format('set local session_replication_role = %I', _held);
end;
$$;

-- What is late first, then the copy back, which would put the old over it. A device that saves meanwhile, on either side, waits
-- for this to finish, so nothing falls between.
create or replace function fv_move.keep_one(p_class uuid, p_whole boolean) returns void
language plpgsql set search_path = '' as $$
declare
    _w    fv_move.watch;
    _own  boolean := exists (select 1 from public.teacher where id = p_class);
    _new  boolean;   -- something was made on the new side since
    _back boolean;
    _now  jsonb;
    _got  jsonb;
begin
    insert into fv_move.watch (class_id) values (p_class) on conflict do nothing;
    select * into _w from fv_move.watch where class_id = p_class for update;
    _new := _w.sent is distinct from (select number from fv.class_log where class_id = p_class for update);
    _back := p_whole or _new;
    if _own or exists (select 1 from public.course where id = p_class) then
        if not _own then
            perform fv_move.hold_today(p_class);
            -- Before anything is brought over, or it would come back from today's side.
            perform fv_move.forget(p_class);
        end if;
        _now := fv_move.today_at(p_class);
        if _back or _w.seen is distinct from _now then
            begin
                if _own then
                    if fv_move.late_own(p_class) = 0 then raise exception using errcode = 'FV002'; end if;
                else
                    _got := fv_move.late(p_class);
                    -- Nothing was late: leave no trace of having looked.
                    if (_got->>'marks')::integer + (_got->>'reports')::integer + (_got->>'things')::integer = 0
                       and not exists (select 1 from fv.mark_return where class_id = p_class and number = fv_move.turn(p_class)) then raise exception using errcode = 'FV002'; end if;
                end if;
                _back := true;
            exception when sqlstate 'FV002' then null;
            end;
        end if;
    end if;
    if _back then
        if _now is not null and not _own then perform fv_move.forget_here(p_class); end if;
        perform fv_move.back(p_class);
        perform fv_move.agree(p_class);
        if not _own then perform fv_move.agree(fv_move.owner(p_class)); end if;
        -- Today's apps load a class again only when its number moved, and take a move under their own name for their own save.
        if _new then
            update public.course_sync_cursor s set version = version + 1, last_client = null
             where s.course_id = p_class or exists (select 1 from fv.starter n where n.class_id = p_class and n.number > _w.sent)
                                            and exists (select 1 from public.course c where c.id = s.course_id and c.teacher_id = p_class);
        end if;
        _now := fv_move.today_at(p_class);
    end if;
    update fv_move.watch set seen = _now, sent = (select number from fv.class_log where class_id = p_class), trouble = null, kept_at = now(),
                             looked_at = case when p_whole then now() else looked_at end where class_id = p_class;
end;
$$;

-- Run by the clock: `call fv_move.keep_all()`. Each class is kept before the next is begun, so a save never waits for more than its
-- own class. A class with trouble stops no other; what is wrong is kept in fv_move.watch, with no one's words in it.
-- A procedure that keeps as it goes can have no search_path of its own, so every name here says its schema.
drop function if exists fv_move.keep();
create or replace procedure fv_move.keep_all()
language plpgsql as $$
declare
    _c record;
begin
    -- Delete My Account marks today's teacher, and signing in again within 30 days takes that back.
    update fv.teacher n set gone_at = t.deleted_at from public.teacher t where t.id = n.id and t.deleted_at is distinct from n.gone_at;
    commit;
    for _c in
        select l.class_id, coalesce(w.looked_at < now() - interval '1 hour', true) as is_whole from fv.class_log l left join fv_move.watch w using (class_id)
         where not fv.class_is_over(l.class_id) and (w.class_id is null or w.sent is distinct from l.number or w.seen is distinct from fv_move.today_at(l.class_id)
            or coalesce(w.looked_at < now() - interval '1 hour', true))
         order by w.looked_at nulls first
    loop
        -- Held until this class is kept. Someone else has it: they are doing the rest.
        if not pg_try_advisory_xact_lock(hashtext('fv_move.keep')) then exit; end if;
        begin
            perform fv_move.keep_one(_c.class_id, _c.is_whole);
        exception when others then
            insert into fv_move.watch as w (class_id, trouble) values (_c.class_id, sqlstate || case when sqlstate = 'P0001' then ' ' || sqlerrm else '' end)
                on conflict (class_id) do update set trouble = excluded.trouble;
        end;
        commit;
    end loop;
end;
$$;
