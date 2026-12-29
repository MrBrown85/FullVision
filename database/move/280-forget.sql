-- What is deleted for good on the new side goes for good from today's too, with the clock running or stopped. Each such delete
-- is noted as it is made (fv_move.forgotten, 010-class.sql), and today's row of the same id is then deleted with today's own triggers on, so
-- all that hangs on it goes with it and its stored files are queued as today's own deletes queue them. Only what is noted is
-- deleted: a row that is merely missing on the new side may be a late save still to come over.

-- What today keeps each in, those that hold others first. What hangs on one of these goes with it.
create or replace function fv_move.kept_in() returns table (thing text, kept text, place integer)
language sql immutable set search_path = '' as $$
    select x.* from unnest(
        array['class',  'student',    'assessment', 'rubric', 'form',          'bulletin', 'followup',    'observation', 'handin',
              'file',            'file',                'file',         'take',           'team'],
        array['course', 'enrollment', 'assessment', 'rubric', 'questionnaire', 'bulletin', 'observation', 'observation', 'submission',
              'submission_file', 'assessment_resource', 'quiz_picture', 'recording_take', 'assessment_team'])
        with ordinality x (thing, kept, place)
$$;

create or replace function fv_move.note_forgotten() returns trigger
language plpgsql set search_path = '' as $$
declare
    _class uuid := case tg_table_name when 'class' then old.id else (to_jsonb(old)->>'class_id')::uuid end;
begin
    -- What goes with its class needs no note of its own.
    if tg_table_name <> 'class' and _class is not null and not exists (select 1 from fv.class where id = _class) then return null; end if;
    insert into fv_move.forgotten (thing, id, class_id) values (tg_table_name, old.id, _class)
        on conflict (thing, id) do update set noted_at = now(), done_at = null;
    return null;
end;
$$;
do $$
declare
    _thing text;
begin
    for _thing in select distinct k.thing from fv_move.kept_in() k union all values ('recording_part'), ('person') loop
        execute format('create or replace trigger forgotten after delete on fv.%I for each row execute function fv_move.note_forgotten()', _thing);
    end loop;
end $$;

-- What was deleted for good before there were notes, while the clock was stopped: both sides had it when they were last made the
-- same (fv_move.agreed), and the new side has no such row now. Without a note the clock would bring it back.
do $$
declare
    _thing text;
