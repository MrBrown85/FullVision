-- Writes Later: one student writes a quiz on a later day (2026-12-08). NOT APPLIED. Slice H2 of the Quiz Answers
-- Board build (docs/plans/quiz-board-build-plan.md, Stage 3; decision docs/decisions/2026-12-08-quiz-writes-later.md).
-- After 2026120507 (get_class_bundle as that file leaves it): apply that one first.
--
-- THIS FILE DELETES NOTHING AND CHANGES NO EXISTING ROW. It adds one table (empty) and one teacher function, adds one
-- argument to the quiz window, and patches six functions in place.
--
-- == What it is for ==
-- A student away on quiz day writes it later. The teacher gives that student a day (Writes Later, On Dec 9) on the
-- quiz's card. Until then the student is not Missing and not waiting; on that day the quiz opens for them, by the
-- same After Due Date rule the class has, with their day in place of the due date; what they send is graded as
-- anyone's. While a classmate still has to write it, a returned quiz shows the grade and the student's own answers,
-- but not which were right or the right answers (the board's PhoneHeld: "once everyone has written it").
--
-- == What it adds ==
--   public.quiz_write_later   (assessment_id, enrollment_id) -> write_on, the day that student writes. One row a
--                             student a quiz; none for everyone else. Row security on, no policy, no grant: only the
--                             functions below read or write it. Gone with its quiz, piece, class or enrollment.
--   public.set_quiz_write_later(p_assessment_id, p_enrollment_id, p_write_on, p_idempotency_key)
--                             the teacher's: a day sets it, null takes it off. Idempotent (fv_idem_check). Takes the
--                             piece, its quiz, then the class's lock (_grade_return_lock_first), then the row, as
--                             confirm_quiz does; a change moves the class's version (_touch_course_sync_cursor), so
--                             every device reads the bundle again. Refuses a piece with no quiz, a student not in the
--                             class or withdrawn, a day before the class's today, and a day outside 2000 to 2100.
--   student_submit._quiz_window(p_assessment_id, p_course_id, p_enrollment_id)
--                             the one rule for when a quiz is open, now for one student (it replaces the two-argument
--                             one, which is dropped). With no day for the student it answers exactly as before. With
--                             one: closed before that day (opens_on says when), and from it the quiz's own After Due
--                             Date rule with that day as the due date: No closes after it, Until End of Term at the end
--                             of the term that holds it, and an Until day before it reads as Keep Accepting, the rule
--                             2026120201 holds every due date to. New keys: opens_on (the day, while it is still to
--                             come) and writes_on (the day, or null). A student marked Missing or Excused on the
--                             piece has no day: the status wins, and the class's window is theirs.
--
-- == What it changes that exists ==
-- Each is one or two exact edits, behind its md5 (as live has it, or as this file leaves it):
--   student_submit.quiz, quiz_save, quiz_send, quiz_result, quiz_list   ask the window for this student.
--   student_submit.quiz        the quiz's info also says opens_on and writes_on.
--   student_submit.quiz_list   each quiz also says opens_on and writes_on.
--   student_submit.quiz_result while a classmate with a day still has to write it (not Missing, Excused or withdrawn;
--                             and either a reopened try not sent, or, with no confirmed try, their window open or
--                             still to come with a try still to use: one open and not sent, tries left, or unlimited
--                             tries), a
--                             quiz that shows which were right is returned with wait: true and the student's own
--                             answers only: no result, note, answer or why. shows grade is as before. The student's
--                             own grade and total are as before.
--   public.get_class_bundle    each assessment gains quiz_later: [[ix, day], ...] by the bundle's students, or null.
-- The student-submit edge function passes opens_on, writes_on and wait on (supabase/functions/student-submit/
-- quiz-routes.ts); until it is deployed the student page reads the quiz as before (no day, no wait).
--
-- == What it does to existing rows ==
-- Nothing. The table starts empty, so every window, list and result answers as it does today.
--
-- == What applying it accepts ==
-- A student with a day may not start the quiz before it, even while it is open to the class. With No after the due
-- date the student gets exactly their day; with no due date the quiz closes to them after their day. While a classmate
-- still has to write it, students given a quiz that shows which were right see only their own answers. A Writes
-- Later day is not copied with a piece, nor kept in a backup.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns what it patches; each of
-- the seven functions it patches is the one it was written against, or as this file leaves it (a second run); the
-- functions it calls are live's; the table and new function are absent or this file's. Its last step checks every
-- md5, the grants and the table's row security.
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted by text (students by their index). Time zone: the class's day is worked out
-- from the class's own zone, as before. Version: the guard stops on anything but 17. Search path: the file sets its
-- own and every function pins its own. The applying role: its ownership is checked; grants are set by name. No
-- backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- Short ones. Making the table with its three foreign keys takes share row exclusive on assessment, enrollment and
-- quiz until the file commits (a moment): a save to those tables in flight is waited for up to five seconds, and one
-- that starts meanwhile waits for the commit; past five seconds the file stops with "lock timeout" and nothing is
-- applied: run it again. Each function is replaced in a moment. set_quiz_write_later takes the piece (key share), the
-- quiz (key share), then the class's lock, then its row, the order confirm_quiz and note_quiz_answer take; no
-- student path takes the class's lock, and the student paths only read the new table.
--
-- == How to apply ==
-- Only on the owner's OK, after 2026120507. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-08-quiz-writes-later.md).
--   0. local-test/quiz-writes-later-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-writes-later-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named quiz_writes_later.
--   3. local-test/quiz-writes-later-live-postcheck.sql. Every row ok.
--   4. After this pull request merges, deploy the student-submit edge function from main.
--   5. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Undo: local-test/quiz-writes-later-undo.sql. It puts the seven functions back byte for byte, drops the new
-- function and the table (and with it any day a teacher set).
--
-- One transaction: all or nothing. Safe to run twice.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f    record;
    _md5  text;
    _c    text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('public.get_class_bundle(uuid,bigint)'),
                                to_regprocedure('student_submit.quiz(text,uuid,uuid,text,boolean)'),
                                to_regprocedure('student_submit.quiz_list(text,uuid,text)'),
                                to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'),
                                to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'),
                                to_regprocedure('student_submit.quiz_send(text,uuid,uuid,text)'),
                                to_regprocedure('student_submit._quiz_window(uuid,uuid)'))
                  and p.proowner is distinct from _me)
       or (select relowner from pg_class where oid = to_regclass('public.quiz')) is distinct from _me then
        raise exception 'Run this as the owner of the functions it patches and the quiz table (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
            ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d'),
            ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched in place: as live has it (after 2026120507), or as this file leaves it (a second run). The window's two-
    -- argument form is dropped, so on a second run it is absent.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.get_class_bundle(uuid,bigint)', '34f907b4d3dc6f442f37e4f82267fd55', 'd4a7746139c21204ada79f487decb663'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3', '606955fa0f0010656eabbd8eb187c4c6'),
            ('student_submit.quiz_list(text,uuid,text)', '51453e03b4293ff17eb598ab653dc0f2', '4ee1ddd51e69a92d942ffc469ed6e6a0'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22', 'b6a161785de01b03a86f9fbc8b5a2df8'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'f9db4df40fe4c349eeca8c96ba26e911', 'a4df6f6d689772ffa0a2e3e111aa7957'),
            ('student_submit.quiz_send(text,uuid,uuid,text)', 'ebd17424915013d30d69e83c50f1f7de', 'bdbf749a3debbbb67c8e70c42afdd05f'),
            ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717', 'absent')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file makes it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
            ('public.set_quiz_write_later(uuid,uuid,date,uuid)', '17a793c43e9809dc691e061842f26796')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% is there and is not this file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p
                where (p.proname = 'set_quiz_write_later' and p.oid <> coalesce(to_regprocedure('public.set_quiz_write_later(uuid,uuid,date,uuid)'), 0))
                   or (p.proname = '_quiz_window' and p.oid <> coalesce(to_regprocedure('student_submit._quiz_window(uuid,uuid,uuid)'), 0)
                       and p.oid <> coalesce(to_regprocedure('student_submit._quiz_window(uuid,uuid)'), 0))) then
        raise exception 'A function named set_quiz_write_later or _quiz_window is there with other arguments. Nothing was changed.';
    end if;
    if to_regclass('public.quiz_write_later') is not null
       and (select relowner from pg_class where oid = to_regclass('public.quiz_write_later')) is distinct from _me then
        raise exception 'A table named quiz_write_later is there and is not this role''s. Nothing was changed.';
    end if;
    -- The columns the new code reads.
    for _f in
        select * from (values
            ('public.quiz', array['assessment_id', 'tries', 'after_due', 'accept_until', 'shows']),
            ('public.assessment', array['id', 'course_id', 'due_date', 'score_mode', 'collab_mode']),
            ('public.course', array['id', 'timezone', 'reporting_terms']),
            ('public.enrollment', array['id', 'course_id', 'withdrawn_at']),
            ('public.quiz_attempt', array['id', 'assessment_id', 'enrollment_id', 'sent_at', 'reopened_at', 'marked']),
            ('public.score', array['enrollment_id', 'assessment_id', 'status'])
        ) as v(tbl, cols)
    loop
        select string_agg(c, ', ') into _c from unnest(_f.cols) c
         where not exists (select 1 from pg_attribute where attrelid = to_regclass(_f.tbl) and attname = c and not attisdropped);
        if _c is not null then
            raise exception '% has no column %. Nothing was changed.', _f.tbl, _c;
        end if;
    end loop;
