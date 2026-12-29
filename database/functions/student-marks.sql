-- What came back with a student's work: the marks on it, what they were asked to do again, and what they said of it. All of
-- it is hidden while the work is taken back, and the marks while they are Missing or Excused.
create function fv.is_taken_back(p_student uuid, p_assessment uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.mark_return g
                    where g.student_id = p_student and g.assessment_id = p_assessment and g.taken_back_at is not null)
$$;

create function fv.sees_marks(p_student uuid, p fv.assessment) returns boolean
language sql stable set search_path = '' as $$
    select p.shows_markup and not fv.is_taken_back(p_student, p.id) and not fv.is_withheld(p_student, p.id)
$$;

-- The given marks on pages, page by page: { file, marks }.
create function fv.marks_seen(p_student uuid, p fv.assessment) returns setof jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('file', m.file_id, 'at', max(m.given_at), 'marks', jsonb_agg(m.given || jsonb_build_object('id', m.id)
                                                                                            order by (m.given->>'place')::integer, m.id))
      from fv.markup m
      join fv.file f on f.id = m.file_id and f.gone_at is null
      join fv.handin h on h.id = m.handin_id and h.gone_at is null
     where fv.sees_marks(p_student, p) and h.assessment_id = p.id and h.student_id = any (fv.seen_mates(p_student, p)) and m.given is not null
     group by m.file_id
$$;

create function student_submit.markup(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _a fv.assessment;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _a from fv.listed(_v, p_work);
    if _a.id is null then return fv.no('not_found'); end if;
    return jsonb_build_object('ok', true, 'files', (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'file_id', m->'file', 'marks', jsonb_build_object('v', 1, 'marks', m->'marks'),
                   'given_at', m->'at')
                   order by m->>'file'), '[]') from fv.marks_seen(p_student, _a) m));
end;
$$;

-- How many pages of the work have marks, of how many, and the notes among them. Null: none do.
create function fv.marks_counted(p_student uuid, p fv.assessment) returns jsonb
language sql stable set search_path = '' as $$
    select case when count(*) > 0 then jsonb_build_object(
        'pages', count(*),
        'work_pages', (select count(*) from fv.file f where f.kind = 'page' and f.gone_at is null and f.arrived_at is not null
                          and f.handin_id in (select distinct on (h.student_id) h.id from fv.handin h
                                               where h.assessment_id = p.id and h.gone_at is null and h.student_id = any (fv.mates(p_student, p))
                                               order by h.student_id, h.version desc)),
        'notes', sum((select count(*) from jsonb_array_elements(m->'marks') k where k->>'type' = 'note'))) end
      from fv.marks_seen(p_student, p) m
$$;

-- Whether a teacher has begun to mark a revision: a mark of theirs has changed since it came in, or there is one on it.
create function fv.is_marked_since(p fv.handin) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.markup m where m.handin_id = p.id and m.gone_at is null)
        or exists (select 1 from fv.mark_part m where m.student_id = p.student_id and m.assessment_id = p.assessment_id
                      and fv.mark_is_given(m.part) and m.made_at > p.created_at)
           and fv.mark_copy(p.student_id, p.assessment_id) is distinct from (
               select g.given from fv.mark_return g where g.student_id = p.student_id and g.assessment_id = p.assessment_id)
$$;

-- When it was asked for. The Return that ends it writes that it is done, which is later.
create function fv.asked_again_at(p fv.mark_part) returns timestamptz
language sql stable set search_path = '' as $$
    select coalesce(max(l.made_at), p.made_at)
      from fv.mark_line l left join fv.change c on c.id = l.change_id
     where l.student_id = p.student_id and l.assessment_id = p.assessment_id and l.part = 'revision'
       and l.put->>'isDone' = 'false' and l.made_at <= p.made_at and c.is_withdrawn is not true
$$;

-- What a student was asked to do again, and how far it has got: open, sent, grading or returned.
create function fv.revision_of(p_student uuid, p_assessment uuid) returns jsonb
language sql stable set search_path = '' as $$
    select r.put || jsonb_build_object(
               'askedAt', fv.asked_again_at(r), 'in', v.id, 'inVersion', v.version, 'inBy', v.by_student, 'inAt', v.created_at,
               'state', case when (r.put->>'isDone')::boolean then 'returned' when v.id is null then 'open'
                             when g.returned_at > v.created_at then 'returned'
                             when fv.is_marked_since(v) then 'grading' else 'sent' end)
      from fv.mark_part r
      left join lateral (select h.* from fv.handin h
                          where h.student_id = p_student and h.assessment_id = p_assessment and h.gone_at is null
                            and h.version > (r.put->>'version')::integer order by h.version desc limit 1) v on true
      left join fv.mark_return g on g.student_id = p_student and g.assessment_id = p_assessment
     where r.student_id = p_student and r.assessment_id = p_assessment and r.part = 'revision' and r.put is not null