begin
    for _thing in select distinct k.thing from fv_move.kept_in() k where k.thing <> 'class' union all values ('person') loop
        execute format('insert into fv_move.forgotten (thing, id, class_id)
                        select distinct %1$L, a.id, case when %1$L <> ''person'' then a.class_id end from fv_move.agreed a
                         where a.thing = %1$L and not exists (select 1 from fv.%1$I n where n.id = a.id)
                            on conflict (thing, id) do update set noted_at = now(), done_at = null', _thing);
    end loop;
end $$;

-- What today keeps once for several students, made ready for one of them to go: today's own deletes would take it from the others.
create or replace function fv_move.forget_shared(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _who uuid[] := array(select f.id from fv_move.forgotten f where f.thing = 'student' and f.class_id = p_class and f.done_at is null
                                                                and not exists (select 1 from fv.student s where s.id = f.id));
begin
    -- A group goes with whoever started it. It is the longest member's from here, one still in it first; with nobody else ever in it, it goes.
    update public.assessment_team t set started_by = n.enrollment_id
      from (select distinct on (m.team_id) m.team_id, m.enrollment_id from public.assessment_team_member m
             where m.course_id = p_class and m.enrollment_id <> all (_who) order by m.team_id, m.left_at is not null, m.joined_at, m.id) n
     where n.team_id = t.id and t.course_id = p_class and t.started_by = any (_who);
    update public.assessment_team t set synced = (select jsonb_agg(x.id order by x.at) from jsonb_array_elements(t.synced) with ordinality x (id, at) where x.id #>> '{}' <> all (_who::text[]))
     where t.course_id = p_class and exists (select 1 from unnest(_who) w where strpos(t.synced::text, w::text) > 0);

    -- An observation of several students is one for each on the new side (100-note.sql). The others' get rows of their own, as the copy
    -- back gives them (240-back-note.sql), with what followed and the reports that quote it.
    drop table if exists pg_temp.others;
    create temp table others on commit drop as
        select o.id as old, n.id, n.student_id from fv_move.forgotten f join public.observation o on o.id = f.id
          join public.observation_student s on s.observation_id = o.id
          join fv.observation n on n.id = fv_move.slot('observation', o.id::text, s.enrollment_id::text) and n.student_id = s.enrollment_id and n.gone_at is null
         where f.thing = 'observation' and f.class_id = p_class and f.done_at is null and not exists (select 1 from fv.observation x where x.id = f.id);
    insert into public.observation (id, course_id, body, sentiment, context_type, assessment_id, created_at, updated_at, dims, level, template_id)
    select x.id, o.course_id, o.body, o.sentiment, o.context_type, o.assessment_id, o.created_at, o.updated_at, o.dims, o.level, o.template_id
      from pg_temp.others x join public.observation o on o.id = x.old on conflict do nothing;
    insert into public.observation_student (observation_id, enrollment_id) select id, student_id from pg_temp.others on conflict do nothing;
    insert into public.observation_tag (observation_id, tag_id)
    select x.id, g.tag_id from pg_temp.others x join public.observation_tag g on g.observation_id = x.old on conflict do nothing;
    insert into public.observation_custom_tag (observation_id, custom_tag_id)
    select x.id, g.custom_tag_id from pg_temp.others x join public.observation_custom_tag g on g.observation_id = x.old on conflict do nothing;
    insert into public.observation (id, course_id, body, created_at, updated_at, follow_up_of, follow_up_kind)
    select n.id, u.course_id, u.body, u.created_at, u.updated_at, x.id, u.follow_up_kind from pg_temp.others x join public.observation u on u.follow_up_of = x.old
      join fv.followup n on n.id = fv_move.slot('followup', u.id::text, x.student_id::text) and n.gone_at is null on conflict do nothing;
    insert into public.term_rating_observation (term_rating_id, observation_id)
    select q.term_rating_id, x.id from pg_temp.others x join public.term_rating_observation q on q.observation_id = x.old
      join public.term_rating t on t.id = q.term_rating_id and t.enrollment_id = x.student_id on conflict do nothing;
    drop table pg_temp.others;
end;
$$;

-- Deletes from today's side what was noted in one class, and the people in no class any more.
create or replace function fv_move.forget(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _k record;
begin
    perform fv_move.forget_shared(p_class);
    for _k in select * from fv_move.kept_in() order by place loop
        -- There again, as after a class was moved afresh: then it wasn't for good.
        execute format('delete from fv_move.forgotten f using fv.%1$I n where f.thing = %1$L and f.class_id = $1 and f.done_at is null and n.id = f.id', _k.thing) using p_class;
        execute format('delete from public.%2$I t using fv_move.forgotten f where f.thing = %1$L and f.class_id = $1 and f.done_at is null and t.id = f.id',
                       _k.thing, _k.kept) using p_class;
    end loop;
    -- A part whose sound is still in work handed in is only taken out, as today's own delete does: today deletes it with that work.
    with part as (
        select p.id, exists (select 1 from fv.file h where h.stored_as = coalesce(p.file_id, p.id)) as is_in from public.recording_part p
          join fv_move.forgotten f on f.thing = 'recording_part' and f.id = p.id and f.class_id = p_class and f.done_at is null),
    out as (update public.recording_part t set removed_at = coalesce(t.removed_at, now()) from part p where p.id = t.id and p.is_in)
    delete from public.recording_part t using part p where p.id = t.id and not p.is_in;
    -- What a student recorded for work someone else handed in, and their name on others' parts of it, as fv.sound_forget does.
    with who as (select f.id::text as id from fv_move.forgotten f where f.thing = 'student' and f.class_id = p_class and f.done_at is null),
    left_ as (
        select r.submission_id, jsonb_agg(jsonb_set(x.part, '{speakers}', coalesce(x.part->'speakers', '[]') - array(select id from who)) order by x.at)
                                    filter (where x.part->>'by' is null or x.part->>'by' not in (select id from who)) as parts
          from public.submission_recording r cross join lateral jsonb_array_elements(r.parts) with ordinality x (part, at)
         where r.course_id = p_class and exists (select 1 from who where strpos(r.parts::text, who.id) > 0) group by 1),
    kept as (update public.submission_recording r set parts = l.parts from left_ l where l.submission_id = r.submission_id and l.parts is not null)
    delete from public.submission_recording r using left_ l where l.submission_id = r.submission_id and l.parts is null;
    -- And the fingerprints of all that went (125-take.sql).
    if exists (select 1 from fv_move.forgotten where class_id = p_class and done_at is null) then
        delete from fv_move.agreed a where a.class_id = p_class and not exists (select 1 from fv_move.things_of(p_class) n where (n.thing, n.id) = (a.thing, a.id));
    end if;
    update fv_move.forgotten set done_at = now() where class_id = p_class and done_at is null;

    -- As today's own delete does, a person stays while they have a place in any class. One brought over in the moment they were
    -- deleted, with no place, goes again.
    delete from fv.person p using fv_move.forgotten f where f.thing = 'person' and p.id = f.id and not exists (select 1 from fv.student s where s.person_id = p.id);
    delete from fv_move.forgotten f using fv.student s where f.thing = 'person' and f.done_at is null and s.person_id = f.id;
    delete from public.student t using fv_move.forgotten f
     where f.thing = 'person' and f.done_at is null and t.id = f.id and not exists (select 1 from public.enrollment e where e.student_id = t.id);
    update fv_move.forgotten f set done_at = now() where f.thing = 'person' and f.done_at is null and not exists (select 1 from public.student t where t.id = f.id);
end;
$$;

-- What a device deletes for good in today's app is deleted for good here: it was on both sides, is deleted here too by now
-- (fv_move.take), and today's side has it no more.
create or replace function fv_move.forget_here(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _change fv.change;
    _thing  text;
    _ids    uuid[];
begin
    _change.class_id := p_class;
    foreach _thing in array array['student', 'assessment', 'rubric'] loop
        execute format('select array_agg(n.id) from fv.%1$I n join fv_move.agreed a on (a.class_id, a.thing, a.id) = (n.class_id, %1$L, n.id)
                         where n.class_id = $1 and n.gone_at is not null and not exists (select 1 from public.%2$I t where t.id = n.id)',
                       _thing, case _thing when 'student' then 'enrollment' else _thing end) into _ids using p_class;
        perform case _thing when 'student' then fv.student_forget(_change, i) else fv.thing_forget(_change, _thing, i) end from unnest(_ids) i;
    end loop;
end;
$$;

-- The stored files of today's that no row names on the new side any more: each old file and its new one are matched in
-- fv_move.to_send. Queued for today's own removal worker, which takes them from storage and asks again until they are gone.
create or replace function fv_move.forget_files() returns void
language sql set search_path = '' as $$
    with gone as (
        delete from fv_move.to_send t
         where not exists (select 1 from fv.file f where f.id = fv_move.file_of(t.name) or f.stored_as = fv_move.file_of(t.name))
           and not exists (select 1 from fv.recording_part p where coalesce(p.plays, p.id) = fv_move.file_of(t.name))
           -- A class taken out to be moved afresh has no files either, and none of it was deleted.
           and (exists (select 1 from fv.class c where c.id = t.class_id) or exists (select 1 from fv_move.forgotten f where f.thing = 'class' and f.id = t.class_id))
           -- Its row first, or the worker would find the file still named.
           and not exists (select 1 from fv_move.forgotten f where f.class_id = t.class_id and f.done_at is null)
        returning t.bucket, t.path, t.class_id)
    insert into public.submission_file_removal as r (bucket, path, course_id, reason, link_dies_at)
    select g.bucket, g.path, g.class_id, 'row_deleted', now() from gone g
     where exists (select 1 from storage.objects o where (o.bucket_id, o.name) = (g.bucket, g.path))
        on conflict (bucket, path) do update set done = false, removed_at = null, tries = 0, last_try_at = null, queued_at = now() where r.done;
$$;

-- Run by the clock on its own, so it goes on after fv_move.keep_all has stopped: `call fv_move.forget_all()`. Each class is kept
-- before the next is begun, and one with trouble stops no other. What could not be deleted stays noted for the next run, and
-- fails this one, so the clock's own record says so. A procedure that keeps as it goes can have no search_path of its own.
create or replace procedure fv_move.forget_all()
language plpgsql as $$
declare
    _c     record;
    _wrong text;
    -- What is deleted while this runs is for the next run.
    _to_do uuid[] := array(select id from fv_move.forgotten where done_at is null);
begin
    -- As the clock does, and after it has stopped: an account is closed, and kept after all, on today's teacher.
    update fv.teacher n set gone_at = t.deleted_at from public.teacher t where t.id = n.id and t.deleted_at is distinct from n.gone_at;
    commit;
    for _c in select distinct class_id from fv_move.forgotten where done_at is null order by class_id loop
        begin
            perform 1 from fv.class_log where class_id = _c.class_id for update;
            if exists (select 1 from public.course where id = _c.class_id) then perform fv_move.hold_today(_c.class_id); end if;
            perform fv_move.forget(_c.class_id);
        exception when others then
            _wrong := concat_ws(', ', _wrong, coalesce(_c.class_id::text, 'people') || ' ' || sqlstate);
        end;
        commit;
    end loop;
    perform fv_move.forget_files();
    -- Sentences today's app offered from a report, with the student's name, kept with the teacher's choices as each class moved.
    delete from fv.preference p where p.key like 'gb-bank-offer-%' and not exists (select 1 from fv.student s where s.id::text = substr(p.key, 15, 36));
    commit;
    select concat_ws(', ', _wrong, string_agg(count || ' ' || thing, ', ')) into _wrong
      from (select thing, count(*) from fv_move.forgotten where done_at is null and id = any (_to_do) group by thing) x;
    if _wrong <> '' then raise exception 'still on today''s side: %', _wrong; end if;
end;
$$;
