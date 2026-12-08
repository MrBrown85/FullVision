-- Undo for migrations/2026120801_quiz_writes_later.sql (2026-12-08). It puts get_class_bundle and the student's five
-- quiz routes back byte for byte (their live md5s, read on gradebook-prod on 2026-12-08) by taking the file's edits
-- out, puts the two-argument window back as live has it, and drops set_quiz_write_later, the one-student window and
-- the table quiz_write_later. Dropping the table deletes every Writes Later day a teacher set: the students it named
-- then write by the class's own window, as before the file. Safe to run twice, and on a database the file never
-- touched. It stops with nothing changed if any of the six is neither live's nor as the file leaves it.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _md5  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3', '606955fa0f0010656eabbd8eb187c4c6'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'f9db4df40fe4c349eeca8c96ba26e911', 'a4df6f6d689772ffa0a2e3e111aa7957'),
            ('student_submit.quiz_send(text,uuid,uuid,text)', 'ebd17424915013d30d69e83c50f1f7de', 'bdbf749a3debbbb67c8e70c42afdd05f'),
            ('student_submit.quiz_list(text,uuid,text)', '51453e03b4293ff17eb598ab653dc0f2', '4ee1ddd51e69a92d942ffc469ed6e6a0'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22', 'b6a161785de01b03a86f9fbc8b5a2df8'),
            ('public.get_class_bundle(uuid,bigint)', '34f907b4d3dc6f442f37e4f82267fd55', 'd4a7746139c21204ada79f487decb663')
            -- FINGERPRINTS-END
        ) as v(fn, live, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live and _md5 <> _f.becomes then
            raise exception '% is neither live''s nor as 2026120801 leaves it (md5 %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
end
$guard$;

-- The two-argument window, as live has it.
CREATE OR REPLACE FUNCTION student_submit._quiz_window(p_assessment_id uuid, p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- The piece as a quiz this class's students may open, or null: in this class, listed today in the
    -- class's time zone (not a Draft, assigned), not DIBELS, not a pair or group piece (save_quiz refuses
    -- those, but the teacher may switch a quiz's piece to Pairs or Groups after), with a quiz. Open and
    -- closed are read as _work_window reads Student Work's, from the quiz's own after_due and accept_until.
    select jsonb_build_object(
               'tries', z.tries,
               -- 2026120204: 'term' closes on the last day of the reporting term that holds the due date. With no
               -- due date, or no term holding it, t.ends is null and the quiz stays open.
               'open', case z.after_due when 'until' then d.today <= z.accept_until
                                        when 'stop' then a.due_date is null or d.today <= a.due_date
                                        when 'term' then t.ends is null or d.today <= t.ends
                                        else true end,
               'closes_on', case z.after_due when 'until' then z.accept_until when 'stop' then a.due_date
                                             when 'term' then t.ends end)
      from assessment a
      join course c on c.id = a.course_id
      join quiz z on z.assessment_id = a.id
     cross join lateral (select (now() at time zone public._fv_timezone(c.timezone))::date as today) d
     cross join lateral (select case when z.after_due = 'term'
                                     then public._term_last_day(c.reporting_terms, a.due_date) end as ends) t
     where a.id = p_assessment_id and a.course_id = p_course_id and a.score_mode <> 'dibels'
       and a.collab_mode = 'none' and student_submit._listed(a, d.today);
$function$;
revoke all on function student_submit._quiz_window(uuid,uuid) from public, anon, authenticated, service_role;

-- The file's edits, each taken out whole.
do $undo$
declare
    _e     record;
    _def   text;
    _hits  int;
begin
    for _e in
        select * from (values
            ('student_submit.quiz(text,uuid,uuid,text,boolean)',
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$,
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)',
             $b$'closed', not _open, 'closes_on', _w->'closes_on',
                                  -- 2026120801: a Writes Later day: the day it opens, while to come, and the day.
                                  'opens_on', _w->'opens_on', 'writes_on', _w->'writes_on'),$b$,
             $a$'closed', not _open, 'closes_on', _w->'closes_on'),$a$),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$,
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$),
            ('student_submit.quiz_send(text,uuid,uuid,text)',
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$,
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$),
            ('student_submit.quiz_list(text,uuid,text)',
             $b$cross join lateral (select student_submit._quiz_window(z.assessment_id, a.course_id, p_enrollment_id) as w) w$b$,
             $a$cross join lateral (select student_submit._quiz_window(z.assessment_id, a.course_id) as w) w$a$),
            ('student_submit.quiz_list(text,uuid,text)',
             $b$                   'has_open_try', x.open_try,
                   -- 2026120801: a Writes Later day: the day it opens, while to come, and the day.
                   'opens_on', x.w->'opens_on', 'writes_on', x.w->'writes_on')$b$,
             $a$                   'has_open_try', x.open_try)$a$),
            ('student_submit.quiz_list(text,uuid,text)',
             $b$          from (select z.assessment_id as id, (w.w->>'open')::boolean as open, w.w,$b$,
             $a$          from (select z.assessment_id as id, (w.w->>'open')::boolean as open,$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$,
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $b$    -- 2026120801: the answers wait while a classmate still has to write it: one with a Writes Later day, not marked
    -- Missing or Excused, not withdrawn, who may still answer: a reopened try not sent (confirmed or not: they can
    -- still answer), or, with no confirmed try, their window open or still to come with a try to use (one open and
    -- not sent, tries left, or unlimited tries).
    -- Until then a quiz that shows which were right gives the grade and this student's own answers, nothing more.
    if _z.shows in ('right', 'answers') and exists (
           select 1 from quiz_write_later l
             join enrollment e on e.id = l.enrollment_id and e.withdrawn_at is null
            cross join lateral (select student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, l.enrollment_id) as w) o
            where l.assessment_id = p_assessment_id and l.enrollment_id <> p_enrollment_id
              and not exists (select 1 from score sc where sc.enrollment_id = l.enrollment_id
                                and sc.assessment_id = p_assessment_id and sc.status in ('NS', 'EXC'))
              and (exists (select 1 from quiz_attempt t where t.assessment_id = p_assessment_id
                             and t.enrollment_id = l.enrollment_id and t.sent_at is null and t.reopened_at is not null)
                   or (not exists (select 1 from quiz_attempt t where t.assessment_id = p_assessment_id
                                     and t.enrollment_id = l.enrollment_id and t.marked is not null)
                       and ((o.w->>'open')::boolean or o.w->>'opens_on' is not null)
                       and (_z.tries = 0
                            or exists (select 1 from quiz_attempt t where t.assessment_id = p_assessment_id
                                         and t.enrollment_id = l.enrollment_id and t.sent_at is null)
                            or (select count(*) from quiz_attempt t where t.assessment_id = p_assessment_id
                                  and t.enrollment_id = l.enrollment_id and t.reopened_at is null) < _z.tries)))) then
        return jsonb_build_object('ok', true, 'returned', true, 'shows', _z.shows, 'wait', true)
            || case when _z.add_total
                    then jsonb_build_object('total', jsonb_build_object('earned', _t.marked->'earned', 'possible', _t.marked->'possible'))
                    else '{}'::jsonb end
            || jsonb_build_object('questions', coalesce((
                   select jsonb_agg(q.e || jsonb_build_object(
                                        'your_answer', (select n.answer from quiz_answer n
                                                         where n.attempt_id = _t.id and n.question_id = (q.e->>'id')::uuid))
                                    order by q.n)
                     from jsonb_array_elements(student_submit._quiz_questions(p_assessment_id, _t.question_order)) with ordinality q(e, n)),
                   '[]'::jsonb));
    end if;
    -- 4. What the quiz shows.$b$,
             $a$    -- 4. What the quiz shows.$a$),
            ('public.get_class_bundle(uuid,bigint)',
             $b$                       -- 2026120801: Writes Later, the students (their ix) with a day, and the day.
                       'quiz_later', (
                           select jsonb_agg(jsonb_build_array(enr.ix, l.write_on) order by enr.ix)
                             from public.quiz_write_later l join enr on enr.id = l.enrollment_id
                            where l.assessment_id = asm.id),
                       'quiz_assessing', ($b$,
             $a$                       'quiz_assessing', ($a$)
        ) as v(sig, edit_from, edit_to)
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.sig));
        _hits := (length(_def) - length(replace(_def, _e.edit_from, ''))) / length(_e.edit_from);
        continue when _hits = 0;  -- not there: live's already (the guard checked its md5)
        if _hits <> 1 then
            raise exception '% has % matches for the edit, expected 1. Nothing was changed.', _e.sig, _hits;
        end if;
        execute replace(_def, _e.edit_from, _e.edit_to);
    end loop;
end
$undo$;

do $check$
declare
    _f    record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-live
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'f9db4df40fe4c349eeca8c96ba26e911'),
            ('student_submit.quiz_send(text,uuid,uuid,text)', 'ebd17424915013d30d69e83c50f1f7de'),
            ('student_submit.quiz_list(text,uuid,text)', '51453e03b4293ff17eb598ab653dc0f2'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22'),
            ('public.get_class_bundle(uuid,bigint)', '34f907b4d3dc6f442f37e4f82267fd55'),
            ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717')
            -- FINGERPRINTS-END
        ) as v(fn, live)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) is distinct from _f.live then
            raise exception '% did not come back as live''s. Nothing was changed.', _f.fn;
        end if;
    end loop;
end
$check$;

drop function if exists public.set_quiz_write_later(uuid, uuid, date, uuid);
drop function if exists student_submit._quiz_window(uuid, uuid, uuid);
drop table if exists public.quiz_write_later;

commit;