end
$guard$;

-- == 2. The table: the day one student writes one quiz ==
create table if not exists public.quiz_write_later (
    assessment_id uuid        not null,
    enrollment_id uuid        not null,
    course_id     uuid        not null,
    write_on      date        not null,
    updated_at    timestamptz not null default now(),
    constraint quiz_write_later_pkey primary key (assessment_id, enrollment_id),
    constraint quiz_write_later_quiz_fkey foreign key (assessment_id) references public.quiz (assessment_id) on delete cascade,
    constraint quiz_write_later_assessment_fkey foreign key (assessment_id, course_id)
        references public.assessment (id, course_id) on delete cascade,
    constraint quiz_write_later_enrollment_fkey foreign key (enrollment_id, course_id)
        references public.enrollment (id, course_id) on delete cascade,
    constraint quiz_write_later_day_check check (write_on between date '2000-01-01' and date '2100-12-31')
);
create index if not exists quiz_write_later_enrollment_idx on public.quiz_write_later (enrollment_id);
create index if not exists quiz_write_later_course_idx on public.quiz_write_later (course_id);
alter table public.quiz_write_later enable row level security;
revoke all on table public.quiz_write_later from public, anon, authenticated, service_role;
comment on table public.quiz_write_later is
    'Writes Later (2026120801): the day one student writes one quiz, in place of its due date. Read by student_submit._quiz_window, quiz_result and get_class_bundle; written by set_quiz_write_later only.';