$$;

create function fv.page_revision(p_student uuid, p fv.assessment) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'state', r->'state', 'what_to_fix', r->'whatToFix', 'revise_by', r->'reviseBy', 'criterion_ids', (
                   select coalesce(jsonb_agg(fv.row_here(fv.rubric_of(p), x.key) order by x.n), '[]')
                     from jsonb_array_elements_text(r->'criteria') with ordinality x(key, n)),
               'keep_grade', true, 'grade_hidden', false, 'first_version', r->'version',
               'first_sent_at', (select h.created_at from fv.handin h where h.student_id = p_student and h.assessment_id = p.id
                                    and h.version = (r->>'version')::integer and h.gone_at is null
                                    and h.created_at <= (r->>'askedAt')::timestamptz),
               'first_grade', case when not fv.is_withheld(p_student, p.id) then fv.grade_shown(nullif(r->'first', 'null'), p) end,
               'revision_version', v.version, 'revision_sent_at', v.created_at,
               'revision_note', case when v.by_student then v.note end, 'revision_late', v.is_late, 'asked_at', r->'askedAt')
      from fv.revision_of(p_student, p.id) r left join fv.handin v on v.id = (r->>'in')::uuid
     where r is not null and not fv.is_taken_back(p_student, p.id)
$$;

create function fv.sense_word(p boolean) returns text
language sql immutable set search_path = '' as $$ select case p when true then 'yes' when false then 'not_sure' end $$;

create function fv.page_reflection(p_student uuid, p_assessment uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'makes_sense', fv.sense_word(f.makes_sense), 'question', f.question, 'plan', f.plan, 'went_well', f.went_well,
               'sent_at', f.sent_at, 'answer', f.answer->'words', 'answered_at', f.answer->'at',
               'sense_now', fv.sense_word(f.makes_sense_now), 'follow_up', f.followup,
               'follow_up_answer', f.followup_answer->'words', 'follow_up_answered_at', f.followup_answer->'at',
               'answer_new', f.answer is not null and f.answer_seen_at is null
                             or f.followup_answer is not null and f.followup_seen_at is null)
      from fv.feedback f
     where f.student_id = p_student and f.assessment_id = p_assessment and f.gone_at is null
       and not fv.is_taken_back(p_student, p_assessment)
$$;

create function student_submit.feedback(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v     fv.visit := fv.visit_of(p_session, p_student);
    _class fv.class;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _class from fv.class where id = _v.class;
    return jsonb_build_object(
        'ok', true, 'v', 1, 'reflect_on_feedback', _class.reflect,
        'show_my_learning', coalesce((select show_overall from fv.student where id = p_student), _class.show_overall),
        'assessments', (
            select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'marks', w.marks, 'revision', w.revision, 'reflection', w.reflection)
                                      order by a.assigned nulls first, a.position, a.created_at, a.id), '[]')
              from fv.assessment a
             cross join lateral (select fv.marks_counted(p_student, a) as marks, fv.page_revision(p_student, a) as revision,
                                        case when _class.reflect then fv.page_reflection(p_student, a.id) end as reflection) w
             where a.class_id = _v.class and fv.is_listed(a, p_student, _v.today)
               and num_nonnulls(w.marks, w.revision, w.reflection) > 0),
        'last_plan', (
            select jsonb_build_object('assessment_id', f.assessment_id, 'plan', f.plan, 'sent_at', f.plan_at) from fv.feedback f
             where f.student_id = p_student and f.gone_at is null and f.plan is not null and _class.reflect
               and not fv.is_taken_back(p_student, f.assessment_id) order by f.plan_at desc, f.id limit 1));
end;
$$;

-- All of it for one piece of work, as Demo Mode's stand-in answers it too: the grade, the marks and what was asked again.
create function fv.student_has(p_student uuid, p_assessment uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'given', g.given, 'before', case when g.updated_at is not null then g.before end,
        'returnedAt', g.returned_at, 'updatedAt', g.updated_at,
        'marks', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'handin', m.handin_id, 'file', m.file_id, 'put', m.given)
                                            order by (m.given->>'place')::integer, m.id), '[]')
                    from fv.markup m join fv.handin h on h.id = m.handin_id and h.gone_at is null
                   where fv.sees_marks(p_student, a) and h.assessment_id = a.id and m.given is not null
                     and h.student_id = any (fv.seen_mates(p_student, a))),
        'revision', (select r.put from fv.mark_part r where r.assessment_id = a.id and r.student_id = p_student
                        and r.part = 'revision' and not fv.is_taken_back(p_student, a.id)))
      from fv.assessment a left join fv.mark_return g on g.assessment_id = a.id and g.student_id = p_student
     where a.id = p_assessment
$$;

grant execute on function student_submit.markup(text, uuid, uuid, text), student_submit.feedback(text, uuid, text) to fv_student_submit;
