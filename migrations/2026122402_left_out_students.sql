-- 2026122402_left_out_students.sql: a student left out by Choose Students doesn't get the work (2026-12-24).
-- Applied to gradebook-prod on 2026-12-24 as 20261224230450 left_out_students, on Colin's yes. No piece on live named
-- anyone left out before it (0 of 2,834), so nothing changed for any student that day.
-- It changes what students see, so it needed Colin's yes. It deletes nothing, writes no row and
-- changes no grade.
--
-- == What broke, and why this file ==
-- Choose Students on an assessment says "Only the 12 students chosen see it." That has never been true:
--   1. No function behind the student page asks who was left out. They still see the work and can hand it in.
--   2. For individual work the choice isn't kept: save_collab stores nothing when there are no pairs or groups.
-- Colin, 2026-12-23: "A student left out by Choose Students is fully left out: they don't see the work, have no row and
-- can't be marked Missing" (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 3).
--
-- == What it changes ==
-- 1. save_collab keeps the students left out on individual work too, and nothing else of p_config there. The app must
--    send them (shared/data-assessments.ts, on the same branch). An app that doesn't keeps saving as it does now.
-- 2. student_submit._left_out(assessment, enrollment) says who the work is not for: a student named in the piece's
--    excludedStudents who has nothing on it yet. One who has already been given a grade on it, is marked Missing, has
--    handed work in (a sent quiz try too) or been asked to revise still sees it: that grade counts for them and that
--    work is theirs, and hiding it would make the overall grade on their page differ from the teacher's.
-- 3. _listed and _work_window get a form that also takes the student, and every function below asks it. To a student
--    left out the piece is then as one that isn't there, as a Draft or one in Recently Deleted is.
--
-- == Every function that gives a student work, or takes it ==
-- (read from every student_submit function that touches an assessment, and every route of the student-submit edge
-- function, 2026-12-24; the edge function reads nothing itself, so it is not changed)
-- Changed here:
--   page               route page: the list of work, its rubrics, handouts and grades
--   _session_classes   routes verify and page: the To Do count on each class
--   work               route work: what can be sent, and what was
--   writing            route writing: what they typed for it
--   feedback, markup   those routes: the marks on their group's pages, when they are still named in the group
--   handout_links, handout_file, handout_original          a handout, opened
--   group_file_links, group_work                           pages the group handed in
--   bulletins          a bulletin's link to the work (the bulletin itself still shows)
--   _send_begin        send-start, replace, writing-send, file-start: every hand-in starts here
--   send_finish        send-finish, file-finish, writing-send: also when the teacher left them out half way
--   writing_save       writing-save
--   _quiz_window       quiz-list, quiz, quiz-picture, quiz-save, quiz-send, quiz-result, quiz-fix
--   _rec_ctx           rec-list, rec, rec-links, rec-part-*, rec-send, rec-link, rec-unsend, rec-feedback, rec-take-start
--   _team_begin        team, team-start, team-join, team-leave, team-remove
--   seen               seen
-- Not changed, and why:
--   file-links, unsend, revise-*, reflect, reply, answer-seen, original-*   work only on something already handed in,
--                      returned or asked to be revised, and a student with that is never left out
--   rec-part-finish, rec_part_where, rec-take-list, -read, -links, -drop, file_where, send_paths   the student's own recording or
--                      upload, begun before they were left out; none of it can be handed in, and none shows the work
--   card, forms, form, answer, done, bulletin-*, sweep, teacher-*   nothing of an assessment
--
-- == What it does to existing rows, and to work already given out ==
-- What it does to existing rows: nothing. No row is written, moved or deleted.
-- * Individual work: nobody's choice was ever stored, so nothing is hidden and the lost choices can't be recovered. A
--   teacher who wants someone left out has to choose again, in an app that sends it.
-- * Pair and group work: the choice was stored, so the work disappears from those students' pages THE MOMENT THIS IS
--   APPLIED, unless they have a grade, a Missing or work handed in on it. This is what Colin decided and what the
--   form told the teacher, but no one has asked those teachers since.
-- Before applying, run this on live (read only) and show Colin the numbers:
--   select count(distinct a.id) as pieces, count(distinct a.course_id) as classes, count(*) as students_named,
--          count(*) filter (where g.returned_at is not null or s.status = 'NS'
--                              or exists (select 1 from quiz_attempt t where t.assessment_id = a.id
--                                            and t.enrollment_id = e.id and t.sent_at is not null)
--                              or exists (select 1 from revision_request r where r.assessment_id = a.id
--                                            and r.enrollment_id = e.id and r.state <> 'cancelled')
--                              or exists (select 1 from submission w where w.assessment_id = a.id
--                                            and w.enrollment_id = e.id and w.state = 'sent')) as still_see_it,
--          count(distinct a.id) filter (where a.collab_mode = 'none') as individual_pieces
--     from assessment a
--     join course c on c.id = a.course_id and c.student_page_enabled and c.deleted_at is null
--    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(a.collab_config->'excludedStudents') = 'array'
--                                                      then a.collab_config->'excludedStudents' else '[]'::jsonb end) x
--     join enrollment e on e.id::text = lower(x) and e.course_id = a.course_id and e.withdrawn_at is null
--     left join grade_return g on g.enrollment_id = e.id and g.assessment_id = a.id
--     left join score s on s.enrollment_id = e.id and s.assessment_id = a.id
--    where a.deleted_at is null and not a.is_draft;
--
-- == What it does not do ==
-- The teacher's side is the app's: no row, no Missing. View as Student works out its own copy of the page in the app and
-- did not ask who is left out; the new app's does now (data-api/leftOut.ts).
--
-- == The checks it makes first ==
-- PostgreSQL 17; every function it changes is live's or this file's; the running role owns them. After, each has the
-- text it was tested with, and the new functions can be run by their owner alone.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only. No table is changed and none is locked.
--
-- == How to apply ==
-- As its own migration named left_out_students. The app that sends the choice can be released before or after it.
-- Undo: local-test/left-out-students-undo.sql, which puts every function back as it was.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f   record;
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN
            ('public.save_collab(uuid,text,jsonb)', 'db6a17fedf9735e206d1309b948e25a9', '36cedc57044fa26ef66a7e4f11c3b7a5'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f', 'cc34c53d26124f6249290d8f82d9202e'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4', '9a25e4c0209917acbf69de613896383e'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9', '26a720b23cabcccfcb8c3f2a0b85b4ac'),
            ('student_submit._session_classes(uuid)', '92eb84de662304124deb198baa75111e', 'f2caf0269c8628f1d8a5bda75c08725b'),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 'f7243c37c784638e68df2405843da84f', 'b30f11987089da23450ac211e6c2489f'),
            ('student_submit.bulletins(text,uuid,text)', '4753e0fa8727403e1311be6c224fd025', 'b44dcd64859d02a574c70fc32593952f'),
            ('student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de', '59c5ee22e2135fec722eb98245e60378'),
            ('student_submit.group_file_links(text,uuid,uuid,text)', '6d1929668e5c32090062fbd1025e0699', '584528b96942f1638dbcb095dd06f559'),
            ('student_submit.group_work(text,uuid,text)', 'fd39a0807e49ab3e6f68860d0e78ee2f', 'ea1051557f3a364f64b7a1855d1e8c49'),
            ('student_submit.handout_file(text,uuid,uuid,text)', '09910f172f6403ac3a15bea4e1b49511', '0d8807d363dc0eb0c879b9e3b2805a95'),
            ('student_submit.handout_links(text,uuid,uuid,text)', '410877d7e4d5b860b8dadb4c1b185f3c', '973ca33ebaab0afed246a187c77b17e1'),
            ('student_submit.handout_original(text,uuid,uuid,text)', '65e00c70081b1234c60679087c117fbe', '8c730588c5672e86aa50e8bb28a1caae'),
            ('student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f', '4911b511d9d2d7c3dc72e3ee796ef126'),
            ('student_submit.page(text,uuid,text)', '446c4bba14ce21ba775f453fa6b4ed34', 'cfac6b0b38985a35bc3c97c86fdf270d'),
            ('student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2', '09015929d018cbcedec26e942c784c27'),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'f9a5a0b8a32f4f4d11e8a0715472db6a', 'a29c22289cdf6db19e30b8b996508ae4'),
            ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3', '8a7e498e9a8f47f189ba2f8a64c565e8'),
            ('student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7', 'c10f98cab1bf4b4a94cc765be8b2a09d'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c', '4732f64f3ac3530ce3266f2fcc0db0e8'),
            -- Relied on, not changed.
            ('student_submit._listed(assessment,date)', '2ac03ef178fe39c1189a993d2d33915f', '2ac03ef178fe39c1189a993d2d33915f'),
            ('student_submit._work_window(uuid)', '6925d6c8507b6db538f977460df9793a', '6925d6c8507b6db538f977460df9793a')
            -- FINGERPRINTS-END
        ) as v(fn, before, after)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 not in (_f.before, _f.after) then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
        if exists (select 1 from pg_proc where oid = to_regprocedure(_f.fn) and proowner <> (select oid from pg_roles where rolname = current_user)) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. Who the work is not for ==
