-- 2026121702_take_back_student_reads.sql: a piece taken back is hidden from its student whole (2026-12-16). Not applied.
-- The second half of 2026121701_take_back_return.sql, apart so that each file is small enough to send whole.
-- The plan: docs/plans/take-back-return-plan.md, sections 3 and 8.5.
--
-- == What it does to existing rows ==
-- None: THIS FILE CHANGES NO ROW. It changes what five student-page functions answer.
--
-- == What broke, and why this file ==
-- A Take Back clears the returned date, and the page, the quiz result and the recording comments already send nothing
-- without one. Mark Up, the comments on writing, the marks count, the revision and the reflection with its answers
-- never asked for a returned date, because return_work gives marks to a student with no grade at all and they see
-- them. So those kept showing on a piece taken back.
--
-- == What it changes ==
-- While the student's own row is taken back (grade_return.taken_back_at is set), and only then:
--   student_submit.markup          no files, the group's marks included
--   student_submit.writing         the writing as before, with no comments
--   student_submit.feedback        no marks count, revision or reflection for the piece, and its plan is not last_plan
--   student_submit.reply           not_returned
--   student_submit.revision_start  not_returned
-- A row never returned is not hidden: marks given with no grade still show. Everything shows again on the next Return.
-- The edge function does not change: it passes on what these answer.
--
-- == What applying it accepts ==
-- Nothing changes for anyone until a grade is taken back.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless 2026121701 is applied, and each function is live's or, on a second run, this
-- file's. CREATE OR REPLACE keeps the owner and the grants; the last step checks both.
--
-- == What it does not depend on ==
-- Collation, locale, time zone: nothing is compared or sorted that the functions did not before. Version: 17 only.
-- Search path: each function keeps its own. No non-ASCII character, no backslash.
--
-- == How to apply ==
-- Right after 2026121701, as one migration named take_back_student_reads. Undo: local-test/take-back-return-undo.sql.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $first$
begin
    if not exists (select 1 from pg_attribute where attrelid = 'public.grade_return'::regclass and attname = 'taken_back_at' and not attisdropped) then
        raise exception '2026121701 (take back a return) is not applied: no grade_return.taken_back_at. Nothing was changed.';
    end if;
