-- The edits of a change that are about a thing (a class, a category, a competency) and not a mark: each names the thing,
-- its id, one field (fv.field) and what to put there. Answers those that were passed over, and why.
create function fv.things_land(p_change fv.change, p_edits jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _t      record;
    _was    jsonb;
    _given  jsonb;
    _passed jsonb := '[]';
begin
    for _t in
        select e->>'thing' as thing, (e->>'id')::uuid as id, jsonb_object_agg(e->>'part', e->'put' order by n) as puts
          from jsonb_array_elements(p_edits) with ordinality x (e, n)
         where e ? 'thing' group by 1, 2 order by min(n)
    loop
        if _t.thing = 'student' and _t.puts = '{"forever": true}' then
            _passed := _passed || fv.student_forget(p_change, _t.id);
            continue;
        elsif _t.thing in ('assessment', 'rubric') and _t.puts = '{"forever": true}' then
            _passed := _passed || fv.thing_forget(p_change, _t.thing, _t.id);
            continue;
        end if;
        if exists (select 1 from jsonb_object_keys(_t.puts) k
                    where not exists (select 1 from fv.field f
                                       where f.thing = _t.thing and f.field = k and not f.read_only))
           -- Nor is a teacher's own place a class to change.
           or (_t.thing = 'class' and (_t.id <> p_change.class_id or _t.id = p_change.made_by)) then
            raise exception 'not something a device may change' using errcode = '22023';
        end if;
        _was := fv.thing_row(p_change.class_id, _t.thing, _t.id);
        if _was is not null and exists (select 1 from fv.field f where f.thing = _t.thing and f.is_fixed and _t.puts ? f.field) then
            raise exception 'not something that changes' using errcode = '22023';
        end if;
        -- A try is the student's to begin. A teacher only gives them another.
        if _was is null and _t.thing = 'try' and _t.puts->'isReopened' is distinct from 'true' then
            raise exception 'not something a device may make' using errcode = '22023';
        end if;
        -- A student is answered once: whoever was second is told, and the first answer stands.
        if _t.thing = 'feedback' then
            select jsonb_object_agg(f.field, _t.puts->f.field) into _given from fv.field f
             where f.thing = 'feedback' and _t.puts ? f.field and _was->>f.column_name is not null;
            _passed := _passed || (select coalesce(jsonb_agg(jsonb_build_object(
                'thing', _t.thing, 'id', _t.id, 'part', k, 'why', 'answered')), '[]') from jsonb_object_keys(_given) k);
            _t.puts := _t.puts - array(select jsonb_object_keys(_given));
            if _t.puts = '{}' then continue; end if;
        end if;
        -- Not there, and not being made. Whatever is made has something in it; with nothing it is being put back, and was
        -- deleted for good. Nor is anything made for a student who was: the rest of the class's still is.
        if _was is null and (_t.puts->'here' is distinct from 'true'
                             or not _t.puts ?| array['name', 'title', 'firstName', 'person', 'rubric', 'criterion', 'work',
                                                     'handin', 'student', 'observation', 'form', 'bulletin', 'words',
                                                     'key', 'day']
                             or fv.is_for_nobody(p_change.class_id, _t.thing, _t.puts)) then
            _passed := _passed || (select jsonb_agg(jsonb_build_object('thing', _t.thing, 'id', _t.id, 'part', k,
                                                                       'why', 'gone')) from jsonb_object_keys(_t.puts) k);
            continue;
        end if;
        -- A Word file a teacher adds. What a student types comes from their own page.
        if _t.thing = 'handin' and _t.puts->>'writing' is not null
           and char_length(fv.writing_words(_t.puts->'writing')) not between 1 and 60000 then
            raise exception 'not writing' using errcode = '22023';
        end if;
        if _t.thing = 'student' and _t.puts ? 'person' then
            perform fv.person_check(p_change, (_t.puts->>'person')::uuid, (_was->>'person_id')::uuid);
        end if;
        if _was is not null then
            perform fv.field_base(p_change.class_id, _t.thing, _t.id, _was, array(select jsonb_object_keys(_t.puts)));
        elsif exists (select 1 from fv.field f where f.thing = _t.thing and f.is_key) then
            -- Whatever is first written on it makes it. That undone, what others wrote stays, and its own fields are
            -- empty again: with nothing kept from before, they would hold what was undone.
            perform fv.field_base(p_change.class_id, _t.thing, _t.id, '{}', array(
                select f.field from fv.field f
                 where f.thing = _t.thing and _t.puts ? f.field and f.field <> 'here' and not f.is_key));
        end if;
        insert into fv.field_line (class_id, change_id, made_at, thing, id, field, put)
        select p_change.class_id, p_change.id, p_change.made_at, _t.thing, _t.id, p.key, nullif(p.value, 'null')
          from jsonb_each(_t.puts) p
            on conflict (change_id, thing, id, field) do update set put = excluded.put;
        _passed := _passed || fv.thing_settle(p_change, _t.thing, _t.id, array(select jsonb_object_keys(_t.puts)));
    end loop;
    return _passed;
end;
$$;

-- Whether a thing would be made for a student, or on an observation, that was deleted for good.
create function fv.is_for_nobody(p_class uuid, p_thing text, p_puts jsonb) returns boolean
language sql stable set search_path = '' as $$
    select case when p_thing in ('report', 'printed', 'observation', 'progress', 'selfassessment', 'reminder',
                                     'sticker', 'try')
                -- A reminder that names nobody is for everyone.
                then not (p_thing = 'reminder' and p_puts->>'student' is null) and not exists (
                    select 1 from fv.student s where s.id = (p_puts->>'student')::uuid and s.class_id = p_class)
                when p_thing = 'followup' then not exists (
                    select 1 from fv.observation o where o.id = (p_puts->>'observation')::uuid and o.class_id = p_class)
                else false end
$$;

-- A thing's row, or null when the class has none with this id.
create function fv.thing_row(p_class uuid, p_thing text, p_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _row jsonb;
begin
    if p_thing = 'person' then
        return (select to_jsonb(p) from fv.person p where p.id = p_id
                   and exists (select 1 from fv.student s where s.person_id = p.id and s.class_id = p_class));
    end if;
    execute format('select to_jsonb(t) from fv.%I t where t.id = $1 and t.class_id = $2', p_thing)
       into _row using p_id, p_class;
    return _row;
end;
$$;

-- What a field holds, as a device reads it: the row's own value, and for 'here' whether it is not gone.
create function fv.field_put(p_row jsonb, p_field fv.field) returns jsonb
language sql immutable set search_path = '' as $$
    select case when p_field.field = 'here' then to_jsonb(p_row->>'gone_at' is null)
                else nullif(p_row->p_field.column_name, 'null') end
$$;

-- Keeps what these fields hold, before their first change.
create function fv.field_base(p_class uuid, p_thing text, p_id uuid, p_row jsonb, p_fields text[]) returns void
language sql set search_path = '' as $$
    insert into fv.field_line (class_id, change_id, made_at, thing, id, field, put)
    select p_class, null, '-infinity', p_thing, p_id, f.field, fv.field_put(p_row, f)
      from fv.field f
     where f.thing = p_thing and f.field = any (p_fields)
       and not exists (select 1 from fv.field_line l where l.id = p_id and l.thing = p_thing and l.field = f.field)
$$;

-- Writes what stands in these fields to the row, making it if it isn't there. Answers those where something newer stands.
-- With nothing left standing the thing is gone, and its other fields keep what they hold.
create function fv.thing_settle(p_change fv.change, p_thing text, p_id uuid, p_fields text[]) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _row     jsonb := case when p_thing = 'person'
                           then jsonb_build_object('id', p_id, 'teacher_id', fv.class_owner(p_change.class_id))
                           else jsonb_build_object('id', p_id, 'class_id', p_change.class_id, 'number', p_change.number)
                      end || case when p_thing in ('assessment', 'handin', 'observation', 'followup', 'form', 'reminder', 'student', 'sentence')
                                  then jsonb_build_object('created_at', p_change.made_at) else '{}' end;
    _columns text;
    _older   jsonb;
begin
    select _row || coalesce(jsonb_object_agg(f.column_name, case when f.field <> 'here' then s.put
                 when s.put is distinct from 'true' then to_jsonb(coalesce(s.made_at, p_change.made_at)) end)
                 filter (where s.field is not null or f.field = 'here'), '{}'),
           coalesce(jsonb_agg(jsonb_build_object('thing', p_thing, 'id', p_id, 'part', f.field, 'why', 'older'))
                    filter (where s.change_id is distinct from p_change.id and p_change.undoes is null), '[]')
      into _row, _older
      from fv.field f
      left join lateral (
          select l.* from fv.field_line l left join fv.change c on c.id = l.change_id
           where l.id = p_id and l.thing = p_thing and l.field = f.field and c.is_withdrawn is not true
           order by l.made_at desc, l.change_id desc nulls last limit 1) s on true
     where f.thing = p_thing and f.field = any (p_fields);

    if fv.thing_row(p_change.class_id, p_thing, p_id) is null then
        select string_agg(quote_ident(k), ', ') into _columns from jsonb_object_keys(_row) k;
        execute format('insert into fv.%1$I (%2$s) select %2$s from jsonb_populate_record(null::fv.%1$I, $1)',
                       p_thing, _columns) using _row;
    else
        select string_agg(format('%1$I = x.%1$I', k), ', ') into _columns
          from jsonb_object_keys(_row) k where k not in ('id', 'class_id', 'teacher_id', 'created_at');
        execute format('update fv.%1$I t set %2$s from jsonb_populate_record(null::fv.%1$I, $1) x where t.id = $2',
                       p_thing, _columns) using _row, p_id;
    end if;
    if p_thing = 'person' then perform fv.person_tell(p_change, p_id); end if;
    return _older;
end;
$$;

-- Settles again what a change did to things, after it was undone or brought back.
create function fv.things_resettle(p_change fv.change, p_undone uuid) returns void
language sql set search_path = '' as $$
    select fv.thing_settle(p_change, l.thing, l.id, array_agg(l.field))
      from fv.field_line l where l.change_id = p_undone and l.class_id = p_change.class_id
     group by l.thing, l.id
$$;

-- Every thing of a class changed since a number, whole: what it leaves out is empty, or is asked for by itself. Null: all of them.
create function fv.things_since(p_class uuid, p_since bigint) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _thing text;
    _some  jsonb;
    _all   jsonb := '[]';
begin
    for _thing in select distinct f.thing from fv.field f loop
        -- A person has no class of their own: they are sent with their place in this one.
        execute format(case when _thing = 'person'
                            then 'select jsonb_agg(fv.thing_out($1, to_jsonb(p))) from fv.person p where exists (
                                      select 1 from fv.student t
                                       where t.person_id = p.id and t.class_id = $2 and t.number > $3)'
                            else 'select jsonb_agg(fv.thing_out($1, to_jsonb(t))) from fv.%I t
                                   where t.class_id = $2 and t.number > $3' end, _thing)
           into _some using _thing, p_class, coalesce(p_since, -1);
        _all := _all || coalesce(_some, '[]');
    end loop;
    return _all;
end;
$$;

create function fv.thing_out(p_thing text, p_row jsonb) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_strip_nulls(jsonb_build_object('thing', p_thing, 'id', p_row->'id', 'goneAt', p_row->'gone_at',
               'madeAt', p_row->'created_at',
               'fields', jsonb_object_agg(f.field, fv.field_put(p_row, f))))
      from fv.field f where f.thing = p_thing and not f.is_apart
$$;
