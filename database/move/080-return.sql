-- What each student has been given of each mark. Under a Draft it is the copy they had; else it is the mark as it is.
create or replace function fv_move.returns(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.mark_return (class_id, student_id, assessment_id, given, before, returned_at, updated_at, seen_at, taken_back_at,
                                pressed_at, change_id, number, note)
    select a.course_id, g.enrollment_id, a.id, c.given, fv_move.copy(g.previous_copy, a.id),
           case when c.given is not null then g.returned_at end, g.updated_at, g.seen_at, case when c.given is null then g.taken_back_at end,
           coalesce(g.return_changed_at, g.returned_at, '-infinity'), fv_move.change_of(p_class), fv_move.turn(p_class),
           case when g.is_draft and g.held_note_at is not distinct from g.returned_at then nullif(btrim(g.held_note), '')
                else (select nullif(btrim(s.report_note), '') from public.score s
                       where s.enrollment_id = g.enrollment_id and s.assessment_id = a.id) end
      from public.grade_return g join public.assessment a on a.id = g.assessment_id
     cross join lateral (select case when g.returned_at is null then null when g.is_draft then fv_move.copy(g.returned_copy, a.id)
                                     else fv.mark_copy(g.enrollment_id, a.id) end as given) c
     where a.course_id = p_class and a.score_mode <> 'dibels'
        on conflict (student_id, assessment_id) do update
           set given = excluded.given, before = excluded.before, returned_at = excluded.returned_at, updated_at = excluded.updated_at,
               seen_at = excluded.seen_at, taken_back_at = excluded.taken_back_at, pressed_at = excluded.pressed_at,
               change_id = excluded.change_id, number = excluded.number, note = excluded.note
         -- Late: a Return or Take Back pressed since the move, unless one was pressed on the new side after it.
         where excluded.pressed_at > fv.mark_return.pressed_at;
$$;