end
$first$;
do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._revision_settle(uuid,uuid,boolean)', '5abc02afbaa29294cdb317838657b37c')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Each one this file replaces: live's (first run) or this file's (a second run), owned by the role running this.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('student_submit.markup(text,uuid,uuid,text)', '2296aefc4e38f67aad5722a2637c2fb4', 'student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f'),
            ('student_submit.writing(text,uuid,uuid,text)', 'ded44bf06f5ca15e344c07cfa1a316a1', 'student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7'),
            ('student_submit.reply(text,uuid,uuid,jsonb,text)', 'c62efad49630d212de8357e64a23088f', 'student_submit.reply(text,uuid,uuid,jsonb,text)', '01e34733cb432bd27b9d463486c873ba'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '9b0557f8af6e5475bf5d1e3abb110b7c', 'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '8b4fd3d2811030d75d721c1bee3113f6'),
            ('student_submit.feedback(text,uuid,text)', '73b78adc4b6661bc99ca0eaebf2e81bb', 'student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if _f.before_sig <> _f.after_sig and to_regprocedure(_f.before_sig) is not null and to_regprocedure(_f.after_sig) is not null then
            raise exception 'both % and % are there. Nothing was changed.', _f.before_sig, _f.after_sig;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. The reads ==
CREATE OR REPLACE FUNCTION student_submit.markup(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in     jsonb := _session_class(p_session_token, p_enrollment_id);
    _a      assessment%rowtype;
    _course course%rowtype;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    select * into _course from course where id = (_in->>'course_id')::uuid;
    -- E4: a piece not on the student's page (student_submit._listed): nothing of it is served
    select * into _a from assessment
     where id = p_assessment_id and course_id = _course.id
       and student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date);
    if _a.id is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    -- 2026121702: nothing given on a piece taken back, the group's marks included, until the next Return
    if not _a.students_see_markup
       or exists (select 1 from grade_return tb where tb.enrollment_id = p_enrollment_id and tb.assessment_id = _a.id
                                            and tb.taken_back_at is not null)
       or exists (select 1 from score s where s.enrollment_id = p_enrollment_id and s.assessment_id = _a.id and s.status in ('NS', 'EXC')) then
        return jsonb_build_object('ok', true, 'files', '[]'::jsonb);
    end if;
    return jsonb_build_object('ok', true, 'files', coalesce((
        select jsonb_agg(jsonb_build_object('file_id', m.file_id, 'marks', m.given, 'given_at', m.given_at) order by m.file_id)
          from markup m
          join submission_file f on f.id = m.file_id
          join submission x on x.id = f.submission_id and x.state = 'sent'
         where m.assessment_id = _a.id and m.given is not null
           and m.enrollment_id = any (coalesce(_group_members(_a.id, p_enrollment_id), array[p_enrollment_id]))
           -- E5: a group-mate who is Missing or Excused on the piece: their marks are not the group's
           and (m.enrollment_id = p_enrollment_id
                or not exists (select 1 from score s where s.enrollment_id = m.enrollment_id and s.assessment_id = _a.id
                                                       and s.status in ('NS', 'EXC')))), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.writing(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
-- The student's writing for one piece: the draft, the writing sent (each version, newest first) and, once
-- returned, the comments the teacher gave on it, by Mark Up's rule (student_submit.markup). Reads only.
declare
    _in     jsonb := _session_class(p_session_token, p_enrollment_id);
    _course course%rowtype;
    _a      assessment%rowtype;
    _shown  boolean;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    select * into _course from course where id = (_in->>'course_id')::uuid;
    select * into _a from assessment
     where id = p_assessment_id and course_id = _course.id
       and student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date);
    if _a.id is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    _shown := _a.students_see_markup
              and not exists (select 1 from score s where s.enrollment_id = p_enrollment_id and s.assessment_id = _a.id
                                                     and s.status in ('NS', 'EXC'))
              -- 2026121702: no comments on a piece taken back, until the next Return
              and not exists (select 1 from grade_return tb where tb.enrollment_id = p_enrollment_id and tb.assessment_id = _a.id
                                            and tb.taken_back_at is not null);
    return jsonb_build_object(
        'ok', true,
        'draft', (select jsonb_build_object('body', d.body, 'rev', d.rev, 'chars', d.chars, 'saved_at', d.saved_at)
                    from writing_draft d where d.enrollment_id = p_enrollment_id and d.assessment_id = _a.id),
        'sent', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'submission_id', s.id, 'version', s.version, 'sent_at', s.sent_at, 'body', w.body, 'chars', w.chars,
                       'comments', case when _shown then coalesce((
                           select jsonb_agg(jsonb_build_object('start', t.x->'start', 'end', t.x->'end', 'text', t.x->'text') order by t.n)
                             from jsonb_array_elements(c.given->'comments') with ordinality as t(x, n)), '[]'::jsonb)
                           else '[]'::jsonb end)
                     order by s.version desc)
              from submission s
              join submission_writing w on w.submission_id = s.id
              left join writing_comments c on c.submission_id = s.id
             where s.assessment_id = _a.id and s.enrollment_id = p_enrollment_id and s.state = 'sent'), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.reply(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_reply jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _no    jsonb;
    _in    jsonb;
    _k     text;
    _sense text;
    _more  text;
    _plan  text;
    _f     feedback_reflection%rowtype;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    if p_reply is null or jsonb_typeof(p_reply) <> 'object' then
        raise exception 'the reply must be an object' using errcode = '22023';
    end if;
    for _k in select jsonb_object_keys(p_reply) loop
        if _k not in ('sense_now', 'follow_up', 'plan') then
            raise exception 'unknown field %', _k using errcode = '22023';
        end if;
    end loop;
    _sense := p_reply->>'sense_now';
    if jsonb_typeof(p_reply->'sense_now') is distinct from 'string' or _sense not in ('yes', 'not_sure') then
        raise exception 'sense_now must be yes or not_sure' using errcode = '22023';
    end if;
    if p_reply ? 'follow_up' and jsonb_typeof(p_reply->'follow_up') not in ('string', 'null') then
        raise exception 'follow_up must be text' using errcode = '22023';
    end if;
    _more := nullif(btrim(p_reply->>'follow_up'), '');
    if _more is not null and (_sense <> 'not_sure' or char_length(_more) > 1000) then
        raise exception 'a follow_up of 1 to 1000 characters goes only with not_sure' using errcode = '22023';
    end if;
    if p_reply ? 'plan' and jsonb_typeof(p_reply->'plan') not in ('string', 'null') then
        raise exception 'plan must be text' using errcode = '22023';
    end if;
    _plan := nullif(btrim(p_reply->>'plan'), '');
    if _plan is not null and (_sense <> 'yes' or char_length(_plan) > 1000) then
        raise exception 'a plan of 1 to 1000 characters goes only with yes' using errcode = '22023';
    end if;

    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    -- E6: thirty reflections and replies an hour for a card, counted before the class's lock is taken
    _no := student_submit._write_limit((_in->>'card_id')::uuid, 'reflect', 30);
    if _no is not null then
        return _no;
    end if;
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not (select c.reflect_on_feedback from course c where c.id = (_in->>'course_id')::uuid) then
        return jsonb_build_object('ok', false, 'error', 'reflect_off');
    end if;
    select * into _f from feedback_reflection
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and course_id = (_in->>'course_id')::uuid
       for update;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    -- 2026121702: the piece is taken back: the reflection and its answers are hidden with it
    if exists (select 1 from grade_return tb where tb.enrollment_id = p_enrollment_id and tb.assessment_id = p_assessment_id
                                               and tb.taken_back_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'not_returned');
    end if;
    if _f.answer is null then
        return jsonb_build_object('ok', false, 'error', 'not_answered');
    end if;
    if _more is not null and _f.follow_up is not null and _f.follow_up is distinct from _more then
        return jsonb_build_object('ok', false, 'error', 'already_asked');
    end if;
    update feedback_reflection
       set sense_now = _sense,
           sense_now_at = case when sense_now is distinct from _sense then now() else coalesce(sense_now_at, now()) end,
           follow_up = coalesce(follow_up, _more),
           plan_at = case when _plan is null then plan_at when _plan is distinct from plan then now() else plan_at end,
           plan = coalesce(_plan, plan),
           updated_at = now()
     where id = _f.id
    returning * into _f;
    return jsonb_build_object('ok', true, 'reflection', jsonb_build_object(
        'sense_now', _f.sense_now, 'follow_up', _f.follow_up, 'plan', _f.plan, 'answer', _f.answer,
        'follow_up_answer', _f.follow_up_answer));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.revision_start(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_pages jsonb, p_note text, p_request_id uuid, p_ip_hash text, p_draft_rev integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in      jsonb;
    _card    uuid;
    _course  course%rowtype;
    _a       assessment%rowtype;
    _r       revision_request%rowtype;
    _st      jsonb;
    _sub     submission%rowtype;
    _expired boolean;
    _version smallint;
    _n       int;
    _oldest  timestamptz;
    _late    boolean;
    _id      uuid;
    _took    jsonb;
begin
    if p_request_id is null then
        raise exception 'a request id is needed' using errcode = '22023';
    end if;
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    -- 2026112702: a revision with writing (p_draft_rev) may have no pages; pages it has keep the rule.
    if p_draft_rev is null or p_pages is distinct from '[]'::jsonb then
        perform public._work_check_pages(p_pages);
    end if;
    if char_length(coalesce(p_note, '')) > 1000 then
        raise exception 'the note is over 1000 characters' using errcode = '22023';
    end if;

    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    _card := (_in->>'card_id')::uuid;
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    select * into _course from course where id = (_in->>'course_id')::uuid;

    _expired := exists (select 1 from submission
                         where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and sent_by = 'student'
                           and request_id = p_request_id and state = 'sending'
                           and created_at < now() - public._work_hold());
    perform public._work_drop_expired(_course.id);

    if not exists (select 1 from enrollment e
                    where e.id = p_enrollment_id and e.course_id = _course.id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not _course.send_work then
        return jsonb_build_object('ok', false, 'error', 'send_off');
    end if;
    select * into _a from assessment where id = p_assessment_id and course_id = _course.id;
    if _a.id is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if _a.students_send = 'nothing' then
        return jsonb_build_object('ok', false, 'error', 'not_taking_work');
    end if;
    if _expired then
        return jsonb_build_object('ok', false, 'error', 'expired');
    end if;

    -- The same request again: the same answer, nothing new made or counted.
    select * into _sub from submission
     where assessment_id = _a.id and enrollment_id = p_enrollment_id and sent_by = 'student' and request_id = p_request_id;
    if found then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _sub.id, 'state', _sub.state,
                                  'version', _sub.version, 'bucket', public._work_bucket(), 'late', _sub.is_late,
                                  'finish_by', case when _sub.state = 'sending' then _sub.created_at + public._work_hold() end,
                                  'files', case when _sub.state = 'sending' then public._work_upload_json(_sub.id) else '[]'::jsonb end);
    end if;

    -- 2026121702: the piece is taken back. (Not "not returned": a Return for Revision on marks with no grade leaves
    -- no returned date, and that revision starts.)
    if exists (select 1 from grade_return tb where tb.enrollment_id = p_enrollment_id and tb.assessment_id = _a.id
                                            and tb.taken_back_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'not_returned');
    end if;
    perform public._revision_settle(p_enrollment_id, _a.id, false);
    select * into _r from revision_request where assessment_id = _a.id and enrollment_id = p_enrollment_id and state = 'open';
    if _r.id is null then
        return jsonb_build_object('ok', false, 'error', 'no_revision');
    end if;
    _st := public._revision_state(_r.id);
    if _st->>'state' in ('grading', 'returned') then
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    -- A revision in and not yet graded is replaced at the finish, and keeps
    -- its version; otherwise this is the next version.
    _version := coalesce((_st->>'revision_version')::smallint,
                         (select max(s.version) from submission s
                           where s.assessment_id = _a.id and s.enrollment_id = p_enrollment_id and s.state = 'sent') + 1,
                         _r.first_version + 1);

    -- 2026120205: a kind of work the piece does not take (pages or writing) is refused here, before
    -- anything is stored.
    if _kind_off(public._work_takes(_a.students_send, _a.takes_photos, _a.takes_writing, _a.takes_recording, _a.takes_link),
                 p_pages, p_draft_rev is not null) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;

    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then
        _took := public._writing_take(p_enrollment_id, _a.id, p_draft_rev);
        if _took is not null then
            return _took;
        end if;
    end if;

    -- Twenty sends an hour for one card, counted as Batch B counts them.
    delete from send_log where at < now() - interval '1 day';
    select count(*), min(at) into _n, _oldest from send_log where card_id = _card and at > now() - interval '1 hour';
    if _n >= 20 then
        return jsonb_build_object('ok', false, 'error', 'too_many',
                                  'retry_after_s', greatest(1, ceil(extract(epoch from (_oldest + interval '1 hour' - now())))::int));
    end if;

    -- A send this student started for the piece and never finished goes.
    perform set_config('fv.work_removal_reason', 'abandoned', true);
    delete from submission
     where assessment_id = _a.id and enrollment_id = p_enrollment_id and state = 'sending' and sent_by = 'student';
    perform set_config('fv.work_removal_reason', '', true);
    if public._work_class_full(_course.id, p_pages) is not null then
        return jsonb_build_object('ok', false, 'error', 'class_full');
    end if;

    _late := _r.revise_by is not null and (now() at time zone public._fv_timezone(_course.timezone))::date > _r.revise_by;
    insert into send_log (card_id) values (_card);
    _id := public._work_begin(_course.id, _a.id, p_enrollment_id, 'student', 'new', null,
                              p_pages, p_note, null, _late, _card, p_request_id);
    update submission set version = _version where id = _id;
    if p_draft_rev is not null then
        perform public._writing_attach(_id, p_draft_rev);
    end if;
    return jsonb_build_object('ok', true, 'replayed', false, 'submission_id', _id, 'state', 'sending', 'version', _version,
                              'bucket', public._work_bucket(), 'late', _late,
                              'finish_by', now() + public._work_hold(),
                              'files', public._work_upload_json(_id));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.feedback(p_session_token text, p_enrollment_id uuid, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in     jsonb := _session_class(p_session_token, p_enrollment_id);
    _course course%rowtype;
    _today  date;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    select * into _course from course where id = (_in->>'course_id')::uuid;
    -- 2026111720: Show Overall Grade as this student has it (their own, or the class's when they have none).
    _course.show_my_learning := coalesce((select e.show_overall_grade from enrollment e where e.id = p_enrollment_id),
                                         _course.show_my_learning);
    _today := (now() at time zone public._fv_timezone(_course.timezone))::date;
    return jsonb_build_object(
        'ok', true, 'v', 1,
        'reflect_on_feedback', _course.reflect_on_feedback,
        'show_my_learning', _course.show_my_learning,
        'assessments', coalesce((
            select jsonb_agg(x.j order by x.ord1 nulls first, x.ord2, x.ord3, x.id)
              from (select a.id, a.date_assigned as ord1, a.display_order as ord2, a.created_at as ord3,
                           jsonb_build_object(
                               'id', a.id,
                               'marks', mk.j,
                               'revision', rv.j,
                               'reflection', rf.j) as j
                      from assessment a
                      left join score s on s.enrollment_id = p_enrollment_id and s.assessment_id = a.id
                      -- 2026121702: a piece taken back (tb): its marks, revision and reflection are hidden with it
                      left join grade_return tb on tb.enrollment_id = p_enrollment_id and tb.assessment_id = a.id
                                               and tb.taken_back_at is not null
                      -- marks given on the student's own pages, and on their group's
                      left join lateral (
                          select case when count(*) = 0 then null else jsonb_build_object(
                                     'pages', count(*),
                                     -- every page of the work: each member's latest handed-in version
                                     'work_pages', (select count(*) from submission_file wf
                                                     where wf.submission_id in (
                                                         select distinct on (ws.enrollment_id) ws.id from submission ws
                                                          where ws.assessment_id = a.id and ws.state = 'sent'
                                                            and ws.enrollment_id = any (coalesce(_group_members(a.id, p_enrollment_id), array[p_enrollment_id]))
                                                          order by ws.enrollment_id, ws.version desc)),
                                     'notes', sum((select count(*) from jsonb_array_elements(coalesce(m.given->'marks', '[]'::jsonb)) k
                                                    where k->>'type' = 'note'))) end as j
                            from markup m
                           where m.assessment_id = a.id and m.given is not null
                             and m.enrollment_id = any (coalesce(_group_members(a.id, p_enrollment_id), array[p_enrollment_id]))
                             -- E5: a group-mate who is Missing or Excused on the piece: their marks are not the group's
                             and (m.enrollment_id = p_enrollment_id
                                  or not exists (select 1 from score gs where gs.enrollment_id = m.enrollment_id
                                                                       and gs.assessment_id = a.id and gs.status in ('NS', 'EXC')))
                             and jsonb_array_length(coalesce(m.given->'marks', '[]'::jsonb)) > 0
                             and tb.assessment_id is null
                             and a.students_see_markup and coalesce(s.status, '') not in ('NS', 'EXC')
                             and exists (select 1 from submission_file f join submission x on x.id = f.submission_id
                                          where f.id = m.file_id and x.state = 'sent')) mk on true
                      left join lateral (
                          select jsonb_build_object(
                                     'state', st->>'state', 'what_to_fix', r.what_to_fix, 'revise_by', r.revise_by,
                                     'criterion_ids', to_jsonb(r.criterion_ids), 'keep_grade', r.keep_grade,
                                     'grade_hidden', false,
                                     'first_version', r.first_version,
                                     'first_sent_at', (select x.sent_at from submission x where x.id = r.first_submission_id),
                                     -- the first version's grade as the student had it: not while Missing or
                                     -- Excused is on the piece
                                     'first_grade', case when coalesce(s.status, '') in ('NS', 'EXC') then null
                                                         else public._grade_copy_in_use(r.first_grade, a.id) end,
                                     'revision_version', st->'revision_version', 'revision_sent_at', st->'revision_sent_at',
                                     'revision_note', case when st->>'revision_sent_by' = 'student' then st->'revision_note' end,
                                     'revision_late', st->'revision_late',
                                     'asked_at', r.created_at) as j
                            from revision_request r
                           cross join lateral (select public._revision_state(r.id) as st) z
                           where r.assessment_id = a.id and r.enrollment_id = p_enrollment_id and r.state <> 'cancelled'
                             and tb.assessment_id is null
                           order by r.created_at desc limit 1) rv on true
                      left join lateral (
                          select jsonb_build_object(
                                     'makes_sense', f.makes_sense, 'question', f.question, 'plan', f.plan, 'went_well', f.went_well,
                                     'sent_at', f.sent_at,
                                     -- the teacher's Only Me notes (note, follow_up_note) are never read here
                                     'answer', f.answer, 'answered_at', f.answered_at,
                                     'sense_now', f.sense_now, 'follow_up', f.follow_up,
                                     'follow_up_answer', f.follow_up_answer, 'follow_up_answered_at', f.follow_up_answered_at,
                                     -- What Changed: an answer the page has not shown yet (answer_seen)
                                     'answer_new', (f.answer is not null and f.answer_seen_at is null)
                                                   or (f.follow_up_answer is not null and f.follow_up_answer_seen_at is null)) as j
                            from feedback_reflection f
                           where f.assessment_id = a.id and f.enrollment_id = p_enrollment_id
                             and tb.assessment_id is null
                             and _course.reflect_on_feedback) rf on true
                     where a.course_id = _course.id
                       and student_submit._listed(a, _today)
                       and (mk.j is not null or rv.j is not null or rf.j is not null)) x), '[]'::jsonb),
        'last_plan', (select jsonb_build_object('assessment_id', f.assessment_id, 'plan', f.plan, 'sent_at', f.plan_at)
                        from feedback_reflection f
                       where f.enrollment_id = p_enrollment_id and f.course_id = _course.id and f.plan is not null
                         and _course.reflect_on_feedback
                         and not exists (select 1 from grade_return tb
                                          where tb.enrollment_id = p_enrollment_id and tb.assessment_id = f.assessment_id
                                            and tb.taken_back_at is not null)
                       order by f.plan_at desc, f.id limit 1));
end;
$function$;

-- == 3. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f', '', 'service_role'),
            ('student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7', '', 'service_role'),
            ('student_submit.reply(text,uuid,uuid,jsonb,text)', '01e34733cb432bd27b9d463486c873ba', '', 'service_role'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '8b4fd3d2811030d75d721c1bee3113f6', '', 'service_role'),
            ('student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de', '', 'service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner
                   -- the edge function's login has its grant on live, and CREATE OR REPLACE keeps it
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