-- == 3. The window, for one student ==
CREATE OR REPLACE FUNCTION student_submit._quiz_window(p_assessment_id uuid, p_course_id uuid, p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- The piece as a quiz this class's students may open, or null: in this class, listed today in the
    -- class's time zone (not a Draft, assigned), not DIBELS, not a pair or group piece (save_quiz refuses
    -- those, but the teacher may switch a quiz's piece to Pairs or Groups after), with a quiz. Open and
    -- closed are read as _work_window reads Student Work's, from the quiz's own after_due and accept_until.
    -- 2026120801: for one student. With a Writes Later day (quiz_write_later), it is closed before that day
    -- (opens_on) and from it reads the same rule with that day as the due date; an Until day before it reads as
    -- Keep Accepting, as 2026120201 holds every due date. With no day, exactly as before (the stored Until day is
    -- never before the due date).
    select jsonb_build_object(
               'tries', z.tries,
               -- 2026120204: 'term' closes on the last day of the reporting term that holds the due date. With no
               -- due date, or no term holding it, t.ends is null and the quiz stays open.
               'open', d.today >= coalesce(l.write_on, d.today)
                       and case z.after_due when 'until' then coalesce(z.accept_until < u.due, false) or d.today <= z.accept_until
                                            when 'stop' then u.due is null or d.today <= u.due
                                            when 'term' then t.ends is null or d.today <= t.ends
                                            else true end,
               'closes_on', case z.after_due when 'until' then case when coalesce(z.accept_until < u.due, false) then null
                                                                     else z.accept_until end
                                             when 'stop' then u.due
                                             when 'term' then t.ends end,
               'opens_on', case when d.today < l.write_on then l.write_on end,
               'writes_on', l.write_on)
      from assessment a
      join course c on c.id = a.course_id
      join quiz z on z.assessment_id = a.id
      -- A student marked Missing or Excused on the piece has no day: the status wins.
      left join quiz_write_later l on l.assessment_id = a.id and l.enrollment_id = p_enrollment_id
            and not exists (select 1 from score sc where sc.enrollment_id = p_enrollment_id and sc.assessment_id = a.id
                               and sc.status in ('NS', 'EXC'))
     cross join lateral (select (now() at time zone public._fv_timezone(c.timezone))::date as today) d
     cross join lateral (select coalesce(l.write_on, a.due_date) as due) u
     cross join lateral (select case when z.after_due = 'term'
                                     then public._term_last_day(c.reporting_terms, u.due) end as ends) t
     where a.id = p_assessment_id and a.course_id = p_course_id and a.score_mode <> 'dibels'
       and a.collab_mode = 'none' and student_submit._listed(a, d.today);
$function$;
revoke all on function student_submit._quiz_window(uuid,uuid,uuid) from public, anon, authenticated, service_role;

-- == 4. The student's five routes ask the window for this student ==
do $patch$
declare
    _e     record;
    _def   text;
    _hits  int;
    _new   text;
begin
    for _e in
        select * from (values
            ('student_submit.quiz(text,uuid,uuid,text,boolean)',
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$,
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)',
             $a$'closed', not _open, 'closes_on', _w->'closes_on'),$a$,
             $b$'closed', not _open, 'closes_on', _w->'closes_on',
                                  -- 2026120801: a Writes Later day: the day it opens, while to come, and the day.
                                  'opens_on', _w->'opens_on', 'writes_on', _w->'writes_on'),$b$),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$,
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$),
            ('student_submit.quiz_send(text,uuid,uuid,text)',
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$,
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$),
            ('student_submit.quiz_list(text,uuid,text)',
             $a$cross join lateral (select student_submit._quiz_window(z.assessment_id, a.course_id) as w) w$a$,
             $b$cross join lateral (select student_submit._quiz_window(z.assessment_id, a.course_id, p_enrollment_id) as w) w$b$),
            ('student_submit.quiz_list(text,uuid,text)',
             $a$                   'has_open_try', x.open_try)$a$,
             $b$                   'has_open_try', x.open_try,
                   -- 2026120801: a Writes Later day: the day it opens, while to come, and the day.
                   'opens_on', x.w->'opens_on', 'writes_on', x.w->'writes_on')$b$),
            ('student_submit.quiz_list(text,uuid,text)',
             $a$          from (select z.assessment_id as id, (w.w->>'open')::boolean as open,$a$,
             $b$          from (select z.assessment_id as id, (w.w->>'open')::boolean as open, w.w,$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid);$a$,
             $b$    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    -- 4. What the quiz shows.$a$,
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
    -- 4. What the quiz shows.$b$),
            ('public.get_class_bundle(uuid,bigint)',
             $a$                       'quiz_assessing', ($a$,
             $b$                       -- 2026120801: Writes Later, the students (their ix) with a day, and the day.
                       'quiz_later', (
                           select jsonb_agg(jsonb_build_array(enr.ix, l.write_on) order by enr.ix)
                             from public.quiz_write_later l join enr on enr.id = l.enrollment_id
                            where l.assessment_id = asm.id),
                       'quiz_assessing', ($b$)
        ) as v(sig, edit_from, edit_to)
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.sig));
        continue when position(_e.edit_to in _def) > 0;  -- as this file leaves it (the guard checked its md5)
        _hits := (length(_def) - length(replace(_def, _e.edit_from, ''))) / length(_e.edit_from);
        if _hits <> 1 then
            raise exception '% has % matches for "%", expected 1. Nothing was changed.', _e.sig, _hits, _e.edit_from;
        end if;
        _new := replace(_def, _e.edit_from, _e.edit_to);
        execute _new;
    end loop;
