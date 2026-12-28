-- What one part of a mark holds, as a device writes it.
create or replace function fv_move.level(p_value numeric, p_modifier integer) returns jsonb
language sql immutable set search_path = '' as $$
    select case when p_value >= 1 then jsonb_build_object('level', p_value::integer, 'sign', coalesce(p_modifier, 0)) end
$$;
create or replace function fv_move.score(p_scoring text, p_value numeric, p_out_of numeric) returns jsonb
language sql immutable set search_path = '' as $$
    select case when p_value is null then null when p_scoring = 'complete' then jsonb_build_object('complete', p_value > 0)
                else jsonb_build_object('points', p_value, 'outOf', p_out_of) end
$$;
-- What a level on the whole piece is about. Today shows it under the work's first competency, when it has one.
create or replace function fv_move.whole_level(p_work uuid) returns jsonb
language sql stable set search_path = '' as $$
    select case when cardinality(competencies) > 0 then jsonb_build_object('competency', competencies[1]) else '{}' end
      from fv.assessment where id = p_work
$$;
create or replace function fv_move.written(p text) returns jsonb
language sql immutable set search_path = '' as $$ select case when btrim(p) <> '' then to_jsonb(p) end $$;

-- A copy of a mark, as a student was given it, in the shape and order fv.mark_copy makes one.
create or replace function fv_move.copy(p jsonb, p_work uuid) returns jsonb
language sql stable set search_path = '' as $$
    with a as (select * from fv.assessment where id = p_work),
    e (part, about, put) as (
        select 'score', '{}'::jsonb, fv_move.score(a.scoring, (p->>'value')::numeric, (p->>'out_of')::numeric)
          from a where a.scoring in ('points', 'complete')
        union all
        select 'level', fv_move.whole_level(p_work), fv_move.level((p->>'value')::numeric, (p->>'modifier')::integer)
          from a where a.scoring = 'levels' and coalesce(p->'tags', '{}') = '{}' and coalesce(p->'criteria', '{}') = '{}'
        union all select 'comment', '{}', fv_move.written(p->>'comment')
        union all
        select v.part, jsonb_build_object('competency', t.key), v.put
          from jsonb_each(coalesce(p->'tags', '{}')) t cross join lateral (values
               ('level', fv_move.level((t.value->>'value')::numeric, (t.value->>'modifier')::integer)),
               ('line', fv_move.written(t.value->>'comment'))) v (part, put)
        union all
        select v.part, jsonb_build_object('criterion', c.key), v.put
          from jsonb_each(coalesce(p->'criteria', '{}')) c cross join lateral (values
               ('level', fv_move.level((c.value->>'value')::numeric, (c.value->>'modifier')::integer)),
               ('line', fv_move.written(c.value->>'comment')), ('beyond', fv_move.written(c.value->>'beyond')),
               ('own', fv_move.written(c.value->>'own'))) v (part, put)
        union all select 'tick', jsonb_build_object('checkbox', k), 'true' from jsonb_array_elements_text(coalesce(p->'checks', '[]')) k
        union all select 'quiz', '{}', (p->'quiz'->'marked') || jsonb_build_object('try', p->'quiz'->'try') where p ? 'quiz'
        union all
        select 'remark', jsonb_build_object('try', p->'quiz'->'try', 'question', n.key),
               jsonb_build_object('text', n.value, 'onlyMe', false)
          from jsonb_each(coalesce(p->'quiz'->'notes', '{}')) n)
    select jsonb_agg(jsonb_build_object('part', m.part, 'put', fv.mark_put(m)) || fv.mark_about(m)
                     order by m.part, m.criterion_id, m.competency_id, m.checkbox_id, m.question_id)
      from e cross join lateral fv.mark_from(null, jsonb_build_object('part', e.part, 'put', e.put) || e.about) m
     where e.put is not null
$$;
