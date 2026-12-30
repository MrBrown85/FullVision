-- Everyone who was ever in the class. One withdrawn is only gone, with all that is theirs.
create or replace function fv_move.students(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.student (id, class_id, person_id, position, designations, is_flagged, show_overall, page_paused, note,
                            created_at, gone_at, number)
    select e.id, e.course_id, e.student_id,
           row_number() over (order by e.roster_position, s.last_name, s.first_name, e.id) - 1,
           e.designations, e.is_flagged, e.show_overall_grade, e.page_paused_at is not null,
           (select string_agg(n.body, E'\n\n' order by n.created_at, n.id) from public.note n where n.enrollment_id = e.id),
           e.enrolled_at, e.withdrawn_at, fv_move.turn(p_class)
      from public.enrollment e join public.student s on s.id = e.student_id where e.course_id = p_class
        on conflict do nothing;

    insert into fv.sticker (id, class_id, student_id, code, is_retired, number)
    select l.id, e.course_id, l.enrollment_id, l.code, l.retired_at is not null, fv_move.turn(p_class)
      from public.scan_label l join public.enrollment e on e.id = l.enrollment_id where e.course_id = p_class
        on conflict do nothing;
$$;

-- The cards that open a student's page, tag and all, so each one printed goes on working, and the devices they opened.
create or replace function fv_move.cards(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.card (id, class_id, student_id, seq, code_tag, password_tag, key_id, works_until, made_at, printed_at,
                         opened_at, stopped_at, locked_at, wrong_tries, wrong_times)
    select k.id, e.course_id, e.id, k.seq, k.code_hmac, k.pw_hmac, k.key_id, k.works_until, k.created_at, k.printed_at,
           k.last_opened_at, k.stopped_at, k.locked_at, k.wrong_tries, k.wrong_times
      from public.student_card k join public.enrollment e on e.id = k.enrollment_id where e.course_id = p_class
        on conflict do nothing;

    insert into fv.student_session (id, token_hash, started_at)
    select distinct d.id, d.token_hash, d.created_at
      from student_submit.device_session d join student_submit.device_session_enrollment p on p.session_id = d.id
      join public.enrollment e on e.id = p.enrollment_id
     where e.course_id = p_class and (d.expires_at is null or d.expires_at > now())
       -- One there when both sides were last the same, and not here now, was logged out of here.
       and p.added_at > fv_move.same_at(p_class)
        on conflict do nothing;
    insert into fv.student_session_place (session_id, student_id, card_id, added_at)
    select p.session_id, p.enrollment_id, p.card_id, p.added_at
      from student_submit.device_session_enrollment p join public.enrollment e on e.id = p.enrollment_id
      join fv.student_session d on d.id = p.session_id where e.course_id = p_class and p.added_at > fv_move.same_at(p_class)
        on conflict do nothing;
$$;
