-- 2026121714_hidden_from_lists.sql: the app's other reads leave out a hidden assessment (2026-12-17). Not applied.
-- Fifth of seven (docs/plans/recently-deleted-plan.md, section 3).
--
-- == What broke, and why this file ==
-- As 2026121712 and 13: once 2026121716 hides a deleted assessment, every list of a class's work, feedback,
-- recordings, returns, handouts, copies, quizzes, DIBELS and groups must leave it out. Most of these run as their
-- owner, so row security hides nothing.
--
-- == What it changes ==
-- list_course_submissions (and so list_course_submissions_since, which reads it), list_course_feedback,
-- list_course_recordings, list_course_grade_returns, list_course_resources, list_course_dibels and list_team_requests
-- leave out a hidden piece and every row of it. list_assessment_copies leaves out a hidden copy. Given a hidden
-- piece's id, list_assessment_markup, list_quiz, list_quiz_tries and list_quiz_pictures answer as for one that does
-- not exist (P0002), and list_quiz_written with nothing. get_submission_writing answers P0002 for work on one.
-- fv_status_counts, course_draft_count and _push_class_to_grade (the To Grade count) leave it out.
-- list_no_school_days leaves out a hidden piece's moves. fv_private.bulletin_json shows no linked piece while it is
-- hidden. list_course_grade_returns and
-- course_draft_count start from 2026121701's text (Take Back).
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121711 is applied; every function it replaces is live's or this file's; the running role owns
-- them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121713, as its own migration named hidden_from_lists. Undo: local-test/recently-deleted-14-undo.sql.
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
            ('public.get_observations(uuid,jsonb,integer,integer)', 'd22103887511ce704ee2909610f5482b')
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
            ('fv_private.bulletin_json(uuid)', 'a9ff292bcbce828af1020e58a5dae1c1', 'fv_private.bulletin_json(uuid)', 'f492a76455683d0effbca538cf10e21e'),
            ('public._push_class_to_grade(uuid,uuid)', '0c1e0557ecddacc049ca279532205c8e', 'public._push_class_to_grade(uuid,uuid)', '175c0a42c5db58d10c661d2eae7e5f91'),
            ('public.course_draft_count(uuid)', '0b3297d61eac0f02f18c3990f6593222', 'public.course_draft_count(uuid)', '329514fd3eb7030a0aa8d53a37f93fa7'),
            ('public.fv_status_counts(uuid,uuid)', '099ffee42b63f7a6ff8f9aca37402e79', 'public.fv_status_counts(uuid,uuid)', 'a566b1a388fabc857364f3a1b49bab64'),
            ('public.get_submission_writing(uuid)', 'ee84838d33a1add2cc9e61877b63045d', 'public.get_submission_writing(uuid)', '3ea4d44444440dee630e56ec49af459e'),
            ('public.list_assessment_copies(uuid)', '6fdf67f7a6fdfe01e42591ec71094ff1', 'public.list_assessment_copies(uuid)', '7272f5352cbf673364452b6c6e080d61'),
            ('public.list_assessment_markup(uuid)', '5e64579a923a0f0c02791b6428e54d98', 'public.list_assessment_markup(uuid)', '95253251dfffb9ed8c0db905564bcef7'),
            ('public.list_course_dibels(uuid)', '0f6fd1686f081e0c9fee718237976b2e', 'public.list_course_dibels(uuid)', 'f2bb69be8ce369b86ce6de515b0c986f'),
            ('public.list_course_feedback(uuid)', '7fbe6b367a0c28fd4dd2b894f0dc7711', 'public.list_course_feedback(uuid)', '1473dad7710c52d3b978fbd32a4ae6d5'),
            ('public.list_course_grade_returns(uuid)', '83010b945bff592d14c4e6804c58eb5e', 'public.list_course_grade_returns(uuid)', '75c6829731aaadc5501bd8493da73ada'),
            ('public.list_course_recordings(uuid)', 'b2bbd547823379abf464a015060164f9', 'public.list_course_recordings(uuid)', '916b5d2793f2211eb261a2b6bf8370dc'),
            ('public.list_course_resources(uuid)', 'aedc2494e8d6236cc287a0c1afc9b412', 'public.list_course_resources(uuid)', '193ba912bd39f1cd130cd91f0bc643a9'),
            ('public.list_course_submissions(uuid)', 'd1c743247920e9d73b30e2a2e2834aba', 'public.list_course_submissions(uuid)', '53a3b7986ab4ce8f139db07f0fa79ef6'),
            ('public.list_no_school_days(uuid)', 'f3457a0747b2896284dcede6ad0bbe44', 'public.list_no_school_days(uuid)', '4f29b8d2cf7b1bcba3f714f1c53bc239'),
            ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7', 'public.list_quiz(uuid)', 'ea28e7fdf53f360eb2e7ca23ded1156d'),
            ('public.list_quiz_pictures(uuid)', '506b00d5f466cfdf2ce876fc010e9cb8', 'public.list_quiz_pictures(uuid)', '36893ed9bbda6558d029d2cd3125265a'),
            ('public.list_quiz_tries(uuid)', 'cbd3dd99631ef1edce26b9b70dbfc51d', 'public.list_quiz_tries(uuid)', 'edc61804daa56fac476a9af281533687'),
            ('public.list_quiz_written(uuid)', '13cfdf585e9a343d8a6e416481bdc195', 'public.list_quiz_written(uuid)', 'a2ef12edd415cefbeb5d0dabc7fc1f93'),
            ('public.list_team_requests(uuid)', '982b1ce655866ec38a6199c439bbde1a', 'public.list_team_requests(uuid)', 'c95d90fbbe06c18c1a6a955cf301e147')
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

