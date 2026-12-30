-- What a teacher changes in today's app after a class moved. The copy back leaves both sides the same, and what today's side
-- said then is remembered, as a fingerprint of each field and none of its words. A field that says something else now was
-- changed there: it lands on the new side as an edit of its own time, so the newer stands, as between any two devices.
create table if not exists fv_move.agreed (
    class_id uuid  not null references fv.class (id) on delete cascade,
    thing    text  not null,
    id       uuid  not null,
    prints   jsonb not null,
    primary key (class_id, thing, id)
);

create or replace function fv_move.print(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$ select to_jsonb(hashtextextended(coalesce(p, 'null')::text, 0)) $$;

-- Each thing of a class, or of a teacher's own place, as the new tables have it, with the fields a teacher can change. A page
-- is the file it was: only where it goes and how it is turned are taken. How a teacher likes each screen stays each app's own.
create or replace function fv_move.things_of(p_class uuid) returns table (thing text, id uuid, fields jsonb)
language plpgsql stable set search_path = '' as $$
declare
    _thing text;
begin
    for _thing in select distinct f.thing from fv.field f where f.thing <> 'preference' loop
        return query execute format($q$
            select %1$L::text, t.id, jsonb_object_agg(f.field, fv.field_put(r.is, f)) from fv.%1$I t cross join lateral (select to_jsonb(t) as is) r
              join fv.field f on f.thing = %1$L and not (f.read_only or f.is_fixed or f.is_apart)
               and not (f.thing = 'file' and f.field in ('type', 'bytes', 'smallBytes', 'sha256', 'width', 'height'))
             where %2$s group by t.id $q$, _thing,
            case _thing when 'class' then 't.id = $1 and not exists (select 1 from fv.teacher o where o.id = $1)'
                        when 'person' then 'exists (select 1 from fv.student s where s.person_id = t.id and s.class_id = $1)'
                        else 't.class_id = $1' end) using p_class;
    end loop;
end;
$$;

-- The same as today's tables say it, by the move itself: it is done again in place of what is there, looked at, and taken back
-- whole. Whoever is saving meanwhile goes first: it gives up rather than keep them waiting, and the clock comes round again.
create or replace function fv_move.said(p_class uuid) returns table (thing text, id uuid, fields jsonb)
language plpgsql set search_path = '' as $$
declare
    _teacher uuid := coalesce((select c.teacher_id from public.course c where c.id = p_class), p_class);
    _thing   text;
    _all     jsonb;
begin
    begin
        set local lock_timeout = '500ms';
        set local session_replication_role = replica;   -- a statement, not set_config: see fv_move.back
        delete from fv_move.known k where k.class_id = p_class;
        delete from fv.person p where exists (select 1 from fv.student s where s.person_id = p.id and s.class_id = p_class);
        for _thing in select distinct f.thing from fv.field f where f.thing not in ('preference', 'person', 'class') loop
            execute format('delete from fv.%I where class_id = $1', _thing) using p_class;
        end loop;
        perform fv_move.teacher(_teacher);
        if _teacher = p_class then
            perform fv_move.own(p_class);
        else
            delete from fv.class c where c.id = p_class;
            delete from fv.class_adult a where a.class_id = p_class;
            delete from fv.class_log l where l.class_id = p_class;
            delete from fv.change c where c.class_id = p_class and c.number = 1;
            insert into fv_move.stored (bucket, path, bytes, sha256) select c.bucket, c.path, 1, coalesce(c.sha256, repeat('0', 64)) from fv_move.to_copy(p_class) c
                on conflict (bucket, path) do update set sha256 = excluded.sha256 where excluded.sha256 <> repeat('0', 64);
            perform fv_move.class(p_class), fv_move.map(p_class), fv_move.rubrics(p_class), fv_move.students(p_class), fv_move.work(p_class),
                    fv_move.notes(p_class), fv_move.forms(p_class), fv_move.bulletins(p_class), fv_move.quizzes(p_class), fv_move.handins(p_class),
                    fv_move.markups(p_class), fv_move.under_way(p_class), fv_move.reports(p_class);
        end if;
        _all := (select jsonb_agg(to_jsonb(t)) from fv_move.things_of(p_class) t);
        raise exception using errcode = 'FV003';
    exception when sqlstate 'FV003' then null;
    end;
    return query select x.thing, x.id, x.fields from jsonb_to_recordset(_all) x (thing text, id uuid, fields jsonb);
end;
$$;

-- Both sides are the same now. As a class moves, what it was just given is what today's said.
create or replace function fv_move.agree(p_class uuid, p_has_just_moved boolean default false) returns void
language plpgsql set search_path = '' as $$
begin
    drop table if exists pg_temp.say;
    if p_has_just_moved then create temp table say on commit drop as select * from fv_move.things_of(p_class);
    -- What isn't on the new side yet, as work whose files wait to be copied, is not agreed on.
    else create temp table say on commit drop as select s.* from fv_move.said(p_class) s join fv_move.things_of(p_class) n using (thing, id);
    end if;
    delete from fv_move.agreed a where a.class_id = p_class and not exists (select 1 from pg_temp.say s where (s.thing, s.id) = (a.thing, a.id));
    insert into fv_move.agreed as a (class_id, thing, id, prints)
    select p_class, s.thing, s.id, (select jsonb_object_agg(key, fv_move.print(value)) from jsonb_each(s.fields)) from pg_temp.say s
        on conflict (class_id, thing, id) do update set prints = excluded.prints where a.prints is distinct from excluded.prints;
end;
$$;

-- When today's side last saved a thing's own row, where it keeps that.
create or replace function fv_move.saved_at(p_thing text, p_id uuid) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
    _table text := case p_thing when 'unit' then 'module' when 'course' then 'subject' when 'folder' then 'competency_group' when 'competency' then 'tag'
        when 'class' then 'course' when 'person' then 'student' when 'student' then 'enrollment' when 'checkbox' then 'criterion_check'
        when 'question' then 'quiz_question' when 'handin' then 'submission' when 'followup' then 'observation' when 'form' then 'questionnaire'
        when 'ask' then 'question' when 'feedback' then 'feedback_reflection' when 'starter' then 'observation_template' when 'sentence' then 'comment_template'
        else (select p_thing where p_thing in ('category', 'rubric', 'criterion', 'assessment', 'observation', 'bulletin')) end;
    _at    timestamptz;
begin
    if _table is null then return null; end if;
    execute format('select updated_at from public.%I where id = $1', _table) into _at using p_id;
    return _at;
end;
$$;

-- Whether this was edited on the new side since both sides were last the same. Of deleting or putting back: ever.
create or replace function fv_move.edited_here(p_thing text, p_id uuid, p_field text) returns boolean
language plpgsql stable set search_path = '' as $$
begin
    return exists (select 1 from fv.field_line l join fv.change c on c.id = l.change_id left join fv_move.watch w on w.class_id = c.class_id
                    where l.id = p_id and l.thing = p_thing and l.field = p_field and not c.outcome ? 'moved' and (p_field = 'here' or c.number > coalesce(w.sent, 0)));
end;
$$;

-- Lands what was changed on today's side. Answers with how many fields.
create or replace function fv_move.take(p_class uuid) returns integer
language plpgsql set search_path = '' as $$
declare
    _change fv.change;
    _kept   timestamptz := coalesce((select w.kept_at from fv_move.watch w where w.class_id = p_class), '-infinity');
    _saved  timestamptz := (select greatest(c.gradebook_updated_at, c.student_records_updated_at) from public.course_sync_cursor c where c.course_id = p_class);
    _at     record;
    _count  integer := 0;
    -- The clock starts again after it had stopped: what was edited here meanwhile stands (295-late-alone.sql).
    _alone  boolean := exists (select 1 from fv_move.watch w where w.class_id = p_class and w.known_at >= w.kept_at);
begin
    for _at in
        with said as materialized (select * from fv_move.said(p_class)),
        changed as materialized (
            select n.thing, n.id, f.field, x.put
              from fv_move.things_of(p_class) n left join said s using (thing, id)
              left join fv_move.agreed a on (a.class_id, a.thing, a.id) = (p_class, n.thing, n.id)
             cross join lateral jsonb_each(n.fields) f (field, put)
             -- What today's side has no row for any more was deleted there.
             cross join lateral (select case when s.id is null then 'false' else coalesce(s.fields->f.field, 'null') end as put) x
             where (s.id is not null or f.field = 'here' and a.id is not null) and x.put is distinct from f.put
               -- With nothing agreed on yet, what was changed on the new side stands.
               and case when a.id is not null then fv_move.print(x.put) is distinct from a.prints->f.field
                        else not exists (select 1 from fv.field_line l where (l.thing, l.id, l.field) = (n.thing, n.id, f.field) and l.change_id is not null) end
               and not (_alone and fv_move.edited_here(n.thing, n.id, f.field))),
        dated as (
            select c.*, case when w.at > _kept then w.at when _saved > _kept then _saved else now() end as at
              from changed c join (select thing, id, fv_move.saved_at(thing, id) as at from changed group by 1, 2) w using (thing, id))
        select d.at, count(*) as many, jsonb_agg(jsonb_build_object('thing', d.thing, 'id', d.id, 'part', d.field, 'put', d.put)) as edits
          from dated d group by d.at order by d.at
    loop
        if _count = 0 then
            select * into _change from fv.change c where c.class_id = p_class and c.number = fv_move.turn(p_class);
            if not found then
                insert into fv.change (id, class_id, number, device_id, made_by, made_at, outcome)
                values (gen_random_uuid(), p_class, fv_move.turn(p_class), gen_random_uuid(), p_class, now(), '{"moved": "late"}') returning * into _change;
            end if;
        end if;
        _change.made_at := _at.at;
        perform fv.things_land(_change, _at.edits);
        _count := _count + _at.many;
    end loop;
    return _count;
end;
$$;
