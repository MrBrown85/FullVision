-- Marks. Each part of one is written as a device would send it, with the time it was really made, so a mark still waiting on
-- a device on the day of the move is judged as it would have been before.
create or replace function fv_move.held(p_student uuid, p_work uuid, p_part text, p_row_at timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
    select case when at = (select max(m.changed_at) from public.mark_change m
                            where m.enrollment_id = p_student and m.assessment_id = p_work and m.part in ('all', 'marks'))
                -- It outlived a Clear, so it is newer.
                then at + interval '1 microsecond' else at end
      from (select coalesce(fv_private.mark_held(p_student, p_work, p_part, p_row_at), p_row_at) as at) x
$$;

-- Every part of every mark of the class: what it is about, what it holds, and when it was made.
create or replace function fv_move.marks_now(p_class uuid) returns table (student uuid, work uuid, part text, about jsonb, put jsonb, made_at timestamptz)
language sql stable set search_path = '' as $$
    with s as (select s.*, a.score_mode, a.rubric_id,
                      exists (select 1 from public.tag_score t where t.enrollment_id = s.enrollment_id
                                 and t.assessment_id = s.assessment_id and t.value is not null) as has_levels
                 from public.score s join public.assessment a on a.id = s.assessment_id where a.course_id = p_class),
    t as (select t.* from public.tag_score t join public.assessment a on a.id = t.assessment_id where a.course_id = p_class),
    -- With what a deleted rubric's work lost with it.
    r as (select r.enrollment_id, r.assessment_id, r.criterion_id, r.value, r.modifier, r.comment, r.beyond, r.own_comment, r.updated_at
            from public.rubric_score r join public.assessment a on a.id = r.assessment_id where a.course_id = p_class
          union all
          select l.enrollment_id, l.assessment_id, l.criterion_id, l.value, l.modifier, l.comment, l.beyond, l.own_comment, l.updated_at
            from public.rubric_deleted_mark m join public.assessment a on a.id = m.assessment_id
           cross join lateral jsonb_populate_recordset(null::public.rubric_score, m.levels) l where a.course_id = p_class),
    k as (select k.enrollment_id, k.assessment_id, k.check_id, k.created_at
            from public.rubric_check_score k join public.assessment a on a.id = k.assessment_id where a.course_id = p_class
          union
          select l.enrollment_id, l.assessment_id, l.check_id, l.created_at
            from public.rubric_deleted_mark m join public.assessment a on a.id = m.assessment_id
           cross join lateral jsonb_populate_recordset(null::public.rubric_check_score, m.ticks) l where a.course_id = p_class),
    n as (select t.enrollment_id, t.assessment_id, t.id as try, q.question_id, q.given_points, q.given_level, q.note as said,
                 q.saved_at, v.reason, v.points, v.note, v.note_only_me, v.updated_at
            from public.quiz_attempt t join public.assessment a on a.id = t.assessment_id
            join (select attempt_id, question_id from public.quiz_answer union select attempt_id, question_id from public.quiz_review) x
              on x.attempt_id = t.id
            left join public.quiz_answer q on q.attempt_id = x.attempt_id and q.question_id = x.question_id
            left join public.quiz_review v on v.attempt_id = x.attempt_id and v.question_id = x.question_id
           where a.course_id = p_class)
    select enrollment_id, assessment_id, 'score', '{}'::jsonb, fv_move.score(score_mode, value, out_of),
           fv_move.held(enrollment_id, assessment_id, 'value', updated_at)
      from s where score_mode in ('points', 'complete') and value is not null
    union all
    select enrollment_id, assessment_id, 'level', fv_move.whole_level(assessment_id), fv_move.level(value, modifier),
           fv_move.held(enrollment_id, assessment_id, 'value', updated_at)
      from s where score_mode = 'proficiency' and rubric_id is null and not has_levels and value >= 1
    union all
    select enrollment_id, assessment_id, 'status', '{}',
           to_jsonb(case status when 'NS' then 'missing' when 'EXC' then 'excused' else 'late' end),
           fv_move.held(enrollment_id, assessment_id, 'status', updated_at) from s where status is not null
    union all
    select enrollment_id, assessment_id, 'comment', '{}', fv_move.written(comment),
           fv_move.held(enrollment_id, assessment_id, 'comment', updated_at) from s where btrim(comment) <> ''
    union all
    select enrollment_id, assessment_id, 'note', '{}', fv_move.written(report_note),
           fv_move.held(enrollment_id, assessment_id, 'note', updated_at) from s where btrim(report_note) <> ''
    union all
    select enrollment_id, assessment_id, p.part, jsonb_build_object('competency', tag_id), p.put,
           fv_move.held(enrollment_id, assessment_id, 'tag:' || tag_id, updated_at)
      from t cross join lateral (values ('level', fv_move.level(value, modifier)), ('line', fv_move.written(comment))) p (part, put)
     where p.put is not null
    union all
    select enrollment_id, assessment_id, p.part, jsonb_build_object('criterion', criterion_id), p.put,
           fv_move.held(enrollment_id, assessment_id, 'crit:' || criterion_id, updated_at)
      from r cross join lateral (values ('level', fv_move.level(value, modifier)), ('line', fv_move.written(comment)),
                                        ('beyond', fv_move.written(beyond)), ('own', fv_move.written(own_comment))) p (part, put)
     where p.put is not null
    union all
    select enrollment_id, assessment_id, 'tick', jsonb_build_object('checkbox', check_id), 'true',
           fv_move.held(enrollment_id, assessment_id, 'check:' || check_id, created_at) from k
    union all
    select d.enrollment_id, d.assessment_id, 'reading',
           jsonb_build_object('period', case d.period when 'boy' then 'start' when 'moy' then 'middle' else 'end' end),
           jsonb_build_array(d.orf_wrc, d.orf_errors, d.maze_correct, d.maze_incorrect), d.updated_at
      from public.dibels_score d join public.assessment a on a.id = d.assessment_id where a.course_id = p_class
    union all
    select x.student, a.id, 'separate', '{}', 'true', a.created_at
      from public.assessment a cross join lateral unnest(fv_move.ids(a.collab_config->'gradedSeparately')) x (student)
     where a.course_id = p_class and a.collab_mode <> 'none'
    union all
    select g.key::uuid, a.id, 'separate',
           jsonb_build_object(case when exists (select 1 from fv.criterion c where c.id = x.id) then 'criterion' else 'competency' end, x.id),
           'true', a.created_at
      from public.assessment a
     cross join lateral jsonb_each(case when jsonb_typeof(a.collab_config->'apart') = 'object' then a.collab_config->'apart' else '{}' end) g
     cross join lateral unnest(fv_move.ids(g.value)) x (id)
     where a.course_id = p_class and a.collab_mode <> 'none'
    union all
    select l.enrollment_id, l.assessment_id, 'writeOn', '{}', to_jsonb(l.write_on::text), l.updated_at
      from public.quiz_write_later l where l.course_id = p_class
    union all
    (select distinct on (t.enrollment_id, t.assessment_id) t.enrollment_id, t.assessment_id, 'quiz', '{}'::jsonb,
            t.marked || jsonb_build_object('try', t.id), t.marked_at
       from public.quiz_attempt t join public.assessment a on a.id = t.assessment_id
      where a.course_id = p_class and t.marked is not null order by t.enrollment_id, t.assessment_id, t.marked_at desc)
    union all
    select enrollment_id, assessment_id, p.part, jsonb_build_object('try', try, 'question', question_id), p.put, p.at
      from n cross join lateral (values
           ('assessed', case when given_level is not null then jsonb_build_object('level', given_level)
                             when given_points is not null then jsonb_build_object('points', given_points) end, saved_at),
           ('review', case when reason in ('changed', 'answer') then jsonb_build_object('reason', reason, 'points', points)
                           when reason is not null then jsonb_build_object('reason', reason) end, updated_at),
           ('remark', case when coalesce(note, said) is not null then
                jsonb_build_object('text', coalesce(note, said), 'onlyMe', note is not null and note_only_me) end,
            coalesce(updated_at, saved_at))) p (part, put, at)
     where p.put is not null
    union all
    select w.enrollment_id, w.assessment_id, 'wrote', '{}', jsonb_object_agg(
               case when w.target = 'points' then 'score/' else 'level/' || w.target end,
               case when w.target = 'points' then jsonb_build_object(
                        'put', jsonb_build_object('points', w.mark->'score', 'outOf', w.mark->'outOf'),
                        'from', jsonb_build_object('points', coalesce(w.mark->'sugg', w.mark->'score'),
                                                   'outOf', case when w.mark ? 'sugg' then w.mark->'suggOutOf' else w.mark->'outOf' end))
                    else jsonb_build_object(
                        'put', fv_move.level((w.mark->>'score')::numeric, (w.mark->>'mod')::integer),
                        'from', case when w.mark ? 'sugg' then fv_move.level((w.mark->>'sugg')::numeric, 0)
                                     else fv_move.level((w.mark->>'score')::numeric, (w.mark->>'mod')::integer) end) end), max(w.changed_at)
      from public.quiz_written_mark w join public.assessment a on a.id = w.assessment_id
     where a.course_id = p_class and w.mark->>'score' is not null group by 1, 2
    union all
    (select distinct on (v.enrollment_id, v.assessment_id) v.enrollment_id, v.assessment_id, 'revision', '{}'::jsonb,
            jsonb_build_object('whatToFix', v.what_to_fix, 'reviseBy', v.revise_by, 'criteria', to_jsonb(v.criterion_ids),
                               'version', v.first_version, 'first', fv_move.copy(v.first_grade, v.assessment_id),
                               'isDone', v.state = 'done'), v.updated_at
       from public.revision_request v where v.course_id = p_class and v.state <> 'cancelled'
      order by v.enrollment_id, v.assessment_id, v.created_at desc)
$$;

-- What was emptied, and when, so nothing older that arrives late can fill it again.
create or replace function fv_move.marks_emptied(p_class uuid) returns table (student uuid, work uuid, part text, about jsonb, made_at timestamptz)
language sql stable set search_path = '' as $$
    select m.enrollment_id, a.id, p.part, p.about, m.changed_at
      from public.mark_change m join public.assessment a on a.id = m.assessment_id
     cross join lateral (select split_part(m.part, ':', 1) as kind, nullif(split_part(m.part, ':', 2), '')::uuid as id) x
     cross join lateral (
        select case when a.score_mode in ('points', 'complete') then 'score' else 'level' end as part, '{}'::jsonb as about
         where x.kind = 'value'
        union all select x.kind, '{}' where x.kind in ('status', 'comment')
        union all select v, jsonb_build_object('criterion', x.id) from unnest(array['level', 'line', 'beyond', 'own']) v
                   where x.kind = 'crit' and exists (select 1 from fv.criterion c where c.id = x.id and c.class_id = p_class)
        union all select v, jsonb_build_object('competency', x.id) from unnest(array['level', 'line']) v
                   where x.kind = 'tag' and exists (select 1 from fv.competency c where c.id = x.id and c.class_id = p_class)
        union all select 'tick', jsonb_build_object('checkbox', x.id)
                   where x.kind = 'check' and exists (select 1 from fv.checkbox c where c.id = x.id and c.class_id = p_class)) p
     where a.course_id = p_class
$$;

create or replace function fv_move.part(p_class uuid, p_change uuid, p_edit jsonb, p_at timestamptz) returns fv.mark_part
language plpgsql stable set search_path = '' as $$
declare
    _p fv.mark_part := fv.mark_from(p_class, p_edit);
begin
    _p.made_at := p_at;
    _p.change_id := p_change;
    _p.number := fv_move.turn(p_class);
    return _p;
end;
$$;

create or replace function fv_move.marks(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _change uuid := fv_move.change_of(p_class);
begin
    insert into fv.mark_part
    select p.* from fv_move.marks_now(p_class) m
     cross join lateral fv_move.part(p_class, _change,
               jsonb_build_object('student', m.student, 'work', m.work, 'part', m.part, 'put', m.put) || m.about, m.made_at) p;
    insert into fv.mark_part
    select p.* from fv_move.marks_emptied(p_class) m
     cross join lateral fv_move.part(p_class, _change,
               jsonb_build_object('student', m.student, 'work', m.work, 'part', m.part) || m.about, m.made_at) p
        on conflict do nothing;
    insert into fv.mark_line select * from fv.mark_part where class_id = p_class;
    insert into fv.mark_line
    select p.* from public.mark_change m join public.assessment a on a.id = m.assessment_id
     cross join lateral fv_move.part(p_class, _change, jsonb_build_object('student', m.enrollment_id, 'work', a.id,
               'part', case m.part when 'all' then 'cleared_all' else 'cleared' end, 'put', true), m.changed_at) p
     where a.course_id = p_class and m.part in ('all', 'marks');
end;
$$;
