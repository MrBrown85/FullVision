-- Whether a student is Missing or Excused on a piece of work.
create function fv.is_withheld(p_student uuid, p_assessment uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.mark_part where student_id = p_student and assessment_id = p_assessment
                      and part = 'status' and status in ('missing', 'excused'))
$$;

-- What one student may see of the teacher's marking of one piece of work: the grade as it was last returned, the marks on
-- their work that came with it, and what they were asked to do again. Taken back, it is all hidden. On work a group hands in
-- together, the marks are on whatever any of them sent, but for one who is Missing or Excused. A student's page is to read
-- this, and never the marks.
create function fv.student_has(p_student uuid, p_assessment uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'given', g.given, 'before', case when g.updated_at is not null then g.before end,
        'returnedAt', g.returned_at, 'updatedAt', g.updated_at,
        'marks', case when g.taken_back_at is null and a.shows_markup and not fv.is_withheld(p_student, a.id) then coalesce((
            select jsonb_agg(jsonb_build_object('id', m.id, 'handin', m.handin_id, 'file', m.file_id, 'put', m.given)
                             order by m.id)
              from fv.markup m join fv.handin h on h.id = m.handin_id and h.gone_at is null
             where h.assessment_id = a.id and m.given is not null
               and (h.student_id = p_student or a.group_work = 'group' and a.way <> 'alone'
                    and not fv.is_withheld(h.student_id, a.id)
                    and exists (select 1 from jsonb_array_elements(a.groups) mates
                                 where mates ? p_student::text and mates ? h.student_id::text))), '[]')
            else '[]' end,
        'revision', case when g.taken_back_at is null then r.put end)
      from fv.assessment a
      left join fv.mark_return g on g.assessment_id = a.id and g.student_id = p_student
      left join fv.mark_part r on r.assessment_id = a.id and r.student_id = p_student and r.part = 'revision'
     where a.id = p_assessment
$$;