-- == 2. The lists ==
CREATE OR REPLACE FUNCTION public.list_course_submissions(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'bucket', _work_bucket(),
        -- 2026120205: this server keeps the five kinds of work (takes_photos, takes_writing); the app asks before
        -- it sends one, and a class with no piece has no row to show it
        'work_kinds', true,
        'course', (select jsonb_build_object('send_work', c.send_work, 'keep_photos_until', c.keep_photos_until)
                     from course c where c.id = p_course_id),
        'assessments', coalesce((
            select jsonb_agg(_assessment_work_json(a.id) order by a.id)
              from assessment a where a.course_id = p_course_id and a.deleted_at is null), '[]'::jsonb),   -- 2026121714
        -- handed in: never one with a page missing
        'submissions', coalesce((
            select jsonb_agg(_submission_json(s.id) - 'intent' - 'target_id' order by s.sent_at, s.id)
              from submission s where s.course_id = p_course_id and s.state = 'sent'
               and not exists (select 1 from assessment hx where hx.id = s.assessment_id and hx.deleted_at is not null)), '[]'::jsonb),
        -- the teacher's own uploads that are not finished and still hold their place
        'uploads', coalesce((
            select jsonb_agg(_submission_json(s.id) || jsonb_build_object('finish_by', s.created_at + _work_hold()) order by s.created_at, s.id)
              from submission s
             where s.course_id = p_course_id and s.state = 'sending' and s.sent_by = 'teacher'
               and not exists (select 1 from assessment hx where hx.id = s.assessment_id and hx.deleted_at is not null)
               and s.created_at >= now() - _work_hold()), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_feedback(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'course', (select jsonb_build_object('reflect_on_feedback', c.reflect_on_feedback, 'show_my_learning', c.show_my_learning)
                     from course c where c.id = p_course_id),
        'markup', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'file_id', m.file_id, 'assessment_id', m.assessment_id, 'enrollment_id', m.enrollment_id,
                       'rev', m.working_rev, 'given_rev', m.given_rev, 'given_at', m.given_at,
                       'waiting', m.given_rev is distinct from m.working_rev
                                  and not (m.given is null and jsonb_array_length(coalesce(m.working->'marks', '[]'::jsonb)) = 0)
                                  and a.students_see_markup) order by m.assessment_id, m.enrollment_id, m.file_id)
              from markup m join assessment a on a.id = m.assessment_id and a.deleted_at is null   -- 2026121714
             where m.course_id = p_course_id), '[]'::jsonb),
        'revisions', coalesce((
            select jsonb_agg(_revision_json(r.id) order by r.created_at, r.id)
              from revision_request r where r.course_id = p_course_id and not exists (select 1 from assessment hx where hx.id = r.assessment_id and hx.deleted_at is not null)), '[]'::jsonb),
        'reflections', coalesce((
            select jsonb_agg(_reflection_json(f.id) order by f.sent_at, f.id)
              from feedback_reflection f join course c on c.id = f.course_id
             where f.course_id = p_course_id and c.reflect_on_feedback
               and not exists (select 1 from assessment hx where hx.id = f.assessment_id and hx.deleted_at is not null)), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_recordings(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- Every recording and link sent in the class, for its teacher (2026120102): the parts as they were sent, each
-- with its file's name (read through the bucket's policy) and whether the file is still kept; the students' and
-- the teacher's transcripts; the comments at a moment; and each piece's recording settings.
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'bucket', 'student-audio',
        'settings', coalesce((
            select jsonb_agg(jsonb_build_object('assessment_id', a.id, 'takes_recording', a.takes_recording,
                                                'recording_minutes', a.recording_minutes, 'recording_minutes_per', a.recording_minutes_per,
                                                'takes_link', a.takes_link, 'self_groups', a.self_groups, 'self_group_max', a.self_group_max)
                             order by a.id)
              from assessment a
             where a.course_id = p_course_id and a.deleted_at is null   -- 2026121714
               and (a.takes_recording or a.takes_link or a.recording_minutes is not null or a.self_groups <> 'no'
                    or a.self_group_max is not null or a.recording_minutes_per <> 'all')), '[]'::jsonb),
        'recordings', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
                       'sent_by', r.sent_by, 'sent_at', r.sent_at, 'is_late', r.is_late, 'ms', r.ms, 'version', s.version,
                       -- Sent Again: the first sending's snapshot, from the revision request that asked for this one
                       'first', case when s.version > 1 then (
                           select jsonb_build_object('submission_id', fr.submission_id, 'sent_at', fr.sent_at, 'ms', fr.ms,
                                                     'parts', (select jsonb_agg(x || jsonb_build_object('path', p.path, 'kept', p.id is not null)
                                                                                order by n)
                                                                 from jsonb_array_elements(fr.parts) with ordinality as t(x, n)
                                                                 left join recording_part p on p.id = (x->>'id')::uuid and p.status = 'ready'))
                             from revision_request q join submission_recording fr on fr.submission_id = q.first_submission_id
                            where q.assessment_id = s.assessment_id and q.enrollment_id = s.enrollment_id and q.state <> 'cancelled'
                            order by q.created_at desc, q.id limit 1) end,
                       'parts', (select jsonb_agg(x || jsonb_build_object('path', p.path, 'peaks', coalesce(p.peaks, '[]'::jsonb),
                                                                          'at', p.created_at, 'kept', p.id is not null)
                                                  order by n)
                                   from jsonb_array_elements(r.parts) with ordinality as t(x, n)
                                   left join recording_part p on p.id = (x->>'id')::uuid and p.status = 'ready'),
                       'transcript', case when r.transcript is not null then r.transcript || jsonb_build_object('by', 'students') end,
                       'teacher_transcript', (select t.transcript || jsonb_build_object('by', 'teacher', 'updated_at', t.updated_at)
                                                from recording_transcript t where t.submission_id = s.id),
                       'comments', coalesce((select c.comments from recording_comments c where c.submission_id = s.id), '[]'::jsonb),
                       'comments_rev', coalesce((select c.rev from recording_comments c where c.submission_id = s.id), 0))
                     order by r.sent_at, s.id)
              from submission s join submission_recording r on r.submission_id = s.id
             where s.course_id = p_course_id and s.state = 'sent'
               and not exists (select 1 from assessment hx where hx.id = s.assessment_id and hx.deleted_at is not null)), '[]'::jsonb),
        'links', coalesce((
            select jsonb_agg(jsonb_build_object('submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
                                                'sent_by', l.sent_by, 'url', l.url, 'at', l.added_at)
                             order by l.added_at, s.id)
              from submission s join submission_link l on l.submission_id = s.id
             where s.course_id = p_course_id and s.state = 'sent'
               and not exists (select 1 from assessment hx where hx.id = s.assessment_id and hx.deleted_at is not null)), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_grade_returns(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select coalesce(jsonb_object_agg(x.assessment_id::text, x.students), '{}'::jsonb)
      from (select g.assessment_id,
                   jsonb_object_agg(g.enrollment_id::text, jsonb_strip_nulls(jsonb_build_object(
                       'is_draft', g.is_draft, 'returned_at', g.returned_at, 'updated_at', g.updated_at,
                       -- 2026121701: taken back and not returned since: To Return, grade or no grade
                       'taken_back_at', g.taken_back_at,
                       'returned_copy', g.returned_copy, 'previous_copy', g.previous_copy,
                       -- E3: the Note for the Report the returned grade went out with, while a
                       -- regrade of it is open (sent only then; held_note null is an empty note)
                       'held_note_at', case when g.is_draft and g.returned_at is not null and g.held_note_at = g.returned_at
                                            then g.held_note_at end,
                       'held_note', case when g.is_draft and g.returned_at is not null and g.held_note_at = g.returned_at
                                         then g.held_note end))) as students
              from grade_return g
              join enrollment e on e.id = g.enrollment_id
              join assessment a on a.id = g.assessment_id and a.deleted_at is null   -- 2026121714
             where e.course_id = p_course_id
               -- a row with nothing to say (a grade cleared, a save in flight) is left out.
               -- seen_at is the student's own and is not sent to the teacher, and a DIBELS
               -- benchmark is not a grade that is returned (2026110905).
               and (g.is_draft or g.returned_at is not null or g.taken_back_at is not null)
               and a.score_mode <> 'dibels'
             group by g.assessment_id) x;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_resources(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return coalesce((
        select jsonb_agg(_assessment_resource_json(r.id) order by r.assessment_id, r.position, r.created_at, r.id)
          from assessment_resource r
         where r.course_id = p_course_id
           and not exists (select 1 from assessment hx where hx.id = r.assessment_id and hx.deleted_at is not null)   -- 2026121714
           and not (r.status = 'uploading' and r.created_at < now() - _work_hold())), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_assessment_copies(p_copy_group uuid)
 RETURNS TABLE(assessment_id uuid, course_id uuid, course_name text, title text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    select a.id, a.course_id, c.name, a.title
      from assessment a
      join course c on c.id = a.course_id
     where p_copy_group is not null
       and a.copy_group = p_copy_group
       and a.deleted_at is null   -- 2026121714
       and c.teacher_id = (select auth.uid())
       and c.deleted_at is null
       and not c.is_archived
     order by c.display_order, c.name;
$function$;

CREATE OR REPLACE FUNCTION public.list_assessment_markup(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id)
       or exists (select 1 from assessment hx where hx.id = p_assessment_id and hx.deleted_at is not null) then   -- 2026121714
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
                   'file_id', m.file_id, 'enrollment_id', m.enrollment_id, 'rev', m.working_rev, 'marks', m.working,
                   'saved_at', m.working_at, 'given', m.given, 'given_rev', m.given_rev, 'given_at', m.given_at,
                   'waiting', m.given_rev is distinct from m.working_rev
                              and not (m.given is null and jsonb_array_length(coalesce(m.working->'marks', '[]'::jsonb)) = 0)
                              and a.students_see_markup) order by m.enrollment_id, m.file_id)
          from markup m join assessment a on a.id = m.assessment_id
         where m.assessment_id = p_assessment_id), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id)
       or exists (select 1 from assessment hx where hx.id = p_assessment_id and hx.deleted_at is not null) then   -- 2026121714
        raise exception 'not found' using errcode = 'P0002'; end if;
    return fv_private.quiz_json(p_assessment_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz_tries(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id)
       or exists (select 1 from assessment hx where hx.id = p_assessment_id and hx.deleted_at is not null) then   -- 2026121714
        raise exception 'not found' using errcode = 'P0002'; end if;
    -- Sent tries only. Of an unsent try, two booleans and nothing else.
    return jsonb_build_object('students', coalesce((
        select jsonb_agg(jsonb_build_object(
                   'enrollment_id', e.id,
                   'sent', (select count(*) from quiz_attempt t where t.assessment_id = x.id and t.enrollment_id = e.id and t.sent_at is not null),
                   'in_progress', exists (select 1 from quiz_attempt t where t.assessment_id = x.id and t.enrollment_id = e.id
                                             and t.sent_at is null and t.started_at is not null),
                   'reopened', exists (select 1 from quiz_attempt t where t.assessment_id = x.id and t.enrollment_id = e.id
                                          and t.sent_at is null and t.reopened_at is not null),
                   'tries', coalesce((
                       select jsonb_agg(jsonb_build_object(
                                  'attempt_id', t.id, 'try', t.try, 'started_at', t.started_at, 'sent_at', t.sent_at,
                                  'reopened_at', t.reopened_at, 'question_order', t.question_order,
                                  'marked', t.marked, 'marked_at', t.marked_at,
                                  'answers', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', a.question_id, 'answer', a.answer, 'saved_at', a.saved_at,
                                                                          'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note,
                                                                          -- 2026120901: given before a change made while the try was open.
                                                                          'before_change', coalesce(t.changed_at_send ? a.question_id::text, false)) order by a.question_id)
                                        from quiz_answer a where a.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120501: the teacher's word on each answer (quiz_review).
                                  'reviews', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', v.question_id, 'reason', v.reason, 'points', v.points,
                                                                          'note', v.note, 'note_only_me', v.note_only_me,
                                                                          'updated_at', v.updated_at) order by v.question_id)
                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120802: the student's fixes of this try's answers (quiz_fix).
                                  'fixes', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', f.question_id, 'answer', f.answer, 'why', f.why,
                                                                          'sent_at', f.sent_at) order by f.question_id)
                                        from quiz_fix f where f.attempt_id = t.id), '[]'::jsonb))
                              order by t.try)
                         from quiz_attempt t
                        where t.assessment_id = x.id and t.enrollment_id = e.id and t.sent_at is not null), '[]'::jsonb))
               order by e.roster_position, e.id)
          from assessment x
          join quiz z on z.assessment_id = x.id
          join enrollment e on e.course_id = x.course_id
         where x.id = p_assessment_id and e.withdrawn_at is null), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz_pictures(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id)
       or exists (select 1 from assessment hx where hx.id = p_assessment_id and hx.deleted_at is not null) then   -- 2026121714
        raise exception 'quiz not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object('pictures', coalesce(
        (select jsonb_agg(_quiz_picture_json(p.id) order by p.created_at, p.id)
           from quiz_picture p where p.assessment_id = p_assessment_id), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz_written(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- A cell undone (mark null) is left out. Row security gives another teacher nothing.
    select coalesce(jsonb_object_agg(w.enrollment_id::text || '|' || w.target, w.mark), '{}'::jsonb)
      from quiz_written_mark w
     where w.assessment_id = p_assessment_id and w.mark is not null
       and not exists (select 1 from assessment hx where hx.id = w.assessment_id and hx.deleted_at is not null);   -- 2026121714
$function$;

CREATE OR REPLACE FUNCTION public.list_course_dibels(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'enrollment_id', d.enrollment_id,
           'assessment_id', d.assessment_id,
           'period', d.period,
           'orf_wrc', d.orf_wrc,
           'orf_errors', d.orf_errors,
           'maze_correct', d.maze_correct,
           'maze_incorrect', d.maze_incorrect
         ) order by d.assessment_id, d.enrollment_id, d.period), '[]'::jsonb)
    from dibels_score d
    join enrollment e on e.id = d.enrollment_id
    join assessment a on a.id = d.assessment_id and a.deleted_at is null   -- 2026121714
   where e.course_id = p_course_id;