CREATE OR REPLACE FUNCTION student_submit._left_out(p_assessment public.assessment, p_enrollment_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    select case
        when jsonb_typeof(p_assessment.collab_config->'excludedStudents') is distinct from 'array' then false
        when not exists (select 1 from jsonb_array_elements_text(p_assessment.collab_config->'excludedStudents') x
                          where lower(x) = p_enrollment_id::text) then false
        -- Named, but something of theirs is on it already: a grade they have been given, a Missing, work they
        -- sent, or a revision they were asked for.
        else not exists (select 1 from grade_return g
                          where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment.id and g.returned_at is not null)
         and not exists (select 1 from score s
                          where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment.id and s.status = 'NS')
         and not exists (select 1 from submission w
                          where w.enrollment_id = p_enrollment_id and w.assessment_id = p_assessment.id and w.state = 'sent')
         and not exists (select 1 from quiz_attempt t
                          where t.enrollment_id = p_enrollment_id and t.assessment_id = p_assessment.id and t.sent_at is not null)
         and not exists (select 1 from revision_request r
                          where r.enrollment_id = p_enrollment_id and r.assessment_id = p_assessment.id and r.state <> 'cancelled')
        end;
$function$;

-- Listed, for this student: as before, and not left out.
CREATE OR REPLACE FUNCTION student_submit._listed(p_assessment public.assessment, p_today date, p_enrollment_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    select _listed(p_assessment, p_today) and not _left_out(p_assessment, p_enrollment_id);
$function$;

-- The piece's window for work, for this student: to one left out it is not listed.
CREATE OR REPLACE FUNCTION student_submit._work_window(p_assessment_id uuid, p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    select _work_window(a.id) || case when _left_out(a, p_enrollment_id) then '{"listed": false}'::jsonb else '{}'::jsonb end
      from assessment a where a.id = p_assessment_id;
$function$;

revoke all on function student_submit._left_out(public.assessment, uuid) from public, anon, authenticated, service_role;
revoke all on function student_submit._listed(public.assessment, date, uuid) from public, anon, authenticated, service_role;
revoke all on function student_submit._work_window(uuid, uuid) from public, anon, authenticated, service_role;

-- == 3. Every function that gives a student work, or takes it, asks; and save_collab keeps the choice ==
-- Each line is found the number of times it should be, or the file stops.
do $patch$
declare
    _p     record;
    _def   text;
    _found int;
begin
    for _p in
        select * from (values
            ('student_submit.page(text,uuid,text)', 3,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.bulletins(text,uuid,text)', 1,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.feedback(text,uuid,text)', 1,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.group_work(text,uuid,text)', 1,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.group_file_links(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.handout_file(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.handout_links(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.handout_original(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit._session_classes(uuid)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, e.id)$new$),
            ('student_submit.markup(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date)$old$,
             $new$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.writing(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date)$old$,
             $new$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date, p_enrollment_id)$new$),
            ('student_submit._quiz_window(uuid,uuid,uuid)', 1,
             $old$student_submit._listed(a, d.today)$old$,
             $new$student_submit._listed(a, d.today, p_enrollment_id)$new$),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 1,
             $old$_work_window(_a.id)$old$,
             $new$_work_window(_a.id, p_enrollment_id)$new$),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 1,
             $old$_work_window(_a.id)$old$,
             $new$_work_window(_a.id, p_enrollment_id)$new$),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 1,
             $old$_work_window(_a.id)$old$,
             $new$_work_window(_a.id, p_enrollment_id)$new$),
            ('student_submit.work(text,uuid,text)', 1,
             $old$_work_window(a.id)$old$,
             $new$_work_window(a.id, p_enrollment_id)$new$),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 1,
             $old$    select * into _a from assessment where id = _sub.assessment_id;
$old$,
             $new$    select * into _a from assessment where id = _sub.assessment_id;
    -- 2026122402: left out since the send began
    if _left_out(_a, p_enrollment_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
$new$),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 1,
             $old$    if _piece is null then
$old$,
             $new$    -- 2026122402: or the student is left out of it
    if _piece is null or (select _left_out(a, p_enrollment_id) from assessment a where a.id = p_assessment_id) then
$new$),
            ('student_submit.seen(text,uuid,uuid[],text)', 1,
             $old$       and a.deleted_at is null   -- 2026121711: not in Recently Deleted
$old$,
             $new$       and a.deleted_at is null   -- 2026121711: not in Recently Deleted
       and not student_submit._left_out(a, p_enrollment_id)   -- 2026122402
$new$),
            ('public.save_collab(uuid,text,jsonb)', 1,
             $old$        collab_config = case when p_mode = 'none' then null else p_config end,
$old$,
             $new$        collab_config = case when p_mode <> 'none' then p_config
                             -- 2026122402: who the work is not for is kept on individual work too
                             when jsonb_typeof(p_config->'excludedStudents') = 'array'
                                  and p_config->'excludedStudents' <> '[]'::jsonb
                             then jsonb_build_object('excludedStudents', p_config->'excludedStudents') end,
$new$)
        ) as v(fn, times, old, new)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        continue when position(_p.new in _def) > 0;   -- a second run
        _found := (length(_def) - length(replace(_def, _p.old, ''))) / length(_p.old);
        if _found <> _p.times then
            raise exception '% has the line to change % times, not %. Nothing was changed.', _p.fn, _found, _p.times;
        end if;
        execute replace(_def, _p.old, _p.new);
    end loop;
