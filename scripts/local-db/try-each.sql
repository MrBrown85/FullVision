-- local_db.try_each(teacher): calls every function the app may call, once each, as one made-up teacher, and undoes it.
-- What it looks for is a call that reads rows by the thousand: quick with one teacher, slow with a thousand.
-- `said` is empty when the call worked, or why it didn't: an example value won't suit every function.

create or replace function local_db.examples(p_teacher uuid) returns jsonb
language sql stable
as $$
    with c as (select id, teacher_id from course where teacher_id = p_teacher order by id limit 1),
         a as (select a.id, a.rubric_id from assessment a, c where a.course_id = c.id and a.rubric_id is not null order by a.id limit 1),
         e as (select e.id, e.student_id from enrollment e, c where e.course_id = c.id order by e.id limit 1),
         g as (select t.id, t.section_id, s.subject_id from tag t join section s on s.id = t.section_id
                 join subject j on j.id = s.subject_id join c on c.id = j.course_id order by t.id limit 1),
         r as (select k.id from criterion k, a where k.rubric_id = a.rubric_id order by k.id limit 1)
    select jsonb_build_object(
        'p_course_id', c.id, 'cid', c.id, 'p_assessment_id', a.id, 'aid', a.id, 'p_src_id', a.id,
        'p_enrollment_id', e.id, 'eid', e.id, 'p_student_id', e.student_id, 'p_tag_id', g.id, 'tid', g.id,
        'p_section_id', g.section_id, 'p_subject_id', g.subject_id, 'p_rubric_id', a.rubric_id, 'p_criterion_id', r.id,
        'crid', r.id, 'p_enrollment_ids', jsonb_build_array(e.id), 'p_assessment_ids', jsonb_build_array(a.id),
        'p_student_ids', jsonb_build_array(e.student_id), 'p_tag_ids', jsonb_build_array(g.id),
        'course', c.id, 'assessment', a.id, 'enrollment', e.id, 'student', e.student_id, 'tag', g.id,
        'section', g.section_id, 'rubric', a.rubric_id, 'criterion', r.id,
        'module', (select m.id from module m where m.course_id = c.id order by m.id limit 1),
        'category', (select m.id from category m where m.course_id = c.id order by m.id limit 1),
        'competency_group', (select m.id from competency_group m where m.course_id = c.id order by m.id limit 1),
        'observation', (select m.id from observation m where m.course_id = c.id order by m.id limit 1))
      from c, a, e, g, r;
$$;

/** An example value for one argument, as SQL. */
create or replace function local_db.example(p_fn text, p_arg text, p_type text, p_ids jsonb) returns text
language sql immutable
as $$
    select case
        when p_type = 'uuid[]' and p_ids ? p_arg then
            format('array[%L]::uuid[]', p_ids -> p_arg ->> 0)
        when p_type = 'uuid' and p_ids ? p_arg then format('%L::uuid', p_ids ->> p_arg)
        -- p_id and p_ids are of the kind the function's own name says, longest kind first.
        when p_arg in ('p_id', 'p_ids') then coalesce((
            select format(case when p_arg = 'p_ids' then 'array[%L]::uuid[]' else '%L::uuid' end, p_ids ->> k)
              from unnest(array['competency_group', 'assessment', 'observation', 'enrollment', 'criterion', 'category',
                                'section', 'student', 'course', 'rubric', 'module', 'tag']) with ordinality x(k, i)
             where p_fn like '%' || replace(replace(k, 'category', 'categor'), 'criterion', 'criteri') || '%'
             order by i limit 1), case when p_arg = 'p_ids' then 'array[gen_random_uuid()]' else 'gen_random_uuid()' end)
        when p_type = 'uuid' then 'gen_random_uuid()'
        when p_type = 'uuid[]' then 'array[gen_random_uuid()]'
        when p_arg = 'p_kind' then '''strength'''
        when p_arg = 'p_status' then '''NS'''
        when p_arg = 'p_term_key' then '''term1'''
        when p_type = 'text' then '''Example'''
        when p_type in ('integer', 'smallint', 'numeric', 'bigint') then '1::' || p_type
        when p_type = 'boolean' then 'true'
        when p_type = 'date' then 'current_date'
        when p_type like 'timestamp%' then 'now()'
        when p_type = 'jsonb' then '''{}''::jsonb'
        else 'null::' || p_type end;
$$;

create or replace function local_db.try_each(p_teacher uuid)
returns table (fn text, ms numeric, scanned bigint, tables text, said text)
language plpgsql
as $$
declare f record; _ids jsonb := local_db.examples(p_teacher); _sql text; _t timestamptz; _seen jsonb; n int;
begin
    -- Each table's rows read one by one so far, in this transaction.
    for f in select p.proname, p.proretset, array_agg(format('%I => %s', a.name,
                        local_db.example(p.proname, a.name, format_type(a.typ, null), _ids)) order by a.i)
                        filter (where a.i <= p.pronargs - p.pronargdefaults) as args
               from pg_proc p left join lateral unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[])
                    with ordinality a(name, typ, i) on true
              where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
                and has_function_privilege('authenticated', p.oid, 'execute') and p.proname not like 'pg\_stat%'
              group by p.oid, p.proname, p.proretset order by p.proname, p.oid loop
        fn := f.proname; said := '';
        _sql := format('select count(*) from (select * from public.%I(%s)) x', f.proname, array_to_string(f.args, ', '));
        for n in 1..2 loop -- the second time, with what it reads already in memory
            select jsonb_object_agg(relname, seq_tup_read) into _seen from pg_stat_xact_user_tables where seq_tup_read > 0;
            begin
                perform set_config('request.jwt.claims', jsonb_build_object('sub', p_teacher, 'role', 'authenticated')::text, true);
                set local role authenticated;
                _t := clock_timestamp();
                execute _sql;
                ms := round((extract(epoch from clock_timestamp() - _t) * 1000)::numeric, 1);
                raise exception 'undo' using errcode = 'P0U00';
            exception
                when sqlstate 'P0U00' then said := '';
                when others then
                    said := left(sqlerrm, 90);
                    ms := round((extract(epoch from clock_timestamp() - _t) * 1000)::numeric, 1);
            end;
        end loop;
        select coalesce(sum(d), 0), string_agg(relname || ' ' || d, ', ' order by d desc) into scanned, tables
          from (select relname, seq_tup_read - coalesce((_seen ->> relname)::bigint, 0) as d from pg_stat_xact_user_tables) x
         where d > 0;
        return next;
    end loop;
end;
$$;
