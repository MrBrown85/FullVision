-- 2026121711_assessment_deleted_at.sql: an assessment can be hidden; the student page leaves a hidden one out
-- (2026-12-17). Not applied. Second of seven (docs/plans/recently-deleted-plan.md, sections 2 and 3).
--
-- == What broke, and why this file ==
-- A deleted assessment is gone at once, with every score, comment and piece of work under it. Colin, 2026-12-10:
-- teachers "need to be able to control-z to undo if they delete columns by accident", and a 30-day Recently
-- Deleted. A deleted assessment becomes hidden: assessment.deleted_at, as a class has. This file adds the columns
-- and makes the student page leave a hidden piece out. Nothing hides a piece until 2026121716, so applying this
-- changes nothing anyone sees.
--
-- == What it changes ==
-- 1. assessment.deleted_at (when it was hidden, the server's clock) and assessment.deleted_changed_at (when the
--    newest delete or restore of it was made), both null; a partial index on the hidden ones.
-- 2. student_submit._listed, the check that hides a Draft, also hides a hidden piece. Most student routes go
--    through it, directly or through _work_window and _quiz_window.
-- 3. The eight routes that reach a piece without it say not_found for a hidden one, as for a piece that does not
--    exist: quiz_fix, reply, revision_start, revision_finish, revision_unsend, seen, teacher_original_link and
--    rec_take_list. reply and revision_start start from 2026121702's text (Take Back), which must be applied first.
--    The helpers _grading_started, _group_members, _rec_returned, _returned_grade, _row_owner and
--    _team_teacher_group are left as they are: routes reach them only for a piece already checked, and
--    _grading_started also guards change_groups.
--
-- == What it does to existing rows ==
-- Nothing: two nullable columns with no default, so no rewrite.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; every function it relies on and replaces is live's (with 2026121702 and 2026121710 applied) or,
-- on a second run, this file's; the running role owns them. Its last step checks the functions and the columns.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- assessment's lock for an instant (two nullable columns), and the index is built under it: a few thousand rows.
--
-- == How to apply ==
-- After 2026121710, as its own migration named assessment_deleted_at. Undo: local-test/recently-deleted-11-undo.sql
-- (refuses while any piece is hidden).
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
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them (or as the file before this one leaves them).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('fv_private.score_audit_row()', '0c033a3f6572c5b71b4352e777de0240'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a')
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
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e', 'student_submit._listed(public.assessment,date)', '2ac03ef178fe39c1189a993d2d33915f'),
            ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', '2046b1f068dec7c99c2f1e5a01b9431b', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'b7e41e3c8b46c288d64b8a3979784c98'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176', 'student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e9dfa6b3236e9978e69f76435933aeaf'),
            ('student_submit.reply(text,uuid,uuid,jsonb,text)', '01e34733cb432bd27b9d463486c873ba', 'student_submit.reply(text,uuid,uuid,jsonb,text)', '2909b9b27ad2381a1092bdcbdfc5fae7'),
            ('student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c318d2887499162bb1e8fe708f3ed923', 'student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c2f2247d16c5d30b96a8cfe574095ac8'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '8b4fd3d2811030d75d721c1bee3113f6', 'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'abba039008d9216bf0aab43e519cf634'),
            ('student_submit.revision_unsend(text,uuid,uuid,text)', '2f462712bd33bba734fd4419652c8b9f', 'student_submit.revision_unsend(text,uuid,uuid,text)', '60974cac0ae4822f7218afa80e84415a'),
            ('student_submit.seen(text,uuid,uuid[],text)', '74a9d8ec7adf0d056ccb8294eea716de', 'student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2'),
            ('student_submit.teacher_original_link(uuid,uuid)', 'a714a04ebd64eef0459b4fab7a9acf8d', 'student_submit.teacher_original_link(uuid,uuid)', 'cd1e078dfade23e9c2f8459527e80429')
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

-- == 2. The two columns ==
alter table public.assessment add column if not exists deleted_at timestamptz;
alter table public.assessment add column if not exists deleted_changed_at timestamptz;
create index if not exists assessment_deleted_idx on public.assessment (deleted_at) where deleted_at is not null;

-- == 3. The student page: _listed, and the eight routes that reach a piece without it ==
CREATE OR REPLACE FUNCTION student_submit._listed(p_assessment assessment, p_today date)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    select not p_assessment.is_draft
       and (p_assessment.date_assigned is null or p_assessment.date_assigned <= p_today)
       -- 2026121711: not in Recently Deleted
       and p_assessment.deleted_at is null
$function$;

CREATE OR REPLACE FUNCTION student_submit.quiz_fix(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_fixes jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _s     jsonb := student_submit._session_class(p_session_token, p_enrollment_id);
    _r     jsonb;
    _t     uuid;
    _it    jsonb;
    _q     quiz_question%rowtype;
    _a     jsonb;
    _why   text;
    _rows  jsonb := '[]'::jsonb;
    _no    jsonb;
    _at    timestamptz;
    -- What is trimmed from both ends of What Went Wrong: ASCII white space and the no-break spaces 160 and 8239, as
    -- every typed answer is (quiz_save, fv_private.quiz_answer_of).
    _edges constant text := chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239);
begin
    if _s ? 'error' then
        return jsonb_build_object('ok', false, 'error', _s->>'error');
    end if;
    -- The quiz for key share, then this student's quiz lock, as quiz_send takes them. No class lock: nothing here
    -- writes a grade or the grade's copy.
    perform 1 from quiz z where z.assessment_id = p_assessment_id
       and exists (select 1 from assessment a where a.id = z.assessment_id and a.course_id = (_s->>'course_id')::uuid
                     and a.deleted_at is null) for key share;   -- 2026121711: not in Recently Deleted
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(p_assessment_id::text || ':' || p_enrollment_id::text));
    -- What this student is shown now, read after the locks: an answer is fixed only where that view offers it.
    _r := student_submit.quiz_result(p_session_token, p_enrollment_id, p_assessment_id, p_ip_hash);
    if not coalesce((_r->>'ok')::boolean, false) then
        return jsonb_build_object('ok', false, 'error', coalesce(_r->>'error', 'not_found'));
    end if;
    if not coalesce((_r->>'returned')::boolean, false) or jsonb_typeof(_r->'corrections') is distinct from 'object' then
        return jsonb_build_object('ok', false, 'error', 'not_fixable');
    end if;
    -- The try that was returned, as quiz_result reads it: the returned copy while a draft waits, else the grade's.
    select ((case when g.is_draft then g.returned_copy else public._grade_copy(p_enrollment_id, p_assessment_id) end)->'quiz'->>'try')::uuid
      into _t
      from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id;
    -- Sent already: the fixes stand, and the same call again answers as the first did.
    if coalesce((_r->'corrections'->>'sent')::boolean, false) then
        return jsonb_build_object('ok', true, 'sent_at', (select max(f.sent_at) from quiz_fix f where f.attempt_id = _t));
    end if;
    if _t is null or jsonb_typeof(p_fixes) is distinct from 'array' or jsonb_array_length(p_fixes) not between 1 and 100 then
        return jsonb_build_object('ok', false, 'error', case when _t is null then 'not_fixable' else 'bad_fixes' end);
    end if;
    for _it in select v from jsonb_array_elements(p_fixes) v loop
        if (case when jsonb_typeof(_it) <> 'object' then true
                 else _it - 'question_id' - 'answer' - 'why' <> '{}'::jsonb or not (_it ? 'question_id' and _it ? 'answer')
                      or jsonb_typeof(_it->'question_id') <> 'string' or not pg_input_is_valid(_it->>'question_id', 'uuid')
                      or coalesce(jsonb_typeof(_it->'why'), 'null') not in ('string', 'null') end) then
            return jsonb_build_object('ok', false, 'error', 'bad_fixes');
        end if;
        -- A question the view offers to fix, named once.
        if not exists (select 1 from jsonb_array_elements(_r->'questions') x
                        where x->>'id' = lower(_it->>'question_id') and (x->>'can_fix')::boolean)
           or exists (select 1 from jsonb_array_elements(_rows) y where y->>'question_id' = lower(_it->>'question_id')) then
            return jsonb_build_object('ok', false, 'error', 'not_fixable');
        end if;
        select * into _q from quiz_question x
         where x.id = (_it->>'question_id')::uuid and x.assessment_id = p_assessment_id and x.archived_at is null;
        if not found then
            return jsonb_build_object('ok', false, 'error', 'not_fixable');
        end if;
        -- The answer's shape for its kind, as quiz_save checks it. A fix is an answer: none is refused.
        _a := null;
        if _q.kind = 'choice' then
            if jsonb_typeof(_it->'answer') = 'array'
               and jsonb_array_length(_it->'answer') between 1 and (case when _q.multiple then 20 else 1 end)
               and not exists (select 1 from jsonb_array_elements(_it->'answer') r
                                where not exists (select 1 from jsonb_array_elements(_q.choices) c where c->'id' = r))
               and (select count(distinct r) from jsonb_array_elements(_it->'answer') r) = jsonb_array_length(_it->'answer') then
                select jsonb_agg(r order by (r #>> '{}') collate "C") into _a from jsonb_array_elements(_it->'answer') r;
            end if;
        elsif _q.kind = 'true_false' then
            if jsonb_typeof(_it->'answer') = 'boolean' then
                _a := _it->'answer';
            end if;
        elsif _q.kind in ('short', 'blanks', 'match', 'order') or (_q.kind = 'number' and jsonb_typeof(_it->'answer') = 'string') then
            _a := fv_private.quiz_answer_of(_q.kind, _q.choices, _q.body, _it->'answer');
        elsif _q.kind = 'number' then
            if jsonb_typeof(_it->'answer') = 'number' and abs((_it->'answer' #>> '{}')::numeric) <= 1e12 then
                _a := _it->'answer';
            end if;
        end if;
        if _a is null then
            return jsonb_build_object('ok', false, 'error', 'bad_answer', 'question_id', _q.id);
        end if;
        _why := nullif(btrim(_it->>'why', _edges), '');
        if char_length(_why) > 500 then
            return jsonb_build_object('ok', false, 'error', 'bad_fixes');
        end if;
        _rows := _rows || jsonb_build_object('question_id', _q.id, 'answer', _a, 'why', _why);
    end loop;
    _no := student_submit._write_limit((_s->>'card_id')::uuid, 'quiz', 600);
    if _no is not null then
        return _no;
    end if;
    _at := clock_timestamp();
    insert into quiz_fix (attempt_id, question_id, assessment_id, answer, why, sent_at)
    select _t, (y->>'question_id')::uuid, p_assessment_id, y->'answer', y->>'why', _at
      from jsonb_array_elements(_rows) y;
    return jsonb_build_object('ok', true, 'sent_at', _at);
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
    -- 2026121711: a piece in Recently Deleted is not there
    if exists (select 1 from assessment a where a.id = p_assessment_id and a.deleted_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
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
    -- 2026121711: not one in Recently Deleted
    select * into _a from assessment where id = p_assessment_id and course_id = _course.id and deleted_at is null;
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

CREATE OR REPLACE FUNCTION student_submit.revision_finish(p_session_token text, p_enrollment_id uuid, p_submission_id uuid, p_files jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in      jsonb;
    _course  course%rowtype;
    _sub     submission%rowtype;
    _r       revision_request%rowtype;
    _st      jsonb;
    _state   jsonb;
    _expired boolean;
    _old     uuid;
    _version smallint;
begin
    if p_submission_id is null then
        raise exception 'a submission is needed' using errcode = '22023';
    end if;
    -- 2026112702: no files is a finish only for a send that carries writing.
    perform public._work_check_send_files(p_submission_id, p_files);
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    select * into _course from course where id = (_in->>'course_id')::uuid;

    _expired := exists (select 1 from submission
                         where id = p_submission_id and enrollment_id = p_enrollment_id and course_id = _course.id
                           and sent_by = 'student' and state = 'sending' and created_at < now() - public._work_hold());
    perform public._work_drop_expired(_course.id);
    if _expired then
        return jsonb_build_object('ok', false, 'error', 'expired');
    end if;

    -- This student's own revision send (a version above 1), and no one else's.
    select * into _sub from submission
     where id = p_submission_id and enrollment_id = p_enrollment_id and course_id = _course.id
       and sent_by = 'student' and version > 1
       for update;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if _sub.state = 'sent' then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _sub.id, 'version', _sub.version,
                                  'sent_at', _sub.sent_at, 'late', _sub.is_late,
                                  'pages', (select count(*) from submission_file f where f.submission_id = _sub.id));
    end if;
    if not exists (select 1 from enrollment e
                    where e.id = p_enrollment_id and e.course_id = _course.id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not _course.send_work then
        return jsonb_build_object('ok', false, 'error', 'send_off');
    end if;
    -- 2026121711: a piece in Recently Deleted is not there
    if exists (select 1 from assessment a where a.id = _sub.assessment_id and a.deleted_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if (select a.students_send from assessment a where a.id = _sub.assessment_id) = 'nothing' then
        return jsonb_build_object('ok', false, 'error', 'not_taking_work');
    end if;
    if exists (select 1 from jsonb_array_elements(p_files) x
                where not exists (select 1 from submission_file f
                                   where f.submission_id = _sub.id and f.id = (x->>'file_id')::uuid)) then
        raise exception 'a file is not one of this send''s' using errcode = '22023';
    end if;
    perform public._revision_settle(p_enrollment_id, _sub.assessment_id, false);
    select * into _r from revision_request
     where assessment_id = _sub.assessment_id and enrollment_id = p_enrollment_id and state = 'open';
    _st := case when _r.id is null then null else public._revision_state(_r.id) end;
    if _r.id is null or _st->>'state' in ('grading', 'returned') then
        perform set_config('fv.work_removal_reason', 'abandoned', true);
        delete from submission where id = _sub.id;
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', case when _r.id is null then 'no_revision' else 'grading_started' end);
    end if;
    -- The version this request takes now, as revision_start reckons it: the
    -- revision in (replaced), else the next. A send begun under a request
    -- taken back and asked again is not it: dropped, with an answer.
    _version := coalesce((_st->>'revision_version')::smallint,
                         (select max(s.version) from submission s
                           where s.assessment_id = _sub.assessment_id and s.enrollment_id = p_enrollment_id and s.state = 'sent') + 1,
                         _r.first_version + 1);
    if _sub.version <> _version then
        perform set_config('fv.work_removal_reason', 'abandoned', true);
        delete from submission where id = _sub.id;
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', 'request_changed');
    end if;

    _state := public._work_files_state(_sub.id, p_files);
    if _state->'missing' <> '[]'::jsonb then
        return jsonb_build_object('ok', false, 'error', 'missing_pages', 'missing', _state->'missing');
    end if;
    if _state->'bad' <> '[]'::jsonb then
        return jsonb_build_object('ok', false, 'error', 'bad_file', 'files', _state->'bad');
    end if;

    perform public._work_settle_files(_sub.id, p_files);
    -- The revision it replaces, if one is in: the student's own pages go;
    -- pages the teacher added to it move to the new one, after its pages.
    _old := (_st->>'revision_submission_id')::uuid;
    if _old is not null then
        if (select s.sent_by from submission s where s.id = _old) <> 'student' then
            perform set_config('fv.work_removal_reason', 'abandoned', true);
            delete from submission where id = _sub.id;
            perform set_config('fv.work_removal_reason', '', true);
            return jsonb_build_object('ok', false, 'error', 'cannot_change');
        end if;
        update submission_file f
           set submission_id = _sub.id,
               page = (select count(*) from submission_file t where t.submission_id = _sub.id) + x.rn
          from (select t.id, row_number() over (order by t.page, t.id) as rn
                  from submission_file t where t.submission_id = _old and t.added_by = 'teacher') x
         where f.id = x.id;
        perform set_config('fv.work_removal_reason', 'replace', true);
        delete from submission where id = _old;
        perform set_config('fv.work_removal_reason', '', true);
    end if;
    update submission
       set state = 'sent', sent_at = now(), updated_at = now(),
           is_late = _r.revise_by is not null and (now() at time zone public._fv_timezone(_course.timezone))::date > _r.revise_by
     where id = _sub.id
    returning * into _sub;
    -- 2026112702: the draft it was sent from is done (a newer draft is kept).
    perform public._writing_draft_done(_sub.id);
    -- Grading of the revision starts when the grade next changes; it is
    -- returned by the next Return that gives a grade (returned_at as it is
    -- now, read under the class's lock: a Return that held the class while
    -- this send waited came before it).
    update revision_request
       set grade_mark = (select md5(coalesce(g.working_copy::text, '')) from (select 1) one
                           left join grade_return g on g.enrollment_id = p_enrollment_id and g.assessment_id = _sub.assessment_id),
           revision_in_at = _sub.sent_at,
           in_returned_at = (select g.returned_at from grade_return g
                              where g.enrollment_id = p_enrollment_id and g.assessment_id = _sub.assessment_id),
           updated_at = now()
     where id = _r.id;
    return jsonb_build_object('ok', true, 'replayed', false, 'submission_id', _sub.id, 'version', _sub.version,
                              'sent_at', _sub.sent_at, 'late', _sub.is_late,
                              'pages', (select count(*) from submission_file f where f.submission_id = _sub.id));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.revision_unsend(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in        jsonb;
    _course    uuid;
    _r         revision_request%rowtype;
    _st        jsonb;
    _old       uuid;
    _cancelled int;
    _pages     int;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    _course := (_in->>'course_id')::uuid;
    perform public._grade_return_lock_first(_course);
    perform public._work_drop_expired(_course);
    if not exists (select 1 from assessment a where a.id = p_assessment_id and a.course_id = _course
                                                   and a.deleted_at is null) then   -- 2026121711
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform set_config('fv.work_removal_reason', 'abandoned', true);
    delete from submission
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'sending'
       and sent_by = 'student' and version > 1;
    get diagnostics _cancelled = row_count;
    perform set_config('fv.work_removal_reason', '', true);

    perform public._revision_settle(p_enrollment_id, p_assessment_id, false);
    select * into _r from revision_request where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'open';
    _st := case when _r.id is null then null else public._revision_state(_r.id) end;
    _old := (_st->>'revision_submission_id')::uuid;
    if _r.id is null
       and (select r.state from revision_request r where r.assessment_id = p_assessment_id and r.enrollment_id = p_enrollment_id
             order by r.created_at desc, r.id limit 1) = 'done'
       and exists (select 1 from submission s
                    where s.assessment_id = p_assessment_id and s.enrollment_id = p_enrollment_id and s.state = 'sent' and s.version > 1) then
        -- the revision was returned: it is the teacher's now, as a graded first version is
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    if _old is null then
        return jsonb_build_object('ok', true, 'unsent', false, 'cancelled', _cancelled > 0, 'pages', 0);
    end if;
    if _st->>'state' <> 'sent' then
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    if (select s.sent_by from submission s where s.id = _old) <> 'student'
       or exists (select 1 from submission_file f where f.submission_id = _old and f.added_by = 'teacher') then
        return jsonb_build_object('ok', false, 'error', 'cannot_change');
    end if;
    select count(*) into _pages from submission_file f where f.submission_id = _old;
    -- 2026112702: the student's writing goes back to their draft (a newer draft is kept).
    perform public._writing_back_to_draft(_old);
    perform set_config('fv.work_removal_reason', 'unsend', true);
    delete from submission where id = _old;
    perform set_config('fv.work_removal_reason', '', true);
    update revision_request set grade_mark = null, revision_in_at = null, in_returned_at = null, updated_at = now() where id = _r.id;
    return jsonb_build_object('ok', true, 'unsent', true, 'cancelled', _cancelled > 0, 'pages', _pages);
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.seen(p_session_token text, p_enrollment_id uuid, p_assessment_ids uuid[], p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
    _n  int;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    -- grade_return is written only under the class's lock (2026110902, 4).
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    insert into grade_return (enrollment_id, assessment_id, seen_at)
    select p_enrollment_id, a.id, clock_timestamp()
      from assessment a
     where a.id = any (coalesce(p_assessment_ids, '{}')) and a.course_id = (_in->>'course_id')::uuid
       -- a DIBELS benchmark is a reading record: nothing is returned, so nothing is seen (2026110905)
       and a.score_mode <> 'dibels'
       and a.deleted_at is null   -- 2026121711: not in Recently Deleted
       and exists (select 1 from enrollment e where e.id = p_enrollment_id)
     order by a.id
    on conflict (enrollment_id, assessment_id) do update set seen_at = excluded.seen_at;
    get diagnostics _n = row_count;
    return jsonb_build_object('ok', true, 'seen', _n);
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.teacher_original_link(p_teacher_id uuid, p_submission_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
-- The name of a ready original, for the class's teacher only, with the piece's title and the student's name
-- for the downloaded file's name. The edge function makes a 60-second link that downloads it, never shows it.
declare
    _r jsonb;
begin
    if not _original_teachers(p_teacher_id, p_submission_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', o.path, 'bytes', o.bytes, 'kind', split_part(o.path, '.', 2),
                              'title', a.title, 'first', st.first_name, 'last', st.last_name)
      into _r
      from submission_original o
      join submission s on s.id = o.submission_id
      join assessment a on a.id = s.assessment_id and a.deleted_at is null   -- 2026121711
      join enrollment e on e.id = s.enrollment_id
      join student st on st.id = e.student_id
     where o.submission_id = p_submission_id and o.status = 'ready';
    return coalesce(_r, jsonb_build_object('ok', false, 'error', 'not_found'));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.rec_take_list(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_device text, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
-- The student's own unfinished takes (one piece's, or every piece's when p_assessment_id is null). Reads only.
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return jsonb_build_object('ok', true, 'takes', coalesce((
        select jsonb_agg(_take_json(t, p_device) order by t.started_at, t.id)
          from recording_take t
         where t.enrollment_id = p_enrollment_id and (p_assessment_id is null or t.assessment_id = p_assessment_id)
           -- 2026121711: not a piece in Recently Deleted
           and exists (select 1 from assessment a where a.id = t.assessment_id and a.deleted_at is null)), '[]'::jsonb));
end;
$function$;

-- == The last check: everything as written ==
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
            ('student_submit._listed(public.assessment,date)', '2ac03ef178fe39c1189a993d2d33915f', '', ''),
            ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'b7e41e3c8b46c288d64b8a3979784c98', '', 'service_role'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e9dfa6b3236e9978e69f76435933aeaf', '', 'service_role'),
            ('student_submit.reply(text,uuid,uuid,jsonb,text)', '2909b9b27ad2381a1092bdcbdfc5fae7', '', 'service_role'),
            ('student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c2f2247d16c5d30b96a8cfe574095ac8', '', 'service_role'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'abba039008d9216bf0aab43e519cf634', '', 'service_role'),
            ('student_submit.revision_unsend(text,uuid,uuid,text)', '60974cac0ae4822f7218afa80e84415a', '', 'service_role'),
            ('student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2', '', 'service_role'),
            ('student_submit.teacher_original_link(uuid,uuid)', 'cd1e078dfade23e9c2f8459527e80429', '', 'service_role')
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
                   -- the edge function's login has its grants on live, and CREATE OR REPLACE keeps them
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if (select count(*) from pg_attribute where attrelid = 'public.assessment'::regclass and not attisdropped
           and attname in ('deleted_at', 'deleted_changed_at')) <> 2 then
        _bad := _bad || 'a new column is missing'::text;
    end if;
    if to_regclass('public.assessment_deleted_idx') is null then
        _bad := _bad || 'the index is missing'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