end
$patch$;

-- Nothing calls the two-argument window now.
drop function if exists student_submit._quiz_window(uuid, uuid);

-- == 5. The teacher's: set or take off a student's day ==
CREATE OR REPLACE FUNCTION public.set_quiz_write_later(p_assessment_id uuid, p_enrollment_id uuid, p_write_on date, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _c      uuid;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_quiz_write_later');
    if _cached is not null then
        return _cached;
    end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    if p_write_on is not null and p_write_on not between date '2000-01-01' and date '2100-12-31' then
        raise exception 'bad day' using errcode = '22023', detail = 'The day is between 2000 and 2100.';
    end if;
    -- A day before the class's today is refused: a day already past would open nothing. Taking a day off always works.
    if p_write_on is not null and p_write_on < (select (now() at time zone public._fv_timezone(c.timezone))::date
                                                  from assessment a join course c on c.id = a.course_id
                                                 where a.id = p_assessment_id) then
        raise exception 'day passed' using errcode = '22023', detail = 'The day is today or later.';
    end if;
    -- The piece, its quiz, then the class's lock, then the row: as confirm_quiz takes them. A Save holds the quiz
    -- for update and then takes the class's lock, so the quiz is taken before the class's lock here, never after.
    select a.course_id into _c from assessment a where a.id = p_assessment_id for key share;
    perform 1 from quiz where assessment_id = p_assessment_id for key share;
    if not found or not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.course_id = _c
                                   and e.withdrawn_at is null) then
        raise exception 'not found' using errcode = 'P0002';
    end if;
    perform _grade_return_lock_first(_c);
    if p_write_on is null then
        delete from quiz_write_later where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id;
    else
        insert into quiz_write_later (assessment_id, enrollment_id, course_id, write_on)
        values (p_assessment_id, p_enrollment_id, _c, p_write_on)
        on conflict (assessment_id, enrollment_id) do update
            set write_on = excluded.write_on, updated_at = now()
            where quiz_write_later.write_on is distinct from excluded.write_on;
    end if;
    -- A change moves the class's version, so another device reads the bundle's quiz_later again.
    if found then
        perform _touch_course_sync_cursor(_c, 'gradebook');
    end if;
    _out := jsonb_build_object('write_on', p_write_on);
    perform fv_idem_store(p_idempotency_key, 'set_quiz_write_later', _out);
    return _out;