end
$patch$;

-- == The last check: everything as written ==
do $final$
declare
    _f   record;
    _md5 text;
    _bad text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.save_collab(uuid,text,jsonb)', '36cedc57044fa26ef66a7e4f11c3b7a5'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', 'cc34c53d26124f6249290d8f82d9202e'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '9a25e4c0209917acbf69de613896383e'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '26a720b23cabcccfcb8c3f2a0b85b4ac'),
            ('student_submit._session_classes(uuid)', 'f2caf0269c8628f1d8a5bda75c08725b'),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 'b30f11987089da23450ac211e6c2489f'),
            ('student_submit.bulletins(text,uuid,text)', 'b44dcd64859d02a574c70fc32593952f'),
            ('student_submit.feedback(text,uuid,text)', '59c5ee22e2135fec722eb98245e60378'),
            ('student_submit.group_file_links(text,uuid,uuid,text)', '584528b96942f1638dbcb095dd06f559'),
            ('student_submit.group_work(text,uuid,text)', 'ea1051557f3a364f64b7a1855d1e8c49'),
            ('student_submit.handout_file(text,uuid,uuid,text)', '0d8807d363dc0eb0c879b9e3b2805a95'),
            ('student_submit.handout_links(text,uuid,uuid,text)', '973ca33ebaab0afed246a187c77b17e1'),
            ('student_submit.handout_original(text,uuid,uuid,text)', '8c730588c5672e86aa50e8bb28a1caae'),
            ('student_submit.markup(text,uuid,uuid,text)', '4911b511d9d2d7c3dc72e3ee796ef126'),
            ('student_submit.page(text,uuid,text)', 'cfac6b0b38985a35bc3c97c86fdf270d'),
            ('student_submit.seen(text,uuid,uuid[],text)', '09015929d018cbcedec26e942c784c27'),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'a29c22289cdf6db19e30b8b996508ae4'),
            ('student_submit.work(text,uuid,text)', '8a7e498e9a8f47f189ba2f8a64c565e8'),
            ('student_submit.writing(text,uuid,uuid,text)', 'c10f98cab1bf4b4a94cc765be8b2a09d'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', '4732f64f3ac3530ce3266f2fcc0db0e8'),
            ('student_submit._left_out(assessment,uuid)', 'ebc5980f559717dbd4b7e732d1d57203'),
            ('student_submit._listed(assessment,date,uuid)', '60d6e5850a1bca09952427a1e6b62f99'),
            ('student_submit._work_window(uuid,uuid)', '5a19b27be188e9ae5874de941b9ce38c')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
    end loop;
    if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where p.oid in (to_regprocedure('student_submit._left_out(assessment,uuid)'),
                                to_regprocedure('student_submit._listed(assessment,date,uuid)'),
                                to_regprocedure('student_submit._work_window(uuid,uuid)')) and a.grantee <> p.proowner) then
        _bad := _bad || 'a new function can be run by more than its owner'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
