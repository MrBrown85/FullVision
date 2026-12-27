-- What a student may send for each piece of work now, and what is in.
create function fv.takes_words(p_takes text[]) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_object_agg(k, k = any (p_takes)) from unnest(array['photos', 'files', 'writing', 'recording', 'link']) k
$$;

create function fv.work_in(p_visit fv.visit, p fv.assessment, p_is_open boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'submission_id', h.id, 'sent_at', h.created_at, 'sent_by', case when h.by_student then 'student' else 'teacher' end,
               'on_paper', h.on_paper, 'is_late', h.is_late, 'note', h.note,
               'pages', (select count(*) from fv.file f where f.handin_id = h.id and f.kind = 'page' and f.gone_at is null),
               'writing', case when h.writing is not null then char_length(fv.writing_words(h.writing)) end,
               'kept', (select fv.document_ending(f.type) from fv.file f where f.handin_id = h.id and f.kind = 'original' and f.gone_at is null
                           and fv.document_ending(f.type) <> 'docx' limit 1),
               'grading', b.is_begun, 'can_change', h.by_student and not b.is_begun and p_is_open,
               'can_send', not h.by_student and not h.on_paper and not b.is_begun and p_is_open
                           and not fv.is_revising(p_visit.student, p.id))
      from fv.handed_in(p_visit.student, p.id) h, lateral (select fv.is_begun(p_visit.student, p.id) as is_begun) b
$$;

create function student_submit.work(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v     fv.visit := fv.visit_of(p_session, p_student);
    _class fv.class;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _class from fv.class where id = _v.class;
    return jsonb_build_object('ok', true, 'v', 1, 'send_work', _class.send_work, 'reflect_on_feedback', _class.reflect, 'assessments', (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'id', a.id, 'students_send', case when a.takes = '{}' then 'nothing' when 'files' = any (a.takes) then 'photos_files' else 'photos' end,
                   'takes', fv.takes_words(a.takes), 'open', o.is_open, 'closes_on', w.closes, 'late_now', w.is_late,
                   'draft', (select jsonb_build_object('rev', d.rev, 'chars', d.chars, 'saved_at', d.saved_at) from fv.draft d
                              where d.student_id = p_student and d.assessment_id = a.id),
                   'sent', i.sent,
                   'sending', (select jsonb_build_object(
                                          'submission_id', s.id, 'intent', case when s.kind = 'replace' then 'replace' else 'new' end,
                                          'started_at', s.started_at, 'finish_by', s.started_at + interval '2 hours',
                                          'pages', (select count(*) from fv.sending_file f where f.sending_id = s.id and f.kind = 'page'))
                                 from fv.sending s where s.student_id = p_student and s.assessment_id = a.id
                                  and s.started_at >= now() - interval '2 hours'))
                   order by a.assigned nulls first, a.position, a.created_at, a.id), '[]')
          from fv.assessment a
         cross join lateral fv.work_window(a, _v.today) w
         cross join lateral (select _class.send_work and a.takes <> '{}' and w.is_open as is_open) o
         cross join lateral (select fv.work_in(_v, a, o.is_open) as sent) i
         where a.class_id = _v.class and fv.is_listed(a, p_student, _v.today) and (a.takes <> '{}' or i.sent is not null)));
end;
$$;

-- Nothing is taken out of the bucket yet: that is Colin's to say (README.md). So the page's server is given nothing to remove.
create function student_submit.removal_batch(p_most integer) returns jsonb
language sql stable security definer set search_path = '' as $$ select '{"ok": true, "items": [], "left": 0}'::jsonb $$;

grant execute on function student_submit.work(text, uuid, text), student_submit.removal_batch(integer) to fv_student_submit;
