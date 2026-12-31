-- A returned copy (functions/mark-return.sql) as the student page reads a grade, with only what the work is marked by now: a
-- row since taken off its rubric, or a competency off the class, is left out of what they see and kept in the copy.

-- The rubric the work is marked on, or null. One with no rows is none, as the grades have it (layer/grades/set-up.ts).
create function fv.rubric_of(p fv.assessment) returns uuid
language sql stable set search_path = '' as $$
    select r.id from fv.rubric r where r.id = p.rubric_id and p.scoring = 'levels' and r.gone_at is null
       and exists (select 1 from fv.criterion c where c.rubric_id = r.id and c.gone_at is null)
$$;

-- The competencies it is about that are still the class's.
create function fv.competencies_of(p_class uuid, p_ids uuid[]) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(c.id order by c.id), '[]')
      from fv.competency c where c.class_id = p_class and c.id = any (p_ids) and c.gone_at is null
$$;

-- One row or competency: its level and what was written on it. Null: nothing was.
create function fv.grade_entry(p_parts jsonb, p_is_row boolean) returns jsonb
language sql immutable set search_path = '' as $$
    select case when bool_or(p->>'part' in ('level', 'line') or p_is_row and p->>'part' in ('beyond', 'own')) then
        jsonb_build_object(
            'value', max((p->'put'->>'level')::integer) filter (where p->>'part' = 'level'),
            'modifier', coalesce(max((p->'put'->>'sign')::integer) filter (where p->>'part' = 'level'), 0),
            'comment', max(p->>'put') filter (where p->>'part' = 'line'))
        || case when p_is_row then jsonb_build_object('beyond', max(p->>'put') filter (where p->>'part' = 'beyond')) else '{}' end
        || case when p_is_row and bool_or(p->>'part' = 'own')
                then jsonb_build_object('own', max(p->>'put') filter (where p->>'part' = 'own')) else '{}' end end
      from jsonb_array_elements(p_parts) p
$$;

create function fv.grade_tags(p_given jsonb, p fv.assessment) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_object_agg(x.id, x.entry) from (
        select t->>'competency' as id, fv.grade_entry(jsonb_agg(t), false) as entry
          from jsonb_array_elements(p_given) t
         where fv.competencies_of(p.class_id, p.competencies) ? (t->>'competency') group by t->>'competency') x
     where x.entry is not null
$$;

-- Marks on a rubric are kept under the row each of its copies' rows was first copied from.
create function fv.grade_rows(p_given jsonb, p_rubric uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_object_agg(x.id, x.entry) from (
        select r.id, fv.grade_entry(jsonb_agg(t), true) as entry
          from jsonb_array_elements(p_given) t
          join fv.criterion r on r.rubric_id = p_rubric and r.gone_at is null
                             and coalesce(r.copy_of, r.id)::text = t->>'criterion' group by r.id) x
     where x.entry is not null
$$;

-- The row of this rubric that goes by a key a mark or a comment is kept under. A competency's is its own.
create function fv.row_here(p_rubric uuid, p_key text) returns text
language sql stable set search_path = '' as $$
    select coalesce((select r.id::text from fv.criterion r
                      where r.rubric_id = p_rubric and r.gone_at is null and coalesce(r.copy_of, r.id)::text = p_key limit 1), p_key)
$$;

create function fv.grade_ticks(p_given jsonb, p_rubric uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(b.id order by b.id::text collate "C"), '[]')
      from jsonb_array_elements(p_given) t
      join fv.checkbox b on coalesce(b.copy_of, b.id)::text = t->>'checkbox' and b.gone_at is null
      join fv.criterion r on r.id = b.criterion_id and r.rubric_id = p_rubric and r.gone_at is null
     where t->>'part' = 'tick'
$$;

-- Null: nothing to show.
create function fv.grade_shown(p_given jsonb, p fv.assessment) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _rubric uuid  := fv.rubric_of(p);
    _tags   jsonb := coalesce(case when _rubric is null and p.scoring = 'levels' then fv.grade_tags(p_given, p) end, '{}');
    _rows   jsonb := coalesce(case when _rubric is not null then fv.grade_rows(p_given, _rubric) end, '{}');
    _ticks  jsonb := case when _rubric is not null then fv.grade_ticks(p_given, _rubric) else '[]' end;
    _score  jsonb;
    _whole  jsonb;
    _words  text;
    _value  numeric;
begin
    select t->'put' into _score from jsonb_array_elements(p_given) t where t->>'part' = 'score';
    select t->>'put' into _words from jsonb_array_elements(p_given) t where t->>'part' = 'comment';
    -- One level for the whole work counts only while it is about no competency the class still has, and no row or competency
    -- from before has a level.
    select t->'put' into _whole from jsonb_array_elements(p_given) t
     where t->>'part' = 'level' and not t ?| array['criterion', 'competency'] and _rubric is null and p.scoring = 'levels'
       and fv.competencies_of(p.class_id, p.competencies) = '[]'
       and not exists (select 1 from jsonb_array_elements(p_given) o
                        where o->>'part' = 'level' and o ?| array['criterion', 'competency']);
    _value := case p.scoring when 'points' then (_score->>'points')::numeric
                             -- Given in points before the work was changed: above 0 is Complete.
                             when 'complete' then coalesce((_score->>'complete')::boolean, (_score->>'points')::numeric > 0)::integer
                             else (_whole->>'level')::numeric end;
    -- A level for the whole work left out because the work is about a competency now is sent as no grade yet, so what came back
    -- beside it still shows.
    if _value is null and _words is null and _tags = '{}' and _rows = '{}' and _ticks = '[]'
       and not (_rubric is null and p.scoring = 'levels' and fv.competencies_of(p.class_id, p.competencies) <> '[]'
                and exists (select 1 from jsonb_array_elements(p_given) t
                             where t->>'part' = 'level' and not t ?| array['criterion', 'competency'])) then return null; end if;
    return jsonb_build_object('v', 1, 'value', _value, 'modifier', coalesce((_whole->>'sign')::integer, 0), 'comment', _words,
                              'tags', _tags, 'criteria', _rows, 'checks', _ticks)
        || case when p.scoring = 'points' and _value is not null and _score->>'outOf' is not null
                then jsonb_build_object('out_of', (_score->>'outOf')::numeric) else '{}' end;
end;
$$;

create function fv.status_word(p text) returns text
language sql immutable set search_path = '' as $$
    select case p when 'missing' then 'NS' when 'excused' then 'EXC' when 'late' then 'LATE' end
$$;

-- A student's grade on a piece of work, as it was last given to them. Missing hides it at once; Excused keeps it.
create function fv.grade_given(p_student uuid, p fv.assessment) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'status', fv.status_word(m.status), 'returned_at', g.returned_at, 'updated_at', g.updated_at, 'seen_at', g.seen_at,
               'grade', case when m.status is distinct from 'missing' then fv.grade_shown(g.given, p) end,
               'previous', case when m.status is distinct from 'missing' and g.returned_at is not null
                                then fv.grade_shown(g.before, p) end)
      from (select fv.status_of(p_student, p.id) as status) m
      left join fv.mark_return g on g.student_id = p_student and g.assessment_id = p.id and p.scoring <> 'reading'
$$;
