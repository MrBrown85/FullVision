-- Marks. Today keeps one time for a row's level, words and the rest together, so it gets the latest of them.
create or replace function fv_move.back_marks(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _count bigint;
begin
    perform fv_move.put_back('public.score', 'enrollment_id, assessment_id', (select jsonb_agg(to_jsonb(r)) from (
        select m.student_id as enrollment_id, m.assessment_id, a.class_id as course_id,
               case a.scoring when 'points' then max(m.points) filter (where m.part = 'score')
                              when 'complete' then case bool_or(m.complete) filter (where m.part = 'score') when true then coalesce(nullif(min(s.value), 0), 1) when false then 0 end
                              when 'levels' then max(m.level) filter (where m.part = 'level' and num_nonnulls(m.criterion_id, m.competency_id) = 0) end as value,
               coalesce(max(m.sign) filter (where m.part = 'level' and num_nonnulls(m.criterion_id, m.competency_id) = 0), 0) as modifier,
               case a.scoring when 'points' then max(m.out_of) filter (where m.part = 'score') end as out_of,
               case max(m.status) when 'missing' then 'NS' when 'excused' then 'EXC' when 'late' then 'LATE' end as status,
               fv_move.or_was(max(m.words) filter (where m.part = 'comment'), min(s.comment)) as comment,
               fv_move.or_was(max(m.words) filter (where m.part = 'note'), min(s.report_note)) as report_note,
               coalesce(max(m.made_at) filter (where isfinite(m.made_at)), now()) as updated_at
          from fv.mark_part m join fv.assessment a on a.id = m.assessment_id
          left join public.score s on (s.enrollment_id, s.assessment_id) = (m.student_id, m.assessment_id)
         where m.class_id = p_class and (m.part in ('score', 'status', 'comment', 'note') or m.part = 'level' and num_nonnulls(m.criterion_id, m.competency_id) = 0)
         group by m.student_id, m.assessment_id, a.id
        having bool_or(fv.mark_put(m) is not null) or min(s.id::text) is not null) r));

    -- Today's highest level has no + and its lowest no −.
    perform fv_move.put_back('public.tag_score', 'enrollment_id, assessment_id, tag_id', (select jsonb_agg(to_jsonb(r)) from (
        select m.student_id as enrollment_id, m.assessment_id, m.competency_id as tag_id, m.class_id as course_id, max(m.level) as value,
               case when (max(m.level), max(m.sign)) in ((4, 1), (1, -1)) then 0 else coalesce(max(m.sign), 0) end as modifier,
               fv_move.or_was(max(m.words), min(t.comment)) as comment, coalesce(max(m.made_at) filter (where isfinite(m.made_at)), now()) as updated_at
          from fv.mark_part m left join public.tag_score t on (t.enrollment_id, t.assessment_id, t.tag_id) = (m.student_id, m.assessment_id, m.competency_id)
         where m.class_id = p_class and m.part in ('level', 'line') and m.competency_id is not null
         group by m.student_id, m.assessment_id, m.competency_id, m.class_id having bool_or(fv.mark_put(m) is not null) or min(t.id::text) is not null) r));

    -- A deleted rubric's marks are put by with it, as today does.
    with r as (
        select m.student_id as enrollment_id, m.assessment_id, m.criterion_id, m.class_id as course_id, max(m.level) as value, coalesce(max(m.sign), 0) as modifier,
               fv_move.or_was(max(m.words) filter (where m.part = 'line'), min(t.comment)) as comment,
               fv_move.or_was(max(m.words) filter (where m.part = 'beyond'), min(t.beyond)) as beyond,
               fv_move.or_was(max(m.words) filter (where m.part = 'own'), min(t.own_comment)) as own_comment,
               coalesce(max(m.made_at) filter (where isfinite(m.made_at)), now()) as updated_at, b.id as rubric, b.gone_at is null as is_live
          from fv.mark_part m join fv.criterion c on c.id = m.criterion_id and c.gone_at is null join fv.rubric b on b.id = c.rubric_id
          left join public.rubric_score t on (t.enrollment_id, t.assessment_id, t.criterion_id) = (m.student_id, m.assessment_id, m.criterion_id)
         where m.class_id = p_class and m.part in ('level', 'line', 'beyond', 'own')
         group by m.student_id, m.assessment_id, m.criterion_id, m.class_id, b.id having bool_or(fv.mark_put(m) is not null) or min(t.id::text) is not null),
    k as (
        select m.student_id as enrollment_id, m.assessment_id, m.checkbox_id as check_id, m.class_id as course_id, m.made_at as created_at, b.id as rubric, b.gone_at is null as is_live
          from fv.mark_part m join fv.checkbox x on x.id = m.checkbox_id and x.gone_at is null join fv.criterion c on c.id = x.criterion_id and c.gone_at is null
          join fv.rubric b on b.id = c.rubric_id where m.class_id = p_class and m.part = 'tick' and m.is_on),
    by as (
        select b.id as rubric_id, w.assessment_id, exists (select 1 from fv.assessment a where a.id = w.assessment_id and a.rubric_id = b.id) as was_on,
               (select coalesce(jsonb_agg(to_jsonb(r) - array['rubric', 'is_live'] || jsonb_build_object('id', fv_move.slot('rubricscore', r.enrollment_id::text, r.assessment_id::text, r.criterion_id::text))), '[]')
                  from r where r.rubric = b.id and r.assessment_id = w.assessment_id) as levels,
               (select coalesce(jsonb_agg(to_jsonb(k) - array['rubric', 'is_live']), '[]') from k where k.rubric = b.id and k.assessment_id = w.assessment_id) as ticks
          from fv.rubric b cross join lateral (select assessment_id from r where r.rubric = b.id union select assessment_id from k where k.rubric = b.id
                                               union select a.id from fv.assessment a where a.rubric_id = b.id) w (assessment_id)
         where b.class_id = p_class and b.gone_at is not null)
    select fv_move.put_back('public.rubric_score', 'enrollment_id, assessment_id, criterion_id', (select jsonb_agg(to_jsonb(r) - array['rubric', 'is_live']) from r where is_live))
         + fv_move.put_back('public.rubric_check_score', 'enrollment_id, assessment_id, check_id', (select jsonb_agg(to_jsonb(k) - array['rubric', 'is_live']) from k where is_live))
         + fv_move.put_back('public.rubric_deleted_mark', 'rubric_id, assessment_id', (select jsonb_agg(to_jsonb(by)) from by)) into strict _count;
    delete from public.rubric_check_score k using fv.mark_part m
     where m.class_id = p_class and m.part = 'tick' and m.is_on is not true and (m.student_id, m.assessment_id, m.checkbox_id) = (k.enrollment_id, k.assessment_id, k.check_id);
    delete from public.rubric_score s using fv.criterion c join fv.rubric b on b.id = c.rubric_id where c.id = s.criterion_id and b.class_id = p_class and b.gone_at is not null;
    delete from public.rubric_check_score s using fv.checkbox x join fv.criterion c on c.id = x.criterion_id join fv.rubric b on b.id = c.rubric_id
     where x.id = s.check_id and b.class_id = p_class and b.gone_at is not null;
    delete from public.rubric_deleted_mark d using fv.rubric b where b.id = d.rubric_id and b.class_id = p_class and b.gone_at is null;

    perform fv_move.put_back('public.dibels_score', 'enrollment_id, assessment_id, period', (select jsonb_agg(to_jsonb(r)) from (
        select m.student_id as enrollment_id, m.assessment_id, m.class_id as course_id, case m.period when 'start' then 'boy' when 'middle' then 'moy' else 'eoy' end as period,
               m.reading[1] as orf_wrc, m.reading[2] as orf_errors, m.reading[3] as maze_correct, m.reading[4] as maze_incorrect, m.made_at as updated_at
          from fv.mark_part m where m.class_id = p_class and m.part = 'reading') r));

    -- When each was really made, so a device's older save can't cover it here either.
    perform fv_move.put_back('public.mark_change', 'enrollment_id, assessment_id, part', (select jsonb_agg(to_jsonb(r)) from (
        select student_id as enrollment_id, assessment_id, name as part, max(made_at) as changed_at from (
            select m.student_id, m.assessment_id, m.made_at,
                   case when m.part = 'tick' then 'check:' || m.checkbox_id when m.criterion_id is not null then 'crit:' || m.criterion_id
                        when m.competency_id is not null then 'tag:' || m.competency_id when m.part in ('score', 'level') then 'value' else m.part end as name
              from fv.mark_part m where m.class_id = p_class and m.part in ('score', 'level', 'status', 'comment', 'line', 'beyond', 'own', 'tick')
            union all
            select l.student_id, l.assessment_id, l.made_at, case l.part when 'cleared_all' then 'all' else 'marks' end
              from fv.mark_line l where l.class_id = p_class and l.part in ('cleared', 'cleared_all')) x
         where isfinite(made_at) group by 1, 2, 3) r));
end;
$$;

-- A copy of a mark as a student was given it, in today's shape. Null: it is nothing.
create or replace function fv_move.copy_back(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
    with e as (select x->>'part' as part, x->'put' as put, x->>'criterion' as criterion, x->>'competency' as competency, x->>'checkbox' as checkbox, x->>'question' as question
                 from jsonb_array_elements(p) x),
    n as (select max(case when put ? 'complete' then case when (put->>'complete')::boolean then 1 else 0 end else (put->>'points')::numeric end) filter (where part = 'score') as points,
                 max((put->>'outOf')::numeric) filter (where part = 'score') as out_of,
                 max((put->>'level')::numeric) filter (where part = 'level' and num_nonnulls(criterion, competency) = 0) as level,
                 max((put->>'sign')::integer) filter (where part = 'level' and num_nonnulls(criterion, competency) = 0) as sign,
                 max(put #>> '{}') filter (where part = 'comment') as comment, (jsonb_agg(put) filter (where part = 'quiz'))->0 as quiz,
                 jsonb_object_agg(question, put->'text') filter (where part = 'remark' and put->>'onlyMe' is distinct from 'true') as notes,
                 jsonb_agg(checkbox) filter (where part = 'tick') as ticks from e),
    row_ as (select criterion, competency, max((put->>'level')::integer) filter (where part = 'level') as level, max((put->>'sign')::integer) filter (where part = 'level') as sign,
                    max(put #>> '{}') filter (where part = 'line') as line, max(put #>> '{}') filter (where part = 'beyond') as beyond, max(put #>> '{}') filter (where part = 'own') as own
               from e where part in ('level', 'line', 'beyond', 'own') and num_nonnulls(criterion, competency) = 1 group by 1, 2)
    select case when p is null then null else public._grade_copy_of(coalesce(n.points, n.level), n.sign, n.comment,
               (select jsonb_object_agg(competency, public._grade_copy_entry(level, sign, line, null, false)) from row_ where competency is not null),
               (select jsonb_object_agg(criterion, public._grade_copy_entry(level, sign, line, beyond, true, own)) from row_ where criterion is not null), n.ticks)
           || case when n.out_of is not null then jsonb_build_object('out_of', n.out_of) else '{}' end
           || case when n.quiz is not null then jsonb_build_object('quiz', jsonb_build_object('try', n.quiz->'try', 'marked', n.quiz - 'try', 'notes', coalesce(n.notes, '{}'))) else '{}' end end from n
$$;

-- What each student has, what they had before, and the copy under a Draft; a quiz's confirmed marks and a request to revise with them.
create or replace function fv_move.back_returns(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    update public.quiz_attempt t set marked = null, marked_at = null from fv.assessment a where a.id = t.assessment_id and a.class_id = p_class and t.marked is not null
       and not exists (select 1 from fv.mark_part m where m.part = 'quiz' and (m.student_id, m.assessment_id) = (t.enrollment_id, t.assessment_id) and m.put->>'try' = t.id::text);
    update public.quiz_attempt t set marked = m.put - 'try', marked_at = m.made_at from fv.mark_part m
     where m.class_id = p_class and m.part = 'quiz' and m.put->>'try' = t.id::text and (t.marked, t.marked_at) is distinct from (m.put - 'try', m.made_at);

    perform fv_move.put_back('public.revision_request', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select coalesce(o.id, fv_move.slot('revision', m.student_id::text, m.assessment_id::text, m.put->>'version')) as id, m.class_id as course_id, m.assessment_id, m.student_id as enrollment_id,
               case when (m.put->>'isDone')::boolean then 'done' else 'open' end as state, m.put->'whatToFix' as what_to_fix, m.put->'reviseBy' as revise_by,
               case when o.first_grade is not null and fv_move.copy(o.first_grade, m.assessment_id) is not distinct from nullif(m.put->'first', 'null') then o.first_grade
                    else fv_move.copy_back(nullif(m.put->'first', 'null')) end as first_grade,
               array(select jsonb_array_elements_text(coalesce(nullif(m.put->'criteria', 'null'), '[]'))) as criterion_ids, m.put->'version' as first_version, true as keep_grade,
               fv_move.owner(p_class) as created_by, coalesce(o.created_at, m.made_at) as created_at, m.made_at as updated_at,
               case when (m.put->>'isDone')::boolean then coalesce(o.closed_at, m.made_at) end as closed_at
          from fv.mark_part m left join lateral (select v.* from public.revision_request v where (v.enrollment_id, v.assessment_id) = (m.student_id, m.assessment_id)
                                                    and v.state <> 'cancelled' and v.first_version is not distinct from (m.put->>'version')::smallint order by v.created_at desc limit 1) o on true
         where m.class_id = p_class and m.part = 'revision' and m.put is not null) r));
    update public.revision_request v set state = 'cancelled', closed_at = m.made_at from fv.mark_part m
     where m.class_id = p_class and m.part = 'revision' and m.put is null and v.state = 'open' and (v.enrollment_id, v.assessment_id) = (m.student_id, m.assessment_id);

    perform fv_move.put_back('public.grade_return', 'enrollment_id, assessment_id', (select jsonb_agg(to_jsonb(r)) from (
        select g.student_id as enrollment_id, g.assessment_id, x.is_draft, case when g.given is not null then g.returned_at end as returned_at,
               case when x.is_draft and g.given is not null then
                    case when o.returned_copy is not null and fv_move.copy(o.returned_copy, g.assessment_id) is not distinct from g.given then o.returned_copy else fv_move.copy_back(g.given) end end as returned_copy,
               case when o.previous_copy is not null and fv_move.copy(o.previous_copy, g.assessment_id) is not distinct from g.before then o.previous_copy
                    else fv_move.copy_back(g.before) end as previous_copy,
               g.updated_at, g.seen_at, g.taken_back_at, nullif(g.pressed_at, '-infinity') as return_changed_at, public._grade_copy(g.student_id, g.assessment_id) as working_copy,
               case when x.is_draft and g.given is not null then g.note end as held_note, case when x.is_draft and g.given is not null then g.returned_at end as held_note_at
          from fv.mark_return g join fv.assessment a on a.id = g.assessment_id and a.scoring <> 'reading'
          left join public.grade_return o on (o.enrollment_id, o.assessment_id) = (g.student_id, g.assessment_id)
         cross join lateral (select g.given is null or g.given is distinct from fv.mark_copy(g.student_id, g.assessment_id) as is_draft) x
         where g.class_id = p_class) r));
    -- A mark no one was ever given has no row on the new side. Today's app takes no row to mean returned, so it gets one: a Draft.
    insert into public.grade_return (enrollment_id, assessment_id, is_draft, working_copy)
    select m.student_id, m.assessment_id, true, public._grade_copy(m.student_id, m.assessment_id)
      from (select distinct student_id, assessment_id from fv.mark_part where class_id = p_class) m join fv.assessment a on a.id = m.assessment_id and a.scoring <> 'reading'
     where public._grade_copy(m.student_id, m.assessment_id) is not null
       and not exists (select 1 from fv.mark_return g where (g.student_id, g.assessment_id) = (m.student_id, m.assessment_id))
        on conflict do nothing;
end;
$$;