end;
$function$;
revoke all on function public.set_quiz_write_later(uuid,uuid,date,uuid) from public, anon, service_role;
grant execute on function public.set_quiz_write_later(uuid,uuid,date,uuid) to authenticated;

-- == 6. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.get_class_bundle(uuid,bigint)', 'd4a7746139c21204ada79f487decb663'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6'),
            ('student_submit.quiz_list(text,uuid,text)', '4ee1ddd51e69a92d942ffc469ed6e6a0'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'a4df6f6d689772ffa0a2e3e111aa7957'),
            ('student_submit.quiz_send(text,uuid,uuid,text)', 'bdbf749a3debbbb67c8e70c42afdd05f'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
            ('public.set_quiz_write_later(uuid,uuid,date,uuid)', '17a793c43e9809dc691e061842f26796'),
            ('student_submit._quiz_window(uuid,uuid)', 'absent')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            _bad := _bad || format('%s has md5 %s', _f.fn, _md5);
        end if;
    end loop;
    if not has_function_privilege('authenticated', 'public.set_quiz_write_later(uuid,uuid,date,uuid)', 'execute')
       or has_function_privilege('anon', 'public.set_quiz_write_later(uuid,uuid,date,uuid)', 'execute') then
        _bad := _bad || 'grant: set_quiz_write_later is not run by a teacher alone'::text;
    end if;
    if has_function_privilege('authenticated', 'student_submit._quiz_window(uuid,uuid,uuid)', 'execute')
       or has_function_privilege('anon', 'student_submit._quiz_window(uuid,uuid,uuid)', 'execute') then
        _bad := _bad || 'grant: the window is run by a visitor or a teacher'::text;
    end if;
    if not has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')
       or has_function_privilege('anon', 'public.get_class_bundle(uuid,bigint)', 'execute') then
        _bad := _bad || 'grant: get_class_bundle is not run by whom it was'::text;
    end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.quiz_write_later'))
       or exists (select 1 from pg_policy where polrelid = to_regclass('public.quiz_write_later'))
       or has_table_privilege('anon', 'public.quiz_write_later', 'select')
       or has_table_privilege('authenticated', 'public.quiz_write_later', 'select')
       or has_table_privilege('authenticated', 'public.quiz_write_later', 'insert') then
        _bad := _bad || 'the table quiz_write_later is open to a visitor or a teacher'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