$function$;

CREATE OR REPLACE FUNCTION public.list_team_requests(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- The groups students made that stand in a class (asking or OK'd), by piece: who is in each, who removed whom, and
-- what its members have handed in or started so far (pages; writing). The class's teacher only. Reads only.
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then raise exception 'course not found' using errcode = 'P0002'; end if;
    return jsonb_build_object('teams', coalesce((
        select jsonb_agg(jsonb_build_object(
                   'id', t.id, 'assessment_id', t.assessment_id, 'code', t.code, 'state', t.state,
                   'started_by', t.started_by, 'asked_at', t.asked_at, 'answered_at', t.answered_at,
                   'members', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', m.enrollment_id, 'joined_at', m.joined_at)
                                                         order by m.joined_at, m.id), '[]'::jsonb)
                                 from assessment_team_member m join enrollment e on e.id = m.enrollment_id
                                where m.team_id = t.id and m.left_at is null and e.withdrawn_at is null),
                   'removed', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', m.enrollment_id, 'by', m.removed_by, 'at', m.left_at)
                                                         order by m.left_at, m.id), '[]'::jsonb)
                                 from assessment_team_member m where m.team_id = t.id and m.left_why = 'removed'),
                   'added', jsonb_build_object(
                       'photos', (select count(*) from submission s join submission_file f on f.submission_id = s.id
                                   join assessment_team_member m on m.enrollment_id = s.enrollment_id
                                  where m.team_id = t.id and m.left_at is null and s.assessment_id = t.assessment_id
                                    and s.state = 'sent'),
                       'writing', exists (select 1 from submission s join submission_writing w on w.submission_id = s.id
                                   join assessment_team_member m on m.enrollment_id = s.enrollment_id
                                  where m.team_id = t.id and m.left_at is null and s.assessment_id = t.assessment_id
                                    and s.state = 'sent')))
               order by t.asked_at, t.id)
          from assessment_team t
         where t.course_id = p_course_id and t.state in ('asking', 'ok')
           and not exists (select 1 from assessment hx where hx.id = t.assessment_id and hx.deleted_at is not null)), '[]'::jsonb));   -- 2026121714
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_submission_writing(p_submission_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- The writing handed in with a submission of the teacher's class, with the teacher's working comments.
-- P0002 for anything else: never there, a draft, unfinished, deleted, another teacher's.
declare
    _r jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select jsonb_build_object(
               'submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
               'version', s.version, 'sent_at', s.sent_at, 'body', w.body, 'chars', w.chars,
               'comments', coalesce(c.working->'comments', '[]'::jsonb), 'rev', coalesce(c.working_rev, 0),
               'given_rev', c.given_rev,
               -- 2026113001: the Word file it came from, when one is kept
               'original_bytes', (select o.bytes from submission_original o where o.submission_id = s.id and o.status = 'ready'),
               'waiting', c.given_rev is distinct from c.working_rev
                          and not (c.given is null and jsonb_array_length(coalesce(c.working->'comments', '[]'::jsonb)) = 0)
                          and a.students_see_markup)
      into _r
      from submission s
      join submission_writing w on w.submission_id = s.id
      join assessment a on a.id = s.assessment_id and a.deleted_at is null   -- 2026121714
      left join writing_comments c on c.submission_id = s.id
     where s.id = p_submission_id and s.state = 'sent' and fv_owns_course(s.course_id);
    if _r is null then
        raise exception 'writing not found' using errcode = 'P0002';
    end if;
    return _r;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fv_status_counts(p_enrollment_id uuid, p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    graded int := 0;
    ns_cnt int := 0;
    excused int := 0;
    late_cnt int := 0;
    not_yet_graded int := 0;
    a record;
    s score%rowtype;
begin
    for a in select id from assessment where course_id = p_course_id and deleted_at is null loop   -- 2026121714
        select * into s from score
          where enrollment_id = p_enrollment_id and assessment_id = a.id;
        if not found then
            not_yet_graded := not_yet_graded + 1;
        elsif s.status = 'NS' then
            ns_cnt := ns_cnt + 1;
        elsif s.status = 'EXC' then
            excused := excused + 1;
        elsif s.status = 'LATE' then
            late_cnt := late_cnt + 1;
            if s.value is not null then graded := graded + 1;
            else not_yet_graded := not_yet_graded + 1; end if;
        elsif s.value is not null then
            graded := graded + 1;
        else
            not_yet_graded := not_yet_graded + 1;
        end if;
    end loop;
    return jsonb_build_object(
        'graded', graded, 'ns', ns_cnt, 'excused', excused,
        'late', late_cnt, 'not_yet_graded', not_yet_graded
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.course_draft_count(p_course_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select count(*)::int
      from grade_return g
      join enrollment e on e.id = g.enrollment_id
      join assessment a on a.id = g.assessment_id and a.deleted_at is null   -- 2026121714
     where e.course_id = p_course_id and (g.is_draft or g.taken_back_at is not null)
       -- a DIBELS benchmark is not a grade that is returned (2026110905)
       and a.score_mode <> 'dibels';
$function$;

CREATE OR REPLACE FUNCTION public._push_class_to_grade(p_course_id uuid, p_assessment_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    with
    crs as (select c.id from course c
             where c.id = p_course_id and c.deleted_at is null and c.student_page_enabled and c.send_work),
    -- The class list (getStudents: withdrawn students are not on it).
    enr as (select e.id from enrollment e join crs on crs.id = e.course_id where e.withdrawn_at is null),
    -- Every piece but a DIBELS benchmark, Drafts included (a revision on one still counts).
    asm as (select a.id, a.is_draft, a.students_send, a.group_work, a.score_mode, a.collab_mode,
                   case when jsonb_typeof(a.collab_config) = 'object' then a.collab_config else '{}'::jsonb end as cfg
              from assessment a join crs on crs.id = a.course_id
             where a.score_mode <> 'dibels' and (p_assessment_id is null or a.id = p_assessment_id)
               and a.deleted_at is null),   -- 2026121714: not in Recently Deleted
    stat as (select s.enrollment_id as eid, s.assessment_id as aid, s.status
               from score s join enr on enr.id = s.enrollment_id join asm on asm.id = s.assessment_id),
    -- Work handed in: a student's own (getStudentSubmission).
    sent as (select distinct s.assessment_id as aid, s.enrollment_id as eid
               from submission s join asm on asm.id = s.assessment_id join enr on enr.id = s.enrollment_id
              where s.state = 'sent'),
    -- 1. A revision: the newest request, as the server reads it, when open, sent or grading and not Missing or Excused.
    rev as (select distinct on (r.assessment_id, r.enrollment_id) r.assessment_id as aid, r.enrollment_id as eid, r.id
              from revision_request r join asm on asm.id = r.assessment_id join enr on enr.id = r.enrollment_id
             order by r.assessment_id, r.enrollment_id, r.created_at desc, r.id desc),
    revopen as (select rev.aid, rev.eid, x.state
                  from rev
                  cross join lateral (select public._revision_state(rev.id)->>'state' as state) x
                  left join stat on stat.aid = rev.aid and stat.eid = rev.eid
                 where x.state in ('open', 'sent', 'grading')
                   and coalesce(stat.status, '') not in ('NS', 'EXC')),
    -- The pairs or groups of a piece done in pairs or groups (getCollabGroupOf, groupGradingUnits): each list,
    -- in order, with its members in order (duplicates kept, as the app keeps them).
    lists as (select a.id as aid, l.ord, l.list
                from asm a
               cross join lateral jsonb_array_elements(
                         case when jsonb_typeof(a.cfg->(case a.collab_mode when 'pairs' then 'pairs' else 'groups' end)) = 'array'
                              then a.cfg->(case a.collab_mode when 'pairs' then 'pairs' else 'groups' end)
                              else '[]'::jsonb end) with ordinality as l(list, ord)
               where a.collab_mode in ('pairs', 'groups')),
    members as (select lists.aid, lists.ord, m.item #>> '{}' as member
                  from lists
                 cross join lateral jsonb_array_elements(case when jsonb_typeof(lists.list) = 'array' then lists.list else '[]'::jsonb end)
                       as m(item)
                 -- an id is matched exactly, as indexOf matches it
                 where jsonb_typeof(m.item) = 'string'),
    -- 6. One per Group: the first list naming the student, its members on the class list, two or more.
    firstlist as (select distinct on (mb.aid, enr.id) mb.aid, enr.id as eid, mb.ord
                    from members mb
                    join asm on asm.id = mb.aid and asm.group_work = 'group'
                    join enr on enr.id::text = mb.member
                   order by mb.aid, enr.id, mb.ord),
    grp as (select f.aid, f.eid,
                   (select count(*) from members mb join enr on enr.id::text = mb.member
                     where mb.aid = f.aid and mb.ord = f.ord) as n,
                   exists (select 1 from members mb join enr on enr.id::text = mb.member
                            join sent on sent.aid = mb.aid and sent.eid = enr.id
                           where mb.aid = f.aid and mb.ord = f.ord) as work_in
              from firstlist f),
    -- Steps 2 to 6 for each student with work in, their own or their group's.
    cand as (select aid, eid from sent
             union
             select aid, eid from grp where n >= 2 and work_in),
    norm as (select c.aid, c.eid
               from cand c
               join asm a on a.id = c.aid
               left join stat on stat.aid = c.aid and stat.eid = c.eid
              where not exists (select 1 from revopen r where r.aid = c.aid and r.eid = c.eid)
                and not coalesce((select g.is_draft from grade_return g
                                   where g.enrollment_id = c.eid and g.assessment_id = c.aid), false)
                and not a.is_draft and a.students_send <> 'nothing'
                and not public._push_cell_graded(c.eid, c.aid, p_course_id, a.score_mode)
                and (exists (select 1 from sent where sent.aid = c.aid and sent.eid = c.eid)
                     or coalesce(stat.status, '') not in ('NS', 'EXC'))),
    tograde as (select aid, eid from norm
                union
                select aid, eid from revopen where state = 'sent'),
    -- Counting: a pair or group graded together once (groupGradingUnits over the whole class list).
    rmembers as (select mb.aid, mb.ord, mb.member, enr.id as eid,
                        coalesce(jsonb_typeof(a.cfg->'gradedSeparately') = 'array'
                                 and (a.cfg->'gradedSeparately') @> jsonb_build_array(mb.member), false) as separate
                   from members mb
                   join enr on enr.id::text = mb.member
                   join asm a on a.id = mb.aid),
    -- listed: the piece's pairs or groups list is not empty (groupGradingUnits is not null).
    piece as (select a.id as aid, exists (select 1 from lists l where l.aid = a.id) as listed
                from asm a)
    select coalesce(sum(
               case when not p.listed then (select count(*) from tograde t where t.aid = p.aid)
                    else
                        -- each pair or group with a linked member To Grade
                        (select count(*) from (select distinct rm.ord from rmembers rm
                                                where rm.aid = p.aid and not rm.separate
                                                  and exists (select 1 from tograde t where t.aid = rm.aid and t.eid = rm.eid)) x)
                        -- each member Graded Separately who is To Grade, once for each list naming them
                      + (select count(*) from rmembers rm
                          where rm.aid = p.aid and rm.separate
                            and exists (select 1 from tograde t where t.aid = rm.aid and t.eid = rm.eid))
                        -- each student To Grade in no pair or group
                      + (select count(*) from tograde t
                          where t.aid = p.aid and not exists (select 1 from rmembers rm where rm.aid = t.aid and rm.eid = t.eid))
               end), 0)::int
      from piece p;
$function$;

CREATE OR REPLACE FUNCTION public.list_no_school_days(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- A day School Is On again (is_off false) is left out. Row security gives another teacher nothing.
    -- 2026121714: a move of a piece in Recently Deleted is left out (it is kept, and shown again after a restore).
    select coalesce(jsonb_object_agg(to_char(d.day, 'YYYY-MM-DD'), coalesce((
               select jsonb_agg(x.move order by x.n) from jsonb_array_elements(d.moves) with ordinality as x(move, n)
                where not exists (select 1 from assessment hx where hx.id::text = x.move->>'aid' and hx.deleted_at is not null)),
               '[]'::jsonb)), '{}'::jsonb)
      from no_school_day d
     where d.course_id = p_course_id and d.is_off;
$function$;

CREATE OR REPLACE FUNCTION fv_private.bulletin_json(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with a as (select * from fv_private.bulletin_audience((select course_id from bulletin where id = p_id)) where state = 'can_see')
  select jsonb_build_object(
       'id', b.id, 'kind', b.kind, 'body', b.body, 'link_url', b.link_url, 'link_title', b.link_title,
       'pinned', fv_private.bulletin_pinned_now(b.pinned, b.pinned_until, c.timezone), 'pinned_until', b.pinned_until,
       -- 2026121714: no linked piece while it is in Recently Deleted
       'assessment_id', (select x.id from assessment x where x.id = b.assessment_id and x.deleted_at is null), 'reactions_on', b.reactions_on, 'visible', b.posted_at is not null,
       'posted_at', b.posted_at, 'shown_again_at', b.shown_again_at, 'edited_at', b.edited_at,
       'created_at', b.created_at, 'updated_at', b.updated_at, 'idempotency_key', b.idempotency_key,
       'files', coalesce((select jsonb_agg(jsonb_build_object(
              'id', f.id, 'kind', f.kind, 'title', f.title, 'page_count', f.page_count, 'bytes', f.bytes,
              'status', f.status, 'position', f.position, 'created_at', f.created_at,
              'paths', (select jsonb_agg(fv_private.bulletin_file_path(f.course_id, f.id, n) order by n) from generate_series(1, f.page_count) n))
             || case when f.status = 'uploading' then jsonb_build_object('finish_by', f.created_at + interval '2 hours') else '{}'::jsonb end
             order by f.position, f.id)
          from bulletin_file f where f.bulletin_id = b.id), '[]'::jsonb),
       'seen', (select count(*) from bulletin_seen s join a on a.enrollment_id = s.enrollment_id where s.bulletin_id = b.id),
       'can_see', (select count(*) from a),
       'reactions', (select jsonb_build_object('got_it', count(*) filter (where r.word = 'got_it'),
                           'done', count(*) filter (where r.word = 'done'),
                           'question', count(*) filter (where r.word = 'question'))
               from bulletin_reaction r join a on a.enrollment_id = r.enrollment_id where r.bulletin_id = b.id))
   from bulletin b join course c on c.id = b.course_id
  where b.id = p_id;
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
            ('fv_private.bulletin_json(uuid)', 'f492a76455683d0effbca538cf10e21e', '', ''),
            ('public._push_class_to_grade(uuid,uuid)', '175c0a42c5db58d10c661d2eae7e5f91', '', ''),
            ('public.course_draft_count(uuid)', '329514fd3eb7030a0aa8d53a37f93fa7', '', 'authenticated, service_role'),
            ('public.fv_status_counts(uuid,uuid)', 'a566b1a388fabc857364f3a1b49bab64', '', 'authenticated, service_role'),
            ('public.get_submission_writing(uuid)', '3ea4d44444440dee630e56ec49af459e', '', 'authenticated, service_role'),
            ('public.list_assessment_copies(uuid)', '7272f5352cbf673364452b6c6e080d61', '', 'authenticated, service_role'),
            ('public.list_assessment_markup(uuid)', '95253251dfffb9ed8c0db905564bcef7', '', 'authenticated, service_role'),
            ('public.list_course_dibels(uuid)', 'f2bb69be8ce369b86ce6de515b0c986f', '', 'authenticated, service_role'),
            ('public.list_course_feedback(uuid)', '1473dad7710c52d3b978fbd32a4ae6d5', '', 'authenticated, service_role'),
            ('public.list_course_grade_returns(uuid)', '75c6829731aaadc5501bd8493da73ada', '', 'authenticated, service_role'),
            ('public.list_course_recordings(uuid)', '916b5d2793f2211eb261a2b6bf8370dc', '', 'authenticated, service_role'),
            ('public.list_course_resources(uuid)', '193ba912bd39f1cd130cd91f0bc643a9', '', 'authenticated'),
            ('public.list_course_submissions(uuid)', '53a3b7986ab4ce8f139db07f0fa79ef6', '', 'authenticated, service_role'),
            ('public.list_no_school_days(uuid)', '4f29b8d2cf7b1bcba3f714f1c53bc239', '', 'authenticated, service_role'),
            ('public.list_quiz(uuid)', 'ea28e7fdf53f360eb2e7ca23ded1156d', '', 'authenticated'),
            ('public.list_quiz_pictures(uuid)', '36893ed9bbda6558d029d2cd3125265a', '', 'authenticated'),
            ('public.list_quiz_tries(uuid)', 'edc61804daa56fac476a9af281533687', '', 'authenticated'),
            ('public.list_quiz_written(uuid)', 'a2ef12edd415cefbeb5d0dabc7fc1f93', '', 'authenticated, service_role'),
            ('public.list_team_requests(uuid)', 'c95d90fbbe06c18c1a6a955cf301e147', '', 'authenticated, service_role')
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
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
